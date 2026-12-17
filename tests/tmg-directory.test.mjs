import {test} from 'node:test';
import assert from 'node:assert/strict';
import {importTmg,reportTmg} from '../scripts/tmg-panel.mjs';
import {addTmgPatient,readTmg,saveTmg,tmgFileId,validateTmg} from '../public/tmg-data.mjs';
import {buildDirectory,searchDirectory} from '../public/patient-directory.mjs';
import {lookup} from '../scripts/patient-lookup.mjs';

const a={name:"O’Example, André (Andy)",dob:'1980-02-03',ava:'1200001',phn:'0000000001'};
const b={name:'Fixture, Taylor',dob:'1960-10-02',ava:'1200002',phn:'0000000002'};
const csv=rows=>Buffer.from('\ufeffAva ID,ID,Name,DOB,Rostered Employee\r\n'+rows.map(p=>[p.ava,p.phn,'"'+p.name.replaceAll('"','""')+'"',p.dob,'Dr. R. Manocha'].join(',')).join('\r\n'));
const panel=(rows,prior)=>importTmg(csv(rows),'2026-01-02',rows.length,prior);
const all=()=>({tmg:panel([a,b]),trim:{patients:[],otherPatients:[]},maid:{patients:[]},'oat-fh':{patients:[]},'oat-purple':{patients:[]},
  il:{schemaVersion:1,sites:{carrington:{patients:[a]},cedarbrook:{patients:[]},'the-cedars':{patients:[]}}},
  pleasantview:{schemaVersion:1,groups:{pleasantview_rc:{patients:[]},pleasantview_al:{patients:[]}}}});
test('full panel import requires unique chart numbers, valid dates, shape and reviewed count',()=>{
  const roster=panel([a,b]);
  assert.equal(roster.patients[0].ava,a.ava);
  assert.equal(roster.patients[0].phn,a.phn);
  assert.throws(()=>panel([a,a]),/duplicate/);
  assert.throws(()=>panel([{...a,dob:'1980-02-31'}]));
  assert.throws(()=>importTmg(csv([a]),'2026-01-02',2),/count/);
  assert.throws(()=>importTmg(Buffer.from('ID,Name,DOB\n1,test,1980-01-01'),'2026-01-02',1));
  assert.throws(()=>validateTmg({...roster,clinic:'oat-purple'}));
  assert.throws(()=>validateTmg({...roster,patients:[roster.patients[0]]}));
  assert.throws(()=>panel([{...a,ava:'12345'}]));
});
test('duplicates and non-PHNs are not silently joined or stripped into valid identifiers',()=>{
  const roster=panel([a,{...b,phn:a.phn},{...a,ava:'1200003',phn:'scan_0000000001.pdf'}]);
  assert.equal(reportTmg(roster).repeatedPhnRows,2);
  assert.equal(reportTmg(roster).noStandardPhn,1);
  const {entries}=buildDirectory({tmg:roster});
  assert.equal(entries.length,3);
  assert.ok(entries.every(p=>p.issue));
  assert.equal(entries.filter(e=>e.issue.includes('multiple charts')).length,2);
  assert.equal(entries.filter(e=>e.issue.includes('Birth dates differ')).length,2);
});
test('re-import is idempotent, retains former names and manual additions, holds conflicting identities',()=>{
  const p=panel([a,b]), plus=addTmgPatient(p,{...b,name:'Manual, Another',ava:'1200003',phn:'0000000003'});
  assert.throws(()=>addTmgPatient(p,a));
  assert.throws(()=>addTmgPatient(p,{...a,ava:'1300000'}));
  assert.throws(()=>addTmgPatient(p,{...b,name:''}));
  assert.equal(panel([a,b],plus),plus);
  assert.throws(()=>panel([{...b,dob:a.dob}],plus),/changed/);
  assert.throws(()=>panel([{...b,ava:'1200005'}],plus),/changed/);
  const next=panel([{...a,name:'Example, Alex'}],plus);
  assert.deepEqual(next.patients[0].nameAliases,[a.name]);
  assert.equal(next.patients.find(p=>p.ava===b.ava).status,'history');
  assert.equal(next.patients.find(p=>p.source==='manual').status,'active');
  assert.equal(plus.patients[1].status,'active');
  assert.equal(searchDirectory(buildDirectory({tmg:next}).entries,'andy').length,1);
});
test('aggregate does not mutate, copies no contact details and rejects cross-clinic identity conflicts',()=>{
  const sources=all();
  sources.maid.patients=[{...b,status:'history',contacts:[{name:'Unrelated'}]}];
  const snapshot=structuredClone(sources),{entries,missing}=buildDirectory(sources);
  assert.deepEqual(missing,[]);
  assert.deepEqual(sources,snapshot);
  assert.equal(entries.length,2);
  assert.ok(!JSON.stringify(entries).includes('Unrelated'));
  assert.deepEqual(entries.find(p=>p.ava===a.ava).labels,['TMG','Carrington']);
  assert.ok(entries.some(e=>e.labels.includes('MAID · History')));
  for(const changes of [{name:'Other, Identity'},{name:'André, O’Example'},{dob:b.dob},{ava:'1255000'},{phn:'0000001000'}]){
    const data=all();data.trim.patients=[{...a,...changes}];
    const rows=buildDirectory(data).entries.filter(e=>e.ava!==b.ava);
    assert.equal(rows.length,3);
    assert.ok(rows.every(e=>e.issue));
  }
});
test('search handles aliases, accents, punctuation, alternate PHNs, history and separated same names',()=>{
  const s=all();
  s['oat-purple'].patients=[{...a,ava:'1200022',phn:'0000000055',status:'history',alternatePhns:[{phn:'0000000099'}]}];
  s['oat-fh'].patients=[{...a,ava:'1200055',phn:null}];
  const {entries}=buildDirectory(s);
  assert.equal(entries.length,4);
  for(const q of ["Andre O'Example",'OEXAMPLE, AND','Andy','o-exa']) assert.equal(searchDirectory(entries,q).length,3);
  assert.equal(searchDirectory(entries,'000 000 0099')[0].ava,'1200022');
  assert.equal(searchDirectory(entries,'1200-001')[0].phn,a.phn);
  assert.equal(searchDirectory(entries,'').length,0);
  assert.equal(searchDirectory(entries,'',{scope:'active',browse:true}).length,2);
  assert.equal(searchDirectory(entries,'andy',{scope:'active'}).length,1);
});
test('local workflow limits disclosure and only supplies a direct route for an unambiguous complete result',()=>{
  const s=all();
  assert.equal(lookup(s,'Taylor Fixture').candidates[0].chart,'https://www.avaemr.ca/patients/'+b.ava);
  assert.ok(lookup(s,'Andre O’Example').candidates[0].chart);
  assert.ok(!lookup(s,'Tay').candidates[0].chart);
  assert.ok(!lookup({...s,il:null},b.phn).candidates[0].chart);
  s.trim.patients=[{...b,ava:'9930101',phn:'0000000099'}];
  assert.ok(lookup(s,b.name).candidates.every(e=>!e.chart&&!e.phn));
  s.trim.patients=Array(10).fill(b).map((p,i)=>({...p,ava:String(1320010+i),phn:String(1234567890+i)}));
  assert.ok(lookup(s,'Fixture').refine);
  assert.throws(()=>lookup(s,''));
});
test('Drive uses the selected private file with conditional writes and verified readback',async()=>{
  const initial=panel([a]);let data=initial,etag='A',writes=0;
  const adapter={mode:'cloud',request:async(url,options={})=>{
    assert.ok(url.includes('/files/'+tmgFileId+'?'));
    if(options.method==='PUT'){
      assert.equal(options.headers['If-Match'],etag);
      data=JSON.parse(options.body);etag='B';writes++;return {};
    }
    return url.endsWith('alt=media')?data:{etag};
  }};
  const before=await readTmg(adapter);
  assert.equal(writes,0);
  const saved=await saveTmg(adapter,before,b);
  assert.equal(writes,1);assert.equal(saved.etag,'B');assert.equal(saved.roster.patients.length,2);
  await assert.rejects(saveTmg(adapter,before,b));
  await assert.rejects(saveTmg({...adapter,request:async url=>url.endsWith('alt=media')?initial:{etag:'A'}},before,b),/Check the saved TMG roster/);
  let n=0;
  await assert.rejects(readTmg({mode:'cloud',request:async url=>url.endsWith('alt=media')?initial:{etag:++n}}),/changed/);
});
