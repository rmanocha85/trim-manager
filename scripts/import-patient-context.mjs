import {organizePatient,profileUpdate} from '../public/clinical-profile.mjs';
// Apply a physician-authorized, verified extraction batch. Extraction is a separate step.
// The prepared file is temporary clinical data, never committed to this repository.
import {readFile,unlink} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {LocalNotesStore} from '../notes-local.mjs';
import {contextRecord,snapshotPatient} from '../public/notes-core.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
export async function importPatientContext({root,rosterPath,preparedPath,datasetId,commit=false}){
  const rosterRaw=await readFile(rosterPath),roster=JSON.parse(rosterRaw),prepared=JSON.parse(await readFile(preparedPath,'utf8'));
  const store=new LocalNotesStore(root,path.join(process.env.LOCALAPPDATA||os.tmpdir(),'TRIMNotes','locks'));
  const before=await store.load('patient-context.json'),context=structuredClone(before.data||contextRecord(datasetId));
  if(context.datasetId!==datasetId)throw new Error('Dataset mismatch.');
  const all=[...roster.patients,...(roster.otherPatients||[]),...(roster.removedPatients||[])];
  const phn=p=>String(p.phn||'').replace(/\D/g,'');
  const identify=id=>{
    if(!/^\d{10}$/.test(id))throw new Error('Invalid PHN.');
    const matches=all.filter(p=>phn(p)===id);
    if(matches.length!==1)throw new Error('PHN must match exactly one roster patient.');
    return snapshotPatient({...matches[0],phn:id,key:'phn:'+id},roster.units,true);
  };
  // Create empty records for the current physician panel; preserve former/other contexts.
  for(const p of roster.patients){
    const patient=identify(phn(p));
    context.patients[patient.key]||=organizePatient({patient,summaryMarkdown:''});
  }
  const sourceFiles=[],keys=new Set(),changedKeys=new Set(),now=new Date().toISOString();
  for(const update of prepared){
    const patient=identify(update.phn),key=patient.key;
    if(keys.has(key))throw new Error('Duplicate patient in import batch.');keys.add(key);
    const current=context.patients[key],known=new Set((current.sourceDocuments||[]).map(s=>s.sha256));
    if(!Array.isArray(update.sources)||!update.sources.length)throw new Error('An import requires source evidence.');
    if(update.sources.every(s=>known.has(s.sha256))){
      // Resume only this helper's pending deletions, including a prior unlink followed by an interrupted metadata save.
      for(const source of update.sources){
        const ref=current.sourceDocuments.find(s=>s.sha256===source.sha256);
        if(ref.fileStatus!=='pending_deletion')continue;
        if(ref.originalName!==source.originalName||path.basename(ref.originalName)!==ref.originalName)throw new Error('Invalid cleanup identity.');
        sourceFiles.push({filename:path.join(root,'Incoming',ref.originalName),sha256:ref.sha256,key,resume:true});
      }
      continue;
    }
    changedKeys.add(key);
    if(current.summaryMarkdown?.trim()||current.medicalHistory?.text||current.allergies?.entries?.length)throw new Error('Existing summary needs explicit reconciliation before replacement.');
    if(current.medicationSnapshot||current.medicationHistory?.length)throw new Error('Existing medication context needs explicit reconciliation; do not accumulate snapshots.');
    const sourceNames=[];
    for(const source of update.sources){
      if(!/^[a-f0-9]{64}$/.test(source.sha256)||source.path!==`sources/${source.sha256}${path.extname(source.originalName).toLowerCase()}`)throw new Error('Invalid source hash/path.');
      if(path.basename(source.originalName)!==source.originalName)throw new Error('Invalid incoming filename.');
      const filename=path.resolve(root,'Incoming',source.originalName);
      if(path.dirname(filename)!==path.resolve(root,'Incoming'))throw new Error('Source escaped incoming folder.');
      const raw=await readFile(filename);if(hash(raw)!==source.sha256)throw new Error('Incoming source changed after extraction.');
      sourceFiles.push({filename,sha256:source.sha256,key});
      sourceNames.push({originalName:source.originalName,sha256:source.sha256,retained:false,fileStatus:'pending_deletion'});
    }
    const next={...current,...profileUpdate({...current,patient:{...patient,...current.patient}},update.summaryMarkdown,update),followUp:update.followUp||[],reviewIssues:update.reviewIssues||[],sourceDocuments:[...(current.sourceDocuments||[]),...sourceNames],importStatus:{importedAt:now,clinicalReviewStatus:'pending',sourceDates:[update.medicationSnapshot.sourceDate,...(update.labs||[]).map(l=>l.date)]},updatedAt:now};
    next.medicationSnapshot=update.medicationSnapshot;
    if(update.labs)next.labs=[...(current.labs||[]),...update.labs];
    context.patients[key]=next;
  }
  const result={patientFiles:Object.keys(context.patients).length,updatedPatients:changedKeys.size,sourceFiles:sourceFiles.length,existingContexts:Object.keys(before.data?.patients||{}).length};
  if(!commit)return result;
  if(hash(await readFile(rosterPath))!==hash(rosterRaw))throw new Error('Roster changed; rerun matching.');
  // Standing physician instruction: no retained originals for processed Incoming imports.
  await store.save('patient-context.json',context,before.etag);
  const savedRecord=await store.load('patient-context.json'),saved=savedRecord.data;
  if(JSON.stringify(saved)!==JSON.stringify(context))throw new Error('Imported context read-back differs.');
  for(const [key,value]of Object.entries(before.data?.patients||{})){
    if(!changedKeys.has(key)&&JSON.stringify(saved.patients[key])!==JSON.stringify(value))throw new Error('An existing patient was changed unexpectedly.');
  }
  // No removal until identity, content and full record read-back verify.
  for(const source of sourceFiles){
    if(!saved.patients[source.key].sourceDocuments.some(s=>s.sha256===source.sha256))throw new Error('Source not referenced by saved patient.');
    let raw;
    try{raw=await readFile(source.filename);}catch(e){if(e.code!=='ENOENT'||!source.resume)throw e;}
    if(raw){
      if(hash(raw)!==source.sha256)throw new Error('Source changed before cleanup; left in Incoming.');
      await unlink(source.filename);
    }
    try{await readFile(source.filename);throw new Error('Source deletion did not verify.');}catch(e){if(e.code!=='ENOENT')throw e;}
    const ref=saved.patients[source.key].sourceDocuments.find(s=>s.sha256===source.sha256);
    ref.fileStatus='deleted_after_extraction';ref.deletedAt=new Date().toISOString();
  }
  await store.save('patient-context.json',saved,savedRecord.etag);
  if(JSON.stringify((await store.load('patient-context.json')).data)!==JSON.stringify(saved))throw new Error('Cleanup metadata read-back differs.');
  return {...result,verified:true};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [root,rosterPath,preparedPath,datasetId,flag]=process.argv.slice(2);
  console.log(JSON.stringify(await importPatientContext({root,rosterPath,preparedPath,datasetId,commit:flag==='--commit'})));
}
