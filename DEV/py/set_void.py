"""set_void.py (v2: player check is y < -7; two globals) - make the 'fell into the void' height adjustable.
The game hard-codes `y < -10` in three functions (found by scanning the wasm for `f32.const -10; f32.lt`).
This adds an exported mutable f32 global `mod_void` (default -10) and makes those three places read it.
Same-length byte swap (f32.const = 5 bytes -> global.get + nops), so no function/offset changes.
Page side: Module.asm.mod_void.value = <number>   (default -10).   Re-runnable: does nothing if already patched.
"""
import struct, sys
SITE = b'\x43' + struct.pack('<f', -10.0)          # f32.const -10
LT = (0x5d,)                                        # f32.lt (and f32.lt;i32.eqz in the loop version)

def leb(b, p):
    r = s = 0
    while True:
        x = b[p]; p += 1; r |= (x & 0x7f) << s; s += 7
        if x < 0x80: return r, p
def enc(n):
    o = bytearray()
    while True:
        b = n & 0x7f; n >>= 7
        if n: o.append(b | 0x80)
        else: o.append(b); return bytes(o)

def sections(w):
    p = 8; out = []
    while p < len(w):
        sid = w[p]; p += 1; sz, q = leb(w, p); out.append([sid, bytes(w[q:q + sz])]); p = q + sz
    return out

def patch_wasm_bytes(w, log=print):
    """Adds f32 globals mod_void (default -7: player death check, func 46849) and mod_void2 (default -10: the two getters 46586/46587
    and the loop 46591). Page sets mod_void = V and mod_void2 = V - 3 so both keep their original 3-unit gap."""
    w = bytes(w)
    assert w[:4] == b'\0asm'
    secs = sections(w); byid = {s[0]: s for s in secs}
    ex = byid[7][1]; n, p = leb(ex, 0)
    for _ in range(n):
        l, p = leb(ex, p); nm = ex[p:p + l]; p += l + 1; _, p = leb(ex, p)
        if nm == b'mod_void2': log('mod_void already present'); return w
    im = byid[2][1]; n, p = leb(im, 0); nimp = 0
    for _ in range(n):
        l, p = leb(im, p); p += l; l, p = leb(im, p); p += l; k = im[p]; p += 1
        if k == 0: _, p = leb(im, p)
        elif k == 1: p += 2; _, p = leb(im, p)
        elif k == 2: fl = im[p]; p += 1; _, p = leb(im, p)
        elif k == 3: p += 2; nimp += 1
    g = byid[6][1]; ng, gp = leb(g, 0); i1, i2 = nimp + ng, nimp + ng + 1
    c7, c10 = b'\x43' + struct.pack('<f', -7.0), b'\x43' + struct.pack('<f', -10.0)
    byid[6][1] = enc(ng + 2) + g[gp:] + b'\x7d\x01' + c7 + b'\x0b' + b'\x7d\x01' + c10 + b'\x0b'
    cnt, cp = leb(ex, 0); body = ex[cp:]
    for nm, ix in ((b'mod_void', i1), (b'mod_void2', i2)): body += enc(len(nm)) + nm + b'\x03' + enc(ix)
    byid[7][1] = enc(cnt + 2) + body
    code = bytearray(byid[10][1]); hits = {'7': 0, '10': 0}
    for const, ix, key, off in ((c10, i2, '10', 4), (c7, i1, '7', 12)):
        gget = b'\x23' + enc(ix); pad = b'\x01' * (5 - len(gget)); i = 0
        while True:
            i = code.find(const, i)
            if i < 0: break
            if code[i + 5] == 0x5d and code[i - 3] == 0x2a and code[i - 2] == 0x02 and code[i - 1] == off:
                code[i:i + 5] = gget + pad; hits[key] += 1
            i += 5
    if hits != {'7': 1, '10': 3}: raise RuntimeError('unexpected void checks %r (different game version?)' % hits)
    byid[10][1] = bytes(code)
    out = bytearray(w[:8])
    for sid, body in secs: out += bytes([sid]) + enc(len(body)) + body
    log('void patch: globals %d,%d  checks %r' % (i1, i2, hits))
    return bytes(out)

if __name__ == '__main__':
    src, dst = sys.argv[1], sys.argv[2]
    open(dst, 'wb').write(patch_wasm_bytes(open(src, 'rb').read()))
