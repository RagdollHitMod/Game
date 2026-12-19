"""rh_web.py - runs inside the browser (Pyodide) for the in-game "Import maps" button. Also usable from plain Python.
run(layouts_text, root) -> dict(data=bytes, wasm=bytes|None, menu={sp:[names], pvp:[names]}, warns=[...])
root = folder with assets/<hash>.data.unityweb (game data). Solo maps are appended as NEW scenes (nothing overwritten);
the first 2P map overwrites arena 169 ("My map 1")."""
import json, os
import apply as A
import set_level_limit as LIM
import set_void as SV

def run(layouts_text, root, wasm_in=None, log=print):
    maps = json.loads(layouts_text)['maps']
    if wasm_in is not None and bytes(wasm_in[:4]) != b'\0asm': wasm_in = A.brotli_decompress(bytes(wasm_in))
    for m in maps:                                   # "Zipline" used to be saved turned -15 degrees: older map files get that turn added
        if not m.get('zp'):
            for p in m.get('pieces', []):
                if p.get('id') == 'Zipline': p['rot'] = float(p.get('rot', 0) or 0) - 15.0
    for m in maps:                                   # "Thin Platform" used to be saved turned 90 degrees: older map files get that turn added
        if not m.get('tp'):
            for p in m.get('pieces', []):
                if p.get('id') == 'Platform.3': p['rot'] = float(p.get('rot', 0) or 0) + 90.0
    for m in maps:                                   # drop exactly stacked duplicate pieces
        seen = set(); keep = []
        for p in m.get('pieces', []):
            k = (p.get('id'), p.get('x'), p.get('y'), p.get('rot', 0), p.get('scale', 1), p.get('flip', False), p.get('src'), p.get('wx'), p.get('wy'))
            if k in seen: continue
            seen.add(k); keep.append(p)
        m['pieces'] = keep
    warns = []
    def warn(s):
        if s not in warns: warns.append(s); log('! ' + s)
    log('Reading game data ...'); game = A.Game(root)
    plain = A.plain_sp_levels(game, first=True)
    if not plain: raise RuntimeError('no usable 1P template level found')
    sp_tpl = plain[0]
    sp = [m for m in maps if m.get('mode') == 'sp']
    pv = [m for m in maps if m.get('mode') != 'sp']
    first = game.scene_count()
    over = []; sp_names = []; pvp_names = []
    for k, m in enumerate(sp):
        A.safe_npcs(m, warn); L = game.add_scene(A.map_template(m, sp_tpl), 'Solo')
        if L != first + k: raise RuntimeError('scene numbering is not consecutive (%d != %d)' % (L, first + k))
        n = A.build_sp(game, L, m, warn); sp_names.append(m['name'])
        log('1P "%s": %d/%d pieces' % (m['name'], n, len(m['pieces'])))
    # Start positions (editor "starts"): each extra start is a hidden copy of its map whose player spawns there. The copies are appended AFTER all
    # real custom maps, so the level numbering and the win/wrap limit are unchanged; the page reaches them by level number (Q / E keys).
    # starts_info[k] = [level of the map itself, level of start 2, level of start 3, ...]
    import copy
    starts_info = []
    nxt = first + len(sp)
    for k, m in enumerate(sp):
        lv = [121 + k]
        for st in (m.get('starts') or []):
            m2 = copy.deepcopy(m); m2['spawns'] = dict(m2.get('spawns') or {}); m2['spawns']['p1'] = [float(st[0]), float(st[1])]
            L = game.add_scene(A.map_template(m2, sp_tpl), 'Solo')
            if L != nxt: raise RuntimeError('scene numbering is not consecutive (%d != %d)' % (L, nxt))
            A.build_sp(game, L, m2, warn); lv.append(121 + (L - first)); nxt += 1
        starts_info.append(lv)
    if any(len(x) > 1 for x in starts_info): log('start positions: %d extra scenes' % (nxt - first - len(sp)))
    if pv:
        slots = A.PVP_SLOTS                      # 169, 168, 167, 166 = up to 4 custom 2 Player maps
        if len(pv) > len(slots): warn('only the first %d 2 Player maps are imported; %d skipped' % (len(slots), len(pv) - len(slots)))
        for k, m in enumerate(pv[:len(slots)]):
            n = A.build_pvp(game, slots[k], m, warn); over.append('level%d' % slots[k]); pvp_names.append(m['name'])
            log('2P "%s": %d/%d pieces' % (m['name'], n, len(m['pieces'])))
    log('Writing scenes ...')
    repl = {t: game.sf(t).dump() for t in game.added_names + over}
    sf, paths, o, end = game.build_paths(); repl['globalgamemanagers'] = sf.dump()
    nodes = [(nm, repl.get(nm, data), fl) for nm, data, fl in game.added_nodes]
    game.web.get('data.unity3d')[1] = game.fs.dump(repl, nodes)
    data = game.web.dump()
    if wasm_in is not None:
        import patch_touch as PT          # Touch Block runtime; no-op when the wasm already has it (guards against a stale cached wasm)
        wasm_in = PT.patch(bytes(wasm_in))
    wasm = LIM.patch_wasm_bytes(wasm_in, len(sp), first) if (sp and wasm_in is not None) else wasm_in
    if wasm is not None: wasm = SV.patch_wasm_bytes(wasm, log)      # adjustable void height (mod_void global); no-op if already there
    return dict(data=data, wasm=wasm, menu=dict(sp=sp_names, pvp=pvp_names), warns=warns, first=first, starts=starts_info, startNames=[[str(x)[:24] for x in (m.get('startNames') or [])] for m in sp])
