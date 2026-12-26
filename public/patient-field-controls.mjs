import {patientName} from './patient-names.mjs?v=20261130-names2';
import {escapeHTML as esc} from './core.mjs?v=20261130-names2';
import {handset,phoneControls} from './roster-phone.mjs?v=20261226-copytip1';
import {contactGroup} from './clinic-contacts.mjs?v=20261129-fixes1';
import {positionMenu} from './workos-ui.mjs?v=20261129-fixes1';
import {phoneLink} from './clinic-contacts.mjs?v=20261129-fixes1';

export const phoneAddIcon=handset.replace('</svg>','<path d="M17 2v8m-4-4h8" stroke-linecap="round"/></svg>');
export const phoneEditIcon=handset.replace('</svg>','<path d="m14 7 5-5 3 3-5 5-4 1z" fill="white"/></svg>');

export const quickNoteIcon=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M9 21H4.8A1.8 1.8 0 0 1 3 19.2V5.8A1.8 1.8 0 0 1 4.8 4h10.4A1.8 1.8 0 0 1 17 5.8V7M7 2v4m6-4v4M6.8 10h5.7m-5.7 4H10"/>
  <path d="m12 21.2.7-3.7 7.1-7.1a1.43 1.43 0 0 1 2 0l.35.35a1.43 1.43 0 0 1 0 2l-7.1 7.1Z"/><path d="m18.5 11.7 2.3 2.3" stroke-width="1.5"/>
</svg>`;

// Roster and Billing both supply the current roster record, never a billing snapshot.
export function quickNoteHTML(patient,{readOnly=false}={}){
  const note=patient.quickNote?.trim()||'';
  if(readOnly&&!note)return '';
  const label=(readOnly?'Quick note':note?'Edit quick note':'Add quick note')+' for '+patientName(patient);
  const preview=note.replace(/\s+/g,' ');
  const tip=preview.length>160?preview.slice(0,157)+'…':preview||'Add quick note';
  const attrs=`class="quick-note" aria-label="${esc(label)}" aria-description="${esc(tip)}" data-roster-tip="${esc(tip)}"`;
  if(readOnly)return `<span role="img" tabindex="0" ${attrs}>${quickNoteIcon}</span>`;
  return `<button type="button" ${attrs} data-quick-note="${esc(patient.id)}" aria-haspopup="dialog" ${note?'':'data-flag-preview="quickNote"'}>${quickNoteIcon}</button>`;
}

export function quickNoteEditor(root,{onSave,onChange,undoButton}){
  const dialog=document.createElement('dialog');
  dialog.id='quick-note-dialog';
  dialog.setAttribute('aria-label','Quick note');
  dialog.setAttribute('aria-describedby','quick-note-patient');
  dialog.innerHTML=`<form>
    <div class="quick-note-heading"><span class="quick-note">${quickNoteIcon}</span>
      <div id="quick-note-patient"><strong></strong><span></span></div>
      <button type="button" class="note-cancel" aria-label="Cancel" title="Cancel (Esc)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M6 18 18 6"/></svg>
      </button>
    </div>
    <textarea rows="4" aria-label="Quick note text" placeholder="Write a brief note…" autocomplete="off" spellcheck="false" autofocus></textarea>
    <div role="alert"></div>
    <div class="quick-note-actions">
      <button type="button" class="note-trash" aria-label="Remove note" title="Remove note">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M5.5 6 6.4 19a2 2 0 0 0 2 2h7.2a2 2 0 0 0 2-2L18.5 6M10 10v7m4-7v7"/></svg>
      </button>
      <button type="submit" aria-label="Save note" title="Save note locally (Ctrl+Enter)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 12.5 5.2 5.2L20 6.7" stroke-width="2.4"/></svg>
      </button>
    </div>
  </form>`;
  root.append(dialog);
  const form=dialog.querySelector('form'),text=form.querySelector('textarea');
  const error=form.querySelector('[role=alert]'),cancel=form.querySelector('.note-cancel'),trash=form.querySelector('.note-trash'),save=form.querySelector('[type=submit]');
  const name=form.querySelector('#quick-note-patient strong'),location=form.querySelector('#quick-note-patient span');
  let target,busy=false;

  // A save can re-render both views. Restore the same occurrence in a priority group.
  function trigger(){
    const {button,scope,index,selector}=target;
    if(button.isConnected)return button;
    const buttons=scope.querySelectorAll(selector);
    return buttons[index]||buttons[0];
  }
  function position(){
    if(!dialog.open)return;
    const box=trigger()?.getBoundingClientRect();
    const w=dialog.offsetWidth,h=dialog.offsetHeight;
    const below=box&&box.bottom+12+h<=innerHeight-8;
    const above=box&&box.top-12-h>=8;
    const anchored=box?.width>0&&box.top>=0&&box.bottom<=innerHeight&&box.left>=0&&box.right<=innerWidth&&(below||above);
    if(!anchored){
      dialog.removeAttribute('data-side');
      dialog.style.left=(innerWidth-w)/2+'px';
      dialog.style.top=(innerHeight-h)/2+'px';
      return;
    }
    const mid=box.left+box.width/2;
    const left=Math.max(8,Math.min(mid-w/2,innerWidth-w-8));
    dialog.dataset.side=below?'below':'above';
    dialog.style.setProperty('--pointer-x',Math.min(w-22,Math.max(20,mid-left))+'px');
    dialog.style.left=left+'px';
    dialog.style.top=(below?box.bottom+10:box.top-10-h)+'px';
  }
  function update(){
    text.readOnly=cancel.disabled=trash.disabled=busy;
    trash.hidden=!target.expected.trim();
    save.disabled=busy||!text.value.trim();
  }
  text.oninput=update;
  text.onkeydown=event=>{
    if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)&&!event.isComposing&&!save.disabled){
      event.preventDefault();form.requestSubmit();
    }
  };
  cancel.onclick=()=>dialog.close();
  dialog.oncancel=event=>{if(busy)event.preventDefault();};
  dialog.onclose=()=>{
    window.removeEventListener('resize',position);
    const opener=trigger(),focusTarget=target.removed?undoButton()||opener:opener;
    opener?.removeAttribute('aria-expanded');
    target=null;text.value='';error.textContent='';name.textContent=location.textContent='';
    onChange();focusTarget?.focus({preventScroll:true});
  };
  form.onsubmit=event=>{event.preventDefault();if(!save.disabled)void commit(text.value.trim());};
  trash.onclick=()=>{if(!trash.hidden)void commit('');};
  async function commit(value){
    if(busy||!target)return;
    busy=true;error.textContent='';update();position();
    try{
      if(value!==target.expected)await onSave(target.patient,value);
      target.removed=!value;
      dialog.close();
    }catch(e){
      error.textContent=e.message;position();text.focus();
    }finally{busy=false;update();}
  }
  return {get open(){return dialog.open;},show(patient,unit,button){
    if(dialog.open||busy)return;
    const scope=button.getRootNode(),selector='[data-quick-note="'+CSS.escape(String(patient.id))+'"]';
    target={patient,expected:patient.quickNote??'',button,selector,scope,index:[...scope.querySelectorAll(selector)].indexOf(button)};
    name.textContent=patientName(patient);
    const place=[unit,patient.room].filter(Boolean).join(' ');
    location.textContent=place?' · '+place:'';
    button.setAttribute('aria-expanded','true');
    text.value=target.expected;update();dialog.showModal();position();
    window.addEventListener('resize',position);
    text.setSelectionRange(text.value.length,text.value.length);
    onChange();
  }};
}

const chartIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="3" width="14" height="18" rx="2"/><path d="M6 7h7M6 11h5m3 7 6-6 2 2-6 6-3 1z"/></svg>';
export function avaEditHTML(patient,{disabled=false,showLabel=false}={}){
  const label=(patient.ava?'Edit':'Add')+' Ava EMR number';
  return `<button type="button" class="workos-field-icon ava-edit${showLabel?' workos-menu-item':' menu-symbol'}" title="${label}" data-roster-tip="${label}" aria-label="${label} for ${esc(patientName(patient))}" ${disabled?'disabled':''}>${chartIcon}${showLabel?'<span>'+label+'</span>':''}</button>`;
}
export function avaActionsHTML(patient,{menuId,disabled=false,extraHTML=''}={}){
  return `<button type="button" class="workos-field-icon workos-actions-toggle" popovertarget="${esc(menuId)}" title="Patient actions" aria-label="Actions for ${esc(patientName(patient))}" ${disabled?'disabled':''}>⋯</button><span id="${esc(menuId)}" popover class="workos-actions-menu" role="group" aria-label="Patient actions">${extraHTML}${avaEditHTML(patient,{disabled,showLabel:true})}</span>`;
}
export function bindAvaActions(root,onEdit){
  for(const toggle of root.querySelectorAll('.workos-actions-toggle'))toggle.addEventListener('click',()=>{
    requestAnimationFrame(()=>positionMenu(toggle.popoverTargetElement,toggle));
  });
  for(const edit of root.querySelectorAll('.ava-edit'))edit.addEventListener('click',()=>{edit.closest('[popover]')?.hidePopover();onEdit(edit);});
}
export function editablePhoneHTML(contact,label,{disabled=false,action='Edit phone number'}={}){
  const wrapper=phoneControls(contact,label);
  const edit=`<button type="button" class="roster-icon workos-phone-edit" title="${esc(action)}" aria-label="${esc(action+' for '+label)}" ${disabled?'disabled':''}>${contact.phone?phoneEditIcon:phoneAddIcon}</button>`;
  return wrapper.replace(/<a\b[^>]*>[\s\S]*?<\/a>/,'').replace(/<span tabindex="0"[^>]*>—<\/span>/,'').replace(/(<span class="roster-phone\b[^>]*>)/,'$1'+edit);
}
export function editablePhoneControls(patient,{onEdit,disabled=false}={}){
  const wrapper=document.createElement('span');wrapper.innerHTML=editablePhoneHTML(patient,patientName(patient),{disabled:disabled||!onEdit,action:(patient.phone?'Edit':'Add')+' phone number'});
  const button=wrapper.querySelector('button');button.onclick=onEdit;
  // Retained for existing OAT layout and consumers while sharing the implementation.
  button.classList.add('oat-phone-edit');return wrapper.firstElementChild;
}

// All owners provide a scoped, verified save. This component never writes a roster itself.
export function patientFieldEditor(root,{kind,onSave,onChange=()=>{},duplicateAva=()=>false,className='',contactTypes=false}={}){
  const details=kind==='oat-details',ava=kind==='ava'||details,contact=kind==='contact';
  const dialog=document.createElement('dialog');dialog.className='workos-field-dialog '+className;
  dialog.setAttribute('aria-label',details?'Edit patient':ava?'Ava EMR number':contact?(contactTypes?'Contact details':'Family contact'):'Patient phone');
  dialog.innerHTML=`<form><h2></h2><p class="ava-patient-name contact-patient"></p><p class="ava-patient-identity"></p>${contact?'<label>Contact name<input name="name" required maxlength="160"></label><label>Relationship<input name="relationship" maxlength="100"></label>':''}${contact?'<label class="workos-primary-choice"><input type="checkbox" name="primary">Primary number</label>':''}${contact&&contactTypes?'<label>Contact type<select name="type"><option value="patient">Patient</option><option value="family">Family</option><option value="care">Care team</option><option value="other">Other</option></select></label>':''}${ava?'<label>Ava EMR number<input name="ava" inputmode="numeric" required pattern="[0-9]{6,10}" maxlength="10" autocomplete="off"></label><p class="planning-help">Enter the number from this patient’s Ava chart address.</p>':'<label>Phone number<input name="phone" type="tel" required maxlength="80"></label>'+(contact?'<label>Extension (optional)<input name="extension" inputmode="numeric" pattern="[0-9]{1,8}" maxlength="8"></label>':'')+'<a class="oat-phone-call" hidden></a>'}<p role="alert"></p><div class="actions"><button type="button">Cancel</button><button type="submit">${ava?'Save Ava number':contact?'Save contact':'Save phone'}</button></div></form>`;
  if(details){
    const input=dialog.querySelector('[name=ava]');
    input.closest('label').insertAdjacentHTML('beforebegin',`
      <label>Full name<input name="name" maxlength="200" required autocomplete="off"></label>
      <label>Preferred name<input name="preferredName" maxlength="100" autocomplete="off"></label>
      <label>Date of birth<input name="dob" type="date" data-native-date></label>`);
    dialog.querySelector('[type=submit]').textContent='Save patient';
  }
  root.append(dialog);const form=dialog.querySelector('form'),error=form.querySelector('[role=alert]');let target,busy=false,opener,openerRoot,openerLabel;
  form.querySelector('[type=button]').onclick=()=>{if(!busy)dialog.close();};
  dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
  dialog.addEventListener('close',()=>{target=null;form.reset();onChange();const restore=opener?.isConnected?opener:openerLabel&&openerRoot?.querySelector('[aria-label="'+CSS.escape(openerLabel)+'"]');restore?.focus();});
  form.onsubmit=async event=>{
    event.preventDefault();if(busy||!target)return;
    const fields=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]));
    if(ava){
      if(details&&!fields.name){error.textContent='Enter a full name.';return;}
      if((!details||fields.ava||target.patient.ava)&&!/^\d{6,10}$/.test(fields.ava)){error.textContent='Enter an Ava EMR number containing 6–10 digits.';return;}
      if(fields.ava&&duplicateAva(target.patient,fields.ava)){error.textContent='This Ava EMR number is already assigned to another patient. Review the patient records before saving.';return;}
    }else if(!phoneLink(fields.phone,fields.extension)){error.textContent='Enter one valid phone number and, if needed, an extension.';return;}
    if(contact){fields.extension=fields.extension||null;fields.primary=form.elements.namedItem('primary').checked;}
    busy=true;error.textContent='';dialog.setAttribute('aria-busy','true');onChange();
    const controls=form.querySelectorAll('input,select,button');controls.forEach(el=>el.disabled=true);
    try{await onSave(target.patient,fields,target.context);dialog.close();}
    catch(e){error.textContent=e.message;}
    finally{busy=false;dialog.removeAttribute('aria-busy');controls.forEach(el=>el.disabled=false);onChange();}
  };
  return {dialog,get open(){return dialog.open;},get busy(){return busy;},show(patient,context={}){
    if(dialog.open||busy)return;opener=document.activeElement;while(opener?.shadowRoot?.activeElement)opener=opener.shadowRoot.activeElement;opener=opener?.closest('[popover]')?._workosOpener||opener;openerRoot=opener?.getRootNode();openerLabel=opener?.getAttribute('aria-label');target={patient:structuredClone(patient),context};
    const source=contact?context.contact||{}:patient;
    form.querySelector('h2').textContent=details?'Edit patient':ava?(patient.ava?'Edit':'Add')+' Ava EMR number':contact?(context.contact?'Edit':'Add')+(contactTypes?' contact':' family contact'):(patient.phone?'Edit':'Add')+' patient phone';
    form.querySelector('.ava-patient-name').textContent=patientName(patient);
    form.querySelector('.ava-patient-identity').textContent=['PHN: '+(patient.phn||'Not recorded'),(patient.dob||patient.dateOfBirth)&&'DOB: '+(patient.dob||patient.dateOfBirth),contact&&(contactTypes?'Contact details':'Family contact')].filter(Boolean).join(' · ');
    for(const input of form.querySelectorAll('input,select')){if(input.type==='checkbox')input.checked=context.primary||source.primary===true;else input.value=input.name==='type'?(source.type||contactGroup(source)):source[input.name]||'';}
    if(details){
      form.elements.ava.required=Boolean(patient.ava);
      form.elements.dob.value=patient.dob||patient.dateOfBirth||'';
      form.elements.dob.required=Boolean(form.elements.dob.value);
    }
    if(!ava){const call=form.querySelector('a'),number=phoneLink(source.phone,source.extension);call.hidden=!number;if(number){call.href=number.href;call.textContent='Call '+source.phone+(number.extension?' · extension '+number.extension:'');call.setAttribute('aria-label','Call '+(source.name||patient.name)+' at '+source.phone);}else call.removeAttribute('href');}
    error.textContent='';dialog.showModal();form.querySelector('input').focus();onChange();
  }};
}
