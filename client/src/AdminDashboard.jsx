import {useState} from 'react';
import {useA} from './admin/text';
import PortalHeader from './PortalHeader';
import Overview from './admin/Overview';
import Users from './admin/Users';
import Schools from './admin/Schools';
import Learners from './admin/Learners';
import Certificates from './admin/Certificates';
import Reports from './admin/Reports';
import Settings from './admin/Settings';
import Activity from './admin/Activity';

const TABS=['overview','users','schools','learners','certificates','reports','settings','activity'];
const ICONS={
  overview:'M3 3h7v7H3z M14 3h7v4h-7z M14 10h7v11h-7z M3 13h7v8H3z',
  users:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M22 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75',
  schools:'M3 21h18 M5 21V7l7-4 7 4v14 M9 21v-6h6v6 M9 9h.01 M15 9h.01',
  learners:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M22 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75',
  certificates:'M12 15l-3.5 2 1-4-3-3 4-.5L12 6l1.5 3.5 4 .5-3 3 1 4z M12 2v4 M5 4l3 3 M19 4l-3 3',
  reports:'M4 19V5 M4 19h17 M8 16v-4m4 4V8m4 8v-6m4 6V4',
  settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-1.6 2.77-.08-.02a1.7 1.7 0 0 0-1.8.4l-.05.06h-3.2l-.04-.07a1.7 1.7 0 0 0-1.8-.4l-.08.03-1.6-2.78.06-.06A1.7 1.7 0 0 0 10 15l-.08-.04v-3.2L10 11.7a1.7 1.7 0 0 0-.4-1.8l-.06-.05 1.6-2.77.08.02a1.7 1.7 0 0 0 1.8-.4l.05-.06h3.2l.04.07a1.7 1.7 0 0 0 1.8.4l.08-.03 1.6 2.78-.06.06A1.7 1.7 0 0 0 19.4 12l.08.04v3.2z',
  activity:'M3 12a9 9 0 1 0 2.64-6.36 M3 4v5h5 M12 7v5l3 2'
};
function AdminIcon({name}){
  return <svg className="admin-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]}/></svg>;
}
export default function AdminDashboard({user,onLogout,onSettings}){
  const a=useA();const [nav,setNav]=useState({tab:'overview',p:{},n:0}),[mobileNavOpen,setMobileNavOpen]=useState(false);
  const go=(tab,p={})=>{setNav(x=>({tab,p,n:x.n+1}));setMobileNavOpen(false)};
  const k=nav.tab+nav.n;
  return <div className="app portal admin">
    <aside className={'side np'+(mobileNavOpen?' mobile-open':'')}><div className="flag"/>
      <div className="brand"><div className="brand-mark">IAP</div><h1>{a.title}</h1><p>{a.adminRole}</p></div>
      <p className="admin-menu-label">{a.menu}</p>
      <nav aria-label={a.menu}>{TABS.map(t=><button key={t} className={nav.tab===t?'on':''} aria-current={nav.tab===t?'page':undefined} onClick={()=>go(t)}><AdminIcon name={t}/><span>{a['nav_'+t]}</span></button>)}</nav>
      <div className="who">{user.name}<small>{a.adminRole}</small><button className="btn ghost" onClick={onLogout}>{a.logout}</button></div></aside>
    {mobileNavOpen&&<button className="portal-sidebar-backdrop" type="button" aria-label={a.close} onClick={()=>setMobileNavOpen(false)}/>}
    <main className="main">
      <PortalHeader title={a.title} subtitle={a['nav_'+nav.tab]} user={user} roleLabel={a.adminRole} onLogout={onLogout} logoutLabel={a.logout} onMenuToggle={()=>setMobileNavOpen(open=>!open)} menuOpen={mobileNavOpen} menuLabel={a.menu}/>
      {nav.tab==='overview'&&<Overview key={k} go={go}/>}
      {nav.tab==='users'&&<Users key={k} preset={nav.p} user={user}/>}
      {nav.tab==='schools'&&<Schools key={k}/>}
      {nav.tab==='learners'&&<Learners key={k}/>}
      {nav.tab==='certificates'&&<Certificates key={k}/>}
      {nav.tab==='reports'&&<Reports key={k}/>}
      {nav.tab==='settings'&&<Settings key={k} onSaved={onSettings}/>}
      {nav.tab==='activity'&&<Activity key={k} preset={nav.p}/>}
    </main></div>;
}
