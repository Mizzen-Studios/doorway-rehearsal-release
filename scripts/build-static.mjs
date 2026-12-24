import {mkdir,copyFile,readdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
const out=resolve(process.argv[2]??'dist');
await mkdir(out,{recursive:true});
if((await readdir(out)).length)throw Error('Use an empty build directory.');
const assets={'cloud.mjs':'cloud.mjs','lab.html':'index.html','lab.css':'lab.css','lab.mjs':'lab.mjs','lab-model.mjs':'lab-model.mjs','style.css':'style.css','lab-ticket.html':'lab-ticket.html','lab-ticket.mjs':'lab-ticket.mjs'};
for(const [src,dest] of Object.entries(assets))await copyFile(new URL('../public/'+src,import.meta.url),join(out,dest));
const index=join(out,'index.html');
await writeFile(index,(await readFile(index,'utf8')).replace('<body class="lab">','<body class="lab" data-static-drill>'));
console.log(out);

const url=process.env.AMPLIFY_BACKEND_URL, key=process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
if(Boolean(url)!==Boolean(key))throw Error('Incomplete Amplify backend configuration.');
const demo=process.env.DOORWAY_DEMO_GUEST_URL;
let demoToken;
if(demo){
 const link=new URL(demo);
 if(!url||link.protocol!=='https:'||!link.pathname.endsWith('/lab-ticket.html')||!/^#ticket=[a-f0-9]{64}$/.test(link.hash))
  throw Error('Demo requires a configured backend and HTTPS guest ticket URL.');
 // Only use the public demo capability, never navigate to an external host.
 demoToken=link.hash.slice(8);
}
if(url){
 if(new URL(url).protocol!=='https:'&&!/^http:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(url))throw Error('Expected an HTTPS backend.');
 const {build}=await import('esbuild');
 await build({entryPoints:['public/cloud-runtime.mjs'], bundle:true, format:'esm', platform:'browser', outfile:join(out,'cloud-runtime.mjs')});
 await writeFile(join(out,'cloud-config.mjs'),'globalThis.doorwayCloud='+JSON.stringify({url,key,demoToken})+';');
 for(const file of ['index.html','lab-ticket.html']){
  const path=join(out,file);
  await writeFile(path,(await readFile(path,'utf8')).replace('<body','<meta name="referrer" content="no-referrer"><script type="module" src="./cloud-config.mjs"></script><body'));
 }
}
