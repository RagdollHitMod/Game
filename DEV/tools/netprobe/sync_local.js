const { chromium } = require('playwright'); const cp=require('child_process'); const fs=require('fs');
const ROOT=process.argv[2]; const IC=JSON.parse(fs.readFileSync('icalls.json')); const LIB=fs.readFileSync(ROOT+'/DEV/src/rhsync_limbs.js','utf8');
(async()=>{
 const srv=cp.spawn('python3',['-I','-m','http.server','8155','-d',ROOT],{stdio:'ignore'}); await new Promise(r=>setTimeout(r,800));
 const b=await chromium.launch({args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const mk=async()=>{const p=await b.newPage({viewport:{width:900,height:550}});p.on('pageerror',e=>{});
  await p.addInitScript(LIB+`;(function(){var IC=${JSON.stringify(IC)};var iv=setInterval(function(){try{if(window.unityGame&&window.unityGame.Module&&window.unityGame.Module.asm&&RHLimbs.install(IC))clearInterval(iv);}catch(e){}},2);})();`);
  await p.goto('http://localhost:8155/index.html');return p;};
 const H=await mk(),C=await mk(); await H.waitForTimeout(13000);
 for(const p of [H,C]){await p.mouse.click(820,400*550/650);}
 await H.waitForTimeout(4000);
 for(const p of [H,C]){for(const k of ['d','w','a','ArrowLeft','ArrowUp','ArrowRight']){await p.keyboard.down(k);await p.waitForTimeout(200);await p.keyboard.up(k);}}
 await H.waitForTimeout(500);
 const col=p=>p.evaluate(()=>{const c=RHLimbs.collect();window.__c=c;return c&&[c.L.length,c.R.length];});
 console.log('collect H',await col(H),'C',await col(C));
 // make client's R side (remote = P2 for the demo) kinematic, then stream host R-limb state every 50ms
 await C.evaluate(()=>{const S=RHLimbs.S;window.__c.R.forEach(p=>S.fn.sb&&S.fn.sb(p,1));});
 for(let i=0;i<30;i++){
  await H.keyboard.down('ArrowLeft'); 
  const st=await H.evaluate(()=>window.__c.R.map(p=>RHLimbs.read(p)));
  await C.evaluate(st=>{window.__c.R.forEach((p,i)=>RHLimbs.write(p,st[i][0],st[i][1],st[i][2]));},st);
  await H.waitForTimeout(50);
 }
 await H.keyboard.up('ArrowLeft');
 const a=await H.evaluate(()=>window.__c.R.map(p=>RHLimbs.read(p).slice(0,3))),c=await C.evaluate(()=>window.__c.R.map(p=>RHLimbs.read(p).slice(0,3)));
 let md=0;a.forEach((v,i)=>{md=Math.max(md,Math.abs(v[0]-c[i][0]),Math.abs(v[1]-c[i][1]));});
 console.log('max pos diff host vs client remote limbs',md.toFixed(3),'host mean x',(a.reduce((s,v)=>s+v[0],0)/13).toFixed(2));
 await H.screenshot({path:'sync_H.png'});await C.screenshot({path:'sync_C.png'});
 await b.close();srv.kill();
})();
