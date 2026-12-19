# RULES FOR CLAUDE (read first, follow every time)

* **Keep these notes up to date.** Whenever you find something useful while working (a function index and what it does, a crash cause, a dead end, a patching trick, a tool or command that worked, a gotcha, an open question), add it to this file before you finish, in the matching section. Put new debugging tools in `DEV/tools/` and mention them in "Tooling". Keep entries short and factual (what, where, how you know), and mark anything you did not test as NOT runtime-tested.
* Add a line for every new version (what changed, what was tested, what is still unverified) and bump the version in README.txt.
* If you fixed or ruled out something, say so here so the next chat does not repeat it.
* Tell the user at the end of your reply what you added to the notes, in one line.
* Re-zip the project after editing the notes so the user gets the updated file.
* **Always deliver both files together:** the multi-file zip (`RagdollHit_editor_vNN.zip`, `sh DEV/tools/make_zip.sh`) AND the single file (`RagdollHit_single_vNN.html`, `python3 DEV/tools/make_single.py <out>`), built from the same sources, even when only the notes changed. Present both with present_files.

---

# Ragdoll Hit mod: developer notes

This file is for whoever changes the project next (you, or Claude in a later chat).
**Tell Claude "read DEV/NOTES.md first"** and new requests get done faster and with fewer mistakes.

## The pieces

| Piece | What it is | Where to edit |
|---|---|---|
| `index.html` | The game page (Unity WebGL loader) + the **importer**. The importer is Python that runs in the browser (Pyodide) and rewrites the game's data and wasm when you import maps. | Python in `DEV/py/*.py`, then `python3 DEV/tools/build.py py` |
| `editor.html` | The level editor (one page). **Generated** by `build.py`; don't edit it by hand. | `DEV/src/layers/*.html`, `DEV/mods/*` (and `DEV/src/editor_core.html` for old code) |
| `assets/` | The game's `.data.unityweb`, `.wasm.unityweb`, loader js. Replaced by the importer. | don't edit |
| `DEV/` | Everything for developing (this folder). Not needed to play. | |

## Everyday commands

```
python3 DEV/tools/build.py            # rebuild editor.html from DEV/src + DEV/mods, and put DEV/py/*.py into index.html
python3 DEV/tools/build.py editor     # only the editor
python3 DEV/tools/build.py py         # only the importer python
python3 DEV/tools/build.py extract    # (once) write the importer python out to DEV/py/ for editing
node DEV/tools/smoke.js               # 13 quick checks of the editor in headless Chrome (npm i puppeteer-core first)
python3 DEV/tools/make_single.py      # ONE html file with game + editor inside
sh DEV/tools/make_zip.sh              # the multi-file zip
node DEV/tools/check_single.js file.html   # opens the single file and checks the game starts
```

## How the editor is put together

`editor.html` = `DEV/src/editor_core.html` (the original ~2,500 lines, many layers of patches) + every file in
`DEV/src/layers/` in name order + `DEV/mods/*.css|js` + `editor_tail.html`.

* `layers/10_v3.html`: right panel tabs (Selected / Map / Editor), folding cards, "How to win" card, Ctrl+K search, help window, status bar.
* `layers/20_v4.html`: the design system (all colours/sizes are `--k-*` variables at the top), the top bar, the selection bar on the map, the sticky object-list header, hover help, menu/dialog styling, and the `RH` mod API.
* `layers/60_layers_ui.html` (v4z): the whole Layers list (own `drawExplorer`, replaces the core one and the old badge wrapper from 50), player-start rows, right-click menus for rows and for the start on the map, selection bar label for starts. The core's `showMenu`/`setZ` live in a closed block, so this file carries its own copies.
* `layers/30_special_blocks.html`: the palette group "Special Blocks" (Remove / Move / Resize / Spawn trigger, Kill block, Win block). Each trigger behaviour is its own palette part; on the map and in the export it is still a `Block.Touch` with `mv` / `rs` / `sb` (there is no "When touched" dropdown any more). `look()` gives each kind its own colour.
* **To add a feature, add a new file** such as `layers/30_myfeature.html` (or a mod in `DEV/mods/`). Later files win over earlier CSS. Keep the core file untouched unless you must fix something in it.

### The `RH` mod API (window.RH)

```js
RH.card({id,tab:'object'|'map'|'editor',title,order,when:(m,one)=>bool,render:(m,one)=>htmlOrElement})   // settings card
RH.command({title,run,when})            // Ctrl+K command
RH.key('ctrl+shift+u','what it does',fn) // shortcut (also listed in Help > Shortcuts)
RH.toolbar({id,group:'edit|pick|view|help|act',tip,keys,desc,icon:'<svg>',label,run})
RH.help('Title','<p>html</p>')           // page in the Help window
RH.on('panel',fn)                       // after the settings panel redraws
RH.map() / RH.selection() / RH.toast(msg,isError) / RH.act(()=>{...}) // act = one undoable change
```
See `DEV/mods/00_example.js.off` for a working example of each.

### Editor globals you will meet (all global, defined in the core)

`M()` current map · `sel` selected pieces · `selSp` selected start marker · `panel()` redraw right panel · `draw()` redraw canvas ·
`act(fn)` make an undoable change · `toast(msg)` · `mapOut(m)` map to saved/exported JSON · `addPiece(id,x,y)` · `addClones` ·
`buildPalette()` object list · `HIDE` set of catalog ids hidden from the list · `label(id)` display name · `CATALOG` all objects.
Some old code lives in closed `{ }` blocks (e.g. the right-click menu), so it is not reachable from layers; style those through CSS or a MutationObserver (see how `v4menu` is done).

### Gotchas

* The top bar's old buttons are **moved into a hidden holder** (`#top .v4hold`), not deleted. Their handlers still run. The selection bar and Ctrl+K click them (`document.getElementById('bRR').click()`).
* Tooltips: `title` is moved to `data-v4t` and shown by the `#v4tip` bubble. Curated text is in the `TIPS` table in `20_v4.html`.
* Map JSON fields you will see: `winBy` (`'bots'|'survive'|'block'`), `survive` (seconds), pieces with `id`, `x,y,rot,w,h,...`. The yellow **Win block** is `Block.Win` in the editor and is exported as `{id:'Block.Touch',win:1}`.
* The editor opens on the "Your maps" screen. In tests click `.pj-wrap button[data-a=open]` first.

## How the importer / game patching works (the hard part)

* `DEV/py/apply.py`: turns exported maps into Unity scene data (pieces, physics layers, spawns, NPCs). `rh_web.py` runs it in Pyodide; `patch_touch.py` patches the wasm.
* **Win conditions**: `bots` = default game rule. `survive` = JS countdown in `index.html`; at zero it calls `window.__rhWin()` (calls `Game.Finish(true)` so the normal "Level Completed" screen shows). `block` = a Touch Block with child-count bit 32; when the player touches it the wasm patch (`winpatch`, marker `RHWin1`) calls `Game.Finish(true)`.
* 1 Player levels need at least one bot or the game wins instantly. For survive/block maps with no NPC, `hidden_bot()` in `apply.py` adds a sealed stand-in bot at x=900.
* **Touch Block** is a cloned `DestroyBotClimbing`; its extra child count is a bitmask: 1/2/4 = excluded trigger types, 8 = repeat, 16 = spawn clones, 32 = Win.
* **Layers**: the no-grab layer is 7. Kill Blocks use their own layer 9 (`KILL_LAYER`) so spawned objects collide with no-grab blocks. The collision matrix is edited in `apply.py`.
* **Spawned bots (v4i)**: the Spawn trigger can spawn Bots again, repeatedly ("multiple times"), each touch adds new bots; the limit of 256 characters is per touch, not total. Copies run `Stickman.Init` (func 20122) so they behave like normal bots (stand guard and punch; normal bots in this game do not walk up to the player either). While a copy runs Init, global FLAG=2 and `clonepatch` wraps Init's registration block and its 3 event hooks in `if (FLAG != 2)`, which removes the per-bot `MethodAccessException ... Code.Grabbing.OnNext` seen on level reload. Headless test: 6 restarts by both reload methods, 0 MethodAccess / out-of-bounds / abort. A NullReferenceException is still logged per spawned bot on reload (harmless, known).
* **Spawned bot AI (v4j)**: Game.Start (func 47100) starts a coroutine per bot: new object of class at 2637172 (fields: state@8=0, bot@16, Game@20), then `call 1140(bot, obj, 0)` (StartCoroutine), only if `bot.f152 || Game.f61`. Clones never got this, so they stood still. `clonepatch` now repeats it for every spawned character right after Init. Not play-tested (only checked with wasm-validate); if bots still idle, look at the per-bot calls 1667/8216 in Game.Start next.
* **Restart crash (v4c, may return)**: spawned copies used to get `Stickman.Init` called on them; that left them subscribed to the old scene and, once a copy had lost limbs/hat, the next restart crashed (`memory access out of bounds`, or a hang). Now only `WakeUp` runs on copies (bots still look and act normally). Repro: Block.Touch that spawns a bot over a Grinder, restart.
* **Restart crash fix (older)**: the wasm prepend on the retry/reload function (index 47106) only resets the remembered globals; it must not touch remembered spawned characters (they may already be destroyed).
* Wasm function indices (specific to this build!): `Game.Start`=47100, retry/reload=47106, `Game.Finish`=6089, original `DestroyBotClimbing.OnTriggerEnter2D`=46650, `get_transform`=554, `childCount`=1985, `GetChild`=2703, `get_gameObject`=538, `SetActive`=714, `get_layer`=11981. If the game updates, these all change.
* The importer runs in the browser from the jsdelivr CDN (Pyodide), so importing needs internet. Everything else works offline.
* A harmless NullReferenceException is logged once per spawned bot when a level reloads. Known, left alone.

## Testing tips

* `smoke.js` covers the editor. For the game, build a test map, import it, and play in headless Chrome with `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader` (slow but works).
* Singlefile: `check_single.js` expects `[true,"function",true]`.
* Not covered by tests: the real import flow inside the single file (needs the CDN), playtest button from the editor into the game.

## Ideas that are easy now

New object, card, command, shortcut, toolbar button or help page = one mod file. New win condition = a new value for `winBy` in `10_v3.html` (`winCard`, `mapOut`, `winWhy`) plus handling in `apply.py` / `patch_touch.py`.

* **v4l**: clonepatch no longer wraps Init's setup block (817/3623/11768) in `if (FLAG != 2)`; only the 3 Grabbing hook blocks stay skipped. Copies also start the bot coroutine (class 2637172). Untested at runtime; the restart crash may come back.

* **v4m**: clonepatch `wake` is now empty. Calling Init (20122) on copies with FLAG=2 (v4i-v4l) set Init's done flag (this+48) before the natural Init, so the copy never got its full setup/hooks. Copies now behave like the single-spawn path. Untested at runtime; if the restart crash returns it is the natural Init subscribing to the old scene.

* **v4n**: clonepatch is now identical to the user's RagdollHit_restartfix_single.html: wake = per spawned character `call 6091(me, Game.f104, Game.f40, 0, 0)` + `call 3619(me, 0)`; the retry prepend (47106) first SetActive(false)s every remembered copy. No Init (20122) call and no body patch of 20122 any more (v4i-v4m approaches removed).

* **v4p (restart crash FIX)**: reproduced headless (Playwright chromium + swiftshader; map = repeat Spawn block with a bot over grinders, hold A/D to re-trigger, press R): Chromium dies with SEGV_ACCERR (= the user's `memory access out of bounds`), 3/3 on the first restart with a spawned bot alive. Bisect: no wake -> OK; wake without 6091 -> OK; no SetActive(false) on retry -> still crashes; skipping all 3 hooks 20137/8/9 in 6091 -> OK (but v4o did that and the user reported the bots' AI broken); skipping only 20139 -> OK; skipping only 20137 or only 20138 -> still crashes. 20139 = per-limb event subscription loop (`if (this.f16.count > 0) loop{Subscribe(...).AddTo(f92)}`). v4p: clonepatch sets FLAG=2 around its own 6091 call and 20139's `count > 0` test is ANDed with `FLAG != 2`, so only that loop is skipped for spawned copies. Awake capture checks FLAG == 1. Result: 0 crashes in 3 consecutive restarts. NOT verified: whether a spawned bot's limbs can still be dismembered / react to hits as much as level bots (that loop may be what wires that); if bots turn out immune or limbs never fall off, bisect inside the loop (callback via call 3614 / 770).

* **v4q (experimental, NOT runtime-tested)**: v4p skipped the whole limb-subscription loop in 20139 for spawned copies, which also removed hit/death wiring (bots became immortal). v4q keeps the loop ON for copies and only skips the `AddTo(this.f92)` call (FLAG==2), so subscriptions are never registered in the stickman's disposable container. Hypothesis: the restart crash happens when that container is disposed at teardown over copy limbs. If it still crashes, the cause is the subscription callbacks firing during teardown instead; next step is to bisect in the callback (class 2638052 via 3614/770). Statically validated with wabt only (no browser was available in that session).

* **v4r (experimental, NOT runtime-tested)**: v4q still crashed on scene change (trace: native hierarchy destroy -> list unlink on freed memory). Level bots clean up fine because Game.Start registers each one with the Game: `1667(Game.f44, cachedCallback(static of class 2637156 +92 +16), methodinfo@2654608)` = Subscribe, then `8216(bot, sub, bot)` = AddTo(bot). clonepatch `wake` now does the same for every spawned copy (after 6091, guarded: skipped if cached callback or Game.f44 is null). The 20139 limb loop now runs fully incl. AddTo (SKIP_ADDTO=False, switch kept in patch_touch.py). If it still crashes, next try: the AI coroutine (class 2637172, call 1140) and bisect inside 6091.

* **v4s (bisect build, NOT runtime-tested)**: v4r (extra Game registration in wake) did not help: same crash trace (14138 hierarchy destroy -> 9258 -> 5224 -> 29912 list unlink). Reason found: 6091 itself already registers (1667 + handle at +104), so REG=False now. Level bots are found by FindObjectsOfType in Game.Start (no Game bot list), Stickman ctor is 20080 (creates f92 CompositeDisposable). Callback (lambda of closure class 2638052) still not located. v4s = limb loop runs for spawned copies only for limb index parity LIMB_PARITY (0 = even, 1 = odd); level bots unchanged. Variants: RagdollHit_single_v4s_even.html / _odd.html. Report which one crashes on restart/scene change.

* **v4t (bisect round 2)**: v4s result: ODD-limb-only did NOT crash, so the crash comes from an even-index limb (0,2,4,..) subscription. v4t_a = all odd + even with index%4==0; v4t_b = all odd + even with index%4==2 (LIMB_PARITY 'a'/'b'). Whichever crashes holds the culprit.

* **v4u (bisect round 3)**: v4t result: b (odd + idx%4==2) no crash, a (odd + idx%4==0) crashed; in the odd-only build bots die but limbs do not fall off. v4u_c = safe set + idx%8==0, v4u_d = safe set + idx%8==4.

* **v4v (bisect round 4)**: v4u result: c (safe + idx%8==0) no crash, so the culprit is idx%8==4 (4,12,20..). v4v_e = safe set + idx%16==4, v4v_f = safe set + idx%16==12.

* **v4w (FIX candidate, final bisect result)**: v4v: f (safe set + idx%16==12) did not crash, so the crash comes from the limb at index 4 (idx%16==4). v4w subscribes every limb of spawned copies EXCEPT idx%16==4 (LIMB_PARITY='z'); level bots untouched. 6091 registers the bot itself, so the extra registration (REG) stays off. Not covered: what limb 4 does (probably the one that makes limbs/hats detach; check in game).


---
# DEBUGGING GUIDE (added with v4w): how to fix more game-code problems

Read this section first if a spawned-bot / wasm-level problem comes back. Everything below was learned the hard way while fixing the restart crash.

## 1. What is solved and how (v4w)
* Problem: Spawn-block bots (repeat spawn) crashed the game with `RuntimeError: memory access out of bounds` on every scene change (R, next level).
* Cause: one specific limb's event subscription in func 20139 (the limb loop run for spawned copies via 6091). Found by bisecting limb indices (v4s even/odd, v4t, v4u, v4v). Limb index 4 (idx%16==4) crashes teardown; every other limb is safe.
* Fix (v4w): in `clonepatch()` (DEV/py/patch_touch.py) the 20139 limb loop body is wrapped in `if (FLAG != 2 || (idx & 15) != 4) { ... }`. FLAG==2 only while a spawned copy's 6091 runs, so level bots are untouched. `LIMB_PARITY = 'z'` at the top of patch_touch.py selects this mode. Other values are bisect modes (None = all limbs, 0/1 = parity, 'a'..'f' = finer splits). To test a different set of limbs, add a branch next to `if PAR == 'z'`.
* Not yet checked: what limb 4's subscription does (maybe dismember/hat detach). If spawned bots lose that, look at what the callback of limb 4 does and try subscribing it a different way.

## 2. Workflow for any wasm bug (bisect works when you cannot run a debugger)
1. Get the crash trace from the user (browser error box: `wasm-function[N]:0x...`). Same indices across runs = same bug. A different trace = a different bug.
2. Disassemble (section 3) and read the functions in the trace. Native Unity functions (huge, recursive, list unlinking, e.g. 14138 hierarchy destroy, 5224, 9258, 29912) mean "an object was destroyed/freed while something still points at it", not a bug in the function itself.
3. Find what is different between the thing that crashes (spawned copies) and the thing that works (level bots). Use `--callers` to see who calls what (e.g. 6091 is called by 20141 and 47038, not by Game.Start).
4. Bisect with build variants: add a constant in patch_touch.py, make 2 files (half A / half B), user tests both, repeat. 5 rounds found limb 4 out of ~16. Keep the variant files named vNNx_a/_b so the user does not mix them up. Always say which result means what.
5. Validate every build before shipping (section 4). The user cannot be asked to test a broken wasm.
6. Write the result into this file (what was tested, what crashed).

## 3. Tooling (needs internet for npm/pip once; no browser needed)
```
pip install brotli --break-system-packages ; npm i wabt
python3 DEV/tools/wasm_unpack.py /tmp/game.wasm                      # original wasm from assets/
node --max-old-space-size=8000 DEV/tools/wasm_dis.js /tmp/game.wasm /tmp/game.wat   # ~200 MB text, ~1 min
python3 DEV/tools/wasm_fn.py /tmp/game.wat 20139 6091                # print functions
python3 DEV/tools/wasm_fn.py /tmp/game.wat --callers 6091            # who calls it
python3 DEV/tools/wasm_fn.py /tmp/game.wat --grep 'i32.store offset=92' 19900 20500
```
Function names in the .wat are `$f<index>` = the same indices as the browser trace. The first 419 functions are imports (nimp=419), so body index = index - 419.
No browser could be installed in the sandbox that fixed this (no playwright/chromium, no CDN for Pyodide), so runtime tests are done by the user. If you do have a browser (see "Testing tips" above), a headless repro is much faster than bisecting by hand.

## 4. Validate a patched wasm without running the game
```python
import sys; sys.path.insert(0, 'DEV/py'); import patch_touch as p
r = p.patch(open('/tmp/game.wasm','rb').read()); open('/tmp/patched.wasm','wb').write(r)
```
```
node -e "require('wabt')().then(w=>{w.readWasm(require('fs').readFileSync('/tmp/patched.wasm'),{}).validate();console.log('VALID')})"
```
A stack-type mistake in hand-written bytecode shows up here immediately. `patch_touch.patch()` takes ~1 s.

## 5. How the wasm patcher is built (so you can add patches)
* patch_touch.py works on raw wasm bytes: `leb/sleb` encode numbers, `g/st/gg/gs` = local.get/set, global.get/set, `c(n)` = i32.const (small), `k(n)` = i32.const (any, uses sleb), `ld(off)` = i32.load offset (align 2), `call(f)`, `IF` = `if` with no result, `END`.
* `clonepatch` appends 259 new i32 globals: `GAME` (remembered Game), `FLAG` (0 normal, 1 while a spawn is being Awake'd, 2 while 6091 runs for a copy), `CNT` + 256 slots for remembered spawned characters. It also appends one new function (the replacement of the original touch callback, slot 5979) and prepends code to Game.Start (47100), retry (47106) and Stickman.Awake (46907).
* Editing a function body: `bodies[idx - nimp]` is its bytes; `b.replace(old, new)` with an `assert b.count(old) == 1` is the safe pattern (see the 20139 patch). New locals cannot be added easily, so reuse a dead local (e.g. local 3 in 20139 after the Subscribe call).
* Cached `i32.const <addr>` values (like 2638052) are IL2CPP metadata/class slots, not code. `call $f419(addr)` initialises one lazily. `call $f423(klass)` = allocate object. `call $f814` = UniRx AddTo(container), `call $f770` = Subscribe, `call $f3614` = new delegate, `call $f1667` = Subscribe(observable, callback).

## 6. Facts about this build (version specific!)
| Thing | Where |
|---|---|
| Stickman ctor (creates `f92` = CompositeDisposable) | func 20080 |
| Per-bot setup (registers with Game: `1667` + handle at `+104`; then 20139, 20138, 20137) | func 6091 |
| 6091 callers | 20141 (body swap) and 47038 (players). NOT Game.Start |
| Limb event subscription loop (closure class 2638052: f8 = limb, f12 = stickman; subscribes `limb.f44`, then AddTo(this.f92)) | func 20139 (loop over `this.f16`) |
| Game.Start finds the level's bots with FindObjectsOfType (func 2930 on class 2657172); per bot: 1667 + 8216 + AI coroutine (class 2637172, call 1140) | func 47100 |
| Game.Finish / retry / hierarchy destroy (native) | 6089 / 47106 / 14138 |
| Spawn target hierarchy | Block child 0 > child 0 (the hidden SpawnTargets group), Instantiated under the block |

## 7. Things that did NOT work (do not repeat)
* Skipping the whole limb loop (v4p): no crash, bots immortal. Skipping only AddTo (v4q): still crashes. Extra Game registration in wake (v4r): redundant (6091 does it) and still crashes. Skipping all 3 hooks 20137/8/9 (v4o): broke AI. Calling Init 20122 on copies (v4i-v4m): copies never got their natural setup / crashed.
* Guessing from static code which callback crashes: the lambda target is a runtime-resolved MethodInfo and could not be found in the wasm; bisecting was faster.

## 8. Rules of thumb for the next fix
* Ask the user for the crash trace AND when it happens (mid-play, on restart, on level change). That one fact decided half the hypotheses here.
* Ship the smallest change that keeps behaviour. Anything that skips a whole setup step usually breaks AI/damage.
* Bump the version in README.txt and NOTES.md every build, and say: press Update on the "Maps out of date" prompt (the importer hash changes, so it appears by itself) or re-import maps.
* When bisecting, give each file a clear name and tell the user exactly which result means what.
* Open questions to check next: (1) do spawned bots lose limbs/hats like level bots (limb 4 skipped)? (2) any other limb crash with other bots that have more limbs (idx%16==4 also skips limb 20 etc.)? (3) the user-visible NullReferenceException per spawned bot on reload (known, harmless).


* **v4x (NOT runtime-tested in the game)**: (1) `gatepatch()` in patch_touch.py wraps table slot 5979 (outermost trigger callback, after winpatch) in a new function: return if clonepatch's GAME global is 0 or `Game` byte at +48 is 0 (the same flag winpatch checks), else call the previous function. Marker `RHGate1`. Validated with `WebAssembly.validate` in node (no wabt needed: `node -e "WebAssembly.validate(fs.readFileSync(f))"`; the original wasm can be unpacked with node `zlib.brotliDecompressSync` when python brotli is missing). Assumption: Game+48 = "running" (Win block already relies on it); if triggers never fire in game, that assumption is the first thing to check. Gotcha: `_touch()` is not byte-idempotent on an already fully patched wasm (pre-existing); always patch the original. (2) `layers/40_spawn_ui.html` replaces `spwBuild` (editor_core) with a list + per-object property form + picker window (search/categories/thumbnails). Data format unchanged (`p.spw` entries are raw piece dicts: id,x,y,rot,scale,flip,an,wx,wy,op,nc,ng,z,spd,st,links,end,sw,bot); apply.py places them with `place_piece`, so any normal piece key works. Bots only use x,y,flip. Headless test (playwright): add Spawn Trigger, open picker, add bot/platform/chain/rope, edit fields, export via mapOut: OK.

* **v4y (editor only, tested headless with playwright, not in the game)**: `layers/50_editor_tools.html` = spawn dots (overlay drawn after `draw`, drag via capture listeners on `cv`; rotate handle = dot + 34px at angle rot+90), link view (`RH.toolbar bLinks`, Shift+L, localStorage `rh_linkview`), notes (`o.note`, editor-only, not in `mapOut`; shown on map, toggle `rh_notes`), "Duplicate with offset" card, layer badges (wraps `drawExplorer`), and a fix for rotate/flip during a move-drag (`rebase()` re-baselines drag.items/ox/bb/targets after `rotateSel`/`flipSel`). Core edits in editor_core.html: Explorer renamed Layers (`EXREV`: list shows front-most first; `exMove` takes the *visual* zone and flips it; a dropped piece copies `z` of the row it lands next to); player start marker drag keeps the grab offset (`drag.s0/ox/oy`), `snapStart` snaps the feet (`y - foot`) to the grid and only sticks to a surface within min(.2, step/2) when Snap-to-objects is on. Gotcha: spawn entries must be replaced (`p.spw=p.spw.map(...)`), never mutated in place, because duplicated triggers share the same `spw` array (shallow clone in cloneSel).
* v4y follow-up: mid-drag rotate/flip shifts the selection so the originally grabbed spot (press point + movement so far) ends up under the cursor; tested headless (single block, R during drag).


* **v4z (editor only)**: Layers list redesigned to the v4 look (raised ink-outlined cards, thumbnail wells, hover action icons, amber selection, folder rail, section labels); bottom help text removed; right-click on any row (Rename, Copy, Cut, Duplicate, Delete, front/back, Z index, Lock, Group/Ungroup). Player start(s) are now pinned rows in Layers (click/Shift-click select, rename in 1P mode), have a right-click menu on the map (Rename, Duplicate start, Move earlier/later, Delete start for extra starts only; the main start can never be deleted) and the selection bar shows just a 'Player start' label (no rotate/flip/duplicate/delete, no scale handles). Tested headless with Playwright (layers render, row click, both right-click menus, Delete key leaves the start); drag-reorder in the list NOT re-tested after the rewrite (logic copied from the old code).
* **v5 (editor only)**: player start now behaves like an object on the map: hover outline (white, as objects), solid tight selection outline (the dashed padded yellow box is gone), dragging snaps to the grid and then to other objects' edges/centres with pink guides (`objSnap`, Alt = free). Core changes: `startBox()` + the `drag.t=='spawn'` branch in `editor_core.html`; hover is in `60_layers_ui.html`. Arrow-handle drag (`spawnax`) and group drags of starts still use the old grid-only snap. Tested headless (hover, drag, guide shown, no errors).
* v5 fix: keys 1/2/3 (Move/Rotate/Scale) now work with nothing or only a player start selected (the core ignores them unless an object is selected; handled in 60_layers_ui.html). Rotate/Scale show no handles for a start (it can only move).
* v5 anchoring/special blocks: checked every part's Rigidbody2D bodyType and world joints in the game data (script idea: apply.Game + PIECES, read cid 50 offset 12, joints cid 233/255 with connected body 0). STATIC_P (default anchored) matched the data except Block.Balance.Long v2 (added). Structural loose-in-prefab parts now placed anchored too: Board.Yellow, Bamboo v2 (plus the existing Gray/Yellow/Block v4-6/Mono v2/Spikes/Piston...). Left loose on purpose: Ball, Barrel, Shuriken, Tire.Column, Rope, weapons. Special blocks (Remove/Move/Resize/Spawn triggers, Kill, Win): placed with nc+ng, ng forced on every save/export, Can be grabbed shown off+disabled and Anchored shown on+disabled (the importer always anchors them). Old pieces in existing maps keep their saved anchor flag. Game files untouched, no importer change.

* **v6**: (1) Spawn Trigger bots now have a "Holds" dropdown (Nothing / TNT barrel / the 7 game weapons, same list as level bots). Data: `hw` (1-7) or `tnt:1` on the spawn entry (`p.spw[i]`). UI in `layers/40_spawn_ui.html` (`select[data-hold]`, uses core `GW`). Importer (`apply.py`, spawn bot branch): `set_bot_weapon(..., hw)` instead of always 0; TNT uses `hold_tnt`, which now returns the barrel piece so it is parented into the hidden SpawnTargets group with the bot (`extra_roots`). Editor tested headless (dropdown, summary text, mapOut keeps `hw`/`tnt`). Importer only `py_compile`d: NOT runtime-tested in the game; press Update on the "Maps out of date" prompt. If a spawned TNT barrel is left behind / not spawned, check the reparent loop after `hold_tnt`. (2) `delSel` (core) also clears `spx` / `selSp`, so a player start in a multi-selection is just unselected on Delete (it is never deleted). Tested headless.

* **v7 (editor + game page JS, no wasm change)**: `layers/70_music.html` = custom music player in `#musicCard` (replaces `<audio controls>` on each panel redraw via `RH.on('panel')`; ONE persistent `Audio` object outside the panel so playback survives redraws) + settings stored in `map.musicOpt = {vol,loop,start,fade,rate}` (defaults vol .6, loop true, start 0, fade 0, rate 1; exported only when not default, via a `mapOut` wrapper). `index.html` "ATTEMPT COUNTER + LEVEL MUSIC" block reads `m.musicOpt` into `opts[m.name]` and applies it in `applyOpt()` (called from `sound()`, every 100 ms): volume with fade-in ramp, playbackRate, start offset on fresh start, loop to the start point via the `ended` event (native `loop` only when start = 0). `layers/71_align_tools.html` = `#v4align` bar (align edges / centres to the selection's `bounds()`, spread = equal gaps, needs 3+) and CSS that hides `#status` (the bottom-left info line). NOTE: the right panel already had an "Align & Arrange" card in the core; both exist now. Tested headless (Chrome + Playwright): player play/seek, settings save + undo, export of musicOpt, align top / spread; game-side music logic tested with a stubbed `__rhNow` (start 1.0, rate 1.5, vol 0.3, fade 2 s, loop back to start all verified). NOT tested: inside the real Unity game, playtest button path. TODO next (user request, not done yet): solid collision block with a changeable colour + circle collision, both un-anchorable.

* **v7b**: `layers/72_blank_blocks.html` (editor: Block.Solid / Block.Circle, group Block.Blank, `col` hex per piece, Colour card, `mapOut` wrapper adds `col`, added to STATIC_P so anchored by default). `apply.py`: PIECES 'Block.Solid' / 'Block.Circle' use the Touch donor (level 75 root 761); `make_blank` recolours it (`_flat_block` for rect; `_circle_sprite` = 128x128 disc texture + sprite; `_box_to_circle` swaps the BoxCollider2D (cid 61) for a CircleCollider2D (cid 58, body = box body[:72] + float radius, type taken from a level17 circle)); anchored unless `an === false`. Native run of rh_web.run on a test map: no warnings; patched data boots in headless Chrome (IDB keys data / wasm / layouts + rh5_import_menu localStorage, see /tmp-style harness idea: put blobs in IndexedDB 'rh5_import' store 'f', then load index.html). NOT runtime-tested: how the blocks look and collide in play, circle rolling, un-anchored mass.
* **v7b fix**: after editing DEV/py/*.py ALWAYS run `python3 DEV/tools/build.py py` (or no argument = both). v7b first shipped without it, so index.html still had the old importer and the blank blocks were skipped as unknown pieces.
* **v7c**: music player fixes: the seek bar froze after you clicked it (it only updated while NOT focused; now only while the pointer is down), and the volume slider snapped back while dragging (the per-frame refresh used the saved value; now dragged values are kept until saved).

* **v7d (editor + game page JS, no importer change; wasm patch in index.html extended)**: timed Win block. Map JSON `timeLimit` (seconds, only with `winBy:'block'`, 0/absent = no limit). Editor: "Time limit (s, 0 = none)" field under the Win block option in `layers/10_v3.html` (`winCard`; `mapOut` wrapper writes `timeLimit`; switching away from Win block deletes it). `index.html`: the REAL WIN wasm patch now also adds export `rh_lose` (same function as `rh_win` but `Game.Finish(false)`, exposed as `window.__rhLose`; the code-section count is now `cnt + 2`). The SURVIVE TIMER script also reads `timeLimit` (`race[name]`), shows "TIME LEFT m:ss" (red at 10 s), and at zero calls `__rhLose` instead of `__rhWin`. Pause/death/win stop the clock (`__rhStopped`), load/retry resets it. Tested: patched real wasm passes `WebAssembly.validate` and exports rh_win + rh_lose (node, brotli-decoded asset); editor card + mapOut (headless Chrome); timer script with stubbed `__rhNow`/`__rhLose` (loses at 0, label correct). NOT runtime-tested in the real game: what `Game.Finish(false)` shows (assumed the normal fail screen) and whether Retry afterwards restarts the clock. No "Update" prompt needed, but re-export/re-import the map so `timeLimit` reaches the game.

* **v7e (NOT runtime-tested in the real game; wasm validated with WebAssembly.validate, importer run natively, editor built)**: (1) Optional Time limit now on Defeat-all-bots, Win block and Collect items (`timeLimit`; survive has its own). Game page timer script treats any winBy != survive as a race (lose at 0). (2) Best times: `index.html` "BEST TIMES" script; wasm JS patch adds global `rh_won` (prepended into Game.Finish 6089: 1 = lose, 2 = win), page polls it, clock = time between first `__rhStarted` and win minus pauses; stored in localStorage `rh_best` (`c:<name>` / `l:<level>`), shown on level cards (`.lc-best`) via `__rhBest`. Not added to the (i) info panel. (3) New win "Collect items": editor piece `Block.Coin` (layers/31_collectible.html) -> `{id:'Block.Touch',coll:1}`, map `collect` = N. apply.py: child-count bit 64, gold disc. patch_touch.winpatch (marker RHWin2) handles bit 64: player (layer 3) touch -> SetActive(false), `rh_coll`++ , at `rh_need` -> Game.Finish(true); adds exported globals rh_coll/rh_need (gatepatch GAME index now `-259-2`). Page sets need/resets at first start of a level and shows COLLECTED x/N. Unverified: double counting if two limbs hit in one step; win screen after Finish(false) on timeout. (4) Ice / Bounce blocks (72_blank_blocks.html, `Block.Ice`, `Block.Bounce` + `bn` bounciness): apply.py `_set_surface` adds PhysicsMaterial2D (copied type from sharedassets111) and sets collider material PPtr at +20 (verified in scene data natively). Press Update on the "Maps out of date" prompt and re-import maps.

* **v7f (CSS/JS only, NOT viewed in a browser)**: level select restyled to the editor look (`<style id="ls-v8">` at the end of index.html overrides the older ls/lc rules with !important; same ids/classes so JS is untouched). Descriptions/tags hidden on cards for a minimal grid. Search fix: window-capture key listeners stop keys typed in `#ls-q` from reaching Unity, plus input re-dispatch on keyup/search. If search still fails, the cause is Unity's keyboard capture: check `unityGame.Module.WebGLInput`.

* **v7h**: completion counts (`rh_wins` localStorage, counted when `rh_won`==2, shown as "Completed N times" on cards) and a "Uncompleted" sidebar filter (kind `nb`, 1 Player only). Not browser-tested.

* **v7k**: sticky (friction 8) / slow (friction 2.5) blocks via `_set_surface` (slow is only a friction approximation); level select: favorites (star on card, `rh_fav`), recently played (`rh_recent`), sort dropdown `#ls-sort`, best time + completions in the (i) popup. TODO still: speed pad, jump pad, conveyor (need SurfaceEffector2D/AreaEffector2D donors or wasm), combine win conditions. Not browser-tested.

* **v7l**: combined win "Touch the Win block + Also collect items first" (editor `alsoCollect` -> exported `collect` + `collectGate:1`; page sets rh_need = -N; winpatch Win branch returns while COLL < -NEED; collect branch never finishes when NEED<0). Scan result: the game data has NO Area/Surface/Point/Platform effector objects, so speed pad / jump pad / conveyor would need either hand-built effector type entries (class may be stripped from the build) or wasm force code. Not done. Not browser-tested.

* **v7m**: editor snaps to the world centre lines (x=0,y=0) via extra targets in `mkTargets`; map Difficulty 0-5 (`m.diff` -> exported `difficulty` -> meta `f`; stars on cards, info popup, sort option); play time per level (`rh_time`, counted while a level runs, shown in the info popup only). Not browser-tested.

* **v8 online levels**: Firebase over REST (no SDK): anonymous auth + Firestore collection `levels` (fields name, author, desc, tags, difficulty, mode, thumb (jpeg dataURL), data (the .rhm JSON text), uid, created, status, downloads, reports). Client `window.RHOnline` is duplicated in layers/80_publish.html (editor Publish button + modal incl. "your maps" delete) and in index.html (Online levels screen: browse/search/sort/download/report/my uploads; download calls `window.__rhImportText`). Rules in DEV/firebase.rules, setup in FIREBASE_SETUP.txt. Queries use a single equality filter + `select` (no composite index needed). Never run against the real Firebase from here (no network): untested end to end.

* **v8b**: import check "solo map has no Bot or Boss" now skips maps won by survive / Win block / collect (apply.py hidden_bot already supports them), so downloading those from Online levels and importing .rhm files works.

* **v8c accounts**: Firebase Email/Password through REST. `RHOnline.signUp` upgrades the anonymous user in place (accounts:update, uploads keep their uid), `signIn` switches user, `signOut`, `reset` (email), `accountBox(onChange)` = shared sign in UI used in the editor Publish window and the Online levels screen. Needs Authentication > Sign-in method > Email/Password enabled. Rules unchanged. Untested against Firebase.

* **v8d (CSS/JS only, headless-rendered a test card, NOT played in the full game)**: (1) Level select cards: star / export / info / delete are now ONE action row on the thumbnail (`.lc-acts` > `.lc-al` star, `.lc-ar` export, info, delete; SVG icons `ICO_STAR/ICO_INFO/ICO_EXPORT/TRASH` in index.html). Before, the star and the Export pill both sat at top:8 left:8 and the (i) sat on the CUSTOM tag. Export/delete show on hover (always on touch). Title is on its own line, tag under it. CSS = end of `<style id="ls-v8">`. (2) Publishing goes live: editor sends `status:'approved'`; `DEV/firebase.rules` create rule now requires 'approved'. The user MUST publish the new rules in the Firebase console; until then Firestore refuses (403) and `80_publish.html` retries with 'pending' and says so. Old pending maps stay pending until changed in the console. Note: anyone signed in can now publish live maps; the Report counter and the author's delete are the only moderation.

* **v8e**: star hidden until hover (stays if favorited); `thumbEl` onerror removes a broken <img> and shows the number/letter. Cause of the broken icon: ci.thumb URL fails to load (not investigated why). Not browser-tested in the full game.

* **v9c (blank blocks fix, static check only, NOT runtime-tested)**: two bugs. (1) Blank blocks (Solid/Circle/Ice/Bounce/Sticky/Slow) vanished on reload: the core runs `normMaps` on the saved maps (editor_core line ~361) BEFORE layer 72 registers their ids in `byId`, so they were dropped as unknown pieces and the cleaned list was saved back. `normMaps` now keeps any piece whose id starts with `Block.` even if not yet registered. Maps already saved without the blocks cannot be recovered. (2) Blank blocks sometimes missing from the object list: layer 72 never called `buildPalette()` after registering (layers 30/31 do). Added.

* **v9d (inputs fix, NOT runtime-tested)**: text fields (account sign-in, search, etc.) could not be focused/typed in because Unity cancels key/pointer events (preventDefault). New first script `rh-inputfix` in index.html: overrides `Event.prototype.preventDefault` to ignore it for key/pointer/mouse/touch events whose target is a text field (key combos with ctrl/alt/meta still work), and sets `Module.WebGLInput.captureAllKeyboardInput=false` while a field is focused. Edit it in index.html directly (not generated).

* **v9e (NOT runtime-tested)**: "Could not load online levels: ADMIN_ONLY_OPERATION" = Firebase Anonymous sign-in is disabled (FIREBASE_SETUP step 1). Browsing approved levels needs no token per firebase.rules, so `list`/`get`/`byUser` in rhonline.js now use `soft()` (auth failure -> request without Authorization). Publishing, downloads counter, reports and "my maps" still need Anonymous (or an email account) enabled; ADMIN_ONLY_OPERATION now shows a clear message telling you to enable it.
* **v9f (NOT runtime-tested)**: sign-up now upgrades the anonymous user with accounts:signUp {idToken,email,password} (what the Firebase SDK does) instead of accounts:update; OPERATION_NOT_ALLOWED / ADMIN_ONLY_OPERATION messages now append Firebase's raw text so the real cause is visible.
* **v9g**: register() no longer swallows a failed verification-email send; it reports Firebase's error. Emails not arriving with no error = Firebase default sender lands in spam / daily quota.
* **v9h (NOT runtime-tested)**: level info popup (i button) for custom maps: async part list no longer moves the Close button out of the footer, map lookup is tolerant (trim/case/prefix) and every failure prints a plain line instead of 'Could not read this map'; description line added. Edited in index.html (window.__rhInfo).
* **v9i**: fixed 'ReferenceError: __meta is not defined' in __rhInfo (`__meta` is local to another script block): it is now exposed as window.__rhMeta and read from there. Lesson: syntax checks do not catch undefined variables across script blocks.

* **v9j**: (1) Online ratings + comments: `levels/{id}/ratings/{uid}` (v 1-5) and `levels/{id}/comments/{auto}`; rules in DEV/firebase.rules (needs re-publish). Rating = one atomic `:commit` (rating doc + `rsum`/`rcount` increment on the level doc, validated by `getAfter` in rules); if the commit is refused the rating doc is written alone. Detail popup (`openDetail` in online_screen.js) computes the exact average from the ratings subcollection; cards show rsum/rcount; "Top rated" sort. Tested headless against a MOCKED Firestore only (DEV harness idea: playwright + route() on googleapis.com), NOT against real Firebase / the real rules. (2) Rotation snap: `layers/73_rot_snap.html` (preset buttons in Selected + Editor tabs, Ctrl+K cycle, angle box rounds). (3) `normMaps` keeps unknown pieces in `m.lostPieces` (restored on a later load when their id exists) instead of deleting them. (4) `layers/90_errors.html` red error box (also embedded in index.html). The editor already autosaves to IndexedDB with a 30-day trash, so no extra backup was added. Playwright (python) works in the sandbox for headless tests.
* **v9k**: error box ignores unhandled rejections whose reason is a DOM Event (e.g. a missing image/script; the game logs one harmless 'Uncaught (in promise) Event' at start).
* **v9l**: rate limits. Publish = one `:commit` (level create + users/{uid}.lastLevel = REQUEST_TIME); comment = one commit (comment + users/{uid}.lastComment). Rules compare against request.time (60 s / 15 s) so they cannot be bypassed from the client; the client also checks localStorage rh_last_pub / rh_last_cmt for a friendly message. Publishing now REQUIRES the new rules (old rules reject the lastLevel write). Mock-tested only (see harness idea in v9j).

* **v9m profile pictures (NOT tested against real Firebase)**: `users/{uid}.pfp` = 96x96 jpeg data URL (<12 KB, made by `RHOnline.pfpFromFile` = centre-crop + canvas, quality loop). API in rhonline.js: `pfpFromFile`, `setPfp(data|'')` (PATCH updateMask pfp), `pfpOf(uid)` (cached promise, '' on any failure). UI: account box (Add/Change picture, Remove), own profile page (same buttons), avatars everywhere (`avatar(name,cls,uid,pic)` in online_screen.js loads the pic lazily by uid; falls back to the letter circle). `.ol-av{overflow:hidden}` was added by hand in index.html (the online CSS string lives only there). Rules: new `update` branch allows only `pfp` (string, <=14000, '' or `data:image/jpeg;base64,`); the create rule is unchanged. Resize helper tested headless; everything else only syntax-checked. MUST re-publish DEV/firebase.rules.

* **v9n loading screen + auto map update (index.html only, edit by hand, build.py does not touch it)**: `#rhl` is now the moon wallpaper (1920px jpeg embedded as a data URI in `<style id="rhl-css">`, `center top/cover` so the logo stays visible) with a rotating tip line (`.tip`, array `T` in the script after `step(0)})();`, random start, 4.2 s). Same JS API (`__rhBoot`, `__rhLP`, `__rhLD`). The old "Maps out of date" card is gone: in the 300 ms check near `builtBy()` the page now sets `window.__rhUpd=1`, calls `build(maps)` and reloads; `__rhLP`/`__rhLD`/stall message are held back while `__rhUpd` is set (`__rhLDwait` replays `__rhLD` if the update fails). Failure = silent (console.warn), retried next load. Screenshot-tested the loading screen headless; the auto update itself is NOT runtime-tested (needs the Pyodide CDN). Uploaded game screenshots (3 PNGs) are not used.
* **v9o**: loading screen background now rotates (6 s crossfade) between the moon wallpaper and the 3 game screenshots (`#rhl .bg` layers, data-URI jpegs; `.m` = wallpaper, `.s` = screenshots). Tips unchanged. Layers verified to exist + syntax only; the real-game overlay fade was captured mid-transition, so the screenshot layer was not isolated visually.
* **v9p**: loading screen starts on a RANDOM background; tips cut to 9 (removed bots-lose-limbs, spawn-army, rate-maps, publish-reminder).
* **v9q (NOT runtime-tested in the game; syntax only)**: level select (`lsOpen`) opens on the mode the game is in (`inPvpScene` / `__rhIn2p`; on the title screen it keeps the last tab). The 1 Player / 2 Players toggle in the level select now also loads the game in that mode via `go()` (only when a scene is loaded, `lastScene > 0`, and the game is not already in that mode); solo resumes the current solo map, 2P loads the selected arena.

* **v9r (NOT runtime-tested against real Firebase or in the game; editor/preview modal tested headless, py_compile + JS syntax checks only)**: (1) MAP LIMIT: the importer imported only the first 2 Player map (slot 169). `rh_web.py` now builds up to 4 (`A.PVP_SLOTS` = 169,168,167,166, existing arenas that get overwritten); index.html menu code maps the k-th imported 2P name to `[169,168,167,166][k]`; editor export warnings now say four. Solo maps have no limit (levels 121+). (2) pfp preview (`RHOnline.pfpPreview`, modal with Save/Cancel) used by the account box and own profile. (3) Reports: `reportPfp(uid)` -> users/{uid}.pfpReports, `reportComment(levelId, cid)` -> comments/{cid}.reports; each is one `:commit` (report doc with `exists:false` + counter increment), one report per verified account (rules use exists/existsAfter). Client hides a pfp at >=3 reports or when `users/{uid}.pfpBlocked == true` (set it by hand in the Firebase console to blank someone's picture; users cannot write it), and hides comments at >=3 reports (still visible to their author / the map owner). (4) Leaderboard: `levels/{id}/times/{uid}` {name,t,created}; the game page calls `window.__rhSubmitTime(name, ms)` on every win of a custom map (hook in the BEST TIMES script); `online_screen.js` maps map name -> online id via localStorage `rh_online_ids` (written on Download, so only maps downloaded from Online levels get a board; maps downloaded before v9r are not linked). Detail popup shows the top 10. Times are client-reported, so they can be faked. (5) If the automatic map update fails, a red toast says to connect once and reload. NOT done: ghost replays (needs the player's position from the wasm heap, not found yet) and a new pack banner (the level select already has a pack banner; unclear what was wanted). MUST re-publish DEV/firebase.rules.
* **v9s**: loading screen UI: frosted TIP panel (label + text), status line above a slim solid amber bar (no glow/shadow), percent + MB under it; removed the dark overlay gradient and the blue bar glow. Screenshot-tested headless.

* **v9t roles + moderation (tested headless against a FAKE in-memory Firestore only: UI logic, not the rules; NOT tested against real Firebase)**: (1) Roles: `users/{uid}.role` = 'owner' | 'mod' ('' / absent = member). Nobody can set it from the client at creation; the FIRST owner is set by hand in the console (FIREBASE_SETUP.txt), owners appoint mods (`RHOnline.setRole`). (2) Bans = `banned/{uid}` docs (`ban/unban/isBanned`); `notBanned()` is checked in the rules for level create, rating, comment, time, username and profile create/self-update. `me()` now returns `role` and `banned`. (3) Rules (DEV/firebase.rules): functions `roleOfUser/verified/isOwner/isMod/notBanned`; mods/owners can delete any level and comment and list levels of any status; `users` list for staff; staff may blank `pfp`/`bio` (target must be a normal member unless owner acts); owner may set `role` and delete users docs; usernames delete = owner; banned create/update by staff (mods only on role-less targets, owners on anyone but owners, never yourself). Staff need email_verified. All access calls are on the same 2 docs (users/{me}, banned/{me}) so the 10-access limit should not be hit; NOT verified in the Firebase rules simulator. (4) Client: `RHOnline.badge/tagUser/roleOf/copy/listUsers/modClear/deleteAccount`, badge css `.rh-badge` lives in rhonline.js (shared by game + editor). `online_screen.js`: Players tab (find by username or pasted ID; staff also get the full list with `#rank` by sign-up time), profile shows ID + Copy + badge + Banned tag, `modPanel()` (Clear picture/bio, Ban/Unban, Make/Remove mod, Delete account with typed confirmation), staff see Remove instead of Report on cards, reported (hidden) maps and report counts, Delete on every comment; names in comments / leaderboard / detail popup open the profile. `my.role` is refreshed by `chip()`. (5) Known limits: deleting an account cannot delete the Firebase Auth login (console only) nor comments/ratings/times the user left on other levels (no collection-group query without an index). Orphaned subcollections of deleted levels are unreachable because `levelOk()` does a get() on the missing parent.

* **v9u**: removed the Details button from online level cards (click the thumbnail or title instead). The detail popup is now two columns (`.ol-dl` level info + rating + leaderboard on the left, `.ol-dc` comments on the right: title, scrolling list `.ol-cm`, pinned comment box); stacks on narrow screens. Tested headless against the fake Firestore (14 comments scroll, no errors); not tested in the real game page.


## v9v: ID numbers
* users/{uid}.num (int) = short public ID. meta/counter {n} is the counter; setUsername() reads it and commits counter+1 and users/{uid} (with num) together, with an updateTime precondition, retrying 4x on conflict. No counter doc = profile made without num.
* rhonline.js: profileByNum(n), numberAll(cb) (owner, one-time, oldest first, creates meta/counter if missing). online_screen.js: Players search accepts digits; owner button shown when any listed account lacks num.
* firebase.rules: meta/counter, users create allows optional num == counter+1, owner may set num on an account that has none.
* Tested with a mock-Firestore node script (signup with/without counter, numberAll, profileByNum). NOT tested against real Firebase rules (rules not run in the emulator).

## v9w
* rules: roleOfDoc(d) = 'owner' if num==1 else role; used everywhere a role is read. Client profileOf() sets role='owner' for num===1. Bio: lastBio + 300s cooldown via commit (update bio + REQUEST_TIME transform), like lastComment. Not run in the rules emulator.

## v9z
* rhonline.js additions: banInfo, changeUsername, follow/unfollow/isFollowing/followerCount (runAggregationQuery)/followingIds/followingLevels (uid IN + status), notify/notifications/markRead, likeComment/myLikes (batchGet), addComment(id,text,{parent,parentUid,levelUid,levelName}). setUsername now also stamps meta/signup in the same commit. dec() reads timestampValue (ms).
* Notifications are separate commits AFTER the action (own request = own rules-call budget; a failed notification never fails the action). Doc ids are deterministic (f_<uid>, c_<cid>, r_<cid>, l_<cid>_<uid>) so they cannot be duplicated; create-only.
* online_screen.js: tabs Following + Alerts (unread count from refreshAlerts), comment() helper with replies/likes, Change username + Follow buttons, stats show avg rating + followers.
* 80_publish.html: duplicate-name confirm via O.mine().
* Tested with mock Firestore scripts (signup+counter+signup stamp, rename + 7-day cooldown, follow/unfollow/count, comment/reply notification, like/unlike, notifications read/markRead). Rules NOT run in the emulator; paren/brace balance checked only.
* Known limits: replies to a deleted comment stay hidden; a deleted comment's notification stays; renamed users' old content shows the old name.

## v9aa
* index.html (outside the build markers): level select sidebar button renamed Online, SDI.globe icon, moved above All maps. Online screen title renamed Online (online_screen.js). Checked only by script syntax check, not visually.

## v9ab: ONLINE MULTIPLAYER research (full state sync) - NO game change yet, notes only
Goal: online 2 Player where a host sends every ragdoll body part's position/rotation. Step 1 = find the data in the wasm heap.
* Game runs headless (playwright chromium, `--use-gl=swiftshader --enable-unsafe-swiftshader`). `window.unityGame.Module.HEAPF32/HEAPU8` reachable; heap is 64 MB. Title screen: click (820,400) = 2 PLAYERS goes straight into an arena. Keys: P1 = W A S D, P2 = arrows.
* Physics looks like Unity 2D / Box2D: heap has AABB pairs (x at +0, upper x at +8) in a tree-node array near byte 26.89M.
* FOUND (read-only evidence): groups of 4 floats (x, y, 0.0, 1.0) that follow P1 exactly (x -2.7 -> +0.5 -> -3.0 while holding D then A). 22-entry blocks, 372 bytes apart, 4 copies ~40 KB apart (~30.75M..30.89M in one run); also 11-entry blocks near 52.7M / 53.8M and a 13-entry block near 41.78M. The (0,1) pair is probably sin/cos of rotation but it stayed exactly 0,1 while walking, so rotation layout is NOT confirmed (needs a snapshot while a ragdoll tumbles).
* ADDRESSES CHANGE BETWEEN SESSIONS (same build, different timing). Never hard-code them; locate at runtime by diffing (hold a key, compare snapshots).
* A write test (+2 to x of a block) moved values and they STAYED for 1.5 s in blocks starting 30751680, 41779132 and 42829812 (that run), but those runs showed different "before" values than the snapshot run, so which block is the real physics body vs a copy is NOT decided. NOT confirmed visually.
* NEXT STEPS: (1) `DEV/tools/netprobe/live.js` does everything in ONE session: snapshots -> candidate blocks -> write +2 -> screenshot L_<k>.png per block; run it (`NODE_PATH=$(npm root -g) node live.js <project folder>`; start http server inside, port 814x) and look at which block visibly moves P1 AND is not overwritten. (2) Snapshot during a tumble to find rotation. (3) Build a runtime locator that finds the blocks without keys (e.g. by signature: 22 entries, stride 372, followed by body-count). (4) Then WebRTC + Firebase signaling (room code), host sends ~20 Hz, other side writes.
* Scripts: DEV/tools/netprobe/{snap.js,an.py,an2.py,wtest.js,live.js} (need numpy, playwright). Paths inside are for the scratch folder; edit ROOT.
* Fallbacks if this fails: input sync over WebRTC (send keys, run both games), or live race using the existing leaderboard.

## v9ac: more multiplayer research (still no game change)
* Each (x,y) of a P1 body part appears 3x inside one 372-byte entry: at +0, +80, +240 bytes (looks like xf.p, sweep.c0, sweep.c). One structure = 22 entries (body parts) and the whole structure exists 4x, ~40 KB apart in the heap.
* Writing +2 to x of those entries: some blocks are OVERWRITTEN within 250 ms (`kept 0` = derived/render copies, useless to write); some stay (could be the real source, or static data). Visual confirmation is still missing because the match ended and the arena reloaded mid-test.
* THE ARENA RELOADS EVERY ROUND (win -> new scene). That is why addresses move between runs. Any sync code must re-locate the bodies after every scene load (the game already has `__rhLoadHook` / `lastLoad` in index.html that fires on load).
* Test harness problem: my key-holding test let P1 die and the round ended. Next time: stand still, use the game's `mod_*` wasm globals (cheats: see `glob()` in index.html) or give both players huge health, and freeze the round before writing.
* Ideas not tried: (a) find the body pointer array by searching for pointers to the 22 entries (values equal to the entry addresses/4 spacing 372) to get the real b2Body list; (b) hook the wasm physics step (the patcher in DEV/py can add a call) so JS writes happen at the right time of the frame; (c) apply writes inside requestAnimationFrame BEFORE Unity's frame (wrap Module.requestAnimationFrame / `Browser.mainLoop`) so the engine renders our values.
* Honest status: ~25% of the full-sync feature. If it stalls, use input sync.

## v9ad: multiplayer - NEW ROUTE (hook the engine's physics calls instead of scanning the heap)
* Blind heap diffing (netprobe/*.js) does NOT converge: arrays of stride 372 (93 floats) hold ALL scene Transforms (arena decoration, 74-98 entries); writing them moves decoration, not ragdolls; physics-driven ones are overwritten each frame. Stop doing this.
* The wasm data contains the engine's icall names (found with `grep -a -o "UnityEngine\.Rigidbody2D::[A-Za-z_0-9]*" game.wasm`, unpack with DEV/tools/wasm_unpack.py). The game uses: Rigidbody2D::get_position_Injected, get_rotation, get_velocity_Injected, get_angularVelocity, set_position_Injected, set_rotation, set_velocity_Injected, set_angularVelocity, MovePosition_Injected, MoveRotation_Angle, AddForce_Injected, AddTorque, get/set_bodyType, get/set_mass; Transform::get/set_position_Injected, get/set_rotation_Injected, get/set_localPosition_Injected; HingeJoint2D set_limits, Joint2D set/get_connectedBody, Physics2D::SyncTransforms.
* PLAN: (1) find how icalls are resolved (il2cpp_resolve_icall string -> function table index; search the wasm for the code that compares those name strings) and get the table index of Rigidbody2D::get_position_Injected / get_rotation / set_position_Injected / set_rotation / set_velocity_Injected. (2) HOST: wrap get_position_Injected + get_rotation with a tiny generated wasm wrapper (imports the original, calls a JS import with (this, x, y) / (this, angle)) placed in `Module.asm.__indirect_function_table` (or patched in by DEV/py like set_void.py). The pointers `this` are stable body ids for a round, so JS gets a body list + positions every frame with NO heap hunting. (3) CLIENT: wrap set via the same trick, or call the original set_position_Injected / set_rotation / set_velocity_Injected directly from JS through the table with the body pointer learned in (2) (write the vec2 into a scratch heap area first). Mark the client's bodies kinematic with set_bodyType if joints fight back. (4) Re-learn the body pointers after each scene load (`__rhLoadHook`). (5) Network: WebRTC data channel, Firebase for room code/signaling, host sends ~20 Hz, other player's keys go to the host.
* Fallback if the hook route fails: input sync.
* Status: ~35% (research phase; feasibility now looks good because the engine exposes exact get/set calls).

## v9ae: multiplayer - the icall hook WORKS (tested headless); limbs are not read by scripts
* Registration: func 24813 calls `$f448(name_ptr, table_index)` for every engine internal call. `$f448` also calls a hook list at heap 3582436/3582444 (unused so far). The table indices are in `DEV/tools/netprobe/icalls.json` (original, unpatched wasm): Rigidbody2D get_position_Injected 77881, set_position_Injected 77882, get_rotation 77883, set_rotation 77884, MovePosition_Injected 77885, MoveRotation_Angle 77886, get_velocity_Injected 77887, set_velocity_Injected 77888, get/set_angularVelocity 77889/77890, get/set_mass 77891/77892, AddForce_Injected 77896, AddTorque 77897, get/set_bodyType 77894/77895. Transform get_position 77783, set_position 77784, get/set_rotation 77787/77788.
* The wasm function table is the export of `Module.asm` that is a `WebAssembly.Table` (names are minified, scan with `instanceof WebAssembly.Table`; length 78833). `T.get(77881)` gives the original function; a 90-byte hand-assembled wasm module that imports the original + a JS logger, calls both, can be put back with `T.set(77881, wrapper)`. Done in `DEV/tools/netprobe/hook.js`: works, the game calls the wrapper (no crash).
* RESULT: in a running 2P arena `Rigidbody2D::get_position_Injected` is called only for 4 bodies (about +-4.55 and +-6.48 x, arena parts). The ragdoll limbs are NEVER read through this call, the engine syncs them internally. So wrapping get_* does not list the limbs.
* BUT the same icall can be called FROM JS on any managed Rigidbody2D object: `T.get(77881)(managedObj, outPtr)` reads its position, `T.get(77882)(managedObj, inPtr)` sets it (vec2 float x,y at the pointer, in the heap). So the only missing piece = the list of limb managed objects (IL2CPP Rigidbody2D object pointers) of each Stickman.
* NEXT: (a) find the Stickman objects: the notes (section 6) say the limb list is `this.f16` of the Stickman and each limb has a Rigidbody2D; hook a function that runs with `this` = Stickman (Stickman.Awake 46907 or Stickman.ctor 20080) with the same wrapper trick (signature `(i32)->void`; table index of that function = find via `elem` segment / call_indirect, or patch the wasm like set_void.py) and read `this+16` -> list -> items -> Rigidbody2D field. (b) alternatively hook a icall that limbs DO use every frame (try AddForce_Injected 77896, set_velocity_Injected 77888, get_mass 77891, set_angularVelocity 77890) and collect the distinct `self` pointers; the ones that come in groups of ~14 per player are the limbs. This is the quickest test. (c) then read all limb positions + rotations with the get icalls, write them with the set icalls on the other side, make the client's limbs kinematic via set_bodyType (77895).
* Signature hints: get_position_Injected(self:i32, out:i32) -> void. Others are in Unity's *_Injected style (struct returned through a pointer arg); get_rotation(self)->f32, set_rotation(self, f32).

## v9af: multiplayer - LIMBS FOUND, READ AND WRITE PROVEN (headless, screenshots checked)
* `DEV/tools/netprobe/limbs.js` (hooks 13 Rigidbody2D icalls, counts distinct `self`): AddForce_Injected is called on exactly 26 distinct bodies in a 2P arena = 13 limbs per player. get_mass/set_mass: 13 distinct (once, at spawn; hook BEFORE the round starts to catch all). MoveRotation_Angle 18, get_rotation 12 (partial, depends on what the players do). Pointers come in two ranges (about 4207xxxx-4208xxxx and 4341xxxx-4342xxxx in that run) = one range per player.
* `self` = IL2CPP managed Rigidbody2D object pointer. It is a valid argument for the icalls when called from JS: `T.get(77881)(self, buf)` reads position (vec2 floats at heap `buf`), `T.get(77883)(self)` returns rotation in DEGREES (f32), `T.get(77882)(self, buf)` sets position, `T.get(77884)(self, deg)` sets rotation. `buf = Module._malloc(64)` works.
* PROOF (`DEV/tools/netprobe/proof.js`): read 6 limbs (x about -4.7 for P1, +4.5 for P2, rotations -120..+121) and wrote +2.5 x to P1's limbs: P1's ragdoll visibly got displaced and collapsed (screenshots proof_pre/post1). Only 6 of 26 limbs were collected in that short run, so the ragdoll tore instead of teleporting cleanly.
* STILL TO DO: (1) collect ALL 26 pointers reliably (hook AddForce + MoveRotation_Angle + set_mass + get_rotation together, keep a union, hook at page load before the round; ids change every scene load, clear on `__rhLoadHook`); order them (sort by pointer within each player's range; the order is the same on both clients ONLY if both build the same arena, so match by creation order = order of first set_mass call); (2) HOST loop: every 50 ms read pos+rot (+velocity via 77887) of 26 limbs -> JSON/binary; (3) CLIENT: write pos+rot+velocity every frame; make the client's copy of the REMOTE player kinematic (set_bodyType 77895, Kinematic = 1) or write each frame so joints cannot pull it back; the local player stays simulated and is sent to the host; (4) WebRTC data channel + Firebase signaling room code (reuse the rhonline.js Firebase setup); (5) UI "Play online" button in the level select; (6) scene change handling.
* Status ~60%.

## v9ag: multiplayer step 1 - limb collector (tested headless, 3/3 runs = 26 limbs, 13 per side)
* NEW `DEV/src/rhsync_limbs.js` (`window.RHLimbs`): `install(icalls)` hooks Rigidbody2D icalls (AddForce, set/get_mass, MoveRotation_Angle, get_rotation, get_bodyType, get/set_position, MovePosition) through the wasm function table AS EARLY AS POSSIBLE (poll every 2 ms until `Module.asm` table exists; ready ~2.1 s after load, before the arena spawns). `collect()` = full-heap scan (8-byte steps) for objects with the same IL2CPP class+word1 as hooked bodies, keeps only those that WERE SEEN by a hook, are bodyType 0 (dynamic) and mass 0.1..4.5, and have a sane position. Result sorted per side (x<0 = `L`, x>=0 = `R`) by y desc, x, pointer. `read(p)` -> [x,y,deg,vx,vy], `write(p,x,y,deg)`.
* Findings: (1) Pointer ranges do NOT equal players (15/11 split) - split by spawn x sign instead. (2) 6 extra dynamic bodies in the arena (x about -2.5, 0, 2.5; masses 5 and 15) are NOT limbs; limbs all have mass <= 4. (3) A full-heap scan WITHOUT the "seen by hook" filter returns about 329 stale objects (old scenes) - do not use. (4) While idle the hooks only see 8-18 bodies; after a short tap of every key (as normal play does, e.g. each player moves once) all 26 are seen. So: call collect() repeatedly (e.g. every 500 ms) until L.length==13 && R.length==13; then re-start the same loop on every scene load (`__rhLoadHook`: clear `RHLimbs.S.seen`, reset). If a fully automatic start is needed, do a synthetic 150 ms key tap during the countdown.
* Tools: `DEV/tools/netprobe/collect_final.js` (test: install via addInitScript, click (820,400), tap keys, collect -> prints 26), `collect_hooks.js` (shows per-body call history).
* NOT done yet: scene-reload re-collection test, host send loop, client apply (kinematic), WebRTC/Firebase, UI button, page integration. Game files (index.html) unchanged in this version.
* Status ~68%.

## v9ah: multiplayer step 2+3 proven locally (two headless pages, no network)
* `DEV/tools/netprobe/sync_local.js`: two game pages in one browser, both collect 13+13 limbs. Client sets the 13 R limbs kinematic (`set_bodyType` icall, value 1), host reads R limbs (pos, rot) every 50 ms, client writes them. Result while the host P2 walks: max position difference 0.55 units (one 50 ms lag step during motion), screenshot sync_C.png shows the remote ragdoll intact and following. So the host->client mirror works with kinematic remote limbs at 20 Hz.
* Not yet: write velocity too / interpolation between 20 Hz packets (smooth), client->host key/limb return, WebRTC + Firebase, UI, scene-reload re-collection, index.html integration. `DEV/CONTINUE_PROMPT.txt` updated.
* Status ~75%.

## v9ai: ONLINE 2P INTEGRATED into index.html (tested headless: 2 pages, real WebRTC data channel)
* NEW sources: `DEV/src/rhsync_limbs.js` (RHLimbs) + `DEV/src/rhnet.js` (RHNet; also holds `window.__RH_IC`, the Rigidbody2D icall table indices of THIS wasm). build.py embeds both into index.html (markers RHLIMBS / RHNET, right after `window.__B64={};`) so they run before Unity starts. `rhonline.js` got `docGet(path)` / `docSet(path,obj)` (generic Firestore doc).
* How it works: each player simulates their OWN ragdoll and sends its 13 limbs (x,y,deg,vx,vy) every 50 ms (unordered, 0 retransmits data channel, 67 floats). The other side sets the remote 13 limbs KINEMATIC (`set_bodyType`) and writes the interpolated state (90 ms delay) every animation frame. Host = P1 (left, WASD), Guest = P2 (right, arrows). Scene load (`__rhLoadHook`, wrapped with a setter in rhnet.js) clears the hook history and re-collects; if fewer than 26 limbs are seen it sends synthetic key taps (needs keyCode/which in the event) every 1.2 s (max 8).
* Signaling: Firestore `rooms/CODE` {offer, answer, ts} (5-char code, non-trickle ICE, STUN stun.l.google.com, host polls 1 s). **YOU MUST PUBLISH the new `rooms` rule from DEV/firebase.rules in the Firebase console** or hosting fails ("permission denied"). Tests use `RHNet.setSignal({put,get})` as a fake.
* UI: "Play online" button in the level select header (`#ls-online`) -> small dialog (Host a room / code + Join). After "Connected" both players start a 2 Players game by themselves. Status label bottom-left. NOT yet checked visually (button/dialog), logic is tested via API.
* Test `DEV/tools/netprobe/net_e2e.js <project>`: connects, both click 2P, auto-collect with no key presses, guest walks with ArrowLeft: guest P2 mean x 4.13 -> 2.62, host's mirrored view 3.97 -> 2.92 (lag ~0.3 while moving). Screenshot: both ragdolls intact.
* Known gaps: no hit/damage/win sync (each side decides locally, can disagree), no reconnect, no TURN server (strict NATs can fail), round restarts are not coordinated (both must restart), real internet not tested (sandbox has no network), mobile touch controls untested.
* Status ~90%.

## v9aj: online 2P - same map, automatic 2P start, one player per person, blue/red
* Map sync: index.html now exports `window.__rhOnlineMap {cur(), list(), load(v)}` (inside the level-select IIFE, next to `go()`); `load(v)` switches to pvp mode, selects arena v, turns Random off and calls the normal `go()` (Game.PvP Restart). On connect the HOST picks `cur()` (or a random built-in 2P arena when Random was on), sends `{"t":"map","v":N}` over the data channel (string messages; limb packets stay binary) and both sides run `startOnline(v)`.
* Automatic 2P start: `clickTitle()` sends pointermove, pointerdown/up, mouse events to the canvas at 75%/60% (the right half of the title = 2 PLAYERS; synthetic clicks need a pointermove first and buttons:1), then 1.8 s later `load(v)`. If a side lacks that map id it shows "you do not have map #N".
* One player per person: capture-phase key filter (only real/trusted events; the synthetic taps pass). Real keys (from the game's own 2P hint): P1 = W A S D + Left Shift, P2 = arrows + Right Shift. HOST: arrow keys and Right Shift are swallowed. GUEST: W A S D + Left Shift are re-sent as arrows + Right Shift, so BOTH people simply use WASD + Left Shift. Host = BLUE (P1, left), Guest = RED (P2, right) - the game already colours them; the status label says "you are BLUE/RED".
* Test: `net_e2e.js` (no clicks, no keys except the guest pressing `a`): both pages load map 166, both show the blue:red 2P arena, limbs synced, guest P2 mean x 1.90 -> 1.25, host view 1.87 -> 1.27. Screenshot checked.
* Gaps unchanged: hits/damage/win/round restart are decided locally per side; custom maps must exist on both sides; no TURN.
* Status ~92%.

## v9ak: online 2P sync fixes (code review only, NOT re-tested - syntax checked)
* Remote limbs were teleported with no velocity, so hits/damage on the other side saw a standing target. `RHLimbs.drive(p,x,y,deg,vx,vy)` now uses the ORIGINAL (un-hooked) `MovePosition_Injected` + `MoveRotation_Angle` for normal steps (proper kinematic motion, collisions push) and a hard `set_position/set_rotation` only when the jump is > 1.2 units, then writes the velocity with `set_velocity`.
* Round flow: the HOST is authoritative. A new-round load on the host sends `{t:'restart',v}` and the guest loads the same arena; a guest-side load sends `{t:'greq'}` and the host restarts both. Loads caused by a network command are ignored for 6 s (`cmdUntil`) so they cannot loop.
* Keys: the filter ignores INPUT/TEXTAREA/SELECT targets (join code box), and the guest's remapped keys are released on window blur (no stuck keys).

## v9al: online 2P sync fixes round 2 (code review only, NOT run in a browser - syntax checked, index.html rebuilt)
* Wrong-spot cause: the 13 limbs per side were matched between the two computers by sorting on current HEIGHT. If the two sides collected while the ragdolls were in different poses, limb i on one side was written onto a different limb on the other (torn / offset ragdolls). Now `stable()` in rhnet.js sorts by MASS, then pointer (allocation order), which does not depend on pose. Each side also sends `{t:'sig', s:'masses...'}`; if the peer's list differs from ours, limbs are re-collected (max 6 tries).
* Both-characters cause: the wake-up key `tap()` (used while limbs are not all seen yet) pressed keys for BOTH players on the local game. It now taps only the local player's keys (host: a d w, guest: arrows).
* Packets: sequence number check drops out-of-order/duplicate packets (unordered channel), send rate 20 -> 30 Hz, interpolation delay 90 -> 100 ms.
* Still not synced: hits/damage/win (decided locally), TURN server. If positions still differ, check the status label and report which side.

## v9am: online 2P - locked + auto-start + side/dup fixes (NOT run in a browser, syntax checked, index.html rebuilt)
* Lock: once the data channel is open, `html.rh-olock` hides #mp-btn/#mp-panel/#ls/#ls-online/#rn-box and Escape is swallowed. Watchdog (1 s): if `__rhOnlineMap.inPvp()` (new, = inPvpScene) is false for 3 s while connected (title, solo level, menu), `startOnline(st.map)` runs again (clicks the 2 PLAYERS title button twice, then loads the host's map). The in-canvas Unity menu buttons cannot be blocked from the DOM, so the watchdog brings you back.
* Auto start: dialog closes on connect, host picks the map, both sides go to 2P and load it (unchanged flow, now retried by the watchdog).
* Side detection: rhsync_limbs now records each limb's x at the moment it is FIRST SEEN (`seen.x0`, read through the original get_position icall) and splits left/right by that, not by the current x (a player who walked past x=0 before collection put limbs on the wrong side -> remote limbs overwrote the local player = "moving P1 moves P2").
* Load hook: other layers wrap `__rhLoadHook` again and again, so `onLoad` fired 3-6x per load (host sent several 'restart's, guest reloaded the arena repeatedly). Now de-duplicated (400 ms).
* Limb validity: every 500 ms all of my limbs must still be dynamic (else re-collect) and the remote limbs are forced back to kinematic if the game changes them. Signature check also runs when the peer's signature arrived first.

## v9an: online 2P inputs fixed + TESTED headless (two pages, real WebRTC, real keyboard events)
* ROOT CAUSE of "P1 moves P2": a mid-round limb re-check (v9ak/v9am) called `resetLimbs()`, which cleared the seen-set and re-armed the wake-up key taps. Taps press keys for BOTH players, so they fired again during play. Now `resetLimbs(soft)`: a soft reset (validity/signature) keeps everything learned and never taps; only a real scene load (full reset) clears + taps, max 4 taps, from 1.5 s after load, never after a successful collect (`st.collected`).
* Wake-up tap is now 10 keys (a d w s LeftShift + arrows RightShift, held 300 ms, events marked `__rhsyn`): with only a/d/arrows just 10 of 13 limbs per player were seen; with the punch keys all 26 are collected within ~2-5 s. rhsync_limbs additionally hooks set_centerOfMass, get/set_velocity, get/set_angularVelocity, AddTorque (idle coverage 8 -> 13 limbs).
* Side split uses each limb's x at FIRST SEEN (read through the original get_position icall).
* Tests (DEV/tools/netprobe, `NODE_PATH=/opt/npm-tools/node_modules node X.js <project>`): `input_iso.js` (collection state per 5 s), `input_iso2.js` (host D: P1 -5.25 -> -3.52 on both screens, P2 stays 5.25; guest A: P2 moves, P1 stays), `input_iso3.js` (host presses arrows: nothing moves; both hold keys; 20 s random mashing: screens disagree 0.19 (P1) / 0.63 (P2) units, limbs still collected, same map). Lock verified (`html.rh-olock`, menu hidden).
* Not covered: real internet / TURN, hit-damage-win sync, touch controls, two tabs on ONE machine (the background tab's requestAnimationFrame is throttled by the browser -> it drifts; use two machines or two separate windows).

## v9ah - arena movers synced (platforms, pistons, saws)
Host is authoritative for kinematic bodies the game moves itself (MovePosition/MoveRotation callers seen >2.5 s). Guest vetoes the game's own moves for them (wasm wrapperV, log() returns non-zero), then drives them each frame from host packets (RHLimbs.driveMover, 100 ms interp delay). Host/guest exchange a signature (mass:side list); sync only turns on when both match. Packets: Float32Array [seq, 1, (x,y,deg,vx,vy)*n] at 30 Hz.

## v9ai - mover matching + latency compensation
Host sends its mover list as keys (mass:x0:y0); guest matches its own kinematic bodies by key (no more all-or-nothing signature). Pistons that fire in bursts now count (>=3 Move calls, sticky). Guest extrapolates movers from the last two host packets plus RTT/2 (ping/pong every 1 s). Test harness: DEV/tools/netprobe/lag.js <project> <map> <delayMs> <loss> <secs> and dyn.js. Last lag test (map 153, 70 ms, 5% loss): players median diff 0.13 / p90 ~1.0; movers median 0.00 / p90 ~0.9 (extrapolation did not improve p90 yet). TODO: movers p90, hit/knockback consistency between the two sims.

## v9aj
Added host-side P1 side probe + p1 message, but the probe was flaky in headless tests so it is DISABLED (st.p1 = 'L' always; code kept behind an early return in tryCollect). Open: xtalk.js / xtalk2.js tests where one client's keys seem to move the other client's red player were inconclusive (headless Chromium may route keys to the wrong page) - verify with two real browsers. Map 157 pistons shove idle players off the map on both clients (game mechanic). Lag test (map 153, 70 ms, 5% loss) varies run to run with random fights: players median 0.15-0.85, movers median 0.00 / p90 ~0.6.

## v9ak
"Play online" button (#ls-online) hidden via CSS injected at the top of rhnet.js (all online code still present). Show again: set window.__RH_SHOW_ONLINE_BTN = true or remove that block in DEV/src/rhnet.js and rebuild.

## v10 (block/mute, Recent/Trending/Saved, tags, remix, offline)  -- NOT runtime-tested in a browser (no puppeteer here); syntax-checked, rhonline block/mute + offline fallback unit-tested in node

* **Block / mute**: `rhonline.js` (`isBlocked/block/unblock/isMuted/mute/unmute/hideComments/hideLevels`). Stored in localStorage `rh_block` / `rh_mute` (this device only, no rules). Mute = hide comments + alerts; block = also hide levels in Browse/Recent/Trending/Following. Buttons: profile page, every comment row. Manage list: Players tab.
* **Tabs** (online_screen.js): Recent (newest first, NEW chip), Trending (`trendScore`: (downloads + 4*ratings + rating bonus + 1) / (ageDays+2)^1.3, top 10 get a #rank badge), Saved (offline copies). Tag bar = counts, multi-select (AND), `tagSel`.
* **Remix**: Online detail view -> `window.__rhRemix(payload)` (index.html) stores localStorage `rh_remix`, clicks `ls-x`, `showEditor(true)`, postMessage `{rhRemix:1}`. Editor layer `81_remix.html` imports via `importFiles`, names it "<x> (remix)", adds credit to desc + tag `remix`, sets `m.remixOf/remixName/remixBy`. `80_publish.html` sends them; rules allow them (optional strings). Cards show a Remix chip.
* **Tags**: editor layer `74_tags.html` (RH.card in Map tab, presets + custom, max 8, lowercase; hides old `#mtg`). Level select: `lsTags` array, counts, hue colours, clickable card tags (index.html near `lsRender`).
* **Offline**: `rhonline.js` IndexedDB `rh_online_cache` (stores lists / meta / levels). `list/get/byUser` fall back to it when offline mode (switch in Online header, localStorage `rh_offline`) or when the network fails (`O.fromCache`). Downloading / Remix / "Save offline" keep a copy; Saved tab -> "Add to game". `sw.js` (root) = service worker for game, editor, Pyodide (only https/localhost, not in the single-file build; bump VERSION to refresh).
* **Bio fix (v9 follow-up)**: bio + lastBio now one write (`updateTransforms`); rules accept `['bio','lastBio']`.
* Unverified: SW caching of the Unity files (large), the editor remix hand-off timing (1.2 s fallback), tag picker re-render in the panel.
* v10b: levels won by 'Survive a timer' (meta key w='s', ci.noTime) hide Best time in the level select + info, and no best/online time is recorded for them. Levels imported BEFORE this need a re-import. NOT runtime-tested.


## v11: level select redone (ONE grid, local + online)
* DEV/src/levelselect2.js (embedded into index.html at /*LS2_BEGIN*/ inside the mod-menu closure) replaces the old lsRender + sidebar. CSS appended to levelselect.css (prefix lz-).
* One grid: tabs All / Original / Custom / Online; online levels (RHOnline.list) are merged into the grid, downloaded ones show as local with a cloud badge (rh_online_ids name->id). Favorites + Recently played sections sit on top when no filter is active.
* Filter button = popover (sort, show, pack, tags). Card buttons folded into a ... menu. Click an online card = details sheet (Download -> Refresh to play).
* Upload button + drag and drop import .rhm / pack files (window.__rhImportFiles, multi-file). Old import/sidebar hidden.
* Cheats UI removed (tab, Ctrl+K). KEEP the initCheats() call at startup: it writes default globals that custom maps need (removing it broke custom maps: scene 17x not in build). In-level: game menu (hamburger) has "Rate & comment" for levels that came from the online library (window.__lzReviewOpen).
* online_screen.js: window.__rhOnlineProfile(uid). Old full Online screen is still reachable through the account chip.
* Tested headless: grid, filter popover, menu render. NOT tested: real downloads, rating/comment posting, in-level button inside the running game.

## v16: imported maps going missing (importer in index.html, not in DEV/src)
* Cause: import, playtest (preBuild/playMap), delete and auto-update each did "read layouts, merge, build" with no lock, so two at once lost one's maps; and a failed IndexedDB read looked like "no maps" and rebuilt from just the playtest map.
* Fix: withLayouts() queue + idbReadStrict() (failed read aborts, nothing changed). Every build/clear keeps the previous list as IDB key 'layouts_prev'; window.__rhUndoMaps() + "Undo" link in the #ls-pending banner swaps back (press again = redo).
* Known limit (by design of merge()): the game has ONE 2P slot, so importing or playtesting a 2P map replaces the earlier 2P map. Undo brings it back.

## v19b: profile pictures everywhere + info for every map
* rhonline.js: RHOnline.picView(name, uid, pic, onProfile) = big picture viewer. online_screen.js avatars open it on tap. levelselect2.js: lzAvatar() (card author, sheet author, comments, leaderboard rows), comments show avatar + clickable name -> profile. Info sheet works for ANY map (original/imported/online; downloaded ones also show online stats). Game-menu info button (#mp-review) now shows for every map (lzCurrentMap), comments side panel only for online maps. NOT runtime-tested (no browser here).
