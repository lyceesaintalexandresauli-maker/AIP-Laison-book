import {useEffect,useState} from 'react';
import {api} from './api';
import {useT} from './i18n';

const emptyReport={classes_taught:'',lessons_taught:'',learner_progress:'',challenges:'',support_needed:''};

function currentWeekStart(){
  const date=new Date();
  date.setHours(0,0,0,0);
  date.setDate(date.getDate()-((date.getDay()+6)%7));
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}

export default function TeacherReports(){
  const {t}=useT();
  const [reports,setReports]=useState([]);
  const [weekStart,setWeekStart]=useState(currentWeekStart);
  const [form,setForm]=useState(emptyReport);
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const load=()=>api('/teacher-reports').then(result=>{
    setReports(result.reports);
    setError('');
  }).catch(e=>setError(e.message)).finally(()=>setLoading(false));
  useEffect(()=>{load()},[]);
  useEffect(()=>{
    const existing=reports.find(report=>report.week_start===weekStart);
    setForm(existing?{
      classes_taught:existing.classes_taught||'',
      lessons_taught:existing.lessons_taught||'',
      learner_progress:existing.learner_progress||'',
      challenges:existing.challenges||'',
      support_needed:existing.support_needed||''
    }:emptyReport);
  },[reports,weekStart]);
  const update=event=>setForm(current=>({...current,[event.target.name]:event.target.value}));
  const submit=async event=>{
    event.preventDefault();
    setSaving(true);setError('');setMessage('');
    try{
      await api('/teacher-reports',{method:'POST',body:{...form,week_start:weekStart}});
      await load();
      setMessage(t.teacherReportSaved);
    }catch(e){setError(e.message)}
    finally{setSaving(false)}
  };
  return <section className="panel teacher-report-panel">
    <div className="panel-heading"><div><span className="eyebrow">{t.teacherReportTitle}</span><h2>{t.teacherReportTitle}</h2><p>{t.teacherReportSubtitle}</p></div></div>
    {error&&<p className="err" role="alert">{error}</p>}
    {message&&<p className="okmsg" role="status">{message}</p>}
    <form className="teacher-report-form" onSubmit={submit}>
      <label>{t.weekStarting}<input type="date" value={weekStart} onChange={event=>{setWeekStart(event.target.value);setMessage('')}} required/></label>
      <label>{t.classesTaught}<textarea name="classes_taught" value={form.classes_taught} onChange={update} maxLength="1000" required/></label>
      <label>{t.lessonsTaught}<textarea name="lessons_taught" value={form.lessons_taught} onChange={update} maxLength="5000" required/></label>
      <label>{t.learnerProgress}<textarea name="learner_progress" value={form.learner_progress} onChange={update} maxLength="5000" required/></label>
      <label>{t.challenges}<textarea name="challenges" value={form.challenges} onChange={update} maxLength="5000"/></label>
      <label>{t.supportNeeded}<textarea name="support_needed" value={form.support_needed} onChange={update} maxLength="5000"/></label>
      <button className="btn" disabled={saving}>{saving?t.saving:t.saveWeeklyReport}</button>
    </form>
    <div className="teacher-report-history">
      <h3>{t.reportHistory}</h3>
      {loading?<p>{t.loading}</p>:!reports.length?<p>{t.noTeacherReports}</p>:<ul>{reports.slice(0,8).map(report=><li key={report.id}>
        <button type="button" className="btn ghost sm" onClick={()=>{setWeekStart(report.week_start);setMessage('')}}>{report.week_start}</button>
        <span>{report.classes_taught}</span>
      </li>)}</ul>}
    </div>
  </section>;
}
