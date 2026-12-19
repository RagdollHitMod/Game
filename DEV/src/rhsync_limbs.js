/* rhsync_limbs.js (v9ag) - finds the 26 ragdoll limb Rigidbody2D objects without any key press.
   Method: hook Rigidbody2D icalls early (wasm function table) to learn a few "self" pointers + the
   IL2CPP class pointer, then scan the heap around them for objects with the same class + same 2nd word,
   keep those with get_bodyType()==0 (dynamic; arena parts are static/kinematic).
   API: RHLimbs.ready() ; RHLimbs.collect() -> {L:[ptr x13 left side], R:[ptr x13 right side]} ; RHLimbs.read(ptr) ; RHLimbs.write(ptr,x,y,deg) */
(function(){
  var NAMES={AddForce_Injected:'iii:',set_mass:'if:',get_mass:'i:f',MoveRotation_Angle:'if:',get_rotation:'i:f',get_bodyType:'i:i',get_position_Injected:'ii:',MovePosition_Injected:'ii:',set_centerOfMass_Injected:'ii:',get_velocity_Injected:'ii:',set_velocity_Injected:'ii:',get_angularVelocity:'i:f',set_angularVelocity:'if:',AddTorque:'if:'};
  var S={T:null,IC:null,seen:new Map(),buf:0,fn:{},veto:new Set()};
  var code={i:0x7f,f:0x7d};function leb(n){var o=[];do{var b=n&127;n>>=7;if(n)b|=128;o.push(b);}while(n);return o;}
  function sec(id,b){return [id].concat(leb(b.length),b);}
  function wrapper(P,Rr){var t0=[0x60,P.length].concat(P,[Rr.length],Rr),t1=[0x60,1,0x7f,0],body=[0,0x20,0,0x10,1];
    P.forEach(function(_,i){body.push(0x20,i);});body.push(0x10,0,0x0b);
    return new Uint8Array([0,97,115,109,1,0,0,0].concat(sec(1,[2].concat(t0,t1)),sec(2,[2,1,101,1,102,0,0,1,101,1,108,0,1]),sec(3,[1,0]),sec(7,[1,1,119,0,2]),sec(10,[1].concat(leb(body.length),body))));}
  function wrapperV(P){var t0=[0x60,P.length].concat(P,[0]),t1=[0x60,1,0x7f,1,0x7f],body=[0,0x20,0,0x10,1,0x45,0x04,0x40];
    P.forEach(function(_,i){body.push(0x20,i);});body.push(0x10,0,0x0b,0x0b);
    return new Uint8Array([0,97,115,109,1,0,0,0].concat(sec(1,[2].concat(t0,t1)),sec(2,[2,1,101,1,102,0,0,1,101,1,108,0,1]),sec(3,[1,0]),sec(7,[1,1,119,0,2]),sec(10,[1].concat(leb(body.length),body))));}
  var VETO={MovePosition_Injected:1,MoveRotation_Angle:1};
  function table(M){for(var k in M.asm){try{if(M.asm[k] instanceof WebAssembly.Table)return M.asm[k];}catch(e){}}return null;}
  function install(IC){var M=window.unityGame.Module,T=table(M);if(!T||T.length<78000)return false;var R='UnityEngine.Rigidbody2D::';S.T=T;S.IC=IC;
    for(var name in NAMES){var idx=IC[R+name];if(!idx)continue;var orig=T.get(idx),sp=NAMES[name].split(':');if(orig.length!==sp[0].length)continue;
      S.orig=S.orig||{};S.orig[name]=orig;var P=[].map.call(sp[0],function(c){return code[c];}),Rr=[].map.call(sp[1],function(c){return code[c];});
      (function(name){var log=function(s){var e=S.seen.get(s);if(!e){e={};S.seen.set(s,e);try{var ob=S.orig&&S.orig.get_position_Injected;if(ob&&S.buf){ob(s,S.buf);var HF=window.unityGame.Module.HEAPF32;e.x0=HF[S.buf>>2];e.y0=HF[(S.buf>>2)+1];}}catch(er){}}e[name]=(e[name]||0)+1;if(VETO[name]){e.last=performance.now();if(!e.first)e.first=e.last;}return S.veto.size&&S.veto.has(s)&&VETO[name]?1:0;};
        T.set(idx,new WebAssembly.Instance(new WebAssembly.Module(VETO[name]?wrapperV(P):wrapper(P,Rr)),{e:{f:orig,l:log}}).exports.w);})(name);}
    S.fn={gp:T.get(IC[R+'get_position_Injected']),sp:T.get(IC[R+'set_position_Injected']),gr:T.get(IC[R+'get_rotation']),sr:T.get(IC[R+'set_rotation']),
          gm:T.get(IC[R+'get_mass']),gv:T.get(IC[R+'get_velocity_Injected']),sv:T.get(IC[R+'set_velocity_Injected']),gb:T.get(IC[R+'get_bodyType']),sb:T.get(IC[R+'set_bodyType'])};
    S.buf=M._malloc(64);return true;}
  function collect(){var M=window.unityGame.Module,H=M.HEAPU32,F=M.HEAPF32,f=S.fn,b=S.buf;
    var all=[];S.seen.forEach(function(e,a){all.push(a);});if(!all.length)return null;
    var cnt={};all.forEach(function(a){var k=H[a>>2]+'_'+H[(a>>2)+1];cnt[k]=(cnt[k]||0)+1;});
    var bk=null;for(var k in cnt)if(!bk||cnt[k]>cnt[bk])bk=k;var kl=+bk.split('_')[0],w1=+bk.split('_')[1];
    var seeds=all.filter(function(a){return H[a>>2]===kl&&H[(a>>2)+1]===w1;}).sort(function(p,q){return p-q;});
    var out=[],n32=H.length;
    for(var i=2;i<n32-4;i+=2){if(H[i]===kl&&H[i+1]===w1){var a=i*4;
        if(!S.seen.has(a))continue;try{if(f.gb(a)!==0)continue;var m=f.gm(a);if(!(m>0&&m<=4.5))continue;f.gp(a,b);var x=F[b>>2],y=F[(b>>2)+1];
        if(isFinite(x)&&isFinite(y)&&Math.abs(x)<50&&Math.abs(y)<50)out.push({p:a,x:x,y:y,m:m,seen:S.seen.get(a)||null});}catch(e){}}}
    var key=function(o){return [Math.round(o.y*10),o.x];};
    var sx=function(o){var e=o.seen;return e&&typeof e.x0==='number'&&isFinite(e.x0)&&Math.abs(e.x0)>0.5?e.x0:o.x;};var L=out.filter(function(o){return sx(o)<0;}),Rt=out.filter(function(o){return sx(o)>=0;});
    var srt=function(A){A.sort(function(p,q){return (q.y-p.y)||(p.x-q.x)||(p.p-q.p);});return A.map(function(o){return o.p;});};
    return {L:srt(L),R:srt(Rt),n:out.length,raw:out};}
  function movers(skip,all){var f=S.fn,F=window.unityGame.Module.HEAPF32,b=S.buf,out=[];
    S.seen.forEach(function(e,a){if(skip&&skip.has(a)||(!all&&!(e.MovePosition_Injected||e.MoveRotation_Angle))||(!all&&!(e.mv||((e.MovePosition_Injected||0)+(e.MoveRotation_Angle||0)>=3))))return;if(!all)e.mv=1;
      try{if(f.gb(a)!==1)return;var m=f.gm(a);f.gp(a,b);var x=F[b>>2],y=F[(b>>2)+1];if(!isFinite(x)||!isFinite(y)||Math.abs(x)>60||Math.abs(y)>60)return;
        var x0=typeof e.x0==='number'?e.x0:x,side=x0<-0.3?0:(x0>0.3?2:1);out.push({p:a,m:Math.round(m*1000),side:side,k:Math.round(m*1000)+':'+Math.round(x0*10)+':'+Math.round((typeof e.y0==='number'?e.y0:y)*10)});}catch(er){}});
    out.sort(function(p,q){return (q.m-p.m)||(p.side-q.side)||(p.p-q.p);});return out;}
  window.RHLimbs={install:install,collect:collect,S:S,movers:movers,
    read:function(p,o){var M=window.unityGame.Module,F=M.HEAPF32,b=S.buf,f=S.fn;f.gp(p,b);var x=F[b>>2],y=F[(b>>2)+1];f.gv(p,b);return [x,y,f.gr(p),F[b>>2],F[(b>>2)+1]];},
    write:function(p,x,y,deg){var M=window.unityGame.Module,F=M.HEAPF32,b=S.buf,f=S.fn;F[b>>2]=x;F[(b>>2)+1]=y;f.sp(p,b);f.sr(p,deg);},
    drive:function(p,x,y,deg,vx,vy){var M=window.unityGame.Module,F=M.HEAPF32,b=S.buf,f=S.fn,o=S.orig||{};f.gp(p,b);var cx=F[b>>2],cy=F[(b>>2)+1];
      F[b>>2]=x;F[(b>>2)+1]=y;
      if(Math.abs(cx-x)+Math.abs(cy-y)>1.2||!o.MovePosition_Injected||!o.MoveRotation_Angle){f.sp(p,b);f.sr(p,deg);}else{o.MovePosition_Injected(p,b);o.MoveRotation_Angle(p,deg);}
      F[b>>2]=vx;F[(b>>2)+1]=vy;f.sv(p,b);},
    driveMover:function(p,x,y,deg,vx,vy){var M=window.unityGame.Module,F=M.HEAPF32,b=S.buf,f=S.fn,o=S.orig||{};f.gp(p,b);var cx=F[b>>2],cy=F[(b>>2)+1];
      F[b>>2]=x;F[(b>>2)+1]=y;if(Math.abs(cx-x)+Math.abs(cy-y)>1.2||!o.MovePosition_Injected)f.sp(p,b);else o.MovePosition_Injected(p,b);
      f.sr(p,deg);F[b>>2]=vx;F[(b>>2)+1]=vy;f.sv(p,b);},
    kin:function(p,on){try{S.fn.sb(p,on?1:0);}catch(e){}},ready:function(){return !!S.T;}};
})();
