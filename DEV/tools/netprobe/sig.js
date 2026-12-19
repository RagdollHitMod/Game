const { chromium } = require('playwright'); const cp=require('child_process'); const fs=require('fs');
const ROOT=process.argv[2]; const KS=(process.argv[3]||'0,1,2,3,4,5').split(',').map(Number);
const FIND=`(()=>{const H=window.unityGame.Module.HEAPF32,n=H.length-4,ok=(i)=>{const x=H[i],y=H[i+1],s=H[i+2],c=H[i+3];return Math.abs(x)<30&&Math.abs(y)<30&&Math.abs(s*s+c*c-1)<2e-3&&(Math.abs(x)>0.05||Math.abs(y)>0.05)};
 const res=[];const seen=new Uint8Array(n);
 for(let i=0;i<n;i++){ if(!ok(i)||seen[i]) continue; let k=1,j=i+93; while(j<n&&ok(j)){k++;j+=93;} if(k>=8){res.push([i*4,k]); for(let q=0;q<k;q++)seen[i+93*q]=1;} }
 return res;})()`;
(async()=>{
 const srv=cp.spawn('python3',['-I','-m','http.server','8145','-d',ROOT],{stdio:'ignore'}); await new Promise(r=>setTimeout(r,800));
 const b=await chromium.launch({args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 for(const k of KS){
  const p=await b.newPage({viewport:{width:1100,height:650}});
  await p.goto('http://localhost:8145/index.html'); await p.waitForTimeout(11000);
  await p.mouse.click(820,400); await p.waitForTimeout(4000);
  const st=await p.evaluate(FIND);
  if(k==0) console.log('structures',JSON.stringify(st));
  if(k>=st.length){console.log('k',k,'none');await p.close();continue;}
  const [a,cnt]=st[k];
  await p.screenshot({path:`S${k}_pre.png`});
  const r=await p.evaluate(async([a,cnt])=>{const H=window.unityGame.Module.HEAPF32;const v0=[];for(let q=0;q<cnt;q++)v0.push([H[a/4+93*q],H[a/4+93*q+1]]);
    for(let q=0;q<cnt;q++){H[a/4+93*q]+=2;} await new Promise(r=>setTimeout(r,250));
    let kept=0;for(let q=0;q<cnt;q++) if(Math.abs(H[a/4+93*q]-(v0[q][0]+2))<0.3)kept++;
    return {first:v0[0],kept};},[a,cnt]);
  await p.screenshot({path:`S${k}_post.png`});
  console.log('k',k,'addr',a,'n',cnt,JSON.stringify(r));
  await p.close();
 }
 await b.close(); srv.kill();
})();
