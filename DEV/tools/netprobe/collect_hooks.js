const { chromium } = require('playwright'); const cp=require('child_process'); const fs=require('fs');
const ROOT=process.argv[2]; const IC=JSON.parse(fs.readFileSync('icalls.json'));
const NAMES={'AddForce_Injected':'iii:','AddTorque':'ifi:'.slice(0,0)+'if:','set_mass':'if:','get_mass':'i:f','MoveRotation_Angle':'if:','get_rotation':'i:f','set_velocity_Injected':'ii:','get_velocity_Injected':'ii:','get_angularVelocity':'i:f','set_angularVelocity':'if:','get_bodyType':'i:i','set_rotation':'if:','get_position_Injected':'ii:','set_position_Injected':'ii:','MovePosition_Injected':'ii:'};
const INIT=`(IC,NAMES)=>{window.__tm=Date.now();window.__seen=new Map();window.__log=[];
 const iv=setInterval(()=>{try{const M=window.unityGame&&window.unityGame.Module;if(!M||!M.asm)return;let T=null;for(const k in M.asm){try{if(M.asm[k] instanceof WebAssembly.Table){T=M.asm[k];break;}}catch(e){}}if(!T||T.length<78000)return;clearInterval(iv);
 const R='UnityEngine.Rigidbody2D::';window.__T=T;const code={i:0x7f,f:0x7d};const leb=n=>{const o=[];do{let b=n&127;n>>=7;if(n)b|=128;o.push(b);}while(n);return o;};const sec=(id,b)=>[id,...leb(b.length),...b];
 for(const name in NAMES){const idx=IC[R+name];if(!idx)continue;const orig=T.get(idx);const [ps,rs]=NAMES[name].split(':');if(orig.length!==ps.length)continue;const P=[...ps].map(c=>code[c]),Rr=[...rs].map(c=>code[c]);
  const t0=[0x60,P.length,...P,Rr.length,...Rr],t1=[0x60,1,0x7f,0];const body=[0,0x20,0,0x10,1,...P.flatMap((_,i)=>[0x20,i]),0x10,0,0x0b];
  const bytes=new Uint8Array([0,97,115,109,1,0,0,0,...sec(1,[2,...t0,...t1]),...sec(2,[2,1,101,1,102,0,0,1,101,1,108,0,1]),...sec(3,[1,0]),...sec(7,[1,1,119,0,2]),...sec(10,[1,...leb(body.length),...body])]);
  const log=s=>{let e=window.__seen.get(s);if(!e){e={t:Date.now()-window.__tm,n:{}};window.__seen.set(s,e);}e.n[name]=(e.n[name]||0)+1;};
  T.set(idx,new WebAssembly.Instance(new WebAssembly.Module(bytes),{e:{f:orig,l:log}}).exports.w);}
 window.__hooked=Date.now()-window.__tm;}catch(e){window.__err=String(e);}},2);}`;
(async()=>{
 const srv=cp.spawn('python3',['-I','-m','http.server','8153','-d',ROOT],{stdio:'ignore'}); await new Promise(r=>setTimeout(r,800));
 const b=await chromium.launch({args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const p=await b.newPage({viewport:{width:1100,height:650}}); p.on('pageerror',e=>{});
 await p.addInitScript(`(${INIT})(${JSON.stringify(IC)},${JSON.stringify(NAMES)})`);
 await p.goto('http://localhost:8153/index.html'); await p.waitForTimeout(12000);
 const rep=async(l)=>console.log(l,JSON.stringify(await p.evaluate(()=>({h:window.__hooked,err:window.__err,n:window.__seen.size,t:Date.now()-window.__tm}))));
 await rep('menu');
 await p.mouse.click(820,400); await p.waitForTimeout(5000); await rep('round');
 for(const k of ['d','w','a','ArrowLeft','ArrowUp','ArrowRight']){await p.keyboard.down(k);await p.waitForTimeout(400);await p.keyboard.up(k);}
 await rep('keys');
 const r=await p.evaluate(()=>[...window.__seen.entries()].map(([a,e])=>[a,e.t,Object.keys(e.n).join('+')]));
 r.sort((a,b)=>a[0]-b[0]).forEach(x=>console.log(x.join(' ')));
 await b.close(); srv.kill();
})();
