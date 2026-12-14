import 'dotenv/config';
import {Router} from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {allRows,isUniqueViolation,one,result,audit} from './db.js';
import {supabase} from './supabase.js';
import {getSettings} from './settings.js';

const ROLES=['learner','teacher','company'];
export const sign=u=>jwt.sign({id:u.id,role:u.role,email:u.email,name:u.name,school_id:u.school_id??null},process.env.JWT_SECRET,{expiresIn:'7d'});
const live=new Map();
export const forget=id=>live.delete(+id);

async function current(id){
  const cached=live.get(id);
  if(cached&&Date.now()-cached.at<10000)return cached.row;
  const u=await one(supabase.from('users').select('id,name,email,role,status,school_id').eq('id',id).maybeSingle());
  live.set(id,{at:Date.now(),row:u||null});
  return u||null;
}

export const requireAuth=roles=>async(req,res,next)=>{
  let token;
  try{token=jwt.verify((req.headers.authorization||'').slice(7),process.env.JWT_SECRET)}
  catch{return res.status(401).json({error:'Please log in.'})}
  const user=await current(token.id);
  if(!user||user.status!=='active')return res.status(401).json({error:'Please log in.'});
  if(user.role!=='admin'&&(await getSettings()).maintenance==='1')
    return res.status(503).json({error:'The system is under maintenance. Please try again later.',maintenance:true});
  if(roles&&!roles.includes(user.role))return res.status(403).json({error:'You are not allowed to do this.'});
  req.user={id:user.id,name:user.name,email:user.email,role:user.role,school_id:user.school_id};
  next();
};

async function resolveSchool(id,name,allowNew){
  if(+id){
    const school=await one(supabase.from('schools').select('id').eq('id',+id).maybeSingle());
    if(school)return school.id;
  }
  const normalized=String(name||'').replace(/\s+/g,' ').trim();
  if(normalized.length<3||normalized.length>160)return null;
  const escaped=normalized.replace(/[\\%_]/g,'\\$&');
  const fold=value=>String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase();
  const find=async()=>{
    const direct=await one(supabase.from('schools').select('id').ilike('name',escaped).maybeSingle());
    if(direct)return direct;
    return (await allRows('schools','id,name')).find(school=>fold(school.name)===fold(normalized))||null;
  };
  const existing=await find();
  if(existing)return existing.id;
  if(!allowNew)return null;
  try{
    const created=await one(supabase.from('schools').insert({name:normalized,verified:false}).select('id').single());
    return created.id;
  }catch(error){
    if(isUniqueViolation(error)){
      const duplicate=await find();
      if(duplicate)return duplicate.id;
    }
    throw error;
  }
}

const pub=user=>({id:user.id,name:user.name,email:user.email,role:user.role,school_id:user.school_id??null});
const r=Router();

r.post('/register',async(req,res)=>{
  const {name='',email='',password='',role='learner',school_id=null,school_name=''}=req.body||{};
  const normalizedEmail=String(email).trim().toLowerCase(),normalizedName=String(name).trim();
  if(normalizedName.length<2||!/^\S+@\S+\.\S+$/.test(normalizedEmail)||String(password).length<8||!ROLES.includes(role))
    return res.status(400).json({error:'Enter your name, a valid email, a password of 8+ characters and a role.'});
  const config=await getSettings();
  if(config.registration_open!=='1')return res.status(403).json({error:'New registrations are closed. Contact the administrator.'});
  let schoolId=null;
  if(role!=='company'){
    schoolId=await resolveSchool(school_id,school_name,config.allow_new_schools==='1');
    if(!schoolId)return res.status(400).json({error:config.allow_new_schools==='1'?'Type or choose your school (at least 3 letters).':'Choose your school from the list. Ask the administrator to add it if it is missing.'});
  }
  const status=role==='teacher'?'pending':'active';
  try{
    const user=await one(supabase.from('users').insert({
      name:normalizedName,email:normalizedEmail,password_hash:await bcrypt.hash(password,10),role,school_id:schoolId,status
    }).select('id').single());
    if(role==='learner')await result(supabase.from('books').upsert({learner_id:user.id,data:{}},{onConflict:'learner_id',ignoreDuplicates:true}));
    await audit(req,'register',role+' '+normalizedEmail,user.id);
    if(status==='pending')return res.status(201).json({pending:true});
    const publicUser=pub({id:user.id,name:normalizedName,email:normalizedEmail,role,school_id:schoolId});
    res.status(201).json({token:sign(publicUser),user:publicUser});
  }catch(error){
    if(isUniqueViolation(error))return res.status(409).json({error:'That email is already registered.'});
    throw error;
  }
});

r.post('/login',async(req,res)=>{
  const email=String(req.body?.email||'').trim().toLowerCase();
  const user=await one(supabase.from('users').select('*').eq('email',email).maybeSingle());
  if(!user||!(await bcrypt.compare(String(req.body?.password||''),user.password_hash))){
    await audit(req,'login_failed',email);
    return res.status(401).json({error:'Wrong email or password.'});
  }
  if(user.status==='disabled')return res.status(403).json({error:'Your account has been disabled. Contact the administrator.'});
  if(user.role!=='admin'&&(await getSettings()).maintenance==='1')return res.status(503).json({error:'The system is under maintenance. Please try again later.',maintenance:true});
  if(user.status==='pending')return res.status(403).json({error:'Your account is waiting for approval by the administrator.'});
  const publicUser=pub(user);
  await audit(req,'login',null,user.id);
  res.json({token:sign(publicUser),user:publicUser});
});

r.get('/me',requireAuth(),(req,res)=>res.json({user:pub(req.user)}));
export default r;
