#!/usr/bin/env python3
"""
set_level_limit.py - make the 1 Player level counter run through the ORIGINAL levels (1..120) and then your custom solo maps,
instead of wrapping back to level 1 after the originals.

    python set_level_limit.py GAME_FOLDER --custom-count K --first-scene S

K  = how many custom solo maps you added (they are levels 121..120+K)
S  = scene index of the FIRST custom solo map (the "Solo_NNN" scene made by apply.py; 173 for the first one)
Custom maps must be consecutive scenes S, S+1, ... (apply.py appends them in order).
Re-run any time with new numbers: the first run patches the wasm, later runs only update the numbers.
Only touches assets/*.wasm.unityweb (same wasm, +~150 bytes).
Also patches the OTHER places that used the original level count (120): the win handler, NextLevel, the start-up
check that reset any saved level >= 120 to 1, and the level -> scene mapping of retry/reload (f6089, f47086, f47109, f47106, f20123, f20133).
"""
import sys, os, glob, argparse, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
try:
    import apply as A, ubrotli
except Exception:
    A = ubrotli = None   # browser bundle: patch_wasm_bytes() needs neither

def leb(b, p):
    r = s = 0
    while True:
        x = b[p]; p += 1; r |= (x & 0x7f) << s; s += 7
        if not x & 0x80: return r, p
def enc(n):
    o = bytearray()
    while True:
        x = n & 0x7f; n >>= 7
        if n: o.append(x | 0x80)
        else: o.append(x); return bytes(o)
def sleb2(v):                      # fixed 2-byte signed LEB (0..8191) so later runs can change the numbers in place
    assert 0 <= v <= 8191
    return bytes([(v & 0x7f) | 0x80, (v >> 7) & 0x7f])

ORIG_THRESH = bytes.fromhex('280 25c 280 208 4e'.replace(' ', ''))   # load off=92; load off=8; i32.ge_s   (wrap check)
ORIG_SCENE = bytes.fromhex('20012000 6f 4100 108d15'.replace(' ', ''))  # local.get 1; local.get 0; rem_s; i32.const 0; call 2701
THRESH_PAT = re.compile(rb'\x1a\x41(..)\x4e', re.S)
SCENE_PAT = re.compile(rb'\x20\x01\x20\x01\x41\xf8\x00\x4a\x41(..)\x6c\x6a\x41\x00\x10\x8d\x15', re.S)

def patch_wasm_bytes(w, custom_count, first_scene):
    """w = decompressed wasm bytes -> patched wasm bytes (levels 1..120 originals, then custom_count solo maps = levels 121.., scenes first_scene..)."""
    w = bytes(w)
    assert w[:4] == b'\0asm'
    p = 8; secs = {}
    while p < len(w):
        i = w[p]; hp = p; p += 1; n, p = leb(w, p); secs[i] = (hp, p, n); p += n
    q = secs[2][1]; cnt, q = leb(w, q); nimp = 0
    for _ in range(cnt):
        l, q = leb(w, q); q += l; l, q = leb(w, q); q += l; k = w[q]; q += 1
        if k == 0: _, q = leb(w, q); nimp += 1
        elif k == 1:
            q += 1; f = w[q]; q += 1; _, q = leb(w, q)
            if f & 1: _, q = leb(w, q)
        elif k == 2:
            f = w[q]; q += 1; _, q = leb(w, q)
            if f & 1: _, q = leb(w, q)
        elif k == 3: q += 2
    hp, bp, bn = secs[10]; q = bp; cnt, q = leb(w, q); bodies = []
    for _ in range(cnt):
        sz, q2 = leb(w, q); bodies.append(w[q2:q2 + sz]); q = q2 + sz
    assert q == bp + bn
    # new mutable i32 global "mod_start": added to the level -> scene number, so the page can load a start-position copy of a map
    # while the level counter stays on the map's own number.
    def section(i):
        hp_, bp_, n_ = secs[i]; return w[bp_:bp_ + n_]
    gs = section(6); ng, gp = leb(gs, 0)
    gi = ng                                  # index = imported globals + defined globals
    im = section(2); n_, q_ = leb(im, 0)
    for _ in range(n_):
        l, q_ = leb(im, q_); q_ += l; l, q_ = leb(im, q_); q_ += l; k = im[q_]; q_ += 1
        if k == 0: _, q_ = leb(im, q_)
        elif k in (1, 2):
            if k == 1: q_ += 1
            f_ = im[q_]; q_ += 1; _, q_ = leb(im, q_)
            if f_ & 1: _, q_ = leb(im, q_)
        elif k == 3: q_ += 2; gi += 1
    ADD = b'\x23' + enc(gi) + b'\x6a'
    M = 120 + custom_count + 1          # counter wraps to 1 when it reaches this
    off = first_scene - 121             # counter 121 -> first custom scene
    assert off >= 0
    for f in (47068, 47069):
        b = bodies[f - nimp]
        if f == 47069:                                   # wrap threshold (only the ge_s site)
            if ORIG_THRESH in b: b = b.replace(ORIG_THRESH, b'\x1a\x41' + sleb2(M) + b'\x4e')
            elif THRESH_PAT.search(b): b = THRESH_PAT.sub(lambda m: b'\x1a\x41' + sleb2(M) + b'\x4e', b)
            else: raise SystemExit('wrap threshold pattern not found in f47069')
        new = b'\x20\x01\x20\x01\x41\xf8\x00\x4a\x41' + sleb2(off) + b'\x6c\x6a' + ADD + b'\x41\x00\x10\x8d\x15'
        if ORIG_SCENE in b: b = b.replace(ORIG_SCENE, new)
        elif SCENE_PAT.search(b): b = SCENE_PAT.sub(lambda m: new, b)
        else: raise SystemExit('scene pattern not found in f%d' % f)
        bodies[f - nimp] = b
    # ---- other users of the original level count (field statics+92 -> +8 == 120) ----
    def one(pats, b, name):
        """pats = [(compiled regex or bytes, replacement)] tried in order; exactly one site must be found."""
        for pat, rep in pats:
            if isinstance(pat, bytes):
                if b.count(pat) == 1: return b.replace(pat, rep)
            else:
                ms = pat.findall(b)
                if len(ms) == 1: return pat.sub(lambda m: rep, b)
        raise SystemExit('pattern not found (or ambiguous) in ' + name)
    LOAD = bytes.fromhex('28025c280208')                                 # i32.load off=92 ; i32.load off=8  (= level count)
    CONST_M = b'\x1a\x41' + sleb2(M)                                      # drop ; i32.const M
    # win handler / NextLevel: "level+1 >= count -> 1"
    for f in (6089, 47086):
        bodies[f - nimp] = one([(LOAD + b'\x4e', CONST_M + b'\x4e'), (re.compile(rb'\x1a\x41..\x4e', re.S), CONST_M + b'\x4e')], bodies[f - nimp], 'f%d' % f)
    # start-up check (f47109): saved level >= count (or multiple of it) was reset to 1; use M at both places the count is read
    b = bodies[47109 - nimp]
    b = one([(LOAD + b'\x22\x03\x0b', CONST_M + b'\x22\x03\x0b'), (re.compile(rb'\x1a\x41..\x22\x03\x0b', re.S), CONST_M + b'\x22\x03\x0b')], b, 'f47109/a')
    b = one([(LOAD + b'\x0b\x20\x02\x4a', CONST_M + b'\x0b\x20\x02\x4a'), (re.compile(rb'\x1a\x41..\x0b\x20\x02\x4a', re.S), CONST_M + b'\x0b\x20\x02\x4a')], b, 'f47109/b')
    bodies[47109 - nimp] = b
    # level -> scene (retry / reload paths): was level % 120; now level (+off when level > 120), same as f47068/9. local 0 is a free scratch here.
    MAPS = bytes.fromhex('1a22002000') + b'\x41\xf8\x00\x4a\x41' + sleb2(off) + b'\x6c\x6a' + ADD   # drop count ; tee/get scratch ; level>120 ; *off ; +
    MAPS_RE = re.compile(rb'\x1a\x22\x00\x20\x00\x41\xf8\x00\x4a\x41..\x6c\x6a', re.S)
    for f in (20123, 20133):
        bodies[f - nimp] = one([(LOAD + b'\x6f', MAPS), (MAPS_RE, MAPS)], bodies[f - nimp], 'f%d' % f)
    bodies[47106 - nimp] = one([(b'\x6f', MAPS), (MAPS_RE, MAPS)], bodies[47106 - nimp], 'f47106')
    code = enc(len(bodies)) + b''.join(enc(len(x)) + x for x in bodies)
    out = bytearray(w[:8]); p = 8
    ex = section(7); ne, ep = leb(ex, 0)
    while p < len(w):
        i = w[p]; start = p; p += 1; n, p = leb(w, p); p += n
        if i == 6: body = enc(ng + 1) + gs[gp:] + b'\x7f\x01\x41\x00\x0b'
        elif i == 7: body = enc(ne + 1) + ex[ep:] + enc(9) + b'mod_start\x03' + enc(gi)
        elif i == 10: body = code
        else: out += w[start:p]; continue
        out += bytes([i]) + enc(len(body)) + body
    return bytes(out)

def _run(a):
    game = os.path.abspath(a.game)
    if a.out:
        import shutil
        shutil.copytree(game, a.out); game = os.path.abspath(a.out)
    wp = glob.glob(os.path.join(game, 'assets', '*.wasm.unityweb'))[0]
    w = A.brotli_decompress(open(wp, 'rb').read())
    out = patch_wasm_bytes(w, a.custom_count, a.first_scene)
    open(wp, 'wb').write(ubrotli.compress(out, quality=int(os.environ.get('RH_QUALITY', '9'))))
    print('OK: levels 1..120 are the originals, then %d custom map(s) = levels 121..%d (scenes %d..%d); counter wraps to 1 after level %d.'
          % (a.custom_count, 120 + a.custom_count, a.first_scene, a.first_scene + a.custom_count - 1, 120 + a.custom_count))

def apply(game, custom_count, first_scene, quiet=False):
    class a: pass
    a.game = game; a.custom_count = custom_count; a.first_scene = first_scene; a.out = None
    return _run(a)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('game'); ap.add_argument('--custom-count', type=int, default=1); ap.add_argument('--first-scene', type=int, default=173)
    ap.add_argument('--out', help='write to another folder instead of patching in place')
    return _run(ap.parse_args())

if __name__ == '__main__':
    main()
