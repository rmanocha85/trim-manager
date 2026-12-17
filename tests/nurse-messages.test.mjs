import test from 'node:test';
import assert from 'node:assert/strict';
import {nurseMessages,messageName,NURSING_FLOORS,individualNurseText} from '../public/nurse-messages.mjs';
const activeIssue={status:'active',description:'Respiratory symptoms'};
const person=(id,unit,extra={})=>({id,phn:String(id).padStart(10,'0'),name:'Example, Person-'+id,unit,activeIssue,...extra});
test('confirmed nursing groups include Hatzic on floor 2 despite old metadata',()=>{
 const roster={patients:Object.keys(NURSING_FLOORS).map((u,i)=>person(i+1,u.toLowerCase())),units:Object.keys(NURSING_FLOORS).map(u=>({id:u.toLowerCase(),name:u,floor:1}))};
 const result=nurseMessages(roster);assert.equal(result.total,8);assert.equal(result.groups[0].rows.length,4);assert.equal(result.groups[1].rows.length,4);assert.equal(result.unassigned.length,0);
 assert.match(result.groups[1].text,/HATZIC, Floor 2/);assert.match(result.groups[0].text,/STAVE, Floor 3/);
 assert.doesNotMatch(JSON.stringify(result),/000000000/);assert.match(result.groups[0].text,/Person-1 Example/);assert.match(result.groups[0].text,/Respiratory symptoms - Could you provide a clinical update\?/);
});
test('active only, scope selection and duplicates across collections',()=>{
 const p=person(1,'cedar'),roster={patients:[p,p,person(2,'ADP',{activeIssue:null}),person(3,'fern',{activeIssue:{status:'resolved',description:'done'}})],otherPatients:[{...p,id:'duplicate'},person(4,'stave')]};
 assert.equal(nurseMessages(roster).total,2);assert.equal(nurseMessages(roster,'patients').total,1);assert.equal(nurseMessages(roster,'otherPatients').total,2);
 assert.equal(nurseMessages({patients:[]}).groups[0].text,'');
});
test('unknown and conflicting locations are visible and excluded from both drafts',()=>{
 const p=person(1,'cedar');const result=nurseMessages({patients:[p,person(2,'ADP'),person(3,''),person(4,'hatzic')],otherPatients:[{...p,unit:'fern'}],units:[{id:'hatzic',name:'CEDAR'}]});
 assert.equal(result.total,4);assert.equal(result.unassigned.length,4);assert.equal(result.groups.flatMap(g=>g.rows).length,0);
 assert.match(result.unassigned[0].reason,/Conflicting/);
});
test('name formatting preserves spelling and punctuation',()=>{
 assert.equal(messageName('Example, Morgan'),'Morgan Example');assert.equal(messageName("D’Arcy-Smith, Élodie Jane"),'Élodie D’Arcy-Smith');assert.equal(messageName('Single Name'),'Single Name');
});
test('individual draft copies the active issue verbatim and excludes resolved issues',()=>{
 const patient=person(1,'cedar',{name:'Example, Morgan',activeIssue:{status:'active',description:'Influenza A — cough <improving>'}});
 assert.equal(individualNurseText(patient),'Re: Example, Morgan on CEDAR unit\n\nInfluenza A — cough <improving> - Could you please let me know how the patient is doing?\n\nThanks!\nDr Rahul Manocha');
 patient.activeIssue.status='resolved';assert.equal(individualNurseText(patient),'Re: Example, Morgan on CEDAR unit\n\nCould you please let me know how the patient is doing?\n\nThanks!\nDr Rahul Manocha');
});
test('individual header resolves unit IDs through roster metadata and omits unavailable location',()=>{
 const patient={name:"D’Arcy-Smith,Élodie Jane",unit:'unit-42'};
 assert.match(individualNurseText(patient,[{id:'unit-42',name:'Silver'}]),/^Re: D’Arcy-Smith, Élodie on SILVER unit\n\n/);
 patient.unit='';assert.match(individualNurseText(patient),/^Re: D’Arcy-Smith, Élodie\n\n/);
});

test('palliative protocol selects the requested copy regardless of active issue and uses confirmed nursing floors',()=>{
 const units=[{id:'unit-42',name:'Hatzic',floor:1}];
 for(const activeIssue of [undefined,{status:'active',description:'Separate issue'},{status:'resolved',description:'Resolved issue'}]){
  const patient={name:'Example, Morgan',unit:'unit-42',palliativeFlag:true,activeIssue};
  const before=structuredClone(patient);
  assert.equal(individualNurseText(patient,units),'Re: Example, Morgan on HATZIC unit, Floor 2\n\nPatient is currently palliative. Could you please give me an update on how they’re doing?\n\nThanks!\nDr Rahul Manocha');
  assert.deepEqual(patient,before);
  assert.equal(individualNurseText({...patient,onADP:true},units),'Re: Example, Morgan on HATZIC unit, Floor 2\n\nPatient is on actively dying protocol. Could you please give me an update on how they’re doing?\n\nThanks!\nDr Rahul Manocha');
 }
 for(const [unit,floor] of Object.entries(NURSING_FLOORS))assert.match(individualNurseText({name:'Example, Morgan',unit,palliativeFlag:true}),new RegExp('unit, Floor '+floor+'\\n'));
});

test('palliative copy omits unverified floors and does not infer the protocol from MOST or other flags',()=>{
 const patient={name:'Example, Morgan',palliativeFlag:true};
 assert.doesNotMatch(individualNurseText({...patient,unit:'ADP'}),/actively dying/);
 assert.doesNotMatch(individualNurseText({...patient,palliativeFlag:false,onADP:true}),/actively dying/);
 for(const [unit,units] of [['',[]],['unknown',[{id:'unknown',name:'Unknown',floor:2}]],['hatzic',[{id:'hatzic',name:'Cedar',floor:1}]]]){
  const text=individualNurseText({...patient,unit},units);
  assert.doesNotMatch(text,/Floor/);assert.match(text,/Patient is currently palliative/);
 }
 for(const palliativeFlag of [undefined,false,'true',1])assert.equal(individualNurseText({...patient,palliativeFlag,mostStatus:'DNACPR M1',pFlag:true}),'Re: Example, Morgan\n\nCould you please let me know how the patient is doing?\n\nThanks!\nDr Rahul Manocha');
});

test('messages retain explicit preferred names',()=>{assert.equal(messageName({name:'SMITH, ROBERT JAMES',preferredName:'BOB'}),'Robert (Bob) Smith');});
