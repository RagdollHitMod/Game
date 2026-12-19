/* ===== LEVEL SELECT v11: ONE screen, ONE grid for local + online levels.
   Source: DEV/src/levelselect2.js. build.py embeds it into index.html between the LS2 markers, INSIDE the mod-menu closure
   (it uses: mode, lists, sel, go, lsOpen, allInfo, cardInfo, thumbEl, packIndex, __packs, __meta, askDeleteMap, askDeletePack, setRandom, pvpRandom, inPvpScene, $). ===== */
var lz = { scope: 'all', sort: 'd', show: 'all', pack: '', tags: [], ol: [], olAt: 0, olState: 'idle', olOff: false, olMsg: '', added: {}, sheetTab: 'info' };
try { var __lzs = JSON.parse(localStorage.getItem('rh_lz') || '{}') || {}; if (/^(all|orig|custom|online)$/.test(__lzs.scope)) lz.scope = __lzs.scope; if (/^[a-z]+$/.test(__lzs.sort || '')) lz.sort = __lzs.sort; } catch (e) {}
function lzSave() { try { localStorage.setItem('rh_lz', JSON.stringify({ scope: lz.scope, sort: lz.sort })); } catch (e) {} }
function lzEl(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
function lzBtn(t, c, f) { var b = lzEl('button', c, t); b.type = 'button'; if (f) b.addEventListener('click', function (e) { e.stopPropagation(); f(e); }); return b; }
var LZI = {
  more: svgi('<circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/>'),
  heart: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z"/></svg>',
  cloud: svgi('<path d="M7 18a4.5 4.5 0 01-.6-8.96A6 6 0 0118 10.5 3.75 3.75 0 0117.5 18z"/>'),
  filter: svgi('<path d="M4 6h16M7 12h10M10 18h4"/>'),
  up: svgi('<path d="M12 16V5M7 10l5-5 5 5M5 20h14"/>')
};
function lzIds() { try { return JSON.parse(localStorage.getItem('rh_online_ids') || '{}') || {}; } catch (e) { return {}; } }
function lzO() { return window.RHOnline || null; }
function lzAgo(ms) { if (!ms) return ''; var d = Math.floor((Date.now() - ms) / 864e5); return d < 1 ? 'today' : d === 1 ? 'yesterday' : d < 31 ? d + ' days ago' : d < 365 ? Math.floor(d / 30) + ' mo ago' : Math.floor(d / 365) + ' y ago'; }
// profile picture bubble: letter until the picture loads, tap = see it big (with a View profile button)
function lzAvatar(name, uid, cls) {
  var a = lzEl('span', 'lz-av' + (cls ? ' ' + cls : ''), String(name || '?').charAt(0).toUpperCase()), O = lzO(); a.style.background = 'hsl(' + tagHue(name || '?') + ',45%,38%)';
  if (!O || !uid) return a;
  var pic = ''; a.style.cursor = 'zoom-in'; a.title = 'View picture';
  O.pfpOf(uid).then(function (d) { if (d && /^data:image\//.test(d)) { pic = d; a.textContent = ''; a.style.background = '#000 center/cover url(' + d + ')'; a.classList.add('pic'); } });
  a.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); lzMenuClose(); O.picView(name, uid, pic, function () { lzProfile(uid); }); });
  return a;
}
// the online account (uid) behind a grid entry: online level, or a downloaded one we can match in the online list
function lzUidOf(e) { if (e.k === 'o') return e.it.uid || ''; var c = e.oid && lz.ol.filter(function (x) { return x.id === e.oid; })[0]; return c ? c.uid || '' : ''; }
function lzAvg(it) { return it && it.rcount > 0 ? it.rsum / it.rcount : 0; }
var LZ_DIFF = ['', 'Very easy', 'Easy', 'Medium', 'Hard', 'Insane'];

// ---------- toast (upload / download progress) ----------
var lzToastT = 0;
function lzToast(t, keep) {
  var e = $('lz-toast'); if (!e) return; e.textContent = t; e.classList.toggle('on', !!t); clearTimeout(lzToastT);
  if (t && !keep) lzToastT = setTimeout(function () { e.classList.remove('on'); }, 6000);
}
window.__lzSay = function (t) { t = String(t || '').split('\n')[0]; lzToast(t, /\.\.\.$|\u2026$/.test(t)); };

// ---------- online list (merged into the same grid) ----------
function lzLoadOnline(force) {
  var O = lzO(); if (!O) { lz.olState = 'none'; return; }
  if (lz.olState === 'loading') return;
  if (!force && lz.olState === 'ok' && Date.now() - lz.olAt < 120000) return;
  lz.olState = 'loading'; lzStatus();
  O.list().then(function (a) {
    lz.ol = (a || []).filter(function (i) { return (i.reports | 0) < 5 && !O.hideLevels(i.uid); });
    lz.olAt = Date.now(); lz.olState = 'ok'; lz.olOff = !!O.fromCache; lz.olMsg = '';
    if (box.classList.contains('ls-open')) lsRender();
  }).catch(function (e) { lz.olState = 'err'; lz.olMsg = O.nice ? O.nice(e) : String(e && e.message || e); if (box.classList.contains('ls-open')) lsRender(); });
}
function lzStatus() {
  var s = $('lz-status'); if (!s) return; s.textContent = ''; var O = lzO();
  if (!O) return;
  if (lz.olState === 'loading') s.appendChild(lzEl('span', null, 'Loading online levels\u2026'));
  else if (lz.olState === 'err') { s.appendChild(lzEl('span', 'bad', 'Online levels unavailable')); s.appendChild(lzBtn('Retry', 'lz-link', function () { lzLoadOnline(true); })); }
  else if (lz.olState === 'ok' && lz.olOff) s.appendChild(lzEl('span', null, 'Offline \u00b7 showing the saved online list'));
}
function lzOnOpen() { lzLoadOnline(false); }

// ---------- entries ----------
function lzEntries() {
  var ids = lzIds(), out = [], have = {};
  allInfo(mode).forEach(function (ci) {
    if (ci.custom && window.__rhGone && window.__rhGone(ci)) return;
    var oid = ci.custom ? (ids[ci.rawName] || '') : '';
    if (oid) have[oid] = 1;
    out.push({ k: 'l', ci: ci, name: ci.label, author: ci.author, tags: ci.tags || [], desc: ci.desc || '', pack: ci.pack || '', oid: oid });
  });
  lz.ol.forEach(function (it) {
    if (it.mode !== mode || have[it.id]) return;
    out.push({ k: 'o', it: it, name: it.name || '?', author: it.author || 'Unknown', tags: it.tags || [], desc: it.desc || '', pack: '', oid: it.id });
  });
  return out;
}
function lzInScope(e) {
  if (lz.scope === 'all') return true;
  if (lz.scope === 'orig') return e.k === 'l' && !e.ci.custom;
  if (lz.scope === 'custom') return e.k === 'l' && e.ci.custom;
  return e.k === 'o' || !!e.oid;
}
function lzMeta(e) { return e.k === 'l' && e.ci.custom ? (__meta[mode + '|' + e.ci.rawName] || {}) : {}; }
function lzDiff(e) { return e.k === 'o' ? (e.it.difficulty | 0) : (lzMeta(e).f | 0); }
function lzIsFav(e) { return e.k === 'l' && !e.ci.special && window.__rhIsFav && window.__rhIsFav(e.ci); }
function lzPlayed(e) { return e.k === 'l' && !e.ci.special && window.__rhPlayed ? window.__rhPlayed(e.ci) : 0; }
function lzPassBase(e, q) {
  if (e.ci && e.ci.special) return lz.scope === 'all' && !lz.pack && !lz.tags.length && lz.show === 'all' && (!q || 'random'.indexOf(q) >= 0);
  if (lz.pack && !(e.k === 'l' && e.ci.custom && e.ci.pack.toLowerCase() === lz.pack)) return false;
  if (lz.show === 'fav' && !lzIsFav(e)) return false;
  if (lz.show === 'todo' && e.k === 'l' && (mode !== 'sp' || (window.__rhWinsOf && window.__rhWinsOf(e.ci)))) return false;
  if (q && (e.name + ' ' + e.author + ' ' + e.desc + ' ' + e.tags.join(' ')).toLowerCase().indexOf(q) < 0) return false;
  return true;
}
function lzSorter() {
  var s = lz.sort, ml = function (e) { return e.k === 'l' && !e.ci.special; };
  var rank = { all: 0 };
  if (s === 'n') return function (a, b) { return a.name.localeCompare(b.name, undefined, { numeric: true }); };
  if (s === 't') return function (a, b) { var x = ml(a) && window.__rhBestMs(a.ci) || 1e12, y = ml(b) && window.__rhBestMs(b.ci) || 1e12; return x - y; };
  if (s === 'r') return function (a, b) { return lzPlayed(b) - lzPlayed(a); };
  if (s === 'c') return function (a, b) { return (ml(b) && window.__rhWinsOf(b.ci) || 0) - (ml(a) && window.__rhWinsOf(a.ci) || 0); };
  if (s === 'f') return function (a, b) { return lzDiff(b) - lzDiff(a); };
  if (s === 'rate') return function (a, b) { return (b.k === 'o' ? lzAvg(b.it) : 0) - (a.k === 'o' ? lzAvg(a.it) : 0); };
  if (s === 'pop') return function (a, b) { return (b.k === 'o' ? b.it.downloads | 0 : 0) - (a.k === 'o' ? a.it.downloads | 0 : 0); };
  if (s === 'new') return function (a, b) { return (b.k === 'o' ? b.it.created | 0 : 0) - (a.k === 'o' ? a.it.created | 0 : 0); };
  // default: downloaded/custom maps first, then online (newest first), then the original levels in order
  return function (a, b) {
    var ra = a.k === 'o' ? 1 : (a.ci.custom ? 0 : 2), rb = b.k === 'o' ? 1 : (b.ci.custom ? 0 : 2);
    if (ra !== rb) return ra - rb;
    if (a.k === 'o') return (b.it.created | 0) - (a.it.created | 0);
    return 0;
  };
}
function lzFilterCount() { return (lz.show !== 'all' ? 1 : 0) + (lz.pack ? 1 : 0) + lz.tags.length + (lz.sort !== 'd' ? 1 : 0); }

// ---------- actions ----------
function lzPlay(ci) {
  if (!ci.special && window.__rhMarkPlayed) window.__rhMarkPlayed(ci);
  lsOpen(false);
  if (ci.special) { setRandom(true, true); return; }
  sel.value = String(ci.v); go();
}
function lzRefresh() { try { sessionStorage.setItem('rh_reopen_ls', mode); } catch (er) {} location.reload(); }
function lzDownload(it, b, done) {
  var O = lzO(); if (!O) return;
  b.disabled = true; b.textContent = 'Downloading\u2026';
  O.get(it.id).then(function (d) {
    if (!d.data) throw new Error('This map has no data');
    O.saveLevel(it, d.data).catch(function () {});
    if (!window.__rhImportText) throw new Error('Importer not ready yet');
    return window.__rhImportText(d.data);
  }).then(function () {
    try { var ids = lzIds(); ids[it.name] = it.id; localStorage.setItem('rh_online_ids', JSON.stringify(ids)); } catch (e) {}
    it.downloads = (it.downloads | 0) + 1; if (O.online() && it.uid !== O.uid()) O.bump(it.id, 'downloads', it.downloads - 1).catch(function () {});
    lz.added[it.id] = 1; lsRender(); if (done) done();
  }).catch(function (e) { b.disabled = false; b.textContent = 'Download'; lzToast('Download failed: ' + (O.nice ? O.nice(e) : (e && e.message || e))); });
}
function lzReport(it) {
  var O = lzO(); if (!O || !confirm('Report "' + it.name + '" as inappropriate or broken?')) return;
  O.bump(it.id, 'reports', it.reports).then(function () { lzToast('Thanks, reported.'); }).catch(function () { lzToast('Could not send the report.'); });
}
function lzDeleteOnline(it) {
  var O = lzO(); if (!O || !confirm('Delete "' + it.name + '" from the online list?')) return;
  O.remove(it.id).then(function () { lz.ol = lz.ol.filter(function (x) { return x.id !== it.id; }); lsRender(); }).catch(function (e) { lzToast('Delete failed: ' + O.nice(e)); });
}
function lzRemixOnline(it) {
  var O = lzO(); if (!O || !window.__rhRemix) return;
  O.get(it.id).then(function (d) { if (!d.data) throw new Error('This map has no data'); window.__rhRemix({ text: d.data, id: it.id, name: it.name, author: it.author || '', uid: it.uid || '', tags: it.tags || [] }); lsOpen(false); })
    .catch(function (e) { lzToast('Remix failed: ' + O.nice(e)); });
}
function lzProfile(uid) { if (uid && window.__rhOnlineProfile) window.__rhOnlineProfile(uid); }
function lzUpload() { var f = $('mp-impfile'); if (f) f.click(); }

// ---------- floating ... menu ----------
var lzMenuEl = null;
function lzMenuClose() { if (lzMenuEl) { lzMenuEl.remove(); lzMenuEl = null; } }
function lzMenu(anchor, items) {
  lzMenuClose(); var m = lzEl('div', 'lz-menu'); lzMenuEl = m;
  items.forEach(function (it) {
    if (!it) return;
    var b = lzBtn(it.t, 'lz-mi' + (it.danger ? ' dng' : ''), function () { lzMenuClose(); it.f(); }); m.appendChild(b);
  });
  var win = $('ls-win'); win.appendChild(m);
  var r = anchor.getBoundingClientRect(), w = win.getBoundingClientRect();
  m.style.top = Math.min(r.bottom - w.top + 4, w.height - m.offsetHeight - 8) + 'px';
  m.style.left = Math.max(8, Math.min(r.right - w.left - m.offsetWidth, w.width - m.offsetWidth - 8)) + 'px';
}
function lzCardMenu(e, anchor) {
  var items = [];
  if (e.k === 'l') {
    var ci = e.ci;
    if (!ci.special) {
      items.push({ t: lzIsFav(e) ? 'Remove from favorites' : 'Add to favorites', f: function () { window.__rhToggleFav(ci); lsRender(); } });
      items.push({ t: 'Details', f: function () { lzSheet(e, 'info'); } });
      if (e.oid) items.push({ t: 'Rate & comment', f: function () { lzSheet(e, 'rate'); } });
      if (ci.imported) { items.push({ t: 'Export as file', f: function () { window.__rhExport({ mode: ci.mode, name: ci.rawName }); } }); items.push({ t: 'Delete', danger: 1, f: function () { askDeleteMap(ci); } }); }
    }
  } else {
    var it = e.it, O = lzO();
    items.push({ t: lz.added[it.id] ? 'Downloaded' : 'Download', f: function () { if (!lz.added[it.id]) lzSheet(e, 'info'); } });
    items.push({ t: 'Details', f: function () { lzSheet(e, 'info'); } });
    items.push({ t: 'Rate & comment', f: function () { lzSheet(e, 'rate'); } });
    if (window.__rhRemix) items.push({ t: 'Remix in editor', f: function () { lzRemixOnline(it); } });
    if (it.uid && O && it.uid === O.uid()) items.push({ t: 'Delete from online', danger: 1, f: function () { lzDeleteOnline(it); } });
    else items.push({ t: 'Report', danger: 1, f: function () { lzReport(it); } });
  }
  lzMenu(anchor, items);
}

// ---------- cards ----------
function lzCard(e, isNowFn) {
  var c = lzEl('div', 'lz-card'), th = lzEl('div', 'lz-th'), ci, it;
  c.tabIndex = 0; c.setAttribute('role', 'button');
  if (e.k === 'l') {
    ci = e.ci; thumbEl(th, ci);
    var isNow = ci.special ? pvpRandom : (ci.v === +sel.value && !(mode === 'pvp' && pvpRandom));
    if (isNow) c.classList.add('on');
  } else {
    it = e.it; th.style.background = 'linear-gradient(135deg,hsl(' + ((window.RHOnline ? window.RHOnline.hue(it.name) : 200)) + ',45%,28%),hsl(210,50%,16%))';
    if (it.thumb) { var im = new Image(); im.alt = ''; im.loading = 'lazy'; im.onerror = function () { im.remove(); }; im.src = it.thumb; th.appendChild(im); }
    else { var sp = lzEl('span', null, (it.name || '?').charAt(0).toUpperCase()); th.appendChild(sp); }
  }
  var badges = lzEl('div', 'lz-bd'); 
  if (lzIsFav(e)) { var h = lzEl('span', 'lz-fav'); h.innerHTML = LZI.heart; h.title = 'Favorite'; badges.appendChild(h); }
  if ((e.k === 'o' || e.oid) && lz.scope !== 'online') { var cl = lzEl('span', 'lz-cl'); cl.innerHTML = LZI.cloud; cl.title = e.k === 'o' ? 'Online level' : 'From the online library'; badges.appendChild(cl); }
  th.appendChild(badges);
  var df = lzDiff(e); if (df) { var dd = lzEl('div', 'lz-df', '\u2605'.repeat(df) + '\u2606'.repeat(5 - df)); dd.title = LZ_DIFF[df]; th.appendChild(dd); }
  if (e.k === 'l' && !e.ci.special) {
    var mb = lzBtn('', 'lz-more', function () { lzCardMenu(e, mb); }); mb.innerHTML = LZI.more; mb.title = 'More'; mb.setAttribute('aria-label', 'More options for ' + e.name); th.appendChild(mb);
  }
  c.appendChild(th);
  var b = lzEl('div', 'lz-b'); b.appendChild(lzEl('b', 'lz-n', e.name));
  if (e.author) {
    var by = lzEl('div', 'lz-by'), av = lzAvatar(e.author, lzUidOf(e)); by.appendChild(av); by.appendChild(lzEl('span', 't', e.author)); b.appendChild(by);
  }
  var chips = lzEl('div', 'lz-chips');
  function chip(t, cls, title) { var x = lzEl('span', 'lz-chip' + (cls ? ' ' + cls : ''), t); if (title) x.title = title; chips.appendChild(x); }
  if (e.k === 'l') {
    if (c.classList.contains('on')) chip('SELECTED', 'now');
    chip(ci.special ? 'MODE' : ci.custom ? (ci.pack || 'CUSTOM') : 'ORIGINAL', ci.custom ? 'c' : '');
    var bt = !ci.special && !ci.noTime && mode === 'sp' && window.__rhBest ? window.__rhBest(ci) : ''; if (bt) chip('\u23F1 ' + bt, 'time', 'Best time');
    var wn = !ci.special && mode === 'sp' && window.__rhWinsOf ? window.__rhWinsOf(ci) : 0; if (wn) chip('\u2714 ' + wn, 'done', 'Completed ' + wn + (wn === 1 ? ' time' : ' times'));
  } else {
    if (lz.added[it.id]) chip('REFRESH TO PLAY', 'now');
    if (it.rcount > 0) chip('\u2605 ' + lzAvg(it).toFixed(1) + ' (' + it.rcount + ')', 'time', 'Average rating');
  }
  b.appendChild(chips); c.appendChild(b); c.title = e.name;
  var act = function (ev) { ev.preventDefault(); ev.stopPropagation(); lzMenuClose(); if (e.k === 'l') { if (e.ci.special) lzPlay(e.ci); else lzPlay(e.ci); } else lzSheet(e, 'info'); };
  c.addEventListener('click', act);
  c.addEventListener('keydown', function (ev) { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target === c) act(ev); });
  return c;
}

// ---------- render ----------
function lzHead(t, n, cls) { var h = lzEl('div', 'lz-h' + (cls ? ' ' + cls : '')); h.appendChild(lzEl('b', null, t)); if (n != null) h.appendChild(lzEl('span', null, n + (n === 1 ? ' level' : ' levels'))); return h; }
function lsRender() {
  if (mode === 'cheats') mode = 'sp';
  Array.prototype.forEach.call($('ls-mode').children, function (b) { b.classList.toggle('on', b.dataset.m === mode); });
  Array.prototype.forEach.call($('lz-tabs').children, function (b) { b.classList.toggle('on', b.dataset.s === lz.scope); });
  lzStatus();
  var packs = packIndex();
  if (lz.pack && !packs.some(function (p) { return p.key === lz.pack; })) lz.pack = '';
  var all = lzEntries(), q = lsQ.value.trim().toLowerCase();
  if (mode === 'pvp') all.unshift({ k: 'l', special: 1, name: 'Random', author: '', tags: [], desc: '', pack: '', oid: '', ci: { v: -1, label: 'Random', special: true, custom: false, author: '', thumb: '', tags: [], pack: '', rawName: 'Random', mode: 'pvp', num: '?', desc: '' } });
  var inScope = all.filter(function (e) { return lzInScope(e) || (e.ci && e.ci.special && lz.scope === 'all'); });
  // tag counts come from what the current scope can show
  var tc = {}; inScope.forEach(function (e) { e.tags.forEach(function (t) { tc[t] = (tc[t] || 0) + 1; }); });
  lz.tags = lz.tags.filter(function (t) { return tc[t]; }); lz.tagCounts = tc; lz.packList = packs;
  var list = inScope.filter(function (e) { return lzPassBase(e, q) && lz.tags.every(function (t) { return e.tags.indexOf(t) >= 0; }); });
  var srt = lzSorter(); var special = list.filter(function (e) { return e.ci && e.ci.special; }); list = list.filter(function (e) { return !(e.ci && e.ci.special); });
  list = list.map(function (e, i) { e._i = i; return e; }).sort(function (a, b) { return srt(a, b) || a._i - b._i; });
  list = special.concat(list);
  var n0 = $('lz-fn'); var fc = lzFilterCount(); n0.textContent = fc || ''; n0.style.display = fc ? '' : 'none'; $('lz-filter').classList.toggle('on', !!fc);
  // pack banner
  var pb = $('ls-pack'); pb.textContent = ''; pb.classList.remove('show');
  if (lz.pack) lzPackBanner(pb, packs);
  var frag = document.createDocumentFragment(), shown = 0;
  var plain = !q && lz.sort === 'd' && lz.show === 'all' && !lz.pack && !lz.tags.length;
  if (plain) {
    var favs = list.filter(lzIsFav), rec = list.filter(function (e) { return lzPlayed(e) > 0; }).sort(function (a, b) { return lzPlayed(b) - lzPlayed(a); }).slice(0, 8);
    if (favs.length) { frag.appendChild(lzHead('Favorites', favs.length, 'top')); favs.forEach(function (e) { frag.appendChild(lzCard(e)); }); }
    if (rec.length) { frag.appendChild(lzHead('Recently played', rec.length, 'top')); rec.forEach(function (e) { frag.appendChild(lzCard(e)); }); }
  }
  var real = list.filter(function (e) { return !(e.ci && e.ci.special); }).length;
  var title = { all: 'All levels', orig: 'Original levels', custom: 'Custom levels', online: 'Online levels' }[lz.scope];
  if (lz.pack) title = (__packs[lz.pack] && __packs[lz.pack].t) || 'Pack';
  if (q || lzFilterCount()) title = 'Results';
  var mh = lzHead(title, real, plain && frag.childNodes.length ? '' : 'first');
  var locals = list.filter(function (e) { return e.k === 'l' && !e.ci.special; });
  if (locals.length > 1) { var rb = lzBtn('Pick a random one', 'lz-link', function () { lzPlay(locals[Math.floor(Math.random() * locals.length)].ci); }); mh.appendChild(rb); }
  frag.appendChild(mh);
  list.forEach(function (e) { frag.appendChild(lzCard(e)); shown++; });
  if (!shown) {
    var em = lzEl('div', 'lz-empty'); em.id = 'ls-empty';
    var msg = 'No levels match.';
    if (lz.scope === 'custom' && !q && !lzFilterCount()) msg = 'No custom levels yet. Use Upload to add a map pack file, or switch to Online to download some.';
    else if (lz.scope === 'online') msg = lz.olState === 'loading' ? 'Loading online levels\u2026' : lz.olState === 'err' ? 'Could not load online levels (' + lz.olMsg + ').' : (q || lzFilterCount()) ? 'No online levels match.' : 'No online levels for this mode yet.';
    em.appendChild(lzEl('div', null, msg));
    if (lzFilterCount() || q) em.appendChild(lzBtn('Clear filters', 'lz-link', function () { lzClearFilters(); lsQ.value = ''; lsRender(); }));
    frag.appendChild(em);
  }
  lsGrid.replaceChildren(frag);
}
function lzClearFilters() { lz.show = 'all'; lz.pack = ''; lz.tags = []; lz.sort = 'd'; lzSave(); }
function lzPackBanner(pb, packs) {
  var key = lz.pack, pk0 = __packs[key] || {}, P = packs.filter(function (p) { return p.key === key; })[0] || { name: key, sp: 0, pvp: 0 }, cnt = P[mode];
  var cov = lzEl('div', 'pk-cover ls-th');
  if (pk0.th) { var ci2 = new Image(); ci2.alt = ''; ci2.src = pk0.th; cov.appendChild(ci2); } else { cov.style.background = 'linear-gradient(135deg,#3a2f12,#1b1e2a)'; cov.appendChild(lzEl('span', null, (pk0.t || P.name).charAt(0).toUpperCase())); }
  pb.appendChild(cov);
  var info = lzEl('div', 'pk-info'); info.appendChild(lzEl('div', 'pk-t', pk0.t || P.name));
  var pm = lzEl('div', 'pk-m');
  [pk0.a ? 'by ' + pk0.a : '', cnt + (cnt === 1 ? ' level' : ' levels') + ' in this mode', P.sp + ' solo \u00b7 ' + P.pvp + ' 2P in total'].filter(Boolean).forEach(function (t) { pm.appendChild(lzEl('span', 'pk-chip', t)); });
  info.appendChild(pm); if (pk0.d) info.appendChild(lzEl('div', 'pk-d', pk0.d));
  pb.appendChild(info);
  var mb = lzBtn('', 'lz-more pk-more2', function () { lzMenu(mb, [{ t: 'Export pack', f: function () { window.__rhExport({ pack: key }); } }, { t: 'Delete pack', danger: 1, f: function () { askDeletePack(P); } }, { t: 'Show all packs', f: function () { lz.pack = ''; lsRender(); } }]); });
  mb.innerHTML = LZI.more; mb.title = 'Pack options'; pb.appendChild(mb);
  pb.classList.add('show');
}

// ---------- filter popover ----------
function lzFilterOpen(on) {
  var p = $('lz-pop'); if (on === undefined) on = !p.classList.contains('on');
  p.classList.toggle('on', on); $('lz-filter').setAttribute('aria-expanded', on ? 'true' : 'false'); lzMenuClose();
  if (!on) return; p.textContent = '';
  function row(label, node) { var r = lzEl('label', 'lz-fr'); r.appendChild(lzEl('span', null, label)); r.appendChild(node); p.appendChild(r); return r; }
  function select(opts, val, f) { var s = lzEl('select'); opts.forEach(function (o) { var op = lzEl('option', null, o[1]); op.value = o[0]; s.appendChild(op); }); s.value = val; s.addEventListener('change', function () { f(s.value); lsRender(); lzFilterOpenKeep(); }); return s; }
  row('Sort by', select([['d', 'Default'], ['n', 'Name A\u2013Z'], ['t', 'Fastest time'], ['r', 'Recently played'], ['c', 'Most completed'], ['f', 'Hardest first'], ['rate', 'Top rated (online)'], ['pop', 'Most downloaded (online)'], ['new', 'Newest (online)']], lz.sort, function (v) { lz.sort = v; lzSave(); }));
  row('Show', select([['all', 'Everything'], ['todo', 'Not completed yet'], ['fav', 'Favorites only']], lz.show, function (v) { lz.show = v; }));
  var pk = lz.packList || []; if (pk.length) row('Map pack', select([['', 'Any pack']].concat(pk.map(function (x) { return [x.key, x.name + ' (' + x[mode] + ')']; })), lz.pack, function (v) { lz.pack = v; }));
  var tags = Object.keys(lz.tagCounts || {}).sort(function (a, b) { return (lz.tagCounts[b] - lz.tagCounts[a]) || a.localeCompare(b); }).slice(0, 30);
  if (tags.length) {
    var tw = lzEl('div', 'lz-tg'); tw.appendChild(lzEl('span', 'lz-fl', 'Tags'));
    var cl = lzEl('div', 'lz-tgl');
    tags.forEach(function (t) {
      var b = lzBtn(t, 'lz-tag' + (lz.tags.indexOf(t) >= 0 ? ' on' : ''), function () { var k = lz.tags.indexOf(t); if (k < 0) lz.tags.push(t); else lz.tags.splice(k, 1); lsRender(); lzFilterOpenKeep(); });
      if (lz.tags.indexOf(t) < 0) b.style.background = 'hsl(' + tagHue(t) + ',38%,24%)'; var n = lzEl('i', null, lz.tagCounts[t]); b.appendChild(n); cl.appendChild(b);
    });
    tw.appendChild(cl); p.appendChild(tw);
  }
  var ft = lzEl('div', 'lz-ff'); ft.appendChild(lzBtn('Clear all', 'lz-link', function () { lzClearFilters(); lsRender(); lzFilterOpen(true); })); ft.appendChild(lzBtn('Done', 'lz-done', function () { lzFilterOpen(false); })); p.appendChild(ft);
}
function lzFilterOpenKeep() { var p = $('lz-pop'); if (p.classList.contains('on')) { var st = p.scrollTop; lzFilterOpen(true); p.scrollTop = st; } }

// ---------- rating + comments panel (used by the details sheet AND the in-level menu) ----------
function lzReview(id, ctx) {
  var O = lzO(), root = lzEl('div', 'lz-rv-body');
  if (!O) { root.appendChild(lzEl('div', 'lz-empty', 'Ratings and comments need the online features, which are not loaded.')); return root; }
  var cached = lz.ol.filter(function (x) { return x.id === id; })[0]; var ownerUid = ctx.uid || (cached && cached.uid) || '';
  var own = !!(ownerUid && ownerUid === O.uid());
  var rate = lzEl('div', 'lz-rate'), avg = lzEl('span', 'avg', '-'), sw = lzEl('span', 'lz-stars'), sub = lzEl('span', 'sub', 'Loading\u2026'), mine = 0, sb = [];
  function paint(n) { sb.forEach(function (b, i) { b.classList.toggle('on', i < n); }); }
  for (var i = 1; i <= 5; i++) (function (n) {
    var b = lzBtn('\u2605', '', function () {
      if (own) return; sb.forEach(function (x) { x.disabled = true; });
      O.rate(id, n).then(function () { mine = n; paint(n); sub.textContent = 'Thanks for rating!'; return refresh(); })
        .catch(function (e) { paint(mine); sub.textContent = 'Could not rate: ' + O.nice(e); }).then(function () { sb.forEach(function (x) { x.disabled = own; }); });
    });
    b.title = own ? 'You cannot rate your own level' : n + ' star' + (n > 1 ? 's' : ''); b.disabled = own;
    b.addEventListener('mouseenter', function () { if (!b.disabled) paint(n); }); b.addEventListener('mouseleave', function () { paint(mine); });
    sb.push(b); sw.appendChild(b);
  })(i);
  rate.appendChild(avg); rate.appendChild(sw); rate.appendChild(sub); root.appendChild(rate);
  function refresh() {
    return O.ratings(id).then(function (r) {
      mine = r.mine; paint(mine); avg.textContent = r.count ? r.avg.toFixed(1) : '-';
      sub.textContent = (r.count ? r.count + (r.count === 1 ? ' rating' : ' ratings') : 'No ratings yet') + (own ? ' \u00b7 you cannot rate your own level' : mine ? ' \u00b7 you rated ' + mine : ' \u00b7 tap a star to rate');
    }).catch(function () { sub.textContent = 'Could not load ratings'; });
  }
  refresh();
  var form = lzEl('div', 'lz-cf'), ta = lzEl('textarea'); ta.maxLength = 300; ta.placeholder = O.email() ? 'Write a comment (max 300 characters)' : 'Sign in to comment';
  ['keydown', 'keyup', 'keypress'].forEach(function (t) { ta.addEventListener(t, function (e) { e.stopPropagation(); }); });
  var rw = lzEl('div', 'rw'), hint = lzEl('span', null, ''), post = lzBtn('Post', 'lz-done');
  post.addEventListener('click', function () {
    if (!O.email()) { var a = $('ls-acct'); if (a) a.click(); return; }
    post.disabled = true; hint.textContent = '';
    O.addComment(id, ta.value, { levelUid: ownerUid, levelName: ctx.name }).then(function () { ta.value = ''; return load(); }).catch(function (e) { hint.textContent = O.nice(e); }).then(function () { post.disabled = false; });
  });
  if (!O.email()) post.textContent = 'Sign in';
  rw.appendChild(hint); rw.appendChild(post); form.appendChild(ta); form.appendChild(rw); root.appendChild(form);
  var list = lzEl('div', 'lz-cm'); root.appendChild(list);
  function load() {
    return O.comments(id).then(function (a) {
      list.textContent = ''; a = a.filter(function (c) { return ((c.reports | 0) < 3 || c.uid === O.uid() || own) && !O.hideComments(c.uid); });
      if (!a.length) { list.appendChild(lzEl('div', 'lz-empty', 'No comments yet. Be the first!')); return; }
      var roots = a.filter(function (c) { return !c.parent; }), kids = {};
      a.forEach(function (c) { if (c.parent) (kids[c.parent] = kids[c.parent] || []).push(c); });
      function row(c, reply) {
        var r = lzEl('div', 'lz-c lz-cav' + (reply ? ' re' : '')), cb = lzEl('div', 'lz-cb'), h = lzEl('div', 'h'); var nm = lzEl('b', c.uid ? 'lk' : '', c.author || '?'); h.appendChild(nm); h.appendChild(lzEl('span', null, lzAgo(c.created)));
        if (c.uid) { nm.title = 'View profile'; nm.addEventListener('click', function () { if (ctx.close) ctx.close(); lzProfile(c.uid); }); }
        r.appendChild(lzAvatar(c.author, c.uid, 'big'));
        if (c.uid && c.uid !== O.uid()) { var rp = lzBtn('Report', 'lz-link', function () { if (!confirm('Report this comment?')) return; O.reportComment(id, c.id).then(function () { rp.textContent = 'Reported'; rp.disabled = true; }).catch(function () { rp.textContent = 'Failed'; }); }); h.appendChild(rp); }
        else if (c.uid) { var dl = lzBtn('Delete', 'lz-link', function () { O.delComment(id, c.id).then(load); }); h.appendChild(dl); }
        cb.appendChild(h); cb.appendChild(lzEl('div', 't', c.text)); r.appendChild(cb); return r;
      }
      roots.forEach(function (c) { list.appendChild(row(c, false)); (kids[c.id] || []).sort(function (x, y) { return (x.created | 0) - (y.created | 0); }).forEach(function (k) { list.appendChild(row(k, true)); }); });
    }).catch(function () { list.textContent = ''; list.appendChild(lzEl('div', 'lz-empty', 'Could not load comments.')); });
  }
  load();
  return root;
}

// ---------- details sheet (local OR online level) ----------
function lzSheet(e, tab, inGame) {
  var old = $('lz-sheet'); if (old) old.remove();
  var wrap = lzEl('div'); wrap.id = 'lz-sheet'; if (inGame) wrap.className = 'lz-fixed'; var bx = lzEl('div', 'lz-sb'); wrap.appendChild(bx);
  var ci = e.ci, it = e.it, O = lzO(), md = e.k === 'l' && ci.mode ? ci.mode : mode;
  if (inGame) ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'keyup', 'keypress'].forEach(function (t) { wrap.addEventListener(t, function (ev) { ev.stopPropagation(); }); });
  function close() { wrap.remove(); }
  wrap.addEventListener('click', function (ev) { ev.stopPropagation(); if (ev.target === wrap) close(); });
  wrap.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') { ev.stopPropagation(); close(); } });
  var hero = lzEl('div', 'lz-hero'); if (e.k === 'l') thumbEl(hero, ci); else { hero.style.background = 'linear-gradient(135deg,hsl(210,45%,28%),hsl(250,50%,16%))'; if (it.thumb) { var im = new Image(); im.alt = ''; im.src = it.thumb; hero.appendChild(im); } else hero.appendChild(lzEl('span', null, e.name.charAt(0).toUpperCase())); }
  var x = lzBtn('\u2715', 'lz-x', close); x.setAttribute('aria-label', 'Close'); hero.appendChild(x); bx.appendChild(hero);
  var top = lzEl('div', 'lz-st'); top.appendChild(lzEl('h3', null, e.name));
  var by = lzEl('div', 'lz-sby');
  var au = lzUidOf(e), an = au ? lzBtn(e.author, 'lz-link', function () { close(); lzProfile(au); }) : lzEl('span', null, e.author || 'Unknown'); by.appendChild(lzAvatar(e.author, au)); by.appendChild(lzEl('span', null, 'by ')); by.appendChild(an);
  by.appendChild(lzEl('span', 'dim', ' \u00b7 ' + (md === 'sp' ? '1 Player' : '2 Players') + (lzDiff(e) ? ' \u00b7 ' + LZ_DIFF[lzDiff(e)] : '')));
  top.appendChild(by); bx.appendChild(top);
  var sbody = lzEl('div', 'lz-sbody'), body = lzEl('div', 'lz-col'), foot = lzEl('div', 'lz-foot'), hasRate = !!e.oid;
  sbody.appendChild(body);
  bx.appendChild(sbody); bx.appendChild(foot);
  function line(k, v) { var r = lzEl('p'); r.appendChild(lzEl('span', null, k)); r.appendChild(lzEl('b', null, v)); body.appendChild(r); }
  function info() {
    body.textContent = '';
    if (e.desc) body.appendChild(lzEl('div', 'lz-desc', e.desc));
    if (e.tags.length) { var tw = lzEl('div', 'lz-tgl'); e.tags.forEach(function (t) { var b = lzBtn(t, 'lz-tag', function () { close(); if (lz.tags.indexOf(t) < 0) lz.tags.push(t); lsRender(); }); b.style.background = 'hsl(' + tagHue(t) + ',38%,26%)'; tw.appendChild(b); }); body.appendChild(tw); }
    if (e.k === 'l') {
      var tries = {}; try { tries = JSON.parse(localStorage.getItem('rh_attempts') || '{}') || {}; } catch (er) {}
      if (md === 'sp') {
        line('Attempts', String(tries[ci.custom ? 'c:' + ci.rawName : 'l:' + ci.v] | 0));
        if (window.__rhPlaytime) line('Play time', window.__rhPlaytime(ci));
        if (!ci.noTime) line('Best time', window.__rhBestMs(ci) ? window.__rhFmt(window.__rhBestMs(ci)) : 'None yet');
        var w = window.__rhWinsOf(ci) || 0; line('Completed', w + (w === 1 ? ' time' : ' times'));
      }
      line('Mode', md === 'sp' ? '1 Player' : '2 Players');
      line('Type', ci.custom ? 'Custom map' : 'Original level'); if (!ci.custom && ci.v) line('Level', String(ci.v)); if (ci.pack) line('Pack', ci.pack);
      var oc = e.oid && lz.ol.filter(function (x) { return x.id === e.oid; })[0];
      if (oc) { line('Downloads', String(oc.downloads | 0)); if (oc.rcount > 0) line('Rating', lzAvg(oc).toFixed(1) + ' / 5 (' + oc.rcount + ')'); if (oc.created) line('Published', lzAgo(oc.created)); }
      else if (e.oid) line('Source', 'Online library');
      if (ci.custom && !e.oid) line('Source', 'Imported file');
    } else {
      line('Downloads', String(it.downloads | 0)); if (it.rcount > 0) line('Rating', lzAvg(it).toFixed(1) + ' / 5 (' + it.rcount + ')'); if (it.created) line('Published', lzAgo(it.created));
      if (it.remixOf) line('Remix of', (it.remixName || 'a level') + (it.remixBy ? ' by ' + it.remixBy : ''));
      if (md === 'sp' && O) { var lb = lzEl('div', 'lz-lb'); lb.appendChild(lzEl('div', 'lz-fl', 'Fastest times')); var ll = lzEl('div', 'lz-empty', 'Loading\u2026'); lb.appendChild(ll); body.appendChild(lb);
        O.board(it.id).then(function (a) { ll.textContent = ''; if (!a.length) { ll.textContent = 'No times yet.'; return; } ll.className = ''; a.slice(0, 5).forEach(function (r, k) { var row = lzEl('div', 'lz-c'); row.appendChild(lzEl('b', null, '#' + (k + 1))); row.appendChild(lzAvatar(r.name, r.id)); row.appendChild(lzEl('span', 'nm', (r.name || '?') + '  \u2014  ' + window.__rhFmt(r.t))); ll.appendChild(row); }); }).catch(function () { ll.textContent = 'Could not load times.'; }); }
    }
  }
  function show() {
    info();
    if (hasRate) {   // comments live in a side menu next to the level card
      wrap.classList.add('lz-row'); var side = lzEl('div', 'lz-side'), sh = lzEl('div', 'lz-sideh');
      sh.appendChild(lzEl('b', null, 'Rating & comments')); sh.appendChild(lzBtn('\u2715', 'lz-x2', function () { side.style.display = 'none'; ctog.classList.remove('on'); }));
      side.appendChild(sh); side.appendChild(lzReview(e.oid, { name: e.name, uid: lzUidOf(e), close: close })); wrap.appendChild(side);
      var ctog = lzBtn('Comments', 'lz-done on', function () { var on = side.style.display === 'none'; side.style.display = on ? '' : 'none'; ctog.classList.toggle('on', on); });
      foot.insertBefore(ctog, foot.firstChild);
    }
  }
  // footer: one primary action
  if (e.k === 'l') {
    if (!ci.special && !inGame) { var pl = lzBtn('Play', 'lz-play', function () { close(); lzPlay(ci); }); foot.appendChild(pl); }
  } else {
    var db = lzBtn(lz.added[it.id] ? 'Downloaded' : 'Download', 'lz-play', function () { lzDownload(it, db, function () { foot.textContent = ''; foot.appendChild(lzEl('span', 'lz-note', 'Added to Custom. Refresh to play it.')); foot.appendChild(lzBtn('Refresh now', 'lz-play', lzRefresh)); }); });
    if (lz.added[it.id]) { db.disabled = true; foot.appendChild(lzEl('span', 'lz-note', 'Added to Custom. Refresh to play it.')); foot.appendChild(lzBtn('Refresh now', 'lz-play', lzRefresh)); } else foot.appendChild(db);
  }
  if (e.k === 'o') { var mo = lzBtn('More', 'lz-link', function () { var O2 = lzO(), its = [];
    if (window.__rhRemix) its.push({ t: 'Remix in editor', f: function () { close(); lzRemixOnline(it); } });
    if (it.uid && O2 && it.uid === O2.uid()) its.push({ t: 'Delete from online', danger: 1, f: function () { close(); lzDeleteOnline(it); } }); else its.push({ t: 'Report', danger: 1, f: function () { lzReport(it); } });
    lzMenu(mo, its); }); foot.insertBefore(mo, foot.firstChild); }
  foot.appendChild(lzBtn(inGame ? 'Back to the game' : 'Close', inGame ? 'lz-play' : 'lz-done', close));
  (inGame ? box : $('ls')).appendChild(wrap); show();
}

// ---------- header wiring ----------
function lzWire() {
  if (lzWire.done) return; lzWire.done = true;
  $('lz-filter').addEventListener('click', function (e) { e.stopPropagation(); lzFilterOpen(); });
  $('lz-online').addEventListener('click', function (e) { e.stopPropagation(); lzFilterOpen(false); if (window.__rhOnlineOpen) window.__rhOnlineOpen('browse'); else { lz.scope = 'online'; lsRender(); } });
  $('lz-add').addEventListener('click', function (e) { e.stopPropagation(); if (window.__rhWarm) window.__rhWarm(); lzUpload(); });
  Array.prototype.forEach.call($('lz-tabs').children, function (b) { b.addEventListener('click', function (e) { e.stopPropagation(); lz.scope = b.dataset.s; lzSave(); if (lz.scope !== 'orig' && lz.scope !== 'custom') lzLoadOnline(false); lsRender(); var g = $('ls-grid'); if (g) g.scrollTop = 0; }); });
  // click anywhere else closes the popover / menu
  $('ls-win').addEventListener('click', function (e) {
    lzMenuClose(); var p = $('lz-pop'); if (p.classList.contains('on') && !p.contains(e.target) && !$('lz-filter').contains(e.target)) lzFilterOpen(false);
  });
  $('ls').addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (lzMenuEl) { lzMenuClose(); e.stopPropagation(); } else if ($('lz-pop').classList.contains('on')) { lzFilterOpen(false); e.stopPropagation(); } } }, true);
  window.addEventListener('keydown', function (e) { if (e.key === '/' && box.classList.contains('ls-open') && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName)) { e.preventDefault(); e.stopPropagation(); lsQ.focus(); } }, true);
  // drag a map / pack file onto the level select to import it
  var ls = $('ls'), dd = 0;
  ['dragenter', 'dragover'].forEach(function (t) { ls.addEventListener(t, function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) { e.preventDefault(); ls.classList.add('lz-drop'); } }); });
  ['dragleave', 'drop'].forEach(function (t) { ls.addEventListener(t, function (e) { if (t === 'dragleave' && e.target !== ls) return; ls.classList.remove('lz-drop'); }); });
  ls.addEventListener('drop', function (e) { if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return; e.preventDefault(); e.stopPropagation(); if (window.__rhImportFiles && !window.__rhImportFiles(e.dataTransfer.files)) lzToast('Drop a .rhm map or pack file.'); });
}
function lzScope(s) { lz.scope = s; lzSave(); }
lzWire();

// ---------- IN-LEVEL: rate + comment from the game menu ----------
function lzCurrentOnline() {
  var ids = lzIds(), name = null, label = '';
  var now = window.__rhNow && window.__rhNow();
  if (now && now.custom && !inPvpScene) { name = now.name; label = now.name; }
  else if (inPvpScene) { var v = +sel.value; lists.pvp.forEach(function (en) { if (en[1] === v) { var c = cardInfo('pvp', en); if (c.custom) { name = c.rawName; label = c.label; } } }); }
  return name && ids[name] ? { id: ids[name], name: label } : null;
}
function lzPanelSync() { var b = $('mp-review'); if (!b) return; var c = null; try { c = window.unityGame ? lzCurrentMap() : null; } catch (e) {} b.style.display = c ? '' : 'none'; b.title = c && c.oid ? 'Level info, rating and comments' : 'Level info'; }
setInterval(function () { if (box.classList.contains('open')) lzPanelSync(); }, 800);
// the map that is running right now, ANY map (original, imported or from the online library) as a grid entry
function lzCurrentMap() {
  var ids = lzIds(), ci = null, en = null, v;
  if (inPvpScene) { v = +sel.value; lists.pvp.forEach(function (x) { if (x[1] === v) en = x; }); if (en) ci = cardInfo('pvp', en); }
  else { var now = window.__rhNow && window.__rhNow(); if (now) { lists.sp.forEach(function (x) { if (x[1] === now.v) en = x; }); if (en) ci = cardInfo('sp', en); } }
  if (!ci || ci.special) return null;
  return { k: 'l', ci: ci, name: ci.label, author: ci.author, tags: ci.tags || [], desc: ci.desc || '', pack: ci.pack || '', oid: ci.custom ? (ids[ci.rawName] || '') : '' };
}
function lzReviewOpen() {
  var cm = lzCurrentMap(); if (cm) { setOpen(false); lzSheet(cm, 'info', true); return; }
  var c = lzCurrentOnline(); if (!c) return;
  var ids = lzIds(), found = null;
  ['sp', 'pvp'].forEach(function (m) { if (!found) allInfo(m).forEach(function (ci) { if (!found && ci.custom && ids[ci.rawName] === c.id) found = { k: 'l', ci: ci, name: ci.label, author: ci.author, tags: ci.tags || [], desc: ci.desc || '', pack: ci.pack || '', oid: c.id }; }); });
  if (found) { setOpen(false); lzSheet(found, 'info', true); return; }
  var old = $('lz-rv'); if (old) old.remove();
  var wrap = lzEl('div'); wrap.id = 'lz-rv'; var bx = lzEl('div', 'lz-sb lz-rvb'); wrap.appendChild(bx);
  function close() { wrap.remove(); }
  wrap.addEventListener('click', function (e) { e.stopPropagation(); if (e.target === wrap) close(); });
  wrap.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Escape') close(); });
  ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'keyup', 'keypress'].forEach(function (t) { wrap.addEventListener(t, function (e) { e.stopPropagation(); }); });
  var hd = lzEl('div', 'lz-st'); hd.appendChild(lzEl('h3', null, c.name)); hd.appendChild(lzEl('div', 'lz-sby dim', 'Online level \u00b7 rate it and leave a comment')); bx.appendChild(hd);
  var body = lzEl('div', 'lz-sbody'); body.appendChild(lzReview(c.id, { name: c.name })); bx.appendChild(body);
  var ft = lzEl('div', 'lz-foot'); ft.appendChild(lzBtn('Back to the game', 'lz-play', close)); bx.appendChild(ft);
  box.appendChild(wrap); setOpen(false);
}
window.__lzReviewOpen = lzReviewOpen; window.__lzPanelSync = lzPanelSync;

