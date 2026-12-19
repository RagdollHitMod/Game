const { chromium } = require('playwright'); const cp=require('child_process');
const ROOT=process.argv[2], MAP=+process.argv[3]||153;
(async()=>{
 const srv=cp.spawn('python3',['-I','-m','http.server','8173','-d',ROOT],{stdio:'ignore'}); await new Promise(r=>setTimeout(r,800));
 const b=await chromium.launch({args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const rooms={}; const mk=async()=>{const p=await b.newPage({viewport:{width:900,height:550}});p.on('pageerror',e=>{});
  await p.exposeFunction('__sigPut',(c,o)=>{rooms[c]=Object.assign(rooms[c]||{},o);});await p.exposeFunction('__sigGet',c=>rooms[c]||null);
  await p.addInitScript(`window.addEventListener('DOMContentLoaded',()=>{RHNet.setSignal({put:(c,o)=>window.__sigPut(c,o),get:c=>window.__sigGet(c)});});`);
  await p.goto('http://localhost:8173/index.html');return p;};
 const H=await mk(),G=await mk(); await H.waitForTimeout(12000);
 await H.evaluate(m=>{window.__pvpShow=m;},MAP);
 const hp=H.evaluate(()=>RHNet.host(c=>window.__code=c)); await H.waitForTimeout(2500);
 const code=await H.evaluate(()=>window.__code); await G.evaluate(c=>RHNet.join(c),code); await hp;
 await H.waitForTimeout(25000);
 const snap=p=>p.evaluate(()=>{const s=RHNet.st;if(!s.limbs)return {L:[0,0],R:[0,0],mv:[]};const av=k=>s.limbs[k].map(q=>RHLimbs.read(q)).reduce((a,v)=>[a[0]+v[0]/13,a[1]+v[1]/13],[0,0]);return {L:av('L').map(v=>+v.toFixed(2)),R:av('R').map(v=>+v.toFixed(2)),mv:(s.movers||[]).map(p=>p?RHLimbs.read(p).slice(0,3).map(v=>+v.toFixed(1)):null)};});
 const run=async(label,who,keys)=>{console.log('==',label);const P=who==="H"?H:G;await P.bringToFront();
  for(const k of keys)await P.evaluate(k=>{const c={d:['d','KeyD',68],a:['a','KeyA',65],ArrowLeft:['ArrowLeft','ArrowLeft',37],ArrowRight:['ArrowRight','ArrowRight',39]}[k];window.__k=window.__k||{};window.__k[k]=setInterval(()=>{const e=new KeyboardEvent('keydown',{key:c[0],code:c[1],keyCode:c[2],which:c[2],bubbles:true});document.dispatchEvent(e);window.dispatchEvent(e);},30);},k);
  for(let t=0;t<4;t++){await P.waitForTimeout(400);const [a,c]=await Promise.all([snap(H),snap(G)]);console.log(t,'H: L',a.L,'R',a.R,'| G: L',c.L,'R',c.R);}
  for(const k of keys)await P.evaluate(k=>{clearInterval(window.__k[k]);const c={d:['d','KeyD',68],a:['a','KeyA',65],ArrowLeft:['ArrowLeft','ArrowLeft',37],ArrowRight:['ArrowRight','ArrowRight',39]}[k];const e=new KeyboardEvent('keyup',{key:c[0],code:c[1],keyCode:c[2],which:c[2],bubbles:true});document.dispatchEvent(e);window.dispatchEvent(e);},k);await P.waitForTimeout(1500);};
 for(const P of [H,G])console.log('state',JSON.stringify(await P.evaluate(()=>({role:RHNet.st.role,p1:RHNet.st.p1,probe:!!RHNet.st.probe,limbs:!!RHNet.st.limbs,col:RHNet.st.collected,msg:document.body.innerText.match(/Online:[^\n]*/)?.[0]}))));
 await run('idle',H,[]);
 await run('HOST presses d only',H,['d']);
 await run('GUEST presses a only',G,['a']);
 await run('HOST presses ArrowLeft only',H,['ArrowLeft']);
 await run('GUEST presses ArrowRight only',G,['ArrowRight']);
 await b.close();srv.kill();
})();
