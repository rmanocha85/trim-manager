import {selectRosterView} from './roster-view-fixture.mjs';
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
const rcpUrl='https://healthbc-my.sharepoint.com/:x:/r/personal/sample/_layouts/15/doc2.aspx?sourcedoc=%7B11111111-2222-3333-4444-555555555555%7D&file=Sample%20list.xlsx&action=default';
const roster={links:{rcpList:rcpUrl},patients:people(0),otherPatients:people(100),removedPatients:[],billingDates:[],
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
// The first navigation in a new tab is handled by the context, before any page route.
await page.context().route('https://**/*',route=>route.request().url()===rcpUrl?
  route.fulfill({contentType:'text/html',body:'<title>Sample workbook</title>'}):route.abort());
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
const tab=async name=>{await selectRosterView(page,name);await settle();};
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
  const searchBar=root.getByRole('search',{name:'Roster'});
  assert.equal(await searchBar.getByRole('searchbox',{name:'Search patients'}).count(),1);
  // Include the Roster shadow root and search fields in the other loaded workspaces.
  const historyEnabled=page.locator('input[type="search"]:not([autocomplete="off"])');
  assert.deepEqual(await historyEnabled.evaluateAll(fields=>fields.map(f=>f.id||f.getAttribute('aria-label'))),[],
    'Patient searches must opt out of browser form history');
  assert.deepEqual(await icons.evaluateAll(nodes=>nodes.map(el=>el.getAttribute('aria-label'))),
    ['New patient','Admission note / PMHx','Medication reconciliation','Quick note','Palliative / ADP','Psychiatric consult']);
  assert.equal(await at('.usec').count(),12);
  assert.equal(await at('.tabs-bar,.tab-btn,#tab-units,#tab-history,#history-banner,#snapshot-list').count(),0);
  assert.equal(await at('#roster-owner-title').isVisible(),false);
  assert.equal(await at('#roster-count').evaluate(el=>getComputedStyle(el).clipPath),'inset(50%)');
  assert.equal(await at('.roster-toolbar .toolbar-icon').count(),4);
  assert.equal(await at('#roster-all').isVisible(),false);
  assert.deepEqual((await at('[data-roster-owner=mine] .unm').allInnerTexts()).slice(0,4),
    ['Palliative','Active','Hospital return tasks outstanding','New']);
  assert.equal(await at('#ub-cedar').evaluate(el=>el.previousElementSibling.querySelector('.unit-floor').textContent),'Floor 1');
  assert.equal(await at('#ub-maple').evaluate(el=>el.previousElementSibling.querySelector('.unit-floor')),null);
  assert.ok(await at('.usec').evaluateAll(groups=>groups.every(el=>
    parseFloat(getComputedStyle(el).borderRadius)>=12&&el.querySelector('.uhdr').offsetHeight<=32)));
  const rcp=searchBar.getByRole('link',{name:'RCP list (opens Excel in a new tab)'});
  assert.equal(await rcp.getAttribute('href'),rcpUrl);
  assert.equal(await rcp.evaluate(a=>a.nextElementSibling.getAttribute('aria-label')),'Copy visit list');
  assert.equal(await rcp.getAttribute('target'),'_blank');
  assert.equal(await rcp.getAttribute('rel'),'noopener noreferrer');
  const openWorkbook=async action=>{
    const before=page.url(),offset=await workspace.evaluate(el=>el.scrollTop);
    const [tab]=await Promise.all([page.context().waitForEvent('page',{timeout:5000}),action()]);
    await tab.waitForLoadState('domcontentloaded');
    assert.equal(tab.url(),rcpUrl);
    assert.deepEqual(await tab.evaluate(()=>[window.opener===null,document.referrer]),[true,'']);
    await tab.close();
    assert.equal(page.url(),before);
    assert.equal(await workspace.evaluate(el=>el.scrollTop),offset);
  };
  await rcp.hover();
  await at('.roster-tip:popover-open').filter({hasText:'Open RCP list in Excel in a new tab'}).waitFor();
  await page.mouse.move(0,0);
  await at('#roster-search').press('Tab');
  assert.ok(await rcp.evaluate(a=>a.matches(':focus-visible')));
  await openWorkbook(()=>page.keyboard.press('Enter'));
  await page.keyboard.press('Escape');
  const more=at('#roster-more');
  await more.locator('summary').press('Enter');
  assert.doesNotMatch(await more.innerText(),/Past Lists|Units/);
  assert.equal(await more.getByRole('button',{name:'Removed Patients'}).isVisible(),true);
  await page.keyboard.press('Escape');
  assert.equal(await more.evaluate(el=>el.open),false);
  const active=at('.active-issue-priority').first();
  await active.locator('.roster-collapse').press('Space');
  await active.locator('.issue-descriptions-toggle').press('Enter');
  assert.equal(await at('.active-issue-description:visible').count(),4);
  await active.locator('.issue-descriptions-toggle').press('Space');
  assert.equal(await at('.active-issue-description:visible').count(),0);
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
    const shell=await workspace.locator(':scope > header').boundingBox(),tools=await searchBar.boundingBox();
    const input=await at('#roster-search').boundingBox(),actions=await more.locator('summary').boundingBox();
    const list=await at('#ulist').boundingBox();
    assert.ok(Math.abs(tools.x-shell.x)<1 && Math.abs(tools.width-shell.width)<1,JSON.stringify({tools,shell}));
    assert.ok(Math.abs(input.x-list.x)<1 && Math.abs(actions.x+actions.width-list.x-list.width)<1,JSON.stringify({list,input,actions}));
    assert.ok(Math.abs(input.y-actions.y)<1 && Math.abs(input.y-tools.y-12)<1);
    assert.ok(Math.abs(input.width-Math.min(width*.36,490))<1);
    assert.ok(Math.abs(y-tools.y-tools.height-14)<1,JSON.stringify({tools,y}));
    assert.equal(await searchBar.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 255, 255)');
    const text=await active.locator('.unm').boundingBox(),eye=await active.locator('.issue-descriptions-toggle').boundingBox();
    assert.ok(eye.x>=text.x+text.width && eye.x-text.x-text.width<10);
    assert.ok(Math.abs(tools.y-(shell.y+shell.height))<1);
    assert.equal(await label.innerText(),'ICD codes');
    await page.screenshot({path:'work/roster-rounded-'+width+'.png'});
    if(width===1440){
      await more.locator('summary').click();
      const menu=await more.locator('.roster-menu').boundingBox();
      assert.ok(Math.abs(menu.x+menu.width-actions.x-actions.width)<1);
      await page.mouse.move(0,0);
      await page.screenshot({path:'work/roster-rounded-options.png'});
      await at('#roster-search').click();
      assert.equal(await more.evaluate(el=>el.open),false);
    }
    await scroll(610);
    assert.ok(Math.abs((await rcp.boundingBox()).y-input.y)<1);
    if(width===1440)await openWorkbook(()=>rcp.click());
    assert.equal((await heading.boundingBox()).y,y);
    assert.equal((await at('.roster-search-bar').boundingBox()).y,tools.y);
    assert.equal(await label.innerText(),'ICD codes');
    await scroll(100000);
    assert.equal((await heading.boundingBox()).y,y);
    assert.equal(await label.innerText(),'Doctor');
    assert.match(await at('#roster-owner-title').innerText(),/Other Patients/);
    assert.ok((await at('[data-roster-patient]').last().boundingBox()).y<820);
    if(width===1024){
      await heading.evaluate(el=>el.scrollLeft=el.scrollWidth);await settle();await aligned();
      assert.ok((await at('#ulist').evaluate(el=>el.scrollLeft))>0);
      const pinnedEye=await active.locator('.issue-descriptions-toggle').boundingBox();
      const pinnedName=await active.locator('.unm').boundingBox();
      assert.ok(pinnedName.x>=list.x-1 && pinnedEye.x>=pinnedName.x+pinnedName.width && pinnedEye.x<list.x+120);
      await scroll(0);
      await active.locator('.issue-descriptions-toggle').click();
      assert.equal(await at('.active-issue-description:visible').count(),4);
      await active.locator('.issue-descriptions-toggle').click();
      await at('#ulist').evaluate(el=>el.scrollLeft=0);await settle();await aligned();
      await tab('other-patients');
      assert.equal(await at('#other-doctor-filter').isVisible(),true);
      assert.equal((await searchBar.boundingBox()).height,tools.height);
      assert.ok((await at('#roster-search').boundingBox()).width>180);
      assert.ok((await at('#roster-more summary').boundingBox()).x+38<=width);
      assert.ok(await rcp.isVisible());
      await at('#add-patient summary').click();
      const add=await at('.add-patient-grid').boundingBox();
      assert.ok(Math.abs(add.x-list.x)<1 && Math.abs(add.width-list.width)<1);
      await at('#roster-search').click();
      await tab('all-patients');
    }
    await scroll(0);
  }
  const search=at('#roster-search');
  await search.fill('0000000101');assert.equal(await label.innerText(),'Doctor');
  await openWorkbook(()=>rcp.click());
  assert.equal(await search.inputValue(),'0000000101');
  await search.fill('no-such-name');assert.equal(await heading.isVisible(),false);
  await tab('removed');
  assert.equal(await at('#removed-list').isVisible(),true);
  await at('#return-to-roster').press('Enter');
  assert.equal(await search.inputValue(),'no-such-name');
  assert.equal(await search.evaluate(input=>input.getRootNode().activeElement===input),true);
  await search.fill('');await tab('other-patients');assert.equal(await label.innerText(),'Doctor');
  await tab('patients');assert.equal(await label.innerText(),'ICD codes');
  await tab('all-patients');await aligned();
  assert.equal(await readFile(rosterPath,'utf8'),source);
  assert.equal(await readFile(billingPath,'utf8'),ledger);
  for(const value of [undefined,'bad url','javascript:alert(1)',rcpUrl.replace('.com/','.com.example.org/')]){
    await writeFile(rosterPath,JSON.stringify({...roster,links:value?{rcpList:value}:undefined}));
    await page.reload();
    await at('[data-roster-owner=other]').waitFor();
    assert.equal(await at('#rcp-list').isVisible(),false);
    assert.equal(await at('#rcp-list').getAttribute('href'),null);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS private RCP new tab, pinned search row, aligned headings, both axes, rounded groups, removed patients, hover, keyboard, ownership, search, unchanged files.');
}finally{
  await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
  await rm(dir,{recursive:true,force:true});
}
