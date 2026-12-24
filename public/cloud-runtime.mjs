import {createClient} from '@aws-amplifygen3/backend-client-js';
const {url,key}=globalThis.doorwayCloud;
const client=createClient(url,key,{auth:{sessionStore:'sessionStorage'}});
const check=({data,error})=>{if(error)throw Error('Sharing request failed');return data;};
export async function guest(token){
 const response=await fetch(new URL(url.replace(/\/$/,'')+'/rest/rpc/doorway_guest'),{
  method:'POST',headers:{apikey:key,'Content-Type':'application/json'},
  body:JSON.stringify({p_token:token}),cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(4300)
 });
 if(!response.ok)throw Error('Sharing unavailable');
 return (await response.json())[0];
}
export async function organiser(panel){
 const form=panel.querySelector('form'), status=panel.querySelector('[role=status]'), signOut=panel.querySelector('#cloud-signout');
 const list=panel.querySelector('ol');
 let session;
 function render(){
  document.getElementById('share').textContent=session?'Create online guest ticket':'Create same-browser guest ticket';
  form.hidden=!!session;signOut.hidden=!session;
  status.textContent=session?'Signed in. New guest links work across devices.':'Rehearse instantly in this browser. Organisers can sign in to share across devices using live AWS Amplify Gen 3 Postgres.';
 }
 form.onsubmit=async e=>{
  e.preventDefault();
  const {email,password}=form.elements;
  form.querySelector('button').disabled=true;
  try{session=check(await client.auth.signIn.email({email:email.value,password:password.value})).session;render();}
  catch{status.textContent='Could not sign in. Check your credentials and connection.';}
  finally{password.value='';form.querySelector('button').disabled=false;}
 };
 signOut.onclick=async()=>{
  try{check(await client.auth.signOut());session=null;list.replaceChildren();render();}
  catch{status.textContent='Could not sign out. Try again.';}
 };
 try{session=check(await client.auth.getSession())?.session;}catch{}
 render();
 return {
  get active(){return !!session;},
  async publish(prior,snapshot){
   if(!session)throw Error('Organiser sign-in required');
   const token=prior?.id??Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
   const [row]=check(await client.rpc('doorway_apply',{p_venue:prior?.venue??null,p_token:prior?null:token,p_expected:prior?.revision??0,p_snapshot:snapshot}));
   const result={id:token,venue:row.venue,revision:row.revision,cloud:true};
   try{
    const history=check(await client.from('doorway_publications').select('revision,updated_at').eq('venue_id',row.venue).order('revision',{ascending:false}).limit(25));
    list.replaceChildren(...history.map(r=>Object.assign(document.createElement('li'),{textContent:'Revision '+r.revision+' · updated '+new Date(r.updated_at).toLocaleString('en-GB')})));
   }catch{list.replaceChildren(Object.assign(document.createElement('li'),{textContent:'Published, but history could not be loaded.'}));}
   return result;
  }
 };
}
