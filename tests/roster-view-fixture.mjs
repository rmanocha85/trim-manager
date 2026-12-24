import assert from 'node:assert/strict';
import path from 'node:path';
import {readFile,readdir} from 'node:fs/promises';

export async function selectRosterView(page,view){
  const root=page.locator('#patients-workspace');
  if(view==='all-patients'){
    if(await root.locator('#roster-all').isVisible())await root.locator('#roster-all').click();
    return;
  }
  const names={patients:'My Patients','other-patients':'Other Patients',removed:'Removed Patients'};
  const more=root.locator('#roster-more');
  if(!(await more.evaluate(el=>el.open)))await more.locator('summary').click();
  await more.getByRole('button',{name:names[view],exact:true}).click();
  assert.equal(await more.evaluate(el=>el.open),false);
}

// The browser no longer opens snapshots. Verify the test server's daily copy
// directly, including that repeated saves did not replace the initial state.
export async function dailyRosterCopy(dir){
  const folder=path.join(dir,'roster-snapshots');
  const names=await readdir(folder);
  assert.equal(names.length,1);
  const copy=JSON.parse(await readFile(path.join(folder,names[0]),'utf8'));
  assert.equal(copy.snapshotDate,names[0]);
  return copy;
}
