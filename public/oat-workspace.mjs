import {searchMatches} from './workos-ui.mjs';
import {patientNameSearchValues,patientName} from './patient-names.mjs?v=20261130-names2';
import {clinicRosterUI} from './clinic-roster.mjs?v=20261212-reminders1';
import {bindRosterTips} from './roster-phone.mjs?v=20261130-names2';
import {oatPhoneControls,moreIcon,oatName} from './oat-row-controls.mjs?v=20261212-reminders1';
import {bindIdentity,nameHTML,phnHTML} from './patient-identity.mjs?v=20261212-reminders1';
import {avaChartUrl} from './patient-links.mjs';
import {appointmentsForDate,upcomingFriday,pacificDate} from './oat-schedule.mjs?v=20261117-purple1';
import {dateCalendar} from './maid-date-calendar.mjs?v=20261113-combined1';
import {formatDate} from './dates.mjs?v=20261119-export1';
export function oatWorkspaceUI({host,clinic='oat-fh',title='OAT FH',onReload,onLink,onFinish,onSave=onFinish,onChange=()=>{}}){
  const calendarId=clinic==='oat-fh'?'oat-calendar':'oat-purple-calendar';
  host.classList.add('clinic-workspace','oat-workspace');
  const tabs=[
    ['schedule','Schedule','<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-14 4h3m3 0h3"/>'],
    ['patients','Active patients','<circle cx="10" cy="8" r="3.5"/><path d="M3 21v-2a7 7 0 0 1 12-5m1 3 2 2 4-5"/>'],
    ['history','Patient history','<path d="M3 11a9 9 0 1 1 2 7M3 5v6h6m3-5v6l4 2"/>']
  ].map(([key,label,icon])=>'<button type="button" data-oat-view="'+key+'" title="'+label+'" aria-label="'+label+'" aria-pressed="'+(key==='schedule')+'"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+icon+'</svg>'+(key==='schedule'?'':'<span class="oat-view-count" aria-hidden="true"></span>')+'</button>').join('');
  const filterDay=clinic==='oat-fh';
  const filters=filterDay?'<div class="clinic-filters oat-progress" role="group" aria-label="Appointment status"><button data-progress="all" aria-pressed="true">All</button><button data-progress="pending" aria-pressed="false">Pending</button><button data-progress="done" aria-pressed="false">Done</button></div>':'';
  let progress='all';
  const tableMarkup=caption=>'<table class="clinic-table"><caption class="sr-only">'+caption+'</caption><thead><tr><th scope="col">Time</th><th scope="col">Finished</th><th scope="col">Patient</th><th scope="col">PHN</th><th scope="col">Phone</th><th scope="col" class="oat-day-actions"><span class="sr-only">Actions</span></th></tr></thead><tbody></tbody></table>';
  host.innerHTML='<nav class="clinic-filters oat-views" aria-label="'+title+' views">'+tabs+'</nav><section data-oat-schedule><div class="clinic-heading"><div><h1>'+title+'</h1>'+(clinic==='oat-fh'?'<p>RAAC clinic</p>':'')+'</div></div><div class="oat-day-controls"><input type="hidden" data-clinic-date><button data-calendar popovertarget="'+calendarId+'" aria-label="Choose clinic date"></button><button data-upcoming>Upcoming Friday</button><button data-reload>Reload '+title+'</button></div><div id="'+calendarId+'" class="oat-calendar" popover><section class="planning-calendar" aria-label="Clinic date calendar"><div class="planning-calendar-nav"><button type="button" data-month="-1" aria-label="Previous month">‹</button><h3 aria-live="polite"></h3><button type="button" data-month="1" aria-label="Next month">›</button></div><div class="planning-weekdays" aria-hidden="true"><span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span></div><div class="planning-days"></div><button type="button" data-today>Current month</button><p class="planning-selected" aria-live="polite"></p></section></div><div class="oat-day-heading"><h2></h2><span class="oat-appointment-count"></span></div><div class="oat-search"><label>Find a patient<input type="search" placeholder="Search this day · name, PHN or notes" aria-label="Search clinic day"></label>'+filters+'</div><p class="oat-schedule-status" role="status" aria-live="polite"></p><p class="oat-save-status" role="status" aria-live="polite"></p><div class="clinic-table-wrap oat-schedule-table">'+tableMarkup(filterDay?'Appointments':'Remaining appointments')+'</div><div class="clinic-empty oat-schedule-empty"><h2></h2><p></p></div><details class="oat-completed"><summary>Show Completed</summary><div class="clinic-table-wrap">'+tableMarkup('Completed appointments')+'</div><p data-completed-empty>No completed appointments.</p></details></section><section data-oat-patients hidden></section>';
  const schedule=host.querySelector('[data-oat-schedule]'),panel=host.querySelector('[data-oat-patients]');
  const savePatient=onSave && (async action=>{
    feedback.textContent='';
    const saved=await onSave(action);
    roster=structuredClone(saved.roster);
    if(action.type==='patient-phone')feedback.textContent=saved.local?'Phone saved to laptop folder · cloud sync unverified.':'Phone saved.';
    if(action.type==='patient-details'||action.type==='patient-reminder'){
      const field=action.type==='patient-details'?'Patient details':'Reminder';
      feedback.textContent=field+(saved.local?' saved to laptop folder · cloud sync unverified.':' saved.');
    }
    render();
    return saved;
  });
  const saveStatus=savePatient && (async action=>{
    try{return await savePatient(action);}
    catch(error){loadState='error';message=error.message+' Reload '+title+' to check the saved status.';render();throw error;}
  });
  const rosterUI=clinicRosterUI({host:panel,kind:clinic,title,onReload,onChange,dialogHost:host,onPhone:savePatient,onPatient:savePatient,onStatus:saveStatus,onPatientView:value=>selectView(value==='history'?'history':'patients')});
  const hideScheduleTip=bindRosterTips(schedule);
  bindIdentity(schedule);
  let roster=null,loadState='idle',message='',busy=false,query='';
  const date=host.querySelector('[data-clinic-date]'),rows=host.querySelector('.oat-schedule-table tbody'),table=host.querySelector('.oat-schedule-table'),empty=host.querySelector('.oat-schedule-empty'),status=host.querySelector('.oat-schedule-status'),feedback=host.querySelector('.oat-save-status'),completed=host.querySelector('.oat-completed'),doneRows=completed.querySelector('tbody'),popover=host.querySelector('.oat-calendar');
  const progressButtons=host.querySelectorAll('[data-progress]');
  for(const button of progressButtons)button.onclick=()=>{
    progress=button.dataset.progress;
    render();
  };
  const defaultDate=clinic==='oat-fh'?upcomingFriday:pacificDate;
  host.querySelector('[data-upcoming]').textContent=clinic==='oat-fh'?'Upcoming Friday':'Today';
  date.value=defaultDate();
  const link=document.createElement('button');
  link.type='button';link.textContent='Link '+title+' roster to TRIM';link.hidden=true;
  host.querySelector('.oat-views').after(link);
  link.onclick=async()=>{
    link.disabled=true;
    try{await onLink();}catch(error){loadState='error';message=error.message;rosterUI.error(message);render();}
    finally{link.disabled=false;}
  };
  const calendar=dateCalendar(popover,date,{onSelect:()=>{popover.hidePopover();progress='all';feedback.textContent='';render();host.querySelector('[data-calendar]').focus();}});
  popover.addEventListener('beforetoggle',e=>{if(e.newState==='open')calendar.reset();});
  function rowFor(slot){
    const row=document.createElement('tr');row.dataset.appointment=slot.id;
    const cell=()=>{const td=document.createElement('td');row.append(td);return td;};
    const time=cell(),finish=cell(),name=cell(),phn=cell(),phone=cell(),actions=cell();finish.className="oat-finished";phn.className="oat-phn";phone.className='oat-schedule-phone';actions.className='oat-day-actions';
    const [hour,minute]=slot.time.split(':').map(Number);time.textContent=(hour%12||12)+':'+String(minute).padStart(2,'0')+' '+(hour<12?'a.m.':'p.m.');time.className='oat-time';
    const url=slot.patient&&avaChartUrl(slot.patient),label=slot.patient?patientName(slot.patient):slot.sourceName?patientName(slot.sourceName):slot.label;
    if(slot.patient)oatName(name,slot.patient,rosterUI.editFlag,!onSave||loadState!=='ready'||busy);
    else if(slot.sourceName)name.innerHTML=nameHTML({name:slot.sourceName});
    else name.textContent=label;
    if(slot.sourceName&&!slot.patient){const hint=document.createElement('small');hint.textContent='Patient match needed';name.append(hint);}
    if(slot.patient&&!url){const hint=document.createElement('small');hint.textContent='Ava number pending';name.append(hint);}
    if(slot.patientId||slot.sourceName)phn.innerHTML=phnHTML({name:label,phn:slot.sourcePhn||slot.patient?.phn},{empty:'Not recorded',className:'clinic-phn-copy'});
    if(slot.patient){
      phone.append(oatPhoneControls(slot.patient));
      const more=document.createElement('button');more.type='button';more.className='clinic-phone-edit';more.innerHTML=moreIcon;more.title='Patient actions';more.setAttribute('aria-label','Actions for '+patientName(slot.patient));more.disabled=!onSave||loadState!=='ready'||busy;
      more.onclick=()=>rosterUI.patientMenu(slot.patient.id,more,{status:false});actions.append(more);
    }
    if(slot.patientId||slot.sourceName){
      if(filterDay)row.dataset.progressState=slot.finished?'done':'pending';
      const check=document.createElement('input');check.type='checkbox';check.checked=slot.finished===true;check.disabled=busy||loadState!=='ready'||!onSave;check.setAttribute('aria-label','Finished appointment for '+label);finish.append(check);
      if(filterDay){
        const label=document.createElement('span');
        label.textContent=slot.finished?'Done':'Pending';
        finish.append(label);
      }
      check.onchange=async()=>{
        const action={date:date.value,appointmentId:slot.id,finished:check.checked,expected:{patientId:slot.patientId,sourceName:slot.sourceName,time:slot.time,finished:slot.finished===true}};
        busy=true;feedback.textContent='Saving…';onChange();
        try{
          // Begin within the checkbox gesture so expired Google access can renew.
          const saving=onSave(action);schedule.querySelectorAll('[data-reload],[data-upcoming],[data-calendar],input[type=checkbox],.clinic-phone-edit,.name-flag').forEach(el=>el.disabled=true);const saved=await saving;
          roster=structuredClone(saved.roster);rosterUI.setPatients(roster.patients);feedback.textContent=saved.local?'Saved to laptop folder · cloud sync unverified.':'Saved.';
        }catch(error){loadState='error';message=error.message+' Reload '+title+' to check the saved status.';feedback.textContent='Finished status was not confirmed.';}
        finally{busy=false;render();onChange();}
      };
    }
    return row;
  }
  function render(){
    hideScheduleTip();
    for(const key of ['patients','history']){
      const button=host.querySelector('[data-oat-view="'+key+'"]'),total=roster?.patients.filter(p=>p.status===(key==='patients'?'active':'history')).length;
      button.querySelector('.oat-view-count').textContent=total??'—';button.title=(key==='patients'?'Active patients':'Patient history')+(total===undefined?'':' · '+total);
    }
    host.querySelector('[data-calendar]').textContent='📅 '+formatDate(date.value);
    host.querySelector('.oat-day-heading h2').textContent=formatDate(date.value);
    const slots=roster?appointmentsForDate(roster,date.value):null;
    const matches=slot=>searchMatches(query,[...patientNameSearchValues(slot.patient),slot.patient?.phn,slot.sourcePhn,slot.sourceName,slot.note,slot.time,slot.patient?.reminder?.text]);
    const matching=(slots||[]).filter(matches);
    const bookings=matching.filter(slot=>slot.patientId||slot.sourceName);
    const done=bookings.filter(slot=>slot.finished);
    const pending=bookings.filter(slot=>!slot.finished);
    const groups={all:matching,pending,done};
    for(const button of progressButtons){
      const key=button.dataset.progress;
      button.setAttribute('aria-pressed',String(key===progress));
      const count=key==='all'?bookings.length:groups[key].length;
      button.textContent=key[0].toUpperCase()+key.slice(1)+' ('+count+')';
      button.disabled=busy||!slots;
    }
    const visible=filterDay?groups[progress]:matching.filter(slot=>!slot.finished);
    rows.replaceChildren(...visible.map(rowFor));
    table.hidden=!visible.length;
    empty.hidden=Boolean(visible.length);
    completed.hidden=filterDay||!slots;
    if(!filterDay){
      doneRows.replaceChildren(...done.map(rowFor));
      completed.querySelector('.clinic-table-wrap').hidden=!done.length;
      completed.querySelector('[data-completed-empty]').hidden=!!done.length;
      completed.querySelector('[data-completed-empty]').textContent=query?'No completed appointments match your search.':'No completed appointments.';
    }
    const count=slots?.filter(s=>s.patientId||s.sourceName).length||0;host.querySelector('.oat-appointment-count').textContent=slots?count+' appointment'+(count===1?'':'s'):'';
    status.textContent=loadState==='loading'?'Loading clinic schedule…':loadState==='error'?message+(roster?' Showing the last loaded schedule.':''):'';status.hidden=!status.textContent;
    for(const selector of ['[data-reload]','[data-calendar]','[data-upcoming]'])host.querySelector(selector).disabled=busy||loadState==='loading';
    empty.querySelector('h2').textContent=loadState==='loading'&&!roster?'Loading clinic schedule…':loadState==='error'?'Schedule needs attention':!roster?'Connect your workspace':query?'No matches':slots?.length?'No appointments remaining':slots?'No appointments':'No schedule saved';
    empty.querySelector('p').textContent=loadState==='error'?message:!roster?'Connect TRIM to load your clinic schedule.':query?'Try another name, PHN or note.':slots?.length?'Open Show Completed to review finished appointments.':'Your appointments will appear here once this clinic schedule is added.';
    if(filterDay&&slots?.length&&!visible.length&&loadState==='ready'){
      empty.querySelector('h2').textContent=progress==='all'?'No matches':progress==='done'?'No completed appointments':'No pending appointments';
      empty.querySelector('p').textContent=query?'Try another name, PHN or note.':'Choose All to see the full schedule.';
    }
  }
  function selectView(value){
    if(busy||rosterUI.state().busy)return;
    const showSchedule=value==='schedule';schedule.hidden=!showSchedule;panel.hidden=showSchedule;if(!showSchedule)rosterUI.selectPatientView(value==='history'?'history':'active');host.querySelectorAll('[data-oat-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.oatView===value)));
  }
  host.querySelectorAll('[data-oat-view]').forEach(button=>button.onclick=()=>selectView(button.dataset.oatView));
  host.querySelector('[type=search]').oninput=e=>{query=e.target.value.trim().toLocaleLowerCase();render();};
  host.querySelector('[data-upcoming]').onclick=()=>{date.value=defaultDate();progress='all';feedback.textContent='';render();};host.querySelector('[data-reload]').onclick=()=>void onReload();render();
  return {
    state:()=>({...rosterUI.state(),busy:busy||rosterUI.state().busy}),
    setRoster(data){if(busy)return;link.hidden=true;feedback.textContent='';roster=structuredClone(data);loadState='ready';message='';rosterUI.setPatients(data.patients);render();},
    loading({preserve=true}={}){if(busy)return;if(!preserve)roster=null;loadState='loading';message='';rosterUI.loading({preserve});render();},
    error(text,{link:showLink=false}={}){link.hidden=!showLink;loadState='error';message=text;rosterUI.error(text);render();}
  };
}
