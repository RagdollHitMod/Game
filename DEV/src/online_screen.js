/* ===== ONLINE LEVELS SCREEN (browse / download / report / my uploads / profiles) + account chip in the level select header =====
   Source: DEV/src/online_screen.js (embedded into index.html by build.py). Uses window.RHOnline (DEV/src/rhonline.js). */
(function () {
  var O = window.RHOnline; if (!O) return;
  var HIDE_AT = 5; // levels with this many reports are hidden from Browse
  var my = { role: '' }; // role of the signed-in account ('owner' | 'mod' | '')
  var tagSel = [], tagBar, offBtn, view = 'browse', sortBy = 'new', q = '', items = [], prof = null, wrap = null, grid, note, tabsEl, scroller, profBox, accWrap, accBox, sortSel;
  var DIFF = ['', 'Very easy', 'Easy', 'Medium', 'Hard', 'Insane'];
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function btn(t, c, f) { var b = el('button', c, t); b.type = 'button'; if (f) b.addEventListener('click', f); return b; }
  function stars(n) { return n ? '\u2605'.repeat(n) + '\u2606'.repeat(5 - n) : ''; }
  function avatar(name, cls, uid, pic) {
    var a = el('span', 'ol-av' + (cls ? ' ' + cls : ''), String(name || '?').charAt(0).toUpperCase()); a.style.background = 'hsl(' + O.hue(name) + ',45%,38%)';
    function show(d) {
      if (d && /^data:image\//.test(d)) {
        a.textContent = ''; a.style.background = '#000 center/cover url(' + d + ')'; a.style.cursor = 'zoom-in'; a.title = 'View picture';
        a.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); O.picView(name, uid, d, uid ? function () { if (det) det.classList.remove('on'); openProfile(uid); } : null); });
      }
    }
    if (pic) show(pic); else if (uid) O.pfpOf(uid).then(show);
    return a;
  }
  function fmtT(ms) { ms = ms | 0; var s = ms / 1000, m = Math.floor(s / 60); return (m ? m + ':' + ('0' + (s - m * 60).toFixed(2)).slice(-5) : s.toFixed(2) + 's'); }
  // called by the game page when a downloaded online map is beaten (name of the map, time in ms)
  window.__rhSubmitTime = function (name, ms) {
    var ids = {}; try { ids = JSON.parse(localStorage.getItem('rh_online_ids') || '{}'); } catch (e) {}
    if (ids[name]) O.submitTime(ids[name], ms).catch(function () {});
  };
  function msg(t, err) { note.textContent = t; note.className = 'ol-note' + (err ? ' err' : '') + (t ? ' on' : ''); }
  function ago(ms) { if (!ms) return ''; var d = Math.floor((Date.now() - ms) / 864e5); return d < 1 ? 'today' : d === 1 ? 'yesterday' : d < 31 ? d + ' days ago' : d < 365 ? Math.floor(d / 30) + ' mo ago' : Math.floor(d / 365) + ' yr ago'; }

  var CSS = '#ol-wrap{--ink:#0e0e10;--bg0:#17171a;--bg1:#1f1f23;--bg2:#2a2a2f;--line:#3a3a41;--txt:#f2f2f4;--dim:#a4a4ad;--amb:#ffbb4a;position:fixed;inset:0;z-index:2147483200;display:none;align-items:center;justify-content:center;padding:14px;background:rgba(8,8,10,.78);backdrop-filter:blur(3px)}' +
    '.ol-win{width:min(1100px,100%);height:min(780px,100%);display:flex;flex-direction:column;background:var(--bg0);border:1px solid var(--line);border-radius:20px;box-shadow:0 24px 70px rgba(0,0,0,.6);overflow:hidden;color:var(--txt);font-family:"Trebuchet MS",system-ui,sans-serif}' +
    '.ol-head{display:flex;align-items:center;gap:10px;padding:12px 16px;background:var(--bg1);border-bottom:1px solid var(--line);flex-wrap:wrap}' +
    '.ol-head h2{margin:0 8px 0 0;font:400 24px Boncegro,"Arial Black",sans-serif;text-transform:uppercase;letter-spacing:.5px}' +
    '.ol-tabs{display:flex;gap:3px;padding:3px;background:var(--bg0);border:1px solid var(--line);border-radius:12px}' +
    '.ol-tabs button{height:32px;padding:0 14px;border:0;border-radius:9px;background:none;color:var(--dim);font:400 12px Boncegro,"Arial Black",sans-serif;letter-spacing:.4px;text-transform:uppercase;cursor:pointer}.ol-tabs button:hover{color:#fff}.ol-tabs button.on{background:var(--amb);color:#2a1a00}' +
    '.ol-q{flex:1 1 180px;min-width:120px;height:38px;padding:0 12px 0 36px;background:var(--bg0) url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%23a4a4ad\' stroke-width=\'2.4\' stroke-linecap=\'round\'%3E%3Ccircle cx=\'11\' cy=\'11\' r=\'7\'/%3E%3Cpath d=\'M20 20l-4-4\'/%3E%3C/svg%3E") no-repeat 11px 50%/16px;color:#fff;border:1px solid var(--line);border-radius:12px;font:14px "Trebuchet MS",system-ui,sans-serif}.ol-q:focus{outline:0;border-color:var(--amb)}' +
    '.ol-sort,.ol-ic{height:38px;padding:0 12px;background:var(--bg2);color:#fff;border:1px solid var(--line);border-radius:12px;font:400 12px Boncegro,"Arial Black",sans-serif;letter-spacing:.3px;cursor:pointer}.ol-ic{min-width:38px;padding:0 10px}.ol-ic:hover,.ol-sort:hover{border-color:var(--amb)}.ol-ic.x:hover{background:#e0493a;border-color:#e0493a}' +
    '.ol-me{display:flex;align-items:center;gap:8px;height:38px;padding:0 12px 0 5px;background:var(--bg2);color:#fff;border:1px solid var(--line);border-radius:999px;font:400 12px Boncegro,"Arial Black",sans-serif;cursor:pointer;max-width:170px}.ol-me:hover{border-color:var(--amb)}.ol-me .t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.ol-av{width:28px;height:28px;border-radius:50%;display:inline-grid;place-items:center;flex:none;font:400 14px Boncegro,"Arial Black",sans-serif;color:#fff;border:2px solid var(--ink)}.ol-av.s{width:20px;height:20px;font-size:10px;border-width:1px}.ol-av.l{width:72px;height:72px;font-size:34px;border-width:3px}' +
    '.ol-acc{display:none;padding:12px 16px;background:var(--bg1);border-bottom:1px solid var(--line)}.ol-acc.on{display:block}.ol-acc .rhacc{max-width:560px;background:var(--bg0);border:1px solid var(--line)}' +
    '.ol-note{display:none;padding:9px 18px;font-size:13px;color:var(--amb);background:rgba(255,187,74,.08);border-bottom:1px solid var(--line)}.ol-note.on{display:block}.ol-note.err{color:#ff8b7e;background:rgba(224,73,58,.1)}' +
    '.ol-scroll{flex:1;min-height:0;overflow:auto;background:var(--bg0);padding:16px 18px 24px}' +
    '.ol-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:16px;align-content:start}' +
    '.ol-empty{grid-column:1/-1;color:var(--dim);text-align:center;padding:50px 10px;font-size:14px}' +
    '.ol-card{display:flex;flex-direction:column;background:var(--bg2);border:1px solid var(--line);border-radius:16px;overflow:hidden;transition:transform .12s,border-color .12s,box-shadow .12s}.ol-card:hover{transform:translateY(-3px);border-color:var(--amb);box-shadow:0 10px 24px rgba(0,0,0,.4)}' +
    '.ol-th{position:relative;aspect-ratio:16/9;background:#3a3a41 center/cover no-repeat}.ol-th .ol-chip.st{position:absolute;bottom:8px;left:8px}.ol-th .ol-chip.mode{position:absolute;top:8px;right:8px}' +
    '.ol-b{padding:11px 13px 13px;display:flex;flex-direction:column;gap:7px;min-width:0}' +
    '.ol-n{font:400 16px/1.15 Boncegro,"Arial Black",sans-serif;text-transform:uppercase;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.ol-by{display:flex;align-items:center;gap:7px;color:var(--dim);font-size:12.5px;min-width:0;background:none;border:0;padding:0;text-align:left;font-family:inherit}.ol-by .t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}button.ol-by{cursor:pointer}button.ol-by:hover .t{color:var(--amb);text-decoration:underline}' +
    '.ol-chip{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 8px;border-radius:999px;background:rgba(20,20,22,.82);color:#fff;font:700 11px "Trebuchet MS",system-ui,sans-serif;border:1px solid rgba(255,255,255,.12)}.ol-chip.st{color:var(--amb);letter-spacing:1px}.ol-chip.mode{font-family:Boncegro,"Arial Black",sans-serif;font-weight:400;letter-spacing:.4px}' +
    '.ol-meta{display:flex;gap:6px;flex-wrap:wrap;color:var(--dim);font-size:12px}.ol-meta .ol-chip{background:var(--bg0)}' +
    '.ol-row{display:flex;gap:6px;margin-top:2px}.ol-btn{flex:1;height:34px;padding:0 10px;background:var(--bg0);color:#fff;border:1px solid var(--line);border-radius:10px;font:400 12px Boncegro,"Arial Black",sans-serif;letter-spacing:.3px;cursor:pointer}.ol-btn:hover{border-color:#fff}.ol-btn.go{background:var(--amb);border-color:var(--ink);color:#2a1a00;box-shadow:0 2px 0 var(--ink)}.ol-btn.go:hover{background:#ffd27a}.ol-btn.dng:hover{background:#e0493a;border-color:#e0493a}.ol-btn:disabled{opacity:.6;cursor:default}' +
    '.ol-prof{display:flex;gap:18px;align-items:flex-start;flex-wrap:wrap;padding:18px;margin-bottom:18px;background:var(--bg2);border:1px solid var(--line);border-radius:18px}' +
    '.ol-pi{flex:1 1 260px;min-width:0;display:flex;flex-direction:column;gap:8px}.ol-pn{font:400 28px/1.1 Boncegro,"Arial Black",sans-serif;text-transform:uppercase;overflow-wrap:anywhere}.ol-pb{color:#dcdce2;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere}.ol-pb.empty{color:var(--dim);font-style:italic}' +
    '.ol-stats{display:flex;gap:8px;flex-wrap:wrap}.ol-stat{padding:7px 12px;background:var(--bg0);border:1px solid var(--line);border-radius:12px;font-size:12px;color:var(--dim)}.ol-stat b{display:block;font:400 18px Boncegro,"Arial Black",sans-serif;color:#fff}' +
    '.ol-ed{display:flex;flex-direction:column;gap:6px}.ol-ed textarea{width:100%;min-height:64px;resize:vertical;padding:9px 10px;background:var(--bg0);color:#fff;border:1px solid var(--line);border-radius:10px;font:13px "Trebuchet MS",system-ui,sans-serif}.ol-ed textarea:focus{outline:0;border-color:var(--amb)}.ol-ed .ol-btn{flex:none;align-self:flex-start;padding:0 16px}' +
    '.ol-sec{margin:2px 2px 12px;font:400 13px Boncegro,"Arial Black",sans-serif;letter-spacing:.8px;text-transform:uppercase;color:var(--dim)}' +
    '.ls-acct{flex:none;display:flex;align-items:center;gap:8px;height:36px;max-width:170px;padding:0 13px 0 5px;background:#55555b;color:#fff;border:2px solid #1c1c1e;border-radius:999px;font:400 12px Boncegro,"Arial Black",sans-serif;cursor:pointer}.ls-acct .t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.ol-th,.ol-n{cursor:pointer}.ol-chip.rt{color:var(--amb)}' +
    '#ol-det{position:absolute;inset:0;z-index:5;display:none;align-items:center;justify-content:center;padding:14px;background:rgba(8,8,10,.8)}#ol-det.on{display:flex}' +
    '.ol-dw{width:min(1020px,100%);height:min(640px,100%);display:flex;flex-direction:row;background:var(--bg1);border:1px solid var(--line);border-radius:20px;overflow:hidden;color:var(--txt);font-family:"Trebuchet MS",system-ui,sans-serif}' +
    '.ol-dl{flex:1 1 55%;min-width:0;display:flex;flex-direction:column;min-height:0}.ol-dc{flex:1 1 45%;min-width:0;min-height:0;display:flex;flex-direction:column;gap:10px;padding:14px 16px;background:var(--bg0);border-left:1px solid var(--line)}.ol-dc .ol-ch{margin:0;flex:none}.ol-dc .ol-cm{flex:1;min-height:0;overflow:auto;padding-right:4px}.ol-dc .ol-cf{flex:none}.ol-dc .ol-c{background:var(--bg1)}' +
    '.ol-dh{position:relative;flex:none;aspect-ratio:16/7;background:#3a3a41 center/cover no-repeat}.ol-dh .ol-ic{position:absolute;top:10px;right:10px}' +
    '.ol-ds{flex:1;min-height:0;overflow:auto;padding:14px 18px 18px;display:flex;flex-direction:column;gap:12px}' +
    '.ol-dt{font:400 24px/1.1 Boncegro,"Arial Black",sans-serif;text-transform:uppercase;overflow-wrap:anywhere}.ol-dd{color:#dcdce2;line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere;font-size:13.5px}' +
    '.ol-rate{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 12px;background:var(--bg0);border:1px solid var(--line);border-radius:14px}.ol-rate .avg{font:400 22px Boncegro,"Arial Black",sans-serif;color:var(--amb)}.ol-rate .sub{color:var(--dim);font-size:12px}' +
    '.ol-stars{display:inline-flex;gap:2px}.ol-stars button{background:none;border:0;padding:0 1px;font-size:26px;line-height:1;color:#5a5a62;cursor:pointer}.ol-stars button.on{color:var(--amb)}.ol-stars button:hover{transform:scale(1.15)}.ol-stars button:disabled{cursor:default;transform:none}' +
    '.ol-cm{display:flex;flex-direction:column;gap:8px}.ol-c{display:flex;gap:9px;padding:9px 10px;background:var(--bg0);border:1px solid var(--line);border-radius:12px}.ol-c .bd{flex:1;min-width:0}.ol-c .hd{display:flex;gap:8px;align-items:baseline;font-size:12px;color:var(--dim)}.ol-c .hd b{color:#fff;font-size:13px}.ol-c .tx{margin-top:2px;font-size:13.5px;white-space:pre-wrap;overflow-wrap:anywhere}.ol-c .del{background:none;border:0;color:var(--dim);cursor:pointer;font-size:12px}.ol-c .del:hover{color:#ff8b7e}' +
    '.ol-cf{display:flex;flex-direction:column;gap:6px}.ol-cf textarea{width:100%;min-height:54px;resize:vertical;box-sizing:border-box;padding:9px 10px;background:var(--bg0);color:#fff;border:1px solid var(--line);border-radius:10px;font:13px "Trebuchet MS",system-ui,sans-serif}.ol-cf textarea:focus{outline:0;border-color:var(--amb)}.ol-cf .rw{display:flex;gap:8px;align-items:center}.ol-cf .rw span{flex:1;color:var(--dim);font-size:12px}.ol-cf .ol-btn{flex:none;padding:0 16px}' +
    '.ol-id{display:flex;align-items:center;gap:8px;flex-wrap:wrap;color:var(--dim);font-size:12px}.ol-id code{padding:3px 8px;background:var(--bg0);border:1px solid var(--line);border-radius:8px;color:#fff;font:12px ui-monospace,Consolas,monospace;user-select:text;-webkit-user-select:text;overflow-wrap:anywhere}.ol-id button{flex:none;height:26px;padding:0 10px;font-size:11px}' +
    '.ol-mod{margin-top:4px;padding:10px 12px;background:rgba(224,73,58,.07);border:1px solid rgba(224,73,58,.35);border-radius:14px;display:flex;flex-direction:column;gap:8px}.ol-mod .h{font:400 12px Boncegro,Arial Black,sans-serif;letter-spacing:.8px;text-transform:uppercase;color:#ff8b7e}.ol-mod .rw{display:flex;gap:6px;flex-wrap:wrap}.ol-mod .ol-btn{flex:none;padding:0 12px}' +
    '.ol-ban{display:inline-flex;align-items:center;height:20px;margin-left:8px;padding:0 8px;border-radius:999px;background:#e0493a;color:#fff;font:400 11px Boncegro,Arial Black,sans-serif;letter-spacing:.5px;text-transform:uppercase;vertical-align:middle}' +
    '.ol-pi>.ol-btn{flex:none;align-self:flex-start;padding:0 14px}' +
    '.ol-pn .rh-badge{height:22px;font-size:13px;padding:0 9px;margin-left:10px}' +
    '.ol-uf{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px}.ol-uf input{flex:1 1 220px;min-width:0;height:38px;padding:0 12px;background:var(--bg0);color:#fff;border:1px solid var(--line);border-radius:12px;font:14px Trebuchet MS,system-ui,sans-serif}.ol-uf input:focus{outline:0;border-color:var(--amb)}.ol-uf .ol-btn{flex:none;padding:0 18px}' +
    '.ol-ur{display:flex;align-items:center;gap:10px;padding:10px 12px;background:var(--bg2);border:1px solid var(--line);border-radius:14px;cursor:pointer;min-width:0}.ol-ur:hover{border-color:var(--amb)}.ol-ur .t{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:400 14px Boncegro,Arial Black,sans-serif;text-transform:uppercase}.ol-ur .sp{flex:1}.ol-ur .s{color:var(--dim);font-size:11.5px;flex:none}' +
    '.ol-c .hd b.lk,.ol-lbn{cursor:pointer}.ol-c .hd b.lk:hover{color:var(--amb);text-decoration:underline}' +
    '@media (max-width:760px){.ol-dw{flex-direction:column;overflow:auto;height:100%}.ol-dl{flex:none}.ol-ds{overflow:visible}.ol-dc{flex:none;border-left:0;border-top:1px solid var(--line)}.ol-dc .ol-cm{overflow:visible}#ol-wrap{padding:0}.ol-win{height:100%;border-radius:0}.ol-grid{grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px}.ol-q{flex:1 0 100%;order:9}}';
  CSS += '.ol-rp{margin:6px 0 0 30px;display:flex;flex-direction:column;gap:6px}.ol-c .ac{display:flex;gap:12px;align-items:center;margin-top:5px;font-size:12px}' +
    '.ol-c .ac button{background:none;border:0;padding:0;color:var(--dim);cursor:pointer;font:inherit}.ol-c .ac button:hover{color:#fff}.ol-c .ac button.on{color:#ff6f91}' +
    '.ol-rf{margin-top:6px;display:flex;flex-direction:column;gap:6px}.ol-rf textarea{width:100%;min-height:48px;resize:vertical;box-sizing:border-box;background:var(--bg1);color:#fff;border:1px solid var(--line);border-radius:10px;padding:7px 9px;font:13px system-ui,sans-serif}' +
    '.ol-al{display:flex;gap:10px;align-items:center;padding:10px 12px;background:var(--bg1);border:1px solid var(--line);border-radius:12px;cursor:pointer;color:#fff;font-size:13.5px}.ol-al.new{border-color:var(--amb)}.ol-al:hover{background:var(--bg2)}' +
    '.ol-al .tx{flex:1;min-width:0;overflow-wrap:anywhere}.ol-al .tm{flex:none;color:var(--dim);font-size:12px}.ol-al q{color:var(--dim)}.ol-banr{margin-top:4px;color:#ff8b7e;font-size:12px}';
  CSS += '.ol-tg{display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 10px;border-radius:999px;border:1px solid rgba(255,255,255,.14);color:#fff;font:700 11.5px "Trebuchet MS",system-ui,sans-serif;cursor:pointer;white-space:nowrap}.ol-tg:hover{border-color:#fff}.ol-tg.on{background:var(--amb)!important;color:#2a1a00;border-color:var(--amb)}.ol-tg i{font-style:normal;opacity:.65;font-weight:400}' +
    '.ol-tgs{display:flex;flex-wrap:wrap;gap:5px}.ol-tgbar{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 14px;align-items:center}.ol-tgbar:empty{display:none}.ol-tgbar .clr{background:none;border:0;color:var(--amb);cursor:pointer;font:700 12px "Trebuchet MS",system-ui,sans-serif;text-decoration:underline}' +
    '.ol-off{height:38px;padding:0 12px;background:var(--bg2);color:#fff;border:1px solid var(--line);border-radius:12px;font:400 12px Boncegro,"Arial Black",sans-serif;cursor:pointer;letter-spacing:.3px}.ol-off.on{background:#3b7ddd;border-color:#3b7ddd}.ol-off:hover{border-color:var(--amb)}' +
    '.ol-rk{position:absolute;top:8px;left:8px;min-width:30px;height:26px;padding:0 8px;display:inline-grid;place-items:center;border-radius:999px;background:var(--amb);color:#2a1a00;font:400 13px Boncegro,"Arial Black",sans-serif}' +
    '.ol-chip.rmx{color:#9ad0ff}.ol-chip.new{color:#7dffa0}.ol-chip.hot{color:#ff9a5a}' +
    '.ol-bl{display:flex;align-items:center;gap:10px;padding:8px 12px;margin:0 0 6px;background:var(--bg2);border:1px solid var(--line);border-radius:12px}.ol-bl .t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}.ol-bl .ol-btn{flex:none;height:28px;padding:0 12px}' +
    '.ol-hid{color:var(--dim);font-size:12px;text-align:center;padding:4px}';
  var st = document.createElement('style'); st.id = 'ol-css'; st.textContent = CSS; (document.head || document.documentElement).appendChild(st);

  function tagEl(t, n, on, f) { var b = el('button', 'ol-tg' + (on ? ' on' : ''), t); b.type = 'button'; b.style.background = 'hsl(' + O.hue(t) + ',38%,24%)'; if (n) b.appendChild(el('i', null, String(n))); b.addEventListener('click', function (e) { e.stopPropagation(); f(); }); return b; }
  function toggleTag(t) { var i = tagSel.indexOf(t); if (i < 0) tagSel.push(t); else tagSel.splice(i, 1); draw(); }
  // Trending = downloads + ratings, divided by age, so a new level that people like climbs fast and old ones fade
  function trendScore(i) {
    var rc = i.rcount | 0, avg = rc ? i.rsum / rc : 0, pop = (i.downloads | 0) + rc * 4 + (rc ? Math.max(0, avg - 2.5) * rc * 3 : 0), age = Math.max(0, (Date.now() - (i.created || 0)) / 864e5);
    return (pop + 1) / Math.pow(age + 2, 1.3);
  }
  function drawTagBar(list) {
    tagBar.textContent = ''; var n = {}; list.forEach(function (i) { (i.tags || []).forEach(function (t) { n[t] = (n[t] || 0) + 1; }); });
    tagSel.forEach(function (t) { if (!n[t]) n[t] = 0; });
    var all = Object.keys(n).sort(function (a, b) { return (n[b] - n[a]) || a.localeCompare(b); }).slice(0, 30);
    all.forEach(function (t) { tagBar.appendChild(tagEl(t, n[t], tagSel.indexOf(t) >= 0, function () { toggleTag(t); })); });
    if (tagSel.length) { var c = el('button', 'clr', 'Clear tags'); c.type = 'button'; c.addEventListener('click', function () { tagSel = []; draw(); }); tagBar.appendChild(c); }
  }
  function card(it, rank) {
    var c = el('div', 'ol-card'), th = el('div', 'ol-th'); if (it.thumb) th.style.backgroundImage = 'url("' + it.thumb + '")';
    th.appendChild(el('span', 'ol-chip mode', it.mode === 'sp' ? '1 Player' : '2 Players'));
    if (it.difficulty) { var d = el('span', 'ol-chip st', stars(it.difficulty)); d.title = DIFF[it.difficulty]; th.appendChild(d); }
    if (rank) th.appendChild(el('span', 'ol-rk', '#' + rank));
    c.appendChild(th);
    var b = el('div', 'ol-b'); b.appendChild(el('div', 'ol-n', it.name)); b.title = it.name;
    var link = it.uid && view !== 'user', by = link ? el('button', 'ol-by') : el('div', 'ol-by'); if (link) by.type = 'button';
    by.appendChild(avatar(it.author || '?', 's', it.uid)); by.appendChild(el('span', 't', it.author || 'Unknown')); O.tagUser(by, it.uid);
    if (link) { by.title = 'View profile'; by.addEventListener('click', function (e) { e.stopPropagation(); openProfile(it.uid); }); }
    b.appendChild(by);
    var meta = el('div', 'ol-meta'); meta.appendChild(el('span', 'ol-chip', '\u2B07 ' + (it.downloads | 0)));
    if ((it.rcount | 0) > 0) { var rc = el('span', 'ol-chip rt', '\u2605 ' + (it.rsum / it.rcount).toFixed(1) + ' (' + it.rcount + ')'); rc.title = 'Average rating'; meta.appendChild(rc); }
    if (it.created) meta.appendChild(el('span', 'ol-chip', ago(it.created)));
    if ((it.reports | 0) >= HIDE_AT && ((it.uid && it.uid === O.uid()) || O.isStaff(my.role))) meta.appendChild(el('span', 'ol-chip', 'Hidden (reports)'));
    if (O.isStaff(my.role) && (it.reports | 0) > 0) { var rr = el('span', 'ol-chip', '\u2691 ' + (it.reports | 0)); rr.title = 'Reports'; meta.appendChild(rr); }
    if (it.remixOf) { var rx = el('span', 'ol-chip rmx', '\u21BB Remix'); rx.title = 'Remix of ' + (it.remixName || 'another level') + (it.remixBy ? ' by ' + it.remixBy : ''); meta.appendChild(rx); }
    if (it.created && Date.now() - it.created < 3 * 864e5) meta.appendChild(el('span', 'ol-chip new', 'NEW'));
    b.appendChild(meta);
    if ((it.tags || []).length) { var tw = el('div', 'ol-tgs'); it.tags.slice(0, 4).forEach(function (t) { tw.appendChild(tagEl(t, 0, tagSel.indexOf(t) >= 0, function () { toggleTag(t); })); }); if (it.tags.length > 4) tw.appendChild(el('span', 'ol-chip', '+' + (it.tags.length - 4))); b.appendChild(tw); }
    var r = el('div', 'ol-row'), dl = btn(view === 'saved' ? 'Add to game' : 'Download', 'ol-btn go'); dl.addEventListener('click', function (e) { e.stopPropagation(); download(it, dl); }); r.appendChild(dl);
    if (view === 'saved') {
      var us = btn('Remove', 'ol-btn dng'); us.title = 'Delete the offline copy'; us.addEventListener('click', function (e) { e.stopPropagation(); O.unsave(it.id).then(load); }); r.appendChild(us);
    } else if (it.uid && it.uid === O.uid()) {
      var rm = btn('Delete', 'ol-btn dng'); rm.addEventListener('click', function (e) { e.stopPropagation(); if (!confirm('Delete "' + it.name + '" from the online list?')) return; O.remove(it.id).then(function () { load(); }).catch(function (er) { msg('Delete failed: ' + O.nice(er), 1); }); }); r.appendChild(rm);
    } else if (O.isStaff(my.role)) {
      var mr = btn('Remove', 'ol-btn dng'); mr.title = 'Moderator: remove this map from the online list';
      mr.addEventListener('click', function (e) { e.stopPropagation(); if (!confirm('Remove \"' + it.name + '\" by ' + (it.author || 'Unknown') + ' from the online list?')) return; mr.disabled = true; O.remove(it.id).then(function () { msg('Removed \"' + it.name + '\".'); load(); }).catch(function (er) { mr.disabled = false; msg('Remove failed: ' + O.nice(er), 1); }); }); r.appendChild(mr);
    } else {
      var rp = btn('Report', 'ol-btn'); rp.title = 'Report this map';
      rp.addEventListener('click', function (e) { e.stopPropagation(); if (!confirm('Report "' + it.name + '" as inappropriate or broken?')) return; rp.disabled = true; O.bump(it.id, 'reports', it.reports).then(function () { rp.textContent = 'Reported'; }).catch(function () { rp.disabled = false; msg('Could not send the report', 1); }); }); r.appendChild(rp);
    }
    th.addEventListener('click', function () { openDetail(it); }); b.firstChild.addEventListener('click', function () { openDetail(it); });
    b.appendChild(r); c.appendChild(b); return c;
  }
  function draw() {
    if (tagBar) tagBar.textContent = '';
    if (view === 'users') return drawUsers();
    if (view === 'alerts') return drawAlerts();
    grid.textContent = '';
    var base = items.filter(function (i) {
      if ((i.reports | 0) >= HIDE_AT && i.uid !== O.uid() && !O.isStaff(my.role)) return false;
      if (view !== 'mine' && view !== 'user' && view !== 'saved' && O.hideLevels(i.uid)) return false;
      return !q || (i.name + ' ' + i.author + ' ' + (i.tags || []).join(' ')).toLowerCase().indexOf(q) >= 0;
    });
    drawTagBar(base);
    var a = base.filter(function (i) { return tagSel.every(function (t) { return (i.tags || []).indexOf(t) >= 0; }); });
    var ranked = view === 'trending';
    if (ranked) a.sort(function (x, y) { return trendScore(y) - trendScore(x); });
    else if (view === 'recent') a.sort(function (x, y) { return (y.created | 0) - (x.created | 0); });
    else if (view === 'saved') a.sort(function (x, y) { return (y.savedAt | 0) - (x.savedAt | 0); });
    else if (sortBy === 'pop') a.sort(function (x, y) { return (y.downloads | 0) - (x.downloads | 0); });
    else if (sortBy === 'rate') a.sort(function (x, y) { var rx = x.rcount ? x.rsum / x.rcount : 0, ry = y.rcount ? y.rsum / y.rcount : 0; return (ry - rx) || ((y.rcount | 0) - (x.rcount | 0)); });
    else if (sortBy === 'diff') a.sort(function (x, y) { return (y.difficulty | 0) - (x.difficulty | 0); });
    else a.sort(function (x, y) { return (y.created | 0) - (x.created | 0); });
    if (!a.length) { grid.appendChild(el('div', 'ol-empty', view === 'saved' ? 'Nothing saved for offline yet. Download a level, or press Save offline in its details, and it is kept on this device.' : tagSel.length ? 'No levels have all of those tags. Press Clear tags.' : view === 'mine' ? 'You have not published any maps yet. Use Publish in the level editor.' : view === 'following' ? 'Nothing yet. Open a creator\'s profile and press Follow, and their new levels show up here.' : view === 'user' ? 'No levels published yet.' : 'No online levels yet.')); return; }
    a.forEach(function (it, k) { grid.appendChild(card(it, ranked && k < 10 ? k + 1 : 0)); });
  }
  function download(it, b) {
    b.disabled = true; b.textContent = 'Downloading\u2026'; msg('');
    (view === 'saved' ? O.savedData(it.id).then(function (t) { if (!t) throw new Error('The offline copy is missing'); return { data: t }; }) : O.get(it.id)).then(function (d) {
      if (!d.data) throw new Error('This map has no data');
      if (view !== 'saved') O.saveLevel(it, d.data).catch(function () {});   // keep a copy so it also works offline
      if (!window.__rhImportText) throw new Error('Importer not ready yet');
      return window.__rhImportText(d.data);
    }).then(function () {
      try { var ids = JSON.parse(localStorage.getItem('rh_online_ids') || '{}'); ids[it.name] = it.id; localStorage.setItem('rh_online_ids', JSON.stringify(ids)); } catch (e) {}
      it.downloads = (it.downloads | 0) + 1; if (view !== 'saved' && O.online() && it.uid !== O.uid()) O.bump(it.id, 'downloads', it.downloads - 1).catch(function () {});
      b.textContent = 'Added \u2713'; msg('Added "' + it.name + '". Find it under Custom in the level select (reload the page if it is not there).');
    }).catch(function (e) { b.disabled = false; b.textContent = view === 'saved' ? 'Add to game' : 'Download'; msg('Download failed: ' + O.nice(e), 1); });
  }
  // REMIX: hand the level to the editor (index.html opens it, the editor adds it as a new project that credits the original)
  function remix(it, b) {
    b.disabled = true; b.textContent = 'Opening\u2026';
    O.get(it.id).then(function (d) {
      if (!d.data) throw new Error('This map has no data');
      O.saveLevel(it, d.data).catch(function () {});
      if (!window.__rhRemix) throw new Error('The editor is not ready yet');
      window.__rhRemix({ text: d.data, id: it.id, name: it.name, author: it.author || '', uid: it.uid || '', tags: it.tags || [] });
      det && det.classList.remove('on'); if (wrap) wrap.style.display = 'none';
    }).catch(function (e) { msg('Remix failed: ' + O.nice(e), 1); }).then(function () { b.disabled = false; b.textContent = '\u21BB Remix'; });
  }
  // ---- details: big picture, description, star rating, comments ----
  var det = null;
  function openDetail(it) {
    if (!det) { det = el('div'); det.id = 'ol-det'; det.addEventListener('click', function (e) { if (e.target === det) det.classList.remove('on'); }); wrap.appendChild(det); }
    det.textContent = ''; det.classList.add('on');
    var w = el('div', 'ol-dw'), lc = el('div', 'ol-dl'), hd = el('div', 'ol-dh'); if (it.thumb) hd.style.backgroundImage = 'url("' + it.thumb + '")';
    var cl = btn('\u2715', 'ol-ic x', function () { det.classList.remove('on'); }); hd.appendChild(cl); lc.appendChild(hd);
    var sc = el('div', 'ol-ds'); lc.appendChild(sc); w.appendChild(lc); var cc = el('div', 'ol-dc'); w.appendChild(cc); det.appendChild(w);
    sc.appendChild(el('div', 'ol-dt', it.name));
    var by = el('div', 'ol-by'); by.appendChild(avatar(it.author || '?', 's', it.uid)); by.appendChild(el('span', 't', it.author || 'Unknown'));
    var rest = el('span', 't', ' \u00B7 ' + (it.mode === 'sp' ? '1 Player' : '2 Players') + (it.difficulty ? ' \u00B7 ' + DIFF[it.difficulty] : '') + ' \u00B7 \u2B07 ' + (it.downloads | 0)); by.appendChild(rest); O.tagUser(by, it.uid, rest);
    if (it.uid) { var vp = btn('View profile', 'ol-btn', function () { det.classList.remove('on'); openProfile(it.uid); }); vp.style.cssText = 'flex:none;height:26px;padding:0 10px;font-size:11px;margin-left:auto'; by.appendChild(vp); }
    sc.appendChild(by);
    if (it.remixOf) sc.appendChild(el('div', 'ol-dd', '\u21BB Remix of \u201C' + (it.remixName || 'a level') + '\u201D' + (it.remixBy ? ' by ' + it.remixBy : '')));
    if (it.desc) sc.appendChild(el('div', 'ol-dd', it.desc));
    if ((it.tags || []).length) { var dtw = el('div', 'ol-tgs'); it.tags.forEach(function (t) { dtw.appendChild(tagEl(t, 0, false, function () { det.classList.remove('on'); if (tagSel.indexOf(t) < 0) tagSel.push(t); draw(); })); }); sc.appendChild(dtw); }
    var acts = el('div', 'ol-row');
    var dbtn = btn('Download', 'ol-btn go', function () { download(it, dbtn); }); acts.appendChild(dbtn);
    var rbtn = btn('\u21BB Remix', 'ol-btn', function () { remix(it, rbtn); }); rbtn.title = 'Open a copy in the level editor to change it and publish your own version (credits the original)'; acts.appendChild(rbtn);
    var sbtn2 = btn('Save offline', 'ol-btn', function () { sbtn2.disabled = true; O.get(it.id).then(function (d) { return O.saveLevel(it, d.data); }).then(function () { sbtn2.textContent = 'Saved \u2713'; }).catch(function (e) { sbtn2.disabled = false; msg(O.nice(e), 1); }); });
    O.savedIds().then(function (ids) { if (ids.indexOf(it.id) >= 0) { sbtn2.textContent = 'Saved \u2713'; sbtn2.disabled = true; } }); acts.appendChild(sbtn2); sc.appendChild(acts);
    if (it.mode === 'sp') {
      var lb = el('div', 'ol-lb'); lb.appendChild(el('div', 'ol-sec', 'Fastest times')); var lbl = el('div', 'ol-empty', 'Loading\u2026'); lb.appendChild(lbl); sc.appendChild(lb);
      O.board(it.id).then(function (a) {
        lbl.textContent = ''; if (!a.length) { lbl.className = 'ol-empty'; lbl.textContent = 'No times yet. Download the map, beat it while signed in, and yours shows up here.'; return; }
        lbl.className = '';
        a.forEach(function (r, k) { var row = el('div', 'ol-c ol-lbn'); row.appendChild(el('b', null, '#' + (k + 1))); row.appendChild(avatar(r.name || '?', 's', r.id)); row.appendChild(el('span', 't', ' ' + (r.name || '?') + ' \u2014 ' + fmtT(r.t))); O.tagUser(row, r.id); row.title = 'View profile'; row.addEventListener('click', function () { det.classList.remove('on'); openProfile(r.id); }); lbl.appendChild(row); });
      }).catch(function () { lbl.textContent = 'Could not load times.'; });
    }
    // rating
    var rate = el('div', 'ol-rate'), avg = el('span', 'avg', '-'), sub = el('span', 'sub', 'Loading\u2026'), sw = el('span', 'ol-stars'), mine = 0, sbtn = [];
    function paintStars(n) { sbtn.forEach(function (b, i) { b.classList.toggle('on', i < n); }); }
    var own = it.uid && it.uid === O.uid();
    for (var i = 1; i <= 5; i++) (function (n) {
      var b = btn('\u2605', '', function () {
        if (own) return;
        b.parentNode.querySelectorAll('button').forEach(function (x) { x.disabled = true; });
        O.rate(it.id, n).then(function () { mine = n; paintStars(n); sub.textContent = 'Thanks for rating!'; return refreshRating(); })
          .catch(function (e) { paintStars(mine); sub.textContent = 'Could not rate: ' + O.nice(e) + (/verified|permission/i.test(O.nice(e)) ? '' : ''); })
          .then(function () { sbtn.forEach(function (x) { x.disabled = own; }); });
      });
      b.title = own ? 'You cannot rate your own level' : n + ' star' + (n > 1 ? 's' : ''); b.disabled = own;
      b.addEventListener('mouseenter', function () { if (!b.disabled) paintStars(n); }); b.addEventListener('mouseleave', function () { paintStars(mine); });
      sbtn.push(b); sw.appendChild(b);
    })(i);
    rate.appendChild(avg); rate.appendChild(sw); rate.appendChild(sub); sc.appendChild(rate);
    function refreshRating() {
      return O.ratings(it.id).then(function (r) {
        mine = r.mine; paintStars(mine); avg.textContent = r.count ? r.avg.toFixed(1) : '-';
        it.rsum = Math.round(r.avg * r.count); it.rcount = r.count;
        sub.textContent = (r.count ? r.count + (r.count === 1 ? ' rating' : ' ratings') : 'No ratings yet') + (own ? ' \u00B7 you cannot rate your own level' : mine ? ' \u00B7 you rated ' + mine : ' \u00B7 tap a star to rate (verified account needed)');
      }).catch(function () { sub.textContent = 'Could not load ratings'; });
    }
    refreshRating();
    // comments
    cc.appendChild(el('div', 'ol-sec ol-ch', 'Comments'));
    var list = el('div', 'ol-cm'); cc.appendChild(list);
    var form = el('div', 'ol-cf'), ta = el('textarea'); ta.maxLength = 300; ta.placeholder = 'Write a comment (max 300 characters)';
    ['keydown', 'keyup', 'keypress'].forEach(function (t) { ta.addEventListener(t, function (e) { e.stopPropagation(); }); });
    var rw = el('div', 'rw'), hint = el('span', null, ''), post = btn('Post', 'ol-btn go');
    post.addEventListener('click', function () {
      post.disabled = true; hint.textContent = '';
      O.addComment(it.id, ta.value, { levelUid: it.uid, levelName: it.name }).then(function (c) { ta.value = ''; return loadComments(); }).catch(function (e) { hint.textContent = O.nice(e); }).then(function () { post.disabled = false; });
    });
    rw.appendChild(hint); rw.appendChild(post); form.appendChild(ta); form.appendChild(rw); cc.appendChild(form);
    function loadComments() {
      return O.comments(it.id).then(function (a) {
        list.textContent = ''; if (!a.length) { list.appendChild(el('div', 'ol-empty', 'No comments yet. Be the first!')); return; }
        var nAll = a.length; a = a.filter(function (c) { return ((c.reports | 0) < 3 || c.uid === O.uid() || own) && !O.hideComments(c.uid); });
        var nHid = nAll - a.length;
        var roots = a.filter(function (c) { return !c.parent; }), kids = {};
        a.forEach(function (c) { if (c.parent) (kids[c.parent] = kids[c.parent] || []).push(c); });
        Object.keys(kids).forEach(function (k) { kids[k].sort(function (x, y) { return (x.created | 0) - (y.created | 0); }); });
        return O.myLikes(it.id, a.map(function (c) { return c.id; })).then(function (liked) {
          roots.forEach(function (c) {
            var row = comment(c, false, liked); list.appendChild(row.el);
            var ks = kids[c.id] || []; if (ks.length) { var rp = el('div', 'ol-rp'); ks.forEach(function (k) { rp.appendChild(comment(k, true, liked).el); }); list.appendChild(rp); }
          });
          if (!roots.length) list.appendChild(el('div', 'ol-empty', 'No comments yet. Be the first!'));
          if (nHid > 0) list.appendChild(el('div', 'ol-hid', nHid + ' hidden (muted or blocked people, or reported)'));
        });
      }).catch(function () { list.textContent = ''; list.appendChild(el('div', 'ol-empty', 'Could not load comments')); });
    }
    // one comment row: avatar, name, badges, text, then Like / Reply / Report / Delete
    function comment(c, isReply, liked) {
      var row = el('div', 'ol-c'); row.appendChild(avatar(c.author || '?', 's', c.uid));
      var bd = el('div', 'bd'), h = el('div', 'hd'), nb = el('b', c.uid ? 'lk' : '', c.author || 'Unknown'), tm = el('span', null, ago(c.created)); h.appendChild(nb); h.appendChild(tm); O.tagUser(h, c.uid, tm);
      if (c.uid) { nb.title = 'View profile'; nb.addEventListener('click', function () { det.classList.remove('on'); openProfile(c.uid); }); }
      bd.appendChild(h); bd.appendChild(el('div', 'tx', c.text));
      var ac = el('div', 'ac'), isLiked = !!liked[c.id], n = Math.max(0, c.likes | 0);
      var lk = btn('', '', null); function paintLike() { lk.textContent = (isLiked ? '\u2665 ' : '\u2661 ') + (n || ''); lk.className = isLiked ? 'on' : ''; lk.title = isLiked ? 'Remove your like' : 'Like this comment'; }
      paintLike();
      lk.addEventListener('click', function () {
        if (!O.email()) { hint.textContent = 'Sign in with a verified account to like comments.'; return; }
        lk.disabled = true;
        O.likeComment(it.id, c, !isLiked).then(function () { isLiked = !isLiked; n += isLiked ? 1 : -1; if (n < 0) n = 0; paintLike(); lk.disabled = false; })
          .catch(function (e) { lk.disabled = false; hint.textContent = O.nice(e); });
      });
      ac.appendChild(lk);
      if (!isReply) {
        var rf = null;
        ac.appendChild(btn('Reply', '', function () {
          if (rf) { rf.remove(); rf = null; return; }
          rf = el('div', 'ol-rf'); var t2 = el('textarea'); t2.maxLength = 300; t2.placeholder = 'Reply to ' + (c.author || 'this comment');
          ['keydown', 'keyup', 'keypress'].forEach(function (t) { t2.addEventListener(t, function (e) { e.stopPropagation(); }); });
          var rw2 = el('div', 'rw'), h2 = el('span', null, ''), send = btn('Send reply', 'ol-btn go', function () {
            send.disabled = true; h2.textContent = '';
            O.addComment(it.id, t2.value, { parent: c.id, parentUid: c.uid, levelUid: it.uid, levelName: it.name }).then(loadComments).catch(function (e) { h2.textContent = O.nice(e); send.disabled = false; });
          });
          rw2.appendChild(h2); rw2.appendChild(send); rf.appendChild(t2); rf.appendChild(rw2); bd.appendChild(rf); t2.focus();
        }));
      }
      if (c.uid && c.uid !== O.uid()) {
        ac.appendChild(btn('Mute', '', function () { if (!confirm('Mute ' + (c.author || 'this person') + '? Their comments and alerts are hidden for you. You can undo this in the Players tab.')) return; O.mute(c.uid, c.author); loadComments(); }));
        ac.appendChild(btn('Block', '', function () { if (!confirm('Block ' + (c.author || 'this person') + '? Their comments, alerts and levels are hidden for you. You can undo this in the Players tab.')) return; O.block(c.uid, c.author); loadComments(); draw(); }));
      }
      if (c.uid !== O.uid()) { var rp = btn('Report', '', function () { if (!confirm('Report this comment?')) return; O.reportComment(it.id, c.id).then(function () { rp.textContent = 'Reported'; rp.disabled = true; }).catch(function (e) { hint.textContent = O.nice(e); }); }); ac.appendChild(rp); }
      if (c.uid === O.uid() || own || O.isStaff(my.role)) { var d = btn('Delete', '', function () { if (!confirm('Delete this comment?')) return; O.delComment(it.id, c.id).then(loadComments).catch(function (e) { hint.textContent = 'Could not delete: ' + O.nice(e); }); }); ac.appendChild(d); }
      bd.appendChild(ac); row.appendChild(bd); return { el: row };
    }
    loadComments();
  }
  function drawProfile() {
    profBox.textContent = ''; if (view === 'users') return drawFind(); if (view !== 'user' || !prof) return;
    var own = prof.id === O.uid(), c = el('div', 'ol-prof'); c.appendChild(avatar(prof.username, 'l', null, prof.pfp));
    var info = el('div', 'ol-pi'), pn = el('div', 'ol-pn', prof.username), pbd = O.badge(prof.role); if (pbd) pn.appendChild(pbd); info.appendChild(pn);
    O.isBanned(prof.id, true).then(function (bn) { if (bn && (own || O.isStaff(my.role))) { pn.appendChild(el('span', 'ol-ban', 'Banned')); O.banInfo(prof.id).then(function (i) { if (i && i.reason) { var br = el('div', 'ol-banr', 'Ban reason: ' + i.reason); pn.parentNode && pn.parentNode.insertBefore(br, pn.nextSibling); } }); } });
    var tot = 0; items.forEach(function (i) { tot += i.downloads | 0; });
    var rs = 0, rc = 0; items.forEach(function (i) { rs += i.rsum | 0; rc += i.rcount | 0; });
    var sts = el('div', 'ol-stats'), fb = null; [[items.length, items.length === 1 ? 'level' : 'levels'], [tot, 'downloads'], [rc ? (rs / rc).toFixed(1) + '\u2605' : '-', rc ? 'avg rating (' + rc + ')' : 'avg rating'], ['\u2026', 'followers'], [prof.created ? ago(prof.created) : '-', 'joined']].forEach(function (s) { var d = el('div', 'ol-stat'), b = el('b', null, String(s[0])); d.appendChild(b); d.appendChild(document.createTextNode(s[1])); sts.appendChild(d); if (s[1] === 'followers') fb = b; }); info.appendChild(sts);
    var pid = prof.id; O.followerCount(pid).then(function (n) { if (fb && prof && prof.id === pid) fb.textContent = String(n); });
    var ir = el('div', 'ol-id'); ir.appendChild(document.createTextNode(own ? 'Your ID' : 'ID'));
    if (prof.num > 0) { ir.appendChild(el('code', null, String(prof.num)));
      var cp = btn('Copy', 'ol-btn', function () { O.copy(String(prof.num)); cp.textContent = 'Copied'; setTimeout(function () { cp.textContent = 'Copy'; }, 1500); }); ir.appendChild(cp); }
    else ir.appendChild(el('code', null, 'not assigned yet'));
    info.appendChild(ir);
    if (own) {
      var ed = el('div', 'ol-ed'), ta = el('textarea'); ta.maxLength = 200; ta.placeholder = 'Write something about yourself (200 characters)'; ta.value = prof.bio || '';
      ['keydown', 'keyup', 'keypress'].forEach(function (t) { ta.addEventListener(t, function (e) { e.stopPropagation(); }); });
      var sv = btn('Save bio', 'ol-btn go', function () { sv.disabled = true; O.saveBio(ta.value).then(function () { prof.bio = ta.value.slice(0, 200); msg('Bio saved.'); sv.disabled = false; }).catch(function (e) { sv.disabled = false; msg(O.nice(e), 1); }); });
      ed.appendChild(ta); ed.appendChild(sv); info.appendChild(ed);
      var fi = el('input'); fi.type = 'file'; fi.accept = 'image/*'; fi.style.display = 'none';
      fi.addEventListener('change', function () { var f = fi.files && fi.files[0]; fi.value = ''; if (!f) return; O.pfpPreview(f).then(function (d) { if (!d) throw new Error('cancel'); return O.setPfp(d); }).then(function () { return O.profile(prof.id); }).then(function (p) { prof = p; msg('Picture saved.'); drawProfile(); chip(); }).catch(function (e) { if (String(e && e.message) !== 'cancel') msg(O.nice(e), 1); }); });
      var pb = btn(prof.pfp ? 'Change picture' : 'Add picture', 'ol-btn', function () { fi.click(); }); ed.appendChild(fi); ed.appendChild(pb);
      ed.appendChild(btn('Change username', 'ol-btn', function () {
        var n = prompt('New username (3-20 letters, numbers or _).\n\nYou can change it once every 7 days. Your old levels and comments keep the old name; new ones use the new name.', prof.username);
        if (n === null) return; n = n.trim(); if (!n) return;
        O.changeUsername(n).then(function (p) { prof = p; msg('Username changed to ' + p.username + '.'); drawProfile(); chip(); }).catch(function (e) { msg(O.nice(e), 1); });
      }));
      if (prof.pfp) ed.appendChild(btn('Remove picture', 'ol-btn', function () { O.setPfp('').then(function () { return O.profile(prof.id); }).then(function (p) { prof = p; msg('Picture removed.'); drawProfile(); chip(); }).catch(function (e) { msg(O.nice(e), 1); }); }));
    } else {
      var fol = btn('Follow', 'ol-btn go'), following = false; fol.disabled = true; fol.style.cssText = 'align-self:flex-start;margin:6px 0';
      if (O.email()) O.isFollowing(prof.id).then(function (f) { following = f; fol.textContent = f ? 'Following \u2713' : 'Follow'; fol.disabled = false; }); else { fol.disabled = false; }
      fol.addEventListener('click', function () {
        if (!O.email()) { msg('Sign in with a verified account to follow people.', 1); return; }
        fol.disabled = true;
        (following ? O.unfollow(prof.id) : O.follow(prof.id)).then(function () { following = !following; fol.textContent = following ? 'Following \u2713' : 'Follow'; fol.disabled = false; msg(following ? 'You now follow ' + prof.username + '.' : 'Unfollowed.'); })
          .catch(function (e) { fol.disabled = false; msg(O.nice(e), 1); });
      });
      info.appendChild(fol);
      var bm = el('div', 'ol-row'); bm.style.cssText = 'flex:none;align-self:flex-start;gap:6px;margin:0';
      var mb = btn('', 'ol-btn'), bb2 = btn('', 'ol-btn dng');
      function paintBM() { mb.textContent = O.isMuted(prof.id) ? 'Unmute' : 'Mute'; mb.title = 'Hide their comments and alerts (only for you)'; bb2.textContent = O.isBlocked(prof.id) ? 'Unblock' : 'Block'; bb2.title = 'Hide their comments, alerts and levels (only for you)'; }
      mb.addEventListener('click', function () { if (O.isMuted(prof.id)) { O.unmute(prof.id); msg('Unmuted ' + prof.username + '.'); } else { O.mute(prof.id, prof.username); msg('Muted ' + prof.username + '. Their comments and alerts are hidden for you.'); } paintBM(); });
      bb2.addEventListener('click', function () { if (O.isBlocked(prof.id)) { O.unblock(prof.id); msg('Unblocked ' + prof.username + '.'); } else { if (!confirm('Block ' + prof.username + '? Their comments, alerts and levels are hidden for you.')) return; O.block(prof.id, prof.username); msg('Blocked ' + prof.username + '. Undo it in the Players tab.'); } paintBM(); });
      paintBM(); bm.appendChild(mb); bm.appendChild(bb2); info.appendChild(bm);
      info.appendChild(el('div', 'ol-pb' + (prof.bio ? '' : ' empty'), prof.bio || 'No bio yet.'));
      if (prof.pfp) info.appendChild(btn('Report picture', 'ol-btn', function () { if (!confirm('Report this profile picture as inappropriate?')) return; O.reportPfp(prof.id).then(function () { msg('Thanks, the picture was reported.'); }).catch(function (e) { msg(O.nice(e), 1); }); }));
    }
    if (!own && O.isStaff(my.role) && prof.role !== 'owner' && (my.role === 'owner' || !O.isStaff(prof.role))) info.appendChild(modPanel());
    c.appendChild(info); profBox.appendChild(c);
    profBox.appendChild(el('div', 'ol-sec', own ? 'Your levels' : 'Levels by ' + prof.username));
  }

  // ---- moderation tools on a profile page (the rules decide what is really allowed; owner can do all, moderators can do the first four on normal members) ----
  function modPanel() {
    var p = el('div', 'ol-mod'), rw = el('div', 'rw'), u = prof.id, nm = prof.username, owner = my.role === 'owner';
    p.appendChild(el('div', 'h', (owner ? 'Owner' : 'Moderator') + ' tools')); p.appendChild(rw);
    function again() { return O.profile(u).then(function (x) { prof = x; drawProfile(); }); }
    function add(label, ask, fn, danger) {
      var b = btn(label, 'ol-btn' + (danger ? ' dng' : ''), function () {
        if (ask && !confirm(ask)) return; b.disabled = true;
        fn().then(function () { msg('Done: ' + label + ' (' + nm + ').'); return again(); }).catch(function (e) { b.disabled = false; msg(label + ' failed: ' + O.nice(e), 1); });
      }); rw.appendChild(b); return b;
    }
    if (prof.pfp) add('Clear picture', 'Remove ' + nm + "'s profile picture?", function () { return O.modClear(u, 'pfp'); });
    if (prof.bio) add('Clear bio', 'Remove ' + nm + "'s bio?", function () { return O.modClear(u, 'bio'); });
    var bb = btn('Ban', 'ol-btn dng'), banned = false; bb.disabled = true; rw.appendChild(bb);
    O.isBanned(u, true).then(function (bn) { banned = bn; bb.textContent = bn ? 'Unban' : 'Ban'; bb.disabled = false; });
    bb.addEventListener('click', function () {
      var why = '';
      if (!banned) { why = prompt('Ban ' + nm + '? They stay signed in but can no longer publish, comment, rate or post times.\n\nReason (optional):'); if (why === null) return; }
      bb.disabled = true;
      (banned ? O.unban(u) : O.ban(u, why)).then(function () { msg(banned ? nm + ' was unbanned.' : nm + ' was banned.'); return again(); }).catch(function (e) { bb.disabled = false; msg((banned ? 'Unban' : 'Ban') + ' failed: ' + O.nice(e), 1); });
    });
    if (owner) {
      var isMod = prof.role === 'mod';
      add(isMod ? 'Remove mod' : 'Make mod', isMod ? 'Remove moderator rights from ' + nm + '?' : 'Make ' + nm + ' a moderator?\n\nModerators can remove levels and comments, clear pictures and bios, and ban normal members.', function () { return O.setRole(u, isMod ? '' : 'mod'); });
      var del = btn('Delete account', 'ol-btn dng', function () {
        var t = prompt('This permanently deletes ' + nm + "'s profile, username and ALL their published levels, and blocks the account from coming back.\n\nType the username to confirm:");
        if (t === null) return;
        if (t.trim().toLowerCase() !== nm.toLowerCase()) { msg('That is not the username. Nothing was deleted.', 1); return; }
        del.disabled = true; msg('Deleting ' + nm + '\u2026');
        O.deleteAccount(u, nm).then(function () { msg('Account \"' + nm + '\" deleted. (To remove the email login too: Firebase console > Authentication > Users, search for ' + u + '.)'); view = 'users'; prof = null; setTabs(); load(); })
          .catch(function (e) { del.disabled = false; msg('Delete failed: ' + O.nice(e), 1); });
      }); rw.appendChild(del);
    }
    return p;
  }
  // "Players" tab: look a player up by username (or paste an ID); staff also get the full list underneath
  function drawFind() {
    var f = el('div', 'ol-uf'), i = el('input'); i.type = 'text'; i.maxLength = 40; i.placeholder = 'Find a player by username or ID number';
    ['keydown', 'keyup', 'keypress'].forEach(function (t) { i.addEventListener(t, function (e) { e.stopPropagation(); if (t === 'keydown' && e.key === 'Enter') go(); }); });
    function go() {
      var n = i.value.trim(); if (!n) return; msg('Looking\u2026');
      (/^\d{1,9}$/.test(n) ? O.profileByNum(+n) : n.length > 20 ? O.profile(n) : O.profileByName(n)).then(function (p) { prof = p; view = 'user'; setTabs(); load(); })
        .catch(function () { msg('No player found for \"' + n + '\".', 1); });
    }
    f.appendChild(i); f.appendChild(btn('View profile', 'ol-btn go', go)); profBox.appendChild(f);
    if (my.role === 'owner' && items.some(function (u) { return !(u.num > 0); })) {
      var nb = btn('Give every account an ID number', 'ol-btn go', function () { nb.disabled = true; O.numberAll(function (d, t) { nb.textContent = 'Numbering ' + d + '/' + t; }).then(function (n) { msg('Numbered ' + n + ' account(s).'); load(); }).catch(function (e) { nb.disabled = false; msg('Numbering failed: ' + O.nice(e) + ' (publish the new firebase.rules first)', 1); }); });
      profBox.appendChild(nb);
    }
    var bl = el('div'); profBox.appendChild(bl);
    (function paintBL() {
      bl.textContent = ''; var B = O.blockedList(), M = O.mutedList(); if (!B.length && !M.length) return;
      bl.appendChild(el('div', 'ol-sec', 'Blocked and muted (only on this device)'));
      B.map(function (x) { return ['Blocked', x, O.unblock]; }).concat(M.map(function (x) { return ['Muted', x, O.unmute]; })).forEach(function (e) {
        var r = el('div', 'ol-bl'); r.appendChild(avatar(e[1].name || '?', 's', e[1].id)); r.appendChild(el('span', 't', (e[1].name || e[1].id) + ' \u00B7 ' + e[0]));
        r.appendChild(btn(e[0] === 'Blocked' ? 'Unblock' : 'Unmute', 'ol-btn', function () { e[2](e[1].id); paintBL(); })); bl.appendChild(r);
      });
      bl.appendChild(el('div', 'ol-sec', ' '));
    })();
    if (O.isStaff(my.role)) profBox.appendChild(el('div', 'ol-sec', 'All accounts (oldest first, the header search filters this list)'));
  }
  function drawUsers() {
    grid.textContent = '';
    if (!O.isStaff(my.role)) { grid.appendChild(el('div', 'ol-empty', 'Type a username above to open that player\'s profile.')); return; }
    var shown = items.filter(function (u) { return !q || String(u.username || '').toLowerCase().indexOf(q) >= 0 || String(u.num || '') === q || String(u.id).toLowerCase() === q; });
    if (!shown.length) { grid.appendChild(el('div', 'ol-empty', 'No accounts found.')); return; }
    shown.forEach(function (u) {
      var r = el('div', 'ol-ur'), rank = items.indexOf(u) + 1;
      r.appendChild(avatar(u.username || '?', 's', u.id)); r.appendChild(el('span', 't', u.username || '?'));
      var bd = O.badge(u.role); if (bd) r.appendChild(bd); r.appendChild(el('span', 'sp'));
      r.appendChild(el('span', 's', (u.num > 0 ? '#' + u.num : 'no ID') + (u.created ? ' \u00B7 ' + ago(u.created) : '')));
      r.title = (u.num > 0 ? 'ID ' + u.num : 'No ID number yet') + '. Click to open.'; r.addEventListener('click', function () { openProfile(u.id); }); grid.appendChild(r);
    });
  }
  function loadUsers() { return O.me().then(function (m) { my.role = m.role || ''; return O.isStaff(my.role) ? O.listUsers() : []; }).then(function (l) {
    // owner: number any account that has no ID yet (oldest first), then reload the list
    if (my.role === 'owner' && l.some(function (u) { return !(u.num > 0); })) return O.numberAll().then(function () { return O.listUsers(); }).catch(function (e) { setTimeout(function () { msg('Could not number accounts: ' + O.nice(e) + ' (publish the newest firebase.rules, and make sure your account is the owner)', 1); }, 50); return l; });
    return l; }); }
  function load() {
    msg('Loading\u2026'); items = []; draw(); drawProfile();
    if ((view === 'following' || view === 'alerts') && !O.email()) { msg('Sign in (account button, top right) to use this tab.', 1); return; }
    if (sortSel) sortSel.style.display = (view === 'browse' || view === 'following' || view === 'mine' || view === 'user') ? '' : 'none';
    var p = view === 'saved' ? O.saved() : view === 'mine' ? O.mine() : view === 'user' ? O.byUser(prof.id) : view === 'users' ? loadUsers() : view === 'following' ? O.followingLevels() : view === 'alerts' ? O.notifications() : O.list();
    p.then(function (a) { items = a; msg(O.fromCache && view !== 'saved' ? 'Offline: showing the list saved on ' + (O.cacheTime ? new Date(O.cacheTime).toLocaleString() : 'this device') + '. Levels you downloaded still work.' : ''); draw(); drawProfile(); if (view === 'alerts') { var snap = a.slice(); O.markRead(snap).then(function () { setAlertCount(0); }).catch(function () {}); } else refreshAlerts(); }).catch(function (e) { msg('Could not load online levels: ' + O.nice(e), 1); });
  }
  // ---- alerts (notifications) ----
  function setAlertCount(n) { Array.prototype.forEach.call(tabsEl.children, function (b) { if (b.dataset.v === 'alerts') b.textContent = n > 0 ? 'Alerts (' + (n > 9 ? '9+' : n) + ')' : 'Alerts'; }); }
  function refreshAlerts() { if (!O.email()) return setAlertCount(0); O.notifications().then(function (a) { setAlertCount(a.filter(function (n) { return !n.read; }).length); }).catch(function () {}); }
  function drawAlerts() {
    grid.textContent = '';
    if (!items.length) { grid.appendChild(el('div', 'ol-empty', 'No alerts yet. You get one when someone follows you, comments on your level, replies to or likes your comment.')); return; }
    items.filter(function (n) { return !O.hideComments(n.from); }).forEach(function (n) {
      var r = el('div', 'ol-al' + (n.read ? '' : ' new')), tx = el('div', 'tx'), who = el('b', null, n.name || 'Someone');
      tx.appendChild(who);
      var where = n.lname ? ' on \u201C' + n.lname + '\u201D' : '';
      if (n.type === 'follow') tx.appendChild(document.createTextNode(' started following you'));
      else if (n.type === 'comment') tx.appendChild(document.createTextNode(' commented' + where));
      else if (n.type === 'reply') tx.appendChild(document.createTextNode(' replied to your comment' + where));
      else if (n.type === 'like') tx.appendChild(document.createTextNode(' liked your comment'));
      else tx.appendChild(document.createTextNode(' did something'));
      if (n.text) { tx.appendChild(document.createTextNode(' ')); tx.appendChild(el('q', null, n.text)); }
      r.appendChild(tx); r.appendChild(el('span', 'tm', ago(n.created)));
      r.addEventListener('click', function () {
        if (n.type === 'follow' || !n.level) { openProfile(n.from); return; }
        msg('Opening\u2026'); O.get(n.level).then(function (d) { msg(''); openDetail(d); }).catch(function () { msg('That level is gone.', 1); });
      });
      grid.appendChild(r);
    });
  }
  function setTabs() { Array.prototype.forEach.call(tabsEl.children, function (b) { b.classList.toggle('on', b.dataset.v === view || (b.dataset.v === 'me' && view === 'user' && prof && prof.id === O.uid())); }); }
  function openProfile(uid) {
    msg('Loading profile\u2026');
    O.profile(uid).then(function (p) { prof = p; view = 'user'; setTabs(); load(); }).catch(function () { msg('This author has no profile yet (older levels were published without one).', 1); });
  }
  function openMe() {
    O.me().then(function (m) { if (m.profile) openProfile(m.uid); else { accWrap.classList.add('on'); accBox.refresh(); msg('Create an account and pick a username to get a profile.'); } }).catch(function (e) { msg(O.nice(e), 1); });
  }
  function build() {
    wrap = el('div'); wrap.id = 'ol-wrap'; var win = el('div', 'ol-win'); wrap.appendChild(win);
    var head = el('div', 'ol-head'); win.appendChild(head); head.appendChild(el('h2', null, 'Online'));
    tabsEl = el('div', 'ol-tabs'); [['browse', 'Browse'], ['recent', 'Recent'], ['trending', 'Trending'], ['following', 'Following'], ['saved', 'Saved'], ['alerts', 'Alerts'], ['mine', 'My uploads'], ['users', 'Players'], ['me', 'My profile']].forEach(function (t) {
      var b = btn(t[1], '', function () { if (t[0] === 'me') { openMe(); return; } view = t[0]; prof = null; tagSel = []; setTabs(); load(); }); b.dataset.v = t[0]; tabsEl.appendChild(b); }); head.appendChild(tabsEl);
    var qi = el('input', 'ol-q'); qi.type = 'search'; qi.placeholder = 'Search online levels'; qi.addEventListener('input', function () { q = qi.value.trim().toLowerCase(); draw(); });
    ['keydown', 'keyup', 'keypress'].forEach(function (t) { qi.addEventListener(t, function (e) { e.stopPropagation(); }); }); head.appendChild(qi);
    sortSel = el('select', 'ol-sort'); [['new', 'Newest'], ['pop', 'Most downloaded'], ['rate', 'Top rated'], ['diff', 'Hardest']].forEach(function (o) { var op = el('option', null, o[1]); op.value = o[0]; sortSel.appendChild(op); });
    sortSel.addEventListener('change', function () { sortBy = sortSel.value; draw(); }); head.appendChild(sortSel);
    offBtn = btn('', 'ol-off', function () { O.setOffline(!O.offlineMode()); paintOff(); load(); });
    function paintOff() { var on = O.offlineMode(); offBtn.textContent = on ? 'Offline: ON' : 'Offline'; offBtn.classList.toggle('on', on); offBtn.title = on ? 'Offline mode is on: nothing is downloaded from the internet. Click to go back online.' : 'Offline mode: use only what is saved on this device'; }
    paintOff(); head.appendChild(offBtn);
    var me = btn('', 'ol-me', function () { accWrap.classList.toggle('on'); if (accWrap.classList.contains('on')) accBox.refresh(); }); me.id = 'ol-me'; me.title = 'Account'; head.appendChild(me);
    var rf = btn('\u21BB', 'ol-ic', load); rf.title = 'Refresh'; head.appendChild(rf);
    var x = btn('\u2715', 'ol-ic x', function () { wrap.style.display = 'none'; }); x.title = 'Close'; head.appendChild(x);
    accWrap = el('div', 'ol-acc'); accBox = O.accountBox(function () { chip(); load(); }, { onProfile: function () { accWrap.classList.remove('on'); openProfile(O.uid()); } }); accWrap.appendChild(accBox); win.appendChild(accWrap);
    note = el('div', 'ol-note'); win.appendChild(note);
    scroller = el('div', 'ol-scroll'); profBox = el('div'); grid = el('div', 'ol-grid'); tagBar = el('div', 'ol-tgbar'); scroller.appendChild(profBox); scroller.appendChild(tagBar); scroller.appendChild(grid); win.appendChild(scroller);
    wrap.addEventListener('click', function (e) { if (e.target === wrap) wrap.style.display = 'none'; });
    document.body.appendChild(wrap);   // on <body> + fixed, so it also opens on top of the game (in-level comments) and the details sheet
  }
  // the little account chip (avatar + username) in the online screen header and in the level select header
  function chip() {
    function paint(m) {
      var before = my.role; my.role = (m && m.role) || '';
      if (before !== my.role && wrap && wrap.style.display !== 'none') { draw(); drawProfile(); }
      [document.getElementById('ol-me'), document.getElementById('ls-acct')].forEach(function (b) {
        if (!b) return; b.textContent = '';
        var nm = m && m.profile ? m.profile.username : (m && !m.anon ? m.email : '');
        if (nm) { b.appendChild(avatar(nm, '', m && m.profile ? m.uid : null, m && m.profile && m.profile.pfp)); b.appendChild(el('span', 't', nm)); var cb = O.badge(my.role); if (cb) b.appendChild(cb); } else b.appendChild(el('span', 't', 'Sign in'));
      });
    }
    if (!O.email()) { paint(null); return; }
    O.me().then(paint).catch(function () { paint(null); });
  }
  window.__rhAcctRefresh = chip;
  window.__rhOnlineOpen = function (v) {
    if (!wrap) build(); wrap.style.display = 'flex'; chip(); refreshAlerts();
    if (v === 'me') { openMe(); return; }
    view = 'browse'; prof = null; tagSel = []; setTabs(); load();
  };
  window.__rhOnlineProfile = function (u) { if (!wrap) build(); wrap.style.display = 'flex'; chip(); openProfile(u); };
  function mountChip() {
    var head = document.getElementById('ls-head'), x = document.getElementById('ls-x'); if (!head || !x || document.getElementById('ls-acct')) return;
    var b = btn('', 'ls-acct', function (e) { e.stopPropagation(); window.__rhOnlineOpen && window.__rhOnlineOpen(O.email() ? 'me' : 'browse'); if (!O.email()) { setTimeout(function () { accWrap && (accWrap.classList.add('on'), accBox.refresh()); }, 0); } });
    b.id = 'ls-acct'; b.type = 'button'; b.title = 'Account and profile'; head.insertBefore(b, x); chip();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountChip); else mountChip();
})();
