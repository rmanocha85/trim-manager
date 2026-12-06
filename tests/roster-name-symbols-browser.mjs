// Isolated synthetic records: approved name-side symbols and one-time admission lifecycle.
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import os from 'node:os';import path from 'node:path';import {chromium} from 'playwright';
import {createServer} from './server-fixture.mjs';
import {blankLedger,planNewPatients,normalizeRoster} from '../public/core.mjs';
import {updateHospitalStay} from '../public/hospital.mjs';
import {LocalNotesStore} from '../notes-local.mjs';
import {contextRecord,snapshotPatient} from '../public/notes-core.mjs';
const dir=await mkdtemp(path.join(os.tmpdir(),'trim-name-symbols-'));
const rosterPath=path.join(dir,'roster.json'),billingPath=path.join(dir,'billing.json'),notesPath=path.join(dir,'notes');
const person=(id,n,name,extra={})=>({id,name,phn:String(n).padStart(10,'0'),ava:String(123450+n),unit:'cedar',room:String(100+n),codes:'401',dateOfBirth:'1950-01-01',...extra});
const newFields={newPanelPatient:true,panelAddedDate:'2026-12-05',palliativeFlag:true};
const returning=person('return',2,'Sample, Jordan',{palliativeFlag:true,newPanelPatient:true,panelAddedDate:'2026-05-01',medReconciliationDate:'2026-05-02',pmhxUploadedDate:'2026-05-03',hospitalStays:[{id:'older',admittedDate:'2026-11-15',returnedDate:'2026-11-20',returnReconciliation:{completedDate:null}},{id:'later',admittedDate:'2026-11-25',returnedDate:'2026-12-04',returnReconciliation:{completedDate:null}}]});
const roster={patients:[person('new',1,'Example, Alex',newFields),returning,person('ordinary',4,'Example, Blair')],otherPatients:[person('long',3,'Montgomery-Synthetic-Example, Élodie',{...newFields,pFlag:true,doctor:'Dr. Adam Siemens'})],removedPatients:[],units:[{id:'cedar',name:'CEDAR'}],billingDates:[]};
const ledger=planNewPatients(blankLedger('name-symbols-synthetic'),normalizeRoster(roster));
await Promise.all([writeFile(rosterPath,JSON.stringify(roster)),writeFile(billingPath,JSON.stringify(ledger)),mkdir('work',{recursive:true})]);
const notes=new LocalNotesStore(notesPath,path.join(dir,'note-locks')),context=contextRecord(ledger.datasetId);
for(const p of [...roster.patients,...roster.otherPatients])context.patients['phn:'+p.phn]={patient:snapshotPatient({...p,key:'phn:'+p.phn},roster.units),mostStatus:'DNACPR M2',summaryMarkdown:''};
await notes.save('patient-context.json',context,'new');
const server=createServer({rosterPath,billingPath,notesPath,lockPath:path.join(dir,'billing.lock')});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:1800,height:1000},timezoneId:'America/Vancouver'});
page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('https://**/*',r=>r.abort());await page.clock.setFixedTime(new Date('2026-12-06T20:00:00Z'));
if(process.env.TRIM_ASSET_BASE)await page.route('**/*',async route=>{const u=new URL(route.request().url());if(u.hostname==='127.0.0.1'&&!u.pathname.startsWith('/api/')&&(u.pathname==='/'||/\.(mjs|css|html)$/.test(u.pathname))){const response=await fetch(process.env.TRIM_ASSET_BASE+(u.pathname==='/'?'index.html':u.pathname.slice(1))+u.search);assert.ok(response.ok);await route.fulfill({status:200,contentType:response.headers.get('content-type'),body:await response.text()});}else await route.fallback();});
const root=page.locator('#patients-workspace'),row=id=>root.locator('[data-roster-patient="'+id+'"]');
const disk=async()=>JSON.parse(await readFile(rosterPath,'utf8'));
const save=async()=>{await page.locator('#sync:not([disabled])').click();await page.locator('#local-changes').filter({hasText:'Saved to folder'}).waitFor();};
const load=async()=>{await page.goto('http://127.0.0.1:'+server.address().port+'/');await row('new').waitFor();await row('new').locator('.identity-most').filter({hasText:'DNACPR M2'}).waitFor();};
try{
 await load();
 assert.equal(await root.locator('.roster-profile .roster-task,.roster-profile .identity-new').count(),0);
 assert.equal(await row('new').getByRole('img',{name:'New patient',exact:true}).count(),1);
 assert.equal(await row('ordinary').locator('.roster-task,.roster-new-patient').count(),0);
 for(const id of ['new','return','long']){
  assert.equal(await row(id).locator('[data-med-reconciliation],[data-return-reconciliation]').count(),1);
  assert.equal(await row(id).locator('.roster-tasks').evaluate(el=>el.closest('td').cellIndex),1);
 }
 for(const width of [1800,1440,1024]){
  await page.setViewportSize({width,height:1000});
  for(const id of ['new','return','long']){
   const geometry=await row(id).evaluate(row=>{const name=row.querySelector('.identity-name').getBoundingClientRect(),icons=row.querySelector('.roster-name-symbols').getBoundingClientRect(),phn=row.querySelector('.pphn').getBoundingClientRect(),cell=row.cells[1].getBoundingClientRect();return {nameRight:name.right,iconsRight:icons.right,phnLeft:phn.left,cellRight:cell.right};});
   assert.ok(geometry.nameRight<=geometry.cellRight&&geometry.iconsRight<=geometry.cellRight&&geometry.iconsRight<geometry.phnLeft,'Symbols and long names stay in the name column');
  }
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.locator('#workspace').evaluate(el=>el.scrollTop=0);await page.mouse.move(0,0);
  await page.screenshot({path:'work/roster-name-symbols-'+width+'.png',fullPage:true});
 }
 await page.setViewportSize({width:1800,height:1000});
 const badge=row('new').getByRole('img',{name:'New patient',exact:true});await badge.focus();await root.locator('.roster-tip:popover-open').filter({hasText:'New patient · Added'}).waitFor();
 await row('new').locator('[data-med-reconciliation]').focus();await page.keyboard.press('Space');await save();
 await row('new').locator('[data-pmhx-uploaded]').check();await save();
 assert.equal(await row('new').locator('.roster-task:visible').count(),0);assert.equal(await badge.count(),1);
 const admission=await disk();assert.equal(admission.patients[0].medReconciliationDate,'2026-12-06');assert.equal(admission.patients[0].pmhxUploadedDate,'2026-12-06');
 // A later return reuses one pill without resetting or displaying the completed admission checklist.
 const afterReturn=updateHospitalStay(admission,'phn:0000000001',{admittedDate:'2026-12-06',returnedDate:'2026-12-06'},'2026-12-06');await writeFile(rosterPath,JSON.stringify(afterReturn));await load();
 assert.equal(await row('new').locator('[data-return-reconciliation]').count(),1);assert.equal(await row('new').locator('[data-med-reconciliation],.med-reconciliation:visible').count(),0);
 // Multiple historical pending stays are represented one at a time, never bulk-completed.
 assert.equal(await row('return').locator('[data-return-reconciliation]').getAttribute('data-return-reconciliation'),'older');
 await row('return').locator('[data-return-reconciliation]').click();await save();
 assert.equal(await row('return').locator('[data-return-reconciliation]').count(),1);assert.equal(await row('return').locator('[data-return-reconciliation]').getAttribute('data-return-reconciliation'),'later');
 let result=(await disk()).patients[1];assert.equal(result.hospitalStays[0].returnReconciliation.completedDate,'2026-12-06');assert.equal(result.hospitalStays[1].returnReconciliation.completedDate,null);assert.equal(result.medReconciliationDate,returning.medReconciliationDate);assert.equal(result.pmhxUploadedDate,returning.pmhxUploadedDate);
 await row('return').locator('[data-return-reconciliation]').click();await save();assert.equal(await row('return').locator('.roster-task:visible').count(),0);
 await page.clock.setFixedTime(new Date('2026-12-20T20:00:00Z'));await root.locator('#roster-search').fill('Example');assert.equal(await root.locator('.roster-new-patient,.roster-profile .identity-new').count(),0);
 assert.equal(await row('long').locator('[data-med-reconciliation]').count(),1,'Unfinished one-time admission remains available after New patient expires');
 assert.deepEqual(JSON.parse(await readFile(billingPath,'utf8')),ledger);assert.deepEqual(errors,[]);
 console.log('PASS name-side symbols: one pill, initial admission completion, later and repeated returns, no resetting or bulk completion, both ownership groups, long names, desktop/laptop containment, keyboard hints, expiry and unchanged billing.');
}catch(error){await page.screenshot({path:'work/roster-name-symbols-failure.png',fullPage:true});throw error;}
finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));assert.equal(path.dirname(path.resolve(dir)),path.resolve(os.tmpdir()));await rm(dir,{recursive:true,force:true});}
