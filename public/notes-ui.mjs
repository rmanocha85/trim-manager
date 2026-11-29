import {avaActionsHTML,bindAvaActions} from './patient-field-controls.mjs?v=20261129-fixes1';
import {contactsMenuHTML,primaryPhoneHTML} from './roster-contacts.mjs?v=20261129-fixes1';
import {searchMatches,enhanceSearch} from './workos-ui.mjs?v=20261129-fixes1';
import {patientKey as rosterKey} from './core.mjs';
import {organizePatient,fullProfileSummary,editProfileSection} from './clinical-profile.mjs?v=20261117-profile1';
import {identityHTML,bindIdentity,nameCopy} from './patient-identity.mjs?v=20261127-names1';
import {hospitalFlag,hospitalSummary} from './hospital-ui.mjs?v=20261024-hospital2';
import {escapeHTML as esc,clone,isPostHospitalReview} from './core.mjs?v=20261119-export1';
import {formatDate} from './dates.mjs?v=20261119-export1';
import {saveRecovery,loadRecovery} from './recovery.mjs';
import {mergeImportedContext} from './context-refresh.mjs?v=20261105-intake1';
import {contextRecord,dayRecord,validateRecord,startVisit,editVisit,touch,markReviewed,isReviewed,roundCandidates,orderedEntries,makeHandoff,generationInput,MODES,QUICK_STATEMENTS,visitStatements,clinicalRecords,ensurePatientContexts} from './notes-core.mjs?v=20261117-profile1';
import {LocalNotesRepository,CONTENT_PATH,dayPath,sourcePath,handoffPath} from './notes-storage.mjs?v=20261031-compact1';
const $=id=>document.getElementById(id),local=()=>['127.0.0.1','localhost'].includes(location.hostname);
const unitsHTML=(units,value)=>'<option value="">All units</option>'+units.map(u=>`<option value="${esc(u.id)}" ${u.id===value?'selected':''}>${esc(u.name)}</option>`).join('');
export function notesUI({state,reconcileBilling,switchTab,onStatus=()=>{},identityOwner}){
  let repository,context,day,date,dataset,patientKey=null,unit='',search='',showAll=false,ready=false,busy=false,dirty=false,contextTag='new',dayTag='new',pending=0,serial=Promise.resolve(),localError=false,csrf,ai={},models=[],model='',pollTimer,loadEpoch=0;
  let sourceCache={},baseContext,noteMessage='',loading=false,aiConnection='checking',aiRefresh=null,aiConnectionError='',pendingHandoff=null,handoffTag='new';
  const nav=document.querySelector('.sidebar nav');for(const [id,label]of [['rounds','Rounds'],['notes','Output / Notes']]){const b=document.createElement('button');b.className='nav';b.dataset.tab=id;b.textContent=label;nav.insertBefore(b,nav.querySelector('[data-tab="reports"]'));}
  const content=document.querySelector('main.content');
  for(const id of ['rounds','notes']){const section=document.createElement('section');section.id=id;section.className='tab notes-module';section.hidden=true;content.append(section);}
  const config=document.createElement('section');config.className='card notes-settings';config.innerHTML=`<h2>Rounds & Notes</h2><p>Patient summaries and visit notes are private working records. Meditech and Ava remain the clinical records.</p><p>Notes runs on this laptop. Save to Drive writes to the existing Routine notes folder in the laptop’s Google Drive folder. The Drive desktop app handles cloud sync.</p><button id="notes-folder-save">Reconnect Notes folder</button><p id="notes-folder-status" class="hint"></p><hr><h2>AI connection</h2><p id="notes-ai-status" role="status">Open the laptop app to connect ChatGPT.</p><div class="actions"><button id="notes-ai-connect">Continue with ChatGPT</button><button id="notes-ai-refresh">Refresh connection</button><button id="notes-ai-disconnect">Disconnect</button><a href="https://chatgpt.com/settings/usage" target="_blank" rel="noopener">Manage usage ↗</a></div><p id="notes-plan-confirmation" hidden>Eligible AI requests use your ChatGPT plan. <button id="notes-plan-dismiss" class="text-button">Got it</button></p><label>AI model<select id="notes-model"><option value="">Connect ChatGPT first</option></select></label><p class="hint">The AI receives the selected patient's summary, prior reviewed note, today's input and selected source images. Generation does not enter Meditech or create billing.</p>`;$('settings').append(config);
  const report=(message,error=false)=>{noteMessage=message;for(const el of document.querySelectorAll('.notes-message')){el.textContent=message;el.classList.toggle('error',error);} };
  const setup=document.createElement('button');setup.textContent='Set up ChatGPT for Notes';setup.id='notes-setup-open';setup.className='text-button';$('gate').querySelector('.gate-card').append(setup);
  const setupDialog=document.createElement('dialog');setupDialog.id='notes-setup-dialog';setupDialog.className='notes-setup-dialog';const closeSetup=document.createElement('button');closeSetup.textContent='Done';closeSetup.onclick=()=>setupDialog.close();document.body.append(setupDialog);
  setup.onclick=()=>{setupDialog.append(config,closeSetup);setupDialog.showModal();void refreshAI().catch(e=>{$('notes-ai-status').textContent=e.message;});};setupDialog.onclose=()=>{$('settings').append(config);};
  const testAI=document.createElement('button');testAI.id='notes-ai-test';testAI.textContent='Test AI with a sample';$('notes-model').parentElement.after(testAI);
  async function api(url,options={}){if(!local())throw new Error('Open the TRIM laptop shortcut to use AI generation.');if(!csrf){const r=await fetch('/api/connect',{method:'POST',headers:{'X-Trim-Local':'1'}});const data=await r.json();if(!r.ok)throw new Error(data.error);csrf=data.csrf;}
    const r=await fetch(url,{...options,headers:{'Content-Type':'application/json',...options.headers,'X-Trim-Session':csrf}});const data=await r.json();if(!r.ok)throw new Error(data.error||'Local service unavailable.');return data;
  }
  function safe(fn){return async(...args)=>{try{return await fn(...args);}catch(e){report(e.message,true);$('notes-folder-status').textContent=e.message;if(setupDialog.open)$('notes-ai-status').textContent=e.message;}};}
  const recoveryKey=()=>`notes:${dataset}:${repository?.mode}:${date}`;
  function persist(){
    if(!ready)return Promise.resolve();pending++;const key=recoveryKey(),snapshot={context:clone(context),baseContext:baseContext?clone(baseContext):null,day:clone(day),contextTag,dayTag,dirty,sourceCache:clone(sourceCache),pendingHandoff:clone(pendingHandoff),handoffTag};
    serial=serial.catch(()=>{}).then(()=>saveRecovery(key,snapshot)).then(()=>{pending--;localError=false;updateStatus();}).catch(e=>{pending--;localError=true;report('Local save failed. Keep this tab open: '+e.message,true);updateStatus();throw e;});updateStatus();return serial;
  }
  function changed(){if(pendingHandoff){pendingHandoff=null;report('Notes changed. Review and prepare the Meditech handoff again.');}dirty=true;void persist().catch(()=>{});updateStatus();}
  async function ensureRoster(roster){
    if(!ready)throw new Error('Roster saved; reconnect Notes and save the session to finish creating patient files.');
    if(ensurePatientContexts(context,roster)){dirty=true;await persist();render();}
  }
  function updateStatus(){for(const el of document.querySelectorAll('.notes-save-state'))el.textContent=localError?'Local save needs attention':pending?'Saving locally…':dirty?'Saved on this device · not yet in Drive':ready?(repository.mode==='cloud'?'Notes match last Drive save':'Notes match Drive folder · cloud sync unverified'):'Notes not connected';onStatus();}
  async function connect(){
    const s=state();if(!s.ledger)return;const epoch=++loadEpoch;ready=false;
    dataset=s.ledger.datasetId;
    repository=new LocalNotesRepository(api);
    loading=true;try{await loadDay(s.date,epoch);}finally{loading=false;}if(local())void refreshAI().catch(e=>{$('notes-ai-status').textContent=e.message;});
  }
  async function loadDay(nextDate,epoch=++loadEpoch){
    await serial.catch(()=>{});ready=false;date=nextDate;patientKey=null;render();
    const repo=repository,ds=dataset;const [c,d]=await Promise.all([repo.load(CONTENT_PATH),repo.load(dayPath(date))]);if(epoch!==loadEpoch)return;
    context=c.data?validateRecord(c.data,ds,'context'):contextRecord(ds);day=d.data?validateRecord(d.data,ds,'visits',date):dayRecord(ds,date);contextTag=c.etag;dayTag=d.etag;dirty=false;sourceCache={};pendingHandoff=null;handoffTag='new';
    baseContext=clone(context);const recovery=await loadRecovery(recoveryKey());if(epoch!==loadEpoch)return;
    if(recovery?.dirty){validateRecord(recovery.context,ds,'context');validateRecord(recovery.day,ds,'visits',date);context=recovery.context;day=recovery.day;contextTag=recovery.contextTag;dayTag=recovery.dayTag;sourceCache=recovery.sourceCache||{};pendingHandoff=recovery.pendingHandoff||null;handoffTag=recovery.handoffTag||'new';dirty=true;noteMessage='Recovered your unsaved notes on this device.';}
    if(recovery?.dirty)baseContext=recovery.baseContext||null;
    ready=true;if(c.data)await ensureRoster(state().roster);render();$('notes-folder-status').textContent=repo.rootId?'Connected to your private Routine notes folder.':repo.mode==='local'?'Using the designated laptop Drive folder. Cloud sync is not verified.':'';
  }
  async function selectDate(value){if(!repository)return;loading=true;try{await persist();await loadDay(value);}catch(e){ready=false;render();report(e.message,true);}finally{loading=false;updateStatus();}}
  async function save(){
    if(!ready||busy)throw new Error('Wait for the current Notes operation.');await serial;if(localError)throw new Error('Resolve local recovery before uploading.');busy=true;render();
    try{
      // Image files are separate from the compact patient summary and daily text.
      for(const [id,source]of Object.entries(sourceCache)){if(source.uploaded)continue;await repository.save(sourcePath(id),{app:'trim-notes-source',schema:1,datasetId:dataset,id,mime:source.mime,dataUrl:source.dataUrl},'new');source.uploaded=true;}
      const latest=await repository.load(CONTENT_PATH);if(latest.etag!==contextTag){context=mergeImportedContext(baseContext,context,validateRecord(latest.data,dataset,'context'));contextTag=latest.etag;baseContext=clone(latest.data);}
      const c=await repository.save(CONTENT_PATH,context,contextTag);contextTag=c.etag;baseContext=clone(context);await persist();
      const d=await repository.save(dayPath(date),day,dayTag);dayTag=d.etag;await persist();
      let handoffMessage='';
      if(pendingHandoff){await repository.save(handoffPath(date),pendingHandoff,handoffTag);handoffMessage=` Handoff ready: ${pendingHandoff.patients.length} reviewed notes for ${formatDate(date)}.`;pendingHandoff=null;}
      dirty=false;await persist();
      report('Saved to the designated laptop Drive folder. Cloud sync is not verified.'+handoffMessage);
    }finally{busy=false;render();}
  }
  async function handoff(){
    const h=makeHandoff(day);busy=true;render();try{
      const name=handoffPath(date),previous=await repository.load(name);
      pendingHandoff=h;handoffTag=previous.etag;dirty=true;await persist();
      const message=`${h.patients.length} reviewed notes prepared locally. Choose Save to Drive to make the dated Meditech handoff ready.`;
      report(message);$('notes-handoff-result').textContent=message;
    }finally{busy=false;document.querySelectorAll('.notes-module input,.notes-module textarea,.notes-module select,.notes-module button').forEach(b=>b.disabled=false);updateStatus();}
  }
  function identityControls(key,suffix){
    const roster=identityOwner?.roster(),matches=[...(roster?.patients||[]),...(roster?.otherPatients||[])].filter(p=>rosterKey(p)===key);
    if(matches.length!==1)return '';
    const p=matches[0];
    return '<span class="workos-identity-actions" data-identity-key="'+esc(key)+'">'+primaryPhoneHTML(p.familyContacts||[])+avaActionsHTML(p,{menuId:'notes-identity-'+suffix+'-'+key.replace(/[^a-z0-9]/gi,'-'),extraHTML:contactsMenuHTML(p)})+'</span>';
  }
  function bindIdentityEditors(){
    for(const root of document.querySelectorAll('.notes-module [data-identity-key]')){
      const edit=(field,index,primary)=>{try{identityOwner.editIdentity(root.dataset.identityKey,field,index,primary);}catch(error){report(error.message,true);}};
      bindAvaActions(root,()=>edit('ava'));
      for(const b of root.querySelectorAll('[data-contact-index]'))b.onclick=()=>{b.closest('[popover]')?.hidePopover();edit('contact',Number(b.dataset.contactIndex),b.hasAttribute('data-make-primary'));};
    }
  }
  function heading(title,description){return `<div class="page-heading"><div><span class="eyebrow">${esc(formatDate(date||state().date))}</span><h1>${title}</h1><p>${description}</p></div></div><div class="notes-toolbar"><label>Unit<select data-notes-unit>${unitsHTML(state().roster?.units||[],unit)}</select></label><label class="notes-search-label"><span class="sr-only">Search patients</span><input class="notes-search" type="search" data-notes-search value="${esc(search)}" aria-label="Search patients" placeholder="Name, PHN or Ava number"></label><span data-chatgpt-status role="status"></span><span class="notes-save-state" role="status"></span></div><p class="notes-message" role="status">${esc(noteMessage)}</p>`;}
  function render(){
    const s=state();$('rounds').innerHTML=heading('Rounds','Brief input now. Full notes when you are ready.')+(!ready?'<div class="card"><p>Connect notes from Settings, or wait for the selected date to load.</p><button data-notes-settings>Notes settings</button></div>':roundsHTML(s));
    $('notes').innerHTML=heading('Output / Notes','Review the Assessments for this unit, then save the dated handoff for Meditech.')+(!ready?'':outputsHTML());
    for(const el of document.querySelectorAll('[data-notes-unit]'))el.onchange=()=>{unit=el.value;patientKey=null;render();};
    for(const b of document.querySelectorAll('[data-notes-save]'))b.onclick=safe(save);
    for(const b of document.querySelectorAll('[data-notes-settings]'))b.onclick=()=>switchTab('settings');
    for(const input of document.querySelectorAll('[data-notes-search]'))input.oninput=()=>{search=input.value;const start=input.selectionStart,end=input.selectionEnd;render();const replacement=document.querySelector('#'+(document.querySelector('#rounds').hidden?'notes':'rounds')+' [data-notes-search]');replacement?.focus();if(start!==null)replacement?.setSelectionRange(start,end);};bindIdentity(document);bindIdentityEditors();enhanceSearch(document);if(ready){bindRounds();bindOutputs();}if(busy)document.querySelectorAll('.notes-module input,.notes-module textarea,.notes-module select,.notes-module button').forEach(el=>el.disabled=true);updateStatus();paintAIConnection();
  }
  function reportsHTML(e){
    const mode=e?.reportMode||'combined';
    return `<fieldset class="notes-reports notes-quick-reports"><legend>Report for today</legend><div class="notes-quick-choices"><label class="notes-quick-choice"><input id="notes-no-concerns" type="checkbox" ${mode==='combined'?'checked':''}><span>No concerns by patient or nursing</span></label>${Object.entries(QUICK_STATEMENTS).map(([id,label])=>`<label class="notes-quick-choice"><input type="checkbox" data-notes-statement="${id}" ${(e?.quickStatements||[]).includes(id)?'checked':''}><span>${esc(label)}</span></label>`).join('')}</div></fieldset><details class="notes-report-source"><summary>Report source / concerns</summary><fieldset class="notes-reports"><legend>Who reported today?</legend>${Object.entries(MODES).map(([k,v])=>`<label><input type="radio" name="notes-report" value="${k}" ${mode===k?'checked':''}>${esc(v||'Concerns / details in my input')}</label>`).join('')}</fieldset></details>`;
  }
  function contextStatus(c){const history=organizePatient(c||{}).medicalHistory;if(history.status==='documented')return c?.importStatus?'PMHx imported · review needed':'PMHx available';return c?.medicationSnapshot?'Medications available · no PMHx documented':'No PMHx documented';}
  function contextDetailsHTML(c){
    if(!c)return '';
    const records=clinicalRecords(c);
    if(!records.medications.length&&!records.labs.length&&!records.reviewIssues.length&&!records.followUp.length)return '';
    const list=items=>items.map(x=>'<li>'+esc(typeof x==='string'?x:JSON.stringify(x))+'</li>').join('');
    return `<details class="notes-imported-context" ${records.reviewIssues.length?'open':''}><summary>Imported history, medications & labs · review needed</summary><p class="hint">Dated source extracts for your review. Listed medication changes do not confirm implementation.</p>${records.reviewIssues.length?'<h3>Needs clarification / follow-up</h3><ul>'+list(records.reviewIssues)+'</ul>':''}${records.medications.map(m=>`<h3>Medication snapshot · ${esc(m.date||'Date not supplied')}</h3><h4>Scheduled</h4><ul>${list(m.scheduled)}</ul><h4>PRN</h4><ul>${list(m.prn)}</ul>${m.documentedChanges.length?'<h4>Changes documented in that source</h4><ul>'+list(m.documentedChanges)+'</ul>':''}${m.caveats.length?'<ul>'+list(m.caveats)+'</ul>':''}`).join('')}${records.labs.map(l=>`<h3>Labs · ${esc(l.date||'Date not documented')}</h3><ul>${list(l.results)}</ul>`).join('')}${records.followUp.length?'<h3>Documented follow-up</h3><ul>'+list(records.followUp)+'</ul>':''}</details>`;
  }
  function profileEditor(c){
    const profile=organizePatient(c||{}),words=fullProfileSummary(profile).split(/\s+/).filter(Boolean).length;
    return `<details class="notes-context" ${!words?'open':''}><summary>Patient summary <span>${words} words</span></summary>
      <label>Past medical history (PMHx)<textarea id="notes-pmhx" rows="6" placeholder="PMHx not documented">${esc(profile.medicalHistory.text)}</textarea></label>
      <label>Allergies / intolerances<textarea id="notes-allergies" rows="3" placeholder="Allergies not documented" aria-describedby="notes-allergy-hint">${esc(profile.allergies.entries.map(entry=>entry.text).join('\n'))}</textarea></label>
      <p id="notes-allergy-hint" class="hint">One statement per line. Include the reaction and any verification details.</p>
      <label>Clinical summary<textarea id="notes-summary" rows="7" placeholder="Current issues, treatment, dated results and follow-up">${esc(profile.summaryMarkdown)}</textarea></label></details>`;
  }
  function roundsHTML(s){
    const patients=roundCandidates(s.people,s.ledger,day,unit,showAll).filter(p=>searchMatches(search,[p.name,p.phn,p.ava]));if(!patients.some(p=>p.key===patientKey))patientKey=patients[0]?.key||null;
    const p=patients.find(p=>p.key===patientKey),e=p?day.entries[p.key]:null,c=p?context.patients[p.key]:null;
    return `<div class="notes-subtoolbar"><label><input id="notes-all" type="checkbox" ${showAll?'checked':''}> Show all my patients</label><span>${patients.length} patients · ${orderedEntries(day,unit).filter(x=>x.confirmed).length} visit inputs confirmed</span></div><div class="rounds-grid"><aside class="rounds-list">${patients.map(p=>`<div role="button" tabindex="0" data-notes-patient="${esc(p.key)}" aria-pressed="${p.key===patientKey}"><span class="rounds-room">${esc(p.room)}</span><span><strong>${identityHTML(p,{compact:true})}${hospitalFlag(p,date)}</strong><small>${esc(s.roster.units.find(u=>u.id===p.unit)?.name||p.unit)} · ${esc(contextStatus(context.patients[p.key]))} · ${isReviewed(day.entries[p.key]||{})?'Reviewed':day.entries[p.key]?.confirmed?'Input recorded':'Awaiting input'}</small></span></div>`).join('')||'<p>No patients due in this unit. Show all to record another visit.</p>'}</aside><div class="card rounds-detail">${!p?'<p>Select a patient.</p>':`<div class="note-patient-heading"><div><h2>${identityHTML(p)}${hospitalFlag(p,date)}</h2>${identityControls(p.key,'rounds')}<button type="button" class="upload-documents" data-upload-patient="${esc(p.key)}">Documents</button>${hospitalSummary(p,date)}<p>Room ${esc(p.room)} · PHN ${esc(p.phn)}</p></div><button id="notes-next">Next routine patient →</button></div>${e?.title||(!e&&isPostHospitalReview(s.ledger,p,date))?'<h3 class="post-hospital-title">'+esc(e?.title||'Post hospital review')+'</h3>':''}<label>Today’s brief notes<textarea id="notes-input" rows="5" placeholder="What nursing reported, what you observed, and what you decided…">${esc(e?.input||'')}</textarea></label>${reportsHTML(e||(isPostHospitalReview(s.ledger,p,date)?{reportMode:'custom'}:null))}<label class="check-line"><input id="notes-no-changes" type="checkbox" ${e?.noPlanChanges?'checked':''}> No changes to plan today</label><div class="actions"><button id="notes-confirm" class="primary">${e?.confirmed?'Visit input confirmed ✓':'Confirm visit input'}</button><button id="notes-output">Go to Output / Notes</button></div>${profileEditor(c)}${contextDetailsHTML(c)}<details><summary>Previous reviewed note</summary><pre class="notes-history">${esc(c?.lastReviewed?formatDate(c.lastReviewed.serviceDate)+'\n\n'+c.lastReviewed.text:'No previous reviewed note yet.')}</pre></details><section class="notes-sources"><h3>Source photos</h3><input id="notes-photo" type="file" accept="image/png,image/jpeg,image/webp" multiple><p class="hint">PNG, JPG or WebP · up to 2 MB each, six per visit. Include result dates in your input when unclear.</p><div>${(e?.attachments||[]).map(a=>`<div class="notes-source"><span>${esc(a.name)}</span><button data-source-view="${esc(a.id)}">View</button><button data-source-remove="${esc(a.id)}">Remove</button></div>`).join('')}</div></section>`}</div></div>`;
  }
  function entry(){const s=state(),p=s.people.find(p=>p.key===patientKey);if(!p)throw new Error('Select a patient first.');return startVisit(day,p,s.roster.units,s.ledger);}
  function bindRounds(){
    $('notes-all').onchange=e=>{showAll=e.target.checked;patientKey=null;render();};document.querySelectorAll('[data-notes-patient]').forEach(b=>{b.onclick=event=>{if(event.target.closest('button,a'))return;patientKey=b.dataset.notesPatient;render();};b.onkeydown=event=>{if(event.target===b&&['Enter',' '].includes(event.key)){event.preventDefault();b.click();}};});if(!patientKey)return;
    $('notes-input').oninput=e=>{editVisit(entry(),'input',e.target.value);changed();};
    document.querySelectorAll('[name="notes-report"]').forEach(r=>r.onchange=()=>{editVisit(entry(),'reportMode',r.value);$('notes-no-concerns').checked=r.value==='combined';changed();});
    $('notes-no-concerns').onchange=e=>{const mode=e.target.checked?'combined':'custom';editVisit(entry(),'reportMode',mode);document.querySelectorAll('[name="notes-report"]').forEach(r=>r.checked=r.value===mode);changed();};
    document.querySelectorAll('[data-notes-statement]').forEach(c=>c.onchange=()=>{const e=entry(),ids=new Set(e.quickStatements||[]);if(c.checked)ids.add(c.dataset.notesStatement);else ids.delete(c.dataset.notesStatement);editVisit(e,'quickStatements',[...ids]);changed();});
    $('notes-no-changes').onchange=e=>{editVisit(entry(),'noPlanChanges',e.target.checked);changed();};
    $('notes-confirm').onclick=safe(async()=>{const e=entry();e.confirmed=true;changed();render();});
    $('notes-next').onclick=()=>{const s=state(),patients=roundCandidates(s.people,s.ledger,day,unit,showAll),index=patients.findIndex(p=>p.key===patientKey);patientKey=patients[(index+1)%patients.length]?.key;render();};
    $('notes-output').onclick=()=>switchTab('notes');
    for(const [id,field] of [['notes-summary','summaryMarkdown'],['notes-pmhx','medicalHistory'],['notes-allergies','allergies']]){
      $(id).oninput=e=>{
        const visit=entry(),current=context.patients[patientKey]||{};
        const patient={...visit.patient,...current.patient};
        try{
          const updated=editProfileSection({...current,patient},field,e.target.value);
          context.patients[patientKey]={...updated,updatedAt:new Date().toISOString()};
          visit.proposedSummary=fullProfileSummary(updated);touch(visit);changed();
        }catch(error){report(error.message,true);}
      };
    }
    $('notes-photo').onchange=safe(async e=>{const visit=entry();for(const file of e.target.files){if(visit.attachments.length>=6)throw new Error('Six photos per visit maximum.');if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>2000000)throw new Error('Use a PNG, JPG or WebP image no larger than 2 MB.');const id=crypto.randomUUID(),dataUrl=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file);});sourceCache[id]={mime:file.type,dataUrl,uploaded:false};visit.attachments.push({id,name:file.name});touch(visit);changed();}render();});
    document.querySelectorAll('[data-source-remove]').forEach(b=>b.onclick=()=>{const e=entry();e.attachments=e.attachments.filter(a=>a.id!==b.dataset.sourceRemove);touch(e);changed();render();});
    document.querySelectorAll('[data-source-view]').forEach(b=>b.onclick=safe(async()=>{const source=await getSource(b.dataset.sourceView);const dialog=document.createElement('dialog');dialog.className='notes-image-dialog';const img=document.createElement('img');img.src=source.dataUrl;img.alt='Clinical source photo';const close=document.createElement('button');close.textContent='Close';close.onclick=()=>dialog.close();dialog.append(close,img);document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();}));
  }
  function outputsHTML(){const entries=orderedEntries(day,unit).filter(e=>searchMatches(search,[e.patient.name,e.patient.phn,(state().people.find(p=>p.key===e.patient.key)||e.patient).ava])),reviewed=entries.filter(isReviewed).length;return `<div class="notes-output-actions"><div><strong>${reviewed} / ${entries.length} reviewed</strong><p class="hint">${ai.planEnabled?'Using ChatGPT plan':'Connect ChatGPT in Settings to generate notes'}</p></div><button id="notes-generate-unit" class="primary" data-note-action>Generate notes for this unit</button><button data-notes-settings>AI settings</button></div><div class="note-cards">${entries.map(e=>`<article class="card note-card" data-note-key="${esc(e.patient.key)}"><div class="note-patient-heading"><div><h2>${identityHTML(state().people.find(p=>p.key===e.patient.key)||e.patient)}${hospitalFlag(state().people.find(p=>p.key===e.patient.key)||e.patient,date)}</h2>${identityControls(e.patient.key,'output')}${hospitalSummary(state().people.find(p=>p.key===e.patient.key)||e.patient,date)}${e.title?'<h3 class="post-hospital-title">'+esc(e.title)+'</h3>':''}<p>${esc(e.patient.unit)} · Room ${esc(e.patient.room)} · ${esc(formatDate(date))}</p></div><span class="note-review-badge ${isReviewed(e)?'reviewed':''}">${isReviewed(e)?'Reviewed':'Needs review'}</span></div><label>Assessment<textarea class="note-assessment" rows="12" data-assessment="${esc(e.patient.key)}" placeholder="Generate the note, or write the Assessment here.">${esc(e.assessment)}</textarea></label><details><summary>Input and patient context</summary><p>${esc(MODES[e.reportMode])} ${esc(e.input)}</p>${visitStatements(e).length?`<ul class="notes-selected-statements">${visitStatements(e).map(text=>`<li>${esc(text)}</li>`).join('')}</ul>`:''}<pre class="notes-history">${esc(context.patients[e.patient.key]?.summaryMarkdown||'No patient summary supplied.')}</pre></details><details><summary>Updated patient summary · accepted with review</summary><textarea rows="8" data-proposed-summary="${esc(e.patient.key)}">${esc(e.proposedSummary||context.patients[e.patient.key]?.summaryMarkdown||'')}</textarea></details><div class="actions"><button class="primary" data-reviewed="${esc(e.patient.key)}" data-note-action>${isReviewed(e)?'Reviewed ✓':'Mark reviewed'}</button><button data-generate="${esc(e.patient.key)}" data-note-action>${e.generatedAssessment?'Regenerate':'Generate'}</button></div></article>`).join('')||'<div class="card empty">Record and confirm visit inputs in Rounds first.</div>'}</div><div class="card notes-finish"><h2>Finish this visit day</h2><p>Billing is recorded in the app. The Meditech handoff contains only patient identities and reviewed Assessments.</p><div class="actions"><button id="notes-record-billing" data-note-action>Record missing routine billings</button><button id="notes-handoff" class="primary" data-note-action>Prepare dated Meditech handoff</button></div><p id="notes-billing-result" role="status"></p><p id="notes-handoff-result" role="status"></p></div>`;}
  function updateReviewCard(key){const card=[...document.querySelectorAll('[data-note-key]')].find(c=>c.dataset.noteKey===key);if(card){card.querySelector('.note-review-badge').textContent='Needs review';card.querySelector('.note-review-badge').classList.remove('reviewed');card.querySelector('[data-reviewed]').textContent='Mark reviewed';}}
  function bindOutputs(){
    document.querySelectorAll('[data-assessment]').forEach(t=>t.oninput=()=>{editVisit(day.entries[t.dataset.assessment],'assessment',t.value);changed();updateReviewCard(t.dataset.assessment);});
    document.querySelectorAll('[data-proposed-summary]').forEach(t=>t.oninput=()=>{editVisit(day.entries[t.dataset.proposedSummary],'proposedSummary',t.value);changed();updateReviewCard(t.dataset.proposedSummary);});
    document.querySelectorAll('[data-reviewed]').forEach(b=>b.onclick=safe(async()=>{markReviewed(day.entries[b.dataset.reviewed],context,date);changed();await serial;render();}));
    document.querySelectorAll('[data-generate]').forEach(b=>b.onclick=safe(()=>generate([b.dataset.generate],true)));
    $('notes-generate-unit').onclick=safe(()=>generate(orderedEntries(day,unit).filter(e=>e.confirmed&&!e.assessment).map(e=>e.patient.key)));
    $('notes-record-billing').onclick=safe(async()=>{const entries=orderedEntries(day).filter(isReviewed);if(!entries.length)throw new Error('Review notes before recording routine billing.');const result=await reconcileBilling(date,entries.map(e=>e.patient.key));$('notes-billing-result').textContent=result+' Billing changes remain local until Save session to Drive.';});
    $('notes-handoff').onclick=safe(handoff);
  }
  async function getSource(id){if(sourceCache[id])return sourceCache[id];const value=(await repository.load(sourcePath(id))).data;if(!value||value.datasetId!==dataset||value.id!==id)throw new Error('Source image unavailable.');sourceCache[id]={...value,uploaded:true};return sourceCache[id];}
  async function generate(keys,replace=false){
    if(busy)throw new Error('Generation is already running.');if(!keys.length)throw new Error('No confirmed inputs without a note in this unit. Use Regenerate for an existing note.');
    if(!model||!ai.planEnabled)throw new Error('Connect ChatGPT and choose your model in Settings.');
    if(replace&&keys.some(k=>day.entries[k].assessment)&&!confirm('Replace this Assessment with a new AI output? Your reviewed text remains in the previous reviewed note.'))return;
    busy=true;render();let count=0;
    try{for(const key of keys){const e=day.entries[key],version=e.version;report(`Generating note ${count+1} of ${keys.length}…`);const input=generationInput(e,context,date),images=[];for(const a of e.attachments)images.push((await getSource(a.id)).dataUrl);const result=await api('/api/ai/generate',{method:'POST',body:JSON.stringify({model,context:input,images})});if(e.version!==version)throw new Error('Visit input changed during generation. Output was not applied.');e.generatedAssessment=result.assessment;e.assessment=result.assessment;e.proposedSummary=result.summaryMarkdown;e.generatedAt=new Date().toISOString();touch(e);pendingHandoff=null;dirty=true;await persist();count++;}report(`${count} notes generated. Review and edit below.`);}finally{busy=false;render();}
  }
  function paintAIConnection(){
    const connected=aiConnection==='connected',checking=aiConnection==='checking',pending=aiConnection==='pending';
    const label=connected?'✓ ChatGPT connected':checking?'Checking ChatGPT…':pending?'Complete ChatGPT sign-in':aiConnection==='unavailable'?'ChatGPT needs attention':'ChatGPT not connected';
    for(const el of document.querySelectorAll('[data-chatgpt-status]')){el.textContent=label;el.className='chatgpt-connection '+(connected?'connected':'');}
    const button=$('notes-ai-connect');button.textContent=connected?'✓ ChatGPT connected':checking?'Checking connection…':pending?'Complete sign-in':ai.connected?'Reconnect ChatGPT':'Continue with ChatGPT';button.disabled=connected||checking||pending;button.classList.toggle('chatgpt-connected',connected);
    setup.textContent=connected?'✓ ChatGPT connected · Settings':checking?'Checking ChatGPT…':'Set up ChatGPT for Notes';
    $('notes-ai-disconnect').hidden=!ai.connected&&!pending;
    $('notes-ai-status').textContent=connected?'ChatGPT connected'+(ai.email?' as '+ai.email:'')+' · Using ChatGPT plan':aiConnectionError||label+(ai.connected&&!ai.planEnabled?' · ChatGPT plan permission is not enabled.':'');
  }
  async function refreshAI(){
    if(!local()){aiConnection='disconnected';aiConnectionError='Open the laptop app to connect ChatGPT.';paintAIConnection();return;}
    if(aiRefresh)return aiRefresh;aiConnection='checking';aiConnectionError='';paintAIConnection();
    aiRefresh=(async()=>{try{
      ai=await api('/api/ai/status');
      if(ai.planEnabled){models=(await api('/api/ai/models')).models;const preferred=localStorage.getItem('trim-notes:model');if(!models.some(m=>m.id===model))model=models.some(m=>m.id===preferred)?preferred:models[0]?.id||'';$('notes-model').innerHTML=models.map(m=>`<option value="${esc(m.id)}" ${m.id===model?'selected':''}>${esc(m.name)}</option>`).join('');const consentKey='trim-notes:plan-confirmed:'+ai.email;$('notes-plan-confirmation').hidden=localStorage.getItem(consentKey)==='yes';$('notes-plan-dismiss').onclick=()=>{localStorage.setItem(consentKey,'yes');$('notes-plan-confirmation').hidden=true;};aiConnection=models.length?'connected':'unavailable';if(!models.length)aiConnectionError='ChatGPT is signed in, but no available models were returned.';
      }else{models=[];model='';$('notes-model').innerHTML='<option value="">Connect ChatGPT first</option>';$('notes-plan-confirmation').hidden=true;aiConnection=ai.pending?'pending':ai.connected?'unavailable':'disconnected';aiConnectionError=ai.error||'';}
      paintAIConnection();
    }catch(e){aiConnection='unavailable';aiConnectionError=e.message;ai.planEnabled=false;paintAIConnection();throw e;}finally{aiRefresh=null;}})();return aiRefresh;
  }
  $('notes-model').onchange=e=>{model=e.target.value;localStorage.setItem('trim-notes:model',model);};
  testAI.onclick=safe(async()=>{if(!model||!ai.planEnabled)throw new Error('Connect ChatGPT and choose a model first.');testAI.disabled=true;$('notes-ai-status').textContent='Testing with a synthetic sample…';try{const result=await api('/api/ai/generate',{method:'POST',body:JSON.stringify({model,context:{serviceDate:'2026-10-12',summary:'Synthetic test patient only. No diagnoses or medications supplied.',previousReviewedNote:'',today:{report:'Synthetic sample: no new concerns from nursing.',input:'This is a connectivity test with no real patient information.',noPlanChanges:true}}})});if(!result.assessment)throw new Error('No sample returned.');$('notes-ai-status').textContent='Sample generated successfully · Using ChatGPT plan.';}finally{testAI.disabled=false;}});
  $('notes-ai-connect').onclick=safe(async()=>{const popup=window.open('about:blank','trim-chatgpt-signin');try{const r=await api('/api/ai/connect',{method:'POST'});if(popup)popup.location.href=r.url;else throw new Error('Allow the sign-in popup, then click Continue with ChatGPT again.');clearInterval(pollTimer);let attempts=0;pollTimer=setInterval(async()=>{try{await refreshAI();if(!ai.pending||++attempts>=120){clearInterval(pollTimer);render();}}catch(e){clearInterval(pollTimer);$('notes-ai-status').textContent=e.message;}},2000);}catch(e){popup?.close();throw e;}});
  $('notes-ai-refresh').onclick=safe(refreshAI);
  $('notes-ai-disconnect').onclick=safe(async()=>{const r=await api('/api/ai/disconnect',{method:'POST'});await refreshAI();$('notes-ai-status').textContent=r.message;});
  $('notes-folder-save').onclick=safe(async()=>{if(!state().ledger)throw new Error('Connect your billing workspace first.');if(dirty||busy||loading||pending)throw new Error('Save current notes before reconnecting.');await connect();});
  window.addEventListener('beforeunload',e=>{if(dirty||pending||busy){e.preventDefault();e.returnValue='';}});
  void refreshAI().catch(()=>{});
  async function refreshImported(){
    if(!ready||dirty||busy||loading||pending||document.activeElement?.matches('input,textarea,select'))return;
    const repo=repository,epoch=loadEpoch,c=await repo.load(CONTENT_PATH);
    if(repo!==repository||epoch!==loadEpoch||dirty||busy||loading||pending||c.etag===contextTag)return;
    context=validateRecord(c.data,dataset,'context');baseContext=clone(context);contextTag=c.etag;await persist();render();
  }
  return {save,ensureRoster,refreshImported,status:()=>({dirty,busy:busy||loading||pending>0,error:localError,ready,mode:repository?.mode}),connected:()=>connect().catch(e=>{ready=false;render();report(e.message,true);$('notes-folder-status').textContent=e.message;}),selectDate,render,hasChanges:()=>dirty||pending||busy||loading,beforeLock:async()=>{if(busy||loading)throw new Error('Wait for the current Notes operation before locking.');await serial;}};
}
