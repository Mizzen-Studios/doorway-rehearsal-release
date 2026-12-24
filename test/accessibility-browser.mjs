import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'0'}});
const base=String((await once(server.stdout,'data'))[0]).trim();
let browser;
try{
 browser=await chromium.launch(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{});
 const desk=await (await browser.newContext({viewport:{width:320,height:568},reducedMotion:'reduce'})).newPage();
 await desk.goto(base+'/lab.html');
 await desk.keyboard.press('Tab');
 assert.equal(await desk.locator(':focus').innerText(),'Skip to content');
 await desk.keyboard.press('Tab');
 assert.equal(await desk.locator(':focus').getAttribute('id'),'play-rehearsal');
 await desk.keyboard.press('Enter');
 assert.equal(await desk.locator(':focus').getAttribute('id'),'guided-title');
 await desk.getByRole('button',{name:'Create this cinema’s guest ticket'}).click({timeout:5000});
 await desk.locator('#guided-link').waitFor({timeout:5000});
 const href=await desk.locator('#guided-link').getAttribute('href');
 const guest=await (await browser.newContext({viewport:{width:320,height:568},reducedMotion:'reduce'})).newPage();
 await guest.goto(new URL(href,base).href);
 guest.setDefaultTimeout(5000);
 await guest.locator('#clock-arrival').fill('18:50');
 await guest.getByRole('button',{name:'Check clock time',exact:true}).click();
 assert.ok(await guest.locator('#ticket-status').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
 for(const [name,page] of [['organiser',desk],['guest',guest]]){
  const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
  assert.deepEqual(result.violations.map(({id,nodes})=>({id,targets:nodes.map(n=>n.target)})),[],name);
  assert.equal(await page.evaluate(()=>matchMedia('(prefers-reduced-motion:reduce)').matches),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.setViewportSize({width:640,height:720});
  await page.evaluate(()=>{document.documentElement.style.zoom='2';});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 }
 await guest.context().setOffline(true);
 await guest.getByText(/You’re offline/).waitFor({timeout:4500});
 assert.equal(await guest.locator('#journey li').count(),0);
 console.log('PASS: axe WCAG tags, keyboard start/focus, 320px reflow, 200% CSS zoom, reduced-motion mode, offline directions cleared.');
}finally{await browser?.close();server.kill();}
