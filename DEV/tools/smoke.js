// Quick check that the editor still works after you change something.
//   node DEV/tools/smoke.js            (needs: npm i puppeteer-core, and Chrome/Chromium installed)
// Env: CHROME=/path/to/chrome  PORT=8130  GAME=1 (also load index.html and check the Win hook)
const path = require('path'), cp = require('child_process');
let pup; try { pup = require('puppeteer-core'); } catch (e) { pup = require('/tmp/npm/node_modules/puppeteer-core'); }
const ROOT = path.resolve(__dirname, '..', '..'), PORT = process.env.PORT || 8130;
const CHROME = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => require('fs').existsSync(p));
const W = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const srv = cp.spawn('python3', ['-I', '-m', 'http.server', PORT, '-d', ROOT], { stdio: 'ignore' }); await W(600);
  const b = await pup.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 850 } });
  try {
    const g = await b.newPage(); const errs = []; g.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await g.goto(`http://localhost:${PORT}/editor.html`); await W(3500);
    await g.click('.pj-wrap button[data-a=open]'); await W(1200);
    ok(errs.length === 0, 'editor loads without errors ' + errs.join(' | '));
    ok(await g.evaluate(() => document.getElementById('top').classList.contains('v4')), 'v4 toolbar built');
    ok(await g.evaluate(() => typeof window.RH === 'object'), 'RH mod API present');
    ok(await g.evaluate(() => document.querySelectorAll('#right .ptabs button').length === 3 && [...document.querySelectorAll('#right .card')].some(c => c.style.display !== 'none')), 'settings panel shows something on a fresh map');
    // select a piece -> selection bar -> delete -> undo
    const n0 = await g.evaluate(() => M().pieces.length);
    await g.mouse.click(700, 522); await W(400);
    ok(await g.evaluate(() => document.getElementById('v4sel').classList.contains('on')), 'selection bar appears when something is selected');
    await g.click('#sX'); await W(300);
    ok(await g.evaluate(() => M().pieces.length) === n0 - 1, 'selection bar Delete removes the piece');
    await g.keyboard.down('Control'); await g.keyboard.press('z'); await g.keyboard.up('Control'); await W(300);
    ok(await g.evaluate(() => M().pieces.length) === n0, 'Ctrl+Z puts it back');
    // Ctrl+K palette
    await g.keyboard.down('Control'); await g.keyboard.press('k'); await g.keyboard.up('Control'); await W(300);
    ok(await g.evaluate(() => document.getElementById('v3pal').classList.contains('on')), 'Ctrl+K opens search'); await g.keyboard.press('Escape'); await W(200);
    // win block rules
    await g.evaluate(() => { __v3.tab('map'); }); await W(300);
    await g.evaluate(() => { const r = document.querySelector('#v3winCard input[value=block]'); r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); }); await W(400);
    ok(await g.evaluate(() => M().winBy === 'block' && !!document.querySelector('#grid')), 'How to win can be set to Win block');
    ok(await g.evaluate(() => mapOut(M()).winBy === 'block'), 'mapOut writes winBy');
    // RH API round trip
    await g.evaluate(() => { RH.card({ id: 'smoke', tab: 'map', title: 'Smoke card', render: () => '<p>hi</p>' }); RH.command({ title: 'Smoke command', run() { window.__smoke = 1 } }); __v3.tab('map'); }); await W(300);
    ok(await g.evaluate(() => !!document.querySelector('#right .card[data-rh=smoke]')), 'RH.card adds a settings card');
    ok(await g.evaluate(() => RH._cmds().some(c => c.t === 'Smoke command')), 'RH.command registers a Ctrl+K command');
    ok(errs.length === 0, 'no errors during the checks ' + errs.join(' | '));
    if (process.env.GAME) {
      const p = await b.newPage(); const pe = []; p.on('pageerror', e => pe.push(String(e).slice(0, 200)));
      await p.goto(`http://localhost:${PORT}/index.html`); await W(15000);
      ok(await p.evaluate(() => typeof window.__rhWin) === 'function', 'game loaded and the Win hook exists');
    }
  } catch (e) { console.log('ERROR', e); fails++; }
  await b.close(); srv.kill(); console.log(fails ? fails + ' check(s) failed' : 'all good'); process.exit(fails ? 1 : 0);
})();
