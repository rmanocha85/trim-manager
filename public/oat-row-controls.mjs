import {patientName} from './patient-names.mjs?v=20261130-names2';
import {nameHTML,activeIssueIcon} from './patient-identity.mjs?v=20261212-reminders1';
import {phoneControls} from './roster-phone.mjs?v=20261130-names2';
import {phoneLink} from './clinic-contacts.mjs?v=20261129-fixes1';
import {phoneEditIcon,phoneAddIcon} from './patient-field-controls.mjs?v=20261212-reminders1';

export const moreIcon='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';
const icon=path=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="'+path+'"/></svg>';
const editIcon=icon('M15 4l5 5M4 20l5-1L21 7l-5-5L4 14z');
const historyIcon=icon('M3 11a9 9 0 1 1 2 7M3 5v6h6m3-5v6l4 2');
const restoreIcon=icon('M6 8a4 4 0 1 0 8 0 4 4 0 0 0-8 0M3 21v-2a7 7 0 0 1 12-5m1 3 2 2 4-5');

export function oatPhoneControls(patient){
  const wrapper=document.createElement('span');
  wrapper.innerHTML=phoneControls({phone:patient.phone},patientName(patient));
  if(patient.phone&&!phoneLink(patient.phone)){
    const invalid=document.createElement('span');
    invalid.textContent='Check number';
    wrapper.firstElementChild.prepend(invalid);
  }
  return wrapper.firstElementChild;
}

export function oatName(cell,patient,editFlag,disabled){
  const active=Boolean(patient.reminder?.text);
  cell.closest('tr').dataset.oatPatient=patient.id;
  cell.closest('tr').classList.toggle('oat-flagged',active);
  const quickFlag={active,disabled,label:active?'Edit flag':'Add flag',tip:patient.reminder?.text};
  cell.innerHTML=nameHTML(patient,'',{quickFlag});
  cell.querySelector('[data-oat-flag]').onclick=()=>editFlag(patient);
}

export function oatMenu(menu,patient,{phone,details,flag,status}){
  const item=(label,symbol,action,style='')=>{
    const button=document.createElement('button');
    button.type='button';
    button.className='menu-symbol '+style;
    button.dataset.rosterTip=label;
    button.setAttribute('aria-label',label);
    button.innerHTML=symbol;
    button.onclick=()=>{menu.hidePopover();action();};
    menu.append(button);
  };
  if(phone)item(patient.phone?'Edit phone…':'Add phone…',patient.phone?phoneEditIcon:phoneAddIcon,phone);
  if(flag)item(patient.reminder?.text?'Edit flag':'Add flag',activeIssueIcon,flag,'menu-active-issue');
  if(status){
    const active=patient.status==='active';
    item(active?'Move to history':'Reactivate',active?historyIcon:restoreIcon,()=>status(active?'history':'active'),'menu-psych');
    if(patient.statusReview){
      const imported=patient.statusReview.panelStatus;
      item('Keep current status',icon('M5 12l5 5L20 6'),()=>status(patient.status,{review:'keep'}));
      item('Use imported status: '+imported,icon('M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5'),()=>status(imported,{review:'panel'}),'menu-hospital');
    }
  }
  if(details)item('Edit patient',editIcon,details,'menu-edit');
}

export function reminderEditor(host,onSave,onChange){
  const dialog=document.createElement('dialog');
  dialog.className='workos-field-dialog oat-reminder-dialog';
  dialog.setAttribute('aria-label','Patient reminder');
  dialog.innerHTML=`<form>
    <h2></h2><p></p>
    <label>Reminder<textarea name="text" maxlength="500" required rows="4"></textarea></label>
    <p role="alert"></p>
    <div class="actions">
      <button type="button" data-clear>Clear flag</button>
      <button type="button" data-cancel>Cancel</button>
      <button type="submit">Save flag</button>
    </div>
  </form>`;
  host.append(dialog);
  const form=dialog.querySelector('form'),input=form.elements.text;
  const clear=form.querySelector('[data-clear]'),error=form.querySelector('[role=alert]');
  let target,saving=false,opener;
  async function save(text){
    if(saving)return;
    saving=true;
    error.textContent='';
    for(const control of form.elements)control.disabled=true;
    try{
      await onSave(target,text);
      dialog.close();
    }catch(e){
      error.textContent=e.message;
    }finally{
      saving=false;
      for(const control of form.elements)control.disabled=false;
    }
  }
  form.onsubmit=event=>{
    event.preventDefault();
    if(!input.value.trim()){error.textContent='Enter a reminder.';return;}
    void save(input.value.trim());
  };
  clear.onclick=()=>void save(null);
  form.querySelector('[data-cancel]').onclick=()=>dialog.close();
  dialog.oncancel=event=>{if(saving)event.preventDefault();};
  dialog.onclose=()=>{
    form.reset();
    onChange();
    const row=[...host.querySelectorAll('tr[data-oat-patient]')].find(el=>el.dataset.oatPatient===target.id&&el.getClientRects().length);
    (opener?.isConnected?opener:row?.querySelector('.name-flag'))?.focus({preventScroll:true});
    target=null;
  };
  return {
    get open(){return dialog.open;},
    show(patient){
      if(dialog.open||saving)return;
      target=patient;
      opener=document.activeElement;
      input.value=patient.reminder?.text||'';
      clear.hidden=!input.value;
      error.textContent='';
      form.querySelector('h2').textContent=clear.hidden?'Add flag':'Edit flag';
      form.querySelector('p').textContent=patientName(patient);
      dialog.showModal();
      input.focus();
      onChange();
    }
  };
}
