import {useState} from 'react';
import {Ctx} from './ui';
import {useStore} from './store';
import {calc} from './scoring';
import {useT} from './i18n';
import PortalHeader from './PortalHeader';
import {Profile,Competences,Attendance,Weekly,Evaluation,Visit,SelfAssessment,Interview,Certificate} from './sections';
const pages=[Profile,Competences,Attendance,Weekly,Evaluation,Visit,SelfAssessment,Interview,Certificate];
export default function Book({path,title,role,onBack,onLogout}){
  const {t}=useT();
  const tabs=t.tabs;
  const label={loading:t.loading,saving:t.saving,saved:t.saved,error:t.error,offline:t.offline};
  const store=useStore(path,role,viewerId);
  const {S,status}=store;
  const isLearner=role==='learner';
  const isStudentView=isLearner||role==='teacher'||role==='company';
  const viewerRoleLabel=isLearner?t.learner:role==='teacher'?t.teacher:t.company;
  const learnerName=isLearner?(S.l_name||user.name||title||t.learner):(S.l_name||title||t.learner);
  const c=calc(S);
  const [tab,setTab]=useState(()=>{try{return +localStorage.getItem('iapTab')||0}catch(e){return 0}});
  const go=i=>{setTab(i);try{localStorage.setItem('iapTab',i)}catch(e){}window.scrollTo(0,0)};
  const Page=pages[tab];
  const tiles=[[t.days,c.att.n,'','#1f4e9c'],[t.hours,c.T,'h','#0a8f4a'],[t.eval,Math.round(c.tot),'/100','#fad201'],[t.final,Math.round(c.final),'/100','#0f2a5c']];
  if(status==='loading')return <p style={{padding:24}}>{t.loading}</p>;
  return <Ctx.Provider value={{...store,role}}>
    <div className={'app portal book-app'+(isStudentView?' learner-book':'')}>
      <aside className={'side'+(isStudentView?' learner-side':'')+(mobileNavOpen?' mobile-open':'')}>
        <div className="flag"/>
        <div className="brand"><div className="brand-mark">IAP</div><h1>{t.title}</h1><p>{t.sub}</p></div>
        <nav aria-label={isStudentView?t.studentDetails:undefined}>{tabs.map((label,i)=><button key={label} className={'nb'+(i===tab?' on':'')} aria-current={i===tab?'page':undefined} onClick={()=>go(i)}>{isStudentView?<BookIcon index={i}/>:<span className="n">{i+1}</span>}<span>{label}</span></button>)}</nav>
        <div className="who">{isStudentView?learnerName:(S.l_name||title||'Learner not set')}<small>{isLearner?user.email:(S.l_trade||'Add details in Profile')}</small>{isLearner&&<button className="btn ghost" onClick={onLogout}>{t.logout}</button>}</div>
      </aside>
      {mobileNavOpen&&<button className="portal-sidebar-backdrop" type="button" aria-label={tr('Close navigation')} onClick={()=>setMobileNavOpen(false)}/>}
      <main className="main">
        <PortalHeader title={isStudentView?t.studentDetails:(title||S.l_name||t.title)} subtitle={isStudentView?learnerName+' · '+viewerRoleLabel:title?t.sub:user.name+' · '+t.company} user={user} roleLabel={viewerRoleLabel} onLogout={onLogout} logoutLabel={t.logout} onMenuToggle={()=>setMobileNavOpen(open=>!open)} menuOpen={mobileNavOpen} menuLabel={tr('Open navigation')}/>
        {isStudentView&&<div className="learner-profile-card">
          <div className="learner-profile-avatar" aria-hidden="true">{initials(learnerName)}</div>
          <div className="learner-profile-main">
            <span className="eyebrow">{t.learner}</span>
            <h2>{learnerName}</h2>
            <div className="learner-profile-facts">
              <span>{tr('Trade')} <b>{S.l_trade||'–'}</b></span>
              <span>{tr('School year')} <b>{S.l_year||'–'}</b></span>
            </div>
          </div>
          <div className="learner-profile-level"><small>{tr('RQF level')}</small><b>{S.l_rqf||'–'}</b></div>
        </div>}
        {isStudentView&&<nav className="learner-tabs" aria-label={t.studentDetails}>{tabs.map((label,i)=><button key={label} type="button" className={i===tab?'on':''} aria-current={i===tab?'page':undefined} onClick={()=>go(i)}>{label}</button>)}</nav>}
        <p className={'status save-status np '+status} role="status">{title&&`Viewing ${title} · `}{label[status]}</p>
        <div className="stats">{tiles.map(([l,n,u,col])=><div className="tile" key={l} style={{'--c':col}}><span>{l}</span><b>{n}<small>{u&&(u==='h'?' h':' '+u)}</small></b></div>)}</div>
        <section className="on"><Page/></section>
        <p className="np" style={{marginTop:28}}>
          {onBack&&<><button className="btn ghost" disabled={status==='saving'} onClick={onBack}>{t.back}</button>{' '}</>}
          <button className="btn ghost" onClick={()=>window.print()}>{t.print}</button>{' '}
          {role==='learner'&&!onBack&&<button className="btn ghost" onClick={()=>{if(confirm('Clear your profile and self-assessment? Other sections will not be changed.')){store.reset();go(0)}}}>{t.clear}</button>}{' '}
          <button className="btn ghost" disabled={status==='saving'} onClick={onLogout}>{t.logout}</button></p>
      </main>
    </div>
  </Ctx.Provider>;
}
