// Synthetic records only. Exercises the real local JSON writer and shared cloud-facing UI.
import assert from 'node:assert/strict';import {mkdtemp,writeFile,readFile,mkdir,rm} from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import {chromium} from 'playwright';
import {createServer} from './server-fixture.mjs';import {blankLedger} from '../public/core.mjs';import {pacificDate} from '../public/oat-schedule.mjs';
const testDate="2026-11-26";
const dir=await mkdtemp(path.join(os.tmpdir(),'oat-ava-')),rosterPath=path.join(dir,'roster.json'),billingPath=path.join(dir,'billing.json'),oatPath=path.join(dir,'oat-fh-roster.json'),purplePath=path.join(dir,'oat-purple-roster.json');
const patients=[{id:'one',name:'Example, Alex',phn:'0000000001',dob:'1980-01-01',ava:null,status:'active',phone:'604-555-0101',alternatePhns:[{phn:'0000000009'}]},{id:'two',name:'Sample, Robin',phn:'0000000002',ava:'1234568',status:'active'},{id:'old',name:'History, Taylor',phn:'0000000003',ava:null,status:'history'}];
const clinicDays=[{date:testDate,appointments:[{id:'a',time:'09:00',patientId:'one',sourcePhn:'0000000009'},{id:'b',time:'09:20',patientId:'two'},{id:'c',time:'09:40',patientId:'old',finished:true}]}],oat={schemaVersion:1,clinic:'oat-fh',patients,clinicDays},purple={...oat,clinic:'oat-purple'};
const trim=JSON.stringify({patients:[],otherPatients:[],removedPatients:[],units:[],billingDates:[]}),ledger=JSON.stringify(blankLedger('oat-ava-test'));
await Promise.all([writeFile(rosterPath,trim),writeFile(billingPath,ledger),writeFile(oatPath,JSON.stringify(oat)),writeFile(purplePath,JSON.stringify(purple)),mkdir('work',{recursive:true})]);
const server=createServer({rosterPath,billingPath,oatPath,purplePath,lockPath:path.join(dir,'lock')});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:1440,height:1000}});page.setDefaultTimeout(12000);const errors=[];let posts=0;page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.method()==='POST'&&/\/api\/oat-(fh|purple)\/roster$/.test(r.url()))posts++;});await page.route('https://**/*',r=>r.abort());
if(process.env.TRIM_ASSET_BASE)await page.route('**/*',async route=>{const u=new URL(route.request().url());if(u.hostname==='127.0.0.1'&&!u.pathname.startsWith('/api/')&&(u.pathname==='/'||/\.(mjs|css|html|svg|ico)$/.test(u.pathname))){const res=await fetch(process.env.TRIM_ASSET_BASE+(u.pathname==='/'?'index.html':u.pathname.slice(1))+u.search);assert.ok(res.ok);await route.fulfill({status:200,contentType:res.headers.get('content-type'),body:Buffer.from(await res.arrayBuffer())});}else await route.fallback();});
const origin=`http://127.0.0.1:${server.address().port}`,read=async file=>JSON.parse(await readFile(file,'utf8'));
try{
  await page.clock.setFixedTime(new Date('2026-11-26T20:00:00Z'));
  for(const [clinic,file,other] of [['oat-fh',oatPath,purplePath],['oat-purple',purplePath,oatPath]]){
    const beforeOther=await readFile(other,'utf8'),before=await readFile(file,'utf8');
    await page.goto(origin+'/?section='+clinic);const host=page.locator('#'+clinic+'-workspace'),panel=host.locator('[data-oat-patients]'),schedule=host.locator('.oat-schedule-table'),dialog=host.getByRole('dialog',{name:'Edit patient',exact:true}),input=dialog.getByRole('textbox',{name:'Ava EMR number',exact:true});
    await host.getByRole('button',{name:'Choose clinic date'}).click();await host.locator('.oat-calendar [data-date="'+testDate+'"]').click();
    assert.deepEqual(await schedule.locator('th').allTextContents(),['Time','Finished','Patient','PHN','Phone','Actions']);
    assert.equal(await schedule.getByRole('button',{name:/Ava EMR number/}).count(),0,'Ava editing is available only through the patient actions menu');
    for(const width of [1440,390]){
      await page.setViewportSize({width,height:1000});
      const boxes=await schedule.locator('tbody tr').evaluateAll(rows=>rows.map(row=>{const phone=row.querySelector('.roster-phone').getBoundingClientRect(),more=row.querySelector('.clinic-phone-edit').getBoundingClientRect();return {right:more.right,phoneY:phone.y+phone.height/2,moreY:more.y+more.height/2,width:more.width};}));
      assert.ok(boxes.every(b=>Math.abs(b.phoneY-b.moreY)<1&&Math.abs(b.right-boxes[0].right)<1&&b.width>=36),'Phone and dots align on each row and down the table '+JSON.stringify(boxes));
    }
    await page.setViewportSize({width:1440,height:1000});
    await page.screenshot({path:'work/oat-controls-'+clinic+'-synthetic.png'});
    assert.equal(await schedule.getByRole('link',{name:/Call Example, Alex/}).getAttribute('href'),'tel:6045550101');
    const phoneDialog=host.locator('.clinic-remove-dialog');
    await schedule.getByRole('button',{name:'Actions for Example, Alex',exact:true}).click();
    assert.equal(await host.locator('.oat-actions-menu button svg').count(),3);
    await host.getByRole('button',{name:'Edit phone…',exact:true}).click();assert.equal(await phoneDialog.getByRole('textbox',{name:'Phone number',exact:true}).inputValue(),'604-555-0101');await phoneDialog.getByRole('button',{name:'Cancel',exact:true}).click();
    await schedule.getByRole('button',{name:'Actions for Example, Alex',exact:true}).click();await host.getByRole('button',{name:'Edit patient',exact:true}).click();
    await dialog.waitFor();assert.equal(await input.inputValue(),'');assert.match(await dialog.locator('.ava-patient-identity').innerText(),/PHN: 0000000001/);assert.equal(await dialog.locator('.ava-patient-name').innerText(),'Example, Alex');
    await input.fill('1234570');await dialog.getByRole('button',{name:'Cancel',exact:true}).click();assert.equal(await readFile(file,'utf8'),before);
    await schedule.getByRole('button',{name:'Actions for Example, Alex',exact:true}).click();await host.getByRole('button',{name:'Edit patient',exact:true}).click();
    const beforePosts=posts;await input.fill('1234568');await dialog.getByRole('button',{name:'Save patient',exact:true}).click();await dialog.getByRole('alert').filter({hasText:'already assigned'}).waitFor();assert.equal(posts,beforePosts);assert.equal(await readFile(file,'utf8'),before);
    await input.fill('abc');await dialog.getByRole('button',{name:'Save patient',exact:true}).click();assert.equal(await input.evaluate(el=>el.checkValidity()),false);assert.equal(posts,beforePosts);
    await input.fill('1234570');await dialog.getByRole('button',{name:'Save patient',exact:true}).click();await dialog.waitFor({state:'hidden'});assert.equal(await schedule.getByRole('link',{name:'Open Ava chart for Example, Alex',exact:true}).getAttribute('href'),'https://www.avaemr.ca/patients/1234570');assert.equal(posts,beforePosts+1);
    await host.getByRole('button',{name:'Active patients',exact:true}).click();await panel.getByRole('button',{name:'Actions for Example, Alex',exact:true}).click();await host.getByRole('button',{name:'Edit patient',exact:true}).click();assert.equal(await input.inputValue(),'1234570');
    await input.fill('7654321');await dialog.getByRole('button',{name:'Save patient',exact:true}).click();await dialog.waitFor({state:'hidden'});assert.equal(await panel.getByRole('link',{name:'Open Ava chart for Example, Alex',exact:true}).getAttribute('href'),'https://www.avaemr.ca/patients/7654321');
    await page.reload();await host.getByRole('button',{name:'Active patients',exact:true}).click();await panel.getByRole('link',{name:'Open Ava chart for Example, Alex',exact:true}).waitFor();assert.equal(await panel.getByRole('link',{name:'Open Ava chart for Example, Alex',exact:true}).getAttribute('href'),'https://www.avaemr.ca/patients/7654321');
    await host.getByRole('button',{name:'Patient history',exact:true}).click();await panel.getByRole('button',{name:'Actions for History, Taylor',exact:true}).click();await host.getByRole('button',{name:'Edit patient',exact:true}).click();await input.fill('1234571');await dialog.getByRole('button',{name:'Save patient',exact:true}).click();await dialog.waitFor({state:'hidden'});assert.equal(await panel.getByRole('link',{name:'Open Ava chart for History, Taylor',exact:true}).getAttribute('href'),'https://www.avaemr.ca/patients/1234571');
    await host.getByRole('button',{name:'Schedule',exact:true}).click();await host.getByRole('button',{name:'Choose clinic date'}).click();await host.locator('.oat-calendar [data-date="'+testDate+'"]').click();if(clinic==='oat-purple')await host.locator('.oat-completed summary').click();assert.equal(await host.locator('[data-appointment=c]').getByRole('link',{name:'Open Ava chart for History, Taylor',exact:true}).getAttribute('href'),'https://www.avaemr.ca/patients/1234571');
    await host.locator('[data-appointment=c]').getByRole('button',{name:'Actions for History, Taylor',exact:true}).click();await host.getByRole('button',{name:'Edit patient',exact:true}).click();assert.equal(await input.inputValue(),'1234571');await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
    const saved=await read(file);assert.equal(saved.patients[2].status,'history');assert.equal(saved.patients.length,3);assert.deepEqual(saved.clinicDays,clinicDays);
    for(let i=0;i<patients.length;i++){const p={...saved.patients[i]};for(const key of ['ava','avaHistory','avaUpdatedAt','updatedAt'])delete p[key];const expected={...patients[i]};delete expected.ava;assert.deepEqual(p,expected);}
    assert.equal(await readFile(other,'utf8'),beforeOther,'Only this clinic changes');
    await host.getByRole('button',{name:'Active patients',exact:true}).click();await panel.getByRole('button',{name:'Actions for Example, Alex',exact:true}).click();await host.getByRole('button',{name:'Edit patient',exact:true}).click();
    for(const width of [1440,390]){await page.setViewportSize({width,height:940});const box=await dialog.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width);await page.screenshot({path:'work/oat-ava-'+clinic+'-'+width+'-synthetic.png'});}await page.setViewportSize({width:1440,height:1000});
    const concurrent=await read(file);concurrent.patients[0].ava='1234599';await writeFile(file,JSON.stringify(concurrent));await input.fill('7654322');await dialog.getByRole('button',{name:'Save patient',exact:true}).click();await dialog.getByRole('alert').filter({hasText:'changed elsewhere'}).waitFor();assert.deepEqual(await read(file),concurrent);await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
    await panel.getByRole('button',{name:/^Reload OAT/}).click();await panel.getByRole('link',{name:'Open Ava chart for Example, Alex',exact:true}).waitFor();
    await panel.getByRole('button',{name:'Actions for Example, Alex',exact:true}).click();await host.getByRole('button',{name:'Edit patient',exact:true}).click();assert.equal(await input.inputValue(),'1234599');
    await page.route('**/api/'+clinic+'/roster',r=>r.request().method()==='POST'?r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Synthetic save unavailable'})}):r.continue());
    await input.fill('7654322');await dialog.getByRole('button',{name:'Save patient',exact:true}).click();await dialog.getByRole('alert').filter({hasText:'Synthetic save unavailable'}).waitFor();assert.deepEqual(await read(file),concurrent);assert.equal(await dialog.isVisible(),true);await dialog.getByRole('button',{name:'Cancel',exact:true}).click();await page.unroute('**/api/'+clinic+'/roster');
    await host.getByRole('button',{name:'Schedule',exact:true}).click();
    await host.locator('[data-calendar]').click();
    await host.locator('.oat-calendar [data-date="'+testDate+'"]').click();
    const flagged=schedule.locator('[data-appointment=b]');
    await flagged.locator('.name-flag').focus();
    await page.keyboard.press('Enter');
    const reminder=host.getByRole('dialog',{name:'Patient reminder'});
    await reminder.locator('textarea').fill('Call Friday');
    await reminder.getByRole('button',{name:'Save flag'}).click();
    await flagged.locator('.name-flag[aria-pressed=true]').waitFor();
    assert.equal(await schedule.locator('tbody tr').first().getAttribute('data-appointment'),'a');
    await page.screenshot({path:'work/'+clinic+'-reminders.png'});
    await host.getByRole('button',{name:'Active patients',exact:true}).click();
    const top=panel.locator('tbody tr').first();
    assert.equal(await top.locator('.identity-name').innerText(),'Sample, Robin');
    await top.locator('.clinic-phone-edit').click();
    await host.getByRole('button',{name:'Edit patient',exact:true}).click();
    await dialog.getByLabel('Full name').fill('Sample, Robin Marie');
    await dialog.getByLabel('Preferred name').fill('Rob');
    await dialog.getByLabel('Date of birth').fill('1985-01-02');
    await dialog.getByRole('button',{name:'Save patient'}).click();
    await top.locator('.identity-name').filter({hasText:'Sample, Robin (Rob)'}).waitFor();
    const changed=(await read(file)).patients[1];
    assert.equal(changed.name,'Sample, Robin Marie');
    assert.equal(changed.dob,'1985-01-02');
    assert.equal(changed.reminder.text,'Call Friday');
    assert.equal(await readFile(other,'utf8'),beforeOther);
  }
  assert.equal(await readFile(rosterPath,'utf8'),trim);assert.equal(await readFile(billingPath,'utf8'),ledger);assert.deepEqual(errors,[]);
  console.log('PASS both OAT clinics: add/edit Ava via schedule, active and history menus; verified JSON and links after reload; cancel, invalid/duplicate rejection, stale edits, save failure, responsive dialog and preserved appointments.');
}catch(error){console.error('Browser errors:',errors);await page.screenshot({path:'work/oat-ava-failure.png'});throw error;}
finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));assert.equal(path.dirname(path.resolve(dir)),path.resolve(os.tmpdir()));await rm(dir,{recursive:true,force:true});}
