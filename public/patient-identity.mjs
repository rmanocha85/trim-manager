import {fieldCopyHTML,bindFieldCopies} from './field-copy.mjs?v=20261226-copytip1';
import {patientName} from './patient-names.mjs?v=20261130-names2';
import {withProfile} from './profile-display.mjs?v=20261119-most-connection1';
import {avaChartUrl} from './patient-links.mjs';
import {formatTimestamp} from './dates.mjs?v=20261119-export1';
import {rosterTaskIcon} from './roster-task-icons.mjs?v=20261206-name-symbols1';
import {today,dateParts,isOnADP,ADP_STATUS} from './patients-core.mjs?v=20261217-adp1';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const MOST_OPTIONS=['','CPR C2','DNACPR C2','DNACPR C1','DNACPR M3','DNACPR M2','DNACPR M1'];
export function ageOn(dob,asOf=today()){
  try{const [y,m,d]=dateParts(dob),[ay,am,ad]=dateParts(asOf);if(dob>asOf)return null;const n=ay-y-Number(am<m||am===m&&ad<d);return n>=0&&n<130?n:null;}catch{return null;}
}
export function newPatient(p,asOf=today()){
  if(!p.newPanelPatient)return false;
  try{dateParts(p.panelAddedDate);dateParts(asOf);const days=(Date.parse(asOf)-Date.parse(p.panelAddedDate))/86400000;return days>=0&&days<14;}catch{return false;}
}
export function newPatientTasksPending(p,asOf=today()){
  if(!p.newPanelPatient)return false;
  try{dateParts(p.panelAddedDate);dateParts(asOf);}catch{return false;}
  if(p.panelAddedDate>asOf)return false;
  const historyDone=Boolean(p.pmhxUploadedDate||withProfile(p).historyImport);
  return !p.medReconciliationDate||!historyDone;
}
export function validateDemographics(fields){
  if(fields.dateOfBirth&&ageOn(fields.dateOfBirth)===null)throw new Error('Enter a valid date of birth.');
  if(fields.mostStatus&&!MOST_OPTIONS.includes(fields.mostStatus))throw new Error('Choose the exact documented MOST status.');
  return fields;
}
// Keep the same order and icon in every patient view. Only the accessible
// labels, hover hints, and confirmation distinguish the two actions.
export function identityCopies(patient){
  const name=patientName(patient);
  if(!name)return '';
  const first=fieldCopyHTML(name,{label:'Copy name: '+name,tip:'Copy name',feedback:'Name copied.',className:'identity-copy name-copy'});
  const phn=String(patient?.phn??'').replace(/[\s-]/g,'');
  if(!/^\d{10}$/.test(phn))return first;
  return first+fieldCopyHTML(phn,{label:'Copy PHN for '+name,tip:'Copy PHN',feedback:'PHN copied.',className:'identity-copy phn-copy'});
}
export const activeIssueIcon='<svg class="active-issue-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V3m0 1c4-3 9 3 14 0v10c-5 3-10-3-14 0" /></svg>';
export function nameHTML(p,afterName="",{flags=true,quickFlag}={}){
  const name=patientName(p),url=avaChartUrl(p);
  let shortcut='';
  if(quickFlag){
    const label=esc(quickFlag.label);
    const action=quickFlag.trim?`data-active-issue-action data-click="openActiveIssue('${esc(p.id)}')"`:'data-oat-flag';
    shortcut=`<button type="button" class="name-flag" ${action} aria-label="${label} for ${esc(name)}" data-roster-tip="${esc(quickFlag.tip||quickFlag.label)}" ${quickFlag.active?'aria-pressed="true"':''} ${quickFlag.disabled?'disabled':''}>${activeIssueIcon}</button>`;
  }
  return '<span class="workos-copy-field">'+shortcut+(url?`<a class="identity-name ava-chart-link" href="${url}" target="_blank" rel="noopener noreferrer" title="Open Ava chart" aria-label="Open Ava chart for ${esc(name)}">${esc(name)}</a>`:`<span class="identity-name">${esc(name)}</span>`)+afterName+identityCopies(p)+'</span>'+(flags?patientFlagsHTML(p):'');}
export function avaHTML(p){const url=avaChartUrl(p);return url?`<a class="identity-ava ava-chart-link" href="${url}" target="_blank" rel="noopener noreferrer" aria-label="Open Ava chart for ${esc(patientName(p))}">Ava ↗</a>`:'';}
export function demographicsHTML(p,asOf=today(),{showNew=true}={}){
  const raw=p;p=withProfile(p);const age=ageOn(p.dateOfBirth,asOf),most=p.mostStatus||'';
  const unavailable=p.profileAvailability!=='ready';
  const label=unavailable?(p.profileAvailability==='loading'?'Loading MOST…':'MOST unavailable'):p.mostReview?'Review MOST':most||'—';
  const title=unavailable?'The saved MOST file has not been loaded. This does not mean no designation is recorded.':[p.mostReview,p.mostEvidence].filter(Boolean).join('\n')||(most?'Documented MOST status':'No documented designation available');
  return `<span class="identity-demographics" data-profile-phn="${esc(raw.phn)}" data-profile-dob="${esc(raw.dateOfBirth||raw.dob||'')}" data-profile-most="${esc(raw.mostStatus||'')}" data-profile-new="${raw.newPanelPatient?'yes':''}" data-profile-added="${esc(raw.panelAddedDate||'')}" data-profile-show-new="${showNew?'yes':'no'}"><span class="identity-age">${age===null?'Age —':age+' y'}</span><span class="identity-most" title="${esc(title)}">${esc(label)}</span>${showNew&&newPatient(p,asOf)?'<span class="identity-new">New patient</span>':''}</span>`;
}
export function identityHTML(p,{asOf=today(),compact=false}={}){return `<span class="patient-identity${compact?' compact':''}"><span class="identity-top">${nameHTML(p)}</span><span class="identity-details">${demographicsHTML(p,asOf)}</span></span>`;}
export function bindIdentity(root){bindFieldCopies(root);}

export function refreshIdentities(root){for(const el of root.querySelectorAll('[data-profile-phn]')){const d=el.dataset;el.outerHTML=demographicsHTML({phn:d.profilePhn,dateOfBirth:d.profileDob,mostStatus:d.profileMost,newPanelPatient:d.profileNew==='yes',panelAddedDate:d.profileAdded},today(),{showNew:d.profileShowNew!=='no'});}refreshPmhxUploads(root);}
export function pmhxUploadedHTML(p,editable){
 const imported=withProfile(p).historyImport;
 const title=imported?'Automatically recorded from '+imported.sourceName+' · '+formatTimestamp(imported.importedAt):p.pmhxUploadedDate?'Completed '+p.pmhxUploadedDate:'Not yet marked complete';
 return `<label class="med-reconciliation roster-task" title="Admission note / PMHx uploaded · ${esc(title)}"><input type="checkbox" data-pmhx-uploaded="${esc(p.id)}" data-pmhx-phn="${esc(p.phn)}" data-pmhx-manual="${esc(p.pmhxUploadedDate||'')}" data-pmhx-editable="${editable?'yes':'no'}" data-change="togglePmhxUploaded('${esc(p.id)}')" aria-label="Admission note / PMHx uploaded for ${esc(patientName(p))}" ${imported||p.pmhxUploadedDate?'checked':''} ${!editable||imported?'disabled':''}><span class="roster-task-symbol">${rosterTaskIcon('admission-note')}</span></label>`;
}
export function refreshPmhxUploads(root){
 for(const input of root.querySelectorAll('[data-pmhx-uploaded]')){
  const imported=withProfile({phn:input.dataset.pmhxPhn}).historyImport;
  input.checked=Boolean(imported||input.dataset.pmhxManual);input.disabled=input.dataset.pmhxEditable!=='yes'||Boolean(imported);
  input.closest('label').title='Admission note / PMHx uploaded · '+(imported?'Automatically recorded from '+imported.sourceName+' · '+formatTimestamp(imported.importedAt):input.dataset.pmhxManual?'Completed '+input.dataset.pmhxManual:'Not yet marked complete');
 }
}

/* Heart-handshake icon: Lucide, https://lucide.dev/icons/heart-handshake
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
*/
const adpHeart=`<svg class="adp-heart" viewBox="0 0 24 24" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M12 21.6 3.5 13C-2.5 6.1 6.2-.4 12 5.5 17.8-.4 26.5 6.1 20.5 13Z" fill="currentColor" stroke-width="1.3"/>
  <path d="m12 5.5-3 3a2 2 0 0 0 2.9 2.8l1.7-1.7a2.5 2.5 0 0 1 3.5 0l3.1 3.2M17.5 16l-2-2M14.5 19l-2-2" fill="none" stroke="#f8f5fb" stroke-width="1.7"/>
</svg>`;
export function flagIcon(flag,patient){
  if(flag==='palliativeFlag'&&isOnADP(patient))return adpHeart;
  return flag==='pFlag'?'<span aria-hidden="true">Ψ</span>':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.414 14.414C21 12.828 22 11.5 22 9.5a5.5 5.5 0 0 0-9.591-3.676.6.6 0 0 1-.818.001A5.5 5.5 0 0 0 2 9.5c0 2.3 1.5 4 3 5.5l5.535 5.362a2 2 0 0 0 2.879.052 2.12 2.12 0 0 0-.004-3 2.124 2.124 0 1 0 3-3 2.124 2.124 0 0 0 3.004 0 2 2 0 0 0 0-2.828l-1.881-1.882a2.41 2.41 0 0 0-3.409 0l-1.71 1.71a2 2 0 0 1-2.828 0 2 2 0 0 1 0-2.828l2.823-2.762" /></svg>';}
export function patientFlagsHTML(p){
  return ['pFlag','palliativeFlag'].filter(flag=>p[flag]===true).map(flag=>{
    const label=flag==='pFlag'?'Psychiatric consult':isOnADP(p)?ADP_STATUS:'Palliative protocol';
    return '<span class="patient-flag '+(flag==='pFlag'?'flag-psych':'flag-palliative')+'" role="img" aria-label="'+label+'" title="'+label+'">'+flagIcon(flag,p)+'</span>';
  }).join('');
}
