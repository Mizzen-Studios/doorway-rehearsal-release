import assert from 'node:assert/strict';

export async function checkProposalCopy(browser,entryUrl){
 const context=await browser.newContext(), desk=await context.newPage(), guest=await context.newPage();
 context.setDefaultTimeout(7000);
 try{
  await desk.goto(entryUrl);
  const click=name=>desk.getByRole('button',{name,exact:true}).click();
  const check=name=>desk.getByRole('checkbox',{name,exact:true});
  await click('Create local guest ticket');
  const link=desk.locator('#guest-link');
  await link.waitFor();
  const href=await link.getAttribute('href');
  await guest.goto(new URL(href,desk.url()).href);
  const revision=guest.locator('#guest-revision');
  await revision.filter({hasText:/1/}).waitFor();
  const original=await revision.innerText();
  await desk.getByText('Find failures that defeat the fallback together',{exact:true}).click();
  await desk.locator('#pair-choice').selectOption({label:'Main lift + Side door → no route to Classroom'});
  await desk.locator('#fallback-checks').fill('New ramp\nRamp attendant');
  await click('Compare with proposed fallback');
  await click('Rehearse this proposal');
  await check('New ramp').check();
  await click('Copy proposal to draft');
  assert.equal(await check('New ramp').isChecked(),false);
  assert.equal(await check('Ramp attendant').isChecked(),false);
  await check('New ramp').check();
  assert.match(await desk.locator('#impact').innerText(),/Classroom/);
  await check('Ramp attendant').check();
  assert.equal(await link.getAttribute('href'),href);
  await guest.reload();
  await revision.filter({hasText:original}).waitFor();
  await click('Apply to this practice ticket');
  await desk.getByText('Applied to the same local guest link · Revision 2.',{exact:true}).waitFor({timeout:7000});
  await revision.filter({hasText:/Revision 2 · updated \d{2}:\d{2}$/}).waitFor({timeout:7000});
  await guest.getByText('Use minutes after event start instead',{exact:true}).click();
  await guest.getByRole('slider').fill('1');
  assert.equal(await link.getAttribute('href'),href);
  assert.equal(guest.url(),new URL(href,desk.url()).href);
  assert.match(await guest.locator('body').innerText(),/New ramp.*Ramp attendant/);
 }finally{await context.close();}
}
