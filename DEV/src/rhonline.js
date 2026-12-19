/* ===== RHOnline: Firebase over REST (no SDK). Anonymous browsing, email+password accounts with EMAIL VERIFICATION, usernames and profiles.
   ONE source file: build.py copies it into index.html (game) and DEV/src/layers/80_publish.html (editor). Rules: DEV/firebase.rules ===== */
window.RHOnline = (function () {
  var K = 'AIzaSyDCk3iSCz6zsr5S0iZC-5aNKPvT7mAorcs', P = 'ragdollhit-247f1', DB = 'https://firestore.googleapis.com/v1/projects/' + P + '/databases/(default)/documents';
  var tok = null, uid = null, exp = 0, mail = '', cache = {}, pfpWait = {}, roleWait = {}, banWait = {};
  try { mail = (JSON.parse(localStorage.getItem('rh_fb') || 'null') || {}).e || ''; } catch (e) {}
  function rid() { var c = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', s = '', a = new Uint8Array(20); (window.crypto || window.msCrypto).getRandomValues(a); for (var i = 0; i < 20; i++) s += c[a[i] % c.length]; return s; }
  function J(u, o) { return fetch(u, o).then(function (r) { return r.text().then(function (t) { var j = {}; try { j = t ? JSON.parse(t) : {}; } catch (e) {} if (!r.ok) { var e = new Error((j.error && j.error.message) || ('HTTP ' + r.status)); e.status = r.status; throw e; } return j; }); }); }
  function keep(t, r, u, ex, em) { tok = t; uid = u; mail = em || ''; exp = Date.now() + (Math.max(120, +ex || 3600) - 60) * 1000; try { localStorage.setItem('rh_fb', JSON.stringify({ r: r, u: u, e: mail })); } catch (e) {} }
  function auth() {
    if (tok && Date.now() < exp) return Promise.resolve();
    var s = null; try { s = JSON.parse(localStorage.getItem('rh_fb') || 'null'); } catch (e) {}
    function anon() { mail = ''; return J('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + K, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"returnSecureToken":true}' }).then(function (j) { keep(j.idToken, j.refreshToken, j.localId, j.expiresIn); }); }
    if (s && s.r) return J('https://securetoken.googleapis.com/v1/token?key=' + K, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(s.r) }).then(function (j) { keep(j.id_token, j.refresh_token, j.user_id, j.expires_in, s.e); }).catch(anon);
    return anon();
  }
  function H() { var h = { 'Content-Type': 'application/json' }; if (tok && Date.now() < exp) h.Authorization = 'Bearer ' + tok; return h; }
  // browsing approved levels needs no sign-in (see firebase.rules), so if Firebase refuses anonymous sign-in (ADMIN_ONLY_OPERATION) just read without a token
  function soft() { return auth().catch(function () { tok = null; }); }
  function enc(v) { return typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: String(Math.round(v)) } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : { nullValue: null }; }
  function dec(f) { if ('stringValue' in f) return f.stringValue; if ('integerValue' in f) return +f.integerValue; if ('doubleValue' in f) return f.doubleValue; if ('booleanValue' in f) return f.booleanValue; if ('arrayValue' in f) return (f.arrayValue.values || []).map(dec); if ('timestampValue' in f) return Date.parse(f.timestampValue) || 0; return null; }
  function doc(d) { var o = { id: d.name.split('/').pop() }; for (var k in (d.fields || {})) o[k] = dec(d.fields[k]); return o; }
  var NICE = { EMAIL_EXISTS: 'That email already has an account. Use Sign in.', INVALID_LOGIN_CREDENTIALS: 'Wrong email or password.', INVALID_PASSWORD: 'Wrong email or password.', EMAIL_NOT_FOUND: 'No account with that email.', WEAK_PASSWORD: 'Password must be at least 6 characters.', INVALID_EMAIL: 'That email address is not valid.', MISSING_PASSWORD: 'Enter a password.', ADMIN_ONLY_OPERATION: 'Anonymous sign-in is switched off in Firebase. Enable it: Authentication > Sign-in method > Anonymous > Enable.', OPERATION_NOT_ALLOWED: 'Email accounts are switched off in Firebase (Authentication > Sign-in method > Email/Password).', TOO_MANY_ATTEMPTS_TRY_LATER: 'Too many tries. Wait a bit and try again.', 'Missing or insufficient permissions.': 'Not allowed. You need a verified email and a username to publish (and the new Firebase rules must be published).' };
  function nice(e) { var raw = String(e && e.message || e), m = raw.split(' : ')[0]; return NICE[m] ? (/^(OPERATION_NOT_ALLOWED|ADMIN_ONLY_OPERATION)$/.test(m) ? NICE[m] + ' [Firebase said: ' + raw + ']' : NICE[m]) : m; }
  function post(path, body) { return J('https://identitytoolkit.googleapis.com/v1/accounts:' + path + '?key=' + K, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
  var SEL = ['name', 'author', 'desc', 'tags', 'difficulty', 'mode', 'thumb', 'uid', 'created', 'status', 'downloads', 'reports', 'rsum', 'rcount', 'remixOf', 'remixName', 'remixBy'];
  function query(filters) {
    var fl = filters.map(function (f) { return { fieldFilter: { field: { fieldPath: f[0] }, op: 'EQUAL', value: { stringValue: f[1] } } }; });
    var where = fl.length === 1 ? fl[0] : { compositeFilter: { op: 'AND', filters: fl } };
    return J(DB + ':runQuery', { method: 'POST', headers: H(), body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'levels' }], select: { fields: SEL.map(function (p) { return { fieldPath: p }; }) }, where: where, limit: 200 } }) })
      .then(function (a) { return a.filter(function (x) { return x.document; }).map(function (x) { return doc(x.document); }); });
  }
  var NAME_RE = /^[A-Za-z0-9_]{3,20}$/;
  function profileOf(u) {
    if (cache[u]) return Promise.resolve(cache[u]);
    return auth().then(function () { return J(DB + '/users/' + u, { headers: H() }); }).then(function (d) { var p = doc(d); if (p.num === 1) p.role = 'owner'; cache[u] = p; return p; });
  }
  function claim(name) {
    var low = name.toLowerCase();
    return J(DB + '/usernames?documentId=' + low, { method: 'POST', headers: H(), body: JSON.stringify({ fields: { uid: enc(uid) } }) }).catch(function (e) {
      if (e.status !== 409) throw e;
      return J(DB + '/usernames/' + low, { headers: H() }).then(function (d) { if (doc(d).uid !== uid) throw new Error('That username is taken.'); });
    });
  }
  function reportDoc(target, sub, counter) {
    return auth().then(function () {
      if (!mail) throw new Error('Sign in with a verified account to report.');
      var base = 'projects/' + P + '/databases/(default)/documents';
      var body = { writes: [
        { update: { name: base + target + sub + uid, fields: { created: { integerValue: String(Date.now()) } } }, currentDocument: { exists: false } },
        { transform: { document: base + target, fieldTransforms: [{ fieldPath: counter, increment: { integerValue: '1' } }] } } ] };
      return J(DB + ':commit', { method: 'POST', headers: H(), body: JSON.stringify(body) });
    }).catch(function (e) {
      if (e.status === 409 || /ALREADY_EXISTS|already exists/i.test(String(e.message))) throw new Error('You already reported this.');
      if (e.status === 403 || /permission/i.test(String(e.message))) throw new Error('Reporting needs a verified account (and the newest Firebase rules).');
      throw e;
    });
  }
  var api = {
    docGet: function (path) { return auth().then(function () { return J(DB + '/' + path, { headers: H() }); }).then(doc); },
    docSet: function (path, o) { return auth().then(function () { var f = {}, m = []; for (var k in o) { f[k] = enc(o[k]); m.push('updateMask.fieldPaths=' + k); } return J(DB + '/' + path + '?' + m.join('&'), { method: 'PATCH', headers: H(), body: JSON.stringify({ fields: f }) }); }); },
    email: function () { return mail; },
    nice: nice,
    NAME_RE: NAME_RE,
    uid: function () { return uid; },
    hue: function (s) { var h = 0; s = String(s || '?'); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; },
    // upgrade the anonymous user in place, so earlier uploads stay theirs
    signUp: function (em, pw) { return auth().then(function () { return post('signUp', { idToken: tok, email: em, password: pw, returnSecureToken: true }); }).then(function (j) { keep(j.idToken, j.refreshToken, j.localId || uid, j.expiresIn, em); cache = {}; pfpWait = {}; roleWait = {}; banWait = {}; }); },
    signIn: function (em, pw) { return post('signInWithPassword', { email: em, password: pw, returnSecureToken: true }).then(function (j) { keep(j.idToken, j.refreshToken, j.localId, j.expiresIn, em); cache = {}; pfpWait = {}; roleWait = {}; banWait = {}; }); },
    signOut: function () { tok = null; uid = null; mail = ''; cache = {}; pfpWait = {}; roleWait = {}; banWait = {}; try { localStorage.removeItem('rh_fb'); } catch (e) {} },
    reset: function (em) { return post('sendOobCode', { requestType: 'PASSWORD_RESET', email: em }); },
    sendVerify: function () { return auth().then(function () { return post('sendOobCode', { requestType: 'VERIFY_EMAIL', idToken: tok }); }); },
    nameFree: function (name) { return auth().then(function () { return J(DB + '/usernames/' + name.toLowerCase(), { headers: H() }); }).then(function () { return false; }, function (e) { if (e.status === 404) return true; throw e; }); },
    setUsername: function (name, bio) {
      if (!NAME_RE.test(name)) return Promise.reject(new Error('Username: 3-20 letters, numbers or _ (no spaces).'));
      var base = 'projects/' + P + '/databases/(default)/documents', f = { username: enc(name), bio: enc(bio || ''), created: enc(Date.now()) };
      // One commit: (counter + 1 -> short ID number) + the profile + meta/signup.lastSignup = server time (site-wide limit: one new profile per 10 seconds, enforced by the rules).
      // No counter document yet = profile without a number (the owner can number everyone later).
      function make(tries) {
        return J(DB + '/meta/counter', { headers: H() }).then(function (c) { return { n: doc(c).n | 0, t: c.updateTime }; }, function () { return null; }).then(function (c) {
          var g = {}, w = []; for (var k in f) g[k] = f[k];
          if (c) { g.num = enc(c.n + 1); w.push({ update: { name: base + '/meta/counter', fields: { n: enc(c.n + 1) } }, currentDocument: { updateTime: c.t } }); }
          w.push({ update: { name: base + '/users/' + uid, fields: g }, currentDocument: { exists: false } });
          w.push({ transform: { document: base + '/meta/signup', fieldTransforms: [{ fieldPath: 'lastSignup', setToServerValue: 'REQUEST_TIME' }] } });
          return J(DB + ':commit', { method: 'POST', headers: H(), body: JSON.stringify({ writes: w }) })
            .then(function () { return J(DB + '/users/' + uid, { headers: H() }); }, function (e) {
              if (tries > 0 && (e.status === 409 || e.status === 400 || /ABORTED|FAILED_PRECONDITION/i.test(String(e.message)))) return make(tries - 1);
              if (e.status === 403) throw new Error('Could not create the profile. New accounts are limited to one every 10 seconds for the whole game: wait a moment and press the button again (or the newest Firebase rules are not published).');
              throw e;
            });
        });
      }
      return auth().then(function () { return claim(name); }).then(function () { return make(4); }).then(function (d) { var p = doc(d); cache[uid] = p; try { localStorage.setItem('rh_last_signup', String(Date.now())); } catch (e) {} return p; });
    },
    // change your username (any time, but once every 7 days). The old name is freed, the new one claimed, all in one commit (rules check it).
    // Older levels / comments keep the name they were posted with; new ones use the new name.
    changeUsername: function (name) {
      if (!NAME_RE.test(name)) return Promise.reject(new Error('Username: 3-20 letters, numbers or _ (no spaces).'));
      var base = 'projects/' + P + '/databases/(default)/documents';
      return auth().then(function () { delete cache[uid]; return profileOf(uid); }).then(function (p) {
        var ol = String(p.username || '').toLowerCase(), nl = name.toLowerCase();
        if (name === p.username) throw new Error('That is already your username.');
        var left = (p.lastName || 0) + 7 * 864e5 - Date.now();
        if (left > 0) throw new Error('You can change your username once every 7 days. Try again in ' + Math.ceil(left / 864e5) + ' day(s).');
        return (nl === ol ? Promise.resolve(true) : api.nameFree(name)).then(function (free) {
          if (!free) throw new Error('That username is taken.');
          var w = [];
          if (nl !== ol) w.push({ update: { name: base + '/usernames/' + nl, fields: { uid: enc(uid) } }, currentDocument: { exists: false } });
          w.push({ update: { name: base + '/users/' + uid, fields: { username: enc(name) } }, updateMask: { fieldPaths: ['username'] }, currentDocument: { exists: true } });
          w.push({ transform: { document: base + '/users/' + uid, fieldTransforms: [{ fieldPath: 'lastName', setToServerValue: 'REQUEST_TIME' }] } });
          if (nl !== ol) w.push({ delete: base + '/usernames/' + ol });
          return J(DB + ':commit', { method: 'POST', headers: H(), body: JSON.stringify({ writes: w }) });
        });
      }).then(function () { delete cache[uid]; return profileOf(uid); }, function (e) { if (e.status === 403) throw new Error('Could not change the username (once every 7 days, verified account, newest Firebase rules).'); throw e; });
    },
    // sign up with a username in one go: check the name, make the account, claim the name, send the verification email
    register: function (name, em, pw) {
      if (!NAME_RE.test(name)) return Promise.reject(new Error('Username: 3-20 letters, numbers or _ (no spaces).'));
      var last = 0; try { last = +localStorage.getItem('rh_last_signup') || 0; } catch (e) {}
      if (Date.now() - last < 600000) return Promise.reject(new Error('Only one new account per device every 10 minutes. Try again in ' + Math.ceil((600000 - (Date.now() - last)) / 60000) + ' min.'));
      return api.nameFree(name).then(function (free) { if (!free) throw new Error('That username is taken.'); return api.signUp(em, pw); })
        .then(function () { return api.setUsername(name, ''); }).then(function () { return api.sendVerify().catch(function (e) { throw new Error('Account created, but Firebase could not send the verification email: ' + nice(e) + ' Close this and use "Resend" once that is fixed.'); }); });
    },
    saveBio: function (bio) {
      bio = String(bio || '').slice(0, 200);
      var base = 'projects/' + P + '/databases/(default)/documents', last = 0; try { last = +localStorage.getItem('rh_last_bio') || 0; } catch (e) {}
      if (Date.now() - last < 300000) return Promise.reject(new Error('You can change your bio once every 5 minutes. Try again in ' + Math.ceil((300000 - (Date.now() - last)) / 60000) + ' min.'));
      return auth().then(function () { return J(DB + ':commit', { method: 'POST', headers: H(), body: JSON.stringify({ writes: [
        { update: { name: base + '/users/' + uid, fields: { bio: enc(bio) } }, updateMask: { fieldPaths: ['bio'] }, currentDocument: { exists: true },
          updateTransforms: [{ fieldPath: 'lastBio', setToServerValue: 'REQUEST_TIME' }] } ] }) }); })
        .then(function () { try { localStorage.setItem('rh_last_bio', String(Date.now())); } catch (e) {} if (cache[uid]) cache[uid].bio = bio; }, function (e) { if (e.status === 403) throw new Error('You can change your bio once every 5 minutes (or the newest Firebase rules are not published).'); throw e; });
    },
    // who am I: { uid, email, verified, profile, anon }. Forces a fresh token when the email just became verified (the rules read it from the token).
    me: function (force) {
      if (force) { exp = 0; delete cache[uid]; delete roleWait[uid]; }
      return auth().then(function () {
        if (!mail) return { uid: uid, email: '', verified: false, profile: null, anon: true, role: '', banned: false };
        return post('lookup', { idToken: tok }).then(function (j) {
          var u = (j.users || [])[0] || {}; var v = !!u.emailVerified;
          var go = function () { return profileOf(uid).catch(function () { return null; }).then(function (p) { return api.isBanned(uid).then(function (bn) { return { uid: uid, email: u.email || mail, verified: v, profile: p, anon: false, role: (p && (p.role === 'owner' || p.role === 'mod')) ? p.role : '', banned: bn, banReason: '' }; }).then(function (r) { return r.banned ? api.banInfo(uid).then(function (i) { r.banReason = (i && i.reason) || ''; return r; }) : r; }); }); };
          if (v && force) { exp = 0; return auth().then(go); }
          return go();
        });
      });
    },
    profile: profileOf,

    // ---- roles + moderation. users/{uid}.role = 'owner' | 'mod'. The FIRST owner is set by hand in the Firebase console (see FIREBASE_SETUP.txt);
    // owners can then appoint moderators from a profile page. Bans are banned/{uid} documents. Everything is enforced by firebase.rules, this is only the UI side. ----
    isStaff: function (r) { return r === 'owner' || r === 'mod'; },
    roleOf: function (u) {
      if (!u) return Promise.resolve('');
      if (roleWait[u]) return roleWait[u];
      return roleWait[u] = profileOf(u).then(function (p) { var r = p && p.role; return r === 'owner' || r === 'mod' ? r : ''; }, function () { delete roleWait[u]; return ''; });
    },
    badge: function (role) {
      if (role !== 'owner' && role !== 'mod') return null;
      var b = document.createElement('span'); b.className = 'rh-badge ' + role; b.textContent = role === 'owner' ? '\u2605 OWNER' : 'MOD';
      b.title = role === 'owner' ? 'Owner of Ragdoll Hit online' : 'Moderator'; return b;
    },
    // adds the role badge (if that user has one) to host, before the optional node `before`
    tagUser: function (host, u, before) { if (!u) return; api.roleOf(u).then(function (r) { var b = api.badge(r); if (b) host.insertBefore(b, before || null); }); },
    copy: function (t) {
      var p = (navigator.clipboard && navigator.clipboard.writeText) ? navigator.clipboard.writeText(t) : Promise.reject();
      return p.catch(function () { var a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0;top:0'; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); } catch (e) {} a.remove(); });
    },
    // the ban document { reason, created, by } or null
    banInfo: function (u) { return auth().then(function () { return J(DB + '/banned/' + u, { headers: H() }); }).then(doc, function () { return null; }); },
    isBanned: function (u, fresh) {
      if (!u) return Promise.resolve(false);
      if (fresh) delete banWait[u];
      if (banWait[u]) return banWait[u];
      return banWait[u] = auth().then(function () { return J(DB + '/banned/' + u, { headers: H() }); }).then(function () { return true; }, function (e) { if (e && e.status !== 404) delete banWait[u]; return false; });
    },
    // staff only: every account, oldest first (the first one is the first account ever made)
    listUsers: function () {
      return auth().then(function () { return J(DB + ':runQuery', { method: 'POST', headers: H(), body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'users' }], select: { fields: ['username', 'role', 'created', 'num'].map(function (p) { return { fieldPath: p }; }) }, orderBy: [{ field: { fieldPath: 'created' }, direction: 'ASCENDING' }], limit: 500 } }) }); })
        .then(function (a) { return a.filter(function (x) { return x.document; }).map(function (x) { return doc(x.document); }); });
    },
    // staff: blank someone's picture or bio
    modClear: function (u, field) {
      if (field !== 'pfp' && field !== 'bio') return Promise.reject(new Error('Bad field'));
      var f = {}; f[field] = enc('');
      return auth().then(function () { return J(DB + '/users/' + u + '?updateMask.fieldPaths=' + field, { method: 'PATCH', headers: H(), body: JSON.stringify({ fields: f }) }); })
        .then(function () { if (cache[u]) cache[u][field] = ''; delete pfpWait[u]; });
    },
    // staff: ban / unban. A banned account can still sign in but cannot publish, comment, rate or post times (rules).
    ban: function (u, reason) {
      return auth().then(function () { var f = { created: enc(Date.now()), by: enc(uid) }; if (reason) f.reason = enc(String(reason).slice(0, 200)); return J(DB + '/banned/' + u, { method: 'PATCH', headers: H(), body: JSON.stringify({ fields: f }) }); })
        .then(function () { banWait[u] = Promise.resolve(true); });
    },
    unban: function (u) { return auth().then(function () { return J(DB + '/banned/' + u, { method: 'DELETE', headers: H() }); }).then(function () { banWait[u] = Promise.resolve(false); }); },
    // owner: make / remove a moderator (role '' removes it)
    setRole: function (u, role) {
      role = role === 'mod' ? 'mod' : '';
      return auth().then(function () { return J(DB + '/users/' + u + '?updateMask.fieldPaths=role', { method: 'PATCH', headers: H(), body: JSON.stringify({ fields: { role: enc(role) } }) }); })
        .then(function () { if (cache[u]) cache[u].role = role; delete roleWait[u]; });
    },
    // owner: delete an account. Order matters: ban first (so it cannot come back or act), then its levels, its username (frees the name), its profile.
    // The Firebase LOGIN (email + password) cannot be deleted from a web page: remove it in Console > Authentication > Users (search by the ID).
    deleteAccount: function (u, name) {
      return api.ban(u, 'account deleted').then(function () { return query([['uid', u]]); }).then(function (lv) {
        return lv.reduce(function (p, l) { return p.then(function () { return J(DB + '/levels/' + l.id, { method: 'DELETE', headers: H() }); }); }, Promise.resolve());
      }).then(function () { return J(DB + '/usernames/' + String(name || '').toLowerCase(), { method: 'DELETE', headers: H() }).catch(function (e) { if (e.status !== 404) throw e; }); })
        .then(function () { return J(DB + '/users/' + u, { method: 'DELETE', headers: H() }); })
        .then(function () { delete cache[u]; delete pfpWait[u]; delete roleWait[u]; });
    },
    // find a player by their account number
    profileByNum: function (n) {
      return auth().then(function () { return J(DB + ':runQuery', { method: 'POST', headers: H(), body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'users' }], where: { fieldFilter: { field: { fieldPath: 'num' }, op: 'EQUAL', value: { integerValue: String(n | 0) } } }, limit: 1 } }) }); })
        .then(function (a) { var x = a.filter(function (r) { return r.document; })[0]; if (!x) throw new Error('none'); var p = doc(x.document); cache[p.id] = p; return p; });
    },
    // owner, one-time: give every account without a number the next one, oldest first. Also creates meta/counter if missing. cb(done, total) reports progress.
    numberAll: function (cb) {
      var base = 'projects/' + P + '/databases/(default)/documents';
      function counter() { return J(DB + '/meta/counter', { headers: H() }).catch(function (e) { if (e.status !== 404) throw e; return J(DB + '/meta/counter', { method: 'PATCH', headers: H(), body: JSON.stringify({ fields: { n: enc(0) } }) }); }); }
      return auth().then(counter).then(function () { return api.listUsers(); }).then(function (all) {
        var todo = all.filter(function (u) { return !(u.num > 0); }), done = 0;
        return todo.reduce(function (p, u) { return p.then(function () {
          return counter().then(function (c) { var cur = doc(c).n | 0;
            return J(DB + ':commit', { method: 'POST', headers: H(), body: JSON.stringify({ writes: [
              { update: { name: base + '/meta/counter', fields: { n: enc(cur + 1) } }, currentDocument: { updateTime: c.updateTime } },
              { update: { name: base + '/users/' + u.id, fields: { num: enc(cur + 1) } }, updateMask: { fieldPaths: ['num'] }, currentDocument: { exists: true } } ] }) }); })
            .then(function () { done++; delete cache[u.id]; if (cb) cb(done, todo.length); });
        }); }, Promise.resolve()).then(function () { return todo.length; });
      });
    },
    // ---- follow a creator: follows/{myUid}_{theirUid} = { from, to, created } ----
    follow: function (t) {
      return auth().then(function () { return J(DB + '/follows?documentId=' + uid + '_' + t, { method: 'POST', headers: H(), body: JSON.stringify({ fields: { from: enc(uid), to: enc(t), created: enc(Date.now()) } }) }); })
        .then(function () { api.notify(t, { type: 'follow', nid: 'f_' + uid }); }, function (e) { if (e.status === 409) return; if (e.status === 403) throw new Error('Following needs a verified account (and the newest Firebase rules).'); throw e; });
    },
    unfollow: function (t) { return auth().then(function () { return J(DB + '/follows/' + uid + '_' + t, { method: 'DELETE', headers: H() }); }); },
    isFollowing: function (t) { return auth().then(function () { return J(DB + '/follows/' + uid + '_' + t, { headers: H() }); }).then(function () { return true; }, function () { return false; }); },
    followerCount: function (t) {
      return auth().then(function () { return J(DB + ':runAggregationQuery', { method: 'POST', headers: H(), body: JSON.stringify({ structuredAggregationQuery: { structuredQuery: { from: [{ collectionId: 'follows' }], where: { fieldFilter: { field: { fieldPath: 'to' }, op: 'EQUAL', value: { stringValue: t } } } }, aggregations: [{ alias: 'n', count: {} }] } }) }); })
        .then(function (a) { var r = a && a[0] && a[0].result && a[0].result.aggregateFields && a[0].result.aggregateFields.n; return r ? (+r.integerValue || 0) : 0; }, function () { return 0; });
    },
    followingIds: function () {
      return auth().then(function () { return J(DB + ':runQuery', { method: 'POST', headers: H(), body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'follows' }], where: { fieldFilter: { field: { fieldPath: 'from' }, op: 'EQUAL', value: { stringValue: uid } } }, limit: 100 } }) }); })
        .then(function (a) { return a.filter(function (x) { return x.document; }).map(function (x) { return doc(x.document).to; }); });
    },
    // newest levels from the creators you follow
    followingLevels: function () {
      return api.followingIds().then(function (ids) {
        var ch = []; for (var i = 0; i < ids.length; i += 30) ch.push(ids.slice(i, i + 30));
        return Promise.all(ch.map(function (c) {
          var where = { compositeFilter: { op: 'AND', filters: [
            { fieldFilter: { field: { fieldPath: 'uid' }, op: 'IN', value: { arrayValue: { values: c.map(function (x) { return { stringValue: x }; }) } } } },
            { fieldFilter: { field: { fieldPath: 'status' }, op: 'EQUAL', value: { stringValue: 'approved' } } } ] } };
          return J(DB + ':runQuery', { method: 'POST', headers: H(), body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'levels' }], select: { fields: SEL.map(function (p) { return { fieldPath: p }; }) }, where: where, limit: 100 } }) })
            .then(function (a) { return a.filter(function (x) { return x.document; }).map(function (x) { return doc(x.document); }); });
        })).then(function (r) { return [].concat.apply([], r).sort(function (x, y) { return (y.created | 0) - (x.created | 0); }); });
      });
    },
    // ---- notifications: notifications/{toUid}/items/{nid}. Written by the person who did the thing, the rules check the thing really happened ----
    notify: function (to, o) {
      if (!to || to === uid || !mail) return Promise.resolve();
      return profileOf(uid).then(function (p) {
        var f = { type: enc(o.type), from: enc(uid), name: enc(p.username), created: enc(Date.now()) };
        if (o.level) f.level = enc(o.level); if (o.cid) f.cid = enc(o.cid); if (o.lname) f.lname = enc(String(o.lname).slice(0, 60)); if (o.text) f.text = enc(String(o.text).slice(0, 80));
        return J(DB + '/notifications/' + to + '/items?documentId=' + o.nid, { method: 'POST', headers: H(), body: JSON.stringify({ fields: f }) });
      }).then(function () {}, function () {});
    },
    notifications: function () {
      return auth().then(function () { return J(DB + '/notifications/' + uid + ':runQuery', { method: 'POST', headers: H(), body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'items' }], orderBy: [{ field: { fieldPath: 'created' }, direction: 'DESCENDING' }], limit: 50 } }) }); })
        .then(function (a) { return a.filter(function (x) { return x.document; }).map(function (x) { return doc(x.document); }); });
    },
    markRead: function (list) {
      var base = 'projects/' + P + '/databases/(default)/documents', w = list.filter(function (n) { return !n.read; }).map(function (n) { return { update: { name: base + '/notifications/' + uid + '/items/' + n.id, fields: { read: enc(true) } }, updateMask: { fieldPaths: ['read'] }, currentDocument: { exists: true } }; });
      if (!w.length) return Promise.resolve();
      return auth().then(function () { return J(DB + ':commit', { method: 'POST', headers: H(), body: JSON.stringify({ writes: w }) }); });
    },
    // ---- likes on comments: levels/{id}/comments/{cid}/likes/{uid} + comment.likes counter (same commit) ----
    likeComment: function (id, c, on) {
      var base = 'projects/' + P + '/databases/(default)/documents', lp = base + '/levels/' + id + '/comments/' + c.id + '/likes/' + uid;
      return auth().then(function () { return J(DB + ':commit', { method: 'POST', headers: H(), body: JSON.stringify({ writes: [
        on ? { update: { name: lp, fields: { created: enc(Date.now()) } }, currentDocument: { exists: false } } : { delete: lp, currentDocument: { exists: true } },
        { transform: { document: base + '/levels/' + id + '/comments/' + c.id, fieldTransforms: [{ fieldPath: 'likes', increment: { integerValue: on ? '1' : '-1' } }] } } ] }) }); })
        .then(function () { if (on && c.uid && c.uid !== uid) api.notify(c.uid, { type: 'like', nid: 'l_' + c.id + '_' + uid, level: id, cid: c.id, text: c.text }); },
          function (e) { if (e.status === 403) throw new Error('Liking needs a verified account (and the newest Firebase rules).'); throw e; });
    },
    // which of these comments did I like? -> { cid: true }
    myLikes: function (id, cids) {
      if (!mail || !cids.length) return Promise.resolve({});
      var base = 'projects/' + P + '/databases/(default)/documents';
      return auth().then(function () { return J(DB + ':batchGet', { method: 'POST', headers: H(), body: JSON.stringify({ documents: cids.map(function (c) { return base + '/levels/' + id + '/comments/' + c + '/likes/' + uid; }) }) }); })
        .then(function (a) { var o = {}; a.forEach(function (r) { if (r.found) { var p = r.found.name.split('/'); o[p[p.length - 3]] = true; } }); return o; }, function () { return {}; });
    },
    profileByName: function (name) { return auth().then(function () { return J(DB + '/usernames/' + name.toLowerCase(), { headers: H() }); }).then(function (d) { return profileOf(doc(d).uid); }); },
    // ---- profile pictures: a small square jpeg data URL stored in users/{uid}.pfp (max ~12 KB) ----
    // pfpOf: promise of the data URL ('' = none / unknown). Cached per user, never rejects.
    pfpOf: function (u) {
      if (!u) return Promise.resolve('');
      if (pfpWait[u]) return pfpWait[u];
      return pfpWait[u] = profileOf(u).then(function (p) { return (p && p.pfp && (u === uid || (!p.pfpBlocked && (p.pfpReports | 0) < 3))) ? p.pfp : ''; }, function () { delete pfpWait[u]; return ''; });
    },
    // resize/crop a picked image file to 96x96 and keep it small
    pfpFromFile: function (file) {
      return new Promise(function (ok, no) {
        if (!file || !/^image\//.test(file.type)) return no(new Error('Pick an image file (png, jpg, gif, webp).'));
        var url = URL.createObjectURL(file), im = new Image();
        im.onerror = function () { URL.revokeObjectURL(url); no(new Error('Could not read that image.')); };
        im.onload = function () {
          URL.revokeObjectURL(url);
          var c = document.createElement('canvas'); c.width = c.height = 96; var x = c.getContext('2d'), s = Math.min(im.width, im.height);
          x.fillStyle = '#fff'; x.fillRect(0, 0, 96, 96); x.drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, 96, 96);
          var q = .85, d = c.toDataURL('image/jpeg', q); while (d.length > 11000 && q > .3) { q -= .1; d = c.toDataURL('image/jpeg', q); }
          if (d.length > 12000) return no(new Error('That picture is too detailed. Try another one.'));
          ok(d);
        };
        im.src = url;
      });
    },
    setPfp: function (data) {
      data = String(data || '');
      return auth().then(function () { return J(DB + '/users/' + uid + '?updateMask.fieldPaths=pfp', { method: 'PATCH', headers: H(), body: JSON.stringify({ fields: { pfp: enc(data) } }) }); })
        .then(function () { if (cache[uid]) cache[uid].pfp = data; pfpWait[uid] = Promise.resolve(data); });
    },
    // preview before saving: resolves with the data URL on Save, null on Cancel
    pfpPreview: function (file) {
      return api.pfpFromFile(file).then(function (d) {
        return new Promise(function (ok) {
          var ov = document.createElement('div'); ov.style.cssText = 'position:fixed;inset:0;z-index:2147483646;background:rgba(0,0,0,.7);display:flex;align-items:center;justify-content:center;font:13px "Trebuchet MS",system-ui,sans-serif';
          var c = document.createElement('div'); c.style.cssText = 'background:#2b2b2f;border:2px solid #1c1c1e;border-radius:14px;padding:18px;display:flex;flex-direction:column;align-items:center;gap:12px;color:#fff;width:min(300px,90vw)';
          var t = document.createElement('div'); t.textContent = 'Preview'; t.style.cssText = 'font:400 16px Boncegro,"Arial Black",sans-serif;text-transform:uppercase';
          var row = document.createElement('div'); row.style.cssText = 'display:flex;gap:14px;align-items:center';
          [96, 40, 22].forEach(function (z) { var i = document.createElement('div'); i.style.cssText = 'width:' + z + 'px;height:' + z + 'px;border-radius:50%;border:2px solid #1c1c1e;background:#000 center/cover url(' + d + ')'; row.appendChild(i); });
          var hint = document.createElement('div'); hint.textContent = 'This is how it will look. Everyone can see it and can report it.'; hint.style.cssText = 'color:#b9b9bd;text-align:center;line-height:1.35';
          var br = document.createElement('div'); br.style.cssText = 'display:flex;gap:8px';
          function mk(txt, go, cb) { var b = document.createElement('button'); b.type = 'button'; b.textContent = txt; b.style.cssText = 'height:34px;padding:0 14px;border:2px solid #1c1c1e;border-radius:9px;box-shadow:0 2px 0 #1c1c1e;cursor:pointer;font:400 12px Boncegro,"Arial Black",sans-serif;background:' + (go ? '#ffbb4a;color:#2a1a00' : '#55555b;color:#fff'); b.onclick = function () { ov.remove(); ok(cb ? d : null); }; return b; }
          br.appendChild(mk('Save picture', 1, 1)); br.appendChild(mk('Cancel', 0, 0));
          c.appendChild(t); c.appendChild(row); c.appendChild(hint); c.appendChild(br); ov.appendChild(c); document.body.appendChild(ov);
        });
      });
    },
    // ---- reports (one per account, counted by the rules): profile pictures and comments ----
    reportPfp: function (u) { return reportDoc('/users/' + u, '/pfpreports/', 'pfpReports').then(function () { delete cache[u]; delete pfpWait[u]; }); },
    reportComment: function (id, cid) { return reportDoc('/levels/' + id + '/comments/' + cid, '/reports/', 'reports'); },
    // ---- leaderboard: levels/{id}/times/{uid} = { name, t (ms), created }; the rules only accept a faster time than your old one ----
    submitTime: function (id, ms) {
      ms = Math.round(ms); if (!(ms >= 500)) return Promise.resolve(false);
      return api.me().then(function (m) {
        if (m.anon || !m.verified || !m.profile) return false;
        return J(DB + '/levels/' + id + '/times/' + uid, { headers: H() }).then(function (d) { return doc(d).t | 0; }, function () { return 0; }).then(function (old) {
          if (old && old <= ms) return false;
          var f = { name: enc(m.profile.username), t: { integerValue: String(ms) }, created: { integerValue: String(Date.now()) } };
          return J(DB + '/levels/' + id + '/times/' + uid, { method: 'PATCH', headers: H(), body: JSON.stringify({ fields: f }) }).then(function () { return true; });
        });
      });
    },
    board: function (id) {
      return soft().then(function () { return J(DB + '/levels/' + id + ':runQuery', { method: 'POST', headers: H(), body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'times' }], orderBy: [{ field: { fieldPath: 't' }, direction: 'ASCENDING' }], limit: 10 } }) }); })
        .then(function (a) { return a.filter(function (x) { return x.document; }).map(function (x) { return doc(x.document); }); });
    },
    // ---- ratings (1-5 stars) and comments ----
    // { avg, count, mine } from the ratings subcollection (the source of truth; the level doc only keeps rsum/rcount for the cards)
    ratings: function (id) {
      return soft().then(function () { return J(DB + '/levels/' + id + ':runQuery', { method: 'POST', headers: H(), body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'ratings' }], limit: 1000 } }) }); })
        .then(function (a) {
          var n = 0, sum = 0, mine = 0;
          a.forEach(function (x) { if (!x.document) return; var d = doc(x.document); if (d.v >= 1 && d.v <= 5) { n++; sum += d.v; if (d.id === uid && tok) mine = d.v; } });
          return { avg: n ? sum / n : 0, count: n, mine: mine };
        });
    },
    rate: function (id, v) {
      v = Math.max(1, Math.min(5, v | 0));
      return auth().then(function () {
        return J(DB + '/levels/' + id + '/ratings/' + uid, { headers: H() }).then(function (d) { return doc(d).v | 0; }, function () { return 0; });
      }).then(function (old) {
        var base = 'projects/' + P + '/databases/(default)/documents', now = Date.now();
        var body = { writes: [
          { update: { name: base + '/levels/' + id + '/ratings/' + uid, fields: { v: { integerValue: String(v) }, created: { integerValue: String(now) } } } },
          { transform: { document: base + '/levels/' + id, fieldTransforms: [
            { fieldPath: 'rsum', increment: { integerValue: String(v - old) } },
            { fieldPath: 'rcount', increment: { integerValue: String(old ? 0 : 1) } } ] } }
        ] };
        return J(DB + ':commit', { method: 'POST', headers: H(), body: JSON.stringify(body) }).catch(function (e) {
          // totals could not be updated (rules not published yet?): still save the rating itself
          var f = { v: { integerValue: String(v) }, created: { integerValue: String(now) } };
          return J(DB + '/levels/' + id + '/ratings/' + uid, { method: 'PATCH', headers: H(), body: JSON.stringify({ fields: f }) });
        });
      });
    },
    comments: function (id) {
      return soft().then(function () { return J(DB + '/levels/' + id + ':runQuery', { method: 'POST', headers: H(), body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'comments' }], orderBy: [{ field: { fieldPath: 'created' }, direction: 'DESCENDING' }], limit: 60 } }) }); })
        .then(function (a) { return a.filter(function (x) { return x.document; }).map(function (x) { return doc(x.document); }); });
    },
    addComment: function (id, text, opts) {
      opts = opts || {};
      text = String(text || '').trim().slice(0, 300); if (!text) return Promise.reject(new Error('Write something first.'));
      return api.me().then(function (m) {
        if (m.anon) throw new Error('Sign in to comment.');
        if (m.banned) throw new Error('This account has been banned.' + (m.banReason ? ' Reason: ' + m.banReason : ''));
        if (!m.verified) throw new Error('Verify your email to comment.');
        if (!m.profile) throw new Error('Pick a username first (account button, top right).');
        var left = 15000 - (Date.now() - (+localStorage.getItem('rh_last_cmt') || 0));
        if (left > 0) throw new Error('Slow down: wait ' + Math.ceil(left / 1000) + ' seconds before commenting again.');
        var f = { uid: enc(uid), author: enc(m.profile.username), text: enc(text), created: { integerValue: String(Date.now()) } }; if (opts.parent) f.parent = enc(opts.parent);
        var base = 'projects/' + P + '/databases/(default)/documents', cid = rid();
        var body = { writes: [
          { update: { name: base + '/levels/' + id + '/comments/' + cid, fields: f }, currentDocument: { exists: false } },
          { transform: { document: base + '/users/' + uid, fieldTransforms: [{ fieldPath: 'lastComment', setToServerValue: 'REQUEST_TIME' }] } }
        ] };
        return J(DB + ':commit', { method: 'POST', headers: H(), body: JSON.stringify(body) }).then(function () { try { localStorage.setItem('rh_last_cmt', String(Date.now())); } catch (e) {}
          if (opts.parent) api.notify(opts.parentUid, { type: 'reply', nid: 'r_' + cid, level: id, cid: cid, lname: opts.levelName, text: text }); else api.notify(opts.levelUid, { type: 'comment', nid: 'c_' + cid, level: id, cid: cid, lname: opts.levelName, text: text });
          return { id: cid }; })
          .catch(function (e) { if (/permission/i.test(String(e.message))) e.message = 'Could not post. Wait 15 seconds between comments, and make sure the newest Firebase rules are published.'; throw e; });
      });
    },
    delComment: function (id, cid) { return auth().then(function () { return J(DB + '/levels/' + id + '/comments/' + cid, { method: 'DELETE', headers: H() }); }); },
    list: function () { return soft().then(function () { return query([['status', 'approved']]); }); },
    mine: function () { return auth().then(function () { return query([['uid', uid]]); }); },
    byUser: function (u) { return soft().then(function () { return u === uid && tok ? query([['uid', u]]) : query([['uid', u], ['status', 'approved']]); }); },
    get: function (id) { return soft().then(function () { return J(DB + '/levels/' + id, { headers: H() }); }).then(doc); },
    // one upload per minute: checked here for a friendly message, enforced by the rules (users/{uid}.lastLevel, set in the same commit)
    publish: function (o) {
      var left = 60000 - (Date.now() - (+localStorage.getItem('rh_last_pub') || 0));
      if (left > 0) return Promise.reject(new Error('Please wait ' + Math.ceil(left / 1000) + ' seconds before publishing another level (limit: 1 per minute).'));
      return auth().then(function () { return api.isBanned(uid); }).then(function (bn) {
        if (bn) return api.banInfo(uid).then(function (i) { throw new Error('This account has been banned.' + (i && i.reason ? ' Reason: ' + i.reason : '')); });
        var f = {}; for (var k in o) f[k] = enc(o[k]); f.uid = enc(uid);
        var id = rid(), base = 'projects/' + P + '/databases/(default)/documents';
        var body = { writes: [
          { update: { name: base + '/levels/' + id, fields: f }, currentDocument: { exists: false } },
          { transform: { document: base + '/users/' + uid, fieldTransforms: [{ fieldPath: 'lastLevel', setToServerValue: 'REQUEST_TIME' }] } }
        ] };
        return J(DB + ':commit', { method: 'POST', headers: H(), body: JSON.stringify(body) }).then(function () { try { localStorage.setItem('rh_last_pub', String(Date.now())); } catch (e) {} return { id: id }; });
      }).catch(function (e) {
        if (e && /permission|PERMISSION/i.test(String(e.message))) e.message = 'Not allowed. You need a verified email and a username, the newest Firebase rules published, and at most 1 upload per minute.';
        throw e;
      });
    },
    remove: function (id) { return auth().then(function () { return J(DB + '/levels/' + id, { method: 'DELETE', headers: H() }); }); },
    bump: function (id, k, cur) { var f = {}; f[k] = { integerValue: String((cur | 0) + 1) }; return auth().then(function () { return J(DB + '/levels/' + id + '?updateMask.fieldPaths=' + k, { method: 'PATCH', headers: H(), body: JSON.stringify({ fields: f }) }); }); }
  };
  /* ---- BLOCK / MUTE (stored on this device only, so it works offline and needs no server rules).
          Mute = hide that person's comments and alerts.  Block = also hide their levels everywhere. ---- */
  function lget(k) { try { return JSON.parse(localStorage.getItem(k) || '[]') || []; } catch (e) { return []; } }
  function lset(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function lhas(k, u) { return !!u && lget(k).some(function (x) { return x.id === u; }); }
  function ladd(k, u, name) { if (!u || u === uid) return false; var a = lget(k).filter(function (x) { return x.id !== u; }); a.push({ id: u, name: String(name || '').slice(0, 24), t: Date.now() }); lset(k, a); return true; }
  function ldel(k, u) { lset(k, lget(k).filter(function (x) { return x.id !== u; })); }
  api.isBlocked = function (u) { return lhas('rh_block', u); };
  api.isMuted = function (u) { return lhas('rh_mute', u); };
  api.block = function (u, n) { return ladd('rh_block', u, n); };
  api.unblock = function (u) { ldel('rh_block', u); };
  api.mute = function (u, n) { return ladd('rh_mute', u, n); };
  api.unmute = function (u) { ldel('rh_mute', u); };
  api.blockedList = function () { return lget('rh_block'); };
  api.mutedList = function () { return lget('rh_mute'); };
  api.hideComments = function (u) { return !!u && u !== uid && (lhas('rh_block', u) || lhas('rh_mute', u)); };
  api.hideLevels = function (u) { return !!u && u !== uid && lhas('rh_block', u); };

  /* ---- OFFLINE: the last Browse list, and every level you downloaded or saved, are kept in IndexedDB.
          'Offline mode' (switch in the Online screen) never touches the network. If the network fails, the cache is used anyway. ---- */
  function idb(store, mode, fn) {
    return new Promise(function (res, rej) {
      var r; try { r = indexedDB.open('rh_online_cache', 1); } catch (e) { return rej(e); }
      r.onupgradeneeded = function () { var d = r.result; ['lists', 'levels', 'meta'].forEach(function (n) { if (!d.objectStoreNames.contains(n)) d.createObjectStore(n); }); };
      r.onerror = function () { rej(r.error); };
      r.onsuccess = function () { try { var db = r.result, tx = db.transaction(store, mode), q = fn(tx.objectStore(store)); tx.oncomplete = function () { db.close(); res(q && q.result); }; tx.onerror = tx.onabort = function () { rej(tx.error); }; } catch (e) { rej(e); } };
    });
  }
  api.fromCache = false; api.cacheTime = 0;
  api.offlineMode = function () { try { return localStorage.getItem('rh_offline') === '1'; } catch (e) { return false; } };
  api.setOffline = function (on) { try { localStorage.setItem('rh_offline', on ? '1' : '0'); } catch (e) {} };
  api.online = function () { return !api.offlineMode() && navigator.onLine !== false; };
  api.saveLevel = function (it, data) { var m = {}; for (var k in it) if (k !== 'data') m[k] = it[k]; m.savedAt = Date.now(); return idb('meta', 'readwrite', function (st) { return st.put(m, it.id); }).then(function () { return idb('levels', 'readwrite', function (st) { return st.put(String(data), it.id); }); }); };
  api.saved = function () { return idb('meta', 'readonly', function (st) { return st.getAll(); }).then(function (a) { return (a || []).sort(function (x, y) { return (y.savedAt | 0) - (x.savedAt | 0); }); }); };
  api.savedData = function (id) { return idb('levels', 'readonly', function (st) { return st.get(id); }); };
  api.unsave = function (id) { return idb('meta', 'readwrite', function (st) { return st.delete(id); }).then(function () { return idb('levels', 'readwrite', function (st) { return st.delete(id); }); }); };
  api.savedIds = function () { return idb('meta', 'readonly', function (st) { return st.getAllKeys(); }).catch(function () { return []; }); };
  function netFirst(fn, fallback) {
    if (api.offlineMode() || navigator.onLine === false) return fallback();
    return fn().then(function (v) { api.fromCache = false; return v; }, function (e) { if (e && e.status) throw e; return fallback(); });
  }
  var _list = api.list, _get = api.get, _byUser = api.byUser;
  api.list = function () {
    return netFirst(function () { return _list().then(function (a) { idb('lists', 'readwrite', function (st) { return st.put({ t: Date.now(), items: a }, 'browse'); }).catch(function () {}); return a; }); },
      function () { return idb('lists', 'readonly', function (st) { return st.get('browse'); }).then(function (v) { api.fromCache = true; api.cacheTime = v ? v.t : 0; return v ? v.items : []; }, function () { api.fromCache = true; return []; }); });
  };
  api.byUser = function (u) { return netFirst(function () { return _byUser(u); }, function () { api.fromCache = true; return api.list().then(function (a) { api.fromCache = true; return a.filter(function (i) { return i.uid === u; }); }); }); };
  api.get = function (id) {
    return netFirst(function () { return _get(id); }, function () {
      return idb('meta', 'readonly', function (st) { return st.get(id); }).then(function (m) { return idb('levels', 'readonly', function (st) { return st.get(id); }).then(function (d) { if (!m || !d) throw new Error('You are offline and this level is not saved on this device.'); var o = {}; for (var k in m) o[k] = m[k]; o.data = d; return o; }); });
    });
  };

  /* ---- PICTURE VIEWER: tap any profile picture to see it big. onProfile (optional) adds a "View profile" button. ---- */
  api.picView = function (name, u, pic, onProfile) {
    var old = document.getElementById('rh-picview'); if (old) old.remove();
    var w = document.createElement('div'); w.id = 'rh-picview'; w.style.cssText = 'position:fixed;inset:0;z-index:2147483600;display:grid;place-items:center;background:rgba(0,0,0,.84);cursor:zoom-out;font:15px "Trebuchet MS",system-ui,sans-serif;color:#fff';
    var b = document.createElement('div'); b.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:14px;cursor:default;padding:16px';
    var im = document.createElement('div'), S = 'min(320px,72vw)'; im.style.cssText = 'width:' + S + ';height:' + S + ';border-radius:50%;border:4px solid #ffbb4a;display:grid;place-items:center;font:400 min(120px,28vw) Boncegro,"Arial Black",sans-serif;box-shadow:0 14px 50px rgba(0,0,0,.6);background:hsl(' + api.hue(name) + ',45%,38%)';
    im.textContent = String(name || '?').charAt(0).toUpperCase();
    function show(d) { if (d && /^data:image\//.test(d)) { im.textContent = ''; im.style.background = '#000 center/cover url(' + d + ')'; } }
    if (pic) show(pic); else if (u) api.pfpOf(u).then(show);
    var nm = document.createElement('div'); nm.textContent = name || ''; nm.style.cssText = 'font:400 24px Boncegro,"Arial Black",sans-serif;text-transform:uppercase;letter-spacing:.5px';
    var row = document.createElement('div'); row.style.cssText = 'display:flex;gap:10px';
    function mk(t, f, main) { var x = document.createElement('button'); x.type = 'button'; x.textContent = t; x.style.cssText = 'height:40px;padding:0 20px;border:2px solid #1c1c1e;border-radius:12px;cursor:pointer;font:400 14px Boncegro,"Arial Black",sans-serif;text-transform:uppercase;background:' + (main ? '#ffbb4a;color:#2a1a00' : '#3a3a41;color:#fff'); x.addEventListener('click', function (e) { e.stopPropagation(); f(); }); row.appendChild(x); }
    function close() { w.remove(); document.removeEventListener('keydown', key, true); }
    function key(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } }
    if (onProfile) mk('View profile', function () { close(); onProfile(); }, true);
    mk('Close', close, !onProfile);
    b.appendChild(im); b.appendChild(nm); b.appendChild(row); w.appendChild(b);
    w.addEventListener('click', function (e) { e.stopPropagation(); if (e.target === w || e.target === b) close(); });
    ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'keyup', 'keypress'].forEach(function (t) { w.addEventListener(t, function (e) { e.stopPropagation(); }); });
    document.addEventListener('keydown', key, true); document.body.appendChild(w);
  };

  /* ---- shared sign in / create account / verify / username box ---- */
  var css = document.createElement('style'); css.id = 'rhacc-css';
  css.textContent = '.rhacc{box-sizing:border-box;padding:12px 14px;background:#2b2b2f;border:2px solid #1c1c1e;border-radius:12px;color:#fff;font:13px "Trebuchet MS",system-ui,sans-serif;display:flex;flex-direction:column;gap:8px}' +
    '.rhacc *{box-sizing:border-box}.rhacc .ra-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.rhacc .ra-t{font:400 15px Boncegro,"Arial Black",sans-serif;text-transform:uppercase;letter-spacing:.4px}' +
    '.rhacc .ra-sub{color:#b9b9bd;line-height:1.4}.rhacc .ra-ok{color:#7ee08f}.rhacc .ra-warn{color:#ffbb4a}.rhacc .ra-err{color:#ff7b6e;min-height:0}' +
    '.rhacc input{flex:1 1 140px;min-width:0;height:34px;padding:0 10px;background:#1f1f22;color:#fff;border:2px solid #1c1c1e;border-radius:9px;font:inherit}.rhacc input:focus{outline:0;border-color:#ffbb4a}' +
    '.rhacc button{height:34px;padding:0 12px;background:#55555b;color:#fff;border:2px solid #1c1c1e;border-radius:9px;box-shadow:0 2px 0 #1c1c1e;font:400 12px Boncegro,"Arial Black",sans-serif;letter-spacing:.3px;cursor:pointer}' +
    '.rhacc button:hover{background:#66666d}.rhacc button.go{background:#ffbb4a;color:#2a1a00}.rhacc button.go:hover{background:#ffd27a}.rhacc button.lnk{background:none;border:0;box-shadow:none;color:#b9b9bd;text-decoration:underline;padding:0 4px;height:auto;font:inherit}.rhacc button:disabled{opacity:.55;cursor:default}' +
    '.rhacc .ra-tabs{display:flex;gap:6px}.rhacc .ra-tabs button.on{background:#ffbb4a;color:#2a1a00}' +
    '.rhacc .ra-av{overflow:hidden;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;border:2px solid #1c1c1e;font:400 16px Boncegro,"Arial Black",sans-serif;color:#fff;flex:none}' +
    '.rh-badge{display:inline-flex;align-items:center;height:16px;padding:0 6px;margin-left:6px;border-radius:5px;border:1px solid #1c1c1e;font:400 10px/1 Boncegro,"Arial Black",sans-serif;letter-spacing:.6px;text-transform:uppercase;vertical-align:middle;white-space:nowrap;flex:none;box-shadow:0 1px 0 #1c1c1e}' +
    '.rh-badge.owner{background:linear-gradient(#ffd45a,#f2a21c);color:#3a2300;text-shadow:0 1px 0 rgba(255,255,255,.35)}.rh-badge.mod{background:#5aa7ff;color:#04223f}';
  (document.head || document.documentElement).appendChild(css);
  api.accountBox = function (onChange, opts) {
    opts = opts || {}; var b = document.createElement('div'); b.className = 'rhacc'; var tab = 'up';
    function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
    function btn(t, f, c) { var x = el('button', c || '', t); x.type = 'button'; x.addEventListener('click', f); return x; }
    function inp(ph, type, ac) { var i = el('input'); i.placeholder = ph; i.type = type; i.autocomplete = ac || 'off'; ['keydown', 'keyup', 'keypress'].forEach(function (t) { i.addEventListener(t, function (e) { e.stopPropagation(); }); }); return i; }
    function changed() { onChange && onChange(); }
    function draw() {
      b.textContent = ''; b.appendChild(el('div', 'ra-sub', 'Loading...'));
      api.me().then(function (m) { paint(m); }).catch(function (e) { b.textContent = ''; b.appendChild(el('div', 'ra-err', 'Could not reach the online service: ' + nice(e))); b.appendChild(btn('Try again', draw)); });
    }
    function paint(m) {
      b.textContent = ''; var err = el('div', 'ra-err');
      function run(p, okText) { err.className = 'ra-warn'; err.textContent = '...'; p.then(function () { err.textContent = okText || ''; draw(); changed(); }).catch(function (e) { err.className = 'ra-err'; err.textContent = nice(e); }); }
      if (m.anon) {
        var tabs = el('div', 'ra-tabs'); [['up', 'Create account'], ['in', 'Sign in']].forEach(function (t) { var x = btn(t[1], function () { tab = t[0]; paint(m); }, tab === t[0] ? 'on' : ''); tabs.appendChild(x); }); b.appendChild(tabs);
        var un = inp('Username (3-20 letters/numbers)', 'text', 'username'), em = inp('Email', 'email', 'email'), pw = inp('Password (6+ characters)', 'password', tab === 'up' ? 'new-password' : 'current-password');
        var r = el('div', 'ra-row'); if (tab === 'up') r.appendChild(un); r.appendChild(em); r.appendChild(pw); b.appendChild(r);
        var r2 = el('div', 'ra-row');
        if (tab === 'up') { r2.appendChild(btn('Create account', function () { run(api.register(un.value.trim(), em.value.trim(), pw.value)); }, 'go')); b.appendChild(el('div', 'ra-sub', 'We email you a link to verify the address. You need a verified account to publish levels.')); }
        else { r2.appendChild(btn('Sign in', function () { run(api.signIn(em.value.trim(), pw.value)); }, 'go')); r2.appendChild(btn('Forgot password', function () { if (!em.value.trim()) { err.className = 'ra-err'; err.textContent = 'Type your email first.'; return; } api.reset(em.value.trim()).then(function () { err.className = 'ra-warn'; err.textContent = 'Password reset email sent.'; }).catch(function (e) { err.className = 'ra-err'; err.textContent = nice(e); }); }, 'lnk')); }
        b.appendChild(r2); b.appendChild(err); return;
      }
      var top = el('div', 'ra-row'), nm = m.profile ? m.profile.username : m.email;
      var av = el('div', 'ra-av', String(nm || '?').charAt(0).toUpperCase()); av.style.background = 'hsl(' + api.hue(nm) + ',45%,38%)'; top.appendChild(av);
      function showPic(d) { if (d) { av.textContent = ''; av.style.background = '#000 center/cover url(' + d + ')'; } }
      if (m.profile && m.profile.pfp) showPic(m.profile.pfp);
      var who = el('div'); who.style.cssText = 'flex:1;min-width:0'; var wn = el('div', 'ra-t', m.profile ? m.profile.username : 'No username yet'); var wb = api.badge(m.role); if (wb) wn.appendChild(wb); who.appendChild(wn); who.appendChild(el('div', 'ra-sub', m.email + (m.verified ? '' : ' (not verified)'))); top.appendChild(who);
      if (m.profile) {
        var fi = el('input'); fi.type = 'file'; fi.accept = 'image/*'; fi.style.display = 'none';
        fi.addEventListener('change', function () { var f = fi.files && fi.files[0]; fi.value = ''; if (!f) return; api.pfpPreview(f).then(function (d) { if (d) run(api.setPfp(d), 'Picture saved.'); }, function (e) { err.className = 'ra-err'; err.textContent = nice(e); }); });
        top.appendChild(fi); top.appendChild(btn(m.profile.pfp ? 'Change picture' : 'Add picture', function () { fi.click(); }));
        if (m.profile.pfp) top.appendChild(btn('Remove', function () { run(api.setPfp(''), 'Picture removed.'); }, 'lnk'));
      }
      if (m.profile && opts.onProfile) top.appendChild(btn('My profile', function () { opts.onProfile(m.profile); }));
      top.appendChild(btn('Sign out', function () { api.signOut(); draw(); changed(); })); b.appendChild(top);
      if (m.uid && m.profile) {
        var has = m.profile.num > 0, ir = el('div', 'ra-row'), idt = el('div', 'ra-sub', 'Your ID: ' + (has ? m.profile.num : 'not assigned yet')); idt.style.cssText = 'flex:1 1 200px;min-width:0;overflow-wrap:anywhere;user-select:text;-webkit-user-select:text';
        var cb = btn('Copy ID', function () { api.copy(String(m.profile.num)); cb.textContent = 'Copied'; setTimeout(function () { cb.textContent = 'Copy ID'; }, 1500); }, 'lnk'); ir.appendChild(idt); if (has) ir.appendChild(cb); b.appendChild(ir);
      }
      if (m.banned) b.appendChild(el('div', 'ra-err', 'This account has been banned. You can no longer publish, comment, rate or post times.' + (m.banReason ? ' Reason: ' + m.banReason : '')));
      if (!m.profile) {
        var u2 = inp('Choose a username', 'text', 'username'), r3 = el('div', 'ra-row'); r3.appendChild(u2); r3.appendChild(btn('Save username', function () { run(api.setUsername(u2.value.trim(), '')); }, 'go')); b.appendChild(r3);
        b.appendChild(el('div', 'ra-sub', 'Your username is shown on levels you publish. It cannot be changed later.'));
      }
      if (!m.verified) {
        b.appendChild(el('div', 'ra-warn', 'Verify your email to publish: open the link we sent to ' + m.email + ' (check spam).'));
        var r4 = el('div', 'ra-row'); r4.appendChild(btn('I verified it', function () { run(api.me(true).then(function (x) { if (!x.verified) throw new Error('Not verified yet. Open the link in the email first.'); })); }, 'go'));
        r4.appendChild(btn('Resend email', function () { run(api.sendVerify(), 'Sent. Check your inbox.'); })); b.appendChild(r4);
      } else if (m.profile) b.appendChild(el('div', 'ra-ok', 'Email verified. You can publish levels.'));
      b.appendChild(err);
    }
    b.refresh = draw; draw(); return b;
  };
  return api;
})();
