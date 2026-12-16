export function canEditBookField(role,key){
  if(typeof key!=='string')return false;
  if(role==='learner')
    return /^(?:l_(?:name|trade|rqf|year|tel)|p_(?:name|tel|mail|loc|sup|suptel|supmail)|c_(?:name|tel|mail|loc|sector|cell|vil|sup|suptel|supmail)|s_(?:exp|oth[1-3]|mon|rate|why)|sh[0-2]|pr[0-9]|lk[0-2])$/.test(key);
  if(role==='teacher')
    return /^(?:d_start|d_end|cp\d+|ca\d+|v\d+_\d+|vc\d+_\d+|f\d+[nfds]|q\d+|m_theory)$/.test(key);
  if(role==='company')
    return /^c_(?:name|tel|mail|loc|sector|cell|vil|sup|suptel)$/.test(key)||
      /^(?:e_com|e_at|e_on|e_name|e\d+_\d+)$/.test(key);
  return false;
}

export function forbiddenBookFields(role,fields){
  return Object.keys(fields).filter(key=>!canEditBookField(role,key));
}
