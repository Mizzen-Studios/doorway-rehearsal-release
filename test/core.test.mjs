import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,change,publicView,freshReply} from '../public/model.mjs';
const tick=1e5;
const status=(s,t)=>publicView(s,t).readings.map(r=>r.status);
const base=initial(tick),out=change(base,{type:'withdraw'},tick+1);
const confirm={type:'restore',expected:12,width:true,staff:true};
test('one withdrawal selectively updates both affected destinations',()=>{assert.deepEqual(status(base,tick),['checked','checked','checked']);assert.equal(out.rev,12);assert.deepEqual(status(out,tick+1),['unknown','unknown','checked']);});
test('stale revision, incomplete evidence and competing restoration cannot publish',()=>{assert.equal(change(out,{...confirm,expected:11},tick+2),null);assert.equal(change(out,{...confirm,staff:false},tick+2),null);const once=change(out,confirm,tick+2);assert.equal(change(once,confirm,tick+3),null);});
test('partial restoration expires at the boundary, without changing revision',()=>{const s=change(out,confirm,tick+2);assert.deepEqual(status(s,s.until-1),['side','unknown','checked']);assert.equal(publicView(s,s.until-1).lease,1);assert.deepEqual(status(s,s.until),['unknown','unknown','checked']);assert.equal(publicView(s,s.until).rev,13);});
test('staff departure withdraws the time-limited fallback',()=>{const s=change(out,confirm,tick+2);assert.deepEqual(status(change(s,{type:'staff-leaves'},tick+3),tick+3),['unknown','unknown','checked']);});
test('late generation, old revision and expiry are all rejected',()=>{const f={generation:5,current:5,rev:12,highest:12,lease:5000,elapsed:4999};assert.ok(freshReply(f));assert.equal(freshReply({...f,generation:4}),false);assert.equal(freshReply({...f,rev:11}),false);assert.equal(freshReply({...f,elapsed:5000}),false);});
test('departure invalidates pending checks even when no fallback was published',()=>{
 const departed=change(out,{type:'staff-leaves'},tick+2);
 assert.equal(departed.rev,13);
 assert.equal(change(departed,confirm,tick+3),null);
 assert.deepEqual(status(departed,tick+3),['unknown','unknown','checked']);
});
