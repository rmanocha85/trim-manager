import {DriveNotesRepository} from './notes-storage.mjs?v=20261031-compact1';
import {saveRecovery,loadRecovery} from './recovery.mjs?v=20261129-workos1';
import {checkManifest} from './intake-core.mjs?v=20261111-best-effort1';
import {checkIncomingRequest,requestView,incomingMime,appUploadName} from './incoming-request.mjs?v=20261111-best-effort1';
import {safeFileName,MAX_UPLOAD_BYTES} from './intake-core.mjs?v=20261111-best-effort1';
const V3='https://www.googleapis.com/drive/v3/files';
const digest=async bytes=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('');
export class DriveIntake{
 constructor(adapter){this.adapter=adapter;this.repo=new DriveNotesRepository(adapter);}
 async folder(create=false,name='Intake jobs'){
  const root=await this.repo.root(create);if(!root)return null;
  // Incoming may be shared with the physician's team. Do not change sharing
  // or relax the private-folder checks for records, requests or extracted files.
  if(name==='Incoming'){const folders=await this.repo.list(`'${root}' in parents and name = 'Incoming' and mimeType = 'application/vnd.google-apps.folder'`);if(folders.length>1)throw new Error('Multiple Incoming folders need reconciliation.');if(folders.length)return folders[0].id;}
  return this.repo.folder(root,name,create);
 }
 async matches(parent,name){const files=await this.repo.list(`'${parent}' in parents and name = '${name}'`);if(files.length>1)throw new Error('Duplicate upload files need reconciliation.');return files[0];}
 async put(parent,name,mime,bytes){
  const expected=await digest(bytes),existing=await this.matches(parent,name);let id=existing?.id;
  if(!id){
   const key='intake-create:'+parent+':'+name;id=await loadRecovery(key);if(!id){id=(await this.adapter.request(V3+'/generateIds?count=1&space=drive&type=files')).ids?.[0];if(!id)throw new Error('Could not reserve a Drive file.');await saveRecovery(key,id);}
   const boundary='trim_'+crypto.randomUUID(),meta={id,name,mimeType:mime,parents:[parent]};
   const body=new Blob([`--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: ${mime}\r\n\r\n`,bytes,`\r\n--${boundary}--`]);
   try{await this.adapter.request('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',{method:'POST',headers:{'Content-Type':`multipart/related; boundary=${boundary}`},body});}catch(e){if(e.status!==409)throw e;}
  }
  const verified=await this.adapter.bytes(V3+'/'+id+'?alt=media');if(await digest(verified)!==expected)throw new Error('Drive upload read-back did not match. Keep this dialog open to retry.');return id;
 }
 async submit({job,documents}){
  checkManifest(job);const parent=await this.folder(true),manifestName='intake-'+job.id+'.json',previous=await this.matches(parent,manifestName);
  if(previous){const old=await this.adapter.request(V3+'/'+previous.id+'?alt=media');checkManifest(old);if(old.phn!==job.phn||old.datasetId!==job.datasetId||JSON.stringify(old.files)!==JSON.stringify(job.files))throw new Error('Upload retry differs from the original.');return old;}
  const incoming=await this.folder(true,'Incoming');
  for(let i=0;i<job.files.length;i++){const f=job.files[i],bytes=Uint8Array.from(atob(documents[i].split(',')[1]),c=>c.charCodeAt(0));await this.put(incoming,f.file,f.mime,bytes);}
  const saved={...job,status:'queued',createdAt:new Date().toISOString(),message:'Uploaded to Drive. Automatic import starts when the laptop receives these files.'};
  await this.put(parent,manifestName,'application/json',new TextEncoder().encode(JSON.stringify(saved,null,2)+'\n'));return saved;
 }
 async folderFiles(parent){
  let page='',files=[];do{const q=encodeURIComponent(`'${parent}' in parents and trashed = false`),r=await this.adapter.request(V3+'?q='+q+'&fields=files(id,name,mimeType,size),nextPageToken&pageSize=100&supportsAllDrives=true&includeItemsFromAllDrives=true'+(page?'&pageToken='+encodeURIComponent(page):''));files.push(...r.files||[]);page=r.nextPageToken||'';}while(page);return files;
 }
 async requestIncoming({id,datasetId,retryJobs=[]}){
  const key='incoming-request:'+datasetId+':'+id,parent=await this.folder(true),name='incoming-request-'+id+'.json';
  let request=await loadRecovery(key);
  if(!request){
   request={app:'trim-incoming-request',schema:1,id,datasetId,createdAt:new Date().toISOString(),files:[],issues:[],retryJobs};
   if(!retryJobs.length){const incoming=await this.folder(false,'Incoming');if(!incoming)throw new Error('The existing shared Incoming folder was not found.');const files=await this.folderFiles(incoming),names=new Set();
    for(const f of files){if(f.mimeType==='application/vnd.google-apps.folder'||appUploadName(f.name))continue;if(names.has(f.name.toLowerCase()))throw new Error('Incoming has duplicate filenames. Rename them before processing.');names.add(f.name.toLowerCase());
     if(!safeFileName(f.name)||!incomingMime(f.name)||Number(f.size)>MAX_UPLOAD_BYTES||f.mimeType==='application/vnd.google-apps.shortcut'){request.issues.push(f.name+': unsupported or larger than 10 MB.');continue;}
     const bytes=await this.adapter.bytes(V3+'/'+f.id+'?alt=media&supportsAllDrives=true');if(!bytes.length||bytes.length>MAX_UPLOAD_BYTES){request.issues.push(f.name+': empty or larger than 10 MB.');continue;}
     request.files.push({name:f.name,size:bytes.length,sha256:await digest(bytes)});
    }
   }
   checkIncomingRequest(request);await saveRecovery(key,request);
  }
  checkIncomingRequest(request);if(request.datasetId!==datasetId||request.id!==id)throw new Error('Incoming request identity changed.');
  await this.put(parent,name,'application/json',new TextEncoder().encode(JSON.stringify(request,null,2)+'\n'));return requestView(request,null);
 }
 async incomingRequests(){
  const parent=await this.folder();if(!parent)return [];const files=await this.folderFiles(parent),views=[];
  for(const f of files.filter(f=>/^incoming-request-[a-f0-9-]+\.json$/.test(f.name))){const request=checkIncomingRequest(await this.adapter.request(V3+'/'+f.id+'?alt=media')),resultFile=files.find(x=>x.name==='incoming-result-'+request.id+'.json'),result=resultFile?await this.adapter.request(V3+'/'+resultFile.id+'?alt=media'):null;views.push(requestView(request,result));}
  return views.sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
 }
 async list(phn){
  const parent=await this.folder();if(!parent)return [];let page='',files=[];
  do{const q=encodeURIComponent(`'${parent}' in parents and trashed = false and name contains 'intake-' and mimeType = 'application/json'`),r=await this.adapter.request(V3+'?q='+q+'&fields=files(id,name),nextPageToken&pageSize=100'+(page?'&pageToken='+encodeURIComponent(page):''));files.push(...r.files||[]);page=r.nextPageToken||'';}while(page);
  const jobs=[];for(let i=0;i<files.length;i+=6){await Promise.all(files.slice(i,i+6).filter(f=>/^intake-[a-f0-9-]+\.json$/.test(f.name)).map(async f=>{const j=checkManifest(await this.adapter.request(V3+'/'+f.id+'?alt=media'));if(!phn||j.phn===phn)jobs.push(j);}));}return jobs.sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||''));
 }
}
