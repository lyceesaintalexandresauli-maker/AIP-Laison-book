import {useEffect,useState} from 'react';
import {api} from '../api';
import {useA} from './text';
import {Err} from './parts';

const blank={schools:[],years:[],departments:[],trades:[],classes:[],teachers:[],assignments:[]};
export default function Academic(){
  const a=useA();const [schoolId,setSchoolId]=useState('');const [tab,setTab]=useState('structure');const [data,setData]=useState(blank);const [enrollments,setEnrollments]=useState([]);const [students,setStudents]=useState([]);const [selectedClassId,setSelectedClassId]=useState('');const [err,setErr]=useState('');const [ok,setOk]=useState('');
  const load=async()=>{setErr('');try{const [structure,placed]=await Promise.all([api('/admin/academic/structure'+(schoolId?'?school_id='+schoolId:'')),api('/admin/academic/enrollments'+(schoolId?'?school_id='+schoolId:''))]);setData(structure);setEnrollments(placed.rows)}catch(e){setErr(e.message)}};
  useEffect(()=>{load();setSelectedClassId('')},[schoolId]);
  const flash=message=>{setOk(message);setTimeout(()=>setOk(''),2500)};
  const submit=async(e,path,fields)=>{e.preventDefault();setErr('');setOk('');const form=e.currentTarget,body=Object.fromEntries(new FormData(form));try{await api(path,{method:'POST',body});form.reset();await load();flash(a.saved)}catch(x){setErr(x.message)}};
  const setActive=async(path,active)=>{try{await api(path,{method:'PATCH',body:{active:!active}});await load()}catch(e){setErr(e.message)}};
  useEffect(()=>{const selected=data.classes.find(c=>String(c.id)===selectedClassId);if(!selected){setStudents([]);return}const year=data.years.find(y=>Number(y.id)===Number(selected.academic_year_id));if(!year)return;const scope=schoolId?'school_id='+schoolId+'&':'';api('/admin/academic/students?'+scope+'academic_year_id='+year.id).then(r=>setStudents(r.students)).catch(e=>setErr(e.message))},[schoolId,selectedClassId,data.classes,data.years]);
  const chooseSchool=<label>{a.schoolScope}<select value={schoolId} onChange={e=>setSchoolId(e.target.value)}><option value="">{a.allSchools}</option>{data.schools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>;
  const toggle=(item,path)=> <button type="button" className={'btn sm '+(item.active?'ghost':'')} onClick={()=>setActive(path,item.active)}>{item.active?a.inactive:a.active}</button>;
  return <div className="admin-module">
    <header className="admin-module-header"><div><p className="overview-eyebrow">{a.nav_academic}</p><h2>{a.nav_academic}</h2><p>{a.academicSubtitle}</p></div>{chooseSchool}</header>
    <div className="admin-module-tabs" role="tablist">{[['structure',a.structure],['enrollments',a.enrollments],['assignments',a.assignments]].map(([key,label])=><button type="button" role="tab" aria-selected={tab===key} className={tab===key?'on':''} key={key} onClick={()=>setTab(key)}>{label}</button>)}</div>
    <Err e={err}/>{ok&&<p className="okmsg">{ok}</p>}
    {tab==='structure'&&<div className="academic-grid">
      <section className="overview-panel"><h3>{a.academicYears}</h3><form className="academic-form" onSubmit={e=>submit(e,'/admin/academic/academic-years')}>
        <label>{a.schoolScope}<select name="school_id" required defaultValue=""><option value="" disabled>{a.selectSchool}</option>{data.schools.filter(s=>!schoolId||String(s.id)===schoolId).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label>{a.yearName}<input name="name" required placeholder="2026–2027"/></label><label>{a.startsOn}<input type="date" name="starts_on"/></label><label>{a.endsOn}<input type="date" name="ends_on"/></label><button className="btn sm">{a.create}</button></form>
        <div className="academic-records">{data.years.map(y=><div className="academic-record" key={y.id}><span><b>{y.name}</b><small>{data.schools.find(s=>Number(s.id)===Number(y.school_id))?.name} · {a[y.status]||y.status}</small></span><button className="btn ghost sm" onClick={()=>api('/admin/academic/academic-years/'+y.id,{method:'PATCH',body:{status:y.status==='active'?'closed':'active'}}).then(load).catch(e=>setErr(e.message))}>{y.status==='active'?a.closed:a.active}</button></div>)}</div>
      </section>
      <section className="overview-panel"><h3>{a.departments}</h3><form className="academic-form" onSubmit={e=>submit(e,'/admin/academic/departments')}>
        <label>{a.schoolScope}<select name="school_id" required defaultValue=""><option value="" disabled>{a.selectSchool}</option>{data.schools.filter(s=>!schoolId||String(s.id)===schoolId).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label>{a.departmentName}<input name="name" required/></label><label>{a.code}<input name="code" maxLength="32"/></label><button className="btn sm">{a.create}</button></form>
        <div className="academic-records">{data.departments.map(d=><div className="academic-record" key={d.id}><span><b>{d.name}</b><small>{d.code||'—'} · {data.schools.find(s=>Number(s.id)===Number(d.school_id))?.name}</small></span>{toggle(d,'/admin/academic/departments/'+d.id)}</div>)}</div>
      </section>
      <section className="overview-panel"><h3>{a.trades}</h3><form className="academic-form" onSubmit={e=>submit(e,'/admin/academic/trades')}>
        <label>{a.selectDepartment}<select name="department_id" required defaultValue=""><option value="" disabled>{a.selectDepartment}</option>{data.departments.filter(d=>d.active).map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label><label>{a.tradeName}<input name="name" required/></label><label>{a.code}<input name="code" maxLength="32"/></label><button className="btn sm">{a.create}</button></form>
        <div className="academic-records">{data.trades.map(t=><div className="academic-record" key={t.id}><span><b>{t.name}</b><small>{data.departments.find(d=>Number(d.id)===Number(t.department_id))?.name} · {t.code||'—'}</small></span>{toggle(t,'/admin/academic/trades/'+t.id)}</div>)}</div>
      </section>
      <section className="overview-panel"><h3>{a.classes}</h3><form className="academic-form" onSubmit={e=>submit(e,'/admin/academic/classes')}>
        <label>{a.selectTrade}<select name="trade_id" required defaultValue=""><option value="" disabled>{a.selectTrade}</option>{data.trades.filter(t=>t.active).map(t=><option key={t.id} value={t.id}>{data.departments.find(d=>Number(d.id)===Number(t.department_id))?.name} · {t.name}</option>)}</select></label><label>{a.selectYear}<select name="academic_year_id" required defaultValue=""><option value="" disabled>{a.selectYear}</option>{data.years.filter(y=>y.status!=='closed').map(y=><option key={y.id} value={y.id}>{y.name}</option>)}</select></label><label>{a.className}<input name="name" required placeholder="Level 5"/></label><label>{a.stream}<input name="stream" placeholder="A"/></label><button className="btn sm">{a.create}</button></form>
        <div className="academic-records">{data.classes.map(c=><div className="academic-record" key={c.id}><span><b>{c.name}{c.stream?' · '+c.stream:''}</b><small>{c.department} · {c.trade} · {c.academic_year}</small></span>{toggle(c,'/admin/academic/classes/'+c.id)}</div>)}</div>
      </section>
    </div>}
    {tab==='enrollments'&&<div className="grid2c">
      <section className="overview-panel"><h3>{a.enroll}</h3><form className="academic-form" onSubmit={e=>submit(e,'/admin/academic/enrollments')}>
        <label>{a.selectClass}<select name="class_id" required value={selectedClassId} onChange={e=>setSelectedClassId(e.target.value)}><option value="" disabled>{a.selectClass}</option>{data.classes.filter(c=>c.active).map(c=><option key={c.id} value={c.id}>{c.department} · {c.trade} · {c.name}{c.stream?' '+c.stream:''} · {c.academic_year}</option>)}</select></label>
        <label>{a.selectStudent}<select name="student_id" required defaultValue=""><option value="" disabled>{a.selectStudent}</option>{students.map(s=><option key={s.id} value={s.id}>{s.name} · {s.email}</option>)}</select></label><button className="btn sm">{a.enroll}</button><small>{a.enrollmentHelp}</small></form>
      </section>
      <section className="overview-panel"><h3>{a.registeredEnrollments}</h3><div className="academic-records">{enrollments.map(e=><div className="academic-record" key={e.id}><span><b>{e.student?.name}</b><small>{e.class?.department} · {e.class?.trade} · {e.class?.name} · {e.academic_year} · {a[e.status]||e.status}</small></span><button className="btn ghost sm" onClick={()=>api('/admin/academic/enrollments/'+e.id,{method:'PATCH',body:{status:e.status==='active'?'withdrawn':'active'}}).then(load).catch(x=>setErr(x.message))}>{e.status==='active'?a.withdraw:a.restore}</button></div>)}</div></section>
    </div>}
    {tab==='assignments'&&<div className="grid2c">
      <section className="overview-panel"><h3>{a.assignments}</h3><form className="academic-form" onSubmit={e=>submit(e,'/admin/academic/classes/'+new FormData(e.currentTarget).get('class_id')+'/teachers')}>
        <label>{a.selectClass}<select name="class_id" required defaultValue=""><option value="" disabled>{a.selectClass}</option>{data.classes.filter(c=>c.active).map(c=><option key={c.id} value={c.id}>{c.department} · {c.trade} · {c.name} {c.stream}</option>)}</select></label>
        <label>{a.selectTeacher}<select name="teacher_id" required defaultValue=""><option value="" disabled>{a.selectTeacher}</option>{data.teachers.map(t=><option key={t.id} value={t.id}>{t.name} · {t.email}</option>)}</select></label>
        <label>{a.assignmentType}<select name="assignment_type"><option value="teacher">{a.classTeacher}</option><option value="coordinator">{a.coordinator}</option></select></label><button className="btn sm">{a.create}</button>
      </form></section>
      <section className="overview-panel"><h3>{a.assignments}</h3><div className="academic-records">{data.assignments.map(x=><div className="academic-record" key={x.id}><span><b>{x.teacher?.name||'—'}</b><small>{data.classes.find(c=>Number(c.id)===Number(x.class_id))?.name} · {a[x.assignment_type==='coordinator'?'coordinator':'classTeacher']}</small></span><button className="btn ghost sm" onClick={()=>api('/admin/academic/class-teachers/'+x.id,{method:'PATCH',body:{active:!x.active}}).then(load).catch(e=>setErr(e.message))}>{x.active?a.inactive:a.active}</button></div>)}</div></section>
    </div>}
  </div>;
}
