import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm,mkdir} from 'node:fs/promises';
import os from 'node:os';import path from 'node:path';import {chromium} from 'playwright';
import {createServer} from './server-fixture.mjs';import {blankLedger} from '../public/core.mjs';
const dir=await mkdtemp(path.join(os.tmpdir(),'workos-fields-')),rosterPath=path.join(dir,'roster.json'),billingPath=path.join(dir,'billing.json');
const first={id:'one',name:'Example, Alex James',preferredName:'Lex',phn:'0000000001',unit:'test',room:'1',codes:'401'};
const second={id:'two',name:'Example, Robin',phn:'0000000002',unit:'test',room:'2',ava:'1234567',familyContacts:[{name:'Example, Sam',relationship:'Spouse',phone:'604-555-0101',extension:'42',source:'Preserve me'}]};
const roster={patients:[first],otherPatients:[second],removedPatients:[],units:[{id:'test',name:'EXAMPLE UNIT'}],billingDates:[]};
const ledger=JSON.stringify(blankLedger('shared-controls'));
await Promise.all([writeFile(rosterPath,JSON.stringify(roster)),writeFile(billingPath,ledger),mkdir('work',{recursive:true})]);
const server=createServer({rosterPath,billingPath,notesPath:path.join(dir,'notes'),lockPath:path.join(dir,'lock')});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:1440,height:1000},permissions:['clipboard-read','clipboard-write']});page.setDefaultTimeout(12000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('https://**/*',route=>route.abort());
if(process.env.TRIM_ASSET_BASE)await page.route('**/*',async route=>{const u=new URL(route.request().url());if(u.hostname==='127.0.0.1'&&!u.pathname.startsWith('/api/')&&(u.pathname==='/'||/\.(mjs|css|html)$/.test(u.pathname))){const response=await fetch(process.env.TRIM_ASSET_BASE+(u.pathname==='/'?'index.html':u.pathname.slice(1))+u.search);assert.ok(response.ok);await route.fulfill({status:200,contentType:response.headers.get('content-type'),body:await response.text()});}else await route.fallback();});
const read=async()=>JSON.parse(await readFile(rosterPath,'utf8'));
const billingCard=()=>page.locator('.patient-row:has(.patient.selected)');
const billingAva=async()=>{assert.equal(await page.locator('#editor .ava-edit').count(),0);await billingCard().locator('[data-billing-patient-menu]').click();await billingCard().getByRole('button',{name:'Edit patient',exact:true}).click();await page.locator('#patients-workspace [data-patient-edit-ava] .ava-edit').click();};
const returnToBilling=async()=>{await page.locator('#patients-workspace .roster-edit').getByRole('button',{name:'Cancel',exact:true}).click();await page.locator('[data-section=billing]').click();};
try{
  await page.goto('http://127.0.0.1:'+server.address().port+'/?section=billing');await page.locator('.patient').first().waitFor();
  await page.locator('[data-section=patients]').click();const root=page.locator('#patients-workspace'),row=id=>root.locator('[data-roster-patient="'+id+'"]');
  const contact=page.getByRole('dialog',{name:'Family contact',exact:true}),ava=page.getByRole('dialog',{name:'Ava EMR number',exact:true});
  // Make an unrelated pending roster edit before saving a contact.
  await row('one').locator('.patient-actions-toggle').click();await row('one').getByRole('button',{name:'Psychiatric consult',exact:true}).click();
  await row('one').locator('.patient-actions-toggle').click();await row('one').getByRole('button',{name:'Phone numbers',exact:true}).click();await page.getByRole('dialog',{name:'Phone numbers',exact:true}).getByRole('button',{name:'Add number',exact:true}).click();
  await contact.getByLabel('Contact name').fill('Example, Casey');await contact.getByLabel('Relationship').fill('Son');await contact.getByLabel('Phone number',{exact:true}).fill('604-555-0100');
  await contact.getByRole('button',{name:'Save contact'}).click();await contact.waitFor({state:'hidden'});await page.getByRole('button',{name:'Close phone numbers',exact:true}).click();
  assert.equal((await read()).patients[0].pFlag,undefined);assert.equal((await read()).patients[0].familyContacts[0].name,'Example, Casey');
  assert.equal(await row('one').locator('.flag-psych').count(),1,'Pending flag remains in local draft');
  await row('two').locator('.patient-actions-toggle').click();await row('two').getByRole('button',{name:'Phone numbers',exact:true}).click();await page.getByRole('dialog',{name:'Phone numbers',exact:true}).getByRole('button',{name:'Edit number',exact:true}).click();
  assert.equal(await contact.getByLabel('Extension (optional)').inputValue(),'42');assert.equal(await contact.getByRole('link').getAttribute('href'),'tel:6045550101');
  await contact.getByLabel('Phone number',{exact:true}).fill('604-555-0199');await contact.getByRole('button',{name:'Save contact'}).click();await contact.waitFor({state:'hidden'});await page.getByRole('button',{name:'Close phone numbers',exact:true}).click();
  assert.equal((await read()).otherPatients[0].familyContacts[0].source,'Preserve me');
  assert.equal(await row('two').locator('.family-contacts a').getAttribute('href'),'tel:6045550199');assert.equal(await row('two').locator('.family-contacts button').count(),1);
  assert.equal(await row('one').locator('.roster-name .ava-edit').count(),0);
  await row('one').locator('.patient-actions-toggle').click();assert.equal(await row('one').locator('.patient-actions-menu .ava-edit').count(),0);
  await row('one').getByRole('button',{name:'Edit patient',exact:true}).click();
  const section=root.locator('[data-patient-edit-ava="one"]');
  assert.equal(await section.locator('.roster-ava-value').innerText(),'Not recorded');
  await root.locator('#er-one').fill('Draft room');await root.locator('#ec-one').fill('401 250');await root.locator('.p-toggle:has(#epal-one)').click();
  // The native dialog hides and focuses its old opener before the close event
  // rebuilds the Roster row. Assert focus only after that event has run.
  async function closeAva(name){
    const state=await ava.evaluateHandle(dialog=>{
      const result={closed:false};
      dialog.addEventListener('close',()=>{result.closed=true;},{once:true});
      return result;
    });
    await ava.getByRole('button',{name,exact:true}).click();
    await page.waitForFunction(result=>result.closed,state);
    await state.dispose();
    await ava.waitFor({state:'hidden'});
  }
  // Cancelling the shared editor keeps the general patient form and saves nothing.
  await section.getByRole('button',{name:'Add Ava EMR number for Example, Alex'}).click();
  await ava.getByLabel('Ava EMR number',{exact:true}).fill('7654321');await closeAva('Cancel');
  assert.equal(await root.locator('#er-one').inputValue(),'Draft room');assert.equal((await read()).patients[0].ava,undefined);
  await section.locator('.ava-edit:focus').waitFor();
  assert.equal(await section.locator('.ava-edit').evaluate(el=>el.getRootNode().activeElement===el),true,'Focus returns to the section');
  for(const width of [1440,390]){
    await page.setViewportSize({width,height:1000});await section.scrollIntoViewIfNeeded();
    const box=await section.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width,`Ava section fits at ${width}`);
    await page.screenshot({path:'work/patient-edit-ava-'+width+'.png'});
  }
  await page.setViewportSize({width:1440,height:1000});
  await section.locator('.ava-edit').focus();await section.locator('.ava-edit').press('Enter');
  await ava.getByRole('button',{name:'Save Ava number'}).click();assert.equal(await ava.isVisible(),true);assert.equal((await read()).patients[0].ava,undefined);
  await ava.getByLabel('Ava EMR number',{exact:true}).fill('123');await ava.getByRole('button',{name:'Save Ava number'}).click();assert.equal(await ava.isVisible(),true);
  await ava.getByLabel('Ava EMR number',{exact:true}).fill('1234567');await ava.getByRole('button',{name:'Save Ava number'}).click();await ava.getByRole('alert').filter({hasText:'already assigned'}).waitFor();
  await ava.getByLabel('Ava EMR number',{exact:true}).fill('7654321');
  await page.route('**/api/roster/document',route=>route.request().method()==='PUT'?route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Synthetic save unavailable'})}):route.continue());
  await ava.getByRole('button',{name:'Save Ava number'}).click();await ava.getByRole('alert').filter({hasText:'Synthetic save unavailable'}).waitFor();
  assert.equal(await ava.getByLabel('Ava EMR number',{exact:true}).inputValue(),'7654321');assert.equal(await root.locator('#er-one').inputValue(),'Draft room');
  await page.unroute('**/api/roster/document');await closeAva('Save Ava number');
  assert.equal((await read()).patients[0].ava,'7654321');assert.equal((await read()).patients[0].pFlag,undefined);
  assert.equal((await read()).patients[0].room,'1');assert.equal((await read()).patients[0].codes,'401');assert.equal((await read()).patients[0].palliativeFlag,undefined);
  assert.equal(await root.locator('#er-one').inputValue(),'Draft room');assert.equal(await root.locator('#ec-one').inputValue(),'401 250');assert.equal(await root.locator('#epal-one').isChecked(),true);
  assert.equal(await section.locator('.roster-ava-value').innerText(),'7654321');
  await section.locator('.ava-edit:focus').waitFor();
  assert.equal(await section.locator('.ava-edit').evaluate(el=>el.getRootNode().activeElement===el),true,'Successful add returns focus to the renamed Edit action');
  // A pending name correction must not silently reassign the saved identity's chart.
  assert.equal(await root.locator('#en-one').inputValue(),first.name,'Editor retains the full stored name');assert.equal((await read()).patients[0].name,first.name);assert.equal((await read()).patients[0].preferredName,'Lex');
  await root.locator('#en-one').fill('Changed, Alex');await section.locator('.ava-edit').click();await ava.getByLabel('Ava EMR number',{exact:true}).fill('7654329');
  await ava.getByRole('button',{name:'Save Ava number'}).click();await ava.getByRole('alert').filter({hasText:'name or PHN change'}).waitFor();await page.keyboard.press('Escape');await ava.waitFor({state:'hidden'});
  assert.equal(await root.locator('#en-one').inputValue(),'Changed, Alex');await root.locator('[data-click="cancelEdit()"]:visible').click();
  assert.equal((await read()).patients[0].ava,'7654321');assert.equal((await read()).patients[0].name,first.name);
  // Other Patients uses the same combined entry while retaining its location-only fields.
  await row('two').locator('.patient-actions-toggle').click();assert.equal(await row('two').locator('.patient-actions-menu .ava-edit').count(),0);
  await row('two').getByRole('button',{name:'Edit patient',exact:true}).click();await root.locator('#er-two').fill('Draft other room');
  const otherSection=root.locator('[data-patient-edit-ava="two"]');await otherSection.locator('.ava-edit').click();
  const concurrent=await read();concurrent.otherPatients[0].familyContacts[0].phone='604-555-0188';await writeFile(rosterPath,JSON.stringify(concurrent));
  await ava.getByLabel('Ava EMR number',{exact:true}).fill('1234568');await ava.getByRole('button',{name:'Save Ava number'}).click();await ava.waitFor({state:'hidden'});
  assert.equal((await read()).otherPatients[0].ava,'1234568');assert.equal((await read()).otherPatients[0].room,'2');assert.equal((await read()).otherPatients[0].familyContacts[0].phone,'604-555-0188');
  assert.equal(await root.locator('#er-two').inputValue(),'Draft other room');
  await otherSection.locator('.ava-edit').click();const conflicting=await read();conflicting.otherPatients[0].ava='1234569';await writeFile(rosterPath,JSON.stringify(conflicting));
  await ava.getByLabel('Ava EMR number',{exact:true}).fill('1234570');await ava.getByRole('button',{name:'Save Ava number'}).click();await ava.getByRole('alert').filter({hasText:'changed elsewhere'}).waitFor();
  assert.equal(await ava.getByLabel('Ava EMR number',{exact:true}).inputValue(),'1234570');assert.equal(await root.locator('#er-two').inputValue(),'Draft other room');assert.equal((await read()).otherPatients[0].ava,'1234569');
  await ava.getByRole('button',{name:'Cancel',exact:true}).click();await root.locator('[data-click="cancelEdit()"]:visible').click();
  await page.screenshot({path:'work/shared-controls-roster.png'});
  // Billing opens exactly the same editor while retaining its own unsaved ledger.
  await row('one').getByRole('button',{name:'Open billing',exact:true}).click();await page.locator('#editor [data-code="00127"]').click();await billingAva();
  assert.equal(await ava.getByLabel('Ava EMR number',{exact:true}).inputValue(),'7654321');
  await ava.getByLabel('Ava EMR number',{exact:true}).fill('7654322');await ava.getByRole('button',{name:'Save Ava number'}).click();await ava.waitFor({state:'hidden'});
  assert.equal((await read()).patients[0].ava,'7654322');assert.equal(await readFile(billingPath,'utf8'),ledger);assert.equal(await page.locator('#editor [data-code="00127"].on').count(),1,'Pending billing remains in the editor');
  await returnToBilling();await billingCard().locator('[data-billing-patient-menu]').click();await billingCard().getByRole('button',{name:'Phone numbers',exact:true}).click();await page.getByRole('dialog',{name:'Phone numbers',exact:true}).getByRole('button',{name:'Edit number',exact:true}).click();
  for(const width of [1440,390]){await page.setViewportSize({width,height:940});const box=await contact.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width);await page.screenshot({path:'work/shared-controls-contact-'+width+'.png'});}
  await contact.getByRole('button',{name:'Cancel'}).click();await page.getByRole('button',{name:'Close phone numbers',exact:true}).click();await page.setViewportSize({width:1440,height:1000});
  // Failed save retains input and shows no false success.
  await billingAva();await ava.getByLabel('Ava EMR number',{exact:true}).fill('7654323');
  await page.route('**/api/roster/document',route=>route.request().method()==='PUT'?route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Synthetic save unavailable'})}):route.continue());
  await ava.getByRole('button',{name:'Save Ava number'}).click();await ava.getByRole('alert').filter({hasText:'Synthetic save unavailable'}).waitFor();assert.equal(await ava.getByLabel('Ava EMR number',{exact:true}).inputValue(),'7654323');assert.equal((await read()).patients[0].ava,'7654322');
  await page.unroute('**/api/roster/document');await ava.getByRole('button',{name:'Save Ava number'}).click();await ava.waitFor({state:'hidden'});assert.equal((await read()).patients[0].ava,'7654323');
  await returnToBilling();
  // A concurrent change to the same field must stop this save.
  for(const width of [1440,390]){await page.setViewportSize({width,height:940});const toggle=billingCard().locator('[data-billing-patient-menu]');await toggle.focus();await toggle.press('Enter');const menu=billingCard().locator('.patient-actions-menu');await menu.waitFor({state:'visible'});await menu.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));const box=await menu.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width&&box.y>=0&&box.y+box.height<=940);await page.screenshot({path:'work/ava-menu-'+width+'.png'});await page.keyboard.press('Escape');assert.equal(await menu.isVisible(),false);}
  await page.setViewportSize({width:1440,height:1000});await billingAva();const remote=await read();remote.patients[0].ava='7654399';await writeFile(rosterPath,JSON.stringify(remote));
  await ava.getByLabel('Ava EMR number',{exact:true}).fill('7654324');await ava.getByRole('button',{name:'Save Ava number'}).click();await ava.getByRole('alert').filter({hasText:'changed elsewhere'}).waitFor();assert.equal((await read()).patients[0].ava,'7654399');
  assert.equal(await readFile(billingPath,'utf8'),ledger);assert.deepEqual(errors,[]);
  console.log('PASS shared patient controls: both TRIM rosters, Billing, extensions, duplicate/stale Ava, failures, targeted saves, pending work, mobile.');
}catch(error){console.error(errors);await page.screenshot({path:'work/shared-controls-failure.png'});throw error;}
finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));assert.equal(path.dirname(path.resolve(dir)),path.resolve(os.tmpdir()));await rm(dir,{recursive:true,force:true});}
