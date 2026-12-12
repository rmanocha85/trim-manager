// Synthetic records only: startup focus, editor layout and scoped contact saves.
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm,mkdir} from 'node:fs/promises';
import os from 'node:os';import path from 'node:path';import {chromium} from 'playwright';
import {createServer} from './server-fixture.mjs';import {blankLedger} from '../public/core.mjs';
const dir=await mkdtemp(path.join(os.tmpdir(),'workos-roster-edit-')),file=n=>path.join(dir,n);
const family=[{name:'Jamie Example',relationship:'Daughter',phone:'604-555-0100',primary:true},{name:'Sam Example',relationship:'Son',phone:'604-555-0101',primary:false}];
const person={id:'one',name:'Example, Alex',phn:'0000000001',ava:'123456',room:'101',unit:'test',codes:'401',familyContacts:family};
const roster={patients:[person],otherPatients:[{...person,id:'two',name:'Example, Robin',phn:'0000000002',ava:'123457',familyContacts:[]}],units:[{id:'test',name:'TEST'}],removedPatients:[],billingDates:[]};
const ledger=blankLedger('roster-edit-synthetic');
const fixtures={'roster.json':roster,'billing.json':ledger,'maid-roster.json':{schemaVersion:1,patients:[]},'oat-fh-roster.json':{schemaVersion:1,clinic:'oat-fh',patients:[]},'oat-purple-roster.json':{schemaVersion:1,clinic:'oat-purple',patients:[]},'il-rosters.json':{schemaVersion:1,sites:Object.fromEntries(['carrington','cedarbrook','the-cedars'].map(k=>[k,{patients:[]}]))},'pleasantview-patients-data.json':{schemaVersion:1,groups:{pleasantview_rc:{patients:[]},pleasantview_al:{patients:[]}}}};
await Promise.all(Object.entries(fixtures).map(([name,data])=>writeFile(file(name),JSON.stringify(data))));await mkdir('work',{recursive:true});
const server=createServer({rosterPath:file('roster.json'),billingPath:file('billing.json'),notesPath:file('notes'),lockPath:file('lock')});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());await page.route('https://**/*',r=>r.abort());
const origin='http://127.0.0.1:'+server.address().port,root=page.locator('#patients-workspace'),row=id=>root.locator('[data-roster-patient="'+id+'"]');
const panel=page.getByRole('dialog',{name:'Phone numbers',exact:true}),contact=page.getByRole('dialog',{name:'Family contact',exact:true}),ava=page.getByRole('dialog',{name:'Ava EMR number',exact:true});
const read=async()=>JSON.parse(await readFile(file('roster.json'),'utf8'));
const focused=()=>page.waitForFunction(()=>document.getElementById('patients-workspace').shadowRoot.activeElement?.id==='roster-search');
try{
 for(const section of ['','patients','invalid','billing','notes','maid','oat-fh','oat-purple','carrington','cedarbrook','the-cedars','pleasantview']){
  await page.goto(origin+(section?'/?section='+section:'/'));await page.locator('#workspace').waitFor();
  const expected=['','invalid'].includes(section)?'patients':section;
  assert.equal(await page.locator('[data-section][aria-pressed=true]').getAttribute('data-section'),expected);
  if(expected==='patients')await focused();else assert.equal(await root.isVisible(),false);
 }
 await page.goto(origin);await focused();await page.keyboard.type('Alex');assert.equal(await root.locator('#roster-search').inputValue(),'Alex');assert.equal(await root.locator('[data-roster-patient]').count(),1);await root.locator('#roster-search').fill('');
 for(const width of [1440,820,390]){
  await page.setViewportSize({width,height:1000});await row('one').locator('.patient-actions-toggle').click();
  const menu=row('one').locator('.patient-actions-menu'),edit=menu.getByRole('button',{name:'Edit patient',exact:true}),remove=menu.getByRole('button',{name:'Remove from roster',exact:true});
  assert.equal(await menu.getByRole('button').last().getAttribute('aria-label'),'Edit patient');
  await menu.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const e=await edit.boundingBox(),r=await remove.boundingBox();assert.ok(e.x>r.x&&Math.abs(e.y-r.y)<2,JSON.stringify({width,e,r}));
  const colors=await menu.getByRole('button').evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).color));assert.ok(new Set(colors).size>=6);
  await page.screenshot({path:'work/roster-edit-menu-'+width+'.png'});await edit.click();
  const form=root.locator('.roster-edit');assert.equal(await form.evaluate(el=>el.scrollWidth>el.clientWidth+1),false);
  const heights=await form.locator('input:not([type=checkbox]),select').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().height));assert.ok(heights.every(h=>h===44));
  await root.locator('#epf-one').check();assert.equal(await root.locator('#epf-one').isChecked(),true);
  await form.locator('.roster-edit-heading').click();
  await page.screenshot({path:'work/roster-edit-form-'+width+'.png',fullPage:true});
  if(width===1440)await form.screenshot({path:'work/roster-edit-panel.png'});
  await form.getByRole('button',{name:'Cancel',exact:true}).click();
 }
 await page.setViewportSize({width:1440,height:1000});await row('one').locator('.patient-actions-toggle').click();await row('one').getByRole('button',{name:'Edit patient',exact:true}).click();
 await root.locator('#er-one').fill('Unfinished room');await root.locator('#ec-one').fill('401 250');
 const openContacts=async()=>{await root.locator('[data-patient-edit-contacts]').getByRole('button',{name:'Manage contacts',exact:true}).click();await panel.waitFor();};
 await openContacts();assert.equal(await panel.locator('.workos-contact-option').filter({hasText:'Jamie Example'}).getByText('Primary',{exact:true}).count(),2);
 await panel.getByRole('button',{name:'Make primary',exact:true}).click();assert.equal(await contact.getByLabel('Primary number').isChecked(),true);
 await contact.getByRole('button',{name:'Save contact'}).click();await contact.waitFor({state:'hidden'});assert.equal(await panel.isVisible(),true);
 let saved=await read();assert.equal(saved.patients[0].room,'101');assert.equal(saved.patients[0].codes,'401');assert.deepEqual(saved.patients[0].familyContacts.map(c=>c.primary),[false,true]);
 await panel.getByRole('button',{name:'Close phone numbers'}).click();assert.equal(await root.locator('#er-one').inputValue(),'Unfinished room');assert.match(await root.locator('.roster-contact-value').innerText(),/Primary: Sam Example/);
  await page.waitForFunction(()=>{const root=document.getElementById('patients-workspace').shadowRoot;return root.activeElement===root.querySelector('[data-patient-edit-contacts] [data-contact-index=all]');});
 await root.getByRole('button',{name:'Add contact',exact:true}).click();
 await contact.getByLabel('Contact name').fill('New Example');
 await contact.getByLabel('Phone number',{exact:true}).fill('604-555-0137');
 await contact.getByRole('button',{name:'Save contact'}).click();
 await contact.waitFor({state:'hidden'});
 assert.equal((await read()).patients[0].familyContacts.at(-1).name,'New Example');
 assert.equal(await root.locator('#er-one').inputValue(),'Unfinished room');
 // Contact save failures retain both the contact input and the general patient draft.
 await openContacts();await panel.getByRole('button',{name:'Edit number',exact:true}).first().click();await contact.getByLabel('Phone number',{exact:true}).fill('604-555-0199');
 await page.route('**/api/roster/document',r=>r.request().method()==='PUT'?r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Synthetic save unavailable'})}):r.continue());
 await contact.getByRole('button',{name:'Save contact'}).click();await contact.getByRole('alert').filter({hasText:'Synthetic save unavailable'}).waitFor();assert.equal(await contact.getByLabel('Phone number',{exact:true}).inputValue(),'604-555-0199');assert.equal(await root.locator('#er-one').inputValue(),'Unfinished room');
 await page.unroute('**/api/roster/document');await contact.getByRole('button',{name:'Save contact'}).click();await contact.waitFor({state:'hidden'});await panel.getByRole('button',{name:'Close phone numbers'}).click();
 assert.equal((await read()).patients[0].familyContacts[0].phone,'604-555-0199');assert.equal((await read()).patients[0].room,'101');
 await root.locator('[data-patient-edit-ava] button').click();await ava.getByLabel('Ava EMR number',{exact:true}).fill('654321');await ava.getByRole('button',{name:'Cancel'}).click();assert.equal(await root.locator('#er-one').inputValue(),'Unfinished room');
 // Other patients' numbers remain readable while this general form is unfinished.
 await row('two').locator('.patient-actions-toggle').click();await row('two').getByRole('button',{name:'Phone numbers',exact:true}).click();await panel.getByRole('status').filter({hasText:'Finish or cancel'}).waitFor();assert.equal(await panel.getByRole('button',{name:'Add number'}).isDisabled(),true);await panel.getByRole('button',{name:'Close phone numbers'}).click();
 await page.reload();await root.locator('#er-one').waitFor();assert.equal(await root.locator('#er-one').inputValue(),'Unfinished room');assert.equal(await root.locator('#roster-search').isDisabled(),true);
 await root.locator('.roster-edit').getByRole('button',{name:'Cancel',exact:true}).click();assert.equal((await read()).patients[0].room,'101');assert.equal((await read()).patients[0].ava,'123456');
 // Restored modal drafts take focus instead of the startup search field.
 await row('one').locator('.patient-actions-toggle').click();await row('one').getByRole('button',{name:'Active issue',exact:true}).click();
 const issue=root.locator('#active-issue-dialog');await issue.locator('textarea').fill('Synthetic unfinished follow-up.');
 await root.locator('#ss').filter({hasText:'Saved in Drive'}).waitFor({state:'attached'});
 await page.reload();await issue.waitFor();assert.equal(await issue.locator('textarea').inputValue(),'Synthetic unfinished follow-up.');
 await page.waitForFunction(()=>document.getElementById('patients-workspace').shadowRoot.activeElement?.id==='issue-description');
 await issue.getByRole('button',{name:'Cancel',exact:true}).click();await issue.waitFor({state:'hidden'});
 // No records still gives a focused search; navigation never writes records.
 await writeFile(file('roster.json'),JSON.stringify({...roster,patients:[],otherPatients:[]}));await page.reload();await focused();assert.equal(await root.locator('[data-roster-patient]').count(),0);
 assert.deepEqual(JSON.parse(await readFile(file('billing.json'),'utf8')),ledger);assert.deepEqual(errors,[]);
 await page.close();
 const touch=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});touch.setDefaultTimeout(12000);await touch.route('https://**/*',r=>r.abort());
 await touch.goto(origin);await touch.locator('#patients-workspace').waitFor();
 assert.equal(await touch.locator('#patients-workspace #roster-search').evaluate(el=>el===el.getRootNode().activeElement),true);
 await touch.screenshot({path:'work/roster-start-touch.png'});await touch.close();
 console.log('PASS startup/deep links, empty roster, search focus, menu colors/order, three form widths, nested primary/contact saves and failure/retry, read-only viewing, Ava cancellation and recovered draft preservation.');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));assert.equal(path.dirname(dir),os.tmpdir());assert.ok(path.basename(dir).startsWith('workos-roster-edit-'));await rm(dir,{recursive:true,force:true});}
