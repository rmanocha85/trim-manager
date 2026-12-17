// Shared presentation only. Record owners remain responsible for guarded writes.
export const fieldCapabilities=Object.freeze({trim:['familyContacts','ava'],billing:['familyContacts','ava'],notes:['familyContacts','ava'],maid:['contacts','ava'],facility:['contacts','ava'],'oat-fh':['phone','ava'],'oat-purple':['phone','ava']});
export const normalizeSearch=value=>String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase();
export function searchMatches(query,values){
 const words=normalizeSearch(query).trim().split(/[\s,]+/).filter(Boolean),text=values.map(normalizeSearch).join(' ');
 const digits=String(query).replace(/\D/g,'');
 return words.every(word=>text.includes(word))||(/^[\d\s()+.-]+$/.test(query)&&digits.length>0&&values.some(v=>String(v??'').replace(/\D/g,'').includes(digits)));
}
// Call from the opener's click handler. Native toggle handles light dismissal,
// repeated clicks, keyboard activation and the expanded accessibility state.
export function prepareMenuToggle(menu,button,{focusFirst=false}={}){
 if(menu.matches(':popover-open')&&menu._workosOpener!==button)menu.hidePopover();
 button.popoverTargetElement=menu;
 button.popoverTargetAction='toggle';
 requestAnimationFrame(()=>{
  if(!menu.isConnected||!menu.matches(':popover-open'))return;
  positionMenu(menu,button);
  if(focusFirst)menu.querySelector('button:not(:disabled),a[href]')?.focus();
 });
}
export function positionMenu(menu,button){
 const box=button.getBoundingClientRect();
 menu.style.maxHeight='calc(100dvh - 16px)';menu.style.overflowY='auto';
 menu.style.left=Math.max(8,Math.min(box.right-menu.offsetWidth,innerWidth-menu.offsetWidth-8))+'px';
 menu.style.top=Math.max(8,Math.min(box.bottom+4,innerHeight-menu.offsetHeight-8))+'px';
 menu._workosOpener=button;
 if(!menu._workosBound){
  menu._workosBound=true;
  menu.addEventListener('keydown',event=>{
   const items=[...menu.querySelectorAll('button:not(:disabled),a[href]')];
   if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){
    event.preventDefault();const current=items.indexOf(event.target),delta=event.key==='ArrowUp'?-1:1;
    items[event.key==='Home'?0:event.key==='End'?items.length-1:(current+delta+items.length)%items.length]?.focus();
   }
   if(event.key==='Escape'){event.preventDefault();menu.hidePopover();menu._workosOpener?.focus();}
  });
 }
}
export function enhanceSearch(root){
 for(const input of root.querySelectorAll('input[type="search"],input[data-notes-search]')){
  input.classList.add('workos-search');
  if(!input.getAttribute('aria-label'))input.setAttribute('aria-label',input.placeholder||'Search patients');
 }
}
export const savedFieldMessage=(label,local)=>label+' saved'+(local?' to laptop folder · cloud sync unverified.':'.');
