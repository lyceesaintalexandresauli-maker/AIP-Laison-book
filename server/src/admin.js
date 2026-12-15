import {Router} from 'express';
import bcrypt from 'bcryptjs';
import {allRows,audit,isUniqueViolation,one,result,rows} from './db.js';
import {supabase} from './supabase.js';
import {requireAuth,forget} from './auth.js';
import {getSettings,saveSettings} from './settings.js';
import {ROLES,STATUSES,checkUserChange,checkUserDelete,genPassword,cleanSettings,csvCell,page} from './adminRules.js';

const r=Router();
r.use(requireAuth(['admin']));
const id=req=>Number(req.params.id)||0;
const userById=userId=>one(supabase.from('users').select('id,name,email,role,status,school_id').eq('id',userId).maybeSingle());
const schoolById=schoolId=>one(supabase.from('schools').select('id').eq('id',schoolId).maybeSingle());
const count=async(table,configure=query=>query)=>{
  const {count,error}=await configure(supabase.from(table).select('*',{count:'exact',head:true}));
  if(error)throw error;
  return count||0;
};
const pageItems=(items,query,size=25)=>{
  const paging=page(query,size);
  return {rows:items.slice(paging.offset,paging.offset+paging.limit),total:items.length,page:paging.page,size:paging.limit};
};
const contains=(value,query)=>String(value||'').toLocaleLowerCase().includes(String(query).toLocaleLowerCase());
const primitiveId=value=>typeof value==='object'&&value!==null?(value.id??value.value??null):value;
const sameId=(left,right)=>left!==null&&left!==undefined&&String(primitiveId(left))===String(primitiveId(right));
const queryDate=(value,addDay=false)=>{
  const date=new Date(`${value}T00:00:00.000Z`);
  if(addDay)date.setUTCDate(date.getUTCDate()+1);
  return date.toISOString();
};

r.get('/overview',async(req,res)=>{
  const [users,schools,books,certificates,logs,config]=await Promise.all([
    allRows('users','id,role,status',query=>query.order('id')),
    count('schools'),
    allRows('books','days_recorded,final_mark,updated_at'),
    allRows('certificates','revoked_at'),
    allRows('audit_log','action,created_at',query=>query.gte('created_at',new Date(Date.now()-86400000).toISOString())),
    getSettings()
  ]);
  const grouped=new Map();
  for(const user of users){
    const key=`${user.role}:${user.status}`;
    grouped.set(key,(grouped.get(key)||0)+1);
  }
  const n=(role,status)=>status?grouped.get(`${role}:${status}`)||0:users.filter(user=>user.role===role).length;
  const now=Date.now();
  res.json({
    users:{learners:n('learner'),teachers:n('teacher','active'),companies:n('company'),admins:n('admin','active'),disabled:users.filter(user=>user.status==='disabled').length},
    attention:{
      pendingTeachers:n('teacher','pending'),
      unverifiedSchools:await count('schools',query=>query.eq('verified',false)),
      failedLogins24h:logs.filter(log=>log.action==='login_failed').length
    },
    activity:{
      schools,
      booksStarted:books.filter(book=>Number(book.days_recorded)>0).length,
      withFinalMark:books.filter(book=>Number(book.final_mark)>0).length,
      certificates:certificates.filter(certificate=>!certificate.revoked_at).length,
      logins24h:logs.filter(log=>log.action==='login').length,
      editedLast7Days:books.filter(book=>now-new Date(book.updated_at).getTime()<7*86400000).length
    },
    system:{maintenance:config.maintenance==='1',registrationOpen:config.registration_open==='1',uptimeHours:Math.round(process.uptime()/360)/10,node:process.version,time:new Date().toISOString()}
  });
});

r.get('/users',async(req,res)=>{
  let users=await allRows('users','id,name,email,role,status,created_at,school_id',query=>query.order('id',{ascending:false}));
  if(req.query.q)users=users.filter(user=>contains(user.name,req.query.q)||contains(user.email,req.query.q));
  if(ROLES.includes(req.query.role))users=users.filter(user=>user.role===req.query.role);
  if(STATUSES.includes(req.query.status))users=users.filter(user=>user.status===req.query.status);
  if(Number(req.query.school_id))users=users.filter(user=>sameId(user.school_id,req.query.school_id));
  const schools=await allRows('schools','id,name');
  const schoolNames=new Map(schools.map(school=>[String(primitiveId(school.id)),school.name]));
  const resultPage=pageItems(users,req.query);
  res.json({...resultPage,rows:resultPage.rows.map(user=>({...user,school:schoolNames.get(String(primitiveId(user.school_id)))||null}))});
});
r.post('/users',async(req,res)=>{
  const body=req.body||{},name=String(body.name||'').trim(),email=String(body.email||'').trim().toLowerCase(),role=body.role;
  if(name.length<2||!/^\S+@\S+\.\S+$/.test(email)||!ROLES.includes(role))return res.status(400).json({error:'Enter a name, a valid email and a role.'});
  let schoolId=null;
  if(role==='learner'||role==='teacher'){
    if(!(await schoolById(Number(body.school_id))))return res.status(400).json({error:'Choose a school for this account.'});
    schoolId=Number(body.school_id);
  }
  const password=genPassword();
  try{
    const user=await one(supabase.from('users').insert({name,email,password_hash:await bcrypt.hash(password,10),role,school_id:schoolId,status:'active'}).select('id').single());
    if(role==='learner')await result(supabase.from('books').upsert({learner_id:user.id,data:{}},{onConflict:'learner_id',ignoreDuplicates:true}));
    await audit(req,'user_created',role+' '+email);
    res.status(201).json({id:user.id,temporaryPassword:password});
  }catch(error){
    if(isUniqueViolation(error))return res.status(409).json({error:'That email is already registered.'});
    throw error;
  }
});
r.patch('/users/:id',async(req,res)=>{
  const target=await userById(id(req));
  if(!target)return res.status(404).json({error:'User not found.'});
  const body=req.body||{},changes={};
  if(body.name!==undefined){changes.name=String(body.name).trim();if(changes.name.length<2)return res.status(400).json({error:'Enter the name.'})}
  if(body.role!==undefined){if(!ROLES.includes(body.role))return res.status(400).json({error:'Invalid role.'});changes.role=body.role}
  if(body.status!==undefined){if(!STATUSES.includes(body.status))return res.status(400).json({error:'Invalid status.'});changes.status=body.status}
  if(body.school_id!==undefined){
    if(body.school_id===null||body.school_id==='')changes.school_id=null;
    else{if(!(await schoolById(Number(body.school_id))))return res.status(400).json({error:'School not found.'});changes.school_id=Number(body.school_id)}
  }
  if(!Object.keys(changes).length)return res.status(400).json({error:'Nothing to change.'});
  const admins=await allRows('users','id,role,status',query=>query.eq('role','admin').eq('status','active'));
  const error=checkUserChange({actorId:req.user.id,target,changes,activeAdmins:admins.length});
  if(error)return res.status(409).json({error});
  await result(supabase.from('users').update(changes).eq('id',target.id));
  if(changes.role==='learner')await result(supabase.from('books').upsert({learner_id:target.id,data:{}},{onConflict:'learner_id',ignoreDuplicates:true}));
  forget(target.id);
  await audit(req,'user_updated',`user ${target.id}: ${Object.keys(changes).map(key=>key==='school_id'?'school':key+'='+changes[key]).join(', ')}`);
  res.json({ok:true});
});
r.post('/users/:id/reset-password',async(req,res)=>{
  const target=await userById(id(req));
  if(!target)return res.status(404).json({error:'User not found.'});
  const password=genPassword();
  await result(supabase.from('users').update({password_hash:await bcrypt.hash(password,10)}).eq('id',target.id));
  await audit(req,'password_reset','user '+target.id);
  res.json({temporaryPassword:password});
});
r.delete('/users/:id',async(req,res)=>{
  const target=await userById(id(req));
  if(!target)return res.status(404).json({error:'User not found.'});
  const admins=await allRows('users','id,role,status',query=>query.eq('role','admin').eq('status','active'));
  const error=checkUserDelete({actorId:req.user.id,target,activeAdmins:admins.length});
  if(error)return res.status(409).json({error});
  // Keep the user identity and all linked learning/history records; deactivate instead.
  await result(supabase.from('users').update({status:'disabled'}).eq('id',target.id));
  forget(target.id);
  await audit(req,'user_deactivated',`${target.role} ${target.email}`);
  res.json({ok:true});
});
r.get('/teachers/pending',async(req,res)=>{
  const [teachers,schools]=await Promise.all([
    allRows('users','id,name,email,school_id',query=>query.eq('role','teacher').eq('status','pending').order('id')),
    allRows('schools','id,name')
  ]);
  const schoolNames=new Map(schools.map(school=>[school.id,school.name]));
  res.json({teachers:teachers.map(teacher=>({...teacher,school:schoolNames.get(teacher.school_id)||null}))});
});
r.post('/teachers/:id/approve',async(req,res)=>{
  const teacherId=id(req);
  await result(supabase.from('users').update({status:'active'}).eq('id',teacherId).eq('role','teacher').eq('status','pending'));
  forget(teacherId);
  await audit(req,'teacher_approved','user '+teacherId);
  res.json({ok:true});
});
r.delete('/teachers/:id',async(req,res)=>{
  const teacherId=id(req);
  await result(supabase.from('users').delete().eq('id',teacherId).eq('role','teacher').eq('status','pending'));
  forget(teacherId);
  await audit(req,'teacher_rejected','user '+teacherId);
  res.json({ok:true});
});

r.get('/stats',async(req,res)=>{
  const [users,schools]=await Promise.all([
    allRows('users','role,status'),
    count('schools')
  ]);
  res.json({
    learners:users.filter(user=>user.role==='learner').length,
    teachers:users.filter(user=>user.role==='teacher'&&user.status==='active').length,
    companies:users.filter(user=>user.role==='company').length,
    schools
  });
});
r.get('/schools',async(req,res)=>{
  const [schools,users]=await Promise.all([
    allRows('schools','id,name,district,verified',query=>query.order('verified').order('name')),
    allRows('users','school_id,role,status')
  ]);
  res.json({schools:schools.map(school=>{
    const enrolled=users.filter(user=>user.school_id===school.id);
    return {...school,learners:enrolled.filter(user=>user.role==='learner').length,teachers:enrolled.filter(user=>user.role==='teacher'&&user.status==='active').length};
  })});
});
r.post('/schools',async(req,res)=>{
  const name=String(req.body?.name||'').replace(/\s+/g,' ').trim().slice(0,160),district=String(req.body?.district||'').trim().slice(0,80)||null;
  if(name.length<2)return res.status(400).json({error:'Enter the school name.'});
  try{
    await result(supabase.from('schools').insert({name,district}));
    await audit(req,'school_added',name);
    res.status(201).json({ok:true});
  }catch(error){
    if(isUniqueViolation(error))return res.status(409).json({error:'This school already exists.'});
    throw error;
  }
});
r.post('/schools/import',async(req,res)=>{
  const lines=String(req.body?.text||'').split(/\r?\n/).map(line=>line.trim()).filter(Boolean).slice(0,2000);
  let added=0,updated=0;
  for(const line of lines){
    const separator=line.includes(';')?';':line.includes('\t')?'\t':',';
    const [rawName,rawDistrict]=line.split(separator).map(value=>value.replace(/\s+/g,' ').trim());
    if(!rawName||rawName.length<3||rawName.length>160)continue;
    const district=rawDistrict?rawDistrict.slice(0,80):null;
    const existing=await one(supabase.from('schools').select('id,district').ilike('name',rawName).maybeSingle());
    if(existing){
      await result(supabase.from('schools').update({verified:true,district:district??existing.district}).eq('id',existing.id));
      updated++;
    }else{
      await result(supabase.from('schools').insert({name:rawName,district,verified:true}));
      added++;
    }
  }
  await audit(req,'schools_imported',added+' added, '+updated+' updated');
  res.json({added,updated});
});
r.patch('/schools/:id',async(req,res)=>{
  const schoolId=id(req);
  if(!(await schoolById(schoolId)))return res.status(404).json({error:'School not found.'});
  const body=req.body||{},changes={};
  if(body.name!==undefined){changes.name=String(body.name).replace(/\s+/g,' ').trim().slice(0,160);if(changes.name.length<2)return res.status(400).json({error:'Enter the school name.'})}
  if(body.district!==undefined)changes.district=String(body.district).trim().slice(0,80)||null;
  if(body.verified!==undefined)changes.verified=!!body.verified;
  if(!Object.keys(changes).length)return res.status(400).json({error:'Nothing to change.'});
  try{await result(supabase.from('schools').update(changes).eq('id',schoolId))}
  catch(error){
    if(isUniqueViolation(error))return res.status(409).json({error:'A school with this name already exists. Use Merge instead.'});
    throw error;
  }
  await audit(req,'school_updated','school '+schoolId);
  res.json({ok:true});
});
r.post('/schools/:id/verify',async(req,res)=>{
  await result(supabase.from('schools').update({verified:true}).eq('id',id(req)));
  await audit(req,'school_verified','school '+id(req));
  res.json({ok:true});
});
r.post('/schools/:id/merge',async(req,res)=>{
  const from=id(req),into=Number(req.body?.into)||0;
  if(from===into)return res.status(400).json({error:'Choose a different school to merge into.'});
  if(!(await schoolById(from))||!(await schoolById(into)))return res.status(404).json({error:'School not found.'});
  const moved=await rows(supabase.from('users').update({school_id:into}).eq('school_id',from).select('id'));
  await result(supabase.from('schools').delete().eq('id',from));
  const affected=moved.map(user=>user.id);
  for(const userId of affected)forget(userId);
  await audit(req,'schools_merged',`school ${from} into ${into}, ${affected.length} users moved`);
  res.json({moved:affected.length});
});
r.delete('/schools/:id',async(req,res)=>{
  const schoolId=id(req),users=await rows(supabase.from('users').select('id').eq('school_id',schoolId));
  if(users.length)return res.status(409).json({error:`This school has ${users.length} users. Merge it into another school instead.`});
  await result(supabase.from('schools').delete().eq('id',schoolId));
  await audit(req,'school_deleted','school '+schoolId);
  res.json({ok:true});
});

r.get('/learners',async(req,res)=>{
  let users=await allRows('users','id,name,email,status,school_id',query=>query.eq('role','learner').order('name'));
  if(req.query.q)users=users.filter(user=>contains(user.name,req.query.q)||contains(user.email,req.query.q));
  if(Number(req.query.school_id))users=users.filter(user=>sameId(user.school_id,req.query.school_id));
  const [schools,books,certificates]=await Promise.all([
    allRows('schools','id,name,district'),
    allRows('books','learner_id,days_recorded,hours,eval_score,final_mark,updated_at'),
    allRows('certificates','learner_id,code,revoked_at')
  ]);
  const schoolMap=new Map(schools.map(school=>[String(primitiveId(school.id)),school]));
  const booksMap=new Map(books.map(book=>[String(primitiveId(book.learner_id)),book]));
  const certMap=new Map(certificates.map(certificate=>[String(primitiveId(certificate.learner_id)),certificate]));
  const mapped=users.map(user=>{
    const school=schoolMap.get(String(primitiveId(user.school_id))),book=booksMap.get(String(primitiveId(user.id))),certificate=certMap.get(String(primitiveId(user.id)));
    return {id:user.id,name:user.name,email:user.email,status:user.status,school:school?.name??null,district:school?.district??null,
      days_recorded:book?.days_recorded??0,hours:book?.hours??0,eval_score:book?.eval_score??0,final_mark:book?.final_mark??0,
      updated_at:book?.updated_at??null,certificate:certificate?.code??null,revoked_at:certificate?.revoked_at??null};
  });
  res.json(pageItems(mapped,req.query));
});
r.get('/certificates',async(req,res)=>{
  const [certificates,users,schools,placements]=await Promise.all([
    allRows('certificates','code,learner_id,placement_id,certificate_type,snapshot,issued_at,revoked_at',query=>query.order('issued_at',{ascending:false})),
    allRows('users','id,name,school_id'),
    allRows('schools','id,name'),
    allRows('placements','id,program_id')
  ]);
  const userMap=new Map(users.map(user=>[user.id,user]));
  const schoolMap=new Map(schools.map(school=>[school.id,school.name]));
  const programIds=[...new Set(placements.map(placement=>placement.program_id))];
  const programs=programIds.length?await allRows('attachment_programs','id,name',query=>query.in('id',programIds)):[];
  const programMap=new Map(programs.map(program=>[Number(program.id),program.name]));
  const placementMap=new Map(placements.map(placement=>[Number(placement.id),placement]));
  const mapped=certificates.map(certificate=>{
    const user=userMap.get(certificate.learner_id);
    return {code:certificate.code,issued_at:certificate.issued_at,revoked_at:certificate.revoked_at,name:user?.name??null,school:schoolMap.get(user?.school_id)??null,
      trade:certificate.snapshot?.trade??null,placement_id:certificate.placement_id,certificate_type:certificate.certificate_type||'legacy',program:programMap.get(Number(placementMap.get(Number(certificate.placement_id))?.program_id))||certificate.snapshot?.program||null};
  });
  res.json(pageItems(mapped,req.query));
});
r.post('/certificates/:code/revoke',async(req,res)=>{
  const updated=await rows(supabase.from('certificates').update({revoked_at:new Date().toISOString()}).eq('code',String(req.params.code).slice(0,16)).is('revoked_at',null).select('code'));
  if(!updated.length)return res.status(404).json({error:'Certificate not found or already withdrawn.'});
  await audit(req,'certificate_revoked',req.params.code);
  res.json({ok:true});
});
r.post('/certificates/:code/restore',async(req,res)=>{
  const updated=await rows(supabase.from('certificates').update({revoked_at:null}).eq('code',String(req.params.code).slice(0,16)).not('revoked_at','is',null).select('code'));
  if(!updated.length)return res.status(404).json({error:'Certificate not found or not withdrawn.'});
  await audit(req,'certificate_restored',req.params.code);
  res.json({ok:true});
});

r.get('/settings',async(req,res)=>{
  const config=await getSettings();
  res.json({registration_open:config.registration_open==='1',allow_new_schools:config.allow_new_schools==='1',maintenance:config.maintenance==='1',announcement:config.announcement});
});
r.put('/settings',async(req,res)=>{
  const {values,error}=cleanSettings(req.body);
  if(error)return res.status(400).json({error});
  if(!Object.keys(values).length)return res.status(400).json({error:'Nothing to change.'});
  await saveSettings(values);
  await audit(req,'settings_changed',Object.entries(values).map(([key,value])=>key==='announcement'?'announcement':key+'='+value).join(', '));
  res.json({ok:true});
});

async function filteredAudit(req){
  let logs=await allRows('audit_log','id,user_id,action,detail,ip,created_at',query=>query.order('id',{ascending:false}));
  if(req.query.action)logs=logs.filter(log=>log.action===String(req.query.action).slice(0,60));
  if(req.query.from&&/^\d{4}-\d{2}-\d{2}$/.test(req.query.from))logs=logs.filter(log=>log.created_at>=queryDate(req.query.from));
  if(req.query.to&&/^\d{4}-\d{2}-\d{2}$/.test(req.query.to))logs=logs.filter(log=>log.created_at<queryDate(req.query.to,true));
  if(req.query.q){
    const users=await allRows('users','id,name,email');
    const userMap=new Map(users.map(user=>[String(primitiveId(user.id)),user]));
    logs=logs.filter(log=>{
      const user=userMap.get(String(primitiveId(log.user_id)));
      return contains(log.detail,req.query.q)||contains(user?.name,req.query.q)||contains(user?.email,req.query.q);
    });
  }
  return logs;
}
async function joinAuditUsers(logs){
  const users=await allRows('users','id,name,email');
  const userMap=new Map(users.map(user=>[String(primitiveId(user.id)),user]));
  return logs.map(log=>{const user=userMap.get(String(primitiveId(log.user_id)));return {...log,name:user?.name??null,email:user?.email??null}});
}
r.get('/audit',async(req,res)=>{
  const logs=await filteredAudit(req),actions=await allRows('audit_log','action');
  const distinctActions=[...new Set(actions.map(log=>log.action))].sort();
  res.json({...pageItems(await joinAuditUsers(logs),req.query,50),actions:distinctActions});
});
r.get('/audit.csv',async(req,res)=>{
  const logs=await joinAuditUsers((await filteredAudit(req)).slice(0,5000));
  const heading=['time','name','email','action','detail','ip'];
  const lines=[heading.join(','),...logs.map(log=>[log.created_at,log.name,log.email,log.action,log.detail,log.ip].map(csvCell).join(','))];
  await audit(req,'audit_exported',logs.length+' rows');
  res.setHeader('Content-Type','text/csv; charset=utf-8');
  res.setHeader('Content-Disposition','attachment; filename="iap-activity-log.csv"');
  res.send('\uFEFF'+lines.join('\r\n'));
});
export default r;
