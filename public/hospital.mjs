// One canonical history on the roster patient. Admission is inclusive; return
// is exclusive, so the patient is back at TRIM on the recorded return date.
const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value+'T12:00:00Z'))&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value;
export function validateHospitalStays(patient){
  if(patient?.hospitalStays===undefined)return [];
  const stays=patient.hospitalStays;
  if(!Array.isArray(stays))throw new Error('Hospital stays must be a list.');
  const ids=new Set();
  for(const s of stays){
    if(!s||typeof s.id!=='string'||!s.id||ids.has(s.id)||!validDate(s.admittedDate)||(s.returnedDate!==null&&(!validDate(s.returnedDate)||s.returnedDate<s.admittedDate)))throw new Error('Invalid hospital stay: check identity, admission and return dates.');
    if(s.returnReconciliation!==undefined){
      const task=s.returnReconciliation;
      if(!s.returnedDate||!task||typeof task!=='object'||Array.isArray(task)||(task.completedDate!==null&&(!validDate(task.completedDate)||task.completedDate<s.returnedDate)))throw new Error('Invalid hospital-return medication reconciliation.');
    }
    ids.add(s.id);
  }
  const sorted=[...stays].sort((a,b)=>a.admittedDate.localeCompare(b.admittedDate));
  for(let i=1;i<sorted.length;i++)if(!sorted[i-1].returnedDate||sorted[i].admittedDate<sorted[i-1].returnedDate||sorted[i].admittedDate===sorted[i-1].admittedDate)throw new Error('Hospital stays overlap. Correct the existing dates first.');
  return stays;
}
export function hospitalAt(patient,date){return validateHospitalStays(patient).find(s=>s.admittedDate<=date&&(!s.returnedDate||date<s.returnedDate))||null;}
export function latestHospitalStay(patient,date='9999-12-31'){return validateHospitalStays(patient).filter(s=>s.admittedDate<=date).sort((a,b)=>a.admittedDate.localeCompare(b.admittedDate)).at(-1)||null;}
export function latestHospitalReturn(patient,date){return validateHospitalStays(patient).filter(s=>s.returnedDate&&s.returnedDate<=date).map(s=>s.returnedDate).sort().at(-1)||null;}
export function hospitalBlocks114(patient,date){const stay=hospitalAt(patient,date);return Boolean(stay&&stay.admittedDate<date);}
export function assertHospital114(patient,date,items){if(items.some(i=>i.code==='00114')&&hospitalBlocks114(patient,date))throw new Error('114 is blocked after admission day while this patient is in hospital. Record the return date or correct the hospital dates. 14077 remains available.');}
export function updateHospitalStay(raw,key,{id=null,admittedDate,returnedDate=null},asOf){
  if(!validDate(asOf)||!validDate(admittedDate)||admittedDate>asOf||(returnedDate&&(!validDate(returnedDate)||returnedDate>asOf)))throw new Error('Enter actual hospital dates, not future dates.');
  const next=structuredClone(raw),matches=['patients','otherPatients','removedPatients'].flatMap(c=>(next[c]||[]).filter(p=>('phn:'+String(p.phn||'').replace(/\D/g,''))===key));
  if(!/^phn:\d{10}$/.test(key)||matches.length!==1)throw new Error('Hospital dates require one verified roster PHN. Add or correct this patient in TRIM Patient first.');
  const p=matches[0],stays=validateHospitalStays(p),old=id?stays.find(s=>s.id===id):null;
  if(id&&!old)throw new Error('Hospital stay changed. Reload before editing.');
  const stay={...old,id:old?.id||crypto.randomUUID(),admittedDate,returnedDate:returnedDate||null,updatedAt:new Date().toISOString()};
  // Only newly recorded/corrected returns create a task; loading historical stays does not.
  // Store completion on this stay, independently of the new-admission checklist.
  if(!stay.returnedDate)delete stay.returnReconciliation;
  else if(stay.returnedDate!==old?.returnedDate)stay.returnReconciliation={completedDate:null};
  p.hospitalStays=old?stays.map(s=>s.id===id?stay:s):[...stays,stay];
  validateHospitalStays(p);return next;
}

const identity=p=>'phn:'+String(p.phn||'').replace(/\D/g,'');
function patient(raw,key){
 const matches=['patients','otherPatients'].flatMap(c=>(raw[c]||[]).filter(p=>identity(p)===key));
 if(!/^phn:\d{10}$/.test(key)||matches.length!==1)throw new Error('Hospital return requires one active roster patient with a verified PHN.');
 return matches[0];
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function pendingReturnReconciliations(p,asOf){
 if(!validDate(asOf))throw new Error('Enter a valid reconciliation date.');
 return validateHospitalStays(p).filter(s=>s.returnedDate&&s.returnedDate<=asOf&&s.returnReconciliation?.completedDate===null).map(s=>{
  const due=new Date(s.returnedDate+'T12:00:00Z');due.setUTCDate(due.getUTCDate()+14);
  const dueDate=due.toISOString().slice(0,10);
  return {stayId:s.id,returnedDate:s.returnedDate,dueDate,overdue:asOf>dueDate};
 }).sort((a,b)=>a.returnedDate.localeCompare(b.returnedDate));
}
export function completeReturnReconciliation(raw,key,stayId,expectedReturnDate,asOf){
 if(!validDate(asOf))throw new Error('Enter a valid reconciliation date.');
 const roster=structuredClone(raw),p=patient(roster,key),stay=validateHospitalStays(p).find(s=>s.id===stayId);
 if(!stay||stay.returnedDate!==expectedReturnDate||!stay.returnReconciliation||stay.returnedDate>asOf)throw new Error('Hospital return changed. Review the current reminder before completing it.');
 if(stay.returnReconciliation.completedDate)return roster;
 stay.returnReconciliation={...stay.returnReconciliation,completedDate:asOf};
 validateHospitalStays(p);return roster;
}
export function returnFromHospitalToday(raw,key,date){
 const p=patient(raw,key),before=hospitalAt(p,date);
 if(!before||before.returnedDate)throw new Error('This patient is no longer awaiting a hospital return.');
 const roster=updateHospitalStay(raw,key,{id:before.id,admittedDate:before.admittedDate,returnedDate:date},date);
 const after=patient(roster,key).hospitalStays.find(s=>s.id===before.id);
 return {roster,undo:{key,patientId:p.id,before:structuredClone(before),after:structuredClone(after)}};
}
export function canUndoHospitalReturn(raw,undo){
 try{
  const p=patient(raw,undo.key);
  return p.id===undo.patientId&&undo.before.id===undo.after.id&&undo.before.returnedDate===null&&!!undo.after.returnedDate&&same(p.hospitalStays?.find(s=>s.id===undo.after.id),undo.after);
 }catch{return false;}
}
export function undoHospitalReturn(raw,undo){
 if(!canUndoHospitalReturn(raw,undo))throw new Error('Hospital dates changed after this return. Reopen the dates to review them.');
 const roster=structuredClone(raw),p=patient(roster,undo.key);
 p.hospitalStays=p.hospitalStays.map(s=>s.id===undo.after.id?structuredClone(undo.before):s);
 validateHospitalStays(p);return roster;
}
