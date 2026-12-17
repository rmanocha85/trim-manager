import {readFile,open,rename,unlink} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {validateTmg} from './public/tmg-data.mjs';

export async function readTmgFile(filename) {
  const bytes = await readFile(filename);
  return {roster:validateTmg(JSON.parse(bytes.toString('utf8'))),etag:createHash('sha256').update(bytes).digest('hex')};
}
export async function writeTmgFile(filename,expected,update) {
  const conflict = () => Object.assign(Error('TMG changed. Reload before trying again.'),{status:409});
  const lockName = filename+'.import-lock';
  const lock = await open(lockName,'wx').catch(e=>{throw e.code==='EEXIST'?conflict():e;});
  const temp = filename+'.'+randomUUID()+'.tmp';
  try {
    const current = await readTmgFile(filename);
    if (!expected || current.etag !== expected) throw conflict();
    const next = validateTmg(update(current.roster));
    const out = await open(temp,'wx');
    try { await out.writeFile(JSON.stringify(next,null,2)+'\n'); await out.sync(); }
    finally { await out.close(); }
    if ((await readTmgFile(filename)).etag !== expected) throw conflict();
    await rename(temp,filename);
    const saved = await readTmgFile(filename);
    if (JSON.stringify(saved.roster)!==JSON.stringify(next)) throw conflict();
    return saved;
  } finally {
    await unlink(temp).catch(()=>{});
    await lock.close();
    await unlink(lockName);
  }
}
