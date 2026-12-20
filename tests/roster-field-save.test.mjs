import {editQuickNote,edit,editOtherLocation,pendingRosterChanges} from '../public/patients-core.mjs';
import {patientName} from '../public/patient-names.mjs';
import {matchesPatientSearch} from '../public/workspace.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareRosterFieldSave} from '../public/roster-field-save.mjs';
import {normalizeRoster,blankLedger,planNewPatients} from '../public/core.mjs';
import {mergeRoster} from '../public/roster-merge.mjs';
const fixture=()=>({patients:[{id:'one',name:'Example, Alex',phn:'0000000001',room:'1'}],otherPatients:[{id:'two',name:'Example, Robin',phn:'0000000002',ava:'1234567'}],removedPatients:[],units:[],billingDates:[],custom:{keep:true}});
const contact={name:'Example, Casey',relationship:'Son',phone:'604-555-0100',extension:'42'};
function args(){const base=fixture();return {base,local:structuredClone(base),remote:structuredClone(base),patientId:'one',field:'familyContacts',expected:[],next:[contact]};}
test('field save preserves pending edits locally and remote changes without persisting pending edits',()=>{
  const a=args();a.local.patients[0].room='2';a.remote.otherPatients[0].room='3';
  const result=prepareRosterFieldSave(a);
  assert.equal(result.saved.patients[0].room,'1');assert.equal(result.pending.patients[0].room,'2');
  assert.equal(result.pending.otherPatients[0].room,'3');assert.deepEqual(result.saved.patients[0].familyContacts,[contact]);
  assert.deepEqual(result.saved.custom,{keep:true});assert.equal(a.remote.patients[0].familyContacts,undefined);
});
test('Other Patients Ava saves share the same adapter and reject duplicate or stale identifiers',()=>{
  const a={...args(),patientId:'two',field:'ava',expected:'1234567',next:'7654321'};
  assert.equal(prepareRosterFieldSave(a).saved.otherPatients[0].ava,'7654321');
  a.remote.patients[0].ava='7654321';assert.throws(()=>prepareRosterFieldSave(a),/already assigned/);
  delete a.remote.patients[0].ava;a.remote.otherPatients[0].ava='3456789';assert.throws(()=>prepareRosterFieldSave(a),/changed elsewhere/);
});
test('field writes refuse moved identities, edited contacts, unsaved same-field work and unrelated merge conflicts',()=>{
  let a=args();a.remote.patients[0].phn='0000000003';assert.throws(()=>prepareRosterFieldSave(a),/identity/);
  a=args();a.remote.patients[0].familyContacts=[contact];assert.throws(()=>prepareRosterFieldSave({...a,next:[{...contact,phone:'604-555-0199'}]}),/changed elsewhere/);
  a=args();a.local.patients[0].familyContacts=[contact];assert.throws(()=>prepareRosterFieldSave({...a,expected:[contact]}),/pending changes/);
  a=args();a.local.patients[0].room='2';a.remote.patients[0].room='3';assert.throws(()=>prepareRosterFieldSave(a),/other pending roster conflicts/);
});
test('lost acknowledgement can be retried idempotently without losing other pending work',()=>{
  const a=args();a.remote.patients[0].familyContacts=[contact];a.local.patients[0].room='2';
  const result=prepareRosterFieldSave(a);assert.equal(result.pending.patients[0].room,'2');assert.deepEqual(result.saved,a.remote);
});

test('quick notes stay local through scoped saves, clear cleanly and never enter Billing',()=>{
  for(const collection of ['patients','otherPatients']){
    const a=args(),original=a.local[collection][0];
    const staged=editQuickNote(a.local,original,'  First line\n<Second> & "last"  ');
    const patient=staged[collection][0];
    assert.equal(patient.quickNote,'First line\n<Second> & "last"');
    assert.deepEqual(a.local,a.base);
    assert.throws(()=>prepareRosterFieldSave({...a,field:'quickNote'}),/Unsupported/);
    const result=prepareRosterFieldSave({...a,local:staged});
    assert.equal(result.saved[collection][0].quickNote,undefined);
    assert.equal(result.pending[collection][0].quickNote,patient.quickNote);
    const normalized=normalizeRoster(staged);
    assert.equal('quickNote' in normalized[collection][0],false);
    assert.equal(JSON.stringify(planNewPatients(blankLedger('test'),normalized)).includes('First line'),false);
    assert.deepEqual(editQuickNote(staged,patient,'  '),a.base);
    assert.throws(()=>editQuickNote(staged,original,'overwrite'),/changed/);
    assert.throws(()=>editQuickNote(staged,patient,{}),/plain text/);
  }
});

test('preferred names leave full names, identity keys, legacy nicknames and unrelated fields intact',()=>{
  const base=fixture();
  base.patients[0].name='Example, Alex Lee (Lex)';
  const local=edit(base,'one',{preferredName:'  Ally  '});
  const person=local.patients[0];
  assert.equal(patientName(person),'Example, Alex (Ally)');
  assert.deepEqual(person,{...base.patients[0],preferredName:'Ally'});
  const normalized=normalizeRoster(local).patients[0];
  assert.equal(normalized.key,normalizeRoster(base).patients[0].key);
  for(const query of ['Ally','LEX','Alex Lee','Example'])assert.ok(matchesPatientSearch(normalized,query));
  assert.equal(pendingRosterChanges(base,local)[0].fields[0].label,'Preferred name');
  assert.equal(patientName(edit(local,'one',{preferredName:'Lex'}).patients[0]),'Example, Alex (Lex)');
  assert.deepEqual(edit(local,'one',{preferredName:''}),base);
  const other=editOtherLocation(base,'two',{preferredName:'Rob',unit:'',room:'42'});
  assert.equal(patientName(other.otherPatients[0]),'Example, Robin (Rob)');
  assert.equal(other.otherPatients[0].ava,'1234567');
});

test('staged notes and preferred names merge unrelated edits and guard changed identities, moves and conflicts',()=>{
  for(const field of ['quickNote','preferredName']){
    const {base,local,remote}=args();
    local.patients[0][field]='Local';
    remote.patients[0].room='7';
    const merged=mergeRoster(base,local,remote);
    assert.equal(merged.conflicts.length,0);
    assert.deepEqual(merged.roster.patients[0],{...local.patients[0],room:'7'});
    for(const change of [{[field]:'Remote'},{phn:'0000000003'},{name:'Different, Person'}]){
      const concurrent=structuredClone(remote);Object.assign(concurrent.patients[0],change);
      assert.equal(mergeRoster(base,local,concurrent).conflicts.length,1);
    }
    remote.otherPatients.push(remote.patients.pop());
    assert.equal(mergeRoster(base,local,remote).conflicts.length,1);
    remote.otherPatients.pop();
    assert.equal(mergeRoster(base,local,remote).conflicts.length,1);
  }
});
