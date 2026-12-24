import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';

const dir=await mkdtemp(join(tmpdir(),'doorway-controls-'));
const token='b'.repeat(64), base='https://rehearsal.invalid/';
const snapshot={venue:'Demo cinema',start:'18:30',routes:'Screen: Lift',needs:'Screen',published:[]};
let browser;
try{
 execFileSync(process.execPath,['scripts/build-static.mjs',dir],{env:{...process.env,
  AMPLIFY_BACKEND_URL:'https://backend.invalid',AMPLIFY_BACKEND_PUBLISHABLE_KEY:'fixture',
  DOORWAY_DEMO_GUEST_URL:base+'lab-ticket.html#ticket='+token}});
 browser=await chromium.launch(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{});
 const ctx=await browser.newContext({viewport:{width:360,height:640}});
 ctx.setDefaultTimeout(5000);
 await ctx.route(base+'**',async route=>{
  const file=new URL(route.request().url()).pathname.slice(1)||'index.html';
  if(!/^[a-z.-]+$/.test(file))return route.abort();
  await route.fulfill({contentType:file.endsWith('.mjs')?'text/javascript':file.endsWith('.css')?'text/css':'text/html',
   body:await readFile(join(dir,file))});
 });
 let reads=0;
 await ctx.route('https://backend.invalid/**',route=>{
  if(!route.request().url().endsWith('/rest/rpc/doorway_guest'))return route.abort();
  assert.equal(route.request().postDataJSON().p_token,token);reads++;
  return route.fulfill({json:[{revision:4,snapshot,updated_at:'2026-12-21T09:15:00Z'}]});
 });
 const page=await ctx.newPage();
 await page.goto(base);
 assert.equal(await page.isVisible('#close-link'),false);
 const popup=ctx.waitForEvent('page');
 await page.click('#demo-link');
 const guest=await popup;
 await guest.locator('#ticket-status').filter({hasText:/18:30.*Yes —/}).waitFor();
 assert.ok(reads);
 assert.match(await guest.innerText('#guest-revision'),/Revision 4 · updated \d\d:\d\d/);
 await guest.getByRole('button',{name:'Check arrival only',exact:true}).waitFor();
 await guest.close();
 await page.click('#audit-jump');
 assert.ok(await page.locator('#pre-event-audit').evaluate(el=>el.open));
 // Simulate only the organiser adapter. SQL permissions are tested separately.
 await page.route('**/cloud-runtime.mjs',route=>route.fulfill({contentType:'text/javascript',body:`
  window.closedTickets=[];
  export function organiser(){
   return {active:true,async publish(prior,snapshot){
    if(snapshot===null){
     if(window.refuse)throw Error('offline');
     window.closedTickets.push(prior.id);
    }
    return {cloud:true,id:prior?.id||crypto.randomUUID(),revision:1};
   }};
  }`}));
 await page.reload();
 await page.click('#guided-create');
 await page.click('#guided-close');
 await page.click('#play-rehearsal');
 await page.click('#guided-next');await page.click('#guided-next');
 assert.ok(await page.isVisible('#guided-result'));
 assert.match(await page.innerText('#guided-ticket'),/18:50/);
 await page.click('#share');await page.click('#close-link');
 await page.click('#share');
 await page.evaluate(()=>window.refuse=true);
 await page.selectOption('#sample','arts');
 await page.getByText(/Could not confirm closure/).waitFor();
 assert.equal(await page.inputValue('#sample'),'learning');
 assert.ok(await page.isVisible('#close-link'));
 await page.evaluate(()=>window.refuse=false);
 await page.selectOption('#sample','arts');
 await page.waitForSelector('#close-link',{state:'hidden'});
 await page.click('#share');
 await page.waitForSelector('#close-link');
 await page.setInputFiles('#import',{name:'example.json',mimeType:'application/json',
  buffer:Buffer.from(JSON.stringify({...snapshot,version:1,down:[]}))});
 await page.locator('#place').filter({hasText:'Demo cinema'}).waitFor();
 assert.equal(new Set(await page.evaluate(()=>window.closedTickets)).size,4);
 console.log('PASS: pinned guest, default verdict, audit, final result, explicit closure, failure retention, switch and import.');
}finally{await browser?.close();await rm(dir,{recursive:true,force:true});}
