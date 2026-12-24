import {cloudGuest} from './cloud.mjs';
import {readReplay,assess,assessTrip,clockOffset,venueClock} from './lab-model.mjs';
const $=id=>document.getElementById(id);
const url=new URL(location.href);
const id=url.searchParams.get('id')??'';
const fragment=new URLSearchParams(url.hash.slice(1));
const token=fragment.get('ticket');
let linkedArrival=url.searchParams.get('arrival')??fragment.get('arrival');
const browserDrill=new URL(location.href).searchParams.get('browser')==='1';
const valid=token!==null?/^[a-f0-9]{64}$/.test(token):/^[a-f0-9-]{36}$/.test(id);
let ended=false,change='',failure='';
const plain=value=>value.replaceAll('allowance','extra time').replaceAll('Newly unconfirmed','No longer confirmed').replaceAll('remains unconfirmed','still needs checking');
function explainUpdate(prior,next){
 const at=+$('arrival').value+buffer+maxTransfer();
 if(!selected||at>120)return '';
 const snapshot=record=>trip(record,+$('arrival').value+buffer);
 const old=snapshot(prior),now=snapshot(next),before=old.missing,after=now.missing;
 const detours=now.rows.flatMap((r,i)=>{
  if(r.active<0||old.rows[i].active<0||r.active===old.rows[i].active||!next.fixture.required.includes(r.label))return [];
  return [r.label+': use '+r.options[r.active].path.join(' → ')+' instead of '+old.rows[i].options[old.rows[i].active].path.join(' → ')];
 });
 const lost=after.filter(x=>!before.includes(x)),restored=before.filter(x=>!after.includes(x));
 const reply=next.reply;
 const replyChanged=reply&&(reply.check!==prior.reply?.check||reply.until!==prior.reply?.until);
 const note=!maxTransfer()&&replyChanged&&reply.until!==null&&reply.until<=at&&after.length
  ?'New simulated reply: '+reply.check+' is confirmed before '+venueClock(next.input.start,reply.until)+' venue time, but that does not cover your '+(buffer?'requested window':'arrival')+'.':'';
 return [note,detours.length?'Updated directions: '+detours.join('; ')+'.':'',lost.length?'Newly unconfirmed: '+lost.join(' and ')+'.':'',restored.length?'Newly confirmed: '+restored.join(' and ')+'.':''].filter(Boolean).join(' ');
}
function showChange(value=''){
 const node=$('change-summary');
 node.hidden=!value;
 if(node.textContent!==value)node.textContent=value;
}
let state=null,highest=0,generation=0,deadline=0,busy=false,lease;
const arrivalKey=token?'doorway-online-arrival:'+token.slice(-16):'doorway-arrival:'+id;
let selected=true,buffer=0;
let transfers=new Map(),transferFixture=null;
const maxTransfer=()=>Math.max(0,...transfers.values());
try{
 const saved=JSON.parse(sessionStorage.getItem(arrivalKey+':transfers')??'[]');
 transfers=new Map(saved.filter(([label,minutes])=>typeof label==='string'&&Number.isInteger(minutes)&&minutes>0&&minutes<=30));
}catch{}
function transferFields(fixture){
 if(transferFixture===fixture.required.join('\n'))return;
 transferFixture=fixture.required.join('\n');
 transfers=new Map([...transfers].filter(([label])=>fixture.required.includes(label)));
 $('transfer-fields').replaceChildren(...fixture.required.map(label=>{
  const row=document.createElement('label'), field=document.createElement('input');
  field.type='number';field.min='0';field.max='30';field.step='1';field.required=true;
  field.value=transfers.get(label)??0;field.dataset.destination=label;
  row.append(label+' · travel minutes',field);return row;
 }));
}
function trip(record,through){
 const {fixture,published,appliedExpiry}=record;
 return assessTrip(fixture,published,appliedExpiry,through,transfers);
}
try{
 const saved=sessionStorage.getItem(arrivalKey+':buffer');
 if(saved!==null&&/^\d{1,2}$/.test(saved)&&Number(saved)<=30)buffer=Number(saved);
}catch{}
$('visit-buffer').value=buffer;
function commitBuffer(){
 change='';
 setPendingTiming(false);
 buffer=Number($('visit-buffer').value);
 transfers=new Map([...$('transfer-fields').querySelectorAll('input')].filter(field=>+field.value>0).map(field=>[field.dataset.destination,+field.value]));
 try{sessionStorage.setItem(arrivalKey+':transfers',JSON.stringify([...transfers]));}catch{}
 try{sessionStorage.setItem(arrivalKey+':buffer',String(buffer));}catch{}
}
try{
 const saved=sessionStorage.getItem(arrivalKey);
 if(saved!==null&&/^(0|[1-9][0-9]{0,2})$/.test(saved)&&Number(saved)<=120){
  $('arrival').value=saved;selected=true;
 }
}catch{}
function chooseArrival(){
 change='';selected=true;$('clock-feedback').textContent='';if(state)$('clock-arrival').value=venueClock(state.input.start,+$('arrival').value).slice(0,5);$('exact-minute').value=$('arrival').value;
 try{sessionStorage.setItem(arrivalKey,$('arrival').value);}catch{}
 showPendingTiming();
 draw();
}
let question='';
function showQuestion(value=''){
 $('keep-arrival').hidden=!value;
 if(value===question)return;
 question=value;
 $('guest-question').hidden=!value;
 if(!value)$('guest-question').open=false;
 $('venue-question').value=value;
 $('copy-feedback').textContent='';
}
$('copy-question').onclick=async()=>{
 const snapshot=question;
 if(!snapshot)return;
 try{
  await navigator.clipboard.writeText(snapshot);
  if(question===snapshot)$('copy-feedback').textContent='Copied. Nothing was sent.';
 }catch{
  if(question!==snapshot)return;
  $('venue-question').focus();$('venue-question').select();
  $('copy-feedback').textContent='Automatic copy is unavailable. Copy the selected question manually.';
 }
};
$('add-destination-time').onclick=()=>{
 $('transfer-settings').open=true;
 $('transfer-fields').querySelector('input')?.focus();
};
let earlierArrival=null;
function showEarlier(minute){
 const button=$('try-earlier');
 earlierArrival=minute;
 $('earlier-comparison').hidden=minute===null;
 if(minute===null)return;
 const clock=at=>venueClock(state.input.start,at);
 const name='Use '+clock(minute)+' as my arrival';
 const set=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text;};
 set('try-earlier',name);
 const scope=maxTransfer()?'whole trip':buffer?'time allowance':'venue arrival';
 set('current-arrival',clock(+$('arrival').value)+' · '+scope+' not confirmed.');
 set('earlier-arrival',clock(minute)+' · all required routes covered for '+scope+'.');
 const nextMinute=minute+1;
 let reason='The next minute would put a required destination outside the rehearsal window.';
 if(nextMinute+buffer+maxTransfer()<=120){
  const next=trip(state,nextMinute+buffer);
  reason=next.missing.map(label=>{
   const checkedAt=nextMinute+buffer+(transfers.get(label)??0);
   return label+' would be unconfirmed '+(buffer||maxTransfer()?'by the requested time of '+clock(checkedAt)+' if you arrived at '+clock(nextMinute):'at a venue arrival of '+clock(nextMinute))+'.';
  }).join(' ');
 }
 set('earlier-reason',reason+' Your plan stays unchanged until you choose the earlier time.');
}
function earlierOption(current){
 // A later time can expire checks but cannot restore one in this snapshot.
 let lo=0,hi=Math.min(current-1,120-buffer-maxTransfer()),best=null;
 while(lo<=hi){
  const at=Math.floor((lo+hi)/2);
  if(trip(state,at+buffer).missing.length)hi=at-1;
  else{best=at;lo=at+1;}
 }
 return best;
}
$('try-earlier').onclick=()=>{
 if(!state||performance.now()>=deadline||earlierArrival===null){draw();return;}
 $('arrival').value=earlierArrival;
 chooseArrival();
 $('ticket-status').focus();
};
$('keep-arrival').onclick=()=>{
 if(!state||performance.now()>=deadline||!question){draw();return;}
 $('guest-question').open=true;
 $('venue-question').focus();
};
function draw(){
 $('add-destination-time').hidden=true;
 const minute=+$('arrival').value;
 const arrival=minute?'+'+minute+' min after event start':'At event start';
 $('arrival-label').textContent=selected?arrival:'No arrival chosen';
 $('arrival').setAttribute('aria-valuetext',selected?arrival:'Not chosen. Move to a minute after event start, or choose event start.');
 if(!state||performance.now()>=deadline){
  showEarlier(null);
  setPendingTiming(false);
  $('ticket-status').textContent=ended&&browserDrill?'This rehearsal ticket has ended or is unavailable in this browser profile. Open it in the same browser profile as the operator desk.':ended?'This rehearsal ticket has ended. Ask for a new link.':!valid?'This guest link is missing or invalid. Ask for a new link.':!navigator.onLine?'You’re offline. Ask a steward; don’t rely on earlier directions.':failure||"Can’t check current routes. Don’t rely on earlier directions.";
  showChange();$('venue-reply').hidden=true;$('venue-reply').textContent='';
  $('delay-options').hidden=true;$('delay-limit').hidden=true;
  showQuestion();$('clock-form').hidden=true;$('event-hours').textContent='';
  $('guest-next').textContent='';$('guest-revision').textContent='';$('journey').replaceChildren();
  return;
 }
 const {fixture,input,published,appliedExpiry,revision,reply}=state;
 transferFields(fixture);
 const replyText=reply?'Simulated venue reply: '+reply.check+(reply.until===null?' remains unconfirmed.':' confirmed before '+venueClock(input.start,reply.until)+' venue time.'+(selected&&!maxTransfer()?(minute+buffer<reply.until?(buffer?' This check covers your time allowance.':' This check covers your arrival.'):(buffer?' This check does not cover your time allowance.':' This check ends by your arrival.')):'')):'';
 $('venue-reply').hidden=!replyText;
 if($('venue-reply').textContent!==replyText)$('venue-reply').textContent=plain(replyText);
 $('clock-form').hidden=false;
 $('delay-options').hidden=!selected;
 $('delay-5').disabled=minute>115;
 $('delay-15').disabled=minute>105;
 $('delay-limit').hidden=!selected||minute<=105;
 $('event-hours').textContent='Venue clock: '+input.start+' to '+venueClock(input.start,120)+'. Not your device’s time zone.';
 if(selected&&!$('clock-arrival').value)$('clock-arrival').value=venueClock(input.start,minute).slice(0,5);
 $('guest-venue').textContent=fixture.venue;
 const mode=token?'Online guest link':browserDrill?'Same-browser rehearsal':'Local rehearsal';
 const time=state.updatedAt?new Date(state.updatedAt).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}):null;
 $('guest-revision').textContent=mode+' · Revision '+revision+(time?' · updated '+time:'');
 $('add-destination-time').hidden=maxTransfer()>0;
 const through=minute+buffer;
 if(through+maxTransfer()>120){
  showEarlier(earlierOption(minute));
  $('ticket-status').textContent='Your requested time allowance goes beyond this rehearsal window. Routes are not confirmed for that whole period.';
  $('guest-next').textContent='Ask the venue to confirm your required routes through '+venueClock(input.start,through+maxTransfer())+' venue time.';
  showQuestion();$('journey').replaceChildren();return;
 }
 const {missing,rows}=trip(state,through);
 showEarlier(missing.length?earlierOption(minute):null);
 const verdict=maxTransfer()?(missing.length?'Check before travelling. No confirmed route at the requested destination time for '+missing.join(' or ')+'.':'All required routes confirmed for the requested destination times.'):buffer?(missing.length?'Check before travelling. No route confirmed for the whole allowance to '+missing.join(' or ')+'.':'All required routes are confirmed through the requested time.'):missing.length?'Check before travelling. No confirmed route at arrival to '+missing.join(' or ')+'.':'All required destinations have a confirmed route at this simulated arrival.';
 showChange(change?'Venue update. '+plain(change):'');
 const focusLabel=(missing.length?missing:fixture.required).reduce((latest,label)=>
  latest&&((transfers.get(latest)??0)>(transfers.get(label)??0))?latest:label,null);
 const tripTiming=buffer&&maxTransfer()&&focusLabel
  ?focusLabel+': '+venueClock(input.start,minute)+' arrival + '+(transfers.get(focusLabel)??0)+' min travel'+(buffer?' + '+buffer+' min allowance':'')+' = '+venueClock(input.start,through+(transfers.get(focusLabel)??0))+' venue time. '
  :buffer?'Checking routes through '+venueClock(input.start,through)+' venue time. ':'';
 const summary=plain(venueClock(input.start,minute)+' venue time ('+arrival+'): '+(missing.length?'No — ':'Yes — ')+tripTiming+verdict+(!buffer&&!maxTransfer()?' This checks when you arrive, not when you reach each destination.':''));
 if($('ticket-status').textContent!==summary)$('ticket-status').textContent=summary;
 const requiredEnds=rows.filter(r=>fixture.required.includes(r.label)&&r.active>=0)
  .flatMap(r=>r.options[r.active].path.map(check=>appliedExpiry.get(check)??Infinity));
 const end=Math.min(...requiredEnds);
 const requested=label=>venueClock(input.start,through+(transfers.get(label)??0));
 const checksAt=missing.map(label=>label+' through '+requested(label)+' venue time').join('; ');
 const bounds=rows.filter(r=>fixture.required.includes(r.label)&&r.active>=0).map(r=>{
  const cutoff=Math.min(...r.options[r.active].path.map(check=>appliedExpiry.get(check)??Infinity));
  return {label:r.label,cutoff,arrivalLimit:cutoff-buffer-(transfers.get(r.label)??0)};
 }).filter(r=>Number.isFinite(r.cutoff)).sort((a,b)=>a.arrivalLimit-b.arrivalLimit);
 const limit=bounds[0];
 const transferAdvice=limit?'For the routes shown, recheck if you’ll arrive at '+venueClock(input.start,limit.arrivalLimit)+' venue time or later. '+limit.label+' is confirmed only before '+venueClock(input.start,limit.cutoff)+' venue time.':'Includes your estimated travel time to each destination. Recheck if delayed.';
 const next=maxTransfer()?(missing.length?'Before setting out, ask the venue to confirm: '+checksAt+'.':transferAdvice):missing.length
  ?'Before setting out, ask the venue to confirm access to '+missing.join(' and ')+(buffer?' through '+venueClock(input.start,through)+' venue time.':' at your arrival.')
  :Number.isFinite(end)&&buffer?'For the routes shown, arrive before '+venueClock(input.start,end-buffer)+' venue time to keep your '+buffer+'-minute allowance. Recheck if delayed to that time or later.':Number.isFinite(end)?'The first timed route check ends in '+(end-minute)+' '+(end-minute===1?'minute':'minutes')+' at '+venueClock(input.start,end)+' venue time. Recheck if you’ll arrive then or later.':'';
 const advice=missing.length?'Ask a steward. '+next:plain(next);
 if($('guest-next').textContent!==advice)$('guest-next').textContent=advice;
 const earlier=assess(fixture,published).rows;
 const cutoffs=earlier.flatMap(r=>{
  if(!missing.includes(r.label)||r.active<0)return [];
  const until=Math.min(...r.options[r.active].path.map(c=>appliedExpiry.get(c)??Infinity));
  return until<=through+(transfers.get(r.label)??0)?[r.label+': the earlier route check ends at '+venueClock(input.start,until)+' venue time.']:[];
 });
 showQuestion(maxTransfer()&&missing.length?'Rehearsal question for '+fixture.venue+': Can you confirm these routes? '+checksAt+'. '+cutoffs.join(' '):missing.length?('Rehearsal question for '+fixture.venue+': Can you confirm a route to '+missing.join(' and ')+' at '+venueClock(input.start,minute)+' venue time'+(buffer?' and through '+venueClock(input.start,through)+' venue time':'')+'? '+cutoffs.join(' ')).trim():'');
 const fields=rows.map(({label,options,active})=>{
  const item=document.createElement('li'), title=document.createElement('strong'), detail=document.createElement('span');
  title.textContent=label+(fixture.required.includes(label)?' · Required':'');
  const path=options[active]?.path;
  const expiry=path?Math.min(...path.map(check=>appliedExpiry.get(check)??Infinity)):Infinity;
  detail.textContent=path?path.join(' → ')+(Number.isFinite(expiry)?' · valid before '+venueClock(input.start,expiry)+' venue time':''):'No confirmed route';
  if(maxTransfer()&&fixture.required.includes(label)){
   const previousPath=earlier.find(row=>row.label===label);
   const checks=previousPath?.options[previousPath.active]?.path??[];
   const cutoff=Math.min(...checks.map(check=>appliedExpiry.get(check)??Infinity));
   const at=through+(transfers.get(label)??0);
   detail.textContent+=' · '+(path?'Confirmed for':'Needed at')+' '+requested(label)+' venue time';
   if(!path&&cutoff<=at)detail.textContent+=' · Earlier check ended at '+venueClock(input.start,cutoff);
  }
  detail.className=path?'clear':'caution';
  item.append(title,detail);return item;
 });
 const list=$('journey');
 if(fields.length!==list.children.length||fields.some((node,i)=>!node.isEqualNode(list.children[i])))list.replaceChildren(...fields);
}
function invalidate(){
 state=null;change='';deadline=0;generation++;clearTimeout(lease);draw();
}
async function refresh(){
 if(ended||busy||!valid||!navigator.onLine)return;
 busy=true;
 const attempt=generation,started=performance.now();
 try{
  let record,browserRemaining=4500;
  if(token){
   const row=await cloudGuest(token);
   if(attempt!==generation)return;
   if(!row){failure='Guest link not found. Ask for a new link.';invalidate();return;}
   if(!row.snapshot){ended=true;invalidate();return;}
   record=readReplay({...row.snapshot,version:1,revision:row.revision,down:[]});
   record.updatedAt=row.updated_at;
   browserRemaining=14500;
  }else if(browserDrill){
   const entry=JSON.parse(localStorage.getItem('doorway-browser-drill:'+id)??'null');
   if(!entry){ended=true;invalidate();return;}
   browserRemaining=4500-Math.max(0,Date.now()-entry.touched);
   if(!Number.isFinite(browserRemaining)||browserRemaining<=0)throw Error('Operator tab is not current');
   record=readReplay({...entry.view,down:[]});
   record.updatedAt=entry.view.updatedAt;
  }else{
   const response=await fetch('/lab-tickets/'+id,{cache:'no-store',signal:AbortSignal.timeout(2300)});
   if(response.status===404){ended=true;invalidate();return;}
   if(!response.ok)throw Error('Unavailable');
   const view=await response.json();
   record=readReplay({...view,down:[]});
   record.updatedAt=view.updatedAt;
  }
  if(attempt!==generation||record.revision<highest||!navigator.onLine)return;
  if(record.revision>highest)change=state?explainUpdate(state,record):'';
  highest=record.revision;state=record;failure='';deadline=started+browserRemaining;
  clearTimeout(lease);lease=setTimeout(draw,Math.max(0,deadline-performance.now())+2);
  if(linkedArrival!==null){
   const requested=linkedArrival;
   linkedArrival=null;
   url.searchParams.delete('arrival');
   if(token){fragment.delete('arrival');url.hash=fragment.toString();}
   history.replaceState(history.state,'',url);
   if(/^(0|[1-9][0-9]{0,2})$/.test(requested)&&Number(requested)<=120){
    $('arrival').value=requested;chooseArrival();return;
   }
  }
  draw();
 }catch{if(attempt===generation){failure=token?'Venue updates aren’t available. Ask a steward before travelling.':'';invalidate();}}
 finally{busy=false;}
}
function setPendingTiming(pending){
 $('timing-inline').hidden=$('timing-pending').hidden=!pending;
 $('checked-guidance').hidden=pending;
}
function showPendingTiming(){
 const clockChanged=state&&$('clock-arrival').value.trim()!==(selected?venueClock(state.input.start,+$('arrival').value).slice(0,5):'');
 const transferChanged=[...$('transfer-fields').querySelectorAll('input')].some(field=>field.value===''||+field.value!==(transfers.get(field.dataset.destination)??0));
 setPendingTiming(Boolean(clockChanged||transferChanged||$('visit-buffer').value===''||+$('visit-buffer').value!==buffer));
}
$('clock-form').addEventListener('input',showPendingTiming);
$('recheck-trip').onclick=()=>$('clock-form').requestSubmit();
$('clock-form').onsubmit=e=>{
 e.preventDefault();
 if(!state)return;
 const offset=clockOffset(state.input.start,$('clock-arrival').value.trim());
 if(offset===null){
  $('clock-feedback').textContent='Enter HH:MM within the visible venue time window. The previous arrival has not changed.';
  return;
 }
 if(e.submitter?.id==='check-entrance-only'){
  $('visit-buffer').value=0;
  for(const field of $('transfer-fields').querySelectorAll('input'))field.value=0;
 }
 commitBuffer();$('arrival').value=offset;chooseArrival();
 $('ticket-status').focus({preventScroll:true});
 $('ticket-status').scrollIntoView({block:'start'});
};
for(const extra of [5,15])$('delay-'+extra).onclick=()=>{
 const next=+$('arrival').value+extra;
 if(!state||!selected||next>120||performance.now()>=deadline)return;
 $('arrival').value=next;chooseArrival();
 // Keep focus on the arrival entry if the shortcut is no longer available.
 if($('delay-'+extra).disabled)$('clock-arrival').focus();
};
if(selected)$('exact-minute').value=$('arrival').value;
$('arrival-form').onsubmit=e=>{
 e.preventDefault();
 $('arrival').value=$('exact-minute').value;chooseArrival();
};
$('arrival').oninput=chooseArrival;
$('event-start').onclick=()=>{$('arrival').value=0;chooseArrival();};
window.addEventListener('offline',invalidate);
window.addEventListener('online',refresh);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){draw();refresh();}});
if(valid){refresh();setInterval(refresh,token?7500:900);}else invalidate();
