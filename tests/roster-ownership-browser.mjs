import {selectRosterView} from './roster-view-fixture.mjs';
// Synthetic records only; grouping never changes roster ownership or billing.
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import path from 'node:path';import os from 'node:os';
import {chromium} from 'playwright';
import {createServer} from './server-fixture.mjs';
import {blankLedger,today} from '../public/core.mjs';
import {LocalNotesStore} from '../notes-local.mjs';
import {contextRecord,snapshotPatient} from '../public/notes-core.mjs';
const dir=await mkdtemp(path.join(os.tmpdir(),'trim-roster-ownership-'));
const person=(id,n,name,extra={})=>({id,name,phn:String(n).padStart(10,'0'),ava:String(123450+n),unit:'cedar',room:String(100+n),codes:'401',...extra});
const activeIssue={status:'active',description:'Synthetic follow-up',openedAt:'2026-11-01T12:00:00Z',updatedAt:'2026-11-01T12:00:00Z',resolvedAt:null,history:[]};
const roster={patients:[person('own-one',1,'Panel, Alex'),person('own-two',2,'Panel, Blair',{activeIssue}),person('own-three',5,'Panel-Montgomery-Synthetic, Avery',{palliativeFlag:true,newPanelPatient:true,panelAddedDate:today(),hospitalStays:[{id:'synthetic-return',admittedDate:today(),returnedDate:today(),returnReconciliation:{completedDate:null}}]})],otherPatients:[person('other-one',3,'Coverage, Casey',{doctor:'Dr. Adam Siemens',room:''}),person('other-two',4,'Coverage, Drew',{doctor:'Dr. Adam Siemens',activeIssue,palliativeFlag:true})],removedPatients:[],units:[{id:'cedar',name:'CEDAR'}],billingDates:[]};
const rosterPath=path.join(dir,'roster.json'),billingPath=path.join(dir,'billing.json');
const originalRoster=JSON.stringify(roster),originalBilling=JSON.stringify(blankLedger('synthetic-ownership'));
await writeFile(rosterPath,originalRoster);await writeFile(billingPath,originalBilling);await mkdir('work',{recursive:true});
const notes=new LocalNotesStore(path.join(dir,'notes'),path.join(dir,'note-locks')),context=contextRecord('synthetic-ownership');
for(const p of [...roster.patients,...roster.otherPatients])context.patients['phn:'+p.phn]={patient:snapshotPatient({...p,key:'phn:'+p.phn},roster.units),mostStatus:null,summaryMarkdown:''};
await notes.save('patient-context.json',context,'new');
const server=createServer({rosterPath,billingPath,notesPath:path.join(dir,'notes'),lockPath:path.join(dir,'billing.lock')});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);await page.route('https://**/*',r=>r.abort());
if(process.env.TRIM_ASSET_BASE)await page.route('**/*',async route=>{
 const url=new URL(route.request().url());
 if(url.hostname==='127.0.0.1'&&!url.pathname.startsWith('/api/')&&(url.pathname==='/'||/\.(mjs|css|html)$/.test(url.pathname))){
  const remote=await fetch(process.env.TRIM_ASSET_BASE+(url.pathname==='/'?'index.html':url.pathname.slice(1))+url.search);assert.ok(remote.ok);
  await route.fulfill({status:200,contentType:remote.headers.get('content-type')||'text/plain',body:await remote.text()});
 }else await route.fallback();
});
const r=selector=>page.locator('#patients-workspace').locator(selector);
const tab=name=>selectRosterView(page,name);
try{
 await page.goto('http://127.0.0.1:'+server.address().port+'/');await r('[data-roster-owner=other]').waitFor();
 assert.equal(await r('.uhdr .ucnt').count(),0);
 assert.equal(await r('.name-flag').count(),0);
 const quickFlag=r('[data-roster-patient=other-one] .roster-issue [data-flag-preview=issue]');
 await page.mouse.move(0,0);
 assert.equal(await quickFlag.evaluate(button=>getComputedStyle(button).opacity),'0');
 await r('[data-roster-patient=other-one] .identity-name').hover();
 assert.equal(await quickFlag.evaluate(button=>getComputedStyle(button).opacity),'0');
 await quickFlag.hover();
 assert.ok(await quickFlag.evaluate(button=>{const opacity=Number(getComputedStyle(button).opacity);return opacity>0&&opacity<1;}));
 await quickFlag.click();
 await r('#active-issue-dialog .issue-patient-name').filter({hasText:'Coverage, Casey'}).waitFor();
 await r('[data-close-issue]').click();
 for(const table of await r('.usec .roster-table').all()){
  assert.deepEqual((await table.locator('thead th').allTextContents()).slice(0,5),['Room','Name','','PHN','Family contacts']);
  for(const row of await table.locator('tbody [data-roster-patient]').all()){
   assert.equal(await row.locator('.pphn').evaluate(e=>e.closest('td').cellIndex),3);
   assert.equal(await row.locator('.family-contacts').evaluate(e=>e.cellIndex),4);
  }
 }
 const ids=selector=>r(selector).evaluateAll(elements=>elements.map(e=>e.dataset.rosterPatient));
 assert.deepEqual(await ids('[data-roster-owner=mine] [data-roster-patient]'),['own-three','own-two','own-one']);
 assert.deepEqual(await ids('[data-roster-owner=other] [data-roster-patient]'),['other-two','other-two','other-one']);
 assert.ok(await r('[data-roster-owner=other]').evaluate(e=>e.previousElementSibling?.dataset.rosterOwner==='mine'));
 assert.equal(await r('[data-roster-owner=mine] [data-other-doctor]').count(),0);
 assert.equal(await r('#roster-columns .roster-owner-column').innerText(),'ICD codes');
 assert.equal(await r('.roster-divider .roster-owner-column').innerText(),'Doctor');
 assert.equal(await r('[data-roster-owner=other] [data-other-doctor="other-one"]').inputValue(),'Dr. Adam Siemens');
 for(const owner of ['mine','other'])assert.equal(await r('[data-roster-owner='+owner+'] .usec').first().getAttribute('aria-label'),'Palliative');
 assert.equal(await r('[data-roster-patient=own-three]').count(),1);assert.equal(await r('[data-roster-patient=own-three] .roster-task').count(),2);
 // Both priority groups have distinct collapse IDs and synchronized description controls.
 const idsInDOM=await r('#ulist [id]').evaluateAll(elements=>elements.map(e=>e.id));assert.equal(new Set(idsInDOM).size,idsInDOM.length);
 await r('[data-roster-owner=other] .issue-descriptions-toggle').click();
 assert.deepEqual(await r('.issue-descriptions-toggle').evaluateAll(es=>es.map(e=>e.getAttribute('aria-expanded'))),['true','true']);
 assert.equal(await r('.active-issue-description:visible').count(),2);
 await r('[data-roster-owner=other] [data-click="toggleU(\'other-cedar\')"]').click();assert.equal(await r('#ub-other-cedar').isVisible(),false);assert.equal(await r('#ub-cedar').isVisible(),true);
 await r('[data-roster-owner=other] [data-click="toggleU(\'other-cedar\')"]').click();
 for(const width of [1440,1024]){
  await page.setViewportSize({width,height:1000});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  const positions=await r('[data-roster-patient=own-three]').evaluate(row=>{const name=row.querySelector('.identity-name').getBoundingClientRect(),phn=row.querySelector('.pphn').getBoundingClientRect();const column=row.closest('table').querySelector('.col-name');column.style.width='220px';const oldLeft=row.querySelector('.pphn').getBoundingClientRect().left;column.style.width='';return {nameRight:name.right,phnLeft:phn.left,shift:oldLeft-phn.left};});assert.ok(positions.shift>=20);assert.ok(positions.nameRight<positions.phnLeft);
  await page.locator('#workspace').evaluate(e=>e.scrollTop=0);
  await page.screenshot({path:'work/roster-ownership-'+width+'.png',fullPage:true});
 }
 // Search retains ownership boundaries even when just one group matches.
 await r('#roster-search').fill('Casey');assert.equal(await r('[data-roster-owner=mine]').count(),0);assert.deepEqual(await ids('[data-roster-owner=other] [data-roster-patient]'),['other-one']);
 await r('#roster-search').fill('palliative');assert.equal(await r('[data-roster-owner=mine] .usec').first().getAttribute('aria-label'),'Palliative');assert.equal(await r('[data-roster-owner=other] .usec').first().getAttribute('aria-label'),'Palliative');
 await r('#roster-search').fill('Alex');assert.equal(await r('[data-roster-owner=other]').count(),0);
 await r('#roster-search').fill('No such synthetic patient');assert.match(await r('#ulist').innerText(),/No patients match/);
 await r('#roster-search').fill('');await tab('patients');assert.deepEqual(await ids('#ulist [data-roster-patient]'),['own-three','own-two','own-one']);
 await tab('other-patients');assert.deepEqual(await ids('#other-list [data-roster-patient]'),['other-two','other-two','other-one']);
 await r('.issue-descriptions-toggle').click();await r('.issue-descriptions-toggle').click();
 await tab('all-patients');
 // Existing general editor remains attached to the correct Other Patients row.
 await r('#patient-actions-other-one').evaluate(e=>e.showPopover());await r('[data-click="startEdit(\'other-one\')"]').click();
 await r('#er-other-one').fill('999');await r('[data-click="cancelEdit()"]').click();
 assert.equal(await readFile(rosterPath,'utf8'),originalRoster);assert.equal(await readFile(billingPath,'utf8'),originalBilling);assert.deepEqual(errors,[]);
 console.log('PASS roster ownership: panel first, all coverage groups below, search, menu views, unique section IDs, description toggles, cancel, desktop/laptop layout and unchanged records.');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
