import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import {mkdtemp, readFile, writeFile, rm} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createServer} from './server-fixture.mjs';
import {blankLedger} from '../public/core.mjs';

const dir=await mkdtemp(path.join(os.tmpdir(),'trim-roster-billing-'));
const rosterPath=path.join(dir,'roster.json'), billingPath=path.join(dir,'billing.json');
const patient={id:'sample',name:'Example, Morgan',room:'214',unit:'unit',palliativeFlag:true,phn:'0000000001'};
const other={id:'second',name:patient.name,room:'215',unit:'unit'};
const contacts=[{name:'Sam Example',relationship:'Son',phone:'(604) 555-0142'}];
const roster={patients:[{...patient,familyContacts:contacts}],otherPatients:[other],units:[{id:'unit',name:'DEWDNEY'}]};
for(let i=2;i<=18;i++)roster.patients.push({id:'sample-'+i,name:'Example, '+i,phn:String(i).padStart(10,'0'),unit:'unit',room:String(i)});
const ledger=blankLedger('synthetic');
await writeFile(rosterPath,JSON.stringify(roster));await writeFile(billingPath,JSON.stringify(ledger));
const server=createServer({rosterPath,billingPath,lockPath:path.join(dir,'lock'),notesPath:path.join(dir,'notes')});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,channel:'chrome'});
try {
  const page=await browser.newPage({viewport:{width:1440,height:1000},permissions:['clipboard-read','clipboard-write']});
  page.setDefaultTimeout(10000);
  await page.route('https://**/*', route=>route.abort());
  await page.goto('http://127.0.0.1:'+server.address().port+'/?section=billing');
  await page.locator('.patient').first().waitFor();
  const list=page.locator('#roster'),toggle=page.locator('#add-patient-section summary');
  const tall=await list.evaluate(el=>el.clientHeight);
  await toggle.click();await page.locator('#other-form').waitFor();
  assert.ok(tall>await list.evaluate(el=>el.clientHeight)+100);
  await toggle.click();
  const tab=page.locator('[data-section=patients]'),root=page.locator('#patients-workspace');
  const row=id=>root.locator('[data-roster-patient="'+id+'"]');
  await tab.click();
  const record=row('sample'), number=record.locator('.family-contacts');
  await number.getByRole('link').hover();
  assert.match(await root.locator('.roster-tip:popover-open').innerText(),/Sam Example · Son/);
  const search=root.locator('#roster-search');
  await page.setViewportSize({width:1440,height:600});
  const workspace=page.locator('#workspace');
  await page.mouse.move(650,400);
  await page.mouse.wheel(0,500);
  await page.waitForFunction(()=>document.querySelector('#workspace').scrollTop>200);
  const header=await page.locator('#workspace>header').boundingBox(),tabs=await root.locator('.tabs-bar').boundingBox(),box=await search.boundingBox();
  assert.ok(Math.abs(tabs.y-header.y-header.height)<1,'Roster tabs pinned below header');
  assert.ok(box.y>=tabs.y+tabs.height-1 && box.y<tabs.y+tabs.height+35,'Search pinned below roster tabs');
  await page.mouse.wheel(0,100000);
  await page.waitForFunction(()=>{const el=document.querySelector('#workspace');return el.scrollHeight-el.scrollTop-el.clientHeight<2;});
  await workspace.evaluate(el=>el.scrollTop=0);await page.setViewportSize({width:1440,height:1000});
  assert.equal(await number.getByRole('link').getAttribute('href'),'tel:6045550142');
  await record.locator('.patient-actions-toggle').click();await record.getByRole('button',{name:'Phone numbers',exact:true}).click();await page.getByRole('dialog',{name:'Phone numbers',exact:true}).getByRole('button',{name:'Edit number',exact:true}).click();
  assert.equal(await page.locator('.family-contact-dialog[open]').getByRole('link').getAttribute('href'),'tel:6045550142');
  await page.locator('.family-contact-dialog[open]').getByRole('button',{name:'Cancel'}).click();await page.getByRole('button',{name:'Close phone numbers',exact:true}).click();
  // A dialog close/viewport resize may briefly detach or hide the table during its rerender.
  // Measure the settled, visible label instead of a transient zero-sized range.
  await page.waitForFunction(()=>{
    const el=document.querySelector('#patients-workspace')?.shadowRoot.querySelector('[data-roster-patient="sample"] .pinned-unit');
    if(!el||!el.checkVisibility())return false;
    const range=document.createRange();range.selectNodeContents(el);
    return range.getClientRects().length===1&&range.getBoundingClientRect().right<=el.closest('td').getBoundingClientRect().right;
  });
  const form=page.locator('.family-contact-dialog[open]');
  async function enter(row,action,name,relationship,phone){
    await row.locator('.patient-actions-toggle').click();await row.getByRole('button',{name:'Phone numbers',exact:true}).click();await page.getByRole('dialog',{name:'Phone numbers',exact:true}).getByRole('button',{name:action==='Edit'?'Edit number':'Add number',exact:true}).click();
    await form.getByLabel('Contact name').fill(name);await form.getByLabel('Relationship').fill(relationship);
    await form.getByLabel('Phone number').fill(phone);await form.getByRole('button',{name:'Save contact'}).click();
    await form.waitFor({state:'hidden'});await page.getByRole('button',{name:'Close phone numbers',exact:true}).click();
  }
  await enter(record,'Add contact','Casey Example','Daughter','604-555-0103');
  assert.equal(JSON.parse(await readFile(rosterPath,'utf8')).patients[0].familyContacts.length,2);
  await enter(row('second'),'Add contact','Robin Example','Spouse','604-555-0168');
  await enter(row('second'),'Edit','Robin Example','Partner','604-555-0188');
  assert.equal(JSON.parse(await readFile(rosterPath,'utf8')).otherPatients[0].familyContacts[0].phone,'604-555-0188');
  // Closing the contacts panel dispatches its close event asynchronously; wait for
  // the header to finish reflecting the verified scoped save, not merely stop saving.
  await page.locator('#local-changes').filter({hasText:'Saved to folder'}).waitFor();
  assert.match(await page.locator('#local-changes').innerText(),/Saved to folder/,await page.locator('#session-status').textContent());
  await page.reload();await page.locator('.patient').first().waitFor();await tab.click();
  assert.match(await row('second').locator('.family-contacts .roster-phone').getAttribute('data-roster-tip'),/Partner/);
  await row('second').locator('.patient-actions-toggle').click();await row('second').getByRole('button',{name:'Phone numbers',exact:true}).click();await page.getByRole('dialog',{name:'Phone numbers',exact:true}).getByRole('button',{name:'Edit number',exact:true}).click();
  assert.equal(await form.getByRole('link').getAttribute('href'),'tel:6045550188');
  await form.getByRole('button',{name:'Cancel'}).click();await page.getByRole('button',{name:'Close phone numbers',exact:true}).click();
  assert.equal(JSON.parse(await readFile(rosterPath,'utf8')).patients[0].familyContacts.length,2);
  // Closing the dialog restores the menu trigger and can briefly replace the row.
  await record.locator('.patient-actions-toggle').waitFor({state:'visible'});
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  for (const label of ['Open billing','Billing history']) {
    const action = record.getByRole('button',{name:label,exact:true});
    await action.focus();
    assert.equal(await root.locator('.roster-tip:popover-open').innerText(),label==='Billing history'?'No billing recorded':label);
    assert.equal(await action.locator('svg').isVisible(),true);
  }
  for(const [id,key] of [['second','roster:second'],['sample','phn:0000000001']]){
    await row(id).getByRole('button',{name:'Open billing',exact:true}).click();
    await page.locator('#billing #editor h2').waitFor();
    assert.equal(await page.locator('.patient.selected').getAttribute('data-patient'),key);
    assert.match(await page.locator('#editor h2').innerText(),/Example, Morgan/);
    assert.equal(await page.locator('#billing').getAttribute('data-mode'),'concern');
    await tab.click();
  }
  assert.deepEqual(JSON.parse(await readFile(billingPath,'utf8')),ledger);
  await root.locator('#add-patient > summary').click();
  const name=root.locator('#in-name');
  await page.evaluate(()=>navigator.clipboard.writeText('O’NEIL,ÉLISE-MARIE'));
  await name.focus();await name.press('Control+v');
  assert.equal(await name.inputValue(),'O’Neil, Élise-Marie');
  for(const [field,value] of Object.entries({'in-phn':'0000000999','in-ava':'123999','in-room':'221','in-codes':'401'})){
    await root.locator('#'+field).fill(value);
  }
  await root.locator('#in-unit').selectOption('unit');
  await root.getByRole('button',{name:'Add',exact:true}).click();
  const added=root.locator('[data-roster-patient]').filter({hasText:'O’Neil, Élise-Marie'});
  await added.locator('.patient-actions-toggle').click();
  await added.getByRole('button',{name:'Edit patient',exact:true}).click();
  const editName=root.locator('.roster-edit').getByLabel('Name',{exact:true});
  await editName.fill('DE VERA, ANNE-MARIE');
  await editName.press('Tab');assert.equal(await editName.inputValue(),'De Vera, Anne-Marie');
  await root.locator('.roster-edit').getByRole('button',{name:'Save',exact:true}).click();
  await page.locator('#sync:not([disabled])').click();
  await page.locator('#local-changes').filter({hasText:'Saved to folder'}).waitFor();
  const savedRoster=JSON.parse(await readFile(rosterPath,'utf8'));
  assert.equal(savedRoster.patients.find(p=>p.phn==='0000000999').name,'De Vera, Anne-Marie');
  console.log('PASS visible family contacts, clipboard, ZAC call target, edit/save/reload, unit label, space for results and same-name billing navigation for both roster types.');
} finally {
  await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));await rm(dir,{recursive:true,force:true});
}
