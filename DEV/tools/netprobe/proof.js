const { chromium } = require('playwright'); const cp=require('child_process'); const fs=require('fs');
const ROOT=process.argv[2];
const SETUP=`()=>{const M=window.unityGame.Module;let T=null;for(const k in M.asm){try{if(M.asm[k] instanceof WebAssembly.Table){T=M.asm[k];break;}}catch(e){}}
 window.__T=T; window.__gp=T.get(77881); window.__sp=T.get(77882); window.__gr=T.get(77883); window.__sr=T.get(77884); window.__sv=T.get(77888);
 const leb=n=>{const o=[];do{let b=n&127;n>>=7;if(n)b|=128;o.push(b);}while(n);return o;};const sec=(id,b)=>[id,...leb(b.length),...b];
 const P=[0x7f,0x7f,0x7f],t0=[0x60,3,...P,0], t1=[0x60,1,0x7f,0]; const body=[0,0x20,0,0x10,1,0x20,0,0x20,1,0x20,2,0x10,0,0x0b];
 const bytes=new Uint8Array([0,97,115,109,1,0,0,0,...sec(1,[2,...t0,...t1]),...sec(2,[2,1,101,1,102,0,0,1,101,1,108,0,1]),...sec(3,[1,0]),...sec(7,[1,1,119,0,2]),...sec(10,[1,...leb(body.length),...body])]);
 window.__ids=new Map(); const inst=new WebAssembly.Instance(new WebAssembly.Module(bytes),{e:{f:T.get(77896),l:s=>window.__ids.set(s,1)}}); T.set(77896,inst.exports.w);
 window.__buf=M._malloc?M._malloc(64):null; return {malloc:!!M._malloc,buf:window.__buf};}`;
(async()=>{
 const srv=cp.spawn('python3',['-I','-m','http.server','8151','-d',ROOT],{stdio:'ignore'}); await new Promise(r=>setTimeout(r,800));
 const b=await chromium.launch({args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const p=await b.newPage({viewport:{width:1100,height:650}}); p.on('pageerror',e=>console.log('PAGEERR',String(e).slice(0,150)));
 await p.goto('http://localhost:8151/index.html'); await p.waitForTimeout(11000);
 console.log(JSON.stringify(await p.evaluate(`(${SETUP})()`)));
 await p.mouse.click(820,400); await p.waitForTimeout(3000);
 for(const k of ['d','ArrowLeft']){ await p.keyboard.down(k); await p.waitForTimeout(400); await p.keyboard.up(k); }
 await p.waitForTimeout(800);
 const READ=`(()=>{const M=window.unityGame.Module,b=window.__buf;const out=[];for(const id of window.__ids.keys()){window.__gp(id,b);out.push([id,M.HEAPF32[b>>2],M.HEAPF32[(b>>2)+1],window.__gr(id)]);}return out;})()`;
 const r1=await p.evaluate(READ); console.log('limbs',r1.length); r1.sort((a,b)=>a[1]-b[1]).forEach(l=>console.log(l[0],l[1].toFixed(2),l[2].toFixed(2),l[3].toFixed(1)));
 fs.writeFileSync('limbs_read.json',JSON.stringify(r1));
 await p.screenshot({path:'proof_pre.png'});
 const left=r1.filter(l=>l[1]<0).map(l=>l[0]);
 await p.evaluate(`((ids)=>{const M=window.unityGame.Module,b=window.__buf;ids.forEach(id=>{window.__gp(id,b);M.HEAPF32[b>>2]+=2.5;window.__sp(id,b);});})`+`(${JSON.stringify(left)})`);
 await p.waitForTimeout(150); await p.screenshot({path:'proof_post1.png'});
 await p.waitForTimeout(1500); await p.screenshot({path:'proof_post2.png'});
 const r2=await p.evaluate(READ); console.log('after write: left group mean x', (r2.filter(l=>left.includes(l[0])).reduce((s,l)=>s+l[1],0)/left.length).toFixed(2),'before', (r1.filter(l=>left.includes(l[0])).reduce((s,l)=>s+l[1],0)/left.length).toFixed(2));
 await b.close(); srv.kill();
})();
