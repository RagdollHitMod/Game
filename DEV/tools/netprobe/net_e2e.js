// two game pages, REAL RHNet over WebRTC (loopback), fake signaling via node. usage: node net_e2e.js <project folder>
const { chromium } = require('playwright'); const cp=require('child_process');
const ROOT=process.argv[2];
(async()=>{
 const srv=cp.spawn('python3',['-I','-m','http.server','8156','-d',ROOT],{stdio:'ignore'}); await new Promise(r=>setTimeout(r,800));
 const b=await chromium.launch({args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const rooms={}; const mk=async()=>{const p=await b.newPage({viewport:{width:900,height:550}});p.on('pageerror',e=>console.log('PAGEERR',String(e).slice(0,120)));
  await p.exposeFunction('__sigPut',(c,o)=>{rooms[c]=Object.assign(rooms[c]||{},o);});await p.exposeFunction('__sigGet',c=>rooms[c]||null);
  await p.addInitScript(`window.addEventListener('DOMContentLoaded',()=>{RHNet.setSignal({put:(c,o)=>window.__sigPut(c,o),get:c=>window.__sigGet(c)});});`);
  await p.goto('http://localhost:8156/index.html');return p;};
 const H=await mk(),G=await mk(); await H.waitForTimeout(12000);
 const hp=H.evaluate(()=>RHNet.host(c=>window.__code=c)); await H.waitForTimeout(2500);
 const code=await H.evaluate(()=>window.__code); console.log('room',code);
 await G.evaluate(c=>RHNet.join(c),code); await hp; console.log('connected',await H.evaluate(()=>RHNet.st.ch&&RHNet.st.ch.readyState),await G.evaluate(()=>RHNet.st.ch&&RHNet.st.ch.readyState));
 await H.waitForTimeout(26000); // no key presses: auto collect (+synthetic taps)
 const info=p=>p.evaluate(()=>({limbs:!!RHNet.st.limbs,sent:RHNet.st.sent,snaps:RHNet.st.snaps.length,txt:RHNet.st.txt}));
 console.log('H',JSON.stringify(await info(H)),'G',JSON.stringify(await info(G)));
 console.log('map H',await H.evaluate(()=>RHNet.st.map+' cur '+window.__rhOnlineMap.cur()),'G',await G.evaluate(()=>RHNet.st.map+' cur '+window.__rhOnlineMap.cur()));
 // guest walks P2 left with real keys; host should see it
 const mean=(p,side)=>p.evaluate(s=>RHNet.st.limbs&&RHNet.st.limbs[s].map(q=>RHLimbs.read(q)[0]).reduce((a,v)=>a+v,0)/13,side);
 const h0=await mean(H,'R'),g0=await mean(G,'R'); await G.keyboard.down('a'); await G.waitForTimeout(1200); await G.keyboard.up('a'); await G.waitForTimeout(300);
 const h1=await mean(H,'R'),g1=await mean(G,'R'); console.log('P2 mean x  guest',g0&&g0.toFixed(2),'->',g1&&g1.toFixed(2),' host view',h0&&h0.toFixed(2),'->',h1&&h1.toFixed(2));
 await H.screenshot({path:'e2e_H.png'});await G.screenshot({path:'e2e_G.png'});
 await b.close();srv.kill();
})();
