/* ===== RHNet (v9ai): online 2P full-state sync. Each player simulates their OWN ragdoll; the other player's 13 limbs are mirrored (kinematic) from a WebRTC data channel.
   Host = P1 (left, WASD), Guest = P2 (right, arrow keys). Signaling: Firestore doc rooms/CODE via RHOnline.docGet/docSet (rules in firebase.rules). Source: DEV/src/rhnet.js ===== */
window.__RH_IC={"UnityEngine.Rigidbody2D::get_angularVelocity":77889,"UnityEngine.Rigidbody2D::get_mass":77891,"UnityEngine.Rigidbody2D::get_rotation":77883,"UnityEngine.Rigidbody2D::AddForce_Injected":77896,"UnityEngine.Rigidbody2D::AddTorque":77897,"UnityEngine.Rigidbody2D::MovePosition_Injected":77885,"UnityEngine.Rigidbody2D::MoveRotation_Angle":77886,"UnityEngine.Rigidbody2D::get_position_Injected":77881,"UnityEngine.Rigidbody2D::get_velocity_Injected":77887,"UnityEngine.Rigidbody2D::set_angularVelocity":77890,"UnityEngine.Rigidbody2D::set_bodyType":77895,"UnityEngine.Rigidbody2D::set_centerOfMass_Injected":77893,"UnityEngine.Rigidbody2D::set_mass":77892,"UnityEngine.Rigidbody2D::set_position_Injected":77882,"UnityEngine.Rigidbody2D::set_rotation":77884,"UnityEngine.Rigidbody2D::set_velocity_Injected":77888,"UnityEngine.Rigidbody2D::get_bodyType":77894};
(function () {
  var L = window.RHLimbs, st = { role: '', pc: null, ch: null, ready: false, limbs: null, snaps: [], sent: 0, txt: '' }, hud = null, SIG = null;
  var iv0 = setInterval(function () { try { if (window.unityGame && window.unityGame.Module && window.unityGame.Module.asm && L.install(window.__RH_IC)) clearInterval(iv0); } catch (e) {} }, 2);
  // "Play online" button is hidden for now (feature kept). To show it again set window.__RH_SHOW_ONLINE_BTN = true before this script, or delete this block.
  if (!window.__RH_SHOW_ONLINE_BTN) { try { var hs = document.createElement('style'); hs.id = 'rh-hide-online-btn'; hs.textContent = '#ls-online{display:none!important}'; (document.head || document.documentElement).appendChild(hs); } catch (e) {} }
  function say(t) { st.txt = t; if (!hud) { hud = document.createElement('div'); hud.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99999;font:12px sans-serif;color:#fff;background:rgba(0,0,0,.65);padding:4px 9px;border-radius:8px;display:none;pointer-events:none'; (document.body || document.documentElement).appendChild(hud); } hud.textContent = t; hud.style.display = t ? 'block' : 'none'; }
  function p1side() { return st.p1 || 'L'; } function oth(x) { return x === 'L' ? 'R' : 'L'; }
  function mine() { return st.role === 'host' ? p1side() : oth(p1side()); } function theirs() { return oth(mine()); }
  function keyEv(type) { var o = { key: 'd', code: 'KeyD', keyCode: 68, which: 68, location: 0, bubbles: true, cancelable: true }; [document, window].forEach(function (t) { try { var ev = new KeyboardEvent(type, o); ev.__rhsyn = 1; t.dispatchEvent(ev); } catch (e) {} }); }
  function avgVx(c, side) { var t = 0; c[side].forEach(function (p) { try { t += L.read(p)[3]; } catch (e) {} }); return t / c[side].length; }
  // ---- limb collection (re-run after every scene load) ----
  function resetLimbs(soft) { st.limbs = null; st.snaps = []; if (soft) return; try { L.S.seen.clear(); } catch (e) {} st.t0 = Date.now(); st.taps = 0; st.collected = false; st.p1 = null; if (st.probe) { keyEv('keyup'); st.probe = null; } st.movers = []; st.mSig = ''; st.hostKeys = []; st.hostN = 0; st.lastMSeq = 0; st.mOK = false; st.msnaps = []; try { L.S.veto.clear(); } catch (e) {} }
  var hookFn = null;
  try { Object.defineProperty(window, '__rhLoadHook', { configurable: true, get: function () { return hookFn; }, set: function (f) { hookFn = function () { var r; try { r = f.apply(this, arguments); } catch (e) {} resetLimbs(); try { onLoad(); } catch (e) {} return r; }; } }); } catch (e) {}
  // wake-up tap: the engine only "shows" a limb after it moves, so at the START of a round every limb is nudged once (walk + jump + punch keys of BOTH players, ~0.3 s).
  var TAPK = [['a', 'KeyA', 65, 0], ['d', 'KeyD', 68, 0], ['w', 'KeyW', 87, 0], ['s', 'KeyS', 83, 0], ['Shift', 'ShiftLeft', 16, 1], ['ArrowLeft', 'ArrowLeft', 37, 0], ['ArrowRight', 'ArrowRight', 39, 0], ['ArrowUp', 'ArrowUp', 38, 0], ['ArrowDown', 'ArrowDown', 40, 0], ['Shift', 'ShiftRight', 16, 2]];
  function tap() { TAPK.forEach(function (k) { var o = { key: k[0], code: k[1], keyCode: k[2], which: k[2], location: k[3], bubbles: true, cancelable: true }; [document, window].forEach(function (t) { try { var ev = new KeyboardEvent('keydown', o); ev.__rhsyn = 1; t.dispatchEvent(ev); } catch (e) {} }); setTimeout(function () { [document, window].forEach(function (t) { try { var ev = new KeyboardEvent('keyup', o); ev.__rhsyn = 1; t.dispatchEvent(ev); } catch (e) {} }); }, 300); }); }
  function stable(c, side) { var raw = c.raw || [], m = {}; raw.forEach(function (o) { m[o.p] = o.m; });
    return c[side].slice().sort(function (a, b) { var d = Math.round((m[b] || 0) * 1000) - Math.round((m[a] || 0) * 1000); return d || (a - b); }).map(function (p) { return { p: p, m: Math.round((m[p] || 0) * 1000) }; }); }
  function tryCollect() {
    if (!st.role || !L.ready()) return;
    if (st.probe && Date.now() - st.probe.t > 1500) { keyEv('keyup'); st.probe = null; }
    if (st.limbs) { try { var bad = st.limbs[mine()].some(function (p) { return L.S.fn.gb(p) !== 0; }); if (bad) { resetLimbs(true); return; } st.limbs[theirs()].forEach(function (p) { if (L.S.fn.gb(p) !== 1) L.kin(p, true); }); } catch (e) { resetLimbs(true); } return; }
    var c = null; try { c = L.collect(); } catch (e) {}
    if (c && c.L.length === 13 && c.R.length === 13 && !st.p1) {
      // which group is P1 (WASD)? not always the left one: the host holds D for 0.5 s and sees which group speeds up; the guest waits for the host's answer
      if (st.role !== 'host') return; st.p1 = 'L'; sendJ({ t: 'p1', v: 'L' }); return; // side probe disabled (flaky); P1 = left group as before
      var nw = Date.now();
      if (!st.probe) { st.probe = { t: nw, b: { L: avgVx(c, 'L'), R: avgVx(c, 'R') } }; keyEv('keydown'); return; }
      if (nw - st.probe.t < 500) return;
      keyEv('keyup'); var dL = avgVx(c, 'L') - st.probe.b.L, dR = avgVx(c, 'R') - st.probe.b.R; st.p1 = Math.abs(dL - dR) < 1.5 ? 'L' : (dL > dR ? 'L' : 'R'); try { console.log('p1 probe', dL.toFixed(2), dR.toFixed(2), st.p1); } catch (e) {} st.probe = null; sendJ({ t: 'p1', v: st.p1 }); return;
    }
    if (c && c.L.length === 13 && c.R.length === 13) { var sl = stable(c, 'L'), sr = stable(c, 'R'); c = { L: sl.map(function (o) { return o.p; }), R: sr.map(function (o) { return o.p; }), raw: c.raw };
      st.mySig = (mine() === 'L' ? sl : sr).map(function (o) { return o.m; }).join(','); st.theirSig = (theirs() === 'L' ? sl : sr).map(function (o) { return o.m; }).join(',');
      st.collected = true; st.limbs = c; st.snaps = []; st.lastSeq = 0; if (st.peerSig && st.peerSig !== st.theirSig && (st.sigTry = (st.sigTry || 0) + 1) <= 6) { resetLimbs(true); return; } c[theirs()].forEach(function (p) { L.kin(p, true); }); sendJ({ t: 'sig', s: st.mySig }); say('Online: synced - you are ' + (st.role === 'host' ? 'BLUE (P1)' : 'RED (P2)') + ', use W A S D'); }
    else if (!st.collected && Date.now() - (st.t0 || 0) > 1500 && st.taps < 4 && Date.now() - (st.lastTap || 0) > 1400) { st.taps++; st.lastTap = Date.now(); tap(); }
  }
  setInterval(tryCollect, 250); resetLimbs();
  // ---- network loops ----
  setInterval(function () {
    if (!st.limbs || !st.ch || st.ch.readyState !== 'open') return;
    var a = new Float32Array(2 + 13 * 5), i = 2; a[0] = ++st.sent; a[1] = 0;
    st.limbs[mine()].forEach(function (p) { var r = L.read(p); a[i++] = r[0]; a[i++] = r[1]; a[i++] = r[2]; a[i++] = r[3]; a[i++] = r[4]; });
    try { st.ch.send(a.buffer); } catch (e) {}
  }, 33);
  function scanMovers() {
    if (!st.limbs || !st.role) return;
    var skip = new Set(st.limbs.L.concat(st.limbs.R)), host = st.role === 'host', l = L.movers(skip, !host);
    st.mTick = (st.mTick || 0) + 1;
    if (host) {
      var keys = l.map(function (o) { return o.k; }), sig = keys.join(',');
      if (st.p1 && st.mTick % 2 === 0) sendJ({ t: 'p1', v: st.p1 });
      if (sig !== st.mSig || st.mTick % 4 === 0) { var ch = sig !== st.mSig; st.mSig = sig; if (ch) st.movers = l.map(function (o) { return o.p; }); if (keys.length) sendJ({ t: 'msig', s: keys }); }
    } else {
      var hk = st.hostKeys || [], by = {}; l.forEach(function (o) { by[o.k] = o.p; });
      var m = hk.map(function (k) { return by[k] || 0; }), sg = m.join(',');
      if (sg !== st.mSig) { st.mSig = sg; st.movers = m; st.hostN = hk.length; try { L.S.veto.clear(); m.forEach(function (p) { if (p) L.S.veto.add(p); }); } catch (e) {} }
      st.mOK = m.some(Boolean);
    }
  }
  setInterval(scanMovers, 1000);
  setInterval(function () {
    if (st.role !== 'host' || !st.limbs || !st.ch || st.ch.readyState !== 'open' || !st.movers || !st.movers.length) return;
    var n = st.movers.length, a = new Float32Array(2 + n * 5), i = 2; a[0] = st.msent = (st.msent || 0) + 1; a[1] = 1;
    st.movers.forEach(function (p) { var r; try { r = L.read(p); } catch (e) { r = [0, 0, 0, 0, 0]; } a[i++] = r[0]; a[i++] = r[1]; a[i++] = r[2]; a[i++] = r[3]; a[i++] = r[4]; });
    try { st.ch.send(a.buffer); } catch (e) {}
  }, 33);
  function onMsg(ev) { if (typeof ev.data === 'string') { try { var j = JSON.parse(ev.data); if (j.t === 'map') startOnline(j.v); else if (j.t === 'p1') { if (st.role === 'guest') st.p1 = j.v; } else if (j.t === 'ping') sendJ({ t: 'pong', n: j.n }); else if (j.t === 'pong') { var rt = performance.now() - j.n; if (rt > 0 && rt < 3000) st.rtt = st.rtt ? st.rtt * 0.8 + rt * 0.2 : rt; } else if (j.t === 'msig') { st.hostKeys = j.s; scanMovers(); } else if (j.t === 'sig') { st.peerSig = j.s; if (st.theirSig && j.s !== st.theirSig && (st.sigTry = (st.sigTry || 0) + 1) <= 6) { resetLimbs(true); } } else if (j.t === 'restart') { if (st.role === 'guest') cmdLoad(j.v); } else if (j.t === 'greq') { if (st.role === 'host') { cmdLoad(st.map); sendJ({ t: 'restart', v: st.map }); } } } catch (e) {} return; } var a = new Float32Array(ev.data); if (a.length > 2 && a[1] === 1) { if (st.role === 'guest' && st.mOK && a.length === 2 + 5 * (st.hostN || 0) && !(a[0] <= (st.lastMSeq || 0) && a[0] > (st.lastMSeq || 0) - 1000)) { st.lastMSeq = a[0]; (st.msnaps = st.msnaps || []).push({ t: performance.now(), a: a }); if (st.msnaps.length > 12) st.msnaps.shift(); } return; } if (a.length !== 67) return; if (a[0] <= (st.lastSeq || 0) && a[0] > (st.lastSeq || 0) - 1000) return; st.lastSeq = a[0]; st.snaps.push({ t: performance.now(), a: a }); if (st.snaps.length > 12) st.snaps.shift(); }
  function lerpA(a, b, k) { var d = ((b - a + 540) % 360) - 180; return a + d * k; }
  function frameMovers() {
    var s = st.msnaps; if (st.role !== 'guest' || !st.mOK || !s || s.length < 1) return;
    var B = s[s.length - 1], A = s.length > 1 ? s[s.length - 2] : null, ds = A ? (B.a[0] - A.a[0]) * 0.0333 : 0, ok = A && ds > 0 && ds < 0.2;
    var dt = Math.min(0.25, (performance.now() - B.t) / 1000 + (st.rtt || 0) / 2000);
    for (var j = 0; j < st.movers.length; j++) {
      if (!st.movers[j]) continue; var o = 2 + j * 5, x = B.a[o], y = B.a[o + 1], d = B.a[o + 2], vx = 0, vy = 0, w = 0;
      if (ok) { vx = (B.a[o] - A.a[o]) / ds; vy = (B.a[o + 1] - A.a[o + 1]) / ds; w = (((B.a[o + 2] - A.a[o + 2] + 540) % 360) - 180) / ds; if (Math.abs(vx) + Math.abs(vy) > 40) { vx = vy = 0; } if (Math.abs(w) > 2000) w = 0; }
      try { L.driveMover(st.movers[j], x + vx * dt, y + vy * dt, d + w * dt, vx, vy); } catch (e) {}
    }
  }
  setInterval(function () { if (st.ch && st.ch.readyState === 'open') sendJ({ t: 'ping', n: performance.now() }); }, 1000);
  function frame() {
    requestAnimationFrame(frame); frameMovers();
    if (!st.limbs || st.snaps.length < 1) return;
    var T = performance.now() - 100, s = st.snaps, i = s.length - 1; while (i > 0 && s[i].t > T) i--;
    var A = s[i], B = s[Math.min(i + 1, s.length - 1)], k = B === A || B.t === A.t ? 1 : Math.max(0, Math.min(1, (T - A.t) / (B.t - A.t)));
    var P = st.limbs[theirs()];
    for (var j = 0; j < 13; j++) { var o = 2 + j * 5; try { L.drive(P[j], A.a[o] + (B.a[o] - A.a[o]) * k, A.a[o + 1] + (B.a[o + 1] - A.a[o + 1]) * k, lerpA(A.a[o + 2], B.a[o + 2], k), A.a[o + 3] + (B.a[o + 3] - A.a[o + 3]) * k, A.a[o + 4] + (B.a[o + 4] - A.a[o + 4]) * k); } catch (e) {} }
  }
  requestAnimationFrame(frame);

  // ---- same map + auto 2P start + one player per person ----
  function clickTitle() { var cv = document.querySelector('canvas'); if (!cv) return; var b = cv.getBoundingClientRect(), x = b.left + b.width * 0.75, y = b.top + b.height * 0.6, o = { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: 1, pointerId: 1, pointerType: 'mouse', isPrimary: true };
    function f(n, C) { try { cv.dispatchEvent(new C(n, o)); } catch (e) {} }
    f('pointermove', PointerEvent); f('mousemove', MouseEvent); f('pointerdown', PointerEvent); f('mousedown', MouseEvent); o.buttons = 0; f('pointerup', PointerEvent); f('mouseup', MouseEvent); f('click', MouseEvent); }
  function sendJ(o) { try { if (st.ch && st.ch.readyState === 'open') st.ch.send(JSON.stringify(o)); } catch (e) {} }
  function cmdLoad(v) { var M = window.__rhOnlineMap; st.cmdUntil = Date.now() + 6000; st.map = v; if (M) M.load(v); }
  // the HOST decides when a new round starts; a guest-side round change asks the host, so both always reload the same arena together
  function onLoad() { var nw = Date.now(); if (nw - (st.lastOnLoad || 0) < 400) return; st.lastOnLoad = nw; if (!st.role || !st.ch || st.ch.readyState !== 'open' || Date.now() < (st.cmdUntil || 0) || !st.map) return; if (st.role === 'host') sendJ({ t: 'restart', v: st.map }); else sendJ({ t: 'greq' }); }
  function hostPick() {
    var M = window.__rhOnlineMap; if (!M) { say('Online: map list not ready'); return; }
    var v = M.cur(), l = M.list(); if (!(l.indexOf(v) >= 0)) v = l[Math.floor(Math.random() * l.length)];
    try { st.ch.send(JSON.stringify({ t: 'map', v: v })); } catch (e) {} startOnline(v);
  }
  function startOnline(v) {
    var M = window.__rhOnlineMap; st.limbs = null; st.t0 = Date.now(); st.map = v; st.cmdUntil = Date.now() + 7000; say('Online: loading the same 2 Players map...');
    clickTitle(); setTimeout(clickTitle, 900); setTimeout(function () { if (!M || !M.load(v)) say('Online: you do not have map #' + v + ' - install the same maps on both sides'); resetLimbs(); }, 1800);
  }
  // each person controls ONLY their own player: host blocks the arrow keys (P2), guest uses WASD (re-sent as arrows) and the real arrow keys also work
  var MAP = { KeyW: ['ArrowUp', 'ArrowUp', 38, 0], KeyA: ['ArrowLeft', 'ArrowLeft', 37, 0], KeyS: ['ArrowDown', 'ArrowDown', 40, 0], KeyD: ['ArrowRight', 'ArrowRight', 39, 0], ShiftLeft: ['Shift', 'ShiftRight', 16, 2] },
      P2K = { ArrowUp: 1, ArrowLeft: 1, ArrowDown: 1, ArrowRight: 1, ShiftRight: 1 };
  var held = {};
  window.addEventListener('blur', function () { Object.keys(held).forEach(function (c) { var m = held[c], ev = new KeyboardEvent('keyup', { key: m[0], code: m[1], keyCode: m[2], which: m[2], location: m[3], bubbles: true }); ev.__rhsyn = 1; document.dispatchEvent(ev); }); held = {}; });
  function keyf(e) {
    if (st.locked && e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); return; } var tg = e.target && e.target.tagName; if (!st.role || e.__rhsyn || !e.isTrusted || tg === 'INPUT' || tg === 'TEXTAREA' || tg === 'SELECT') return;
    if (st.role === 'host' && P2K[e.code]) { e.stopImmediatePropagation(); e.preventDefault(); return; }
    if (st.role === 'guest' && MAP[e.code]) {
      e.stopImmediatePropagation(); e.preventDefault(); var m = MAP[e.code], ev = new KeyboardEvent(e.type, { key: m[0], code: m[1], keyCode: m[2], which: m[2], location: m[3], repeat: e.repeat, bubbles: true, cancelable: true }); ev.__rhsyn = 1; document.dispatchEvent(ev); if (e.type === 'keydown') held[e.code] = m; else delete held[e.code];
    }
  }
  window.addEventListener('keydown', keyf, true); window.addEventListener('keyup', keyf, true);
  // ---- lock: while connected you cannot leave the online 2P match ----
  function lock(on) { var h = document.documentElement; if (!document.getElementById('rh-olock-css')) { var c = document.createElement('style'); c.id = 'rh-olock-css'; c.textContent = 'html.rh-olock #mp-btn,html.rh-olock #mp-panel,html.rh-olock #ls,html.rh-olock #ls-online,html.rh-olock #rn-box{display:none!important}'; document.head.appendChild(c); } h.classList.toggle('rh-olock', !!on); st.locked = !!on; }
  // watchdog: if the game is not in a 2 Players arena (title screen, solo level, menu) for 3 s while connected, go back to the online map
  setInterval(function () {
    var M = window.__rhOnlineMap; if (!st.locked || !st.ch || st.ch.readyState !== 'open' || !st.map || !M || !M.inPvp) return;
    var n = Date.now(); if (M.inPvp()) { st.notPvp = 0; return; } if (!st.notPvp) st.notPvp = n;
    if (n - st.notPvp > 3000 && n > (st.cmdUntil || 0) && n - (st.lastRecover || 0) > 6000) { st.lastRecover = n; startOnline(st.map); }
  }, 1000);
  // ---- WebRTC ----
  var CFG = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
  function waitIce(pc) { return new Promise(function (res) { if (pc.iceGatheringState === 'complete') return res(); var t = setTimeout(res, 5000); pc.addEventListener('icegatheringstatechange', function () { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } }); }); }
  function wire(ch) { st.ch = ch; ch.binaryType = 'arraybuffer'; ch.onmessage = onMsg; ch.onopen = function () { lock(true); var bx = document.getElementById('rn-box'); if (bx) bx.style.display = 'none'; say('Online: connected'); if (st.role === 'host') setTimeout(hostPick, 300); }; ch.onclose = function () { lock(false); say('Online: disconnected'); st.ch = null; }; }
  function mkPc() { var pc = new RTCPeerConnection(CFG); st.pc = pc; pc.onconnectionstatechange = function () { if (/failed|closed/.test(pc.connectionState)) say('Online: connection ' + pc.connectionState); }; return pc; }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function code() { var c = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', s = '', a = new Uint8Array(5); crypto.getRandomValues(a); for (var i = 0; i < 5; i++) s += c[a[i] % c.length]; return s; }
  var sig = {
    put: function (c, o) { return SIG ? SIG.put(c, o) : window.RHOnline.docSet('rooms/' + c, o); },
    get: function (c) { return SIG ? SIG.get(c) : window.RHOnline.docGet('rooms/' + c); }
  };
  var api = window.RHNet = {
    st: st, setSignal: function (s) { SIG = s; },
    host: function (onCode) {
      st.role = 'host'; st.limbs = null; st.t0 = Date.now(); var pc = mkPc(), c = code(); wire(pc.createDataChannel('s', { ordered: false, maxRetransmits: 0 }));
      return pc.createOffer().then(function (o) { return pc.setLocalDescription(o); }).then(function () { return waitIce(pc); })
        .then(function () { return sig.put(c, { offer: JSON.stringify(pc.localDescription), answer: '', ts: Date.now() }); })
        .then(function () { say('Room code: ' + c + ' (waiting for a friend)'); if (onCode) onCode(c); return (function poll(n) { if (n > 300) throw new Error('Timed out waiting for a guest'); return sleep(1000).then(function () { return sig.get(c); }).then(function (d) { if (d && d.answer) return d.answer; return poll(n + 1); }); })(0); })
        .then(function (ans) { return pc.setRemoteDescription(JSON.parse(ans)); }).then(function () { return c; });
    },
    join: function (c) {
      c = String(c || '').trim().toUpperCase(); st.role = 'guest'; st.limbs = null; st.t0 = Date.now(); var pc = mkPc(); pc.ondatachannel = function (e) { wire(e.channel); };
      return sig.get(c).then(function (d) { if (!d || !d.offer) throw new Error('No such room'); return pc.setRemoteDescription(JSON.parse(d.offer)); })
        .then(function () { return pc.createAnswer(); }).then(function (a) { return pc.setLocalDescription(a); }).then(function () { return waitIce(pc); })
        .then(function () { return sig.put(c, { answer: JSON.stringify(pc.localDescription) }); }).then(function () { say('Joining room ' + c + '...'); });
    },
    leave: function () { lock(false); try { st.ch && st.ch.close(); st.pc && st.pc.close(); } catch (e) {} st.role = ''; st.ch = null; st.pc = null; say(''); }
  };
  // ---- UI: "Play online" button in the level select ----
  function ui() {
    var head = document.getElementById('ls-head'), x = document.getElementById('ls-x'); if (!head || !x || document.getElementById('ls-online')) return;
    var b = document.createElement('button'); b.id = 'ls-online'; b.type = 'button'; b.textContent = 'Play online'; b.style.cssText = 'height:38px;padding:0 14px;margin-right:8px;border:1px solid #3a3a41;border-radius:12px;background:#ffbb4a;color:#111;font:400 12px Boncegro,"Arial Black",sans-serif;text-transform:uppercase;cursor:pointer';
    head.insertBefore(b, x);
    var box = document.createElement('div'); box.id = 'rn-box'; box.style.cssText = 'position:fixed;inset:0;z-index:100000;display:none;place-items:center;background:rgba(0,0,0,.6)';
    box.innerHTML = '<div style="background:#1f1f23;color:#fff;border:1px solid #3a3a41;border-radius:16px;padding:20px;width:min(380px,92vw);font:14px sans-serif"><h3 style="margin:0 0 10px;font:400 20px Boncegro,Arial Black,sans-serif;text-transform:uppercase">Play online (2 players)</h3><div id="rn-msg" style="min-height:20px;margin-bottom:10px;color:#ffbb4a">Host = BLUE, guest = RED. Both of you use W A S D. After connecting the 2 Players map starts by itself (the host map).</div><button id="rn-host" style="padding:9px 14px;margin-right:6px">Host a room</button><input id="rn-code" maxlength="5" placeholder="CODE" style="width:80px;padding:9px;text-transform:uppercase"> <button id="rn-join" style="padding:9px 14px">Join</button><div style="margin-top:12px;text-align:right"><button id="rn-close" style="padding:7px 12px">Close</button></div></div>';
    document.body.appendChild(box); var m = box.querySelector('#rn-msg');
    var err = function (e) { m.textContent = 'Error: ' + (e && e.message || e); };
    b.onclick = function () { box.style.display = 'grid'; };
    box.querySelector('#rn-close').onclick = function () { box.style.display = 'none'; };
    box.querySelector('#rn-host').onclick = function () { m.textContent = 'Creating room...'; api.host(function (c) { m.textContent = 'Room code: ' + c + ' - tell your friend'; }).then(function () { m.textContent = 'Connected! The map loads by itself.'; }).catch(err); };
    box.querySelector('#rn-join').onclick = function () { m.textContent = 'Joining...'; api.join(box.querySelector('#rn-code').value).then(function () { m.textContent = 'Connected! The map loads by itself.'; }).catch(err); };
  }
  setInterval(ui, 1000);
})();
