// Synthetic contacts only. Inspect tel targets; never launch an external dialer.
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm,mkdir} from 'node:fs/promises';
import os from 'node:os';import path from 'node:path';import {chromium} from 'playwright';
import {createServer} from './server-fixture.mjs';import {blankLedger} from '../public/core.mjs';
const dir=await mkdtemp(path.join(os.tmpdir(),'trim-phone-review-')),rosterPath=path.join(dir,'roster.json'),billingPath=path.join(dir,'billing.json');
const contacts=[{name:'Jamie Example',relationship:'Daughter',phone:'604-555-0101',primary:true},{name:'Sam Example',relationship:'Son',phone:'604-555-0102',extension:'42'}];
const patient={id:'one',name:'Example, Alex',phn:'0000000001',unit:'test',room:'1',ava:'123456',familyContacts:contacts};
const roster={patients:[patient],otherPatients:[{...patient,id:'empty',name:'Example, Empty',phn:'0000000002',ava:'123457',familyContacts:[]}],removedPatients:[],units:[{id:'test',name:'TEST'}],billingDates:[]},ledger=blankLedger('phone-review');
await Promise.all([writeFile(rosterPath,JSON.stringify(roster)),writeFile(billingPath,JSON.stringify(ledger)),mkdir('work',{recursive:true})]);
const server=createServer({rosterPath,billingPath,notesPath:path.join(dir,'notes'),lockPath:path.join(dir,'lock')});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:1440,height:1000},permissions:['clipboard-read','clipboard-write']});page.setDefaultTimeout(10000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('https://**/*',r=>r.abort());
if(process.env.TRIM_ASSET_BASE)await page.route('**/*',async route=>{const u=new URL(route.request().url());if(u.hostname==='127.0.0.1'&&!u.pathname.startsWith('/api/')&&(u.pathname==='/'||/\.(mjs|css|html)$/.test(u.pathname))){const response=await fetch(process.env.TRIM_ASSET_BASE+(u.pathname==='/'?'index.html':u.pathname.slice(1))+u.search);assert.ok(response.ok);await route.fulfill({status:200,contentType:response.headers.get('content-type'),body:await response.text()});}else await route.fallback();});
const root=page.locator('#patients-workspace'),row=id=>root.locator('[data-roster-patient="'+id+'"]'),panel=page.getByRole('dialog',{name:'Phone numbers',exact:true}),editor=page.getByRole('dialog',{name:'Family contact',exact:true});
const read=async()=>JSON.parse(await readFile(rosterPath,'utf8'));
async function open(id='one'){await row(id).locator('.patient-actions-toggle').click();await row(id).getByRole('button',{name:'Phone numbers',exact:true}).click();await panel.waitFor();}
async function close(){await panel.getByRole('button',{name:'Close phone numbers'}).click();await panel.waitFor({state:'hidden'});}
try{
 await page.goto('http://127.0.0.1:'+server.address().port+'/?section=billing');await page.locator('.patient').first().waitFor();await page.locator('[data-section=patients]').click();
 const family=row('one').locator('.family-contacts');assert.equal(await family.innerText(),'');assert.equal(await family.getByRole('link').getAttribute('href'),'tel:6045550101');
 await family.getByRole('link').hover();await root.locator('.roster-tip:popover-open').filter({hasText:'Jamie Example'}).waitFor();assert.match(await root.locator('.roster-tip:popover-open').innerText(),/604-555-0101/);
 const copyNumber=family.getByRole('button',{name:/Copy number/});
 await copyNumber.hover();
 await root.locator('.roster-tip:popover-open').filter({hasText:'Copy number'}).waitFor();
 assert.deepEqual(await page.locator('.roster-tip:popover-open').allTextContents(),[await copyNumber.getAttribute('aria-label')]);
 assert.equal(await copyNumber.getAttribute('title'),null);
 await copyNumber.click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'604-555-0101');assert.equal(await panel.isVisible(),false);
 await row('one').locator('.patient-actions-toggle').click();const menu=row('one').locator('.patient-actions-menu');assert.ok((await menu.boundingBox()).width<230);assert.equal(await menu.locator('.workos-contact-option').count(),0);
 for(const b of await menu.getByRole('button').all()){await b.focus();await root.locator('.roster-tip:popover-open').waitFor();assert.ok((await root.locator('.roster-tip:popover-open').innerText()).trim());}
 await page.screenshot({path:'work/phone-compact-menu.png'});await menu.getByRole('button',{name:'Phone numbers',exact:true}).click();
 assert.equal(await menu.isVisible(),false);assert.deepEqual(await panel.locator('a').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href'))),['tel:6045550101','tel:6045550102']);
 await panel.getByRole('button',{name:/Copy number for Sam/}).click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'604-555-0102 ext. 42');assert.equal(await panel.isVisible(),true);
 for(const b of await panel.locator('button,a').all()){assert.ok(await b.getAttribute('aria-label')||await b.innerText());if(await b.getAttribute('data-roster-tip')){await b.focus();await page.locator('body > .roster-tip:popover-open').waitFor();assert.ok((await page.locator('body > .roster-tip:popover-open').innerText()).trim());}}
 for(const width of [1440,820,390]){await page.setViewportSize({width,height:1000});const box=await panel.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width);assert.equal(await panel.evaluate(el=>el.scrollWidth>el.clientWidth),false);await page.screenshot({path:'work/phone-panel-'+width+'.png'});}
 await page.setViewportSize({width:1440,height:1000});
 // Cancel retains the open list and never saves.
 await panel.getByRole('button',{name:'Edit number',exact:true}).first().click();await editor.getByLabel('Phone number',{exact:true}).fill('604-555-0199');await editor.getByRole('button',{name:'Cancel'}).click();assert.equal(await panel.isVisible(),true);assert.equal((await read()).patients[0].familyContacts[0].phone,'604-555-0101');
 // Failed save retains inputs; retry succeeds and updates the still-open panel.
 await panel.getByRole('button',{name:'Edit number',exact:true}).first().click();await editor.getByLabel('Phone number',{exact:true}).fill('604-555-0199');
 await page.route('**/api/roster/document',r=>r.request().method()==='PUT'?r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Synthetic phone save unavailable'})}):r.continue());
 await editor.getByRole('button',{name:'Save contact'}).click();await editor.getByRole('alert').filter({hasText:'Synthetic phone save unavailable'}).waitFor();assert.equal(await editor.getByLabel('Phone number',{exact:true}).inputValue(),'604-555-0199');assert.equal((await read()).patients[0].familyContacts[0].phone,'604-555-0101');
 await page.unroute('**/api/roster/document');await editor.getByRole('button',{name:'Save contact'}).click();await editor.waitFor({state:'hidden'});assert.equal(await panel.isVisible(),true);assert.equal(await panel.locator('a').first().getAttribute('href'),'tel:6045550199');
 // Repeated additions in one panel use the verified saved baseline.
 for(const [name,number] of [['Taylor Example','604-555-0103'],['Casey Example','604-555-0104']]){await panel.getByRole('button',{name:'Add number'}).click();await editor.getByLabel('Contact name').fill(name);await editor.getByLabel('Phone number',{exact:true}).fill(number);await editor.getByRole('button',{name:'Save contact'}).click();await editor.waitFor({state:'hidden'});}
 assert.equal((await read()).patients[0].familyContacts.length,4);assert.equal(await panel.locator('.workos-contact-option').count(),4);await close();await family.getByRole('link').filter({has:page.locator('svg')}).waitFor();assert.equal(await family.getByRole('link').getAttribute('href'),'tel:6045550199');
 await open('empty');await panel.getByText('No phone numbers saved.',{exact:true}).waitFor();await panel.getByRole('button',{name:'Add number'}).click();await editor.getByRole('button',{name:'Cancel'}).click();await close();assert.deepEqual((await read()).otherPatients[0].familyContacts,[]);
 // A concurrent saved contact change is rejected without overwriting it.
 await open();await panel.getByRole('button',{name:'Edit number',exact:true}).first().click();const remote=await read();remote.patients[0].familyContacts[0].phone='604-555-0188';await writeFile(rosterPath,JSON.stringify(remote));await editor.getByLabel('Phone number',{exact:true}).fill('604-555-0177');await editor.getByRole('button',{name:'Save contact'}).click();await editor.getByRole('alert').filter({hasText:/changed elsewhere/}).waitFor();assert.equal((await read()).patients[0].familyContacts[0].phone,'604-555-0188');assert.equal(await editor.getByLabel('Phone number',{exact:true}).inputValue(),'604-555-0177');
 assert.deepEqual(JSON.parse(await readFile(billingPath,'utf8')),ledger);assert.deepEqual(errors,[]);console.log('PASS phone icon/copy, all hover and focus labels, compact menu, panel at three widths, extension copy, empty/cancel, failed save/retry, repeated additions and concurrent contact guard.');
}catch(error){console.error(errors);await page.screenshot({path:'work/phone-panel-failure.png'});throw error;}
finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));assert.equal(path.dirname(path.resolve(dir)),path.resolve(os.tmpdir()));await rm(dir,{recursive:true,force:true});}
