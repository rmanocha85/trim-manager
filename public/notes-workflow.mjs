import {roundCandidates,snapshotPatient,orderedEntries,clinicalRecords,isReviewed,markReviewed,touch} from './notes-core.mjs?v=20261129-workos1';

export const DEFAULT_MODEL='gpt-5.6-sol';
export const DEFAULT_STYLE='Keep routine Assessments brief. Address my active focus problems and today’s relevant changes. Avoid repeating the full history, medication list or unchanged investigations. Match my latest approved wording and structure where appropriate.';
export function freezeUnit(day,people,ledger,units,unit){
  day.cohorts||={};
  if(day.cohorts[unit])return false;
  day.cohorts[unit]={capturedAt:new Date().toISOString(),patients:roundCandidates(people,ledger,day,unit).map(p=>snapshotPatient(p,units))};
  return true;
}
export function cohortPatients(day,people,unit){
  return (day.cohorts?.[unit]?.patients||[]).map(p=>({...p,panel:true,unit:p.unitId,...people.find(x=>x.key===p.key),unit:p.unitId}));
}
export function setNotSeen(entry,value){
  if(Boolean(entry.notSeen)===value)return;
  entry.notSeen=value;entry.confirmed=false;touch(entry);
  if(entry.assessment)entry.needsRegeneration=true;
}
export function focusList(c){return (c?.routineFocus?.problems||[]).filter(p=>!p.retiredAt);}
export function saveFocus(c,problems){
  if(problems.some(p=>!p.name?.trim()))throw new Error('Give each focus problem a name.');
  const now=new Date().toISOString();
  c.routineFocus={version:(c.routineFocus?.version||0)+1,updatedAt:now,problems:problems.map(p=>({...p,name:p.name.trim(),context:(p.context||'').trim()}))};
  c.updatedAt=now;
}
// Includes both input and editable output. A background result must never overwrite
// a physician edit, an exclusion, a new focus list, or a later generation request.
export function generationStamp(e,c,style){
  return JSON.stringify({version:e.version,notSeen:Boolean(e.notSeen),focus:c?.routineFocus||null,style:style||DEFAULT_STYLE,summary:c?.summaryMarkdown||'',clinicalRecords:clinicalRecords(c),lastReviewed:c?.lastReviewed||null});
}
export function applyGeneration(entry,patientContext,style,item,batch){
  if(entry.generation?.batchId!==batch.id)return false;
  if(item.status==='failed'){entry.generation.status='failed';entry.generation.error=item.error;return true;}
  if(item.status!=='complete')return false;
  if(generationStamp(entry,patientContext,style)!==item.stamp){entry.generation.status='stale';entry.needsRegeneration=true;return true;}
  entry.generatedAssessment=item.result.assessment;entry.assessment=item.result.assessment;
  entry.proposedSummary=item.result.summaryMarkdown;entry.generatedAt=item.completedAt;
  entry.focusSnapshot=structuredClone(patientContext?.routineFocus||null);
  entry.generation={batchId:batch.id,status:'complete',model:batch.model,effort:batch.effort,generatedAt:item.completedAt};
  entry.needsRegeneration=false;touch(entry);return true;
}
export function approvePage(entries,context,date){
  if(!entries.length)throw new Error('No outputs on this page to approve.');
  // Validate the entire page before changing any approval.
  for(const e of entries)if(e.notSeen||!e.confirmed||!e.assessment?.trim()||e.needsRegeneration||['queued','running','failed','stale'].includes(e.generation?.status))throw new Error('Finish or regenerate every included note on this page before approval.');
  for(const e of entries)if(!isReviewed(e))markReviewed(e,context,date);
}
export function resetPending(day,keys,resetId){
  const result=structuredClone(day);result.pendingResets||=[];
  const removable=keys.filter(k=>result.entries[k]&&!isReviewed(result.entries[k])&&!result.entries[k].reviews?.length);
  for(const key of removable)delete result.entries[key];
  result.pendingResets.push({id:resetId,keys:removable,at:new Date().toISOString()});
  return result;
}
export function reconcileResets(saved,recovered){
  const result=structuredClone(recovered),known=new Set((recovered.pendingResets||[]).map(r=>r.id));
  for(const reset of saved.pendingResets||[])if(!known.has(reset.id)){
    for(const key of reset.keys){const e=result.entries[key];if(e&&!isReviewed(e)&&!e.reviews?.length)delete result.entries[key];}
  }
  result.pendingResets=structuredClone(saved.pendingResets||[]);return result;
}
