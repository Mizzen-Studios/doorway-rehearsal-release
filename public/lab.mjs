import {preEventAudit} from './lab-model.mjs';
import {mountCloud,cloudConfigured} from './cloud.mjs';
let cloud;
mountCloud().then(value=>{cloud=value;});
import {examples,buildPlan,parseFixture,assess,compareTrip,contrast,singleFailures,pairedFailures,testFallback,prepareFallbackDraft,readReplay,recoveryPlans,atMinute,clockOffset,venueClock,replyForState,auditNotice,routeCutoffs,draftArrivalEffects,guidedFrame,guidedFallback} from './lab-model.mjs';
const $=id=>document.getElementById(id);
function element(tag,txt,cls){const node=document.createElement(tag);if(txt!==undefined)node.textContent=txt;if(cls)node.className=cls;return node;}
let fixture,input,appliedFixture,appliedInput,down,published,revision,incident,baseline,minute,expiry,appliedExpiry,notice;
let draftReply=null,appliedReply=null;
let borrowedTicket=null,shared=null,busy=false,generation=0,guestUpdateUnconfirmed=false;
function shareUI(){
 $('share').disabled=busy;
 $('close-link').hidden=!shared?.cloud;
 $('close-link').disabled=busy;
 $('sample').disabled=$('import').disabled=busy;
 $('guest-link').textContent=shared?.cloud?'Open online guest ticket (new tab)':'Open local guest ticket (new tab)';
 $('guest-link').hidden=!shared;
 $('share').hidden=!!shared;
 if(shared)$('guest-link').href=ticketLink(shared);
}
function message(text){$('feedback').textContent=text;}
function addButton(parent,title,action){const button=element('button',title,'secondary');button.type='button';button.onclick=action;parent.append(button);return button;}
function labelled(parent,title,value,type='text'){
 const label=element('label',title), field=element('input');
 field.type=type;
 if(type==='checkbox')field.checked=value;else{field.value=value;field.maxLength=64;}
 label.append(field);parent.append(label);return field;
}
function refreshCheckNames(){
 const names=new Set([...$('plan-builder').querySelectorAll('[data-check]')].map(field=>field.value.trim()).filter(Boolean));
 $('known-checks').replaceChildren(...[...names].map(name=>{const option=element('option');option.value=name;return option;}));
}
function addRoute(group,checks=[''],focus=false){
 const routes=group.querySelector('.plan-routes'), route=element('fieldset','','plan-route');
 const legend=element('legend');route.append(legend);routes.append(route);
 const rows=element('div','','plan-checks');route.append(rows);
 function addCheck(value,move){
  const line=element('div','','plan-check');
  const field=labelled(line,'Route check',value);field.dataset.check='';field.setAttribute('list','known-checks');field.oninput=refreshCheckNames;
  addButton(line,'Remove check',()=>{if(rows.children.length>1){line.remove();refreshCheckNames();route.querySelector('input').focus();}});
  rows.append(line);if(move)field.focus();
 }
 checks.forEach(value=>addCheck(value,false));
 addButton(route,'Add check',()=>{if(rows.children.length<8)addCheck('',true);});
 addButton(route,'Remove route',()=>{if(routes.children.length>1){route.remove();number();refreshCheckNames();routes.querySelector('input').focus();}});
 function number(){[...routes.children].forEach((r,i)=>r.querySelector('legend').textContent='Route '+(i+1));}
 number();if(focus)route.querySelector('input').focus();
}
function addDestination(name='',paths=[['']],required=false,focus=false){
 const builder=$('plan-builder'), group=element('fieldset','','plan-destination');
 group.append(element('legend',name||'New destination'));
 const label=labelled(group,'Destination name',name);label.dataset.destination='';label.oninput=()=>group.querySelector('legend').textContent=label.value||'New destination';
 const need=labelled(group,'Guest must reach this destination',required,'checkbox');need.dataset.required='';
 group.append(element('div','','plan-routes'));builder.append(group);
 paths.forEach(path=>addRoute(group,path));
 addButton(group,'Add alternative route',()=>{if(group.querySelector('.plan-routes').children.length<6)addRoute(group,[''],true);});
 addButton(group,'Remove destination',()=>{if(builder.children.length>1){group.remove();refreshCheckNames();$('add-destination').focus();}});
 if(focus)label.focus();
}
$('add-destination').onclick=()=>{if($('plan-builder').children.length<12)addDestination('',[['']],false,true);};
$('clear-builder').onclick=()=>{
 if(!window.confirm('Start a blank plan in the editor? The current rehearsal stays until you apply.'))return;
 $('plan-text').open=false;$('plan-builder').replaceChildren();addDestination('',[['']],true,true);refreshCheckNames();
};
function visualInput(){
 const info={venue:$('venue').value,start:$('venue-start').value};
 return buildPlan(info,[...$('plan-builder').children].map(group=>({
  label:group.querySelector('[data-destination]').value,required:group.querySelector('[data-required]').checked,
  paths:[...group.querySelectorAll('.plan-route')].map(route=>[...route.querySelectorAll('[data-check]')].map(field=>field.value))
 })));
}
function editorInput(){
 if(!$('plan-text').open)return visualInput();
 return {venue:$('venue').value,start:$('venue-start').value,routes:$('route-plan').value,needs:$('required-plan').value};
}
$('plan-text').querySelector('summary').onclick=e=>{
 e.preventDefault();
 try{
  if($('plan-text').open){
   const draft=parseFixture(editorInput());
   $('plan-builder').replaceChildren();
   for(const [name,paths] of draft.destinations)addDestination(name,paths,draft.required.includes(name));
   refreshCheckNames();
  }else{
   const draft=visualInput();
   $('route-plan').value=draft.routes;$('required-plan').value=draft.needs;
  }
  $('plan-text').open=!$('plan-text').open;
  $('editor-error').textContent='';
 }catch(error){$('editor-error').textContent=error.message;}
};
let currentPlan;
async function closeOnline(){
 if(busy||!shared?.cloud)return false;
 busy=true;shareUI();drawDraft();
 try{
  await cloud.publish(shared,null);
  shared=borrowedTicket=null;
  $('guest-link').removeAttribute('href');
  $('share-status').textContent='Guest link closed. Guests can no longer read these routes.';
  return true;
 }catch{
  $('share-status').textContent='Could not confirm closure. Keep this plan open, check your sign-in and try again.';
  return false;
 }finally{busy=false;shareUI();drawDraft();drawAppliedNow();}
}
$('close-link').onclick=closeOnline;
async function load(data,key){
 if(busy||(shared?.cloud&&!await closeOnline())){
  $('sample').value=currentPlan;
  message('Plan unchanged. Finish the current request or close the online guest link first.');
  return false;
 }
 currentPlan=key;
 // A successful Lab publication replaces shared; never take back an edited ticket.
 if(borrowedTicket && shared===borrowedTicket && !guidedGuest){
  guidedGuest=shared;
  $('guided-share-status').textContent='The cinema drill is updating the guest link again.';
  showGuided();
 }else if(staticDrill&&shared&&!shared.cloud)retireBrowserTicket(shared.id);
 borrowedTicket=null;
 generation++;shared=null;guestUpdateUnconfirmed=false;$('share-status').textContent='';shareUI();
 ({fixture,input,down,published,baseline,minute,expiry,appliedExpiry,notice}=data);
 appliedFixture=fixture;appliedInput=input;
 draftReply=null;appliedReply=data.reply;
 $('apply-trip').open=false;
 $('notice-scope').value='arrival';
 $('apply-trip-buffer').value='0';
 $('apply-trip-fields').replaceChildren(...fixture.required.map(label=>{
  const row=element('label',label+' · travel minutes');
  const field=element('input');field.type='number';field.min='0';field.max='30';field.step='1';field.required=true;field.value='0';
  row.append(field);return row;
 }));
 $('custom-walkthrough').hidden=key!=='custom';
 $('custom-timeline').replaceChildren();
 $('custom-failure').replaceChildren(...[...fixture.dependencies].map(check=>element('option',check)));
 revision=data.revision;incident=examples[key]?.sampleDown;
 $('sample').value=key;
 $('place').textContent=fixture.venue;
 $('quick-original').textContent=baseline.size?'No original checks are assumed for a custom plan.':'Assumed baseline: all sample checks confirmed.';
 $('required').textContent='Guest needs: '+fixture.required.join(' and ');
 $('outage').hidden=!incident;
 $('minute').value=minute;$('desk-clock').value=venueClock(input.start,minute).slice(0,5);$('expiry-clock').value='';$('desk-clock-feedback').textContent='';$('expiry-feedback').textContent='';
 renderDraftPlan();
 drawDraft();drawTicket();renderNoticeEditor();
}
function renderDraftPlan(){
 $('venue').value=input.venue;$('venue-start').value=input.start;$('route-plan').value=input.routes;$('required-plan').value=input.needs;
 $('plan-builder').replaceChildren();
 for(const [name,paths] of fixture.destinations)addDestination(name,paths,fixture.required.includes(name));
 refreshCheckNames();
 $('custom-failure').replaceChildren(...[...fixture.dependencies].map(check=>element('option',check)));
 $('expiry-check').replaceChildren(...[...fixture.dependencies].map(check=>element('option',check)));
 $('reply-check').replaceChildren(...[...fixture.dependencies].map(check=>element('option',check)));
 $('checks').replaceChildren(...[...fixture.dependencies].map((check,index)=>{
  const label=element('label'), cb=element('input');cb.type='checkbox';cb.value=check;cb.setAttribute('aria-label',check);
  const state=element('span','','check-state');state.id='check-state-'+index;cb.setAttribute('aria-describedby',state.id);
  cb.addEventListener('change',()=>{if(cb.checked)down.delete(check);else down.add(check);drawDraft();});
  label.append(cb,' '+check,state);return label;
 }));
 $('matrix').replaceChildren(...singleFailures(fixture).map(({check,missing,changes})=>{
  const row=element('li'), button=element('button','Add failure: '+check,'secondary');
  button.onclick=()=>{down.add(check);drawDraft();$('impact').focus();};
  row.append(button,element('span',missing.length?'No route: '+missing.join(', '):changes.length?'Alternate route needed: '+changes.map(c=>c.label).join(', '):'No route changes'));
  return row;
 }));
 const {tested,pairs}=pairedFailures(fixture);
 $('pair-summary').textContent='Tested '+tested+' pairs. '+pairs.length+' defeat a fallback at one or more required destinations.';
 $('pair-controls').hidden=!pairs.length;
 $('pair-choice').replaceChildren(...pairs.map(({checks,missing},index)=>{
  const option=element('option',checks.join(' + ')+' → no route to '+missing.join(', '));option.value=index;return option;
 }));
 const clearFallback=()=>{
  $('fallback-result').textContent='';
  $('fallback-rehearse').hidden=true;
  $('fallback-rehearse').onclick=null;
  $('fallback-replay').hidden=true;
  $('fallback-verify-list').replaceChildren();
  $('fallback-replay-result').textContent='';
 };
 function choosePair(){
  const pair=pairs[Number($('pair-choice').value)];
  $('fallback-destination').replaceChildren(...(pair?.missing??[]).map(name=>element('option',name)));
  $('fallback-checks').value='';clearFallback();
 }
 $('pair-choice').onchange=choosePair;
 choosePair();
 $('fallback-test').oninput=event=>{if(!$('fallback-replay').contains(event.target))clearFallback();};
 $('fallback-test').onsubmit=e=>{
  e.preventDefault();
  clearFallback();
  const pair=pairs[Number($('pair-choice').value)];
  if(!pair)return;
  const destination=$('fallback-destination').value;
  const checks=$('fallback-checks').value.split('\n').map(check=>check.trim());
  const result=$('fallback-result');
  try{
   const {candidate,scenario,before,after,unavailable,assumed,restored}=testFallback(fixture,atMinute(down,expiry,minute),pair.checks,destination,checks);
   const verdict=missing=>missing.length?'No route to '+missing.join(' and '):'All required routes available';
   result.textContent='At '+venueClock(input.start,minute)+' venue time. Before: '+verdict(before)+'. With proposal: '+verdict(after)+'. '+
    (restored?destination+' is restored in this scenario. ':'The proposal does not restore '+destination+' in this scenario. ')+
    (unavailable.length?'Unavailable checks on proposed route: '+unavailable.join(', ')+'. ':'')+
    (assumed.length?'Assumed confirmed for this test only: '+assumed.join(', ')+'. ':'')+'Draft and guest ticket unchanged.';
   $('fallback-copy').onclick=()=>{
    if(busy)return;
    try{
     ({input,fixture,down,expiry}=prepareFallbackDraft(input,down,expiry,pair.checks,destination,checks));
     renderDraftPlan();drawDraft();
     message('Proposal copied to draft. New checks are unconfirmed. Guest ticket unchanged until Apply.');
     $('impact').focus();
    }catch(error){result.textContent=error.message;}
   };
   $('fallback-rehearse').hidden=false;
   $('fallback-rehearse').onclick=()=>{
    const unconfirmed=new Set([...scenario,...assumed]);
    const render=()=>{
     const {rows}=assess(candidate,unconfirmed);
     $('fallback-replay-result').textContent=candidate.required.map(name=>{
      const row=rows.find(row=>row.label===name);
      return name+': '+(row.active<0?'no confirmed route':row.options[row.active].path.join(' → '))+'.';
     }).join(' ');
    };
    $('fallback-replay-scope').textContent='At '+venueClock(input.start,minute)+' venue arrival, with '+pair.checks.join(' and ')+' failed. Existing draft failures and cutoffs still apply. Nothing here changes the draft or guest ticket.';
    $('fallback-verifications').hidden=!assumed.length;
    $('fallback-verify-list').replaceChildren(...assumed.map(check=>{
     const label=element('label'), box=element('input');box.type='checkbox';
     box.onchange=()=>{if(box.checked)unconfirmed.delete(check);else unconfirmed.add(check);render();};
     label.append(box,' '+check);return label;
    }));
    $('fallback-replay').hidden=false;
    render();
    $('fallback-replay-title').focus();
   };

  }catch(error){result.textContent=error.message;}
 };
 $('stage-pair').onclick=()=>{
  const pair=pairs[Number($('pair-choice').value)];
  if(!pair)return;
  for(const check of pair.checks)down.add(check);
  drawDraft();$('impact').focus();
 };
}
function open(input,key='custom'){
 const unchecked=key==='custom'?[...parseFixture(input).dependencies]:[];
 return load(readReplay({version:1,...input,down:unchecked,published:unchecked,baseline:unchecked}),key);
}
function recoveryAction(check){
 const expired=expiry.has(check)&&minute>=expiry.get(check), unconfirmed=down.has(check);
 return (expired?(unconfirmed?'Confirm and renew ': 'Renew expired check: '):'Confirm ')+check;
}
function openRenewal(check){
 $('expiry-settings').open=true;
 $('expiry-check').value=check;
 $('expiry-clock').value='';
 $('expiry-minute').value=minute<120?Math.min(minute+15,120):'';
 $('expiry-minute').focus();
}
function showCustomWalkthrough(){
 if($('custom-walkthrough').hidden)return;
 const verdict=missing=>missing.length?missing.join(' and ')+' unconfirmed':'all required routes confirmed';
 const at=(checks,cutoffs,when,plan=fixture)=>assess(plan,atMinute(checks,cutoffs,when)).missing;
 const baselineReady=at(published,appliedExpiry,0,appliedFixture).length===0;
 $('custom-baseline').textContent=shared?'Keep the practice guest tab open. It shows only what you apply.':baselineReady?'Open a guest ticket below. The applied baseline covers all required destinations at event start.':'Confirm the checks you want to start with, then Apply and open the guest ticket below.';
 const check=$('custom-failure').value;
 $('custom-stage').disabled=busy||!check||down.has(check);
 const clock=when=>venueClock(input.start,when);
 const status='At '+clock(minute)+' venue time. Draft: '+verdict(at(down,expiry,minute))+'. Applied ticket: '+verdict(at(published,appliedExpiry,minute,appliedFixture))+'.';
 if($('custom-comparison').textContent!==status)$('custom-comparison').textContent=status;
 const timeline=routeCutoffs(appliedFixture,published,appliedExpiry);
 const note=timeline.length?'Applied ticket · revision '+(shared?.revision??revision)+'. These checks use venue arrival only. In the guest tab, add time to reach each destination if needed. Directions can change without a new update.':'No applied cutoff changes a required destination yet.';
 $('custom-boundary').textContent=note;
 const items=timeline.map(({minute:cutoff,changes})=>{
  const item=element('li'), title=clock(cutoff)+' — '+changes.map(({label,after})=>label+(after<0?' loses confirmation':' changes route')).join('; ');
  item.append(element('strong',title),element('p',clock(cutoff-1)+' — '+verdict(at(published,appliedExpiry,cutoff-1,appliedFixture))+'. '+clock(cutoff)+' — '+verdict(at(published,appliedExpiry,cutoff,appliedFixture))+'.'));
  const details=element('ul');
  for(const {label,before,after} of changes){
   const paths=fixture.destinations.get(label);
   details.append(element('li',label+': '+paths[before].join(' → ')+' becomes '+(after<0?'unconfirmed':paths[after].join(' → '))+'.'));
  }
  item.append(details);
  if(shared){
   const links=element('div',undefined,'lab-actions');
   for(const when of [cutoff-1,cutoff]){
    const link=element('a','Check '+clock(when)+' on guest ticket (new tab)');
    link.href=ticketLink(shared)+'&'+'arrival='+when;link.target='_blank';link.rel='noopener';
    links.append(link);
   }
   item.append(links);
  }
  return item;
 });
 const list=$('custom-timeline');
 if(items.length!==list.children.length||items.some((item,i)=>!item.isEqualNode(list.children[i])))list.replaceChildren(...items);

}
$('custom-failure').onchange=showCustomWalkthrough;
$('custom-expiry').onclick=()=>{
 $('expiry-settings').open=true;
 $('expiry-check').focus();
};
$('custom-stage').onclick=()=>{
 const check=$('custom-failure').value;
 if(!fixture.dependencies.has(check)||busy)return;
 down.add(check);drawDraft();$('custom-comparison').tabIndex=-1;$('custom-comparison').focus();
};
function readTripTiming(){
 const fields=[...$('apply-trip-fields').querySelectorAll('input')];
 const buffer=$('apply-trip-buffer');
 const transfers=new Map(fields.map((field,i)=>[fixture.required[i],field.valueAsNumber]));
 const through=minute+buffer.valueAsNumber;
 return {transfers,through,valid:[buffer,...fields].every(field=>field.validity.valid),
  inWindow:through+Math.max(0,...transfers.values())<=120};
}
function drawApplyTrip(){
 const trip=readTripTiming(), {transfers,through,valid,inWindow}=trip;
 const result=$('apply-trip-result'), clock=when=>venueClock(input.start,when);
 const arrivalOnly=through===minute&&[...transfers.values()].every(value=>value===0);
 const nodes=[element('p','Venue arrival: '+clock(minute)+' venue time'+(arrivalOnly?' (arrival only).':'.'))];
 if(!valid)nodes.push(element('p','Enter whole minutes from 0 to 30 for travel and allowance.'));
 else if(!inWindow)nodes.push(element('p','This trip extends beyond the rehearsal window. Routes are not confirmed for the whole trip.'));
 else{
  // A whole-trip notice audit with zero times also checks exactly the arrival.
  const matchingNotice=notice&&(arrivalOnly||$('notice-scope').value==='trip');
  const {rows,currentMissing,draftMissing}=compareTrip(fixture,
   {down:published,expiry:appliedExpiry,fixture:appliedFixture},{down,expiry},trip,matchingNotice?notice.claims:null);
  const verdict=missing=>missing.length?'unconfirmed: '+missing.join(', '):'all required routes confirmed';
  nodes.push(element('p','Current ticket: '+verdict(currentMissing)+'. After Apply: '+verdict(draftMissing)+'.'));
  if(!rows.some(row=>row.changed))nodes.push(element('p','No required route or cutoff changes at these times.'));
  const blockers=checks=>checks.map(({check,until})=>check+(until===null?' unconfirmed':' expired at '+clock(until))).join('; ');
  const route=({path,limits,blocked})=>path
   ?path.join(' → ')+(limits.length?' · '+limits.map(c=>c.check).join(' and ')+' valid before '+clock(limits[0].until):'')
   :'No confirmed route'+(blocked.length?' · '+blockers(blocked):'');
  for(const {label,at,from,to,displaced,restored,noticePath,staleBefore,staleAfter} of rows){
   const row=element('div',undefined,'apply-route'), comparison=element('dl');
   row.append(element('h4',label+' · '+clock(at)));
   for(const [name,detail,previous] of [['Current ticket',from,restored],['After Apply',to,displaced]]){
    const side=element('div');
    side.append(element('dt',name),element('dd',route(detail)+(previous.length?' · '+blockers(previous):'')));
    comparison.append(side);
   }
   row.append(comparison);
   if(noticePath)row.append(element('p','Manual notice lists '+noticePath.join(' → ')+'; that route is unconfirmed '+(staleBefore&&staleAfter?'both now and after Apply':staleBefore?'on the current ticket':'after Apply')+'. The notice is not updated by Apply.'));
   nodes.push(row);
  }
 }
 if(nodes.length!==result.children.length||nodes.some((node,i)=>!node.isEqualNode(result.children[i])))result.replaceChildren(...nodes);
}
$('apply-trip').oninput=()=>{drawApplyTrip();drawNotice();};
$('notice-scope').onchange=()=>{drawApplyTrip();drawNotice();};
function drawApplyReview(){
 const effects=draftArrivalEffects(fixture,published,appliedExpiry,down,expiry,appliedFixture);
 const clock=when=>venueClock(input.start,when);
 const summary=effects.length
  ?effects.length+' changed arrival '+(effects.length===1?'window.':'windows.')
  :'No required routes would change within the rehearsal window.'+(draftReply?' The staged reply can still update the ticket.':'');
 const status=$('apply-review-summary');
 if(status.textContent!==summary)status.textContent=summary;
 const windows=effects.map(({from,until,changes})=>{
  const item=element('li'), window=until===from+1?'At '+clock(from):clock(from)+(until===121?' through '+clock(120):' to before '+clock(until));
  item.append(element('strong',window+' venue time'));
  for(const {label,before,after} of changes){
   const route=(index,plan)=>index<0?'No confirmed route':plan.destinations.get(label)[index].join(' → ');
   const row=element('div',undefined,'apply-route');
   row.append(element('h4',label));
   const comparison=element('dl');
   for(const [name,index] of [['Current ticket',before],['After Apply',after]]){
    const side=element('div');
    side.append(element('dt',name),element('dd',route(index,name==='Current ticket'?appliedFixture:fixture)));
    comparison.append(side);
   }
   row.append(comparison);item.append(row);
  }
  return item;
 });
 const preview=$('apply-review-windows');
 if(windows.length!==preview.children.length||windows.some((item,i)=>!item.isEqualNode(preview.children[i])))preview.replaceChildren(...windows);
}
function drawDraft(){
 // A new draft state invalidates the captured arrival and failure snapshot.
 if(!$('fallback-rehearse').hidden){
  $('fallback-test').dispatchEvent(new Event('input'));
 }
 $('fallback-result').textContent='';
 for(const cb of $('checks').querySelectorAll('input')){
  cb.checked=!down.has(cb.value);
  const expired=expiry.has(cb.value)&&minute>=expiry.get(cb.value);
  cb.parentElement.querySelector('.check-state').textContent=expired?' — expired at arrival':'';
 }
 $('minute-label').textContent=venueClock(input.start,minute)+' venue time · '+(minute?'+'+minute+' min after event start':'event start');
 const current=atMinute(published,appliedExpiry,minute), draft=atMinute(down,expiry,minute);
 const diff=contrast(fixture,draft,current,appliedFixture), {missing,rows}=assess(fixture,draft);
 $('expiry-list').replaceChildren(...[...expiry].map(([check,until])=>element('li',check+' — valid before +'+until+' min'+(minute>=until?' (expired)':''))));
 $('impact').tabIndex=-1;
 $('impact').textContent=(diff.length?diff.length+(diff.length===1?' destination changes. ':' destinations change. '):'No destination changes. ')+(missing.length?'Still unresolved: '+missing.join(', ')+'.':'All required destinations have a route in this rehearsal.');
 const unrenewable=new Set(minute===120?[...expiry.keys()]:[]);
 const actionable=options=>options.filter(o=>!o.path.some(check=>unrenewable.has(check)));
 const changed=diff.map(({label,after})=>{
  const row=rows.find(r=>r.label===label);
  const summary=after>=0?'Use '+row.options[after].path.join(' + '):'No confirmed route';
  const recovery=actionable(row.options).filter(o=>o.blocked.length).map(o=>o.blocked.map(recoveryAction).join(' and '));
  return element('li',label+' — '+summary+(after<0&&recovery.length?'. To restore: '+recovery.join(' OR ')+'.':''));
 });
 const unresolved=rows.filter(row=>row.active<0&&!diff.some(d=>d.label===row.label));
 for(const row of unresolved){
  const alternatives=actionable(row.options).map(o=>o.blocked.map(recoveryAction).join(' and '));
  changed.push(element('li',row.label+' — Still unconfirmed. '+(alternatives.length?'To restore: '+alternatives.join(' OR ')+'.':'No route can be restored at this rehearsal minute.')));
 }
 $('quick-draft').textContent=decision(missing);
 const recovery=$('recovery');recovery.replaceChildren();
 if(missing.length){
  const {plans,truncated}=recoveryPlans(fixture,draft,256,unrenewable);
  const list=element('ul');
  for(const plan of plans){
   const scenario=new Set(draft);plan.forEach(check=>scenario.delete(check));
   const li=element('li'), routes=element('ul');
   li.append(element('strong',plan.map(recoveryAction).join(' · ')));
   for(const check of plan.filter(check=>expiry.has(check)&&minute>=expiry.get(check))){
    const button=element('button','Set renewed expiry for '+check,'secondary');
    button.onclick=()=>openRenewal(check);
    li.append(button);
   }
   for(const row of assess(fixture,scenario).rows.filter(row=>fixture.required.includes(row.label))){
    routes.append(element('li',row.label+' via '+row.options[row.active].path.join(' → ')));
   }
   li.append(routes);list.append(li);
  }
  if(plans.length)recovery.append(element('strong',truncated?'Example sets of checks to restore the whole trip':'Smallest sets of checks to restore the whole trip'),list);
  if(!plans.length){
   recovery.append(element('p','No whole-trip recovery is possible at this arrival. A timed renewal cannot extend past the 120-minute rehearsal. Test an earlier arrival or add an alternative path.'));
  }
 }
 const list=element('ul');list.append(...changed);
 $('changes').replaceChildren(list);
 if(!replyForState(draftReply,fixture,down,expiry))draftReply=null;
 drawApplyReview();drawApplyTrip();
 $('reply-preview').textContent=draftReply?'Draft reply: '+draftReply.check+(draftReply.until===null?' remains unconfirmed.':' confirmed before '+venueClock(input.start,draftReply.until)+' venue time.')+' '+decision(missing):'No reply staged.';
 showCustomWalkthrough();
 $('export').disabled=fixture!==appliedFixture;
 $('export').title=fixture!==appliedFixture?'Apply the route plan before downloading a drill.':'';
 $('apply').disabled=busy||fixture===appliedFixture&&!draftReply&&down.size===published.size&&[...down].every(x=>published.has(x))&&expiry.size===appliedExpiry.size&&[...expiry].every(([check,until])=>appliedExpiry.get(check)===until);
}
function decision(missing){return missing.length?'Check before travelling. No confirmed route to '+missing.join(' or ')+'.':'All destinations for this trip have a route in the fictional plan.';}
function drawAppliedNow(missing=assess(appliedFixture,atMinute(published,appliedExpiry,minute)).missing){
 const clock=when=>venueClock(input.start,when);
 const next=routeCutoffs(appliedFixture,published,appliedExpiry).find(cutoff=>cutoff.minute>minute);
 const scope=shared
  ?'Last applied guest revision '+shared.revision+'. '+(shared.cloud?'Online guest link.':staticDrill?'Same browser profile only; keep this tab open.':'Local rehearsal link; guest connection not checked here.')
  :'Desk preview only · applied revision '+revision+'. '+(guestUpdateUnconfirmed?'Old guest link update unconfirmed.':'No guest ticket for this rehearsal.');
 const status=missing.length?'Check before travelling: no confirmed route to '+missing.join(' or ')+'.':'All required routes confirmed.';
 const change=next?'Next change at '+clock(next.minute)+' venue time: '+next.changes.map(({label,after})=>
  label+(after<0?' loses confirmation':' switches to '+appliedFixture.destinations.get(label)[after].join(' → '))).join('; ')+'.'
  :'No further changes to required routes in this rehearsal window.';
 for(const [id,value] of [['revision',scope],['status','At '+clock(minute)+' venue time (arrival only): '+status],['next',change]]){
  const line=$('applied-now-'+id);
  if(line.textContent!==value)line.textContent=value;
 }
}
function drawTicket(){
 const effective=atMinute(published,appliedExpiry,minute);
 const {rows,missing}=assess(appliedFixture,effective);
 drawAppliedNow(missing);
 $('revision').textContent='Practice ticket · Revision '+revision;
 $('ticket-status').textContent=decision(missing);
 $('quick-current').textContent=decision(missing);
 $('journey').replaceChildren(...rows.map(({label,active,options})=>{
  const item=element('li');item.append(element('strong',label),element('span',active<0?'No confirmed route':options[active].path.join(' → '),active<0?'caution':'clear'));return item;
 }));
 drawNotice();
 const stale=contrast(appliedFixture,effective,baseline);
 $('compare').textContent=baseline.size?'The custom plan started with no confirmed directions.':stale.length?'The original notice would now give '+stale.length+' outdated '+(stale.length===1?'direction.':'directions.'):'No differences from the original notice.';
 const staleNames=new Set(stale.map(x=>x.label));
 $('original').replaceChildren(...assess(appliedFixture,baseline).rows.map(({label,options,active})=>element('li',label+': '+(active<0?'No confirmed route':options[active].path.join(' → '))+(staleNames.has(label)?' (outdated)':''))));
}
function drawNotice(){
 $('manual-panel').hidden=!notice;
 $('start-notice').disabled=!!notice;
 if(!notice)return;
 const whole=$('notice-scope').value==='trip';
 const trip=whole?readTripTiming():{through:minute,transfers:new Map(),valid:true,inWindow:true};
 const clock=when=>venueClock(input.start,when);
 $('notice-results').hidden=!trip.valid||!trip.inWindow;
 if($('notice-results').hidden){
  $('notice-audit').textContent=!trip.valid?'Enter whole minutes from 0 to 30 in the whole-trip timing fields.':'This trip extends beyond the rehearsal window. Neither set of directions can be checked for the whole trip.';
  return;
 }
 const {entries,rows,missing,noticeReady,ticketReady,stale,omitted}=auditNotice(appliedFixture,notice.claims,published,minute,{expiry:appliedExpiry,...trip});
 const timing=whole?'Whole trip from '+clock(minute)+' venue arrival · check through '+fixture.required.map(label=>label+' '+clock(trip.through+trip.transfers.get(label))).join('; '):
  'Entrance only · '+(minute?'Arrival at +'+minute+' min':'Arrival at event start');
 const assurance=noticeReady&&!ticketReady?' The notice lists all required routes, but the ticket cannot confirm them at the selected times.':'';
 const gap=entries.filter(e=>e.stale||e.omitted).map(e=>e.label+': '+(e.stale?'the notice lists an unconfirmed route':'the ticket confirms a route the notice omits'));
 const lead=gap.length?venueClock(input.start,minute)+' venue time — '+gap.join('; ')+'. ':'';
 const line=lead+timing+' · '+stale+' outdated route '+(stale===1?'claim':'claims')+' · '+omitted+' confirmed '+(omitted===1?'route':'routes')+' omitted · '+notice.edits+' manual '+(notice.edits===1?'entry edit':'entry edits')+'.'+assurance;
 if($('notice-audit').textContent!==line)$('notice-audit').textContent=line;
 $('manual-decision').textContent=noticeReady?'Notice lists routes to all required destinations.':'Notice does not list routes to all required destinations.';
 $('compared-decision').textContent=decision(missing);
 $('manual-routes').replaceChildren(...entries.map(r=>element('li',r.label+': '+(r.path?r.path.join(' → ')+(r.until===null?'':' · valid before +'+r.until+' min'):'No route listed')+(r.stale?' (outdated)':''))));
 $('compared-routes').replaceChildren(...rows.map(r=>element('li',r.label+': '+(r.active>=0?r.options[r.active].path.join(' → '):'No confirmed route'))));
}
function renderNoticeEditor(){
 const fields=$('notice-fields');
 fields.replaceChildren();
 if(!notice)return;
 [...fixture.destinations].forEach(([label,paths],index)=>{
  const group=element('fieldset'), choose=element('select'), until=element('input');
  const pathLabel=element('label','Listed route'), untilLabel=element('label','Valid until minute (optional)');
  group.append(element('legend',label));
  for(const [n,path] of [[-1,[]],...paths.entries()]){
   const option=element('option',path.join(' → ')||'No route listed');option.value=n;choose.append(option);
  }
  choose.value=notice.claims[index][0];
  until.type='number';until.min=1;until.max=120;until.value=notice.claims[index][1]??'';
  choose.onchange=()=>{until.disabled=choose.value==='-1';if(until.disabled)until.value='';};choose.onchange();
  pathLabel.append(choose);untilLabel.append(until);group.append(pathLabel,untilLabel);fields.append(group);
 });
}
$('start-notice').onclick=()=>{
 if(notice)return;
 const rows=assess(appliedFixture,atMinute(published,appliedExpiry,minute)).rows;
 notice={edits:0,claims:rows.map(({options,active})=>{
  const path=options[active]?.path;
  const end=path?Math.min(...path.map(check=>appliedExpiry.get(check)??Infinity)):Infinity;
  return [active,Number.isFinite(end)?end:null];
 })};
 $('start-notice').disabled=true;drawApplyTrip();drawNotice();renderNoticeEditor();
};
$('notice-editor').onsubmit=e=>{
 e.preventDefault();
 const claims=[...$('notice-fields').children].map(group=>{
  const [select,input]=group.querySelectorAll('select,input');
  return [+select.value,input.value===''?null:+input.value];
 });
 notice.edits+=claims.filter(([path,until],n)=>path!==notice.claims[n][0]||until!==notice.claims[n][1]).length;
 notice.claims=claims;drawApplyTrip();drawNotice();
};
$('sample').onchange=()=>{if(examples[$('sample').value])open(examples[$('sample').value],$('sample').value);else{$('setup').open=true;$('venue').focus();}};
$('editor').onsubmit=async e=>{e.preventDefault();try{if(await open(editorInput())===false)return;$("editor-error").textContent="";$('setup').open=false;$('impact').focus();}catch(error){message(error.message);$('editor-error').textContent=error.message;}};
$('outage').onclick=()=>{for(const check of incident)down.add(check);drawDraft();};
$('reset').onclick=()=>{down.clear();drawDraft();};
const staticDrill=document.body.hasAttribute('data-static-drill');
const browserKey=id=>'doorway-browser-drill:'+id;
const browserRecords=new Map();
const ticketLink=ticket=>ticket.cloud?'./lab-ticket.html#ticket='+ticket.id:(staticDrill?'./lab-ticket.html?browser=1&id=':'/lab-ticket?id=')+ticket.id;
function retireBrowserTicket(id){
 browserRecords.delete(id);
 try{localStorage.removeItem(browserKey(id));}catch{}
}
function saveBrowserTicket(body,prior){
 const id=prior?.id??crypto.randomUUID(), key=browserKey(id);
 if(prior&&JSON.parse(localStorage.getItem(key)??'null')?.view?.revision!==prior.revision)throw Error('Browser rehearsal unavailable');
 const view={...body,updatedAt:Date.now(),version:1,revision:(prior?.revision??0)+1};
 localStorage.setItem(key,JSON.stringify({view,touched:Date.now()}));
 browserRecords.set(id,view);
 return {id,revision:view.revision};
}
if(staticDrill)setInterval(()=>{
 for(const [id,view] of browserRecords)try{
  const key=browserKey(id);
  if(JSON.parse(localStorage.getItem(key)??'null')?.view?.revision===view.revision)
   localStorage.setItem(key,JSON.stringify({view,touched:Date.now()}));
 }catch{}
},1200);
async function sendTicket(nextDown,nextExpiry,prior,plan=input,reply=null){
 const snapshot={venue:plan.venue,routes:plan.routes,needs:plan.needs,start:plan.start,reply,published:[...nextDown],appliedExpiry:[...nextExpiry]};
 if(prior?.cloud||(!prior&&cloud?.active))return cloud.publish(prior,snapshot);
 if(staticDrill)return saveBrowserTicket(snapshot,prior);
 const response=await fetch('/lab-tickets'+(prior?'/'+prior.id:''),{
  method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({...plan,reply,published:[...nextDown],appliedExpiry:[...nextExpiry],key:prior?.key,expected:prior?.revision}),
  signal:AbortSignal.timeout(3500)
 });
 const result=await response.json();
 if(!response.ok)throw Error(result.error);
 return result;
}
$('local-share').hidden=!staticDrill&&location.pathname!=='/lab.html';

if(staticDrill)$('lab-share-copy').textContent=cloudConfigured
 ?'Rehearse instantly in this browser or sign in for cross-device links via AWS Amplify Gen 3 Postgres. Only applied changes reach guests. Switching plans closes online links.'
 :'Rehearse in a second tab in this browser. Keep the organiser tab open. Switching plans retires the practice link.';
$('share').onclick=async()=>{
 const epoch=generation;
 busy=true;shareUI();drawDraft();
 try{
  const result=await sendTicket(published,appliedExpiry,null,appliedInput,appliedReply);
  if(epoch===generation){shared=result;$('share-status').textContent=result.cloud?'Cross-device guest link ready. Draft changes stay here.':'Local guest link ready. Only applied changes reach this ticket.';}
 }catch{if(epoch===generation)$('share-status').textContent='Could not create the guest ticket.';}
 finally{busy=false;shareUI();drawDraft();drawAppliedNow();}
};
$('apply').onclick=async()=>{
 const epoch=generation, nextDown=new Set(down), nextExpiry=new Map(expiry);
 const stagedReply=draftReply, nextFixture=fixture, nextInput=input;
 const nextReply=stagedReply??replyForState(appliedReply,fixture,nextDown,nextExpiry);
 if(shared){
  busy=true;shareUI();drawDraft();
  try{
   const result=await sendTicket(nextDown,nextExpiry,shared,nextInput,nextReply);
   if(epoch!==generation)return;
   shared=result;
   $('share-status').textContent=(shared.cloud?'Applied to the same guest link · Revision ':'Applied to the same local guest link · Revision ')+shared.revision+'.';
  }catch{
   if(epoch===generation){
    if(shared.cloud){$('share-status').textContent='Online update not confirmed. The link and draft are unchanged here.';return;}
    if(staticDrill)retireBrowserTicket(shared.id);
    shared=null;guestUpdateUnconfirmed=true;drawAppliedNow();
    $('share-status').textContent='Could not confirm the update. Check the old guest tab before relying on it, or create a new local ticket.';
   }
   return;
  }finally{busy=false;shareUI();drawDraft();}
 }
 appliedFixture=nextFixture;appliedInput=nextInput;published=nextDown;appliedExpiry=nextExpiry;appliedReply=nextReply;if(draftReply===stagedReply)draftReply=null;revision++;drawTicket();drawDraft();$('applied-now-summary').focus();
};
$('export').onclick=()=>{
 const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,revision,...input,down:[...down],published:[...published],baseline:[...baseline],minute,notice,reply:appliedReply,expiry:[...expiry],appliedExpiry:[...appliedExpiry]},null,2)],{type:'application/json'}));
 const link=element('a');link.href=url;link.download='doorway-drill.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
 message('Drill file prepared.');
};
$('import').onchange=async()=>{
 const file=$('import').files[0];if(!file)return;
 try{
  if(file.size>16000)throw Error('This drill file is too large.');
  if(await load(readReplay(JSON.parse(await file.text())),'custom')===false)return;
  message('Drill loaded. Rehearsal and practice ticket restored.');
 }catch(error){message('Could not open the drill: '+error.message);}
 finally{$('import').value='';}
};
function chooseDeskMinute(next){
 minute=next;$('minute').value=next;$('desk-clock').value=venueClock(input.start,next).slice(0,5);
 $('desk-clock-feedback').textContent='';drawDraft();drawTicket();
}
$('minute').oninput=()=>chooseDeskMinute(Number($('minute').value));
$('desk-clock-form').onsubmit=e=>{
 e.preventDefault();
 const next=clockOffset(input.start,$('desk-clock').value.trim());
 if(next===null){$('desk-clock-feedback').textContent='Choose HH:MM within two hours of event start. Preview unchanged.';return;}
 chooseDeskMinute(next);
};
$('expiry-minute').oninput=()=>{$('expiry-clock').value='';};
$('expiry-form').onsubmit=e=>{e.preventDefault();const check=$('expiry-check').value, clock=$('expiry-clock').value.trim(), until=clock?clockOffset(input.start,clock):Number($('expiry-minute').value);
 if(!Number.isInteger(until)||until<1||until>120){$('expiry-feedback').textContent='Choose a cutoff after event start and within its two-hour window.';return;}
 if(expiry.has(check)&&minute>=expiry.get(check)&&until<=minute){
  $('expiry-feedback').textContent='To renew this expired check, choose a minute after the simulated arrival.';return;
 }
 expiry.set(check,until);$('expiry-feedback').textContent=down.has(check)?'Expiry saved to the draft. This check still needs confirmation.':'Expiry saved to the draft. The practice ticket has not changed.';drawDraft();};
$('expiry-clear').onclick=()=>{
 const check=$('expiry-check').value;
 if(!expiry.delete(check))return;
 down.add(check);
 $('expiry-feedback').textContent='Expiry removed. Confirm the check separately before relying on it.';
 drawDraft();
};
$('reply-kind').onchange=()=>{
 $('reply-clock').disabled=$('reply-kind').value==='unknown';
};
$('reply-form').onsubmit=e=>{
 e.preventDefault();
 const check=$('reply-check').value, confirmed=$('reply-kind').value==='confirmed';
 const until=confirmed?clockOffset(input.start,$('reply-clock').value.trim()):null;
 if(confirmed&&(!until)){
  $('reply-preview').textContent='Enter a cutoff within the two-hour venue window, after event start.';return;
 }
 if(confirmed){down.delete(check);expiry.set(check,until);}
 else{down.add(check);expiry.delete(check);}
 draftReply={check,until};drawDraft();
};
open(examples.learning,'learning');

let replyUntil=20,step=0,arrival=19,manual={screen:1,cutoff:null,edits:0},guidedGuest=null,guidedBusy=false,guidedEpoch=0,feedback=false,guestChoice=null;
const beats=[
 ['Both routes start confirmed. The box office has its own street entrance.','Take the lift out of service'],
 ['The lift is out. Neither fallback has been checked. The box office stays reachable.','Confirm the usher at the side ramp'],
 ['The usher restores the screen route. The toilet route is still unconfirmed.','Confirm the keyholder until 18:50'],
 ['Both fallbacks were checked. The keyholder’s confirmation ends at 18:50.','']
];
let proposal=null,rampApplied=false,guidedReply=null;
function showGuidedFallback(){
 $('guided-fallback').hidden=step!==3;
 for(const [id,choice] of [['guided-reuse','reuse'],['guided-independent','independent']]){
  $(id).setAttribute('aria-pressed',String(proposal===choice));
  $(id).disabled=guidedBusy;
 }
 const visible=step===3&&!!proposal;
 $('guided-fallback-board').hidden=!visible;
 $('guided-ramp-controls').hidden=!visible||(proposal!=='independent'&&!rampApplied);
 $('guided-verify-ramp').disabled=guidedBusy||rampApplied;
 $('guided-apply-ramp').disabled=guidedBusy||rampApplied||proposal!=='independent'||!$('guided-verify-ramp').checked;
 let result='';
 if(visible){
  const status=(missing,label)=>label+': '+(missing.includes(label)?'unconfirmed':'available');
  const outcome=missing=>status(missing,'Screen')+' · '+status(missing,'Accessible toilet')+'.';
  const reuse=guidedFallback(arrival,replyUntil,['Usher','Street ramp']);
  const independent=guidedFallback(arrival,replyUntil,['Street ramp']);
  $('guided-reuse-outcome').textContent=outcome(reuse.after);
  $('guided-ramp-outcome').textContent=outcome(independent.after);
  const {after,unavailable}=proposal==='reuse'?reuse:independent;
  result='At +'+arrival+' min. With your proposal: '+(after.length?after.join(' and ')+' unconfirmed. ':'both routes would be available. ')+
    (unavailable.length?'Still needs Usher (unavailable). ':'')+'Assumed confirmed in this test only: Street ramp.'+
    ' Guest ticket unchanged.';
  if(rampApplied)result='Applied: Screen now uses Street ramp instead of Side ramp → Usher. '+status(independent.after,'Accessible toilet')+' at +'+arrival+' min.';
  else if(proposal==='independent')result+=' Preview on Apply: Screen → Street ramp; usher route withdrawn. '+status(independent.after,'Accessible toilet')+'.';
 }
 if($('guided-fallback-result').textContent!==result)$('guided-fallback-result').textContent=result;
}
$('guided-reuse').onclick=()=>{proposal='reuse';$('guided-verify-ramp').checked=false;showGuidedFallback();};
$('guided-independent').onclick=()=>{proposal='independent';showGuidedFallback();};
$('guided-verify-ramp').onchange=showGuidedFallback;
$('guided-apply-ramp').onclick=async()=>{
 if(step!==3||guidedBusy||rampApplied||proposal!=='independent'||!$('guided-verify-ramp').checked)return;
 const button=$('guided-apply-ramp'), status=$('guided-ramp-status');
 guidedBusy=true;showGuided();
 try{
  const {replay}=guidedFrame(3,arrival,false,replyUntil,true);
  if(guidedGuest){
   guidedGuest=await sendTicket(replay.published,replay.appliedExpiry,guidedGuest,replay,guidedReply);
   $('guided-share-status').textContent='Guests can see the latest routes at the same link.';
  }
  rampApplied=true;
  status.textContent='Street ramp applied. The usher route is withdrawn. The toilet still follows its own check.';
 }catch{
  status.textContent='Could not confirm the patch on the guest link. Restart before relying on an update.';
 }finally{
  guidedBusy=false;showGuided();
  if(rampApplied){status.tabIndex=-1;status.focus();}else button.focus();
 }
};
function showArrivalComparison(){
 const reveal=step===3&&!!guestChoice;
 $('guided-compare').hidden=!reveal;
 $('guided-boundary').hidden=!reveal;
 if(reveal){
  $('guided-boundary-results').replaceChildren(...[19,20].map(minute=>{
   const {ticket,notice}=guidedFrame(3,minute,manual,replyUntil,rampApplied);
   const card=element('div');card.dataset.decision=ticket.missing.length?'check':'confirmed';
   card.append(element('strong',venueClock('18:30',minute)),
    element('p',ticket.missing.length?ticket.missing.join(' and ')+' unconfirmed':'Both routes confirmed'),
    element('p',notice.noticeReady?'Notice lists both routes':'Notice does not list both routes'));
   return card;
  }));
 }
 if(!reveal){$('guided-compare-body').replaceChildren();$('guided-boundary-results').replaceChildren();return;}
 const rows=[19,20].flatMap(minute=>{
  const {ticket,notice,replay}=guidedFrame(3,minute,manual,replyUntil,rampApplied);
  const cutoff=until=>' · before '+venueClock((replay.start??'18:30'),until);
  const expiry=new Map(replay.appliedExpiry);
  return ticket.rows.slice(0,2).map((route,index)=>{
   const claim=notice.entries[index], path=route.options[route.active]?.path;
   const end=path?Math.min(...path.map(check=>expiry.get(check)??Infinity)):Infinity;
   const tr=element('tr'), heading=element('th',venueClock((replay.start??'18:30'),minute)+' · '+route.label);
   heading.scope='row';
   const noticeText=claim.path?claim.path.join(' → ')+(claim.until===null?' · no cutoff listed':cutoff(claim.until)):'Not listed'+(claim.until===null?'':' · cutoff reached');
   tr.append(heading,element('td',path?path.join(' → ')+(Number.isFinite(end)?cutoff(end):''):'Unconfirmed'),element('td',noticeText));
   return tr;
  });
 });
 $('guided-compare-body').replaceChildren(...rows);
}
function chooseGuidedTrip(choice){
 if(step!==3||guestChoice)return;
 guestChoice=choice;
 const answer=$('guided-choice-answer');
 answer.textContent=(choice==='check'?'Check first. ':'Don’t rely on both routes yet. ')+
  '18:49 + 1 minute puts you at the toilet at 18:50, exactly when confirmation ends. The screen route is still confirmed. Ask: “Can you confirm the accessible toilet route at 18:50?” Nothing is sent.';
 showGuided();
 answer.focus({preventScroll:true});
 answer.scrollIntoView({block:'center'});
}
$('guided-set-out').onclick=()=>chooseGuidedTrip('go');
$('guided-check-first').onclick=()=>chooseGuidedTrip('check');
function showGuided(){
 const choosing=step===3&&!guestChoice;
 $('guided-choice').hidden=step!==3;
 $('guided-set-out').hidden=!choosing;
 $('guided-check-first').hidden=!choosing;
 $('guided-choice-answer').hidden=!guestChoice;
 $('guided-arrival').hidden=choosing;
 $('guided-result').hidden=false;
 showGuidedFallback();
 $('guided-fallback').hidden=step!==3||choosing;
 showArrivalComparison();
 const {ticket,notice}=guidedFrame(step,arrival,manual,replyUntil,rampApplied);
 $('phone-organiser').textContent=step===0?'Lakeside Cinema · Main lift open':'Lakeside Cinema · Main lift out';
 const phoneVerdict=step===3&&arrival===19&&replyUntil===20?'Both required routes are confirmed at 18:49. A one-minute walk gets you to the toilet at 18:50, when the check expires.':ticket.missing.length?'No confirmed step-free route to '+ticket.missing.join(' or ')+'. Ask a steward.':'Yes — step-free routes are confirmed.';
 if($('phone-guest').textContent!==phoneVerdict)$('phone-guest').textContent=phoneVerdict;
 const matches=manual.screen===(rampApplied?2:1)&&manual.cutoff===replyUntil;
 $('guided-story').textContent=step===3&&matches?'The notice now matches the applied directions and includes the keyholder’s end time. Try both arrivals.':step===3&&rampApplied?'The applied screen route is now Street ramp. The manual notice has not been edited automatically.':beats[step][0];
 $('guided-story').hidden=choosing;
 $('guided-next').textContent=beats[step][1];
 $('guided-next').hidden=step===3;
 $('guided-next').disabled=guidedBusy;
 $('guided-reset').hidden=step===0&&!guidedGuest;
 $('guided-reset').disabled=guidedBusy;
 $('guided-continue').hidden=step!==3||choosing;
 $('guided-reply').hidden=step!==3||choosing;
 $('reply-short').disabled=guidedBusy;
 $('reply-long').disabled=guidedBusy;
 $('guided-continue').disabled=guidedBusy;
 $('guided-share').hidden=!staticDrill&&location.pathname!=='/lab.html';
 $('guided-create').hidden=!!guidedGuest;
 $('guided-create').disabled=guidedBusy;
 $('guided-close').hidden=!guidedGuest?.cloud;
 $('guided-close').disabled=guidedBusy;
 $('guided-link').hidden=!guidedGuest;
 if(guidedGuest)$('guided-link').href=ticketLink(guidedGuest);
 $('guided-editor').hidden=step!==3||choosing;
 $('guided-ticket').textContent=step===3&&arrival===19&&replyUntil===20?phoneVerdict:ticket.missing.length?'Check before travelling: '+ticket.missing.join(' and ')+' unconfirmed.':'Both required routes confirmed.';
 $('guided-guest-directions').replaceChildren(...ticket.rows.filter(r=>r.label!=='Box office').map(r=>element('li',r.label+' — '+(r.options[r.active]?.path.join(' → ')??'No confirmed route'))));
 $('guided-notice').parentElement.hidden=choosing;
 $('guided-routes').hidden=choosing;
 $('guided-notice').textContent=notice.noticeReady?'Lists both required routes.':'Does not list both required routes.';
 const stale=notice.entries.filter(entry=>entry.stale).map(entry=>entry.label);
 const omitted=notice.entries.filter(entry=>entry.omitted).map(entry=>entry.label);
 $('guided-feedback').hidden=step!==3||choosing;
 $('guided-feedback').setAttribute('aria-expanded',String(feedback));
 $('guided-feedback').textContent=feedback?'Hide notice feedback':'Reveal notice feedback';
 $('guided-audit').hidden=step===3&&!feedback;
 $('guided-audit').textContent=(step===3?'At '+venueClock('18:30',arrival)+' venue time (+'+arrival+' min) · ':'')+
  stale.length+' outdated '+(stale.length===1?'claim':'claims')+(stale.length?': '+stale.join(' and '):'')+
  (omitted.length?' · Missing confirmed direction: '+omitted.join(' and '):'')+'.';
 $('guided-notice-action').hidden=step!==3||!feedback||matches;
 $('guided-notice-action').textContent=['To match the ticket:',manual.screen!==(rampApplied?2:1)?'Use '+(rampApplied?'Street ramp':'Side ramp → Usher')+' for the Screen.':'',manual.cutoff!==replyUntil?'Use the toilet cutoff of '+venueClock('18:30',replyUntil)+' (exclusive).':''].filter(Boolean).join(' ');

 $('guided-list').replaceChildren(...ticket.rows.map((r,i)=>{
  const claim=notice.entries[i];
  return element('li',r.label+' — Ticket: '+(r.options[r.active]?.path.join(' → ')??'unconfirmed')+'; notice: '+(claim.path?.join(' → ')??'not listed')+(claim.path&&claim.until!==null?' (before +'+claim.until+' min)':'')+(claim.stale&&(step!==3||feedback)?' (outdated)':'')+'.');
 }));
}
$('guided-next').onclick=async()=>{
 if(guidedBusy||step>=3)return;
 const next=step+1;
 if(guidedGuest){
  guidedBusy=true;showGuided();
  try{
   const {replay}=guidedFrame(next,arrival);
   guidedGuest=await sendTicket(replay.published,replay.appliedExpiry,guidedGuest,replay);
   $('guided-share-status').textContent='Guests can see the latest routes at the same link.';
  }catch{
   if(guidedGuest.cloud){
    $('guided-share-status').textContent='Update not confirmed. Check your connection or close the guest link.';
    return;
   }
   if(staticDrill)retireBrowserTicket(guidedGuest.id);
   guidedGuest=null;
   $('guided-share-status').textContent='Could not confirm the update on the old link. Open a new guest ticket to continue the shared drill.';
   return;
  }finally{
   guidedBusy=false;showGuided();
   if(!guidedGuest)$('guided-create').focus();
  }
 }
 step=next;showGuided();
 if(step===3){
  $('guided-choice-title').focus({preventScroll:true});
  $('guided-choice').scrollIntoView({block:'nearest'});
 }
 else $('guided-next').focus({preventScroll:true});
};
$('guided-reset').onclick=async()=>{
 if(guidedBusy)return;
 if(guidedGuest){
  guidedBusy=true;showGuided();
  try{
   if(guidedGuest.cloud)await cloud.publish(guidedGuest,null);
   else if(staticDrill)retireBrowserTicket(guidedGuest.id);
   else {
   const response=await fetch('/lab-tickets/'+guidedGuest.id,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({end:true,key:guidedGuest.key,expected:guidedGuest.revision}),signal:AbortSignal.timeout(3500)});
   if(!response.ok&&response.status!==404)throw Error('Could not end');
   }
  }catch{
   $('guided-share-status').textContent='Could not confirm that the old guest link ended. Try restarting again.';
   return;
  }finally{guidedBusy=false;showGuided();}
 }
 borrowedTicket=null;step=0;feedback=false;guestChoice=null;arrival=19;replyUntil=20;proposal=null;rampApplied=false;guidedReply=null;$('guided-verify-ramp').checked=false;$('guided-ramp-status').textContent='';$('reply-status').textContent='';manual={screen:1,cutoff:null,edits:0};$('guided-editor').open=false;$('guided-screen-route').value='1';$('guided-toilet-cutoff').value='';$('guided-edit-status').textContent='';guidedEpoch++;guidedGuest=null;$('guided-share-status').textContent='';document.querySelector('input[name=guided-minute][value="19"]').checked=true;
 showGuided();$('guided-next').focus();
};
$('guided-feedback').onclick=()=>{feedback=!feedback;showGuided();};
function saveGuidedNotice(field,value){
 if(step!==3)return;
 if(manual[field]!==value){manual[field]=value;manual.edits++;}
 $('guided-edit-status').textContent='Notice saved · '+manual.edits+' saved changes. Guest ticket unchanged.';
 showGuided();
}
$('guided-screen-form').onsubmit=e=>{e.preventDefault();saveGuidedNotice('screen',+$('guided-screen-route').value);};
$('guided-cutoff-form').onsubmit=e=>{
 e.preventDefault();
 const value=$('guided-toilet-cutoff').value.trim();
 const cutoff=value?clockOffset('18:30',value):null;
 if(value&&!cutoff){$('guided-edit-status').textContent='Enter a cutoff after 18:30 and by 20:30, or leave blank. Notice unchanged.';return;}
 saveGuidedNotice('cutoff',cutoff);
};

document.querySelectorAll('input[name=guided-minute]').forEach(r=>r.onchange=()=>{arrival=+r.value;showGuided();});
if(staticDrill)$('guided-share-copy').textContent='Rehearse instantly in a second tab. Keep the organiser tab open.'+
 (cloudConfigured?' Sign in before creating a link for live cross-device updates via AWS Amplify Gen 3 Postgres.':'');
showGuided();

$('play-rehearsal').onclick=()=>{
 $('guided-next').click();
 $('guided-title').focus({preventScroll:true});
 $('guided-title').scrollIntoView({block:'start'});
};
$('guided-continue').onclick=async()=>{
 if(busy||guidedBusy)return;
 if(!window.confirm('Replace the current Lab draft with this cinema drill? Download your current drill first if you want to keep it.'))return;
 const carried=guidedGuest;
 guidedBusy=true;showGuided();
 try{
  if(await load(readReplay(guidedFrame(step,arrival,manual,replyUntil,rampApplied).replay),'custom')===false)return;
 }finally{guidedBusy=false;showGuided();}
 if(carried){
  shared=carried;borrowedTicket=carried;guidedGuest=null;
  $('guided-share-status').textContent='The same guest link is now managed in Venue Lab.';
  shareUI();drawAppliedNow();showGuided();
 }
 $('place').tabIndex=-1;$('place').focus();
};

$('guided-close').onclick=async()=>{
 if(guidedBusy||!guidedGuest?.cloud)return;
 guidedBusy=true;showGuided();
 try{
  await cloud.publish(guidedGuest,null);
  guidedGuest=null;$('guided-link').removeAttribute('href');
  $('guided-share-status').textContent='Guest link closed.';
 }catch{$('guided-share-status').textContent='Closure not confirmed. Check your sign-in and try again.';}
 finally{guidedBusy=false;showGuided();}
};
$('guided-create').onclick=async()=>{
 if(guidedBusy||guidedGuest)return;
 const epoch=guidedEpoch;
 guidedBusy=true;showGuided();
 try{
  const {replay}=guidedFrame(step,arrival,manual,replyUntil,rampApplied);
  const result=await sendTicket(replay.published,replay.appliedExpiry,null,replay,guidedReply);
  if(epoch===guidedEpoch){
   guidedGuest=result;$('guided-share-status').textContent='Guest ticket ready. Guests can customise their arrival time.';
  }
 }catch{
  if(epoch===guidedEpoch)$('guided-share-status').textContent='Could not create the guest ticket. Try again.';
 }finally{
  guidedBusy=false;showGuided();
  if(epoch===guidedEpoch&&guidedGuest)$('guided-link').focus();
 }
};

async function applyReply(until){
 if(guidedBusy||step!==3)return;
 guidedBusy=true;showGuided();
 const status=$('reply-status');
 try{
  if(guidedGuest){
   const {replay}=guidedFrame(step,20,false,until,rampApplied);
   guidedGuest=await sendTicket(replay.published,replay.appliedExpiry,guidedGuest,replay,{check:'Keyholder',until});
   $('guided-share-status').textContent='Guests can see the latest routes at the same link.';
  }
  replyUntil=until;guidedReply={check:'Keyholder',until};arrival=20;
  document.querySelector('input[name=guided-minute][value="20"]').checked=true;
  status.textContent=until===20?'The venue’s simulated check ends at 18:50, too soon for this arrival.':'The venue’s simulated check now covers 18:50 and expires at 19:00.';
 }catch{
  status.textContent='Could not confirm this reply on the old guest link. Restart the drill before relying on an update.';
 }finally{
  guidedBusy=false;showGuided();
  $(until===20?'reply-short':'reply-long').focus();
 }
}
$('reply-short').onclick=()=>applyReply(20);
$('reply-long').onclick=()=>applyReply(30);

$('audit-jump').onclick=()=>{$('pre-event-audit').open=true;};
$('pre-event-audit').addEventListener('toggle',()=>{
 if(!$('pre-event-audit').open)return;
 for(const field of [$('audit-first'),$('audit-second')]){
  field.replaceChildren(new Option('None',''),...[...fixture.dependencies].map(c=>new Option(c,c)));
 }
 $('audit-results').replaceChildren();
});
$('pre-event-form').onsubmit=e=>{
 e.preventDefault();
 const disruptions=[$('audit-first').value,$('audit-second').value].filter(c=>fixture.dependencies.has(c));
 const transfers=new Map(fixture.required.map(label=>[label,+$('audit-profile').value]));
 const rows=preEventAudit(fixture,down,expiry,+$('audit-arrival').value,transfers,disruptions);
 $('audit-results').replaceChildren(...rows.map(r=>element('li',r.destination+' · '+venueClock(input.start,r.at)+' · '+r.status+
  (r.path?' — '+r.path.join(' → '):r.verified?' — Smallest model-checked fix: confirm '+r.checks.join(' and ')+' through that time. Check with venue staff before relying on it.':''))));
};
