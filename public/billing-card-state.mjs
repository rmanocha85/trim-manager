import {addDays,dueState,effectiveBillingEntries,entryIssues,lastBilling} from './core.mjs?v=20261201-billing-focus1';

// Cards describe saved billing. Unfinished editor input is never labelled billed.
export function billingCardState(savedLedger,patient,date){
  if(!savedLedger)return {prior:null,due:null,kind:'unavailable',label:'Billing history unavailable',codes:[]};
  const prior=lastBilling(savedLedger,patient.key,addDays(date,-1));
  const due=dueState(savedLedger,patient,date);
  const entries=effectiveBillingEntries(savedLedger).filter(e=>e.patientKey===patient.key&&e.date===date&&
    (e.batchId||!entryIssues(e,savedLedger,patient).length));
  const history=(savedLedger.historicalBillings||[]).filter(e=>e.patientKey===patient.key&&e.date===date);
  return {...due,prior,codes:[...new Set([...entries.flatMap(e=>e.items.map(i=>i.code)),...history.flatMap(e=>e.codes)])]};
}
