import {createClient} from '@supabase/supabase-js';

const url=process.env.SUPABASE_URL;
const key=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;

export const supabase=url&&key?createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}}):null;

export async function checkSupabaseConnection(){
  if(!supabase)return {configured:false,connected:false};
  const {error}=await supabase.from('settings').select('k').limit(1);
  if(error)throw error;
  return {configured:true,connected:true};
}
