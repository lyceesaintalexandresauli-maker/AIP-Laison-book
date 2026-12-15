import {useData,Err} from './parts';
import {useA} from './text';
import {useEffect,useState} from 'react';
import {api} from '../api';

const Metric=({label,value,tone,icon,onClick,viewDetails})=><button className={`overview-metric ${tone}`} onClick={onClick}>
  <span className="overview-metric-icon" aria-hidden="true">{icon}</span>
  <span className="overview-metric-label">{label}</span>
  <strong>{Number(value||0).toLocaleString()}</strong>
  <span className="overview-metric-link">{viewDetails} <span aria-hidden="true">→</span></span>
</button>;

export default function Overview({go}){
  const a=useA();const {d,err}=useData('/admin/overview');const [ia,setIa]=useState(null);
  useEffect(()=>{Promise.all([api('/admin/ia/programs'),api('/admin/ia/placements'),api('/admin/ia/placements?status=completed'),api('/admin/logbooks?status=submitted')]).then(([p,pl,done,l])=>setIa({programs:p.programs.filter(x=>x.status==='active').length,placements:pl.total||0,completed:done.total||0,pending:l.total||0})).catch(()=>setIa({programs:0,placements:0,completed:0,pending:0}))},[]);
  if(err)return <Err e={err}/>;if(!d)return <p className="overview-loading">{a.loading}</p>;
  const attention=[
    [d.attention.pendingTeachers,a.pendingTeachers,'users',{status:'pending'},'PT'],
    [d.attention.unverifiedSchools,a.unverifiedSchools,'schools',{},'US'],
    [d.attention.failedLogins24h,a.failedLogins,'activity',{action:'login_failed'},'FL']
  ].filter(([count])=>count>0);
  const u=d.users,x=d.activity,s=d.system;
  return <div className="admin-overview">
    <header className="overview-header">
      <div><p className="overview-eyebrow">{a.adminRole}</p><h2>{a.nav_overview}</h2><p className="overview-subtitle">{a.overviewSubtitle}</p></div>
      <div className="overview-live"><span className={s.maintenance?'warning':''}/> {a.liveSummary}</div>
    </header>

    <section className="overview-section" aria-labelledby="overview-accounts">
      <div className="overview-section-heading"><div><h3 id="overview-accounts">{a.accounts}</h3><p>{a.accountsSubtitle}</p></div></div>
      <div className="overview-metrics overview-account-metrics">
        <Metric label={a.learners} value={u.learners} tone="blue" icon="L" viewDetails={a.viewDetails} onClick={()=>go('learners')}/>
        <Metric label={a.teachers} value={u.teachers} tone="green" icon="T" viewDetails={a.viewDetails} onClick={()=>go('users',{role:'teacher'})}/>
        <Metric label={a.companies} value={u.companies} tone="violet" icon="C" viewDetails={a.viewDetails} onClick={()=>go('users',{role:'company'})}/>
        <Metric label={a.admins} value={u.admins} tone="amber" icon="A" viewDetails={a.viewDetails} onClick={()=>go('users',{role:'admin'})}/>
        <Metric label={a.disabled} value={u.disabled} tone="red" icon="!" viewDetails={a.viewDetails} onClick={()=>go('users',{status:'disabled'})}/>
      </div>
    </section>

    <section className="overview-section" aria-labelledby="overview-progress">
      <div className="overview-section-heading"><div><h3 id="overview-progress">{a.progress}</h3><p>{a.progressSubtitle}</p></div></div>
      <div className="overview-metrics overview-progress-metrics">
        <Metric label={a.schoolsN} value={x.schools} tone="blue" icon="S" viewDetails={a.viewDetails} onClick={()=>go('schools')}/>
        <Metric label={a.booksStarted} value={x.booksStarted} tone="green" icon="B" viewDetails={a.viewDetails} onClick={()=>go('reports')}/>
        <Metric label={a.withFinalMark} value={x.withFinalMark} tone="violet" icon="✓" viewDetails={a.viewDetails} onClick={()=>go('reports')}/>
        <Metric label={a.certIssued} value={x.certificates} tone="amber" icon="★" viewDetails={a.viewDetails} onClick={()=>go('certificates')}/>
      </div>
    </section>

    <section className="overview-section" aria-labelledby="overview-ia">
      <div className="overview-section-heading"><div><h3 id="overview-ia">{a.iaManagement}</h3><p>{a.iaManagementSubtitle}</p></div></div>
      <div className="overview-metrics overview-progress-metrics">
        <Metric label={a.activePrograms} value={ia?.programs} tone="blue" icon="P" viewDetails={a.viewDetails} onClick={()=>go('programs')}/>
        <Metric label={a.activePlacements} value={ia?.placements} tone="green" icon="A" viewDetails={a.viewDetails} onClick={()=>go('placements')}/>
        <Metric label={a.pendingReviews} value={ia?.pending} tone="amber" icon="R" viewDetails={a.viewDetails} onClick={()=>go('logbooks')}/>
        <Metric label={a.completedPlacements} value={ia?.completed} tone="violet" icon="✓" viewDetails={a.viewDetails} onClick={()=>go('assessments')}/>
      </div>
    </section>

    <div className="overview-panels">
      <section className="overview-panel" aria-labelledby="overview-attention">
        <div className="overview-panel-heading"><span className="overview-panel-icon attention-icon" aria-hidden="true">!</span><div><h3 id="overview-attention">{a.needsAttention}</h3><p>{a.attentionSubtitle}</p></div></div>
        {attention.length===0?<p className="overview-clear"><span aria-hidden="true">✓</span>{a.allClear}</p>:<div className="overview-attention-list">
          {attention.map(([count,label,tab,params,mark])=><div className="overview-attention-row" key={label}>
            <span className="overview-attention-mark" aria-hidden="true">{mark}</span><span className="overview-attention-label">{label}</span><strong>{Number(count).toLocaleString()}</strong>
            <button className="btn sm" onClick={()=>go(tab,params)}>{a.review}<span aria-hidden="true"> →</span></button>
          </div>)}
        </div>}
      </section>
      <section className="overview-panel" aria-labelledby="overview-system">
        <div className="overview-panel-heading"><span className={`overview-panel-icon ${s.maintenance?'system-warning':'system-ok'}`} aria-hidden="true">{s.maintenance?'!':'✓'}</span><div><h3 id="overview-system">{a.system}</h3><p>{a.systemSubtitle}</p></div></div>
        <div className="overview-system-rows">
          <div className="overview-system-row"><span className={`overview-state-dot ${s.maintenance?'warning':''}`}/><span>{s.maintenance?a.maintenanceOn:a.maintenanceOff}</span></div>
          <div className="overview-system-row"><span className={`overview-state-dot ${s.registrationOpen?'':'warning'}`}/><span>{s.registrationOpen?a.regOpen:a.regClosed}</span></div>
          <div className="overview-system-footer"><span>{a.uptime}: <strong>{s.uptimeHours}h</strong><span className="overview-system-divider">·</span>Node <strong>{s.node}</strong></span><button className="btn ghost sm" onClick={()=>go('settings')}>{a.manageSettings} <span aria-hidden="true">→</span></button></div>
        </div>
      </section>
    </div>

    <section className="overview-activity-strip" aria-label={a.activitySummary}>
      <div><span className="activity-strip-icon" aria-hidden="true">↗</span><span>{a.logins24}</span><strong>{Number(x.logins24||0).toLocaleString()}</strong></div>
      <div><span className="activity-strip-icon" aria-hidden="true">↻</span><span>{a.edited7}</span><strong>{Number(x.editedLast7Days||0).toLocaleString()}</strong></div>
      <button className="btn ghost sm" onClick={()=>go('activity')}>{a.viewActivity} <span aria-hidden="true">→</span></button>
    </section>
  </div>;
}
