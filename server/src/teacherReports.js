import {Router} from 'express';
import {audit,allRows,one} from './db.js';
import {supabase} from './supabase.js';
import {requireAuth} from './auth.js';
import {page} from './adminRules.js';
import {normalizeTeacherReport} from './teacherReportRules.js';

const teacher=Router(),admin=Router();
teacher.use(requireAuth(['teacher']));
admin.use(requireAuth(['admin']));

teacher.get('/',async(req,res)=>{
  const reports=await allRows('teacher_reports','*',query=>query.eq('teacher_id',req.user.id).order('week_start',{ascending:false}));
  res.json({reports});
});

teacher.post('/',async(req,res)=>{
  const {report,error}=normalizeTeacherReport(req.body);
  if(error)return res.status(400).json({error});
  const saved=await one(supabase.from('teacher_reports').upsert({
    teacher_id:req.user.id,
    school_id:req.user.school_id,
    ...report,
    updated_at:new Date().toISOString()
  },{onConflict:'teacher_id,week_start'}).select().single());
  await audit(req,'teacher_weekly_report_saved',report.week_start);
  res.json({report:saved});
});

admin.get('/',async(req,res)=>{
  const paging=page(req.query,50);
  const response=await supabase.from('teacher_reports').select('*',{count:'exact'}).order('week_start',{ascending:false}).order('id',{ascending:false}).range(paging.offset,paging.offset+paging.limit-1);
  if(response.error)throw response.error;
  const reports=response.data||[];
  const teacherIds=[...new Set(reports.map(report=>report.teacher_id))];
  const schoolIds=[...new Set(reports.map(report=>report.school_id).filter(Boolean))];
  const [teachers,schools]=await Promise.all([
    teacherIds.length?allRows('users','id,name,email',q=>q.in('id',teacherIds)):[],
    schoolIds.length?allRows('schools','id,name',q=>q.in('id',schoolIds)):[]
  ]);
  const teacherById=new Map(teachers.map(user=>[String(user.id),user]));
  const schoolById=new Map(schools.map(school=>[String(school.id),school]));
  res.json({
    reports:reports.map(report=>({...report,teacher:teacherById.get(String(report.teacher_id))||null,school:schoolById.get(String(report.school_id))||null})),
    total:response.count||0,page:paging.page,size:paging.limit
  });
});

export {teacher as teacherReportRouter,admin as adminTeacherReportRouter};
