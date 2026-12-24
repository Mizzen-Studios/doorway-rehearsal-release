export const labels = { classroom:'Classroom', toilet:'Accessible toilet', reception:'Reception' };
export const routes = {
 classroom:[['lift','hall'],['side','staff']],
 toilet:[['lift','toiletHall']],
 reception:[['lobby']]
};
export const name = {lift:'Lift A',hall:'classroom corridor',toiletHall:'toilet corridor',side:'side door width',staff:'staff at the side door',lobby:'street-level lobby'};
export const initial = (now) => ({rev:11, lift:true, until:0, checkedAt:0, started:now});
const good = (s,k,now) => k==='lift' ? s.lift : ['side','staff'].includes(k) ? now<s.until : true;
export function evaluate(s,now) {
 return Object.entries(routes).map(([id,paths])=>{
   const options=paths.map(path=>({path,missing:path.filter(k=>!good(s,k,now))}));
   const active=options.findIndex(x=>x.missing.length===0);
   return {id,active,options};
 });
}
export function change(s,action,now) {
 if(action.type==='withdraw' && s.lift) return {...s,rev:s.rev+1,lift:false,until:0,checkedAt:0};
 if(action.type==='restore' && !s.lift && action.expected===s.rev && action.width===true && action.staff===true) return {...s,rev:s.rev+1,checkedAt:now,until:now+60000};
 if(action.type==='staff-leaves' && !s.lift) return {...s,rev:s.rev+1,until:0,checkedAt:0};
 return null;
}
export function publicView(s,now) {
 const readings=evaluate(s,now).map(({id,active})=>({id,status:active<0?'unknown':active===1?'side':'checked',...(active===1?{validUntil:s.until}:{})}));
 return {rev:s.rev,readings,lease:Math.min(5000,s.until>now?s.until-now:5000)};
}
export function freshReply({generation,current,rev,highest,lease,elapsed}) {
 return generation===current && rev>=highest && elapsed<lease;
}
