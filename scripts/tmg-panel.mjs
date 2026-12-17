// File-based TMG intake. Preview by default. Emit counts only, never CSV cells.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {parseArgs} from 'node:util';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {readRows} from './ava-list-csv.mjs';
import {validateTmg,validDay} from '../public/tmg-data.mjs';
import {readTmgFile,writeTmgFile} from '../tmg-storage.mjs';

export function importTmg(bytes,asOf,count,prior) {
  if (prior) validateTmg(prior);
  if (!validDay(asOf) || (prior && prior.panel.asOf > asOf)) throw Error('Invalid or older export date.');
  const [fields,...rows] = readRows(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  if (!rows.length || rows.length !== count || new Set(fields).size !== fields.length ||
      !['Ava ID','Name','ID','DOB'].every(k=>fields.includes(k))) throw Error('Check the Ava fields and full panel count.');
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  if (prior?.panel.sha256 === sha256) return prior;
  const oldByAva = new Map(prior?.patients.map(p=>[p.ava,p]));
  const oldByPhn = new Map(prior?.patients.filter(p=>p.phn).map(p=>[p.phn,p.ava]));
  const patients = rows.map((cells,i)=>{
    if (cells.length!==fields.length) throw Error('Incomplete row '+(i+2));
    const value = k => cells[fields.indexOf(k)]?.trim() || '';
    const ava=value('Ava ID'),name=value('Name'),dob=value('DOB'),raw=value('ID').replace(/[\s-]/g,'');
    const phn = /^\d{10}$/.test(raw) && !/^(\d)\1{9}$/.test(raw) ? raw : null;
    const old = oldByAva.get(ava), employee=value('Rostered Employee');
    if (old && (old.dob!==dob || (old.phn && old.phn!==phn) ||
        ((!old.phn || !phn) && old.name!==name)) ||
        !old && phn && oldByPhn.has(phn)) throw Error('Review changed identifiers at CSV row '+(i+2)+' before refreshing.');
    const assignment = !employee ? 'unassigned' : /^Dr\.? R\.? Manocha$/i.test(employee) ? 'panel' : 'other';
    const p = {...old,name,ava,dob,phn,assignment,status:'active',source:'panel'};
    if (old && old.name!==name) p.nameAliases=[...new Set([...(old.nameAliases||[]),old.name])].filter(n=>n!==name);
    oldByAva.delete(ava);
    return p;
  });
  // Only a complete panel refresh can retire a prior export row. Manual additions survive.
  for (const p of oldByAva.values()) patients.push(p.source==='manual'?p:{...p,status:'history'});
  return validateTmg({clinic:'tmg',schemaVersion:1,revision:(prior?.revision||0)+1,panel:{asOf,count,sha256},patients});
}
export function reportTmg(roster) {
  const list=roster.patients.filter(p=>p.status==='active'), counts=new Map();
  for(const p of list) if(p.phn) counts.set(p.phn,(counts.get(p.phn)||0)+1);
  return {active:list.length,history:roster.patients.length-list.length,noStandardPhn:list.filter(p=>!p.phn).length,
    repeatedPhnRows:list.filter(p=>counts.get(p.phn)>1).length,unassigned:list.filter(p=>p.assignment==='unassigned').length,
    otherProvider:list.filter(p=>p.assignment==='other').length};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const {values} = parseArgs({options:{source:{type:'string'},date:{type:'string'},count:{type:'string'},
    apply:{type:'boolean'},initialize:{type:'boolean'},expected:{type:'string'}}});
  const target=join(homedir(),'My Drive','01. Active List','TMG AI','Panel','tmg-roster.json');
  const prior=await readTmgFile(target).catch(e=>{if(e.code!=='ENOENT'||!values.initialize)throw e;});
  if (prior && values.initialize) throw Error('TMG already exists. Preview a refresh.');
  const next=importTmg(await readFile(values.source),values.date,Number(values.count),prior?.roster);
  if (prior && next!==prior.roster) {
    const active=new Set(next.patients.filter(p=>p.status==='active').map(p=>p.ava));
    console.log({expected:prior.etag,newlyHistorical:prior.roster.patients.filter(p=>p.status==='active'&&!active.has(p.ava)).length});
  }
  console.log(reportTmg(next));
  if(values.apply && next!==prior?.roster){
    if (!prior) await writeFile(target,JSON.stringify(next,null,2)+'\n',{flag:'wx'});
    else {
      if(values.expected!==prior.etag) throw Error('Preview the current roster and pass its expected hash.');
      await writeTmgFile(target,prior.etag,()=>next);
    }
    if(JSON.stringify((await readTmgFile(target)).roster)!==JSON.stringify(next)) throw Error('Verify TMG before continuing.');
    console.log('Local readback verified. Check cloud sync separately.');
  }
}
