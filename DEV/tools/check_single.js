// Opens the single file from file:// and checks the game starts and the Win hook is there.
//   node DEV/tools/check_single.js /path/to/RagdollHit_single.html
let pup; try { pup = require('puppeteer-core'); } catch (e) { pup = require('/tmp/npm/node_modules/puppeteer-core'); }
const W = ms => new Promise(r => setTimeout(r, ms));
const CHROME = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => require('fs').existsSync(p));
(async () => { const b = await pup.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], defaultViewport: { width: 800, height: 500 } });
  try { const g = await b.newPage(); await g.goto('file://' + require('path').resolve(process.argv[2]));
    for (let i = 0; i < 30; i++) { await W(2000); if (await g.evaluate(() => !!window.unityGame)) break }
    const r = await g.evaluate(() => [!!window.unityGame, typeof window.__rhWin, !!document.getElementById('rh-editor')]);
    console.log(JSON.stringify(r)); process.exit(r[0] && r[1] === 'function' && r[2] ? 0 : 1);
  } finally { await b.close() } })();
