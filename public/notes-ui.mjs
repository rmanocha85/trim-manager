import {patientName,patientNameSearchValues} from './patient-names.mjs?v=20261130-names2';
import {avaActionsHTML,bindAvaActions} from './patient-field-controls.mjs?v=20261130-names2';
import {contactsMenuHTML,primaryPhoneHTML} from './roster-contacts.mjs?v=20261130-roster-edit1';
import {searchMatches,enhanceSearch} from './workos-ui.mjs?v=20261129-fixes1';
import {patientKey as rosterKey} from './core.mjs?v=20261130-names2';
import {organizePatient,fullProfileSummary,editProfileSection} from './clinical-profile.mjs?v=20261129-workos1';
import {DEFAULT_MODEL,DEFAULT_STYLE,freezeUnit,cohortPatients,setNotSeen,focusList,saveFocus,generationStamp,applyGeneration,approvePage,reconcileResets} from './notes-workflow.mjs?v=20261130-names2';
import {identityHTML,bindIdentity,nameCopy} from './patient-identity.mjs?v=20261130-names2';
import {hospitalFlag,hospitalSummary} from './hospital-ui.mjs?v=20261024-hospital2';
import {escapeHTML as esc,clone,isPostHospitalReview} from './core.mjs?v=20261130-names2';
import {formatDate} from './dates.mjs';
import {saveRecovery,loadRecovery,recoveryKeys} from './recovery.mjs?v=20261129-workos1';
import {mergeImportedContext} from './context-refresh.mjs?v=20261105-intake1';
import {contextRecord,dayRecord,validateRecord,startVisit,editVisit,touch,markReviewed,isReviewed,roundCandidates,orderedEntries,makeHandoff,generationInput,MODES,QUICK_STATEMENTS,visitStatements,clinicalRecords,ensurePatientContexts} from './notes-core.mjs?v=20261130-names2';
import {LocalNotesRepository,CONTENT_PATH,dayPath,sourcePath,handoffPath} from './notes-storage.mjs?v=20261031-compact1';
import {LocalAdapter} from './adapters.mjs?v=20261130-names2';
const $=id=>document.getElementById(id),local=()=>['127.0.0.1','localhost'].includes(location.hostname);
const unitsHTML=(units,value)=>'<option value="">All units</option>'+units.map(u=>`<option value="${esc(u.id)}" ${u.id===value?'selected':''}>${esc(u.name)}</option>`).join('');
export function notesUI({state,reconcileBilling,switchTab,onStatus=()=>{},identityOwner}){
  let repository,context,day,date,dataset,patientKey=null,unit='',search='',showAll=false,ready=false,busy=false,dirty=false,contextTag='new',dayTag='new',pending=0,serial=Promise.resolve(),localError=false,ai={},models=[],model='',pollTimer,loadEpoch=0;
  let floor='',detailMode=false,effort=localStorage.getItem('trim-notes:effort')||'high',jobs=[],jobPolling=false,deferredRender=false,submitting=new Set(),focusDialog=null;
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
  const localAPI=new LocalAdapter();
  async function api(url,options={}){if(!local())throw new Error('Open the TRIM laptop shortcut to use AI generation.');return localAPI.request(url,{...options,headers:{'Content-Type':'application/json',...options.headers}});}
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
    baseContext=clone(context);const recovery=await loadRecovery(recoveryKey());if(recovery?.day&&d.data?.pendingResets?.length){const freshReset=d.data.pendingResets.some(r=>!(recovery.day.pendingResets||[]).some(x=>x.id===r.id));recovery.day=reconcileResets(d.data,recovery.day);if(freshReset){recovery.pendingHandoff=null;recovery.dayTag=d.etag;}}if(epoch!==loadEpoch)return;
    if(recovery?.dirty){validateRecord(recovery.context,ds,'context');validateRecord(recovery.day,ds,'visits',date);context=recovery.context;day=recovery.day;contextTag=recovery.contextTag;dayTag=recovery.dayTag;sourceCache=recovery.sourceCache||{};pendingHandoff=recovery.pendingHandoff||null;handoffTag=recovery.handoffTag||'new';dirty=true;noteMessage='Recovered your unsaved notes on this device.';}
    if(recovery?.dirty)baseContext=recovery.baseContext||null;
    ready=true;$('notes-style').value=context.physicianStyle||DEFAULT_STYLE;if(c.data)await ensureRoster(state().roster);let captured=false;for(const u of state().roster.units)captured=freezeUnit(day,state().people,state().ledger,state().roster.units,u.id)||captured;if(!recovery?.dirty&&recovery?.day?.cohorts&&recovery.dayTag===dayTag)day.cohorts={...day.cohorts,...recovery.day.cohorts};if(captured)await persist();jobs=[];await pollJobs();render();$('notes-folder-status').textContent=repo.rootId?'Connected to your private Routine notes folder.':repo.mode==='local'?'Using the designated laptop Drive folder. Cloud sync is not verified.':'';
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
  function heading(title,description){return `<div class="page-heading"><div><span class="eyebrow">${esc(formatDate(date||state().date))}</span><h1>${title}</h1><p>${description}</p></div></div><div class="notes-toolbar"><label>Floor<select data-notes-floor><option value="">All floors</option>${[...new Set((state().roster?.units||[]).map(u=>String(u.floor??'')).filter(Boolean))].map(f=>`<option value="${esc(f)}" ${floor===f?'selected':''}>Floor ${esc(f)}</option>`).join('')}</select></label><label>Unit<select data-notes-unit>${unitsHTML(state().roster?.units||[],unit)}</select></label><label class="notes-search-label"><span class="sr-only">Search patients</span><input class="notes-search" type="search" data-notes-search value="${esc(search)}" aria-label="Search patients" placeholder="Name, PHN or Ava number"></label><span data-chatgpt-status role="status"></span><span class="notes-save-state" role="status"></span></div><p class="notes-message" role="status">${esc(noteMessage)}</p>`;}
  function render(){
    deferredRender=false;const s=state();$('rounds').innerHTML=heading('Rounds','Brief input now. Full notes when you are ready.')+(!ready?'<div class="card"><p>Connect notes from Settings, or wait for the selected date to load.</p><button data-notes-settings>Notes settings</button></div>':roundsHTML(s));
    $('notes').innerHTML=heading('Output / Notes','Review the Assessments for this unit, then save the dated handoff for Meditech.')+(!ready?'':outputsHTML());
    for(const el of document.querySelectorAll('[data-notes-unit]'))el.onchange=()=>{unit=el.value;floor='';patientKey=null;detailMode=false;render();};
    for(const el of document.querySelectorAll('[data-notes-floor]'))el.onchange=()=>{floor=el.value;unit='';patientKey=null;detailMode=false;render();};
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
  function selectedUnits(){return state().roster.units.filter(u=>(!unit||u.id===unit)&&(!floor||String(u.floor)===floor));}
  function matches(p){return searchMatches(search,[...patientNameSearchValues(p),p.phn,p.ava]);}
  function patientFor(key){return state().people.find(p=>p.key===key)||Object.values(day.cohorts||{}).flatMap(c=>c.patients).map(p=>({...p,unit:p.unitId})).find(p=>p.key===key);}
  function visitFor(key){const p=patientFor(key);if(!p)throw new Error('Patient is no longer in this day’s captured list.');return startVisit(day,p,state().roster.units,state().ledger);}
  function modelOptions(){return `${!models.some(m=>m.id===(model||DEFAULT_MODEL))?`<option value="${esc(model||DEFAULT_MODEL)}">${esc(model||DEFAULT_MODEL)} · ${ai.planEnabled?'unavailable':'connect ChatGPT'}</option>`:''}`+models.map(m=>`<option value="${esc(m.id)}" ${m.id===model?'selected':''}>${esc(m.name)}</option>`).join('');}
  function paintModelControls(){for(const el of document.querySelectorAll('[data-unit-model],#notes-model'))el.innerHTML=modelOptions();}
  function modelControls(){return `<label>Model<select data-unit-model>${modelOptions()}</select></label><label>Reasoning<select data-unit-effort>${['low','medium','high','xhigh','max'].map(v=>`<option ${effort===v?'selected':''} value="${v}">${v==='xhigh'?'Extra high':v[0].toUpperCase()+v.slice(1)}</option>`).join('')}</select></label>`;}
  function jobHTML(){return jobs.map(j=>{const complete=j.items.filter(i=>i.status==='complete').length,failed=j.items.filter(i=>i.status==='failed').length,running=j.items.some(i=>['queued','running'].includes(i.status));const label=state().roster.units.find(u=>u.id===j.unit)?.name||j.unit;return `<span class="notes-job">${esc(label)}: ${complete}/${j.items.length} generated${failed?` · ${failed} need retry`:''}${running?' · processing':''} <button data-review-unit="${esc(j.unit)}">Review outputs</button></span>`;}).join('');}
  function profileEditor(c){
    const profile=organizePatient(c||{}),words=fullProfileSummary(profile).split(/\s+/).filter(Boolean).length;
    return `<details class="notes-context" ${!words?'open':''}><summary>Patient summary <span>${words} words</span></summary>
      <label>Past medical history (PMHx)<textarea id="notes-pmhx" rows="6" placeholder="PMHx not documented">${esc(profile.medicalHistory.text)}</textarea></label>
      <label>Allergies / intolerances<textarea id="notes-allergies" rows="3" placeholder="Allergies not documented" aria-describedby="notes-allergy-hint">${esc(profile.allergies.entries.map(entry=>entry.text).join('\n'))}</textarea></label>
      <p id="notes-allergy-hint" class="hint">One statement per line. Include the reaction and any verification details.</p>
      <label>Clinical summary<textarea id="notes-summary" rows="7" placeholder="Current issues, treatment, dated results and follow-up">${esc(profile.summaryMarkdown)}</textarea></label></details>`;
  }
  function roundsHTML(s){
    if(detailMode)return `<button id="notes-back-unit">← Back to unit page</button>`+legacyRoundsHTML(s);
    return `<p class="hint">Work through the patients below. Mark anyone not seen. “Ready” confirms today’s input for all included patients in that unit.</p><div class="notes-job-strip" aria-live="polite">${jobHTML()}</div><label class="check-line"><input id="notes-all" type="checkbox" ${showAll?'checked':''}> Show other patients to add to today’s list</label>${selectedUnits().map(u=>{
      const patients=cohortPatients(day,s.people,u.id),visible=patients.filter(matches),included=patients.filter(p=>!day.entries[p.key]?.notSeen).length;
      const extras=showAll?s.people.filter(p=>p.panel&&p.unit===u.id&&!patients.some(x=>x.key===p.key)&&matches(p)):[];
      return `<section class="notes-unit" data-round-unit="${esc(u.id)}"><div class="notes-unit-title"><h2>${esc(u.name)}</h2><span>${patients.length} on today’s list · ${included} included</span></div>${visible.map(p=>{
        const e=day.entries[p.key],mode=e?.reportMode||(isPostHospitalReview(s.ledger,p,date)?'custom':'combined'),skip=e?.notSeen;
        return `<article class="card round-row ${skip?'not-seen':''}" data-round-key="${esc(p.key)}"><div class="round-row-heading"><div><small>Room ${esc(p.room)}</small><h3>${identityHTML(p)}${hospitalFlag(p,date)}</h3>${identityControls(p.key,"unit")}</div><div class="actions"><button data-focus="${esc(p.key)}">Focus problems</button><button data-detail="${esc(p.key)}">History & photos</button><button data-not-seen="${esc(p.key)}" aria-pressed="${Boolean(skip)}">${skip?'Not seen ✓ · Undo':'Not seen'}</button></div></div>${skip?'<p class="hint">Excluded from generation and approval.</p>':`<label class="round-input-label">Today’s brief notes<textarea rows="2" data-round-input="${esc(p.key)}" placeholder="Concerns, findings or decisions…">${esc(e?.input||'')}</textarea></label><div class="round-quick"><label><input type="checkbox" data-round-no-concerns="${esc(p.key)}" ${mode==='combined'?'checked':''}> No concerns by patient or nursing</label>${Object.entries(QUICK_STATEMENTS).map(([id,label])=>`<label><input type="checkbox" data-round-statement="${id}" data-key="${esc(p.key)}" ${(e?.quickStatements||[]).includes(id)?'checked':''}> ${esc(label)}</label>`).join('')}<label><input type="checkbox" data-round-no-changes="${esc(p.key)}" ${e?.noPlanChanges?'checked':''}> No changes to plan today</label></div><details class="round-source"><summary>Report source</summary><select data-round-source="${esc(p.key)}">${Object.entries(MODES).map(([id,label])=>`<option value="${id}" ${mode===id?'selected':''}>${esc(label||'Concerns / details in my input')}</option>`).join('')}</select></details><span class="hint" data-row-state="${esc(p.key)}">${e?.needsRegeneration?'Input changed · regenerate before approval':e?.generation?.status==='complete'?'Output ready for review':e?.confirmed?'Input confirmed':'Confirm with Ready at the bottom'}</span>`}</article>`;
      }).join('')||'<p class="hint">No matching routine patients.</p>'}${extras.map(p=>`<p>${identityHTML(p)}${hospitalFlag(p,date)} <button data-add-round="${esc(p.key)}">Add to today’s list</button></p>`).join('')}<div class="card unit-ready">${modelControls()}<button class="primary" data-ready-unit="${esc(u.id)}" ${!included||search?'disabled':''}>Ready — generate ${esc(u.name)} notes (${included})</button><button data-review-unit="${esc(u.id)}">Review outputs</button><p class="hint">Confirms the included patients were seen and the inputs are ready. ${search?'Clear search to submit the complete unit.':'Already generated unchanged notes are retained. You can work on another unit while processing.'}</p></div></section>`;
    }).join('')}`;
  }
  function bindModels(){
    document.querySelectorAll('[data-unit-model]').forEach(el=>el.onchange=()=>{model=el.value;localStorage.setItem('trim-notes:unit-model',model);paintModelControls();});
    document.querySelectorAll('[data-unit-effort]').forEach(el=>el.onchange=()=>{effort=el.value;localStorage.setItem('trim-notes:effort',effort);document.querySelectorAll('[data-unit-effort]').forEach(x=>x.value=effort);});
    document.querySelectorAll('[data-review-unit]').forEach(b=>b.onclick=()=>{unit=b.dataset.reviewUnit;floor='';search='';detailMode=false;switchTab('notes');render();});
  }
  function bindRounds(){
    if(detailMode){bindLegacyRounds();$('notes-back-unit').onclick=()=>{detailMode=false;render();};return;}
    $('notes-all').onchange=e=>{showAll=e.target.checked;render();};bindModels();
    const edit=(key,field,value)=>{editVisit(visitFor(key),field,value);changed();const label=document.querySelector(`[data-row-state="${key}"]`);if(label)label.textContent='Input saved locally · confirm with Ready';};
    document.querySelectorAll('[data-round-input]').forEach(el=>el.oninput=()=>edit(el.dataset.roundInput,'input',el.value));
    document.querySelectorAll('[data-round-no-concerns]').forEach(el=>el.onchange=()=>{edit(el.dataset.roundNoConcerns,'reportMode',el.checked?'combined':'custom');document.querySelector(`[data-round-source="${el.dataset.roundNoConcerns}"]`).value=el.checked?'combined':'custom';});
    document.querySelectorAll('[data-round-source]').forEach(el=>el.onchange=()=>{edit(el.dataset.roundSource,'reportMode',el.value);document.querySelector(`[data-round-no-concerns="${el.dataset.roundSource}"]`).checked=el.value==='combined';});
    document.querySelectorAll('[data-round-no-changes]').forEach(el=>el.onchange=()=>edit(el.dataset.roundNoChanges,'noPlanChanges',el.checked));
    document.querySelectorAll('[data-round-statement]').forEach(el=>el.onchange=()=>{const e=visitFor(el.dataset.key),ids=new Set(e.quickStatements||[]);el.checked?ids.add(el.dataset.roundStatement):ids.delete(el.dataset.roundStatement);edit(el.dataset.key,'quickStatements',[...ids]);});
    document.querySelectorAll('[data-not-seen]').forEach(b=>b.onclick=safe(async()=>{const e=visitFor(b.dataset.notSeen);setNotSeen(e,!e.notSeen);changed();await serial;render();}));
    document.querySelectorAll('[data-detail]').forEach(b=>b.onclick=()=>{patientKey=b.dataset.detail;unit=patientFor(patientKey).unit;floor='';search='';detailMode=true;render();});
    document.querySelectorAll('[data-focus]').forEach(b=>b.onclick=safe(()=>openFocus(b.dataset.focus)));
    document.querySelectorAll('[data-ready-unit]').forEach(b=>b.onclick=safe(()=>submitUnit(b.dataset.readyUnit)));
    document.querySelectorAll('[data-add-round]').forEach(b=>b.onclick=safe(async()=>{const p=patientFor(b.dataset.addRound);day.cohorts[p.unit].patients.push(startVisit(day,p,state().roster.units,state().ledger).patient);changed();await serial;render();}));
  }
  function outputEntries(){const units=new Set(selectedUnits().map(u=>u.id));return orderedEntries(day).filter(e=>units.has(e.patient.unitId)&&!e.notSeen&&(e.confirmed||e.assessment||e.generation)&&matches(patientFor(e.patient.key)||e.patient));}
  function outputsHTML(){
    const entries=outputEntries(),reviewed=entries.filter(isReviewed).length;
    return `<div class="notes-job-strip" aria-live="polite">${jobHTML()}</div><div class="notes-output-actions"><strong>${reviewed} / ${entries.length} approved</strong><button data-notes-settings>AI & style settings</button></div>${selectedUnits().map(u=>{const group=entries.filter(e=>e.patient.unitId===u.id);if(!group.length)return '';return `<section class="notes-unit"><h2>${esc(u.name)}</h2>${group.map(e=>`<article class="card note-card" data-note-key="${esc(e.patient.key)}"><div class="note-patient-heading"><div><small>Room ${esc(e.patient.room)}</small><h3>${identityHTML(patientFor(e.patient.key)||e.patient)}</h3>${identityControls(e.patient.key,"output")}</div><span class="note-review-badge ${isReviewed(e)?'reviewed':''}">${isReviewed(e)?'Approved':'Needs review'}</span></div><p class="hint" data-generation-status>${e.needsRegeneration?'Input or focus changed — regenerate before approval.':esc(e.generation?.status||'Awaiting output')}${e.generation?.model?' · '+esc(e.generation.model)+' / '+esc(e.generation.effort):''}${e.generation?.error?' · '+esc(e.generation.error):''}</p><label>Assessment<textarea rows="7" data-assessment="${esc(e.patient.key)}">${esc(e.assessment||'')}</textarea></label><details><summary>Today’s input & focus used</summary><p>${esc(MODES[e.reportMode])} ${esc(e.input)}</p><ul>${visitStatements(e).map(x=>`<li>${esc(x)}</li>`).join('')}</ul><p>${esc((e.focusSnapshot?.problems||[]).filter(p=>!p.retiredAt).map(p=>p.name).join(' · ')||'No routine focus set')}</p></details><details><summary>Updated patient summary · accepted with approval</summary><textarea rows="7" data-proposed-summary="${esc(e.patient.key)}">${esc(e.proposedSummary||context.patients[e.patient.key]?.summaryMarkdown||'')}</textarea></details><button data-generate="${esc(e.patient.key)}">${e.assessment?'Regenerate':'Retry / generate'}</button></article>`).join('')}</section>`;}).join('')||'<div class="card">Use Ready on the rounds page to prepare this unit’s inputs.</div>'}<div class="card notes-finish"><p>Approval applies to the ${entries.length} outputs visible on this page${search?' (search filtered)':''}, including their proposed summaries. Billing is separate.</p><button id="notes-approve-page" class="primary" ${entries.length?'':'disabled'}>Approve all ${entries.length} outputs & prepare handoff</button><p id="notes-handoff-result" role="status"></p><p class="hint">Then use Save to Drive. The dated handoff includes only approved Assessments, exactly as edited.</p></div>`;
  }
  function bindOutputs(){
    bindModels();
    const edited=key=>{changed();const card=[...document.querySelectorAll('[data-note-key]')].find(x=>x.dataset.noteKey===key);if(card){const badge=card.querySelector('.note-review-badge');badge.textContent='Needs review';badge.classList.remove('reviewed');}};
    document.querySelectorAll('[data-assessment]').forEach(t=>t.oninput=()=>{editVisit(day.entries[t.dataset.assessment],'assessment',t.value);edited(t.dataset.assessment);});
    document.querySelectorAll('[data-proposed-summary]').forEach(t=>t.oninput=()=>{editVisit(day.entries[t.dataset.proposedSummary],'proposedSummary',t.value);edited(t.dataset.proposedSummary);});
    document.querySelectorAll('[data-generate]').forEach(b=>b.onclick=safe(()=>generate([b.dataset.generate],true)));
    $('notes-approve-page').onclick=safe(async()=>{if(deferredRender){render();throw new Error('New outputs have arrived. Review the refreshed page before approving.');}approvePage(outputEntries(),context,date);changed();await serial;await handoff();render();report('Approved page and prepared the dated handoff locally. Choose Save to Drive.');});
  }
  async function submitUnit(id){
    if(search)throw new Error('Clear search before submitting the whole unit.');
    if(!models.some(m=>m.id===model)||!ai.planEnabled)throw new Error('Connect ChatGPT and choose an available model before generating.');
    const patients=cohortPatients(day,state().people,id),entries=patients.map(p=>visitFor(p.key)).filter(e=>!e.notSeen);
    if(!entries.length)throw new Error('No included patients in this unit.');
    for(const e of entries)if(e.reportMode==='custom'&&!e.input.trim()&&!e.quickStatements?.length)throw new Error('Enter brief findings or choose a report source for each included patient.');
    for(const e of entries)e.confirmed=true;
    changed();
    await generate(entries.filter(e=>!e.assessment||e.needsRegeneration||['failed','stale'].includes(e.generation?.status)).map(e=>e.patient.key));
  }
  async function generate(keys,replace=false){
    if(!keys.length){report('The unchanged notes are already generated. Open Review outputs.');return;}
    if(!model||!models.some(m=>m.id===model)||!ai.planEnabled)throw new Error('Connect ChatGPT and choose an available model in Settings.');
    if(keys.some(k=>submitting.has(k)||['queued','running'].includes(day.entries[k]?.generation?.status)))throw new Error('These notes are already processing. You can work in another unit.');
    if(replace&&keys.some(k=>day.entries[k].assessment)&&!confirm('Regenerate this Assessment? Approved versions remain in history.'))return;
    const batch={id:crypto.randomUUID(),datasetId:dataset,date,unit:day.entries[keys[0]].patient.unitId,model,effort,items:[]},targetDay=day;
    keys.forEach(k=>submitting.add(k));
    try{
      for(const key of keys){const e=targetDay.entries[key];if(e.notSeen)throw new Error('This patient is marked Not seen.');e.confirmed=true;const stamp=generationStamp(e,context.patients[key],context.physicianStyle);const input=generationInput(e,context,date),images=[];for(const a of e.attachments)images.push((await getSource(a.id)).dataUrl);batch.items.push({key,stamp,context:input,images});}
      for(const key of keys)targetDay.entries[key].generation={batchId:batch.id,status:'queued',model:batch.model,effort:batch.effort};
      changed();await serial;
      const submitted=await api('/api/notes/jobs',{method:'POST',body:JSON.stringify(batch)});jobs.push(submitted);report(`${keys.length} notes queued. You can continue with another unit.`);render();
    }catch(e){for(const key of keys)if(targetDay.entries[key].generation?.batchId===batch.id)targetDay.entries[key].generation={batchId:batch.id,status:'failed',error:e.message,model:batch.model,effort:batch.effort};changed();render();throw e;}
    finally{keys.forEach(k=>submitting.delete(k));}
  }
  async function pollJobs(){
    if(!ready||busy||jobPolling)return;jobPolling=true;const targetDay=day,epoch=loadEpoch;
    try{
      const result=await api('/api/notes/jobs?dataset='+encodeURIComponent(dataset)+'&date='+date);if(day!==targetDay||epoch!==loadEpoch||busy)return;jobs=result.jobs;let applied=false;
      for(const job of jobs)for(const item of job.items){const e=day.entries[item.key];if(!e||e.generation?.batchId!==job.id||!['queued','running','failed'].includes(e.generation.status))continue;
        if(['queued','running'].includes(item.status)){e.generation.status=item.status;continue;}
        if(e.generation.status==='failed'&&item.status==='failed')continue;
        applied=applyGeneration(e,context.patients[item.key],context.physicianStyle,item,job)||applied;
      }
      if(applied){changed();await serial;if(!document.activeElement?.matches('input,textarea,select')&&!focusDialog?.open)render();else deferredRender=true;}
      for(const el of document.querySelectorAll('.notes-job-strip'))el.innerHTML=jobHTML();bindModels();
    }catch(e){report('Background processing status unavailable: '+e.message,true);}finally{jobPolling=false;}
  }
  setInterval(()=>{void pollJobs();},1800);
  document.addEventListener('focusout',()=>setTimeout(()=>{if(deferredRender&&!document.activeElement?.matches('input,textarea,select')&&!focusDialog?.open)render();},0));
  async function openFocus(key){
    if(!ready)throw new Error('Open the local workspace before editing routine focus.');
    const p=patientFor(key);if(!p)throw new Error('Patient is not in the personal panel.');
    const original=context.patients[key]||{patient:startVisit(day,p,state().roster.units,state().ledger).patient,summaryMarkdown:''};
    let problems=clone(original.routineFocus?.problems||[]);const previous=document.activeElement;
    focusDialog?.remove();focusDialog=document.createElement('dialog');focusDialog.className='notes-focus-panel';document.body.append(focusDialog);
    const draw=()=>{
      focusDialog.innerHTML=`<div class="note-patient-heading"><div><h2>Routine focus</h2><p>${esc(patientName(p))}</p></div><button data-close-focus aria-label="Close focus editor">×</button></div><p class="hint">Choose what routine visits should address. The comprehensive history stays separate. Context is optional.</p><div data-focus-fields>${problems.map((f,i)=>`<section class="focus-problem ${f.retiredAt?'retired':''}" data-focus-index="${i}"><label>Problem name<input data-focus-name="${i}" value="${esc(f.name)}" ${f.retiredAt?'disabled':''}></label><label>Brief context / management focus<textarea rows="3" data-focus-context="${i}" ${f.retiredAt?'disabled':''}>${esc(f.context||'')}</textarea></label><div class="actions"><button data-move-focus="${i}" ${i===0?'disabled':''}>Move up</button><button data-retire-focus="${i}">${f.retiredAt?'Restore':'Remove from routine focus'}</button></div></section>`).join('')||'<p>No focus problems set yet.</p>'}</div><button data-add-focus>+ Add problem</button><p data-focus-error role="alert"></p><div class="actions"><button data-save-focus class="primary">Save focus locally</button><button data-close-focus>Cancel</button></div><details><summary>Patient history for reference</summary><pre class="notes-history">${esc(original.summaryMarkdown||'No history supplied.')}</pre></details>`;
      focusDialog.querySelectorAll('[data-focus-name]').forEach(el=>el.oninput=()=>problems[+el.dataset.focusName].name=el.value);
      focusDialog.querySelectorAll('[data-focus-context]').forEach(el=>el.oninput=()=>problems[+el.dataset.focusContext].context=el.value);
      focusDialog.querySelector('[data-add-focus]').onclick=()=>{problems.push({id:crypto.randomUUID(),name:'',context:''});draw();focusDialog.querySelectorAll('[data-focus-name]')[problems.length-1].focus();};
      focusDialog.querySelectorAll('[data-retire-focus]').forEach(b=>b.onclick=()=>{const f=problems[+b.dataset.retireFocus];f.retiredAt=f.retiredAt?null:new Date().toISOString();draw();});
      focusDialog.querySelectorAll('[data-move-focus]').forEach(b=>b.onclick=()=>{const i=+b.dataset.moveFocus;[problems[i-1],problems[i]]=[problems[i],problems[i-1]];draw();});
      focusDialog.querySelectorAll('[data-close-focus]').forEach(b=>b.onclick=()=>focusDialog.close());
      focusDialog.querySelector('[data-save-focus]').onclick=async()=>{try{
        const c=context.patients[key]||original;saveFocus(c,problems);context.patients[key]=c;const e=day.entries[key];if(e&&!isReviewed(e)){touch(e);if(e.assessment)e.needsRegeneration=true;}
        changed();await serial;focusDialog.close();report('Routine focus saved locally. Use Save to Drive to save the patient file.');
      }catch(e){focusDialog.querySelector('[data-focus-error]').textContent=e.message;}};
    };draw();focusDialog.onclose=()=>{previous?.focus();};focusDialog.showModal();
  }
  const styleSection=document.createElement('section');styleSection.className='card notes-settings';styleSection.innerHTML=`<h2>Physician note style</h2><p>Approved edits become examples for that patient’s future notes. Shared preferences guide wording and structure; they do not change today’s facts.</p><label>Shared preferences<textarea id="notes-style" rows="4"></textarea></label><button id="notes-style-save">Save preferences locally</button>`;$('settings').append(styleSection);
  $('notes-style').value=DEFAULT_STYLE;
  $('notes-style-save').onclick=safe(async()=>{if(!ready)throw new Error('Open the local workspace first.');context.physicianStyle=$('notes-style').value.trim()||DEFAULT_STYLE;changed();await serial;report('Style preferences saved locally. Use Save to Drive.');});
  async function pendingSets(){
    if(!ready)throw new Error('Open the local workspace first.');await serial;
    const sets=[];
    for(const cacheKey of await recoveryKeys('notes:'+dataset+':local:')){
      const recovery=await loadRecovery(cacheKey);if(!recovery?.day)continue;
      const visitDate=recovery.day.serviceDate,saved=await repository.load(dayPath(visitDate));
      const recovered=saved.data?reconcileResets(saved.data,recovery.day):recovery.day;
      for(const unitId of new Set(Object.values(recovered.entries).map(e=>e.patient.unitId))){
        const entries=Object.values(recovered.entries).filter(e=>e.patient.unitId===unitId&&!e.notSeen&&!isReviewed(e)&&!e.reviews?.length);
        if(entries.length)sets.push({cacheKey,recovery,day:recovered,saved,date:visitDate,unit:entries[0].patient.unit,keys:entries.map(e=>e.patient.key)});
      }
    }
    return sets;
  }
  const pendingButton=document.createElement('button');pendingButton.id='notes-pending-sets';pendingButton.textContent='Review pending note sets';config.append(pendingButton);
  pendingButton.onclick=safe(async()=>{
    const sets=await pendingSets(),dialog=document.createElement('dialog');dialog.className='notes-setup-dialog';
    dialog.innerHTML='<h2>Pending note sets</h2><p>Only unapproved notes without reviewed history can be cleared. Patient summaries, source documents and billing are preserved.</p>'+sets.map((set,i)=>'<p>'+esc(set.date)+' · '+esc(set.unit)+' · '+set.keys.length+' pending notes <button data-reset-set="'+i+'">Clear this pending set</button></p>').join('')+(!sets.length?'<p>No pending sets found in this browser.</p>':'')+'<p data-reset-status role="status"></p><button data-close-pending>Close</button>';
    document.body.append(dialog);dialog.querySelector('[data-close-pending]').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
    dialog.querySelectorAll('[data-reset-set]').forEach(b=>b.onclick=async()=>{try{
      const set=sets[+b.dataset.resetSet];if(!confirm('Clear '+set.keys.length+' pending notes for '+set.unit+' on '+set.date+'? Reviewed history, summaries and billing are preserved.'))return;
      const latest=await repository.load(dayPath(set.date));
      const saved=await api('/api/notes/reset-pending',{method:'POST',headers:{'If-Match':latest.etag},body:JSON.stringify({datasetId:dataset,date:set.date,keys:set.keys,resetId:crypto.randomUUID()})});
      const recovery=await loadRecovery(set.cacheKey);recovery.day=reconcileResets(saved.data,recovery.day);recovery.dayTag=saved.etag;recovery.pendingHandoff=null;await saveRecovery(set.cacheKey,recovery);
      if(date===set.date){day=reconcileResets(saved.data,day);dayTag=saved.etag;pendingHandoff=null;await persist();render();}
      b.disabled=true;b.textContent='Cleared';dialog.querySelector('[data-reset-status]').textContent='Pending set cleared. Recovery copies cannot reintroduce these notes.';
    }catch(e){dialog.querySelector('[data-reset-status]').textContent=e.message;}});dialog.showModal();
  });
  function legacyRoundsHTML(s){
    const patients=roundCandidates(s.people,s.ledger,day,unit,showAll).filter(p=>searchMatches(search,[...patientNameSearchValues(p),p.phn,p.ava]));if(!patients.some(p=>p.key===patientKey))patientKey=patients[0]?.key||null;
    const p=patients.find(p=>p.key===patientKey),e=p?day.entries[p.key]:null,c=p?context.patients[p.key]:null;
    return `<div class="notes-subtoolbar"><label><input id="notes-all" type="checkbox" ${showAll?'checked':''}> Show all my patients</label><span>${patients.length} patients · ${orderedEntries(day,unit).filter(x=>x.confirmed).length} visit inputs confirmed</span></div><div class="rounds-grid"><aside class="rounds-list">${patients.map(p=>`<div role="button" tabindex="0" data-notes-patient="${esc(p.key)}" aria-pressed="${p.key===patientKey}"><span class="rounds-room">${esc(p.room)}</span><span><strong>${identityHTML(p,{compact:true})}${hospitalFlag(p,date)}</strong><small>${esc(s.roster.units.find(u=>u.id===p.unit)?.name||p.unit)} · ${esc(contextStatus(context.patients[p.key]))} · ${isReviewed(day.entries[p.key]||{})?'Reviewed':day.entries[p.key]?.confirmed?'Input recorded':'Awaiting input'}</small></span></div>`).join('')||'<p>No patients due in this unit. Show all to record another visit.</p>'}</aside><div class="card rounds-detail">${!p?'<p>Select a patient.</p>':`<div class="note-patient-heading"><div><h2>${identityHTML(p)}${hospitalFlag(p,date)}</h2>${identityControls(p.key,"rounds")}<button type="button" class="upload-documents" data-upload-patient="${esc(p.key)}">Documents</button>${hospitalSummary(p,date)}<p>Room ${esc(p.room)} · PHN ${esc(p.phn)}</p></div><button id="notes-next">Next routine patient →</button></div>${e?.title||(!e&&isPostHospitalReview(s.ledger,p,date))?'<h3 class="post-hospital-title">'+esc(e?.title||'Post hospital review')+'</h3>':''}<label>Today’s brief notes<textarea id="notes-input" rows="5" placeholder="What nursing reported, what you observed, and what you decided…">${esc(e?.input||'')}</textarea></label>${reportsHTML(e||(isPostHospitalReview(s.ledger,p,date)?{reportMode:'custom'}:null))}<label class="check-line"><input id="notes-no-changes" type="checkbox" ${e?.noPlanChanges?'checked':''}> No changes to plan today</label><div class="actions"><button id="notes-confirm" class="primary">${e?.confirmed?'Visit input confirmed ✓':'Confirm visit input'}</button><button id="notes-output">Go to Output / Notes</button></div>${profileEditor(c)}${contextDetailsHTML(c)}<details><summary>Previous reviewed note</summary><pre class="notes-history">${esc(c?.lastReviewed?formatDate(c.lastReviewed.serviceDate)+'\n\n'+c.lastReviewed.text:'No previous reviewed note yet.')}</pre></details><section class="notes-sources"><h3>Source photos</h3><input id="notes-photo" type="file" accept="image/png,image/jpeg,image/webp" multiple><p class="hint">PNG, JPG or WebP · up to 2 MB each, six per visit. Include result dates in your input when unclear.</p><div>${(e?.attachments||[]).map(a=>`<div class="notes-source"><span>${esc(a.name)}</span><button data-source-view="${esc(a.id)}">View</button><button data-source-remove="${esc(a.id)}">Remove</button></div>`).join('')}</div></section>`}</div></div>`;
  }
  function entry(){const s=state(),p=s.people.find(p=>p.key===patientKey);if(!p)throw new Error('Select a patient first.');return startVisit(day,p,s.roster.units,s.ledger);}
  function bindLegacyRounds(){
    $('notes-all').onchange=e=>{showAll=e.target.checked;patientKey=null;render();};document.querySelectorAll('[data-notes-patient]').forEach(b=>{b.onclick=event=>{if(event.target.closest('button,a'))return;patientKey=b.dataset.notesPatient;render();};b.onkeydown=event=>{if(event.target===b&&['Enter',' '].includes(event.key)){event.preventDefault();b.click();}};});if(!patientKey)return;
    $('notes-input').oninput=e=>{editVisit(entry(),'input',e.target.value);changed();};
    document.querySelectorAll('[name="notes-report"]').forEach(r=>r.onchange=()=>{editVisit(entry(),'reportMode',r.value);$('notes-no-concerns').checked=r.value==='combined';changed();});
    $('notes-no-concerns').onchange=e=>{const mode=e.target.checked?'combined':'custom';editVisit(entry(),'reportMode',mode);document.querySelectorAll('[name="notes-report"]').forEach(r=>r.checked=r.value===mode);changed();};
    document.querySelectorAll('[data-notes-statement]').forEach(c=>c.onchange=()=>{const e=entry(),ids=new Set(e.quickStatements||[]);if(c.checked)ids.add(c.dataset.notesStatement);else ids.delete(c.dataset.notesStatement);editVisit(e,'quickStatements',[...ids]);changed();});
    $('notes-no-changes').onchange=e=>{editVisit(entry(),'noPlanChanges',e.target.checked);changed();};
    $('notes-confirm').onclick=safe(async()=>{const e=entry();e.confirmed=true;changed();await serial;$('notes-next').click();});
    $('notes-next').onclick=()=>{const s=state(),patients=roundCandidates(s.people,s.ledger,day,unit,showAll),index=patients.findIndex(p=>p.key===patientKey),hadSearch=Boolean(search);search='';patientKey=patients[(index+1)%patients.length]?.key;render();if(patients.length<2)report('Only one routine patient is in this list. Change the unit or choose Show all my patients to see more.');else if(hadSearch)report('Patient search cleared. Showing the next routine patient.');};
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
  async function getSource(id){if(sourceCache[id])return sourceCache[id];const value=(await repository.load(sourcePath(id))).data;if(!value||value.datasetId!==dataset||value.id!==id)throw new Error('Source image unavailable.');sourceCache[id]={...value,uploaded:true};return sourceCache[id];}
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
      if(ai.planEnabled){models=(await api('/api/ai/models')).models;const preferred=localStorage.getItem('trim-notes:unit-model')||DEFAULT_MODEL;if(!models.some(m=>m.id===model))model=models.some(m=>m.id===preferred)?preferred:preferred===DEFAULT_MODEL&&models.some(m=>m.id==='gpt-5.6')?'gpt-5.6':preferred;$('notes-model').innerHTML=models.map(m=>`<option value="${esc(m.id)}" ${m.id===model?'selected':''}>${esc(m.name)}</option>`).join('');const consentKey='trim-notes:plan-confirmed:'+ai.email;$('notes-plan-confirmation').hidden=localStorage.getItem(consentKey)==='yes';$('notes-plan-dismiss').onclick=()=>{localStorage.setItem(consentKey,'yes');$('notes-plan-confirmation').hidden=true;};aiConnection=models.length?'connected':'unavailable';if(!models.length)aiConnectionError='ChatGPT is signed in, but no available models were returned.';
      }else{models=[];model=localStorage.getItem('trim-notes:unit-model')||DEFAULT_MODEL;$('notes-model').innerHTML='<option value="">Connect ChatGPT first</option>';$('notes-plan-confirmation').hidden=true;aiConnection=ai.pending?'pending':ai.connected?'unavailable':'disconnected';aiConnectionError=ai.error||'';}
      paintAIConnection();
    }catch(e){aiConnection='unavailable';aiConnectionError=e.message;ai.planEnabled=false;paintAIConnection();throw e;}finally{aiRefresh=null;}})();return aiRefresh;
  }
  $('notes-model').onchange=e=>{model=e.target.value;localStorage.setItem('trim-notes:unit-model',model);paintModelControls();};
  testAI.onclick=safe(async()=>{if(!model||!ai.planEnabled)throw new Error('Connect ChatGPT and choose a model first.');testAI.disabled=true;$('notes-ai-status').textContent='Testing with a synthetic sample…';try{const result=await api('/api/ai/generate',{method:'POST',body:JSON.stringify({model,effort,context:{serviceDate:'2026-10-12',summary:'Synthetic test patient only. No diagnoses or medications supplied.',previousReviewedNote:'',today:{report:'Synthetic sample: no new concerns from nursing.',input:'This is a connectivity test with no real patient information.',noPlanChanges:true}}})});if(!result.assessment)throw new Error('No sample returned.');$('notes-ai-status').textContent='Sample generated successfully · Using ChatGPT plan.';}finally{testAI.disabled=false;}});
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
  return {save,ensureRoster,refreshImported,openFocus,status:()=>({dirty,busy:busy||loading||pending>0,error:localError,ready,mode:repository?.mode}),connected:()=>connect().catch(e=>{ready=false;render();report(e.message,true);$('notes-folder-status').textContent=e.message;}),selectDate,render,hasChanges:()=>dirty||pending||busy||loading,beforeLock:async()=>{if(busy||loading)throw new Error('Wait for the current Notes operation before locking.');await serial;}};
}
