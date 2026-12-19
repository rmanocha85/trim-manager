// Isolated roster and ledger. Even the hosted variant serves patient data from the temporary fixture.
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {chromium} from 'playwright';
import {createServer} from './server-fixture.mjs';
import {blankLedger,normalizeRoster,planNewPatients} from '../public/core.mjs';

const dir=await mkdtemp(path.join(os.tmpdir(),'trim-flag-previews-'));
const rosterPath=path.join(dir,'roster.json'),billingPath=path.join(dir,'billing.json');
const person=(id,n,extra={})=>({id,phn:String(n).padStart(10,'0'),name:'Example, '+id,unit:'cedar',room:String(100+n),codes:'401',...extra});
const prior={id:'prior',admittedDate:'2026-10-03',returnedDate:'2026-10-05'};
const roster={
 patients:[
  person('Alex',1,{hospitalStays:[prior]}),
  person('Blair',2,{palliativeFlag:true,pFlag:true,hospitalStays:[{id:'open',admittedDate:'2026-12-10',returnedDate:null}],
   activeIssue:{status:'active',description:'Synthetic follow-up',openedAt:'2026-12-10T17:00:00Z',updatedAt:'2026-12-10T17:00:00Z',resolvedAt:null,history:[]}}),
 ],
 otherPatients:[person('Casey',3,{doctor:'Dr. Adam Siemens'})],
 units:[{id:'cedar',name:'CEDAR'}],removedPatients:[],billingDates:[]
};
const billing=planNewPatients(blankLedger('flag-previews-synthetic'),normalizeRoster(roster));
await Promise.all([mkdir('work',{recursive:true}),writeFile(rosterPath,JSON.stringify(roster)),writeFile(billingPath,JSON.stringify(billing))]);
const server=createServer({rosterPath,billingPath,notesPath:path.join(dir,'notes'),lockPath:path.join(dir,'lock')});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:940},timezoneId:'America/Vancouver'});
const errors=[];
page.setDefaultTimeout(12000);
page.on('pageerror',e=>errors.push(e.message));
page.on('dialog',async d=>{if(d.type()!=='beforeunload')errors.push(d.message());await d.dismiss();});
await page.clock.setFixedTime(new Date('2026-12-13T20:00:00Z'));
await page.route('https://**/*',r=>r.abort());
if(process.env.TRIM_ASSET_BASE)await page.route('**/*',async route=>{
 const url=new URL(route.request().url());
 if(url.hostname!=='127.0.0.1'||url.pathname.startsWith('/api/')||!/^\/(?:[\w.-]+\.(?:html|mjs|css))?$/.test(url.pathname))return route.fallback();
 const response=await fetch(process.env.TRIM_ASSET_BASE+(url.pathname.slice(1)||'index.html')+url.search);
 assert.ok(response.ok);
 await route.fulfill({contentType:response.headers.get('content-type'),body:await response.text()});
});
const root=page.locator('#patients-workspace');
const row=id=>root.locator('[data-roster-patient="'+id+'"]').first();
const preview=(id,kind)=>row(id).locator('[data-flag-preview="'+kind+'"]');
const heart=id=>row(id).locator('.roster-heart');
const opacity=el=>el.evaluate(e=>Number(getComputedStyle(e).opacity));
const read=async()=>JSON.parse(await readFile(rosterPath,'utf8'));
const ready=()=>root.locator('#ss').filter({hasText:/Saved locally|Saved in Drive/}).waitFor({state:'attached'});
const tab=label=>root.getByRole('button',{name:label,exact:true}).click();
const sync=()=>page.locator('#sync:not([disabled])').click();
const flags=[
 ['palliativeFlag','.flag-palliative',2],
 ['pFlag','.flag-psych',2],
 ['issue','.active-issue-badge',5],
 ['hospital','.in-hospital',6]
];
const centerX=async locator=>{const box=await locator.boundingBox();return box.x+box.width/2;};
async function expectPreview(id,kind){
 const shown=await root.locator('[data-flag-preview]').evaluateAll(buttons=>buttons
  .filter(b=>b.getClientRects().length&&Number(getComputedStyle(b).opacity)>0)
  .map(b=>[b.closest('[data-roster-patient]').dataset.rosterPatient,b.dataset.flagPreview]));
 assert.deepEqual(shown,kind?[[id,kind]]:[],'Only the targeted flag should be visible');
 if(kind)assert.ok(await opacity(preview(id,kind))<1,'The preview is lighter than an active flag');
}
try{
 await page.goto('http://127.0.0.1:'+server.address().port+'/');
 await row('Casey').waitFor();
 await ready();
 assert.equal(await root.locator('.name-flag').count(),0);
 assert.equal(await root.locator('[data-roster-patient=Blair] [data-flag-preview]:not([data-quick-note])').count(),0);
 assert.equal(await opacity(preview('Blair','quickNote')),0);
 for(const width of [1440,1024]){
  await page.setViewportSize({width,height:940});
  await page.mouse.move(0,0);
  const before=await row('Alex').boundingBox();
  for(const [kind] of flags)assert.equal(await opacity(preview('Alex',kind)),0);
  await row('Alex').locator('.prm').hover();
  await expectPreview();
  const psych=preview('Alex','pFlag');
  assert.equal(await psych.locator('.patient-flag').evaluate(e=>getComputedStyle(e,'::before').content),'"Ψ"');
  assert.equal(await row('Alex').locator('.roster-tasks').innerText(),'','A preview must not add a psychiatric flag to the row text');
  for(const [kind,active,cell] of flags){
   const shortcut=preview('Alex',kind),badge=row('Blair').locator(active);
   assert.equal(await shortcut.evaluate(e=>e.closest('td').cellIndex),cell);
   assert.ok(Math.abs(await centerX(shortcut)-await centerX(badge))<1,kind+' aligns with the active icon');
   await shortcut.hover();
   await expectPreview('Alex',kind);
   assert.equal(await opacity(badge),1);
   assert.equal(await opacity(preview('Casey',kind)),0);
   assert.match(await shortcut.getAttribute('aria-label'),/Example, Alex/);
  }
  await row('Alex').locator('.identity-name').hover();
  await expectPreview();
  assert.deepEqual(await row('Alex').boundingBox(),before);
  await preview('Alex','palliativeFlag').hover();
  await expectPreview('Alex','palliativeFlag');
  await page.screenshot({path:'work/flag-previews-'+width+'.png',fullPage:true});
 }
 // Both rows show the same heart state before and after the ADP step.
 assert.equal(await root.getByRole('button',{name:'Set ADP flag for Example, Blair'}).count(),2);
 await heart('Blair').hover();
 await root.locator('.roster-tip:popover-open').filter({hasText:'Set ADP flag'}).waitFor();
 await expectPreview();
 await page.screenshot({path:'work/clear-palliative.png',fullPage:true});
 await heart('Blair').click();
 assert.equal(await root.getByRole('button',{name:'Clear palliative flag and ADP for Example, Blair'}).count(),2);
 await heart('Blair').click();
 await preview('Blair','palliativeFlag').waitFor({state:'attached'});
 assert.equal(await root.locator('[data-roster-patient=Blair]').count(),1);
 assert.equal(await root.locator('.palliative-section').count(),0);
 assert.equal(await row('Blair').locator('.flag-psych').count(),1);
 assert.equal(await row('Blair').locator('.active-issue-badge').count(),1);
 assert.deepEqual(await read(),roster);
 await page.setViewportSize({width:1440,height:940});
 await tab('Other Patients');
 await page.mouse.move(0,0);
 for(const [kind] of flags){
  const flag=preview('Casey',kind);
  await flag.focus();
  await expectPreview('Casey',kind);
  const tip=await flag.getAttribute('data-roster-tip');
  await root.locator('.roster-tip:popover-open').filter({hasText:tip}).waitFor();
 }
 // Switching input methods must not leave the previous preview visible.
 await preview('Casey','palliativeFlag').hover();
 await expectPreview('Casey','palliativeFlag');
 await row('Casey').locator('.prm').hover();
 await expectPreview();
 await preview('Casey','hospital').hover();
 await preview('Casey','palliativeFlag').focus();
 await page.keyboard.press('Tab');
 await expectPreview('Casey','pFlag');
 const issue=root.locator('#active-issue-dialog'),hospital=root.locator('#roster-hospital-dialog');
 await preview('Casey','issue').press('Enter');
 await issue.waitFor();
 assert.equal(await opacity(preview('Casey','issue')),1);
 await issue.locator('[data-close-issue]').click();
 await ready();
 await preview('Casey','hospital').click();
 await hospital.waitFor();
 assert.equal(await opacity(preview('Casey','hospital')),1);
 await hospital.locator('#hospital-close').click();
 await row('Casey').locator('.prm').hover();
 await expectPreview();
 assert.deepEqual(await read(),roster);
 await preview('Casey','pFlag').press('Space');
 await row('Casey').locator('.flag-psych').waitFor();
 await preview('Casey','palliativeFlag').click();
 await heart('Casey').waitFor();
 await root.locator('#add-patient > summary').click();
 await root.locator('#in-name').fill('Unfinished');
 assert.equal(await heart('Casey').isDisabled(),true);
 await root.locator('#in-name').fill('');
 await root.locator('#add-patient > summary').click();
 await heart('Casey').press('Space');
 await heart('Casey').press('Space');
 await preview('Casey','palliativeFlag').waitFor({state:'attached'});
 await preview('Casey','palliativeFlag').hover();
 await expectPreview('Casey','palliativeFlag');
 assert.equal(await opacity(row('Casey').locator('.flag-psych')),1);
 await preview('Casey','issue').click();
 await issue.locator('textarea').fill('Synthetic review');
 await issue.locator('[type=submit]').click();
 await row('Casey').locator('.active-issue-badge').waitFor();
 await tab('My Patients');
 await preview('Alex','palliativeFlag').hover();
 await expectPreview('Alex','palliativeFlag');
 await preview('Alex','palliativeFlag').click();
 await heart('Alex').press('Enter');
 await heart('Alex').press('Enter');
 await preview('Alex','palliativeFlag').click();
 await heart('Alex').waitFor();
 await preview('Alex','hospital').press('Enter');
 assert.equal(await hospital.locator('#hospital-admitted').inputValue(),'2026-12-13');
 assert.equal(await hospital.locator('#hospital-returned').inputValue(),'');
 await hospital.locator('[type=submit]').click();
 await row('Alex').locator('.in-hospital').waitFor();
 assert.deepEqual(await read(),roster,'Shortcuts only stage changes');
 await page.route('**/api/roster/document',route=>route.request().method()==='PUT'
  ?route.fulfill({status:503,json:{error:'Synthetic save unavailable'}}):route.fallback());
 await sync();
 await page.locator('#local-changes').filter({hasText:'Save failed'}).waitFor();
 assert.deepEqual(await read(),roster);
 assert.equal(await row('Blair').locator('.flag-palliative').count(),0);
 await page.unroute('**/api/roster/document');
 const remote=structuredClone(roster);
 remote.otherPatients[0].room='203';
 await writeFile(rosterPath,JSON.stringify(remote));
 await sync();
 await page.locator('#local-changes').filter({hasText:'Saved to folder'}).waitFor();
 await page.reload();
 await row('Alex').waitFor();
 await tab('All');
 const saved=await read();
 assert.equal(saved.patients[0].palliativeFlag,true);
 assert.equal(saved.patients[0].hospitalStays.length,2);
 assert.deepEqual(saved.patients[0].hospitalStays[0],prior);
 assert.deepEqual(saved.patients[1],{...roster.patients[1],palliativeFlag:false});
 assert.equal(await preview('Blair','palliativeFlag').count(),1);
 assert.ok(!saved.otherPatients[0].palliativeFlag);
 assert.equal(saved.otherPatients[0].room,'203');
 assert.equal(saved.otherPatients[0].pFlag,true);
 assert.equal(saved.otherPatients[0].activeIssue.description,'Synthetic review');
 for(const [kind,active] of flags){
  const id=kind==='pFlag'||kind==='issue'?'Casey':'Alex';
  assert.equal(await preview(id,kind).count(),0);
  assert.equal(await opacity(row(id).locator(active)),1);
 }
 await root.getByRole('button',{name:/Past Lists/}).click();
 await root.locator('#snapshot-list button').first().click();
 await root.locator('#history-banner').waitFor();
 assert.equal(await row('Blair').locator('.flag-palliative').count(),1);
 assert.equal(await heart('Blair').count(),0);
 assert.deepEqual(JSON.parse(await readFile(billingPath,'utf8')),billing);
 assert.deepEqual(errors,[]);
 console.log('PASS flag previews, palliative and ADP heart cycle, placement, colours, keyboard, cancellation, expired stays, local staging, retry, concurrent edits, reload, read-only history and unchanged billing.');
}catch(error){
 await page.screenshot({path:'work/flag-previews-failure.png',fullPage:true});
 throw error;
}finally{
 await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
 assert.equal(path.dirname(path.resolve(dir)),path.resolve(os.tmpdir()));
 await rm(dir,{recursive:true,force:true});
}
