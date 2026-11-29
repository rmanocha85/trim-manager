import {ProtectedAuthStore} from './notes-auth.mjs';
import {validDate} from './public/core.mjs';
import path from 'node:path';

// Durable device-only queue. On Windows ProtectedAuthStore uses current-user
// DPAPI. No Drive write occurs until the physician uses Save to Drive.
export class NotesJobs {
  constructor(directory,ai,store){
    this.ai=ai;this.store=store||new ProtectedAuthStore(directory);
    if(!store)this.store.file=path.join(directory,'routine-jobs.protected');
    this.jobs=null;this.writes=Promise.resolve();this.running=false;
  }
  async load(){
    if(!this.loading)this.loading=(async()=>{
      this.jobs=(await this.store.load())?.jobs||[];
      for(const job of this.jobs)for(const item of job.items)if(['running','queued'].includes(item.status)){
        item.status='failed';item.error='Processing was interrupted. Retry this note; completed outputs are retained.';
      }
      await this.persist();
    })();
    await this.loading;
  }
  persist(){const snapshot=structuredClone({jobs:this.jobs});this.writes=this.writes.catch(()=>{}).then(()=>this.store.save(snapshot));return this.writes;}
  async list(datasetId,date){await this.load();return structuredClone(this.jobs.filter(j=>j.datasetId===datasetId&&j.date===date));}
  async submit(value){
    await this.load();
    const {id,datasetId,date,unit,model,effort,items}=value;
    if(!/^[\w-]{1,80}$/.test(id||'')||!datasetId||!validDate(date)||!unit||!model||!['low','medium','high','xhigh','max'].includes(effort)||!Array.isArray(items)||!items.length||items.length>100)throw new Error('Invalid unit generation request.');
    const old=this.jobs.find(j=>j.id===id);
    if(old){if(old.datasetId!==datasetId||old.date!==date)throw new Error('Batch identity conflict.');return structuredClone(old);}
    const seen=new Set();
    for(const item of items){
      if(!/^phn:\d{10}$/.test(item.key)||seen.has(item.key)||!item.stamp||!item.context||item.context.serviceDate!==date||!Array.isArray(item.images)||item.images.length>6)throw new Error('Invalid patient generation input.');
      if(this.jobs.some(j=>j.datasetId===datasetId&&j.date===date&&j.items.some(i=>i.key===item.key&&['queued','running'].includes(i.status))))throw new Error('This patient already has a note processing.');
      seen.add(item.key);
    }
    const job={id,datasetId,date,unit,model,effort,createdAt:new Date().toISOString(),items:items.map(i=>({...structuredClone(i),status:'queued'}))};
    this.jobs.push(job);await this.persist();void this.run();return structuredClone(job);
  }
  async run(){
    if(this.running)return;this.running=true;
    try{
      for(;;){const job=this.jobs.find(j=>j.items.some(i=>i.status==='queued'));if(!job)break;
        const item=job.items.find(i=>i.status==='queued');item.status='running';await this.persist();
        try{item.result=await this.ai.generate({model:job.model,effort:job.effort,context:item.context,images:item.images});item.status='complete';item.completedAt=new Date().toISOString();}
        catch(e){item.status='failed';item.error=e.message;}
        await this.persist();
      }
    }catch(e){this.error=e.message;}finally{this.running=false;}
  }
  async discardKeys(datasetId,date,keys){
    await this.load();
    for(const j of this.jobs)if(j.datasetId===datasetId&&j.date===date)j.items=j.items.filter(i=>!keys.includes(i.key));
    this.jobs=this.jobs.filter(j=>j.items.length);await this.persist();
  }
}
