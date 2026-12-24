import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
test('withdrawal survives restart and unreadable state does not fall back to checked routes',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'doorway-test-')), file=join(dir,'state.json');
 let server;
 const start=(port)=>spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:port,DOORWAY_STATE_FILE:file},stdio:['ignore','pipe','ignore']});
 const stop=async()=>{const exit=once(server,'exit');server.kill();await exit;server=null;};
 const ready=async()=>String((await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('startup failed');})]))[0]).trim();
 try{
  server=start('0');const url=await ready(), port=new URL(url).port;
  const send=await fetch(url+'/desk',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'withdraw'})});
  assert.equal(send.status,200);const withdrawn=await (await fetch(url+'/status')).json();
  assert.equal(withdrawn.rev,12);assert.deepEqual(withdrawn.readings.map(r=>r.status),['unknown','unknown','checked']);
  await stop();
  server=start(port);assert.equal(await ready(),url);
  assert.deepEqual(await (await fetch(url+'/status')).json(),withdrawn);
  await stop();
  await writeFile(file,'{invalid');
  server=start(port);const [code]=await once(server,'exit');assert.equal(code,1);server=null;
 }finally{if(server?.exitCode===null)await stop();await rm(dir,{recursive:true,force:true});}
});
