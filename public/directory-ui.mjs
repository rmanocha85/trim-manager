import {buildDirectory,searchDirectory,sourceTitles} from './patient-directory.mjs?v=20261217-directory1';
import {tmgFileId,readTmg,saveTmg,addTmgPatient} from './tmg-data.mjs?v=20261217-directory1';
import {escapeHTML as esc} from './core.mjs?v=20261217-adp1';
import {nameHTML,phnHTML,bindIdentity} from './patient-identity.mjs?v=20261217-adp1';
import {enhanceSearch,savedFieldMessage} from './workos-ui.mjs?v=20261217-directory1';
import {bindRosterTips} from './roster-phone.mjs?v=20261130-names2';

const pageSize=25;
const $=id=>document.getElementById(id);
const account=adapter=>String(adapter?.accountEmail||'').toLowerCase();
const icon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15.5 15.5 6 6"/></svg>';

function resultRow(e,index) {
  const identity={...e.person,ava:e.issue?'':e.ava,phn:e.phn};
  const badges = e.labels.map(label=>'<span class="dir-tag">'+esc(label)+'</span>').join('');
  const notices = [e.issue,...e.reviews].filter(Boolean).map(s=>'<span class="dir-warning">'+esc(s)+'</span>').join('');
  return '<tr id="dir-row-'+index+'" aria-selected="false"><td>'+nameHTML(identity,'',{flags:false})+
    (notices?'<div class="dir-notices">'+notices+'</div>':'')+'</td><td>'+esc(e.dob||'—')+'</td><td>'+
    phnHTML(identity)+'</td><td>'+esc(e.ava||'—')+'</td><td><div class="dir-tags">'+badges+'</div></td></tr>';
}

function searchPanel(root,global,read) {
  const id=global?'all':'tmg';
  root.innerHTML=`<div class="dir-tools">
    <input type="search" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="${global?'Find a patient across all rosters':'Search TMG'}" aria-controls="${id}-results" placeholder="Name, PHN or Ava number">
    ${global?'':`<div class="dir-filters" role="group" aria-label="TMG view">
       <button data-scope="active" aria-pressed="true">Active</button>
       <button data-scope="history" aria-pressed="false">History</button>
       <button data-scope="review" aria-pressed="false">Review</button></div>`}
    </div>
    <div class="dir-partial" role="status" hidden></div>
    <div class="dir-summary"><span role="status" aria-live="polite"></span><button data-browse class="text-button" hidden>Browse all</button></div>
    <div class="dir-scroll"><table id="${id}-results" aria-label="Patient results" hidden>
      <thead><tr><th>Patient</th><th>Date of birth</th><th>PHN</th><th>Ava ID</th><th>Roster</th></tr></thead>
      <tbody></tbody></table>
      <div class="dir-empty" hidden>${icon}<strong></strong><span></span></div></div>
    <div class="dir-pages" hidden><button data-prev>Previous</button><span></span><button data-next>Next</button></div>`;
  const find=s=>root.querySelector(s), input=find('input'), table=find('table'), body=find('tbody');
  const empty=find('.dir-empty'), partial=find('.dir-partial'), summary=find('.dir-summary span');
  const browse=find('[data-browse]'), pages=find('.dir-pages'), scroll=find('.dir-scroll');
  let scope=global?'all':'active', browsing=false, offset=0, selected=-1, visible=[];
  bindIdentity(root);bindRosterTips(root);enhanceSearch(root);
  function highlight(index) {
    selected=index;
    for(const [i,row] of Array.from(body.rows).entries()) row.setAttribute('aria-selected',String(i===index));
    const row=body.rows[index];
    if(row) {
      input.setAttribute('aria-activedescendant',row.id);
      row.scrollIntoView({block:'nearest'});
    } else input.removeAttribute('aria-activedescendant');
  }
  function render() {
    const {entries,missing}=read(), query=input.value.trim(), canBrowse=!global&&!missing.includes('tmg');
    const unavailable=!global&&!canBrowse;
    partial.hidden=!global||!missing.length;
    partial.textContent=partial.hidden?'':'Search is incomplete. Waiting for access or data from '+missing.map(k=>sourceTitles[k]).join(', ')+'.'+
      (missing.includes('tmg')?' Open TMG to check the connection.':'');
    const results=unavailable?[]:searchDirectory(entries,query,{scope,browse:browsing});
    if(offset>=results.length)offset=0;
    visible=results.slice(offset,offset+pageSize);
    table.hidden=!visible.length; empty.hidden=!!visible.length||unavailable;
    body.innerHTML=visible.map((e,i)=>resultRow(e,id+'-'+i)).join('');
    highlight(-1);scroll.scrollTop=0;
    const waiting=!query&&!browsing;
    browse.hidden=!canBrowse||!waiting;
    summary.textContent=unavailable?'':waiting?(global?'All connected rosters · includes history':'') :
      results.length.toLocaleString()+(results.length===1?' match':' matches')+(results.length>pageSize?' · '+(offset+1)+'–'+(offset+visible.length):'');
    if(!empty.hidden){
      empty.querySelector('strong').textContent=waiting?(global?'Search all rosters':'Find a TMG patient'):
        (missing.length&&global?'No matches in loaded rosters':'No matches');
      empty.querySelector('span').textContent=waiting?'Type part of a name in either order, a PHN or an Ava number.':
        query?'Check the spelling or try a different identifier.':'No patients in this view.';
    }
    pages.hidden=results.length<=pageSize;
    find('[data-prev]').disabled=!offset;
    find('[data-next]').disabled=offset+pageSize>=results.length;
    pages.querySelector('span').textContent='Page '+(offset/pageSize+1)+' of '+Math.ceil(results.length/pageSize);
  }
  const focus=()=>{input.focus({preventScroll:true});input.select();};
  input.oninput=()=>{offset=0;browsing=scope!=='active'&&!global;render();};
  browse.onclick=()=>{browsing=true;offset=0;render();focus();};
  for(const btn of root.querySelectorAll('[data-scope]'))btn.onclick=()=>{
    scope=btn.dataset.scope;browsing=scope!=='active';offset=0;input.value='';
    for(const other of root.querySelectorAll('[data-scope]'))other.setAttribute('aria-pressed',String(other===btn));
    render();focus();
  };
  find('[data-prev]').onclick=()=>{offset-=pageSize;render();focus();};
  find('[data-next]').onclick=()=>{offset+=pageSize;render();focus();};
  input.onkeydown=event=>{
    if(event.isComposing||!visible.length)return;
    if(event.key==='ArrowDown'||event.key==='ArrowUp'){
      event.preventDefault();
      const delta=event.key==='ArrowDown'?1:-1;
      highlight(selected<0?(delta>0?0:visible.length-1):(selected+delta+visible.length)%visible.length);
    }
    if(event.key==='Enter'){
      event.preventDefault();
      // Require an explicit choice whenever there is more than one hit.
      if(selected<0 && (visible.length>1||!pages.hidden)){highlight(0);return;}
      const link=body.rows[Math.max(0,selected)]?.querySelector('a.ava-chart-link');
      if(link)link.click();
      else summary.textContent='Verify this record in Ava before opening a chart.';
    }
  };
  return {render,focus,clear(){input.value='';offset=0;visible=[];body.replaceChildren();highlight(-1);}};
}

export function directoryUI({connection,sources,onChange,link}) {
  const host=$('tmg-workspace'), trigger=$('find-patient');
  const modal=document.createElement('dialog'), add=document.createElement('dialog');
  modal.id='patient-finder';modal.setAttribute('aria-labelledby','finder-heading');
  add.id='tmg-add';add.setAttribute('aria-labelledby','tmg-add-title');
  document.body.append(modal,add);
  modal.innerHTML=`<div class="dir-heading"><h2 id="finder-heading">Find patient</h2><button type="button" data-close-search>Close <kbd>Esc</kbd></button></div>
    <div class="dir-panel"></div><div class="dir-keys"><span><kbd>↑</kbd> <kbd>↓</kbd> Select</span><span><kbd>Enter</kbd> Open in Ava</span></div>`;
  host.innerHTML=`<div class="dir-heading"><div><h1>TMG</h1><span class="dir-meta"></span></div>
    <div class="dir-actions"><button data-reload>Reload roster</button><button class="primary" data-add>+ Add patient</button></div></div>
    <div class="dir-status" role="status"><span></span> <button data-link hidden>Connect TMG roster</button></div>
    <div class="dir-panel"></div>`;
  add.innerHTML=`<form class="dialog-body" autocomplete="off">
    <h2 id="tmg-add-title">Add to TMG</h2>
    <label>Full name<input name="name" required maxlength="160" placeholder="Last, First"></label>
    <label>Date of birth<input name="dob" type="date" data-native-date required></label>
    <label>PHN<input name="phn" inputmode="numeric" required maxlength="15"></label>
    <label>Ava number<input name="ava" inputmode="numeric" required pattern="[0-9]{6,10}"></label>
    <div role="alert"></div><div class="dir-actions"><button type="button">Cancel</button><button class="primary" type="submit">Save</button></div></form>`;
  const note=host.querySelector('.dir-status span'), meta=host.querySelector('.dir-meta');
  const reload=host.querySelector('[data-reload]'), connect=host.querySelector('[data-link]'), plus=host.querySelector('[data-add]');
  const form=add.querySelector('form'), error=add.querySelector('[role=alert]');
  let current,loading,saving=false,cache,queued=false;
  const matches=c=>c&&c.adapter===connection()&&c.account===account(c.adapter);
  const active=()=>matches(current)?current.snapshot:null;
  function read(){
    if(!cache) cache=buildDirectory({...sources(),tmg:active()?.roster});
    return cache;
  }
  const panel=searchPanel(host.querySelector('.dir-panel'),false,read);
  const finder=searchPanel(modal.querySelector('.dir-panel'),true,read);
  function update(){
    const data=active()?.roster;
    const count=data?.patients.filter(p=>p.status==='active').length;
    meta.textContent=data?count.toLocaleString()+' active · Last export '+data.panel.asOf:'';
    plus.disabled=!data||!!loading||saving;
    reload.disabled=!!loading||saving;
    if(!host.hidden){
      panel.render();
      const total=read().entries.filter(e=>e.tmg&&(e.issue||e.reviews.length)).length;
      host.querySelector('[data-scope="review"]').textContent=total?'Review ('+total+')':'Review';
    }
    if(modal.open)finder.render();
  }
  // Re-index only on a changed snapshot. Never download on a keystroke.
  let latest;
  function sourcesChanged(){
    if(queued || (host.hidden&&!modal.open))return;
    queued=true;
    queueMicrotask(()=>{
      queued=false;
      const next={...sources(),tmg:active()?.roster};
      if(latest && Object.keys(sourceTitles).every(k=>latest[k]===next[k]))return;
      latest=next;cache=null;update();
    });
  }
  async function refresh(){
    const adapter=connection();
    if(!adapter || add.open || saving)return;
    if(matches(loading))return loading.promise;
    const request={adapter,account:account(adapter)};
    loading=request;current=null;cache=null;connect.hidden=true;note.textContent='Loading TMG…';update();
    request.promise=(async()=>{
      let timer;
      try {
        const snapshot=await Promise.race([readTmg(adapter),new Promise((_,reject)=>{
          timer=setTimeout(()=>reject(Error('Reload TMG to try again.')),30000);
        })]);
        if(loading!==request||!matches(request))return;
        current={...request,snapshot};note.textContent='';
      } catch(e) {
        if(loading!==request||!matches(request))return;
        connect.hidden=!(adapter.hostedAccess&&[403,404].includes(e.status));
        note.textContent=connect.hidden?'TMG unavailable. Check your connection and reload the roster.':'Link the private tmg-roster.json file to Work OS once.';
      } finally {
        clearTimeout(timer);
        if(loading===request){loading=null;cache=null;update();}
      }
    })();
    return request.promise;
  }
  reload.onclick=async()=>{
    try{await connection()?.ensureConnected?.();await refresh();}
    catch{note.textContent='Reconnect patient records and reload TMG.';}
  };
  connect.onclick=async()=>{
    connect.disabled=true;
    try{await link(tmgFileId,refresh);}
    catch{note.textContent='Could not connect TMG. Choose the same Google account and tmg-roster.json.';}
    finally{connect.disabled=false;}
  };
  let editing;
  plus.onclick=()=>{
    if(!active())return;
    editing=current;form.reset();error.textContent='';add.showModal();onChange();
  };
  add.oncancel=e=>{if(saving)e.preventDefault();};
  form.querySelector('[type=button]').onclick=()=>add.close();
  add.onclose=()=>{editing=null;form.reset();onChange();};
  form.onsubmit=async event=>{
    event.preventDefault();
    if(saving||!editing)return;
    if(editing!==current||!active()){error.textContent='Close and reload TMG before saving.';return;}
    const input=Object.fromEntries(new FormData(form));
    try{
      const next=addTmgPatient(active().roster,input);
      const candidate=buildDirectory({...sources(),tmg:next}).entries.find(e=>e.tmg&&e.ava===next.patients.at(-1).ava);
      if(!candidate||candidate.issue)throw Error('Check the entered details against other rosters before adding this patient.');
    }catch(e){error.textContent=e.message;return;}
    saving=true;error.textContent='Saving…';
    for(const el of form.elements)el.disabled=true;
    const target=editing;
    try{
      await target.adapter.ensureConnected?.();
      if(!matches(target))throw Error('Changed connection.');
      const saved=await saveTmg(target.adapter,target.snapshot,input);
      if(!matches(target))throw Error('Changed connection.');
      current={...target,snapshot:saved};cache=null;
      note.textContent=savedFieldMessage('Patient',target.adapter.mode==='local');
      add.close();panel.clear();host.querySelector('[data-scope="active"]').click();
    }catch{
      current=null;cache=null;
      note.textContent='Reload TMG to verify the latest roster.';
      error.textContent='Save could not be verified. Close and reload TMG before retrying.';
    }finally{
      saving=false;for(const el of form.elements)el.disabled=false;
      update();onChange();
    }
  };
  function open(){
    if($('workspace').hidden||!connection()||trigger.closest('[inert]'))return;
    if(modal.open){finder.focus();return;}
    cache=null;finder.clear();modal.showModal();finder.render();finder.focus();
  }
  trigger.onclick=open;
  document.addEventListener('keydown',e=>{
    if(modal.open&&e.key==='Escape'&&!e.isComposing){
      e.preventDefault();e.stopPropagation();modal.close();return;
    }
    if(!(e.ctrlKey||e.metaKey)||e.shiftKey||e.altKey||e.key.toLowerCase()!=='k'||$('workspace').hidden)return;
    e.preventDefault();e.stopPropagation();if(!e.repeat)open();
  },true);
  modal.querySelector('[data-close-search]').onclick=()=>modal.close();
  modal.addEventListener('click',e=>{if(e.target.closest('a.ava-chart-link'))modal.close();});
  modal.onclose=()=>{finder.clear();cache=null;latest=null;};
  return {refresh,sourcesChanged,activate(){
    cache=null;
    if(!connection()||$('workspace').hidden)return;
    update();if(!document.querySelector('dialog[open]'))panel.focus();
  },state:()=>({dirty:false,busy:saving||add.open})};
}
