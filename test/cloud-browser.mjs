import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const dist=await mkdtemp(join(tmpdir(),'doorway-cloud-'));
const api='https://example.invalid/rest/rpc/doorway_guest';
const token='a'.repeat(64);
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://localhost').pathname;
  if(!/^\/[a-z.-]*$/.test(path))throw Error('unexpected path');
  const file=path.slice(1)||'index.html';
  const body=await readFile(join(dist,file));
  res.setHeader('content-type',file.endsWith('.mjs')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');
  res.end(body);
 }catch{res.writeHead(404).end();}
});
let browser;
try{
 execFileSync(process.execPath,['scripts/build-static.mjs',dist],{env:{...process.env,
  AMPLIFY_BACKEND_URL:'https://example.invalid',AMPLIFY_BACKEND_PUBLISHABLE_KEY:'fixture'}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{});
 let revision=1,blocked=false;
 const contexts=await Promise.all([browser.newContext(),browser.newContext()]);
 const opened=await Promise.all(contexts.map(async ctx=>{
  await ctx.route(api,async route=>{
   const req=route.request();
   assert.equal(req.method(),'POST');
   assert.equal(req.postDataJSON().p_token,token);
   if(blocked)return route.abort();
   return route.fulfill({json:[{revision,updated_at:'2026-12-20T18:49:00Z',snapshot:{
    venue:'Test cinema',routes:'Toilet: Main lift',needs:'Toilet',start:'18:30',
    published:revision===1?[]:['Main lift'],appliedExpiry:[]}}]});
  });
  const page=await ctx.newPage();
  await page.goto(base+'/lab-ticket.html#ticket='+token+'&arrival=19');
  await page.locator('#ticket-status').getByText(/Yes —/).waitFor({timeout:6000});
  return page;
 }));
 revision=2;
 await Promise.all(opened.map(page=>page.locator('#ticket-status').getByText(/No —/).waitFor({timeout:15000})));
 assert.ok(opened.every(page=>page.url().endsWith(token)));
 blocked=true;
 await opened[0].locator('#ticket-status').getByText(/Venue updates aren’t available/).waitFor({timeout:12000});
 const bundled=await contexts[0].newPage();
 await bundled.route('https://example.invalid/**',route=>route.abort());
 await bundled.goto(base);
 await bundled.getByRole('button',{name:'Play the rehearsal'}).click();
 await bundled.getByRole('heading',{name:'One lift, two routes'}).waitFor();
 assert.match(await bundled.locator('#phone-organiser').innerText(),/Main lift out/);
 console.log('PASS: bundled cloud client, two isolated guest contexts, same URL, service failure, bundled rehearsal.');
}finally{await browser?.close();server.close();await rm(dist,{recursive:true,force:true});}
