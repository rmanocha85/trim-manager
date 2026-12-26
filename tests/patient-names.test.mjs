import test from 'node:test';
import assert from 'node:assert/strict';
import {patientName,fullPatientName,patientNameSearchValues,formatNameInput,rosterName} from '../public/patient-names.mjs';
import {nameHTML,identityCopies} from '../public/patient-identity.mjs';
import {rosterName as intakeName} from '../scripts/clinic-patient-names.mjs';
test('shared display and intake preserve surname order, punctuation, accents and established casing',()=>{
 for(const [raw,expected] of [['SMITH, ALEX','Smith, Alex'],['smith,alex','Smith, Alex'],["O’NEILL, ÉLISE-MARIE","O’Neill, Élise-Marie"],['McDonald, Jean-Luc','McDonald, Jean-Luc'],['deVries, Alex III','deVries, Alex'],['LEE CHAN, ANNE MARIE','Lee Chan, Anne'],['Unknown Order','Unknown Order']])assert.equal(patientName(raw),expected);
 assert.equal(patientName({name:'Old, Name',lastName:'ÉLAN',firstName:'ALEX'}),'Élan, Alex');
 assert.equal(patientName(null),'');assert.equal(patientName({}),'');
 assert.equal(intakeName,rosterName);assert.equal(intakeName('SMITH','ALEX'),'Smith, Alex');
 assert.equal(formatNameInput('smith, alex '),'Smith, Alex ');
});
test('name display and copy agree without mutating source identity',()=>{
 const p={name:'EXAMPLE, ALEX',phn:'0000000001',ava:'123456'},before=structuredClone(p),html=nameHTML(p);
 assert.match(html,/>Example, Alex<\/a>/);assert.match(html,/data-copy-value="Example, Alex"/);assert.match(html,/patients\/123456/);assert.deepEqual(p,before);
});

test('the second copy action requires a ten-digit PHN and does not print the number',()=>{
 const patient={name:'EXAMPLE, ALEX',preferredName:'LEX',phn:'0000 000-001',ava:'123456'};
 const html=nameHTML(patient);
 assert.deepEqual([...html.matchAll(/data-copy-value="([^"]+)"/g)].map(match=>match[1]),['Example, Alex (Lex)','0000000001']);
 assert.equal(html.replace(/<[^>]*>/g,''),'Example, Alex (Lex)');
 assert.equal(identityCopies(''),'');
 for(const phn of [null,'','000000001','00000000011','00000x00001']){
  const actions=identityCopies({...patient,phn});
  assert.match(actions,/name-copy/);
  assert.doesNotMatch(actions,/phn-copy/);
 }
});

import {normalizeRoster,blankLedger,rosterView} from '../public/core.mjs';
import {matchesPatientSearch} from '../public/workspace.mjs';
import {oatPatientMatches} from '../public/oat-patient-status.mjs';
import {searchMatches} from '../public/workos-ui.mjs';
import {addFacilityPatient} from '../public/il-data.mjs';
test('middle names are display-only; declared preferred names and all aliases are searchable',()=>{
 const p={id:'test',name:'DE LA CRUZ, ROBERT JAMES',preferredName:'BOB',shortName:'ROBBIE',nameAliases:['CRUZ, ROBERTO'],phn:'0000000001'},before=structuredClone(p);
 assert.equal(patientName(p),'De La Cruz, Robert (Bob)');
 for(const query of ['bob','cruz bob','James','Robbie','Roberto','Robert James']){
  assert.ok(searchMatches(query,patientNameSearchValues(p)),query);
  assert.ok(matchesPatientSearch(p,query),query);assert.ok(oatPatientMatches(p,query),query);
 }
 assert.equal(fullPatientName(p),'De La Cruz, Robert James');
 const view=rosterView(normalizeRoster({patients:[p],units:[]}),blankLedger());
 assert.equal(patientName(view[0]),'De La Cruz, Robert (Bob)');assert.equal(view[0].name,p.name);
 assert.deepEqual(p,before);
});
test('inline brackets, explicit fields, compound first names, blanks and HTML stay safe',()=>{
 for(const raw of ['SMITH, ROBERT JAMES (BOB)','SMITH, ROBERT [BOB] JAMES']){
  assert.equal(patientName(raw),'Smith, Robert (Bob)');assert.equal(patientName(patientName(raw)),patientName(raw));
 }
 assert.equal(patientName({name:'SMITH, ROBERT JAMES (BOB)',preferredName:'ROB'}),'Smith, Robert (Rob)');
 assert.equal(patientName({name:'SMITH, ROBERT JAMES',nameAliases:['BOB']}),'Smith, Robert');
 assert.equal(patientName({name:'SMITH, ROBERT',preferredName:'  '}),'Smith, Robert');
 assert.equal(patientName({name:'SMITH, ROBERT',preferredName:'ROBERT'}),'Smith, Robert');
 const p={lastName:'LEE CHAN',firstName:'ANNE MARIE',middleName:'ELIZABETH',preferredName:'ANNIE'};
 assert.equal(patientName(p),'Lee Chan, Anne Marie (Annie)');assert.match(nameHTML(p),/data-copy-value="Lee Chan, Anne Marie \(Annie\)"/);
 assert.equal(patientName({name:'Unknown Name Order',preferredName:'Short'}),'Unknown Name Order (Short)');
 assert.ok(!nameHTML({name:'SMITH, ROBERT',preferredName:'<script>'}).includes('<script>'));
});
test('facility intake retains full given names rather than the shortened display',()=>{
 const data={schemaVersion:1,sites:{carrington:{patients:[]}}};
 const result=addFacilityPatient(data,'carrington',{name:'EXAMPLE, ALEX JAMES (LEX)',ava:'123456'});
 assert.equal(result.sites.carrington.patients[0].name,'Example, Alex James (Lex)');assert.equal(data.sites.carrington.patients.length,0);
});

test('structured names keep a recorded inline preferred name',()=>{assert.equal(patientName({name:'SMITH, ROBERT JAMES (BOB)',lastName:'SMITH',firstName:'ROBERT'}),'Smith, Robert (Bob)');assert.equal(patientName({name:'',preferredName:'BOB'}),'');});
