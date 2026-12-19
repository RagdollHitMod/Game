const { chromium } = require('playwright'); const cp=require('child_process');
const ROOT=process.argv[2], MAP=+process.argv[3]||153, DELAY=+process.argv[4]||70, LOSS=+process.argv[5]||0.05, SECS=+process.argv[6]||20;
(async()=>{
 const srv=cp.spawn('python3',['-I','-m','http.server','8172','-d',ROOT],{stdio:'ignore'}); await new Promise(r=>setTimeout(r,800));
 const b=await chromium.launch({args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const rooms={}; const mk=async()=>{const p=await b.newPage({viewport:{width:900,height:550}});p.on('pageerror',e=>{});
  await p.exposeFunction('__sigPut',(c,o)=>{rooms[c]=Object.assign(rooms[c]||{},o);});await p.exposeFunction('__sigGet',c=>rooms[c]||null);
  await p.addInitScript(`window.addEventListener('DOMContentLoaded',()=>{RHNet.setSignal({put:(c,o)=>window.__sigPut(c,o),get:c=>window.__sigGet(c)});});`);
  await p.goto('http://localhost:8172/index.html');return p;};
 const H=await mk(),G=await mk(); await H.waitForTimeout(12000);
 await H.evaluate(m=>{window.__pvpShow=m;},MAP);
 const hp=H.evaluate(()=>RHNet.host(c=>window.__code=c)); await H.waitForTimeout(2500);
 const code=await H.evaluate(()=>window.__code); await G.evaluate(c=>RHNet.join(c),code); await hp;
 await H.waitForTimeout(12000);
 for(const p of [H,G]) await p.evaluate(([d,l])=>{const ch=RHNet.st.ch,o=ch.send.bind(ch);ch.send=x=>{if(typeof x!=='string'&&Math.random()<l)return;const dd=d+(Math.random()*d*0.5);setTimeout(()=>{try{o(x)}catch(e){}},dd);};},[DELAY/2,LOSS]);
 const snap=p=>p.evaluate(()=>{const s=RHNet.st,av=k=>s.limbs[k].map(q=>RHLimbs.read(q)).reduce((a,v)=>[a[0]+v[0]/13,a[1]+v[1]/13],[0,0]);return {L:av('L'),R:av('R'),mv:(s.movers||[]).map(p=>p?RHLimbs.read(p).slice(0,3):null),ok:s.mOK};});
 const keys=['a','d','w','Shift','s'];const dp=[],dm=[],dmr=[];
 for(let t=0;t<SECS;t++){
  for(const p of [H,G]){await p.keyboard.down(keys[(Math.random()*5)|0]);}
  await H.waitForTimeout(350);for(const p of [H,G])for(const k of keys)await p.keyboard.up(k);
  await H.waitForTimeout(500);
  const [a,c]=await Promise.all([snap(H),snap(G)]);
  const d=(u,v)=>Math.hypot(u[0]-v[0],u[1]-v[1]);
  dp.push(d(a.L,c.L),d(a.R,c.R));
  a.mv.forEach((m,i)=>{const g=c.mv[i];if(m&&g&&Math.hypot(m[0]-g[0],m[1]-g[1])>0.4)console.log('big',t,i,JSON.stringify(m.map(v=>+v.toFixed(2))),JSON.stringify(g.map(v=>+v.toFixed(2))));if(m&&g){dm.push(Math.hypot(m[0]-g[0],m[1]-g[1]));dmr.push(Math.abs(((m[2]-g[2]+540)%360)-180));}});
 }
 const q=(v,p)=>v.slice().sort((x,y)=>x-y)[Math.floor(v.length*p)]?.toFixed(2);
 console.log('map',MAP,'players diff median',q(dp,.5),'p90',q(dp,.9),'max',q(dp,1-1e-9),'| movers n',dm.length,'pos median',q(dm,.5),'p90',q(dm,.9),'rot p90',q(dmr,.9));
 await H.screenshot({path:'lag_H.png'});await G.screenshot({path:'lag_G.png'});
 await b.close();srv.kill();
})();
