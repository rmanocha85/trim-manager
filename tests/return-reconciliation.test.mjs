import test from 'node:test';
import assert from 'node:assert/strict';
import {updateHospitalStay,returnFromHospitalToday,undoHospitalReturn,canUndoHospitalReturn,pendingReturnReconciliations,completeReturnReconciliation,validateHospitalStays} from '../public/hospital.mjs';
import {mergeRoster} from '../public/roster-merge.mjs';
const key='phn:0000000001',date='2026-12-05';
const fixture=()=>({patients:[{id:'one',name:'Example, Alex',phn:'0000000001',newPanelPatient:true,panelAddedDate:'2026-10-01',medReconciliationDate:'2026-10-02',pmhxUploadedDate:'2026-10-03',activeIssue:{status:'active',description:'Separate follow-up',openedAt:'2026-12-01T12:00:00Z',updatedAt:'2026-12-01T12:00:00Z',resolvedAt:null,history:[]},hospitalStays:[{id:'old',admittedDate:'2026-10-10',returnedDate:'2026-10-12'},{id:'current',admittedDate:'2026-12-01',returnedDate:null}]}],otherPatients:[],units:[],billingDates:[]});
test('a newly recorded return creates a per-stay reminder; loading old returns does not',()=>{
 const raw=fixture(),copy=structuredClone(raw),{roster,undo}=returnFromHospitalToday(raw,key,date),p=roster.patients[0];
 assert.deepEqual(raw,copy);assert.deepEqual(pendingReturnReconciliations(raw.patients[0],date),[]);
 assert.deepEqual(pendingReturnReconciliations(p,date),[{stayId:'current',returnedDate:date,dueDate:'2026-12-19',overdue:false}]);
 assert.equal(pendingReturnReconciliations(p,'2026-12-19')[0].overdue,false);
 assert.equal(pendingReturnReconciliations(p,'2026-12-20')[0].overdue,true);
 assert.equal(pendingReturnReconciliations(p,'2027-01-31').length,1,'Overdue reminders never expire automatically');
 assert.deepEqual(undoHospitalReturn(roster,undo),raw);
});
test('completion clears only the chosen return task and preserves admission checks, other issues and dates',()=>{
 const {roster,undo}=returnFromHospitalToday(fixture(),key,date),before=structuredClone(roster);
 const next=completeReturnReconciliation(roster,key,'current',date,'2026-12-06');
 assert.deepEqual(roster,before);assert.deepEqual(pendingReturnReconciliations(next.patients[0],'2026-12-06'),[]);
 assert.equal(next.patients[0].hospitalStays[1].returnReconciliation.completedDate,'2026-12-06');
 const expected=structuredClone(before);expected.patients[0].hospitalStays[1].returnReconciliation.completedDate='2026-12-06';assert.deepEqual(next,expected);
 assert.equal(canUndoHospitalReturn(next,undo),false,'Cannot undo a return after its reconciliation changed');
 assert.deepEqual(completeReturnReconciliation(next,key,'current',date,'2026-12-07'),next,'Repeated completion is idempotent');
});
test('repeat hospital visits require separate reconciliation; date corrections and reopening are handled',()=>{
 let raw=returnFromHospitalToday(fixture(),key,date).roster;
 raw=completeReturnReconciliation(raw,key,'current',date,date);
 const same=updateHospitalStay(raw,key,{id:'current',admittedDate:'2026-12-01',returnedDate:date},date);
 assert.deepEqual(pendingReturnReconciliations(same.patients[0],date),[]);
 const corrected=updateHospitalStay(raw,key,{id:'current',admittedDate:'2026-12-01',returnedDate:'2026-12-04'},date);
 assert.equal(pendingReturnReconciliations(corrected.patients[0],date)[0].dueDate,'2026-12-18');
 const reopened=updateHospitalStay(raw,key,{id:'current',admittedDate:'2026-12-01',returnedDate:null},date);
 assert.equal(reopened.patients[0].hospitalStays[1].returnReconciliation,undefined);
 raw=updateHospitalStay(raw,key,{admittedDate:'2026-12-10',returnedDate:'2026-12-31'},'2026-12-31');
 assert.equal(pendingReturnReconciliations(raw.patients[0],'2027-01-01')[0].dueDate,'2027-01-14');
 assert.equal(raw.patients[0].hospitalStays[1].returnReconciliation.completedDate,date);
});
test('both roster ownership groups support completion with identity and date guards',()=>{
 const raw=fixture();raw.otherPatients=raw.patients;raw.patients=[];
 const returned=returnFromHospitalToday(raw,key,date).roster;
 const next=completeReturnReconciliation(returned,key,'current',date,date);
 assert.equal(next.otherPatients[0].hospitalStays[1].returnReconciliation.completedDate,date);
 assert.throws(()=>completeReturnReconciliation(returned,key,'current','2026-12-04',date),/changed/);
 assert.throws(()=>completeReturnReconciliation(returned,key,'current',date,'2026-12-04'),/changed/);
 assert.throws(()=>completeReturnReconciliation(returned,'phn:0000000002','current',date,date),/verified/);
 const invalid=structuredClone(returned.otherPatients[0]);invalid.hospitalStays[1].returnReconciliation.completedDate='2026-12-01';assert.throws(()=>validateHospitalStays(invalid),/reconciliation/);
});
test('a competing return correction conflicts with completion while unrelated fields merge',()=>{
 const base=returnFromHospitalToday(fixture(),key,date).roster;
 const local=completeReturnReconciliation(base,key,'current',date,date);
 const remote=updateHospitalStay(base,key,{id:'current',admittedDate:'2026-12-01',returnedDate:'2026-12-04'},date);
 assert.equal(mergeRoster(base,local,remote).conflicts.length,1);
 const independent=structuredClone(base);independent.patients[0].room='201';
 const merged=mergeRoster(base,local,independent);assert.equal(merged.conflicts.length,0);assert.equal(merged.roster.patients[0].room,'201');assert.equal(merged.roster.patients[0].hospitalStays[1].returnReconciliation.completedDate,date);
});
