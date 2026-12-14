import {supabase} from './supabase.js';
import {rows,result} from './db.js';
import {DEFAULTS} from './settingsDefaults.js';
export {DEFAULTS};
let cache=null,at=0;
export async function getSettings(){
  if(cache&&Date.now()-at<5000)return cache;
  const data=await rows(supabase.from('settings').select('k,v'));
  cache={...DEFAULTS,...Object.fromEntries(data.map(row=>[row.k,row.v]))};at=Date.now();
  return cache;
}
export async function saveSettings(obj){
  const entries=Object.entries(obj).map(([k,v])=>({k,v}));
  if(entries.length)await result(supabase.from('settings').upsert(entries,{onConflict:'k'}));
  cache=null;
}
