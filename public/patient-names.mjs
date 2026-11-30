// One patient-name presentation rule for Work OS. Never guess surname boundaries.
// Existing mixed-case spelling (McDonald, deVries) remains authoritative.
export function formatNameInput(value){
  return String(value??'').replace(/\p{L}[\p{L}\p{M}]*/gu,word=>{
    if(/^(II|III|IV)$/.test(word))return word;
    const [first]=word;
    if(word!==word.toUpperCase()&&word!==word.toLowerCase())return word;
    return first.toUpperCase()+word.slice(first.length).toLowerCase();
  }).replace(/\s*,\s*/gu,', ');
}
export const formatNamePart=value=>formatNameInput(value).trim();
export function rosterName(lastName,firstName){
  if(!lastName?.trim()||!firstName?.trim())throw new Error('Verified last and given names are required.');
  return formatNamePart(lastName)+', '+formatNamePart(firstName);
}
// Full names are for intake/storage; display formatting must never feed a save.
export function fullPatientName(patient){
  if(patient&&typeof patient==='object'){
    if(patient.lastName?.trim()&&patient.firstName?.trim())return rosterName(patient.lastName,patient.firstName);
    return formatNamePart(patient.name);
  }
  return formatNamePart(patient);
}
const text=value=>typeof value==='string'?value.trim():'';
const preferredKeys=['preferredName','shortName','nickname'];
export function patientNameFields(patient){
  const fields={};
  for(const key of ['lastName','firstName',...preferredKeys])if(text(patient?.[key]))fields[key]=patient[key];
  if(Array.isArray(patient?.nameAliases))fields.nameAliases=patient.nameAliases.filter(v=>typeof v==='string');
  return fields;
}
export function patientName(patient){
  const record=patient&&typeof patient==='object'?patient:{name:patient};
  const full=fullPatientName(record),comma=full.indexOf(',');
  const surname=comma<0?'':full.slice(0,comma).trim();
  let given=comma<0?full:full.slice(comma+1).trim(),inline='';
  given=given.replace(/\(([^()]*)\)|\[([^\[\]]*)\]/gu,(_,round,square)=>{inline||=text(round||square);return ' ';}).replace(/\s+/gu,' ').trim();
  // Explicit firstName is a verified field, including compound first names.
  // Unstructured text without a comma has no safe surname/given boundary.
  if(surname&&!(text(record.lastName)&&text(record.firstName)))given=given.split(/\s+/u)[0]||'';
  const sourceInline=text(record.name).match(/\(([^()]*)\)|\[([^\[\]]*)\]/u);
  const preferred=formatNamePart(preferredKeys.map(k=>text(record[k])).find(Boolean)||inline||sourceInline?.[1]||sourceInline?.[2]);
  const base=surname?[surname,given].filter(Boolean).join(', '):given;
  if(!base)return '';
  return base+(preferred&&preferred.toLocaleLowerCase()!==given.toLocaleLowerCase()?' ('+preferred+')':'');
}
export function patientNameSearchValues(patient){
  if(!patient||typeof patient!=='object')return [patientName(patient),text(patient)];
  return [patientName(patient),patient.name,patient.lastName,patient.firstName,...preferredKeys.map(k=>patient[k]),...(Array.isArray(patient.nameAliases)?patient.nameAliases:[])].filter(v=>typeof v==='string'&&v.trim());
}
