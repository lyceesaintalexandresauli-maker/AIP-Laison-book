import {Router} from 'express';
import crypto from 'node:crypto';
import {audit,allRows,one,result,rows} from './db.js';
import {supabase} from './supabase.js';
import {requireAuth} from './auth.js';
import {hasPermission,placementAccess,requirePermission} from './rbac.js';

const admin=Router(),participant=Router();
admin.use(requireAuth(),requirePermission('assessments:manage'));
participant.use(requireAuth());
const id=value=>{const n=Number(value);return Number.isSafeInteger(n)&&n>0?n:0};
const text=(value,max)=>String(value??'').trim().slice(0,max);
const criterionFields=b=>({name:text(b.name,140),description:text(b.description,4000)||null,max_score:Number(b.max_score??100),weight:Number(b.weight),required:b.required===undefined?true:(b.required===true||b.required==='true'||b.required==='on'),position:Number.isInteger(Number(b.position))?Number(b.position):0});

admin.get('/programs/:programId/criteria',async(req,res)=>{
  const programId=id(req.params.programId),program=await one(supabase.from('attachment_programs').select('id').eq('id',programId).maybeSingle());if(!program)return res.status(404).json({error:'Program not found.'});
  const criteria=await rows(supabase.from('assessment_criteria').select('*').eq('program_id',programId).order('position').order('id'));
  res.json({criteria,totalWeight:criteria.filter(c=>c.active).reduce((s,c)=>s+Number(c.weight),0)});
});
admin.post('/programs/:programId/criteria',async(req,res)=>{
  const programId=id(req.params.programId),b=criterionFields(req.body||{}),program=await one(supabase.from('attachment_programs').select('id').eq('id',programId).maybeSingle());
  if(!program)return res.status(404).json({error:'Program not found.'});
  if(b.name.length<2||!Number.isFinite(b.max_score)||b.max_score<=0||!Number.isFinite(b.weight)||b.weight<=0||b.weight>100||!Number.isInteger(b.position)||b.position<0)return res.status(400).json({error:'Enter a name, positive maximum score, weight up to 100 and a non-negative position.'});
  const active=await rows(supabase.from('assessment_criteria').select('weight').eq('program_id',programId).eq('active',true));
  if(active.reduce((s,c)=>s+Number(c.weight),0)+b.weight>100.001)return res.status(400).json({error:'Active assessment criteria weights cannot exceed 100%.'});
  try{const criterion=await one(supabase.from('assessment_criteria').insert({...b,program_id:programId,created_by:req.user.id}).select().single());await audit(req,'assessment_criterion_created',`program ${programId}, criterion ${criterion.id}`);res.status(201).json(criterion)}catch(error){if(error.code==='23505')return res.status(409).json({error:'This criterion already exists for the program.'});throw error}
});
admin.patch('/criteria/:id',async(req,res)=>{
  const criterionId=id(req.params.id),old=await one(supabase.from('assessment_criteria').select('*').eq('id',criterionId).maybeSingle()),b=req.body||{};if(!old)return res.status(404).json({error:'Assessment criterion not found.'});
  const fields=criterionFields({...old,...b}),changes={};
  if(b.name!==undefined){if(fields.name.length<2)return res.status(400).json({error:'Enter a criterion name.'});changes.name=fields.name}
  if(b.description!==undefined)changes.description=fields.description;
  if(b.max_score!==undefined){if(!Number.isFinite(fields.max_score)||fields.max_score<=0)return res.status(400).json({error:'Maximum score must be greater than zero.'});changes.max_score=fields.max_score}
  if(b.weight!==undefined){if(!Number.isFinite(fields.weight)||fields.weight<=0||fields.weight>100)return res.status(400).json({error:'Weight must be greater than zero and at most 100.'});changes.weight=fields.weight}
  if(b.required!==undefined)changes.required=!!b.required;
  if(b.position!==undefined){if(!Number.isInteger(fields.position)||fields.position<0)return res.status(400).json({error:'Position must be a non-negative integer.'});changes.position=fields.position}
  if(b.active!==undefined)changes.active=!!b.active;
  if(!Object.keys(changes).length)return res.status(400).json({error:'Nothing to update.'});
  const active=await rows(supabase.from('assessment_criteria').select('id,weight,active').eq('program_id',old.program_id));
  const nextWeight=active.filter(c=>Number(c.id)!==criterionId&&c.active).reduce((s,c)=>s+Number(c.weight),0)+(changes.active===false?0:changes.weight??Number(old.weight));
  if(nextWeight>100.001)return res.status(400).json({error:'Active assessment criteria weights cannot exceed 100%.'});
  try{await result(supabase.from('assessment_criteria').update(changes).eq('id',criterionId));await audit(req,'assessment_criterion_updated','criterion '+criterionId);res.json({ok:true})}catch(error){if(error.code==='23505')return res.status(409).json({error:'This criterion already exists for the program.'});throw error}
});
admin.delete('/criteria/:id',async(req,res)=>{
  const criterionId=id(req.params.id),changed=await rows(supabase.from('assessment_criteria').update({active:false}).eq('id',criterionId).select('id'));
  if(!changed.length)return res.status(404).json({error:'Assessment criterion not found.'});
  await audit(req,'assessment_criterion_archived','criterion '+criterionId);res.json({ok:true});
});
admin.get('/results',async(req,res)=>{
  const results=await allRows('assessment_results','*',q=>q.order('completed_at',{ascending:false}));
  const ids=results.map(x=>x.placement_id),placements=ids.length?await allRows('placements','id,program_id,enrollment_id,company_id,status',q=>q.in('id',ids)):[];
  const programIds=[...new Set(placements.map(p=>p.program_id))],enrollmentIds=[...new Set(placements.map(p=>p.enrollment_id))];
  const [programs,enrollments]=await Promise.all([programIds.length?allRows('attachment_programs','id,name',q=>q.in('id',programIds)):[],enrollmentIds.length?allRows('student_enrollments','id,student_id',q=>q.in('id',enrollmentIds)):[]]);
  const userIds=[...new Set(enrollments.map(e=>e.student_id))],students=userIds.length?await allRows('users','id,name,email',q=>q.in('id',userIds)):[];
  const pmap=new Map(placements.map(p=>[Number(p.id),p])),emap=new Map(enrollments.map(e=>[Number(e.id),e])),smap=new Map(students.map(s=>[Number(s.id),s])),progMap=new Map(programs.map(p=>[Number(p.id),p]));
  res.json({results:results.map(r=>{const p=pmap.get(Number(r.placement_id)),e=emap.get(Number(p?.enrollment_id));return {...r,program:progMap.get(Number(p?.program_id))||null,student:smap.get(Number(e?.student_id))||null}})});
});

participant.get('/placements/:placementId',async(req,res)=>{
  if(!hasPermission(req.user.role,'assessments:read'))return res.status(403).json({error:'You are not allowed to do this.'});
  const access=await placementAccess(req.user,id(req.params.placementId));if(!access)return res.status(404).json({error:'Placement not found.'});
  const [criteria,scores,resultRow]=await Promise.all([
    rows(supabase.from('assessment_criteria').select('*').eq('program_id',access.placement.program_id).eq('active',true).order('position').order('id')),
    rows(supabase.from('assessment_scores').select('*').eq('placement_id',access.placement.id)),
    one(supabase.from('assessment_results').select('*').eq('placement_id',access.placement.id).maybeSingle())
  ]);
  res.json({criteria,scores,result:resultRow});
});

participant.post('/placements/:placementId/finalize',async(req,res)=>{
  if(!hasPermission(req.user.role,'assessments:write')||req.user.role==='learner')return res.status(403).json({error:'You are not allowed to assess this placement.'});
  const placementId=id(req.params.placementId),access=await placementAccess(req.user,placementId);if(!access)return res.status(404).json({error:'Placement not found.'});
  if(access.placement.status==='cancelled')return res.status(409).json({error:'Cancelled placements cannot be assessed.'});
  const {count:pendingCount,error:pendingError}=await supabase.from('logbook_entries').select('id',{head:true,count:'exact'}).eq('placement_id',placementId).eq('status','submitted');
  if(pendingError)throw pendingError;
  if(pendingCount>0)return res.status(409).json({error:'Review all submitted logbook entries before finalizing the assessment.'});
  const scores=Array.isArray(req.body?.scores)?req.body.scores.map(x=>({criterion_id:id(x.criterion_id),score:Number(x.score),comments:text(x.comments,2000)||null})):null;
  if(!scores||scores.some(x=>!x.criterion_id||!Number.isFinite(x.score)||x.score<0))return res.status(400).json({error:'Send valid criterion scores.'});
  const criteria=await rows(supabase.from('assessment_criteria').select('id,weight,active').eq('program_id',access.placement.program_id).eq('active',true));
  if(!criteria.length||Math.abs(criteria.reduce((s,c)=>s+Number(c.weight),0)-100)>0.01)return res.status(409).json({error:'Configure active criteria with weights totaling 100% before assessing.'});
  const data=await one(supabase.rpc('finalize_placement_assessment',{p_placement_id:placementId,p_assessor_id:req.user.id,p_scores:scores,p_notes:text(req.body?.notes,5000)||null}));
  await audit(req,'placement_assessed',`placement ${placementId}: ${data.final_mark}`);res.json({result:data});
});

participant.post('/placements/:placementId/certificate',async(req,res)=>{
  if(!hasPermission(req.user.role,'certificates:issue')||req.user.role==='learner')return res.status(403).json({error:'You are not allowed to issue certificates.'});
  const placementId=id(req.params.placementId),access=await placementAccess(req.user,placementId);if(!access)return res.status(404).json({error:'Placement not found.'});
  const assessment=await one(supabase.from('assessment_results').select('final_mark,status').eq('placement_id',placementId).maybeSingle());
  if(!assessment||assessment.status!=='passed')return res.status(409).json({error:'A passed final assessment is required before issuing a certificate.'});
  if(!access.placement.company_id)return res.status(409).json({error:'Assign a company before issuing the industrial attachment certificate.'});
  const enrollment=await one(supabase.from('student_enrollments').select('student_id,class_id,academic_year_id').eq('id',access.placement.enrollment_id).single());
  const student=await one(supabase.from('users').select('id,name,school_id').eq('id',enrollment.student_id).single());
  const [program,company,klass,year,book]=await Promise.all([
    one(supabase.from('attachment_programs').select('id,name,school_id,academic_year_id,starts_on,ends_on').eq('id',access.placement.program_id).single()),
    access.placement.company_id?one(supabase.from('companies').select('id,name').eq('id',access.placement.company_id).maybeSingle()):null,
    one(supabase.from('classes').select('id,name,trade_id').eq('id',enrollment.class_id).single()),
    one(supabase.from('academic_years').select('name').eq('id',enrollment.academic_year_id).single()),
    one(supabase.from('books').select('data').eq('learner_id',student.id).maybeSingle())
  ]);
  const [trade,school]=await Promise.all([one(supabase.from('trades').select('name').eq('id',klass.trade_id).single()),one(supabase.from('schools').select('name').eq('id',student.school_id).single())]);
  const code=crypto.randomBytes(6).toString('hex').toUpperCase(),snapshot={name:student.name,school:school.name,trade:trade.name,class:klass.name,academic_year:year.name,program:program.name,company:company?.name||null,start:access.placement.starts_on||program.starts_on,end:access.placement.ends_on||program.ends_on,final_mark:assessment.final_mark};
  try{await result(supabase.from('certificates').insert({code,learner_id:student.id,issued_by:req.user.id,snapshot,placement_id:placementId,certificate_type:'industrial_attachment'}))}catch(error){if(error.code==='23505')return res.status(409).json({error:'A certificate has already been issued for this placement.'});throw error}
  await audit(req,'ia_certificate_issued',`placement ${placementId}, code ${code}`);res.status(201).json({certificate:{code,placement_id:placementId,snapshot,issued_at:new Date().toISOString(),revoked_at:null}});
});

export {admin as assessmentAdmin,participant as assessmentParticipant};
