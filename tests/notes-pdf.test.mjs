import test from 'node:test';
import assert from 'node:assert/strict';
import {documentContent,renderPdfPages} from '../notes-pdf.mjs';

test('PDF input retains original and includes all locally rendered form pages in order',async()=>{
  const pdf={name:'synthetic.pdf',mime:'application/pdf',dataUrl:'data:application/pdf;base64,JVBERi0='};
  const pages=['data:image/png;base64,cGFnZTE=','data:image/png;base64,cGFnZTI='];
  const content=await documentContent([pdf],async data=>{assert.equal(data,pdf.dataUrl);return pages;});
  assert.deepEqual(content[0],{type:'input_file',filename:pdf.name,file_data:pdf.dataUrl});
  assert.deepEqual(content.filter(c=>c.type==='input_image').map(c=>c.image_url),pages);
  assert.equal(JSON.parse(content[1].text).renderedPages,2);
});
test('render failures and excessive batches never silently fall back to incomplete PDF preview',async()=>{
  const pdf={name:'synthetic.pdf',mime:'application/pdf',dataUrl:'synthetic'};
  await assert.rejects(documentContent([pdf],async()=>{throw new Error('renderer unavailable');}),/renderer unavailable/);
  await assert.rejects(documentContent([pdf],async()=>[]),/limit/);
  await assert.rejects(documentContent([pdf,pdf],async()=>Array(16).fill('page')),/limit/);
  await assert.rejects(renderPdfPages('data:application/pdf;base64,eHl6'),/Invalid/);
});
test('image sources remain unchanged and do not invoke PDF rendering',async()=>{
  assert.deepEqual(await documentContent([{mime:'image/png',dataUrl:'image'}],async()=>{throw new Error('unexpected');}),[{type:'input_image',image_url:'image'}]);
});
