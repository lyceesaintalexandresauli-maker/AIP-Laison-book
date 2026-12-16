import crypto from 'node:crypto';
import {Router} from 'express';
import ExcelJS from 'exceljs';
import {allRows,audit,rows} from './db.js';
import {supabase} from './supabase.js';
import {requireAuth} from './auth.js';

const numeric=value=>Number(value)||0;
const round=value=>Math.round(value*10)/10;

export async function schoolRows(district){
  const [schools,learners]=await Promise.all([
    allRows('schools','id,name,district'),
    allRows('users','id,school_id,role',query=>query.eq('role','learner'))
  ]);
  const learnerIds=learners.map(user=>user.id);
  const booksForLearners=learnerIds.length?await allRows('books','learner_id,days_recorded,hours,final_mark',query=>query.in('learner_id',learnerIds)):[];
  const userBySchool=new Map();
  for(const user of learners){
    if(!userBySchool.has(user.school_id))userBySchool.set(user.school_id,[]);
    userBySchool.get(user.school_id).push(user.id);
  }
  const bookByLearner=new Map(booksForLearners.map(book=>[book.learner_id,book]));
  return schools.filter(school=>!district||school.district===district).map(school=>{
    const schoolBooks=(userBySchool.get(school.id)||[]).map(id=>bookByLearner.get(id)).filter(Boolean);
    const finalMarks=schoolBooks.map(book=>numeric(book.final_mark)).filter(mark=>mark>0);
    return {
      id:school.id,name:school.name,district:school.district,learners:(userBySchool.get(school.id)||[]).length,
      started:schoolBooks.filter(book=>numeric(book.days_recorded)>0).length,
      marked:finalMarks.length,
      avg_hours:schoolBooks.length?round(schoolBooks.reduce((sum,book)=>sum+numeric(book.hours),0)/schoolBooks.length):null,
      avg_final:finalMarks.length?round(finalMarks.reduce((sum,mark)=>sum+mark,0)/finalMarks.length):null
    };
  }).sort((a,b)=>String(a.district||'').localeCompare(String(b.district||''))||a.name.localeCompare(b.name));
}

async function learnerRows(district){
  const [users,schools,books]=await Promise.all([
    allRows('users','id,name,email,role,school_id',query=>query.eq('role','learner')),
    allRows('schools','id,name,district'),
    allRows('books','learner_id,data,days_recorded,hours,eval_score,final_mark')
  ]);
  const schoolById=new Map(schools.map(school=>[school.id,school]));
  const bookByLearner=new Map(books.map(book=>[book.learner_id,book]));
  return users.map(user=>{
    const school=schoolById.get(user.school_id),book=bookByLearner.get(user.id);
    if(!book||district&&school?.district!==district)return null;
    return {
      name:user.name,email:user.email,school:school?.name??null,district:school?.district??null,
      trade:book.data?.l_trade??null,company:book.data?.c_name??null,
      days_recorded:book.days_recorded,hours:book.hours,eval_score:book.eval_score,final_mark:book.final_mark
    };
  }).filter(Boolean).sort((a,b)=>String(a.district||'').localeCompare(String(b.district||''))||String(a.school||'').localeCompare(String(b.school||''))||a.name.localeCompare(b.name));
}

const r=Router();
r.use(requireAuth(['admin']));
r.get('/',async(req,res)=>{
  const [schools,all] = await Promise.all([
    allRows('schools','district'),
    schoolRows(String(req.query.district||''))
  ]);
  const districts=[...new Set(schools.map(school=>school.district).filter(Boolean))].sort();
  res.json({districts,schools:all});
});
r.get('/export.xlsx',async(req,res)=>{
  const district=String(req.query.district||'');
  const workbook=new ExcelJS.Workbook();workbook.creator='IAP Liaison Book';workbook.created=new Date();
  const schoolsSheet=workbook.addWorksheet('Schools');
  schoolsSheet.columns=[['School','name',34],['District','district',16],['Learners','learners',10],['Started','started',10],['With final mark','marked',16],['Avg hours','avg_hours',11],['Avg final mark','avg_final',15]].map(([header,key,width])=>({header,key,width}));
  (await schoolRows(district)).forEach(row=>schoolsSheet.addRow(row));
  const learnersSheet=workbook.addWorksheet('Learners');
  learnersSheet.columns=[['Learner','name',26],['Email','email',30],['School','school',30],['District','district',16],['Trade','trade',20],['Company','company',26],['Days recorded','days_recorded',14],['Hours','hours',9],['Company evaluation /100','eval_score',22],['Final mark /100','final_mark',16]].map(([header,key,width])=>({header,key,width}));
  (await learnerRows(district)).forEach(row=>learnersSheet.addRow({...row,hours:numeric(row.hours),eval_score:numeric(row.eval_score),final_mark:numeric(row.final_mark)}));
  [schoolsSheet,learnersSheet].forEach(sheet=>{sheet.getRow(1).font={bold:true};sheet.views=[{state:'frozen',ySplit:1}]});
  await audit(req,'report_exported',district||'all');
  res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition','attachment; filename="iap-report.xlsx"');
  res.send(Buffer.from(await workbook.xlsx.writeBuffer()));
});
r.get('/audit',async(req,res)=>{
  const logs=await rows(supabase.from('audit_log').select('id,user_id,action,detail,ip,created_at').order('id',{ascending:false}).limit(50));
  const ids=[...new Set(logs.map(log=>log.user_id).filter(Boolean))];
  const users=ids.length?await rows(supabase.from('users').select('id,name').in('id',ids)):[];
  const names=new Map(users.map(user=>[user.id,user.name]));
  res.json({rows:logs.map(log=>({...log,name:names.get(log.user_id)||null}))});
});
export default r;

export const integration=Router();
integration.get('/summary',async(req,res)=>{
  const key=process.env.SCHOOL_API_KEY;
  const supplied=Buffer.from(String(req.headers['x-api-key']||'')),expected=Buffer.from(String(key||''));
  if(!key||supplied.length!==expected.length||!crypto.timingSafeEqual(supplied,expected))return res.status(401).json({error:'Invalid API key.'});
  res.json({generated_at:new Date().toISOString(),schools:await schoolRows(String(req.query.district||''))});
});
