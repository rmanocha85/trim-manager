import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,writeFile,readFile,rm,access} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createServer} from './server-fixture.mjs';
import {blankLedger,today} from '../public/core.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const dir=await mkdtemp(path.join(os.tmpdir(),'trim-unit-ui-')),date=today(),notesPath=path.join(dir,'notes');
const roster={units:[{id:'cedar',name:'Synthetic Cedar',floor:1},{id:'cherry',name:'Synthetic Cherry',floor:1},{id:'silver',name:'Synthetic Silver',floor:2}],patients:[1,2,3,4].map(n=>({id:'synthetic-'+n,phn:String(n).padStart(10,'0'),name:['SYNTHETIC, Alex','SYNTHETIC, Morgan','SYNTHETIC, Sam','SYNTHETIC, Robin'][n-1],room:String(100+n),unit:n<3?'cedar':n===3?'cherry':'silver',codes:'401'}))};
const ledger=blankLedger('unit-browser');for(const p of roster.patients)ledger.baselines['phn:'+p.phn]={date:'2025-01-01'};
const rosterPath=path.join(dir,'roster.json'),billingPath=path.join(dir,'billing.json');await writeFile(rosterPath,JSON.stringify(roster));await writeFile(billingPath,JSON.stringify(ledger));
let release,gate=new Promise(r=>release=r);const requests=[];
const ai={status:async()=>({connected:true,planEnabled:true,email:'synthetic@example.invalid'}),models:async()=>[{id:'gpt-5.6-sol',name:'GPT-5.6 Sol'},{id:'synthetic-cheaper',name:'Synthetic cheaper model'}],generate:async input=>{requests.push(input);await gate;return {assessment:'Routine visit. '+input.context.today.report+'\n'+input.context.today.input,summaryMarkdown:input.context.summary||'Synthetic history.'};}};
const server=createServer({rosterPath,billingPath,notesPath,lockPath:path.join(dir,'billing.lock'),chatgpt:ai});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({channel:'chrome',headless:true}),ctx=await browser.newContext({viewport:{width:1440,height:1100}}),page=await ctx.newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());page.setDefaultTimeout(15000);
const row=n=>page.locator(`[data-round-key="phn:${String(n).padStart(10,'0')}"]`);
const input=n=>page.locator(`[data-round-input="phn:${String(n).padStart(10,'0')}"]`);
try{
 await page.route('https://accounts.google.com/**',r=>r.fulfill({contentType:'text/javascript',body:''}));
 await page.goto(`http://127.0.0.1:${server.address().port}/?section=notes`);await row(1).waitFor();
 await page.locator('#rounds [data-notes-floor]').selectOption('1');assert.equal(await page.locator('[data-round-key]').count(),3);
 await page.locator('#rounds [data-notes-unit]').selectOption('cedar');assert.equal(await page.locator('[data-round-key]').count(),2);
 assert.equal(await row(1).locator('[data-round-no-concerns]').isChecked(),true);assert.equal(await row(1).locator('[data-round-statement]:checked').count(),0);
 await row(1).locator('[data-focus]').click();await page.locator('[data-add-focus]').click();await page.locator('[data-focus-name]').fill('Dementia / behaviours');await page.locator('[data-focus-context]').fill('Monitor distress during personal care.');
 await page.screenshot({path:'work/unit-focus-synthetic.png'});await page.locator('[data-save-focus]').click();await page.locator('.notes-focus-panel').waitFor({state:'hidden'});
 assert.equal(await row(1).getByText('Dementia / behaviours',{exact:true}).count(),0);
 await input(1).fill('No new concerns reported.');await row(1).locator('[data-round-statement="bpsdStable"]').check();await row(2).locator('[data-not-seen]').click();await row(2).getByText('Excluded from generation and approval.').waitFor();
 await page.screenshot({path:'work/unit-rounds-synthetic.png',fullPage:true});
 assert.equal(await page.locator('[data-unit-model]').inputValue(),'gpt-5.6-sol');assert.equal(await page.locator('[data-unit-effort]').inputValue(),'high');
 await page.locator('[data-ready-unit="cedar"]').click();await page.locator('#rounds .notes-message').filter({hasText:'notes queued'}).waitFor();
 await page.locator('#rounds [data-notes-unit]').selectOption('cherry');await input(3).fill('New concern for review.');await row(3).locator('[data-round-no-concerns]').uncheck();
 await page.locator('[data-unit-model]').selectOption('synthetic-cheaper');await page.locator('[data-unit-effort]').selectOption('medium');const posted=page.waitForResponse(r=>r.url().endsWith('/api/notes/jobs')&&r.request().method()==='POST');await page.locator('[data-ready-unit="cherry"]').click();await posted;await page.locator('#rounds .notes-message').filter({hasText:'notes queued'}).waitFor();
 // New input during generation is never overwritten by an older background result.
 await input(3).fill('Updated concern during processing.');await page.locator('#rounds h1').click();await page.locator('#rounds .notes-save-state').filter({hasText:'Saved on this device'}).waitFor();await page.reload();await row(1).waitFor();release();await page.locator('#rounds [data-notes-unit]').selectOption('cedar');
 await page.locator('[data-tab="notes"]').click();await page.waitForFunction(()=>document.querySelector('[data-assessment]')?.value.includes('No new concerns'));
 assert.equal(await page.locator('.note-review-badge.reviewed').count(),0);assert.equal(await page.locator('[data-assessment]').count(),1);
 await page.locator('[data-assessment]').fill('Routine visit. No new concerns. Behaviours unchanged.');await page.locator('h1').last().click();
 await page.locator('#notes-approve-page').click();await page.locator('#notes .notes-message').filter({hasText:'Approved page'}).waitFor();
 await page.screenshot({path:'work/unit-output-synthetic.png',fullPage:true});
 await assert.rejects(access(path.join(notesPath,'visits',date+'.json')));assert.equal(JSON.parse(await readFile(billingPath,'utf8')).entries.length,0);
 await page.locator('#sync').click();await page.locator('#notes .notes-message').filter({hasText:'Handoff ready: 1'}).waitFor();
 const saved=JSON.parse(await readFile(path.join(notesPath,'visits',date+'.json'),'utf8')),handoff=JSON.parse(await readFile(path.join(notesPath,'handoffs',date+'.json'),'utf8'));
 assert.equal(handoff.patients.length,1);assert.equal(handoff.patients[0].assessment,'Routine visit. No new concerns. Behaviours unchanged.');assert.equal(saved.entries['phn:0000000002'].notSeen,true);
 const patient=JSON.parse(await readFile(path.join(notesPath,'patients','0000000001.json'),'utf8')).context;assert.equal(patient.routineFocus.problems[0].name,'Dementia / behaviours');assert.equal(patient.approvedExamples[0].approved,handoff.patients[0].assessment);
 assert.equal(requests[0].model,'gpt-5.6-sol');assert.equal(requests[0].effort,'high');assert.equal(requests[0].context.routineFocus.problems[0].name,'Dementia / behaviours');assert.equal(requests[1].model,'synthetic-cheaper');assert.equal(requests[1].effort,'medium');
 await page.locator('#notes [data-notes-unit]').selectOption('cherry');await page.locator('[data-generation-status]').filter({hasText:'regenerate'}).waitFor();assert.equal(await page.locator('[data-assessment]').inputValue(),'');
 await page.locator('[data-generate]').click();await page.waitForFunction(()=>document.querySelector('[data-assessment]')?.value.includes('Updated concern during processing'));
 await page.locator('#notes-approve-page').click();await page.locator('#notes .notes-message').filter({hasText:'Approved page'}).waitFor();await page.locator('#sync').click();await page.locator('#notes .notes-message').filter({hasText:'Handoff ready: 2'}).waitFor();
 await page.reload();await row(1).waitFor();await page.locator('#rounds [data-notes-unit]').selectOption('cedar');assert.equal(await page.locator('[data-round-key]').count(),2);assert.match(await row(2).textContent(),/Not seen/);
 for(const width of [1440,1024,820,390]){await page.setViewportSize({width,height:1100});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Overflow at '+width);}
 // Targeted reset clears only the pending set, including encrypted recovery.
 await page.locator('#rounds [data-notes-unit]').selectOption('silver');await input(4).fill('Pending synthetic draft to reset.');await page.locator('#rounds h1').click();
 await page.locator('#rounds .notes-save-state').filter({hasText:'Saved on this device'}).waitFor();
 await page.locator('[data-section="settings"]').click();await page.locator('#notes-pending-sets').click();
 await page.locator('[data-reset-set]').click();await page.locator('[data-reset-status]').filter({hasText:'Pending set cleared'}).waitFor();await page.locator('[data-close-pending]').click();
 await page.reload();await row(1).waitFor();await page.locator('#rounds [data-notes-unit]').selectOption('silver');assert.equal(await input(4).inputValue(),'');
 assert.equal(JSON.parse(await readFile(billingPath,'utf8')).entries.length,0);
 const afterReset=JSON.parse(await readFile(path.join(notesPath,'visits',date+'.json'),'utf8'));assert.equal(Object.values(afterReset.entries).filter(e=>e.reviews?.length).length,2);assert.ok(afterReset.pendingResets.some(r=>r.keys.includes('phn:0000000004')));
 assert.deepEqual(errors,[]);console.log('PASS unit capture, focus panel, floor filter, exclusions, background navigation, snapshot models/effort, stale-result protection, batch approval, exact handoff, reload and responsive layout.');
}catch(e){console.log('UI errors:',errors,'Notes:',await page.locator('#notes-folder-status').textContent());await page.screenshot({path:'work/unit-test-failure.png',fullPage:true});throw e;}
finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
