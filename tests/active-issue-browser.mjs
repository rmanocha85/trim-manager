import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm,mkdir} from 'node:fs/promises';
import os from 'node:os';import path from 'node:path';import {chromium} from 'playwright';
import {createServer} from './server-fixture.mjs';import {blankLedger,today} from '../public/core.mjs';
const dir=await mkdtemp(path.join(os.tmpdir(),'trim-active-issue-')),rosterPath=path.join(dir,'roster.json'),billingPath=path.join(dir,'billing.json');
const person=(id,n,extra={})=>({id,phn:'000000000'+n,name:'Example, '+id,unit:'test',room:String(n),codes:'401',...extra});
const roster={patients:[person('ordinary',1),person('mine',2,{palliativeFlag:true}),person('reconciliation',3,{newPanelPatient:true,panelAddedDate:today()})],otherPatients:[person('other',4,{doctor:'Dr. Adam Siemens'}),person('other-palliative',5,{palliativeFlag:true})],removedPatients:[],units:[{id:'test',name:'SYNTHETIC'}],billingDates:[]};
await writeFile(rosterPath,JSON.stringify(roster));await writeFile(billingPath,JSON.stringify(blankLedger('active-issue-synthetic')));await mkdir('work',{recursive:true});
const server=createServer({rosterPath,billingPath,notesPath:path.join(dir,'notes'),lockPath:path.join(dir,'billing.lock')});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({channel:'chrome',headless:true}),context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());await page.route('https://**/*',r=>r.abort());page.setDefaultTimeout(15000);
if(process.env.TRIM_ASSET_BASE)await page.route('**/*',async route=>{const u=new URL(route.request().url());if(u.hostname==='127.0.0.1'&&!u.pathname.startsWith('/api/')&&(u.pathname==='/'||/\.(mjs|css|html)$/.test(u.pathname))){const response=await fetch(process.env.TRIM_ASSET_BASE+(u.pathname==='/'?'index.html':u.pathname.slice(1))+u.search);assert.ok(response.ok);await route.fulfill({status:200,contentType:response.headers.get('content-type'),body:await response.text()});}else await route.fallback();});
const r=s=>page.locator('#patients-workspace').locator(s),row=id=>r('[data-roster-patient="'+id+'"]').first(),tab=n=>r(`[data-click="showTab('${n}',this)"]`).click(),dialog=()=>r('#active-issue-dialog'),disk=async()=>JSON.parse(await readFile(rosterPath,'utf8'));
const save=async()=>{await page.locator('#sync:not([disabled])').click();await page.locator('#local-changes').filter({hasText:'Saved to folder'}).waitFor();};
const settle=async()=>{await r('#ss').filter({hasText:/Saved locally|Saved in Drive/}).waitFor({state:'attached'});};
const open=async id=>{await settle();await row(id).locator('.patient-actions-toggle').click();await row(id).locator('.patient-actions-menu').getByRole('button',{name:'Active issue',exact:true}).click();await dialog().waitFor();};
const stage=async()=>{await dialog().locator('[type=submit]').click();await dialog().waitFor({state:'hidden'});await settle();};
const reload=async()=>{await page.reload();await page.locator('.patient').first().waitFor();if(!await dialog().isVisible())await page.locator('[data-section=patients]').click();};
try{
 await page.goto('http://127.0.0.1:'+server.address().port+'/?section=billing');await page.locator('.patient').first().waitFor();await page.locator('[data-section=patients]').click();await tab('patients');
 await open('mine');const description='Respiratory illness: reassess symptoms tomorrow. <b>Literal text</b>';await dialog().locator('textarea').fill(description);await settle();
 assert.equal((await disk()).patients[1].activeIssue,undefined);await reload();assert.equal(await dialog().locator('textarea').inputValue(),description);await stage();
 assert.equal(await r('.usec').first().getAttribute('aria-label'),'Palliative patients');assert.equal(await r('[data-roster-patient="mine"]').count(),2);assert.equal(await r('.palliative-section [data-roster-patient="mine"]').count(),1);assert.equal(await r('.active-issue-priority [data-roster-patient]').count(),1);assert.equal(await row('mine').locator('.active-issue-badge').getAttribute('data-roster-tip'),description);await row('mine').locator('.active-issue-badge').hover();assert.equal(await r('.roster-tip:popover-open').innerText(),description);assert.equal(await r('.roster-tip b').count(),0);assert.equal(await row('mine').locator('.flag-palliative').count(),1);
 await reload();assert.equal(await row('mine').locator('.active-issue-badge').getAttribute('data-roster-tip'),description);
 // The header includes roster changes alongside billing and safely displays literal descriptions.
 const pendingReview=page.locator('#changes-dialog'),rosterReview=page.locator('#roster-pending-changes');
 await page.locator('#local-changes').click();await pendingReview.waitFor();
 assert.match(await rosterReview.innerText(),/Example, Mine/);assert.match(await rosterReview.innerText(),/Active issue/);assert.ok((await rosterReview.innerText()).includes(description));assert.equal(await rosterReview.locator('b').count(),0);
 assert.match(await rosterReview.innerText(),/Not recorded/);assert.match(await page.locator('#session-changes').innerText(),/Roster: changes pending/);assert.equal((await disk()).patients[1].activeIssue,undefined);
 for(const width of [1440,1024]){await page.setViewportSize({width,height:1000});assert.equal(await pendingReview.evaluate(e=>e.scrollWidth>e.clientWidth),false);await page.screenshot({path:'work/pending-review-'+width+'.png',fullPage:true});}
 await pendingReview.getByRole('button',{name:'Close',exact:true}).click();await page.setViewportSize({width:1440,height:1000});
 await save();assert.equal((await disk()).patients[1].activeIssue.description,description);
 await page.locator('#local-changes').focus();await page.locator('#local-changes').press('Enter');assert.equal(await rosterReview.isVisible(),false);assert.match(await page.locator('#session-changes').innerText(),/No changes waiting/);await pendingReview.getByRole('button',{name:'Close',exact:true}).click();
 await tab('other-patients');await open('other');await dialog().locator('textarea').fill('Recheck swelling next visit.');await stage();assert.equal(await r('.usec').first().getAttribute('aria-label'),'Palliative patients');assert.equal(await r('[data-roster-patient]').first().getAttribute('data-roster-patient'),'other-palliative');await page.locator('#local-changes').click();assert.match(await rosterReview.innerText(),/Example, Other/);assert.match(await page.locator('#changes-summary').innerText(),/No billing changes/);await pendingReview.getByRole('button',{name:'Close',exact:true}).click();await save();
 await row('other').locator('.active-issue-badge').click();await dialog().locator('textarea').fill('Swelling improving; reassess in two days.');await stage();await save();await reload();await tab('other-patients');assert.equal(await row('other').locator('.active-issue-badge').getAttribute('data-roster-tip'),'Swelling improving; reassess in two days.');
 await tab('all-patients');assert.equal(await r('[data-roster-patient]').count(),6);assert.equal(await r('.active-issue-priority [data-roster-patient]').count(),2);assert.equal(await r('.usec').nth(1).getAttribute('aria-label'),'Active issues');assert.equal(await r('.usec').nth(2).getAttribute('aria-label'),'New patient tasks outstanding');
 const descriptions=r('.active-issue-description'),toggle=r('.issue-descriptions-toggle').first();
 const beforeToggle=await readFile(rosterPath,'utf8'),beforeBilling=await readFile(billingPath,'utf8');
 assert.equal(await descriptions.count(),2);assert.equal(await descriptions.locator('visible=true').count(),0);
 assert.equal(await toggle.getAttribute('aria-expanded'),'false');assert.equal((await toggle.textContent()).trim(),'');
 await toggle.hover();assert.equal(await r('.roster-tip:popover-open').innerText(),'Show all active-issue descriptions');
 await toggle.click();assert.equal(await r('.active-issue-description:visible').count(),2);
 assert.equal(await descriptions.first().innerText(),description);assert.equal(await descriptions.locator('b').count(),0);
 for(const text of await descriptions.all()){
   const association=await text.evaluate(el=>{const cell=el.closest('td'),name=cell.querySelector('.identity-name'),a=el.getBoundingClientRect(),b=name.getBoundingClientRect();return {sameGroup:el.parentElement.contains(name),below:a.top>=b.bottom,aligned:Math.abs(a.left-b.left)<=2,patient:el.closest('tr').dataset.rosterPatient};});
   assert.ok(association.sameGroup&&association.below&&association.aligned);assert.ok(['mine','other'].includes(association.patient));
 }
 assert.equal(await r('.palliative-section .active-issue-description').count(),0);
 assert.equal(await toggle.getAttribute('aria-expanded'),'true');
 await r('#roster-search').fill('swelling');assert.equal(await r('.active-issue-description:visible').count(),1);
 await r('#roster-search').fill('');assert.equal(await r('.active-issue-description:visible').count(),2);
 await tab('other-patients');assert.equal(await r('.active-issue-description:visible').count(),1);
 await tab('all-patients');assert.equal(await r('.active-issue-description:visible').count(),2);
 await toggle.focus();await toggle.press('Enter');assert.equal(await r('.active-issue-description:visible').count(),0);
 assert.equal(await r('#ub-active-issues').isVisible(),true);
 await r('.active-issue-priority .unm').first().click();assert.equal(await r('#ub-active-issues').isVisible(),false);
 await toggle.click();assert.equal(await r('.active-issue-description:visible').count(),2);
 for(const width of [1440,1024]){await page.setViewportSize({width,height:1000});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.equal(await descriptions.first().evaluate(e=>e.scrollWidth>e.clientWidth),false);await page.screenshot({path:'work/active-descriptions-'+width+'.png',fullPage:true});}
 await page.setViewportSize({width:1440,height:1000});
 assert.equal(await readFile(rosterPath,'utf8'),beforeToggle);assert.equal(await readFile(billingPath,'utf8'),beforeBilling);
 await reload();assert.equal(await toggle.getAttribute('aria-expanded'),'false');assert.equal(await r('.active-issue-description:visible').count(),0);
 const secondary=r('.palliative-section [data-roster-patient="mine"]');
 await secondary.locator('.patient-actions-toggle').click();
 await secondary.locator('.patient-actions-menu').getByRole('button',{name:'Edit patient',exact:true}).click();
 assert.equal(await r('#en-mine').count(),1);assert.equal(await r('.palliative-section #en-mine').count(),1);
 await r('.palliative-section').getByRole('button',{name:'Cancel',exact:true}).click();await settle();
 await r('#roster-search').fill('swelling');assert.equal(await r('[data-roster-patient]').count(),1);assert.equal(await r('[data-roster-patient]').getAttribute('data-roster-patient'),'other');await r('#roster-search').fill('');
 await row('mine').locator('.resolve-issue').click();await settle();await save();assert.equal(await row('mine').locator('.active-issue-badge').count(),0);await row('mine').locator('.undo-issue').click();await settle();assert.equal(await row('mine').locator('.active-issue-badge').getAttribute('data-roster-tip'),description);await save();
 await row('mine').locator('.patient-actions-toggle').click();await page.screenshot({path:'work/roster-menu-new.png',fullPage:true});await row('mine').locator('.patient-actions-toggle').press('Escape');
 for(const width of [1440,1024]){await page.setViewportSize({width,height:1000});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:'work/active-issue-roster-'+width+'.png',fullPage:true});await row('mine').locator('.active-issue-badge').click();assert.equal(await dialog().evaluate(e=>e.scrollWidth>e.clientWidth),false);await page.screenshot({path:'work/active-issue-dialog-'+width+'.png',fullPage:true});await dialog().locator('[data-close-issue]').click();await settle();}await page.setViewportSize({width:1440,height:1000});
 await row('mine').locator('.active-issue-badge').click();await dialog().locator('textarea').fill('Respiratory illness recovered.');await dialog().locator('[data-resolve-issue]').click();await dialog().waitFor({state:'hidden'});await settle();assert.equal(await r('.palliative-section [data-roster-patient="mine"]').count(),1);assert.equal(await row('mine').locator('.active-issue-badge').count(),0);await save();
 await tab('other-patients');await row('other').locator('.active-issue-badge').click();await dialog().locator('[data-resolve-issue]').click();await dialog().waitFor({state:'hidden'});await settle();await save();await reload();
 assert.equal(await r('.active-issue-priority').count(),0);const saved=await disk();assert.equal(saved.patients[1].activeIssue.status,'resolved');assert.equal(saved.patients[1].activeIssue.description,'Respiratory illness recovered.');assert.ok(saved.patients[1].activeIssue.resolvedAt);assert.equal(saved.otherPatients[0].activeIssue.status,'resolved');assert.equal(saved.otherPatients[0].doctor,roster.otherPatients[0].doctor);assert.deepEqual(saved.patients[0],roster.patients[0]);assert.deepEqual(saved.patients[2],roster.patients[2]);
 await open('mine');await dialog().locator('.resolved-issues summary').click();assert.match(await dialog().locator('.resolved-issues').innerText(),/Respiratory illness recovered/);await dialog().locator('textarea').fill('New issue: follow up mobility.');await stage();await save();assert.equal((await disk()).patients[1].activeIssue.history.length,1);
 assert.deepEqual(JSON.parse(await readFile(billingPath,'utf8')).entries,[]);assert.deepEqual(errors,[]);console.log('PASS Active issue add/edit/resolve/reopen, both rosters, priority/deduplication/search, escaped text, local draft recovery, explicit save/reload, retained history, responsive dialog and unchanged billing.');
}catch(e){await page.screenshot({path:'work/active-issue-failure.png',fullPage:true});console.error(errors);throw e;}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));assert.equal(path.dirname(path.resolve(dir)),path.resolve(os.tmpdir()));await rm(dir,{recursive:true,force:true});}
