import {useState} from 'react';
import {downloadFile} from '../api';
import {useA} from './text';
import {useData,qs,Err,Pager} from './parts';
export default function Reports(){
  const a=useA();const [dist,setDist]=useState('');const [view,setView]=useState('learners');const {d,err}=useData('/admin/reports?'+qs({district:dist}));const [m,setM]=useState('');
  const rows=d?.schools||[];
  return <><h2>{a.reportTitle}</h2><p className="sub"/>
    <div className="toolbar np" role="tablist" aria-label={a.reportTitle}>
      <button type="button" className={'btn'+(view==='learners'?'':' ghost')} role="tab" aria-selected={view==='learners'} onClick={()=>setView('learners')}>{a.learnerReports}</button>
      <button type="button" className={'btn'+(view==='teachers'?'':' ghost')} role="tab" aria-selected={view==='teachers'} onClick={()=>setView('teachers')}>{a.teacherReports}</button>
    </div>
    {view==='teachers'?<TeacherReports/>:<>
      <Err e={m||err}/>
      <div className="toolbar np"><select style={{width:'auto'}} value={dist} onChange={e=>setDist(e.target.value)}><option value="">{a.allDistricts}</option>{(d?.districts||[]).map(x=><option key={x}>{x}</option>)}</select>
        <button className="btn" onClick={()=>downloadFile('/admin/reports/export.xlsx?'+qs({district:dist}),'iap-report.xlsx').catch(e=>setM(e.message))}>{a.exportXlsx}</button>
        <button className="btn ghost" onClick={()=>window.print()}>{a.print}</button></div>
      {!d?<p>{a.loading}</p>:<div className="tw"><table><tbody><tr><th>{a.school}</th><th>{a.district}</th><th>{a.learnersCol}</th><th>{a.started}</th><th>{a.withFinalMark}</th><th>{a.avgHours}</th><th>{a.avgFinal}</th></tr>
        {rows.map((r,i)=><tr key={i}><td>{r.name}</td><td style={{fontWeight:400}}>{r.district||'–'}</td><td style={{fontWeight:400}}>{r.learners}</td><td style={{fontWeight:400}}>{r.started}</td><td style={{fontWeight:400}}>{r.marked}</td><td style={{fontWeight:400}}>{r.avg_hours??'–'}</td><td style={{fontWeight:400}}>{r.avg_final??'–'}</td></tr>)}</tbody></table></div>}
    </>}</>;
}

function TeacherReports(){
  const a=useA();const [page,setPage]=useState(1);const {d,err}=useData('/admin/reports/teacher-reports?'+qs({page}));
  const reports=d?.reports||[];
  return <section className="admin-teacher-reports">
    <p>{a.teacherReportsSubtitle}</p><Err e={err}/>
    {!d?<p>{a.loading}</p>:!reports.length?<p className="admin-empty">{a.noTeacherReports}</p>:<>
      <div className="tw"><table><thead><tr><th>{a.weekStarting}</th><th>{a.teacher}</th><th>{a.school}</th><th>{a.classesTaught}</th><th>{a.lessonsTaught}</th><th>{a.learnerProgress}</th><th>{a.challenges}</th><th>{a.supportNeeded}</th></tr></thead>
        <tbody>{reports.map(report=><tr key={report.id}>
          <td>{report.week_start}</td>
          <td>{report.teacher?.name||'–'}<small className="admin-report-secondary">{report.teacher?.email||''}</small></td>
          <td>{report.school?.name||'–'}</td>
          <td>{report.classes_taught}</td>
          <td>{report.lessons_taught}</td>
          <td>{report.learner_progress}</td>
          <td>{report.challenges||'–'}</td>
          <td>{report.support_needed||'–'}</td>
        </tr>)}</tbody></table></div>
      <Pager page={d.page} total={d.total} size={d.size} onPage={setPage}/>
    </>}
  </section>;
}
