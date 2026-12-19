const { chromium } = require('playwright'); const cp=require('child_process');
const ROOT=process.argv[2];
(async()=>{
 const srv=cp.spawn('python3',['-I','-m','http.server','8146','-d',ROOT],{stdio:'ignore'}); await new Promise(r=>setTimeout(r,800));
 const b=await chromium.launch({args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const p=await b.newPage({viewport:{width:1100,height:650}});
 await p.goto('http://localhost:8146/index.html'); await p.waitForTimeout(11000);
 await p.mouse.click(820,400); await p.waitForTimeout(4000);
 const out=await p.evaluate(()=>{const H=window.unityGame.Module.HEAPF32,n=H.length-4;
  const ok=i=>{const x=H[i],y=H[i+1],s=H[i+2],c=H[i+3];return Math.abs(x)<30&&Math.abs(y)<30&&Math.abs(s*s+c*c-1)<2e-3};
  const res=[];for(let i=0;i<n;i++){ if(!ok(i))continue; let k=1,j=i+93; while(j<n&&ok(j)){k++;j+=93;} if(k>=8&&k<=40){ let xs=[],ys=[];for(let q=0;q<k;q++){xs.push(H[i+93*q]);ys.push(H[i+93*q+1]);}
     const mn=a=>Math.min(...a),mx=a=>Math.max(...a); res.push({a:i*4,k,x:[mn(xs).toFixed(2),mx(xs).toFixed(2)],y:[mn(ys).toFixed(2),mx(ys).toFixed(2)],rot:[...Array(k).keys()].map(q=>H[i+93*q+2].toFixed(2)).slice(0,6).join(',')}); i+=93*k-1;}}
  return res;});
 out.forEach(o=>console.log(JSON.stringify(o)));
 await b.close(); srv.kill();
})();
