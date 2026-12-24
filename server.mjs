import {createTicketStore} from './shared-ticket.mjs';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {readFileSync, writeFileSync, renameSync} from 'node:fs';
import {change,initial,publicView} from './public/model.mjs';
const tickets=createTicketStore();
const assets={'/cloud.mjs':'cloud.mjs','/lab-ticket':'lab-ticket.html','/lab-ticket.mjs':'lab-ticket.mjs','/lab.html':'lab.html','/lab.css':'lab.css','/lab.mjs':'lab.mjs','/lab-model.mjs':'lab-model.mjs','/':'index.html','/guest':'index.html','/notice':'index.html','/style.css':'style.css','/app.mjs':'app.mjs','/model.mjs':'model.mjs'};
let state=initial(Date.now()), notice={updated:false};
let log=[];
const snapshot=process.env.DOORWAY_STATE_FILE;
function save(nextState,nextNotice,nextLog){
 if(snapshot){
  const temp=snapshot+'.pending';
  writeFileSync(temp,JSON.stringify({state:nextState,notice:nextNotice,log:nextLog}),{mode:0o600});
  renameSync(temp,snapshot);
 }
 state=nextState; notice=nextNotice; log=nextLog;
}
if(snapshot){
 try{
  const data=JSON.parse(readFileSync(snapshot,'utf8'));
  const {state:s,notice:n,log:l}=data;
  if(!Number.isSafeInteger(s?.rev)||s.rev<11||typeof s.lift!=='boolean'||!Number.isFinite(s.until)||!Number.isFinite(s.checkedAt)||!Number.isFinite(s.started)||typeof n?.updated!=='boolean'||(n.updated&&(!Array.isArray(n.values)||n.values.length!==3||!n.values.every(v=>typeof v==='boolean')))||!Array.isArray(l))throw Error('Invalid rehearsal snapshot');
  ({state,notice,log}=data);
 }catch(e){if(e.code!=='ENOENT')throw e;save(state,notice,log);}
}
const json=(res,n,d)=>{res.writeHead(n,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(d));};
const server=http.createServer(async(req,res)=>{
 try{
 const path=new URL(req.url,'http://localhost').pathname;
 const now=Date.now();
 const ticketId=path.match(/^\/lab-tickets\/([a-f0-9-]{36})$/)?.[1];
 if(req.method==='GET'){
  if(ticketId){
   const view=tickets.get(ticketId);
   return view?json(res,200,view):json(res,404,{error:'Ticket unavailable'});
  }
  if(path==='/status') return json(res,200,publicView(state,now));
  if(path==='/desk') return json(res,200,{state,log,notice});
  if(path==='/notice-data') return json(res,200,notice);
  if(!assets[path])return json(res,404,{error:'Not found'});
  const type=path.endsWith('.css')?'text/css':path.endsWith('.mjs')?'text/javascript':'text/html';
  const asset=await readFile(new URL('./public/'+assets[path],import.meta.url));
  res.writeHead(200,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; base-uri 'none'"});return res.end(asset);
 }
 if(req.method!=='POST'||(path!=='/desk'&&path!=='/lab-tickets'&&!ticketId)||req.headers['content-type']!=='application/json'||(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host))return json(res,405,{error:'Unavailable'});
 let body=''; for await (const chunk of req){body+=chunk;if(body.length>(path==='/desk'?4096:16000))return json(res,413,{error:'Too large'});}
 const a=JSON.parse(body);
 if(path!=='/desk'){
  const [status,result]=tickets.write(a,ticketId);
  return json(res,status,result);
 }
 if(a.type==='notice' && Array.isArray(a.values)&&a.values.length===3&&a.values.every(x=>typeof x==='boolean')){
   save(state,{updated:true,values:a.values},log);return json(res,200,{state,log,notice});
 }
 const revised=change(state,a,Date.now());
 if(!revised)return json(res,409,{error:'Nothing published. The revision or the required checks changed.',state,log});
 save(revised,notice,[...log,{rev:revised.rev,type:a.type}].slice(-30));
 return json(res,200,{state,log});
 }catch{if(!res.headersSent)json(res,400,{error:'Request could not be read'});else res.end();}
});
server.listen(Number(process.env.PORT??0),'127.0.0.1',()=>console.log(`http://127.0.0.1:${server.address().port}`));
