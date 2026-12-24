import {randomUUID} from 'node:crypto';
import {parseFixture,readReplay} from './public/lab-model.mjs';

// Preserve the ticket identity only for additive fallbacks to the same plan.
function keepsExistingPlan(before,after){
 if(['venue','needs','start'].some(k=>before[k]!==after[k]))return false;
 if(before.routes===after.routes)return true;
 const old=parseFixture(before).destinations, next=parseFixture(after).destinations;
 return old.size===next.size&&[...old].every(([name,paths])=>{
  const updated=next.get(name);
  return updated&&paths.every((path,i)=>JSON.stringify(path)===JSON.stringify(updated[i]));
 });
}

export function createTicketStore(){
 const tickets=new Map();
 return {
  get:id=>tickets.get(id)?.view,
  write(body,id){
   const prior=id&&tickets.get(id);
   if(id&&!prior)return [404,{error:'This rehearsal ticket has ended.'}];
   if(prior&&(body.key!==prior.key||body.expected!==prior.view.revision))return [409,{error:'Ticket changed. No draft was sent. Start a new rehearsal ticket.'}];
   if(body.end===true){
    if(!prior)return [404,{error:'Ticket unavailable'}];
    tickets.delete(id);return [200,{ended:true}];
   }
   if(!prior&&tickets.size>=64)return [409,{error:'Local ticket limit reached. Restart the rehearsal server.'}];
   const {venue,routes,needs,start,published,appliedExpiry,reply}=body;
   if(!Array.isArray(appliedExpiry))throw Error('Missing expiry list');
   const p=readReplay({version:1,venue,routes,needs,start,published,appliedExpiry,reply,down:[]});
   const view={updatedAt:Date.now(),version:1,reply:p.reply,...p.input,published:[...p.published],appliedExpiry:[...p.appliedExpiry],revision:(prior?.view.revision??0)+1};
   if(prior&&!keepsExistingPlan(prior.view,p.input))return [409,{error:'Start a new ticket for a different venue plan.'}];
   id??=randomUUID();
   const key=prior?.key??randomUUID();
   tickets.set(id,{view,key});
   return [prior?200:201,{id,key,revision:view.revision}];
  }
 };
}
