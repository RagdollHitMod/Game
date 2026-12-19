const { chromium } = require('playwright'); const cp=require('child_process'); const fs=require('fs');
const ROOT=process.argv[2];
(async()=>{
 const srv=cp.spawn('python3',['-I','-m','http.server','8142','-d',ROOT],{stdio:'ignore'}); await new Promise(r=>setTimeout(r,800));
 const b=await chromium.launch({args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const p=await b.newPage({viewport:{width:1100,height:650}});
 await p.goto('http://localhost:8142/index.html'); await p.waitForTimeout(12000);
 await p.mouse.click(820,400); await p.waitForTimeout(6000);
 const snap=async n=>{ const s=await p.evaluate(()=>{const H=window.unityGame.Module.HEAPU8; let o='';const c=8192;let parts=[];for(let i=0;i<H.length;i+=c){parts.push(String.fromCharCode.apply(null,H.subarray(i,i+c)));} return btoa(parts.join(''));}); fs.writeFileSync(n,Buffer.from(s,'base64')); console.log(n,s.length); };
 await snap('A0.bin'); await p.waitForTimeout(1000); await snap('A1.bin');
 await p.keyboard.down('d'); await p.waitForTimeout(1500); await p.keyboard.up('d'); await p.waitForTimeout(1200); await snap('B.bin');
 await p.keyboard.down('a'); await p.waitForTimeout(1500); await p.keyboard.up('a'); await p.waitForTimeout(1200); await snap('C.bin');
 await p.screenshot({path:'after.png'});
 await b.close(); srv.kill();
})();
