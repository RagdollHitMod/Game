// long fight test: both pages press keys (WASD+LeftShift on both), log divergence. node net_fight.js <project> [seconds]
const { chromium } = require('playwright'); const cp=require('child_process');
const ROOT=process.argv[2], SECS=+process.argv[3]||40;
(async()=>{
 const srv=cp.spawn('python3',['-I','-m','http.server','8159','-d',ROOT],{stdio:'ignore'}); await new Promise(r=>setTimeout(r,800));
 const b=await chromium.launch({args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const rooms={}; const mk=async()=>{const p=await b.newPage({viewport:{width:900,height:550}});p.on('pageerror',e=>console.log('PAGEERR',String(e).slice(0,120)));
  await p.exposeFunction('__sigPut',(c,o)=>{rooms[c]=Object.assign(rooms[c]||{},o);});await p.exposeFunction('__sigGet',c=>rooms[c]||null);
  await p.addInitScript(`window.addEventListener('DOMContentLoaded',()=>{RHNet.setSignal({put:(c,o)=>window.__sigPut(c,o),get:c=>window.__sigGet(c)});});`);
  await p.goto('http://localhost:8159/index.html');return p;};
 const H=await mk(),G=await mk(); await H.waitForTimeout(12000);
 const hp=H.evaluate(()=>RHNet.host(c=>window.__code=c)); await H.waitForTimeout(2500);
 const code=await H.evaluate(()=>window.__code); await G.evaluate(c=>RHNet.join(c),code); await hp;
 await H.waitForTimeout(24000);
 const snap=p=>p.evaluate(()=>{const s=RHNet.st;if(!s.limbs)return null;const m=k=>s.limbs[k].map(q=>RHLimbs.read(q)).reduce((a,v)=>[a[0]+v[0]/13,a[1]+v[1]/13],[0,0]);const last=s.snaps.length?performance.now()-s.snaps[s.snaps.length-1].t:-1;return {L:m('L'),R:m('R'),age:Math.round(last),sent:s.sent};});
 const keys=['KeyA','KeyD','KeyW','ShiftLeft','KeyS'];const map={KeyA:'a',KeyD:'d',KeyW:'w',ShiftLeft:'Shift',KeyS:'s'};
 for(let t=0;t<SECS;t++){
  for(const p of [H,G]){const k=map[keys[(Math.random()*keys.length)|0]];await p.keyboard.down(k);}
  await H.waitForTimeout(350);
  await H.keyboard.up('a');await H.keyboard.up('d');await H.keyboard.up('w');await H.keyboard.up('Shift');await H.keyboard.up('s');
  await G.keyboard.up('a');await G.keyboard.up('d');await G.keyboard.up('w');await G.keyboard.up('Shift');await G.keyboard.up('s');
  await H.waitForTimeout(500);
  const a=await snap(H),c=await snap(G);
  if(!a||!c){console.log(t,'limbs missing H',!!a,'G',!!c);continue;}
  console.log(t,'P1(blue) host',a.L.map(v=>v.toFixed(2)).join(','),'guestview',c.L.map(v=>v.toFixed(2)).join(','),'| P2(red) guest',c.R.map(v=>v.toFixed(2)).join(','),'hostview',a.R.map(v=>v.toFixed(2)).join(','),'age',a.age,c.age);
 }
 await H.screenshot({path:'fight_H.png'});await G.screenshot({path:'fight_G.png'});
 await b.close();srv.kill();
})();
