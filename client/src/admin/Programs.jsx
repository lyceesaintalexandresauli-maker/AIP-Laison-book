import {useEffect,useState} from 'react';
import {api} from '../api';
import {useA} from './text';
import {Err} from './parts';

export default function Programs(){
  const a=useA(),[programs,setPrograms]=useState([]),[structure,setStructure]=useState({schools:[],years:[],classes:[]}),[err,setErr]=useState(''),[ok,setOk]=useState('');
  const load=async()=>{try{const [p,s]=await Promise.all([api('/admin/ia/programs'),api('/admin/academic/structure')]);setPrograms(p.programs);setStructure(s)}catch(e){setErr(e.message)}};
  useEffect(()=>{load()},[]);
  const submit=async e=>{e.preventDefault();const form=e.currentTarget,body=Object.fromEntries(new FormData(form));try{await api('/admin/ia/programs',{method:'POST',body});form.reset();setOk(a.saved);await load()}catch(x){setErr(x.message)}};
  const assignClass=async(e,p)=>{e.preventDefault();try{await api(`/admin/ia/programs/${p.id}/classes`,{method:'POST',body:{class_id:new FormData(e.currentTarget).get('class_id')}});await load()}catch(x){setErr(x.message)}};
  const change=async(p,status)=>{try{await api(`/admin/ia/programs/${p.id}`,{method:'PATCH',body:{status}});await load()}catch(e){setErr(e.message)}};
  return <div className="admin-module"><header className="admin-module-header"><div><p className="overview-eyebrow">{a.nav_programs}</p><h2>{a.nav_programs}</h2><p>{a.programsSubtitle}</p></div></header><Err e={err}/>{ok&&<p className="okmsg">{ok}</p>}
    <section className="overview-panel"><h3>{a.createProgram}</h3><form className="admin-form-grid" onSubmit={submit}>
      <label>{a.school}<select name="school_id" required defaultValue=""><option value="">{a.selectSchool}</option>{structure.schools.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label>{a.selectYear}<select name="academic_year_id" required defaultValue=""><option value="">{a.selectYear}</option>{structure.years.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <label>{a.programName}<input name="name" required maxLength="160"/></label><label>{a.passMark}<input name="pass_mark" type="number" min="0" max="100" defaultValue="50"/></label><label>{a.startsOn}<input name="starts_on" type="date"/></label><label>{a.endsOn}<input name="ends_on" type="date"/></label><label>{a.status}<select name="status"><option value="draft">{a.draft}</option><option value="active">{a.active}</option></select></label><label className="wide">{a.description}<textarea name="description" rows="2" maxLength="5000"/></label><button className="btn">{a.create}</button>
    </form></section>
    <div className="company-grid">{programs.map(p=><article className="overview-panel" key={p.id}><div className="company-card-heading"><div><h3>{p.name}</h3><p>{p.school} · {p.academic_year}</p></div><span className={'badge '+(p.status==='active'?'active':'disabled')}>{a[p.status]||p.status}</span></div><p className="muted">{p.description||a.noDescription} · {a.passMark}: {p.pass_mark}%</p>
      <div className="program-class-list"><b>{a.classes}</b>{p.classes?.length?p.classes.map(c=><span key={c.id}>{c.name}{c.stream?' · '+c.stream:''} · {c.trade}</span>):<span>{a.noProgramClasses}</span>}</div>
      <form className="inline-form" onSubmit={e=>assignClass(e,p)}><select name="class_id" required defaultValue=""><option value="">{a.addEligibleClass}</option>{structure.classes.filter(c=>Number(c.academic_year_id)===Number(p.academic_year_id)).map(c=><option key={c.id} value={c.id}>{c.department} · {c.trade} · {c.name}{c.stream?' '+c.stream:''}</option>)}</select><button className="btn sm">{a.add}</button></form>
      <div className="record-actions"><button className="btn ghost sm" onClick={()=>change(p,p.status==='active'?'closed':'active')}>{p.status==='active'?a.closeProgram:a.activateProgram}</button></div></article>)}</div>
  </div>;
}
