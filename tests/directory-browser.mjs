// Local synthetic records only. Never navigate to a real chart.
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {chromium} from 'playwright';
import {createServer} from './server-fixture.mjs';
import {blankLedger} from '../public/core.mjs';
import {addTmgPatient} from '../public/tmg-data.mjs';

const dir=await mkdtemp(join(tmpdir(),'directory-'));
const file=name=>join(dir,name+'.json');
const sample=(name,n)=>({name,ava:String(1000000+n),phn:String(n).padStart(10,'0'),dob:'1980-02-03',status:'active',id:'fixture'+n});
const overlap=sample("O’Example, André (Andy)",1), other=sample('Practice, Taylor',2);
const tmg={clinic:'tmg',schemaVersion:1,revision:1,panel:{asOf:'2026-01-02',sha256:'a'.repeat(64),count:1062},
  patients:[overlap,other,{...sample('Mismatch, Dana',3),phn:other.phn},{...sample('Missing, Alex',4),phn:null},
    ...Array.from({length:1058},(_,i)=>sample('Sample, Drew '+(i+5),i+5))].map(p=>({...p,source:'panel'}))};
const fixtures={
  'tmg-roster':tmg,
  roster:{patients:[{...sample('Panel, Terry',3000),unit:'one',room:'1',codes:'401'}],
    otherPatients:[{...sample('Coverage, Sam',3001),unit:'one',room:'2'}],removedPatients:[],units:[{id:'one',name:'One',floor:1}],billingDates:[]},
  billing:blankLedger('synthetic-directory'),
  'maid-roster':{schemaVersion:1,patients:[sample('Test, June',3002)]},
  'oat-purple-roster':{schemaVersion:1,clinic:'oat-purple',patients:[{...sample('Purple, Kai',3003),status:'history'}]},
  'oat-fh-roster':{schemaVersion:1,clinic:'oat-fh',patients:[sample('Fraser, Kai',3004)]},
  'il-rosters':{schemaVersion:1,sites:{carrington:{patients:[overlap]},cedarbrook:{patients:[sample('Brook, June',3005)]},'the-cedars':{patients:[sample('Cedars, June',3006)]}}},
  'pleasantview-patients-data':{schemaVersion:1,groups:{pleasantview_rc:{patients:[sample('Pleasant, June',3007)]},pleasantview_al:{patients:[]}}}
};
await mkdir('work',{recursive:true});
for(const [name,data] of Object.entries(fixtures))await writeFile(file(name),JSON.stringify(data));
const server=createServer({rosterPath:file('roster'),billingPath:file('billing'),lockPath:file('lock')});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1440,height:900},permissions:['clipboard-read','clipboard-write']});
const page=await context.newPage(),errors=[],requests=[];
page.setDefaultTimeout(7000);
page.on('pageerror',e=>{errors.push(e.message);console.warn('browser error',e.message);});
page.on('response',r=>{if(!r.ok()&&r.url().includes('.mjs'))console.warn(r.status(),r.url());});
page.on('request',r=>{if(r.url().includes('/api/'))requests.push(r.url());});
await context.route('https://**/*',r=>r.abort());
if(process.env.TRIM_ASSET_BASE)await page.route('**/*',async route=>{
 const url=new URL(route.request().url());
 if(url.hostname!=='127.0.0.1'||!/^\/(?:[\w.-]+\.(?:html|mjs|css))?$/.test(url.pathname))return route.fallback();
 const response=await fetch(process.env.TRIM_ASSET_BASE+(url.pathname.slice(1)||'index.html')+url.search);
 assert.ok(response.ok);
 await route.fulfill({contentType:response.headers.get('content-type'),body:await response.text()});
});
const t=page.locator('#tmg-workspace'), finder=page.locator('#patient-finder');
const input=t.locator('input'), query=finder.locator('input');
const countReads=()=>requests.filter(r=>r.endsWith('/api/tmg/roster')).length;
try {
  assert.equal((await fetch(origin+'/api/tmg/roster')).status,401);
  await page.goto(origin+'/?section=tmg');
  assert.deepEqual(await page.locator('.app-sections button').evaluateAll(tabs=>tabs.map(b=>b.dataset.section).slice(-2)),['pleasantview','tmg']);
  await t.getByText('1,062 active',{exact:false}).waitFor();
  assert.equal(await input.evaluate(el=>document.activeElement===el),true);
  assert.equal(await t.locator('tbody tr').count(),0);
  assert.equal(countReads(),1);
  await input.fill('sample');
  assert.equal(await t.locator('tbody tr').count(),25);
  await t.locator('[data-next]').click();
  assert.match(await t.innerText(),/Page 2 of/);
  await input.fill('andy');
  await t.locator('.dir-tag',{hasText:'Carrington'}).waitFor();
  assert.equal(await t.locator('tbody tr').count(),1);
  assert.equal(await t.locator('tbody a').getAttribute('href'),'https://www.avaemr.ca/patients/1000001');
  assert.deepEqual(await t.locator('thead th').allTextContents(),['Patient','Date of birth','Ava ID','Roster']);
  assert.ok(!(await t.locator('tbody').innerText()).includes(overlap.phn));
  assert.equal(await t.locator('.name-copy + .phn-copy').getAttribute('data-copy-value'),overlap.phn);
  const phnButton=t.locator('.phn-copy');
  assert.equal(await phnButton.evaluate(el=>getComputedStyle(el).opacity),'0');
  await t.locator('tbody .identity-name').hover();
  assert.equal(await phnButton.evaluate(el=>getComputedStyle(el).opacity),'1');
  await phnButton.hover();
  await t.locator('.roster-tip:popover-open').waitFor();
  assert.deepEqual(await page.locator('.roster-tip:popover-open').allTextContents(),['Copy PHN']);
  assert.equal(await phnButton.getAttribute('title'),null);
  await t.locator('.name-copy').focus();await page.keyboard.press('Tab');
  assert.ok(await phnButton.evaluate(el=>el===document.activeElement));
  await page.keyboard.press('Enter');assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),overlap.phn);
  assert.equal(await input.inputValue(),'andy');
  await t.locator('[data-scope=review]').click();
  assert.equal(await t.locator('tbody tr').count(),3);
  assert.equal(await t.locator('tbody a').count(),0);
  await t.locator('[data-scope=active]').click();
  await input.fill('a');
  await page.screenshot({path:'work/tmg-wide.png'});
  assert.equal(countReads(),1);
  await page.locator('[data-section=billing]').click();
  const search=page.locator('#search');
  await search.fill('Terry');
  await search.press('Control+k');
  await query.waitFor();
  for(const [q,label] of [['coverage','TRIM · Other'],['panel','TRIM · My'],['purple','History'],
    ['fraser','OAT Fraser Health'],['test','MAID'],['brook','Cedarbrooke'],['cedars','The Cedars'],['pleas','Pleasantview']]){
    await query.fill(q);
    assert.ok((await finder.locator('tbody').innerText()).includes(label),label);
    assert.ok(await finder.locator('.name-copy + .phn-copy').count(),label);
  }
  assert.ok(await finder.locator('.dir-partial').isHidden());
  await finder.locator('.phn-copy').first().hover();
  await finder.locator('.roster-tip:popover-open').waitFor();
  assert.deepEqual(await page.locator('.roster-tip:popover-open').allTextContents(),['Copy PHN']);
  await query.fill('June');
  await query.press('ArrowDown');
  assert.equal(await finder.locator('tr[aria-selected=true]').count(),1);
  await page.setViewportSize({width:1024,height:768});
  await page.screenshot({path:'work/finder-laptop.png'});
  await query.press('Escape');
  await finder.waitFor({state:'hidden'});
  assert.equal(await search.inputValue(),'Terry');
  assert.ok(await search.evaluate(e=>document.activeElement===e));
  await page.locator('#find-patient').click();
  assert.equal(await query.inputValue(),'');
  await query.fill('andre oexample');
  const popup=context.waitForEvent('page');
  await query.press('Enter');
  await (await popup).close();
  assert.ok(!await finder.isVisible());
  await page.locator('[data-section=tmg]').click();
  await page.screenshot({path:'work/tmg-laptop.png'});
  await t.locator('[data-add]').click();
  const form=page.locator('#tmg-add');
  await form.locator('[name=name]').fill('Discard, Patient');
  await form.getByText('Cancel').click();
  assert.equal(countReads(),1);
  const add={name:'Manual, Demo',phn:'0000015000',ava:'1015000',dob:'1999-01-02'};
  async function openForm(p){
    await t.locator('[data-add]').click();
    for (const [key,v] of Object.entries(p))await form.locator('[name='+key+']').fill(v);
  }
  await openForm(add);
  await form.locator('[type=submit]').click();
  await form.waitFor({state:'hidden'});
  await input.fill('Manual');
  assert.equal(await t.locator('tbody tr').count(),1);
  const saved=JSON.parse(await readFile(file('tmg-roster')));
  assert.equal(saved.patients.length,1063);
  await openForm({...add,ava:'1015001',phn:'0000015001'});
  const concurrent=addTmgPatient(saved,{...add,name:'Remote, Other',ava:'1015002',phn:'0000015002'});
  await writeFile(file('tmg-roster'),JSON.stringify(concurrent));
  await form.locator('[type=submit]').click();
  await form.getByText(/Save could not be verified/).waitFor();
  assert.deepEqual(JSON.parse(await readFile(file('tmg-roster'))),concurrent);
  await form.getByText('Cancel').click();
  await t.locator('[data-reload]').click();
  await t.getByText('1,064 active',{exact:false}).waitFor();
  for(const [key,data] of Object.entries(fixtures)) if(key!=='tmg-roster')assert.deepEqual(JSON.parse(await readFile(file(key))),data);
  assert.deepEqual(errors,[]);
  console.log('PASS TMG, all rosters, conflicts, paging, shortcut, chart, draft focus, cancellation and conditional saves');
} catch(e) {
  console.error((await page.locator('body').innerText()).slice(0,490));
  await page.screenshot({path:'work/directory-error.png'});throw e;
} finally {
  await browser.close();server.close();await rm(dir,{recursive:true,force:true});
}
