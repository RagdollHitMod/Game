// input isolation test: two pages, real RHNet. usage: node input_iso.js <project folder> [noWait]
const { chromium } = require('playwright'); const cp=require('child_process');
const ROOT=process.argv[2];
(async()=>{
 const srv=cp.spawn('python3',['-I','-m','http.server','8157','-d',ROOT],{stdio:'ignore'}); await new Promise(r=>setTimeout(r,800));
 const b=await chromium.launch({args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const rooms={}; const mk=async()=>{const p=await b.newPage({viewport:{width:900,height:550}});p.on('pageerror',e=>console.log('PAGEERR',String(e&&e.message||e).slice(0,160)));
  await p.exposeFunction('__sigPut',(c,o)=>{rooms[c]=Object.assign(rooms[c]||{},o);});await p.exposeFunction('__sigGet',c=>rooms[c]||null);
  await p.addInitScript(`window.addEventListener('DOMContentLoaded',()=>{RHNet.setSignal({put:(c,o)=>window.__sigPut(c,o),get:c=>window.__sigGet(c)});});`);
  await p.goto('http://localhost:8157/index.html');return p;};
 const H=await mk(),G=await mk(); await H.waitForTimeout(12000);
 const hp=H.evaluate(()=>RHNet.host(c=>window.__code=c)); await H.waitForTimeout(2500);
 const code=await H.evaluate(()=>window.__code); console.log('room',code);
 await G.evaluate(c=>RHNet.join(c),code); await hp;
 const info=p=>p.evaluate(()=>{let c=null;try{c=RHLimbs.collect();}catch(e){}return {limbs:!!RHNet.st.limbs,seen:RHLimbs.S.seen.size,L:c&&c.L.length,R:c&&c.R.length,n:c&&c.n,inPvp:window.__rhOnlineMap.inPvp(),taps:RHNet.st.taps,sig:RHNet.st.sigTry,txt:RHNet.st.txt};});
 for(let i=0;i<4;i++){await H.waitForTimeout(5000);console.log(i*5+5,'s H',JSON.stringify(await info(H)),'\n      G',JSON.stringify(await info(G)));}
 await H.screenshot({path:'iso_H.png'});await G.screenshot({path:'iso_G.png'});
 await b.close();srv.kill();
})();
