import {phoneLink,contactGroup} from './clinic-contacts.mjs?v=20261129-fixes1';
export function primaryContact(contacts=[]){
 const callable=contacts.filter(c=>phoneLink(c.phone,c.extension));
 const primary=contacts.filter(c=>c.primary===true);
 return primary.length===1?(phoneLink(primary[0].phone,primary[0].extension)?primary[0]:null):!primary.length&&callable.length===1?callable[0]:null;
}
export function updateContact(contacts,index,fields){
 if(!Number.isInteger(index)||index < -1||index>=contacts.length)throw new Error('Contact changed. Reopen the editor.');
 if(!String(fields.name||'').trim()||!phoneLink(fields.phone,fields.extension))throw new Error('Enter a contact name and one valid phone number.');
 const next=structuredClone(contacts);
 if(fields.primary===true)for(const c of next)if(!fields.type||contactGroup(c)===fields.type)c.primary=false;
 if(index===-1)next.push(structuredClone(fields));else next[index]={...next[index],...structuredClone(fields)};
 return next;
}
export function applyContactField(patient,action,{field='contacts',now=new Date().toISOString()}={}){
 if(action.expectedPhn!==(patient.phn||'')||action.expectedName!==patient.name)throw new Error('Patient identity changed. Reload before saving.');
 if(action.type==='patient-ava'){
  if(String(patient.ava??patient.emrNumber??'')!==action.expectedAva||JSON.stringify(patient.avaHistory||[])!==action.expectedAvaHistory)throw new Error('Ava number changed elsewhere. Reload before saving.');
  if(!/^\d{6,10}$/.test(action.ava))throw new Error('Enter an Ava EMR number containing 6–10 digits.');
  const key=Object.hasOwn(patient,'emrNumber')&&!Object.hasOwn(patient,'ava')?'emrNumber':'ava';
  if(action.ava===String(patient[key]||''))return;
  patient.avaHistory=[...(patient.avaHistory||[]),{previous:String(patient[key]||''),value:action.ava,at:now,source:'Physician edit in Work OS'}];
  patient[key]=action.ava;
 }else if(action.type==='patient-contact'){
  if(JSON.stringify(patient[field]||[])!==action.expectedContacts)throw new Error('Contacts changed elsewhere. Reload before saving.');
  const allowed=['name','relationship','phone','extension','primary','type'];
  if(Object.keys(action.fields||{}).some(k=>!allowed.includes(k)))throw new Error('Unsupported contact field.');
  if(action.fields.type&&!['patient','family','care','other'].includes(action.fields.type))throw new Error('Choose a contact type.');
  patient[field]=updateContact(patient[field]||[],action.index,action.fields);
 }else throw new Error('Unsupported patient field.');
}
