import {supabase} from './supabase.js';
import bcrypt from 'bcryptjs';
import {DEFAULTS} from './settingsDefaults.js';

export async function result(query){
  const response=await query;
  if(response.error)throw response.error;
  return response;
}

export async function rows(query){
  const {data}=await result(query);
  return data||[];
}

export async function one(query){
  const {data}=await result(query);
  return data;
}

export async function allRows(table,columns='*',configure=query=>query){
  const output=[];
  for(let offset=0;;offset+=1000){
    let query=configure(supabase.from(table).select(columns));
    if(typeof query.range==='function')query=query.range(offset,offset+999);
    const batch=await rows(query);
    output.push(...batch);
    if(batch.length<1000)return output;
  }
}

export async function audit(req,action,detail=null,userId=req.user?.id??null){
  try{
    await result(supabase.from('audit_log').insert({
      user_id:userId,
      action,
      detail:detail==null?null:String(detail).slice(0,255),
      ip:String(req.ip||'').slice(0,64)||null
    }));
  }catch(error){console.error('Audit log write failed:',error.code||error.message)}
}

export const isUniqueViolation=error=>error?.code==='23505';

export async function initializeSupabase(){
  const defaults=Object.entries(DEFAULTS).map(([k,v])=>({k,v}));
  await result(supabase.from('settings').upsert(defaults,{onConflict:'k',ignoreDuplicates:true}));
  const starterSchools=['Lycée Saint Alexandre Sauli de Muhura','Collège Saint Marie Zaccarie','IPRC Kigali','IPRC Musanze','IPRC Huye','IPRC Tumba','IPRC Karongi','IPRC Ngoma','IPRC Gishari','IPRC Kitabi'];
  for(const name of starterSchools)await result(supabase.from('schools').upsert({name,verified:true},{onConflict:'name',ignoreDuplicates:true}));

  const {ADMIN_EMAIL,ADMIN_PASSWORD}=process.env;
  if(!ADMIN_EMAIL||!ADMIN_PASSWORD)return;
  if(process.env.NODE_ENV==='production'&&ADMIN_PASSWORD==='ChangeMe12345')
    throw Object.assign(new Error('Change ADMIN_PASSWORD before running in production.'),{code:'WEAK_ADMIN_PASSWORD'});
  const admin=await one(supabase.from('users').select('id').eq('role','admin').limit(1).maybeSingle());
  if(admin)return;
  await result(supabase.from('users').insert({
    name:'RTB Administrator',email:ADMIN_EMAIL.trim().toLowerCase(),
    password_hash:await bcrypt.hash(ADMIN_PASSWORD,10),role:'admin',status:'active'
  }));
  console.log('Admin account created for '+ADMIN_EMAIL);
}
