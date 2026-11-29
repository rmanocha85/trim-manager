import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
const root=path.resolve('public'),calls=[],errors=[];
let session='synthetic-first',offline=false,batch;
const server=http.createServer(async(req,res)=>{
 const u=new URL(req.url,'http://test');calls.push([req.method,u.pathname]);res.setHeader('Cache-Control','no-store');
 const json=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data));};
 if(u.pathname==='/api/connect')return json(200,{csrf:session});
 if(u.pathname.startsWith('/api/')){
  if(req.headers['x-trim-session']!==session)return json(401,{error:'Connect this laptop first.'});
  if(u.pathname==='/api/intake/incoming'&&req.method==='POST'){
   let payload='';for await(const chunk of req)payload+=chunk;
   batch={...JSON.parse(payload),files:[{name:'one.pdf'},{name:'two.pdf'}],issues:[],items:[],status:'queued',createdAt:new Date().toISOString(),message:'Queued'};
   return json(200,batch);
  }
  if(u.pathname==='/api/intake'&&req.method==='GET')return json(offline?503:200,offline?{error:'Synthetic service unavailable'}:{jobs:[],requests:batch?[batch]:[],service:{}});
  return json(405,{error:'Writes forbidden in session test'});
 }
 if(u.pathname==='/'){res.writeHead(200,{'Content-Type':'text/html'});return res.end('<!doctype html><main><textarea aria-label="Synthetic draft"></textarea></main><div class="app-utility"></div>');}
 const file=u.pathname.slice(1);if(!/^[-a-z0-9.]+$/.test(file))return json(404,{});
 try{res.writeHead(200,{'Content-Type':'text/javascript'});res.end(await readFile(path.join(root,file)));}catch{res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage();page.setDefaultTimeout(6000);page.on('pageerror',e=>errors.push(e.message));await page.route('https://**/*',r=>r.abort());
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.evaluate(async()=>{const {documentIntakeUI}=await import('./intake-ui.mjs');const {LocalAdapter}=await import('./adapters.mjs?v=20261113-combined1');const adapter=new LocalAdapter();globalThis.intake=documentIntakeUI({state:()=>({adapter,ledger:{datasetId:'synthetic-session'},people:[]}),notes:{}});});
 const indicator=page.locator('#document-intake-queue'),message=page.locator('[data-intake-message]');
 const loaded=page.waitForResponse(r=>r.url().endsWith('/api/intake'));await indicator.click();await loaded;await page.getByText('No documents in this queue.',{exact:true}).waitFor();assert.equal(await message.innerText(),'');assert.equal(calls.filter(([,u])=>u==='/api/connect').length,1);
 const refresh=async()=>{await page.locator('[data-refresh-incoming]').click();await page.waitForFunction(()=>!document.querySelector('[data-refresh-incoming]').disabled);};
 session='synthetic-restarted';await refresh();
 assert.equal(await message.innerText(),'');assert.equal(await indicator.innerText(),'Document intake');assert.equal(calls.filter(([,u])=>u==='/api/connect').length,2);
 offline=true;await refresh();assert.equal(await message.innerText(),'Synthetic service unavailable');assert.match(await indicator.innerText(),/connection needed/);
 offline=false;await refresh();assert.equal(await message.innerText(),'');assert.equal(await indicator.innerText(),'Document intake');
 assert.equal(calls.filter(([,u])=>u==='/api/connect').length,2);assert.deepEqual(errors,[]);assert.equal(calls.some(([m,u])=>m!=='GET'&&u!=='/api/connect'),false);
 console.log('PASS intake recovers its stale local session without a page reload, distinguishes service outages, and performs no patient, billing, upload or AI writes.');
 const panel=page.locator('#document-intake');
 await page.locator('[data-process-incoming]').click();
 await page.waitForFunction(()=>document.querySelector('#document-intake-queue').textContent.includes('0 of 2'));
 await page.locator('[data-intake-close]').click();
 batch.status='processing';batch.items=[{name:'one.pdf',status:'completed'},{name:'two.pdf',status:'processing'}];
 await page.evaluate(()=>intake.refreshQueue());
 assert.match(await indicator.innerText(),/1 of 2 processed/);
 assert.equal(await panel.isVisible(),false);
 await page.getByLabel('Synthetic draft').fill('Keep editing');
 batch.status='completed';batch.items[1].status='completed';batch.message='2 of 2 documents completed.';
 await page.evaluate(()=>intake.refreshQueue());
 assert.equal(await panel.isVisible(),false);
 await page.getByLabel('Synthetic draft').press('Tab');
 await page.evaluate(()=>intake.refreshQueue());
 await panel.locator('[data-current-request] [data-incoming-status=completed]').waitFor();
 assert.equal(await page.getByLabel('Synthetic draft').inputValue(),'Keep editing');
 await page.locator('[data-intake-close]').click();
 await page.waitForFunction(()=>document.querySelector('#document-intake-queue').textContent==='Document intake');
 await page.evaluate(()=>intake.refreshQueue());assert.equal(await panel.isVisible(),false);
 assert.equal(calls.filter(([m,u])=>m==='POST'&&u==='/api/intake/incoming').length,1);
 assert.deepEqual(errors,[]);
 console.log('PASS two-file footer progress, deferred completion while editing, one-time result and no resubmission.');

}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
