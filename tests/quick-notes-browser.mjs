// The hosted variant substitutes public static files only. The roster and ledger stay temporary.
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {chromium} from 'playwright';
import {createServer} from './server-fixture.mjs';
import {blankLedger,planNewPatients,normalizeRoster} from '../public/core.mjs';
import {LocalNotesStore} from '../notes-local.mjs';
import {contextRecord,snapshotPatient} from '../public/notes-core.mjs';

const dir=await mkdtemp(path.join(os.tmpdir(),'trim-quick-notes-'));
const rosterPath=path.join(dir,'roster.json'),billingPath=path.join(dir,'billing.json');
const person=(id,n,extra={})=>({id,name:'Example, '+id,phn:String(n).padStart(10,'0'),unit:'cedar',room:String(100+n),codes:'401',...extra});
const stamp='2026-12-10T12:00:00.000Z';
const issue={status:'active',description:'Synthetic issue',openedAt:stamp,updatedAt:stamp,resolvedAt:null,history:[],reallyUrgent:true};
const roster={
 patients:[
  person('Avery',1,{palliativeFlag:true,onADP:true,quickNote:'Bring the printed form on Friday.'}),
  person('Robin',2,{palliativeFlag:true,pFlag:true,activeIssue:issue}),
  person('Sam',3,{palliativeFlag:true}),
  person('Alex',4,{activeIssue:issue}),
  person('Long',5,{name:"Example-Test, Alexandria-Rose",palliativeFlag:true,quickNote:'Another sample.'})
 ],
 otherPatients:[person('Drew',6,{doctor:'Dr. Adam Siemens'})],
 units:[{id:'cedar',name:'CEDAR'}],removedPatients:[],billingDates:[]
};
const ledger=planNewPatients(blankLedger('quick-note-fixture'),normalizeRoster(roster));
await Promise.all([mkdir('work',{recursive:true}),writeFile(rosterPath,JSON.stringify(roster)),writeFile(billingPath,JSON.stringify(ledger))]);
const notesPath=path.join(dir,'notes');
const notes=new LocalNotesStore(notesPath,path.join(dir,'note-locks')),context=contextRecord(ledger.datasetId);
for(const p of [...roster.patients,...roster.otherPatients]){
 const key='phn:'+p.phn;
 context.patients[key]={patient:snapshotPatient({...p,key},roster.units),mostStatus:'DNACPR M2',summaryMarkdown:''};
}
await notes.save('patient-context.json',context,'new');
const server=createServer({rosterPath,billingPath,notesPath,lockPath:path.join(dir,'billing.lock')});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:1000},timezoneId:'America/Vancouver'});
const errors=[];
page.setDefaultTimeout(10000);
page.on('pageerror',e=>errors.push(e.message));
page.on('dialog',async d=>{if(d.type()==='beforeunload')return d.accept();errors.push(d.message());await d.dismiss();});
await page.route('https://**/*',r=>r.abort());
if(process.env.TRIM_ASSET_BASE)await page.route('**/*',async route=>{
 const url=new URL(route.request().url());
 if(url.hostname!=='127.0.0.1'||!/^\/(?:[\w.-]+\.(?:html|mjs|css))?$/.test(url.pathname))return route.fallback();
 const response=await fetch(process.env.TRIM_ASSET_BASE+(url.pathname.slice(1)||'index.html')+url.search);
 assert.ok(response.ok);
 await route.fulfill({contentType:response.headers.get('content-type'),body:await response.text()});
});
const root=page.locator('#patients-workspace'),billing=page.locator('#billing');
const button=(id,scope=root)=>scope.locator('button[data-quick-note="'+id+'"]').first();
const row=id=>root.locator('[data-roster-patient="'+id+'"]').first();
const dialog=page.locator('#quick-note-dialog'),text=dialog.locator('textarea'),save=dialog.locator('[type=submit]');
const read=async()=>JSON.parse(await readFile(rosterPath,'utf8'));
const opacity=el=>el.evaluate(e=>Number(getComputedStyle(e).opacity));
const close=async()=>{await dialog.waitFor({state:'hidden'});await page.mouse.move(0,0);};
const snap=name=>page.screenshot({path:'work/quick-notes-'+name+'.png'});
const ready=()=>root.locator('#ss').filter({hasText:/Saved locally|Saved in Drive/}).waitFor({state:'attached'});
async function checkPlacement(pad,heart){
 const a=await pad.boundingBox(),b=await heart.boundingBox();
 assert.ok(a.width>=24&&a.height>=24);
 assert.ok(a.x+a.width<=b.x+0.5&&b.x-a.x-a.width<a.width&&Math.abs((a.y+a.height/2)-(b.y+b.height/2))<2,JSON.stringify({a,b}));
}
try{
 await page.goto('http://127.0.0.1:'+server.address().port+'/');
 await button('Robin').waitFor();await ready();
 assert.equal(await root.locator('[data-quick-note=Robin]').count(),2);
 assert.equal(await root.locator('.roster-colour-key,.quick-note-key').count(),0);
 const trash=dialog.getByRole('button',{name:'Remove note'});
 const sync=page.locator('#sync');
 const search=root.locator('#roster-search');
 const saved=()=>root.locator('#ss').filter({hasText:/Saved in Drive/}).waitFor({state:'attached'});
 const edit=async id=>{
  await row(id).locator('.patient-actions-toggle').click();
  await row(id).getByRole('button',{name:'Edit patient',exact:true}).click();
 };
 const preference=root.getByLabel('Preferred name',{exact:true});
 const stageDetails=async()=>{await root.locator('.roster-edit').getByRole('button',{name:'Save',exact:true}).click();await ready();};
 for(const width of [1800,1440,1024]){
  await page.setViewportSize({width,height:1000});await page.mouse.move(0,0);
  const gaps=await page.locator('[data-section=tmg]').evaluate(t=>{
   const p=t.previousElementSibling,boxes=[p.previousElementSibling,p,t].map(el=>el.getBoundingClientRect());
   return [p.textContent.trim(),boxes[2].left-boxes[1].right,boxes[1].left-boxes[0].right];
  });
  assert.equal(gaps[0],'Pleasantview');assert.ok(Math.abs(gaps[1]-gaps[2])<1,JSON.stringify(gaps));
  await checkPlacement(button('Robin'),row('Robin').locator('.roster-heart'));
  if(width>=1440)assert.ok(await row('Robin').evaluate(tr=>{
    const menu=tr.querySelector('.patient-actions-toggle').getBoundingClientRect();
    return menu.right<=tr.closest('.usec').getBoundingClientRect().right;
  }),'The far-right menu stays inside the roster section.');
  const before=await row('Robin').boundingBox();
  assert.equal(await opacity(button('Robin')),0);assert.equal(await opacity(button('Avery')),1);
  await button('Robin').hover();
  await root.locator('.roster-tip:popover-open').filter({hasText:'Add quick note'}).waitFor();
  assert.ok(await opacity(button('Robin'))>0&&await opacity(button('Robin'))<1);
  assert.equal(await opacity(button('Sam')),0);assert.deepEqual(await row('Robin').boundingBox(),before);
  await snap('roster-'+width);
 }
 await button('Avery').hover();
 await root.locator('.roster-tip:popover-open').filter({hasText:'Bring the printed form'}).waitFor();
 await button('Robin').focus();await page.keyboard.press('Enter');
 assert.equal(await text.inputValue(),'');assert.ok(await save.isDisabled());assert.ok(await trash.isHidden());
 assert.equal(await dialog.getByText('Quick note',{exact:true}).count(),0);
 assert.ok(await text.evaluate(t=>t===document.activeElement));
 await text.fill('Discard this');await page.keyboard.press('Escape');await close();
 assert.equal(await button('Robin').evaluate(el=>el===el.getRootNode().activeElement),true);
 assert.deepEqual(await read(),roster);
 const draft='First line\n<sample> & "second line"';
 await button('Robin').click();await text.fill(draft);await snap('editor');
 let writes=0;
 await page.route('**/api/roster/document',route=>{
  if(route.request().method()!=='PUT')return route.continue();
  writes++;
  return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Synthetic save unavailable'})});
 });
 // Fail one local recovery write. The editor must keep the draft and allow retry.
 await page.evaluate(()=>{
  const put=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(value,key){
   if(String(key).startsWith('draft:patients:')){
    IDBObjectStore.prototype.put=put;
    throw new Error('Synthetic storage failure');
   }
   return put.apply(this,arguments);
  };
 });
 await save.click();
 await dialog.getByRole('alert').filter({hasText:'Could not save locally'}).waitFor();
 assert.equal(await text.inputValue(),draft);assert.equal(writes,0);
 await text.press('Control+Enter');await close();await ready();
 assert.equal(writes,0);assert.deepEqual(await read(),roster);
 await page.reload();await ready();await button('Robin').click();
 assert.equal(await text.inputValue(),draft);
 await dialog.getByRole('button',{name:'Cancel'}).click();await close();
 await sync.click();await page.locator('#local-changes').filter({hasText:'Retry'}).waitFor();
 assert.ok(writes>0);assert.deepEqual(await read(),roster);
 assert.equal(await button('Robin').getAttribute('data-roster-tip'),draft.replace('\n',' '));
 await page.unroute('**/api/roster/document');
 await sync.click();await saved();
 assert.equal((await read()).patients[1].quickNote,draft);
 for(const mark of await root.locator('[data-quick-note=Robin]').all()){
  assert.equal(await opacity(mark),1);
  assert.equal(await mark.getAttribute('data-roster-tip'),draft.replace('\n',' '));
 }
 assert.equal(await root.locator('sample').count(),0);
 await page.reload();await ready();await button('Robin').click();
 assert.equal(await text.inputValue(),draft);
 const trashBox=await trash.boundingBox(),saveBox=await save.boundingBox();
 assert.ok(trashBox.x+trashBox.width<saveBox.x&&saveBox.x-trashBox.x-trashBox.width<13);
 await dialog.screenshot({path:'work/note-approved.png'});
 await text.fill('');assert.ok(await save.isDisabled());assert.ok(await trash.isVisible());
 await dialog.getByRole('button',{name:'Cancel'}).click();await close();
 assert.equal((await read()).patients[1].quickNote,draft);
 await root.getByRole('button',{name:/Past Lists/}).click();
 await root.locator('#snapshot-list button').first().click();await root.locator('#history-banner').waitFor();
 assert.equal(await root.locator('[data-quick-note]').count(),0);
 assert.equal(await row('Avery').locator('span.quick-note').count(),1);
 await root.locator('#history-banner button').click();await ready();

 await edit('Robin');await preference.fill('discard');await root.locator('.roster-edit').getByText('Cancel',{exact:true}).click();await ready();
 await edit('Robin');assert.equal(await preference.inputValue(),'');
 await preference.fill('Rory');await ready();await page.reload();await ready();
 assert.equal(await preference.inputValue(),'Rory');await stageDetails();
 await search.fill('rory');assert.match(await row('Robin').innerText(),/Example, Robin \(Rory\)/);
 assert.equal((await read()).patients[1].preferredName,undefined);
 await search.fill('Robin');assert.ok(await button('Robin').isVisible());await search.fill('');
 await sync.click();await saved();
 const stored=(await read()).patients[1];
 assert.equal(stored.name,'Example, Robin');assert.equal(stored.preferredName,'Rory');
 await button('Robin').click();await trash.click();await close();await ready();
 assert.equal(await opacity(button('Robin')),0);
 await page.locator('.patient-message-feedback button').click();await ready();
 assert.equal(await button('Robin').getAttribute('data-roster-tip'),draft.replace('\n',' '));
 await saved();
 // A pending roster flag and a selected bill for a different patient must stay pending.
 await row('Sam').locator('.roster-heart').click();await ready();
 await row('Avery').getByRole('button',{name:'Open billing',exact:true}).click();
 await page.locator('#editor [data-code="00127"]').click();
 await page.locator('#search').fill('rory');
 assert.equal(await billing.locator('#roster [data-patient]').count(),1);
 assert.ok(await button('Robin',billing).isVisible());
 await page.locator('#search').fill('Example');
 await billing.locator('[data-patient="phn:0000000001"]').press('Enter');
 assert.equal(await billing.locator('#editor [data-quick-note]').count(),0);
 for(const width of [1800,1440,1024]){
  await page.setViewportSize({width,height:950});
  const card=billing.locator('[data-patient="phn:0000000002"]');
  await checkPlacement(button('Robin',billing),card.locator('.flag-palliative'));
  assert.equal(await opacity(button('Alex',billing)),0);
  await button('Alex',billing).hover();assert.ok(await opacity(button('Alex',billing))>0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await snap('billing-'+width);
 }
 await button('Robin',billing).press('Space');assert.equal(await text.inputValue(),draft);
 await text.fill('Edited from Billing');await snap('billing-editor');await save.click();await close();
 assert.equal((await read()).patients[1].quickNote,draft);
 assert.equal(await button('Robin',billing).getAttribute('data-roster-tip'),'Edited from Billing');
 assert.equal((await read()).patients[2].onADP,undefined);
 assert.equal(await page.locator('#search').inputValue(),'Example');
 assert.equal(await billing.locator('.patient.selected').getAttribute('data-patient'),'phn:0000000001');
 assert.equal(await billing.locator('#editor [data-code="00127"].on').count(),1);
 assert.ok(await button('Robin',billing).evaluate(el=>el===document.activeElement));
 await button('Drew',billing).click();await text.fill('Other patient');await save.click();await close();
 assert.equal((await read()).otherPatients[0].quickNote,undefined);
 await button('Robin',billing).click();await trash.click();await close();await ready();
 assert.equal((await read()).patients[1].quickNote,draft);
 assert.equal(await opacity(button('Robin',billing)),0);
 await page.locator('[data-tab=routine]').click();
 await page.locator('#due-filter').uncheck();
 await page.locator('#unit-filter').selectOption('cedar');
 assert.equal(await button('Drew',billing).count(),0);
 await button('Alex',billing).click();await text.fill('Entered from Routine Billing');await save.click();await close();
 assert.equal(await page.locator('#unit-filter').inputValue(),'cedar');
 assert.equal((await read()).patients[3].quickNote,undefined);
 await page.locator('[data-section=patients]').click();await ready();
 assert.equal(await button('Alex').getAttribute('data-roster-tip'),'Entered from Routine Billing');
 assert.equal(await row('Sam').locator('.roster-heart .adp-heart').count(),1);
 assert.equal(await opacity(button('Robin')),0);
 await root.getByRole('button',{name:'Other Patients',exact:true}).click();
 await edit('Drew');await preference.fill('Dee');await stageDetails();
 await search.fill('Dee');assert.match(await row('Drew').innerText(),/Example, Drew \(Dee\)/);await search.fill('');
 await button('Drew').click();assert.equal(await text.inputValue(),'Other patient');
 await page.keyboard.press('Escape');await close();
 assert.deepEqual(JSON.parse(await readFile(billingPath,'utf8')),ledger);
 await sync.click();await saved();
 const changed=await read();
 assert.equal(changed.otherPatients[0].preferredName,'Dee');
 assert.equal(changed.otherPatients[0].quickNote,'Other patient');
 assert.equal(changed.patients[3].quickNote,'Entered from Routine Billing');
 assert.equal('quickNote' in changed.patients[1],false);
 assert.equal(changed.patients[2].onADP,true);
 await button('Drew').click();
 changed.otherPatients[0].quickNote='Concurrent note';
 await writeFile(rosterPath,JSON.stringify(changed));await text.fill('Do not overwrite the newer note');
 await save.click();await close();await ready();await sync.click();
 await root.locator('#roster-conflict-dialog').waitFor();
 assert.deepEqual(await read(),changed);
 assert.deepEqual(errors,[]);
 console.log('PASS shared quick notes, hover, keyboard, both rosters, Billing, failure, retry, remove, reload, concurrency and draft isolation.');
}finally{
 await browser.close();await new Promise(resolve=>server.close(resolve));await rm(dir,{recursive:true,force:true});
}
