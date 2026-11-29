import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {access,mkdtemp,writeFile,readFile,readdir,rm,chmod} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const execute=promisify(execFile);
async function binary(name){
  const file=name+(process.platform==='win32'?'.exe':'');
  const directories=[process.env.TRIM_PDFTOOLS_DIR,path.resolve(path.dirname(process.execPath),'../..','native','poppler','Library','bin'),path.join(os.homedir(),'.cache','codex-runtimes','codex-primary-runtime','dependencies','native','poppler','Library','bin')].filter(Boolean);
  for(const directory of directories){const bundled=path.join(directory,file);try{await access(bundled);return bundled;}catch{}}
  return file;
}

// Render the original without editing or flattening it. Some PDF ingestion
// services omit AcroForm appearances, including clinically important selections.
export async function renderPdfPages(dataUrl){
  if(!/^data:application\/pdf;base64,[A-Za-z0-9+/=]+$/.test(dataUrl))throw new Error('Invalid PDF source.');
  const bytes=Buffer.from(dataUrl.split(',')[1],'base64');
  if(bytes.length>10*1024*1024||!bytes.subarray(0,5).equals(Buffer.from('%PDF-')))throw new Error('Invalid PDF source.');
  const directory=await mkdtemp(path.join(os.tmpdir(),'trim-pdf-'));
  try{
    await chmod(directory,0o700);
    const source=path.join(directory,'source.pdf'),prefix=path.join(directory,'page');
    await writeFile(source,bytes,{mode:0o600});
    const options={windowsHide:true,timeout:60000,maxBuffer:1024*1024};
    const {stdout}=await execute(await binary('pdfinfo'),[source],options);
    const count=Number(stdout.match(/^Pages:\s+(\d+)/m)?.[1]);
    if(!Number.isInteger(count)||count<1||count>30)throw new Error('PDF rendering requires 1–30 pages. Split a longer source before import.');
    await execute(await binary('pdftoppm'),['-png','-scale-to','1800',source,prefix],options);
    const files=(await readdir(directory)).filter(f=>/^page-\d+\.png$/.test(f)).sort((a,b)=>Number(a.match(/\d+/)[0])-Number(b.match(/\d+/)[0]));
    if(files.length!==count)throw new Error('PDF rendering did not produce every page.');
    const pages=[];let total=0;
    for(const file of files){const image=await readFile(path.join(directory,file));total+=image.length;if(total>20*1024*1024)throw new Error('Rendered PDF exceeds the image limit. Split the source before import.');pages.push('data:image/png;base64,'+image.toString('base64'));}
    return pages;
  }catch(e){if(e.code==='ENOENT')throw new Error('PDF page renderer is unavailable. The original is retained; restore Poppler before retrying.');throw e;}
  finally{
    const resolved=path.resolve(directory);
    if(path.dirname(resolved)!==path.resolve(os.tmpdir())||!path.basename(resolved).startsWith('trim-pdf-'))throw new Error('Unexpected PDF temporary directory; retained for inspection.');
    await rm(resolved,{recursive:true,force:true});
  }
}

export async function documentContent(documents,render=renderPdfPages){
  const content=[];let pageCount=0;
  for(const d of documents){
    if(d.mime==='text/plain'){content.push({type:'input_text',text:JSON.stringify({sourceDocument:d.name,content:Buffer.from(d.dataUrl.split(',')[1],'base64').toString('utf8')})});continue;}
    if(d.mime!=='application/pdf'){content.push({type:'input_image',image_url:d.dataUrl});continue;}
    const pages=await render(d.dataUrl);
    if(!pages.length||((pageCount+=pages.length)>30))throw new Error('Document batch exceeds the 30-page rendering limit. Split the batch before import.');
    content.push({type:'input_file',filename:d.name,file_data:d.dataUrl});
    content.push({type:'input_text',text:JSON.stringify({sourceFile:d.name,renderedPages:pages.length,note:'The following images are local Poppler renders of every page of this same original PDF, including form fields and annotation appearances. Inspect these images for completed checkbox selections and populated fields; the generic PDF preview may omit them. Do not infer selections from field names alone.'})});
    for(const page of pages)content.push({type:'input_image',image_url:page});
  }
  return content;
}
