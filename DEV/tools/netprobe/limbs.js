const { chromium } = require('playwright'); const cp=require('child_process'); const fs=require('fs');
const ROOT=process.argv[2]; const IC=JSON.parse(fs.readFileSync(process.argv[3]));
const want={'AddForce_Injected':'iii:','AddTorque':'ifi:','get_mass':'i:f','set_mass':'if:','get_velocity_Injected':'ii:','set_velocity_Injected':'ii:','get_angularVelocity':'i:f','set_angularVelocity':'if:','get_bodyType':'i:i','MovePosition_Injected':'ii:','MoveRotation_Angle':'if:','set_position_Injected':'ii:','get_rotation':'i:f'};
const names=Object.entries(want).map(([k,v])=>['UnityEngine.Rigidbody2D::'+k,v]).filter(([n])=>IC[n]).map(([n,v])=>[n.split('::')[1],IC[n],v]);
const HOOK=`(names)=>{const M=window.unityGame.Module;let T=null;for(const k in M.asm){try{if(M.asm[k] instanceof WebAssembly.Table){T=M.asm[k];break;}}catch(e){}}
 const code={i:0x7f,f:0x7d}; window.__T=T; window.__S={}; const rep=[];
 const leb=n=>{const o=[];do{let b=n&127;n>>=7;if(n)b|=128;o.push(b);}while(n);return o;};
 for(const [name,idx,sig] of names){const [ps,rs]=sig.split(':');const orig=T.get(idx); if(!orig){rep.push(name+' missing');continue;}
  if(orig.length!==ps.length){rep.push(name+' arity '+orig.length+' vs '+ps.length);continue;}
  const P=[...ps].map(c=>code[c]),R=[...rs].map(c=>code[c]);
  const t0=[0x60,P.length,...P,R.length,...R], t1=[0x60,1,0x7f,0];
  const sec=(id,b)=>[id,...leb(b.length),...b];
  const body=[0,0x20,0,0x10,1,...P.flatMap((_,i)=>[0x20,i]),0x10,0,0x0b];
  const bytes=new Uint8Array([0,97,115,109,1,0,0,0,...sec(1,[2,...t0,...t1]),...sec(2,[2,1,101,1,102,0,0,1,101,1,108,0,1]),...sec(3,[1,0]),...sec(7,[1,1,119,0,2]),...sec(10,[1,...leb(body.length),...body])]);
  window.__S[name]=new Map();
  const log=(self)=>{const m=window.__S[name];m.set(self,(m.get(self)||0)+1);};
  const inst=new WebAssembly.Instance(new WebAssembly.Module(bytes),{e:{f:orig,l:log}}); T.set(idx,inst.exports.w); rep.push(name+' hooked');}
 return rep;}`;
(async()=>{
 const srv=cp.spawn('python3',['-I','-m','http.server','8150','-d',ROOT],{stdio:'ignore'}); await new Promise(r=>setTimeout(r,800));
 const b=await chromium.launch({args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const p=await b.newPage({viewport:{width:1100,height:650}}); p.on('pageerror',e=>console.log('PAGEERR',String(e).slice(0,150)));
 await p.goto('http://localhost:8150/index.html'); await p.waitForTimeout(11000);
 console.log((await p.evaluate(([src,nm])=>eval('('+src+')')(nm),[HOOK,names])).join('\n'));
 await p.mouse.click(820,400); await p.waitForTimeout(3000);
 for(const k of ['d','w','Shift','ArrowLeft','ArrowUp','a']){ await p.keyboard.down(k); await p.waitForTimeout(500); await p.keyboard.up(k); }
 await p.waitForTimeout(1500);
 const r=await p.evaluate(()=>Object.fromEntries(Object.entries(window.__S).map(([k,m])=>[k,[m.size,[...m.entries()].slice(0,40).map(([a,c])=>a+'x'+c).join(' ')]])));
 for(const [k,v] of Object.entries(r)) console.log(k,'distinct',v[0],'|',v[1].slice(0,400));
 fs.writeFileSync('limbs.json',JSON.stringify(await p.evaluate(()=>Object.fromEntries(Object.entries(window.__S).map(([k,m])=>[k,[...m.keys()]])))));
 await b.close(); srv.kill();
})();
