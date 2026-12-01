import test from 'node:test';
import assert from 'node:assert/strict';
import {blankLedger,upsertEntry,cancelBillingCodes} from '../public/core.mjs';
import {billingCardState} from '../public/billing-card-state.mjs';
const p={id:'example',key:'roster:example',name:'Example, Morgan',panel:true,codes:'401'};
const date='2026-12-01';
const base=()=>{const ledger=blankLedger('synthetic');ledger.baselines[p.key]={date:'2026-11-17'};return ledger;};
test('prior billing is before the selected date; saved qualifying billing advances next due',()=>{
 const ledger=upsertEntry(base(),p,date,[{code:'00114',units:1,diagnosis:'401'}]);
 const state=billingCardState(ledger,p,date);
 assert.equal(state.prior,'2026-11-17');assert.equal(state.due,'2026-12-15');assert.deepEqual(state.codes,['00114']);
});
test('non-reset billing changes the prior date but does not move the 114 interval',()=>{
 let ledger=upsertEntry(base(),p,'2026-11-25',[{code:'13121',units:1,start:'10:00',end:'10:10',diagnosis:'401'}]);
 const state=billingCardState(ledger,p,date);assert.equal(state.prior,'2026-11-25');assert.equal(state.due,date);assert.deepEqual(state.codes,[]);
});
test('unsaved and incomplete entries do not acquire the billed indicator',()=>{
 const saved=base(),draft=upsertEntry(saved,p,date,[{code:'13121',units:1}]);
 assert.deepEqual(billingCardState(saved,p,date).codes,[]);assert.deepEqual(billingCardState(draft,p,date).codes,[]);
});
test('cancellation removes billed codes; imported billed history is included',()=>{
 const ledger=upsertEntry(base(),p,date,[{code:'00114',units:1,diagnosis:'401'}]);
 assert.deepEqual(billingCardState(cancelBillingCodes(ledger,ledger.entries[0].id),p,date).codes,[]);
 const imported=base();imported.historicalBillings=[{id:'history',patientKey:p.key,date,codes:['00114','13121']}];
 assert.deepEqual(billingCardState(imported,p,date).codes,['00114','13121']);assert.equal(billingCardState(imported,p,date).due,'2026-12-15');
});
test('unknown history, hospital and coverage retain their own due states',()=>{
 assert.equal(billingCardState(null,p,date).kind,'unavailable');assert.equal(billingCardState(blankLedger(),p,date).kind,'unknown');
 assert.equal(billingCardState(base(),{...p,panel:false},date).kind,'adhoc');
 assert.equal(billingCardState(base(),{...p,hospitalStays:[{id:'stay',admittedDate:'2026-11-30',returnedDate:null}]},date).kind,'hospital');
});
