// Synthetic records only. Never navigate a real tel: URI or load production data.
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,mkdir,rm} from 'node:fs/promises';
import os from 'node:os';import path from 'node:path';import {chromium} from 'playwright';
import {createServer} from './server-fixture.mjs';import {blankLedger} from '../public/core.mjs';
const dir=await mkdtemp(path.join(os.tmpdir(),'workos-fixes-')),file=n=>path.join(dir,n);
const family=[{name:'Example, Primary',relationship:'Daughter',phone:'604-555-0100',primary:true,source:'Synthetic source'},{name:'Example, Second',relationship:'Son',phone:'604-555-0101'}];
const person={id:'one',name:'Example, Alex',phn:'0000000001',ava:'123456',room:'101',unit:'cedar',codes:'401',familyContacts:family};
const roster={patients:[person],otherPatients:[{...person,id:'two',name:'Example, Robin',phn:'0000000002',ava:'123457',familyContacts:[]}],removedPatients:[],units:[{id:'cedar',name:'CEDAR'}],billingDates:[]};
const maid={schemaVersion:1,patients:[{id:'maid',name:'Example, MAID',phn:'0000000010',ava:'123460',status:'active',contacts:family,forms:{'1632':{signedDate:'2026-01-01'}},custom:'preserve'}]};
const facilities={schemaVersion:1,sites:Object.fromEntries(['carrington','cedarbrook','the-cedars'].map((site,n)=>[site,{patients:[{name:'Example, '+site,ava:'22345'+n,phn:'000000002'+n,contacts:family,custom:'preserve'}]}]))};
const pv={schemaVersion:1,groups:{pleasantview_rc:{patients:[{name:'Example, RC',emrNumber:'323456',phn:'0000000030',contacts:family}]},pleasantview_al:{patients:[]}}};
const ledger=blankLedger('workos-fixes');ledger.baselines['phn:0000000001']={date:'2025-01-01'};
await Promise.all(Object.entries({'roster.json':roster,'billing.json':ledger,'maid-roster.json':maid,'il-rosters.json':facilities,'pleasantview-patients-data.json':pv}).map(([n,data])=>writeFile(file(n),JSON.stringify(data))));await mkdir('work',{recursive:true});
const server=createServer({rosterPath:file('roster.json'),billingPath:file('billing.json'),maidPath:file('maid-roster.json'),notesPath:file('notes'),lockPath:file('lock')});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(12000);await page.route('https://**/*',r=>r.abort());
const read=async n=>JSON.parse(await readFile(file(n),'utf8'));
const contact=page.locator('dialog.workos-field-dialog[open]').filter({has:page.locator('input[name=phone]')}),ava=page.getByRole('dialog',{name:'Ava EMR number',exact:true});
async function saveContact(name,number,{primary=false,type}={}){await contact.locator('[name=name]').fill(name);await contact.locator('[name=phone]').fill(number);if(type)await contact.locator('[name=type]').selectOption(type);if(primary)await contact.locator('[name=primary]').check();await contact.getByRole('button',{name:'Save contact'}).click();await contact.waitFor({state:'hidden'});await page.getByRole('button',{name:'Close phone numbers',exact:true}).click();}
try{
 await page.goto('http://127.0.0.1:'+server.address().port+'/?section=billing');await page.locator('.patient').first().waitFor();await page.locator('[data-section=patients]').click();
 const root=page.locator('#patients-workspace'),row=root.locator('[data-roster-patient=one]');
 assert.equal(await row.locator('.family-contacts a').count(),1);assert.equal(await row.locator('.family-contacts a').getAttribute('href'),'tel:6045550100');assert.equal(await row.locator('.family-contacts button').count(),1);
 for(const width of [1440,820,390]){
  await page.setViewportSize({width,height:1000});await row.locator('.patient-actions-toggle').click();const menu=row.locator('.patient-actions-menu');
  await row.locator('.patient-actions-toggle').click();assert.equal(await menu.isVisible(),false,'Second click closes the roster menu');
  await row.locator('.patient-actions-toggle').press('Enter');assert.equal(await menu.isVisible(),true);
  await row.locator('.patient-actions-toggle').press('Space');assert.equal(await menu.isVisible(),false);
  await row.locator('.patient-actions-toggle').click();
  assert.equal(await menu.locator('a[href^="tel:"]').count(),0);assert.equal(await menu.getByRole('button',{name:'Phone numbers',exact:true}).count(),1);
  const box=await menu.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width&&box.y>=0&&box.y+box.height<=1000);await page.screenshot({path:'work/phone-menu-'+width+'.png'});await menu.getByRole('button',{name:'Phone numbers',exact:true}).focus();await page.keyboard.press('Escape');assert.equal(await menu.isVisible(),false);
 }
 await page.setViewportSize({width:1440,height:1000});await row.locator('.patient-actions-toggle').click();await row.getByRole('button',{name:'Phone numbers',exact:true}).click();await page.getByRole('dialog',{name:'Phone numbers',exact:true}).getByRole('button',{name:'Add number',exact:true}).click();await saveContact('Example, Third','604-555-0102');assert.equal((await read('roster.json')).patients[0].familyContacts.length,3);
 await row.locator('.patient-actions-toggle').click();await row.getByRole('button',{name:'Phone numbers',exact:true}).click();await page.getByRole('dialog',{name:'Phone numbers',exact:true}).locator('[data-contact-index="2"][data-make-primary]').click();assert.equal(await contact.locator('[name=primary]').isChecked(),true);await contact.getByRole('button',{name:'Save contact'}).click();await contact.waitFor({state:'hidden'});await page.getByRole('button',{name:'Close phone numbers',exact:true}).click();assert.equal(await row.locator('.family-contacts a').getAttribute('href'),'tel:6045550102');assert.equal((await read('roster.json')).patients[0].familyContacts.filter(c=>c.primary).length,1);
 // Notes field save uses the roster owner while retaining typed clinical content.
 await page.locator('[data-section=notes]').click();await page.locator('[data-tab=rounds]').click();await page.locator('[data-detail]').first().click();await page.locator('#notes-input').waitFor();await page.locator('#notes-input').fill('Synthetic unfinished clinical input');
 await page.locator('.rounds-detail .workos-actions-toggle').click();await page.locator('.rounds-detail').getByRole('button',{name:'Phone numbers',exact:true}).click();const notePhones=page.getByRole('dialog',{name:'Phone numbers',exact:true});assert.equal(await notePhones.locator('a[href^="tel:"]').count(),3);await notePhones.getByRole('button',{name:'Edit number',exact:true}).first().click();await contact.getByRole('button',{name:'Cancel'}).click();await notePhones.getByRole('button',{name:'Close phone numbers'}).click();assert.equal(await page.locator('#notes-input').inputValue(),'Synthetic unfinished clinical input');
 await page.locator('.rounds-detail .workos-actions-toggle').click();await page.locator('.rounds-detail .ava-edit').click();await ava.locator('[name=ava]').fill('123459');await ava.getByRole('button',{name:'Save Ava number'}).click();await ava.waitFor({state:'hidden'});assert.equal(await page.locator('#notes-input').inputValue(),'Synthetic unfinished clinical input');assert.equal((await read('roster.json')).patients[0].ava,'123459');
 for(const width of [1440,820,390]){await page.setViewportSize({width,height:1000});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:'work/notes-fixed-'+width+'.png'});}
 await page.setViewportSize({width:1440,height:1000});
 // MAID has its own contacts and identity history; it cannot change TRIM.
 await page.locator('[data-section=maid]').click();const m=page.locator('#maid-workspace');await m.locator('tbody tr').waitFor();await m.getByRole('button',{name:'Actions for Example, Maid'}).click();await m.getByRole('button',{name:'Actions for Example, Maid'}).click();assert.equal(await m.locator('.clinic-phone-menu').isVisible(),false,'Second click closes MAID menu');await m.getByRole('button',{name:'Actions for Example, Maid'}).click();await m.getByRole('button',{name:'Phone numbers',exact:true}).click();await page.getByRole('dialog',{name:'Phone numbers',exact:true}).getByRole('button',{name:'Add number',exact:true}).click();await saveContact('Example, Care','604-555-0103',{type:'care'});
 assert.equal((await read('maid-roster.json')).patients[0].contacts.length,3);assert.deepEqual((await read('maid-roster.json')).patients[0].forms,maid.patients[0].forms);
 await m.getByRole('button',{name:'Actions for Example, Maid'}).click();assert.equal(await m.locator('.clinic-phone-menu a[href^="tel:"]').count(),0);await m.getByRole('button',{name:'Edit Ava EMR number',exact:true}).click();await ava.locator('[name=ava]').fill('123461');await ava.getByRole('button',{name:'Save Ava number'}).click();await ava.waitFor({state:'hidden'});assert.equal((await read('maid-roster.json')).patients[0].avaHistory[0].previous,'123460');
 // Every facility shares the same editor but writes only its own group/record.
 for(const [site,chart] of [['carrington','223450'],['cedarbrook','223451'],['the-cedars','223452'],['pleasantview','323456']]){
  await page.locator('[data-section="'+site+'"]').click();const f=page.locator('#il-workspace');await f.locator('tbody tr').waitFor();await f.locator('[data-patient-menu]').click();await f.getByRole('button',{name:'Phone numbers',exact:true}).click();await page.getByRole('dialog',{name:'Phone numbers',exact:true}).getByRole('button',{name:'Add number',exact:true}).click();await saveContact('Example, Facility','604-555-0199',{primary:true,type:'family'});
  await f.locator('tbody td:nth-child(5) a[href="tel:6045550199"]').waitFor();
  await f.locator('[data-patient-menu]').click();await f.getByRole('button',{name:/Edit Ava EMR number/}).click();await ava.locator('[name=ava]').fill(String(Number(chart)+100));await ava.getByRole('button',{name:'Save Ava number'}).click();await ava.waitFor({state:'hidden'});
  assert.match(await f.locator('tbody a[target=_blank]').first().getAttribute('href'),new RegExp(String(Number(chart)+100)+'$'));
 }
 assert.equal((await read('pleasantview-patients-data.json')).groups.pleasantview_rc.patients[0].emrNumber,'323556');assert.equal((await read('il-rosters.json')).sites.carrington.patients[0].custom,'preserve');
 assert.deepEqual(await read('billing.json'),ledger);assert.equal((await read('roster.json')).patients[0].familyContacts[0].source,'Synthetic source');assert.deepEqual(errors,[]);
 console.log('PASS primary and secondary dialing links, multiple numbers, primary selection, all field owners, Notes draft preservation, tablet/mobile containment and unchanged billing.');
}catch(error){console.error(errors);await page.screenshot({path:'work/workos-fixes-failure.png',fullPage:true});throw error;}
finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));assert.equal(path.dirname(path.resolve(dir)),path.resolve(os.tmpdir()));await rm(dir,{recursive:true,force:true});}
