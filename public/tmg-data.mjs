import {fullPatientName} from './patient-names.mjs?v=20261130-names2';
import {avaChartUrl} from './patient-links.mjs';

export const tmgFileId = '10L8_3EGbTBi8o_dK1eBZ4hi8Kw9HCQKX';
const localPath = '/api/tmg/roster';
const remote = 'https://www.googleapis.com/drive/v2/files/' + tmgFileId;
export function validDay(day) {
  return typeof day === 'string' && /^\d{4}-\d\d-\d\d$/.test(day) &&
    Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0,10) === day &&
    day <= new Date().toISOString().slice(0,10);
}
export function validateTmg(data) {
  if (data?.clinic !== 'tmg' || data.schemaVersion !== 1 || !validDay(data.panel?.asOf) ||
      !Number.isSafeInteger(data.revision) || data.revision < 1 || !Array.isArray(data.patients) ||
      !data.patients.length || !/^[a-f0-9]{64}$/.test(data.panel.sha256)) throw Error('Invalid TMG roster.');
  const ids = new Set();
  let count = 0;
  for (const p of data.patients) {
    if (!p || typeof p.name !== 'string' || !p.name.trim() || typeof p.ava !== 'string' ||
        !avaChartUrl(p) || p.ava !== p.ava.trim() || ids.has(p.ava) || !validDay(p.dob) ||
        (p.phn !== null && (typeof p.phn !== 'string' || !/^\d{10}$/.test(p.phn))) ||
        !['active','history'].includes(p.status) || !['panel','manual'].includes(p.source)) {
      throw Error('TMG contains an invalid record or duplicate Ava number.');
    }
    ids.add(p.ava);
    if (p.source === 'panel' && p.status === 'active') count++;
  }
  if (count !== data.panel.count || !count) throw Error('Incomplete TMG panel.');
  return data;
}
export function addTmgPatient(roster,input) {
  validateTmg(roster);
  const name = fullPatientName(input), dob = String(input.dob || '');
  const phn = String(input.phn || '').replace(/[\s-]/g,''), ava = String(input.ava || '').trim();
  if (!name || name.length > 160 || !validDay(dob) || !/^\d{10}$/.test(phn) || !avaChartUrl({ava}))
    throw Error('Enter the full name, birth date, ten-digit PHN and a 6–10 digit Ava number.');
  if (roster.patients.some(p => p.ava === ava || p.phn === phn))
    throw Error('This Ava number or PHN is already in TMG. Check active and historical records.');
  const patient = {name,ava,phn,dob,status:'active',source:'manual'};
  return validateTmg({...roster,revision:roster.revision+1,patients:[...roster.patients,patient]});
}
export async function readTmg(adapter) {
  if (adapter.mode === 'local') {
    const saved = await adapter.request(localPath);
    validateTmg(saved.roster);
    return saved;
  }
  const before = await adapter.request(remote+'?fields=id,etag');
  const roster = validateTmg(await adapter.request(remote+'?alt=media'));
  const after = await adapter.request(remote+'?fields=id,etag');
  if (!before.etag || before.etag !== after.etag) throw Error('TMG changed while loading. Reload the roster.');
  return {roster,etag:after.etag};
}
export async function saveTmg(adapter,snapshot,input) {
  if (!snapshot?.etag) throw Error('Reload TMG before adding a patient.');
  const roster = addTmgPatient(snapshot.roster,input);
  const headers = {'Content-Type':'application/json','If-Match':snapshot.etag};
  if (adapter.mode === 'local') {
    await adapter.request(localPath,{method:'POST',headers,body:JSON.stringify(input)});
  } else {
    await adapter.request('https://www.googleapis.com/upload/drive/v2/files/'+tmgFileId+'?uploadType=media',
      {method:'PUT',headers,body:JSON.stringify(roster,null,2)+'\n'});
  }
  const saved = await readTmg(adapter);
  if (JSON.stringify(saved.roster) !== JSON.stringify(roster)) throw Error('Check the saved TMG roster before retrying.');
  return saved;
}
