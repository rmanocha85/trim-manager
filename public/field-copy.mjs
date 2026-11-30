// Shared clipboard presentation only; never reads or writes patient storage.
import {escapeHTML as esc} from './core.mjs?v=20261130-names2';
const copyIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="8" y="8" width="12" height="13" rx="1.5"/><path d="M16 8V3H3v13h5"/></svg>';
export function fieldCopyHTML(value,{label,feedback,className=''}={}){
 if(!String(value??'').trim())return '';
 return `<button type="button" class="workos-copy ${esc(className)}" data-copy-value="${esc(value)}" data-copy-feedback="${esc(feedback||'Copied.')}" title="${esc(label)}" data-roster-tip="${esc(label)}" aria-label="${esc(label)}">${copyIcon}</button>`;
}
export function bindFieldCopies(root){
 if(root.__fieldCopiesBound)return;root.__fieldCopiesBound=true;
 let status,timer,request=0;
 root.addEventListener('click',async event=>{
  const button=event.target.closest?.('[data-copy-value]');if(!button)return;
  event.preventDefault();event.stopPropagation();
  const value=button.dataset.copyValue,sequence=++request;
  clearTimeout(timer);if(status?.isConnected)status.hidePopover();
  try{
   await navigator.clipboard.writeText(value);
   if(sequence!==request||!button.isConnected)return;
   if(!status?.isConnected){status=document.createElement('div');status.className='identity-feedback workos-copy-feedback';status.popover='manual';status.setAttribute('role','status');(root.body||root).append(status);}
   status.textContent=button.dataset.copyFeedback||'Copied.';status.showPopover();
   timer=setTimeout(()=>{if(status.isConnected)status.hidePopover();status.textContent='';},1800);
  }catch{
   if(sequence!==request||!button.isConnected)return;
   const dialog=document.createElement('dialog');dialog.className='workos-copy-fallback';dialog.setAttribute('aria-label','Copy manually');
   dialog.innerHTML='<div class="dialog-body"><h2>Copy manually</h2><p>Clipboard access was unavailable. Copy the selected value with Ctrl+C or your device’s Copy action.</p><textarea readonly aria-label="Value to copy"></textarea><button type="button">Close</button></div>';
   (root.body||root).append(dialog);dialog.querySelector('textarea').value=value;
   dialog.querySelector('button').onclick=()=>dialog.close();
   dialog.addEventListener('close',()=>{dialog.remove();if(button.isConnected)button.focus();});
   dialog.showModal();dialog.querySelector('textarea').focus();dialog.querySelector('textarea').select();
  }
 });
}
