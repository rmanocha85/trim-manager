import {RENEWAL_ORIGIN} from '../public/hosted-billing-access.mjs';
import {DocumentIntake} from '../intake-local.mjs';
import {LocalNotesStore} from '../notes-local.mjs';
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile,writeFile,mkdtemp,rm,mkdir} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {chromium} from 'playwright';
import {createServer} from './server-fixture.mjs';
import {blankLedger,today,addDays} from '../public/core.mjs';
const dir=await mkdtemp(path.join(os.tmpdir(),'trim-cloud-switch-'));
const person={id:'own',name:'SYNTHETIC, Switching',phn:'0000000001',ava:'123456',unit:'cedar',room:'101',codes:'401',extra:{keep:true}};
const roster={patients:[person],otherPatients:[],removedPatients:[],units:[{id:'cedar',name:'CEDAR'}],billingDates:[],extra:{preserved:true}};
const ledger=blankLedger('cloud-switch-synthetic');ledger.baselines['phn:'+person.phn]={date:addDays(today(),-30)};
const rosterPath=path.join(dir,'roster.json'),billingPath=path.join(dir,'billing.json');
await writeFile(rosterPath,JSON.stringify(roster));await writeFile(billingPath,JSON.stringify(ledger));
const local=createServer({rosterPath,billingPath,notesPath:path.join(dir,'notes'),lockPath:path.join(dir,'billing.lock')});
const publicRoot=path.resolve('public');
const staticRequests=[];
const cloud=http.createServer(async(req,res)=>{staticRequests.push(req.url);try{let file=new URL(req.url,'http://test').pathname.replace(/^\/trim-manager\/public\//,'');if(file===''||file==='/')file='index.html';if(file.includes('..')||file.startsWith('/')||file.startsWith('api/')){res.writeHead(404);return res.end();}const body=await readFile(path.join(publicRoot,file));res.setHeader('Content-Type',file.endsWith('.mjs')||file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.html')?'text/html':'application/octet-stream');res.end(body);}catch{res.writeHead(404);res.end();}});
await Promise.all([new Promise(r=>local.listen(0,'127.0.0.1',r)),new Promise(r=>cloud.listen(0,'127.0.0.1',r))]);
const cloudURL=process.env.TRIM_HOSTED_BASE||`http://127.0.0.1:${cloud.address().port}/trim-manager/public/`,localURL=`http://127.0.0.1:${local.address().port}/?connection=cloud`;
const files=new Map([['1AaGORl08dctBiZiLAEshmnIMJ6U_GBX3',{id:'1AaGORl08dctBiZiLAEshmnIMJ6U_GBX3',name:'trim-patients-data.json',data:structuredClone(roster),version:0}],['ledger',{id:'ledger',name:'trim-billing-data-v1.json',data:structuredClone(ledger),version:0}]]);
files.get('ledger').parents=['trim-ai'];
files.set('11WLFL5WHoIK93YaQpZUHDnLbGJzXfLB4',{id:'11WLFL5WHoIK93YaQpZUHDnLbGJzXfLB4',name:'maid-roster.json',version:0,data:{schemaVersion:1,patients:[{id:'maid-one',name:'Synthetic MAID',phn:'0000000002',status:'active'}]}});
for(const [id,name,parent]of [['trim-ai','TRIM AI',null],['working','Working records','trim-ai'],['notes-root','Routine notes','working'],['incoming','Incoming','notes-root']])files.set(id,{id,name,parents:parent?[parent]:[],mimeType:'application/vnd.google-apps.folder',permissions:[{role:'owner',type:'user'}],version:0});
files.get('incoming').permissions.push({role:'writer',type:'user'});
let n=0,failNextBilling=false,failUpload=true,recordsGranted=false,rejectMaid=false;const writes=[],errors=[];
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1440,height:1000}});
if(process.env.TRIM_HOSTED_BASE){
 // Exercise the published page using synthetic consent and renewal responses.
 await context.route('https://accounts.google.com/o/oauth2/v2/auth?**',route=>{
  const params=new URL(route.request().url()).searchParams,callback=new URL(params.get('redirect_uri'));
  assert.equal(callback.origin,new URL(cloudURL).origin);
  callback.searchParams.set('state',params.get('state'));callback.searchParams.set('code','synthetic');
  return route.fulfill({status:302,headers:{Location:callback.href},body:''});
 });
 await context.route(RENEWAL_ORIGIN+'/**',route=>{
  const headers={'Access-Control-Allow-Origin':new URL(cloudURL).origin,'Access-Control-Allow-Credentials':'true','Access-Control-Allow-Headers':'content-type,x-trim-binding','Access-Control-Allow-Methods':'POST'};
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers,body:''});
  return route.fulfill({headers,json:{access_token:'synthetic',email:'synthetic@example.test',expires_in:3600}});
 });
}
await context.route('https://accounts.google.com/gsi/client',r=>r.fulfill({contentType:'text/javascript',body:'globalThis.google={accounts:{oauth2:{initTokenClient:config=>({requestAccessToken:()=>{globalThis.oauthRequest={scope:config.scope,prompt:config.prompt,login_hint:config.login_hint};config.callback({access_token:config.scope.endsWith("/drive")?"synthetic-records":"synthetic"});}})}}};'}));
await context.route('https://www.googleapis.com/**',async route=>{
 const req=route.request(),u=new URL(req.url()),method=req.method(),id=u.pathname.split('/').at(-1);let data={},status=200;
 if(req.headers().authorization==='Bearer synthetic-records')recordsGranted=true;
 if(rejectMaid&&id==='11WLFL5WHoIK93YaQpZUHDnLbGJzXfLB4')return route.fulfill({status:401,contentType:'application/json',body:'{}'});
 if(!recordsGranted&&['trim-ai','working','notes-root','incoming','11WLFL5WHoIK93YaQpZUHDnLbGJzXfLB4'].includes(id))return route.fulfill({status:404,contentType:'application/json',body:'{}'});
 if(!recordsGranted&&u.searchParams.get('q')?.includes("name = 'Routine notes'"))return route.fulfill({contentType:'application/json',body:'{"files":[]}'});
 if(u.pathname==='/drive/v3/about')data={user:{emailAddress:'synthetic@example.test'}};
 else if(u.pathname.includes('/upload/drive/v2/files/')){const file=files.get(id);if(id==='ledger'&&failNextBilling){failNextBilling=false;status=503;}else if(req.headers()['if-match']!==`"v${file.version}"`)status=412;else{file.data=JSON.parse(req.postData());file.version++;writes.push(id);data={id};}}
 else if(u.pathname==='/drive/v3/files/generateIds')data={ids:['reserved'+(++n)]};
 else if(u.pathname.includes('/upload/drive/v3/files')){const chunks=req.postData().split('\r\n\r\n'),meta=JSON.parse(chunks[1].split('\r\n--')[0]),body=chunks[2].split('\r\n--')[0];data={...meta,version:0,raw:body,data:meta.mimeType==='application/json'?JSON.parse(body):null};files.set(data.id,data);writes.push(data.id);if(failUpload){failUpload=false;status=503;}}
 else if(u.searchParams.get('alt')==='media'&&files.get(id)?.raw!==undefined)return route.fulfill({contentType:files.get(id).mimeType,body:files.get(id).raw});
 else if(u.pathname==='/drive/v2/files')data={items:[{id:'ledger'}]};
 else if(u.pathname==='/drive/v3/files'&&method==='POST'){data={id:'folder'+(++n),...JSON.parse(req.postData()),permissions:[{role:'owner',type:'user'}]};files.set(data.id,data);}
 else if(u.pathname==='/drive/v3/files'){const q=u.searchParams.get('q')||'',values=[...files.values()].filter(f=>!f.trashed);let found;if(q.includes('appProperties has'))found=values.filter(f=>f.appProperties?.source==='ledger'&&f.mimeType==='application/vnd.google-apps.folder');else if(q.includes("name = 'TRIM Snapshots'"))found=values.filter(f=>f.name==='TRIM Snapshots');else {const parent=q.match(/^'([^']+)'/)?.[1],name=q.match(/name = '([^']+)'/)?.[1];found=values.filter(f=>f.parents?.includes(parent)&&(!name||f.name===name));}data={files:found};}
 else {const file=files.get(id);if(!file)status=404;else if(method==='PATCH'){Object.assign(file,JSON.parse(req.postData()));data=file;}else if(u.searchParams.get('alt')==='media')data=file.data;else data={...file,etag:`"v${file.version}"`};}
 await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
});
const page=await context.newPage(),laptop=await context.newPage();for(const p of [page,laptop]){p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());}
const connect=async(p,url)=>{await p.goto(url);await p.waitForFunction(()=>typeof document.getElementById('connect')?.onclick==='function');await p.locator('#connect').click();await p.locator('#cloud-connect').click();await p.locator('#workspace').waitFor({state:'visible'});};
const saved=p=>p.locator('#local-changes').filter({hasText:/Saved to (Drive|folder)/}).waitFor();
const patients=p=>p.locator('#patients-workspace');
const editRoom=async(p,value)=>{await p.locator('[data-section=patients]').click();await patients(p).locator('#patient-actions-own').evaluate(e=>e.showPopover());await patients(p).locator('[data-click="startEdit(\'own\')"]').click();await patients(p).locator('#er-own').fill(value);await patients(p).locator('[data-click="saveEdit(\'own\')"]').click();await p.waitForFunction(()=>!document.querySelector('#sync').disabled);};
try{
 await connect(page,cloudURL);await saved(page);await page.locator('#connect-patient-records').waitFor({state:'visible'});assert.equal(recordsGranted,false);
 const label='Open TRIM Notes to process documents',launcher=page.getByRole('button',{name:label,exact:true});
 await launcher.waitFor();assert.equal(await launcher.innerText(),'');assert.equal(await launcher.locator('svg').count(),1);
 assert.equal(await launcher.evaluate(el=>el.classList.contains('intake-attention')),false);
 const writesBeforeLaunch=writes.length;
 const launcherTip=page.locator('.app-utility [role=tooltip]:popover-open').filter({hasText:label});
 await launcher.hover();await launcherTip.waitFor();assert.equal(await launcherTip.innerText(),label);
 const tipBox=await launcherTip.boundingBox(),launcherBox=await launcher.boundingBox();
 assert.ok(tipBox.x>=0&&tipBox.x+tipBox.width<=1440&&tipBox.y>=0&&tipBox.y+tipBox.height<launcherBox.y);
 await page.mouse.move(0,0);await launcherTip.waitFor({state:'hidden'});
 await launcher.focus();await launcherTip.waitFor();await page.keyboard.press('Escape');await launcherTip.waitFor({state:'hidden'});
 await page.evaluate(()=>document.getElementById('open-laptop-notes').addEventListener('click',event=>{event.preventDefault();window.intakeLaunch=event.currentTarget.getAttribute('href');},{once:true}));
 await launcher.click();assert.equal(await page.evaluate(()=>window.intakeLaunch),'trim-notes://open');assert.equal(await page.locator('#document-intake').evaluate(dialog=>dialog.open),false);
 assert.equal(writes.length,writesBeforeLaunch);
 await page.locator('[data-section=maid]').click();await page.locator('#maid-workspace .clinic-empty').filter({hasText:'Connect patient records'}).waitFor();await page.locator('#connect-patient-records').click();assert.match(await page.locator('#patient-records-connection').innerText(),/whole Drive/);await page.locator('[data-records-cancel]').click();assert.equal(recordsGranted,false);await page.locator('#connect-patient-records').click();await page.locator('[data-records-continue]').click();await page.locator('#patient-records-connection').waitFor({state:'hidden'});assert.equal(recordsGranted,true);await page.locator('#maid-workspace tbody tr').waitFor();assert.match(await page.locator('#maid-workspace').innerText(),/Synthetic Maid/);assert.ok(!writes.includes('11WLFL5WHoIK93YaQpZUHDnLbGJzXfLB4'));rejectMaid=true;await page.locator('#maid-workspace .clinic-reload').click();await page.locator('#maid-workspace .clinic-load-status').filter({hasText:'Connect patient records'}).waitFor();assert.equal(await page.locator('#maid-workspace tbody tr').count(),1);assert.equal(await page.locator('#connect-patient-records').isVisible(),true);rejectMaid=false;await page.locator('#maid-workspace .clinic-reload').click();await page.locator('#maid-workspace .clinic-load-status').waitFor({state:'hidden'});await page.locator('[data-section=billing]').click();writes.length=0;failUpload=true;await page.locator('.patient').first().click();await page.locator('.patient-row:has(.patient.selected) [data-billing-patient-menu]').click();await page.locator('.patient-row:has(.patient.selected)').getByRole('button',{name:'Documents',exact:true}).click();
 await page.locator('[data-intake-history]').fill('Synthetic typed history — retain this original.');await page.locator('[data-intake-input]').setInputFiles({name:'synthetic.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\nsynthetic document\n%%EOF')});await page.locator('[data-intake-upload]').click();await page.locator('[data-intake-message]').filter({hasText:'503'}).waitFor();assert.equal([...files.values()].filter(f=>f.mimeType==='application/pdf').length,1);
 await page.locator('[data-intake-upload]').click();await page.locator('.intake-job').filter({hasText:'Uploaded to Drive'}).waitFor();assert.equal([...files.values()].filter(f=>f.mimeType==='application/pdf').length,1);assert.equal([...files.values()].filter(f=>f.name?.startsWith('intake-')).length,1);assert.equal(writes.length,3);const typed=[...files.values()].find(f=>f.mimeType==='text/plain');assert.ok(typed);assert.equal(await page.locator('[data-intake-history]').inputValue(),'');assert.deepEqual(files.get('ledger').data,ledger);assert.deepEqual(files.get('1AaGORl08dctBiZiLAEshmnIMJ6U_GBX3').data,roster);assert.equal(await page.locator('[data-accept-intake]').count(),0);await page.locator('[data-intake-close]').click();
 const original='%PDF-1.4\nshared source\n%%EOF';files.set('shared-document',{id:'shared-document',name:'shared-source.pdf',mimeType:'application/pdf',size:String(Buffer.byteLength(original)),raw:original,parents:['incoming']});
 await page.locator('#document-intake-queue').click();await page.locator('[data-process-incoming]').waitFor();assert.equal([...files.values()].filter(f=>f.name?.startsWith('incoming-request-')).length,0);
 failUpload=true;await page.locator('[data-process-incoming]').click();await page.locator('[data-intake-message]').filter({hasText:'503'}).waitFor();
 assert.equal([...files.values()].filter(f=>f.name?.startsWith('incoming-request-')).length,1);
 await page.locator('[data-process-incoming]').click();await page.locator('[data-incoming-status=queued]').waitFor();const requestFile=[...files.values()].find(f=>f.name?.startsWith('incoming-request-'));assert.equal(requestFile.data.files.length,1);assert.equal(requestFile.data.files[0].name,'shared-source.pdf');
 const later='%PDF-1.4\nlater document\n%%EOF';files.set('later-document',{id:'later-document',name:'later.pdf',mimeType:'application/pdf',size:String(Buffer.byteLength(later)),raw:later,parents:['incoming']});
 const processing=path.join(dir,'worker');await mkdir(path.join(processing,'Intake jobs'),{recursive:true});await mkdir(path.join(processing,'Incoming'),{recursive:true});await writeFile(path.join(processing,'Intake jobs',requestFile.name),JSON.stringify(requestFile.data));await writeFile(path.join(processing,'Incoming','shared-source.pdf'),original);await writeFile(path.join(processing,'Incoming','later.pdf'),later);
 const notes=new LocalNotesStore(processing,path.join(dir,'worker-locks')),ai={status:async()=>({planEnabled:true}),models:async()=>[{id:'synthetic'}],identifyDocuments:async()=>({documentPhns:[[person.phn]]}),analyzeDocuments:async()=>({reconciliationVersion:2,documentPhns:[[person.phn]],summaryMarkdown:'Synthetic shared-source history.',sourceSummary:'Synthetic shared source.',sourceDates:[],reviewIssues:[],followUp:[],labs:[],medicationUpdate:null}),verifyDocuments:async()=>({safeToSave:true,issues:[]})};
 const worker=new DocumentIntake({root:processing,notes,roster:async()=>roster,ledger:async()=>ledger,ai,lockRoot:path.join(dir,'request-locks')});await worker.tick();assert.equal((await worker.incomingRequests())[0].status,'completed');assert.equal(await readFile(path.join(processing,'Incoming','later.pdf'),'utf8'),later);
 const receipt=await worker.incomingResult(requestFile.data.id);files.set('receipt',{id:'receipt',name:'incoming-result-'+requestFile.data.id+'.json',mimeType:'application/json',data:receipt,parents:requestFile.parents});await page.locator('[data-refresh-incoming]').click();await page.locator('[data-incoming-status=completed]').waitFor();assert.match(await page.locator('[data-current-request]').innerText(),/1 of 1 documents completed/);assert.equal(files.get('incoming').permissions.length,2);assert.deepEqual(files.get('ledger').data,ledger);assert.deepEqual(files.get('1AaGORl08dctBiZiLAEshmnIMJ6U_GBX3').data,roster);
 assert.deepEqual(errors,[]);if(process.env.TRIM_HOSTED_BASE)await page.screenshot({path:'work/hosted-documents-verified.png',fullPage:true});console.log('PASS cloud document upload to private existing folder, binary read-back, interrupted response retry without duplication, queued local analysis and unchanged patient/billing data.');
}catch(e){console.log(await page.locator("#document-intake").innerText(),errors,writes);throw e;}finally{await browser.close();local.closeAllConnections();cloud.closeAllConnections();await Promise.all([new Promise(r=>local.close(r)),new Promise(r=>cloud.close(r))]);await rm(dir,{recursive:true,force:true});}
