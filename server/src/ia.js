import {Router} from 'express';
import {allRows,audit,isUniqueViolation,one,result,rows} from './db.js';
import {supabase} from './supabase.js';
import {requireAuth} from './auth.js';
import {hasPermission,placementsForUser} from './rbac.js';
import {page} from './adminRules.js';

const admin=Router(),user=Router();
admin.use(requireAuth(),(req,res,next)=>hasPermission(req.user.role,'programs:manage')?next():res.status(403).json({error:'You are not allowed to do this.'}));
user.use(requireAuth());
const id=value=>{const n=Number(value);return Number.isSafeInteger(n)&&n>0?n:0};
const text=(value,max)=>String(value??'').replace(/\s+/g,' ').trim().slice(0,max);
const email=value=>text(value,190).toLowerCase();
const cleanDate=value=>{
  if(value==null||value==='')return null;
  const date=String(value),match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if(!match)return undefined;
  const parsed=new Date(Date.UTC(Number(match[1]),Number(match[2])-1,Number(match[3])));
  return parsed.toISOString().slice(0,10)===date?date:undefined;
};
const pageOf=(items,query,size=50)=>{const p=page(query,size);return {rows:items.slice(p.offset,p.offset+p.limit),total:items.length,page:p.page,size:p.limit}};
const unique=(res,error,message)=>{if(error?.code==='23505'){res.status(409).json({error:message});return true}return false};
const programById=programId=>one(supabase.from('attachment_programs').select('*').eq('id',programId).maybeSingle());
const companyById=companyId=>one(supabase.from('companies').select('*').eq('id',companyId).maybeSingle());

admin.get('/company-accounts',async(req,res)=>{
  const accounts=await allRows('users','id,name,email,status',q=>q.eq('role','company').eq('status','active').order('name'));
  res.json({accounts});
});

async function decoratePlacements(placements){
  const enrollmentIds=[...new Set(placements.map(p=>Number(p.enrollment_id)))];
  const programIds=[...new Set(placements.map(p=>Number(p.program_id)))];
  const companyIds=[...new Set(placements.map(p=>Number(p.company_id)).filter(Boolean))];
  const [enrollments,programs,companies,results]=await Promise.all([
    enrollmentIds.length?rows(supabase.from('student_enrollments').select('id,student_id,class_id,academic_year_id,status').in('id',enrollmentIds)):[],
    programIds.length?rows(supabase.from('attachment_programs').select('id,name,school_id,academic_year_id,status,starts_on,ends_on,pass_mark').in('id',programIds)):[],
    companyIds.length?rows(supabase.from('companies').select('id,name,sector,district').in('id',companyIds)):[],
    placements.length?rows(supabase.from('assessment_results').select('placement_id,final_mark,status,completed_at').in('placement_id',placements.map(p=>p.id))):[]
  ]);
  const classIds=[...new Set(enrollments.map(e=>Number(e.class_id)))],studentIds=[...new Set(enrollments.map(e=>Number(e.student_id)))];
  const [classes,students]=await Promise.all([
    classIds.length?rows(supabase.from('classes').select('id,name,stream,trade_id').in('id',classIds)):[],
    studentIds.length?rows(supabase.from('users').select('id,name,email,school_id').in('id',studentIds)):[]
  ]);
  const tradeIds=[...new Set(classes.map(c=>Number(c.trade_id)))];
  const trades=tradeIds.length?await rows(supabase.from('trades').select('id,name,department_id').in('id',tradeIds)):[];
  const maps={enrollment:new Map(enrollments.map(x=>[Number(x.id),x])),program:new Map(programs.map(x=>[Number(x.id),x])),company:new Map(companies.map(x=>[Number(x.id),x])),klass:new Map(classes.map(x=>[Number(x.id),x])),student:new Map(students.map(x=>[Number(x.id),x])),trade:new Map(trades.map(x=>[Number(x.id),x])),result:new Map(results.map(x=>[Number(x.placement_id),x]))};
  return placements.map(p=>{const e=maps.enrollment.get(Number(p.enrollment_id)),c=maps.klass.get(Number(e?.class_id)),t=maps.trade.get(Number(c?.trade_id));return {...p,program:maps.program.get(Number(p.program_id))||null,company:maps.company.get(Number(p.company_id))||null,student:maps.student.get(Number(e?.student_id))||null,enrollment:e||null,class:c?{...c,trade:t?.name||null}:null,assessment:maps.result.get(Number(p.id))||null}});
}

admin.get('/companies',async(req,res)=>{
  const companies=await allRows('companies','*',q=>q.order('name'));
  const supervisors=companies.length?await allRows('company_supervisors','id,company_id,user_id,active,assigned_at',q=>q.order('assigned_at',{ascending:false})):[];
  const users=supervisors.length?await allRows('users','id,name,email,role,status',q=>q.in('id',[...new Set(supervisors.map(x=>x.user_id))])):[];
  const byId=new Map(users.map(x=>[Number(x.id),x]));
  res.json({companies:companies.map(c=>({...c,supervisors:supervisors.filter(s=>Number(s.company_id)===Number(c.id)).map(s=>({...s,user:byId.get(Number(s.user_id))||null}))}))});
});
admin.post('/companies',async(req,res)=>{
  const b=req.body||{},name=text(b.name,180),registration_number=text(b.registration_number,80)||null;
  if(name.length<2)return res.status(400).json({error:'Enter the company name.'});
  if(b.contact_email&& !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email(b.contact_email)))return res.status(400).json({error:'Enter a valid company contact email.'});
  const data={name,registration_number,sector:text(b.sector,120)||null,district:text(b.district,100)||null,address:text(b.address,240)||null,contact_name:text(b.contact_name,120)||null,contact_email:email(b.contact_email)||null,contact_phone:text(b.contact_phone,50)||null,created_by:req.user.id};
  try{const company=await one(supabase.from('companies').insert(data).select().single());await audit(req,'company_created',company.name);res.status(201).json(company)}catch(error){if(unique(res,error,'A company with that name or registration number already exists.'))return;throw error}
});
admin.patch('/companies/:id',async(req,res)=>{
  const companyId=id(req.params.id),b=req.body||{},changes={};if(!await companyById(companyId))return res.status(404).json({error:'Company not found.'});
  for(const [key,max] of [['name',180],['registration_number',80],['sector',120],['district',100],['address',240],['contact_name',120],['contact_email',190],['contact_phone',50]])if(b[key]!==undefined)changes[key]=key==='contact_email'?(email(b[key])||null):(text(b[key],max)||null);
  if(changes.name!==undefined&&!changes.name)return res.status(400).json({error:'Enter the company name.'});
  if(changes.contact_email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(changes.contact_email))return res.status(400).json({error:'Enter a valid company contact email.'});
  if(b.active!==undefined)changes.active=!!b.active;if(!Object.keys(changes).length)return res.status(400).json({error:'Nothing to update.'});
  try{await result(supabase.from('companies').update(changes).eq('id',companyId));await audit(req,'company_updated','company '+companyId);res.json({ok:true})}catch(error){if(unique(res,error,'A company with that name or registration number already exists.'))return;throw error}
});
admin.post('/companies/:id/supervisors',async(req,res)=>{
  const companyId=id(req.params.id),userId=id(req.body?.user_id);if(!await companyById(companyId))return res.status(404).json({error:'Company not found.'});
  const account=await one(supabase.from('users').select('id,name,email,role,status').eq('id',userId).maybeSingle());
  if(!account||account.role!=='company'||account.status!=='active')return res.status(400).json({error:'Choose an existing active company account. No new account was created.'});
  const supervisor=await one(supabase.from('company_supervisors').upsert({company_id:companyId,user_id:userId,active:true,assigned_by:req.user.id},{onConflict:'company_id,user_id'}).select().single());
  await audit(req,'company_supervisor_assigned',`company ${companyId}, user ${userId}`);res.status(201).json({...supervisor,user:account});
});
admin.patch('/company-supervisors/:id',async(req,res)=>{
  const supervisorId=id(req.params.id),active=!!req.body?.active,changed=await rows(supabase.from('company_supervisors').update({active}).eq('id',supervisorId).select('id'));
  if(!changed.length)return res.status(404).json({error:'Company supervisor assignment not found.'});
  await audit(req,'company_supervisor_assignment_changed',`assignment ${supervisorId}: ${active?'active':'inactive'}`);res.json({ok:true});
});

admin.get('/programs',async(req,res)=>{
  const programs=await allRows('attachment_programs','*',q=>q.order('created_at',{ascending:false}));
  const classes=programs.length?await allRows('program_classes','program_id,class_id',q=>q.in('program_id',programs.map(p=>p.id))):[];
  const [schools,years,classRows]=await Promise.all([allRows('schools','id,name'),allRows('academic_years','id,name'),classes.length?allRows('classes','id,name,stream,trade_id',q=>q.in('id',classes.map(c=>c.class_id))):[]]);
  const trades=classRows.length?await allRows('trades','id,name',q=>q.in('id',[...new Set(classRows.map(c=>c.trade_id))])):[];
  const tradeMap=new Map(trades.map(t=>[Number(t.id),t.name]));
  res.json({programs:programs.map(p=>({...p,school:schools.find(s=>Number(s.id)===Number(p.school_id))?.name||null,academic_year:years.find(y=>Number(y.id)===Number(p.academic_year_id))?.name||null,classes:classes.filter(c=>Number(c.program_id)===Number(p.id)).map(c=>{const klass=classRows.find(k=>Number(k.id)===Number(c.class_id));return klass?{...klass,trade:tradeMap.get(Number(klass.trade_id))||null}:null}).filter(Boolean)}))});
});
admin.post('/programs',async(req,res)=>{
  const b=req.body||{},schoolId=id(b.school_id),yearId=id(b.academic_year_id),name=text(b.name,160),year=await one(supabase.from('academic_years').select('id,school_id').eq('id',yearId).maybeSingle());
  const start=cleanDate(b.starts_on),end=cleanDate(b.ends_on),passMark=Number(b.pass_mark??50);
  if(!schoolId||!year||Number(year.school_id)!==schoolId||name.length<2||!['draft','active','closed','archived'].includes(b.status||'draft')||start===undefined||end===undefined||start&&end&&start>end||!Number.isFinite(passMark)||passMark<0||passMark>100)return res.status(400).json({error:'Choose a school and its academic year, enter a valid name, dates and pass mark.'});
  try{const program=await one(supabase.from('attachment_programs').insert({school_id:schoolId,academic_year_id:yearId,name,description:String(b.description||'').slice(0,5000)||null,starts_on:start,ends_on:end,pass_mark:passMark,status:b.status||'draft',created_by:req.user.id}).select().single());await audit(req,'ia_program_created',program.name);res.status(201).json(program)}catch(error){if(unique(res,error,'A program with that name already exists for this year.'))return;throw error}
});
admin.patch('/programs/:id',async(req,res)=>{
  const programId=id(req.params.id),program=await programById(programId),b=req.body||{},changes={};if(!program)return res.status(404).json({error:'Program not found.'});
  if(b.name!==undefined){changes.name=text(b.name,160);if(changes.name.length<2)return res.status(400).json({error:'Enter a program name.'})}
  if(b.description!==undefined)changes.description=String(b.description).slice(0,5000)||null;
  if(b.status!==undefined){if(!['draft','active','closed','archived'].includes(b.status))return res.status(400).json({error:'Invalid program status.'});changes.status=b.status}
  for(const k of ['starts_on','ends_on'])if(b[k]!==undefined){changes[k]=cleanDate(b[k]);if(changes[k]===undefined)return res.status(400).json({error:'Use YYYY-MM-DD dates.'})}
  const starts=changes.starts_on??program.starts_on,ends=changes.ends_on??program.ends_on;if(starts&&ends&&starts>ends)return res.status(400).json({error:'End date must be on or after the start date.'});
  if(b.pass_mark!==undefined){changes.pass_mark=Number(b.pass_mark);if(!Number.isFinite(changes.pass_mark)||changes.pass_mark<0||changes.pass_mark>100)return res.status(400).json({error:'Pass mark must be between 0 and 100.'})}
  if(!Object.keys(changes).length)return res.status(400).json({error:'Nothing to update.'});
  try{await result(supabase.from('attachment_programs').update(changes).eq('id',programId));await audit(req,'ia_program_updated','program '+programId);res.json({ok:true})}catch(error){if(unique(res,error,'A program with that name already exists for this year.'))return;throw error}
});
admin.post('/programs/:id/classes',async(req,res)=>{
  const programId=id(req.params.id),classId=id(req.body?.class_id),program=await programById(programId),klass=await one(supabase.from('classes').select('id,academic_year_id,trade_id').eq('id',classId).maybeSingle());
  if(!program||!klass)return res.status(404).json({error:'Program or class not found.'});
  if(Number(program.academic_year_id)!==Number(klass.academic_year_id))return res.status(400).json({error:'The class must belong to the program academic year.'});
  const trade=await one(supabase.from('trades').select('department_id').eq('id',klass.trade_id).maybeSingle()),department=trade?await one(supabase.from('departments').select('school_id').eq('id',trade.department_id).maybeSingle()):null;
  if(!department||Number(department.school_id)!==Number(program.school_id))return res.status(400).json({error:'The class must belong to the program school.'});
  try{await result(supabase.from('program_classes').insert({program_id:programId,class_id:classId,added_by:req.user.id}));await audit(req,'ia_program_class_added',`program ${programId}, class ${classId}`);res.status(201).json({ok:true})}catch(error){if(unique(res,error,'This class is already included in the program.'))return;throw error}
});
admin.delete('/programs/:id/classes/:classId',async(req,res)=>{
  const programId=id(req.params.id),classId=id(req.params.classId),{count:used,error}=await supabase.from('placements').select('id',{head:true,count:'exact'}).eq('program_id',programId);
  if(error)throw error;
  if(used)return res.status(409).json({error:'This program already has placements. Close the program class instead of removing its history.'});
  const deleted=await rows(supabase.from('program_classes').delete().eq('program_id',programId).eq('class_id',classId).select('program_id'));
  if(!deleted.length)return res.status(404).json({error:'Program class was not found.'});
  await audit(req,'ia_program_class_removed',`program ${programId}, class ${classId}`);res.json({ok:true});
});

admin.get('/placements',async(req,res)=>{
  let placements=await allRows('placements','*',q=>q.order('assigned_at',{ascending:false}));
  if(req.query.program_id)placements=placements.filter(p=>Number(p.program_id)===id(req.query.program_id));
  if(req.query.status)placements=placements.filter(p=>p.status===String(req.query.status));
  const [schools,results]=await Promise.all([decoratePlacements(placements),allRows('assessment_results','placement_id,final_mark,status')]);
  let mapped=schools.map(p=>({...p,assessment:results.find(a=>Number(a.placement_id)===Number(p.id))||p.assessment}));
  if(req.query.q){const q=String(req.query.q).toLocaleLowerCase();mapped=mapped.filter(p=>`${p.student?.name||''} ${p.student?.email||''} ${p.program?.name||''} ${p.company?.name||''}`.toLocaleLowerCase().includes(q))}
  res.json(pageOf(mapped,req.query));
});
admin.post('/placements',async(req,res)=>{
  const b=req.body||{},programId=id(b.program_id),enrollmentId=id(b.enrollment_id),companyId=b.company_id?id(b.company_id):null,coordinatorId=b.coordinator_user_id?id(b.coordinator_user_id):null,supervisorId=b.company_supervisor_user_id?id(b.company_supervisor_user_id):null,start=cleanDate(b.starts_on),end=cleanDate(b.ends_on);
  if(!programId||!enrollmentId||start===undefined||end===undefined)return res.status(400).json({error:'Choose an IA program and eligible student enrollment, and use valid placement dates.'});
  try{
    const placementId=await one(supabase.rpc('assign_student_to_program',{p_program_id:programId,p_enrollment_id:enrollmentId,p_company_id:companyId,p_coordinator_user_id:coordinatorId,p_company_supervisor_user_id:supervisorId,p_starts_on:start,p_ends_on:end,p_assigned_by:req.user.id}));
    await audit(req,'student_placed',`placement ${placementId}, enrollment ${enrollmentId}`);
    const placement=await one(supabase.from('placements').select('*').eq('id',placementId).single());res.status(201).json((await decoratePlacements([placement]))[0]);
  }catch(error){if(error.code==='23505')return res.status(409).json({error:'This student already has a placement in this program.'});if(error.code==='23514'||error.code==='23503')return res.status(400).json({error:error.message});throw error}
});
admin.patch('/placements/:id',async(req,res)=>{
  const placementId=id(req.params.id),placement=await one(supabase.from('placements').select('*').eq('id',placementId).maybeSingle()),b=req.body||{},changes={};if(!placement)return res.status(404).json({error:'Placement not found.'});
  if(b.status!==undefined){if(!['assigned','in_progress','submitted','assessment','completed','cancelled'].includes(b.status))return res.status(400).json({error:'Invalid placement status.'});changes.status=b.status}
  if(changes.status==='completed'){
    const assessment=await one(supabase.from('assessment_results').select('status').eq('placement_id',placementId).maybeSingle());
    if(assessment?.status!=='passed')return res.status(409).json({error:'A passing final assessment is required to complete this placement.'});
  }
  if(b.progress!==undefined){changes.progress=Number(b.progress);if(!Number.isInteger(changes.progress)||changes.progress<0||changes.progress>100)return res.status(400).json({error:'Progress must be a whole number from 0 to 100.'})}
  if(b.company_id!==undefined)changes.company_id=b.company_id?id(b.company_id):null;
  if(b.coordinator_user_id!==undefined)changes.coordinator_user_id=b.coordinator_user_id?id(b.coordinator_user_id):null;
  if(b.company_supervisor_user_id!==undefined)changes.company_supervisor_user_id=b.company_supervisor_user_id?id(b.company_supervisor_user_id):null;
  for(const k of ['starts_on','ends_on'])if(b[k]!==undefined){changes[k]=cleanDate(b[k]);if(changes[k]===undefined)return res.status(400).json({error:'Use YYYY-MM-DD dates.'})}
  if(!Object.keys(changes).length)return res.status(400).json({error:'Nothing to update.'});
  if(changes.company_id){const company=await companyById(changes.company_id);if(!company?.active)return res.status(400).json({error:'Choose an active company.'});const current=changes.company_id!==Number(placement.company_id);if(current&&b.company_supervisor_user_id===undefined)changes.company_supervisor_user_id=null}
  const companyId=changes.company_id??placement.company_id,supervisorId=changes.company_supervisor_user_id??null;
  if(supervisorId){const assigned=await one(supabase.from('company_supervisors').select('id').eq('company_id',companyId).eq('user_id',supervisorId).eq('active',true).maybeSingle());if(!assigned)return res.status(400).json({error:'Choose an active supervisor assigned to this company.'})}
  if(changes.coordinator_user_id){const [enrollment,teacher]=await Promise.all([one(supabase.from('student_enrollments').select('class_id').eq('id',placement.enrollment_id).maybeSingle()),one(supabase.from('users').select('role,status').eq('id',changes.coordinator_user_id).maybeSingle())]);const assigned=enrollment?await one(supabase.from('class_teacher_assignments').select('id').eq('class_id',enrollment.class_id).eq('teacher_id',changes.coordinator_user_id).eq('assignment_type','coordinator').eq('active',true).maybeSingle()):null;if(teacher?.role!=='teacher'||teacher.status!=='active'||!assigned)return res.status(400).json({error:'Choose an active coordinator assigned to the student class.'})}
  const startsOn=changes.starts_on===undefined?placement.starts_on:changes.starts_on,endsOn=changes.ends_on===undefined?placement.ends_on:changes.ends_on;
  if(startsOn&&endsOn&&startsOn>endsOn)return res.status(400).json({error:'End date must be on or after the start date.'});
  changes.updated_at=new Date().toISOString();await result(supabase.from('placements').update(changes).eq('id',placementId));await audit(req,'placement_updated','placement '+placementId);res.json({ok:true});
});

user.get('/placements',async(req,res)=>{
  if(!hasPermission(req.user.role,'placements:read'))return res.status(403).json({error:'You are not allowed to do this.'});
  const placements=await placementsForUser(req.user);res.json({placements:await decoratePlacements(placements)});
});
user.get('/placements/:id',async(req,res)=>{
  if(!hasPermission(req.user.role,'placements:read'))return res.status(403).json({error:'You are not allowed to do this.'});
  const placement=await one(supabase.from('placements').select('*').eq('id',id(req.params.id)).maybeSingle());
  if(!placement)return res.status(404).json({error:'Placement not found.'});
  const accessible=(await placementsForUser(req.user)).some(p=>Number(p.id)===Number(placement.id));
  if(!accessible)return res.status(404).json({error:'Placement not found.'});
  res.json({placement:(await decoratePlacements([placement]))[0]});
});

export {admin as iaAdmin,user as iaUser};
