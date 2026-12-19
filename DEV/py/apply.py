#!/usr/bin/env python3
"""
apply.py  -  put maps from the Ragdoll Hit level editor into the game (1 Player AND 2 Player).

    python apply.py ragdoll_layouts.json GAME_FOLDER [OUT_FOLDER]

GAME_FOLDER  the folder that contains index.html and assets/   (multi-file build)
OUT_FOLDER   where to write the patched copy (default: GAME_FOLDER + "_patched").
             Your original folder is never modified.
"""
import sys, os, json, struct, math, re, shutil, subprocess, argparse, hashlib

# Donor catalog: editor piece id -> where the game's own copy of that piece lives.
#   level/root : level scene + Transform path id of a pristine instance to copy
#   sx/sy/rot  : the editor's base scale / rotation for that piece (JSON scale and rot are applied on top)
PIECES = {
    'Ball': dict(level=17, root=710, name='Ball', sx=1.0, sy=1.0, rot=0.0),
    'Bamboo': dict(level=81, root=679, name='Bamboo', sx=1.0, sy=1.0, rot=0.0),
    'Barrel': dict(level=21, root=924, name='Barrel', sx=0.5, sy=0.5, rot=0.0),
    'Block.Balance': dict(level=22, root=678, name='Block.Balance', sx=0.6, sy=0.6, rot=0.0),
    'Block.Yellow': dict(level=91, root=747, name='Block', sx=0.92, sy=0.92, rot=0.0),   # the two halves of Block.Column as separate boxes
    'Block.Gray': dict(level=91, root=725, name='Block', sx=0.92, sy=0.92, rot=0.0),
    'Block.Moving': dict(level=57, root=787, name='Block.Moving', sx=1.0, sy=1.0, rot=0.0),
    'Block.Spikes': dict(level=76, root=867, name='Block.Spikes', sx=0.65, sy=0.65, rot=-90.0),
    # Kill block: the spiked block of level 76 with its five spike sprites left out; make_kill gives it a sharp-cornered red
    # body, a Kinematic (anchored) Rigidbody2D, a huge EnvWeapon damage and a deadly collider over the whole body. UNTESTED in the game.
    'Block.Kill': dict(level=76, root=867, name='Block.Spikes', sx=0.65, sy=0.65, rot=0.0, skip=[1191, 1035, 944, 861, 905], kill=True),
    'Cannon': dict(level=111, root=831, name='Cannon', sx=0.8, sy=0.8, rot=0.0),
    'Chain.Platform': dict(level=53, root=674, name='Chain.Platform', sx=1.0, sy=1.0, rot=0.0),
    'Circle.Udder': dict(level=11, root=755, name='Circle.Udder', sx=1.2, sy=1.2, rot=0.0),
    'Grinder': dict(level=3, root=743, name='Grinder', sx=0.5, sy=0.5, rot=0.0),
    'Piston': dict(level=16, root=732, name='Piston', sx=1.0, sy=1.0, rot=90.0),
    'Piston.Pit': dict(level=36, root=747, name='Piston.Pit', sx=1.0, sy=1.0, rot=0.0),
    'Piston.Random': dict(level=56, root=762, name='Piston.Random', sx=0.72, sy=0.72, rot=0.0),
    'Platform': dict(level=23, root=791, name='Platform', sx=0.425, sy=0.425, rot=0.0),
    'Platform.3': dict(level=11, root=710, name='Platform.3', sx=0.5, sy=0.5, rot=0.0),
    'Platform.Mono': dict(level=34, root=698, name='Platform.Mono', sx=0.5, sy=0.6, rot=0.0),
    'Platform.Mono.Chain': dict(level=124, root=1064, name='Platform.Mono.Chain', sx=1.0, sy=1.0, rot=0.0),
    'Rope': dict(level=4, root=681, name='Rope', sx=1.0, sy=1.0, rot=0.0),
    'Rotor': dict(level=29, root=881, name='Rotor', sx=0.5, sy=0.5, rot=0.0),
    'Rotor.Balls': dict(level=116, root=677, name='Rotor.Balls', sx=0.9, sy=0.9, rot=90.0),
    'Rotor.Board': dict(level=105, root=688, name='Rotor.Board', sx=0.3, sy=0.3, rot=0.0),
    'Rotor.Circle': dict(level=42, root=839, name='Rotor.Circle', sx=1.0, sy=1.0, rot=0.0),
    'Rotor.R3': dict(level=48, root=983, name='Rotor.R3', sx=1.0, sy=1.0, rot=0.0),
    'Rotor.Sector': dict(level=84, root=780, name='Rotor.Sector', sx=0.7, sy=0.7, rot=0.0),
    'Rotor.Sector.2': dict(level=92, root=798, name='Rotor.Sector.2', sx=0.5, sy=0.5, rot=0.0),
    'Shuriken': dict(level=8, root=877, name='Shuriken', sx=0.3, sy=0.3, rot=30.0),
    'Stand': dict(level=9, root=920, name='Stand', sx=0.25, sy=0.25, rot=0.0),
    'Tire.Column': dict(level=85, root=680, name='Tire.Column', sx=1.0, sy=1.0, rot=0.0),
    'Track': dict(level=26, root=750, name='Track', sx=1.0, sy=1.0, rot=0.0),
    'Trampoline': dict(level=6, root=645, name='Trampoline', sx=1.0, sy=1.0, rot=0.0),
    'Well': dict(level=112, root=768, name='Well', sx=1.0, sy=1.0, rot=0.0),
    'Wheel': dict(level=16, root=666, name='Wheel', sx=0.55, sy=0.55, rot=0.0),
    'Weapon.Bat': dict(file='sharedassets1.assets', root=3993, name='1.Bat', sx=0.5, sy=0.5, rot=0.0, wake=True),
    'Weapon.Staff': dict(file='sharedassets1.assets', root=4321, name='2.Staff', sx=0.45, sy=0.45, rot=0.0, wake=True),
    'Weapon.Kanabo': dict(file='sharedassets1.assets', root=2557, name='3.Kanabo', sx=0.32, sy=0.32, rot=0.0, wake=True),
    'Weapon.Nunchaku': dict(file='sharedassets1.assets', root=3187, name='4.Nunchaku', sx=0.4, sy=0.4, rot=0.0, wake=True),
    'Weapon.Butterfly': dict(file='sharedassets1.assets', root=4490, name='5.Butterfly', sx=1, sy=1, rot=0.0, wake=True),
    'Weapon.Butcher': dict(file='sharedassets1.assets', root=2638, name='6.Butcher', sx=0.35, sy=0.35, rot=0.0, wake=True),
    'Weapon.Machete': dict(file='sharedassets1.assets', root=4500, name='7.Machete', sx=0.425, sy=0.425, rot=0.0, wake=True),
    'Weapon.Katana': dict(file='sharedassets1.assets', root=2615, name='8.Katana', sx=0.425, sy=0.425, rot=0.0, wake=True),
    'Weapon.Mace': dict(file='sharedassets1.assets', root=4619, name='9.Mace', sx=0.45, sy=0.45, rot=0.0, wake=True),
    'Weapon.Mjolnir': dict(file='sharedassets1.assets', root=2556, name='10.Mjolnir', sx=0.35, sy=0.35, rot=0.0, wake=True),
    'Weapon.Mace.Chain': dict(file='sharedassets1.assets', root=2747, name='11.Mace.Chain', sx=0.4, sy=0.4, rot=0.0, wake=True),
    'Weapon.Sword': dict(file='sharedassets1.assets', root=3167, name='12.Sword', sx=0.5, sy=0.5, rot=0.0, wake=True),
    'Weapon.Sword-Sword': dict(file='sharedassets1.assets', root=3169, name='13.Sword-Sword', sx=0.5, sy=0.5, rot=0.0, wake=True),
    'Weapon.Yari': dict(file='sharedassets1.assets', root=3170, name='14.Yari', sx=0.5, sy=0.5, rot=0.0, wake=True),
    'Weapon.Hammer': dict(file='sharedassets1.assets', root=3767, name='15.Hammer', sx=0.5, sy=0.5, rot=0.0, wake=True),
    'Weapon.Poleaxe': dict(file='sharedassets1.assets', root=3743, name='16.Poleaxe', sx=0.4, sy=0.4, rot=0.0, wake=True),
    'Weapon.Stublade': dict(file='sharedassets1.assets', root=3369, name='17.Stublade', sx=0.5, sy=0.5, rot=0.0, wake=True),
    'Weapon.Decapitator': dict(file='sharedassets1.assets', root=3636, name='18.Decapitator', sx=0.5, sy=0.5, rot=0.0, wake=True),
    'Weapon.Scythe': dict(file='sharedassets1.assets', root=3637, name='19.Scythe', sx=0.5, sy=0.5, rot=0.0, wake=True),
    'Weapon.HolyBlade': dict(file='sharedassets1.assets', root=3323, name='20.HolyBlade', sx=0.35, sy=0.35, rot=0.0, wake=True),
    'Weapon.Knife': dict(file='sharedassets1.assets', root=3766, name='21.Knife', sx=0.35, sy=0.35, rot=0.0, wake=True),
    'Weapon.Ulu': dict(file='sharedassets1.assets', root=2667, name='22.Ulu', sx=0.3, sy=0.3, rot=0.0, wake=True),
    'Weapon.Sai': dict(file='sharedassets1.assets', root=3477, name='23.Sai', sx=0.27, sy=0.27, rot=0.0, wake=True),
    'Weapon.Flailong': dict(file='sharedassets1.assets', root=4284, name='24.Flailong', sx=0.5, sy=0.5, rot=0.0, wake=True),
    'Weapon.Sansetsukon': dict(file='sharedassets1.assets', root=2804, name='25.Sansetsukon', sx=1, sy=1, rot=0.0, wake=True),
    'Weapon.Guandao': dict(file='sharedassets1.assets', root=3168, name='26.Guandao', sx=0.5, sy=0.5, rot=0.0, wake=True),
    'Zipline': dict(level=92, root=775, name='Zipline', sx=1.0, sy=1.0, rot=0.0),
    # --- extra variants taken from the level editor (same donor scene, different size/shape); rot = donor's own
    'Ball v2': dict(level=48, root=861, name='Ball', sx=0.8999999761581421, sy=0.8999999761581421),
    'Ball v3': dict(level=102, root=764, name='Ball', sx=0.800000011920929, sy=0.800000011920929),
    'Ball v4': dict(level=108, root=773, name='Ball', sx=0.699999988079071, sy=0.699999988079071),
    'Bamboo v2': dict(level=114, root=812, name='Bamboo', sx=1.0, sy=1.0),
    'Bamboo v3': dict(level=119, root=769, name='Bamboo', sx=1.350000023841858, sy=1.350000023841858),
    'Bamboo v4': dict(level=119, root=879, name='Bamboo', sx=0.8999999761581421, sy=0.8999999761581421),
    'Block v3': dict(level=8, root=936, name='Block', sx=0.4000000059604645, sy=0.4000000059604645),
    'Block v4': dict(level=68, root=765, name='Block', sx=0.6000000238418579, sy=0.6000000238418579),
    'Block.Balance.Long v2': dict(level=107, root=654, name='Block.Balance.Long', sx=0.800000011920929, sy=0.800000011920929),
    'Block.Spikes v2': dict(level=76, root=867, name='Block.Spikes', sx=0.6499999761581421, sy=0.6499999761581421),
    'Board.Yellow': dict(level=36, root=800, name='Board', sx=1.0, sy=1.0),
    'Board v3': dict(level=97, root=680, name='Board', sx=1.0, sy=1.0),
    'Chain.Platform v2': dict(level=95, root=751, name='Chain.Platform', sx=1.0, sy=1.0),
    'Chain.Platform v3': dict(level=96, root=763, name='Chain.Platform', sx=1.0, sy=1.0),
    'Grinder v2': dict(level=4, root=716, name='Grinder', sx=0.6000000238418579, sy=0.6000000238418579),
    'Grinder v3': dict(level=28, root=787, name='Grinder', sx=0.4000000059604645, sy=0.4000000059604645),
    'Grinder v4': dict(level=115, root=979, name='Grinder', sx=0.699999988079071, sy=0.699999988079071),
    'Piston v3': dict(level=118, root=772, name='Piston', sx=1.2000000476837158, sy=1.2000000476837158),
    'Piston.Pit v2': dict(level=97, root=745, name='Piston.Pit', sx=1.0, sy=1.0),
    'Platform v2': dict(level=46, root=840, name='Platform', sx=0.699999988079071, sy=0.699999988079071),
    'Platform.Mono v2': dict(level=91, root=671, name='Platform.Mono', sx=0.5, sy=0.699999988079071),
    'Platform.Moving v3': dict(level=73, root=680, name='Platform.Moving', sx=1.0, sy=1.0),
    'Platform.Moving v4': dict(level=74, root=726, name='Platform.Moving', sx=1.0, sy=1.0),
    'Rotor v2': dict(level=41, root=767, name='Rotor', sx=1.0, sy=1.0),
    'Rotor v3': dict(level=67, root=866, name='Rotor', sx=0.75, sy=0.75),
    'Rotor.Board v2': dict(level=105, root=688, name='Rotor.Board', sx=0.30000001192092896, sy=0.30000001192092896),
    'Rotor.Sector v2': dict(level=84, root=780, name='Rotor.Sector', sx=0.699999988079071, sy=0.699999988079071),
    'Rotor.Sector v3': dict(level=94, root=723, name='Rotor.Sector', sx=0.5, sy=0.5),
    'Rotor.Sector.2 v2': dict(level=93, root=823, name='Rotor.Sector.2', sx=0.3499999940395355, sy=0.3499999940395355),
    'Stand v2': dict(level=14, root=946, name='Stand', sx=0.25, sy=0.25),
    'Stand v3': dict(level=19, root=1019, name='Stand', sx=0.25, sy=0.25),
    'Stand v4': dict(level=49, root=880, name='Stand', sx=0.25, sy=0.25),
    'Trampoline v2': dict(level=8, root=728, name='Trampoline', sx=1.0, sy=1.0),
    'Trampoline v3': dict(level=37, root=745, name='Trampoline', sx=1.0, sy=1.0),
    'Trampoline v4': dict(level=38, root=760, name='Trampoline', sx=1.0, sy=1.0),
    'Well v2': dict(level=113, root=745, name='Well', sx=1.0, sy=1.0),
    'Wheel v2': dict(level=16, root=666, name='Wheel', sx=0.550000011920929, sy=0.550000011920929),
    # --- added later: the whole spiked piston from level 79 (Block + Shield with two Block.Spikes + Reactor; donor angle -90 kept)
    #     and level 103's platform with its rope (rope = companion object, offset/angle relative to the platform)
    'Piston.Spikes': dict(level=79, root=767, name='Piston.Move', sx=1.2, sy=1.2),
    'Rope.Platform': {'level': 103, 'root': 706, 'name': 'Platform', 'sx': 0.425, 'sy': 0.425, 'rot': 0.0,
                      'with': [{'root': 681, 'name': 'Rope', 'dx': -2.176, 'dy': -0.75, 'sx': 1.0, 'sy': 1.0, 'rot': 15.0}]},
}

PVP_SLOTS = [169, 168, 167, 166]
SP_DEFAULT = list(range(119, 0, -1))
SP_SKIP_NAMES = ('Game', 'Stickman.Bot')

def brotli_decompress(buf):
    try:
        import brotli
        return brotli.decompress(buf)
    except ImportError:
        pass
    try:
        p = subprocess.run(['node', '-e',
            "const z=require('zlib');const c=[];process.stdin.on('data',d=>c.push(d)).on('end',()=>"
            "process.stdout.write(z.brotliDecompressSync(Buffer.concat(c))))"],
            input=buf, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True)
        return p.stdout
    except Exception as e:
        raise SystemExit("The game data is brotli-compressed. Install the decoder with  pip install brotli  "
                         "(or install Node.js) and run again.\n(" + str(e) + ")")

def lz4_block(src, usize):
    try:                                   # in the browser the page's own JavaScript unpacks this, many times faster than Python
        from js import rhLz4
        from pyodide.ffi import to_js
    except ImportError: pass
    else: return rhLz4(to_js(src), usize).to_py().tobytes()
    out = bytearray(); i = 0; n = len(src)
    while i < n:
        t = src[i]; i += 1
        ll = t >> 4
        if ll == 15:
            while True:
                b = src[i]; i += 1; ll += b
                if b != 255: break
        out += src[i:i + ll]; i += ll
        if i >= n: break
        off = src[i] | (src[i + 1] << 8); i += 2
        ml = t & 15
        if ml == 15:
            while True:
                b = src[i]; i += 1; ml += b
                if b != 255: break
        ml += 4
        s = len(out) - off
        if off >= ml: out += out[s:s + ml]
        else:
            chunk = bytes(out[s:]); out += (chunk * (ml // off + 1))[:ml]
    return bytes(out)

class WebData:
    MAGIC = b'UnityWebData1.0\0'
    def __init__(self, raw):
        assert raw.startswith(self.MAGIC), 'not a UnityWebData file'
        head = struct.unpack_from('<I', raw, 16)[0]; q = 20; self.entries = []
        while q < head:
            off, ln, nl = struct.unpack_from('<III', raw, q)
            name = raw[q + 12:q + 12 + nl].decode(); q += 12 + nl
            self.entries.append([name, raw[off:off + ln]])
    def dump(self):
        head = 20 + sum(12 + len(n.encode()) for n, _ in self.entries)
        out = bytearray(self.MAGIC + struct.pack('<I', head)); off = head; ents = bytearray()
        for n, b in self.entries:
            nb = n.encode(); ents += struct.pack('<III', off, len(b), len(nb)) + nb; off += len(b)
        return b''.join([bytes(out), bytes(ents)] + [b for _, b in self.entries])      # one join = one big copy (low memory)
    def get(self, name):
        for e in self.entries:
            if e[0] == name: return e
        raise KeyError(name)

def _cstr(d, p):
    e = d.index(b'\0', p); return d[p:e].decode(), e + 1

class UnityFS:
    def __init__(self, d):
        self.d = d
        sig, p = _cstr(d, 0); assert sig == 'UnityFS'
        self.ver = struct.unpack_from('>I', d, p)[0]; p += 4
        _, p = _cstr(d, p); _, p = _cstr(d, p)
        self.hdr_end_fields = p
        self.size, csz, usz, self.flags = struct.unpack_from('>qIII', d, p); p += 20
        if self.ver >= 7: p = (p + 15) & ~15
        self.data_start = p
        assert self.flags & 0x80, 'unsupported UnityFS layout (block info not at end)'
        bi = d[len(d) - csz:]
        comp = self.flags & 0x3f
        assert comp in (0, 2, 3), 'unsupported block info compression'
        info = bi if comp == 0 else lz4_block(bi, usz)
        self.hash16 = info[:16]; o = 16
        nb = struct.unpack_from('>I', info, o)[0]; o += 4
        self.blocks = []; q = self.data_start
        for _ in range(nb):
            u, c, f = struct.unpack_from('>IIH', info, o); o += 10
            self.blocks.append([u, c, f, memoryview(d)[q:q + c]]); q += c      # zero-copy views (the tablet browser runs low on memory)
        nn = struct.unpack_from('>I', info, o)[0]; o += 4
        self.nodes = []
        for _ in range(nn):
            off, sz, fl = struct.unpack_from('>qqI', info, o); o += 20
            nm, o = _cstr(info, o); self.nodes.append([nm, off, sz, fl])
        self._stream = None
    def stream(self):
        if self._stream is None:
            out = bytearray()
            for u, c, f, raw in self.blocks:
                cm = f & 0x3f
                if cm == 0: out += raw
                elif cm in (2, 3): out += lz4_block(raw, u)
                else: raise SystemExit('unsupported block compression %d' % cm)
            self._stream = out
        return self._stream
    def node(self, name):
        for n in self.nodes:
            if n[0] == name: return n
        raise KeyError(name)
    def _block(self, i):
        """Decompress ONE 128 KB block on demand (the whole stream is ~165 MB, far too much for a tablet; a build touches only a few files)."""
        c = self._bcache.get(i)
        if c is None:
            u, _, f, raw = self.blocks[i]; cm = f & 0x3f
            if cm == 0: c = bytes(raw)
            elif cm in (2, 3): c = lz4_block(bytes(raw), u)
            else: raise SystemExit('unsupported block compression %d' % cm)
            if len(self._bcache) > 24: self._bcache.pop(next(iter(self._bcache)))
            self._bcache[i] = c
        return c
    def read(self, name):
        n = self.node(name); a, z = n[1], n[1] + n[2]
        if not hasattr(self, '_starts'):
            self._bcache = {}; self._starts = []; t = 0
            for blk in self.blocks: self._starts.append(t); t += blk[0]
        import bisect
        i = max(0, bisect.bisect_right(self._starts, a) - 1); out = bytearray()
        while i < len(self.blocks) and self._starts[i] < z:
            c = self._block(i); st = self._starts[i]
            out += c[max(a - st, 0):z - st]; i += 1
        return bytes(out)
    def dump(self, replaced, added=()):
        old_len = sum(b[0] for b in self.blocks)
        blocks = [list(b) for b in self.blocks]
        nodes = [list(n) for n in self.nodes]
        for nm, data, fl in added:                      # brand-new files (e.g. a new level scene)
            nodes.append([nm, 0, 0, fl]); replaced = dict(replaced); replaced[nm] = data
        extra = bytearray(); CH = 1 << 17
        for n in nodes:
            if n[0] in replaced:
                data = replaced[n[0]]
                pad = (-(old_len + len(extra))) & 15
                extra += b'\0' * pad
                n[1] = old_len + len(extra); n[2] = len(data); extra += data
        for i in range(0, len(extra), CH):
            c = bytes(extra[i:i + CH]); blocks.append([len(c), len(c), 0, c])
        info = bytearray(self.hash16 + struct.pack('>I', len(blocks)))
        for u, c, f, _ in blocks: info += struct.pack('>IIH', u, c, f)
        info += struct.pack('>I', len(nodes))
        for nm, off, sz, fl in nodes: info += struct.pack('>qqI', off, sz, fl) + nm.encode() + b'\0'
        flags = (self.flags & ~0x3f)
        blen = sum(len(b[3]) for b in blocks)
        head_fields = self.d[:self.hdr_end_fields]
        total = self.data_start + blen + len(info)
        hdr = bytearray(head_fields + struct.pack('>qIII', total, len(info), len(info), flags))
        hdr += b'\0' * (self.data_start - len(hdr))
        return b''.join([bytes(hdr)] + [b[3] for b in blocks] + [bytes(info)])

class R:
    def __init__(s, d, p=0): s.d = d; s.p = p
    def i32(s): v = struct.unpack_from('<i', s.d, s.p)[0]; s.p += 4; return v
    def u32(s): v = struct.unpack_from('<I', s.d, s.p)[0]; s.p += 4; return v
    def i64(s): v = struct.unpack_from('<q', s.d, s.p)[0]; s.p += 8; return v
    def u8(s): v = s.d[s.p]; s.p += 1; return v
    def u16(s): v = struct.unpack_from('<H', s.d, s.p)[0]; s.p += 2; return v
    def cstr(s):
        e = s.d.index(b'\0', s.p); v = s.d[s.p:e].decode(); s.p = e + 1; return v
    def align(s, n=4): s.p = (s.p + n - 1) & ~(n - 1)

class Obj:
    __slots__ = ('pid', 'ti', 'body', 'abs')
    def __init__(s, pid, ti, body): s.pid = pid; s.ti = ti; s.body = body; s.abs = 0

class SF:
    """A Unity serialized file (scene / assets) without type trees (Unity 2022, format 22)."""
    def __init__(self, d, bodies=True):
        self.prefix = d[:48]
        meta_size, fsize, doff = struct.unpack_from('>Iqq', d, 20)
        assert struct.unpack_from('>I', d, 8)[0] == 22 and d[16] == 0, 'unexpected serialized file version'
        r = R(d, 48)
        self.uver = r.cstr(); self.target = r.i32(); self.tt = r.u8()
        assert self.tt == 0, 'file has type trees (unexpected)'
        self.types = []
        for _ in range(r.i32()):
            s = r.p; cid = r.i32(); r.u8(); si = r.u16()
            if cid == 114: r.p += 16
            r.p += 16
            self.types.append(bytearray(d[s:r.p]))
        self.objs = []
        for _ in range(r.i32()):
            r.align(4); pid = r.i64(); st = r.i64(); sz = r.u32(); ti = r.i32()
            self.objs.append(Obj(pid, ti, d[doff + st:doff + st + sz] if bodies else None)); self.objs[-1].abs = doff + st
        self.scripts = [(r.i32(), r.i64()) for _ in range(r.i32())]
        self.ext = []
        for _ in range(r.i32()):
            s = r.p; r.cstr(); r.p += 16; r.i32(); name = r.cstr()
            self.ext.append([name, d[s:r.p]])
        self.tail = d[r.p:48 + meta_size]
        self._idx = None
    def tcid(self, ti): return struct.unpack_from('<i', self.types[ti], 0)[0]
    def tsi(self, ti): return struct.unpack_from('<H', self.types[ti], 5)[0]
    def cid(self, o): return self.tcid(o.ti)
    def index(self):
        if self._idx is None: self._idx = {o.pid: o for o in self.objs}
        return self._idx
    def invalidate(self): self._idx = None
    def next_pid(self): return max(o.pid for o in self.objs) + 1
    def dump(self):
        m = bytearray(self.uver.encode() + b'\0' + struct.pack('<i', self.target) + bytes([self.tt]))
        m += struct.pack('<i', len(self.types))
        for t in self.types: m += t
        m += struct.pack('<i', len(self.objs))
        data = bytearray(); ents = []
        for o in self.objs:
            data += b'\0' * ((-len(data)) & 7)
            ents.append((o.pid, len(data), len(o.body), o.ti)); data += o.body
        for pid, st, sz, ti in ents:
            m += b'\0' * ((-(48 + len(m))) & 3)
            m += struct.pack('<qqIi', pid, st, sz, ti)
        m += struct.pack('<i', len(self.scripts))
        for a, b in self.scripts: m += struct.pack('<iq', a, b)
        m += struct.pack('<i', len(self.ext))
        for _, raw in self.ext: m += raw
        m += self.tail
        doff = (48 + len(m) + 15) & ~15
        data += b'\0' * ((-len(data)) & 7)
        fsize = doff + len(data)
        pre = bytearray(self.prefix)
        pre[20:24] = struct.pack('>I', len(m)); pre[24:32] = struct.pack('>q', fsize); pre[32:40] = struct.pack('>q', doff)
        return bytes(pre) + bytes(m) + b'\0' * (doff - 48 - len(m)) + bytes(data)

def go_parse(b):
    r = R(b); n = r.i32(); comps = []
    for _ in range(n): comps.append((r.i32(), r.i64()))
    layer = r.u32(); l = r.i32(); name = b[r.p:r.p + l].decode('utf8', 'replace'); r.p += l; r.align(4)
    active_off = r.p + 2                      # after u16 tag
    return dict(comps=comps, name=name, active_off=active_off)

def tr_parse(b):
    go = struct.unpack_from('<iq', b, 0)
    q = struct.unpack_from('<4f', b, 12); pos = struct.unpack_from('<3f', b, 28); sc = struct.unpack_from('<3f', b, 40)
    n = struct.unpack_from('<i', b, 52)[0]
    ch = [struct.unpack_from('<iq', b, 56 + 12 * i) for i in range(n)]
    fa = struct.unpack_from('<iq', b, 56 + 12 * n)
    return dict(go=go, q=q, pos=pos, sc=sc, children=ch, father=fa, n=n)

def tr_set(o, pos=None, sc=None, q=None, father=None):
    b = bytearray(o.body)
    if q is not None: struct.pack_into('<4f', b, 12, *q)
    if pos is not None: struct.pack_into('<3f', b, 28, *pos)
    if sc is not None: struct.pack_into('<3f', b, 40, *sc)
    if father is not None:
        n = struct.unpack_from('<i', b, 52)[0]; struct.pack_into('<iq', b, 56 + 12 * n, 0, father)
    o.body = bytes(b)

def zrot(deg):
    a = math.radians(deg) / 2; return (0.0, 0.0, math.sin(a), math.cos(a))
def zdeg(q): return math.degrees(2 * math.atan2(q[2], q[3]))

class Scene:
    def __init__(self, sf):
        self.sf = sf; self.by = sf.index()
        self.go_of = {}; self.tr = {}; self.rect = set()
        for o in sf.objs:
            c = sf.cid(o)
            if c == 1: self.go_of[o.pid] = go_parse(o.body)
            elif c in (4, 224):                       # Transform / RectTransform (same leading layout)
                self.tr[o.pid] = tr_parse(o.body)
                if c == 224: self.rect.add(o.pid)
    def name_of_tr(self, t): return self.go_of[self.tr[t]['go'][1]]['name']
    def roots(self): return [t for t, v in self.tr.items() if v['father'][1] == 0 and t not in self.rect]
    def children(self, t): return [c[1] for c in self.tr[t]['children'] if c[1] in self.tr]
    def find_root(self, name):
        for t in self.roots():
            if self.name_of_tr(t) == name: return t
    def kid(self, t, name):
        for c in self.children(t):
            if self.name_of_tr(c) == name: return c
    def subtree(self, t):
        gos, trs, comps = [], [], []
        def walk(x):
            v = self.tr[x]; g = v['go'][1]; trs.append(x); gos.append(g)
            for c in self.go_of[g]['comps']:
                if c[1] != x: comps.append(c[1])
            for c in v['children']: walk(c[1])
        walk(t); return gos, trs, comps
    def delete_subtree(self, t):
        gos, trs, comps = self.subtree(t); dead = set(gos) | set(trs) | set(comps)
        self.sf.objs = [o for o in self.sf.objs if o.pid not in dead]
        for p in trs: self.tr.pop(p, None); self.rect.discard(p)
        for p in gos: self.go_of.pop(p, None)
        self.sf.invalidate(); self.by = self.sf.index()
    def set_active(self, t, flag):
        g = self.tr[t]['go'][1]; o = self.by[g]; b = bytearray(o.body)
        b[self.go_of[g]['active_off']] = 1 if flag else 0; o.body = bytes(b)

class Game:
    def __init__(self, root):
        self.root = root
        self.assets = os.path.join(root, 'assets')
        cands = [f for f in os.listdir(self.assets) if f.endswith('.data.unityweb')]
        if not cands: raise SystemExit('No *.data.unityweb found in ' + self.assets)
        self.data_path = os.path.join(self.assets, cands[0])
        raw = open(self.data_path, 'rb').read()
        if not raw.startswith(WebData.MAGIC):
            print('  unpacking brotli data file ...'); raw = brotli_decompress(raw)
        self.web = WebData(raw); del raw
        self.fs = UnityFS(self.web.get('data.unity3d')[1])
        self._sf = {}; self._cls = {}; self._donors = {}; self.added_nodes = []; self.added_names = []
    def sf(self, name):
        if name not in self._sf: self._sf[name] = SF(self.fs.read(name))
        return self._sf[name]
    def scene_count(self):
        return len(self.build_paths()[1])
    def build_paths(self):
        """(SF of globalgamemanagers, list of scene paths, BuildSettings object, offset where the list ends)"""
        if not hasattr(self, '_ggm'):
            sf = SF(self.fs.read('globalgamemanagers'))
            o = [x for x in sf.objs if sf.cid(x) == 141][0]
            n = struct.unpack_from('<i', o.body, 0)[0]; p = 4; paths = []
            for _ in range(n):
                l = struct.unpack_from('<I', o.body, p)[0]
                paths.append(o.body[p + 4:p + 4 + l].decode()); p = (p + 4 + l + 3) & ~3
            self._ggm = (sf, paths, o, p)
        return self._ggm
    def add_scene(self, template, label):
        """Append a NEW scene (a copy of the pristine level `template`) to the game. Returns its level number."""
        sf, paths, o, end = self.build_paths()
        idx = len(paths); name = 'level%d' % idx
        tsf = SF(self.fs.read('level%d' % template))
        self._sf[name] = tsf
        shared = self.fs.read('sharedassets%d.assets' % template)
        fl = self.fs.node('level%d' % template)[3]
        self.added_nodes.append(['sharedassets%d.assets' % idx, shared, self.fs.node('sharedassets%d.assets' % template)[3]])
        self.added_names.append(name)
        self.added_nodes.append([name, b'', fl])           # the scene file itself must be added to the bundle too (filled in by main)
        path = ('Assets/Levels/%s_%d.unity' % (label, idx)).encode()
        b = bytearray(o.body)
        ins = struct.pack('<I', len(path)) + path + b'\0' * ((-len(path)) & 3)
        b[end:end] = ins; struct.pack_into('<i', b, 0, len(paths) + 1)
        o.body = bytes(b)
        paths.append(path.decode()); self._ggm = (sf, paths, o, end + len(ins))
        return idx
    def donor(self, name):
        """(SF, Scene) of an untouched copy of a level. Kept apart from sf() so that donors never see
        edits made to a level that is itself being patched."""
        if name not in self._donors:
            sf = SF(self.fs.read(name)); self._donors[name] = (sf, Scene(sf))
        return self._donors[name]
    def ext_class(self, name, pid):
        if name not in self._cls:
            if name == 'Library/unity default resources':
                d = self.web.get('Resources/unity_default_resources')[1]
            else:
                d = self.fs.read(name)
            self._cls[name] = {o.pid: o_cid for o, o_cid in
                               ((o, SFT.cid_of(s, o)) for s in [SF(d, bodies=False)] for o in s.objs)}
        return self._cls[name].get(pid)

class SFT:
    @staticmethod
    def cid_of(sf, o): return sf.cid(o)

SKIP_EXT_CLASSES = {1, 4, 198, 223, 224}
EXT_WHITELIST = {213, 21, 62, 28, 83, 128}

def find_or_add_ext(dst, name, raw):
    for i, (n, _) in enumerate(dst.ext):
        if n == name: return i + 1
    dst.ext.append([name, raw]); return len(dst.ext)

def map_type(dst, src, ti):
    t = src.types[ti]; cid = struct.unpack_from('<i', t, 0)[0]
    if cid != 114:
        for i, x in enumerate(dst.types):
            if struct.unpack_from('<i', x, 0)[0] == cid: return i
        dst.types.append(bytearray(t)); return len(dst.types) - 1
    si = struct.unpack_from('<H', t, 5)[0]
    sidx, spid = src.scripts[si]
    key = (src.ext[sidx - 1][0] if sidx > 0 else '', spid)
    dsi = None
    for i, (a, b) in enumerate(dst.scripts):
        if b == spid and (dst.ext[a - 1][0] if a > 0 else '') == key[0]: dsi = i; break
    if dsi is None:
        a = find_or_add_ext(dst, key[0], src.ext[sidx - 1][1]) if sidx > 0 else 0
        dst.scripts.append((a, spid)); dsi = len(dst.scripts) - 1
    hash16 = bytes(t[7:23])
    for i, x in enumerate(dst.types):
        if struct.unpack_from('<i', x, 0)[0] == 114 and struct.unpack_from('<H', x, 5)[0] == dsi: return i
    n = bytearray(t); struct.pack_into('<H', n, 5, dsi); dst.types.append(n); return len(dst.types) - 1

def _game_mb(sf_, sc_):
    for r in sc_.roots():
        if sc_.name_of_tr(r) in ('Game', 'Game.PvP'):
            for c in sc_.go_of[sc_.tr[r]['go'][1]]['comps']:
                if sf_.cid(sc_.by[c[1]]) == 114: return c[1]
    return None

def clone_subtree(game, dst_name, dst, dscene, src_name, src, sscene, root_tr, warn, skip=()):
    roots = list(root_tr) if isinstance(root_tr, (list, tuple)) else [root_tr]
    gos, trs, comps = [], [], []
    for r_ in roots:
        a_, b_, c_ = sscene.subtree(r_); gos += a_; trs += b_; comps += c_
    if skip:                                # leave out some sub-objects (e.g. a duplicate spike bar)
        dead = set()
        for r_ in skip:
            a_, b_, c_ = sscene.subtree(r_); dead |= set(a_) | set(b_) | set(c_)
        gos = [x for x in gos if x not in dead]; trs = [x for x in trs if x not in dead]; comps = [x for x in comps if x not in dead]
    gsrc = _game_mb(src, sscene); gdst = _game_mb(dst, dscene) if src is not dst else None
    same_file = src is dst
    nxt = dst.next_pid(); pmap = {}
    for p in gos + trs + comps: pmap[p] = nxt; nxt += 1
    sset = set(pmap)
    shared = src_name if src_name.endswith('.assets') else None   # donor is a shared asset file (weapon prefabs)
    def shared_ref():
        for n_ in range(1, 130):
            for nm_, raw_ in game.sf('level%d' % n_).ext:
                if nm_.split('/')[-1] == shared: return find_or_add_ext(dst, nm_, raw_)
        raise RuntimeError('no reference to %s found' % shared)
    extmap = {}
    def fmap(f):
        if f not in extmap:
            n, raw = src.ext[f - 1]; extmap[f] = find_or_add_ext(dst, n, raw)
        return extmap[f]
    new = []
    for p in gos + trs + comps:
        so = sscene.by[p]; b = bytearray(so.body); cid = src.cid(so)
        if cid == 1:
            n = struct.unpack_from('<i', b, 0)[0]
            for i in range(n):
                f, q = struct.unpack_from('<iq', b, 4 + 12 * i)
                struct.pack_into('<iq', b, 4 + 12 * i, 0, pmap.get(q, q))
        elif cid in (4, 224):
            struct.pack_into('<iq', b, 0, 0, pmap[struct.unpack_from('<q', b, 4)[0]])
            n = struct.unpack_from('<i', b, 52)[0]
            kids = [struct.unpack_from('<q', b, 60 + 12 * i)[0] for i in range(n)]
            if any(q not in pmap for q in kids):           # drop skipped children from the child list
                kept = [q for q in kids if q in pmap]
                b = bytearray(bytes(b[:52]) + struct.pack('<i', len(kept)) + b''.join(struct.pack('<iq', 0, q) for q in kept) + bytes(b[56 + 12 * n:]))
                n = len(kept)
            for i in range(n):
                q = struct.unpack_from('<q', b, 60 + 12 * i)[0]
                struct.pack_into('<iq', b, 56 + 12 * i, 0, pmap[q])
            fo = 56 + 12 * n; q = struct.unpack_from('<q', b, fo + 4)[0]
            struct.pack_into('<iq', b, fo, 0, pmap.get(q, 0) if q else 0)
        else:
            q = struct.unpack_from('<q', b, 4)[0]
            struct.pack_into('<iq', b, 0, 0, pmap.get(q, q))
            if cid not in (198, 223, 224):
                i = 12
                while i + 12 <= len(b):
                    f, q = struct.unpack_from('<iq', b, i)
                    hit = False
                    if f == 0 and q in pmap:
                        struct.pack_into('<q', b, i + 4, pmap[q]); hit = True
                    elif shared and f == 0 and q not in sset and q in sscene.by and src.cid(sscene.by[q]) in (21, 62, 213, 83):
                        struct.pack_into('<iq', b, i, shared_ref(), q); hit = True   # sprite / material stays in the shared file
                    elif f == 0 and gdst and q == gsrc:      # link to the level's Game script -> this scene's Game / Game.PvP script
                        struct.pack_into('<q', b, i + 4, gdst); hit = True
                    elif f == 0 and q > 16 and q < (1 << 31) and q not in sset and q in sscene.by and not same_file \
                            and ((cid == 114 and i >= 32) or src.cid(sscene.by[q]) == 50):
                        # link to something outside the piece (another script, a GameObject, the Rigidbody a joint
                        # was attached to ...). That pid means something else in the target level -> make it null.
                        if shared and os.environ.get('RH_DBG'): print('NULLED', src_name, 'cid', cid, 'off', i, 'q', q, 'tgt cid', src.cid(sscene.by[q]), file=sys.stderr)
                        struct.pack_into('<q', b, i + 4, 0); hit = True
                    elif f > 0 and not same_file and 0 < q < (1 << 31) and f <= len(src.ext):
                        n_ext = src.ext[f - 1][0]
                        c2 = game.ext_class(n_ext, q)
                        if c2 is not None and (c2 in EXT_WHITELIST or (cid == 114 and c2 == 50) or (cid == 114 and i == 16 and c2 == 115)):
                            struct.pack_into('<i', b, i, fmap(f)); hit = True
                    i += 12 if hit else 4
        new.append(Obj(pmap[p], map_type(dst, src, so.ti) if not same_file else so.ti, bytes(b)))
    dst.objs.extend(new); dst.invalidate()
    dscene.by = dst.index()
    for o in new:
        c = dst.cid(o)
        if c == 1: dscene.go_of[o.pid] = go_parse(o.body)
        elif c in (4, 224):
            dscene.tr[o.pid] = tr_parse(o.body)
            if c == 224: dscene.rect.add(o.pid)
    game._pmap = pmap
    return pmap[roots[0]]

# Spin direction: these two MonoBehaviour scripts (external pathIDs) end with a float = angular speed in deg/s;
# its sign is the spin direction (52: Rotor/Wheel/Grinder/Rotor.Circle/R3/Board/Circle.Udder/Track.Roller; 373: motor-driven Rotor.Sector/.2/Balls).
# A mirrored (flipped) piece must spin the other way, but a negative scale does not do that by itself.
SPIN_SCRIPTS = (52, 373)

def reverse_spin(dscene, t):
    for pid in dscene.subtree(t)[2]:
        o = dscene.by.get(pid)
        if o is None or dscene.sf.cid(o) != 114 or len(o.body) != 48: continue
        f, path = struct.unpack_from('<iq', o.body, 16)
        if f > 0 and path in SPIN_SCRIPTS:
            v = struct.unpack_from('<f', o.body, 44)[0]
            if v: b = bytearray(o.body); struct.pack_into('<f', b, 44, -v); o.body = bytes(b)

def free_spin_limits(dscene, t):
    """Some donor rotors (Rotor.Sector v3 = small red rotor) ship their hinge with angle limits ON at 0..0, which locks them solid."""
    for pid in dscene.subtree(t)[2]:
        o = dscene.by.get(pid)
        if o is not None and dscene.sf.cid(o) == 114 and len(o.body) == 48 and o.body[12] == 0:
            f_, path_ = struct.unpack_from('<iq', o.body, 16)     # the spin script ships DISABLED in some donors (Rotor.Sector v3): switch it on
            if f_ > 0 and path_ in SPIN_SCRIPTS: b = bytearray(o.body); b[12] = 1; o.body = bytes(b)
        if o is None or dscene.sf.cid(o) != 233 or len(o.body) < 88: continue
        if struct.unpack_from('<i', o.body, 76)[0] and struct.unpack_from('<ff', o.body, 80) == (0.0, 0.0):
            b = bytearray(o.body); struct.pack_into('<i', b, 76, 0); o.body = bytes(b)

def png_rgba(data):
    """Decode an 8-bit, non-interlaced RGB/RGBA PNG (what the editor's canvas writes). Returns w, h, rows bottom-up."""
    import zlib
    if data[:8] != b'\x89PNG\r\n\x1a\n': raise ValueError('not a PNG')
    p = 8; idat = b''
    while p < len(data):
        n = struct.unpack_from('>I', data, p)[0]; tag = data[p + 4:p + 8]; body = data[p + 8:p + 8 + n]; p += n + 12
        if tag == b'IHDR': w, h, depth, ctype, _, _, inter = struct.unpack('>IIBBBBB', body)
        elif tag == b'IDAT': idat += body
    if depth != 8 or ctype not in (2, 6) or inter or w > 2048 or h > 2048: raise ValueError('unsupported PNG')
    bpp = 4 if ctype == 6 else 3; stride = w * bpp; raw = zlib.decompress(idat); prev = bytearray(stride); rows = []; i = 0
    for _ in range(h):
        f = raw[i]; cur = bytearray(raw[i + 1:i + 1 + stride]); i += stride + 1
        if f == 1:
            for x in range(bpp, stride): cur[x] = (cur[x] + cur[x - bpp]) & 255
        elif f == 2:
            for x in range(stride): cur[x] = (cur[x] + prev[x]) & 255
        elif f == 3:
            for x in range(stride): cur[x] = (cur[x] + (((cur[x - bpp] if x >= bpp else 0) + prev[x]) >> 1)) & 255
        elif f == 4:
            for x in range(stride):
                a = cur[x - bpp] if x >= bpp else 0; b = prev[x]; c = prev[x - bpp] if x >= bpp else 0
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                cur[x] = (cur[x] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        prev = cur
        if bpp == 4: rows.append(bytes(cur))
        else:
            out = bytearray(b'\xff' * (w * 4))
            for k in range(3): out[k::4] = cur[k::3]
            rows.append(bytes(out))
    return w, h, b''.join(reversed(rows))

def _align(b): return b + b'\0' * (-len(b) & 3)

def _texture(tpl, w, h, pix):
    """A Texture2D (uncompressed RGBA32) built from an existing one."""
    n = struct.unpack_from('<i', tpl, 0)[0]; p = (4 + n + 3) & ~3
    head = bytearray(tpl[p:p + 88])
    struct.pack_into('<iiIiii', head, 8, w, h, len(pix), 0, 4, 1)          # size, bytes, mips stripped, format, mip count
    struct.pack_into('<iii', head, 68, 1, 1, 1)                            # clamp
    name = struct.pack('<i', 5) + _align(b'RHImg')
    return name + bytes(head) + struct.pack('<i', 0) + struct.pack('<I', len(pix)) + _align(pix) + bytes(16)

def _sprite(tpl, w, h, ppu, tex_pid):
    """A full-rectangle Sprite patched from the game's 'Stick' sprite (also a 5-letter name, so offsets match)."""
    b = bytearray(tpl)
    b[4:9] = b'RHImg'
    struct.pack_into('<4f', b, 12, 0, 0, w, h)
    struct.pack_into('<f', b, 52, ppu)
    b[72:88] = os.urandom(16)                                             # unique render data key
    struct.pack_into('<iq', b, 112, 0, tex_pid)
    x, y = w / ppu / 2, h / ppu / 2
    vd = b.index(struct.pack('<3f', -2.51, 0.085, 0), 208)
    struct.pack_into('<12f', b, vd, -x, y, 0, x, y, 0, -x, -y, 0, x, -y, 0)
    struct.pack_into('<8f', b, vd + 48, 0, 1, 1, 1, 0, 0, 1, 0)
    struct.pack_into('<4f', b, 360, 0, 0, w, h)                           # texture rect
    struct.pack_into('<4f', b, 396, ppu, w / 2, ppu, h / 2)               # uv transform
    return bytes(b)

def place_image(game, dst_name, dst, dscene, p, warn):
    """A picture: GameObject + Transform + SpriteRenderer only. No collider, no body."""
    import base64
    src = str(p.get('src', ''))
    cache = game.__dict__.setdefault('_img', {})
    key = (dst_name, hashlib.sha1(src.encode()).hexdigest())
    asf = SF(game.fs.read('sharedassets1.assets'))
    def add(sf_from, obj, body):
        pid = dst.next_pid(); dst.objs.append(Obj(pid, map_type(dst, sf_from, obj.ti), body)); dst.invalidate(); return pid
    if key not in cache:
        try: w, h, pix = png_rgba(base64.b64decode(src.split(',', 1)[1]))
        except Exception as e:
            warn('a picture could not be read and was skipped (%s)' % e); return None
        idx = asf.index()
        tex = add(asf, idx[12], _texture(idx[12].body, w, h, pix))
        ppu = w / float(p['w'])
        cache[key] = (add(asf, idx[81], _sprite(idx[81].body, w, h, ppu, tex)), w, h, ppu)
    spr, w, h, ppu = cache[key]
    dsf, dsc = game.donor('level1')
    go, tr, sr = (dsc.by[i] for i in (297, 644, 1010))
    first = dst.next_pid(); go_id, tr_id, sr_id = first, first + 1, first + 2
    g = bytearray(go.body); struct.pack_into('<q', g, 8, tr_id); struct.pack_into('<q', g, 20, sr_id); struct.pack_into('<I', g, 28, 0)
    add(dsf, go, bytes(g))
    t = bytearray(tr.body); struct.pack_into('<q', t, 4, go_id); struct.pack_into('<iq', t, 56, 0, 0)
    add(dsf, tr, bytes(t))
    r = bytearray(sr.body); struct.pack_into('<q', r, 4, go_id)
    mf = struct.unpack_from('<i', r, 72)[0]; name, raw = dsf.ext[mf - 1]                 # default sprite material
    struct.pack_into('<i', r, 72, find_or_add_ext(dst, name, raw))
    struct.pack_into('<h', r, 130, 100 if p.get('z', 0) > 0 else -100)
    struct.pack_into('<iq', r, 132, 0, spr)
    struct.pack_into('<2f', r, 168, w / ppu, h / ppu)
    add(dsf, sr, bytes(r))
    scale = float(p.get('scale', 1) or 1)
    sx = float(p['w']) * ppu / w * scale * float(p.get('wx', 1) or 1)
    sy = float(p['h']) * ppu / h * scale * float(p.get('wy', 1) or 1)
    o = dst.index()[tr_id]
    tr_set(o, pos=(float(p['x']), float(p['y']), -0.001 * len(dscene.go_of) / 100), sc=(-sx if p.get('flip') else sx, sy, 1.0), q=zrot(float(p.get('rot', 0) or 0)), father=0)
    dscene.sf = dst; dscene.by = dst.index()
    dscene.go_of[go_id] = go_parse(dst.index()[go_id].body)
    dscene.tr[tr_id] = tr_parse(o.body)
    return tr_id

PIECES['Stand v5'] = dict(level=9, root=920, name='Stand', sx=0.25, sy=0.25, rot=0.0, skip=(844, 860, 894, 771), bare=True)   # empty stand

PIECES['Block.Balance.Long v3'] = dict(level=101, root=734, name='Block.Balance.Long', sx=0.95, sy=0.95, rot=0.0)
PIECES['Block.Solid'] = dict(level=75, root=761, name='Block', sx=0.46, sy=0.46, rot=0.0, blank='rect')      # editor "Solid Block": coloured rectangle with collision (see make_blank)
PIECES['Block.Ice'] = dict(level=75, root=761, name='Block', sx=0.46, sy=0.46, rot=0.0, blank='rect', surf='ice')          # editor "Ice Block": friction 0 (see _surface_material)
PIECES['Block.Bounce'] = dict(level=75, root=761, name='Block', sx=0.46, sy=0.46, rot=0.0, blank='rect', surf='bounce')    # editor "Bounce Block": bounciness p['bn'] (default 0.9)
PIECES['Block.Sticky'] = dict(level=75, root=761, name='Block', sx=0.46, sy=0.46, rot=0.0, blank='rect', surf='sticky')
PIECES['Block.Slow'] = dict(level=75, root=761, name='Block', sx=0.46, sy=0.46, rot=0.0, blank='rect', surf='slow')
PIECES['Block.Circle'] = dict(level=75, root=761, name='Block', sx=0.46, sy=0.46, rot=0.0, blank='circle')   # editor "Circle Block": coloured disc with a circle collider
PIECES['Block.Touch'] = dict(level=75, root=761, name='Block', sx=0.46, sy=0.46, rot=0.0, touch=True)   # editor Touch Block (see link_touch)
PIECES['Block v5'] = dict(level=75, root=761, name='Block', sx=0.46, sy=0.46, rot=0.0)
PIECES['Block v6'] = dict(level=75, root=863, name='Block', sx=0.46, sy=0.46, rot=0.0)
PIECES['Piston v4'] = dict(level=89, root=682, name='Piston', sx=1.0, sy=1.0, rot=0.0)

PIECES['Chain.Custom'] = dict(level=115, root=892, name='Platform.Chian', sx=0.425, sy=0.425, rot=0.0)

def add_child(dscene, parent, child):
    o = dscene.by[parent]; b = bytes(o.body); n = struct.unpack_from('<i', b, 52)[0]; end = 56 + 12 * n
    o.body = b[:52] + struct.pack('<i', n + 1) + b[56:end] + struct.pack('<iq', 0, child) + b[end:]
    dscene.tr[parent] = tr_parse(o.body)

def _chain(dst, dscene, game, p):
    """Editor piece "Custom chain": p['links'] = 2/4/6/8/10/12/16, p['end'] = what hangs on it (level 115 keeps them all, switched off)."""
    pm = game._pmap; ends = dict(ball=911, barrel=957, spikes=788, spikes2=785, bag=1046)
    links = [844, 1000, 769, 952, 1004, 972]
    n = p.get('links') if p.get('links') in (2, 4, 6, 8, 10, 12, 16) else 6
    cut = links[n - 1:5]
    def comp(t, cid):
        return next(dscene.by[c[1]] for c in dscene.go_of[dscene.tr[t]['go'][1]]['comps'] if dst.cid(dscene.by[c[1]]) == cid)
    if cut:
        j = comp(pm[972], 233); body = comp(pm[links[n - 2]], 50)
        j.body = j.body[:24] + struct.pack('<q', body.pid) + j.body[32:]
        for q in cut: dscene.set_active(pm[q], False)
        for q in [972] + list(ends.values()):
            v = dscene.tr[pm[q]]
            tr_set(dscene.by[pm[q]], pos=(v['pos'][0], v['pos'][1] + len(cut) * 0.375, v['pos'][2]))
            dscene.tr[pm[q]] = tr_parse(dscene.by[pm[q]].body)
    if n > 6:            # longer than the game's own chain: copy the 5th link and slot the copies in above the last one
        src_link = dscene.tr[pm[1004]]; top = src_link['pos']; father = src_link['father'][1]
        prev = comp(pm[1004], 50).pid; new = []
        for i in range(1, n - 5):
            src = pm[952 if i % 2 else 1004]       # links alternate face-on / side-on, so copy the 4th and 5th in turn
            t = clone_subtree(game, 'level', dst, dscene, 'level', dst, dscene, src, lambda *a: None)
            tr_set(dscene.by[t], pos=(top[0], top[1] - i * 0.375, top[2]), father=father); dscene.tr[t] = tr_parse(dscene.by[t].body)
            add_child(dscene, father, t)
            j = comp(t, 233); j.body = j.body[:24] + struct.pack('<q', prev) + j.body[32:]
            prev = comp(t, 50).pid; new.append(t)
        game._pmap = pm
        j = comp(pm[972], 233); j.body = j.body[:24] + struct.pack('<q', prev) + j.body[32:]
        for q in [972] + list(ends.values()):
            v = dscene.tr[pm[q]]
            tr_set(dscene.by[pm[q]], pos=(v['pos'][0], v['pos'][1] - (n - 6) * 0.375, v['pos'][2]))
            dscene.tr[pm[q]] = tr_parse(dscene.by[pm[q]].body)
    if p.get('sw'):      # "move the end": turn only the chain (with what hangs on it) about its top; the platform stays put
        v = dscene.tr[pm[1023]]
        tr_set(dscene.by[pm[1023]], q=zrot(zdeg(v['q']) + float(p['sw']) * (-1 if p.get('flip') else 1)))
        dscene.tr[pm[1023]] = tr_parse(dscene.by[pm[1023]].body)
    end = p.get('end', 'ball')
    if end in ends: dscene.set_active(pm[ends[end]], True)
    if end in ends or end == 'none': dscene.set_active(pm[1016], False)   # the red ring only shows when it is the chosen end ('none' = nothing on the end at all)   # the red ring only shows when it is the chosen end ('none' = nothing on the end at all)

def place_piece(game, dst_name, dst, dscene, p, warn):
    """Place one piece, then apply To front / To back (p['z']) and opacity (p['op'], 0..1) to every sprite it added."""
    before = {o.pid for o in dst.objs}
    t = _place_piece(game, dst_name, dst, dscene, p, warn)
    z = max(-150, min(150, int(p.get('z', 0) or 0)))
    op = p.get('op')
    op = 1.0 if op is None else max(0.0, min(1.0, float(op)))       # 0 is valid (invisible), so no "or 1"
    if (z or op < 1) and t is not None:
        for o in dst.objs:
            if o.pid not in before and dst.cid(o) == 212:
                b = bytearray(o.body)
                if z: struct.pack_into('<h', b, 130, struct.unpack_from('<h', b, 130)[0] + z * 200)
                if op < 1: struct.pack_into('<f', b, 156, struct.unpack_from('<f', b, 156)[0] * op)   # SpriteRenderer m_Color alpha
                o.body = bytes(b)
    return t

KILL_W, KILL_H = 3.02, 1.03                 # body size in the root's local space (= the donor's "Block.31" sprite and its BoxCollider2D)
KILL_COLOR = (0.85, 0.1, 0.1, 1.0)
KILL_DAMAGE = 5000.0                        # EnvWeapon.Damage of the donor is 3.0; this is a multiplier, so any hit is lethal
_SP_POS, _SP_SC = (0.0, -0.65), 0.75        # that child's position / uniform scale inside the donor block
KILL_RECT = ((-KILL_W / 2) / _SP_SC, (-KILL_H / 2 - _SP_POS[1]) / _SP_SC, (KILL_W / 2) / _SP_SC, (KILL_H / 2 - _SP_POS[1]) / _SP_SC)

def _flat_sprite(game, dst_name, dst, W, H):
    """A plain, sharp-cornered white rectangle sprite W x H world units (centre pivot), cached per scene."""
    cache = game.__dict__.setdefault('_flat', {})
    key = (dst_name, round(W, 4), round(H, 4))
    if key in cache: return cache[key]
    asf = SF(game.fs.read('sharedassets1.assets')); idx = asf.index()
    def add(obj, body):
        pid = dst.next_pid(); dst.objs.append(Obj(pid, map_type(dst, asf, obj.ti), body)); dst.invalidate(); return pid
    tex = add(idx[12], _texture(idx[12].body, 4, 4, b'\xff' * 64))        # 4 x 4 solid white; the tint colour does the rest
    ppu = 4.0 / W
    b = bytearray(_sprite(idx[81].body, 4, 4, ppu, tex))                     # vertices come out as +-W/2 x +-W/2: stretch y to H
    vd = b.index(struct.pack('<3f', -W / 2, W / 2, 0), 208)
    x, y = W / 2, H / 2
    struct.pack_into('<12f', b, vd, -x, y, 0, x, y, 0, -x, -y, 0, x, -y, 0)
    b[4:9] = b'RHKil'
    cache[key] = add(idx[81], bytes(b))
    return cache[key]

def make_kill(game, dst_name, dst, dscene, t, warn):
    """Turn a cloned Block.Spikes (spike sprites already skipped) into a plain deadly block:
      - sharp-cornered red rectangle (a new flat sprite instead of the donor's rounded 'Block.31' sprite)
      - anchored: its Rigidbody2D becomes Kinematic, so it never falls, moves or gets pushed
      - lethal: EnvWeapon.Damage is multiplied (3 -> KILL_DAMAGE) and the spike collider covers the whole body
    The game has no trigger/OnTrigger scripts, only collision scripts (EnvWeapon / EnvBlade), so the block stays a solid
    collider: that contact is what kills."""
    sp = dscene.kid(t, 'Spikes')
    if sp is None: warn('kill block: Spikes child not found')
    done = False
    for c in (dscene.go_of[dscene.tr[sp]['go'][1]]['comps'] if sp is not None else []):
        o = dscene.by.get(c[1])
        if o is None or dscene.sf.cid(o) != 60: continue
        b = bytes(o.body)
        for n in range(1, 65):                      # ... int paths(=1), int points(=n), n * (float x, float y), 4 trailing bytes
            i = len(b) - 4 - 8 * n - 4
            if i >= 4 and struct.unpack_from('<ii', b, i - 4) == (1, n):
                x0, y0, x1, y1 = KILL_RECT
                nb = bytearray(b[:i - 4] + struct.pack('<ii8f', 1, 4, x0, y1, x1, y1, x1, y0, x0, y0) + b[-4:])
                struct.pack_into('<2f', nb, 64, 0.0, 0.0)   # Collider2D.m_Offset: the donor's spike polygon is offset (0, 0.12), which shifted the whole kill zone up ~0.07 units off the picture
                o.body = bytes(nb)
                done = True; break
    if sp is not None and not done: warn('kill block: collider shape not found')
    g = dscene.tr[t]['go'][1]
    for c in dscene.go_of[g]['comps']:
        o = dscene.by.get(c[1])
        if o is None: continue
        cid = dscene.sf.cid(o)
        if cid == 212:                                              # SpriteRenderer: flat red rectangle
            b = bytearray(o.body); k = bytes(b).find(struct.pack('<4f', 0.4, 0.4, 0.4, 1.0))
            if k >= 0: b[k:k + 16] = struct.pack('<4f', *KILL_COLOR)
            else: warn('kill block: tint colour not found')
            struct.pack_into('<iq', b, 132, 0, _flat_sprite(game, dst_name, dst, KILL_W, KILL_H))
            struct.pack_into('<2f', b, 168, KILL_W, KILL_H)
            o.body = bytes(b)
        elif cid == 61 and len(o.body) == 140:                      # root BoxCollider2D (donor 2.98 x 0.99): exactly the picture
            b = bytearray(o.body); struct.pack_into('<2f', b, 64, 0.0, 0.0); struct.pack_into('<2f', b, 128, KILL_W, KILL_H); o.body = bytes(b)
        elif cid == 50:                                             # Rigidbody2D: 0 Dynamic -> 1 Kinematic (anchored)
            b = bytearray(o.body); struct.pack_into('<i', b, 12, 1); o.body = bytes(b)
        elif cid == 114:                                            # EnvWeapon (script 118): Damage float right after the Rigidbody PPtr
            b = bytearray(o.body)
            if len(b) >= 48 and struct.unpack_from('<iq', b, 16) == (1, 118):
                struct.pack_into('<f', b, 44, KILL_DAMAGE); o.body = bytes(b)
    # layer 9 (unused by the game, and NOT the no-grab layer 7, which must keep colliding with everything layer 0 does): collides with the player's layers (1, 3) but not with layer 0 (TNT barrels, weapons, balls), so TNT no longer sets off
    if not getattr(game, '_kill_layer', False):
        game._kill_layer = True
        ggm = game.build_paths()[0]
        for o_ in ggm.objs:
            if ggm.cid(o_) == 19:
                b_ = bytearray(o_.body); base = len(b_) - 128
                rows = list(struct.unpack_from('<32I', b_, base))
                k_ = rows[0] & ~1 & 0xffffffff               # like layer 0, minus layer 0 itself
                rows[KILL_LAYER] = k_
                for i_ in range(32):
                    rows[i_] = (rows[i_] & ~(1 << KILL_LAYER) & 0xffffffff) | (((k_ >> i_) & 1) << KILL_LAYER)
                struct.pack_into('<32I', b_, base, *rows)
                o_.body = bytes(b_)
    for gg in ([g] + ([dscene.tr[sp]['go'][1]] if sp is not None else [])):
        go_ = dscene.by.get(gg)
        if go_ is not None:
            b_ = bytearray(go_.body); nc_ = struct.unpack_from('<i', b_, 0)[0]; struct.pack_into('<I', b_, 4 + 12 * nc_, KILL_LAYER); go_.body = bytes(b_)
    dscene.by = dst.index()

# ---- piece options: Anchored / Speed / Start at the other end -------------------------------------------------------
MOVE_SCRIPT = 617          # MonoScript pathID of the moving-platform script (PPtr to marker A at 36, float speed at body offset 68); markers A and B are child transforms
MOVE_SPEED_OFF = 68
SPIN_SPEED_OFF = 44

def set_weldable(dscene, t):
    """Chain / Rope platform "moves": its block must follow the invisible moving platform it is welded to, so the block's own body becomes a dynamic one
    (heavy, no gravity); the two welds hold it in place."""
    go = dscene.tr[t]['go'][1]
    for c in dscene.go_of[go]['comps']:
        o = dscene.by.get(c[1])
        if o is not None and dscene.sf.cid(o) == 50:
            b = bytearray(o.body); struct.pack_into('<i', b, 12, 0); struct.pack_into('<f', b, 20, 30.0); struct.pack_into('<f', b, 32, 0.0); o.body = bytes(b); return True
    return False

def hide_sprite(dscene, t):
    """Chain / Rope platform that moves: its own block picture is switched off (the invisible-collider block stays); a real moving platform plate is welded on top."""
    go = dscene.tr[t]['go'][1]; n = 0
    for c in dscene.go_of[go]['comps']:
        o = dscene.by.get(c[1])
        if o is not None and dscene.sf.cid(o) == 212:
            b = bytearray(o.body); b[12] = 0; o.body = bytes(b); n += 1
    return n

def set_unanchored(dscene, t, game=None, dst=None):
    """Piece option "Anchored" switched OFF: the piece becomes ONE loose physics object.
    1) every Rigidbody2D under it becomes Dynamic (bodyType int at body offset 12; was Kinematic / Static),
    2) joints that pin it to the world (connected body = none) are switched off (Behaviour m_Enabled byte at offset 12),
    3) parts that are not joined to each other (trampoline, well, piston, stand ...) are locked to the first body with a
       HingeJoint2D whose angle limits are 0..0, so the piece falls as one thing instead of falling apart. Only parts that were fixed
       are locked; parts that were already loose (weapons on a stand) stay loose."""
    n = 0; sf = dscene.sf; gos, trs, comps = dscene.subtree(t)
    body_of = {}; fixed = set()                    # fixed = bodies that were Kinematic / Static (the frame); loose ones (weapons on a stand) stay free                                   # GameObject -> Rigidbody2D pid
    for pid in comps:
        o = dscene.by.get(pid)
        if o is None: continue
        c = sf.cid(o)
        if c == 50:
            body_of[struct.unpack_from('<q', o.body, 4)[0]] = pid
            if struct.unpack_from('<i', o.body, 12)[0] != 0:
                b = bytearray(o.body); struct.pack_into('<i', b, 12, 0); o.body = bytes(b); n += 1; fixed.add(pid)
    links = []                                     # (rb, rb) pairs already joined by the piece's own joints
    for pid in comps:
        o = dscene.by.get(pid)
        if o is None or sf.cid(o) not in JOINT_CIDS or len(o.body) < 32: continue
        g = struct.unpack_from('<q', o.body, 4)[0]; cb = struct.unpack_from('<q', o.body, 24)[0]
        if cb == 0:
            if o.body[12]: b = bytearray(o.body); b[12] = 0; o.body = bytes(b); n += 1
        elif g in body_of: links.append((body_of[g], cb))
    order = [body_of[g] for g in gos if g in body_of and body_of[g] in fixed]
    if game is None or dst is None or len(order) < 2: return n
    root = {r: r for r in order}
    def find(r):
        while root.get(r, r) != r: r = root[r]
        return r
    for a, b in links:
        if a in root and b in root: root[find(a)] = find(b)
    main = order[0]; tr_of = {dscene.tr[x]['go'][1]: x for x in trs}
    def world(x, px=0.0, py=0.0):
        while x and x in dscene.tr:
            v = dscene.tr[x]; r = math.radians(zdeg(v['q'])); px, py = px * v['sc'][0], py * v['sc'][1]
            px, py = v['pos'][0] + px * math.cos(r) - py * math.sin(r), v['pos'][1] + px * math.sin(r) + py * math.cos(r)
            x = v['father'][1]
        return px, py
    def local(x, px, py):
        chain = []
        while x and x in dscene.tr: chain.append(dscene.tr[x]); x = dscene.tr[x]['father'][1]
        for v in reversed(chain):
            r = math.radians(zdeg(v['q'])); px, py = px - v['pos'][0], py - v['pos'][1]
            px, py = px * math.cos(r) + py * math.sin(r), -px * math.sin(r) + py * math.cos(r)
            px, py = px / (v['sc'][0] or 1), py / (v['sc'][1] or 1)
        return px, py
    rb_go = {v: k for k, v in body_of.items()}
    tm = tr_of[rb_go[main]]
    dsf, _ = game.donor('sharedassets1.assets')
    tpl = next(o for o in dsf.objs if dsf.cid(o) == 233)
    for rb in order[1:]:
        if find(rb) == find(main): continue
        g = rb_go[rb]; tb = tr_of[g]
        wx, wy = world(tb); ca = local(tm, wx, wy)
        body = (struct.pack('<iqii', 0, g, 1, 0) + struct.pack('<iqffii2f2f', 0, main, float('inf'), float('inf'), 3, 0, 0.0, 0.0, ca[0], ca[1])
                + struct.pack('<iffiff', 0, 0.0, 10000.0, 1, 0.0, 0.0))
        pid = dst.next_pid(); dst.objs.append(Obj(pid, map_type(dst, dsf, tpl.ti), body)); dst.invalidate(); dscene.by = dst.index()
        o = dscene.by[g]; k = struct.unpack_from('<i', o.body, 0)[0]; end = 4 + 12 * k
        o.body = struct.pack('<i', k + 1) + o.body[4:end] + struct.pack('<iq', 0, pid) + o.body[end:]
        dscene.go_of[g] = go_parse(o.body)
        root[find(rb)] = find(main); n += 1
    return n

JOINT_CIDS = (228, 229, 231, 233, 234, 249, 253, 254, 255)   # Friction, Distance, Spring, Hinge, Slider, Wheel, Target, Relative, Fixed Joint2D

def set_anchored(dscene, t):
    """Piece option "Anchored": every dynamic Rigidbody2D under the piece becomes Kinematic (bodyType int at body offset 12), so it never falls or gets pushed."""
    n = 0
    for pid in dscene.subtree(t)[2]:
        o = dscene.by.get(pid)
        if o is None or dscene.sf.cid(o) != 50: continue
        if struct.unpack_from('<i', o.body, 12)[0] == 0:
            b = bytearray(o.body); struct.pack_into('<i', b, 12, 1); o.body = bytes(b); n += 1
    return n

def scale_speed(dscene, t, k):
    """Piece option "Speed": multiplies the spin speed (scripts 52 / 373) and the moving-platform speed (script 617) of the piece by k."""
    n = 0
    for pid in dscene.subtree(t)[2]:
        o = dscene.by.get(pid)
        if o is None or dscene.sf.cid(o) != 114: continue
        f, path = struct.unpack_from('<iq', o.body, 16)
        if f <= 0: continue
        off = SPIN_SPEED_OFF if (path in SPIN_SCRIPTS and len(o.body) == 48) else MOVE_SPEED_OFF if (path == MOVE_SCRIPT and len(o.body) == 72) else None
        if off is None: continue
        v = struct.unpack_from('<f', o.body, off)[0]
        if v: b = bytearray(o.body); struct.pack_into('<f', b, off, v * k); o.body = bytes(b); n += 1
    return n

def set_path_b(dscene, t, wx, wy, sx, sy, zdeg_):
    """Editor "path end": put marker B of a moving platform at a world offset (wx, wy) from the piece, whatever its rotation / scale."""
    for tr in dscene.subtree(t)[1]:
        if tr == t or dscene.name_of_tr(tr) != 'B' or dscene.tr[tr]['father'][1] != t: continue
        a = math.radians(zdeg_); c, s = math.cos(a), math.sin(a)
        lx = (c * wx + s * wy) / (sx or 1.0); ly = (-s * wx + c * wy) / (sy or 1.0)
        bz = dscene.tr[tr]['pos'][2]
        tr_set(dscene.by[tr], pos=(lx, ly, bz)); dscene.tr[tr] = tr_parse(dscene.by[tr].body)
        return True
    return False

def start_at_far_end(dscene, t, sx, sy, zdeg_):
    """Piece option "Start at B": a moving platform normally starts on marker A (child transform at 0,0) and travels to marker B. The platform root moves
    to B and B's local position is negated, so the very same script now starts at B and travels back to where A was. Returns True when the piece has a path."""
    if not any(struct.unpack_from('<iq', dscene.by[pid].body, 16)[1] == MOVE_SCRIPT and struct.unpack_from('<i', dscene.by[pid].body, 16)[0] > 0
               for pid in dscene.subtree(t)[2] if pid in dscene.by and dscene.sf.cid(dscene.by[pid]) == 114 and len(dscene.by[pid].body) == 72):
        return False
    for tr in dscene.subtree(t)[1]:
        if tr == t or dscene.name_of_tr(tr) != 'B' or dscene.tr[tr]['father'][1] != t: continue
        v = dscene.tr[tr]; bx, by_, bz = v['pos']
        tr_set(dscene.by[tr], pos=(-bx, -by_, bz)); dscene.tr[tr] = tr_parse(dscene.by[tr].body)
        a = math.radians(zdeg_); wx, wy = bx * sx, by_ * sy            # B's offset in the root's scaled frame, then rotated into the world
        r = dscene.tr[t]; px, py, pz = r['pos']
        tr_set(dscene.by[t], pos=(px + wx * math.cos(a) - wy * math.sin(a), py + wx * math.sin(a) + wy * math.cos(a), pz)); dscene.tr[t] = tr_parse(dscene.by[t].body)
        return True
    return False

def _place_piece(game, dst_name, dst, dscene, p, warn):
    if p.get('id') == 'Image': return place_image(game, dst_name, dst, dscene, p, warn)
    ent = PIECES.get(p['id'])
    if ent is None:
        warn('unknown piece "%s" skipped' % p['id']); return None
    sname = ent.get('file') or 'level%d' % ent.get('level', 0)
    try: src, sscene = game.donor(sname)
    except KeyError:
        warn('piece "%s": donor level %s not found' % (p['id'], sname)); return None
    if ent['root'] not in sscene.tr or sscene.name_of_tr(ent['root']) != ent['name']:
        warn('piece "%s": donor not found in %s' % (p['id'], sname)); return None
    extra = ent.get('with', [])
    if any(w['root'] not in sscene.tr for w in extra):
        warn('piece \"%s\": companion object not found in %s' % (p['id'], sname)); return None
    t = clone_subtree(game, dst_name, dst, dscene, sname, src, sscene, [ent['root']] + [w['root'] for w in extra], warn, skip=ent.get('skip', ()))
    if ent.get('bare'):                                    # its script lists the weapons it holds: make those lists empty
        for c in dscene.go_of[dscene.tr[t]['go'][1]]['comps']:
            o = dscene.by[c[1]]
            if dst.cid(o) == 114 and len(o.body) == 268: o.body = o.body[:36] + bytes(16)
    for q in ent.get('show', ()): dscene.set_active(game._pmap[q], True)   # a hanging load that the level leaves switched off
    if p.get('id') == 'Chain.Custom': _chain(dst, dscene, game, p)
    if ent.get('wake'): dscene.set_active(t, True)     # bot weapons are stored switched off
    v = dscene.tr[t]; scale = float(p.get('scale', 1) or 1)
    sx0 = ent.get('sx', abs(v['sc'][0])); sy0 = ent.get('sy', abs(v['sc'][1]))
    z0 = ent.get('rot', zdeg(v['q']))
    wx = float(p.get('wx', 1) or 1); wy = float(p.get('wy', 1) or 1)
    sx = sx0 * scale * wx * (-1 if p.get('flip') else 1)
    tr_set(dscene.by[t], pos=(float(p['x']), float(p['y']), v['pos'][2]),
           sc=(sx, sy0 * scale * wy, v['sc'][2]), q=zrot(z0 + float(p.get('rot', 0) or 0)), father=0)
    dscene.tr[t] = tr_parse(dscene.by[t].body)
    if p.get('id') == 'Rope' and p.get('links') and int(p['links']) != 13: _rope_len(game, dst, dscene, t, int(p['links']))   # editor: Rope length
    free_spin_limits(dscene, t)
    if p.get('flip'): reverse_spin(dscene, t)
    if p.get('pb'): set_path_b(dscene, t, float(p['pb'][0]), float(p['pb'][1]), sx, sy0 * scale * wy, z0 + float(p.get('rot', 0) or 0))   # editor: drag the far end of the path
    if p.get('st'):
        if not start_at_far_end(dscene, t, sx, sy0 * scale * wy, z0 + float(p.get('rot', 0) or 0)): warn('piece "%s": "start at B" ignored (no moving path)' % p['id'])
    if p.get('an'): set_anchored(dscene, t)
    elif p.get('an') is False: set_unanchored(dscene, t, game, dst)
    if p.get('wd'): set_weldable(dscene, t)
    if p.get('hb'): hide_sprite(dscene, t)
    spd = float(p.get('spd', 1) or 1)
    if spd != 1: scale_speed(dscene, t, spd)
    if ent.get('kill'): make_kill(game, dst_name, dst, dscene, t, warn)
    if ent.get('blank'): make_blank(game, dst_name, dst, dscene, t, p, ent['blank'], warn, ent.get('surf'))
    if ent.get('touch') and p.get('coll'):      # COLLECTIBLE: gold disc (patch_touch.collectpatch, child-count bit 64)
        set_anchored(dscene, t)
        for q in dscene.subtree(t)[2]:
            o = dscene.by.get(q)
            if o is not None and dscene.sf.cid(o) == 212:
                b = bytearray(o.body); struct.pack_into('<3f', b, 144, 1.0, 0.89, 0.1)
                struct.pack_into('<iq', b, 132, 0, _circle_sprite(game, dst_name, dst, BLANK_D)); struct.pack_into('<2f', b, 168, BLANK_D, BLANK_D)
                o.body = bytes(b)
        dscene.by = dst.index()
    elif ent.get('touch'): set_anchored(dscene, t); _flat_block(game, dst_name, dst, dscene, t, 2.16, 2.16, (1.0, 0.78, 0.1) if p.get('win') else (0.15, 0.75, 0.35) if (p.get('mv') or p.get('rs')) else (0.1, 0.36, 0.95))   # Win Block = gold   # Move Trigger = green
    if p.get('nc'): (set_ghost_weapon if is_deadly_piece(p, ent) else set_triggers)(dscene, t)
    if p.get('ng') or ent.get('kill'): set_no_grab_piece(dscene, t, KILL_LAYER if ent.get('kill') else NOGRAB_LAYER)   # kill blocks can never be grabbed
    for w in extra:                         # companion objects cloned together with the piece (keeps joints between them)
        t2 = game._pmap[w['root']]; v2 = dscene.tr[t2]
        f = -1 if p.get('flip') else 1; pr = float(p.get('rot', 0) or 0); a = math.radians(pr)
        ox_, oy_ = w['dx'] * scale * f, w['dy'] * scale
        sw = float(p.get('sw', 0) or 0) if p.get('id') == 'Rope.Platform' else 0.0     # editor: drag the end of the rope to swing it about the block
        a = math.radians(pr + sw)
        hx_, hy_ = 0.0, (-0.15 * scale if p.get('id') == 'Rope.Platform' else 0.0)       # the rope swings about the hub of the block, not its origin
        a0 = math.radians(pr); rx_, ry_ = ox_ - hx_, oy_ - hy_
        tr_set(dscene.by[t2], pos=(float(p['x']) + hx_ * math.cos(a0) - hy_ * math.sin(a0) + rx_ * math.cos(a) - ry_ * math.sin(a),
                                   float(p['y']) + hx_ * math.sin(a0) + hy_ * math.cos(a0) + rx_ * math.sin(a) + ry_ * math.cos(a), v2['pos'][2]),
               sc=(w['sx'] * scale * f, w['sy'] * scale, v2['sc'][2]), q=zrot(f * w['rot'] + pr + sw), father=0)
        if p.get('id') == 'Rope.Platform':          # the donor hinges the rope 0.051 (platform units) right of the hub's centre: put it dead centre
            prb = game._pmap.get(878)
            for pid_ in dscene.subtree(t2)[2]:
                o_ = dscene.by.get(pid_)
                if o_ is not None and dscene.sf.cid(o_) == 233 and len(o_.body) >= 64 and struct.unpack_from('<q', o_.body, 24)[0] == prb:
                    b_ = bytearray(o_.body); struct.pack_into('<f', b_, 56, 0.0); o_.body = bytes(b_)
        if p.get('id') == 'Rope.Platform' and p.get('links') and int(p['links']) != 13: _rope_len(game, dst, dscene, t2, int(p['links']))
        if p.get('id') == 'Rope.Platform' and p.get('end') in ROPE_ENDS: _rope_end(game, dst_name, dst, dscene, t2, p, int(p.get('links') or 13), warn)
        dscene.tr[t2] = tr_parse(dscene.by[t2].body)
        game.__dict__.setdefault('_with', {}).setdefault(t, []).append(t2)   # remembered so Attach / NPC grabs also reach the rope
        if p.get('flip'): reverse_spin(dscene, t2)
        if p.get('nc') and not is_deadly_piece(p, ent): set_triggers(dscene, t2)
        if p.get('ng'): set_no_grab_piece(dscene, t2)
    return t

ROPE_ENDS = dict(ball=911, barrel=957, spikes=788, spikes2=785, bag=1046)     # the things that can hang on a custom chain (level 115 keeps them switched off)

def _rope_end(game, dst_name, dst, dscene, t2, p, n, warn):
    """Rope platform "On the end": copy one of the chain end objects, hinge it to the free end of the rope and hang it along the rope."""
    def comp(t, cid):
        return next(dscene.by[c[1]] for c in dscene.go_of[dscene.tr[t]['go'][1]]['comps'] if dst.cid(dscene.by[c[1]]) == cid)
    try:
        s115, ss115 = game.donor('level115')
        t = clone_subtree(game, dst_name, dst, dscene, 'level115', s115, ss115, [ROPE_ENDS[p['end']]], warn)
        dscene.set_active(t, True)
        kids = dscene.children(t2)
        cands = kids[13 - n:] if n < 13 else kids
        free = min(cands, key=lambda k: dscene.tr[k]['pos'][0])
        v = dscene.tr[t2]; a = math.radians(zdeg(v['q'])); ca, sa = math.cos(a), math.sin(a)
        kp = dscene.tr[free]['pos']; lx, ly = kp[0] * v['sc'][0], kp[1] * v['sc'][1]
        lwx, lwy = v['pos'][0] + lx * ca - ly * sa, v['pos'][1] + lx * sa + ly * ca              # world position of the free link
        dx, dy = -v['sc'][0], 0.0                                                                 # local -x (towards the free end), scaled
        dwx, dwy = dx * ca - dy * sa, dx * sa + dy * ca; ln = math.hypot(dwx, dwy) or 1.0; dwx, dwy = dwx / ln, dwy / ln
        hd = 0.25 * abs(dscene.tr[free]['sc'][0]) * abs(v['sc'][0])
        hx, hy = lwx + dwx * hd, lwy + dwy * hd                                                   # where the hinge sits: the very end of the rope
        rot = math.degrees(math.atan2(-dwy, -dwx)) - 90.0                                         # the end object's top (local +y) points back along the rope
        e = dscene.tr[t]; k = abs(v['sc'][0]); esx, esy = e['sc'][0] * k, e['sc'][1] * k
        j = comp(t, 233); ax, ay = struct.unpack_from('<2f', j.body, 48)                          # its own hinge point (local)
        r = math.radians(rot); cr, sr = math.cos(r), math.sin(r); ox, oy = ax * esx, ay * esy
        tr_set(dscene.by[t], pos=(hx - (ox * cr - oy * sr), hy - (ox * sr + oy * cr), e['pos'][2]), sc=(esx, esy, e['sc'][2]), q=zrot(rot), father=0)
        dscene.tr[t] = tr_parse(dscene.by[t].body)
        b = bytearray(j.body); struct.pack_into('<q', b, 24, comp(free, 50).pid); struct.pack_into('<2f', b, 56, -0.25, 0.0); j.body = bytes(b)
    except Exception as ex:
        warn('rope end "%s" could not be added (%s)' % (p.get('end'), ex))

def _rope_len(game, dst, dscene, t2, n):
    """Rope Plank "Length": the rope has 13 links (free end first, the last one is pinned to the block). Fewer: switch the free-end links off.
    More: copy the free-end link and chain the copies on, each hinged to the one before."""
    kids = dscene.children(t2); n = max(2, min(40, n))
    def comp(t, cid):
        return next(dscene.by[c[1]] for c in dscene.go_of[dscene.tr[t]['go'][1]]['comps'] if dst.cid(dscene.by[c[1]]) == cid)
    if n < len(kids):
        for k in kids[:len(kids) - n]: dscene.set_active(k, False)
        return
    src = kids[0]; v0 = dscene.tr[src]; prev = comp(src, 50).pid
    for i in range(1, n - len(kids) + 1):
        t = clone_subtree(game, 'level', dst, dscene, 'level', dst, dscene, src, lambda *a: None)
        tr_set(dscene.by[t], pos=(v0['pos'][0] - i * 0.35, v0['pos'][1], v0['pos'][2]), father=t2); dscene.tr[t] = tr_parse(dscene.by[t].body)
        add_child(dscene, t2, t)
        j = comp(t, 233); j.body = j.body[:24] + struct.pack('<q', prev) + j.body[32:]
        prev = comp(t, 50).pid

def set_camera(dst, size):
    for o in dst.objs:
        if dst.cid(o) == 20:
            b = bytearray(o.body); struct.pack_into('<f', b, 132, float(size)); o.body = bytes(b); return True
    return False

def _spring_donor(game):
    """(SF, SpringJoint2D object) from any pristine level that has one (the game's camera has no follow script, so we build one from physics)."""
    if not hasattr(game, '_spj'):
        game._spj = None
        for n in range(1, game.scene_count()):
            try: sf_, _ = game.donor('level%d' % n)
            except Exception: continue
            for o in sf_.objs:
                if sf_.cid(o) == 231 and len(o.body) == 80: game._spj = (sf_, o); break
            if game._spj: break
    return game._spj

CAM_MASS = 0.0001            # camera body mass: Unity's minimum. The spring pulls both bodies, so a heavy camera would drag the player back; a feather-light one can only follow
CAM_FOLLOW_FREQ = 1.2        # NET spring frequency in Hz: higher = camera sticks tighter to the player, lower = lazier / smoother
CAM_DRAG = 30.0              # a spring only pulls along its own line, so without drag the camera circles the player
CAM_FOLLOW_DAMP = 1.0        # NET damping ratio (1 = no overshoot)
CAM_TARGETS = ('Torso.1', 'Torso.2', 'Torso.3', 'Torso.4')   # the camera is pulled towards the AVERAGE of these body parts (steadier than one limb)

def add_camera_follow(game, dst, dscene, player_tr, warn, freq=CAM_FOLLOW_FREQ, offset=None):
    """Make the camera follow the player: the Camera gets a feather-light Rigidbody2D (no gravity, rotation frozen, interpolated) and one
    SpringJoint2D per body part in CAM_TARGETS. Several springs = the camera tracks the middle of the ragdoll, not one flailing part.
    Needs no script. Returns True if it was added."""
    cam = next((o for o in dst.objs if dst.cid(o) == 20), None)
    donor = _spring_donor(game)
    torso = dscene.kid(player_tr, 'Torso.1')
    if cam is None or donor is None or torso is None:
        warn('camera follow: could not be set up (camera / torso / spring template missing)'); return False
    go = struct.unpack_from('<q', cam.body, 4)[0]
    trb = next((c[1] for c in dscene.go_of[go]['comps'] if dst.cid(dscene.by[c[1]]) == 4), None)
    targets = []                                   # (rigidbody pid, rigidbody type index, transform pid)
    for nm in CAM_TARGETS:
        t = dscene.kid(player_tr, nm)
        if t is None: continue
        tgo = dscene.tr[t]['go'][1]
        rbp = next((c[1] for c in dscene.go_of[tgo]['comps'] if dst.cid(dscene.by[c[1]]) == 50), None)
        if rbp is not None: targets.append((rbp, dscene.by[rbp].ti, t))
    rb_t = next((c[1] for c in dscene.go_of[dscene.tr[torso]['go'][1]]['comps'] if dst.cid(dscene.by[c[1]]) == 50), None)
    if os.environ.get('RH_CAMTGT'):                      # EXPERIMENT: follow a placed object instead of the player
        for r in dscene.roots():
            if dscene.name_of_tr(r) == os.environ['RH_CAMTGT']:
                gg = dscene.tr[r]['go'][1]
                rbq = next((c[1] for c in dscene.go_of[gg]['comps'] if dst.cid(dscene.by[c[1]]) == 50), None)
                if rbq is not None: targets = [(rbq, dscene.by[rbq].ti, r)]; print('camera target ->', os.environ['RH_CAMTGT']); break
    if trb is None or rb_t is None or not targets:
        warn('camera follow: no camera transform or torso rigidbody'); return False
    rb_ti = dscene.by[rb_t].ti
    # Smooth picture: physics runs in fixed steps, so interpolate EVERY player body, not only the camera
    # (an interpolated camera watching stepped bodies makes the player judder on screen).
    for t in dscene.subtree(player_tr)[2]:
        o = dscene.by.get(t)
        if o is not None and dst.cid(o) == 50 and len(o.body) > 60:
            nb = bytearray(o.body); struct.pack_into('<i', nb, 56, 1); o.body = bytes(nb)
    sf_, sj = donor; sj_ti = map_type(dst, sf_, sj.ti)
    n = len(targets); n0 = dst.next_pid()
    ox, oy = (float(offset[0]), float(offset[1])) if offset else (0.0, 0.0)   # editor option "Cam offset"
    # FOLLOW RIG: a new parent for the camera carries the body and the springs. The game's CameraShake moves the camera's LOCAL position,
    # so a shake now happens inside the rig and can no longer pull the camera back to its old spot.
    cam_go, cam_tr = go, trb
    cv_ = tr_parse(dscene.by[cam_tr].body); father = cv_['father'][1]
    pv = tr_parse(dscene.by[player_tr].body)['pos']; tv = dscene.tr[torso]['pos']
    go, trb = n0, n0 + 1
    rig_xy = (pv[0] + tv[0] + ox, pv[1] + tv[1] + oy)         # start on the player so it does not swoop in
    name = b'CamRig'
    gbody = struct.pack('<iiqI', 1, 0, trb, 0) + struct.pack('<I', len(name)) + name + b'\0' * ((-len(name)) & 3) + struct.pack('<HB', 0, 1)
    tbody = (struct.pack('<iq', 0, go) + struct.pack('<4f3f3f', 0, 0, 0, 1, rig_xy[0], rig_xy[1], 0, 1, 1, 1)
             + struct.pack('<iiq', 1, 0, cam_tr) + struct.pack('<iq', 0, father))
    dst.objs.append(Obj(go, dscene.by[cam_go].ti, gbody)); dst.objs.append(Obj(trb, dscene.by[cam_tr].ti, tbody))
    dst.invalidate(); dscene.by = dst.index()
    tr_set(dscene.by[cam_tr], pos=(0.0, 0.0, cv_['pos'][2]), father=trb)
    if father:
        o = dscene.by[father]; fb = bytearray(o.body)
        for c in range(struct.unpack_from('<i', fb, 52)[0]):
            if struct.unpack_from('<q', fb, 56 + 12 * c + 4)[0] == cam_tr: struct.pack_into('<q', fb, 56 + 12 * c + 4, trb)
        o.body = bytes(fb); dscene.tr[father] = tr_parse(o.body)
    dscene.tr[cam_tr] = tr_parse(dscene.by[cam_tr].body); dscene.tr[trb] = tr_parse(tbody); dscene.go_of[go] = go_parse(gbody)
    rb_pid = n0 + 2
    # The game's CameraShake (MonoScript 526) fights the follow (every hit makes it re-centre the camera and the view stalls): switch it off
    # (MonoBehaviour.m_Enabled is the byte at offset 12). Maps with Follow cam have no screen shake.
    for c in dscene.go_of[cam_go]['comps']:
        ob = dscene.by.get(c[1])
        if ob is not None and dst.cid(ob) == 114 and len(ob.body) >= 28 and struct.unpack_from('<q', ob.body, 20)[0] == 526:
            nb = bytearray(ob.body); nb[12] = 0; ob.body = bytes(nb)
    b = bytearray(dscene.by[rb_t].body)                       # a normal player Rigidbody2D, reconfigured
    struct.pack_into('<iq', b, 0, 0, go)
    struct.pack_into('<i', b, 12, 0)                          # body type: dynamic
    struct.pack_into('<ff', b, 20, CAM_MASS, CAM_DRAG)        # mass (tiny: no pull on the player), linear drag
    struct.pack_into('<f', b, 32, 0.0)                        # gravity scale 0
    struct.pack_into('<iqi', b, 36, 0, 0, 0)                  # no physics material
    struct.pack_into('<i', b, 56, 1)                          # interpolate (smooth between physics steps)
    struct.pack_into('<i', b, 60, 0)                          # never sleep
    struct.pack_into('<i', b, 68, 4)                          # freeze rotation
    dst.objs.append(Obj(rb_pid, rb_ti, bytes(b)))
    new_comps = struct.pack('<iq', 0, rb_pid)
    root_n = math.sqrt(n)
    on_player = bool(os.environ.get('RH_PSPR'))               # EXPERIMENT only. The scene player keeps the proven CamRig-side springs (a spring on the player's own parts can upset the game's death / limb-loss code); only the SKIN TEMPLATES carry springs (see add_skin_templates), because Game.ChangeSkin destroys the player and spawns a new one
    attach = []
    for i, (rbp, _, tt) in enumerate(targets):
        j = bytearray(sj.body)
        pid = n0 + 3 + i
        if on_player:
            tgo = dscene.tr[tt]['go'][1]
            struct.pack_into('<iq', j, 0, 0, tgo)
            struct.pack_into('<i', j, 16, 0)
            struct.pack_into('<iq', j, 20, 0, rb_pid)         # connected body = the camera rig
            struct.pack_into('<i', j, 44, 0)
            struct.pack_into('<ff', j, 48, 0.0, 0.0); struct.pack_into('<ff', j, 56, -ox, -oy)
            attach.append((tgo, pid))
        else:
            struct.pack_into('<iq', j, 0, 0, go)
            struct.pack_into('<i', j, 16, 0)                      # no collision between the two bodies
            struct.pack_into('<iq', j, 20, 0, rbp)                # connected body = one of the player's body parts
            struct.pack_into('<i', j, 44, 0)                      # manual anchors
            struct.pack_into('<ff', j, 48, -ox, -oy); struct.pack_into('<ff', j, 56, 0.0, 0.0)
        struct.pack_into('<i', j, 64, 0)                      # manual distance
        # n springs add up: per-spring frequency freq/sqrt(n) and damping CAM_FOLLOW_DAMP/sqrt(n) give the wanted NET behaviour
        struct.pack_into('<fff', j, 68, 0.005, CAM_FOLLOW_DAMP / root_n, float(freq) / root_n)
        dst.objs.append(Obj(pid, sj_ti, bytes(j)))
        if not on_player: new_comps += struct.pack('<iq', 0, pid)
    dst.invalidate()
    dscene.by = dst.index()
    g = dscene.by[go]; gb = bytearray(g.body); k = struct.unpack_from('<i', gb, 0)[0]
    gb[4 + 12 * k:4 + 12 * k] = new_comps
    struct.pack_into('<i', gb, 0, k + 1 + (0 if on_player else n)); g.body = bytes(gb); dscene.go_of[go] = go_parse(g.body)
    for tgo, pid in attach:
        o = dscene.by[tgo]; ob = bytearray(o.body); kk = struct.unpack_from('<i', ob, 0)[0]
        ob[4 + 12 * kk:4 + 12 * kk] = struct.pack('<iq', 0, pid); struct.pack_into('<i', ob, 0, kk + 1)
        o.body = bytes(ob); dscene.go_of[tgo] = go_parse(o.body)
    if True:   # skins + camera follow (was OFF (restart crash 'memory access out of bounds'); RH_SKINS=1 turns the skin templates back on
        try: add_skin_templates(game, dst, dscene, rb_pid, sj, sj_ti, ox, oy, root_n, float(freq), warn)
        except Exception as e: warn('camera follow: skin templates failed (%s); non-default skins will not be followed' % e)
    return True

SKIN_TEST = os.environ.get('RH_SKINS')     # test switch: 'default' = every skin entry points at a template of the DEFAULT prefab only

def add_skin_templates(game, dst, dscene, rb_pid, sj, sj_ti, ox, oy, root_n, freq, warn):
    """Game.ChangeSkin destroys the player and Instantiates a prefab from the Skins list (sharedassets1 8999), which cuts the camera springs.
    Fix: a scene-local copy of the Skins list whose entries are scene-resident, INACTIVE clones of the skin prefabs. Their Torso.1-4 carry
    SpringJoint2Ds connected to the CamRig body; Instantiate keeps references to objects outside the cloned hierarchy, so every new player
    is born already tied to the camera. The Game script's Skins pointer (body offset 100) is repointed to the copy."""
    gm = _game_mb(dst, dscene)
    if gm is None or len(dscene.by[gm].body) < 112: warn('skin templates: Game script not found'); return 0
    gobj = dscene.by[gm]; f, q = struct.unpack_from('<iq', gobj.body, 100)
    if f <= 0 or not dst.ext[f - 1][0].endswith('sharedassets1.assets'): warn('skin templates: unexpected Skins pointer'); return 0
    sa = game.sf('sharedassets1.assets')
    if not hasattr(game, '_sa_scene'): game._sa_scene = Scene(sa)
    sas = game._sa_scene; sk = sa.index()[q]
    b = sk.body; p = 28; l = struct.unpack_from('<I', b, p)[0]; p = (p + 4 + l + 3) & ~3
    cnt = struct.unpack_from('<i', b, p)[0]; p += 4
    ents = [struct.unpack_from('<iqi', b, p + 16 * i) for i in range(cnt)]
    nb = bytearray(b)
    # the script reference of the Skins MonoBehaviour points into globalgamemanagers.assets: map that file into this scene
    sf_, sq = struct.unpack_from('<iq', b, 16)
    if sf_ > 0: struct.pack_into('<iq', nb, 16, find_or_add_ext(dst, sa.ext[sf_ - 1][0], sa.ext[sf_ - 1][1]), sq)
    made = {}; roots = []
    for i, (ef, mb_pid, price) in enumerate(ents):
        key = ents[0][1] if SKIN_TEST == 'default' else mb_pid
        if key not in made:
            mo = sa.index()[key]; gop = struct.unpack_from('<q', mo.body, 4)[0]
            root = next(c[1] for c in sas.go_of[gop]['comps'] if sa.cid(sa.index()[c[1]]) in (4, 224))
            t = clone_subtree(game, 'sharedassets1.assets', dst, dscene, 'sharedassets1.assets', sa, sas, root, warn)
            pm = game._pmap; roots.append(t)
            for c in dscene.subtree(t)[2]:                      # same smooth-picture rule as the scene player
                o = dscene.by.get(c)
                if o is not None and dst.cid(o) == 50 and len(o.body) > 60:
                    x = bytearray(o.body); struct.pack_into('<i', x, 56, 1); o.body = bytes(x)
            for nm in CAM_TARGETS:
                tt = dscene.kid(t, nm)
                if tt is None: continue
                tgo = dscene.tr[tt]['go'][1]; pid = dst.next_pid()
                j = bytearray(sj.body)
                struct.pack_into('<iq', j, 0, 0, tgo); struct.pack_into('<i', j, 16, 0)
                struct.pack_into('<iq', j, 20, 0, rb_pid); struct.pack_into('<i', j, 44, 0)
                struct.pack_into('<ff', j, 48, 0.0, 0.0); struct.pack_into('<ff', j, 56, -ox, -oy)
                struct.pack_into('<i', j, 64, 0)
                struct.pack_into('<fff', j, 68, 0.005, CAM_FOLLOW_DAMP / root_n, freq / root_n)
                dst.objs.append(Obj(pid, sj_ti, bytes(j))); dst.invalidate(); dscene.by = dst.index()
                go_o = dscene.by[tgo]; gb = bytearray(go_o.body); k = struct.unpack_from('<i', gb, 0)[0]
                gb[4 + 12 * k:4 + 12 * k] = struct.pack('<iq', 0, pid); struct.pack_into('<i', gb, 0, k + 1)
                go_o.body = bytes(gb); dscene.go_of[tgo] = go_parse(go_o.body)
            made[key] = pm[mo.pid]
        struct.pack_into('<iq', nb, p + 16 * i, 0, made[key])
    # The templates must not play: they hang under an INACTIVE container. Their own active flag stays ON, so Instantiate (which copies the flag and
    # puts the clone at the scene root) gives an ACTIVE player; an inactive template would give an inactive clone and the game never switches it on.
    if roots:
        n0 = dst.next_pid(); cgo, ctr = n0, n0 + 1; nm = b'SkinTemplates'
        gti = dscene.by[dscene.tr[roots[0]]['go'][1]].ti; tti = dscene.by[roots[0]].ti
        gbody = struct.pack('<iiqI', 1, 0, ctr, 0) + struct.pack('<I', len(nm)) + nm + b'\0' * ((-len(nm)) & 3) + struct.pack('<HB', 0, 0)
        tbody = (struct.pack('<iq', 0, cgo) + struct.pack('<4f3f3f', 0, 0, 0, 1, 0, 0, 0, 1, 1, 1)
                 + struct.pack('<i', len(roots)) + b''.join(struct.pack('<iq', 0, r) for r in roots) + struct.pack('<iq', 0, 0))
        dst.objs.append(Obj(cgo, gti, gbody)); dst.objs.append(Obj(ctr, tti, tbody)); dst.invalidate(); dscene.by = dst.index()
        for r in roots: tr_set(dscene.by[r], father=ctr); dscene.tr[r] = tr_parse(dscene.by[r].body)
        dscene.go_of[cgo] = go_parse(gbody); dscene.tr[ctr] = tr_parse(tbody)
    pid = dst.next_pid(); dst.objs.append(Obj(pid, map_type(dst, sa, sk.ti), bytes(nb))); dst.invalidate(); dscene.by = dst.index()
    gb = bytearray(gobj.body); struct.pack_into('<iq', gb, 100, 0, pid); gobj.body = bytes(gb)
    return len(made)

def clear_pieces(dscene, keep):
    for t in list(dscene.roots()):
        if dscene.name_of_tr(t) not in keep:
            dscene.delete_subtree(t)

WEAPON_SHOP_SCRIPT = 114          # MonoScript path id of the game's WeaponShop class (globalgamemanagers.assets)
WEAPON_SHOP_LEN = 392             # serialized size of a WeaponShop component
WEAPON_SHOP_DONTSHOW = 384        # byte offset of its bool DontShow (set = weapons off; the original solo levels 4, 5, 9, 13, ... use it)

def set_no_weapons(dscene, flag):
    """Turn weapons off (flag=True) or on (flag=False) for a scene by writing WeaponShop.DontShow.
    A 2 Player arena has two shops (Shop.Weapon.1 / .2); a solo level has one. Returns how many shops were changed."""
    n = 0
    for o in dscene.sf.objs:
        if dscene.sf.cid(o) != 114 or len(o.body) != WEAPON_SHOP_LEN: continue
        f, path = struct.unpack_from('<iq', o.body, 16)
        if path != WEAPON_SHOP_SCRIPT: continue
        b = bytearray(o.body); b[WEAPON_SHOP_DONTSHOW] = 1 if flag else 0; o.body = bytes(b); n += 1
    return n

def apply_no_weapons(dscene, m, warn):
    flag = bool(m.get('noWeapons'))
    n = set_no_weapons(dscene, flag)
    if flag and not n: warn('map "%s": "No weapons" is on but no weapon shop was found in the scene' % m.get('name', '?'))

GRABBING_SCRIPT = 444                       # MonoScript pathID of "Grabbing" (hands of the player and every bot); LayerMask int at body offset 44
COLLIDER_IDS = (58, 60, 61, 66, 68, 70)     # Circle / Polygon / Box / Composite / Edge / Capsule Collider2D; isTrigger byte at body offset 32

def set_no_grab(dscene, flag):
    """Map option "No grabbing": every Grabbing script gets an empty LayerMask, so no hand can grab anything (floor, objects, weapons)."""
    n = 0
    for o in dscene.sf.objs:
        if dscene.sf.cid(o) != 114 or len(o.body) < 48: continue
        f, path = struct.unpack_from('<iq', o.body, 16)
        if f != 1 or path != GRABBING_SCRIPT: continue
        if flag:
            b = bytearray(o.body); struct.pack_into('<i', b, 44, 0); o.body = bytes(b); n += 1
    return n

def set_triggers(dscene, t):
    """Piece option "Can collide" off: every collider under this piece is DISABLED (m_Enabled=0) and marked trigger. isTrigger alone is not enough: the game's raycasts/overlaps still hit triggers (players kept standing on it, Kill Block still hurt)."""
    n = 0
    for o_pid in dscene.subtree(t)[2]:
        o = dscene.by.get(o_pid)
        if o is None or dscene.sf.cid(o) not in COLLIDER_IDS: continue
        b = bytearray(o.body); b[12] = 0; b[60] = 1; o.body = bytes(b); n += 1   # b[12]=m_Enabled off, b[60]=m_IsTrigger (b[32] is m_IncludeLayers, not isTrigger)
    return n

def set_ghost_weapon(dscene, t):
    """"Can collide" off on a DEADLY piece (Block.Kill / Block.Spikes). Damage in this game only fires from a real collision callback (EnvWeapon), so
    the collider must stay enabled. This is a Unity 2022 build, whose Collider2D has layer overrides: m_ForceSendLayers (offset 44) and
    m_ForceReceiveLayers (offset 48) = 0 means the collider neither pushes nor is pushed, while contacts/callbacks (offsets 52 / 56) stay on.
    Result: everything passes straight through, but the collision callback still fires, so touching it still kills. Rigidbody2D is Kinematic."""
    n = 0
    for oid in dscene.subtree(t)[2]:
        o = dscene.by.get(oid)
        if o is None: continue
        cid = dscene.sf.cid(o)
        if cid in COLLIDER_IDS:
            b = bytearray(o.body); struct.pack_into('<ii', b, 44, 0, 0); o.body = bytes(b); n += 1
        elif cid == 50:
            b = bytearray(o.body); struct.pack_into('<i', b, 12, 1); o.body = bytes(b)
    return n

def is_deadly_piece(p, ent):
    return bool(ent.get('kill')) or str(p.get('id', '')).startswith('Block.Spikes')

NOGRAB_LAYER = 7    # not in any hand's Grabbing LayerMask (masks use layers 0,1,3,6) but collides with exactly the same layers as layer 0 (Physics2D matrix)

KILL_LAYER = 9      # Kill Blocks: ignore TNT / weapons / balls (layer 0). Also never grabbable.

def set_no_grab_piece(dscene, t, layer=NOGRAB_LAYER):
    """Piece option "Can be grabbed" off: every GameObject under this piece moves to NOGRAB_LAYER, so hands cannot grab it but physics is unchanged."""
    n = 0
    for g in dscene.subtree(t)[0]:
        o = dscene.by.get(g)
        if o is None: continue
        c = struct.unpack_from('<i', o.body, 0)[0]; off = 4 + 12 * c
        b = bytearray(o.body); struct.pack_into('<I', b, off, layer); o.body = bytes(b); n += 1
    for o in dscene.sf.objs:                  # the camera's culling mask (offset 140) skips layer 7, so the piece would be invisible: let the camera draw it
        if dscene.sf.cid(o) == 20 and len(o.body) >= 144:
            b = bytearray(o.body); struct.pack_into('<I', b, 140, struct.unpack_from('<I', b, 140)[0] | (1 << layer)); o.body = bytes(b)
    return n

def attach_pieces(game, dst, sc, placed, m, warn):
    """Editor "Attach to": hang a piece on another (TNT on a rope, plank on plank) with a HingeJoint2D, like the game's own ropes and bridges."""
    pairs = []
    for i, p in enumerate(m['pieces']):
        t = p.get('att')
        if isinstance(t, int): pairs.append((i, t, None, None))
        elif isinstance(t, list): pairs += [(i, e['piece'], e.get('a'), e.get('b')) for e in t]
    used = set()
    if not pairs: return
    def world(t, x=0.0, y=0.0):
        while t and t in sc.tr:
            v = sc.tr[t]; r = math.radians(zdeg(v['q'])); x, y = x * v['sc'][0], y * v['sc'][1]
            x, y = v['pos'][0] + x * math.cos(r) - y * math.sin(r), v['pos'][1] + x * math.sin(r) + y * math.cos(r)
            t = v['father'][1]
        return x, y
    def local(t, x, y):
        chain = []
        while t and t in sc.tr: chain.append(sc.tr[t]); t = sc.tr[t]['father'][1]
        for v in reversed(chain):
            r = math.radians(zdeg(v['q'])); x, y = x - v['pos'][0], y - v['pos'][1]
            x, y = x * math.cos(r) + y * math.sin(r), -x * math.sin(r) + y * math.cos(r)
            x, y = x / (v['sc'][0] or 1), y / (v['sc'][1] or 1)
        return x, y
    def comps(t, cid): return [c[1] for c in sc.go_of[sc.tr[t]['go'][1]]['comps'] if c[1] in sc.by and dst.cid(sc.by[c[1]]) == cid]
    def bodies(t):
        out = [(t, comps(t, 50)[0])] if comps(t, 50) else []
        for k in sc.children(t): out += bodies(k)
        return out
    def bodies_all(t):                          # the piece and its companions (the ropes of a Rope Plank)
        out = bodies(t)
        for w in game.__dict__.get('_with', {}).get(t, []): out += bodies(w)
        return out
    def near(lst, x, y): return min(lst, key=lambda e: math.hypot(world(e[0])[0] - x, world(e[0])[1] - y))
    for i, j, pa, pb in pairs:
        a, b = placed.get(i), placed.get(j)
        if a is None or b is None or a == b: warn('attach: a piece was not placed'); continue
        if pa and pb and (abs(pa[0] - pb[0]) > 1e-3 or abs(pa[1] - pb[1]) > 1e-3):
            # the two chosen spots are apart: slide the whole piece (and its ropes) so its spot lands exactly on the other one
            dx, dy = pb[0] - pa[0], pb[1] - pa[1]
            for r in [a] + game.__dict__.get('_with', {}).get(a, []):
                for gg, tt, cc in [sc.subtree(r)]:
                    for q in cc:                               # world pins elsewhere on the piece move with it
                        o = sc.by.get(q)
                        if o is not None and dst.cid(o) == 233 and len(o.body) >= 64 and struct.unpack_from('<q', o.body, 24)[0] == 0:
                            bb = bytearray(o.body); cx, cy = struct.unpack_from('<2f', bb, 56); struct.pack_into('<2f', bb, 56, cx + dx, cy + dy); o.body = bytes(bb)
                v = sc.tr[r]; tr_set(sc.by[r], pos=(v['pos'][0] + dx, v['pos'][1] + dy, v['pos'][2])); sc.tr[r] = tr_parse(sc.by[r].body)
            pa = pb
        al, bl = bodies_all(a), bodies_all(b)
        if not al: warn('attach: "%s" never moves, so it cannot hang on anything' % m['pieces'][i]['id']); continue
        ta, rba = near(al, *(pa or world(b)))
        ax, ay = pa or world(ta)
        if bl:
            tb, rbb = near(bl, *(pb or (ax, ay))); bx, by = world(tb)
            px, py = pa or ((ax + bx) / 2, (ay + by) / 2)
            ca = local(tb, px, py)
        else:                                   # target is solid and fixed: pin to that spot in the world
            rbb = 0; px, py = ax, ay; ca = (px, py)
        an = local(ta, px, py)
        tail = struct.pack('<iqffii2f2f', 0, rbb, float('inf'), float('inf'), 3, 0, an[0], an[1], ca[0], ca[1])
        free = [q for q in comps(ta, 233) if struct.unpack_from('<q', sc.by[q].body, 24)[0] == 0 and q not in used]
        if free:
            used.add(free[0])                                # a plank / rope end that was pinned to the world: pin it to the target instead
            o = sc.by[free[0]]; o.body = o.body[:20] + tail + o.body[20 + len(tail):]
            continue
        dsf, dsc = game.donor('sharedassets1.assets')
        tpl = next(o for o in dsf.objs if dsf.cid(o) == 233)
        g = sc.tr[ta]['go'][1]; pid = dst.next_pid()
        body = struct.pack('<iqii', 0, g, 1, 0) + tail + struct.pack('<iffiff', 0, 0.0, 10000.0, 0, 0.0, 359.0)
        dst.objs.append(Obj(pid, map_type(dst, dsf, tpl.ti), body)); dst.invalidate(); sc.by = dst.index()
        o = sc.by[g]; n = struct.unpack_from('<i', o.body, 0)[0]; end = 4 + 12 * n
        o.body = struct.pack('<i', n + 1) + o.body[4:end] + struct.pack('<iq', 0, pid) + o.body[end:]
        sc.go_of[g] = go_parse(o.body)

def _tint(dscene, t, rgb):
    for pid in dscene.subtree(t)[2]:
        o = dscene.by.get(pid)
        if o is not None and dscene.sf.cid(o) == 212:
            b = bytearray(o.body); struct.pack_into('<3f', b, 144, *rgb); o.body = bytes(b)

BLANK_D = 2.16                              # sprite / collider size in the donor's local space (x its 0.46 root scale = 0.9936 world units, like the editor's 1 x 1 tile)

def _hex_rgb(h, default=(0.54, 0.54, 0.59)):
    try:
        h = str(h).lstrip('#')
        if len(h) == 6: return tuple(int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    except Exception: pass
    return default

def _circle_sprite(game, dst_name, dst, D, N=128):
    """A white disc sprite D world units wide (N x N RGBA texture with a soft 1-pixel edge), cached per scene. The tint colour does the rest."""
    cache = game.__dict__.setdefault('_disc', {})
    key = (dst_name, round(D, 4), N)
    if key in cache: return cache[key]
    asf = SF(game.fs.read('sharedassets1.assets')); idx = asf.index()
    def add(obj, body):
        pid = dst.next_pid(); dst.objs.append(Obj(pid, map_type(dst, asf, obj.ti), body)); dst.invalidate(); return pid
    pix = bytearray()
    for y in range(N):
        for x in range(N):
            a = max(0.0, min(1.0, N / 2.0 - math.hypot(x + 0.5 - N / 2.0, y + 0.5 - N / 2.0) + 0.5))
            pix += b'\xff\xff\xff' + bytes([int(round(a * 255))])
    tex = add(idx[12], _texture(idx[12].body, N, N, bytes(pix)))
    cache[key] = add(idx[81], _sprite(idx[81].body, N, N, N / D, tex))
    return cache[key]

def _box_to_circle(game, dst, dscene, t, radius, warn):
    """Replace the donor block's BoxCollider2D by a CircleCollider2D (same base fields: material, layers, offset 0), radius in the root's local space."""
    go = dscene.tr[t]['go'][1]
    box = next((dscene.by[c[1]] for c in dscene.go_of[go]['comps'] if c[1] in dscene.by and dscene.sf.cid(dscene.by[c[1]]) == 61), None)
    if box is None: warn('circle block: box collider not found'); return False
    src, ssc = game.donor('level17')
    donor = next((o for o in src.objs if src.cid(o) == 58), None)
    if donor is None: warn('circle block: no circle collider donor'); return False
    pid = dst.next_pid()
    b = bytearray(box.body[:72]); struct.pack_into('<2f', b, 64, 0.0, 0.0)
    dst.objs.append(Obj(pid, map_type(dst, src, donor.ti), bytes(b) + struct.pack('<f', radius)))
    gb = bytes(dscene.by[go].body); old = struct.pack('<iq', 0, box.pid)
    assert gb.count(old) == 1
    dscene.by[go].body = gb.replace(old, struct.pack('<iq', 0, pid))
    dst.objs = [o for o in dst.objs if o.pid != box.pid]
    dst.invalidate(); dscene.by = dst.index(); dscene.go_of[go] = go_parse(dscene.by[go].body)
    return True

def make_blank(game, dst_name, dst, dscene, t, p, kind, warn, surf=None):
    """Editor "Solid Block" / "Circle Block": the plain Touch-block donor (one sprite, one body, one collider), recoloured with p['col'].
    rect = flat sharp-cornered rectangle; circle = disc sprite + CircleCollider2D. Width / Height / Size come from the normal piece scale.
    Anchored unless the editor switched Anchored off (then the donor's dynamic body stays: a loose physics object)."""
    rgb = _hex_rgb(p.get('col'), (0.66, 0.9, 1.0) if surf == 'ice' else (0.29, 0.87, 0.5) if surf == 'bounce' else (0.71, 0.36, 1.0) if surf == 'sticky' else (0.79, 0.54, 0.29) if surf == 'slow' else (0.54, 0.54, 0.59))
    if kind == 'circle':
        for pid in dscene.subtree(t)[2]:
            o = dscene.by.get(pid)
            if o is not None and dscene.sf.cid(o) == 212:
                b = bytearray(o.body); struct.pack_into('<3f', b, 144, *rgb)
                struct.pack_into('<iq', b, 132, 0, _circle_sprite(game, dst_name, dst, BLANK_D)); struct.pack_into('<2f', b, 168, BLANK_D, BLANK_D)
                o.body = bytes(b)
        _box_to_circle(game, dst, dscene, t, BLANK_D / 2.0, warn)
    else:
        _flat_block(game, dst_name, dst, dscene, t, BLANK_D, BLANK_D, rgb)
    if surf:
        try: bn = float(p.get('bn', 0.9))
        except Exception: bn = 0.9
        fr_, bn_, nm_ = {'ice': (0.0, 0.0, 'Ice'), 'sticky': (8.0, 0.0, 'Sticky'), 'slow': (2.5, 0.0, 'Slow')}.get(surf) or (0.4, max(0.0, min(1.5, bn)), 'Bounce')
        _set_surface(game, dst_name, dst, dscene, t, fr_, bn_, nm_, warn)
    if p.get('an') is not False: set_anchored(dscene, t)

def _surface_material(game, dst_name, dst, fr, bn, nm):
    """A PhysicsMaterial2D (name, friction, bounciness) added to the scene, cached per scene + values. Copied from the game's own
    Bouncy.08 material (sharedassets111) so the type entry is the game's. Unity combines friction as sqrt(a*b) and bounce as max(a,b)."""
    cache = game.__dict__.setdefault('_surf', {})
    key = (dst_name, round(fr, 3), round(bn, 3))
    if key in cache: return cache[key]
    src = SF(game.fs.read('sharedassets111.assets'))
    donor = next((o for o in src.objs if src.cid(o) == 62), None)
    if donor is None: return None
    nb = ('RH.' + nm).encode()
    body = struct.pack('<i', len(nb)) + nb + b'\0' * ((-len(nb)) & 3) + struct.pack('<2f', fr, bn)
    pid = dst.next_pid(); dst.objs.append(Obj(pid, map_type(dst, src, donor.ti), body)); dst.invalidate()
    cache[key] = pid
    return pid

def _set_surface(game, dst_name, dst, dscene, t, fr, bn, nm, warn):
    """Give every solid (non-trigger) Box / Circle collider under piece t the material. Collider2D: material PPtr at +20, IsTrigger byte at +60."""
    pid = _surface_material(game, dst_name, dst, fr, bn, nm)
    if pid is None: warn('surface block: no physics material donor found'); return
    n = 0
    for q in dscene.subtree(t)[2]:
        o = dscene.by.get(q)
        if o is not None and dst.cid(o) in (58, 61) and len(o.body) >= 72 and not o.body[60]:
            b = bytearray(o.body); struct.pack_into('<iq', b, 20, 0, pid); o.body = bytes(b); n += 1
    if not n: warn('surface block: no collider found to give the material to')

def _flat_block(game, dst_name, dst, dscene, t, W, H, rgb):
    """Sharp-cornered flat coloured rectangle instead of the donor's rounded block sprite (like make_kill)."""
    for pid in dscene.subtree(t)[2]:
        o = dscene.by.get(pid)
        if o is not None and dscene.sf.cid(o) == 212:
            b = bytearray(o.body); struct.pack_into('<3f', b, 144, *rgb)
            struct.pack_into('<iq', b, 132, 0, _flat_sprite(game, dst_name, dst, W, H)); struct.pack_into('<2f', b, 168, W, H)
            o.body = bytes(b)
    dscene.by = dst.index()

def _set_tr(o, kids, father):
    b = o.body; n = struct.unpack_from('<i', b, 52)[0]
    o.body = bytes(b[:52]) + struct.pack('<i', len(kids)) + b''.join(struct.pack('<iq', 0, k) for k in kids) + struct.pack('<iq', 0, father) + bytes(b[56 + 12 * n + 12:])

def add_glide(game, dst, sc, r, s_, end, secs, scales=None):
    """Make piece r (inside inactive group s_) slide once from where it is to end=(x, y) in s_ coordinates. False if it cannot."""
    go = sc.tr[r]['go'][1]
    ids = [c[1] for c in sc.go_of[go]['comps'] if c[1] in sc.by]
    body = next((i for i in ids if dst.cid(sc.by[i]) == 50), None)
    if body is None: return False
    def is_mover(sf, o): return sf.cid(o) == 114 and len(o.body) == 72 and struct.unpack_from('<iq', o.body, 16)[1] == MOVE_SCRIPT
    if any(is_mover(dst, sc.by[i]) for i in ids): return False       # already a moving platform
    donor = None
    for n in range(1, 120):
        src, ssc = game.donor('level%d' % n)
        donor = next((o for o in src.objs if is_mover(src, o)), None)
        if donor: break
    if donor is None: return False
    marks = []
    for mi, (x, y) in enumerate((sc.tr[r]['pos'][:2], end)):
        pg = dst.next_pid(); pt = pg + 1
        old = sc.by[go].body; k = struct.unpack_from('<i', old, 0)[0]; tail = old[4 + 12 * k:]
        ln = struct.unpack_from('<i', tail, 4)[0]
        gb = struct.pack('<i', 1) + struct.pack('<iq', 0, pt) + tail[:4] + struct.pack('<i', 1) + b'M\0\0\0' + tail[(8 + ln + 3) & ~3:]
        tb = bytearray(sc.by[r].body[:52]) + struct.pack('<iiq', 0, 0, 0)
        struct.pack_into('<iq', tb, 0, 0, pg); struct.pack_into('<4f3f3f', tb, 12, 0, 0, 0, 1, x, y, 0, *((scales[mi][0], scales[mi][1], 777.0) if scales else (1, 1, 1)))   # scales: gradual resize marker (scale.z = 777), see patch_touch.scaleglide
        dst.objs.append(Obj(pg, sc.by[go].ti, gb)); dst.objs.append(Obj(pt, sc.by[r].ti, bytes(tb)))
        dst.invalidate(); sc.by = dst.index(); sc.go_of[pg] = go_parse(gb)
        _set_tr(sc.by[pt], [], s_); sc.tr[pt] = tr_parse(sc.by[pt].body); marks.append(pt)
    pid = dst.next_pid(); b = bytearray(donor.body)
    f = struct.unpack_from('<i', b, 16)[0]; ename, raw = src.ext[f - 1]
    struct.pack_into('<iq', b, 0, 0, go); b[12] = 1
    struct.pack_into('<i', b, 16, find_or_add_ext(dst, ename, raw))
    for off, v in ((32, marks[0]), (44, marks[1]), (56, body)): struct.pack_into('<iq', b, off, 0, v)
    struct.pack_into('<f', b, MOVE_SPEED_OFF, -1.0 / secs)
    dst.objs.append(Obj(pid, map_type(dst, src, donor.ti), bytes(b)))
    g = sc.by[go].body; k = struct.unpack_from('<i', g, 0)[0]
    sc.by[go].body = struct.pack('<i', k + 1) + g[4:4 + 12 * k] + struct.pack('<iq', 0, pid) + g[4 + 12 * k:]
    dst.invalidate(); sc.by = dst.index(); sc.go_of[go] = go_parse(sc.by[go].body)
    bb = bytearray(sc.by[body].body); struct.pack_into('<i', bb, 12, 1); struct.pack_into('<i', bb, 56, 1); sc.by[body].body = bytes(bb)   # Kinematic: MovePosition refuses Static bodies
    return marks

def link_touch(game, name, dst, sc, placed, m, warn):
    """Editor "Touch Block" (piece Block.Touch with key tg = indices of the pieces to remove). Structure built per block:
         Z  (root, at the block, turned like it, scale 1)  = cloned DestroyBotClimbing object: its script's OnTriggerEnter2D is patched in the wasm
            (tools/patch_touch.py) so that an object with >= 2 children SetActive(false)s child 1; collider = static BOX TRIGGER, so only dynamic bodies fire it
          +- child 0: the visible solid block (anchored)
          +- child 1: G, an empty group holding the target pieces (and their companions); switching G off removes them."""
    pairs = [(i, p) for i, p in enumerate(m['pieces']) if p.get('id') == 'Block.Touch' and i in placed]
    if not pairs: return
    src, ssc = game.donor('level12')
    zroot = next((tr for tr in ssc.roots() if ssc.name_of_tr(tr) == 'DestroyBotClimbing'), None)
    if zroot is None: warn('touch block: donor not found'); return
    taken = set()
    for i, p in pairs:
        b = placed[i]; bv = sc.tr[b]
        z = clone_subtree(game, name, dst, sc, 'level12', src, ssc, zroot, warn)
        zgo = sc.tr[z]['go'][1]
        zr = zdeg(bv['q']); zx, zy = bv['pos'][0], bv['pos'][1]
        # the block's own box collider gives the trigger its size
        w = h = 1.0
        bc = None
        for c in sc.go_of[sc.tr[b]['go'][1]]['comps']:
            o = sc.by.get(c[1])
            if o is not None and dst.cid(o) == 61 and len(o.body) == 140: bc = o
        if bc is not None:
            sx, sy = struct.unpack_from('<2f', bc.body, 128); w = abs(sx * bv['sc'][0]) + 0.16; h = abs(sy * bv['sc'][1]) + 0.16
        else: warn('touch block: no box collider found, using 1 x 1')
        for c in sc.go_of[zgo]['comps']:                      # circle trigger -> box trigger the size of the block
            o = sc.by.get(c[1])
            if o is not None and dst.cid(o) == 58:
                if bc is None: continue
                nb = bytearray(bc.body); struct.pack_into('<iq', nb, 0, 0, zgo); nb[12] = 1; nb[60] = 1
                struct.pack_into('<2f', nb, 64, 0.0, 0.0); struct.pack_into('<2f', nb, 128, w, h)
                o.ti = bc.ti; o.body = bytes(nb)
        # empty group G (copy of Z's GameObject / Transform, without components) + dummy children that encode the trigger filter
        ztr = sc.by[z]; zgo_ti = sc.by[zgo].ti
        def empty(nm):
            pg = dst.next_pid(); pt = pg + 1
            gb = sc.by[zgo].body; n = struct.unpack_from('<i', gb, 0)[0]; tail = gb[4 + 12 * n:]
            ln = struct.unpack_from('<i', tail, 4)[0]; rest = tail[(8 + ln + 3) & ~3:]
            nmb = nm.encode()
            gnew = struct.pack('<i', 1) + struct.pack('<iq', 0, pt) + tail[:4] + struct.pack('<i', len(nmb)) + nmb + b'\0' * ((-len(nmb)) & 3) + rest
            tb = bytearray(ztr.body)
            struct.pack_into('<iq', tb, 0, 0, pg); struct.pack_into('<4f', tb, 12, 0, 0, 0, 1); struct.pack_into('<3f', tb, 28, 0, 0, 0); struct.pack_into('<3f', tb, 40, 1, 1, 1)
            dst.objs.append(Obj(pg, zgo_ti, gnew)); dst.objs.append(Obj(pt, ztr.ti, bytes(tb)))
            dst.invalidate(); sc.by = dst.index(); sc.go_of[pg] = go_parse(gnew); sc.tr[pt] = tr_parse(bytes(tb))
            return pt
        pt = empty('TouchTargets')
        excl = int(p.get('tm', 0) or 0) & 7
        if excl == 7: warn('touch block: nothing can trigger it (all three trigger types are off); players and bots turned back on'); excl = 0
        rep_ = bool(p.get('rp'))
        has_bot_ = any(isinstance(e, dict) and e.get('bot') for e in (p.get('spw') or []))
        clone_ = bool(p.get('sp') or p.get('spw')) and (rep_ or has_bot_) and not (p.get('mv') or p.get('rs'))     # fresh copy; bots need it even once
        once_ = clone_ and not rep_
        if clone_: rep_ = False
        win_ = bool(p.get('win'))                 # WIN BLOCK: a player touching it wins the level (patch_touch.winpatch, child-count bit 32)
        coll_ = bool(p.get('coll')) and not win_    # COLLECTIBLE: touching it picks it up (patch_touch.collectpatch, child-count bit 64)
        if win_ or coll_: rep_ = clone_ = once_ = False; excl = 0
        dummies = [empty('TouchFilter') for _ in range(excl + (8 if rep_ else 0) + (16 if clone_ else 0) + (32 if win_ else 0) + (64 if coll_ else 0))]
        if rep_ or clone_: tr_set(sc.by[dummies[0]], sc=(-10.0, 7.0 if clone_ and once_ else 0.0, 1.0)); sc.tr[dummies[0]] = tr_parse(sc.by[dummies[0]].body)     # extra child count = excluded-types mask (1 players, 2 bots, 4 other objects); see patch_touch.py
        # Z at the block; block and G become its children (block = child 0)
        tr_set(ztr, pos=(zx, zy, sc.tr[z]['pos'][2]), sc=(1.0, 1.0, 1.0), q=zrot(zr), father=0)
        _set_tr(ztr, [b, pt] + dummies, 0); sc.tr[z] = tr_parse(ztr.body)
        tr_set(sc.by[b], pos=(0.0, 0.0, bv['pos'][2]), q=zrot(0.0), father=z); sc.tr[b] = tr_parse(sc.by[b].body)
        # The visible block must not fire its own trigger: it sits inside it, and its (anchored = kinematic) Rigidbody2D counts as a toucher
        # at level start, so the targets vanished at once. Without a body the block is a plain static collider: solid, and silent to the trigger.
        bgo = sc.tr[b]['go'][1]; gob = sc.by[bgo]; kk = struct.unpack_from('<i', gob.body, 0)[0]
        keep = [(f_, q_) for f_, q_ in (struct.unpack_from('<iq', gob.body, 4 + 12 * ii) for ii in range(kk)) if not (q_ in sc.by and dst.cid(sc.by[q_]) == 50)]
        if len(keep) != kk:
            dead = {q_ for f_, q_ in (struct.unpack_from('<iq', gob.body, 4 + 12 * ii) for ii in range(kk))} - {q_ for _, q_ in keep}
            gob.body = struct.pack('<i', len(keep)) + b''.join(struct.pack('<iq', f_, q_) for f_, q_ in keep) + gob.body[4 + 12 * kk:]
            sc.go_of[bgo] = go_parse(gob.body); dst.objs = [o for o in dst.objs if o.pid not in dead]; dst.invalidate(); sc.by = dst.index()
        # targets go under G (positions converted into Z's frame)
        kids = []; cz, sz = math.cos(math.radians(zr)), math.sin(math.radians(zr))
        for j in p.get('tg') or []:
            t = placed.get(j)
            if t is None or j == i or j in taken: warn('touch block: a target piece is missing or already used by another touch block'); continue
            taken.add(j)
            for r in [t] + game.__dict__.get('_with', {}).get(t, []):
                v = sc.tr[r]
                if v['father'][1]: continue
                dx, dy = v['pos'][0] - zx, v['pos'][1] - zy
                tr_set(sc.by[r], pos=(dx * cz + dy * sz, -dx * sz + dy * cz, v['pos'][2]), q=zrot(zdeg(v['q']) - zr), father=pt)
                sc.tr[r] = tr_parse(sc.by[r].body); kids.append(r)
        _set_tr(sc.by[pt], kids, z); sc.tr[pt] = tr_parse(sc.by[pt].body)
        for dm in dummies: _set_tr(sc.by[dm], [], z); sc.tr[dm] = tr_parse(sc.by[dm].body)
        rs = p.get('rs')                          # RESIZE: [width factor, height factor]; the copies are built at the same spot with the new size and shown on touch
        mv = p.get('mv') or ([0.0, 0.0] if rs else None)
        if rep_ and mv and kids:          # repeat Move / Resize: no copies; the game shifts and scales the targets on every touch
            fx = fy = 1.0
            if rs:
                try: fx = max(0.05, min(20.0, float(rs[0]))); fy = max(0.05, min(20.0, float(rs[1])))
                except Exception: fx = fy = 1.0
            dx, dy = float(mv[0]), float(mv[1]); dm = dummies[1]
            tr_set(sc.by[dm], pos=(dx * cz + dy * sz, -dx * sz + dy * cz, 0.0), sc=(fx, fy, 1000.0 + max(0.0, min(60.0, float((p.get('mvt', 1) if p.get('mv') else p.get('rst', 1)) or 0))))); sc.tr[dm] = tr_parse(sc.by[dm].body)
            # driver: a kinematic body (no collider) plus a moving-platform script on dummy 2, pointed at (state, targets)
            drv, park = dummies[2], dummies[3]; go = sc.tr[drv]['go'][1]
            rb = next(o for o in dst.objs if dst.cid(o) == 50); nb = bytearray(rb.body); struct.pack_into('<iq', nb, 0, 0, go)
            rid = dst.next_pid(); dst.objs.append(Obj(rid, rb.ti, bytes(nb)))
            gb = sc.by[go].body; n_ = struct.unpack_from('<i', gb, 0)[0]
            sc.by[go].body = struct.pack('<i', n_ + 1) + gb[4:4 + 12 * n_] + struct.pack('<iq', 0, rid) + gb[4 + 12 * n_:]
            dst.invalidate(); sc.by = dst.index(); sc.go_of[go] = go_parse(sc.by[go].body)
            if not add_glide(game, dst, sc, drv, park, (0.0, 0.0), 1.0): warn('touch block: could not build the timer, repeat will not work')
            for c_ in sc.go_of[go]['comps']:
                o = sc.by.get(c_[1])
                if o is not None and dst.cid(o) == 114:
                    mb = bytearray(o.body); struct.pack_into('<iq', mb, 32, 0, dm); struct.pack_into('<iq', mb, 44, 0, pt); o.body = bytes(mb)
        elif mv and kids:
            # MOVE TRIGGER (key mv = [dx, dy], world units): copies of the targets are built at the new spot inside an INACTIVE group S, the LAST
            # child of the visible block. Touching hides the originals (child 1, as above) and switches S on (patch_touch.py v3): the targets move there.
            # The block is scaled (child 0 of Z, at 0,0 with no turn), so S undoes that scale and sits exactly in Z's frame.
            for step in range(1, 2):
                dx, dy = float(mv[0]), float(mv[1]); s_ = empty('MoveTargets'); sc.set_active(s_, False)
                bsx, bsy = sc.tr[b]['sc'][0] or 1.0, sc.tr[b]['sc'][1] or 1.0
                tr_set(sc.by[s_], sc=(1.0 / bsx, 1.0 / bsy, 1.0))
                kids2 = []; secs = float(p.get('mvt', 1)) if p.get('mv') else (max(0.0, float(p.get('rst', 1) or 0)) if rs else 0.0); marks = []
                fx = fy = 1.0
                if rs:
                    try: fx = max(0.05, min(20.0, float(rs[0]))); fy = max(0.05, min(20.0, float(rs[1])))
                    except Exception: fx = fy = 1.0
                for j in p.get('tg') or []:
                    if j not in taken or j >= len(m['pieces']) or placed.get(j) is None: continue
                    q = dict(m['pieces'][j]); n_ = step - 1 if secs > 0 else step
                    q['x'] = float(q['x']) + n_ * dx; q['y'] = float(q['y']) + n_ * dy
                    for key in ('att', 'tg', 'mv'): q.pop(key, None)
                    total = lambda f, n: max(0.05, min(20.0, f ** n))
                    gx, gy = total(fx, step) / total(fx, step - 1), total(fy, step) / total(fy, step - 1)
                    if rs:                                   # size this stage starts at (instant: ends at)
                        q['wx'] = float(q.get('wx', 1) or 1) * total(fx, n_); q['wy'] = float(q.get('wy', 1) or 1) * total(fy, n_)
                    t2 = place_piece(game, name, dst, sc, q, warn)
                    if t2 is None: continue
                    for r in [t2] + game.__dict__.get('_with', {}).get(t2, []):
                        v = sc.tr[r]
                        if v['father'][1]: continue
                        ddx, ddy = v['pos'][0] - zx, v['pos'][1] - zy
                        tr_set(sc.by[r], pos=(ddx * cz + ddy * sz, -ddx * sz + ddy * cz, v['pos'][2]), q=zrot(zdeg(v['q']) - zr), father=s_)
                        sc.tr[r] = tr_parse(sc.by[r].body); kids2.append(r)
                        if secs > 0:
                            x0, y0 = sc.tr[r]['pos'][:2]; end = (x0 + dx * cz + dy * sz, y0 - dx * sz + dy * cz)
                            sx0, sy0 = sc.tr[r]['sc'][0], sc.tr[r]['sc'][1]
                            got = add_glide(game, dst, sc, r, s_, end, max(secs, 0.1), ((sx0, sy0), (sx0 * gx, sy0 * gy)) if rs else None)
                            if got: marks += got
                            elif rs:
                                warn('touch block: "%s" cannot grow gradually, it changes size at once' % q['id'])
                                tr_set(sc.by[r], sc=(sx0 * gx, sy0 * gy, sc.tr[r]['sc'][2])); sc.tr[r] = tr_parse(sc.by[r].body)
                            else:
                                warn('touch block: "%s" cannot glide, it jumps instead' % q['id'])
                                tr_set(sc.by[r], pos=(end[0], end[1], sc.tr[r]['pos'][2])); sc.tr[r] = tr_parse(sc.by[r].body)
                _set_tr(sc.by[s_], kids2 + marks, b); sc.tr[s_] = tr_parse(sc.by[s_].body)
                _set_tr(sc.by[b], sc.children(b) + [s_], z); sc.tr[b] = tr_parse(sc.by[b].body)
        sps = [j for j in (p.get('sp') or []) if isinstance(j, int)]
        spw = [e for e in (p.get('spw') or []) if isinstance(e, dict) and e.get('id')]       # NEW objects: {id, x, y, rot, an, ...} built from scratch, not placed at the start
        if (sps or spw) and (mv or rep_):
            warn('touch block: "Spawn on touch" cannot be combined with Move / Resize / Repeat on the same block, the spawn list is ignored'); sps = []; spw = []
        if sps or spw:
            # SPAWN ON TOUCH (key sp = indices of pieces that are NOT there at the start): built inside an INACTIVE group S, the LAST child of the
            # visible block, like the Move trigger's copies. Touching switches S on (patch_touch.py v3), so the objects appear where they were placed.
            s_ = empty('SpawnTargets'); sc.set_active(s_, False)
            bsx, bsy = sc.tr[b]['sc'][0] or 1.0, sc.tr[b]['sc'][1] or 1.0
            tr_set(sc.by[s_], sc=(1.0 / bsx, 1.0 / bsy, 1.0))
            kids3 = []
            for j in sps:
                t = placed.get(j)
                if t is None or j == i or j in taken: warn('touch block: a spawn piece is missing or already used by another touch block'); continue
                taken.add(j)
                for r in [t] + game.__dict__.get('_with', {}).get(t, []):
                    v = sc.tr[r]
                    if v['father'][1]: continue
                    dx, dy = v['pos'][0] - zx, v['pos'][1] - zy
                    tr_set(sc.by[r], pos=(dx * cz + dy * sz, -dx * sz + dy * cz, v['pos'][2]), q=zrot(zdeg(v['q']) - zr), father=s_)
                    sc.tr[r] = tr_parse(sc.by[r].body); kids3.append(r)
            for e in spw:
                try: q = dict(e); q['x'] = float(q['x']); q['y'] = float(q['y'])
                except Exception: warn('touch block: a spawn entry has no valid position, skipped'); continue
                q.setdefault('rot', 0); q.setdefault('scale', 1); q.setdefault('flip', False)
                for key in ('att', 'tg', 'mv', 'sp', 'spw'): q.pop(key, None)
                extra_roots = []
                if q.get('bot'):                                   # a BOT: copied from level 1 like 2P bots, then moved into the hidden group
                    try:
                        bsrc, bssc = game.donor('level1'); g1 = bssc.find_root('Game')
                        bb = next(c for c in bssc.children(g1) if bssc.name_of_tr(c) == 'Stickman.Bot')
                        t = clone_subtree(game, name, dst, sc, 'level1', bsrc, bssc, bb, warn)
                        bv = sc.tr[t]; bsx = -abs(bv['sc'][0]) if q.get('flip') else abs(bv['sc'][0])
                        tr_set(sc.by[t], pos=(q['x'], q['y'], bv['pos'][2]), sc=(bsx, bv['sc'][1], bv['sc'][2]), father=0)
                        sc.tr[t] = tr_parse(sc.by[t].body); sc.set_active(t, True)
                        hw_ = int(q.get('hw') or 0) if not q.get('tnt') else 0
                        set_bot_weapon(sc, dst, t, hw_, warn)              # explicit 0 too, so the copy never inherits level 1's weapon
                        if q.get('tnt'):                                   # TNT barrel in the front hand; the barrel moves into the hidden group with the bot
                            wtnt = hold_tnt(game, name, dst, sc, t, warn)
                            if wtnt is not None: extra_roots.append(wtnt)
                    except Exception as ex:
                        warn('touch block: could not build a spawn bot (%s)' % ex); continue
                else:
                    t = place_piece(game, name, dst, sc, q, warn)
                if t is None: continue
                for r in [x for t0 in [t] + extra_roots for x in [t0] + game.__dict__.get('_with', {}).get(t0, [])]:
                    v = sc.tr[r]
                    if v['father'][1]: continue
                    dx, dy = v['pos'][0] - zx, v['pos'][1] - zy
                    tr_set(sc.by[r], pos=(dx * cz + dy * sz, -dx * sz + dy * cz, v['pos'][2]), q=zrot(zdeg(v['q']) - zr), father=s_)
                    sc.tr[r] = tr_parse(sc.by[r].body); kids3.append(r)
            _set_tr(sc.by[s_], kids3, b); sc.tr[s_] = tr_parse(sc.by[s_].body)
            _set_tr(sc.by[b], sc.children(b) + [s_], z); sc.tr[b] = tr_parse(sc.by[b].body)
            gm = sc.find_root('Game')       # spawned bots must live under Game like placed bots
            if gm is not None and any(e.get('bot') for e in spw):
                gv = sc.tr[gm]
                if max(abs(gv['pos'][0]), abs(gv['pos'][1])) < 1e-4 and abs(gv['sc'][0] - 1) < 1e-4 and abs(gv['sc'][1] - 1) < 1e-4:
                    tr_set(sc.by[z], father=gm); sc.tr[z] = tr_parse(sc.by[z].body)
                    _set_tr(sc.by[gm], sc.children(gm) + [z], 0); sc.tr[gm] = tr_parse(sc.by[gm].body)
                else: warn('touch block: Game object is offset, bot fix skipped')
        if not kids and not sps and not spw and not win_ and not coll_: warn('touch block: no target pieces selected')

def red_like_blue(sc, dst, g):
    """2 Player: red (P.2) uses blue's physics layer (3) so it touches the same things blue does; both hands may grab layer 3."""
    by = dst.index()
    for pn in ('P.1', 'P.2'):
        k = sc.kid(g, pn)
        if k is None: continue
        for gid in sc.subtree(k)[0]:
            go = by[gid]; b = bytearray(go.body); n = struct.unpack_from('<i', b, 0)[0]
            if pn == 'P.2' and struct.unpack_from('<I', b, 4 + 12 * n)[0] == 1:
                struct.pack_into('<I', b, 4 + 12 * n, 3); go.body = bytes(b)
            for i in range(n):
                c = by.get(struct.unpack_from('<iq', b, 4 + 12 * i)[1])
                if c is not None and dst.cid(c) == 114 and len(c.body) >= 48 and struct.unpack_from('<q', c.body, 20)[0] == GRABBING_SCRIPT:
                    d = bytearray(c.body); struct.pack_into('<I', d, 44, struct.unpack_from('<I', d, 44)[0] | 8); c.body = bytes(d)

def build_pvp(game, level, m, warn):
    name = 'level%d' % level; dst = game.sf(name); sc = Scene(dst)
    g = sc.find_root('Game.PvP')
    if g is None: raise SystemExit('level %d has no Game.PvP root - choose other --pvp-levels' % level)
    clear_pieces(sc, ('Game.PvP',))
    for pn, key in (('P.1', 'p1'), ('P.2', 'p2')):
        k = sc.kid(g, pn)
        if k is not None and key in m['spawns']:
            x, y = m['spawns'][key]; tr_set(sc.by[k], pos=(x, y, sc.tr[k]['pos'][2]))
    for k in sc.children(g):
        if sc.name_of_tr(k) in ('Platform.3', 'Piston'): sc.set_active(k, False)
    set_camera(dst, m.get('camera', 4.5))
    apply_no_weapons(sc, m, warn)
    n = 0; placed = {}
    for pi, p in enumerate(m['pieces']):
        tp = place_piece(game, name, dst, sc, p, warn)
        if tp is not None: n += 1; placed[pi] = tp
    pvp_npcs(game, name, dst, sc, m, placed, warn)
    attach_pieces(game, dst, sc, placed, m, warn)
    link_touch(game, name, dst, sc, placed, m, warn)
    set_no_grab(sc, bool(m.get('noGrab')))
    return n

def pvp_npcs(game, name, dst, sc, m, placed, warn):
    """Bots and bosses on a 2 Player arena. The arena has none of its own, so every one is copied in (bots from level 1)."""
    if not m.get('npcs'): return
    safe_npcs(m, warn)
    for n in m.get('npcs', []):
        if n.get('type', 'Stickman.Bot') != 'Stickman.Bot': place_boss(game, name, dst, sc, n, warn); continue
        src, ssc = game.donor('level1'); g1 = ssc.find_root('Game')
        b = next(c for c in ssc.children(g1) if ssc.name_of_tr(c) == 'Stickman.Bot')
        t = clone_subtree(game, name, dst, sc, 'level1', src, ssc, b, warn)
        v = sc.tr[t]; sx = -abs(v['sc'][0]) if n.get('flip') else abs(v['sc'][0])
        tr_set(sc.by[t], pos=(float(n['x']), float(n['y']), v['pos'][2]), sc=(sx, v['sc'][1], v['sc'][2]), father=0)
        sc.tr[t] = tr_parse(sc.by[t].body); sc.set_active(t, True)
        set_bot_weapon(sc, dst, t, int(n.get('hw') or 0), warn)
        if not n.get('hw') and n.get('wp'): arm_bot(game, name, dst, sc, t, n['wp'], warn)
        if n.get('tnt'): hold_tnt(game, name, dst, sc, t, warn)
        for gb in n.get('grab', []):
            tp = placed.get(gb.get('piece'))
            if tp is not None: grab_piece(game, name, dst, sc, t, 'Hand.2' if gb.get('hand', 2) == 2 else 'Hand.1', tp, warn, gb.get('at'))

def enable_boss_cam(game, dst):
    """EXPERIMENT: switch on the game's own CameraBossFight component (script path id found by name) in this scene."""
    sfg = SF(game.fs.read('globalgamemanagers.assets')); cbf = None
    for o in sfg.objs:
        if sfg.cid(o) == 115:
            l = struct.unpack_from('<I', o.body, 0)[0]
            if o.body[4:4 + l] == b'CameraBossFight': cbf = o.pid
    n = 0
    for o in dst.objs:
        if dst.cid(o) == 114 and len(o.body) == 44 and struct.unpack_from('<q', o.body, 20)[0] == cbf:
            b = bytearray(o.body); b[12] = 1; o.body = bytes(b); n += 1
    return n

def disable_boss_cam(game, dst):
    sfg = SF(game.fs.read('globalgamemanagers.assets')); cbf = None
    for o in sfg.objs:
        if sfg.cid(o) == 115:
            l = struct.unpack_from('<I', o.body, 0)[0]
            if o.body[4:4 + l] == b'CameraBossFight': cbf = o.pid
    n = 0
    for o in dst.objs:
        if dst.cid(o) == 114 and len(o.body) == 44 and struct.unpack_from('<q', o.body, 20)[0] == cbf:
            b = bytearray(o.body); b[12] = 0; o.body = bytes(b); n += 1
    return n

HIDE_X = 900.0      # far right of every map: the stand-in bot's sealed box

def hidden_bot(m):
    """A 1 Player map with no Bot or Boss (it is won by the survive timer or a Win Block): the game needs at least one bot, and wins the
    moment there are none. So one stand-in bot is put far away, shut in a box of anchored blocks where nothing can reach or kill it."""
    if m.get('npcs') and m.get('winBy') not in ('survive', 'block', 'collect'): return    # won by the timer or a Win block: knocking out the real bots must not win
    m['npcs'] = list(m.get('npcs') or []) + [{'x': HIDE_X, 'y': -1.0}]
    m['pieces'] = list(m.get('pieces', [])) + [
        {'id': 'Block.Gray', 'x': HIDE_X, 'y': -3.0, 'an': True, 'wx': 3}, {'id': 'Block.Gray', 'x': HIDE_X, 'y': 4.0, 'an': True, 'wx': 3},
        {'id': 'Block.Gray', 'x': HIDE_X - 4.0, 'y': 0.5, 'an': True, 'wy': 3}, {'id': 'Block.Gray', 'x': HIDE_X + 4.0, 'y': 0.5, 'an': True, 'wy': 3}]

def build_sp(game, level, m, warn):
    hidden_bot(m)
    safe_npcs(m, warn)
    name = 'level%d' % level; dst = game.sf(name); sc = Scene(dst)
    g = sc.find_root('Game')
    if g is None: raise SystemExit('level %d has no Game root - choose other --sp-levels' % level)
    bots = [c for c in sc.children(g) if sc.name_of_tr(c) == 'Stickman.Bot'] + \
           [r for r in sc.roots() if sc.name_of_tr(r) == 'Stickman.Bot']
    mixed = any(x.get('type', 'Stickman.Bot') == 'Stickman.Bot' for x in m.get('npcs', []))
    own = None if mixed else next((x for x in m.get('npcs', []) if boss_level(x)), None)   # the map is built on this boss's own level
    own_root = sc.find_root(own['type']) if own else None
    clear_pieces(sc, ('Game', 'Stickman.Bot') + ((own['type'],) if own_root else ()))
    pl = sc.kid(g, 'Stickman.Player')
    if pl is not None and 'p1' in m['spawns']:
        x, y = m['spawns']['p1']; tr_set(sc.by[pl], pos=(x, y, sc.tr[pl]['pos'][2]))
    for k in sc.children(g):
        if sc.name_of_tr(k) in ('Platform.3', 'Piston'): sc.set_active(k, False)
    set_camera(dst, m.get('camera', 4.5))
    apply_no_weapons(sc, m, warn)
    npcs = [n for n in m.get('npcs', []) if n.get('type', 'Stickman.Bot') == 'Stickman.Bot']
    for n in m.get('npcs', []):
        if n is own and own_root is not None:
            v = sc.tr[own_root]; sx = -v['sc'][0] if n.get('flip') else v['sc'][0]
            tr_set(sc.by[own_root], pos=(float(n['x']), float(n['y']), v['pos'][2]), sc=(sx, v['sc'][1], v['sc'][2]))
            sc.tr[own_root] = tr_parse(sc.by[own_root].body)
        elif own_root is not None and n.get('type') == own['type']:       # same boss again: duplicate it inside its own level
            t = clone_subtree(game, name, dst, sc, name, dst, sc, own_root, warn)
            v = sc.tr[t]; sx = abs(v['sc'][0]) * (-1 if n.get('flip') else 1)
            tr_set(sc.by[t], pos=(float(n['x']), float(n['y']), v['pos'][2]), sc=(sx, v['sc'][1], v['sc'][2]), father=0)
            sc.tr[t] = tr_parse(sc.by[t].body); sc.set_active(t, True)
        elif boss_level(n):
            if mixed: place_boss(game, name, dst, sc, n, warn)
            else: warn('only one boss type per map: %s skipped' % n['type'])
    if not bots and npcs:
        src, ssc = game.donor('level1'); g1 = ssc.find_root('Game')
        b = next(c for c in ssc.children(g1) if ssc.name_of_tr(c) == 'Stickman.Bot')
        t = clone_subtree(game, name, dst, sc, 'level1', src, ssc, b, warn)
        tr_set(sc.by[t], father=0); sc.tr[t] = tr_parse(sc.by[t].body); bots = [t]
    bot_of = {}
    for i, n in enumerate(npcs):
        if i < len(bots): t = bots[i]
        else:
            t = clone_subtree(game, name, dst, sc, name, dst, sc, bots[0], warn)
            v = sc.tr[t]; tr_set(sc.by[t], father=sc.tr[bots[0]]['father'][1])
            fa = sc.tr[bots[0]]['father'][1]
            if fa:
                pb = bytearray(sc.by[fa].body); cnt = struct.unpack_from('<i', pb, 52)[0]
                pb[56 + 12 * cnt:56 + 12 * cnt] = b''
                ins = struct.pack('<iq', 0, t)
                pb = pb[:56] + pb[56:56 + 12 * cnt] + ins + pb[56 + 12 * cnt:]
                struct.pack_into('<i', pb, 52, cnt + 1); sc.by[fa].body = bytes(pb)
                sc.tr[fa] = tr_parse(sc.by[fa].body)
                tr_set(sc.by[t], father=fa)
            sc.tr[t] = tr_parse(sc.by[t].body)
        v = sc.tr[t]; sx = abs(v['sc'][0]) * (1 if v['sc'][0] >= 0 else -1)
        if n.get('flip'): sx = -sx
        tr_set(sc.by[t], pos=(float(n['x']), float(n['y']), v['pos'][2]), sc=(sx, v['sc'][1], v['sc'][2]))
        sc.tr[t] = tr_parse(sc.by[t].body); sc.set_active(t, True)
        set_bot_weapon(sc, dst, t, int(n.get('hw') or 0), warn)          # explicit, so cloned bots do not inherit a weapon
        if not n.get('hw') and n.get('wp'): arm_bot(game, name, dst, sc, t, n['wp'], warn)
        if n.get('tnt'): hold_tnt(game, name, dst, sc, t, warn)
        bot_of[i] = t
    for extra in bots[len(npcs):]:
        sc.set_active(extra, False)
    cnt = 0; placed = {}
    for pi, p in enumerate(m['pieces']):
        tp = place_piece(game, name, dst, sc, p, warn)
        if tp is not None: cnt += 1; placed[pi] = tp
    for i, n in enumerate(npcs):                      # editor option "grabs": hand starts attached to a placed piece
        for gb in n.get('grab', []) if i in bot_of else []:
            tp = placed.get(gb.get('piece'))
            if tp is None: warn('NPC grab: target piece not placed'); continue
            grab_piece(game, name, dst, sc, bot_of[i], 'Hand.2' if gb.get('hand', 2) == 2 else 'Hand.1', tp, warn, gb.get('at'))
    attach_pieces(game, dst, sc, placed, m, warn)
    link_touch(game, name, dst, sc, placed, m, warn)
    if m.get('cameraFollow') and pl is not None:       # a boss map with Follow cam: switch the game's boss camera off so it does not fight the follow camera
        disable_boss_cam(game, dst)
    if m.get('cameraFollow') and pl is not None:      # editor option "Follow cam". Not the game's boss camera: that one made the bot unkillable
        add_camera_follow(game, dst, sc, pl, warn, offset=m.get('cameraOffset'))
    set_no_grab(sc, bool(m.get('noGrab')))
    if os.environ.get('RH_CBF'): print('boss cam enabled:', enable_boss_cam(game, dst))
    return cnt

BOT_WEAPON_OFF = 32      # int field on the bot's 164-byte script: 0 none, 1 Spear 2 Kunai 3 Bat 4 Staff 5 Machete 6 Mace 7 Nunchaku (level 14 uses 5)

def set_bot_weapon(sc, dst, bot, idx, warn):
    """NPC option "Holds (game weapon)": the bot's own weapon slot, exactly like level 14."""
    if not 0 <= idx <= 7: warn('NPC game weapon %d not supported; skipped' % idx); return False
    for c in sc.go_of[sc.tr[bot]['go'][1]]['comps']:
        o = sc.by[c[1]]
        if dst.cid(o) == 114 and len(o.body) == 164:
            b = bytearray(o.body); struct.pack_into('<i', b, BOT_WEAPON_OFF, idx); o.body = bytes(b); return True
    warn('bot weapon script not found; weapon skipped'); return False

def grab_piece(game, name, dst, sc, bot, handname, t, warn, at=None):
    """Pin the bot's hand (arm tip) to placed piece `t`: hinge to its Rigidbody2D, or to the world point if the piece is static."""
    hand = sc.kid(bot, handname); arm = sc.kid(hand, 'Arm') if hand is not None else None
    if arm is None: warn('NPC grab: hand not found'); return
    agid = sc.tr[arm]['go'][1]
    arb = next(c[1] for c in sc.go_of[agid]['comps'] if dst.cid(sc.by[c[1]]) == 50)
    gos, trs, comps = sc.subtree(t)
    for w in game.__dict__.get('_with', {}).get(t, []):
        g2, t2s, c2 = sc.subtree(w); gos += g2; trs += t2s; comps += c2
    def world(x_t, x=0.0, y=0.0):
        while x_t and x_t in sc.tr:
            v = sc.tr[x_t]; r = math.radians(zdeg(v['q'])); x, y = x * v['sc'][0], y * v['sc'][1]
            x, y = v['pos'][0] + x * math.cos(r) - y * math.sin(r), v['pos'][1] + x * math.sin(r) + y * math.cos(r)
            x_t = v['father'][1]
        return x, y
    def local(x_t, x, y):
        chain = []
        while x_t and x_t in sc.tr: chain.append(sc.tr[x_t]); x_t = sc.tr[x_t]['father'][1]
        for v in reversed(chain):
            r = math.radians(zdeg(v['q'])); x, y = x - v['pos'][0], y - v['pos'][1]
            x, y = x * math.cos(r) + y * math.sin(r), -x * math.sin(r) + y * math.cos(r)
            x, y = x / (v['sc'][0] or 1), y / (v['sc'][1] or 1)
        return x, y
    spot = (float(at[0]), float(at[1])) if at else world(t)
    # the moving part (chain link, plank...) closest to the chosen spot
    movable = [(x_t, c[1]) for x_t in trs for c in sc.go_of[sc.tr[x_t]['go'][1]]['comps'] if c[1] in sc.by and dst.cid(sc.by[c[1]]) == 50]
    near = min(movable, key=lambda e: math.hypot(world(e[0])[0] - spot[0], world(e[0])[1] - spot[1]), default=None)
    prb = near[1] if near else None
    dsf, dsc = game.donor('sharedassets1.assets')
    tpl = next(o for o in dsf.objs if dsf.cid(o) == 233)
    if prb is not None:
        owner = struct.unpack_from('<q', sc.by[prb].body, 4)[0]; conn = arb; anc = local(near[0], *spot); canc = (1.2, 0.0)
    else:
        owner = agid; conn = 0; anc = (1.2, 0.0); canc = spot
    pid = dst.next_pid()
    body = struct.pack('<iqiiiqffii2f2fiffiff', 0, owner, 1, 0, 0, conn, float('inf'), float('inf'), 3, 0,
                       anc[0], anc[1], canc[0], canc[1], 0, 0.0, 10000.0, 0, 0.0, 359.0)
    dst.objs.append(Obj(pid, map_type(dst, dsf, tpl.ti), body)); dst.invalidate(); sc.by = dst.index()
    o = sc.by[owner]; n = struct.unpack_from('<i', o.body, 0)[0]; end = 4 + 12 * n
    o.body = struct.pack('<i', n + 1) + o.body[4:end] + struct.pack('<iq', 0, pid) + o.body[end:]
    sc.go_of[owner] = go_parse(o.body)

def hold_tnt(game, name, dst, sc, bot, warn):
    """NPC option "TNT barrel": pose and barrel copied from the holding bot in level 23."""
    for hn, deg in (('Hand.1', -55.0), ('Hand.2', 19.2)):
        h = sc.kid(bot, hn)
        if h is None: warn('NPC TNT: hand not found'); return
        r = math.radians(deg) / 2
        tr_set(sc.by[h], q=(0.0, 0.0, math.sin(r), math.cos(r))); sc.tr[h] = tr_parse(sc.by[h].body)
    v = sc.tr[bot]; face = 1 if v['sc'][0] >= 0 else -1          # level 23: bot scale x < 0, barrel on its left
    bx, by, rot = v['pos'][0] + 0.6 * face, v['pos'][1] - 0.15, 15.0 * face
    w = place_piece(game, name, dst, sc, dict(id='Barrel', x=bx, y=by, rot=rot), warn)
    if w is None: return
    for c in sc.go_of[sc.tr[bot]['go'][1]]['comps']:            # no joint: level 23 sets these and the bot grabs it himself
        o = sc.by[c[1]]
        if dst.cid(o) == 114 and len(o.body) == 464:
            body = bytearray(o.body); struct.pack_into('<iif', body, 252, 1, 1, 35.0); o.body = bytes(body)
            return w
    warn('NPC TNT: bot script not found')

def arm_bot(game, name, dst, sc, bot, wp, warn):
    """NPC option "Holds": place weapon prefab `wp` in the bot's front hand and pin it there with a HingeJoint2D to the arm's Rigidbody2D."""
    hand = sc.kid(bot, 'Hand.2'); arm = sc.kid(hand, 'Arm') if hand is not None else None
    if arm is None or wp not in PIECES: warn('NPC weapon "%s" skipped' % wp); return
    rb = next(c[1] for c in sc.go_of[sc.tr[arm]['go'][1]]['comps'] if dst.cid(sc.by[c[1]]) == 50)
    def world(x, y):
        for t in (arm, hand, bot):
            v = sc.tr[t]; r = math.radians(zdeg(v['q'])); x, y = x * v['sc'][0], y * v['sc'][1]
            x, y = v['pos'][0] + x * math.cos(r) - y * math.sin(r), v['pos'][1] + x * math.sin(r) + y * math.cos(r)
        return x, y
    hx, hy = world(1.2, 0.0); ex, ey = world(0.0, 0.0)       # the hand, and the elbow it points away from
    w = place_piece(game, name, dst, sc, dict(id=wp, x=hx, y=hy, rot=math.degrees(math.atan2(hy - ey, hx - ex))), warn)
    if w is None: return
    dsf, dsc = game.donor('sharedassets1.assets')
    tpl = next(o for o in dsf.objs if dsf.cid(o) == 233)
    g = sc.tr[w]['go'][1]; pid = dst.next_pid()
    body = struct.pack('<iqiiiqffii2f2fiffiff', 0, g, 1, 0, 0, rb, float('inf'), float('inf'), 3, 0,
                       0.0, 0.0, 1.2, 0.0, 0, 0.0, 10000.0, 0, 0.0, 359.0)
    dst.objs.append(Obj(pid, map_type(dst, dsf, tpl.ti), body)); dst.invalidate(); sc.by = dst.index()
    o = sc.by[g]; n = struct.unpack_from('<i', o.body, 0)[0]; end = 4 + 12 * n
    o.body = struct.pack('<i', n + 1) + o.body[4:end] + struct.pack('<iq', 0, pid) + o.body[end:]
    sc.go_of[g] = go_parse(o.body)

BOSS_LEVELS = {0: 10, 1: 20, 3: 30, 4: 40, 5: 50, 6: 60, 7: 70, 9: 80, 10: 100, 11: 110, 12: 120}   # Stickman.Boss.N -> a level that has it

def boss_level(n):
    return next((l for k, l in BOSS_LEVELS.items() if n.get('type') == 'Stickman.Boss.%d' % k), None)

MIX_OK = (1, 4, 5, 6, 7, 9, 12)   # bosses that survived load + restarts next to normal bots; the others break the level

def safe_npcs(m, warn):
    """Safeguard: never build a boss + bot mix that is known to break the level (the boss is kept, the bots are left out)."""
    npcs = m.get('npcs', [])
    bots = [n for n in npcs if n.get('type', 'Stickman.Bot') == 'Stickman.Bot']
    bad = [n['type'] for n in npcs if boss_level(n) and int(n['type'].rsplit('.', 1)[1]) not in MIX_OK]
    if bots and bad:
        warn('map "%s": %s breaks the level next to normal bots, so the bots were left out' % (m.get('name', '?'), bad[0].replace('Stickman.', '').replace('.', ' ')))
        m['npcs'] = [n for n in npcs if n not in bots]

def map_template(m, default):
    if any(n.get('type', 'Stickman.Bot') == 'Stickman.Bot' for n in m.get('npcs', [])): return default
    return next((boss_level(n) for n in m.get('npcs', []) if boss_level(n)), default)

def place_boss(game, name, dst, sc, n, warn):
    kind = n.get('type', '')
    lv = next((l for k, l in BOSS_LEVELS.items() if kind == 'Stickman.Boss.%d' % k), None)
    if lv is None: warn('unknown NPC "%s" skipped' % kind); return
    sname = 'level%d' % lv; src, ssc = game.donor(sname)
    root = ssc.find_root(kind)
    if root is None: warn('%s not found in %s; skipped' % (kind, sname)); return
    t = clone_subtree(game, name, dst, sc, sname, src, ssc, root, warn)
    v = sc.tr[t]; sx = -v['sc'][0] if n.get('flip') else v['sc'][0]
    tr_set(sc.by[t], pos=(float(n['x']), float(n['y']), v['pos'][2]), sc=(sx, v['sc'][1], v['sc'][2]), father=0)
    sc.tr[t] = tr_parse(sc.by[t].body); sc.set_active(t, True)

def plain_sp_levels(game, first=False):
    out = []
    for L in SP_DEFAULT:
        try: sc = Scene(game.sf('level%d' % L))
        except KeyError: continue
        g = sc.find_root('Game')
        if g is None: continue
        odd = [sc.name_of_tr(r) for r in sc.roots()
               if sc.name_of_tr(r) not in SP_SKIP_NAMES and sc.name_of_tr(r) not in PLAIN_OK]
        has_bot = any(sc.name_of_tr(c) == 'Stickman.Bot' for c in sc.children(g)) or sc.find_root('Stickman.Bot') is not None
        if not odd and has_bot:
            out.append(L)
            if first: break           # the importer only needs one; reading all 120 levels is slow
    return out

PLAIN_OK = set(v['name'] for v in PIECES.values())

def patch_html(path, sp_new, pvp_new):
    """Append the new maps to the menu's 1 Player / 2 Players lists. Existing entries (also earlier imports) stay."""
    s = open(path, encoding='utf-8').read(); o = s
    def old_list(var):
        m = re.search(r"  var %s = (\[[^\n]*\]);\n" % var, s)
        return json.loads(m.group(1)) if m else []
    def merge(old, new):
        have = {e[1] for e in old}; res = [list(e) for e in old] + [[nm, L] for L, nm in new if L not in have]
        seen = {}
        for e in res:                                    # same name twice -> number them so they can be told apart
            seen[e[0].split(' #')[0]] = seen.get(e[0].split(' #')[0], 0) + 1
        cnt = {}
        for e in res:
            base = e[0].split(' #')[0]
            if seen[base] > 1:
                cnt[base] = cnt.get(base, 0) + 1; e[0] = '%s #%d' % (base, cnt[base])
        return res
    def drop_same(old, new):                         # re-importing a map replaces its older copy instead of piling up '#1 #2 #3'
        names = {nm for _, nm in new}
        return [e for e in old if e[0].split(' #')[0] not in names]
    sp_all = merge(drop_same(old_list('__newSp'), sp_new), sp_new); pvp_all = merge(drop_same(old_list('__newPvp'), pvp_new), pvp_new)
    s = re.sub(r"  var __new(?:Sp|Pvp) = [^\n]*\n|  __new(?:Sp|Pvp)\.forEach[^\n]*\n", "", s)
    m = re.search(r"  for \(var i = 1; i <= 120; i\+\+\) lists\.sp\.push\([^\n]*\n", s)
    if m:
        add = ("  var __newSp = %s;\n  __newSp.forEach(function (e, k) { lists.sp.push(['Level ' + (121 + k) + ' - ' + e[0], 121 + k]); });   // value = level number; the patched game maps levels 121+ to the custom scenes (see set_level_limit.py)\n" % json.dumps(sp_all))
        s = s[:m.end()] + add + s[m.end():]
    m2 = re.search(r"  \[['\"]Custom map 1 \(test\)['\"][^\n]*\n", s)
    if m2:
        add = ("  var __newPvp = %s;\n  __newPvp.forEach(function (e) { lists.pvp.push(['NEW - ' + e[0], e[1]]); });\n" % json.dumps(pvp_all))
        s = s[:m2.end()] + add + s[m2.end():]
    s = s.replace('var SP_LAST = 120;', 'var SP_LAST = 99999;')   # custom solo maps are plain levels 121+ now, no special 2-read hand-off
    patch_html.sp_all = sp_all
    if s != o: open(path, 'w', encoding='utf-8').write(s)
    return bool(m) and bool(m2)

def main():
    ap = argparse.ArgumentParser(description='Add editor maps (1P and 2P) to Ragdoll Hit as NEW maps')
    ap.add_argument('layouts'); ap.add_argument('game'); ap.add_argument('out', nargs='?')
    ap.add_argument('--sp-template', type=int, help='existing 1P level to copy as the base of each new 1P map')
    ap.add_argument('--sp-level', type=int, default=119, help='existing 1P level to OVERWRITE with your solo map (default 119)')
    ap.add_argument('--sp-overwrite', action='store_true', help='OLD behaviour: overwrite --sp-level instead of adding each solo map as a brand-new level')
    ap.add_argument('--restore-from', help='folder of an ORIGINAL game; used with --restore-levels to put back levels an earlier run overwrote')
    ap.add_argument('--restore-levels', type=int, nargs='*', default=[], help='level numbers to copy back from --restore-from (e.g. 119)')
    ap.add_argument('--pvp-level', type=int, default=169, help='existing 2P arena scene to OVERWRITE with your 2P map (default 169 = "My map 1")')
    ap.add_argument('--pvp-template', type=int, default=121, help='existing 2P arena scene to copy as the base of each new 2P map (default 121)')
    a = ap.parse_args()
    maps = json.load(open(a.layouts, encoding='utf-8'))['maps']
    for m in maps:                                   # drop pieces stacked exactly on top of each other (editor copy/paste spam)
        seen = {}; keep = []; remap = {}
        for pi, p in enumerate(m.get('pieces', [])):
            k = (p.get('id'), p.get('x'), p.get('y'), p.get('rot', 0), p.get('scale', 1), p.get('flip', False), p.get('src'), p.get('wx'), p.get('wy'))
            if k in seen: remap[pi] = seen[k]; continue
            seen[k] = len(keep); remap[pi] = len(keep); keep.append(p)
        for n in m.get('npcs', []):
            if n.get('grab'): n['grab'] = [dict(g, piece=remap[g['piece']]) for g in n['grab'] if g.get('piece') in remap]
        if len(keep) != len(m.get('pieces', [])):
            print('  map "%s": removed %d exact duplicate pieces (%d -> %d)' % (m['name'], len(m['pieces']) - len(keep), len(m['pieces']), len(keep)))
        m['pieces'] = keep
    src = os.path.abspath(a.game.rstrip('/\\')); dstdir = os.path.abspath(a.out) if a.out else src + '_patched'
    if os.path.exists(dstdir):
        if os.listdir(dstdir): raise SystemExit('Output folder exists and is not empty: ' + dstdir)
    else: os.makedirs(dstdir)
    for r, ds, fs in os.walk(src):
        rel = os.path.relpath(r, src); os.makedirs(os.path.join(dstdir, rel), exist_ok=True)
        for f in fs: shutil.copy2(os.path.join(r, f), os.path.join(dstdir, rel, f))
    print('Loading game ...'); game = Game(dstdir)
    warns = []
    def warn(s):
        if s not in warns: warns.append(s); print('  ! ' + s)
    sp_tpl = a.sp_template
    if sp_tpl is None:
        plain = plain_sp_levels(game)
        if not plain: raise SystemExit('no usable 1P template level found; pass --sp-template N')
        sp_tpl = plain[0]
    print('Existing scenes: %d (levels 0-%d). 1P template: level %d, 2P template: level %d'
          % (game.scene_count(), game.scene_count() - 1, sp_tpl, a.pvp_template))
    sp_new = []; pvp_new = []; added = []; over = []
    for m in maps:
        if m.get('mode') == 'sp':
            if a.sp_overwrite:
                L = a.sp_level; n = build_sp(game, L, m, warn); sp_new.append((L, m['name'])); over.append('level%d' % L)
                print('1P map "%s" -> OVERWROTE level %d' % (m['name'], L))
            else:                                    # default: a brand-new level appended after all existing ones
                safe_npcs(m, warn); L = game.add_scene(map_template(m, sp_tpl), 'Solo'); n = build_sp(game, L, m, warn); sp_new.append((L, m['name']))
                print('1P map "%s" -> NEW level %d (nothing overwritten)' % (m['name'], L))
        else:
            L = a.pvp_level; n = build_pvp(game, L, m, warn); pvp_new.append((L, m['name'])); over.append('level%d' % L)
            print('2P map "%s" -> OVERWROTE level %d' % (m['name'], L))
        print('   %d/%d pieces placed' % (n, len(m['pieces'])))
    repl = {t: game.sf(t).dump() for t in game.added_names + over}
    if a.restore_from and a.restore_levels:
        print('Restoring original levels %s from %s ...' % (a.restore_levels, a.restore_from)); orig = Game(os.path.abspath(a.restore_from))
        for L in a.restore_levels:
            if 'level%d' % L in over or 'level%d' % L in game.added_names: continue
            repl['level%d' % L] = orig.fs.read('level%d' % L)
    sf, paths, o, end = game.build_paths(); repl['globalgamemanagers'] = sf.dump()
    nodes = []

    for nm, data, fl in game.added_nodes: nodes.append((nm, repl.get(nm, data), fl))
    game.web.get('data.unity3d')[1] = game.fs.dump(repl, nodes)
    raw_out = game.web.dump()
    try:                                             # keep the file small: brotli + Unity marker (needs ubrotli.py + brotlicffi + brotli)
        import ubrotli; raw_out = ubrotli.compress(raw_out, quality=int(os.environ.get('RH_QUALITY', '11')))
        print('data file compressed to %.1f MB' % (len(raw_out) / 1e6))
    except Exception as e:
        print('! data file left UNCOMPRESSED (30 MB): %s' % e)
    open(game.data_path, 'wb').write(raw_out)
    html = os.path.join(dstdir, 'index.html')
    if os.path.exists(html): print('index.html menu patched' if patch_html(html, sp_new, pvp_new) else 'WARNING: index.html menu not patched')
    sp_all = getattr(patch_html, 'sp_all', [])
    if sp_all:                                       # let the 1 Player counter run through the custom maps instead of wrapping after level 120
        import set_level_limit_lib as _L
        _L.apply(dstdir, len(sp_all), min(e[1] for e in sp_all))
    print('\nDone. Patched game: ' + dstdir)
    print('Serve it with a local web server (e.g.  python -m http.server  inside that folder) and hard-refresh (Ctrl+F5).')
    for L, nm in sp_new: print('  1P map "%s" = NEW level %d (1 Player tab)' % (nm, L))
    for L, nm in pvp_new: print('  2P map "%s" = NEW level %d (2 Players tab)' % (nm, L))

if __name__ == '__main__':
    main()
