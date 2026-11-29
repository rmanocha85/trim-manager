import test from 'node:test';
import assert from 'node:assert/strict';
import {LocalAdapter} from '../public/adapters.mjs';

test('local intake reconnects after a service restart and shares concurrent reconnection',async()=>{
 const original=globalThis.fetch;let session='first',connections=0,reads=0;
 try{
  globalThis.fetch=async(url,options={})=>{
   if(url==='/api/connect'){connections++;await new Promise(r=>setTimeout(r,0));return Response.json({csrf:session});}
   reads++;return options.headers['X-Trim-Session']===session?Response.json({jobs:[]}):Response.json({error:'Connect this laptop first.'},{status:401});
  };
  const a=new LocalAdapter();assert.deepEqual(await a.request('/api/intake'),{jobs:[]});
  session='restarted';assert.deepEqual(await Promise.all([a.request('/api/intake'),a.request('/api/patient-display')]),[{jobs:[]},{jobs:[]}]);
  assert.equal(connections,2);assert.equal(reads,5);assert.equal(a.csrf,session);
 }finally{globalThis.fetch=original;}
});

test('local auth retry preserves the exact write and dispatches it once',async()=>{
 const original=globalThis.fetch;let dispatched=0,connections=0;const seen=[];
 try{
  globalThis.fetch=async(url,options)=>{
   if(url==='/api/connect'){connections++;return Response.json({csrf:'new'});}
   seen.push(options);if(options.headers['X-Trim-Session']!=='new')return Response.json({error:'Connect this laptop first.'},{status:401});
   dispatched++;return Response.json({saved:true});
  };
  const a=new LocalAdapter();a.csrf='expired';const options={method:'PUT',headers:{'If-Match':'unchanged-etag'},body:'{"synthetic":true}'};
  assert.deepEqual(await a.request('/api/billing',options),{saved:true});assert.equal(dispatched,1);assert.equal(connections,1);
  assert.equal(seen.length,2);for(const sent of seen){assert.equal(sent.body,options.body);assert.equal(sent.headers['If-Match'],'unchanged-etag');}
 }finally{globalThis.fetch=original;}
});

test('persistent local auth errors are bounded and ambiguous writes/conflicts are never retried',async()=>{
 const original=globalThis.fetch;
 try{
  let calls=0,connections=0;globalThis.fetch=async url=>{if(url==='/api/connect'){connections++;return Response.json({csrf:'rejected'});}calls++;return Response.json({error:'Connect this laptop first.'},{status:401});};
  const a=new LocalAdapter();a.csrf='old';await assert.rejects(()=>a.request('/api/intake'),e=>e.status===401);assert.equal(calls,2);assert.equal(connections,1);assert.equal(a.csrf,null);
  for(const error of ['network',409,503]){
   calls=0;a.csrf='valid';globalThis.fetch=async()=>{calls++;if(error==='network')throw new TypeError('network');return Response.json({error:'Synthetic failure'},{status:error});};
   await assert.rejects(()=>a.request('/api/billing',{method:'PUT',body:'{}'}));assert.equal(calls,1);
  }
 }finally{globalThis.fetch=original;}
});
