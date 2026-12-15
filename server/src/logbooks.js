import {Router} from 'express';
import {audit,allRows,one,result,rows} from './db.js';
import {supabase} from './supabase.js';
import {requireAuth} from './auth.js';
import {hasPermission,placementAccess,requirePermission} from './rbac.js';
import {page} from './adminRules.js';

const admin=Router(),participant=Router();
admin.use(requireAuth(),requirePermission('logbooks:manage'));
participant.use(requireAuth());
const id=value=>{const n=Number(value);return Number.isSafeInteger(n)&&n>0?n:0};
const dateValid=value=>{
  const date=String(value||''),match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if(!match)return false;
  return new Date(Date.UTC(Number(match[1]),Number(match[2])-1,Number(match[3]))).toISOString().slice(0,10)===date;
};
const pageOf=(items,query,size=50)=>{const p=page(query,size);return {rows:items.slice(p.offset,p.offset+p.limit),total:items.length,page:p.page,size:p.limit}};

async function addReviewHistory(entries){
  if(!entries.length)return entries;
  const reviews=await allRows('logbook_reviews','id,entry_id,reviewer_id,decision,feedback,created_at',q=>q.in('entry_id',entries.map(e=>e.id)).order('created_at',{ascending:false}));
  const reviewerIds=[...new Set(reviews.map(r=>Number(r.reviewer_id)))];
  const people=reviewerIds.length?await allRows('users','id,name,email',q=>q.in('id',reviewerIds)):[];
  const names=new Map(people.map(p=>[Number(p.id),p]));
  return entries.map(entry=>({...entry,reviews:reviews.filter(r=>Number(r.entry_id)===Number(entry.id)).map(r=>({...r,reviewer:names.get(Number(r.reviewer_id))||null}))}));
}

admin.get('/',async(req,res)=>{
  const [entries,placements,enrollments]=await Promise.all([
    allRows('logbook_entries','*',q=>q.order('entry_date',{ascending:false}).order('id',{ascending:false})),
    allRows('placements','id,program_id,enrollment_id,company_id,coordinator_user_id,company_supervisor_user_id,status'),
    allRows('student_enrollments','id,student_id,class_id')
  ]);
  const placementMap=new Map(placements.map(p=>[Number(p.id),p])),enrollmentMap=new Map(enrollments.map(e=>[Number(e.id),e]));
  let filtered=entries.map(entry=>{const placement=placementMap.get(Number(entry.placement_id)),enrollment=enrollmentMap.get(Number(placement?.enrollment_id));return {...entry,placement:placement||null,student_id:Number(enrollment?.student_id)||Number(entry.student_id)}}).filter(entry=>entry.placement);
  if(req.query.status)filtered=filtered.filter(e=>e.status===String(req.query.status));
  if(req.query.placement_id)filtered=filtered.filter(e=>Number(e.placement_id)===id(req.query.placement_id));
  if(req.query.from&&dateValid(req.query.from))filtered=filtered.filter(e=>e.entry_date>=req.query.from);
  if(req.query.to&&dateValid(req.query.to))filtered=filtered.filter(e=>e.entry_date<=req.query.to);
  if(req.query.q){const q=String(req.query.q).toLocaleLowerCase(),studentIds=[...new Set(filtered.map(e=>e.student_id))],students=studentIds.length?await allRows('users','id,name,email',x=>x.in('id',studentIds)):[],studentMap=new Map(students.map(s=>[Number(s.id),s]));filtered=filtered.filter(e=>`${studentMap.get(e.student_id)?.name||''} ${studentMap.get(e.student_id)?.email||''} ${e.title} ${e.activity}`.toLocaleLowerCase().includes(q))}
  const studentIds=[...new Set(filtered.map(e=>e.student_id))],students=studentIds.length?await allRows('users','id,name,email',q=>q.in('id',studentIds)):[],studentMap=new Map(students.map(s=>[Number(s.id),s]));
  filtered=filtered.map(e=>({...e,student:studentMap.get(e.student_id)||null}));
  res.json(pageOf(await addReviewHistory(filtered),req.query));
});

participant.get('/:placementId',async(req,res)=>{
  if(!hasPermission(req.user.role,'logbooks:read'))return res.status(403).json({error:'You are not allowed to do this.'});
  const access=await placementAccess(req.user,id(req.params.placementId));
  if(!access)return res.status(404).json({error:'Placement not found.'});
  const entries=await rows(supabase.from('logbook_entries').select('*').eq('placement_id',access.placement.id).order('entry_date',{ascending:false}).order('id',{ascending:false}));
  const reviewed=await addReviewHistory(entries);
  const approved=entries.filter(e=>e.status==='approved'),hours=approved.reduce((sum,e)=>sum+(Number(e.hours)||0),0);
  res.json({placement:access.placement,entries:reviewed,summary:{entries:entries.length,pending:entries.filter(e=>e.status==='submitted').length,approved:approved.length,rejected:entries.filter(e=>e.status==='rejected').length,days:new Set(approved.map(e=>e.entry_date)).size,hours:Number(hours.toFixed(2))}});
});

participant.post('/:placementId',async(req,res)=>{
  if(!hasPermission(req.user.role,'logbooks:write')||req.user.role!=='learner')return res.status(403).json({error:'Only the student assigned to this placement can submit logbook entries.'});
  const access=await placementAccess(req.user,id(req.params.placementId));
  if(!access)return res.status(404).json({error:'Placement not found.'});
  if(['completed','cancelled'].includes(access.placement.status))return res.status(409).json({error:'This placement is closed and cannot accept new logbook entries.'});
  const b=req.body||{},entryDate=String(b.entry_date||''),title=String(b.title||'').trim().slice(0,160),activity=String(b.activity||'').trim().slice(0,8000),hours=Number(b.hours),week=b.week_number==null||b.week_number===''?null:Number(b.week_number),status=b.status==='draft'?'draft':'submitted';
  if(!dateValid(entryDate)||!title||!activity||!Number.isFinite(hours)||hours<0||hours>24||(week!==null&&(!Number.isInteger(week)||week<1||week>53)))return res.status(400).json({error:'Enter a valid date, title, activity, hours (0–24), and optional week (1–53).'});
  const entry=await one(supabase.from('logbook_entries').insert({placement_id:access.placement.id,student_id:req.user.id,entry_date:entryDate,week_number:week,title,activity,hours,status,submitted_at:status==='submitted'?new Date().toISOString():null}).select().single());
  if(status==='submitted'&&access.placement.status==='assigned')await result(supabase.from('placements').update({status:'in_progress',progress:Math.max(1,Number(access.placement.progress)||0),updated_at:new Date().toISOString()}).eq('id',access.placement.id));
  await audit(req,status==='draft'?'logbook_entry_drafted':'logbook_entry_submitted',`entry ${entry.id}, placement ${access.placement.id}`);
  res.status(201).json({entry});
});

participant.patch('/entries/:entryId',async(req,res)=>{
  if(req.user.role!=='learner'||!hasPermission(req.user.role,'logbooks:write'))return res.status(403).json({error:'Only students can edit their logbook entries.'});
  const entryId=id(req.params.entryId),entry=await one(supabase.from('logbook_entries').select('*').eq('id',entryId).maybeSingle());
  if(!entry||Number(entry.student_id)!==Number(req.user.id))return res.status(404).json({error:'Logbook entry not found.'});
  if(!['draft','rejected'].includes(entry.status))return res.status(409).json({error:'Only draft or rejected entries can be edited and resubmitted.'});
  const b=req.body||{},changes={updated_at:new Date().toISOString()};
  if(b.entry_date!==undefined){if(!dateValid(b.entry_date))return res.status(400).json({error:'Enter a valid date.'});changes.entry_date=b.entry_date}
  if(b.title!==undefined){changes.title=String(b.title).trim().slice(0,160);if(!changes.title)return res.status(400).json({error:'Enter a title.'})}
  if(b.activity!==undefined){changes.activity=String(b.activity).trim().slice(0,8000);if(!changes.activity)return res.status(400).json({error:'Enter the activity description.'})}
  if(b.hours!==undefined){changes.hours=Number(b.hours);if(!Number.isFinite(changes.hours)||changes.hours<0||changes.hours>24)return res.status(400).json({error:'Hours must be between 0 and 24.'})}
  if(b.week_number!==undefined){changes.week_number=b.week_number===''||b.week_number===null?null:Number(b.week_number);if(changes.week_number!==null&&(!Number.isInteger(changes.week_number)||changes.week_number<1||changes.week_number>53))return res.status(400).json({error:'Week must be from 1 to 53.'})}
  changes.status=b.status==='draft'?'draft':'submitted';changes.submitted_at=changes.status==='submitted'?new Date().toISOString():null;changes.reviewed_by=null;changes.reviewed_at=null;changes.feedback=null;
  const updated=await one(supabase.from('logbook_entries').update(changes).eq('id',entryId).select().single());
  await audit(req,changes.status==='draft'?'logbook_entry_redrafted':'logbook_entry_resubmitted',`entry ${entryId}`);res.json({entry:updated});
});

participant.post('/entries/:entryId/review',async(req,res)=>{
  if(!hasPermission(req.user.role,'logbooks:review')||!['admin','teacher','company'].includes(req.user.role))return res.status(403).json({error:'You are not allowed to review logbook entries.'});
  const entryId=id(req.params.entryId),entry=await one(supabase.from('logbook_entries').select('id,placement_id,status').eq('id',entryId).maybeSingle());
  if(!entry)return res.status(404).json({error:'Logbook entry not found.'});
  const access=await placementAccess(req.user,entry.placement_id);if(!access)return res.status(404).json({error:'Logbook entry not found.'});
  const decision=req.body?.decision,feedback=String(req.body?.feedback||'').trim().slice(0,5000);
  if(!['approved','rejected'].includes(decision))return res.status(400).json({error:'Choose approve or reject.'});
  if(decision==='rejected'&&!feedback)return res.status(400).json({error:'Feedback is required when rejecting an entry.'});
  const reviewId=await one(supabase.rpc('review_logbook_entry',{p_entry_id:entryId,p_reviewer_id:req.user.id,p_decision:decision,p_feedback:feedback||null}));
  await audit(req,'logbook_entry_'+decision,`entry ${entryId}, placement ${entry.placement_id}`);
  res.json({ok:true,review_id:reviewId});
});

export {admin as logbookAdmin,participant as logbookParticipant};
