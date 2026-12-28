// Synthetic records only; never attaches to a clinician's browser or live service.
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {chromium} from 'playwright';
import {createServer} from './server-fixture.mjs';
import {blankLedger,today,addDays} from '../public/core.mjs';
import {contextRecord} from '../public/notes-core.mjs';
import {LocalNotesStore} from '../notes-local.mjs';

const dir=await mkdtemp(path.join(os.tmpdir(),'trim-navigation-'));
const rosterPath=path.join(dir,'roster.json'),billingPath=path.join(dir,'billing.json');
const date=today(),ledger=blankLedger('synthetic-navigation');
const patients=['First','Second','Third'].map((name,i)=>({id:String(i),name:`Example, ${name}`,phn:`000000000${i+1}`,unit:'test',room:String(i+1),codes:'401'}));
for(const p of patients)ledger.baselines['phn:'+p.phn]={date:addDays(date,-30)};
const originalBilling=JSON.stringify(ledger),originalRoster=JSON.stringify({patients,otherPatients:[],removedPatients:[],units:[{id:'test',name:'SYNTHETIC'}],billingDates:[]});
await writeFile(rosterPath,originalRoster);await writeFile(billingPath,originalBilling);
const store=new LocalNotesStore(path.join(dir,'notes'),path.join(dir,'note-locks')),clinical=contextRecord(ledger.datasetId);
for(const p of patients)clinical.patients['phn:'+p.phn]={patient:{...p,key:'phn:'+p.phn},summaryMarkdown:'Synthetic history.'};
clinical.patients['phn:'+patients[2].phn].labs=[{test:'Synthetic measurement',value:0,unit:'units',date:null,note:'Source date unavailable.'}];
await store.save('patient-context.json',clinical,'new');
const server=createServer({rosterPath,billingPath,notesPath:path.join(dir,'notes'),lockPath:path.join(dir,'billing.lock'),chatgpt:{status:async()=>({connected:false,planEnabled:false})}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({channel:'chrome',headless:true}),context=await browser.newContext(),page=await context.newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());await context.route('https://**/*',r=>r.abort());page.setDefaultTimeout(10000);
const selected=()=>page.locator('[data-notes-patient][aria-pressed=true]').getAttribute('data-notes-patient');
try{
 await page.goto(`http://127.0.0.1:${server.address().port}/?section=notes`);await page.locator('[data-detail]').first().click();await page.locator('#notes-input').waitFor();
 await page.locator('#notes-input').fill('First synthetic unsaved input.');await page.locator('#notes-next').click();
 assert.equal(await selected(),'phn:0000000002');await page.locator('#notes-input').fill('Second synthetic unsaved input.');
 await page.locator('[data-notes-patient="phn:0000000003"] .rounds-room').click();
 assert.equal(await selected(),'phn:0000000003','Manual room selection must render a legacy structured lab');
 await page.locator('.notes-imported-context > summary').click();
 assert.match(await page.locator('.rounds-detail').innerText(),/Synthetic measurement: 0 units/);
 await page.locator('[data-notes-patient="phn:0000000002"] .rounds-room').click();
 await page.locator('#rounds [data-notes-search]').fill(patients[1].phn);
 assert.equal(await page.locator('#rounds [data-notes-search]').getAttribute('autocomplete'),'off');
 await page.locator('#notes-next').click();
 assert.equal(await selected(),'phn:0000000003','Next must escape a single-patient search instead of resetting to the same patient');
 assert.equal(await page.locator('#rounds [data-notes-search]').inputValue(),'');
 await page.locator('#notes-next').click();assert.equal(await selected(),'phn:0000000001');assert.equal(await page.locator('#notes-input').inputValue(),'First synthetic unsaved input.');
 await page.locator('#notes-next').click();assert.equal(await page.locator('#notes-input').inputValue(),'Second synthetic unsaved input.');
 await page.locator('#document-intake-queue').click();await page.locator('#document-intake [data-intake-close]').click();
 assert.equal(await page.locator('#notes-input').inputValue(),'Second synthetic unsaved input.');
 await page.locator('#rounds .notes-save-state').filter({hasText:'Saved on this device'}).waitFor();
 await page.reload();await page.locator('[data-detail]').first().click();await page.locator('#notes-input').waitFor();
 assert.equal(await page.locator('#notes-input').inputValue(),'First synthetic unsaved input.');await page.locator('#notes-next').click();assert.equal(await page.locator('#notes-input').inputValue(),'Second synthetic unsaved input.');
 // Visible state establishes no clinical confirmation occurred; disk ledgers stay byte-identical.
 assert.match(await page.locator('.notes-subtoolbar').innerText(),/0 visit inputs confirmed/);
 assert.equal(await readFile(billingPath,'utf8'),originalBilling);assert.equal(await readFile(rosterPath,'utf8'),originalRoster);assert.deepEqual(errors,[]);
 console.log('PASS Next with patient search, wrap-around, two unsaved inputs, modal close, encrypted recovery after reload, and unchanged roster/billing.');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
