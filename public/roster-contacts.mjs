import {patientName} from './patient-names.mjs?v=20261130-names2';
import {escapeHTML as esc} from './core.mjs?v=20261130-names2';
import {handset,phoneControls,bindRosterTips} from './roster-phone.mjs?v=20261226-copytip1';
import {phoneLink,contactRole} from './clinic-contacts.mjs?v=20261129-fixes1';
import {primaryContact,updateContact} from './contact-fields.mjs?v=20261129-fixes1';
import {patientFieldEditor} from './patient-field-controls.mjs?v=20261226-copytip1';
import {bindIdentity} from './patient-identity.mjs?v=20261226-copytip1';

function contactRoleHTML(contact){return /\b(?:PG\s*[\/&]?\s*T|Public\s+Guardian(?:ship)?(?:\s+(?:and|&)\s+Trustee)?)\b/i.test([contact.name,contact.relationship,contact.role].join(' '))?'<span class="family-contact-role" title="Public Guardian and Trustee">PG/T</span>':'';}
export function contactDialHTML(contact){
 const number=phoneLink(contact.phone,contact.extension),label=[contact.name,contactRole(contact),contact.phone,number?.extension&&'extension '+number.extension].filter(Boolean).join(' · ');
 return number?`<a class="roster-icon workos-contact-call" href="${esc(number.href)}" title="${esc(label)}" data-roster-tip="${esc(label)}" aria-label="Call ${esc(label)}">${handset}<span>${esc(contact.phone)}${contact.extension?' ext. '+esc(contact.extension):''}</span></a>`:'';
}
export function primaryPhoneHTML(contacts=[]){
 const primary=primaryContact(contacts);
 return primary?contactRoleHTML(primary)+phoneControls(primary,[primary.name,contactRole(primary)].filter(Boolean).join(' · ')):`<span class="contact-missing">${contacts.length?'Choose primary in ⋯':'—'}</span>`;
}
export function familyContactsCell(patient){
 return '<td class="family-contacts">'+primaryPhoneHTML(patient.familyContacts||[])+'</td>';
}
export function contactsMenuHTML(patient,{field='familyContacts',disabled=false}={}){
 // Non-integer index opens the shared list through every existing owner adapter.
 return '<button type="button" class="workos-field-icon menu-symbol workos-contacts-open" data-contact-index="all" aria-label="Phone numbers" title="Phone numbers" data-roster-tip="Phone numbers" '+(disabled?'disabled':'')+'>'+handset+'</button>';
}
const icon=path=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+path+'</svg>';
const pencil=icon('<path d="m15 4 5 5M4 20l5-1L21 7l-5-5L4 14z"/>'),star=icon('<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z"/>'),plus=icon('<path d="M12 5v14M5 12h14"/>'),close=icon('<path d="m6 6 12 12M6 18 18 6"/>');
function contactsPanelHTML(patient,field,contactTypes,{readOnly=false,readOnlyMessage=''}={}){
 const contacts=patient[field]||[];
 const disabled=readOnly?' disabled':'';
 return '<div class="workos-contact-heading"><div><h2>Phone numbers</h2><p>'+esc(patientName(patient))+' · '+(contactTypes?'Contacts':'Family contacts')+'</p></div><button type="button" class="workos-field-icon" data-done aria-label="Close phone numbers" data-roster-tip="Close phone numbers">'+close+'</button></div>'+(readOnly?'<p class="workos-contact-notice" role="status">'+esc(readOnlyMessage||'Contact editing is temporarily unavailable.')+'</p>':'')+(!contactTypes&&contacts.length>1&&!contacts.some(c=>c.primary===true)?'<p class="workos-contact-notice">No primary contact selected. Use Make primary below.</p>':'')+'<div class="workos-contact-list">'+contacts.map((c,i)=>{
  const role=[contactTypes?c.type:null,contactRole(c)].filter(Boolean).join(' · '),number=phoneLink(c.phone,c.extension);
  const primary=c.primary===true;
  return '<div class="workos-contact-option"><div class="workos-contact-details"><span>'+contactRoleHTML(c)+esc(c.name||'Unnamed contact')+'</span>'+(primary?'<span class="workos-contact-primary">Primary</span>':'')+'<div class="workos-contact-role">'+esc(role)+'</div><div class="workos-contact-number">'+esc(c.phone||'No number')+(number?.extension?' · ext. '+esc(number.extension):'')+'</div></div><div class="workos-contact-controls">'+phoneControls(c,[c.name,role].filter(Boolean).join(' · '))+'<button type="button" class="workos-field-icon workos-contact-action" data-contact-index="'+i+'" aria-label="Edit number" data-roster-tip="Edit number for '+esc(c.name||'contact')+'"'+disabled+'>'+pencil+'<span>Edit</span></button><button type="button" class="workos-field-icon workos-contact-action" data-contact-index="'+i+'" data-make-primary aria-label="'+(primary?'Primary number':'Make primary')+'" aria-pressed="'+primary+'" data-roster-tip="'+(primary?'Primary number':'Make primary')+'"'+disabled+'>'+star+'<span>'+(primary?'Primary':'Make primary')+'</span></button></div></div>';
 }).join('')+(contacts.length?'':'<p class="workos-contact-empty">No phone numbers saved.</p>')+'</div><div class="workos-contact-footer"><button type="button" data-contact-index="-1" class="workos-contact-add"'+disabled+'>'+plus+'Add number</button></div>';
}
export function familyContactDialog(root,save,{onChange=()=>{},field='familyContacts',contactTypes=false}={}){
 let snapshot,opener,openerRoot,openerLabel,returnIndex,editContext={};
 const editor=patientFieldEditor(root,{kind:'contact',contactTypes,className:'family-contact-dialog',onChange,onSave:async(_patient,fields,target)=>{
  await save(target,fields);
  if(choices.open){snapshot[field]=updateContact(snapshot[field]||[],target.index,fields);paint();}
 }});
 const choices=document.createElement('dialog');choices.className='workos-field-dialog family-contact-choices';choices.setAttribute('aria-label','Phone numbers');root.append(choices);
 bindIdentity(choices);bindRosterTips(root);
 const paint=()=>{choices.innerHTML=contactsPanelHTML(snapshot,field,contactTypes,editContext);};
 editor.dialog.addEventListener('close',()=>{if(choices.open)choices.querySelector('[data-contact-index="'+returnIndex+'"]')?.focus();});
 choices.addEventListener('close',()=>{onChange();const restore=opener?.isConnected?opener:openerLabel&&openerRoot?.querySelector('[aria-label="'+CSS.escape(openerLabel)+'"]');restore?.focus();snapshot=null;});
 choices.addEventListener('click',event=>{
  const button=event.target.closest('button');if(!button||button.disabled||button.hasAttribute('data-copy-value'))return;
  if(button.hasAttribute('data-done')||button.hasAttribute('data-contact-index'))event.stopPropagation();
  if(button.hasAttribute('data-done'))choices.close();
  else if(button.hasAttribute('data-contact-index'))edit(snapshot,Number(button.dataset.contactIndex),button.hasAttribute('data-make-primary'));
 });
 function edit(patient,index,primary=false){
  if(editContext.readOnly)return;
  returnIndex=index;
  const contacts=patient[field]||[];
  editor.show(patient,{...editContext,id:patient.id,expectedName:patient.name,expectedPhn:patient.phn||'',index,contact:contacts[index],expected:JSON.stringify(contacts),primary});
 }
 return {get busy(){return editor.busy;},get open(){return editor.open||choices.open;},show(patient,index,primary=false,context={}){
  if(editor.open||choices.open||editor.busy)return;
  editContext=context;
  if(Number.isInteger(index)){edit(patient,index,primary);return;}
  opener=document.activeElement;while(opener?.shadowRoot?.activeElement)opener=opener.shadowRoot.activeElement;
  opener=opener?.closest('[popover]')?._workosOpener||opener;openerRoot=opener?.getRootNode();openerLabel=opener?.getAttribute('aria-label');
  snapshot=structuredClone(patient);paint();
  choices.showModal();onChange();
 }};
}
