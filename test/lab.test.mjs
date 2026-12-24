import test from 'node:test';
import assert from 'node:assert/strict';
import {examples,parseFixture,assess,contrast,singleFailures,pairedFailures,testFallback,prepareFallbackDraft,readReplay,recoveryPlans,atMinute,auditNotice,compareTrip,routeCutoffs,draftArrivalEffects,guidedFrame,clockOffset,venueClock,guidedFallback} from '../public/lab-model.mjs';
test('shared lift affects two paths but leaves reception intact',()=>{
 const f=parseFixture(examples.learning), bad=new Set(['Main lift']);
 assert.deepEqual(assess(f,bad).missing,['Accessible toilet']);
 assert.deepEqual(contrast(f,bad,new Set()).map(x=>x.label),['Classroom','Accessible toilet']);
 assert.equal(assess(f,bad).rows[2].active,0);
 assert.equal(singleFailures(f)[0].check,'Main lift');
});
test('a different venue needs two distinct checks to complete the trip',()=>{
 const f=parseFixture(examples.arts);
 const bad=new Set(['Foyer ramp','Gate attendant','Quiet room gate']);
 assert.deepEqual(assess(f,bad).missing,['Auditorium','Quiet room']);
 bad.delete('Gate attendant');
 assert.deepEqual(assess(f,bad).missing,['Quiet room']);
 bad.delete('Quiet room gate');
 assert.deepEqual(assess(f,bad).missing,[]);
});
test('invalid plans and unknown replay checks fail; rehearsal and ticket remain separate',()=>{
 const e=examples.arts;
 assert.throws(()=>parseFixture({...e,needs:'Nonexistent'}),/must match/);
 assert.throws(()=>parseFixture({...e,routes:'Foyer: ramp + ramp'}),/distinct path/);
 assert.throws(()=>readReplay({version:1,...e,down:['typo'],published:[]}),/not in/);
 const p=readReplay({version:1,revision:5,...e,down:['Foyer ramp','Gate attendant'],published:['Foyer ramp']});
 assert.deepEqual(assess(p.fixture,p.down).missing,['Auditorium']);
 assert.deepEqual(assess(p.fixture,p.published).missing,[]);
 assert.equal(p.revision,5);
});

test('joint recovery accounts for shared dependencies across required destinations',()=>{
 const f=parseFixture({venue:'Test',routes:'Class: Lift + Hall | Side door\nToilet: Lift | Staff + Gate',needs:'Class + Toilet'});
 assert.deepEqual(recoveryPlans(f,new Set(['Lift','Side door','Staff','Gate'])),{plans:[['Lift']],truncated:false});
 const g=parseFixture(examples.arts);
 const current=new Set(['Foyer ramp','Gate attendant','Quiet room gate']);
 assert.deepEqual(recoveryPlans(g,current),{plans:[['Foyer ramp']],truncated:false});
 assert.equal(recoveryPlans(g,current,1).truncated,true);
});

test('expiry at simulated arrival does not mutate the original check set',()=>{
 const down=new Set(['Ramp']), expiry=new Map([['Staff',20]]);
 assert.deepEqual([...atMinute(down,expiry,19)],['Ramp']);
 assert.deepEqual([...atMinute(down,expiry,20)],['Ramp','Staff']);
 assert.deepEqual([...down],['Ramp']);
});

test('manual notice may retain a false claim or omit a route; written time limits count',()=>{
 const f=parseFixture(examples.arts), down=new Set(['Foyer ramp']);
 const initial=[[0,null],[0,null],[0,null]];
 const stale=auditNotice(f,initial,new Set(['Foyer ramp','Quiet room gate']),19);
 assert.deepEqual([stale.stale,stale.noticeReady,stale.ticketReady],[2,true,false]);
 const omission=auditNotice(f,[[1,null],[-1,null],[0,null]],down,19);
 assert.deepEqual([omission.stale,omission.omitted,omission.noticeReady,omission.ticketReady],[0,1,false,true]);
 const expired=atMinute(down,new Map([['Quiet room gate',20]]),20);
 const permanent=auditNotice(f,[[1,null],[1,null],[0,null]],expired,20);
 const timed=auditNotice(f,[[1,null],[1,20],[0,null]],expired,20);
 assert.deepEqual([permanent.stale,permanent.noticeReady,timed.stale,timed.noticeReady],[1,true,0,false]);
 assert.throws(()=>readReplay({version:1,...examples.arts,down:[],published:[],notice:{claims:[[9,null],...initial.slice(1)],edits:0}}),/Invalid manual notice/);
});

test('guided drill uses the same route evaluator and includes a competent manual baseline',()=>{
 const start=guidedFrame(0,0), outage=guidedFrame(1,0), partial=guidedFrame(2,0);
 assert.equal(start.notice.stale,0);
 assert.deepEqual(outage.ticket.missing,['Screen','Accessible toilet']);
 assert.equal(outage.notice.stale,2);
 assert.deepEqual(partial.ticket.missing,['Accessible toilet']);
 assert.equal(partial.ticket.rows[2].active,0);
 assert.deepEqual(guidedFrame(3,19).ticket.missing,[]);
 assert.deepEqual(guidedFrame(3,20).ticket.missing,['Accessible toilet']);
 assert.equal(guidedFrame(3,20).notice.noticeReady,true);
 assert.equal(guidedFrame(3,20,true).notice.noticeReady,false);
 assert.equal(guidedFrame(3,20,true).notice.stale,0);
 assert.equal(guidedFrame(3,19,true).notice.noticeReady,true);
});

test('venue clock validates offsets and midnight rollover without device time',()=>{
 assert.equal(clockOffset('23:40','23:59'),19);
 assert.equal(clockOffset('23:40','00:00'),20);
 assert.equal(clockOffset('23:40','01:40'),120);
 assert.equal(clockOffset('23:40','01:41'),null);
 assert.equal(clockOffset('23:40','23:39'),null);
 assert.equal(clockOffset('23:40','24:00'),null);
 assert.equal(venueClock('23:40',20),'00:00 next day');
});

test('pair scan finds newly blocked required destinations without counting singleton or optional losses',()=>{
 const f=parseFixture({venue:'Print fair',routes:'Studio: Lift | Ramp\nToilet: Lift\nReception: Ramp | Door',needs:'Studio + Toilet'});
 assert.deepEqual(pairedFailures(f),{tested:3,pairs:[{checks:['Lift','Ramp'],missing:['Studio']}]});
});

test('fallback what-if compares the same pair and retains other expired checks without mutation',()=>{
 const f=parseFixture(examples.learning), pair=['Main lift','Side door'];
 const blocked=atMinute(new Set(),new Map([['Street lobby',10]]),10);
 const {candidate,scenario,...verdict}=testFallback(f,blocked,pair,'Classroom',['New ramp']);
 assert.deepEqual([...scenario],['Street lobby','Main lift','Side door']);
 assert.deepEqual(assess(candidate,new Set([...scenario,'New ramp'])).missing,verdict.before);
 assert.deepEqual(verdict,{
  before:['Classroom','Accessible toilet'],after:['Accessible toilet'],unavailable:[],assumed:['New ramp'],restored:true
 });
 for(const check of ['Side door','Street lobby']){
  const r=testFallback(f,blocked,pair,'Classroom',[check]);
  assert.deepEqual(r.after,r.before);
  assert.deepEqual(r.unavailable,[check]);
  assert.equal(r.restored,false);
 }
 assert.deepEqual([...blocked],['Street lobby']);
 assert.equal(f.destinations.get('Classroom').length,2);
 assert.throws(()=>testFallback(f,blocked,pair,'Classroom',['main Lift']),/Similar check names/);
});

test('guided replacement respects the toilet cutoff independently of the screen fallback',()=>{
 assert.deepEqual(guidedFallback(20,20,['Usher','Street ramp']).after,['Screen','Accessible toilet']);
 assert.deepEqual(guidedFallback(20,20,['Street ramp']).after,['Accessible toilet']);
 assert.deepEqual(guidedFallback(19,20,['Street ramp']).after,[]);
 assert.deepEqual(guidedFallback(20,30,['Street ramp']).after,[]);
});

test('matched quayside rehearsal agrees with a fully maintained notice at both arrivals',()=>{
 const fixture=parseFixture({
  venue:'Quayside Repair Fair',
  routes:'Repair hall: Platform lift | Canal ramp + Ramp marshal\nAccessible washroom: Platform lift | Market gate + Washroom steward\nWelcome desk: Street entrance',
  needs:'Repair hall + Accessible washroom'
 });
 for(const stewardConfirmed of [false,true]){
  const unavailable=new Set(stewardConfirmed?['Platform lift']:['Platform lift','Washroom steward']);
  const expiry=new Map(stewardConfirmed?[['Washroom steward',37]]:[]);
  for(const minute of [36,37]){
   const effective=atMinute(unavailable,expiry,minute);
   const accurate=[[1,null],stewardConfirmed?[1,37]:[-1,null],[0,null]];
   const audit=auditNotice(fixture,accurate,effective,minute);
   assert.equal(audit.ticketReady,stewardConfirmed&&minute===36);
   assert.equal(audit.noticeReady,audit.ticketReady);
   assert.equal(audit.stale,0);
   assert.equal(audit.omitted,0);
  }
 }
});

test('route cutoff list includes detours and losses, but ignores unused and optional expiries',()=>{
 const fixture=parseFixture({venue:'Juniper',routes:'Studio: Terrace | Garden\nWashroom: Gate\nDesk: Lobby',needs:'Studio + Washroom'});
 const expiry=new Map([['Terrace',15],['Lobby',16],['Gate',20],['Garden',25]]);
 assert.deepEqual(routeCutoffs(fixture,new Set(),expiry),[
  {minute:15,changes:[{label:'Studio',before:0,after:1}]},
  {minute:20,changes:[{label:'Washroom',before:0,after:-1}]},
  {minute:25,changes:[{label:'Studio',before:1,after:-1}]}
 ]);
 assert.deepEqual(routeCutoffs(fixture,new Set(['Terrace']),expiry).map(e=>e.minute),[20,25]);
});

test('draft arrival effects isolate the window created by moving an applied expiry',()=>{
 const fixture=parseFixture({venue:'Juniper',routes:'Studio: Terrace | Garden\nWashroom: Gate',needs:'Studio + Washroom'});
 const applied=new Map([['Terrace',15],['Gate',20]]);
 const draft=new Map([['Terrace',15],['Gate',25]]);
 assert.deepEqual(draftArrivalEffects(fixture,new Set(),applied,new Set(),draft),[
  {from:20,until:25,changes:[{label:'Washroom',before:-1,after:0}]}
 ]);
 assert.deepEqual(draftArrivalEffects(fixture,new Set(),applied,new Set(),applied),[]);
});

test('Apply compares required destination cutoffs at the same trip time without mutating snapshots',()=>{
 const f=parseFixture({venue:'Hall',routes:'Studio: Lift | Ramp\nToilet: Gate\nCafe: Side door',needs:'Studio + Toilet'});
 const applied={down:new Set(),expiry:new Map([['Lift',20],['Gate',20]])};
 const draft={down:new Set(['Side door']),expiry:new Map([['Lift',21],['Gate',21]])};
 const times={through:19,transfers:new Map([['Studio',1],['Toilet',1]])};
 const diff=compareTrip(f,applied,draft,times,[[0,null],[0,null],[0,null]]);
 assert.deepEqual(diff.rows.map(r=>[r.label,r.at,r.staleBefore,r.staleAfter]),[['Studio',20,true,false],['Toilet',20,true,false]]);
 const [studio,toilet]=diff.rows;
 assert.deepEqual(studio.from.path,['Ramp']);
 assert.deepEqual(studio.restored,[{check:'Lift',until:20}]);
 assert.deepEqual(studio.to.limits,[{check:'Lift',until:21}]);
 assert.deepEqual(toilet.from.blocked,[{check:'Gate',until:20}]);
 assert.deepEqual(diff.currentMissing,['Toilet']);
 assert.deepEqual(diff.draftMissing,[]);
 const atCutoff=compareTrip(f,applied,draft,{...times,through:20});
 assert.deepEqual(atCutoff.draftMissing,['Toilet']);
 assert.deepEqual(atCutoff.rows[0].to.blocked,[{check:'Gate',until:21}]);
 assert.equal(atCutoff.rows[0].noticePath,null);
 const beforeCutoffs=compareTrip(f,applied,draft,{...times,through:18});
 assert.deepEqual(beforeCutoffs.rows.map(r=>r.from.path),beforeCutoffs.rows.map(r=>r.to.path));
 assert.deepEqual(beforeCutoffs.rows.map(r=>r.to.limits[0].until),[21,21]);
 assert.deepEqual([...applied.expiry],[['Lift',20],['Gate',20]]);
 assert.equal(applied.down.size,0);
});


test('copying a rehearsed fallback prepares an isolated draft with new checks unconfirmed',()=>{
 const plan={...examples.learning,start:'18:15'};
 const pair=['Main lift','Side door'];
 const oldDown=new Set(['Toilet corridor']),oldExpiry=new Map([['Class corridor',25]]);
 const next=prepareFallbackDraft(plan,oldDown,oldExpiry,pair,'Classroom',['Street ramp','Ramp attendant']);
 assert.equal(next.input.start,'18:15');
 assert.deepEqual([...next.expiry],[...oldExpiry]);
 assert.deepEqual(assess(next.fixture,next.down).missing,['Classroom','Accessible toilet']);
 next.down.delete('Street ramp');
 assert.deepEqual(assess(next.fixture,next.down).missing,['Classroom','Accessible toilet']);
 next.down.delete('Ramp attendant');
 assert.deepEqual(assess(next.fixture,next.down).missing,['Accessible toilet']);
 assert.deepEqual([...oldDown],['Toilet corridor']);
 assert.equal(parseFixture(plan).dependencies.has('Street ramp'),false);
 next.expiry.clear();
 assert.equal(oldExpiry.get('Class corridor'),25);
});

test('pre-event audit verifies a minimum fix at the destination deadline',async()=>{
 const {preEventAudit,parseFixture}=await import('../public/lab-model.mjs');
 const fixture=parseFixture({venue:'Cinema',routes:'Toilet: Lift + Door | Ramp + Key',needs:'Toilet'});
 const row=preEventAudit(fixture,new Set(['Lift','Door']),new Map([['Key',20]]),19,new Map([['Toilet',1]]))[0];
 assert.deepEqual([row.status,row.at,row.checks,row.verified],['Unconfirmed',20,['Key'],true]);
 assert.equal(preEventAudit(fixture,new Set(['Lift']),new Map(),19,new Map())[0].status,'Confirmed alternative');
});
