// press keys only on the HOST; check the guest-controlled player (R) does not move on either screen. usage: node input_iso2.js <project>
const { chromium } = require('playwright'); const cp=require('child_process');
const ROOT=process.argv[2];
(async()=>{
 const srv=cp.spawn('python3',['-I','-m','http.server','8158','-d',ROOT],{stdio:'ignore'}); await new Promise(r=>setTimeout(r,800));
 const b=await chromium.launch({args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const rooms={}; const mk=async()=>{const p=await b.newPage({viewport:{width:900,height:550}});p.on('pageerror',e=>console.log('PAGEERR',String(e&&e.message||e).slice(0,160)));
  await p.exposeFunction('__sigPut',(c,o)=>{rooms[c]=Object.assign(rooms[c]||{},o);});await p.exposeFunction('__sigGet',c=>rooms[c]||null);
  await p.addInitScript(`window.addEventListener('DOMContentLoaded',()=>{RHNet.setSignal({put:(c,o)=>window.__sigPut(c,o),get:c=>window.__sigGet(c)});});`);
  await p.goto('http://localhost:8158/index.html');return p;};
 const H=await mk(),G=await mk(); await H.waitForTimeout(12000);
 const hp=H.evaluate(()=>RHNet.host(c=>window.__code=c)); await H.waitForTimeout(2500);
 const code=await H.evaluate(()=>window.__code); await G.evaluate(c=>RHNet.join(c),code); await hp;
 const ok=p=>p.evaluate(()=>!!RHNet.st.limbs);
 let t=0; while(t<90){await H.waitForTimeout(1000);t++; if(await ok(H)&&await ok(G))break;}
 console.log('both collected after',t,'s', await ok(H), await ok(G));
 const mean=(p,side)=>p.evaluate(s=>{const L=RHNet.st.limbs; if(!L)return null; const r=L[s].map(q=>RHLimbs.read(q)); return [r.reduce((a,v)=>a+v[0],0)/13, r.reduce((a,v)=>a+v[1],0)/13];},side);
 await H.waitForTimeout(3000);
 const snap=async()=>({Hl:await mean(H,'L'),Hr:await mean(H,'R'),Gl:await mean(G,'L'),Gr:await mean(G,'R')});
 const f=a=>a?a.map(v=>v.toFixed(2)).join(','):'null';
 const A=await snap(); console.log('before  H(L,R)',f(A.Hl),'|',f(A.Hr),'  G(L,R)',f(A.Gl),'|',f(A.Gr));
 console.log('--- HOST holds D (P1 walks right) 1.5s');
 await H.keyboard.down('d'); await H.waitForTimeout(1500); await H.keyboard.up('d'); await H.waitForTimeout(500);
 const B=await snap(); console.log('after   H(L,R)',f(B.Hl),'|',f(B.Hr),'  G(L,R)',f(B.Gl),'|',f(B.Gr));
 console.log('--- GUEST holds A (P2 walks left) 1.5s');
 await G.keyboard.down('a'); await G.waitForTimeout(1500); await G.keyboard.up('a'); await G.waitForTimeout(500);
 const C=await snap(); console.log('after   H(L,R)',f(C.Hl),'|',f(C.Hr),'  G(L,R)',f(C.Gl),'|',f(C.Gr));
 console.log('taps H/G',await H.evaluate(()=>RHNet.st.taps),await G.evaluate(()=>RHNet.st.taps));
 await H.screenshot({path:'iso2_H.png'});await G.screenshot({path:'iso2_G.png'});
 await b.close();srv.kill();
})();
