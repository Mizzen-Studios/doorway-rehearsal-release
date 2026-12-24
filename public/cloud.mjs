const load = () => import('./cloud-runtime.mjs');
export const cloudConfigured = globalThis.doorwayCloud?.url && globalThis.doorwayCloud?.key;
export async function cloudGuest(token) {
 if (!cloudConfigured) throw Error('Sharing service unavailable');
 return (await load()).guest(token);
}
export async function mountCloud() {
 if (!cloudConfigured) return null;
 const panel = document.getElementById('cloud-panel');
 panel.hidden = false;
 const demo=document.getElementById('demo-link');
 if(globalThis.doorwayCloud.demoToken){
  demo.href='./lab-ticket.html#ticket='+globalThis.doorwayCloud.demoToken;
  demo.hidden=false;
 }
 try { return await (await load()).organiser(panel); }
 catch { panel.querySelector('[role=status]').textContent = 'Online sharing unavailable. You can still rehearse here.'; return null; }
}
