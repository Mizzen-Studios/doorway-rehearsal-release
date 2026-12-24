import {parseFixture,preEventAudit,auditNotice} from '../public/lab-model.mjs';
const seed=Number(process.argv[2]??1210);
if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error('Use a 32-bit unsigned seed.');
let state=seed;
const draw=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return (state>>>8)%n;};
const fixture=parseFixture({venue:'Seeded cinema',routes:'Screen: Lift + Main entrance | Ramp + Steward\nToilet: Lift + Toilet open | Ramp + Toilet key',needs:'Screen + Toilet'});
const scores={stale:{caught:0,wrongVerdicts:0},maintained:{caught:0,wrongVerdicts:0},audit:{caught:0,wrongVerdicts:0}};
let gaps=0;
for(let i=0;i<300;i++){
 const down=new Set(['Lift','Ramp','Steward','Toilet open','Toilet key','Main entrance'].filter(()=>draw(4)===0));
 const expiry=new Map([['Toilet key',15+draw(10)]]), arrival=14+draw(12), transfers=new Map([['Toilet',draw(5)]]);
 const blocked=(path,at)=>path.some(c=>down.has(c)||at>=(expiry.get(c)??Infinity));
 const targets=fixture.required.map(label=>!fixture.destinations.get(label).some(path=>!blocked(path,arrival+(transfers.get(label)??0))));
 const maintained=fixture.required.map(label=>[fixture.destinations.get(label).findIndex(path=>!blocked(path,arrival+(transfers.get(label)??0))),null]);
 const notices=claims=>auditNotice(fixture,claims,down,arrival,{expiry,transfers}).entries.map(e=>e.shown===-1);
 const verdicts={stale:notices([[0,null],[0,null]]), maintained:notices(maintained),
  audit:preEventAudit(fixture,down,expiry,arrival,transfers).map(r=>r.status==='Unconfirmed')};
 targets.forEach((gap,j)=>{
  gaps+=Number(gap);
  for(const [name,results] of Object.entries(verdicts)){
   scores[name].caught+=Number(gap&&results[j]);scores[name].wrongVerdicts+=Number(gap!==results[j]);
  }
 });
}
console.log(JSON.stringify({seed,trips:300,destinationDecisions:600,gaps,scores},null,2));
