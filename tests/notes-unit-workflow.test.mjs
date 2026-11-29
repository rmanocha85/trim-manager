import test from 'node:test';
import assert from 'node:assert/strict';
import {dayRecord,contextRecord,startVisit,editVisit,isReviewed,generationInput,makeHandoff} from '../public/notes-core.mjs';
import {freezeUnit,cohortPatients,setNotSeen,saveFocus,generationStamp,applyGeneration,approvePage,resetPending,reconcileResets} from '../public/notes-workflow.mjs';
import {blankLedger} from '../public/core.mjs';
import {NotesJobs} from '../notes-jobs.mjs';
import {LocalNotesStore} from '../notes-local.mjs';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
const units=[{id:'cedar',name:'Synthetic Cedar',floor:1}];
const people=[1,2].map(n=>({key:'phn:'+String(n).padStart(10,'0'),phn:String(n).padStart(10,'0'),id:'synthetic-'+n,name:'Synthetic '+n,unit:'cedar',room:String(n),panel:true}));
function fixture(){const day=dayRecord('test','2026-11-08'),context=contextRecord('test'),ledger=blankLedger('test');for(const p of people){ledger.baselines[p.key]={date:'2025-01-01'};context.patients[p.key]={patient:p,summaryMarkdown:'Synthetic history'};}return {day,context,ledger};}
test('daily cohort survives billing, exclusion and roster unit changes',()=>{
 const {day,ledger}=fixture();freezeUnit(day,people,ledger,units,'cedar');
 ledger.baselines[people[0].key]={date:day.serviceDate};
 freezeUnit(day,people.slice(1),ledger,units,'cedar');assert.equal(cohortPatients(day,people, 'cedar').length,2);
 assert.equal(cohortPatients(day,[{...people[0],unit:'other'},people[1]],'cedar')[0].unit,'cedar');
});
test('background outputs cannot replace newer input, focus, exclusion or physician edits',()=>{
 for(const mutate of [(e,c)=>editVisit(e,'input','New finding'),(e,c)=>saveFocus(c,[{id:'one',name:'Diabetes'}]),e=>setNotSeen(e,true),e=>editVisit(e,'assessment','Physician text')]){
  const {day,context,ledger}=fixture(),e=startVisit(day,people[0],units,ledger),c=context.patients[e.patient.key];e.confirmed=true;
  const stamp=generationStamp(e,c);e.generation={batchId:'job',status:'running'};mutate(e,c);
  applyGeneration(e,c,undefined,{status:'complete',stamp,result:{assessment:'AI output',summaryMarkdown:'history'}},{id:'job',model:'fake',effort:'high'});
  assert.equal(e.generation.status,'stale');assert.notEqual(e.assessment,'AI output');assert.equal(isReviewed(e),false);
 }
});
test('approval validates the whole page, retains final edits and makes exact handoff',()=>{
 const {day,context,ledger}=fixture(),entries=people.map(p=>startVisit(day,p,units,ledger));
 entries.forEach(e=>e.confirmed=true);entries[0].assessment='Physician final';entries[0].generatedAssessment='Long generated draft';
 assert.throws(()=>approvePage(entries,context,day.serviceDate));assert.equal(isReviewed(entries[0]),false);
 entries[1].assessment='Second final';approvePage(entries,context,day.serviceDate);
 assert.equal(makeHandoff(day).patients[0].assessment,'Physician final');assert.equal(entries[0].reviews[0].generatedAssessment,'Long generated draft');
 const next=dayRecord('test','2026-11-09'),e=startVisit(next,people[0],units,ledger);e.confirmed=true;
 const input=generationInput(e,context,next.serviceDate);assert.equal(input.previousReviewedNote,'Physician final');assert.equal(input.physicianStyle.examples[0].approved,'Physician final');assert.equal(input.today.input,'');
 assert.ok(!JSON.stringify(input).includes('0000000001'));setNotSeen(entries[1],true);assert.equal(makeHandoff(day).patients.length,1);
});
test('pending reset cannot delete approved history or resurrect from old recovery',()=>{
 const {day,context,ledger}=fixture(),entries=people.map(p=>startVisit(day,p,units,ledger));entries[0].confirmed=true;entries[0].assessment='Reviewed';approvePage([entries[0]],context,day.serviceDate);
 const old=structuredClone(day),reset=resetPending(day,people.map(p=>p.key),'reset');
 assert.equal(Object.keys(reset.entries).length,1);assert.deepEqual(reset.entries[people[0].key],old.entries[people[0].key]);
 const recovered=reconcileResets(reset,old);assert.equal(Object.keys(recovered.entries).length,1);
});
test('reset stores tombstones for browser-only drafts and rejects stale or reviewed selections',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'trim-reset-'));
 try{
  const store=new LocalNotesStore(path.join(root,'notes'),path.join(root,'locks')),{day,context,ledger}=fixture();
  await store.save('patient-context.json',context,'new');
  const e=startVisit(day,people[0],units,ledger);e.confirmed=true;e.assessment='Approved';approvePage([e],context,day.serviceDate);
  const saved=await store.save('visits/'+day.serviceDate+'.json',day,'new');
  const request={datasetId:'test',date:day.serviceDate,keys:[people[1].key],resetId:'reset-id'};
  await assert.rejects(store.resetPending(request,'new'),/changed/);
  await assert.rejects(store.resetPending({...request,keys:[people[0].key]},saved.etag),/reviewed/);
  const reset=await store.resetPending(request,saved.etag);assert.deepEqual(reset.data.entries[people[0].key],e);assert.deepEqual(reset.data.pendingResets[0].keys,[people[1].key]);
  const old=structuredClone(day);startVisit(old,people[1],units,ledger);assert.equal(Object.keys(reconcileResets(reset.data,old).entries).length,1);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('durable jobs retain completed outputs, isolate patient failure, and recover interruptions',async()=>{
 let saved=null,release;const gate=new Promise(r=>release=r),requests=[];
 const store={load:async()=>saved,save:async value=>{saved=structuredClone(value);}};
 const queue=new NotesJobs('',{generate:async input=>{requests.push(input);await gate;if(input.context.fail)throw new Error('Synthetic failure');return {assessment:'Draft',summaryMarkdown:'History'};}},store);
 const value={id:'test-batch',datasetId:'test',date:'2026-11-08',unit:'cedar',model:'synthetic',effort:'high',items:people.map((p,i)=>({key:p.key,stamp:'stamp',context:{serviceDate:'2026-11-08',fail:i===1},images:[]}))};
 await queue.submit(value);assert.equal((await queue.list('test',value.date))[0].items.length,2);release();
 for(let i=0;i<100&&queue.running;i++)await new Promise(r=>setTimeout(r,5));
 assert.deepEqual(saved.jobs[0].items.map(i=>i.status),['complete','failed']);assert.equal(requests[0].effort,'high');
 assert.equal((await queue.submit(value)).id,value.id);assert.equal(requests.length,2);
 saved.jobs[0].items[1].status='running';const restarted=new NotesJobs('',{},store);await restarted.load();assert.equal(saved.jobs[0].items[0].result.assessment,'Draft');assert.match(saved.jobs[0].items[1].error,/interrupted/);
});
