import {useState,useEffect} from 'react';
import {api} from './api';
import {useT} from './i18n';
import PortalHeader from './PortalHeader';
import Supervision from './Supervision';
import TeacherReports from './TeacherReports';

export default function Dashboard({user,onOpen,onLogout}){
  const {t,tr}=useT();
  const [rows,setRows]=useState(null);
  const [err,setErr]=useState('');
  useEffect(()=>{api('/books').then(r=>setRows(r.learners)).catch(e=>setErr(e.message))},[]);
  const totalDays=(rows||[]).reduce((sum,learner)=>sum+(+learner.days_recorded||0),0);
  const totalHours=(rows||[]).reduce((sum,learner)=>sum+(+learner.hours||0),0);
  const completed=(rows||[]).filter(learner=>learner.final_mark!=null).length;
  return <SupervisorHub user={user} rows={rows} err={err} onOpen={onOpen} onLogout={onLogout} t={t} tr={tr} totalDays={totalDays} totalHours={totalHours} completed={completed}/>;
}

function SupervisorHub({user,rows,err,onOpen,onLogout,t,tr,totalDays,totalHours,completed}){
  const isCompany=user.role==='company';
  const roleLabel=isCompany?t.company:t.teacher;
  const dashboardLabel=tr(isCompany?'Company supervisor dashboard':'Teacher dashboard');
  const [query,setQuery]=useState('');
  const [mobileNavOpen,setMobileNavOpen]=useState(false);
  const search=query.trim().toLocaleLowerCase();
  const visible=(rows||[]).filter(learner=>!search||[learner.name,learner.email,learner.trade].some(value=>String(value||'').toLocaleLowerCase().includes(search)));
  const recent=[...(rows||[])].filter(learner=>learner.updated_at).sort((a,b)=>new Date(b.updated_at)-new Date(a.updated_at)).slice(0,5);
  const awaitingMark=(rows||[]).filter(learner=>learner.final_mark==null).length;
  const scrollToLearners=()=>{setMobileNavOpen(false);document.getElementById('teacher-learners')?.scrollIntoView({behavior:'smooth',block:'start'})};
  return <div className="app portal teacher-dashboard">
    <aside className={'side'+(mobileNavOpen?' mobile-open':'')}>
      <div className="flag"/>
      <div className="brand"><div className="brand-mark">IAP</div><h1>{t.title}</h1><p>{roleLabel}</p></div>
      <p className="teacher-menu-label">{tr('Menu')}</p>
      <nav aria-label={dashboardLabel}>
        <button className="nb on" aria-current="page"><svg className="teacher-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1z"/></svg><span>{tr('Dashboard')}</span></button>
        <button className="nb" onClick={scrollToLearners}><svg className="teacher-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M22 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75"/></svg><span>{t.myLearners}</span></button>
      </nav>
      <div className="who">{user.name}<small>{user.email}</small><button className="btn ghost" onClick={onLogout}>{t.logout}</button></div>
    </aside>
    {mobileNavOpen&&<button className="portal-sidebar-backdrop" type="button" aria-label={tr('Close navigation')} onClick={()=>setMobileNavOpen(false)}/>}
    <main className="main">
      <PortalHeader title={t.title} subtitle={t.myLearners+' · '+user.name} user={user} roleLabel={roleLabel} onLogout={onLogout} logoutLabel={t.logout} onMenuToggle={()=>setMobileNavOpen(open=>!open)} menuOpen={mobileNavOpen} menuLabel={tr('Open navigation')}/>
      <div className="teacher-heading-row">
        <div><span className="eyebrow">{dashboardLabel}</span><h2>{tr('Welcome back')}, {user.name}</h2><p>{t.myLearners}</p></div>
        <label className="teacher-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m16 16 4 4"/></svg><input aria-label={tr('Search learners')} placeholder={tr('Search learners')} value={query} onChange={event=>setQuery(event.target.value)}/></label>
      </div>
      <div className="stats teacher-stats">
        <div className="tile" style={{'--c':'#3656d4'}}><span>{t.myLearners}</span><b>{rows?.length??'–'}</b></div>
        <div className="tile" style={{'--c':'#3aa987'}}><span>{t.days}</span><b>{rows?totalDays:'–'}</b></div>
        <div className="tile" style={{'--c':'#e6a544'}}><span>{t.hoursShort}</span><b>{rows?totalHours:'–'}</b></div>
        <div className="tile" style={{'--c':'#6378c9'}}><span>{t.finalShort}</span><b>{rows?completed:'–'}</b></div>
      </div>
      <Supervision/>
      {user.role==='teacher'&&<TeacherReports/>}
      <div className="teacher-dashboard-grid">
        <section className="panel teacher-learners-panel" id="teacher-learners">
          <div className="panel-heading"><div><span className="eyebrow">{roleLabel}</span><h2>{t.myLearners}</h2></div>{rows&&<span className="result-count">{rows.length}</span>}</div>
          {err&&<p className="err" role="alert">{err}</p>}
          {!rows&&!err&&<p>{t.loading}</p>}
          {rows&&!visible.length&&<p>{search?tr('No learners match your search'):t.noLearners}</p>}
          {visible.length>0&&<div className="tw teacher-learners-table"><table><thead><tr><th>{t.learner}</th><th>{t.trade}</th><th>{t.days}</th><th>{t.hoursShort}</th><th>{t.finalShort}</th><th>{t.last}</th><th></th></tr></thead>
            <tbody>{visible.map(learner=><tr key={learner.id}>
              <td><div className="teacher-learner-cell"><span className="avatar">{String(learner.name||'?').trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase()}</span><span><b>{learner.name}</b><small>{learner.email}</small></span></div></td>
              <td>{learner.trade||'–'}</td><td>{learner.days_recorded}</td><td>{+learner.hours}</td><td>{+learner.final_mark||'–'}</td>
              <td>{learner.updated_at?new Date(learner.updated_at).toLocaleDateString():'–'}</td><td><button className="btn sm" onClick={()=>onOpen(learner)}>{t.open}</button></td>
            </tr>)}</tbody></table></div>}
        </section>
        <aside className="teacher-widgets">
          <section className="panel">
            <div className="panel-heading"><div><span className="eyebrow">{t.activity}</span><h2>{t.activity}</h2></div></div>
            {!recent.length?<p className="teacher-muted">{tr('No recent learner activity')}</p>:<ul className="teacher-activity-list">{recent.map(learner=><li key={learner.id}>
              <span className="teacher-activity-dot"/>
              <span><b>{learner.name}</b><small>{learner.trade||t.learner} · {new Date(learner.updated_at).toLocaleDateString()}</small></span>
            </li>)}</ul>}
          </section>
          <section className="panel teacher-follow-up">
            <span className="eyebrow">{tr('Needs follow-up')}</span>
            <strong>{rows?awaitingMark:'–'}</strong>
            <p>{tr('Learners without a final mark')}</p>
          </section>
        </aside>
      </div>
    </main>
  </div>;
}
