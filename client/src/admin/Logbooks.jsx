import {useEffect,useState} from 'react';
import {api} from '../api';
import {useA} from './text';
import {Err} from './parts';

export default function Logbooks(){
  const a=useA(),[data,setData]=useState({rows:[],total:0}),[status,setStatus]=useState('submitted'),[query,setQuery]=useState(''),[err,setErr]=useState(''),[busy,setBusy]=useState(0),[page,setPage]=useState(1);
  const load=async()=>{try{setData(await api('/admin/logbooks?status='+encodeURIComponent(status)+'&q='+encodeURIComponent(query)+'&page='+page))}catch(e){setErr(e.message)}};
  useEffect(()=>{load()},[status,query,page]);
  const decide=async(e,entry,decision)=>{e.preventDefault();setBusy(entry.id);const feedback=new FormData(e.currentTarget).get('feedback');try{await api(`/logbooks/entries/${entry.id}/review`,{method:'POST',body:{decision,feedback}});await load()}catch(x){setErr(x.message)}finally{setBusy(0)}};
  return <div className="admin-module"><header className="admin-module-header"><div><p className="overview-eyebrow">{a.nav_logbooks}</p><h2>{a.nav_logbooks}</h2><p>{a.logbooksSubtitle}</p></div><label className="admin-search">{a.search}<input value={query} onChange={e=>{setQuery(e.target.value);setPage(1)}}/></label></header><Err e={err}/>
    <div className="admin-module-tabs" role="tablist">{[['submitted',a.pending],['approved',a.approved],['rejected',a.rejected],['draft',a.drafts]].map(([key,label])=><button key={key} className={status===key?'on':''} onClick={()=>{setStatus(key);setPage(1)}}>{label}</button>)}</div>
    <section className="logbook-list">{data.rows?.map(entry=><article className="overview-panel logbook-card" key={entry.id}><div className="company-card-heading"><div><h3>{entry.title}</h3><p>{entry.student?.name} · {entry.student?.email} · {entry.entry_date}</p></div><span className={'badge '+(entry.status==='approved'?'active':'disabled')}>{a[entry.status]||entry.status}</span></div><p>{entry.activity}</p><div className="logbook-meta"><span>{a.hours}: <b>{entry.hours}</b></span><span>{a.week}: <b>{entry.week_number||'—'}</b></span><span>{a.placement}: <b>#{entry.placement_id}</b></span></div>
      {entry.reviews?.slice(0,2).map(r=><p className="review-history" key={r.id}><b>{r.reviewer?.name||a.reviewer}</b> · {a[r.decision]||r.decision}: {r.feedback}</p>)}
      {entry.status==='submitted'&&<form className="review-form" onSubmit={e=>decide(e,entry,'approved')}><textarea name="feedback" placeholder={a.reviewFeedback} rows="2"/><button className="btn sm" disabled={busy===entry.id}>{a.approve}</button><button type="button" className="btn ghost sm danger" disabled={busy===entry.id} onClick={e=>decide(e,entry,'rejected')}>{a.reject}</button></form>}</article>)}{!data.rows?.length&&<p className="empty-state">{a.noLogbookEntries}</p>}</section>
    <div className="pagination-controls"><span>{data.total||0} {a.total} · {a.page} {data.page||page} / {Math.max(1,Math.ceil((data.total||0)/(data.size||50)))}</span><button className="btn ghost sm" disabled={page<=1} onClick={()=>setPage(page-1)}>{a.prev}</button><button className="btn ghost sm" disabled={page>=Math.ceil((data.total||0)/(data.size||50))} onClick={()=>setPage(page+1)}>{a.next}</button></div>
  </div>;
}
