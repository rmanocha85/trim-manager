import test from 'node:test';
import assert from 'node:assert/strict';
import {setPatientFlag,add,remove,edit,pendingRosterChanges,isOnADP} from '../public/patients-core.mjs';
import {normalizeRoster} from '../public/core.mjs';
import {mergeRoster} from '../public/roster-merge.mjs';
const person=(id)=>({id,name:'Example, '+id,phn:id.padStart(10,'0'),ava:'12345'+id,unit:'cedar',room:id,pFlag:true,extra:{keep:true}});
const roster=()=>({patients:[person('1')],otherPatients:[{...person('2'),doctor:'Example doctor'}],removedPatients:[{...person('3'),removedDate:'2026-11-01'}],units:[{id:'cedar',name:'CEDAR'}],billingDates:[]});
test('ADP requires explicit palliative status, clears independently and does not return with a later flag',()=>{
 const base=roster();
 assert.throws(()=>setPatientFlag(base,'1','onADP',true),/palliative/);
 assert.throws(()=>setPatientFlag(base,'3','onADP',true),/active/);
 assert.throws(()=>setPatientFlag(base,'2','onADP','true'),/Invalid/);
 for(const [id,collection] of [['1','patients'],['2','otherPatients']]){
  const palliative=setPatientFlag(base,id,'palliativeFlag',true);
  const active=setPatientFlag(palliative,id,'onADP',true);
  assert.equal(isOnADP(normalizeRoster(active)[collection][0]),true);
  assert.deepEqual(pendingRosterChanges(palliative,active)[0].fields.map(f=>f.label),['On ADP']);
  assert.deepEqual(setPatientFlag(active,id,'onADP',false),palliative);
  const cleared=setPatientFlag(active,id,'palliativeFlag',false);
  assert.deepEqual(setPatientFlag(cleared,id,'palliativeFlag',true),palliative);
  assert.equal(isOnADP(palliative[collection][0]),false);
 }
});
test('patient edits preserve ADP unless palliative is cleared, and readmission does not reactivate ADP',()=>{
 const active=setPatientFlag(setPatientFlag(roster(),'1','palliativeFlag',true),'1','onADP',true);
 assert.ok(isOnADP(edit(active,'1',{room:'2B'},'2026-12-17').patients[0]));
 assert.equal(edit(active,'1',{palliativeFlag:false},'2026-12-17').patients[0].onADP,undefined);
 const removed=remove(active,'1','2026-12-17');
 const readded=add(removed,{...person('1'),codes:'401',palliativeFlag:true},'2026-12-18');
 assert.equal(readded.patients[0].onADP,undefined);
});
test('clearing palliative while ADP changes requires one explicit choice and preserves unrelated edits',()=>{
 const base=setPatientFlag(roster(),'1','palliativeFlag',true);
 const local=setPatientFlag(base,'1','onADP',true),remote=setPatientFlag(base,'1','palliativeFlag',false);
 remote.patients[0].room='1509';
 const {conflicts}=mergeRoster(base,local,remote);
 assert.equal(conflicts.length,1);
 const [{id,token}]=conflicts;
 for(const side of ['local','drive']){
  const merged=mergeRoster(base,local,remote,{[id]:{token,side}});
  assert.deepEqual(merged.conflicts,[]);
  assert.deepEqual(merged.roster.patients[0],{...(side==='local'?local:remote).patients[0],room:'1509'});
 }
 const concurrent=structuredClone(base);concurrent.patients[0].room='1510';
 assert.deepEqual(mergeRoster(base,local,concurrent).roster.patients[0],{...local.patients[0],room:'1510'});
});
test('flags are independent, preserve existing identities and coverage ownership, and normalize for all workspaces',()=>{
 const raw=roster();let changed=setPatientFlag(raw,'2','palliativeFlag',true);
 assert.equal(raw.otherPatients[0].palliativeFlag,undefined);
 assert.deepEqual(changed.otherPatients[0],{...raw.otherPatients[0],palliativeFlag:true});
 assert.deepEqual(changed.patients,raw.patients);assert.deepEqual(changed.removedPatients,raw.removedPatients);
 changed=setPatientFlag(changed,'2','pFlag',false);
 assert.equal(changed.otherPatients[0].palliativeFlag,true);
 const normalized=normalizeRoster(changed);assert.equal(normalized.otherPatients[0].palliativeFlag,true);assert.equal(normalized.otherPatients[0].pFlag,false);
 assert.throws(()=>setPatientFlag(raw,'3','palliativeFlag',true),/active/);
 assert.throws(()=>setPatientFlag(raw,'1','name',true),/Invalid/);
 assert.throws(()=>setPatientFlag(raw,'1','palliativeFlag','true'),/Invalid/);
});
test('independent remote changes merge while removal versus a flag requires review',()=>{
 const base=roster(),local=setPatientFlag(base,'1','palliativeFlag',true),remote=structuredClone(base);
 remote.patients[0].room='1509';
 const merged=mergeRoster(base,local,remote);assert.equal(merged.conflicts.length,0);assert.equal(merged.roster.patients[0].room,'1509');assert.equal(merged.roster.patients[0].palliativeFlag,true);
 remote.removedPatients.push({...remote.patients.pop(),removedDate:'2026-11-05'});
 assert.equal(mergeRoster(base,local,remote).conflicts.length,1);
});
