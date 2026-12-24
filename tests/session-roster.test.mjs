import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,readdir,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {RosterStore} from '../roster-storage.mjs';
import {RosterRepository} from '../public/roster-repository.mjs';
import {Session} from '../public/session.mjs';
import {normalize,today} from '../public/patients-core.mjs';
const fixture=()=>({patients:[{id:'p',name:'SYNTHETIC',phn:'0000000001',ava:'123456',room:'1',notesDataUploaded:true,extra:{keep:true}}],otherPatients:[{id:'o',name:'SYNTHETIC OTHER',phn:'0000000002',ava:'123457',doctor:'Dr. Adam Siemens'}],removedPatients:[],units:[{id:'cedar',name:'CEDAR'}],billingDates:[{id:'d',label:'Old print date'}],custom:{keep:['all',1]}});
async function storage(t){const dir=await mkdtemp(path.join(os.tmpdir(),'trim-roster-store-'));t.after(async()=>{assert.equal(path.dirname(path.resolve(dir)),path.resolve(os.tmpdir()));await rm(dir,{recursive:true,force:true});});const file=path.join(dir,'roster.json'),snapshots=path.join(dir,'snapshots');await writeFile(file,JSON.stringify(fixture()));return {store:new RosterStore(file,dir,[snapshots]),file,snapshots};}
test('roster load is read-only; conditional save preserves full document and takes before-edit snapshot',async t=>{const {store,file,snapshots}=await storage(t);const before=await store.load();await assert.rejects(readdir(snapshots));const next=structuredClone(before.roster);next.patients[0].room='2';const saved=await store.save(next,before.etag);assert.deepEqual(saved.roster,normalize(next));assert.equal(JSON.parse(await readFile(file,'utf8')).otherPatients[0].doctor,'Dr. Adam Siemens');const list=await store.snapshots();assert.equal(list.length,1);assert.equal((await store.snapshot(list[0].id)).patients[0].room,'1');assert.deepEqual((await store.snapshot(list[0].id)).custom,next.custom);});
test('roster stale revisions, duplicate identities and traversal are rejected without replacing data',async t=>{const {store,file}=await storage(t);const before=await store.load(),next=structuredClone(before.roster);next.patients[0].room='2';await assert.rejects(store.save(next,'stale'),e=>e.status===409);const duplicated=structuredClone(next);duplicated.otherPatients[0].phn=duplicated.patients[0].phn;await assert.rejects(store.save(duplicated,before.etag),/Duplicate/);await assert.rejects(store.snapshot('0:../../roster.json'),/Invalid/);assert.deepEqual(JSON.parse(await readFile(file,'utf8')),before.roster);});
test('roster save acknowledges an already-written identical recovery after a lost response',async t=>{const {store}=await storage(t),before=await store.load(),next=structuredClone(before.roster);next.patients[0].room='2';const saved=await store.save(next,before.etag);const retry=await store.save(next,before.etag);assert.equal(retry.etag,saved.etag);assert.equal((await store.snapshots()).length,1);});
test('competing roster saves cannot silently overwrite each other',async t=>{const {store}=await storage(t),before=await store.load(),a=structuredClone(before.roster),b=structuredClone(before.roster);a.patients[0].room='A';b.patients[0].room='B';const results=await Promise.allSettled([store.save(a,before.etag),store.save(b,before.etag)]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(results.filter(r=>r.status==='rejected').length,1);});
test('Drive roster repository checks stable revisions, complete fields, lost acknowledgment and conditional writes',async()=>{let data=fixture(),etag='r1',writes=0;const adapter={mode:'cloud',request:async(url,options={})=>{if(options.method==='PUT'){assert.equal(options.headers['If-Match'],etag);data=JSON.parse(options.body);etag='r2';writes++;return {};}return url.includes('alt=media')?structuredClone(data):{etag};}};const repo=new RosterRepository(adapter);repo.saveSnapshot=async raw=>assert.deepEqual(raw,fixture());const first=await repo.load(),next=structuredClone(first.roster);next.patients[0].room='2';const saved=await repo.save(next,first.etag);assert.equal(saved.etag,'r2');assert.deepEqual(saved.roster.custom,fixture().custom);await repo.save(next,first.etag);assert.equal(writes,1);next.patients[0].room='3';await assert.rejects(repo.save(next,first.etag),e=>e.status===409);assert.equal(writes,1);});
test('Drive keeps the first pre-edit roster and floor data when the daily list viewer is absent',async()=>{
 const original=fixture();
 original.units[0].floor=1;
 const file=`trim-patients-${today()}.json`;
 const events=[];
 let saved=structuredClone(original),revision=0,backup=null;
 const repo=new RosterRepository({mode:'cloud',rosterId:'demo-roster',request:async(url,options={})=>{
   if(url.includes('/upload/drive/v3/files')){
     assert.equal(options.method,'POST');
     assert.equal(backup,null);
     const [meta,content]=options.body.split('\r\n').filter(line=>line.startsWith('{')).map(line=>JSON.parse(line));
     assert.deepEqual(meta,{name:file,mimeType:'application/json',parents:['folder']});
     backup=content;
     events.push('backup');
     return {id:'daily-copy'};
   }
   if(url.includes('/daily-copy?alt=media')){
     events.push('verify');
     return structuredClone(backup);
   }
   if(url.includes('/drive/v3/files?')){
     if(decodeURIComponent(url).includes('TRIM Snapshots'))return {files:[{id:'folder'}]};
     return {files:backup?[{id:'daily-copy',name:file}]:[]};
   }
   assert.ok(url.includes('/demo-roster?'));
   if(options.method==='PUT'){
     assert.equal(options.headers['If-Match'],'rev'+revision);
     saved=JSON.parse(options.body);
     revision++;
     events.push('save');
     return {};
   }
   return url.includes('alt=media')?structuredClone(saved):{etag:'rev'+revision};
 }});
 let current=await repo.load();
 assert.deepEqual(events,[]);
 for(const room of ['2','3']){
   const next=structuredClone(current.roster);
   next.patients[0].room=room;
   current=await repo.save(next,current.etag);
 }
 assert.deepEqual(events,['backup','verify','save','save']);
 assert.deepEqual(backup,{...original,snapshotDate:file});
 assert.equal(current.roster.patients[0].room,'3');
 assert.deepEqual(current.roster.units,original.units);
});
test('Drive roster refuses ambiguous snapshot folders and unstable reads',async()=>{const repo=new RosterRepository({mode:'cloud',request:async()=>({files:[{id:'a'},{id:'b'}]})});await assert.rejects(repo.snapshotFolder(true),/Multiple/);let n=0;repo.adapter.request=async url=>url.includes('alt=media')?fixture():{etag:String(++n)};await assert.rejects(repo.load(),/changed while loading/);});
test('one session saves only dirty sections in order, reports partial success, and retries remaining work',async()=>{let fail=true;const calls=[],state={Patients:true,Notes:true,Billing:true};const parts=Object.keys(state).map(name=>({name,state:()=>({dirty:state[name],mode:'local'}),save:async()=>{calls.push(name);if(name==='Notes'&&fail)throw Error('Notes unavailable');state[name]=false;}}));const s=new Session(parts);await assert.rejects(s.save(),/Notes unavailable/);assert.deepEqual(calls,['Patients','Notes']);assert.match(s.message,/Patients saved/);assert.match(s.message,/Remaining changes/);assert.equal(s.saving,false);fail=false;await s.save();assert.deepEqual(calls,['Patients','Notes','Notes','Billing']);assert.match(s.message,/cloud sync is unverified/);assert.equal(Object.values(state).some(Boolean),false);});
test('session does not report success when a section retains changes, and blocks overlapping saves',async()=>{let release;const pending=new Promise(r=>release=r),part={name:'Patients',state:()=>({dirty:true}),save:async()=>pending},s=new Session([part]);const first=s.save();await s.save();release();await assert.rejects(first,/still needs attention/);assert.equal(s.saving,false);const busy=new Session([{name:'Notes',state:()=>({dirty:true,busy:true}),save:()=>assert.fail()}]);await assert.rejects(busy.save(),/Wait/);});
