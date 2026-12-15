import {Router} from 'express';
import crypto from 'node:crypto';
import {audit,one,result,rows} from './db.js';
import {supabase} from './supabase.js';
import {requireAuth} from './auth.js';
import {summarize} from './scoring.js';

const r=Router();
const clean=value=>value&&typeof value==='object'&&!Array.isArray(value)?value:null;
const mail=value=>String(value||'').trim().toLowerCase().slice(0,190)||null;
const parse=value=>typeof value==='string'?JSON.parse(value):value;
const accessColumn=user=>user.role==='teacher'?'school_email':'company_email';

async function owned(user,learnerId){
  const book=await one(supabase.from('books').select('data').eq('learner_id',learnerId).eq(accessColumn(user),user.email).maybeSingle());
  if(!book)return null;
  if(user.role==='teacher'){
    const learner=await one(supabase.from('users').select('school_id').eq('id',learnerId).eq('role','learner').maybeSingle());
    if(!learner||learner.school_id!==user.school_id)return null;
  }
  return book;
}

async function storeBook(learnerId,data){
  const summary=summarize(data);
  return result(supabase.from('books').upsert({
    learner_id:learnerId,data,
    school_email:mail(data.p_supmail),company_email:mail(data.c_supmail),
    days_recorded:summary.days,hours:summary.hours,eval_score:summary.evalScore,final_mark:summary.finalMark
  },{onConflict:'learner_id'}));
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

async function apply(learnerId,body,res){
  const full=clean(body?.data),changes=clean(body?.changes);
  if(!full&&!changes)return res.status(400).json({error:'Invalid data.'});
  const saved=full?(await storeBook(learnerId,full),true):await saveMerged(learnerId,changes);
  if(!saved)return res.status(404).json({error:'Book not found.'});
  res.json({ok:true});
}

r.get('/me',requireAuth(['learner']),async(req,res)=>{
  const book=await one(supabase.from('books').select('data').eq('learner_id',req.user.id).maybeSingle());
  res.json({data:book?.data||{}});
});
r.put('/me',requireAuth(['learner']),(req,res)=>apply(req.user.id,req.body,res));
r.patch('/me',requireAuth(['learner']),(req,res)=>apply(req.user.id,req.body,res));

r.get('/',requireAuth(['teacher','company']),async(req,res)=>{
  const column=accessColumn(req.user);
  const books=await rows(supabase.from('books').select('learner_id,updated_at,days_recorded,hours,final_mark,data').eq(column,req.user.email));
  const learnerIds=books.map(book=>book.learner_id);
  if(!learnerIds.length)return res.json({learners:[]});
  let learners=await rows(supabase.from('users').select('id,name,email,school_id').in('id',learnerIds).eq('role','learner'));
  if(req.user.role==='teacher')learners=learners.filter(learner=>learner.school_id===req.user.school_id);
  const byId=new Map(books.map(book=>[book.learner_id,book]));
  res.json({learners:learners.map(learner=>{
    const book=byId.get(learner.id);
    return {id:learner.id,name:learner.name,email:learner.email,updated_at:book.updated_at,days_recorded:book.days_recorded,hours:book.hours,final_mark:book.final_mark,trade:book.data?.l_trade??null};
  }).sort((a,b)=>a.name.localeCompare(b.name))});
});

const certOf=async learnerId=>one(supabase.from('certificates').select('code,issued_at,revoked_at').eq('learner_id',learnerId).is('placement_id',null).order('issued_at',{ascending:false}).limit(1).maybeSingle());
r.get('/me/certificate',requireAuth(['learner']),async(req,res)=>res.json({certificate:await certOf(req.user.id)}));
r.get('/:id/certificate',requireAuth(['teacher','company']),async(req,res)=>{
  const learnerId=Number(req.params.id);
  if(!(await owned(req.user,learnerId)))return res.status(404).json({error:'Learner not found.'});
  res.json({certificate:await certOf(learnerId)});
});
r.post('/:id/certificate',requireAuth(['teacher']),async(req,res)=>{
  const learnerId=Number(req.params.id),book=await owned(req.user,learnerId);
  if(!book)return res.status(404).json({error:'Learner not found.'});
  const old=await certOf(learnerId);
  if(old)return res.json({certificate:old});
  const data=parse(book.data);
  const snapshot={name:data.l_name,school:data.p_name,trade:data.l_trade,rqf:data.l_rqf,company:data.c_name,start:data.d_start,end:data.d_end};
  if(!snapshot.name||!snapshot.school||!snapshot.trade||!snapshot.company||!snapshot.start||!snapshot.end)
    return res.status(400).json({error:'The learner must first fill name, school, trade, company and the start and end dates in Profile and Competences.'});
  const code=crypto.randomBytes(5).toString('hex').toUpperCase();
  await result(supabase.from('certificates').insert({code,learner_id:learnerId,issued_by:req.user.id,snapshot}));
  await audit(req,'certificate_issued','learner '+learnerId+' code '+code);
  res.status(201).json({certificate:await certOf(learnerId)});
});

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
  delete changes.p_supmail;delete changes.c_supmail;
  await audit(req,'book_edited','learner '+req.params.id);
  return apply(learnerId,{changes},res);
};
r.put('/:id',requireAuth(['teacher','company']),edit);
r.patch('/:id',requireAuth(['teacher','company']),edit);
export default r;
