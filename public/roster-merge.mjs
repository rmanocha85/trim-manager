import {normalize,validate} from './patients-core.mjs?v=20261220-roster1';
const stable=value=>JSON.stringify(value,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const equal=(a,b)=>stable(a)===stable(b);
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
// Merge patient fields independently, but treat moves/removals as whole-record
// operations. A removal must never silently erase a concurrent patient edit.
export function mergeRoster(base,local,remote,choices={}){
  if(!base)throw new Error('This patient draft has no starting copy. Review it before reloading the saved roster.');
  [base,local,remote]=[base,local,remote].map(normalize);
  const conflicts=[];
  function pick(path,b,l,r,label=path,atomic=false){
    if(equal(l,b)||equal(l,r))return structuredClone(r);
    if(equal(r,b))return structuredClone(l);
    // Resolving an issue must not silently resolve a concurrently revised follow-up.
    if(!atomic&&object(b)&&object(l)&&object(r)&&!path.endsWith('.activeIssue')){
      const out={},keys=new Set([...Object.keys(r),...Object.keys(l),...Object.keys(b)]);
      // Do not attach a staged note or nickname to a concurrently changed identity.
      if(path.startsWith('patient:')&&keys.has('id')){
        const identity=['name','phn','firstName','lastName'],details=['quickNote','preferredName'];
        const changed=(fields,p)=>fields.some(k=>!equal(p[k],b[k]));
        if(identity.some(k=>!equal(l[k],r[k]))&&
           ((changed(identity,l)&&changed(details,r))||(changed(identity,r)&&changed(details,l)))){
          const group=[...identity,...details];
          const values=p=>Object.fromEntries(group.filter(k=>Object.hasOwn(p,k)).map(k=>[k,p[k]]));
          Object.assign(out,pick(path+'.identityDetails',values(b),values(l),values(r),label+' · Patient identity and details',true));
          for(const key of group)keys.delete(key);
        }
      }
      // Raising ADP on one computer and clearing palliative on another is one conflict.
      if(keys.has('onADP')&&keys.has('palliativeFlag')){
        const protocol=p=>Object.fromEntries(['palliativeFlag','onADP'].filter(k=>Object.hasOwn(p,k)).map(k=>[k,p[k]]));
        Object.assign(out,pick(path+'.palliativeProtocol',protocol(b),protocol(l),protocol(r),label+' · Palliative protocol / ADP',true));
        keys.delete('palliativeFlag');keys.delete('onADP');
      }
      for(const k of keys){
        const v=pick(path+'.'+k,b[k],l[k],r[k],label+' · '+k);if(v!==undefined)out[k]=v;
      }return out;
    }
    const token=stable([path,b,l,r]),choice=choices[path];
    if(choice?.token===token)return structuredClone(choice.side==='local'?l:r);
    conflicts.push({id:path,label,token,local:l,drive:r});return structuredClone(r);
  }
  const collections=['patients','otherPatients','removedPatients'];
  const records=doc=>new Map(collections.flatMap(c=>doc[c].map(patient=>[String(patient.id),{collection:c,patient}])));
  const maps=[base,local,remote].map(records),result={};
  for(const c of collections)result[c]=[];
  for(const id of new Set(maps.flatMap(m=>[...m.keys()]))){
    const [b,l,r]=maps.map(m=>m.get(id)),label=(l||r||b).patient.name;
    let value;
    if(b&&l&&r&&b.collection===l.collection&&b.collection===r.collection)value={collection:r.collection,patient:pick('patient:'+id,b.patient,l.patient,r.patient,label)};
    else {
      // Wrap to prevent recursive merging of a move with an unrelated edit.
      const chosen=pick('patient:'+id,b&&[b],l&&[l],r&&[r],label);value=chosen?.[0];
    }
    if(value)result[value.collection].push(value.patient);
  }
  for(const k of new Set([...Object.keys(remote),...Object.keys(local),...Object.keys(base)]))if(!collections.includes(k)){
    const value=pick(k,base[k],local[k],remote[k]);if(value!==undefined)result[k]=value;
  }
  if(!conflicts.length)validate(result);
  return {roster:result,conflicts};
}
