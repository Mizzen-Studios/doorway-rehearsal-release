export const examples={
 learning:{venue:'Rivet Centre · evening class',routes:'Classroom: Main lift + Class corridor | Side door + Door attendant\nAccessible toilet: Main lift + Toilet corridor\nReception: Street lobby',needs:'Classroom + Accessible toilet',incident:'Main lift',sampleDown:['Main lift','Door attendant']},
 arts:{venue:'Harbour Arts · matinee',routes:'Auditorium: Foyer ramp + Auditorium doors | Courtyard ramp + Gate attendant\nQuiet room: Foyer ramp + Quiet room corridor | Courtyard ramp + Quiet room gate\nBox office: Street lobby',needs:'Auditorium + Quiet room',incident:'Foyer ramp',sampleDown:['Foyer ramp','Quiet room gate']}
};
const parts=(line,delimiter)=>line.split(delimiter).map(s=>s.trim());
export function parseFixture({venue,routes,needs}){
 if(typeof venue!=='string'||!venue.trim()||venue.length>100||typeof routes!=='string'||routes.length>5000||typeof needs!=='string'||needs.length>500)throw Error('Enter a venue name and a short set of routes and requirements.');
 const destinations=new Map(), dependencies=new Set();
 const lines=routes.split('\n').map(s=>s.trim()).filter(Boolean);
 if(!lines.length||lines.length>12)throw Error('Enter 1–12 destinations, one per line.');
 for(const [i,line] of lines.entries()){
  const [label,...rest]=parts(line,':');
  const valid=s=>s.length>0&&s.length<=64;
  if(!valid(label)||rest.length!==1||destinations.has(label))throw Error('Line '+(i+1)+': use a unique destination followed by a colon.');
  const paths=parts(rest[0],'|').map(path=>parts(path,'+'));
  if(paths.length>6||paths.some(p=>p.length>8||p.some(d=>!valid(d))||new Set(p).size!==p.length))throw Error('Line '+(i+1)+': enter up to six distinct path options with 1–8 named checks each.');
  paths.flat().forEach(d=>dependencies.add(d));
  destinations.set(label,paths);
 }
 if(dependencies.size>36)throw Error('Use at most 36 different checks per drill.');
 const folded=new Map();
 for(const name of dependencies){
  const key=name.toLowerCase().replace(/\s+/g,' ');
  if(folded.has(key))throw Error('Similar check names: “'+folded.get(key)+'” and “'+name+'”. Use identical spelling for the same check or distinct names for different checks.');
  folded.set(key,name);
 }
 const required=parts(needs,'+');
 if(required.some(r=>!destinations.has(r))||new Set(required).size!==required.length)throw Error('Required destinations must match unique route names exactly.');
 return {venue:venue.trim(),destinations,dependencies,required};
}
export function buildPlan(input,destinations){
 const clean=name=>{
  const value=name.trim();
  if(!value||/[:+|\r\n]/.test(value))throw Error('Enter a name in every field. Names cannot contain a colon, plus sign or vertical bar.');
  return value;
 };
 const rows=destinations.map(d=>({label:clean(d.label),required:d.required,paths:d.paths.map(path=>path.map(clean))}));
 const result={...input,routes:rows.map(d=>d.label+': '+d.paths.map(path=>path.join(' + ')).join(' | ')).join('\n'),
  needs:rows.filter(d=>d.required).map(d=>d.label).join(' + ')};
 if(!result.needs)throw Error('Mark at least one destination the guest must reach.');
 parseFixture(result);
 return result;
}
export function assess(fixture,down=new Set()){
 const rows=Array.from(fixture.destinations,([label,paths])=>{
  const options=paths.map(path=>({path,blocked:path.filter(check=>down.has(check))}));
  return {label,active:options.findIndex(p=>!p.blocked.length),options};
 });
 const missing=rows.filter(row=>fixture.required.includes(row.label)&&row.active<0).map(row=>row.label);
 return {rows,missing};
}
export function contrast(fixture,next,prior,priorFixture=fixture){
 const rows=assess(fixture,next).rows, before=assess(priorFixture,prior).rows;
 return before.flatMap((row,i)=>row.active===rows[i].active?[]:[{label:row.label,before:row.active,after:rows[i].active}]);
}
export function singleFailures(fixture){
 return [...fixture.dependencies].map(check=>{
  const down=new Set([check]), report=assess(fixture,down);
  return {check,missing:report.missing,changes:contrast(fixture,down,new Set())};
 }).sort((a,b)=>b.missing.length-a.missing.length||b.changes.length-a.changes.length);
}
// A pair qualifies per destination: neither failure alone can block it.
export function pairedFailures(fixture){
 const checks=[...fixture.dependencies];
 const single=checks.map(check=>new Set(assess(fixture,new Set([check])).missing));
 const pairs=[];
 for(let i=0;i<checks.length;i++)for(let j=i+1;j<checks.length;j++){
  const pair=[checks[i],checks[j]];
  const missing=assess(fixture,new Set(pair)).missing.filter(name=>!single[i].has(name)&&!single[j].has(name));
  if(missing.length)pairs.push({checks:pair,missing});
 }
 return {tested:checks.length*(checks.length-1)/2,pairs:pairs.sort((a,b)=>b.missing.length-a.missing.length)};
}
function fallbackPlan(input,fixture,destination,checks){
 if(!fixture.required.includes(destination))throw Error('Choose an affected destination.');
 return buildPlan(input,[...fixture.destinations].map(([label,paths])=>({
  label,required:fixture.required.includes(label),paths:label===destination?[...paths,checks]:paths
 })));
}
export function prepareFallbackDraft(input,down,expiry,pair,destination,checks){
 const fixture=parseFixture(input);
 const plan=fallbackPlan(input,fixture,destination,checks);
 const candidate=parseFixture(plan);
 const newChecks=[...candidate.dependencies].filter(check=>!fixture.dependencies.has(check));
 return {input:plan,fixture:candidate,down:new Set([...down,...pair,...newChecks]),expiry:new Map(expiry)};
}
export function testFallback(fixture,blocked,pair,destination,checks){
 const candidate=parseFixture(fallbackPlan({venue:fixture.venue},fixture,destination,checks));
 const scenario=new Set([...blocked,...pair]);
 const before=assess(fixture,scenario),after=assess(candidate,scenario);
 return {candidate,scenario,before:before.missing,after:after.missing,unavailable:checks.filter(check=>scenario.has(check)),
  assumed:checks.filter(check=>!fixture.dependencies.has(check)),
  restored:before.missing.includes(destination)&&!after.missing.includes(destination)};
}
export const DEFAULT_START='18:30';
export function clockMinute(clock){
 if(typeof clock!=='string'||!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(clock))return null;
 const [h,m]=clock.split(':').map(Number);return h*60+m;
}
export function clockOffset(start,arrival){
 const a=clockMinute(start),b=clockMinute(arrival);
 if(a===null||b===null)return null;
 const offset=(b-a+1440)%1440;
 return offset<=120?offset:null;
}
export function venueClock(start,offset){
 const raw=clockMinute(start)+offset,m=raw%1440;
 return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')+(raw>=1440?' next day':'');
}
export function replyForState(reply,fixture,down,expiry){
 if(reply==null)return null;
 const {check,until}=reply;
 if(!fixture.dependencies.has(check))return null;
 if(until===null)return down.has(check)?{check,until}:null;
 return Number.isInteger(until)&&until>=1&&until<=120&&!down.has(check)&&expiry.get(check)===until?{check,until}:null;
}
export function readReplay(value){
 if(value?.version!==1||!Array.isArray(value.down)||!Array.isArray(value.published))throw Error('Choose a Doorway Rehearsal drill (format 1).');
 const {venue,routes,needs,start=DEFAULT_START}=value;
 if(clockMinute(start)===null)throw Error('Enter a valid event start in 24-hour venue time.');
 const fixture=parseFixture({venue,routes,needs});
 const baseline=value.baseline??[];
 if(!Array.isArray(baseline)||[...value.down,...value.published,...baseline].some(x=>!fixture.dependencies.has(x)))throw Error('The drill refers to a check that is not in its route plan.');
 function readExpiry(data){
  if(!Array.isArray(data)||data.length>36||data.some(row=>!Array.isArray(row)||row.length!==2||!fixture.dependencies.has(row[0])||!Number.isInteger(row[1])||row[1]<1||row[1]>120))throw Error('Invalid simulated check expiry.');
  return new Map(data);
 }
 const minute=value.minute??0;
 if(!Number.isInteger(minute)||minute<0||minute>120)throw Error('Invalid rehearsal time.');
 const revision=value.revision??1;
 if(!Number.isSafeInteger(revision)||revision<1||revision>1000000)throw Error('Invalid practice ticket revision.');
 const published=new Set(value.published), appliedExpiry=readExpiry(value.appliedExpiry??[]);
 const reply=replyForState(value.reply,fixture,published,appliedExpiry);
 if(value.reply!=null&&!reply)throw Error('Invalid applied venue reply.');
 return {reply,minute,notice:readNotice(fixture,value.notice),expiry:readExpiry(value.expiry??[]),appliedExpiry:readExpiry(value.appliedExpiry??[]),revision,input:{venue,routes,needs,start},fixture,down:new Set(value.down),published:new Set(value.published),baseline:new Set(baseline)};
}

/** Exact smallest joint recovery sets except when pruning to the explicit search budget. */
export function recoveryPlans(fixture,down,limit=256,unrenewable=new Set()){
 let frontier=[[]],truncated=false;
 for(const destination of fixture.required){
  const additions=fixture.destinations.get(destination).filter(path=>!path.some(check=>unrenewable.has(check))).map(path=>path.filter(check=>down.has(check)));
  if(!additions.length)return {plans:[],truncated:false};
  const unique=new Map();
  for(const base of frontier)for(const extra of additions){
   const set=[...new Set([...base,...extra])].sort();
   unique.set(JSON.stringify(set),set);
  }
  const kept=[];
  for(const option of [...unique.values()].sort((a,b)=>a.length-b.length)){
   if(kept.some(prior=>prior.length<option.length&&prior.every(item=>option.includes(item))))continue;
   if(kept.length===limit){truncated=true;break;}
   kept.push(option);
  }
  frontier=kept;
 }
 return {plans:frontier.filter(set=>set.length===frontier[0].length).slice(0,4),truncated};
}

export function atMinute(down,expiry,minute){
 const unavailable=new Set(down);
 for(const [check,until] of expiry)if(minute>=until)unavailable.add(check);
 return unavailable;
}

export function assessTrip(fixture,down,expiry,through,transfers){
 const read=at=>assess(fixture,atMinute(down,expiry,at));
 const base=read(through);
 const rows=base.rows.map((row,i)=>transfers.has(row.label)?read(through+transfers.get(row.label)).rows[i]:row);
 return {rows,missing:rows.filter(row=>fixture.required.includes(row.label)&&row.active<0).map(row=>row.label)};
}

// Compare the same required-by minute on both snapshots, including evidence that
// can change even when the preferred path or confirmation verdict does not.
export function compareTrip(fixture,applied,draft,{through,transfers},claims){
 const inspect=({down,expiry,fixture:plan=fixture})=>{
  const trip=assessTrip(plan,down,expiry,through,transfers);
  return {...trip,notice:claims?noticeEntries(trip.rows,claims,through,transfers):[]};
 };
 const current=inspect(applied), proposed=inspect(draft);
 const evidence=(row,{down,expiry})=>{
  const describe=checks=>[...new Set(checks)].map(check=>({check,until:down.has(check)?null:expiry.get(check)??null}));
  const path=row.options[row.active]?.path??null;
  const end=path?Math.min(...path.map(check=>expiry.get(check)??Infinity)):Infinity;
  return {path,limits:Number.isFinite(end)?describe(path.filter(check=>expiry.get(check)===end)):[],
   blocked:path?[]:describe(row.options.flatMap(option=>option.blocked))};
 };
 const rows=current.rows.flatMap((before,i)=>{
  if(!fixture.required.includes(before.label))return [];
  const after=proposed.rows[i];
  const from=evidence(before,applied), to=evidence(after,draft);
  const noticeBefore=current.notice[i], noticeAfter=proposed.notice[i];
  const changed=JSON.stringify(from)!==JSON.stringify(to);
  if(!changed&&!noticeBefore?.stale&&!noticeAfter?.stale)return [];
  const explaining=(row,index,state)=>!row.options[index]?[]:evidence({active:-1,options:[row.options[index]]},state).blocked;
  return [{label:before.label,at:through+(transfers.get(before.label)??0),from,to,changed,
   displaced:from.path&&to.path&&before.active!==after.active?explaining(after,before.active,draft):[],
   restored:from.path&&to.path&&before.active!==after.active?explaining(before,after.active,applied):[],
   noticePath:(noticeBefore?.stale||noticeAfter?.stale)?noticeBefore.path:null,
   staleBefore:!!noticeBefore?.stale,staleAfter:!!noticeAfter?.stale}];
 });
 return {rows,currentMissing:current.missing,draftMissing:proposed.missing};
}

// Same routes and arrival as the ticket, but the notice changes only when its author saves it.
export function routeCutoffs(fixture,published,expiry){
 return [...new Set(expiry.values())].sort((a,b)=>a-b).flatMap(minute=>{
  const before=atMinute(published,expiry,minute-1), after=atMinute(published,expiry,minute);
  const changes=contrast(fixture,after,before).filter(row=>fixture.required.includes(row.label));
  return changes.length?[{minute,changes}]:[];
 });
}

export function draftArrivalEffects(fixture,applied,appliedExpiry,draft,draftExpiry,appliedFixture=fixture){
 const edges=[0,...new Set([...appliedExpiry.values(),...draftExpiry.values()]),121].sort((a,b)=>a-b);
 const effects=[];
 for(let i=0;i<edges.length-1;i++){
  const from=edges[i],until=edges[i+1];
  const changes=contrast(fixture,atMinute(draft,draftExpiry,from),atMinute(applied,appliedExpiry,from),appliedFixture)
   .filter(row=>fixture.required.includes(row.label));
  if(!changes.length)continue;
  const previous=effects.at(-1);
  if(previous?.until===from&&JSON.stringify(previous.changes)===JSON.stringify(changes))previous.until=until;
  else effects.push({from,until,changes});
 }
 return effects;
}

function noticeEntries(rows,claims,through,transfers){
 return rows.map(({label,active,options},i)=>{
  const [path,until]=claims[i];
  const requiredBy=through+(transfers.get(label)??0);
  const shown=until!==null&&requiredBy>=until?-1:path;
  const stale=shown>=0&&(options[shown]?.blocked.length??1)>0;
  return {label,shown,until,stale,omitted:shown<0&&active>=0,path:options[shown]?.path};
 });
}

export function auditNotice(fixture,claims,down,minute,{expiry=new Map(),through=minute,transfers=new Map()}={}){
 const {rows,missing}=assessTrip(fixture,down,expiry,through,transfers);
 const entries=noticeEntries(rows,claims,through,transfers);
 const noticeReady=entries.every(e=>!fixture.required.includes(e.label)||e.shown>=0);
 return {entries,rows,missing,noticeReady,ticketReady:missing.length===0,stale:entries.filter(e=>e.stale).length,
  omitted:entries.filter(e=>e.omitted).length};
}

export function readNotice(fixture,notice){
 if(notice==null)return null;
 const rows=[...fixture.destinations.values()];
 if(!Array.isArray(notice.claims)||notice.claims.length!==rows.length||
   !Number.isSafeInteger(notice.edits)||notice.edits<0||
   notice.claims.some((c,i)=>!Array.isArray(c)||c.length!==2||!Number.isInteger(c[0])||
     c[0]<-1||c[0]>=rows[i].length||(c[1]!==null&&(c[0]===-1||!Number.isInteger(c[1])||c[1]<1||c[1]>120))))throw Error('Invalid manual notice in drill.');
 return {claims:notice.claims,edits:notice.edits};
}

const cinemaInput={venue:'Lakeside Cinema',routes:'Screen: Lobby lift | Side ramp + Usher | Street ramp\nAccessible toilet: Lobby lift | Courtyard + Keyholder\nBox office: Street door',needs:'Screen + Accessible toilet'};
const cinema=parseFixture(cinemaInput);
export function guidedFrame(step,minute,corrected=false,replyUntil=20,rampApplied=false){
 const failed=[[],['Lobby lift','Usher','Keyholder'],['Lobby lift','Keyholder'],['Lobby lift']][step].concat(step===3&&rampApplied?['Usher']:['Street ramp']);
 const expiry=new Map(step===3?[['Keyholder',replyUntil]]:[]);
 const down=atMinute(new Set(failed),expiry,minute);
 const ticket=assess(cinema,down);
 // The last stage fairly starts with the recovered routes written into the notice,
 // but the author has not yet included the keyholder's end time.
 const edited=typeof corrected==='object'?corrected:null;
 const claims=step===3&&edited?[[edited.screen,null],[1,edited.cutoff],[0,null]]:corrected===true?(step===3?[[rampApplied?2:1,null],[1,replyUntil],[0,null]]:ticket.rows.map(r=>[r.active,null])):
  step===3?[[1,null],[1,null],[0,null]]:[[0,null],[0,null],[0,null]];
 return {ticket,notice:auditNotice(cinema,claims,down,minute),replay:{version:1,...cinemaInput,revision:step+1,down:failed,published:failed,minute,expiry:[...expiry],appliedExpiry:[...expiry],notice:{claims,edits:edited?.edits??(corrected===true?1:0)}}};
}

export function guidedFallback(minute,replyUntil,proposal){
 const {replay}=guidedFrame(3,minute,false,replyUntil);
 const failed=atMinute(new Set([...replay.published,'Usher']),new Map(replay.appliedExpiry),minute);
 const before=assess(cinema,failed).missing;
 const after=proposal.includes('Usher')?before:assess(cinema,new Set([...failed].filter(check=>check!=='Street ramp'))).missing;
 return {before,after,unavailable:proposal.includes('Usher')?['Usher']:[],assumed:['Street ramp']};
}

export function preEventAudit(fixture, down, expiry, arrival, transfers, disruptions=[]){
 const failed=new Set([...down,...disruptions]);
 return assessTrip(fixture,failed,expiry,arrival,transfers).rows.filter(r=>fixture.required.includes(r.label)).map(r=>{
  const at=arrival+(transfers.get(r.label)??0);
  const blockers=atMinute(failed,expiry,at);
  const candidate=[...r.options].sort((a,b)=>a.blocked.length-b.blocked.length)[0];
  const checks=r.active<0?candidate.blocked:[];
  const retest=new Set([...blockers].filter(c=>!checks.includes(c)));
  return {destination:r.label,at,status:r.active<0?'Unconfirmed':r.active===0?'Confirmed':'Confirmed alternative',
   path:r.options[r.active]?.path,
   checks, verified:checks.length>0&&candidate.path.every(c=>!retest.has(c))};
 });
}
