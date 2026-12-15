import {useState} from 'react';
import {useA} from './admin/text';
import {useT} from './i18n';
import LangSwitch from './LangSwitch';
import Overview from './admin/Overview';
import Users from './admin/Users';
import Schools from './admin/Schools';
import Learners from './admin/Learners';
import Certificates from './admin/Certificates';
import Reports from './admin/Reports';
import Settings from './admin/Settings';
import Activity from './admin/Activity';
import Academic from './admin/Academic';
import Companies from './admin/Companies';
import Programs from './admin/Programs';
import Placements from './admin/Placements';
import Logbooks from './admin/Logbooks';
import Assessments from './admin/Assessments';

const TABS=['overview','academic','users','schools','learners','companies','programs','placements','logbooks','assessments','certificates','reports','settings','activity'];
const ICONS={
  overview:<><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></>,
  users:<><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
  schools:<><path d="m3 10 9-7 9 7"/><path d="M5 9v12h14V9M9 21v-7h6v7"/></>,
  learners:<><path d="m2 8 10-5 10 5-10 5L2 8Z"/><path d="M6 10v5c3 3 9 3 12 0v-5M22 8v6"/></>,
  certificates:<><circle cx="12" cy="8" r="6"/><path d="m8.5 13-1 8 4.5-2.5 4.5 2.5-1-8"/></>,
  reports:<><path d="M4 19V5M4 19h17"/><path d="m7 15 4-4 3 2 6-7"/></>,
  settings:<><circle cx="12" cy="12" r="3"/><path d="M19 13.5a7.8 7.8 0 0 0 0-3l1.7-1.3-1.8-3.1-2 .8a7.7 7.7 0 0 0-2.6-1.5L14 3h-4l-.4 2.4A7.7 7.7 0 0 0 7 6.9l-2-.8-1.8 3.1L5 10.5a7.8 7.8 0 0 0 0 3l-1.7 1.3 1.8 3.1 2-.8a7.7 7.7 0 0 0 2.6 1.5L10 21h4l.4-2.4a7.7 7.7 0 0 0 2.6-1.5l2 .8 1.8-3.1L19 13.5Z"/></>,
  activity:<><path d="M3 12h4l3-8 4 16 3-8h4"/></>,
  academic:<><path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6M9 9h.01M15 9h.01"/></>,
  companies:<><path d="M3 21h18M5 21V5h9v16M14 9h5v12M8 8h3M8 12h3M8 16h3M17 13h.01M17 17h.01"/></>,
  programs:<><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/></>,
  placements:<><path d="M3 12h18M12 3v18"/><circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/></>,
  logbooks:<><path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5zM8 7h8M8 11h8M8 15h5"/></>,
  assessments:<><path d="M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></>,
  logout:<><path d="M10 17l5-5-5-5M15 12H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/></>
};
function NavIcon({name}){return <svg className="admin-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[name]||ICONS.overview}</svg>}

export default function AdminDashboard({user,onLogout,onSettings}){
  const a=useA();const {t}=useT();const [nav,setNav]=useState({tab:'overview',p:{},n:0});
  const go=(tab,p={})=>setNav(x=>({tab,p,n:x.n+1}));
  const k=nav.tab+nav.n;
  return <div className="app admin">
    <aside className="side admin-side np">
      <div className="admin-brand"><span className="admin-brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22V5.5Z"/><path d="M4 6h12M8 9h8"/></svg></span><span><strong>{a.title}</strong><small>RTB</small></span></div>
      <div className="admin-profile"><span className="admin-avatar" aria-hidden="true">{String(user.name||'A').trim().charAt(0).toUpperCase()}</span><span className="admin-profile-copy"><strong>{user.name}</strong><small>{a.adminRole}</small></span></div>
      <p className="admin-nav-label">{a.mainMenu}</p>
      <nav className="admin-nav">{TABS.map(t=><button type="button" key={t} className={nav.tab===t?'on':''} aria-current={nav.tab===t?'page':undefined} onClick={()=>go(t)}><NavIcon name={t}/><span>{a['nav_'+t]}</span></button>)}</nav>
      <div className="admin-sidebar-footer"><LangSwitch/><button type="button" className="admin-logout" onClick={onLogout}><NavIcon name="logout"/><span>{t.logout}</span></button></div>
    </aside>
    <main className="main">
      {nav.tab==='overview'&&<Overview key={k} go={go}/>}
      {nav.tab==='academic'&&<Academic key={k}/>}
      {nav.tab==='companies'&&<Companies key={k}/>}
      {nav.tab==='programs'&&<Programs key={k}/>}
      {nav.tab==='placements'&&<Placements key={k}/>}
      {nav.tab==='logbooks'&&<Logbooks key={k}/>}
      {nav.tab==='assessments'&&<Assessments key={k}/>}
      {nav.tab==='users'&&<Users key={k} preset={nav.p} user={user}/>}
      {nav.tab==='schools'&&<Schools key={k}/>}
      {nav.tab==='learners'&&<Learners key={k}/>}
      {nav.tab==='certificates'&&<Certificates key={k}/>}
      {nav.tab==='reports'&&<Reports key={k}/>}
      {nav.tab==='settings'&&<Settings key={k} onSaved={onSettings}/>}
      {nav.tab==='activity'&&<Activity key={k} preset={nav.p}/>}
    </main></div>;
}
