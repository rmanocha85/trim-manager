// Synthetic patients only; all records and billing live in an isolated temporary directory.
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm,mkdir} from 'node:fs/promises';
import os from 'node:os';import path from 'node:path';import {chromium} from 'playwright';
import {createServer} from './server-fixture.mjs';
import {blankLedger,planNewPatients,normalizeRoster} from '../public/core.mjs';
import {updateHospitalStay} from '../public/hospital.mjs';
const date='2026-12-05',dir=await mkdtemp(path.join(os.tmpdir(),'trim-return-medrec-'));
const person=n=>({id:'sample-'+n,name:'Example, Patient '+n,phn:String(n).padStart(10,'0'),ava:String(123456+n),unit:'cedar',room:String(1500+n),codes:'401',hospitalStays:[{id:'stay-'+n,admittedDate:'2026-12-01',returnedDate:null}]});
const first={...person(1),newPanelPatient:true,panelAddedDate:'2026-10-01',medReconciliationDate:'2026-10-02',pmhxUploadedDate:'2026-10-03',activeIssue:{status:'active',description:'Separate synthetic follow-up',openedAt:'2026-12-01T12:00:00Z',updatedAt:'2026-12-01T12:00:00Z',resolvedAt:null,history:[]}};
const historical={...person(3),hospitalStays:[{id:'old',admittedDate:'2026-11-01',returnedDate:'2026-11-02'}]};
const roster={patients:[first,historical],otherPatients:[person(2)],units:[{id:'cedar',name:'CEDAR'}],removedPatients:[],billingDates:[]},ledger=planNewPatients(blankLedger('return-medrec-synthetic'),normalizeRoster(roster));
const rosterPath=path.join(dir,'roster.json'),billingPath=path.join(dir,'billing.json');
await Promise.all([writeFile(rosterPath,JSON.stringify(roster)),writeFile(billingPath,JSON.stringify(ledger)),mkdir('work',{recursive:true})]);
const server=createServer({rosterPath,billingPath,notesPath:path.join(dir,'notes'),lockPath:path.join(dir,'lock')});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({timezoneId:'America/Vancouver',viewport:{width:1440,height:1000}});page.setDefaultTimeout(10000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.type()==='beforeunload'?d.accept():d.dismiss());
await page.clock.install({time:new Date('2026-12-06T07:30:00Z')}); // Still December 5 in Vancouver.
await page.route('https://**/*',r=>r.abort());
if(process.env.TRIM_ASSET_BASE)await page.route('**/*',async route=>{const u=new URL(route.request().url());if(u.hostname==='127.0.0.1'&&!u.pathname.startsWith('/api/')&&(u.pathname==='/'||/\.(mjs|css|html)$/.test(u.pathname))){const response=await fetch(process.env.TRIM_ASSET_BASE+(u.pathname==='/'?'index.html':u.pathname.slice(1))+u.search);assert.ok(response.ok);await route.fulfill({status:200,contentType:response.headers.get('content-type'),body:await response.text()});}else await route.fallback();});
const root=page.locator('#patients-workspace'),row=n=>root.locator('[data-roster-patient="sample-'+n+'"]');
const ready=()=>page.waitForFunction(()=>!document.querySelector('#sync').disabled);
const saved=()=>page.locator('#local-changes').filter({hasText:/Saved to (Drive|folder)/}).waitFor();
const save=async()=>{await ready();await page.locator('#sync').click();await saved();};
const read=async()=>JSON.parse(await readFile(rosterPath,'utf8'));
const returnPatient=async(n,cancel=false)=>{await row(n).getByRole('button',{name:'Record return from hospital',exact:true}).click();assert.equal(await root.locator('#hospital-returned').inputValue(),date);await root.locator(cancel?'#hospital-close':'#hospital-form [type=submit]').click();await root.locator('#roster-hospital-dialog').waitFor({state:'hidden'});};
try{
 await page.goto('http://127.0.0.1:'+server.address().port+'/?section=billing');await page.locator('.patient').first().waitFor();await saved();await page.locator('[data-section=patients]').click();
 assert.equal(await root.locator('[data-return-reconciliation]').count(),0,'Historical returns do not acquire tasks on load');
 await returnPatient(1,true);assert.equal(await root.locator('[data-return-reconciliation]').count(),0);assert.deepEqual(await read(),roster);
 await returnPatient(1);await ready();assert.equal(await row(1).locator('[data-return-reconciliation]').count(),1);assert.deepEqual(await read(),roster,'Return and reminder share the existing staged save');
 await row(1).getByRole('button',{name:'Undo',exact:true}).click();await saved();assert.equal(await row(1).locator('[data-return-reconciliation]').count(),0);assert.deepEqual(await read(),roster);
 await returnPatient(1);await save();let current=await read();assert.equal(current.patients[0].hospitalStays[0].returnReconciliation.completedDate,null);assert.deepEqual(current.patients[0].activeIssue,first.activeIssue);assert.equal(current.patients[0].medReconciliationDate,first.medReconciliationDate);
 await returnPatient(2);await save();assert.equal(await root.getByRole('region',{name:'Hospital return tasks outstanding',exact:true}).locator('[data-roster-patient="sample-2"]').count(),1);
 await row(2).locator('[data-return-reconciliation]').click();await ready();assert.equal(await row(2).locator('[data-return-reconciliation]').count(),0);assert.equal(await root.getByRole('region',{name:'Hospital return tasks outstanding',exact:true}).count(),0);
 assert.equal((await read()).otherPatients[0].hospitalStays[0].returnReconciliation.completedDate,null);
 await page.route('**/api/roster/document',r=>r.request().method()==='PUT'?r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Synthetic reconciliation save unavailable'})}):r.continue());
 await page.locator('#sync').click();await page.locator('#local-changes').filter({hasText:'Save failed'}).waitFor();assert.equal((await read()).otherPatients[0].hospitalStays[0].returnReconciliation.completedDate,null);
 await page.unroute('**/api/roster/document');await save();assert.equal((await read()).otherPatients[0].hospitalStays[0].returnReconciliation.completedDate,date);
 await page.reload();await page.locator('.patient').first().waitFor();await saved();await page.locator('[data-section=patients]').click();assert.equal(await row(2).locator('[data-return-reconciliation]').count(),0);assert.equal(await row(1).locator('[data-return-reconciliation]').isVisible(),true,'Completed admission checks must not hide the return task');
 await page.clock.setFixedTime(new Date('2026-12-19T20:00:00Z'));await root.locator('#roster-search').fill('Example');assert.equal(await row(1).locator('.return-reconciliation.overdue').count(),0);assert.match(await row(1).locator('.return-reconciliation').getAttribute('title'),/Due.*19/);
 await page.clock.setFixedTime(new Date('2026-12-20T20:00:00Z'));await root.locator('#roster-search').fill('');assert.equal(await row(1).locator('.return-reconciliation.overdue').count(),1);
 for(const width of [1440,1024]){await page.setViewportSize({width,height:1000});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);const checkbox=row(1).locator('[data-return-reconciliation]');await checkbox.scrollIntoViewIfNeeded();await checkbox.evaluate(e=>e.blur());await checkbox.focus();assert.equal(await checkbox.evaluate(e=>e===e.getRootNode().activeElement),true);assert.equal(await row(1).locator('.return-reconciliation').innerText(),'');assert.ok((await row(1).locator('.return-reconciliation').boundingBox()).height<=36);await root.locator('.roster-tip').filter({hasText:/Overdue since/}).waitFor();await page.screenshot({path:'work/return-reconciliation-'+width+'.png',fullPage:true});}
 await page.locator('[data-section=billing]').click();assert.equal(await page.locator('#billing .return-reconciliation,#editor [data-return-reconciliation],.patient-row [data-return-reconciliation]').count(),0);
 await page.locator('[data-section=patients]').click();await row(1).locator('[data-return-reconciliation]').focus();await row(1).locator('[data-return-reconciliation]').press('Space');await ready();assert.equal(await row(1).locator('[data-return-reconciliation]').count(),0);assert.equal(await row(1).getByRole('button',{name:/Active issue: Separate synthetic/}).count(),1);
 const base=await read(),remote=updateHospitalStay(base,'phn:0000000001',{id:'stay-1',admittedDate:'2026-12-01',returnedDate:'2026-12-04'},'2026-12-20');await writeFile(rosterPath,JSON.stringify(remote));
 await page.locator('#sync').click();await root.locator('#roster-conflict-dialog').waitFor();assert.deepEqual(await read(),remote,'Concurrent return correction cannot be silently completed or overwritten');
 assert.deepEqual(JSON.parse(await readFile(billingPath,'utf8')),ledger);assert.deepEqual(errors,[]);
 console.log('PASS return reconciliation: empty/history, cancel/undo, per-stay date, both roster groups, staged completion, save failure/retry, reload, due/overdue, keyboard and 1440/1024 layout, active issue/admission/billing preservation, concurrent correction guard.');
}catch(error){console.error(errors);await page.screenshot({path:'work/return-reconciliation-failure.png',fullPage:true});throw error;}
finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));assert.equal(path.dirname(path.resolve(dir)),path.resolve(os.tmpdir()));await rm(dir,{recursive:true,force:true});}
