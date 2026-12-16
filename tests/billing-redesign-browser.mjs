// Synthetic records only. Optional hosted static assets, with all data kept local.
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import os from 'node:os';import path from 'node:path';import {chromium} from 'playwright';
import {createServer} from './server-fixture.mjs';
import {blankLedger,upsertEntry} from '../public/core.mjs';
const dir=await mkdtemp(path.join(os.tmpdir(),'billing-redesign-')),file=n=>path.join(dir,n);
const patient={id:'one',name:'Example, Morgan',phn:'0000000001',ava:'123456',unit:'north',room:'214',codes:'401',dateOfBirth:'1944-04-01',mostStatus:'DNACPR M2',familyContacts:[{name:'Alex Example',relationship:'Daughter',phone:'604-555-0101',primary:true}]};
const second={...patient,id:'two',name:'Example, Avery',phn:'0000000002',ava:'123457',room:'216',familyContacts:[]};
const other={...patient,id:'other',name:'Example-With-A-Long-Surname, Alexandria',phn:'0000000003',ava:'123458',room:'218',dateOfBirth:'',familyContacts:[{name:'Example, Sam',phone:'604-555-0102'},{name:'Example, Taylor',phone:'604-555-0103'}]};
const roster={patients:[patient,second],otherPatients:[other],units:[{id:'north',name:'EXAMPLE NORTH'}],removedPatients:[],billingDates:[]};
let ledger=blankLedger('billing-redesign');ledger.baselines['phn:'+patient.phn]={date:'2026-11-17'};ledger.baselines['phn:'+second.phn]={date:'2026-11-23'};
ledger=upsertEntry(ledger,{...patient,key:'phn:'+patient.phn,panel:true},'2026-12-01',[{code:'00114',units:1,diagnosis:'401',reason:'Synthetic review'}]);
const fixtures={'roster.json':roster,'billing.json':ledger,'maid-roster.json':{schemaVersion:1,patients:[]},'oat-fh-roster.json':{schemaVersion:1,clinic:'oat-fh',patients:[]},'oat-purple-roster.json':{schemaVersion:1,clinic:'oat-purple',patients:[]}};
await Promise.all(Object.entries(fixtures).map(([name,value])=>writeFile(file(name),JSON.stringify(value))));await mkdir('work',{recursive:true});
const server=createServer({rosterPath:file('roster.json'),billingPath:file('billing.json'),notesPath:file('notes'),lockPath:file('lock')});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({headless:true,channel:'chrome'}),page=await browser.newPage({viewport:{width:1440,height:1050}}),errors=[];
page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));await page.clock.setFixedTime(new Date('2026-12-01T20:00:00Z'));await page.route('https://**/*',r=>r.abort());
await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.copiedPhone=value;}}}));
const card=key=>page.locator('.patient-row').filter({has:page.locator('[data-patient="'+key+'"]')}),first=card('phn:'+patient.phn),next=card('phn:'+second.phn),rosterRoot=page.locator('#patients-workspace');
const alignedEditor=async()=>{
 const positions=await page.evaluate(()=>{
  const rect=selector=>document.querySelector(selector)?.getBoundingClientRect();
  const list=document.querySelector('#roster'),search=rect('#search'),editor=rect('#editor'),head=rect('.editor-head');
  const codes=rect('#editor .codes-grid'),first=rect('#roster .patient-row');
  return {top:editor.top-search.top,divider:head?head.bottom-search.bottom:null,
   buttons:document.querySelector('#billing').dataset.mode==='concern'&&first&&codes?codes.top-first.top-list.scrollTop:null};
 });
 for(const [key,delta] of Object.entries(positions)){
  if(delta!==null)assert.ok(Math.abs(delta)<1,key+' alignment off by '+delta+'px');
 }
};
const openMenu=async row=>{await row.locator('[data-billing-patient-menu]').click();await row.locator('.patient-actions-menu:popover-open').waitFor();};
try{
 if(process.env.TRIM_ASSET_BASE)await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.hostname!=='127.0.0.1'||url.pathname.startsWith('/api/')||!(url.pathname==='/'||/\.(mjs|css|html)$/.test(url.pathname)))return route.fallback();
  const asset=await fetch(new URL(url.pathname.slice(1)+url.search,process.env.TRIM_ASSET_BASE));
  assert.ok(asset.ok,url.pathname);
  await route.fulfill({contentType:asset.headers.get('content-type'),body:await asset.text()});
 });
 await page.goto('http://127.0.0.1:'+server.address().port+'/?section=billing');await first.waitFor();
 assert.equal(await page.locator('.app-sections [data-section=notes]').count(),0);assert.equal(await page.locator('.app-utility [data-section=notes]').innerText(),'TRIM Notes');
 assert.equal(await first.locator('.last-billing').innerText(),'Nov 17, 2026');assert.equal(await first.locator('.next-billing').innerText(),'Dec 15, 2026');assert.equal(await first.locator('.billed-today').innerText(),'114');assert.equal(await next.locator('.billed-today').count(),0);
 assert.equal(await first.locator('a[href="tel:6045550101"]').count(),1);
 await first.locator('[data-patient]').click();
 assert.equal(await page.locator('.editor-patient h2').innerText(),patient.name);
 assert.match(await page.locator('.editor-patient .room').innerText(),/214/);
 assert.match(await page.locator('#editor .editor-date').innerText(),/Dec 1, 2026/);
 for(const width of [900,1280,1800]){
  await page.setViewportSize({width,height:940});await alignedEditor();
  const search=await page.locator('#search').boundingBox(),title=await page.locator('.editor-patient h2').boundingBox();
  assert.ok(Math.abs(search.y+search.height/2-title.y-title.height/2)<1,'Search and name share a centre line');
  assert.equal(await page.locator('#editor').evaluate(el=>el.scrollWidth>el.clientWidth),false);
 }
 const more=page.locator('.other-codes summary');
 await more.press('Enter');assert.ok(await page.locator('#other-code').isVisible());
 await more.press('Enter');assert.ok(await page.locator('#other-code').isHidden());await alignedEditor();
 assert.equal(await page.locator('#editor .patient-document-actions,#editor .billing-history,#editor .hospital-menu,#editor .workos-identity-actions').count(),0);
 for(const width of [1440,1024]){
  await page.setViewportSize({width,height:1050});await alignedEditor();
  const row=await first.boundingBox(),due=await first.locator('.next-billing').boundingBox(),prior=await first.locator('.last-billing').boundingBox(),name=await first.locator('.billing-card-name').boundingBox(),tools=await first.locator('.billing-patient-tools').boundingBox();
  assert.ok(Math.abs(due.y-prior.y)<4);assert.ok(row.x+row.width-due.x-due.width<20);
  assert.ok(row.height<=(width===1440?130:180),JSON.stringify({width,row}));
  if(width===1440)assert.ok(tools.x>=name.x+name.width-1&&tools.y<name.y+name.height,'Patient tools share the name row');
  else assert.ok(tools.y>=name.y+name.height,'Narrow cards wrap tools below the name');
  const phone=first.locator('.billing-card-phone a[href^="tel:"]'),copy=first.locator('.billing-card-phone [data-copy-value]'),history=first.locator('[data-card-history]');
  const phoneBefore=await phone.boundingBox(),historyBox=await history.boundingBox();
  assert.ok(phoneBefore.y>=historyBox.y+historyBox.height&&Math.abs(phoneBefore.x+phoneBefore.width/2-historyBox.x-historyBox.width/2)<1,'Phone sits directly below History');
  await page.locator('#search').hover();
  assert.equal(await copy.evaluate(el=>getComputedStyle(el).opacity),'0');
  await phone.hover();
  await page.waitForFunction(el=>getComputedStyle(el).opacity==='1',await copy.elementHandle());
  assert.deepEqual(await phone.boundingBox(),phoneBefore,'Hover reveals Copy without moving the phone');
  await history.focus();await page.keyboard.press('Tab');
  assert.equal(await first.locator('[data-billing-patient-menu]').evaluate(el=>el===document.activeElement),true);
  await page.keyboard.press('Tab');assert.equal(await phone.evaluate(el=>el===document.activeElement),true);
  await page.keyboard.press('Tab');assert.equal(await copy.evaluate(el=>el===document.activeElement),true);
  await next.locator('[data-patient]').click();await phone.hover();await copy.click();
  assert.equal(await page.evaluate(()=>window.copiedPhone),patient.familyContacts[0].phone);
  assert.equal(await next.locator('[data-patient]').getAttribute('aria-pressed'),'true','Phone copy must not change the selected patient');
  await first.locator('[data-patient]').click();
  const longCard=card('phn:'+other.phn);
  assert.match(await longCard.innerText(),/Age —/);assert.match(await longCard.innerText(),/Choose primary in/);
  assert.equal(await longCard.locator('a[href^="tel:"]').count(),0,'Ambiguous family numbers must not guess a primary');
  for(const item of await longCard.locator('.billing-card-name,.billing-patient-tools,.billing-card-details,.billing-card-meta').all()){
   const bounds=await item.boundingBox(),parent=await longCard.boundingBox();assert.ok(bounds.x>=parent.x&&bounds.x+bounds.width<=parent.x+parent.width,JSON.stringify({width,bounds,parent}));
  }
  const longName=await longCard.locator('.identity-name').boundingBox(),longTools=await longCard.locator('.billing-patient-tools').boundingBox();
  assert.ok(longName.x+longName.width<=longTools.x||longName.y+longName.height<=longTools.y,'Long chart links cannot overlap patient tools');
  const nav=page.locator('.sidebar nav'),before=await nav.boundingBox(),serviceDate=await page.locator('#service-date').inputValue();
  assert.ok(await nav.evaluate(el=>el===el.parentElement.firstElementChild),'Navigation precedes calendar in keyboard order');
  for(const tab of ['history','review','reports','routine','billing']){
   await page.locator('.sidebar [data-tab='+tab+']').click();
   assert.equal(await page.locator('.sidebar [data-tab='+tab+']').evaluate(el=>document.activeElement===el),true,'Section navigation retains keyboard focus');
   const after=await nav.boundingBox();
   assert.ok(Math.abs(before.x-after.x)<1&&Math.abs(before.y-after.y)<1,JSON.stringify({width,tab,before,after}));
   assert.equal(await page.locator('#service-date').inputValue(),serviceDate);
   if(['billing','routine'].includes(tab))await alignedEditor();
   if(tab==='history'){assert.equal(await page.locator('#calendar').isVisible(),false);await page.screenshot({path:'work/billing-history-stable-'+width+'.png'});}
  }
  await page.screenshot({path:'work/billing-redesign-'+width+'.png'});
 }
 await page.setViewportSize({width:1440,height:1050});
 // Search, a single match and empty results keep the two columns aligned.
 for(const query of [second.phn,'No matching synthetic patient','']){await page.locator('#search').fill(query);await alignedEditor();}
 // Scrolling the left list must not pull the editor away from its starting anchor.
 await page.setViewportSize({width:1440,height:640});await alignedEditor();
 const editorTop=(await page.locator('#editor').boundingBox()).y;
 await page.locator('#roster').evaluate(e=>{e.scrollTop=80;});assert.ok(await page.locator('#roster').evaluate(e=>e.scrollTop>0));await next.locator('[data-patient]').click();await alignedEditor();
 assert.ok(Math.abs((await page.locator('#editor').boundingBox()).y-editorTop)<1);
 await page.locator('#roster').evaluate(e=>{e.scrollTop=0;});await page.setViewportSize({width:1440,height:1050});await alignedEditor();
 await first.locator('[data-card-history]').click();await page.locator('#history-patient-summary h2').waitFor();assert.match(await page.locator('#history-patient-summary').innerText(),/Example, Morgan/);await page.locator('[data-tab=billing]').click();
 await next.locator('[data-patient]').click();await page.locator('#editor [data-code="00114"]').click();
 const presets=[['Acute stroke','436'],['Electrolyte abnormalities','276.1'],['Aspiration/pneumonia','485 507'],['Peripheral edema','782.3'],['Nausea and vomiting','787.0'],['Acute UTI','599']];
 for(const [reason,diagnosis] of presets){await page.locator('[data-reason-preset]').filter({hasText:reason}).click();assert.equal(await page.locator('#editor [data-field=reason]').first().inputValue(),reason);assert.equal(await page.locator('#editor [data-field=diagnosis]').first().inputValue(),diagnosis);}
 assert.equal(await next.locator('.billed-today').count(),0);assert.equal(await next.locator('.next-billing').innerText(),'Dec 7, 2026');
 // The same full menu and general editor; the billing draft survives navigation/cancel.
 await openMenu(first);assert.equal(await first.locator('.patient-actions-menu button').count(),8);await first.getByRole('button',{name:'Edit patient',exact:true}).click();await rosterRoot.locator('.roster-edit').waitFor();assert.equal(await rosterRoot.locator('#en-one').inputValue(),patient.name);await rosterRoot.locator('#er-one').fill('Unfinished room');await rosterRoot.locator('.roster-edit').getByRole('button',{name:'Cancel',exact:true}).click();await page.locator('[data-section=billing]').click();assert.equal(await page.locator('#editor [data-field=reason]').first().inputValue(),'Acute UTI');
 // Contact editor is shared; cancel and failed save preserve the billing draft.
 await openMenu(first);await first.getByRole('button',{name:'Phone numbers',exact:true}).click();const panel=page.getByRole('dialog',{name:'Phone numbers',exact:true});await panel.getByRole('button',{name:'Edit number',exact:true}).click();const contact=page.getByRole('dialog',{name:'Family contact',exact:true});await contact.getByLabel('Phone number',{exact:true}).fill('604-555-0199');await page.route('**/api/roster/document',r=>r.request().method()==='PUT'?r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Synthetic failure'})}):r.continue());await contact.getByRole('button',{name:'Save contact'}).click();await contact.getByRole('alert').filter({hasText:'Synthetic failure'}).waitFor();assert.equal(await contact.getByLabel('Phone number',{exact:true}).inputValue(),'604-555-0199');await contact.getByRole('button',{name:'Cancel'}).click();await panel.getByRole('button',{name:'Close phone numbers'}).click();await page.unroute('**/api/roster/document');assert.equal(await page.locator('#editor [data-field=reason]').first().inputValue(),'Acute UTI');
 // Other Patients use their existing owner editor, never a same-name record.
 const otherCard=card('phn:'+other.phn);await openMenu(otherCard);await otherCard.getByRole('button',{name:'Edit patient',exact:true}).click();await rosterRoot.locator('[data-location-edit=other]').waitFor();assert.equal(await rosterRoot.locator('#er-other').inputValue(),'218');await rosterRoot.locator('.roster-edit').getByRole('button',{name:'Cancel',exact:true}).click();await page.locator('[data-section=billing]').click();
 assert.deepEqual(JSON.parse(await readFile(file('roster.json'),'utf8')),roster);assert.deepEqual(JSON.parse(await readFile(file('billing.json'),'utf8')),ledger);
 await page.locator('#sync').click();await page.locator('#local-changes').filter({hasText:'Saved to folder'}).waitFor();await next.locator('.billed-today').waitFor();assert.match(await next.locator('.billed-today').innerText(),/114/);assert.equal(await next.locator('.next-billing').innerText(),'Dec 15, 2026');
 assert.deepEqual(errors,[]);console.log('PASS compact desktop/laptop cards, long names and ambiguous contacts, stable sidebar across all Billing sections, billing-only editor, saved indicators, presets, draft preservation, contact failure/cancel and owner identity.');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));if(!path.resolve(dir).startsWith(path.resolve(os.tmpdir())+path.sep))throw Error('Unexpected fixture path');await rm(dir,{recursive:true,force:true});}
