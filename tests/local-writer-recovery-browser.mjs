import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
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
const cloudURL=`http://127.0.0.1:${cloud.address().port}/trim-manager/public/`,localURL=`http://127.0.0.1:${local.address().port}/?connection=cloud`;
const files=new Map([['1AaGORl08dctBiZiLAEshmnIMJ6U_GBX3',{id:'1AaGORl08dctBiZiLAEshmnIMJ6U_GBX3',name:'trim-patients-data.json',data:structuredClone(roster),version:0}],['ledger',{id:'ledger',name:'trim-billing-data-v1.json',data:structuredClone(ledger),version:0}]]);
let n=0,failNextBilling=false;const writes=[],errors=[];
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1440,height:1000}});
await context.route('https://accounts.google.com/gsi/client',r=>r.fulfill({contentType:'text/javascript',body:'globalThis.google={accounts:{oauth2:{initTokenClient:config=>({requestAccessToken:()=>{globalThis.oauthRequest={prompt:config.prompt,login_hint:config.login_hint};config.callback({access_token:"synthetic"});}})}}};'}));
await context.route('https://www.googleapis.com/**',async route=>{
 const req=route.request(),u=new URL(req.url()),method=req.method(),id=u.pathname.split('/').at(-1);let data={},status=200;
 if(u.pathname==='/drive/v3/about')data={user:{emailAddress:'synthetic@example.test'}};
 else if(u.pathname.includes('/upload/drive/v2/files/')){const file=files.get(id);if(id==='ledger'&&failNextBilling){failNextBilling=false;status=503;}else if(req.headers()['if-match']!==`"v${file.version}"`)status=412;else{file.data=JSON.parse(req.postData());file.version++;writes.push(id);data={id};}}
 else if(u.pathname.includes('/upload/drive/v3/files')){const chunks=req.postData().split('\r\n\r\n'),meta=JSON.parse(chunks[1].split('\r\n--')[0]),body=chunks[2].split('\r\n--')[0];data={id:'generated'+(++n),...meta,version:0,data:JSON.parse(body)};files.set(data.id,data);}
 else if(u.pathname==='/drive/v2/files')data={items:[{id:'ledger'}]};
 else if(u.pathname==='/drive/v3/files'&&method==='POST'){data={id:'folder'+(++n),...JSON.parse(req.postData()),permissions:[{role:'owner',type:'user'}]};files.set(data.id,data);}
 else if(u.pathname==='/drive/v3/files'){const q=u.searchParams.get('q')||'',values=[...files.values()].filter(f=>!f.trashed);let found;if(q.includes('appProperties has'))found=values.filter(f=>f.appProperties?.source==='ledger'&&f.mimeType==='application/vnd.google-apps.folder');else if(q.includes("name = 'TRIM Snapshots'"))found=values.filter(f=>f.name==='TRIM Snapshots');else {const parent=q.match(/^'([^']+)'/)?.[1],name=q.match(/name = '([^']+)'/)?.[1];found=values.filter(f=>f.parents?.includes(parent)&&(!name||f.name===name));}data={files:found};}
 else {const file=files.get(id);if(!file)status=404;else if(method==='PATCH'){Object.assign(file,JSON.parse(req.postData()));data=file;}else if(u.searchParams.get('alt')==='media')data=file.data;else data={...file,etag:`"v${file.version}"`};}
 await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
});
const page=await context.newPage(),laptop=await context.newPage();for(const p of [page,laptop]){p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());}
const connect=async(p,url)=>{await p.goto(url);await p.locator('#connect').click();await p.locator('#cloud-connect').click();await p.locator('#workspace').waitFor({state:'visible'});};
const saved=p=>p.locator('#local-changes').filter({hasText:'Saved to Drive'}).waitFor();
const patients=p=>p.locator('#patients-workspace');
const editRoom=async(p,value)=>{await p.locator('[data-section=patients]').click();await patients(p).locator('#patient-actions-own').evaluate(e=>e.showPopover());await patients(p).locator('[data-click="startEdit(\'own\')"]').click();await patients(p).locator('#er-own').fill(value);await patients(p).locator('[data-click="saveEdit(\'own\')"]').click();await p.waitForFunction(()=>!document.querySelector('#sync').disabled);};
context.setDefaultTimeout(10000);context.setDefaultNavigationTimeout(10000);
try{
 console.log('Testing protected local save and retained cloud recovery.');
 // A foreign local writer must stay protected, but its pending plan can move
 // through the verified cloud adapter without discarding or creating charges.
 const repairRoster=structuredClone(files.get('1AaGORl08dctBiZiLAEshmnIMJ6U_GBX3').data);
 const newcomer={...person,id:'new',phn:'0000000002',ava:'123457',name:'SYNTHETIC, New',newPanelPatient:true,panelAddedDate:today()};repairRoster.patients.push(newcomer);
 files.get('1AaGORl08dctBiZiLAEshmnIMJ6U_GBX3').data=repairRoster;
 const repairLedger=files.get('ledger').data;repairLedger.localWriter='another-computer';
 const chargesBefore=JSON.stringify(repairLedger.entries);
 await writeFile(rosterPath,JSON.stringify(repairRoster));await writeFile(billingPath,JSON.stringify(repairLedger));
 const repair=await context.newPage();repair.on('dialog',d=>d.accept());
 await repair.goto('http://127.0.0.1:'+local.address().port+'/?section=billing');await repair.waitForFunction(()=>!document.querySelector('#sync').disabled);
 await repair.locator('#sync').click();await repair.locator('#session-status').filter({hasText:'another local preview computer'}).waitFor({state:'attached'});
 assert.equal(JSON.parse(await readFile(billingPath,'utf8')).localWriter,'another-computer');
 await repair.locator('#conflict-connect').click();await repair.locator('#cloud-connect').click();
 await repair.waitForFunction(()=>!document.querySelector('#connection-dialog').hasAttribute('aria-busy'));
 assert.equal(await repair.locator('#connection-dialog').isVisible(),false,await repair.locator('#connection-error').textContent());
 await repair.locator('#connection-dialog').waitFor({state:'hidden'});await repair.waitForFunction(()=>!document.querySelector('#sync').disabled);
 await repair.locator('#sync').click();await saved(repair);
 assert.ok(files.get('ledger').data.newPatientStarts['phn:'+newcomer.phn]);assert.equal(JSON.stringify(files.get('ledger').data.entries),chargesBefore);
 assert.equal(JSON.parse(await readFile(billingPath,'utf8')).newPatientStarts?.['phn:'+newcomer.phn],undefined);
 await repair.reload();await repair.locator('#connect').filter({hasText:'Continue with Google'}).waitFor();
 await repair.locator('#connect').click();await repair.locator('#cloud-connect').click();await saved(repair);
 await repair.close();
 console.log('PASS local writer guard preserved, exact error displayed, pending plan retained through cloud connection, unchanged charges, and remembered connection.');
}finally{await browser.close();for(const s of [cloud,local]){s.closeAllConnections();await new Promise(r=>s.close(r));}await rm(dir,{recursive:true,force:true});}
