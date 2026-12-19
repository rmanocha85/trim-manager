// Both local and hosted runs use this isolated roster. Only public assets can leave localhost.
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {chromium} from 'playwright';
import {createServer} from './server-fixture.mjs';
import {blankLedger,planNewPatients,normalizeRoster} from '../public/core.mjs';
import {LocalNotesStore} from '../notes-local.mjs';
import {contextRecord,snapshotPatient} from '../public/notes-core.mjs';

const dir=await mkdtemp(path.join(os.tmpdir(),'trim-priority-'));
const rosterPath=path.join(dir,'roster.json'),billingPath=path.join(dir,'billing.json'),notesPath=path.join(dir,'notes');
const openedAt='2026-12-10T12:00:00.000Z';
const issue=(description,urgent=false)=>({description,status:'active',openedAt,updatedAt:openedAt,resolvedAt:null,history:[],...(urgent?{reallyUrgent:true}:{})});
const person=(id,n,room,extra={})=>({id,name:'Example, '+id,phn:String(n).padStart(10,'0'),unit:'cedar',room:String(room),codes:'401',...extra});
const roster={
 patients:[
  person('Rowan',1,102,{activeIssue:issue('Follow up on the family meeting.')}),
  person('Morgan',2,107,{activeIssue:issue('Call the unit before rounds.')}),
  person('Avery',3,309,{activeIssue:issue('Return the family’s call before noon.',true),palliativeFlag:true,pFlag:true}),
  person('Alex',4,226,{activeIssue:issue('Review the updated care plan.')}),
  person('Jamie',7,126,{palliativeFlag:true}),
  person('Quinn',8,278,{palliativeFlag:true})
 ],
 otherPatients:[
  person('Casey',5,208,{doctor:'Dr. Adam Siemens',activeIssue:issue('Review the weekend update.')}),
  person('Taylor',6,306,{doctor:'Dr. Adam Siemens'})
 ],
 units:[{id:'cedar',name:'CEDAR'}],removedPatients:[],billingDates:[]
};
const ledger=planNewPatients(blankLedger('issue-priority-synthetic'),normalizeRoster(roster));
await Promise.all([mkdir('work',{recursive:true}),writeFile(rosterPath,JSON.stringify(roster)),writeFile(billingPath,JSON.stringify(ledger))]);
const notes=new LocalNotesStore(notesPath,path.join(dir,'note-locks')),context=contextRecord(ledger.datasetId);
for(const p of [...roster.patients,...roster.otherPatients])context.patients['phn:'+p.phn]={patient:snapshotPatient({...p,key:'phn:'+p.phn},roster.units),mostStatus:'DNACPR M2',summaryMarkdown:''};
await notes.save('patient-context.json',context,'new');
const server=createServer({rosterPath,billingPath,notesPath,lockPath:path.join(dir,'billing.lock')});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:1050},timezoneId:'America/Vancouver'});
const errors=[];
page.setDefaultTimeout(15000);
page.on('pageerror',e=>errors.push(e.message));
page.on('dialog',async d=>{
 if(d.type()==='beforeunload'||(d.type()==='confirm'&&d.message().includes('Discard the unsaved changes')))return d.accept();
 errors.push(d.message());await d.dismiss();
});
await page.route('https://**/*',route=>route.abort());
if(process.env.TRIM_ASSET_BASE)await page.route('**/*',async route=>{
 const url=new URL(route.request().url());
 if(url.hostname!=='127.0.0.1'||!/^\/(?:[\w.-]+\.(?:html|mjs|css))?$/.test(url.pathname))return route.fallback();
 const response=await fetch(process.env.TRIM_ASSET_BASE+(url.pathname.slice(1)||'index.html')+url.search);
 assert.ok(response.ok);
 await route.fulfill({contentType:response.headers.get('content-type'),body:await response.text()});
});
const root=page.locator('#patients-workspace'),editor=root.locator('#active-issue-dialog');
const checkbox=editor.getByRole('checkbox',{name:'Really urgent',exact:true});
const row=id=>root.locator('.active-issue-priority [data-roster-patient="'+id+'"]');
const flag=id=>row(id).locator('.active-issue-badge');
const palliative=id=>root.locator('.palliative-section [data-roster-patient="'+id+'"]');
const heart=id=>palliative(id).locator('.roster-heart');
const palliativeOrder=async expected=>assert.deepEqual(await root.locator('.palliative-section [data-roster-patient]').evaluateAll(rows=>rows.map(r=>r.dataset.rosterPatient)),expected);
const tab=name=>root.getByRole('button',{name,exact:true}).click();
const order=async expected=>assert.deepEqual(await root.locator('.active-issue-priority [data-roster-patient]').evaluateAll(rows=>rows.map(r=>r.dataset.rosterPatient)),expected);
const read=async()=>JSON.parse(await readFile(rosterPath,'utf8'));
const ready=()=>root.locator('#ss').filter({hasText:/Saved locally|Saved in Drive/}).waitFor({state:'attached'});
const submit=async()=>{
 await editor.locator('button[type=submit]').click();
 await editor.waitFor({state:'hidden'});await ready();
};
const sync=()=>page.locator('#sync:not([disabled])').click();
const save=async()=>{await sync();await page.locator('#local-changes').filter({hasText:'Saved to folder'}).waitFor();};
const reload=async()=>{await page.reload();await row('Morgan').waitFor();await ready();};
const screenshot=name=>page.screenshot({path:'work/priority-'+name+'.png',fullPage:true});
try{
 await page.goto('http://127.0.0.1:'+server.address().port+'/');
 await row('Morgan').waitFor();await ready();
 await order(['Avery','Rowan','Morgan','Alex','Casey']);
 assert.equal(await root.locator('.palliative-section .really-urgent-row').count(),1);
 assert.equal(await root.locator('.palliative-section .really-urgent-flag').count(),1);
 assert.equal(await root.locator('.active-issue-priority').count(),2);
 await tab('My Patients');
 await palliativeOrder(['Jamie','Quinn','Avery']);
 await heart('Avery').press('Space');await ready();
 await palliativeOrder(['Avery','Jamie','Quinn']);
 await order(['Avery','Rowan','Morgan','Alex']);
 for(const appearance of [row('Avery'),palliative('Avery')]){
  assert.equal(await appearance.locator('.really-urgent-flag').count(),1);
  assert.ok(await appearance.evaluate(tr=>tr.classList.contains('really-urgent-row')&&!tr.classList.contains('adp-row')));
 }
 assert.match(await row('Avery').locator('.roster-heart').getAttribute('aria-label'),/and ADP/);
 await heart('Avery').hover();
 await root.locator('.roster-tip:popover-open').filter({hasText:'Patient is on actively dying protocol.'}).waitFor();
 await heart('Avery').click();await ready();
 await palliativeOrder(['Jamie','Quinn']);
 await row('Avery').locator('[data-flag-preview=palliativeFlag]').click();await ready();
 await palliativeOrder(['Jamie','Quinn','Avery']);
 assert.equal(await palliative('Avery').locator('.flag-palliative').count(),1);
 await heart('Quinn').click();await ready();
 await palliativeOrder(['Quinn','Jamie','Avery']);
 await root.locator('#roster-search').fill('ADP');await palliativeOrder(['Quinn']);
 await root.locator('#roster-search').fill('');
 await flag('Morgan').press('Enter');
 assert.equal(await checkbox.isChecked(),false);
 await checkbox.press('Space');await ready();
 await editor.getByRole('button',{name:'Cancel'}).click();
 await ready();await order(['Avery','Rowan','Morgan','Alex']);
 await flag('Morgan').click();assert.equal(await checkbox.isChecked(),false);
 await checkbox.check();await ready();await page.reload();
 await editor.waitFor();assert.equal(await checkbox.isChecked(),true);
 assert.equal(await editor.locator('textarea').inputValue(),roster.patients[1].activeIssue.description);
 await screenshot('editor');
 await submit();await tab('My Patients');
 assert.equal(await heart('Quinn').locator('svg path[fill="currentColor"]').count(),1);
 assert.equal(await heart('Jamie').locator('svg path[fill="currentColor"]').count(),0);
 await palliativeOrder(['Quinn','Jamie','Avery']);
 await order(['Morgan','Avery','Rowan','Alex']);
 assert.equal(await root.locator('.really-urgent-row').count(),3);
 assert.equal(await root.locator('.usec').first().getAttribute('aria-label'),'Palliative patients');
 await flag('Morgan').hover();
 await root.locator('.roster-tip:popover-open').filter({hasText:'Really urgent · Call the unit before rounds.'}).waitFor();
 assert.match(await flag('Morgan').getAttribute('aria-label'),/Really urgent/);
 await page.mouse.move(0,0);
 for(const width of [1440,1024]){
  await page.setViewportSize({width,height:1050});
  await page.mouse.move(0,0);
  assert.equal(await flag('Morgan').evaluate(el=>getComputedStyle(el).color),'rgb(179, 95, 112)');
  assert.equal(await heart('Quinn').locator('.flag-palliative').evaluate(el=>getComputedStyle(el).color),'rgb(133, 106, 158)');
  for(const [entry,colour] of [[row('Morgan'),'rgb(253, 244, 245)'],[palliative('Avery'),'rgb(253, 244, 245)'],[palliative('Quinn'),'rgb(247, 245, 251)']]){
   const styles=await entry.evaluate(tr=>({
    cells:[...new Set([...tr.cells].map(td=>getComputedStyle(td).backgroundColor))],
    border:getComputedStyle(tr.cells[0],'::after').borderWidth,
    width:tr.cells[9].getBoundingClientRect().right-tr.getBoundingClientRect().right
   }));
   assert.deepEqual(styles.cells,[colour]);assert.equal(styles.border,'0px');assert.ok(Math.abs(styles.width)<1);
  }
  assert.equal(await palliative('Jamie').evaluate(tr=>tr.matches('.adp-row,.really-urgent-row')),false);
  assert.ok(await page.locator('.app-sections').evaluate(nav=>nav.lastElementChild.dataset.section==='tmg'&&nav.scrollWidth<=nav.clientWidth+1));
  for(const id of ['Quinn','Jamie']){
   assert.deepEqual(await palliative(id).evaluate(tr=>{
    const slot=tr.querySelector('.roster-tasks');
    return [getComputedStyle(tr.cells[0],'::after').borderWidth,slot.innerText.trim(),slot.querySelectorAll('.roster-heart').length];
   }),['0px','',1]);
  }
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await screenshot('rows-'+width);
  await root.locator('.issue-descriptions-toggle').click();
  await screenshot('expanded-'+width);
  await root.locator('.issue-descriptions-toggle').click();
 }
 await page.setViewportSize({width:1440,height:1050});
 await root.locator('#roster-search').fill('Really urgent');await order(['Morgan','Avery']);
 await root.locator('#roster-search').fill('');
 await page.locator('#local-changes').click();
 assert.match(await page.locator('#roster-pending-changes').innerText(),/Really urgent/);
 await page.locator('#changes-dialog').getByRole('button',{name:'Close',exact:true}).click();
 await tab('Other Patients');
 await root.locator('[data-roster-patient=Taylor] [data-flag-preview=issue]').click();
 assert.equal(await checkbox.isChecked(),false);
 await checkbox.check();await editor.locator('textarea').fill('Review before rounds.');await submit();
 await order(['Taylor','Casey']);await tab('All');
 await order(['Morgan','Avery','Rowan','Alex','Taylor','Casey']);
 await heart('Avery').click();await ready();
 await row('Avery').getByRole('button',{name:/Clear palliative flag/}).click();await ready();
 await palliativeOrder(['Quinn','Jamie']);
 assert.equal(await row('Avery').locator('.flag-psych').count(),1);
 assert.equal(await row('Avery').locator('.really-urgent-flag').count(),1);
 assert.deepEqual(await read(),roster);
 await page.route('**/api/roster/document',route=>route.request().method()==='PUT'
  ?route.fulfill({status:503,json:{error:'Synthetic failed save'}}):route.fallback());
 await sync();await page.locator('#local-changes').filter({hasText:'Save failed'}).waitFor();
 assert.deepEqual(await read(),roster);
 await page.unroute('**/api/roster/document');
 const remote=structuredClone(roster);remote.patients[1].room='110';
 await writeFile(rosterPath,JSON.stringify(remote));
 await save();await reload();
 const persisted=await read();
 assert.deepEqual(persisted.patients[5],{...roster.patients[5],onADP:true});
 await palliativeOrder(['Quinn','Jamie']);
 assert.equal(persisted.patients[1].room,'110');
 assert.equal(persisted.patients[1].activeIssue.reallyUrgent,true);
 assert.equal(persisted.otherPatients[1].activeIssue.reallyUrgent,true);
 assert.deepEqual(persisted.patients[2],{...roster.patients[2],palliativeFlag:false});
 assert.deepEqual(persisted.patients[0],roster.patients[0]);
 await order(['Morgan','Avery','Rowan','Alex','Taylor','Casey']);
 await flag('Morgan').click();await checkbox.uncheck();await submit();
 await order(['Avery','Rowan','Morgan','Alex','Taylor','Casey']);
 await row('Avery').locator('.resolve-issue').click();
 const undo=root.locator('[data-roster-patient=Avery] .undo-issue');
 await undo.click();await row('Avery').waitFor();await ready();
 assert.equal(await row('Avery').locator('.really-urgent-flag').count(),1);
 await flag('Taylor').click();await editor.locator('[data-resolve-issue]').click();
 await row('Taylor').waitFor({state:'detached'});await ready();
 await root.locator('[data-roster-patient=Taylor] [data-flag-preview=issue]').click();
 assert.equal(await checkbox.isChecked(),false);
 await editor.locator('.resolved-issues summary').click();
 assert.match(await editor.locator('.resolved-issues').innerText(),/Really urgent/);
 await editor.locator('textarea').fill('A new issue.');await submit();
 await save();await reload();
 await order(['Avery','Rowan','Morgan','Alex','Casey','Taylor']);
 const final=await read();
 assert.equal(final.patients[1].activeIssue.reallyUrgent,false);
 assert.equal(final.otherPatients[1].activeIssue.history[0].reallyUrgent,true);
 assert.ok(!final.otherPatients[1].activeIssue.reallyUrgent);
 await root.getByRole('button',{name:/Past Lists/}).click();
 await root.locator('#snapshot-list button').first().click();await root.locator('#history-banner').waitFor();
 assert.equal(await root.locator('.roster-heart').count(),0);
 assert.equal(await row('Avery').locator('span.really-urgent-flag[role=img]').count(),1);
 assert.equal(await row('Avery').locator('button.really-urgent-flag,.roster-heart').count(),0);
 assert.deepEqual(JSON.parse(await readFile(billingPath,'utf8')),ledger);
 assert.deepEqual(errors,[]);
 console.log('PASS Really urgent creation, editor recovery, cancellation, both ownership groups, palliative removal, keyboard, row tints and overlap, failed save, merge, reload, downgrade, undo, history and unchanged billing.');
}catch(e){
 console.error(errors);await screenshot('failure');throw e;
}finally{
 await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
 assert.equal(path.dirname(path.resolve(dir)),path.resolve(os.tmpdir()));
 await rm(dir,{recursive:true,force:true});
}
