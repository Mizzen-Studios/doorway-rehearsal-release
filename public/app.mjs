import {labels, name, initial, evaluate, change, freshReply} from './model.mjs';
const main=document.querySelector('main');
const links='<nav class="links" aria-label="Demo views"><a href="/">Event desk</a><a href="/guest">Guest ticket</a><a href="/notice">Comparison notice</a></nav>';
const fallback='<details><summary>Contact and next class</summary><p>Sample access desk: staffed 18:00–19:15. This rehearsal has no real contact number. If a route you need is unconfirmed and staff cannot check it, do not rely on the route; ask about the next class.</p><p>Sample next class: next Tuesday, 18:30. Confirm its routes separately.</p></details>';
const row=({id,status,validUntil})=>'<section class="item" data-route="'+id+'"><h3>'+labels[id]+'</h3><p class="'+(['side','checked'].includes(status)?'clear':'caution')+'">'+({
 unknown:'No route confirmed', unavailable:"Can't check current routes",side:'Step-free via staffed side door. Checked clear width: 92 cm. Staff check expires at '+(Number.isFinite(validUntil)?new Date(validUntil).toLocaleTimeString():'an unknown time')+'.',
 checked:id==='reception'?'Step-free via street-level lobby.':'Step-free via Lift A.'}[status])+'</p></section>';
const down=Object.keys(labels).map(id=>({id,status:'unavailable'}));
const ticket='<article class="ticket"><h2>Digital skills at Rivet Centre</h2><p>Tonight at 18:30 · sample event</p><p id="version" class="meta"></p><div role="status" aria-live="polite" aria-atomic="true"><p id="decision" class="banner"></p><div id="routes"></div></div>'+fallback+'</article>';
function watch(){
 let highest=0,gen=0,last='',timer,active=false,pending=null;
 const render=(rows,version)=>{
   const key=JSON.stringify(rows);
   if(key!==last){
     const classroom=rows.find(r=>r.id==='classroom').status, toilet=rows.find(r=>r.id==='toilet').status;
     document.getElementById('decision').textContent=classroom==='unavailable'?'Live check unavailable. See contact and next class before relying on a route.':classroom==='unknown'?'Classroom and accessible toilet routes are unconfirmed. Check with the sample access desk before travelling.':toilet==='unknown'?'Classroom route confirmed; accessible toilet route unconfirmed. If you need both, check before travelling. If the route can’t be confirmed, the next sample class is Tuesday at 18:30.':'Classroom and accessible toilet routes both checked in this rehearsal.';
     document.getElementById('routes').innerHTML=rows.map(row).join('');last=key;
   }
   document.getElementById('version').textContent=version;
 };
 const invalidate=()=>{gen++;active=false;clearTimeout(timer);render(down,'Live check unavailable');};
 invalidate();
 async function refresh(){
   if(pending===gen)return;
   const mine=++gen, before=performance.now();pending=mine;
   try{
     const r=await fetch('/status',{cache:'no-store',signal:AbortSignal.timeout(3000)});
     if(!r.ok)throw Error();
     const d=await r.json(), elapsed=performance.now()-before;
     if(mine!==gen)return;
     if(!freshReply({generation:mine,current:gen,rev:d.rev,highest,lease:d.lease,elapsed}))return invalidate();
     highest=d.rev; active=true; clearTimeout(timer);
     render(d.readings,'Current check · Revision '+d.rev);
     timer=setTimeout(()=>{if(active)invalidate();},d.lease-elapsed);
   }catch{if(mine===gen)invalidate();}finally{if(pending===mine)pending=null;}
 }
 window.addEventListener('offline',invalidate);
 window.addEventListener('online',refresh);
 window.addEventListener('focus',()=>{invalidate();refresh();});
 document.addEventListener('visibilitychange',()=>{invalidate();if(!document.hidden)refresh();});
 setInterval(()=>{if(!document.hidden&&navigator.onLine)refresh();},1800);
 refresh();return refresh;
}
if(location.pathname==='/guest'){
 main.innerHTML='<div class="solo"><h1>Can I get to class?</h1>'+links+ticket+'</div>';watch();
}else if(location.pathname==='/notice'){
 main.innerHTML='<div class="solo"><h1>Editable notice</h1>'+links+'<article class="ticket"><h2>Digital skills at Rivet Centre</h2><p>Tonight at 18:30 · sample event</p><p class="meta">Manual checklist. Originally posted before the incident.</p><div id="notice"></div>'+fallback+'</article></div>';
 fetch('/notice-data').then(r=>r.json()).then(d=>{
  const rows=Object.keys(labels).map((id,i)=>({id,status:!d.updated||d.values[i]?'checked':'unknown'}));
  document.getElementById('notice').innerHTML=rows.map(row).join('');
 }).catch(()=>{document.getElementById('notice').textContent='Could not load notice.';});
}else{
 main.innerHTML='<div class="intro"><p><a href="/lab.html">Open the reusable Venue Lab</a></p><h1>Rehearse the outage.<br>Keep the guest link.</h1><p>One lift serves two destinations. Practise the change before you publish it.</p>'+links+'</div><div class="grid"><div><section class="panel"><h2>1. Rehearse before class</h2><p>Try a lift closure privately. This does not change the guest ticket.</p><div class="track"><strong>Lift A</strong><ul><li>Classroom via the hall corridor</li><li>Accessible toilet via the toilet corridor</li></ul><strong>Independent: reception via street-level lobby</strong></div><button id="simulate">Rehearse lift outage</button><div id="forecast" role="status"></div></section><section class="panel"><h2>2. Practise publishing</h2><p>Changes in this panel reach the sample guest ticket on the local server. Nothing is published to the web.</p><button class="warn" id="withdraw">Withdraw Lift A routes</button><fieldset><legend>Check the classroom fallback</legend><label><input id="width" type="checkbox"> Clear side-door width checked: 92 cm</label><label><input id="staff" type="checkbox"> Staffing checked: valid for 60 seconds in this drill</label></fieldset><button id="restore">Publish classroom fallback</button><button id="staff-leaves" class="secondary">Report side-door staff leaving</button><p id="feedback" role="status"></p><details><summary>Revision history</summary><ol id="log" class="desklog"></ol></details></section><section class="panel"><h2>Compare the manual notice</h2><p>Withdrawal comparison only. Find and update each affected destination yourself, then reload the notice. This comparison does not model alternate routes.</p><fieldset><legend>Routes marked as confirmed</legend>'+Object.entries(labels).map(([id,label])=>'<label><input name="notice" type="checkbox" checked> '+label+'</label>').join('')+'</fieldset><button id="saveNotice">Save notice</button><p id="notice-msg" role="status"></p><a href="/notice">See the notice</a></section></div><aside aria-label="Guest ticket preview">'+ticket+'</aside></div>';
 const refresh=watch();
 let revision=null,working=false;
 function record(data){
   revision=data.state.rev;
   document.getElementById('log').replaceChildren(...data.log.map(({rev,type})=>Object.assign(document.createElement('li'),{textContent:'Revision '+rev+': '+({withdraw:'Lift A routes withdrawn',restore:'Classroom fallback published','staff-leaves':'Staffing invalidated'}[type])})));
 }
 async function send(action,feedback){
   if(working)return; working=true;
   const message=document.getElementById(feedback);
   try{
     const r=await fetch('/desk',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(action)});
     const data=await r.json();if(data.state)record(data);
     message.textContent=r.ok?({withdraw:'Withdrawn. Classroom and toilet routes are unconfirmed.',restore:'Classroom fallback published. Toilet route still unconfirmed.','staff-leaves':'Staffing invalidated. Classroom fallback is unconfirmed.',notice:'Manual notice saved.'}[action.type]):'Not published. Recheck the current ticket and evidence before trying again.';
     if((r.ok||r.status===409)&&action.type!=='notice'){document.getElementById('width').checked=false;document.getElementById('staff').checked=false;}
     refresh();
   }catch{message.textContent='Could not publish. Check the connection and try again.';}finally{working=false;}
 }
 fetch('/desk').then(r=>r.json()).then(data=>{record(data);if(data.notice.updated)document.querySelectorAll('[name=notice]').forEach((el,i)=>{el.checked=data.notice.values[i];});}).catch(()=>{document.getElementById('feedback').textContent='Could not load the practice desk.';});
 document.getElementById('simulate').onclick=()=>{
   const now=Date.now();const result=evaluate(change(initial(now),{type:'withdraw'},now),now);
   const msg=result.map(({id,active,options})=>'<li><strong>'+labels[id]+':</strong> '+(active>=0?'unchanged':options.length>1?'side-door fallback needs '+options[1].missing.map(k=>name[k]).join(' and '):'no standby route')+'</li>');
   document.getElementById('forecast').innerHTML='<p class="banner">2 affected destinations. Reception unchanged. Guest ticket not changed.</p><ul>'+msg.join('')+'</ul>';
 };
 for(const type of ['withdraw','restore','staff-leaves']) document.getElementById(type).onclick=()=>send({type,expected:revision,width:document.getElementById('width').checked,staff:document.getElementById('staff').checked},'feedback');
 document.getElementById('saveNotice').onclick=()=>send({type:'notice',values:[...document.querySelectorAll('[name=notice]')].map(e=>e.checked)},'notice-msg');
}
