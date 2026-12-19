const { chromium } = require('playwright'); const cp=require('child_process'); const fs=require('fs');
const ROOT=process.argv[2];
(async()=>{
 const srv=cp.spawn('python3',['-I','-m','http.server','8144','-d',ROOT],{stdio:'ignore'}); await new Promise(r=>setTimeout(r,800));
 const b=await chromium.launch({args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const p=await b.newPage({viewport:{width:1100,height:650}});
 await p.goto('http://localhost:8144/index.html'); await p.waitForTimeout(11000);
 await p.mouse.click(820,400); await p.waitForTimeout(5000);
 const cp1=()=>p.evaluate(()=>{window.__S=window.__S||[];window.__S.push(window.unityGame.Module.HEAPF32.slice());return window.__S.length;});
 await cp1();
 await p.keyboard.down('d'); await p.waitForTimeout(1500); await p.keyboard.up('d'); await p.waitForTimeout(1200); await cp1();
 await p.keyboard.down('a'); await p.waitForTimeout(1500); await p.keyboard.up('a'); await p.waitForTimeout(1200); await cp1();
 const blocks=await p.evaluate(()=>{
   const [A,B,C]=window.__S, n=A.length-4, out=[];
   for(let i=0;i<n;i++){
     const x=B[i]-A[i]; if(!(x>0.3)) continue; if(!((C[i]-B[i])<-0.3)) continue;
     const s=A[i+2],c=A[i+3]; if(Math.abs(s*s+c*c-1)>2e-3) continue;
     if(Math.abs(A[i])>200||Math.abs(A[i+1])>200) continue; out.push(i*4);
   }
   const bl=[];let cur=[];
   for(const a of out){ if(cur.length&&a-cur[cur.length-1]>3000){bl.push(cur);cur=[];} cur.push(a);} if(cur.length)bl.push(cur);
   return bl.filter(x=>x.length>=3);
 });
 console.log('blocks',blocks.map(b=>b[0]+':'+b.length).join(' '));
 const fb=blocks.filter(x=>x.length==22);
 console.log('n22 blocks',fb.map(x=>x[0]).join(' '));
 const PNG=require('fs');
 for(let k=0;k<fb.length;k++){
   const addrs=fb[k];
   await p.screenshot({path:`V_${k}_pre.png`});
   const r=await p.evaluate(async a=>{
     const H=window.unityGame.Module.HEAPF32; const offs=[0,80,240];
     const v0=a.map(x=>H[x/4]);
     a.forEach(x=>offs.forEach(o=>H[(x+o)/4]+=2));
     await new Promise(r=>setTimeout(r,300));
     const kept=a.filter((x,i)=>Math.abs(H[x/4]-(v0[i]+2))<0.3).length;
     return {kept};
   },addrs);
   await p.screenshot({path:`V_${k}_post.png`});
   await p.evaluate(a=>{const H=window.unityGame.Module.HEAPF32;a.forEach(x=>[0,80,240].forEach(o=>H[(x+o)/4]-=2));},addrs);
   await p.waitForTimeout(800);
   console.log('n22 block',k,addrs[0],JSON.stringify(r));
 }
 await b.close(); srv.kill();
})();
