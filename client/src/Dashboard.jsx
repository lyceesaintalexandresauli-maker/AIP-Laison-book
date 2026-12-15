import {useMemo,useState,useEffect} from 'react';
import {api} from './api';
import {useT} from './i18n';
import LangSwitch from './LangSwitch';
import Supervision from './Supervision';
export default function Dashboard({user,onOpen,onLogout}){
  const {t}=useT();
  const [rows,setRows]=useState(null);const [err,setErr]=useState('');
  const [query,setQuery]=useState('');
  const [activeSection,setActiveSection]=useState('overview');
  useEffect(()=>{api('/books').then(r=>setRows(r.learners)).catch(e=>setErr(e.message))},[]);
  const metrics=useMemo(()=>{
    const list=rows||[];
    const hours=list.reduce((sum,l)=>sum+(+l.hours||0),0);
    const finalMarks=list.map(l=>+l.final_mark).filter(v=>Number.isFinite(v)&&v>0);
    const averageFinal=finalMarks.length?Math.round(finalMarks.reduce((sum,v)=>sum+v,0)/finalMarks.length):0;
    const started=list.filter(l=>(+l.days_recorded||0)>0||(+l.hours||0)>0).length;
    return {count:list.length,started,hours:Math.round(hours),averageFinal};
  },[rows]);
  const filtered=useMemo(()=>{
    const needle=query.trim().toLowerCase();
    if(!needle)return rows||[];
    return (rows||[]).filter(l=>`${l.name||''} ${l.email||''} ${l.trade||''}`.toLowerCase().includes(needle));
  },[rows,query]);
  const activity=(rows||[]).slice(0,7);
  const maxHours=Math.max(1,...activity.map(l=>+l.hours||0));
  const initials=(user.name||user.email||'U').split(/\s+/).map(x=>x[0]).join('').slice(0,2).toUpperCase();
  const goSection=id=>{
    setActiveSection(id);
    document.getElementById(id)?.scrollIntoView({behavior:'smooth',block:'start'});
  };
  return <div className="user-dashboard app">
    <aside className="side user-side np">
      <div className="flag"/>
      <div className="brand"><h1>{t.title}</h1><p>{t.sub}</p></div>
      <nav className="user-nav" aria-label="Dashboard">
        <button className={'nb'+(activeSection==='overview'?' on':'')} onClick={()=>goSection('overview')}><span className="n">▦</span><span>{t.overview||'Overview'}</span></button>
        <button className={'nb'+(activeSection==='learners'?' on':'')} onClick={()=>goSection('learners')}><span className="n">♙</span><span>{t.learners||t.myLearners}</span></button>
        <button className={'nb'+(activeSection==='activity'?' on':'')} onClick={()=>goSection('activity')}><span className="n">↗</span><span>{t.activity||'Activity'}</span></button>
        <button className="nb" onClick={onLogout}><span className="n">⏻</span><span>{t.logout}</span></button>
      </nav>
      <div className="who">{user.name}<small>{user.role==='teacher'?t.teacher:t.company}</small></div>
    </aside>
    <main className="main user-main" id="overview">
      <header className="user-toolbar">
        <div>
          <p className="user-kicker">{t.dashboard||'Dashboard'}</p>
          <h2>{t.myLearners}</h2>
        </div>
        <div className="user-tools">
          <label className="user-search">
            <span aria-hidden="true">⌕</span>
            <input value={query} onChange={e=>setQuery(e.target.value)} placeholder={t.searchLearners||'Search learners'} aria-label={t.searchLearners||'Search learners'}/>
          </label>
          <LangSwitch/>
          <div className="user-avatar" title={user.email}>{initials}</div>
        </div>
      </header>
      {err&&<p className="err" role="alert">{err}</p>}
      <Supervision/>
      {!rows&&!err&&<p className="user-loading">{t.loading}</p>}
      {rows&&<>
        <section className="user-metrics" id="activity">
          <article className="metric-card metric-blue"><span>{t.learners||t.myLearners}</span><strong>{metrics.count}</strong><small>{metrics.started} {t.started||'started'}</small></article>
          <article className="metric-card metric-green"><span>{t.hoursShort}</span><strong>{metrics.hours}<small> h</small></strong><small>{t.allLearners||'Across all learners'}</small></article>
          <article className="metric-card metric-yellow"><span>{t.finalShort}</span><strong>{metrics.averageFinal}<small>/100</small></strong><small>{t.average||'Average'}</small></article>
          <article className="metric-card metric-navy"><span>{t.days}</span><strong>{metrics.count?rows.reduce((sum,l)=>sum+(+l.days_recorded||0),0):0}</strong><small>{t.records||'Recorded entries'}</small></article>
        </section>
        <section className="user-insights">
          <article className="insight-card activity-card">
            <div className="insight-heading"><div><p>{t.progress||'Progress'}</p><h3>{t.learningActivity||'Learning activity'}</h3></div><span className="insight-period">{t.thisWeek||'Hours'}</span></div>
            {activity.length?<div className="activity-chart" aria-label={t.learningActivity||'Learning activity'}>
              {activity.map(l=>{const hours=+l.hours||0;return <div className="activity-column" key={l.id} title={`${l.name}: ${hours} h`}>
                <span className="activity-value">{hours}</span><div className="activity-track"><div className="activity-bar" style={{height:`${Math.max(8,Math.round(hours/maxHours*100))}%`}}/></div><span className="activity-label">{(l.name||'?').trim().split(/\s+/)[0].slice(0,8)}</span>
              </div>})}
            </div>:<p className="empty-inline">{t.noLearners}</p>}
          </article>
          <article className="insight-card performance-card">
            <div className="insight-heading"><div><p>{t.overall||'Overall'}</p><h3>{t.performance||'Performance'}</h3></div></div>
            <div className="performance-ring" style={{'--score':`${metrics.averageFinal*3.6}deg`}}>
              <div><strong>{metrics.averageFinal}%</strong><span>{t.average||'Average'}</span></div>
            </div>
            <div className="performance-summary"><span><i className="dot green"/>{t.started||'Started'} <b>{metrics.started}</b></span><span><i className="dot yellow"/>{t.finalMark||'Final mark'} <b>{rows.filter(l=>+l.final_mark>0).length}</b></span></div>
          </article>
        </section>
        <section className="learner-section" id="learners">
          <div className="learner-heading"><div><p>{t.records||'Records'}</p><h3>{t.myLearners}</h3></div><span>{filtered.length} {t.total||'total'}</span></div>
          {!filtered.length&&<p className="empty-state">{query?t.noSearchResults||'No matching learners':t.noLearners}</p>}
          {!!filtered.length&&<div className="learner-list">
            {filtered.map(l=>{
              const mark=+l.final_mark||0;
              const score=mark>0?Math.min(100,Math.round(mark)):Math.min(100,Math.round(((+l.hours||0)/80)*100));
              const status=mark>0?(t.completed||'Completed'):score>20?(t.inProgress||'In progress'):(t.notStarted||'Not started');
              const date=l.updated_at?new Date(l.updated_at).toLocaleDateString():'–';
              return <button className="learner-row" key={l.id} onClick={()=>onOpen(l)} type="button">
                <span className="learner-avatar">{(l.name||'?').split(/\s+/).map(x=>x[0]).join('').slice(0,2).toUpperCase()}</span>
                <span className="learner-main"><b>{l.name}</b><small>{l.email}</small></span>
                <span className="learner-trade"><small>{t.trade}</small><b>{l.trade||'–'}</b></span>
                <span className="learner-hours"><small>{t.hoursShort}</small><b>{+l.hours||0}</b></span>
                <span className="learner-progress"><small>{status}</small><span className="progress-track"><i style={{width:`${score}%`}}/></span></span>
                <span className="learner-mark"><small>{t.finalShort}</small><b>{mark||'–'}</b></span>
                <span className="learner-date"><small>{t.last}</small><b>{date}</b></span>
                <span className="learner-open" aria-label={t.open}>→</span>
              </button>;
            })}
          </div>}
        </section>
      </>}
    </main>
  </div>;
}
