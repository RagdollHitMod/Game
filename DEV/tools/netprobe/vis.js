const { chromium } = require('playwright'); const cp=require('child_process'); const fs=require('fs'); const {PNG}=(()=>{try{return require('pngjs')}catch(e){return {}}})();
const ROOT=process.argv[2]; const KS=(process.argv[3]||'0,1,2,3').split(',').map(Number);
const FIND=`(async()=>{const M=window.unityGame.Module;const A=M.HEAPF32.slice();window.__A=A;return 1})()`;
async function boot(b){const p=await b.newPage({viewport:{width:1100,height:650}});await p.goto('http://localhost:8147/index.html');await p.waitForTimeout(11000);await p.mouse.click(820,400);await p.waitForTimeout(4000);return p;}
(async()=>{
 const srv=cp.spawn('python3',['-I','-m','http.server','8147','-d',ROOT],{stdio:'ignore'}); await new Promise(r=>setTimeout(r,800));
 const b=await chromium.launch({args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 for(const k of KS){
  const p=await boot(b);
  await p.evaluate(()=>{window.__A=window.unityGame.Module.HEAPF32.slice();});
  await p.keyboard.down('d'); await p.waitForTimeout(450); await p.keyboard.up('d'); await p.waitForTimeout(900);
  const bl=await p.evaluate(()=>{const H=window.unityGame.Module.HEAPF32,A=window.__A,n=H.length-4,out=[];
    for(let i=0;i<n;i++){const dx=H[i]-A[i]; if(!(dx>0.15&&dx<4))continue; const s=H[i+2],c=H[i+3]; if(Math.abs(s*s+c*c-1)>2e-3||Math.abs(H[i])>30||Math.abs(H[i+1])>30)continue; out.push(i*4);}
    // group by stride 372 chains
    const set=new Set(out),chains=[];const used=new Set();
    for(const a of out){ if(used.has(a))continue; let ch=[a],c=a+372; while(set.has(c)){ch.push(c);c+=372;} ch.forEach(x=>used.add(x)); if(ch.length>=5)chains.push(ch);}
    return chains.sort((x,y)=>y.length-x.length).slice(0,8);});
  if(k==0) console.log('chains',bl.map(c=>c[0]+':'+c.length).join(' '));
  if(k>=bl.length){console.log('k',k,'none');await p.close();continue;}
  const ch=bl[k];
  const cen=async n=>{await p.screenshot({path:n,clip:{x:150,y:380,width:500,height:200}});};
  await cen(`T${k}_pre.png`);
  const r=await p.evaluate(async ch=>{const H=window.unityGame.Module.HEAPF32;const v0=ch.map(a=>H[a/4]);ch.forEach(a=>{H[a/4]+=2;H[a/4+20]+=2;H[a/4+60]+=2;});await new Promise(r=>setTimeout(r,150));return {kept:ch.filter((a,i)=>Math.abs(H[a/4]-(v0[i]+2))<0.3).length,v0:v0[0]};},ch);
  await cen(`T${k}_post.png`);
  console.log('k',k,'addr',ch[0],'n',ch.length,JSON.stringify(r));
  await p.close();
 }
 await b.close(); srv.kill();
})();
