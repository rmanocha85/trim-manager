
import {validateHospitalStays} from './hospital.mjs?v=20261024-hospital2';
  const digits=value=>String(value??'').replace(/\D/g,'');
export function today(now=new Date()){
    const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
    const value=type=>parts.find(p=>p.type===type).value;
    return `${value('year')}-${value('month')}-${value('day')}`;
  }
export function dateParts(value){
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))throw new Error('Invalid removal calendar date.');
    const [y,m,d]=value.split('-').map(Number);
    if(y<1000||m<1||m>12||d<1||d>new Date(Date.UTC(y,m,0)).getUTCDate())throw new Error('Invalid removal calendar date.');
    return [y,m,d];
  }
export function expiresOn(removedDate){
    const [y,m,d]=dateParts(removedDate);
    const end=new Date(Date.UTC(y,m-1+3,1));
    const year=end.getUTCFullYear(),month=end.getUTCMonth()+1;
    const day=Math.min(d,new Date(Date.UTC(year,month,0)).getUTCDate());
    return `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
  }
export function validate(raw){
    if(!raw||!Array.isArray(raw.patients)||!Array.isArray(raw.units)||(raw.billingDates!==undefined&&!Array.isArray(raw.billingDates))||
       (raw.removedPatients!==undefined&&!Array.isArray(raw.removedPatients))||(raw.otherPatients!==undefined&&!Array.isArray(raw.otherPatients)))throw new Error('Invalid roster structure.');
    const seen={id:new Set(),phn:new Set(),ava:new Set()};
    for(const p of [...raw.patients,...(raw.removedPatients||[]),...(raw.otherPatients||[])]){
      if(!p||['id','name'].some(k=>!Object.hasOwn(p,k))||!String(p.id)||!String(p.name))throw new Error('Incomplete roster identity.');
      validateHospitalStays(p);
      validateActiveIssue(p.activeIssue);
      if(p.quickNote!==undefined&&typeof p.quickNote!=='string')throw new Error('Invalid quick note.');
      if(p.onADP!==undefined&&typeof p.onADP!=='boolean')throw new Error('Invalid ADP flag.');
      if(p.onADP&&!isOnADP(p))throw new Error('ADP requires a palliative patient.');
      for(const key of ['id','phn','ava']){
        const value=key==='id'?String(p[key]):digits(p[key]);
        if(!value)continue;
        if(seen[key].has(value))throw new Error(`Duplicate ${key} across roster collections. Review the roster.`);
        seen[key].add(value);
      }
    }
    for(const p of raw.removedPatients||[])dateParts(p.removedDate);
    for(const p of raw.patients)if(Object.hasOwn(p,'removedDate'))throw new Error('Active patient has a removal date.');
    return raw;
  }
export function normalize(raw){return {...validate(raw),removedPatients:raw.removedPatients||[],otherPatients:raw.otherPatients||[],billingDates:raw.billingDates||[]};}
export function sameRosterContent(a,b){
  const stable=value=>value&&typeof value==='object'?(Array.isArray(value)?value.map(stable):Object.fromEntries(Object.keys(value).sort().map(key=>[key,stable(value[key])]))):value;
  return JSON.stringify(stable(normalize(a)))===JSON.stringify(stable(normalize(b)));
}

// Compare the local roster with its saved baseline without fetching or writing records.
export function pendingRosterChanges(before,after){
  if(!before||!after)return [];
  const stable=value=>value&&typeof value==='object'?(Array.isArray(value)?value.map(stable):Object.fromEntries(Object.keys(value).filter(key=>!['updatedAt','createdAt'].includes(key)).sort().map(key=>[key,stable(value[key])]))):value;
  const equal=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
  const ignored=new Set(['id','updatedAt','createdAt','revision','schema','version','app']);
  const labels={name:'Name',preferredName:'Preferred name',phn:'PHN',ava:'Ava chart ID',unit:'Unit',room:'Room',codes:'ICD codes',doctor:'Doctor',dateOfBirth:'Date of birth',dob:'Date of birth',mostStatus:'MOST',pFlag:'Psychiatric consult',palliativeFlag:'Palliative protocol',onADP:'On ADP',activeIssue:'Active issue',quickNote:'Quick note',hospitalStays:'Hospital dates',familyContacts:'Family contacts',medReconciliationDate:'Medication reconciliation',pmhxUploadedDate:'PMHx uploaded',newPanelPatient:'New patient',panelAddedDate:'Panel added date',removedDate:'Removal date',billingDates:'Billing dates',floor:'Floor',status:'Status',description:'Description',history:'History',admittedDate:'Admitted',returnedDate:'Returned'};
  const label=key=>labels[key]||key.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,s=>s.toUpperCase());
  function display(value,key,roster){
    if(value===undefined||value===null||value==='')return 'Not recorded';
    if(typeof value==='boolean')return value?'Yes':'No';
    if(key==='activeIssue')return `${value.status==='resolved'?'Resolved':'Active'}${value.reallyUrgent?' · Really urgent':''} — ${value.description||'No description'}${value.history?.length?'\n'+value.history.length+' previous issue(s)':''}`;
    if(key==='unit')return roster.units?.find(unit=>unit.id===value)?.name||String(value);
    if(Array.isArray(value))return value.length?value.map(item=>display(item,'',roster)).join('\n'):'None';
    if(typeof value==='object')return Object.entries(value).filter(([key])=>!ignored.has(key)).map(([key,item])=>`${label(key)}: ${display(item,key,roster)}`).join('\n')||'None';
    return String(value);
  }
  function fields(a={},b={}){
    return [...new Set([...Object.keys(a),...Object.keys(b)])].filter(key=>!ignored.has(key)&&!equal(a[key],b[key])).map(key=>({label:label(key),before:display(a[key],key,before),after:display(b[key],key,after)}));
  }
  const collections={patients:'My Patients',otherPatients:'Other Patients',removedPatients:'Removed patients'};
  const index=roster=>new Map(Object.keys(collections).flatMap(collection=>(roster[collection]||[]).map(patient=>[String(patient.id),{patient,collection}])));
  const old=index(before),current=index(after),changes=[];
  for(const id of new Set([...old.keys(),...current.keys()])){
    const a=old.get(id),b=current.get(id),changed=fields(a?.patient,b?.patient);
    if(a?.collection!==b?.collection)changed.unshift({label:'Roster',before:a?collections[a.collection]:'Not on roster',after:b?collections[b.collection]:'Not on roster'});
    if(changed.length)changes.push({name:b?.patient.name||a.patient.name,kind:!a?'Patient added':!b?'Patient removed':a.collection!==b.collection?'Patient moved':'Patient updated',fields:changed});
  }
  const oldUnits=new Map((before.units||[]).map(unit=>[String(unit.id),unit])),newUnits=new Map((after.units||[]).map(unit=>[String(unit.id),unit]));
  for(const id of new Set([...oldUnits.keys(),...newUnits.keys()])){
    const a=oldUnits.get(id),b=newUnits.get(id),changed=fields(a,b);
    if(changed.length)changes.push({name:b?.name||a.name,kind:!a?'Unit added':!b?'Unit removed':'Unit updated',fields:changed});
  }
  const settings=roster=>Object.fromEntries(Object.entries(roster).filter(([key])=>!Object.hasOwn(collections,key)&&key!=='units'));
  const changed=fields(settings(before),settings(after));
  if(changed.length)changes.push({name:'Roster settings',kind:'Settings updated',fields:changed});
  return changes;
}
export function expire(raw,asOf=today()){
    dateParts(asOf);
    const roster=normalize(raw);
    return {...roster,removedPatients:roster.removedPatients.filter(p=>asOf<expiresOn(p.removedDate))};
  }
export function remove(raw,id,asOf=today()){
    const roster=normalize(raw),collection=['patients','otherPatients'].find(key=>roster[key].some(p=>String(p.id)===String(id)));
    const target=collection&&roster[collection].find(p=>String(p.id)===String(id));
    if(!target){
      if(roster.removedPatients.some(p=>String(p.id)===String(id)))return expire(roster,asOf);
      throw new Error('Patient not found; nothing removed.');
    }
    return expire({...roster,[collection]:roster[collection].filter(p=>p!==target),removedPatients:[...roster.removedPatients,{...target,removedDate:asOf}]},asOf);
  }
export function add(raw,fields,asOf=today(),newId=()=>globalThis.crypto.randomUUID()){
    const roster=expire(raw,asOf),phn=digits(fields.phn),ava=digits(fields.ava);
    if(!String(fields.name||'').trim()||!fields.unit||!String(fields.room||'').trim()||!String(fields.codes||'').trim()||!/^\d{10}$/.test(phn)||!/^\d{6,10}$/.test(ava))throw new Error('Name, unit, room, codes, 10-digit PHN and 6–10-digit Ava number are required.');
    if(!roster.units.some(u=>u.id===fields.unit))throw new Error('Unknown unit.');
    const matches=p=>digits(p.phn)===phn||digits(p.ava)===ava;
    if([...roster.patients,...roster.otherPatients].some(matches))throw new Error('PHN or Ava already belongs to an active patient.');
    const retained=roster.removedPatients.filter(matches);
    if(retained.length>1||retained.some(p=>digits(p.phn)!==phn||digits(p.ava)!==ava))throw new Error('Returning patient identifiers conflict. Verify both PHN and Ava before reactivation.');
    const old=retained[0];
    const patient={...old,...fields,id:old?.id||newId(),phn,ava,...(!old?{panelAddedDate:asOf,newPanelPatient:true}:{newPanelPatient:false})};
    if(fields.dateOfBirth||old?.dateOfBirth||old?.dob)patient.dateOfBirth=fields.dateOfBirth||old.dateOfBirth||old.dob;
    delete patient.dob;
    delete patient.removedDate;
    // Reactivation must not reapply a past protocol without an explicit selection.
    if(fields.onADP!==true)delete patient.onADP;
    return validate({...roster,patients:[...roster.patients,patient],removedPatients:roster.removedPatients.filter(p=>p!==old)});
  }
function applyPreferredName(patient,fields){
  if(!Object.hasOwn(fields,'preferredName'))return patient;
  const value=fields.preferredName.trim();
  if(value)patient.preferredName=value;
  else delete patient.preferredName;
  return patient;
}

// A quick note is roster data only. The caller stages the result for Save to Drive.
export function editQuickNote(raw,expected,text){
  if(typeof text!=='string')throw new Error('Enter plain text for the quick note.');
  const roster=normalize(raw);
  const collection=['patients','otherPatients'].find(k=>roster[k].some(p=>p.id===expected.id));
  const current=roster[collection]?.find(p=>p.id===expected.id);
  if(!current||current.name!==expected.name||current.phn!==expected.phn||current.quickNote!==expected.quickNote)
    throw new Error('The patient or note changed. Reopen the current note.');
  const updated={...current},value=text.trim();
  if(value)updated.quickNote=value;
  else delete updated.quickNote;
  return {...roster,[collection]:roster[collection].map(p=>p===current?updated:p)};
}

export function edit(raw,id,fields,asOf=today()){
    const roster=expire(raw,asOf),old=roster.patients.find(p=>String(p.id)===String(id));
    if(!old)throw new Error('Patient not found.');
    const updated=applyPreferredName({...old,...fields,id:old.id},fields);
    if(fields.palliativeFlag===false)delete updated.onADP;
    if(Object.hasOwn(fields,'dateOfBirth'))delete updated.dob;
    if(Object.hasOwn(fields,'phn'))updated.phn=digits(fields.phn);
    if(Object.hasOwn(fields,'ava'))updated.ava=digits(fields.ava);
    return validate({...roster,patients:roster.patients.map(p=>p===old?updated:p)});
  }

export function addOther(raw,fields,asOf=today(),newId=()=>globalThis.crypto.randomUUID()){
 const added=add(raw,fields,asOf,newId),patient=added.patients.at(-1);
 return validate({...added,patients:added.patients.slice(0,-1),otherPatients:[...added.otherPatients,patient]});
}

export function editOtherLocation(raw,id,fields){
 const {unit,room}=fields;
 const roster=normalize(raw),matches=roster.otherPatients.filter(p=>String(p.id)===String(id));
 if(matches.length!==1)throw new Error('Location changes require one Other Patients record.');
 const old=matches[0];
 if(typeof unit!=='string'||typeof room!=='string')throw new Error('Invalid unit or room.');
 if(unit&&unit!==old.unit&&!roster.units.some(u=>u.id===unit))throw new Error('Choose a unit from the list or Unit not recorded.');
 return validate({...roster,otherPatients:roster.otherPatients.map(p=>p===old?applyPreferredName({...p,unit,room:room.trim()},fields):p)});
}

// Flags belong to the active roster, independently of clinical notes or billing.
export const isOnADP=patient=>patient?.palliativeFlag===true&&patient.onADP===true;
export const ADP_STATUS='Patient is on actively dying protocol.';
export function setPatientFlag(raw,id,flag,value){
 if(!['pFlag','palliativeFlag','onADP'].includes(flag)||typeof value!=='boolean')throw new Error('Invalid patient flag.');
 const roster=normalize(raw),matches=['patients','otherPatients'].flatMap(collection=>roster[collection].filter(p=>String(p.id)===String(id)).map(patient=>({collection,patient})));
 if(matches.length!==1)throw new Error('Flag changes require one active roster patient.');
 const {collection,patient}=matches[0];
 if(Boolean(patient[flag])===value)return roster;
 const updated={...patient,[flag]:value};
 if(!value&&(flag==='palliativeFlag'||flag==='onADP'))delete updated.onADP;
 return validate({...roster,[collection]:roster[collection].map(p=>p===patient?updated:p)});
}

export const hasActiveIssue=patient=>patient?.activeIssue?.status==='active';
export const hasReallyUrgentIssue=patient=>hasActiveIssue(patient)&&patient.activeIssue.reallyUrgent===true;
export function validateActiveIssue(issue){
 if(issue===undefined)return;
 const check=entry=>{
  if(!entry||!['active','resolved'].includes(entry.status)||typeof entry.description!=='string'||!entry.description.trim()||entry.description.length>500||
   (entry.reallyUrgent!==undefined&&typeof entry.reallyUrgent!=='boolean')||
   !Number.isFinite(Date.parse(entry.openedAt))||!Number.isFinite(Date.parse(entry.updatedAt))||Date.parse(entry.updatedAt)<Date.parse(entry.openedAt)||
   (entry.status==='active'?entry.resolvedAt!==null:!Number.isFinite(Date.parse(entry.resolvedAt))||entry.resolvedAt!==entry.updatedAt))throw new Error('Invalid active issue record.');
 };
 check(issue);
 if(!Array.isArray(issue.history))throw new Error('Invalid active issue history.');
 for(const entry of issue.history){check(entry);if(entry.status!=='resolved')throw new Error('Issue history must contain resolved issues.');}
}
function changeActiveIssue(raw,id,change){
 const roster=normalize(raw),matches=['patients','otherPatients'].flatMap(collection=>roster[collection].filter(p=>String(p.id)===String(id)).map(patient=>({collection,patient})));
 if(matches.length!==1)throw new Error('Choose one active roster patient.');
 const {collection,patient}=matches[0],activeIssue=change(patient.activeIssue);
 return validate({...roster,[collection]:roster[collection].map(p=>p===patient?{...p,activeIssue}:p)});
}
export function saveActiveIssue(raw,id,description,options={}){
 // Older callers supply the timestamp directly. A wording-only edit keeps the current priority.
 const {now=new Date().toISOString(),reallyUrgent}=typeof options==='string'?{now:options}:options;
 if(reallyUrgent!==undefined&&typeof reallyUrgent!=='boolean')throw new Error('Invalid active issue priority.');
 if(typeof description!=='string'||!description.trim()||description.trim().length>500)throw new Error('Enter a brief follow-up description, up to 500 characters.');
 description=description.trim();
 return changeActiveIssue(raw,id,previous=>{
  if(previous?.status==='active'){
   const priorityChanged=reallyUrgent!==undefined&&reallyUrgent!==(previous.reallyUrgent===true);
   if(previous.description===description&&!priorityChanged)return previous;
   return {...previous,description,...(priorityChanged?{reallyUrgent}:{}),updatedAt:now};
  }
  let history=[];
  if(previous){const {history:past,...entry}=previous;history=[...past,entry];}
  return {status:'active',description,...(reallyUrgent?{reallyUrgent}:{}),openedAt:now,updatedAt:now,resolvedAt:null,history};
 });
}
export function resolveActiveIssue(raw,id,now=new Date().toISOString()){
 return changeActiveIssue(raw,id,previous=>{
  if(!previous)throw new Error('This patient has no active issue.');
  return previous.status==='resolved'?previous:{...previous,status:'resolved',updatedAt:now,resolvedAt:now};
 });
}

// Outstanding onboarding tasks remain editable after the New patient badge expires.
export function setMedReconciliation(raw,id,completed,asOf=today()){
 return setNewPatientCompletion(raw,id,'medReconciliationDate',completed,asOf);
}
export function setPmhxUploaded(raw,id,completed,asOf=today()){
 return setNewPatientCompletion(raw,id,'pmhxUploadedDate',completed,asOf);
}
function setNewPatientCompletion(raw,id,field,completed,asOf){
 const roster=normalize(raw);dateParts(asOf);
 const collection=['patients','otherPatients'].find(k=>roster[k].some(p=>String(p.id)===String(id)));
 const p=collection&&roster[collection].find(p=>String(p.id)===String(id));
 if(!p||typeof completed!=='boolean')throw new Error('Choose an active new patient.');
 dateParts(p.panelAddedDate);
 const days=(Date.parse(asOf)-Date.parse(p.panelAddedDate))/86400000;
 if(!p.newPanelPatient||days<0)throw new Error('Completion controls require a patient whose panel start date has arrived.');
 return {...roster,[collection]:roster[collection].map(x=>x===p?{...x,[field]:completed?(p[field]||asOf):''}:x)};
}
