import {contactGroup} from '../public/clinic-contacts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {primaryContact,updateContact} from '../public/contact-fields.mjs';
import {applyMaidAction} from '../public/clinic-roster-repository.mjs';
import {applyFacilityAction,saveFacilityAction} from '../public/il-data.mjs';
import {searchMatches} from '../public/workos-ui.mjs';
const a={name:'Example, Family',phone:'604-555-0100',primary:true,source:{form:'Synthetic 1632'},role:'Son',verifiedDate:'2026-01-01'},b={name:'Example, Second',phone:'604-555-0101',relationship:'Daughter'};
const patient={id:'one',name:'Example, Alex',phn:'0000000001',ava:'123456',status:'active',contacts:[a,b],custom:{preserve:true}};
const contactAction=(p,fields,index=1)=>({type:'patient-contact',patientId:p.id,expectedPhn:p.phn||'',expectedName:p.name,expectedContacts:JSON.stringify(p.contacts||[]),index,fields});
const avaAction=p=>({type:'patient-ava',patientId:p.id,expectedPhn:p.phn||'',expectedName:p.name,expectedAva:p.ava||p.emrNumber,expectedAvaHistory:JSON.stringify(p.avaHistory||[]),ava:'654321'});
test('one number dials directly; multiple numbers require an explicit unique primary',()=>{
 assert.equal(primaryContact([b]),b);assert.equal(primaryContact([a,b]),a);
 for(const contacts of [[],[b,{...b,phone:'604-555-0102'}],[a,{...b,primary:true}],[{...a,phone:'invalid'},b]])assert.equal(primaryContact(contacts),null);
 const source=[a,b],next=updateContact(source,1,{...b,primary:true});assert.equal(primaryContact(next).name,b.name);assert.equal(source[0].primary,true);assert.deepEqual(next[0].source,a.source);
});
test('MAID contact and Ava actions preserve roles, provenance, lifecycle and unrelated fields',()=>{
 const raw={schemaVersion:1,patients:[patient]},before=structuredClone(raw);
 const changed=applyMaidAction(raw,contactAction(patient,{name:b.name,phone:'604-555-0199',primary:true,type:'family'}));
 assert.equal(changed.patients[0].contacts[0].primary,false);assert.equal(changed.patients[0].contacts[1].relationship,'Daughter');assert.deepEqual(changed.patients[0].contacts[0].source,a.source);assert.deepEqual(changed.patients[0].custom,patient.custom);assert.deepEqual(raw,before);
 const own={name:'Self',phone:'604-555-0103',type:'patient',primary:true};
 assert.equal(updateContact([own,a,b],2,{...b,type:'family',primary:true})[0].primary,true,'Family primary does not clear patient primary');
 const ava=applyMaidAction(raw,avaAction(patient));assert.equal(ava.patients[0].ava,'654321');assert.equal(ava.patients[0].avaHistory[0].previous,'123456');
 assert.throws(()=>applyMaidAction(changed,contactAction(patient,b)),/changed elsewhere/);
 assert.throws(()=>applyMaidAction(raw,{...avaAction(patient),expectedPhn:'0000000002'}),/identity changed/);
 assert.throws(()=>applyMaidAction({schemaVersion:1,patients:[patient,{...patient,id:'two',phn:'0000000002',ava:'654321'}]},avaAction(patient)),/duplicate/);
 assert.throws(()=>applyMaidAction(raw,contactAction(patient,{...b,source:'overwrite'})),/Unsupported/);
});
test('facility updates keep the correct group and legacy identifier field; reject stale and duplicate IDs',()=>{
 const p={...patient,emrNumber:patient.ava};delete p.ava;
 const raw={schemaVersion:1,groups:{pleasantview_rc:{patients:[p]},pleasantview_al:{patients:[{name:'Example, Other',emrNumber:'654321',phn:'0000000002'}]}}};
 const action={...contactAction(p,{...b,primary:true}),avaKey:'123456',group:'pleasantview_rc'};
 const next=applyFacilityAction(raw,'pleasantview',action);assert.deepEqual(next.groups.pleasantview_al,raw.groups.pleasantview_al);assert.equal(next.groups.pleasantview_rc.patients[0].contacts[1].primary,true);
 const edit={...avaAction(p),avaKey:'123456',group:'pleasantview_rc'};
 assert.throws(()=>applyFacilityAction(raw,'pleasantview',edit),/already assigned/);
 edit.ava='654322';const changed=applyFacilityAction(raw,'pleasantview',edit);assert.equal(changed.groups.pleasantview_rc.patients[0].emrNumber,'654322');assert.equal(changed.groups.pleasantview_rc.patients[0].ava,undefined);
 assert.throws(()=>applyFacilityAction(raw,'pleasantview',{...action,group:'pleasantview_al'}),/moved or changed/);
 assert.throws(()=>applyFacilityAction(next,'pleasantview',action),/changed elsewhere/);
});
test('facility cloud updates conditionally write and verify full field readback',async()=>{
 const raw={schemaVersion:1,sites:{carrington:{patients:[patient]}}},action={...contactAction(patient,b),avaKey:'123456',group:'carrington'};let saved,corrupt=false;
 const adapter={mode:'cloud',request:async(url,options={})=>{if(options.method==='PUT'){assert.equal(options.headers['If-Match'],'v1');saved=JSON.parse(options.body);return {};}if(url.includes('alt=media')){const r=structuredClone(saved);if(corrupt)r.sites.carrington.patients[0].contacts[1].phone='604-555-0109';return r;}return {etag:'v2'};}};
 await saveFacilityAction(adapter,{roster:raw,etag:'v1'},'carrington',action);corrupt=true;
 await assert.rejects(saveFacilityAction(adapter,{roster:raw,etag:'v1'},'carrington',action),/could not be verified/);
});
test('shared search matches name order, accents and formatted identifiers',()=>{
 assert.equal(searchMatches('elodie smith',["Smith, Élodie"]),true);assert.equal(searchMatches('0000-000-001',['0000000001']),true);assert.equal(searchMatches('missing',['Example, Alex']),false);
});

test('explicit contact types remain distinct when choosing a primary',()=>{
 for(const type of ['patient','family','care','other'])assert.equal(contactGroup({type,primary:true}),type);
 assert.equal(contactGroup({type:'family',role:'Family doctor',primary:true}),'care');assert.equal(contactGroup({type:'family',role:'Witness',primary:true}),'other');
 const contacts=[{name:'Other',phone:'604-555-0101',type:'other',primary:true},{name:'Other two',phone:'604-555-0102',type:'other'}];
 const next=updateContact(contacts,1,{...contacts[1],primary:true});assert.equal(next[0].primary,false);assert.equal(contactGroup(next[1]),'other');
});
