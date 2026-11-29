import {patientName} from './patient-names.mjs?v=20261127-names1';
import {escapeHTML as esc} from './core.mjs';
import {handset} from './roster-phone.mjs?v=20261129-fixes1';
import {phoneLink,contactRole} from './clinic-contacts.mjs?v=20261129-fixes1';
import {primaryContact} from './contact-fields.mjs?v=20261129-fixes1';
import {patientFieldEditor} from './patient-field-controls.mjs?v=20261129-fixes1';

function contactRoleHTML(contact){return /\b(?:PG\s*[\/&]?\s*T|Public\s+Guardian(?:ship)?(?:\s+(?:and|&)\s+Trustee)?)\b/i.test([contact.name,contact.relationship,contact.role].join(' '))?'<span class="family-contact-role" title="Public Guardian and Trustee">PG/T</span>':'';}
export function contactDialHTML(contact){
 const number=phoneLink(contact.phone,contact.extension),label=[contact.name,contactRole(contact),contact.phone,number?.extension&&'extension '+number.extension].filter(Boolean).join(' · ');
 return number?`<a class="roster-icon workos-contact-call" href="${esc(number.href)}" title="${esc(label)}" data-roster-tip="${esc(label)}" aria-label="Call ${esc(label)}">${handset}<span>${esc(contact.phone)}${contact.extension?' ext. '+esc(contact.extension):''}</span></a>`:'';
}
export function primaryPhoneHTML(contacts=[]){
 const primary=primaryContact(contacts);
 return primary?contactRoleHTML(primary)+contactDialHTML(primary):`<span class="contact-missing">${contacts.length?'Choose primary in ⋯':'—'}</span>`;
}
export function familyContactsCell(patient){
 return '<td class="family-contacts">'+primaryPhoneHTML(patient.familyContacts||[])+'</td>';
}
export function contactsMenuHTML(patient,{field='familyContacts',disabled=false}={}){
 const contacts=patient[field]||[],off=disabled?'disabled':'';
 return '<section class="workos-contact-menu" aria-label="Phone numbers"><strong>Phone numbers</strong>'+contacts.map((c,i)=>'<div class="workos-contact-option">'+contactRoleHTML(c)+'<span>'+esc([c.name,contactRole(c),c.primary?'Primary':''].filter(Boolean).join(' · '))+'</span>'+contactDialHTML(c)+'<div><button type="button" data-contact-index="'+i+'" '+off+'>Edit number</button><button type="button" data-contact-index="'+i+'" data-make-primary '+off+'>Choose primary</button></div></div>').join('')+'<button type="button" data-contact-index="-1" '+off+'>Add number</button></section>';
}
export function familyContactDialog(root,save,{onChange=()=>{},field='familyContacts',contactTypes=false}={}){
 const editor=patientFieldEditor(root,{kind:'contact',contactTypes,className:'family-contact-dialog',onChange,onSave:(_patient,fields,target)=>save(target,fields)});
 const choices=document.createElement('dialog');choices.className='workos-field-dialog family-contact-choices';choices.setAttribute('aria-label','Phone numbers');root.append(choices);
 choices.addEventListener('close',onChange);
 function edit(patient,index,primary=false){
  const contacts=patient[field]||[];
  editor.show(patient,{id:patient.id,expectedName:patient.name,expectedPhn:patient.phn||'',index,contact:contacts[index],expected:JSON.stringify(contacts),primary});
 }
 return {get busy(){return editor.busy;},get open(){return editor.open||choices.open;},show(patient,index,primary=false){
  if(Number.isInteger(index)){edit(patient,index,primary);return;}
  if(!patient[field]?.length){edit(patient,-1);return;}
  choices.innerHTML='<h2>Phone numbers</h2><p>'+esc(patientName(patient))+'</p>'+contactsMenuHTML(patient,{field})+'<div class="actions"><button type="button" data-done>Done</button></div>';
  choices.onclick=event=>{const button=event.target.closest('button');if(!button)return;choices.close();if(button.hasAttribute('data-contact-index'))edit(patient,Number(button.dataset.contactIndex),button.hasAttribute('data-make-primary'));};
  choices.showModal();onChange();
 }};
}
