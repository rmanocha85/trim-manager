import {fullPatientName} from './patient-names.mjs?v=20261130-names2';
import {applyContactField} from './contact-fields.mjs?v=20261129-fixes1';
export const facilityNames = new Map([
  ['carrington', 'Carrington'],
  ['cedarbrook', 'Cedarbrooke'],
  ['the-cedars', 'The Cedars'],
  ['pleasantview', 'Pleasantview']
]);
export const rosterFileId = '1F5HLYKiPHbZb0u5amzTkfnwJKgO0wa8E';
export const pleasantviewFileId = '1Kj6NwI4nFLj2Hjhs4OJx7wq5V79KVx8c';
export const pleasantviewGroups = new Map([
  ['pleasantview_rc', 'Residential Care (RC)'],
  ['pleasantview_al', 'Assisted Living (AL)']
]);
export const fileForSite = site => site === 'pleasantview' ? pleasantviewFileId : rosterFileId;
export const pathForSite = site => site === 'pleasantview' ? '/api/pleasantview/roster' : '/api/il/rosters';

function containers(data, site) {
  if (!facilityNames.has(site) || data?.schemaVersion !== 1) throw new Error('Unrecognized facility roster.');
  const entries = site === 'pleasantview' ? [...pleasantviewGroups.keys()].map(key => [key,data.groups?.[key]]) : [[site,data.sites?.[site]]];
  if (entries.some(([,value]) => !Array.isArray(value?.patients))) throw new Error('A verified roster is unavailable for this site.');
  return entries;
}
function displayPatient(patient, group) {
  return {...patient,ava:String(patient.ava ?? patient.emrNumber ?? '').trim(),phn:patient.phn || null,group};
}
export function sitePatients(data, site) {
  const rows = containers(data,site).flatMap(([group,value]) => value.patients.map(p => displayPatient(p,group)));
  for (const row of rows) {
    if (typeof row.name !== 'string' || !row.name.trim() || !/^\d{6,10}$/.test(row.ava) ||
        (row.phn != null && (typeof row.phn !== 'string' || !/^\d{10}$/.test(row.phn)))) {
      throw new Error('The site roster contains an invalid patient record.');
    }
  }
  return rows;
}
function groupContainer(data, site, group) {
  const entry = containers(data,site).find(([key]) => key === (site === 'pleasantview' ? group : site));
  if (!entry) throw new Error('Choose Residential Care or Assisted Living.');
  return entry[1];
}
export function addFacilityPatient(data, site, input) {
  const rows = sitePatients(data,site);
  const name = fullPatientName(input), ava = String(input?.ava ?? '').trim();
  const phn = String(input?.phn ?? '').replace(/[\s-]/g,'') || null;
  const dob = String(input?.dob ?? '').trim() || null;
  if (!name || !/^\d{6,10}$/.test(ava)) throw new Error('Enter a name and a valid Ava chart number.');
  if (phn && !/^\d{10}$/.test(phn)) throw new Error('Enter a ten-digit PHN or leave it blank.');
  if (dob && (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || !Number.isFinite(Date.parse(dob)) ||
      new Date(dob).toISOString().slice(0,10) !== dob || dob > new Date().toISOString().slice(0,10))) throw new Error('Enter a valid date of birth.');
  if (rows.some(p => p.ava === ava || (phn && p.phn === phn))) throw new Error('A patient with this Ava number or PHN is already on this site roster.');
  const next = structuredClone(data);
  const target = groupContainer(next,site,input.group);
  target.patients.push({name,...(site === 'pleasantview' ? {emrNumber:ava} : {ava}),phn,dob,source:'manual'});
  for (const [,value] of containers(next,site)) {
    if (value.removedPatients) value.removedPatients = value.removedPatients.filter(p => String(p.ava ?? p.emrNumber) !== ava);
  }
  return next;
}
export function applyFacilityAction(data, site, action) {
  if (action.type === 'add') return addFacilityPatient(data,site,action.patient);
  if (['patient-contact','patient-ava'].includes(action.type)) {
    const patient=sitePatients(data,site).find(p=>p.ava===action.avaKey&&p.group===action.group);
    if(!patient)throw new Error('Patient moved or changed. Reload before saving.');
    const next=structuredClone(data),target=groupContainer(next,site,patient.group);
    const record=target.patients.find(p=>String(p.ava??p.emrNumber)===patient.ava);
    applyContactField(record,action);
    const rows=sitePatients(next,site);
    if(new Set(rows.map(p=>p.ava)).size!==rows.length)throw new Error('This Ava number is already assigned on this roster.');
    return next;
  }
  if (action.type !== 'remove') throw new Error('Unknown roster action.');
  const patient = sitePatients(data,site).find(p => p.ava === action.ava && p.group === action.group);
  if (!patient) throw new Error('This patient is no longer on the roster. Reload the list.');
  const next = structuredClone(data), target = groupContainer(next,site,patient.group);
  const index = target.patients.findIndex(p => String(p.ava ?? p.emrNumber) === patient.ava);
  const [removed] = target.patients.splice(index,1);
  target.removedPatients = [...(target.removedPatients || []),removed];
  return next;
}
export async function readFacilityRosters(adapter, site = 'carrington') {
  await adapter.ensureConnected?.();
  if (adapter.mode === 'local') return adapter.request(pathForSite(site));
  const url = 'https://www.googleapis.com/drive/v2/files/' + fileForSite(site);
  for (let i = 0; i < 3; i++) {
    const before = await adapter.request(url + '?fields=id,etag');
    const roster = await adapter.request(url + '?alt=media');
    const after = await adapter.request(url + '?fields=id,etag');
    if (before.etag && before.etag === after.etag) return {roster,etag:after.etag};
  }
  throw new Error('The roster changed while loading. Reload and try again.');
}
export async function saveFacilityAction(adapter, snapshot, site, action) {
  if (!snapshot?.etag) throw new Error('Reload the roster before editing.');
  const roster = applyFacilityAction(snapshot.roster,site,action);
  await adapter.ensureConnected?.();
  const headers = {'Content-Type':'application/json','If-Match':snapshot.etag};
  if (adapter.mode === 'local') return adapter.request(pathForSite(site),{method:'POST',headers,body:JSON.stringify({site,...action})});
  await adapter.request('https://www.googleapis.com/upload/drive/v2/files/' + fileForSite(site) + '?uploadType=media',
    {method:'PUT',headers,body:JSON.stringify(roster)});
  const saved = await readFacilityRosters(adapter,site);
  if(JSON.stringify(saved.roster)!==JSON.stringify(roster))throw new Error('The change could not be verified. Reload before retrying.');
  return saved;
}
export function saveFacilityPatient(adapter,snapshot,site,patient) {
  return saveFacilityAction(adapter,snapshot,site,{type:'add',patient});
}

// Page-session memory only: one verified snapshot per private file, shared by its tabs.
// Raw reads above stay uncached so conditional saves always verify the actual saved file.
export class FacilityRosterSession {
  constructor(connection) {
    this.connection = connection;
    this.clear();
  }
  clear() {
    this.adapter = undefined;
    this.account = undefined;
    this.files = new Map();
  }
  context() {
    const adapter = this.connection(), account = String(adapter?.accountEmail || '').toLowerCase();
    if (adapter !== this.adapter || account !== this.account) {
      this.clear();
      this.adapter = adapter;
      this.account = account;
    }
    if (!adapter) throw new Error('Connect patient records, then reload the roster.');
    return {adapter,account,files:this.files};
  }
  current(context) {
    const now = this.context();
    if (now.files !== context.files) throw new Error('Connection changed. Reload the roster.');
  }
  async load(site, {refresh = false} = {}) {
    const context = this.context(), key = fileForSite(site);
    let entry = context.files.get(key);
    if (!entry?.pending && (!entry?.snapshot || refresh)) {
      entry = {};
      context.files.set(key,entry);
      entry.pending = (async () => {
        try {
          const snapshot = await readFacilityRosters(context.adapter,site);
          this.current(context);
          if (context.files.get(key) !== entry) throw new Error('Roster changed while loading. Reload and try again.');
          sitePatients(snapshot.roster,site);
          entry.snapshot = snapshot;
          return snapshot;
        } catch (error) {
          if (context.files.get(key) === entry) context.files.delete(key);
          throw error;
        } finally { entry.pending = null; }
      })();
    }
    const snapshot = entry.pending ? await entry.pending : entry.snapshot;
    this.current(context);
    sitePatients(snapshot.roster,site);
    return snapshot;
  }
  async save(snapshot, site, action) {
    const context = this.context(), key = fileForSite(site), entry = context.files.get(key);
    if (!entry?.snapshot || entry.snapshot !== snapshot || entry.pending) {
      throw Object.assign(new Error('Reload the roster before making more changes.'),{reloadRequired:true});
    }
    // Form errors must leave the verified snapshot available for a corrected submission.
    applyFacilityAction(snapshot.roster,site,action);
    entry.pending = (async () => {
      try {
        const saved = await saveFacilityAction(context.adapter,snapshot,site,action);
        this.current(context);
        entry.snapshot = saved;
        return saved;
      } catch (error) {
        if (context.files.get(key) === entry) context.files.delete(key);
        error.reloadRequired = true;
        throw error;
      } finally { entry.pending = null; }
    })();
    return entry.pending;
  }
}
