import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

// Fake Google permissions and accounts. All data stays inside this synthetic page.
const browser=await chromium.launch({channel:'chrome',headless:true});
const origin='https://rmanocha85.github.io/trim-manager/public/';
try {
  const page=await browser.newPage();
  page.setDefaultTimeout(9000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
    if(!route.request().url().startsWith(origin))return route.abort();
    const name=new URL(route.request().url()).pathname.split('/').pop();
    if(!name)return route.fulfill({contentType:'text/html',body:'<div id="workspace"><section id="tmg-workspace"></section><button id="find-patient">Find</button></div>'});
    if(!/^[\w-]+\.mjs$/.test(name))return route.abort();
    const body=process.env.TRIM_ASSET_BASE?await (await fetch(route.request().url())).text():await readFile(new URL('../public/'+name,import.meta.url),'utf8');
    return route.fulfill({contentType:'text/javascript',body});
  });
  await page.goto(origin);
  await page.evaluate(async()=>{
    const {directoryUI}=await import('./directory-ui.mjs?v=20261217-directory1');
    const {tmgFileId}=await import('./tmg-data.mjs?v=20261217-directory1');
    const make=(name,ava)=>({clinic:'tmg',schemaVersion:1,revision:1,panel:{count:1,asOf:'2026-01-01',sha256:'a'.repeat(64)},
      patients:[{name,ava,dob:'1977-06-07',phn:'0000000123',status:'active',source:'panel'}]});
    let granted=false,delay=false,finish;
    const first=make('Example, Alpha','1234567'),second=make('Example, Beta','1234568');
    window.calls=0;
    const account=(accountEmail,data)=>({accountEmail,hostedAccess:{},mode:'cloud',async request(url,options={}){
      if(!url.includes(tmgFileId)||options.method)throw Error('Expected a read of the selected file.');
      window.calls++;
      if(!granted)throw Object.assign(Error('Link required'),{status:404});
      if(delay&&url.includes('alt=media'))await new Promise(resolve=>finish=resolve);
      return url.includes('alt=media')?data:{etag:'ok'};
    }});
    let adapter=account('a@example.test',first);
    const ui=directoryUI({connection:()=>adapter,onChange:()=>{},sources:()=>({trim:{patients:[]}}),
      link:async(id,reload)=>{if(id!==tmgFileId)throw Error();granted=true;await reload();}});
    await ui.refresh();
    window.switchAccount=async()=>{
      delay=true;const old=ui.refresh();
      while(!finish)await Promise.resolve();
      delay=false;adapter=account('b@example.test',second);
      await ui.refresh();finish();await old;
    };
    window.deny=async()=>{granted=false;await ui.refresh();};
  });
  const tmg=page.locator('#tmg-workspace'),search=tmg.locator('input');
  await tmg.locator('[data-link]').click();
  await tmg.getByText('1 active',{exact:false}).waitFor();
  await search.fill('example');
  assert.match(await tmg.locator('tbody').innerText(),/Alpha/);
  await page.evaluate(()=>window.switchAccount());
  assert.match(await tmg.locator('tbody').innerText(),/Beta/);
  assert.doesNotMatch(await tmg.innerText(),/Alpha/);
  const count=await page.evaluate(()=>window.calls);
  await page.locator('#find-patient').click();
  const finder=page.locator('#patient-finder');
  await finder.locator('input').pressSequentially('example');
  assert.match(await finder.innerText(),/incomplete/);
  assert.match(await finder.locator('tbody').innerText(),/Beta/);
  assert.equal(await page.evaluate(()=>window.calls),count);
  await page.evaluate(()=>window.deny());
  assert.doesNotMatch(await page.locator('body').innerText(),/Alpha|Beta/);
  assert.ok(await tmg.locator('[data-link]').isVisible());
  assert.deepEqual(errors,[]);
  console.log('PASS file-specific linking, delayed account switch, session-only search, unavailable sources and revoked access.');
} finally {await browser.close();}
