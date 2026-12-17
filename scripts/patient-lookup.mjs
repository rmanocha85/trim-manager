// Read-only. Provide a single query on stdin to keep it out of process arguments.
import {readFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {buildDirectory,searchDirectory} from '../public/patient-directory.mjs';
import {validateTmg} from '../public/tmg-data.mjs';
import {validateClinicRoster} from '../public/clinic-roster-repository.mjs';
import {validateOatRoster} from '../public/oat-roster-repository.mjs';
import {avaChartUrl} from '../public/patient-links.mjs';
import {normalizeSearch} from '../public/workos-ui.mjs';

const files={
  tmg:'01. Active List/TMG AI/Panel/tmg-roster.json',
  trim:'02. TRIM/TRIM AI/Data/Roster/trim-patients-data.json',
  maid:'00. MAID/00. MAID info/MAID AI/maid-roster.json',
  'oat-fh':'01. Active List/05. OAT/OAT AI/oat-fh-roster.json',
  'oat-purple':'01. Active List/07. Purple Medical OAT/oat-purple-roster.json',
  il:'01. Active List/01 Assisted living/il-rosters.json',
  pleasantview:'01. Active List/06. Pleasantview/pleasantview-patients-data.json'
};
export async function readSources(root) {
  const sources={};
  await Promise.all(Object.entries(files).map(async ([id,file])=>{
    try {
      const data=JSON.parse((await readFile(join(root,file),'utf8')).replace(/^\uFEFF/,''));
      if(id==='tmg') validateTmg(data);
      if(id==='maid') validateClinicRoster(data);
      if(id.startsWith('oat-')) validateOatRoster(data,id);
      sources[id]=data;
    } catch { /* buildDirectory reports this source as unavailable */ }
  }));
  return sources;
}
export function lookup(sources,query) {
  query=query.trim();
  if(query.length<2 || query.length>180 || /[\r\n]/.test(query)) throw Error('Supply one patient query.');
  const {entries,missing}=buildDirectory(sources);
  const matches=searchDirectory(entries,query);
  const result={tmgExport:sources.tmg?.panel.asOf,unavailable:missing,total:matches.length};
  if(matches.length>8) return {...result,refine:true};
  const nameKey=v=>normalizeSearch(v).replace(/[(),]+/g,' ').trim().split(/\s+/).sort().join(' ');
  const exact=e=>[e.phn,e.ava].includes(query.replace(/[\s-]/g,'')) ||
    (query.split(/[\s,]+/).filter(Boolean).length>1 && [e.name,e.person.name].some(n=>nameKey(n)===nameKey(query)||nameKey(n.replace(/\([^()]*\)|\[[^\]]*\]/g,' '))===nameKey(query)));
  result.candidates=matches.map(e=>({name:e.person.name,dob:e.dob,rosters:e.labels,
    review:[e.issue,...e.reviews].filter(Boolean),
    ...(matches.length===1&&!missing.length&&exact(e)&&!e.issue&&!e.history&&!e.reviews.length?
      {phn:e.phn,ava:e.ava,chart:avaChartUrl(e),verifyNameAndPhnInAva:true}:{})}));
  return result;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try {
    let query='';
    process.stdin.setEncoding('utf8');
    for await (const chunk of process.stdin) query+=chunk;
    if(!query.trim()) throw Error();
    if(process.argv.length!==2) throw Error();
    console.log(JSON.stringify(lookup(await readSources(join(homedir(),'My Drive')),query)));
  } catch {
    console.error('Patient lookup unavailable. Supply one name, PHN or Ava number on stdin.');
    process.exitCode=1;
  }
}
