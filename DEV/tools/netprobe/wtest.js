const { chromium } = require('playwright'); const cp=require('child_process'); const fs=require('fs');
const ROOT=process.argv[2]; const blocks=JSON.parse(fs.readFileSync('blocks.json'));
const pick=[3,4,5,6,10,17]; // block indexes to test
(async()=>{
 const srv=cp.spawn('python3',['-I','-m','http.server','8143','-d',ROOT],{stdio:'ignore'}); await new Promise(r=>setTimeout(r,800));
 const b=await chromium.launch({args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 for (const k of pick){
  const p=await b.newPage({viewport:{width:1100,height:650}});
  await p.goto('http://localhost:8143/index.html'); await p.waitForTimeout(11000);
  await p.mouse.click(820,400); await p.waitForTimeout(5000);
  const addrs=blocks[k];
  const before=await p.evaluate(a=>a.map(x=>window.unityGame.Module.HEAPF32[x/4]),addrs);
  await p.evaluate(a=>a.forEach(x=>{window.unityGame.Module.HEAPF32[x/4]+=2;}),addrs);
  await p.waitForTimeout(80);
  const after80=await p.evaluate(a=>a.slice(0,3).map(x=>window.unityGame.Module.HEAPF32[x/4]),addrs);
  await p.screenshot({path:`w${k}_a.png`});
  await p.waitForTimeout(1500);
  const after=await p.evaluate(a=>a.slice(0,3).map(x=>window.unityGame.Module.HEAPF32[x/4]),addrs);
  await p.screenshot({path:`w${k}_b.png`});
  console.log('block',k,addrs[0],'before',before.slice(0,3).map(v=>v.toFixed(2)),'+80ms',after80.map(v=>v.toFixed(2)),'+1.5s',after.map(v=>v.toFixed(2)));
  await p.close();
 }
 await b.close(); srv.kill();
})();
