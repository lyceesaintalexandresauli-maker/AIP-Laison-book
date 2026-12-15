import {one,rows} from './db.js';
import {supabase} from './supabase.js';

const ROLE_PERMISSIONS={
  admin:['academic:manage','companies:manage','programs:manage','placements:manage','logbooks:manage','logbooks:read','logbooks:review','assessments:manage','assessments:read','assessments:write','certificates:manage'],
  teacher:['placements:read','logbooks:read','logbooks:review','assessments:read','assessments:write','certificates:issue'],
  company:['placements:read','logbooks:read','logbooks:review','assessments:read','assessments:write'],
  learner:['placements:read','logbooks:read','logbooks:write']
};

export function hasPermission(role,permission){
  return role==='admin'||(ROLE_PERMISSIONS[role]||[]).includes(permission);
}

export const requirePermission=permission=>(req,res,next)=>{
  if(!hasPermission(req.user?.role,permission))return res.status(403).json({error:'You are not allowed to do this.'});
  next();
};

export async function placementAccess(user,placementId){
  const placement=await one(supabase.from('placements').select('id,program_id,enrollment_id,company_id,coordinator_user_id,company_supervisor_user_id,status,starts_on,ends_on,progress').eq('id',placementId).maybeSingle());
  if(!placement)return null;
  if(user.role==='admin')return {placement};
  const enrollment=await one(supabase.from('student_enrollments').select('id,student_id,class_id,academic_year_id,status').eq('id',placement.enrollment_id).maybeSingle());
  if(!enrollment)return null;
  if(user.role==='learner'&&Number(enrollment.student_id)===Number(user.id))return {placement,enrollment};
  if(user.role==='company'&&Number(placement.company_supervisor_user_id)===Number(user.id)){
    const supervisor=await one(supabase.from('company_supervisors').select('id').eq('company_id',placement.company_id).eq('user_id',user.id).eq('active',true).maybeSingle());
    if(supervisor)return {placement,enrollment};
  }
  if(user.role==='teacher'){
    const assignment=await one(supabase.from('class_teacher_assignments').select('id').eq('class_id',enrollment.class_id).eq('teacher_id',user.id).eq('active',true).maybeSingle());
    if(assignment)return {placement,enrollment};
  }
  return null;
}

export async function placementsForUser(user){
  if(user.role==='admin')return rows(supabase.from('placements').select('*').order('assigned_at',{ascending:false}));
  if(user.role==='company'){
    const assignments=await rows(supabase.from('company_supervisors').select('company_id').eq('user_id',user.id).eq('active',true));
    const companyIds=[...new Set(assignments.map(row=>row.company_id))];
    return companyIds.length?rows(supabase.from('placements').select('*').eq('company_supervisor_user_id',user.id).in('company_id',companyIds).order('assigned_at',{ascending:false})):[];
  }
  if(user.role==='learner'){
    const enrollments=await rows(supabase.from('student_enrollments').select('id').eq('student_id',user.id));
    const ids=enrollments.map(row=>row.id);
    return ids.length?rows(supabase.from('placements').select('*').in('enrollment_id',ids).order('assigned_at',{ascending:false})):[];
  }
  if(user.role==='teacher'){
    const assignments=await rows(supabase.from('class_teacher_assignments').select('class_id').eq('teacher_id',user.id).eq('active',true));
    const classIds=[...new Set(assignments.map(row=>row.class_id))];
    if(!classIds.length)return [];
    const enrollments=await rows(supabase.from('student_enrollments').select('id').in('class_id',classIds));
    const enrollmentIds=enrollments.map(row=>row.id);
    const assigned=enrollmentIds.length?await rows(supabase.from('placements').select('*').in('enrollment_id',enrollmentIds)):[];
    return assigned.sort((a,b)=>String(b.assigned_at).localeCompare(String(a.assigned_at)));
  }
  return [];
}
