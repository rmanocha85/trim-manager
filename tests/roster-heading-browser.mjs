// Local synthetic roster. TRIM_ASSET_BASE optionally substitutes deployed public assets only.
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {chromium} from 'playwright';
import {createServer} from './server-fixture.mjs';
import {blankLedger,today} from '../public/core.mjs';
import {LocalNotesStore} from '../notes-local.mjs';
import {contextRecord,snapshotPatient} from '../public/notes-core.mjs';

const dir=await mkdtemp(path.join(tmpdir(),'trim-heading-'));
const rosterPath=path.join(dir,'roster.json'),billingPath=path.join(dir,'billing.json');
const people=offset=>Array.from({length:34},(_,i)=>{
  const n=offset+i+1;
  return {id:'demo-'+n,phn:String(n).padStart(10,'0'),ava:String(800000+n),
    name:['Bennett, Evelyn','Chen, David','Brooks, Elaine','Singh, Arun','Hughes, Anna','Nguyen, Lily'][i]||'Example, Patient-'+n,
    room:String(100+n),unit:i<17?'cedar':'maple',codes:'401',palliativeFlag:i<2,onADP:i===0,pFlag:i===1,
    ...(i===0||i===2?{quickNote:'Synthetic reminder'}:{}),
    ...(i===2||i===3?{activeIssue:{status:'active',description:'Example follow-up',openedAt:'2026-12-01T12:00:00Z',
      updatedAt:'2026-12-01T12:00:00Z',resolvedAt:null,reallyUrgent:i===2,history:[]}}:{}),
    ...(i===4?{hospitalStays:[{id:'return-'+n,admittedDate:today(),returnedDate:today(),returnReconciliation:{completedDate:null}}]}:{}),
    ...(i===5?{newPanelPatient:true,panelAddedDate:today()}:{})};
});
const roster={patients:people(0),otherPatients:people(100),removedPatients:[],billingDates:[],
  units:[{id:'cedar',name:'Cedar'},{id:'maple',name:'Maple'}]};
const source=JSON.stringify(roster);
const ledger=JSON.stringify(blankLedger('heading-test'));
await Promise.all([writeFile(rosterPath,source),writeFile(billingPath,ledger),mkdir('work',{recursive:true})]);
const notes=new LocalNotesStore(path.join(dir,'notes'),path.join(dir,'note-locks')),context=contextRecord('heading-test');
for(const p of [...roster.patients,...roster.otherPatients]){
  const key='phn:'+p.phn;
  context.patients[key]={patient:snapshotPatient({...p,key},roster.units),mostStatus:'DNACPR M2',summaryMarkdown:''};
}
await notes.save('patient-context.json',context,'new');
const server=createServer({rosterPath,billingPath,notesPath:path.join(dir,'notes'),lockPath:path.join(dir,'billing.lock')});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.setDefaultTimeout(8000);
await page.route('https://**/*',route=>route.abort());
if(process.env.TRIM_ASSET_BASE)await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.hostname!=='127.0.0.1'||!/^\/(?:[\w.-]+\.(?:html|mjs|css))?$/.test(url.pathname))return route.fallback();
  const remote=await fetch(process.env.TRIM_ASSET_BASE+(url.pathname.slice(1)||'index.html')+url.search);
  assert.ok(remote.ok);await route.fulfill({contentType:remote.headers.get('content-type'),body:await remote.text()});
});
const root=page.locator('#patients-workspace'),at=s=>root.locator(s),workspace=page.locator('#workspace');
const label=at('#roster-columns .roster-owner-column'),heading=at('#roster-columns'),icons=heading.locator('[role=img]');
const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))));
const scroll=async y=>{await workspace.evaluate((el,v)=>el.scrollTop=v,y);await settle();};
const tab=async name=>{await root.getByRole('button',{name,exact:true}).click();await settle();};
async function aligned(){
  const result=await root.evaluate(host=>{
    const find=s=>host.shadowRoot.querySelector(s),cols=find('#roster-columns'),list=find('.roster-list:not([hidden])');
    const x=el=>el.getBoundingClientRect().left;
    const offsets=(row,sel)=>[...row.querySelectorAll(sel)].map(x);
    const labels=offsets(cols,'th').concat(offsets(cols,'[role=img]'));
    const rows=[...list.querySelectorAll('[data-roster-patient]')].filter(r=>r.getClientRects().length);
    const dx=rows.flatMap(row=>offsets(row,'td').concat(offsets(row,'.roster-symbol-slot')).map((a,i)=>Math.abs(a-labels[i])));
    const eye=list.querySelector('.issue-descriptions-toggle');
    return {shift:Math.max(...dx),list:[list.clientWidth,list.scrollWidth,list.scrollLeft],head:[cols.clientWidth,cols.scrollWidth,cols.scrollLeft],
      eye:eye?.getBoundingClientRect().right,edge:list.getBoundingClientRect().right};
  });
  assert.ok(result.shift<1,JSON.stringify(result));
  assert.ok(!result.eye||result.eye<=result.edge,JSON.stringify(result));
}
try{
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await at('[data-roster-owner=other]').waitFor();
  await at('.identity-most').first().filter({hasText:'DNACPR M2'}).waitFor();
  await settle();
  assert.equal(await heading.count(),1);
  assert.deepEqual(await icons.evaluateAll(nodes=>nodes.map(el=>el.getAttribute('aria-label'))),
    ['New patient','Admission note / PMHx','Medication reconciliation','Quick note','Palliative / ADP','Psychiatric consult']);
  assert.equal(await at('.usec').count(),12);
  assert.ok(await at('.usec .uhdr').evaluateAll(bars=>bars.every(el=>el.offsetHeight<=28)));
  await icons.nth(3).hover();
  await at('.roster-tip:popover-open').filter({hasText:'Quick note'}).waitFor();
  await page.mouse.move(0,0);await icons.nth(4).focus();
  await at('.roster-tip:popover-open').filter({hasText:'Palliative / ADP'}).waitFor();
  await page.keyboard.press('Escape');
  await at('.roster-collapse').first().press('Enter');
  assert.equal(await at('#ub-palliative').isVisible(),false);
  await at('.roster-collapse').first().press('Space');
  assert.equal(await at('#ub-palliative').isVisible(),true);
  await page.mouse.move(0,0);
  await at('.roster-collapse').first().blur();
  for(const width of [1440,1024,1800]){
    await page.setViewportSize({width,height:880});await scroll(0);
    await aligned();
    const y=(await heading.boundingBox()).y;
    const shell=await workspace.locator(':scope > header').boundingBox(),tabs=await at('.tabs-bar').boundingBox();
    assert.ok(Math.abs(tabs.y-(shell.y+shell.height))<1);
    assert.equal(await label.innerText(),'ICD codes');
    await page.screenshot({path:'work/roster-slim-'+width+'.png'});
    await scroll(610);
    assert.equal((await heading.boundingBox()).y,y);
    assert.equal((await at('.tabs-bar').boundingBox()).y,tabs.y);
    assert.equal(await label.innerText(),'ICD codes');
    await scroll(100000);
    assert.equal((await heading.boundingBox()).y,y);
    assert.equal(await label.innerText(),'Doctor');
    assert.match(await at('#roster-owner-title').innerText(),/Other Patients/);
    assert.ok((await at('[data-roster-patient]').last().boundingBox()).y<820);
    if(width===1024){
      await heading.evaluate(el=>el.scrollLeft=el.scrollWidth);await settle();await aligned();
      assert.ok((await at('#ulist').evaluate(el=>el.scrollLeft))>0);
      await at('#ulist').evaluate(el=>el.scrollLeft=0);await settle();await aligned();
    }
    await scroll(0);
  }
  const search=at('#roster-search');
  await search.fill('0000000101');assert.equal(await label.innerText(),'Doctor');
  await search.fill('no-such-name');assert.equal(await heading.isVisible(),false);
  await search.fill('');await tab('Other Patients');assert.equal(await label.innerText(),'Doctor');
  await tab('My Patients');assert.equal(await label.innerText(),'ICD codes');
  await tab('All');await aligned();
  assert.equal(await readFile(rosterPath,'utf8'),source);
  assert.equal(await readFile(billingPath,'utf8'),ledger);
  assert.deepEqual(errors,[]);
  console.log('PASS fixed roster headings, both axes, slim groups, hover, keyboard, ownership, search, unchanged files.');
}finally{
  await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
  await rm(dir,{recursive:true,force:true});
}
