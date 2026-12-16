import {useTheme} from './theme';
import {useT} from './i18n';

export default function ThemeSwitch(){
  const {theme,setTheme}=useTheme();
  const {tr}=useT();
  const next=theme==='dark'?'light':'dark';
  return <button type="button" className="theme-toggle" aria-label={tr(`Switch to ${next} mode`)} aria-pressed={theme==='dark'} title={tr(`Switch to ${next} mode`)} onClick={()=>setTheme(next)}>
    {theme==='dark'
      ?<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>
      :<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13z"/></svg>}
    <span>{tr(theme==='dark'?'Dark mode':'Light mode')}</span>
  </button>;
}
