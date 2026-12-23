import {patientNameSearchValues,patientName,formatNameInput as formatRosterName} from './patient-names.mjs?v=20261130-names2';
import {rosterTaskIcon} from './roster-task-icons.mjs?v=20261206-name-symbols1';
import {rosterMessageText,nurseMessageIcon,familyMessageIcon} from './roster-messages.mjs?v=20261217-adp1';
import {patientFieldEditor,avaEditHTML,quickNoteEditor,quickNoteHTML,quickNoteIcon} from './patient-field-controls.mjs?v=20261220-roster1';
import {prepareRosterFieldSave} from './roster-field-save.mjs?v=20261220-roster1';
import {visibleHospitalStay,hospitalSymbol,returnSymbol,hospitalShortDate} from './roster-hospital.mjs?v=20261125-pending-review1';
import {nurseMessageDialog} from './nurse-messages-ui.mjs?v=20261130-names2';
import {billingHistoryIcon,openBillingIcon} from './billing-icons.mjs?v=20261223-slim1';
import {bindRosterTips} from './roster-phone.mjs?v=20261130-names2';
import {updateContact,primaryContact} from './contact-fields.mjs?v=20261129-fixes1';
import {prepareMenuToggle,searchMatches,savedFieldMessage} from './workos-ui.mjs?v=20261129-menu-align1';
import {familyContactsCell,familyContactDialog,contactsMenuHTML} from './roster-contacts.mjs?v=20261130-roster-edit1';
import {withProfile} from './profile-display.mjs?v=20261119-most-connection1';
import {patientKey} from './core.mjs?v=20261217-adp1';
import {activeIssueIcon,pmhxUploadedHTML,refreshPmhxUploads,flagIcon,patientFlagsHTML,nameHTML,phnHTML,demographicsHTML,newPatient,newPatientTasksPending,bindIdentity,validateDemographics,MOST_OPTIONS} from './patient-identity.mjs?v=20261219-quick-note1';
import {updateHospitalStay,hospitalAt,latestHospitalStay,pendingReturnReconciliations,completeReturnReconciliation} from './hospital.mjs?v=20261205-layout2';
import {returnFromHospitalToday,canUndoHospitalReturn,undoHospitalReturn} from './hospital.mjs?v=20261205-layout2';
import {hospitalEditor} from './hospital-entry.mjs?v=20261130-names2';
import {formatDate,formatTimestamp} from './dates.mjs?v=20261119-export1';
import {hospitalFlag,hospitalSummary} from './hospital-ui.mjs?v=20261024-hospital2';
import * as TrimRoster from './patients-core.mjs?v=20261220-roster1';
import {rosterPrintPages} from './roster-print.mjs';
import {visitList} from './visit-list.mjs?v=20261130-names2';
import {RosterRepository} from './roster-repository.mjs?v=20261217-adp1';
import {mergeRoster} from './roster-merge.mjs?v=20261220-roster1';
import {saveRecovery,loadRecovery} from './recovery.mjs?v=20261129-workos1';

const resolveIssueIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="m7.5 12 3 3 6-6"/></svg>';
const urgentIssueIcon=`<svg class="urgent-issue-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
  <path d="M4.5 21V3" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
  <path fill-rule="evenodd" d="M4 3Q8 1.2 13 3T21 3V16Q17 18 12 16T4 16Z M11.6 5.5h2.4l-.3 5.7h-1.8Z M11.6 13.5a1.2 1.2 0 1 0 2.4 0 1.2 1.2 0 1 0-2.4 0"/>
</svg>`;

export async function patientsUI({host,onBirthDate=async()=>{},onChange=()=>{},onRoster=()=>{},onSaved=async()=>{},onUpload=()=>{},onHistory=()=>{},onBilling=()=>{},getLastBillingDate=()=>undefined,onOpenRoster=()=>{}}){

const MAX_D=17;
const LIST_PAGES=[['cedar','cherry','hatzic','fern'],['dewdney','deroche','silver','stave']];




// Documented physician group: TRIM Management, reviewed October 13, 2026.
// Assignments stay private in otherPatients[].doctor; do not infer ownership.
const OTHER_DOCTORS=[
  {name:'Dr. Adam Siemens'},
  {name:'Dr. Celine Laferriere'},
  {name:'Dr. Kirti Aneja'},
  {name:'Dr. Tarun Soni'},
  {name:'Dr. Hamzah Nasir',status:'Onboarding'}
];
const DAYS=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
const MONTHS_S=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];


  const root=host.attachShadow({mode:'open'});
  const [html,css]=await Promise.all(['patients.html','patients.css'].map(async file=>{const r=await fetch('./'+file+'?v=20261223-slim1');if(!r.ok)throw new Error('Could not load TRIM Patients.');return r.text();}));
  const style=document.createElement('style');
  style.textContent=css.replace(/body:not\(\.drive-connected\)/g,':host(:not(.drive-connected))').replace(/body\.drive-connected/g,':host(.drive-connected)').replace(/body\.history-mode/g,':host(.history-mode)').replace(/body\.pb/g,':host(.pb)').replace(/\bbody\b/g,':host').replace(/:root/g,':host')+'\n:host{display:block;min-height:0}header{position:static}#app-title{font-size:20px}';
  const identityCSS=await fetch('./patient-identity.css?v=20261213-roster-flags1').then(r=>r.text());style.textContent+=identityCSS;root.append(style);bindIdentity(root);const content=document.createElement('div');content.innerHTML=html;root.append(content);
  const phoneStyles=document.createElement('link');phoneStyles.rel='stylesheet';phoneStyles.href=new URL('./roster-phone.css?v=20261220-roster1',import.meta.url);root.append(phoneStyles);
  const hideRosterTip=bindRosterTips(root);
  // A stationary pointer and a keyboard focus can be on different flags.
  // Let the most recent interaction reveal just one preview.
  function bindFlagFocus(container,owner){
    container.addEventListener('focusin',event=>owner.toggleAttribute('data-flag-focus',event.target.matches('[data-flag-preview]')));
    container.addEventListener('pointermove',()=>owner.removeAttribute('data-flag-focus'),{passive:true});
  }
  bindFlagFocus(root,host);
  let state={patients:[],otherPatients:[],removedPatients:[],units:[],billingDates:[]};
  let delId=null,editId=null,pendingDateKey=null,calYear=new Date().getFullYear(),calMonth=new Date().getMonth();
  let rosterDocument=null,loadedRosterJSON=null,repository,etag,key,ready=false,dirty=false,writeBlocked=false,pendingSaves=0,saving=false,localError='',message='',serial=Promise.resolve();
  const newPatientFields=['in-name','in-phn','in-room','in-codes','in-ava','in-dob','in-most','in-doctor'];
  let rosterChoices={},rosterConflicts=[],refreshing=false,activeRosterTab='all-patients';
  let hospitalReturns={},issueDraft=null,issueSaving=false,issueDescriptionsExpanded=false;
  const issueDialog=document.createElement('dialog');issueDialog.id='active-issue-dialog';issueDialog.setAttribute('aria-labelledby','active-issue-title');root.append(issueDialog);
  const visitDialog=document.createElement('dialog');visitDialog.id='visit-list-dialog';visitDialog.setAttribute('aria-labelledby','visit-list-title');
  visitDialog.innerHTML='<h2 id="visit-list-title">Active issues + ADP</h2><label>Include<select id="visit-list-scope"><option value="all">All patients</option><option value="patients">My Patients</option><option value="otherPatients">Other Patients</option></select></label><p class="visit-list-context"></p><textarea readonly aria-label="Patient visit list" rows="14"></textarea><p role="status"></p><div class="actions"><button data-copy-visits>Copy text</button><button data-close-visits>Close</button></div>';root.append(visitDialog);
  function renderVisitList(){const list=visitList(liveRoster(),visitDialog.querySelector('select').value);visitDialog.querySelector('textarea').value=list.text;visitDialog.querySelector('.visit-list-context').textContent=list.rows.length+' patients · Search filters do not limit this list.'+(dirty?' Includes your unsaved roster changes.':'');visitDialog.querySelector('[data-copy-visits]').disabled=!list.rows.length;visitDialog.querySelector('[role=status]').textContent='';}
  function openVisitList(){if(!ready||inHistoryView)return;visitDialog.querySelector('select').value=activeRosterTab==='patients'?'patients':activeRosterTab==='other-patients'?'otherPatients':'all';renderVisitList();visitDialog.showModal();}
  visitDialog.querySelector('select').onchange=renderVisitList;
  visitDialog.querySelector('[data-close-visits]').onclick=()=>visitDialog.close();
  visitDialog.querySelector('[data-copy-visits]').onclick=async()=>{const field=visitDialog.querySelector('textarea');try{await navigator.clipboard.writeText(field.value);visitDialog.querySelector('[role=status]').textContent='Copied.';}catch{field.focus();field.select();visitDialog.querySelector('[role=status]').textContent='Select and copy the highlighted text.';}};
  const nurseDialog=nurseMessageDialog(root);
  const messageFeedback=document.createElement('div');messageFeedback.className='patient-message-feedback';messageFeedback.setAttribute('role','status');messageFeedback.setAttribute('aria-live','polite');document.body.append(messageFeedback);let messageFeedbackTimer;
  async function copyPatientMessage(id,kind='nurse'){
    if(!ready||inHistoryView)return;
    try{await navigator.clipboard.writeText(rosterMessageText(kind,hospitalPatient(id),liveRoster().units||[]));fieldFeedback(kind==='family'?'Family message copied':'Nurse message copied');}
    catch{fieldFeedback('Could not copy. Allow clipboard access and try again.');}
  }
  function openNurseMessages(){if(!ready||inHistoryView)return;nurseDialog.show(()=>({roster:liveRoster(),dirty}),activeRosterTab==='patients'?'patients':activeRosterTab==='other-patients'?'otherPatients':'all');}
  function hideFieldFeedback(){
    clearTimeout(messageFeedbackTimer);
    messageFeedback.classList.remove('visible');
    messageFeedback.replaceChildren();
  }
  function fieldFeedback(text,undo){
    hideFieldFeedback();messageFeedback.textContent=text;
    if(undo){
      const button=document.createElement('button');
      button.type='button';button.textContent='Undo';
      button.onclick=async()=>{
        if(!hospitalEditable()){
          button.textContent='Undo when ready';
          return;
        }
        button.disabled=true;
        try{await undo();fieldFeedback('Note restored');}
        catch(e){fieldFeedback(e.message,e.retryable?undo:null);}
      };
      messageFeedback.append(button);
    }
    messageFeedback.classList.add('visible');
    messageFeedbackTimer=setTimeout(hideFieldFeedback,undo?12000:5500);
  }
  async function savePatientField(id,field,expected,next,{patientEditId}={}){
    if(!canEdit())throw new Error('The roster is busy. Try saving again.');
    const fromPatientEdit=['ava','familyContacts'].includes(field)&&patientEditId===id&&editId===id;
    if(issueDraft!==null||(editId!==null&&!fromPatientEdit)||newPatientFields.some(id=>g(id).value.trim()))throw new Error('Finish or cancel the open patient form first.');
    if(fromPatientEdit){
      const patient=hospitalPatient(id);
      if((g(`en-${id}`)&&g(`en-${id}`).value.trim()!==patient.name.trim())||(g(`ep-${id}`)&&g(`ep-${id}`).value.trim()!==(patient.phn||'')))throw new Error('Finish and save the patient name or PHN change before editing '+(field==='ava'?'the Ava number.':'contacts.'));
    }
    saving=true;updateStatus();
    try{
      await serial;
      const remote=await repository.load();
      const prepared=prepareRosterFieldSave({base:JSON.parse(loadedRosterJSON),local:liveRoster(),remote:remote.roster,patientId:id,field,expected,next});
      const saved=await repository.save(prepared.saved,remote.etag);
      const merged=mergeRoster(prepared.saved,prepared.pending,saved.roster);
      if(merged.conflicts.length)throw new Error('Save needs review. Reload to check the saved roster.');
      etag=saved.etag;loadedRosterJSON=JSON.stringify(saved.roster);applyRoster(merged.roster);
      dirty=!TrimRoster.sameRosterContent(merged.roster,saved.roster);
      await persist();onRoster(liveRoster(),{field});
      const label={ava:'Ava EMR number',familyContacts:'Contact'}[field];
      fieldFeedback(savedFieldMessage(label,repository.mode==='local'));
    }finally{saving=false;renderKeepingPatientForm();updateStatus();}
  }
  function renderKeepingPatientForm(){
    const fields=editId===null?[]:[...root.querySelectorAll('.roster-edit input[id],.roster-edit select[id]')].map(el=>({id:el.id,value:el.value,checked:el.checked,defaultValue:el.defaultValue}));
    render();
    for(const field of fields){const el=g(field.id);if(el){if(field.defaultValue!==undefined)el.defaultValue=field.defaultValue;el.value=field.value;if(el.type==='checkbox')el.checked=field.checked;}}
  }
  let identityWasOpen=false,patientEditReturnFocus='[data-patient-edit-ava] .ava-edit';
  function identityFieldChanged(){const open=contactEditor.open||avaEditor.open;if(identityWasOpen&&!open){renderKeepingPatientForm();if(editId!==null)root.querySelector(patientEditReturnFocus)?.focus();}identityWasOpen=open;updateStatus();}
  // Dialogs live in the shared shell so Billing can use the same editors and record owner.
  const contactEditor=familyContactDialog(document.body,async(target,fields)=>{
    const patient=hospitalPatient(target.id);
    if(!patient||patient.name!==target.expectedName||(patient.phn||'')!==target.expectedPhn)throw new Error('Patient identity changed. Reload before saving.');
    const contacts=structuredClone(patient.familyContacts||[]);
    if(JSON.stringify(contacts)!==target.expected)throw new Error('The contacts changed. Reopen the contact before saving.');
    await savePatientField(patient.id,'familyContacts',JSON.parse(target.expected),updateContact(contacts,target.index,fields),target);
  },{onChange:identityFieldChanged});
  const avaEditor=patientFieldEditor(document.body,{kind:'ava',onChange:identityFieldChanged,duplicateAva:(patient,value)=>[...liveRoster().patients,...liveRoster().otherPatients,...liveRoster().removedPatients].some(p=>p.id!==patient.id&&String(p.ava||'')===value),onSave:async(patient,fields,context)=>savePatientField(patient.id,'ava',patient.ava||'',fields.ava,context)});
  const noteEditor=quickNoteEditor(document.body,{
    onSave:stageQuickNote,onChange:updateStatus,undoButton:()=>messageFeedback.querySelector('button')
  });
  async function stageQuickNote(patient,value){
    if(!ready||inHistoryView||saving||refreshing||writeBlocked||pendingSaves)
      throw new Error('Finish the current roster operation, then try again.');
    const previous=liveRoster(),wasDirty=dirty;
    const updated=TrimRoster.editQuickNote(previous,patient,value);
    applyRoster(updated);
    dirty=!loadedRosterJSON||!TrimRoster.sameRosterContent(updated,JSON.parse(loadedRosterJSON));
    try{await persist();}
    catch{
      // No other form or write can start during the recovery transaction. Its
      // previous snapshot still matches this rollback, so retry stays available.
      applyRoster(previous);dirty=wasDirty;localError='';serial=Promise.resolve();updateStatus();
      throw Object.assign(new Error('Could not save locally. Try again.'),{retryable:true});
    }
    // Only replace this patient's pads. Leave the active bill, scroll and search intact.
    const current=hospitalPatient(patient.id);
    const selector='button[data-quick-note="'+CSS.escape(String(patient.id))+'"]';
    for(const container of [root,billingCards]){
      container?.querySelectorAll(selector).forEach(button=>{button.outerHTML=quickNoteHTML(current);});
    }
    if(!value){
      const other=otherPatients().includes(current);
      fieldFeedback('Note cleared',()=>{
        if(otherPatients().includes(hospitalPatient(current.id))!==other)
          throw new Error('The patient moved. Reopen the patient list.');
        return stageQuickNote(current,patient.quickNote);
      });
    }
  }
  let billingCards;
  function openQuickNote(button,patient){
    if(!hospitalEditable())return fieldFeedback('Finish or resolve the current roster operation before editing a note.');
    if(button.dataset.quickNote!==String(patient.id))return fieldFeedback('Patient identity changed. Reopen the patient list.');
    const unit=liveRoster().units.find(u=>u.id===patient.unit);
    hideFieldFeedback();
    noteEditor.show(patient,unit?.name||patient.unit,button);
  }
  function editFamilyContact(button){if(hospitalEditable())contactEditor.show(hospitalPatient(button.closest('tr').dataset.rosterPatient));}
  root.addEventListener('click',event=>{
    const note=event.target.closest?.('[data-quick-note]');
    if(note)return openQuickNote(note,hospitalPatient(note.closest('[data-roster-patient]').dataset.rosterPatient));
    const contact=event.target.closest?.('[data-contact-index]'),ava=event.target.closest?.('.ava-edit');
    const contactSection=contact?.closest('[data-patient-edit-contacts]');
    if(contactSection){
      const id=contactSection.dataset.patientEditContacts;
      if(editId===id&&canEdit()&&!contactEditor.open&&!avaEditor.open){
        const add=contact.dataset.contactIndex==='-1';
        patientEditReturnFocus=add?'[data-patient-edit-contacts] [data-contact-index="-1"]':'[data-patient-edit-contacts] [data-contact-index="all"]';
        contactEditor.show(hospitalPatient(id),add?-1:undefined,false,{patientEditId:id});
      }
      return;
    }
    const section=ava?.closest('[data-patient-edit-ava]');
    if(section){
      const id=section.dataset.patientEditAva;
      if(editId===id&&canEdit()&&!contactEditor.open&&!avaEditor.open){patientEditReturnFocus='[data-patient-edit-ava] .ava-edit';avaEditor.show(hospitalPatient(id),{patientEditId:id});}
      return;
    }
    if(contact&&ready&&!inHistoryView){
      const patient=hospitalPatient(contact.closest('[data-roster-patient]').dataset.rosterPatient);
      contact.closest('[popover]')?.hidePopover();
      contactEditor.show(patient,undefined,false,{readOnly:!hospitalEditable(),readOnlyMessage:hasForm()?'Finish or cancel the open patient form to change these contacts.':'Finish or resolve the current roster operation to change contacts.'});
      return;
    }
    if(ava&&hospitalEditable()){
      const patient=hospitalPatient(ava.closest('[data-roster-patient]').dataset.rosterPatient);
      ava.closest('[popover]')?.hidePopover();avaEditor.show(patient);
    }
  });
  function editIdentityFromBilling(key,field,index,primary=false){
    const editable=hospitalEditable();
    if(!editable&&(field==='ava'||Number.isInteger(index)))throw new Error('Finish or resolve the open roster operation before editing contact details.');
    const matches=[...liveRoster().patients,...liveRoster().otherPatients].filter(p=>patientKey(p)===key);
    if(matches.length!==1)throw new Error('A current roster record is required to edit these details.');
    if(field==='ava')avaEditor.show(matches[0]);else contactEditor.show(matches[0],index,primary,{readOnly:!editable,readOnlyMessage:'Finish or resolve the open roster operation to change contacts.'});
  }
  function openBilling(id){if(!inHistoryView)onBilling(patientKey(hospitalPatient(id)));}
  function billingOwner(key){
    const matches=[...liveRoster().patients,...liveRoster().otherPatients].filter(p=>patientKey(p)===key);
    if(matches.length!==1)throw new Error('A unique current roster record is required for patient actions.');
    return matches[0];
  }
  function billingActionsHTML(key){
    const p=billingOwner(key);
    return `<button type="button" class="roster-icon patient-actions-toggle" data-billing-patient-menu aria-label="Actions for ${esc(patientName(p))}" data-roster-tip="Patient actions">⋯</button>`+patientActionsMenu(p,otherPatients().some(o=>o.id===p.id),true);
  }
  function bindBillingActions(container){
    billingCards=container;
    bindFlagFocus(container,container);
    container.addEventListener('click',async event=>{
      const button=event.target.closest('[data-quick-note],[data-billing-patient-menu],.patient-actions-menu button');
      if(!button||button.disabled)return;
      try{
        if(button.hasAttribute('data-quick-note'))return openQuickNote(button,billingOwner(button.closest('[data-patient]').dataset.patient));
        const wrapper=button.closest('[data-roster-owner-key]'),p=billingOwner(wrapper.dataset.rosterOwnerKey);
        let menu=wrapper.querySelector('.patient-actions-menu');
        if(button.hasAttribute('data-billing-patient-menu')){
          // Save/refresh may finish after the card was rendered. Read current guards.
          if(!menu.matches(':popover-open')){
            menu.outerHTML=patientActionsMenu(p,otherPatients().some(o=>o.id===p.id),true);
            menu=wrapper.querySelector('.patient-actions-menu');
          }
          prepareMenuToggle(menu,button);return;
        }
        menu.hidePopover();
        if(button.hasAttribute('data-contact-index')){editIdentityFromBilling(patientKey(p),'contact');return;}
        const match=/^(\w+)\((.*)\)$/.exec(button.dataset.click||'');
        const allowed=new Set(['openActiveIssue','togglePatientFlag','editHospitalDates','uploadDocuments','promptDel','startEdit']);
        if(!match||!allowed.has(match[1]))throw new Error('Unknown patient action.');
        const args=argumentsFor(match[2],button);
        if(args[0]!==String(p.id))throw new Error('Patient identity changed. Reopen the menu.');
        if(match[1]!=='uploadDocuments'&&!hospitalEditable())throw new Error('Finish or resolve the current roster operation first.');
        // General management uses the actual roster workflow, retaining Billing drafts.
        if(['openActiveIssue','editHospitalDates','promptDel','startEdit'].includes(match[1])){
          onOpenRoster();showTab('all-patients');g('roster-search').value=p.phn||p.name;render();
        }
        if(match[1]==='startEdit')args[1]=0;
        await actions[match[1]](...args);
        if(match[1]==='startEdit')root.querySelector('.roster-edit input')?.focus();
      }catch(error){fieldFeedback(error.message);}
    });
  }
  const review=document.createElement('dialog');review.id='roster-conflict-dialog';root.append(review);
  function showRosterConflicts(){
    const detail=value=>value===undefined?'Removed / not present':typeof value==='object'?JSON.stringify(value,null,2):String(value);
    review.innerHTML='<h2>Review patient changes</h2><p>These details changed differently on both computers. Other changes will be combined.</p>'+rosterConflicts.map((c,n)=>`<article><strong>${esc(c.label)}</strong><div class="roster-versions"><section><h3>Saved in Drive</h3><pre>${esc(detail(c.drive))}</pre></section><section><h3>Pending on this computer</h3><pre>${esc(detail(c.local))}</pre></section></div><label><input type="radio" name="roster-${n}" data-choice="${n}" value="drive"> Keep Drive</label> <label><input type="radio" name="roster-${n}" data-choice="${n}" value="local"> Keep local</label></article>`).join('')+'<button id="roster-apply" disabled>Apply choices locally</button> <button id="roster-close">Close</button><p>Use Save to Drive when finished. Reload saved roster keeps a recovery copy before discarding local edits.</p>';
    review.querySelectorAll('[data-choice]').forEach(el=>el.onchange=()=>{const c=rosterConflicts[Number(el.dataset.choice)];rosterChoices[c.id]={token:c.token,side:el.value};review.querySelector('#roster-apply').disabled=!rosterConflicts.every(c=>rosterChoices[c.id]?.token===c.token);});
    review.querySelector('#roster-close').onclick=()=>review.close();
    review.querySelector('#roster-apply').onclick=async()=>{try{await refresh(true);}catch(e){setSS(e.message,false);}};
    if(!review.open)review.showModal();
  }
  async function refresh(showConflicts=false){
    if(!ready||saving||refreshing||hasForm()||inHistoryView)return false;
    refreshing=true;updateStatus();
    try{
      await serial;const saved=await repository.load();if(hasForm())return false;
      if(saved.etag===etag&&!writeBlocked)return false;
      const merged=dirty?mergeRoster(loadedRosterJSON?JSON.parse(loadedRosterJSON):null,liveRoster(),saved.roster,rosterChoices):{roster:saved.roster,conflicts:[]};
      rosterConflicts=merged.conflicts;
      if(rosterConflicts.length){writeBlocked=true;if(showConflicts)showRosterConflicts();return true;}
      applyRoster(merged.roster);etag=saved.etag;loadedRosterJSON=JSON.stringify(saved.roster);
      dirty=!TrimRoster.sameRosterContent(merged.roster,saved.roster);writeBlocked=false;rosterChoices={};
      if(review.open)review.close();await persist();render();onRoster(liveRoster());return true;
    }finally{refreshing=false;updateStatus();}
  }
  function currentRoster(){return {...rosterDocument,patients:state.patients,removedPatients:state.removedPatients,units:state.units,billingDates:state.billingDates};}
  function applyRoster(raw){rosterDocument=TrimRoster.normalize(raw);for(const name of ['patients','removedPatients','units','billingDates'])state[name]=rosterDocument[name];}
  function canEdit(){if(!ready||inHistoryView||writeBlocked||saving||refreshing||localError){alert('Finish or resolve the current roster operation before editing.');return false;}return true;}
  function setSS(text,ok){message=text;g('ss').textContent=text;g('ss').style.color=ok?'rgba(255,255,255,.9)':'#ffe0a5';}
  function updateStatus(){
    setSS(localError?'Local recovery failed — keep this tab open':writeBlocked?'Conflict — local changes retained':pendingSaves?'Saving locally…':dirty?'Saved locally · not yet in Drive':ready?(repository.mode==='local'?'Saved in Drive folder · sync unverified':'Saved in Drive'):'Open the workspace to load patients',!dirty&&!writeBlocked&&!localError);
    g('btn-connect').disabled=saving||pendingSaves>0;g('btn-connect').dataset.state=writeBlocked?'error':'ok';
    const editable=hospitalEditable();
    root.querySelectorAll('[data-quick-note],[data-flag-preview],[data-active-issue-action],[data-hospital-roster-action],[data-patient-flag-action],[data-roster-edit-action],[data-med-reconciliation],[data-pmhx-uploaded]').forEach(button=>button.disabled=!editable);
    billingCards?.querySelectorAll('[data-quick-note]').forEach(button=>button.disabled=!editable);
    for(const id of ['roster-search','other-doctor-filter'])g(id).disabled=editId!==null;
    root.querySelectorAll('[data-pmhx-uploaded]').forEach(input=>{input.dataset.pmhxEditable=hospitalEditable()?'yes':'no';input.dataset.pmhxManual=[...state.patients,...otherPatients()].find(p=>String(p.id)===input.dataset.pmhxUploaded)?.pmhxUploadedDate||'';});refreshPmhxUploads(root);
    onChange();
  }
  function liveRoster(){return inHistoryView&&liveStateBackup?{...currentRoster(),...liveStateBackup}:currentRoster();}
  const isForm=el=>/^(in-|en-|epref-|ep-|eu-|er-|ec-|ea-|edob-|emost-|epf-|epal-)/.test(el.id||'');
  function formValues(){return Object.fromEntries([...root.querySelectorAll('input[id],select[id]')].filter(isForm).map(el=>[el.id,el.type==='checkbox'?el.checked:el.value]));}
  function hasForm(){return noteEditor.open||contactEditor.open||avaEditor.open||issueDraft!==null||editId!==null||newPatientFields.some(id=>g(id).value.trim())||g('in-pflag').checked||g('in-palliative').checked;}
  function persist(){
    if(!ready)return Promise.resolve();pruneHospitalReturns();const snapshot={roster:structuredClone(liveRoster()),etag,base:loadedRosterJSON,dirty,editId,activeRosterTab,form:formValues(),hospitalReturns:structuredClone(hospitalReturns),issueDraft:issueDraft?structuredClone(issueDraft):null};pendingSaves++;
    serial=serial.catch(()=>{}).then(()=>saveRecovery(key,snapshot)).then(()=>{pendingSaves--;localError='';updateStatus();}).catch(e=>{pendingSaves--;localError=e.message;updateStatus();throw e;});updateStatus();return serial;
  }
  function stageRoster(){dirty=true;onRoster(liveRoster());return persist();}
  async function connect(adapter,dataset){
    if(dirty||hasForm())throw new Error('Save or discard TRIM Patients changes before reconnecting.');
    repository=new RosterRepository(adapter);key=`patients:${dataset}:${adapter.mode}`;
    const saved=await repository.load();applyRoster(saved.roster);etag=saved.etag;loadedRosterJSON=JSON.stringify(saved.roster);ready=true;dirty=false;writeBlocked=false;
    const recovered=await loadRecovery(key);
    hospitalReturns=recovered?.dirty?recovered.hospitalReturns||{}:{};
    if(recovered?.dirty){TrimRoster.normalize(recovered.roster);applyRoster(recovered.roster);dirty=true;writeBlocked=recovered.etag!==etag;etag=recovered.etag;loadedRosterJSON=recovered.base;}
    host.classList.add('drive-connected');render();renderCal();
    if(recovered?.editId&&[...state.patients,...otherPatients()].some(p=>String(p.id)===String(recovered.editId))){
      const tab=otherPatients().some(p=>String(p.id)===String(recovered.editId))?'other-patients':'patients';
      showTab(tab,root.querySelector('[data-click="showTab(\''+tab+'\',this)"]'));editId=recovered.editId;render();
    }
    if(recovered?.form)for(const [id,value]of Object.entries(recovered.form)){const el=g(id);if(el){if(el.type==='checkbox')el.checked=value===true;else el.value=String(value);}}
    if(recovered?.issueDraft&&[...state.patients,...otherPatients()].some(p=>String(p.id)===String(recovered.issueDraft.patientId))){issueDraft=recovered.issueDraft;if(!host.hidden)renderIssueEditor();}
    if(hasForm()){if(editId===null&&!issueDraft)g('add-patient').open=true;updateToolbar();}updateStatus();onRoster(liveRoster());
  }
  async function save(){
    if(!ready)throw new Error('TRIM Patients is not loaded.');await serial;if(localError)throw new Error('TRIM Patients local recovery needs attention.');await refresh(true);if(writeBlocked)throw new Error('Review the patient details changed on both computers, then save again.');
    if(!dirty)return;saving=true;updateStatus();
    try{const result=await repository.save(liveRoster(),etag);hospitalReturns={};await onSaved(result.roster);etag=result.etag;loadedRosterJSON=JSON.stringify(result.roster);dirty=false;
      if(inHistoryView){liveStateBackup={patients:result.roster.patients,units:result.roster.units,billingDates:result.roster.billingDates};rosterDocument=result.roster;state.removedPatients=result.roster.removedPatients||[];}
      else applyRoster(result.roster);
      await persist();onRoster(result.roster);
    }catch(e){if(e.status===409)writeBlocked=true;throw e;}finally{saving=false;render();updateStatus();}
  }
  async function gConnect(){
    if(!ready||saving||refreshing)return;
    if((dirty||hasForm())&&!confirm('Discard local roster edits and reload the saved roster? A recovery copy will remain on this device.'))return;
    await serial;const saved=await repository.load();
    if(dirty||hasForm())await saveRecovery(key+':discarded',{roster:liveRoster(),etag,dirty:true,base:loadedRosterJSON,editId,form:formValues(),issueDraft});
    issueDraft=null;if(issueDialog.open)issueDialog.close();
    inHistoryView=false;liveStateBackup=null;host.classList.remove('history-mode');g('history-banner').style.display='none';editId=null;
    applyRoster(saved.roster);etag=saved.etag;loadedRosterJSON=JSON.stringify(saved.roster);dirty=false;writeBlocked=false;newPatientFields.forEach(id=>g(id).value='');g('in-pflag').checked=false;g('in-palliative').checked=false;
    rosterChoices={};rosterConflicts=[];hospitalReturns={};if(review.open)review.close();render();renderCal();await persist();onRoster(saved.roster);updateStatus();
  }
  function listSnapshots(){return repository.snapshots();}
  function loadSnapshot(id){return repository.snapshot(id);}
  function showPrint(title,body,billing){
    if(!ready||saving||writeBlocked)throw new Error('Resolve the roster operation before printing.');
    const dialog=document.getElementById('patients-print-dialog');
    document.getElementById('patients-print-title').textContent=title;
    document.getElementById('patients-print-frame').srcdoc='<!doctype html><html><head><meta charset="utf-8"><title>'+esc(title)+'</title><link rel="stylesheet" href="'+new URL('./patients.css?v=20261220-roster1',location.href).href+'"><style>'+identityCSS+'body{background:white}.patient-flag{width:14px;height:14px;font-size:13px}.patient-flag svg{width:12px;height:12px}#print-trim,#print-billing{display:block!important}</style></head><body class="drive-connected'+(billing?' pb':'')+'"><div id="'+(billing?'print-billing':'print-trim')+'">'+body+'</div></body></html>';
    dialog.showModal();
  }
  const actions={activateFlagPreview,completeHospitalReconciliation,toggleIssueDescriptions,copyPatientMessage,recordHospitalReturn,openNurseMessages,changeUnitFloor,resolveIssueFromRow,undoIssueFromRow,editFamilyContact,openBilling,openVisitList,openActiveIssue,updateToolbar,openBillingHistory,togglePmhxUploaded,toggleMedReconciliation,togglePatientFlag,returnToday,undoReturn,editHospitalDates,showPatientActions,renderUList,uploadDocuments,showTab,addPatient,addUnit,calNext,calPrev,calSelectDay,cancelEdit,cancelSeen,clearDates,closeModal,confirmDel,confirmSeen,delUnit,editSeen,exitHistoryView,gConnect,printBilling,printTrim,promptDel,removeDate,saveEdit,startEdit,toggleU,viewSnapshot,renderOtherPatients};
  function argumentsFor(text,element){
    if(!text.trim())return [];const parts=text.match(/'(?:[^']*)'|\bthis\b|\d+/g)||[];
    if(parts.join(',').replace(/\s/g,'')!==text.replace(/\s/g,''))throw new Error('Invalid patient action.');
    return parts.map(value=>value==='this'?element:value[0]==="'"?value.slice(1,-1):Number(value));
  }
  for(const type of ['click','input','change'])root.addEventListener(type,async event=>{
    const target=event.target,element=target.closest(`[data-${type}]`);
    if ((event.inputType==='insertFromPaste' || type==='change') && target.matches('#in-name, input[id^="en-"]')) {
      const value=target.value, formatted=formatRosterName(value);
      if (formatted!==value) {
        const caret=formatRosterName(value.slice(0,target.selectionEnd)).length;
        target.value=formatted;
        target.setSelectionRange(caret,caret);
      }
    }
    try{if(element){if(type==='click'){element.closest('[popover]')?.hidePopover();g('roster-more').open=false;}const match=/^(\w+)\((.*)\)$/.exec(element.getAttribute('data-'+type));if(!match||!actions[match[1]])throw new Error('Unknown patient action.');await actions[match[1]](...argumentsFor(match[2],element));}
      if(type!=='click'&&ready&&!inHistoryView&&isForm(target))void persist().catch(()=>{});
    }catch(e){setSS(e.message,false);alert(e.message);}
  });
  async function setHospitalStay(key,fields,expected){
    guardHospitalEdit();
    await serial;
    guardHospitalEdit();
    const raw=liveRoster(),p=['patients','otherPatients','removedPatients'].flatMap(c=>raw[c]||[]).find(p=>'phn:'+String(p.phn||'').replace(/\D/g,'')===key);
    if(!p||JSON.stringify(p.hospitalStays||[])!==expected)throw new Error('Hospital dates changed. Reopen the hospital form before saving.');
    const before=p.hospitalStays?.find(s=>s.id===fields.id);
    applyRoster(updateHospitalStay(raw,key,fields,TrimRoster.today()));
    if(before&&!before.returnedDate&&fields.returnedDate){const after=hospitalPatient(p.id).hospitalStays.find(s=>s.id===fields.id);hospitalReturns[p.id]={key,patientId:p.id,before:structuredClone(before),after:structuredClone(after)};}
    await stageRoster();render();updateStatus();
  }
  function focusSearch(){
    if(host.hidden||hasForm()||root.querySelector('dialog[open]')||document.querySelector('dialog[open]'))return;
    g('roster-search').focus({preventScroll:true});
  }
  const api={focusSearch,billingActionsHTML,bindBillingActions,refreshProfiles:()=>{if(!hasForm())render();},editIdentity:editIdentityFromBilling,pendingChanges:()=>dirty&&loadedRosterJSON?TrimRoster.pendingRosterChanges(JSON.parse(loadedRosterJSON),liveRoster()):[],activate:()=>{if(issueDraft)renderIssueEditor();else if(!hasForm())showTab('all-patients');},render,setHospitalStay,connect,save,refresh,reload:gConnect,state:()=>({dirty,busy:saving||refreshing||pendingSaves>0,error:localError||writeBlocked,ready,mode:repository?.mode,draft:hasForm()}),hasChanges:()=>dirty||hasForm()||pendingSaves>0,beforeLock:async()=>{await serial;},roster:()=>liveRoster()};
  const rosterHospitalEditor=hospitalEditor({patients:api,guard:guardHospitalEdit,notify:text=>setSS(text,true),host:root,dialogId:'roster-hospital-dialog'});
  function hospitalEditable(){return ready&&!inHistoryView&&!writeBlocked&&!saving&&!refreshing&&!pendingSaves&&!localError&&!hasForm();}
  function guardHospitalEdit(){if(!hospitalEditable())throw new Error('Finish or resolve the current Patient edit before changing hospital dates.');}
  function hospitalPatient(id){const p=[...state.patients,...otherPatients()].find(p=>String(p.id)===String(id));if(!p)throw new Error('Patient no longer present in the active roster.');return p;}
  function openActiveIssue(id){
    if(!hospitalEditable())throw new Error('Finish or resolve the current roster edit first.');
    const p=hospitalPatient(id);
    issueDraft={patientId:String(p.id),description:TrimRoster.hasActiveIssue(p)?p.activeIssue.description:'',reallyUrgent:TrimRoster.hasReallyUrgentIssue(p),expected:JSON.stringify(p.activeIssue||null)};
    renderIssueEditor();void persist().catch(()=>{});updateStatus();
  }
  function renderIssueEditor(){
    const p=hospitalPatient(issueDraft.patientId),active=TrimRoster.hasActiveIssue(p),past=[...(p.activeIssue?.history||[]),...(!active&&p.activeIssue?[p.activeIssue]:[])];
    // Drafts recovered from earlier versions have no priority selection.
    issueDraft.reallyUrgent??=TrimRoster.hasReallyUrgentIssue(p);
    const location=[state.units.find(u=>u.id===p.unit)?.name||p.unit,p.room].filter(Boolean).join(' · ');
    issueDialog.innerHTML=`<form>
      <div class="issue-heading">
        <h2 id="active-issue-title">Active issue</h2>
        <button type="button" class="issue-dismiss" aria-label="Close active issue editor" title="Close active issue editor">×</button>
      </div>
      <p class="issue-patient-name"><strong>${esc(patientName(p))}</strong> ${esc(location)}</p>
      <label for="issue-description">Issue and follow-up needed</label>
      <textarea id="issue-description" maxlength="500" rows="4" required placeholder="For example: respiratory illness — reassess symptoms and recovery."></textarea>
      <label class="issue-priority"><input type="checkbox" id="issue-urgent" ${issueDraft.reallyUrgent?'checked':''}>Really urgent
        <span class="issue-priority-preview" aria-hidden="true">${activeIssueIcon}${urgentIssueIcon}</span>
      </label>
      <p class="issue-save-hint">Updates are saved with your roster using Save to Drive.</p>
      <p data-issue-error role="alert"></p>
      <div class="issue-actions">
        <button class="btn btn-green" type="submit">${active?'Update issue':'Add active issue'}</button>
        <button class="btn btn-ghost" type="button" data-close-issue>Cancel</button>
        ${active?`<button class="btn btn-ghost" type="button" data-resolve-issue>${resolveIssueIcon}Mark resolved</button>`:''}
      </div>
      ${past.length?`<details class="resolved-issues"><summary>Resolved issues (${past.length})</summary>${past.reverse().map(i=>
        `<article><strong>Resolved ${esc(formatTimestamp(i.resolvedAt))}${i.reallyUrgent?' · Really urgent':''}</strong><p>${esc(i.description)}</p></article>`).join('')}</details>`:''}
    </form>`;
    const input=issueDialog.querySelector('textarea');input.value=issueDraft.description;
    input.oninput=()=>{issueDraft.description=input.value;void persist().catch(()=>{});};
    issueDialog.querySelector('#issue-urgent').onchange=event=>{
      issueDraft.reallyUrgent=event.target.checked;
      void persist().catch(()=>{});
    };
    issueDialog.querySelector('form').onsubmit=e=>{e.preventDefault();void finishActiveIssue(false);};
    const resolve=issueDialog.querySelector('[data-resolve-issue]');if(resolve)resolve.onclick=()=>void finishActiveIssue(true);
    const dismiss=()=>void closeActiveIssue().catch(e=>setSS(e.message,false));
    issueDialog.querySelectorAll('[data-close-issue],.issue-dismiss').forEach(button=>button.onclick=dismiss);
    issueDialog.oncancel=e=>{e.preventDefault();dismiss();};
    if(!issueDialog.open)issueDialog.showModal();input.focus();
  }
  async function closeActiveIssue(){
    if(issueSaving)return;
    const p=hospitalPatient(issueDraft.patientId),original=TrimRoster.hasActiveIssue(p)?p.activeIssue.description:'';
    const changed=issueDraft.description!==original||issueDraft.reallyUrgent!==TrimRoster.hasReallyUrgentIssue(p);
    if(changed&&!confirm('Discard the unsaved changes to this issue?'))return;
    issueDraft=null;issueDialog.close();await persist();updateStatus();
  }
  async function finishActiveIssue(resolve){
    if(issueSaving)return;issueSaving=true;issueDialog.querySelectorAll('button,textarea,input').forEach(el=>el.disabled=true);
    try{
      await serial;
      if(!ready||inHistoryView||writeBlocked||saving||refreshing||localError)throw new Error('Resolve the current roster operation before updating this issue.');
      const p=hospitalPatient(issueDraft.patientId);
      if(JSON.stringify(p.activeIssue||null)!==issueDraft.expected)throw new Error('This issue changed. Cancel and reopen it before editing.');
      // Keep the last wording and priority in the resolved record.
      let next=TrimRoster.saveActiveIssue(liveRoster(),p.id,issueDraft.description,{reallyUrgent:issueDraft.reallyUrgent});
      if(resolve)next=TrimRoster.resolveActiveIssue(next,p.id);
      applyRoster(next);issueDraft=null;issueDialog.close();await stagePatientChange();
    }catch(e){if(issueDraft)issueDialog.querySelector('[data-issue-error]').textContent=e.message;else{render();setSS(e.message,false);}}
    finally{issueSaving=false;issueDialog.querySelectorAll('button,textarea,input').forEach(el=>el.disabled=false);}
  }
  const issueUndo=new Map();
  async function resolveIssueFromRow(id){
    if(!hospitalEditable())throw Error('Finish the current roster operation first.');
    const expected=JSON.stringify(hospitalPatient(id).activeIssue);await serial;
    if(!hospitalEditable()||JSON.stringify(hospitalPatient(id).activeIssue)!==expected)throw Error('This issue changed. Review it before resolving.');
    const before=structuredClone(hospitalPatient(id).activeIssue),next=TrimRoster.resolveActiveIssue(liveRoster(),id);
    applyRoster(next);issueUndo.set(String(id),{before,after:JSON.stringify(hospitalPatient(id).activeIssue)});await stagePatientChange();
  }
  async function undoIssueFromRow(id){
    if(!hospitalEditable())throw Error('Finish the current roster operation first.');await serial;const undo=issueUndo.get(String(id));
    if(!hospitalEditable()||!undo||JSON.stringify(hospitalPatient(id).activeIssue)!==undo.after)throw Error('This issue changed. Reopen it to review the current details.');
    const next=structuredClone(liveRoster());for(const p of [...next.patients,...(next.otherPatients||[])])if(String(p.id)===String(id))p.activeIssue=structuredClone(undo.before);
    applyRoster(TrimRoster.validate(next));issueUndo.delete(String(id));await stagePatientChange();
  }
  function issueDescriptionsIcon(){return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12"/><circle cx="12" cy="12" r="3"/>${issueDescriptionsExpanded?'<path d="M3 3l18 18"/>':''}</svg>`;}
  function issueDescriptionsLabel(){return `${issueDescriptionsExpanded?'Hide':'Show'} all active-issue descriptions`;}
  function issueDescriptionsToggle(key='active-issues'){return `<button type="button" class="issue-descriptions-toggle" aria-label="${issueDescriptionsLabel()}" data-roster-tip="${issueDescriptionsLabel()}" aria-expanded="${issueDescriptionsExpanded}" aria-controls="ub-${key}" data-click="toggleIssueDescriptions(this)">${issueDescriptionsIcon()}</button>`;}
  function toggleIssueDescriptions(button){
    issueDescriptionsExpanded=!issueDescriptionsExpanded;hideRosterTip();
    root.querySelectorAll('.active-issue-description').forEach(description=>description.hidden=!issueDescriptionsExpanded);
    root.querySelectorAll('.issue-descriptions-toggle').forEach(toggle=>{toggle.setAttribute('aria-expanded',String(issueDescriptionsExpanded));toggle.setAttribute('aria-label',issueDescriptionsLabel());toggle.dataset.rosterTip=issueDescriptionsLabel();toggle.innerHTML=issueDescriptionsIcon();});
    // Opening descriptions also reveals a collapsed section without changing patient data.
    if(issueDescriptionsExpanded)root.querySelectorAll('.issue-descriptions-toggle').forEach(toggle=>setGroupOpen(g(toggle.getAttribute('aria-controls')),true));
  }
  function flagPreview(p,kind,label,icon,className=''){
    if(inHistoryView)return '';
    const popup=kind==='issue'||kind==='hospital'?'aria-haspopup="dialog"':'';
    return `<button type="button" class="roster-flag-preview ${className}" data-flag-preview="${kind}" data-click="activateFlagPreview(this)" data-roster-tip="${label}" aria-label="${label} for ${esc(patientName(p))}" ${popup} ${hospitalEditable()?'':'disabled'}>${icon}</button>`;
  }
  function activateFlagPreview(button){
    const id=button.closest('[data-roster-patient]').dataset.rosterPatient;
    const p=hospitalPatient(id),kind=button.dataset.flagPreview;
    // A stale preview must never clear an already active flag.
    if(kind==='palliativeFlag'||kind==='pFlag'){
      if(!p[kind])return togglePatientFlag(id,kind);
      return;
    }
    let dialog;
    if(kind==='issue'&&!TrimRoster.hasActiveIssue(p)){
      openActiveIssue(id);
      dialog=issueDialog;
    }else if(kind==='hospital'&&!visibleHospitalStay(p,TrimRoster.today())){
      // An expired return is still in the history. Start a new stay, never edit the old one.
      rosterHospitalEditor.open({...p,key:hospitalKey(p)},TrimRoster.today());
      dialog=g('roster-hospital-dialog');
    }else return;
    button.classList.add('is-editing');
    dialog.addEventListener('close',()=>button.classList.remove('is-editing'),{once:true});
  }
  function activeIssueSummary(p){
    if(!TrimRoster.hasActiveIssue(p))return flagPreview(p,'issue','Add active issue',activeIssueIcon,'roster-icon');
    const urgent=TrimRoster.hasReallyUrgentIssue(p),icon=urgent?urgentIssueIcon:activeIssueIcon;
    const reason=esc(p.activeIssue.description);
    const hint=`class="active-issue-badge${urgent?' really-urgent-flag':''}" data-roster-tip="${urgent?'Really urgent · ':''}${reason}" aria-label="${urgent?'Really urgent active issue':'Active issue'}: ${reason}"`;
    return inHistoryView ? `<span tabindex="0" role="img" ${hint}>${icon}</span>` :
      `<button type="button" ${hint} data-active-issue-action data-click="openActiveIssue('${esc(p.id)}')" ${hospitalEditable()?'':'disabled'}>${icon}</button>`;
  }
  function hospitalKey(p){return 'phn:'+String(p.phn||'').replace(/\D/g,'');}
  function pruneHospitalReturns(){
    const saved=loadedRosterJSON?JSON.parse(loadedRosterJSON):null;
    for(const [id,undo] of Object.entries(hospitalReturns))if(!canUndoHospitalReturn(liveRoster(),undo)||(saved&&canUndoHospitalReturn(saved,undo)))delete hospitalReturns[id];
  }
  async function stagePatientChange(){
    dirty=!TrimRoster.sameRosterContent(liveRoster(),JSON.parse(loadedRosterJSON));
    onRoster(liveRoster());await persist();render();updateStatus();
  }
  async function returnToday(id){
    guardHospitalEdit();const p=hospitalPatient(id),result=returnFromHospitalToday(liveRoster(),hospitalKey(p),TrimRoster.today());
    applyRoster(result.roster);hospitalReturns[id]=result.undo;await stagePatientChange();
  }
  async function undoReturn(id){
    guardHospitalEdit();pruneHospitalReturns();const undo=hospitalReturns[id];
    if(!undo)throw new Error('This return has been saved or changed. Use Edit hospital dates to make a correction.');
    applyRoster(undoHospitalReturn(liveRoster(),undo));delete hospitalReturns[id];await stagePatientChange();
  }
  function recordHospitalReturn(id){const p=hospitalPatient(id);rosterHospitalEditor.open({...p,key:hospitalKey(p)},TrimRoster.today(),latestHospitalStay(p,TrimRoster.today()),true);}
  function editHospitalDates(id){const p=hospitalPatient(id);rosterHospitalEditor.open({...p,key:hospitalKey(p)},TrimRoster.today(),latestHospitalStay(p,TrimRoster.today()));}
  async function toggleMedReconciliation(id){
    if(!hospitalEditable())throw new Error('Finish or resolve the current roster edit first.');
    const p=hospitalPatient(id);
    applyRoster(TrimRoster.setMedReconciliation(liveRoster(),id,!p.medReconciliationDate));
    await stagePatientChange();
  }
  async function completeHospitalReconciliation(id,stayId,returnedDate){
    if(!hospitalEditable())throw new Error('Finish or resolve the current roster edit first.');
    await serial;
    if(!hospitalEditable())throw new Error('Finish or resolve the current roster edit first.');
    const p=hospitalPatient(id);
    applyRoster(completeReturnReconciliation(liveRoster(),hospitalKey(p),stayId,returnedDate,TrimRoster.today()));
    await stagePatientChange();
  }
  async function togglePmhxUploaded(id){
    if(!hospitalEditable())throw new Error('Finish or resolve the current roster edit first.');
    const p=hospitalPatient(id);
    applyRoster(TrimRoster.setPmhxUploaded(liveRoster(),id,!p.pmhxUploadedDate));
    await stagePatientChange();
  }
  function openBillingHistory(id){onHistory(hospitalKey(hospitalPatient(id)));}
  async function togglePatientFlag(id,flag){
    if(!hospitalEditable())throw new Error('Finish or resolve the current roster edit before changing flags.');
    const p=hospitalPatient(id);
    // The same heart cycles off → palliative → ADP → off in the row and patient menu.
    const target=flag==='palliativeFlag'&&p.palliativeFlag===true&&!TrimRoster.isOnADP(p)?'onADP':flag;
    applyRoster(TrimRoster.setPatientFlag(liveRoster(),id,target,!p[target]));
    await stagePatientChange();
  }
  function rosterHospital(p){
    const date=TrimRoster.today(),display=visibleHospitalStay(p,date);
    if(!display)return inHistoryView?'':`<span class="hospital-stamp hospital-preview">${flagPreview(p,'hospital','Record hospital admission',hospitalSymbol,'hospital-symbol')}</span>`;
    const {stay,active}=display,id=esc(p.id),undo=hospitalReturns[p.id];
    const admissionLabel=(active?'In hospital since ':'Hospital admission: ')+formatDate(stay.admittedDate);
    const returnLabel=active?'Record return from hospital':'Returned '+formatDate(stay.returnedDate)+'. Edit dates';
    const button=inHistoryView?(active?'':`<span class="hospital-symbol returned" role="img" aria-label="${esc(returnLabel)}">${returnSymbol}</span>`):`<button type="button" class="hospital-symbol roster-return${active?'':' returned'}" data-hospital-roster-action aria-label="${esc(returnLabel)}" data-roster-tip="${esc(returnLabel)}" ${hospitalEditable()?'':'disabled'} data-click="${active?'recordHospitalReturn':'editHospitalDates'}('${id}')">${returnSymbol}</button>`;
    return `<div class="roster-hospital-status"><span class="hospital-stamp"><span class="hospital-symbol ${active?'in-hospital':'past-hospital'}" role="img" aria-label="${esc(admissionLabel)}" data-roster-tip="${esc(admissionLabel)}">${hospitalSymbol}</span><small>${hospitalShortDate(stay.admittedDate,date)}</small></span><span class="hospital-stamp">${button}<small>${active?'':hospitalShortDate(stay.returnedDate,date)}</small></span>${!inHistoryView&&undo?`<button type="button" class="btn btn-ghost btn-sm roster-return-undo" data-hospital-roster-action data-click="undoReturn('${id}')" ${hospitalEditable()?'':'disabled'}>Undo</button>`:''}</div>`;
  }

// ── TABS ──
function showTab(name,btn){
  if(['all-patients','patients','other-patients'].includes(name)&&name!==activeRosterTab&&hasForm()){alert('Finish or clear the current patient form before changing rosters.');return;}
  activeRosterTab=name;
  if(!hasForm())g('in-target').value=name==='other-patients'?'otherPatients':'patients';
  updateToolbar();
  root.querySelectorAll('.panel').forEach(p=>p.classList.remove('active'));
  root.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));
  const roster=['all-patients','patients','other-patients'].includes(name);
  g('tab-'+(roster?'patients':name)).classList.add('active');
  (btn||root.querySelector('[data-click="showTab(\''+name+'\',this)"]'))?.classList.add('active');
  if(roster)renderUList();
  if(name==='units')renderUMng();
  if(name==='billing-dates'){renderCal();renderDates();}
  if(name==='history')renderSnapshotList();
  if(name==='removed')renderRemoved();
  if(name==='other-patients')renderOtherPatients();
}
function renderRemoved(){
  const el=g('removed-list');
  if(!ready){el.textContent='Connect Google Drive to see retained records.';return;}
  if(inHistoryView){el.textContent='Return to Today (Live) to see retained records.';return;}
  const records=TrimRoster.expire(currentRoster()).removedPatients;
  el.innerHTML=records.length?`<table><thead><tr><th>Name</th><th>Unit / room</th><th>Removed</th><th>Expires</th></tr></thead><tbody>${records.map(p=>`<tr><td>${nameHTML(p)}</td><td>${esc(p.unit)} / ${esc(p.room)}</td><td>${esc(p.removedDate)}</td><td>${TrimRoster.expiresOn(p.removedDate)}</td></tr>`).join('')}</tbody></table>`:'No retained removed patients.';
}

async function renderSnapshotList(){
  const el=g('snapshot-list');
  if(!ready){
    el.innerHTML=`<p style="color:var(--muted);font-size:13px;font-style:italic">Connect Google Drive to see past lists.</p>`;
    return;
  }
  el.innerHTML=`<p style="color:var(--muted);font-size:13px;font-style:italic">Loading…</p>`;
  try{
    const files=await listSnapshots();
    if(files.length===0){
      el.innerHTML=`<p style="color:var(--muted);font-size:13px;font-style:italic">No past snapshots yet — one gets saved with your first roster save after loading the list from Drive.</p>`;
      return;
    }
    el.innerHTML=files.map(f=>{
      const label=f.name.replace('trim-patients-','').replace('.json','');
      return `<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--border-light)">
        <span style="flex:1;font-weight:500;font-family:var(--mono)">${esc(label)}</span>
        <button class="btn btn-outline btn-sm" data-click="viewSnapshot('${f.id}','${esc(label)}')">View &amp; Print</button>
      </div>`;
    }).join('');
  }catch(e){
    el.innerHTML=`<p style="color:var(--danger);font-size:13px">Failed to load past lists.</p>`;
    console.error(e);
  }
}

let inHistoryView=false;
let liveStateBackup=null;let historicalOthers=[];

async function viewSnapshot(fileId,label){
  if(pendingSaves){alert('Wait for the current save to finish.');return;}
  if(!ready){alert('Please connect Google Drive first.');return}
  try{
    const data=await loadSnapshot(fileId);
    // Back up the live state so we can restore it exactly
    if(!inHistoryView)liveStateBackup={patients:state.patients,units:state.units,billingDates:state.billingDates};
    historicalOthers=data.otherPatients||[];
    if(data.patients) state.patients=data.patients;
    if(data.units && data.units.length>0) state.units=data.units;
    if(data.billingDates) state.billingDates=data.billingDates;
    inHistoryView=true;
    host.classList.add('history-mode');
    g('history-banner').style.display='flex';
    g('history-banner-text').textContent=`📅 Viewing: ${label} (read-only — editing disabled)`;
    showTab('all-patients');
    render();
  }catch(e){
    alert('Could not load that snapshot.');console.error(e);
  }
}

function exitHistoryView(){
  if(!inHistoryView||!liveStateBackup)return;
  state.patients=liveStateBackup.patients;
  state.units=liveStateBackup.units;
  state.billingDates=liveStateBackup.billingDates;
  liveStateBackup=null;
  inHistoryView=false;
  host.classList.remove('history-mode');
  g('history-banner').style.display='none';
  render();
}

function uploadDocuments(id){const p=[...state.patients,...otherPatients()].find(p=>p.id===id);if(p)onUpload(p);}
// ── PATIENTS ──
function addPatient(){
  if(!canEdit())return;
  const name=formatRosterName(g('in-name').value).trim();
  const phn=g('in-phn').value.trim();
  const unit=g('in-unit').value;
  const room=g('in-room').value.trim();
  const codes=g('in-codes').value.trim();
  const ava=g('in-ava').value.trim();
  const pFlag=g('in-pflag').checked;
  if(!name||!unit){alert('Please enter a name and unit.');return}

  try{const fields=validateDemographics({name,phn,unit,room,codes,ava,pFlag,palliativeFlag:g('in-palliative').checked,dateOfBirth:g('in-dob').value,mostStatus:g('in-most').value});const other=g('in-target').value==='otherPatients';if(other){fields.doctor=g('in-doctor').value;if(fields.doctor&&!OTHER_DOCTORS.some(d=>d.name===fields.doctor))throw new Error('Choose a doctor from the list.');}applyRoster((other?TrimRoster.addOther:TrimRoster.add)(currentRoster(),fields));}
  catch(e){alert(e.message);return;}
  ['in-name','in-phn','in-room','in-codes','in-ava','in-dob','in-most'].forEach(i=>g(i).value='');
  g('in-pflag').checked=false;g('in-palliative').checked=false;g('in-doctor').value='';g('add-patient').open=false;
  stageRoster();render();
}
let editSecondary=false;
function startEdit(id,secondary=0){if(!canEdit()||hasForm())return;editSecondary=Boolean(secondary);editId=id;render();void persist().catch(()=>{});}
function cancelEdit(){editId=null;render();void persist().catch(()=>{});}
async function saveEdit(id){
  if(!canEdit())return;
  const other=otherPatients().find(x=>x.id===id);
  const patient=other||state.patients.find(x=>x.id===id);
  if(!patient)return;
  const preferred=g(`epref-${id}`).value.trim();
  const preference=preferred===(patient.preferredName||'')?{}:{preferredName:formatRosterName(preferred)};
  if(other){
    try{applyRoster(TrimRoster.editOtherLocation(currentRoster(),id,{...preference,unit:g(`eu-${id}`).value,room:g(`er-${id}`).value}));}catch(e){alert(e.message);return;}
    editId=null;stageRoster();render();return;
  }
  const enteredName=g(`en-${id}`).value.trim();
  try{const fields=validateDemographics({
    ...preference,name:enteredName && enteredName!==patient.name ? formatRosterName(enteredName).trim() : patient.name,phn:g(`ep-${id}`).value.trim(),unit:g(`eu-${id}`).value,
    room:g(`er-${id}`).value.trim(),codes:g(`ec-${id}`).value.trim(),ava:patient.ava||'',pFlag:g(`epf-${id}`).checked,palliativeFlag:g(`epal-${id}`).checked,dateOfBirth:g(`edob-${id}`).value,mostStatus:g(`emost-${id}`).disabled?patient.mostStatus||'':g(`emost-${id}`).value
  });
  const initial=g(`edob-${id}`).defaultValue;
  if(fields.dateOfBirth===initial)delete fields.dateOfBirth;
  const updated=TrimRoster.edit(currentRoster(),id,fields);
  if(Object.hasOwn(fields,'dateOfBirth')){
    const before=JSON.stringify(currentRoster()),phn=String(patient.phn).replace(/\D/g,'');
    if(String(fields.phn).replace(/\D/g,'')!==phn)throw new Error('Save the identity correction before editing the DOB.');
    await onBirthDate(phn,initial,fields.dateOfBirth);
    if(before!==JSON.stringify(currentRoster()))throw new Error('Roster changed during the DOB edit. Reopen this patient to finish the roster edit.');
  }
  applyRoster(updated);
  }catch(e){alert(e.message);return;}
  editId=null;stageRoster();render();
}
function promptDel(id){
  if(!canEdit())return;
  const p=[...state.patients,...otherPatients()].find(x=>x.id===id);if(!p)return;
  delId=id;const roster=state.patients.includes(p)?'My Patients':'Other Patients';
  g('delmsg').textContent=`Remove "${patientName(p)}" from ${roster} today (${TrimRoster.today()})? Their roster record will be retained until ${TrimRoster.expiresOn(TrimRoster.today())} for billing reconciliation. Existing billing is preserved.`;
  g('delmv').classList.add('open');
}
function closeModal(id){g(id).classList.remove('open')}
function confirmDel(){
  if(!canEdit()||!delId)return;
  try{applyRoster(TrimRoster.remove(currentRoster(),delId));}catch(e){alert(e.message);return;}
  closeModal('delmv');delId=null;stageRoster();render();
}

// ── UNITS ──
function addUnit(){
  if(!canEdit())return;
  const name=g('in-un').value.trim().toUpperCase();
  const floor=parseInt(g('in-uf').value)||0;
  if(!name)return;
  state.units.push({id:name.toLowerCase().replace(/\W+/g,'_')+'_'+Date.now(),name,floor});
  g('in-un').value='';g('in-uf').value='';
  stageRoster();renderUMng();populateUSel();
}
async function changeUnitFloor(id,element){
  if(!canEdit()){renderUMng();return;}
  const floor=Number(element.value);
  if(![0,1,2,3].includes(floor))throw new Error('Choose a floor from the list.');
  state.units=state.units.map(u=>u.id===id?{...u,floor}:u);
  await stageRoster();renderUMng();
}
function delUnit(id){
  if(!canEdit())return;
  if(state.patients.some(p=>p.unit===id)){alert('Cannot delete a unit with patients.');return}
  state.units=state.units.filter(u=>u.id!==id);stageRoster();renderUMng();populateUSel();
}

// ── CALENDAR ──
function calPrev(){calMonth--;if(calMonth<0){calMonth=11;calYear--}renderCal()}
function calNext(){calMonth++;if(calMonth>11){calMonth=0;calYear++}renderCal()}

function renderCal(){
  g('cal-lbl').textContent=`${MONTHS[calMonth]} ${calYear}`;
  const firstDay=new Date(calYear,calMonth,1).getDay();
  const daysInMonth=new Date(calYear,calMonth+1,0).getDate();
  const today=new Date();
  const alreadyKeys=new Set(state.billingDates.map(d=>d.sortKey));

  let html='';
  ['Su','Mo','Tu','We','Th','Fr','Sa'].forEach(d=>{html+=`<div class="cal-dh">${d}</div>`});
  for(let i=0;i<firstDay;i++) html+=`<div class="cal-day empty"></div>`;
  for(let d=1;d<=daysInMonth;d++){
    const sk=calYear*10000+(calMonth+1)*100+d;
    const isToday=d===today.getDate()&&calMonth===today.getMonth()&&calYear===today.getFullYear();
    const isSelected=alreadyKeys.has(sk);
    const cls=isSelected?'already':isToday?'today':'';
    if(isSelected){
      html+=`<div class="cal-day ${cls}" title="Already added">${d}</div>`;
    }else{
      html+=`<div class="cal-day ${cls}" data-click="calSelectDay(${d})">${d}</div>`;
    }
  }
  g('cal-grid').innerHTML=html;
}

function calSelectDay(day){
  if(state.billingDates.length>=MAX_D){alert(`Maximum ${MAX_D} dates reached.`);return}
  const sk=calYear*10000+(calMonth+1)*100+day;
  if(state.billingDates.some(d=>d.sortKey===sk)){alert('Already added.');return}
  const dow=DAYS[new Date(calYear,calMonth,day).getDay()];
  const label=`${MONTHS_S[calMonth]} ${day}`;
  // Show seen-count modal
  pendingDateKey={sk,label,dow};
  g('seen-title').textContent=`${label} (${dow})`;
  g('seen-subtitle').textContent='Optionally record how many patients you saw in the office this day.';
  g('seen-count').value='';
  g('seen-count').onkeydown=function(e){if(e.key==='Enter')confirmSeen();};
  g('seenmv').classList.add('open');
  setTimeout(()=>g('seen-count').focus(),50);
}

function confirmSeen(){
  if(!canEdit())return;
  if(pendingDateKey && pendingDateKey.editId){
    // Edit mode — update existing
    const d=state.billingDates.find(x=>x.id===pendingDateKey.editId);
    if(d){d.seen=g('seen-count').value.trim()||'';}
    pendingDateKey=null;
    closeModal('seenmv');
    stageRoster();renderDates();
    return;
  }
  if(!pendingDateKey)return;
  const cnt=g('seen-count').value.trim();
  state.billingDates.push({
    id:Date.now().toString(),
    label:pendingDateKey.label,
    dow:pendingDateKey.dow,
    seen:cnt||'',
    sortKey:pendingDateKey.sk
  });
  pendingDateKey=null;
  closeModal('seenmv');
  stageRoster();renderDates();renderCal();
}

function editSeen(id){
  const d=state.billingDates.find(x=>x.id===id);if(!d)return;
  pendingDateKey={editId:id};
  g('seen-title').textContent=`Edit: ${d.label} (${d.dow||''})`;
  g('seen-subtitle').textContent='Update how many patients you saw in the office this day.';
  g('seen-count').value=d.seen||'';
  g('seen-count').onkeydown=function(e){if(e.key==='Enter')confirmSeen();};
  g('seenmv').classList.add('open');
  setTimeout(()=>g('seen-count').focus(),50);
}

function cancelSeen(){
  pendingDateKey=null;
  closeModal('seenmv');
}

function removeDate(id){if(!canEdit())return;state.billingDates=state.billingDates.filter(d=>d.id!==id);stageRoster();renderDates();renderCal()}
function clearDates(){if(!canEdit()||!confirm('Clear all dates?'))return;state.billingDates=[];stageRoster();renderDates();renderCal()}

// ESC key closes any open modal
root.addEventListener('keydown',function(e){
  if(e.key==='Escape'){
    if(g('seenmv').classList.contains('open')) cancelSeen();
    if(g('delmv').classList.contains('open')) closeModal('delmv');
  }
});

// ── RENDER ──
function render(){pruneHospitalReturns();renderStats();renderUList();populateUSel();renderDates();renderRemoved();updateStatus()}

function renderStats(){g('stats').textContent='';g('lbanner').textContent='';updateToolbar();}
function updateToolbar(){
 const other=activeRosterTab==='other-patients',visible=other||['patients','all-patients'].includes(activeRosterTab);
 g('roster-count').textContent=visible?(activeRosterTab==='all-patients'?(state.patients.length+otherPatients().length)+' patients':other?otherPatients().length+' other patients':state.patients.length+' patients'):'';
 g('add-patient').hidden=!visible||inHistoryView;
 g('new-doctor-field').hidden=g('in-target').value!=='otherPatients';
 g('add-patient-title').textContent=g('in-target').value==='otherPatients'?'Add to Other Patients':'Add to My Patients';
 const selected=g('in-doctor').value;g('in-doctor').innerHTML='<option value="">Unassigned</option>'+doctorOptions(selected);
}
function showPatientActions(id,button){
 const menu=button.parentElement.querySelector('.patient-actions-menu');prepareMenuToggle(menu,button);
}
function returnReconciliationHTML(p){
 // One pill represents the next outstanding return; completion remains per stay.
 const tasks=pendingReturnReconciliations(p,TrimRoster.today()).slice(0,1);
 return tasks.map(task=>{
  const due=(task.overdue?'Overdue since ':'Due ')+formatDate(task.dueDate);
  const label='Med reconciliation after hospital return '+formatDate(task.returnedDate)+' done for '+patientName(p);
  return `<label class="roster-task return-reconciliation${task.overdue?' overdue':''}" title="Hospital return · Medication reconciliation · Returned ${esc(formatDate(task.returnedDate))} · ${esc(due)}"><input type="checkbox" data-return-reconciliation="${esc(task.stayId)}" data-change="completeHospitalReconciliation('${esc(p.id)}','${esc(task.stayId)}','${esc(task.returnedDate)}')" aria-label="${esc(label+' · '+due)}" ${hospitalEditable()?'':'disabled'}><span class="roster-task-symbol">${rosterTaskIcon('medication')}</span></label>`;
 }).join('');
}
function palliativeAction(p){
 if(TrimRoster.isOnADP(p))return 'Clear palliative flag and ADP';
 return p.palliativeFlag?'Set ADP flag':'Add palliative protocol';
}
function rosterFlagSlot(p,flag){
 if(p[flag]===true){
  if(inHistoryView||flag!=='palliativeFlag')return patientFlagsHTML({[flag]:true,onADP:p.onADP});
  const label=palliativeAction(p);
  const status=TrimRoster.isOnADP(p)?TrimRoster.ADP_STATUS:'Palliative';
  return `<button type="button" class="roster-heart" data-patient-flag-action data-click="togglePatientFlag('${esc(p.id)}','${flag}')" data-roster-tip="${status} · ${label}" aria-label="${label} for ${esc(patientName(p))}" aria-description="${status}" ${hospitalEditable()?'':'disabled'}><span class="patient-flag flag-palliative" aria-hidden="true">${flagIcon(flag,p)}</span></button>`;
 }
 const label=flag==='pFlag'?'Add psychiatric consult':palliativeAction(p);
 // The preview Ψ is decorative CSS so copying or searching a row cannot imply a consult.
 const glyph=flag==='pFlag'?'':flagIcon(flag);
 return flagPreview(p,flag,label,`<span class="patient-flag" aria-hidden="true">${glyph}</span>`);
}
function rosterSymbolsCell(p){
 const isNew=newPatient(p);
 const showAdmission=isNew||newPatientTasksPending(p);
 const returned=returnReconciliationHTML(p);
 const newSymbol=isNew?`<span class="roster-new-patient" role="img" tabindex="0" aria-label="New patient" data-roster-tip="New patient · Added ${esc(formatDate(p.panelAddedDate))}">${rosterTaskIcon('new-patient')}</span>`:'';
 const admissionNote=showAdmission?pmhxUploadedHTML(p,hospitalEditable()):'';
 const admissionMed=showAdmission&&!returned?`<label class="med-reconciliation roster-task admission-med-reconciliation" title="Admission · Medication reconciliation · ${p.medReconciliationDate?'Completed '+esc(formatDate(p.medReconciliationDate)):'Not yet marked complete'}"><input type="checkbox" data-med-reconciliation="${esc(p.id)}" data-change="toggleMedReconciliation('${esc(p.id)}')" aria-label="Admission med reconciliation done for ${esc(patientName(p))}" ${p.medReconciliationDate?'checked':''} ${hospitalEditable()?'':'disabled'}><span class="roster-task-symbol">${rosterTaskIcon('medication')}</span></label>`:'';
 const symbols=[newSymbol,admissionNote,returned||admissionMed,quickNoteHTML(p,{readOnly:inHistoryView}),rosterFlagSlot(p,'palliativeFlag'),rosterFlagSlot(p,'pFlag')];
 return `<td class="roster-symbols-cell"><div class="roster-tasks" data-admission-med-complete="${p.medReconciliationDate?'yes':'no'}">${symbols.map(symbol=>`<span class="roster-symbol-slot">${symbol}</span>`).join('')}</div></td>`;
}
function rosterDemographics(p){return demographicsHTML(p,TrimRoster.today(),{showNew:false});}
const rosterColgroup='<colgroup><col class="col-room"><col class="col-name"><col class="col-symbols"><col class="col-phn"><col class="col-contacts"><col class="col-issue"><col class="col-hospital"><col class="col-code"><col class="col-profile"><col class="col-actions"></colgroup>';
function rosterColumns(other=false,visible=false){
  const symbols=visible?[
    ['New patient',rosterTaskIcon('new-patient')],['Admission note / PMHx',rosterTaskIcon('admission-note')],
    ['Medication reconciliation',rosterTaskIcon('medication')],['Quick note',quickNoteIcon],
    ['Palliative / ADP',flagIcon('palliativeFlag')],['Psychiatric consult',flagIcon('pFlag')]
  ].map(([label,icon])=>`<span tabindex="0" role="img" data-roster-tip="${label}" aria-label="${label}">${icon}</span>`).join(''):'';
  return `${rosterColgroup}<thead><tr><th>Room</th><th>Name</th>
    <th scope="col" class="roster-symbols-cell" aria-label="Patient flags and tasks">${visible?'<div class="roster-tasks">'+symbols+'</div>':''}</th>
    <th>PHN</th><th>Family contacts</th><th>Active issue</th><th>Hospital status</th>
    <th class="roster-owner-column">${other?'Doctor':'ICD codes'}</th>
    <th><span class="roster-demographic-head"><span>Age</span><span>MOST</span></span></th><th>Actions</th></tr></thead>`;
}

// One visible header for the entire list. Each section retains its own column
// headings for table navigation with a screen reader.
const heading=g('roster-heading'),columns=g('roster-columns'),ownerTitle=g('roster-owner-title');
columns.innerHTML=`<table class="ptbl roster-table" aria-label="Roster columns">${rosterColumns(false,true)}</table>`;
const ownerColumn=columns.querySelector('.roster-owner-column');
const workspace=host.closest('#workspace');
let activeList,firstGroup,otherDivider,shownGroup;
function ownerLabel(other,count){
  return `${other?'Other Patients':'My Patients'} <span>${count} ${count===1?'patient':'patients'}</span>`;
}
function syncRosterOwner(){
  if(!firstGroup||!heading.getClientRects().length)return;
  const atOther=otherDivider&&otherDivider.getBoundingClientRect().bottom<=heading.getBoundingClientRect().bottom+.5;
  const group=atOther?otherDivider.parentElement:firstGroup;
  if(group===shownGroup)return;
  shownGroup=group;
  const other=group.dataset.rosterOwner==='other';
  ownerTitle.innerHTML=ownerLabel(other,Number(group.dataset.count));
  ownerColumn.textContent=other?'Doctor':'ICD codes';
}
// The workspace scrolls vertically. On a narrow window keep the heading and
// the single horizontal scroll area for all sections in lockstep.
function syncColumns(source,target){
  if(target&&target.scrollLeft!==source.scrollLeft)target.scrollLeft=source.scrollLeft;
}
columns.addEventListener('scroll',()=>syncColumns(columns,activeList),{passive:true});
const tabsBar=root.querySelector('.tabs-bar');
const rosterSize=new ResizeObserver(entries=>{
  for(const {target,borderBoxSize} of entries){
    if(target===heading||target===tabsBar){
      const property=target===heading?'--roster-heading-height':'--roster-tabs-height';
      host.style.setProperty(property,borderBoxSize[0].blockSize+'px');
    }
  }
  syncRosterOwner();
});
rosterSize.observe(tabsBar);
rosterSize.observe(heading);
for(const list of [g('ulist'),g('other-list')]){
  list.addEventListener('scroll',()=>{if(activeList===list)syncColumns(list,columns);},{passive:true});
  rosterSize.observe(list);
}
workspace?.addEventListener('scroll',syncRosterOwner,{passive:true});
function updateRosterHeading(list){
  activeList=list;
  firstGroup=list.querySelector('[data-roster-owner]');
  otherDivider=list.querySelector('.roster-divider');
  shownGroup=null;
  columns.hidden=ownerTitle.hidden=!firstGroup;
  syncRosterOwner();
  syncColumns(list,columns);
}
function issueActions(p){
  const id=esc(p.id);
  const resolve=inHistoryView?'':TrimRoster.hasActiveIssue(p)?`<button type="button" class="roster-icon resolve-issue" data-active-issue-action aria-label="Resolve active issue" data-roster-tip="Resolve active issue: ${esc(p.activeIssue.description)}" data-click="resolveIssueFromRow('${id}')" ${hospitalEditable()?'':'disabled'}>${resolveIssueIcon}</button>`:issueUndo.has(String(p.id))?`<button class="roster-icon undo-issue" data-active-issue-action aria-label="Undo issue resolution" data-roster-tip="Undo issue resolution" data-click="undoIssueFromRow('${id}')">↶</button>`:'';

  return `<span class="roster-issue-actions">${activeIssueSummary(p)}${resolve}</span>`;
}
function patientActionsMenu(p,other,secondary){
  const id=esc(p.id),disabled=hospitalEditable()?'':'disabled';
  const svg=paths=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
  const documents=svg('<path d="M8 3h8l4 4v13H8zM16 3v5h4M4 7v14h11"/>');
  const edit=svg('<path d="M12 5H4v15h15v-8M14 4l6 6M10 14l2-6 6-6 4 4-6 6z"/>');
  const remove=svg('<circle cx="9" cy="7" r="4"/><path d="M2 21v-3a7 7 0 0 1 14 0v3M17 9h6"/>');
  const button=(label,icon,action,attrs='',className='')=>`<button type="button" class="btn btn-ghost menu-symbol ${className}" aria-label="${label}" data-roster-tip="${label}" data-click="${action}" ${attrs}>${icon}</button>`;
  const flags=['palliativeFlag','pFlag'].map(flag=>button(flag==='pFlag'?'Psychiatric consult':palliativeAction(p),flagIcon(flag,p)+`<span class="flag-check" aria-hidden="true">${p[flag]?'✓':''}</span>`,`togglePatientFlag('${id}','${flag}')`,`data-patient-flag-action data-flag="${flag}" aria-pressed="${p[flag]===true}" ${disabled}`,flag==='pFlag'?'menu-psych':'menu-palliative')).join('');
  return `<div popover ${secondary?'':`id="patient-actions-${id}"`} class="patient-actions-menu" role="group" aria-label="Patient actions">${contactsMenuHTML(p,{disabled:!ready||inHistoryView})}${button('Active issue',activeIssueIcon+`<span class="flag-check" aria-hidden="true">${TrimRoster.hasActiveIssue(p)?'✓':''}</span>`,`openActiveIssue('${id}')`,`data-active-issue-action ${disabled}`,'menu-active-issue')}${flags}${button('Hospital dates',hospitalSymbol,`editHospitalDates('${id}')`,`data-hospital-roster-action ${disabled}`,'menu-hospital')}${button('Documents',documents,`uploadDocuments('${id}')`,'','upload-documents')}${button('Remove from roster',remove,`promptDel('${id}')`,`data-roster-edit-action ${disabled}`,'btn-danger')}${button('Edit patient',edit,`startEdit('${id}'${secondary?',1':''})`,`data-roster-edit-action ${disabled}`,'menu-edit')}</div>`;
}
function billingActions(p) {
  const id = esc(p.id);
  const message = '<button type="button" class="roster-icon roster-patient-message roster-nurse-message" aria-label="Copy nurse message" data-roster-tip="Copy message to nurse" data-click="copyPatientMessage(\''+id+'\',\'nurse\')">'+nurseMessageIcon+'</button><button type="button" class="roster-icon roster-patient-message roster-family-message" aria-label="Copy family message" data-roster-tip="Copy message to family" data-click="copyPatientMessage(\''+id+'\',\'family\')">'+familyMessageIcon+'</button>';

  const billing = `<button type="button" class="roster-icon" aria-label="Open billing" data-roster-tip="Open billing" data-click="openBilling('${id}')">${openBillingIcon}</button>`;
  const last = getLastBillingDate(patientKey(p));
  const historyTip = last ? 'Last billing: '+formatDate(last) : last===null ? 'No billing recorded' : 'Billing history unavailable';
  const history = `<button type="button" class="roster-icon roster-billing-history" aria-label="Billing history" aria-description="${esc(historyTip)}" data-roster-tip="${esc(historyTip)}" data-click="openBillingHistory('${id}')">${billingHistoryIcon}</button>`;
  return `<span class="roster-billing-actions">${inHistoryView ? '' : message+billing}${history}</span>`;
}
function rosterName(p,showIssue){
  const name=`<div class="pnm roster-name">${nameHTML(p,'',{flags:false})}</div>`;
  return showIssue?`<div class="roster-issue-identity">${name}<div class="active-issue-description" ${issueDescriptionsExpanded?'':'hidden'} aria-label="Active issue for ${esc(patientName(p))}">${esc(p.activeIssue.description)}</div></div>`:name;
}
function rosterRow(p,other,pinned,secondary,kind){
 const showIssue=kind==='active-issues';
 const highlight=TrimRoster.hasReallyUrgentIssue(p)?'really-urgent-row':TrimRoster.isOnADP(p)?'adp-row':'';
 return `<tr data-roster-patient="${esc(p.id)}"${highlight?' class="'+highlight+'"':''}><td>${pinned?'<small class="pinned-unit">'+esc(state.units.find(u=>u.id===p.unit)?.name||p.unit||'—')+'</small>':''}<span class="prm">${esc(p.room)||'—'}</span></td><td>${rosterName(p,showIssue)}</td>${rosterSymbolsCell(p)}<td><span class="pphn">${phnWithCopy(p.phn)}</span></td>${familyContactsCell(p,{editable:hospitalEditable()})}<td class="roster-issue">${issueActions(p)}</td><td class="roster-hospital">${rosterHospital(p)}</td><td>${other?`<select class="sel doctor-select" data-other-doctor="${esc(p.id)}" aria-label="Doctor for ${esc(patientName(p))}" title="${esc(p.doctor||'Unassigned')}" ${canAssignOtherDoctor()?'':'disabled'}><option value=""${!p.doctor?' selected':''}>Unassigned</option>${doctorOptions(p.doctor||'')}</select>`:`<span class="pcd">${esc(p.codes)||'—'}</span>`}</td><td class="roster-profile">${rosterDemographics(p)}</td><td class="roster-actions-cell">${billingActions(p)}<button class="btn btn-ghost btn-sm patient-actions-toggle" aria-label="Actions for ${esc(patientName(p))}" data-click="showPatientActions('${esc(p.id)}',this)">⋯</button>${patientActionsMenu(p,other,secondary)}</td></tr>`;}
function rosterAvaSection(p){
 return `<section class="roster-ava-section roster-edit-card" aria-label="Ava EMR number" data-patient-edit-ava="${esc(p.id)}"><div><strong>Ava EMR number</strong><span class="roster-ava-value">${esc(p.ava||'Not recorded')}</span></div>${avaEditHTML(p,{showLabel:true})}<p>Saves separately. Unfinished patient details stay in this form.</p></section>`;
}
function rosterContactSection(p){
 const contacts=p.familyContacts||[],primary=primaryContact(contacts);
 const summary=primary?(primary.primary===true?'Primary: ':'Contact: ')+primary.name:contacts.length?'No primary selected':'No contacts recorded';
 return `<section class="roster-contact-section roster-edit-card" aria-label="Family contacts" data-patient-edit-contacts="${esc(p.id)}"><div><strong>Family contacts</strong><span class="roster-contact-value">${esc(summary)}</span></div><div class="roster-contact-buttons">
   <button type="button" class="workos-field-icon workos-menu-item" data-contact-index="-1">Add contact</button>
   <button type="button" class="workos-field-icon workos-menu-item" data-contact-index="all">Manage contacts</button>
 </div><p>Contacts save separately.</p></section>`;
}
function rosterEditFooter(p){
 return `<div class="roster-edit-connections">${rosterAvaSection(p)}${rosterContactSection(p)}</div><footer class="roster-edit-footer"><p>Save patient details here, then use Save to Drive.</p><div class="pact"><button class="btn btn-ghost btn-sm" data-click="cancelEdit()">Cancel</button><button class="btn btn-green btn-sm" data-click="saveEdit('${esc(p.id)}')">Save</button></div></footer>`;
}
function rosterEditRow(p,other=false){
 const preferred=`<label class="roster-edit-preferred">Preferred name<input class="einp" id="epref-${esc(p.id)}" value="${esc(p.preferredName||'')}" autocomplete="off" maxlength="100"></label>`;
 const heading=`<div class="roster-edit-heading"><strong>Edit patient</strong><span>${esc(patientName(p))}</span></div>`;
 if(other){const unknown=p.unit&&!state.units.some(u=>u.id===p.unit);return `<tr data-location-edit="${esc(p.id)}"><td colspan="10"><div class="roster-edit location-edit">${heading}<div class="roster-edit-fields">${preferred}<div class="roster-location-fields"><label>Unit<select class="sel" id="eu-${esc(p.id)}"><option value=""${!p.unit?' selected':''}>Unit not recorded</option>${unknown?'<option value="'+esc(p.unit)+'" selected>Unit not recorded · '+esc(p.unit)+'</option>':''}${state.units.map(u=>'<option value="'+esc(u.id)+'"'+(p.unit===u.id?' selected':'')+'>'+esc(u.name)+'</option>').join('')}</select></label><label>Room<input class="einp" id="er-${esc(p.id)}" value="${esc(p.room||'')}" placeholder="Not recorded"></label></div></div>${rosterEditFooter(p)}</div></td></tr>`;}
 return `<tr><td colspan="10"><div class="roster-edit">${heading}<div class="roster-edit-fields">
<label class="roster-edit-name">Name<input class="einp" id="en-${esc(p.id)}" value="${esc(p.name)}"></label>${preferred}<label class="roster-edit-phn">PHN<input class="einp" id="ep-${esc(p.id)}" value="${esc(p.phn||'')}"></label>
<div class="roster-location-fields"><label>Unit<select class="sel" id="eu-${esc(p.id)}">${state.units.map(u=>`<option value="${esc(u.id)}"${p.unit===u.id?' selected':''}>${esc(u.name)}</option>`).join('')}</select></label><label>Room<input class="einp" id="er-${esc(p.id)}" value="${esc(p.room)}"></label></div>
<label>ICD codes<input class="einp" id="ec-${esc(p.id)}" value="${esc(p.codes||'')}"></label><label>Date of birth<input class="einp" type="date" id="edob-${esc(p.id)}" value="${esc(withProfile(p).dateOfBirth||'')}"></label>
<label class="roster-edit-most">MOST<select class="sel" id="emost-${esc(p.id)}" ${withProfile(p).structuredMost?'disabled title="From patient history. Update through Documents."':''}>${MOST_OPTIONS.map(v=>`<option value="${esc(v)}"${(withProfile(p).mostStatus||'')===v?' selected':''}>${esc(v||'Not recorded')}</option>`).join('')}</select></label><div class="roster-edit-flags"><label class="p-toggle roster-flag-choice"><input id="epf-${esc(p.id)}" type="checkbox"${p.pFlag?' checked':''}>${flagIcon('pFlag')}<span>Psychiatric consult</span></label><label class="p-toggle roster-flag-choice"><input id="epal-${esc(p.id)}" type="checkbox"${p.palliativeFlag?' checked':''}>${flagIcon('palliativeFlag')}<span>Palliative protocol</span></label></div>
</div>${rosterEditFooter(p)}</div></td></tr>`;}


function populateUSel(){
  const s=g('in-unit');if(!s)return;
  const cur=s.value;
  s.innerHTML='<option value="">— Select Unit —</option>'+
    state.units.map(u=>`<option value="${esc(u.id)}"${u.id===cur?' selected':''}>${esc(u.name)}</option>`).join('');
}

function renderUList(){
  hideRosterTip();
  const scope=activeRosterTab,otherOnly=scope==='other-patients',all=scope==='all-patients';
  const query=g('roster-search').value.trim().toLowerCase(),digits=query.replace(/\D/g,'');
  const doctor=g('other-doctor-filter'),selectedDoctor=doctor.value;
  doctor.innerHTML='<option value="">All doctors</option><option value="__unassigned">Unassigned</option>'+doctorOptions(selectedDoctor,true);doctor.value=selectedDoctor;
  g('other-filter-label').hidden=!otherOnly;
  g('roster-search').placeholder='Search patients';
  const otherIds=new Set(otherPatients().map(p=>p.id));
  const source=otherOnly?otherPatients():all?[...state.patients,...otherPatients()]:state.patients;
  const visible=source.filter(p=>searchMatches(query,[...patientNameSearchValues(p),p.phn,p.room,p.ava,p.doctor,p.mostStatus,newPatient(p)?'new patient':'',p.palliativeFlag?'palliative':'',TrimRoster.isOnADP(p)?'on ADP actively dying protocol':'',TrimRoster.hasActiveIssue(p)?'active issue '+p.activeIssue.description:'',TrimRoster.hasReallyUrgentIssue(p)?'really urgent':'',p.pFlag?'psychiatric':'',state.units.find(u=>u.id===p.unit)?.name])&&(!otherOnly||!selectedDoctor||(selectedDoctor==='__unassigned'?!p.doctor:p.doctor===selectedDoctor)));
  const returnPending=p=>pendingReturnReconciliations(p,TrimRoster.today()).length>0;
  const priority=p=>newPatientTasksPending(p)||returnPending(p);
  const sort=(a,b)=>String(a.room||'').localeCompare(String(b.room||''),undefined,{numeric:true})||a.name.localeCompare(b.name);
  const sortIssues=(a,b)=>Number(TrimRoster.hasReallyUrgentIssue(b))-Number(TrimRoster.hasReallyUrgentIssue(a))||sort(a,b);
  const sortPalliative=(a,b)=>Number(TrimRoster.isOnADP(b))-Number(TrimRoster.isOnADP(a))||sort(a,b);
  const row=(p,pinned,key)=>{
    const dual=Boolean(TrimRoster.hasActiveIssue(p)&&p.palliativeFlag);
    const secondary=dual&&key==='palliative';
    const patientRow=editId===p.id&&(!dual||secondary===editSecondary)?rosterEditRow(p,otherIds.has(p.id)):rosterRow(p,otherIds.has(p.id),pinned,secondary,key);
    return patientRow;
  };
  const section=(rows,title,kind,pinned=false,other=otherOnly,prefix='')=>{
    const key=prefix+kind;
    const compare=kind==='active-issues'?sortIssues:kind==='palliative'?sortPalliative:sort;
    if(!rows.length)return '';
    const theme=kind==='active-issues'?'active-issue-priority':['reconciliation','return-reconciliation'].includes(kind)?'reconciliation-priority':kind==='palliative'?'palliative-section':'';
    return `<section class="usec ${theme}" aria-label="${esc(title)}">
      <div class="uhdr">
        <button type="button" class="roster-collapse" aria-expanded="true" aria-controls="ub-${key}" data-click="toggleU('${key}')">
          <svg class="uchev" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
          <span class="unm">${esc(title)}</span>
        </button>${kind==='active-issues'?issueDescriptionsToggle(key):''}
      </div>
      <div id="ub-${key}"><table class="ptbl roster-table" aria-label="${esc(title)}">${rosterColumns(other)}<tbody>${rows.sort(compare).map(p=>row(p,pinned,kind)).join('')}</tbody></table></div>
    </section>`;
  };
  const active=TrimRoster.hasActiveIssue;
  const known=new Set(state.units.map(u=>u.id));
  const groups=(records,other=false,prefix='')=>{
    const group=(rows,title,key,pinned=false)=>section(rows,title,key,pinned,other,prefix);
    let html=group(records.filter(p=>p.palliativeFlag),'Palliative patients','palliative',true);
    html+=group(records.filter(active),'Active issues','active-issues',true);
    html+=group(records.filter(p=>!p.palliativeFlag&&!active(p)&&returnPending(p)),'Hospital return tasks outstanding','return-reconciliation',true);
    html+=group(records.filter(p=>!p.palliativeFlag&&!active(p)&&!returnPending(p)&&newPatientTasksPending(p)),'New patient tasks outstanding','reconciliation',true);
    for(const unit of [...state.units,{id:'__unknown',name:'Unit not recorded'}]){
      const pts=records.filter(p=>!active(p)&&!priority(p)&&!p.palliativeFlag&&(unit.id==='__unknown'?!known.has(p.unit):p.unit===unit.id));
      html+=group(pts,unit.name,unit.id);
    }
    return html;
  };
  const ownership=(records,other,divider=false)=>{
    if(!records.length)return '';
    const boundary=divider?`<div class="roster-divider"><table class="roster-table" role="presentation">${rosterColgroup}<tbody><tr>
      <td colspan="7"><h2 class="roster-ownership-heading">${ownerLabel(true,records.length)}</h2></td>
      <td class="roster-owner-column">Doctor</td><td colspan="2"></td></tr></tbody></table></div>`:'';
    return `<section class="roster-ownership-group" data-roster-owner="${other?'other':'mine'}" data-count="${records.length}" aria-label="${other?'Other Patients':'My Patients'}">${boundary}${groups(records,other,other?'other-':'')}</section>`;
  };
  const mine=all?visible.filter(p=>!otherIds.has(p.id)):otherOnly?[]:visible;
  const others=all?visible.filter(p=>otherIds.has(p.id)):otherOnly?visible:[];
  const html=ownership(mine,false)+ownership(others,true,mine.length>0);
  const target=g(otherOnly?'other-list':'ulist'),unused=g(otherOnly?'ulist':'other-list');unused.innerHTML='';unused.hidden=true;target.hidden=false;
  target.innerHTML=html||'<div class="banner b-info">No patients match this search.</div>';
  updateRosterHeading(target);
  target.querySelectorAll('[data-other-doctor]').forEach(el=>el.addEventListener('change',()=>setOtherDoctor(el.dataset.otherDoctor,el.value)));
  updateToolbar();
}

function setGroupOpen(body,open){
  body.hidden=!open;
  body.previousElementSibling.querySelector('.roster-collapse').setAttribute('aria-expanded',String(open));
}
function toggleU(id){
  const body=g('ub-'+id);
  setGroupOpen(body,body.hidden);
}

function otherPatients(){if(inHistoryView)return historicalOthers;return Array.isArray(rosterDocument?.otherPatients)?rosterDocument.otherPatients:[];}
function canAssignOtherDoctor(){return hospitalEditable();}
function doctorOptions(selected='',filter=false){
  const saved=[...new Set(otherPatients().map(p=>p.doctor).filter(Boolean))];
  const known=OTHER_DOCTORS.map(d=>d.name);
  return OTHER_DOCTORS.map(d=>`<option value="${esc(d.name)}"${d.name===selected?' selected':''}>${esc(d.name)}${d.status?' · '+esc(d.status):''}</option>`).join('')+
    saved.filter(n=>!known.includes(n)).map(n=>`<option value="${esc(n)}"${n===selected?' selected':''}${filter?'':' disabled'}>${esc(n)} (previously recorded)</option>`).join('');
}
async function setOtherDoctor(id,value){
  if(!canAssignOtherDoctor()||!canEdit()){renderOtherPatients();return;}
  if(value&&!OTHER_DOCTORS.some(d=>d.name===value)){alert('Choose a doctor from the list.');renderOtherPatients();return;}
  const matches=otherPatients().filter(p=>String(p.id)===String(id));
  if(matches.length!==1){alert('Patient could not be uniquely identified. Reload the list.');return;}
  if((matches[0].doctor||'')===value)return;
  applyRoster({...currentRoster(),otherPatients:otherPatients().map(p=>p===matches[0]?{...p,doctor:value}:p)});
  await stageRoster();renderOtherPatients();
}
function renderOtherPatients(){renderUList();}

function renderUMng(){
  g('umng').innerHTML=state.units.map(u=>`
    <div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--border-light)">
      <span style="flex:1;font-weight:500">${esc(u.name)}</span>
      <label>Floor <select class="sel" data-roster-edit-action aria-label="Floor for ${esc(u.name)}" data-change="changeUnitFloor('${esc(u.id)}',this)" ${canEdit()?'':'disabled'}>${[0,1,2,3].map(n=>`<option value="${n}" ${Number(u.floor||0)===n?'selected':''}>${n||'Not assigned'}</option>`).join('')}</select></label>
      <span style="font-size:11px;color:var(--muted)">${state.patients.filter(p=>p.unit===u.id).length} patients</span>
      <button class="btn btn-danger btn-sm needs-connect" data-click="delUnit('${esc(u.id)}')">Delete</button>
    </div>`).join('')||'<p style="color:var(--muted);font-size:13px">No units.</p>';
}

function renderDates(){
  const sorted=[...state.billingDates].sort((a,b)=>a.sortKey-b.sortKey);
  const el=g('dlist');if(!el)return;
  if(sorted.length===0){
    el.innerHTML=`<p style="color:var(--muted);font-size:13px;font-style:italic;margin-top:8px">No dates yet. Click a date on the calendar above to add it.</p>`;
    return;
  }
  el.innerHTML=`
    <div style="font-size:11px;color:var(--muted);margin-bottom:10px;font-family:var(--mono);margin-top:4px">${sorted.length} / ${MAX_D} SLOTS USED</div>
    <div style="display:flex;flex-wrap:wrap;gap:8px">
      ${sorted.map(d=>`
        <div class="dchip">
          <div class="dchip-info">
            <span class="dchip-date">${esc(d.label)}</span>
            <span class="dchip-dow">${esc(d.dow||'')}</span>
            ${d.seen?`<span class="dchip-seen">(${esc(d.seen)})</span>`:'<span class="dchip-seen" style="color:var(--muted);font-style:italic;font-family:var(--sans)">no count</span>'}
          </div>
          <button class="dchip-edit needs-connect" data-click="editSeen('${d.id}')" title="Edit patients seen">✏</button>
          <button class="dchip-del needs-connect" data-click="removeDate('${d.id}')" title="Remove">×</button>
        </div>`).join('')}
    </div>
    <div style="margin-top:12px;display:flex;gap:8px">
      <button class="btn btn-ghost btn-sm needs-connect" data-click="clearDates()">Clear All Dates</button>
    </div>
    ${sorted.length>=MAX_D?`<div class="banner b-warn" style="margin-top:12px">⚠ All ${MAX_D} slots filled.</div>`:''}`;
}

// ── BUILD TRIM LIST ──
function buildTrimList(){
  // Preserve the familiar unit grouping, adding pages for larger rosters.
  const groups=[...LIST_PAGES,state.units.filter(u=>!LIST_PAGES.flat().includes(u.id)).map(u=>u.id)];
  const known=new Set(groups.flat());
  groups.push([...new Set(state.patients.filter(p=>!known.has(p.unit)).map(p=>p.unit))]);
  const pages=groups.flatMap(ids=>rosterPrintPages(
    ids.map(id=>state.units.find(u=>u.id===id)||{id,name:id||'OTHER'}),
    state.patients.filter(p=>ids.includes(p.unit)),55));
  let html='';
  pages.forEach(groups=>{
    const fp=8,rp=16,nmW=152;
    let rows='';
    groups.forEach(({unit,patients:pts,continued})=>{
      // Unit header with unit name + room indicator
      rows+=`<div class="t-uhdr" style="font-size:${fp+0.5}px"><span>${esc(unit.name)}${continued?' (continued)':''}</span></div>`;
      pts.forEach(p=>{
        // Single line: LastName, FirstName  PHN  RoomNumber
        const parts=[esc(patientName(p))+patientFlagsHTML(p),p.phn?esc(p.phn):'',p.room?esc(p.room):''].filter(Boolean);
        const nameLine=parts.join('  ');
        rows+=`<div class="t-row" style="min-height:${rp}px;background:#fff !important">
          <div class="t-nm" style="font-size:${fp}px;width:${nmW}px;flex:0 0 ${nmW}px">${nameLine}</div>
          <div class="t-bill" style="font-size:${fp}px">
            <span>114</span><span>115</span><span>127</span><span>200</span>
            <span class="sep">13334</span><span class="sep">14077</span>
            <span>x</span><span>1</span><span class="sep">2</span>
            <span>start:&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>
            <span>end:&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>
            <span>R:</span>
          </div>
          <div class="t-icd" style="font-size:${fp}px">${esc(p.codes||'')}</div>
        </div>`;
      });
    });
    html+=`<div class="tpage">
      <div class="t-datehdr"><span>TRIM Date:</span><span class="t-dateline"></span></div>
      ${rows}
    </div>`;
  });
  g('print-trim').innerHTML=html||'<p>No patients.</p>';
}

// ── BUILD TRIM BILLING ──
function buildTrimBilling(){
  const sorted=[...state.billingDates].sort((a,b)=>a.sortKey-b.sortKey);
  const cols=Array.from({length:MAX_D},(_,i)=>sorted[i]||null);
  const pages=rosterPrintPages(state.units,state.patients,38);

  // Usable page height ~9.7in at 96dpi = ~931px, minus header row (~36px)
  const PAGE_USABLE_PX=895;
  const MIN_ROW=16, MAX_ROW=34;

  let html='';
  pages.forEach(groups=>{
    const hdr=cols.map(d=>{
      if(!d)return`<th class="bdh empty"></th>`;
      return`<th class="bdh">
        <span class="bdh-date">${esc(d.label)}</span>
        <span class="bdh-dow">${esc(d.dow||'')}</span>
        ${d.seen?`<span class="bdh-seen">(${esc(d.seen)})</span>`:'<span class="bdh-seen">&nbsp;</span>'}
      </th>`;
    }).join('');

    // Count rows on this page first (patient rows + unit header rows)
    const rowCount=groups.reduce((n,g)=>n+1+g.patients.length,0);
    const rowPx=rowCount>0?Math.max(MIN_ROW,Math.min(MAX_ROW,Math.floor(PAGE_USABLE_PX/rowCount))):MIN_ROW;
    const fontPx=Math.max(6.5,Math.min(10,Math.floor(rowPx*0.42)));

    let body='';
    groups.forEach(({unit,patients:pts,continued})=>{
      body+=`<tr class="buh" style="height:${rowPx}px"><td colspan="${MAX_D+1}" style="font-size:${fontPx}px">${esc(unit.name)}${continued?' (continued)':''}</td></tr>`;
      pts.forEach(p=>{
        // Billing: name + room only (no PHN)
        const nameWithFlag=`${esc(patientName(p))}${patientFlagsHTML(p)}`;
        const lbl=p.room?`${nameWithFlag}  ${esc(p.room)}`:nameWithFlag;
        body+=`<tr style="height:${rowPx}px"><td class="bpn" style="--bf:${fontPx}px">${lbl}</td>${cols.map(()=>`<td class="bc"></td>`).join('')}</tr>`;
      });
    });

    html+=`<div class="bpage">
      <table class="btbl">
        <thead><tr><th class="bnh">Patient</th>${hdr}</tr></thead>
        <tbody>${body}</tbody>
      </table>
    </div>`;
  });
  g('print-billing').innerHTML=html||'<p>No patients.</p>';
}

// ── PRINT ──
function todayStr(){
  const d=new Date();
  const months=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
  const yr=d.getFullYear();
  const mon=months[d.getMonth()];
  const day=String(d.getDate()).padStart(2,'0');
  return`${yr}-${mon}-${day}`;
}
function printTrim(){buildTrimList();showPrint('TRIM List '+todayStr(),g('print-trim').innerHTML,false);}
function printBilling(){buildTrimBilling();showPrint('TRIM Billing '+todayStr(),g('print-billing').innerHTML,true);}

// ── UTILS ──
function phnWithCopy(phn,empty='—'){return phnHTML({phn},{empty,className:'phn-copy'});}
function g(id){return root.getElementById(id)}
function esc(s){if(!s)return'';return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}


renderCal();render();return api;
}
