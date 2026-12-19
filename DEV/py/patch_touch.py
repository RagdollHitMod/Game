#!/usr/bin/env python3
"""patch_touch.py IN.wasm OUT.wasm  -- adds the "Touch Block" runtime behaviour to the Unity wasm (idempotent).
DestroyBotClimbing.OnTriggerEnter2D (the only trigger callback in the game, used by levels 12/13) is redirected to a new function:
  if this.transform has >= 2 children (a Touch Block: child 0 = the visible block, child 1 = the group of target objects)
      -> targets.SetActive(false)   (the trigger collider is static, so only unanchored/dynamic bodies can fire it)
  else -> the original function (levels 12/13 unchanged).
Function indices are those of this exact build (Component.get_transform=554, Transform.get_childCount=1985, GetChild=2703,
Component.get_gameObject=538, GameObject.SetActive=714, original callback=46650, its table slot = 5979)."""
import sys, struct
LIMB_PARITY = 'z'

def leb(v):
    o = bytearray()
    while True:
        b = v & 0x7f; v >>= 7
        if v: o.append(b | 0x80)
        else: o.append(b); return bytes(o)
def sleb(v):
    o = bytearray()
    while True:
        b = v & 0x7f; v >>= 7
        if (v == 0 and not b & 0x40) or (v == -1 and b & 0x40): o.append(b); return bytes(o)
        o.append(b | 0x80)
def rleb(d, p):
    r = s = 0
    while True:
        x = d[p]; p += 1; r |= (x & 0x7f) << s; s += 7
        if x < 0x80: return r, p

def patch(d):
    return gatepatch(winpatch(clonepatch(stepper(scaleglide(glide(_touch(d)))))))

def _imports(d):
    p = 8
    while p < len(d):
        sid = d[p]; sz, q = rleb(d, p + 1)
        if sid == 2:
            n, i = rleb(d, q); f = 0
            for _ in range(n):
                l, i = rleb(d, i); i += l; l, i = rleb(d, i); i += l; k = d[i]; i += 1
                if k == 0: _, i = rleb(d, i); f += 1
                elif k in (1, 2):
                    i += k == 1; fl, i = rleb(d, i); _, i = rleb(d, i)
                    if fl & 1: _, i = rleb(d, i)
                else: i += 2
            return f
        p = q + sz

def glide(d):
    """PlatformMovingPoints with Speed < 0 goes A -> B once (in 1/|Speed| seconds) and stays."""
    old = bytes.fromhex('2a021c949222023802 20'.replace(' ', ''))
    new = bytes.fromhex('2a021c8b9492 2102 2002430000803f96 2002 20002a021c43000000005d1b 2202 380220'.replace(' ', ''))
    if new in d: return d
    secs = []; p = 8
    while p < len(d):
        sid = d[p]; sz, q = rleb(d, p + 1); secs.append([sid, d[q:q + sz]]); p = q + sz
    for sec in secs:
        if sec[0] != 10: continue
        cs = sec[1]; n, p = rleb(cs, 0); out = bytearray(leb(n)); hits = 0; tgt = 46456 - _imports(d)
        for i in range(n):
            sz, q = rleb(cs, p); b = cs[q:q + sz]; p = q + sz
            if i == tgt and b.count(old) == 1: b = b.replace(old, new); hits += 1   # PlatformMovingPoints.FixedUpdate
            out += leb(len(b)) + b
        if hits != 1: raise RuntimeError('moving platform function: %d matches' % hits)
        sec[1] = bytes(out)
    res = bytearray(d[:8])
    for sid, pl in secs: res += bytes([sid]) + leb(len(pl)) + pl
    return bytes(res)

def scaleglide(d):
    """Gradual resize (v1): PlatformMovingPoints.FixedUpdate, after it places the object, also eases its localScale (x, y) from the scale of point A to the
    scale of point B with the same fraction t -- but ONLY when point A's scale.z is exactly 777 (the marker the map builder writes), so every other
    moving platform is untouched. Calls: get_localScale wrapper 1494 (sret, this, 0), set_localScale wrapper 2200 (this, vec3*, 0)."""
    import struct as _s
    GET, SET = 1494, 2200
    secs = []; p = 8
    while p < len(d):
        sid = d[p]; sz, q = rleb(d, p + 1); secs.append([sid, d[q:q + sz]]); p = q + sz
    tgt = 46456 - _imports(d)
    for sec in secs:
        if sec[0] != 10: continue
        cs = sec[1]; n, p = rleb(cs, 0); out = bytearray(leb(n)); hits = 0
        for i in range(n):
            sz, q = rleb(cs, p); b = cs[q:q + sz]; p = q + sz
            if i == tgt:
                if _has_scale(b):
                    hits += 1
                else:
                    ng, r = rleb(b, 0)
                    r0 = r
                    for _ in range(ng): _, r = rleb(b, r); r += 1
                    locals_ = b[:r]; code = b[r:]
                    pro = bytes.fromhex('2300412 06b22012400'.replace(' ', ''))
                    epi = bytes.fromhex('20014120 6a24000b'.replace(' ', ''))
                    if not code.startswith(pro) or not code.endswith(epi): raise RuntimeError('FixedUpdate shape unexpected')
                    g = lambda i: b'\x20' + leb(i); st = lambda i: b'\x21' + leb(i)
                    f32 = lambda v: b'\x43' + _s.pack('<f', v)
                    ld = lambda off: b'\x2a\x02' + leb(off); sf = lambda off: b'\x38\x02' + leb(off)
                    call = lambda f: b'\x10' + leb(f); c0 = b'\x41\x00'
                    TR = g(7) + c0 + call(554)   # Component.get_transform(this): local 0 is the Rigidbody2D here, NOT a Transform
                    mid = (g(7) + b'\x28\x02\x10' + st(8) + g(7) + b'\x28\x02\x14' + st(9)
                           + g(1) + g(8) + c0 + call(GET)
                           + g(1) + ld(8) + f32(777.0) + b'\x5b' + b'\x04\x40'
                           + g(1) + ld(0) + st(10) + g(1) + ld(4) + st(11)
                           + g(1) + g(9) + c0 + call(GET)
                           + g(1) + b'\x41\x10\x6a' + TR + c0 + call(GET)
                           + g(1) + g(10) + g(1) + ld(0) + g(10) + b'\x93' + g(2) + b'\x94' + b'\x92' + sf(16)
                           + g(1) + g(11) + g(1) + ld(4) + g(11) + b'\x93' + g(2) + b'\x94' + b'\x92' + sf(20)
                           + TR + g(1) + b'\x41\x10\x6a' + c0 + call(SET) + b'\x0b')
                    newcode = pro + g(0) + st(7) + code[len(pro):-len(epi)] + mid + epi
                    newlocals = leb(ng + 2) + locals_[len(leb(ng)):] + bytes([3]) + b'\x7f' + bytes([3]) + b'\x7d'
                    b = newlocals + newcode; hits += 1
            out += leb(len(b)) + b
        if hits != 1: raise RuntimeError('FixedUpdate not found')
        sec[1] = bytes(out)
    res = bytearray(d[:8])
    for sid, pl in secs: res += bytes([sid]) + leb(len(pl)) + pl
    return bytes(res)

def stepper(d):
    """A mover whose point A has localScale.z >= 1000 is a Touch Block driver: A = state (pos x,y = move per step, pos z = steps left,
    scale x,y = size factor, scale z = 1000 + seconds), B = the group of targets. It eases every queued step over the time."""
    if d[-8:] == b'RHStep01': return d
    secs = []; p = 8
    while p < len(d):
        sid = d[p]; sz, q = rleb(d, p + 1); secs.append([sid, d[q:q + sz]]); p = q + sz
    tgt = 46456 - _imports(d)
    by = dict((a, b) for a, b in secs if a)
    n, p = rleb(by[3], 0); ft = []
    for i in range(n): t, p = rleb(by[3], p); ft.append(t)
    n, p = rleb(by[1], 0); npar = []
    for i in range(n):
        p += 1; a, p = rleb(by[1], p); p += a; r, p = rleb(by[1], p); p += r; npar.append(a)
    g = lambda i: b'\x20' + leb(i); st = lambda i: b'\x21' + leb(i); c = lambda v: b'\x41' + leb(v); call = lambda f: b'\x10' + leb(f)
    k = lambda v: b'\x43' + struct.pack('<f', v)
    for sec in secs:
        if sec[0] != 10: continue
        cs = sec[1]; n, p = rleb(cs, 0); out = bytearray(leb(n))
        for i in range(n):
            sz, q = rleb(cs, p); b = cs[q:q + sz]; p = q + sz
            if i == tgt:
                ng, r = rleb(b, 0); r0 = r; total = npar[ft[tgt]]
                for _ in range(ng): cnt, r = rleb(b, r); total += cnt; r += 1
                SP, A, GRP, I, N, CH = range(total, total + 6); REM, S, P0 = range(total + 6, total + 9)
                at = lambda o: g(SP) + c(o) + b'\x6a'
                ld = lambda o: g(SP) + b'\x2a\x02' + leb(o)
                sv = lambda o: b'\x38\x02' + leb(o)
                restore = g(SP) + c(64) + b'\x6a\x24\x00'
                grow = lambda f, o: (g(SP) + ld(o) + k(1) + ld(f) + k(1) + b'\x93' + g(P0) + g(S) + b'\x92\x94\x92'
                                     + k(1) + ld(f) + k(1) + b'\x93' + g(P0) + b'\x94\x92\x95\x94' + sv(o))
                loop = (g(GRP) + c(0) + call(1985) + st(N) + c(0) + st(I) + b'\x02\x40\x03\x40' + g(I) + g(N) + b'\x4e\x0d\x01'
                        + g(GRP) + g(I) + c(0) + call(2703) + st(CH)
                        + at(32) + g(CH) + c(0) + call(2522)
                        + g(SP) + ld(32) + ld(16) + g(S) + b'\x94\x92' + sv(32) + g(SP) + ld(36) + ld(20) + g(S) + b'\x94\x92' + sv(36)
                        + g(CH) + at(32) + c(0) + call(2521)
                        + at(48) + g(CH) + c(0) + call(1494) + grow(0, 48) + grow(4, 52) + g(CH) + at(48) + c(0) + call(2200)
                        + g(I) + c(1) + b'\x6a' + st(I) + b'\x0c\x00\x0b\x0b')
                body = (g(0) + b'\x28\x02\x10' + b'\x22' + leb(A) + b'\x04\x40'
                        + b'\x23\x00' + c(64) + b'\x6b\x22' + leb(SP) + b'\x24\x00'
                        + g(SP) + g(A) + c(0) + call(1494)
                        + ld(8) + k(1000) + b'\x60\x04\x40'
                        + at(16) + g(A) + c(0) + call(2522)
                        + ld(24) + b'\x22' + leb(REM) + k(0) + b'\x5e\x04\x40'
                        +   g(REM) + b'\x8d' + g(REM) + b'\x93' + st(P0)                       # part of this step already done
                        +   c(0) + call(4144) + ld(8) + k(1000) + b'\x93' + k(0.0001) + b'\x97\x95'
                        +   k(1) + g(P0) + b'\x93\x96' + st(S)
                        +   g(SP) + g(REM) + g(S) + b'\x93' + sv(24) + g(A) + at(16) + c(0) + call(2521)
                        +   g(0) + b'\x28\x02\x14' + st(GRP) + loop
                        + b'\x0b' + restore + b'\x0f\x0b' + restore + b'\x0b')
                b = leb(ng + 2) + b[r0:r] + leb(6) + b'\x7f' + leb(3) + b'\x7d' + body + b[r:]
            out += leb(len(b)) + b
        sec[1] = bytes(out)
    res = bytearray(d[:8])
    for sid, pl in secs: res += bytes([sid]) + leb(len(pl)) + pl
    return bytes(res) + bytes([0]) + leb(9) + leb(8) + b'RHStep01'

def _has_scale(b):
    return (b'\x10' + leb(2200)) in b and (b'\x10' + leb(1494)) in b

def _touch(d):
    d = bytes(d); secs = []; p = 8
    while p < len(d):
        sid = d[p]; sz, q = rleb(d, p + 1); secs.append([sid, d[q:q + sz]]); p = q + sz
    by = {s[0]: s for s in secs}
    n3, q3 = rleb(by[3][1], 0)
    if d[-16:].endswith(b'RHTouch3'): return d          # already patched (v3)
    upgrade = d[-16:].endswith(b'RHTouch2')            # v2 -> v3 in place
    imports = rleb(by[2][1], 0)[0]
    nimp = 0; p = 1; pl = by[2][1]; n, p = rleb(pl, 0)
    for _ in range(n):
        l, p = rleb(pl, p); p += l; l, p = rleb(pl, p); p += l; k = pl[p]; p += 1
        if k == 0: _, p = rleb(pl, p); nimp += 1
        elif k == 1: p += 1; f, p = rleb(pl, p); _, p = rleb(pl, p) if f & 1 else (0, p)
        elif k == 2: f, p = rleb(pl, p); _, p = rleb(pl, p); _, p = rleb(pl, p) if f & 1 else (0, p)
        else: p += 2
    new_idx = nimp + n3
    ORIG, SLOT = 46650, 5979
    g = lambda i: b'\x20' + leb(i)
    c = lambda v: b'\x41' + leb(v)
    call = lambda f: b'\x10' + leb(f)
    orig = g(0) + g(1) + g(2) + call(ORIG) + b'\x0f'
    LAYER = 11981                                        # GameObject.get_layer
    code = (g(0) + c(0) + call(554) + b'\x22' + leb(3) + b'\x45' + b'\x04\x40' + orig + b'\x0b'
            + g(3) + c(0) + call(1985) + b'\x22' + leb(5) + c(2) + b'\x48' + b'\x04\x40' + orig + b'\x0b'
            # layer of the toucher: 3 = player (bit 1), 1 = bot (bit 2), anything else (weapons, balls, blocks) = bit 4
            + g(1) + c(0) + call(538) + c(0) + call(LAYER) + b'\x22' + leb(6) + c(3) + b'\x46'
            + b'\x04\x7f' + c(1) + b'\x05' + g(6) + c(1) + b'\x46' + b'\x04\x7f' + c(2) + b'\x05' + c(4) + b'\x0b' + b'\x0b' + b'\x21' + leb(7)
            # excluded-type mask = child count - 2 (extra empty children added by the map builder)
            + g(5) + c(2) + b'\x6b' + g(7) + b'\x71' + b'\x04\x40' + b'\x0f' + b'\x0b'
            + g(3) + c(1) + c(0) + call(2703) + c(0) + call(538) + c(0) + c(0) + call(714) + b'\x0b')
    old_body = leb(1) + leb(5) + b'\x7f' + code
    # v3 (Move Trigger): then, if the visible block (child 0) has children, SetActive(true) its LAST child = the moved copies.
    # A plain Touch Block's block has no children, so nothing changes for it.
    tee = lambda i: b'\x22' + leb(i)
    show = (g(3) + c(0) + c(0) + call(2703) + tee(4) + c(0) + call(1985) + tee(5) + c(0) + b'\x4a' + b'\x04\x40'
            + g(4) + g(5) + c(1) + b'\x6b' + c(0) + call(2703) + c(0) + call(538) + c(1) + c(0) + call(714) + b'\x0b')
    code = code[:-1] + show + b'\x0b'
    body = leb(1) + leb(5) + b'\x7f' + code
    # repeat: extra child count bit 8. Every touch (1 s cooldown, last time kept in child 2's localScale.x) flips the targets and their copies.
    st_ = lambda i: b'\x21' + leb(i)
    kid = lambda i: g(3) + c(i) + c(0) + call(2703) + c(0) + call(538)
    flip = st_(10) + g(10) + g(10) + c(0) + call(2706) + b'\x45' + c(0) + call(714)
    restore = g(8) + c(16) + b'\x6a' + b'\x24\x00'
    # Move / Resize repeat: child 3 holds the step (localPosition = move, localScale x/y = size factor, z = 2); applied live, so there is no limit
    at = lambda o: g(8) + c(o) + b'\x6a'
    ld = lambda o: g(8) + b'\x2a\x02' + leb(o)
    child = lambda t, i: t + i + c(0) + call(2703)
    bump = lambda o, k, op: g(8) + ld(o) + ld(k) + op + b'\x38\x02' + leb(o)
    restore = g(8) + c(64) + b'\x6a' + b'\x24\x00'
    again = (g(5) + c(2) + b'\x6b' + c(8) + b'\x71' + b'\x04\x40'
             + b'\x23\x00' + c(64) + b'\x6b' + tee(8) + b'\x24\x00'
             + c(0) + call(1444) + st_(9)
             + child(g(3), c(2)) + st_(10)
             + g(8) + g(10) + c(0) + call(1494)
             + g(9) + ld(0) + b'\x93' + b'\x43\x00\x00\x80\x3f' + b'\x5d' + b'\x04\x40' + restore + b'\x0f\x0b'
             + g(8) + g(9) + b'\x38\x02\x00' + g(10) + g(8) + c(0) + call(2200)
             + child(g(3), c(3)) + st_(10)
             + at(16) + g(10) + c(0) + call(1494)
             + ld(24) + b'\x43\x00\x00\x7a\x44' + b'\x60' + b'\x04\x40'
             +   at(32) + g(10) + c(0) + call(2522)
             +   g(8) + ld(40) + b'\x43\x00\x00\x80\x3f\x92' + b'\x38\x02\x28' + g(10) + at(32) + c(0) + call(2521)
             + b'\x05' + kid(1) + flip + b'\x0b'
             + restore + b'\x0f\x0b')
    code = code[:-len(show) - 1]
    cut = code.rfind(g(3) + c(1) + c(0) + call(2703))
    code = code[:cut] + again + code[cut:] + show + b'\x0b'
    body = leb(3) + leb(6) + b'\x7f' + leb(1) + b'\x7d' + leb(1) + b'\x7f' + code
    if upgrade:                                          # wasm already has v2: swap the last function body (the v2 touch function) for v3
        n10, q10 = rleb(by[10][1], 0); cs = by[10][1]; p = q10; ents = []
        for _ in range(n10): sz, q = rleb(cs, p); ents.append((p, q + sz, cs[q:q + sz])); p = q + sz
        assert ents[-1][2] == old_body, 'touch v2 function not found where expected'
        by[10][1] = cs[:ents[-1][0]] + leb(len(body)) + body + cs[ents[-1][1]:]
        for sec in secs:
            if sec[0] == 0 and sec[1] == leb(8) + b'RHTouch2': sec[1] = leb(8) + b'RHTouch3'
        res = bytearray(d[:8])
        for sid, pl in secs: res += bytes([sid]) + leb(len(pl)) + pl
        return bytes(res)
    # type of the original callback (i32,i32,i32)->()
    ft = by[3][1]; types = []; p = q3
    for _ in range(n3): t, p = rleb(ft, p); types.append(t)
    by[3][1] = leb(n3 + 1) + ft[q3:] + leb(types[ORIG - nimp])
    n10, q10 = rleb(by[10][1], 0)
    by[10][1] = leb(n10 + 1) + by[10][1][q10:] + leb(len(body)) + body
    # element section: redirect table slot
    e = by[9][1]; ne, p = rleb(e, 0); assert ne == 1 and e[p] == 0
    p += 1; assert e[p] == 0x41; _, p = rleb(e, p + 1); p += 1
    off = 0
    sp = p - 0
    # find offset const
    p0 = 2; assert e[p0] == 0x41; offv = 0; r = s = 0; pp = p0 + 1
    while True:
        x = e[pp]; pp += 1; r |= (x & 0x7f) << s; s += 7
        if x < 0x80:
            if x & 0x40: r -= 1 << s
            break
    cnt, p = rleb(e, p); out = bytearray(e[:p]); 
    for k in range(cnt):
        f, p = rleb(e, p)
        out += leb(new_idx if r + k == SLOT else f) if True else b''
    out += e[p:]
    # (count LEB is unchanged: same number of entries)
    by[9][1] = bytes(out)
    # marker string in a new data segment at the bottom of the (5 MB) stack area is not needed; marker goes to a custom section instead
    secs.append([0, leb(8) + b'RHTouch3'])
    res = bytearray(d[:8])
    for sid, pl in secs: res += bytes([sid]) + leb(len(pl)) + pl
    return bytes(res)

def clonepatch(d):
    """Touch Block with child-count bit 16 ("spawn" + "multiple times"): every touch (1 s cooldown) Instantiates the hidden
    SpawnTargets group (block child 0 > child 0) under the block and switches the new copy on."""
    MARK = bytes([0]) + leb(9) + leb(8) + b'RHClone2'
    if MARK in d[:64]: return d
    secs = []; p = 8
    while p < len(d):
        sid = d[p]; sz, q = rleb(d, p + 1); secs.append([sid, d[q:q + sz]]); p = q + sz
    by = {a: s for s in secs for a in [s[0]] if a}
    nimp = _imports(d)
    e = by[9][1]; ne, p = rleb(e, 0); assert ne == 1 and e[0 + p] == 0
    assert e[p + 1] == 0x41; base, p = rleb(e, p + 2); p += 1
    cnt, p = rleb(e, p); head = e[:p]; funcs = []
    for _ in range(cnt): f, p = rleb(e, p); funcs.append(f)
    tail = e[p:]; old = funcs[5979 - base]
    n3, q3 = rleb(by[3][1], 0); types = []; p = q3
    for _ in range(n3): t, p = rleb(by[3][1], p); types.append(t)
    new = nimp + n3; funcs[5979 - base] = new
    ng = 0; pl = by[2][1]; n_, q_ = rleb(pl, 0)                 # imported globals
    for _ in range(n_):
        l, q_ = rleb(pl, q_); q_ += l; l, q_ = rleb(pl, q_); q_ += l; k = pl[q_]; q_ += 1
        if k == 0: _, q_ = rleb(pl, q_)
        elif k == 3: q_ += 2; ng += 1
        elif k in (1, 2):
            q_ += k == 1; fl, q_ = rleb(pl, q_); _, q_ = rleb(pl, q_)
            if fl & 1: _, q_ = rleb(pl, q_)
        else: _, q_ = rleb(pl, q_ + 1)
    n6, q6 = rleb(by[6][1], 0)
    by[6][1] = leb(n6 + 259) + by[6][1][q6:] + bytes([0x7f, 1, 0x41, 0, 0x0b]) * 259
    GAME, FLAG, CNT = ng + n6, ng + n6 + 1, ng + n6 + 2
    gg = lambda i: b'\x23' + leb(i); gs = lambda i: b'\x24' + leb(i)
    g = lambda i: b'\x20' + leb(i); st = lambda i: b'\x21' + leb(i); c = lambda v: b'\x41' + (bytes([v]) if v < 64 else bytes([v | 128, 0]) if v < 128 else bytes([v & 127 | 128, v >> 7])); call = lambda f: b'\x10' + leb(f)
    IF, END, RET = b'\x04\x40', b'\x0b', b'\x0f'
    orig = g(0) + g(1) + g(2) + call(old) + RET
    child = lambda t, i: t + c(i) + c(0) + call(2703)
    go = lambda t: t + c(0) + call(538)
    restore = g(7) + c(16) + b'\x6a\x24\x00'
    T, N, L, SP, NOW = 3, 4, 5, 7, 8
    REG = False      # v4s: 6091 already registers the bot with the Game (1667 + stored handle); the extra registration was redundant
    k = lambda v: b'\x41' + sleb(v); ld = lambda o: b'\x28\x02' + leb(o)
    # v4r: Game.Start registers every level bot with the Game: bot subscribed to Game.f44 with the shared cached callback (static of class
    # 2637156, +92 -> +16; call 1667 = Subscribe), then 8216(bot, subscription, bot) ties it to the bot (AddTo). Spawned copies never got this, so the
    # Game's scene-end cleanup never reached them. Do the same for copies (skipped if the cached callback / Game.f44 does not exist yet).
    reg = lambda me: (k(2637156) + ld(0) + ld(92) + ld(16) + st(3)
                      + g(3) + b'\x45\x45' + gg(GAME) + ld(44) + b'\x45\x45\x71' + IF
                      + me + gg(GAME) + ld(44) + g(3) + k(2654608) + ld(0) + call(1667) + me + call(8216) + END)
    wake = b''                                                  # each new character: Stickman.Init like Game.Start does, then WakeUp
    for i in range(256):
        me = gg(CNT + 1 + i)
        wake += (gg(CNT) + c(i) + b'\x4a' + gg(GAME) + b'\x45\x45\x71'
                 + gg(GAME) + b'\x28\x02\x68\x45\x45\x71' + gg(GAME) + b'\x28\x02\x28\x45\x45\x71' + me + b'\x45\x45\x71' + IF
                 + c(2) + gs(FLAG)                                    # FLAG=2 while 6091 runs: it skips the 3 event hooks (see below)
                 + me + gg(GAME) + b'\x28\x02\x68' + gg(GAME) + b'\x28\x02\x28' + c(0) + c(0) + call(6091)
                 + c(0) + gs(FLAG)
                 + (reg(me) if REG else b'')
                 + me + c(0) + call(3619) + END)
    code = (g(0) + c(0) + call(554) + b'\x22' + leb(T) + b'\x45' + IF + orig + END
            + g(T) + c(0) + call(1985) + b'\x22' + leb(N) + c(2) + b'\x48' + IF + orig + END
            + g(N) + c(2) + b'\x6b' + c(16) + b'\x71\x45' + IF + orig + END
            + go(g(1)) + c(0) + call(11981) + b'\x22' + leb(L) + c(3) + b'\x46' + b'\x04\x7f' + c(1) + b'\x05'
            +   g(L) + c(1) + b'\x46\x04\x7f' + c(2) + b'\x05' + c(4) + END + END + st(6)
            + g(N) + c(2) + b'\x6b' + g(6) + b'\x71' + IF + RET + END
            + gg(GAME) + b'\x45' + IF + RET + END
            + b'\x23\x00' + c(16) + b'\x6b\x22' + leb(SP) + b'\x24\x00'
            + g(SP) + child(g(T), 2) + c(0) + call(1494)
            + c(0) + call(1444) + b'\x22' + leb(NOW) + g(SP) + b'\x2a\x02\x00\x93' + b'\x43\x00\x00\x80\x3f\x5d' + IF + restore + RET + END
            + g(SP) + b'\x43' + struct.pack('<f', 1e9) + g(NOW) + g(SP) + b'\x2a\x02\x04\x43' + struct.pack('<f', 7.0) + b'\x5b\x1b\x38\x02\x00' + child(g(T), 2) + g(SP) + c(0) + call(2200)
            + go(child(g(T), 1)) + c(0) + c(0) + call(714)
            + go(child(child(g(T), 0), 0)) + child(g(T), 0) + c(0) + c(0) + call(48198) + st(6)
            + c(0) + gs(CNT) + c(1) + gs(FLAG) + g(6) + c(1) + c(0) + call(714) + c(0) + gs(FLAG)
            + wake
            + restore + END)
    body = leb(2) + leb(5) + b'\x7f' + leb(1) + b'\x7d' + code
    by[3][1] = leb(n3 + 1) + by[3][1][q3:] + leb(types[old - nimp])
    n10, q10 = rleb(by[10][1], 0)
    by[10][1] = leb(n10 + 1) + by[10][1][q10:] + leb(len(body)) + body
    by[9][1] = head + b''.join(leb(f) for f in funcs) + tail
    n10, q = rleb(by[10][1], 0); cs = by[10][1]; bodies = []
    for _ in range(n10): sz, q = rleb(cs, q); bodies.append(cs[q:q + sz]); q += sz
    def prepend(func, ins):
        b = bodies[func - nimp]; k, r = rleb(b, 0)
        for _ in range(k): _, r = rleb(b, r); r += 1
        bodies[func - nimp] = b[:r] + ins + b[r:]
    # v4p: func 6091 (per-bot setup, run by our wake with FLAG=2) calls 20139, whose loop subscribes every limb's event stream. On a runtime
    # copy those subscriptions outlive the scene and the next restart / scene change crashed (memory access out of bounds, usually after the
    # bot died and lost limbs/hat). With FLAG == 2 only that loop is skipped; everything else in 6091/20137/20138/20139 (AI start, game
    # event hooks, the rest of the limb setup) still runs. Level bots (FLAG 0) are untouched.
    b39 = bodies[20139 - nimp]
    plp = g(0) + b'\x28\x02\x10' + b'\x22\x04' + b'\x28\x02\x0c' + c(0) + b'\x4a' + IF
    assert b39.count(plp) == 1, 'func 20139 limb loop not found'
    # v4q: the loop stays ON for copies (it is what wires hits/death/dismember). Only the AddTo(this.f92) registration is skipped while
    # FLAG == 2, so a copy's limb subscriptions are never put in the stickman's disposable container (disposed at teardown).
    add = g(0) + b'\x28\x02\x5c' + b'\x41' + sleb(2654004) + b'\x28\x02\x00' + call(814) + b'\x1a'
    assert b39.count(add) == 1, 'func 20139 AddTo not found'
    PAR = globals().get('LIMB_PARITY')      # None = all limbs; 0/1 = only limbs with index%2==PAR get subscribed on spawned copies (bisect build)
    if PAR is not None:
        st0 = k(2638052) + ld(0) + call(423)
        assert b39.count(st0) == 1, 'loop start not found'
        if PAR == 'z':                   # v4w FIX: every limb subscribed on spawned copies except idx%16 == 4 (the one that crashes teardown)
            cond = gg(FLAG) + c(2) + b'\x47' + g(1) + c(15) + b'\x71' + c(4) + b'\x47' + b'\x72'
        elif PAR in ('e', 'f'):            # v4v: safe set (odd, idx%4==2, idx%8==0) plus idx%16 == 4 ('e') or 12 ('f')
            cond = (gg(FLAG) + c(2) + b'\x47' + g(1) + c(1) + b'\x71' + b'\x72'
                    + g(1) + c(3) + b'\x71' + c(2) + b'\x46' + b'\x72'
                    + g(1) + c(7) + b'\x71' + c(0) + b'\x46' + b'\x72'
                    + g(1) + c(15) + b'\x71' + c(4 if PAR == 'e' else 12) + b'\x46' + b'\x72')
        elif PAR in ('c', 'd'):            # v4u: safe set (odd + idx%4==2) plus idx%8 == 0 ('c') or 4 ('d')
            cond = (gg(FLAG) + c(2) + b'\x47' + g(1) + c(1) + b'\x71' + b'\x72'
                    + g(1) + c(3) + b'\x71' + c(2) + b'\x46' + b'\x72'
                    + g(1) + c(7) + b'\x71' + c(0 if PAR == 'c' else 4) + b'\x46' + b'\x72')
        elif PAR == 'a' or PAR == 'b':     # v4t: all odd limbs + even limbs with index%4 == 0 ('a') or 2 ('b')
            cond = (gg(FLAG) + c(2) + b'\x47' + g(1) + c(1) + b'\x71' + b'\x72'
                    + g(1) + c(3) + b'\x71' + c(0 if PAR == 'a' else 2) + b'\x46' + b'\x72')
        else:
            cond = gg(FLAG) + c(2) + b'\x47' + g(1) + c(1) + b'\x71' + c(PAR) + b'\x46' + b'\x72'
        b39 = b39.replace(st0, cond + IF + st0)
        b39 = b39.replace(add, add + END)
    SKIP_ADDTO = False      # v4r: copies now behave like level bots (loop + AddTo both run)
    bodies[20139 - nimp] = b39
    if SKIP_ADDTO: bodies[20139 - nimp] = b39.replace(add, st(3) + gg(FLAG) + c(2) + b'\x47' + IF + g(3) + add + END)
    prepend(47100, g(0) + gs(GAME) + c(0) + gs(FLAG) + c(0) + gs(CNT))
    off = b''
    for i in range(256):
        off += gg(CNT) + c(i) + b'\x4a' + IF + gg(CNT + 1 + i) + c(0) + call(538) + c(0) + c(0) + call(714) + END
    prepend(47106, off + c(0) + gs(GAME) + c(0) + gs(FLAG) + c(0) + gs(CNT))   # retry / scene reload: forget the old Game so a touch can never use a dead one                             # Game.Start: remember the Game
    cap = b''                                                   # Stickman.Awake: while a copy is switched on, remember its characters
    for i in range(256):
        cap += gg(CNT) + c(i) + b'\x46' + IF + g(0) + gs(CNT + 1 + i) + END
    prepend(46907, gg(FLAG) + c(1) + b'\x46' + IF + cap + gg(CNT) + c(1) + b'\x6a' + gs(CNT) + END)
    by[10][1] = leb(n10) + b''.join(leb(len(b)) + b for b in bodies)
    res = bytearray(d[:8]) + MARK
    for sid, pl in secs: res += bytes([sid]) + leb(len(pl)) + pl
    return bytes(res)

def winpatch(d):
    """Win Block: a Touch Block with child-count bit 32. When a player (layer 3) touches it, the level is won with the game's own
    Game.Finish(true) (func 6089), on the Game remembered by clonepatch (its first added global). Anything else touching it does nothing."""
    MARK = bytes([0]) + leb(7) + leb(6) + b'RHWin2'
    if MARK in d[:64]: return d
    secs = []; p = 8
    while p < len(d):
        sid = d[p]; sz, q = rleb(d, p + 1); secs.append([sid, d[q:q + sz]]); p = q + sz
    by = {a: s for s in secs for a in [s[0]] if a}
    nimp = _imports(d)
    e = by[9][1]; ne, p = rleb(e, 0); assert ne == 1 and e[p] == 0 and e[p + 1] == 0x41
    base, p = rleb(e, p + 2); p += 1
    cnt, p = rleb(e, p); head = e[:p]; funcs = []
    for _ in range(cnt): f, p = rleb(e, p); funcs.append(f)
    tail = e[p:]; old = funcs[5979 - base]
    n3, q3 = rleb(by[3][1], 0); types = []; p = q3
    for _ in range(n3): t, p = rleb(by[3][1], p); types.append(t)
    ng = 0; pl = by[2][1]; n_, q_ = rleb(pl, 0)
    for _ in range(n_):
        l, q_ = rleb(pl, q_); q_ += l; l, q_ = rleb(pl, q_); q_ += l; k = pl[q_]; q_ += 1
        if k == 0: _, q_ = rleb(pl, q_)
        elif k == 3: q_ += 2; ng += 1
        elif k in (1, 2):
            q_ += k == 1; fl, q_ = rleb(pl, q_); _, q_ = rleb(pl, q_)
            if fl & 1: _, q_ = rleb(pl, q_)
        else: _, q_ = rleb(pl, q_ + 1)
    n6, _ = rleb(by[6][1], 0)
    GAME = ng + n6 - 259                                        # clonepatch's first global
    new = nimp + n3; funcs[5979 - base] = new
    COLL = ng + n6                                              # rh_coll (count), COLL+1 = rh_need (0 = no collect goal); exported for the page
    by[6][1] = leb(n6 + 2) + by[6][1][rleb(by[6][1], 0)[1]:] + (b'\x7f\x01\x41\x00\x0b') * 2
    ex = by[7][1]; ne_, pe = rleb(ex, 0)
    by[7][1] = leb(ne_ + 2) + ex[pe:] + bytes([7]) + b'rh_coll' + bytes([3]) + leb(COLL) + bytes([7]) + b'rh_need' + bytes([3]) + leb(COLL + 1)
    g = lambda i: b'\x20' + leb(i); c = lambda v: b'\x41' + leb(v); call = lambda f: b'\x10' + leb(f); gg = lambda i: b'\x23' + leb(i)
    IF, END, RET = b'\x04\x40', b'\x0b', b'\x0f'
    orig = g(0) + g(1) + g(2) + call(old) + RET
    T, N = 3, 4
    code = (g(0) + c(0) + call(554) + b'\x22' + leb(T) + b'\x45' + IF + orig + END
            + g(T) + c(0) + call(1985) + b'\x22' + leb(N) + c(2) + b'\x48' + IF + orig + END
            + g(N) + c(2) + b'\x6b' + c(32) + b'\x71\x45' + IF
            + g(N) + c(2) + b'\x6b' + c(64) + b'\x71\x45' + IF + orig + END
            + g(1) + c(0) + call(538) + c(0) + call(11981) + c(3) + b'\x47' + IF + RET + END
            + gg(GAME) + b'\x45' + IF + RET + END
            + gg(GAME) + b'\x2d\x00\x30\x45' + IF + RET + END
            + g(0) + c(0) + call(538) + c(0) + c(0) + call(714)
            + gg(COLL) + c(1) + b'\x6a' + b'\x24' + leb(COLL)
            + gg(COLL + 1) + c(0) + b'\x4a' + IF + gg(COLL) + gg(COLL + 1) + b'\x4e' + IF + gg(GAME) + c(1) + c(0) + call(6089) + END + END
            + RET + END
            + g(1) + c(0) + call(538) + c(0) + call(11981) + c(3) + b'\x47' + IF + RET + END
            + gg(GAME) + b'\x45' + IF + RET + END
            + gg(GAME) + b'\x2d\x00\x30\x45' + IF + RET + END
            + gg(COLL + 1) + c(0) + b'\x48' + IF + gg(COLL) + c(0) + gg(COLL + 1) + b'\x6b' + b'\x48' + IF + RET + END + END      # need < 0: Win block only works once -need collected
            + gg(GAME) + c(1) + c(0) + call(6089) + END)
    body = leb(1) + leb(2) + b'\x7f' + code
    by[3][1] = leb(n3 + 1) + by[3][1][q3:] + leb(types[old - nimp])
    n10, q10 = rleb(by[10][1], 0)
    by[10][1] = leb(n10 + 1) + by[10][1][q10:] + leb(len(body)) + body
    by[9][1] = head + b''.join(leb(f) for f in funcs) + tail
    res = bytearray(d[:8]) + MARK
    for sid, pl in secs: res += bytes([sid]) + leb(len(pl)) + pl
    return bytes(res)

def gatepatch(d):
    """v4x: ALL Touch-Block triggers (remove / move / resize / spawn / win) do nothing until the game is running: the Game must exist
    (clonepatch's GAME global, set by Game.Start) and its running flag (byte at +48, the same one the Win block checks) must be set.
    Wraps whatever is in table slot 5979 (the outermost trigger callback) in one more function."""
    MARK = bytes([0]) + leb(8) + leb(7) + b'RHGate1'
    if MARK in d[:96]: return d
    secs = []; p = 8
    while p < len(d):
        sid = d[p]; sz, q = rleb(d, p + 1); secs.append([sid, d[q:q + sz]]); p = q + sz
    by = {a: s for s in secs for a in [s[0]] if a}
    nimp = _imports(d)
    e = by[9][1]; ne, p = rleb(e, 0); assert ne == 1 and e[p] == 0 and e[p + 1] == 0x41
    base, p = rleb(e, p + 2); p += 1
    cnt, p = rleb(e, p); head = e[:p]; funcs = []
    for _ in range(cnt): f, p = rleb(e, p); funcs.append(f)
    tail = e[p:]; old = funcs[5979 - base]
    n3, q3 = rleb(by[3][1], 0); types = []; p = q3
    for _ in range(n3): t, p = rleb(by[3][1], p); types.append(t)
    ng = 0; pl = by[2][1]; n_, q_ = rleb(pl, 0)
    for _ in range(n_):
        l, q_ = rleb(pl, q_); q_ += l; l, q_ = rleb(pl, q_); q_ += l; k = pl[q_]; q_ += 1
        if k == 0: _, q_ = rleb(pl, q_)
        elif k == 3: q_ += 2; ng += 1
        elif k in (1, 2):
            q_ += k == 1; fl, q_ = rleb(pl, q_); _, q_ = rleb(pl, q_)
            if fl & 1: _, q_ = rleb(pl, q_)
        else: _, q_ = rleb(pl, q_ + 1)
    n6, _ = rleb(by[6][1], 0)
    GAME = ng + n6 - 259 - 2                                        # clonepatch's first global
    funcs[5979 - base] = nimp + n3
    g = lambda i: b'\x20' + leb(i); call = lambda f: b'\x10' + leb(f); gg = lambda i: b'\x23' + leb(i)
    IF, END, RET = b'\x04\x40', b'\x0b', b'\x0f'
    code = (gg(GAME) + b'\x45' + IF + RET + END                  # no Game yet (level still loading): ignore the touch
            + gg(GAME) + b'\x2d\x00\x30\x45' + IF + RET + END   # Game not running (not started / already finished): ignore the touch
            + g(0) + g(1) + g(2) + call(old) + END)
    body = leb(0) + code
    by[3][1] = leb(n3 + 1) + by[3][1][q3:] + leb(types[old - nimp])
    n10, q10 = rleb(by[10][1], 0)
    by[10][1] = leb(n10 + 1) + by[10][1][q10:] + leb(len(body)) + body
    by[9][1] = head + b''.join(leb(f) for f in funcs) + tail
    res = bytearray(d[:8]) + MARK
    for sid, pl in secs: res += bytes([sid]) + leb(len(pl)) + pl
    return bytes(res)

if __name__ == '__main__':
    open(sys.argv[2], 'wb').write(patch(open(sys.argv[1], 'rb').read()))
