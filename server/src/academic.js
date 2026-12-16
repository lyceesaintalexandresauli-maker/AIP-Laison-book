import {Router} from 'express';
import {allRows,audit,isUniqueViolation,one,result,rows} from './db.js';
import {supabase} from './supabase.js';
import {requireAuth} from './auth.js';
import {requirePermission} from './rbac.js';
import {page} from './adminRules.js';

const r=Router();
r.use(requireAuth(),requirePermission('academic:manage'));
const id=value=>{const n=Number(value);return Number.isSafeInteger(n)&&n>0?n:0};
const text=(value,max)=>String(value??'').replace(/\s+/g,' ').trim().slice(0,max);
const cleanDate=value=>{
  if(value==null||value==='')return null;
  const date=String(value),match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if(!match)return undefined;
  return new Date(Date.UTC(Number(match[1]),Number(match[2])-1,Number(match[3]))).toISOString().slice(0,10)===date?date:undefined;
};
const pageOf=(items,query,size=25)=>{const p=page(query,size);return {rows:items.slice(p.offset,p.offset+p.limit),total:items.length,page:p.page,size:p.limit}};
const uniqueError=(res,error,message)=>isUniqueViolation(error)?res.status(409).json({error:message}):null;

async function yearById(yearId){return one(supabase.from('academic_years').select('id,school_id,name,status,starts_on,ends_on').eq('id',yearId).maybeSingle())}
async function departmentById(departmentId){return one(supabase.from('departments').select('id,school_id,name,active').eq('id',departmentId).maybeSingle())}
async function tradeById(tradeId){return one(supabase.from('trades').select('id,department_id,name,active').eq('id',tradeId).maybeSingle())}
async function classInfo(classId){
  const klass=await one(supabase.from('classes').select('id,trade_id,academic_year_id,name,stream,active').eq('id',classId).maybeSingle());
  if(!klass)return null;
  const [trade,year]=await Promise.all([tradeById(klass.trade_id),yearById(klass.academic_year_id)]);
  const department=trade?await departmentById(trade.department_id):null;
  return {...klass,school_id:department?.school_id,trade:trade?.name,department:department?.name,year:year?.name,year_status:year?.status};
}

r.get('/structure',async(req,res)=>{
  const schoolId=id(req.query.school_id);
  const [schools,years,departments,trades,classes,teachers]=await Promise.all([
    allRows('schools','id,name,district,verified',q=>q.order('name')),
    allRows('academic_years','id,school_id,name,starts_on,ends_on,status',q=>q.order('name',{ascending:false})),
    allRows('departments','id,school_id,name,code,active',q=>q.order('name')),
    allRows('trades','id,department_id,name,code,active',q=>q.order('name')),
    allRows('classes','id,trade_id,academic_year_id,name,stream,active',q=>q.order('name')),
    allRows('users','id,name,email,school_id,status',q=>q.eq('role','teacher').eq('status','active').order('name'))
  ]);
  const keep=(row,school)=>!school||Number(row.school_id)===school;
  const deptIds=new Set(departments.filter(row=>keep(row,schoolId)).map(row=>Number(row.id)));
  const tradeIds=new Set(trades.filter(row=>deptIds.has(Number(row.department_id))).map(row=>Number(row.id)));
  const yearIds=new Set(years.filter(row=>keep(row,schoolId)).map(row=>Number(row.id)));
  const schoolClasses=classes.filter(row=>tradeIds.has(Number(row.trade_id))&&yearIds.has(Number(row.academic_year_id)));
  const activeClasses=schoolClasses.map(c=>({...c,trade:trades.find(t=>Number(t.id)===Number(c.trade_id))?.name||null,department:departments.find(d=>Number(d.id)===Number(trades.find(t=>Number(t.id)===Number(c.trade_id))?.department_id))?.name||null,academic_year:years.find(y=>Number(y.id)===Number(c.academic_year_id))?.name||null}));
  const classIds=new Set(schoolClasses.map(c=>Number(c.id)));
  const assignments=await allRows('class_teacher_assignments','id,class_id,teacher_id,assignment_type,active,assigned_at',q=>q.order('assigned_at',{ascending:false}));
  const teacherMap=new Map(teachers.map(t=>[Number(t.id),t]));
  res.json({schools:schools.filter(s=>!schoolId||Number(s.id)===schoolId),years:years.filter(row=>keep(row,schoolId)),departments:departments.filter(row=>keep(row,schoolId)),trades:trades.filter(row=>deptIds.has(Number(row.department_id))),classes:activeClasses,teachers:teachers.filter(t=>!schoolId||Number(t.school_id)===schoolId),assignments:assignments.filter(a=>classIds.has(Number(a.class_id))).map(a=>({...a,teacher:teacherMap.get(Number(a.teacher_id))||null}))});
});

r.get('/enrollments',async(req,res)=>{
  const [enrollments,learners,classes]=await Promise.all([
    allRows('student_enrollments','id,student_id,class_id,academic_year_id,status,enrolled_at',q=>q.order('enrolled_at',{ascending:false})),
    allRows('users','id,name,email,school_id,status',q=>q.eq('role','learner').order('name')),
    allRows('classes','id,trade_id,academic_year_id,name,stream')
  ]);
  const students=new Map(learners.map(u=>[Number(u.id),u])),classRows=new Map(classes.map(c=>[Number(c.id),c]));
  const trades=await allRows('trades','id,department_id,name');
  const depts=await allRows('departments','id,school_id,name');
  const years=await allRows('academic_years','id,school_id,name');
  let mapped=enrollments.map(e=>{
    const student=students.get(Number(e.student_id)),klass=classRows.get(Number(e.class_id)),trade=trades.find(t=>Number(t.id)===Number(klass?.trade_id)),dept=depts.find(d=>Number(d.id)===Number(trade?.department_id)),year=years.find(y=>Number(y.id)===Number(e.academic_year_id));
    return {...e,student:student?{id:student.id,name:student.name,email:student.email,school_id:student.school_id}:null,class:klass?{id:klass.id,name:klass.name,stream:klass.stream,trade:trade?.name||null,department:dept?.name||null}:null,academic_year:year?.name||null,school_id:dept?.school_id||null};
  }).filter(e=>e.student&&e.class);
  for(const key of ['school_id','class_id','academic_year_id','status'])if(req.query[key])mapped=mapped.filter(e=>String(key==='school_id'?e.school_id:e[key])===String(req.query[key]));
  if(req.query.q){const q=String(req.query.q).toLocaleLowerCase();mapped=mapped.filter(e=>`${e.student.name} ${e.student.email} ${e.class.name} ${e.class.trade||''}`.toLocaleLowerCase().includes(q))}
  res.json(pageOf(mapped,req.query,50));
});
r.get('/students',async(req,res)=>{
  const schoolId=id(req.query.school_id),yearId=id(req.query.academic_year_id),[students,enrolled]=await Promise.all([
    allRows('users','id,name,email,school_id,status',q=>q.eq('role','learner').eq('status','active').order('name')),
    yearId?allRows('student_enrollments','student_id',q=>q.eq('academic_year_id',yearId).neq('status','withdrawn')):[]
  ]);
  const enrolledIds=new Set(enrolled.map(e=>Number(e.student_id)));
  let available=students.filter(s=>(!schoolId||Number(s.school_id)===schoolId)&&(!yearId||!enrolledIds.has(Number(s.id))));
  if(req.query.q){const q=String(req.query.q).toLocaleLowerCase();available=available.filter(s=>`${s.name} ${s.email}`.toLocaleLowerCase().includes(q))}
  res.json({students:available.slice(0,500)});
});

r.post('/academic-years',async(req,res)=>{
  const body=req.body||{},schoolId=id(body.school_id),name=text(body.name,40),status=body.status||'planned',starts=cleanDate(body.starts_on),ends=cleanDate(body.ends_on);
  if(!schoolId||name.length<3||!['planned','active','closed'].includes(status))return res.status(400).json({error:'Choose a school, enter an academic year name, and select a valid status.'});
  if(starts===undefined||ends===undefined||starts&&ends&&starts>ends)return res.status(400).json({error:'Enter valid dates and make sure the end date is on or after the start date.'});
  try{const year=await one(supabase.from('academic_years').insert({school_id:schoolId,name,starts_on:starts,ends_on:ends,status,created_by:req.user.id}).select().single());await audit(req,'academic_year_created',year.name);res.status(201).json(year)}catch(error){if(uniqueError(res,error,'That academic year already exists for this school.'))return;throw error}
});
r.patch('/academic-years/:id',async(req,res)=>{
  const yearId=id(req.params.id),body=req.body||{},changes={};
  if(!await yearById(yearId))return res.status(404).json({error:'Academic year not found.'});
  if(body.name!==undefined){changes.name=text(body.name,40);if(changes.name.length<3)return res.status(400).json({error:'Enter an academic year name.'})}
  if(body.starts_on!==undefined){changes.starts_on=cleanDate(body.starts_on);if(changes.starts_on===undefined)return res.status(400).json({error:'Enter a valid start date.'})}
  if(body.ends_on!==undefined){changes.ends_on=cleanDate(body.ends_on);if(changes.ends_on===undefined)return res.status(400).json({error:'Enter a valid end date.'})}
  if((changes.starts_on??year.starts_on)&&(changes.ends_on??year.ends_on)&&(changes.starts_on??year.starts_on)>(changes.ends_on??year.ends_on))return res.status(400).json({error:'End date must be on or after the start date.'});
  if(body.status!==undefined){if(!['planned','active','closed'].includes(body.status))return res.status(400).json({error:'Invalid academic year status.'});changes.status=body.status}
  try{await result(supabase.from('academic_years').update(changes).eq('id',yearId));await audit(req,'academic_year_updated','year '+yearId);res.json({ok:true})}catch(error){if(uniqueError(res,error,'That academic year already exists for this school.'))return;throw error}
});

r.post('/departments',async(req,res)=>{
  const schoolId=id(req.body?.school_id),name=text(req.body?.name,120),code=text(req.body?.code,32).toUpperCase()||null;
  if(!schoolId||name.length<2)return res.status(400).json({error:'Choose a school and enter a department name.'});
  try{const department=await one(supabase.from('departments').insert({school_id:schoolId,name,code,created_by:req.user.id}).select().single());await audit(req,'department_created',name);res.status(201).json(department)}catch(error){if(uniqueError(res,error,'A department with that name or code already exists at this school.'))return;throw error}
});
r.patch('/departments/:id',async(req,res)=>{
  const departmentId=id(req.params.id),body=req.body||{},changes={};if(!await departmentById(departmentId))return res.status(404).json({error:'Department not found.'});
  if(body.name!==undefined){changes.name=text(body.name,120);if(changes.name.length<2)return res.status(400).json({error:'Enter a department name.'})}
  if(body.code!==undefined)changes.code=text(body.code,32).toUpperCase()||null;
  if(body.active!==undefined)changes.active=!!body.active;
  if(!Object.keys(changes).length)return res.status(400).json({error:'Nothing to update.'});
  try{await result(supabase.from('departments').update(changes).eq('id',departmentId));await audit(req,'department_updated','department '+departmentId);res.json({ok:true})}catch(error){if(uniqueError(res,error,'A department with that name or code already exists at this school.'))return;throw error}
});

r.post('/trades',async(req,res)=>{
  const departmentId=id(req.body?.department_id),name=text(req.body?.name,120),code=text(req.body?.code,32).toUpperCase()||null,department=await departmentById(departmentId);
  if(!department?.active||name.length<2)return res.status(400).json({error:'Choose an active department and enter a trade name.'});
  try{const trade=await one(supabase.from('trades').insert({department_id:departmentId,name,code,created_by:req.user.id}).select().single());await audit(req,'trade_created',name);res.status(201).json(trade)}catch(error){if(uniqueError(res,error,'A trade with that name or code already exists in this department.'))return;throw error}
});
r.patch('/trades/:id',async(req,res)=>{
  const tradeId=id(req.params.id),body=req.body||{},changes={};if(!await tradeById(tradeId))return res.status(404).json({error:'Trade not found.'});
  if(body.name!==undefined){changes.name=text(body.name,120);if(changes.name.length<2)return res.status(400).json({error:'Enter a trade name.'})}
  if(body.code!==undefined)changes.code=text(body.code,32).toUpperCase()||null;
  if(body.active!==undefined)changes.active=!!body.active;
  if(!Object.keys(changes).length)return res.status(400).json({error:'Nothing to update.'});
  try{await result(supabase.from('trades').update(changes).eq('id',tradeId));await audit(req,'trade_updated','trade '+tradeId);res.json({ok:true})}catch(error){if(uniqueError(res,error,'A trade with that name or code already exists in this department.'))return;throw error}
});

r.post('/classes',async(req,res)=>{
  const body=req.body||{},tradeId=id(body.trade_id),yearId=id(body.academic_year_id),name=text(body.name,80),stream=text(body.stream,80),[trade,year]=await Promise.all([tradeById(tradeId),yearById(yearId)]);
  const department=trade?await departmentById(trade.department_id):null;
  if(!trade?.active||!year||!department?.active||department.school_id!==year.school_id||name.length<1)return res.status(400).json({error:'Choose an active trade and academic year at the same school, and enter a class name.'});
  try{const klass=await one(supabase.from('classes').insert({trade_id:tradeId,academic_year_id:yearId,name,stream,created_by:req.user.id}).select().single());await audit(req,'class_created',`${name}${stream?' '+stream:''}`);res.status(201).json(klass)}catch(error){if(uniqueError(res,error,'That class and stream already exist for this trade and year.'))return;throw error}
});
r.patch('/classes/:id',async(req,res)=>{
  const classId=id(req.params.id),body=req.body||{},changes={};if(!await classInfo(classId))return res.status(404).json({error:'Class not found.'});
  if(body.name!==undefined){changes.name=text(body.name,80);if(!changes.name)return res.status(400).json({error:'Enter a class name.'})}
  if(body.stream!==undefined)changes.stream=text(body.stream,80);
  if(body.active!==undefined)changes.active=!!body.active;
  if(!Object.keys(changes).length)return res.status(400).json({error:'Nothing to update.'});
  try{await result(supabase.from('classes').update(changes).eq('id',classId));await audit(req,'class_updated','class '+classId);res.json({ok:true})}catch(error){if(uniqueError(res,error,'That class and stream already exist for this trade and year.'))return;throw error}
});

r.post('/enrollments',async(req,res)=>{
  const studentId=id(req.body?.student_id),classId=id(req.body?.class_id),klass=await classInfo(classId);
  if(!klass?.active||!klass.academic_year_id||klass.year_status==='closed')return res.status(400).json({error:'Choose an active class in an open academic year.'});
  const student=await one(supabase.from('users').select('id,name,school_id,role,status').eq('id',studentId).maybeSingle());
  if(!student||student.role!=='learner'||student.status!=='active')return res.status(400).json({error:'Choose an active student account.'});
  if(Number(student.school_id)!==Number(klass.school_id))return res.status(400).json({error:'The student and class must belong to the same school.'});
  try{const enrollment=await one(supabase.from('student_enrollments').insert({student_id:studentId,class_id:classId,academic_year_id:klass.academic_year_id,changed_by:req.user.id}).select().single());await audit(req,'student_enrolled',`user ${studentId}, class ${classId}`);res.status(201).json(enrollment)}catch(error){if(uniqueError(res,error,'This student already has an enrollment for that academic year.'))return;throw error}
});
r.patch('/enrollments/:id',async(req,res)=>{
  const enrollmentId=id(req.params.id),status=req.body?.status;if(!['active','completed','withdrawn'].includes(status))return res.status(400).json({error:'Choose a valid enrollment status.'});
  const updated=await rows(supabase.from('student_enrollments').update({status,changed_by:req.user.id}).eq('id',enrollmentId).select('id'));
  if(!updated.length)return res.status(404).json({error:'Enrollment not found.'});
  await audit(req,'enrollment_status_changed',`enrollment ${enrollmentId}: ${status}`);res.json({ok:true});
});

r.post('/classes/:id/teachers',async(req,res)=>{
  const classId=id(req.params.id),teacherId=id(req.body?.teacher_id),type=req.body?.assignment_type||'teacher',klass=await classInfo(classId);
  if(!klass||!['teacher','coordinator'].includes(type))return res.status(400).json({error:'Choose a class and a valid teacher assignment type.'});
  const teacher=await one(supabase.from('users').select('id,role,status,school_id').eq('id',teacherId).maybeSingle());
  if(!teacher||teacher.role!=='teacher'||teacher.status!=='active'||Number(teacher.school_id)!==Number(klass.school_id))return res.status(400).json({error:'Choose an active teacher from this school.'});
  const assigned=await one(supabase.from('class_teacher_assignments').upsert({class_id:classId,teacher_id:teacherId,assignment_type:type,active:true,assigned_by:req.user.id},{onConflict:'class_id,teacher_id,assignment_type'}).select().single());
  await audit(req,'class_teacher_assigned',`teacher ${teacherId}, class ${classId}, ${type}`);res.status(201).json(assigned);
});
r.patch('/class-teachers/:id',async(req,res)=>{
  const assignmentId=id(req.params.id),active=!!req.body?.active,updated=await rows(supabase.from('class_teacher_assignments').update({active}).eq('id',assignmentId).select('id'));
  if(!updated.length)return res.status(404).json({error:'Teacher assignment not found.'});
  await audit(req,'class_teacher_assignment_changed',`assignment ${assignmentId}: ${active?'active':'inactive'}`);res.json({ok:true});
});

export default r;
