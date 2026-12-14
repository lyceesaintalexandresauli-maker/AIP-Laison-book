import {Router} from 'express';
import {one} from './db.js';
import {supabase} from './supabase.js';

const r=Router();
r.get('/:code',async(req,res)=>{
  const certificate=await one(supabase.from('certificates').select('snapshot,issued_at,revoked_at').eq('code',String(req.params.code).toUpperCase().slice(0,16)).maybeSingle());
  if(!certificate||certificate.revoked_at)return res.status(404).json({valid:false,error:certificate?'This certificate has been withdrawn.':'No certificate found with this code.'});
  const snapshot=typeof certificate.snapshot==='string'?JSON.parse(certificate.snapshot):certificate.snapshot;
  res.json({valid:true,issued_at:certificate.issued_at,...snapshot});
});
export default r;
