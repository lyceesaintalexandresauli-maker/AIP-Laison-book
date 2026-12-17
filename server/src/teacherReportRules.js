const datePattern=/^(\d{4})-(\d{2})-(\d{2})$/;

function todayInRwanda(){
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Kigali',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const values=Object.fromEntries(parts.filter(part=>part.type!=='literal').map(part=>[part.type,part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function validDate(value){
  const match=datePattern.exec(String(value||''));
  if(!match)return false;
  return new Date(Date.UTC(Number(match[1]),Number(match[2])-1,Number(match[3]))).toISOString().slice(0,10)===value;
}

export function normalizeTeacherReport(input,today=todayInRwanda()){
  const body=input&&typeof input==='object'?input:{};
  const weekStart=String(body.week_start||'');
  if(!validDate(weekStart))return {error:'Choose a valid week starting date.'};
  if(new Date(`${weekStart}T00:00:00Z`).getUTCDay()!==1)return {error:'The report week must start on a Monday.'};
  if(weekStart>today)return {error:'The report week cannot start in the future.'};

  const fields={
    classes_taught:{label:'Classes or subjects taught',max:1000,required:true},
    lessons_taught:{label:'Lessons taught',max:5000,required:true},
    learner_progress:{label:'Learner attendance and progress',max:5000,required:true},
    challenges:{label:'Challenges',max:5000},
    support_needed:{label:'Support needed',max:5000}
  };
  const report={week_start:weekStart};
  for(const [key,{label,max,required}] of Object.entries(fields)){
    const value=String(body[key]||'').trim();
    if(required&&!value)return {error:`${label} is required.`};
    if(value.length>max)return {error:`${label} must be ${max} characters or fewer.`};
    report[key]=value||null;
  }
  return {report};
}
