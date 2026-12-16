import {Router} from 'express';
import {audit,one,rows} from './db.js';
import {supabase} from './supabase.js';
import {requireAuth} from './auth.js';
import {summarize} from './scoring.js';
import {canEditBookField,forbiddenBookFields} from './bookPermissions.js';

const r=Router();
const clean=value=>value&&typeof value==='object'&&!Array.isArray(value)?value:null;
const mail=value=>String(value||'').trim().toLowerCase().slice(0,190)||null;
const parse=value=>typeof value==='string'?JSON.parse(value):value;
const accessColumn=user=>user.role==='teacher'?'school_email':'company_email';

async function owned(user,learnerId){
  if(user.role==='teacher'){
    if(!user.school_id)return null;
    const learner=await one(supabase.from('users').select('id,school_id').eq('id',learnerId).eq('role','learner').eq('school_id',user.school_id).maybeSingle());
    if(!learner||learner.school_id!==user.school_id)return null;
    return one(supabase.from('books').select('data').eq('learner_id',learnerId).maybeSingle());
  }
  return one(supabase.from('books').select('data').eq('learner_id',learnerId).eq(accessColumn(user),user.email).maybeSingle());
}

async function saveMerged(learnerId,changes){
  for(let attempt=0;attempt<5;attempt++){
    const book=await one(supabase.from('books').select('data,updated_at').eq('learner_id',learnerId).maybeSingle());
    if(!book)return false;
    const merged={...parse(book.data||{}),...changes},summary=summarize(merged);
    let update=supabase.from('books').update({
      data:merged,school_email:mail(merged.p_supmail),company_email:mail(merged.c_supmail),
      days_recorded:summary.days,hours:summary.hours,eval_score:summary.evalScore,final_mark:summary.finalMark
    }).eq('learner_id',learnerId);
    if(book.updated_at)update=update.eq('updated_at',book.updated_at);
    const saved=await rows(update.select('learner_id'));
    if(saved.length)return true;
  }
  throw new Error('The book changed repeatedly while saving. Please retry.');
}

async function apply(learnerId,body,res,role){
  const full=clean(body?.data),changes=clean(body?.changes);
  if(!full&&!changes)return res.status(400).json({error:'Invalid data.'});
  const updates=full||changes;
  if(full&&role!=='learner')return res.status(403).json({error:'Your role cannot replace this book.'});
  if(forbiddenBookFields(role,updates).length)return res.status(403).json({error:'Your role cannot edit one or more of these book fields.'});
  let safeChanges=updates;
  if(full&&!Object.keys(full).length){
    const book=await one(supabase.from('books').select('data').eq('learner_id',learnerId).maybeSingle());
    if(!book)return res.status(404).json({error:'Book not found.'});
    const data=parse(book.data||{});
    safeChanges=Object.fromEntries(Object.keys(data).filter(key=>canEditBookField(role,key))
      .map(key=>[key,typeof data[key]==='boolean'?false:'']));
  }
  const saved=await saveMerged(learnerId,safeChanges);
  if(!saved)return res.status(404).json({error:'Book not found.'});
  res.json({ok:true});
}

r.get('/me',requireAuth(['learner']),async(req,res)=>{
  const book=await one(supabase.from('books').select('data').eq('learner_id',req.user.id).maybeSingle());
  res.json({data:book?.data||{}});
});
r.put('/me',requireAuth(['learner']),(req,res)=>apply(req.user.id,req.body,res,'learner'));
r.patch('/me',requireAuth(['learner']),(req,res)=>apply(req.user.id,req.body,res,'learner'));

r.get('/',requireAuth(['teacher','company']),async(req,res)=>{
  let learners,books;
  if(req.user.role==='teacher'){
    if(!req.user.school_id)return res.json({learners:[]});
    learners=await rows(supabase.from('users').select('id,name,email,school_id').eq('role','learner').eq('school_id',req.user.school_id));
    const learnerIds=learners.map(learner=>learner.id);
    books=learnerIds.length
      ?await rows(supabase.from('books').select('learner_id,updated_at,days_recorded,hours,final_mark,data').in('learner_id',learnerIds))
      :[];
  }else{
    books=await rows(supabase.from('books').select('learner_id,updated_at,days_recorded,hours,final_mark,data').eq(accessColumn(req.user),req.user.email));
    const learnerIds=books.map(book=>book.learner_id);
    learners=learnerIds.length
      ?await rows(supabase.from('users').select('id,name,email,school_id').in('id',learnerIds).eq('role','learner'))
      :[];
  }
  const byId=new Map(books.map(book=>[book.learner_id,book]));
  res.json({learners:learners.map(learner=>{
    const book=byId.get(learner.id);
    return {id:learner.id,name:learner.name,email:learner.email,updated_at:book?.updated_at??null,days_recorded:book?.days_recorded??0,hours:book?.hours??0,final_mark:book?.final_mark??null,trade:book?.data?.l_trade??null};
  }).sort((a,b)=>a.name.localeCompare(b.name))});
});

const certOf=async learnerId=>one(supabase.from('certificates').select('code,issued_at,revoked_at').eq('learner_id',learnerId).is('placement_id',null).order('issued_at',{ascending:false}).limit(1).maybeSingle());
r.get('/me/certificate',requireAuth(['learner']),async(req,res)=>res.json({certificate:await certOf(req.user.id)}));
r.get('/:id/certificate',requireAuth(['teacher','company']),async(req,res)=>{
  const learnerId=Number(req.params.id);
  if(!(await owned(req.user,learnerId)))return res.status(404).json({error:'Learner not found.'});
  res.json({certificate:await certOf(learnerId)});
});
r.post('/:id/certificate',requireAuth(['teacher']),(_req,res)=>
  res.status(403).json({error:'Your role cannot issue certificates.'}));
r.get('/:id',requireAuth(['teacher','company']),async(req,res)=>{
  const book=await owned(req.user,Number(req.params.id));
  if(!book)return res.status(404).json({error:'Learner not found.'});
  await audit(req,'book_opened','learner '+req.params.id);
  res.json({data:book.data});
});
const edit=async(req,res)=>{
  const learnerId=Number(req.params.id);
  if(!(await owned(req.user,learnerId)))return res.status(404).json({error:'Learner not found.'});
  const changes=clean(req.body?.changes);
  if(!changes)return res.status(400).json({error:'Send {changes}.'});
  if(forbiddenBookFields(req.user.role,changes).length)
    return res.status(403).json({error:'Your role cannot edit one or more of these book fields.'});
  await audit(req,'book_edited','learner '+req.params.id);
  return apply(learnerId,{changes},res,req.user.role);
};
r.put('/:id',requireAuth(['teacher','company']),edit);
r.patch('/:id',requireAuth(['teacher','company']),edit);
export default r;
