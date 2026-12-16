import LangSwitch from './LangSwitch';

export default function PortalHeader({title,subtitle,user,roleLabel,onLogout,logoutLabel='Log out',onMenuToggle,menuOpen=false,menuLabel='Open navigation'}){
  const initials=String(user?.name||'').trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase();
  return <header className="portal-header">
    <div className="portal-heading">
      {onMenuToggle&&<button type="button" className="portal-menu-toggle" aria-label={menuLabel} aria-expanded={menuOpen} onClick={onMenuToggle}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
      </button>}
      <div className="portal-heading-copy">
        <span className="eyebrow">TVET · IAP</span>
        <h1>{title}</h1>
        {subtitle&&<p>{subtitle}</p>}
      </div>
    </div>
    <div className="portal-tools">
      <LangSwitch/>
      {user&&<div className="profile-chip">
        <span className="avatar" aria-hidden="true">{initials||'U'}</span>
        <span><b>{user.name}</b><small>{roleLabel||user.role}</small></span>
      </div>}
      {onLogout&&<button className="btn ghost profile-logout" onClick={onLogout}>{logoutLabel}</button>}
    </div>
  </header>;
}
