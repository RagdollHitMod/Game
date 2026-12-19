const { chromium } = require('playwright'); const cp=require('child_process'); const fs=require('fs');
const ROOT=process.argv[2]; const IC=JSON.parse(fs.readFileSync('icalls.json')); const LIB=fs.readFileSync(ROOT+'/DEV/src/rhsync_limbs.js','utf8');
(async()=>{
 const srv=cp.spawn('python3',['-I','-m','http.server','8154','-d',ROOT],{stdio:'ignore'}); await new Promise(r=>setTimeout(r,800));
 const b=await chromium.launch({args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const p=await b.newPage({viewport:{width:1100,height:650}}); p.on('pageerror',e=>{});
 await p.addInitScript(LIB+`;(function(){var IC=${JSON.stringify(IC)};var iv=setInterval(function(){try{if(window.unityGame&&window.unityGame.Module&&window.unityGame.Module.asm&&RHLimbs.install(IC))clearInterval(iv);}catch(e){}},2);})();`);
 await p.goto('http://localhost:8154/index.html'); await p.waitForTimeout(12000);
 await p.mouse.click(820,400); await p.waitForTimeout(5000);
 const C=()=>p.evaluate(()=>{const c=RHLimbs.collect();return c&&{n:c.n,L:c.L.length,R:c.R.length,all:c.raw.map(o=>[o.p,+o.x.toFixed(2),+o.y.toFixed(2),o.m,o.seen?Object.keys(o.seen).map(k=>k.slice(0,6)+o.seen[k]).join(','):'-'])};});
 for(const k of ['d','w','a','ArrowLeft','ArrowUp','ArrowRight']){await p.keyboard.down(k);await p.waitForTimeout(250);await p.keyboard.up(k);}
 await p.waitForTimeout(500);let r=await C(); console.log('collect1',r.n,r.L,r.R); r.all.forEach(x=>console.log(x.join(' ')));
 await p.screenshot({path:'c9_a.png'});
 // write test: move left side +1.5 x via write, check
 
 await b.close(); srv.kill();
})();
