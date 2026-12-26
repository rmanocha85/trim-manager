// Synthetic records only. Hosted mode fetches static assets, never live records.
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm,mkdir} from 'node:fs/promises';
import os from 'node:os';import path from 'node:path';import {chromium} from 'playwright';
import {createServer} from './server-fixture.mjs';import {blankLedger} from '../public/core.mjs';
import {pacificDate,upcomingFriday} from '../public/oat-schedule.mjs';
const dir=await mkdtemp(path.join(os.tmpdir(),'workos-copy-')),file=n=>path.join(dir,n);
const family=[{name:'Example, Family',relationship:'Daughter',type:'family',phone:'604-555-0101',extension:'42',primary:true}];
const p={id:'one',name:'EXAMPLE, ALEX JAMES',preferredName:'LEX',phn:'0000000001',ava:'123456',unit:'test',room:'1',codes:'401',phone:'604-555-0102',familyContacts:family,contacts:family};
const empty={id:'empty',name:'EMPTY, ROBIN',phn:null,status:'active',contacts:[]};
const oat=clinic=>({schemaVersion:1,clinic,patients:[{...p,status:'active'},{...p,id:'old',name:'HISTORY, CASEY TAYLOR',phn:'0000000003',ava:'123458',status:'history'},empty],clinicDays:[{date:clinic==='oat-fh'?upcomingFriday():pacificDate(),appointments:[{id:'visit',time:'09:00',patientId:'one'},{id:'unmatched',time:'09:20',sourceName:'SOURCE, JORDAN MIDDLE (JORDY)'},{id:'break',time:'09:40',label:'Break'},{id:'done',time:'10:00',patientId:'one',finished:true}]}]});
const fixtures={
 'roster.json':{patients:[p],otherPatients:[{...p,id:'two',name:'OTHER, CASEY',phn:'0000000002',ava:'123457'}],removedPatients:[],units:[{id:'test',name:'TEST'}],billingDates:[]},
 'billing.json':blankLedger('copy-synthetic'),
 'maid-roster.json':{schemaVersion:1,patients:[{...p,status:'active'},empty]},
 'oat-fh-roster.json':oat('oat-fh'),'oat-purple-roster.json':oat('oat-purple'),
 'il-rosters.json':{schemaVersion:1,sites:Object.fromEntries(['carrington','cedarbrook','the-cedars'].map(s=>[s,{patients:[p]}]))},
 'pleasantview-patients-data.json':{schemaVersion:1,groups:{pleasantview_rc:{patients:[{...p,emrNumber:p.ava}]},pleasantview_al:{patients:[]}}}
};
fixtures['billing.json'].baselines['phn:0000000001']={date:'2025-01-01'};
for(const [n,v] of Object.entries(fixtures))await writeFile(file(n),JSON.stringify(v));await mkdir('work',{recursive:true});
const server=createServer({rosterPath:file('roster.json'),billingPath:file('billing.json'),notesPath:file('notes'),lockPath:file('lock')});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({channel:'chrome',headless:true});
const errors=[],writes=[];
async function setup(page){
 page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&!['GET','HEAD'].includes(r.method())&&!['/api/connect','/api/service/heartbeat','/api/backups','/api/backups/prune'].includes(new URL(r.url()).pathname))writes.push(r.method()+' '+new URL(r.url()).pathname);});
 await page.route('https://**/*',r=>r.abort());
 if(process.env.TRIM_ASSET_BASE)await page.route('**/*',async route=>{const u=new URL(route.request().url());if(u.hostname==='127.0.0.1'&&!u.pathname.startsWith('/api/')&&(u.pathname==='/'||/\.(mjs|css|html)$/.test(u.pathname))){const r=await fetch(process.env.TRIM_ASSET_BASE+(u.pathname==='/'?'index.html':u.pathname.slice(1))+u.search);assert.ok(r.ok);await route.fulfill({status:200,contentType:r.headers.get('content-type'),body:await r.text()});}else await route.fallback();});
}
async function open(page,section){
 await page.goto(origin+'/?section='+section);await page.locator('#workspace').waitFor();
 if(section==='patients'){await page.locator('[data-section=patients]').click();return page.locator('#patients-workspace [data-roster-patient=one]');}
 if(section==='billing'){await page.locator('.patient').first().click();return page.locator('.patient-row:has(.patient.selected)');}
 if(section==='notes'){await page.locator('[data-tab=rounds]').click();await page.locator('[data-detail]').first().click();return page.locator('.rounds-detail');}
 if(section.startsWith('oat-')){const host=page.locator('#'+section+'-workspace');await host.getByRole('button',{name:'Active patients',exact:true}).click();return host.locator('[data-oat-patients] tbody tr').first();}
 return page.locator(section==='maid'?'#maid-workspace tbody tr':'#il-workspace tbody tr').first();
}
const sections=['patients','billing','notes','maid','oat-fh','oat-purple','carrington','cedarbrook','the-cedars','pleasantview'];
const desktop=await browser.newContext({viewport:{width:1440,height:1000},permissions:['clipboard-read','clipboard-write']}),page=await desktop.newPage();await setup(page);
try{
 for(const section of sections){
  const scope=await open(page,section);await scope.locator('.name-copy').waitFor();
  const buttons=[scope.locator('.name-copy').first(),scope.locator('.phn-copy').first(),scope.locator('.roster-phone .workos-copy').first()];
  const field=buttons[0].locator('..');
  assert.equal(await field.locator('.identity-name + .name-copy + .phn-copy').count(),1,section);
  assert.equal(await buttons[0].innerHTML(),await buttons[1].innerHTML(),section+' uses identical icons');
  assert.ok(!(await scope.innerText()).includes(p.phn),section+' omits the number');
  await field.locator('.identity-name').hover();
  assert.deepEqual(await field.locator('.identity-copy').evaluateAll(bs=>bs.map(b=>getComputedStyle(b).opacity)),['1','1']);
  const tips=page.locator('.roster-tip:popover-open');
  async function checkTip(button,text){
   // Chrome renders a separate, delayed native hint from the nearest title.
   assert.equal(await button.evaluate(el=>el.closest('[title]')?.title||''),'',section+' no native copy hint');
   await tips.filter({hasText:text}).waitFor();
   assert.deepEqual(await tips.allTextContents(),[text],section+' single copy hint');
  }
  for(const [i,text] of ['Copy name','Copy PHN'].entries()){
   await buttons[i].hover();await checkTip(buttons[i],text);
   assert.ok((await buttons[i].getAttribute('aria-label')).includes('Example, Alex (Lex)'),section+' accessible patient context');
  }
  await page.mouse.move(0,0);
  await buttons[0].focus();await checkTip(buttons[0],'Copy name');
  await page.keyboard.press('Tab');await checkTip(buttons[1],'Copy PHN');
  await page.keyboard.press('Escape');await tips.waitFor({state:'hidden'});
  assert.ok(await buttons[1].evaluate(el=>el===el.getRootNode().activeElement),section+' keyboard order');
  const values=['Example, Alex (Lex)',p.phn,section.startsWith('oat-')?p.phone:'604-555-0101 ext. 42'];
  for(const [i,button] of buttons.entries()){
   await page.mouse.move(0,0);await button.evaluate(el=>el.getRootNode().activeElement?.blur());
   assert.equal(await button.evaluate(el=>getComputedStyle(el).opacity),'0',section+' hides at rest');
   const before=await button.boundingBox();await button.locator('..').hover();assert.equal(await button.evaluate(el=>getComputedStyle(el).opacity),'1');
   assert.deepEqual(await button.boundingBox(),before,'Hover does not move the button');
   await page.mouse.move(0,0);await button.focus();assert.equal(await button.evaluate(el=>getComputedStyle(el).opacity),'1');
   await button.press('Enter');assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),values[i]);
   assert.equal(await page.locator('.workos-copy-feedback:popover-open').last().innerText(),['Name copied.','PHN copied.','Number copied.'][i]);
  }
  for(const width of [1440,820,390]){
   await page.setViewportSize({width,height:1000});
   const name=await field.locator('.identity-name').boundingBox(),copy=await buttons[0].boundingBox(),phn=await buttons[1].boundingBox();
   assert.ok(copy.x>=name.x+name.width-1 && phn.x>=copy.x+copy.width-1,section+' copy order');
   assert.equal(copy.y,phn.y);assert.equal(copy.width,phn.width);assert.equal(copy.height,phn.height);
  }
  if(section==='maid')await page.screenshot({path:'work/shared-copy-maid-mobile.png'});
  await page.setViewportSize({width:1440,height:1000});
  // Same manual fallback, including numbers whose text is hidden in a row.
  await page.evaluate(()=>{window.copyWrite=navigator.clipboard.writeText.bind(navigator.clipboard);navigator.clipboard.writeText=()=>Promise.reject(Error('denied'));});
  await buttons[1].click();const fallback=page.getByRole('dialog',{name:'Copy manually'});await fallback.waitFor();
  assert.equal(await fallback.getByRole('textbox').inputValue(),values[1]);
  assert.equal(await fallback.getByRole('textbox').evaluate(el=>el.selectionEnd-el.selectionStart),values[1].length);
  await fallback.getByRole('button',{name:'Close'}).click();assert.equal(await buttons[1].evaluate(el=>el.getRootNode().activeElement===el),true);
  await buttons[2].click();await fallback.waitFor();assert.equal(await fallback.getByRole('textbox').inputValue(),values[2]);
  await fallback.getByRole('button',{name:'Close'}).click();assert.equal(await buttons[2].evaluate(el=>el.getRootNode().activeElement===el),true);
  await page.evaluate(()=>{navigator.clipboard.writeText=window.copyWrite;});
  if(section==='maid'){const emptyRow=page.locator('#maid-workspace tbody tr').nth(1);assert.equal(await emptyRow.locator('.phn-copy,.roster-phone .workos-copy').count(),0);await emptyRow.locator('.name-copy').click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'Empty, Robin');}
  if(section.startsWith('oat-')){
   const host=page.locator('#'+section+'-workspace');await host.getByRole('button',{name:'Patient history',exact:true}).click();await host.locator('[data-oat-patients] .name-copy').click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'History, Casey (Lex)');
   await host.getByRole('button',{name:'Schedule',exact:true}).click();
   for(const [id,name] of [['visit','Example, Alex (Lex)'],['unmatched','Source, Jordan (Jordy)']]){const row=host.locator('[data-appointment='+id+']');await row.locator('.name-copy').click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),name);if(id==='visit'){await row.locator('.phn-copy').click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),p.phn);}else assert.equal(await row.locator('.phn-copy').count(),0);}
   const search=host.getByRole('searchbox',{name:'Search clinic day'});
   await search.fill('example lex');await host.locator('[data-appointment=visit]').waitFor();assert.equal(await host.locator('[data-appointment=unmatched]').count(),0);
   await search.fill('jordy');await host.locator('[data-appointment=unmatched]').waitFor();assert.equal(await host.locator('[data-appointment=visit]').count(),0);
   await search.fill('');
   assert.equal(await host.locator('[data-appointment=unmatched] .ava-chart-link').count(),0);assert.equal(await host.locator('[data-appointment=break] .workos-copy').count(),0);
   if(section==='oat-purple')await host.locator('.oat-completed summary').click();
   await host.locator('[data-appointment=done] .name-copy').click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'Example, Alex (Lex)');
  }
  console.log('PASS desktop clipboard, layout and failure recovery: '+section);
 }
 // Simulate an additional coarse pointer while retaining the real desktop hover/fine
 // queries. Playwright's hasTouch alone replaces the primary pointer with coarse.
 for(const section of sections){
  const scope=await open(page,section);await scope.locator('.name-copy').waitFor();
  await scope.evaluate(row=>{
   if(!matchMedia('(hover:hover) and (pointer:fine)').matches)throw Error('Expected desktop primary pointer');
   const sheet=[...row.getRootNode().styleSheets].find(s=>s.href?.includes('roster-phone.css'));
   const rule=[...sheet.cssRules].find(r=>r.conditionText==='(any-pointer: coarse)'&&r.cssText.includes('.workos-copy'));
   if(!rule)throw Error('Missing additional coarse pointer rule');
   rule.media.mediaText='all';
  });
  for(const button of await scope.locator('.workos-copy,.name-flag').all()){
   await page.mouse.move(0,0);await button.evaluate(el=>el.getRootNode().activeElement?.blur());
   assert.equal(await button.evaluate(el=>getComputedStyle(el).opacity),'0',section+' hybrid hides at rest');
   const before=await button.boundingBox();
   if(await button.evaluate(el=>el.matches('.name-flag')))assert.ok(before.width>=44&&before.height>=44,'Hybrid flag reserves the larger target');
   await button.locator('..').hover();
   assert.equal(await button.evaluate(el=>getComputedStyle(el).opacity),'1',section+' hybrid reveals on hover');
   assert.deepEqual(await button.boundingBox(),before,'Hybrid hover preserves layout');
   await page.mouse.move(0,0);await button.focus();
   assert.equal(await button.evaluate(el=>getComputedStyle(el).opacity),'1',section+' hybrid reveals on focus');
  }
 }
 console.log('PASS hybrid additional-coarse-pointer cascade across every app.');
 const touch=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),mobile=await touch.newPage();await setup(mobile);
 for(const section of sections){const scope=await open(mobile,section);await scope.locator('.name-copy').waitFor();for(const button of await scope.locator('.workos-copy,.name-flag').all()){assert.equal(await button.evaluate(el=>getComputedStyle(el).opacity),'1');const b=await button.boundingBox();assert.ok(b.width>=44&&b.height>=44,section+' touch target');}if(section==='maid')await mobile.screenshot({path:'work/shared-copy-maid-touch.png'});}
 await touch.close();
 for(const [n,v] of Object.entries(fixtures))if(n!=='billing.json')assert.deepEqual(JSON.parse(await readFile(file(n),'utf8')),v);
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
 console.log('PASS every app on touch, missing/invalid fields, OAT schedules/history/completed/unmatched slots, unchanged records and zero record-write requests.');
}catch(error){console.error(errors);console.error((await page.locator('body').innerText()).slice(-4000));await page.screenshot({path:'work/field-copy-failure.png'});throw error;}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));assert.equal(path.dirname(dir),os.tmpdir());await rm(dir,{recursive:true,force:true});}
