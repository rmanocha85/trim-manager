// Session-only search for both the browser and the local, read-only lookup command.
// A directory hit has no clinical fields and no way to save a source roster.
import {patientName,patientNameFields,patientNameSearchValues} from './patient-names.mjs?v=20261130-names2';
import {normalizeSearch} from './workos-ui.mjs?v=20261217-directory1';
import {avaChartUrl} from './patient-links.mjs';
import {sitePatients,facilityNames} from './il-data.mjs?v=20261130-names2';

export const sourceTitles = {tmg:'TMG',trim:'TRIM',maid:'MAID','oat-fh':'OAT Fraser Health',
  'oat-purple':'OAT Purple',il:'Carrington, Cedarbrooke and The Cedars',pleasantview:'Pleasantview'};
const fold = value => normalizeSearch(value).replace(/['’.\u2010\u2011-]/g,'').replace(/[,\s]+/g,' ').trim();
const words = value => fold(value).split(' ').filter(Boolean);
const key = value => words(value).sort().join(' ');
const validPhn = input => {
  const text=String(input||'').replace(/[\s-]/g,'');
  return /^\d{10}$/.test(text) ? text : '';
};
function project(p,source,label) {
  if(!p?.name || typeof p.name!=='string') throw Error('Missing patient name.');
  const person = {name:p.name,...patientNameFields(p)};
  const name = patientName(person);
  const names = [...new Set(patientNameSearchValues(person).map(fold).filter(Boolean))];
  const ava = avaChartUrl(p) ? String(p.ava).trim() : '';
  const phn = validPhn(p.phn);
  const dob = String(p.dob || p.dateOfBirth || '');
  const review = [];
  if (source==='tmg' && p.assignment==='other') review.push('Other provider listed');
  if (source==='tmg' && p.assignment==='unassigned') review.push('No provider listed');
  const alternate = (p.alternatePhns||[]).map(a=>validPhn(a?.phn)).filter(Boolean);
  return {person,name,names,ava,phn,dob,alternate,source,label,history:p.status==='history',review};
}
function records(source,roster) {
  if (source==='trim') return [...roster.patients.map(p=>project(p,source,'TRIM · My')),
    ...(roster.otherPatients||[]).map(p=>project(p,source,'TRIM · Other'))];
  if (source==='il' || source==='pleasantview') {
    const sites = [...facilityNames].filter(([site])=>(site==='pleasantview')===(source==='pleasantview'));
    return sites.flatMap(([site,label])=>sitePatients(roster,site).map(p=>project(p,source,label)));
  }
  return roster.patients.map(p=>project(p,source,sourceTitles[source]));
}

function sameName(a,b) {
  // Compare complete recorded names only. A preferred first name alone is never a match.
  const variants = r=>[r.person.name,r.name,...(r.person.nameAliases||[])]
    .map(n=>n.replace(/\([^()]*\)|\[[^\]]*\]/g,' ').trim()).filter(Boolean);
  function agrees(left,right) {
    const parts=left.split(',').map(fold),other=right.split(',').map(fold);
    if(parts.length===2 && other.length===2) return parts[0]===other[0] && parts[1]===other[1];
    if(fold(left)===fold(right)) return true;
    return parts.length===2 && parts.reverse().join(' ')===fold(right) ||
      other.length===2 && other.reverse().join(' ')===fold(left);
  }
  return variants(a).some(left=>variants(b).some(right=>agrees(left,right)));
}
function groupPeople(people) {
  const byAva = new Map(), byPhn = new Map(), conflicts = new Map();
  for(const p of people) {
    for(const [map,id] of [[byAva,p.ava],[byPhn,p.phn],...p.alternate.map(v=>[byPhn,v])]) {
      if(!id) continue;
      if(!map.has(id)) map.set(id,[]);
      map.get(id).push(p);
    }
  }
  for(const group of [...byAva.values(),...byPhn.values()]) {
    if(group.length<2) continue;
    const reasons = new Set();
    for(const [i,a] of group.entries()) for(const b of group.slice(i+1)) {
      if(a.ava && b.ava && a.ava!==b.ava) reasons.add('PHN linked to multiple charts');
      if(a.phn && b.phn && a.phn!==b.phn) reasons.add('PHNs differ');
      if(a.dob && b.dob && a.dob!==b.dob) reasons.add('Birth dates differ');
      if(!sameName(a,b)) reasons.add('Names differ');
    }
    if(reasons.size) for(const person of group) {
      conflicts.set(person,new Set([...(conflicts.get(person)||[]),...reasons]));
    }
  }
  const joined = new Map();
  for(const p of people) {
    const issue = conflicts.has(p) ? [...conflicts.get(p)].join(' · ') : !p.ava ? 'No Ava number' : !p.phn ? 'Check PHN' : '';
    const id = !issue && p.dob ? [p.ava,p.phn,p.dob].join('/') : p;
    if(!joined.has(id)) joined.set(id,{members:[],issue});
    joined.get(id).members.push(p);
  }
  return [...joined.values()].map(({members,issue})=>{
    const p = members.find(m=>!m.history) || members[0];
    const labels = [...new Set(members.map(m=>m.label+(m.history?' · History':'')))];
    const names = [...new Set(members.flatMap(m=>m.names))];
    const numbers = [p.phn,p.ava,...members.flatMap(m=>m.alternate)].filter(Boolean);
    const reviews = [...new Set(members.flatMap(m=>m.review))];
    const tmg = members.find(m=>m.source==='tmg');
    return {person:p.person,name:p.name,ava:p.ava,phn:p.phn,dob:p.dob,labels,issue,reviews,
      history:members.every(m=>m.history), tmg:tmg ? (tmg.history?'history':'active') : '',
      text:names.join(' '),names:names.map(key),numbers };
  }).sort((a,b)=>a.name.localeCompare(b.name)||a.dob.localeCompare(b.dob));
}
export function buildDirectory(sources) {
  const missing=[], people=[];
  for(const source of Object.keys(sourceTitles)) {
    try {
      if(!sources[source]) throw Error('Roster unavailable');
      people.push(...records(source,sources[source]));
    } catch { missing.push(source); }
  }
  return {entries:groupPeople(people),missing};
}
export function searchDirectory(entries,query,{scope='all',browse=false}={}) {
  const q=String(query||'').trim(), digits=/^[\d\s.()-]+$/.test(q) ? q.replace(/\D/g,'') : '';
  const terms=words(q),exact=key(q), ranked=[];
  if(!terms.length && !digits && (!browse || q)) return [];
  for (const e of entries) {
    if(scope==='review' && (!e.tmg || (!e.issue && !e.reviews.length))) continue;
    if(['active','history'].includes(scope) && e.tmg!==scope) continue;
    let rank=0;
    if (digits) {
      if (!e.numbers.some(n=>n.includes(digits))) continue;
      rank = e.numbers.includes(digits)?0:1;
    } else if (terms.length) {
      if (!terms.every(part=>e.text.includes(part))) continue;
      rank = e.names.includes(exact)?0:terms.every(t=>e.text.startsWith(t)||e.text.includes(' '+t))?1:2;
    }
    ranked.push({rank:rank*2+Number(e.history),e});
  }
  return ranked.sort((a,b)=>a.rank-b.rank).map(item=>item.e);
}
