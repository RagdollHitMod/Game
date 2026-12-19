v11: Level select redone: one grid for local + online (tabs All/Original/Custom/Online), Filter popover, ... card menu, Upload button (map packs, drag and drop), Favorites + Recent on top, cheats removed, Rate & comment from the in-game menu.

v10: Online screen gets Recent + Trending + Saved tabs, tag filter bar, Remix (editor opens a credited copy), local Block / Mute, Offline mode. Level select tags are multi-select with counts. Editor Map tab has a tag picker. sw.js = offline game files (https / localhost only). Re-publish DEV/firebase.rules (new optional remixOf / remixName / remixBy fields, and the one-write bio fix).

v9af: multiplayer research: ragdoll limbs found and read/write proven headless. No game UI yet. See DEV/NOTES.md v9af.

v9ae: icall hook proven, see DEV/NOTES.md. Continue prompt in DEV/CONTINUE_PROMPT.txt. No game change yet.

v9ad: online multiplayer research: new route found (hook Rigidbody2D get/set position calls). Notes only, no game change.

v9ac: more online multiplayer research notes (no game change).

v9ab: research notes + probe scripts for online multiplayer (no game change). See DEV/NOTES.md "v9ab".

v9aa: 'Online levels' is now 'Online' with a globe icon, first item in the level select sidebar.

v9z: ban reasons shown to the banned player, 1 new profile per 10 s site-wide + 1 per device per 10 min, profile stats (avg rating, followers), Follow + Following tab, username changes (every 7 days), duplicate-name warning when publishing, Alerts tab (follows, comments, replies, likes), comment replies and likes. Re-publish DEV/firebase.rules.

v9y: Players tab shows why auto-numbering failed. See FIREBASE_SETUP.txt (console fallback for owner = ID 1).

v9x: profiles always show an ID row ('not assigned yet' until numbered). The owner's Players tab now numbers all accounts automatically when opened.

v9w: account ID 1 is always the owner; bio can be changed once every 5 minutes. Re-publish DEV/firebase.rules.

v9v: short ID numbers (1, 2, 3 in sign-up order) instead of the long ID. Profiles show 'ID 7', Players search takes a number. Re-publish DEV/firebase.rules, then owner presses 'Give every account an ID number' once (Players tab). See FIREBASE_SETUP.txt.

v9u: no Details button on online levels (click the level); comments now scroll in a column to the right of the level info.

v9t: view any profile (click a name on a card, comment or leaderboard, or Players tab > find by username), your ID shown on profiles and in the account box, OWNER / MOD badges, moderation (owner + mods) and account deletion (owner). Re-publish DEV/firebase.rules and set your role once (see FIREBASE_SETUP.txt).

v9s: cleaner loading screen (tip panel, slim bar, no gradient/glow).

v9r: up to 4 custom 2 Player maps, pfp preview, report pfp/comments, online leaderboards, offline notice. Re-publish DEV/firebase.rules.

v9q: level select opens on the current mode (1P/2P) and the 1P/2P switch there also switches the game.

v9p: random starting loading picture; fewer tips.

v9o: loading screen background rotates through the wallpaper and the 3 game screenshots.

v9n: new loading screen (moon wallpaper + tips); outdated imported maps now update automatically during loading, no prompt.

v9m: profile pictures (account box + own profile: Add/Change/Remove picture; shown on level cards, comments, profile, header chip). Re-publish DEV/firebase.rules once in the Firebase console.

v8e: favorite star only on hover, info button always rightmost, broken thumbnails fall back to the letter instead of the broken-image icon.
Ragdoll Hit editor v8d: level cards redone (one button row, nothing overlaps), published maps go live without approval (publish DEV/firebase.rules in Firebase once).
Ragdoll Hit v59 multi-file build (editor v7e: timers on all win types, best times, collectibles, ice + bounce blocks; press Update / re-import maps).
Ragdoll Hit v59 multi-file build.
Open index.html through a web server (for example: python3 -m http.server) or host the whole folder. It will not work from file://.
Keep assets/ and editor.html beside index.html. Do not rename anything in assets/.

Spawn-block fix: touch-block spawns (NPCs/bots) no longer run before the level's Game exists, only wake spawned characters when the Game's references are valid, and the spawn bookkeeping is reset on every level start (not only on the Retry button).

--- Editor v4 ---
Rebuilt editor UI (toolbar, selection bar, object list header, settings panel, menus and dialogs share one design).
DEV/ holds the source parts, build scripts, tests and DEV/NOTES.md (read that before changing things).
You don't need DEV/ to play; keep it if you want to keep modifying the project.

v4j: Spawn-block bots now get their AI. Clones already ran Stickman.Init, but nobody started the AI coroutine on them (Game.Start only does that for the level's own bots). The spawn patch now starts it on every spawned character, with the same condition Game.Start uses. Maps imported with an older version show the "Maps out of date" Update prompt once; press Update (needs internet once).

v4k: Spawned bots now also get the game's per-bot registration (the same two setup calls Game.Start runs for the level's own bots) before their AI starts. If bots still idle after this, press Update on the "Maps out of date" prompt, or re-import your maps once.

v4l: Spawn trigger with repeat (every touch spawns a fresh copy): copies now run the bot's full setup again (it used to be skipped for copies, which left them without behaviour). Only the 3 Grabbing event hooks are still skipped for copies. If restarting after a repeat spawn crashes again, tell me. Press Update on the "Maps out of date" prompt or re-import.

v4m: Repeat-spawned (multi activate) bots no longer get Stickman Init run early by the spawn patch. That early run marked them as already set up, so the game's own setup never ran on them. They now start the same way single-spawn bots do. Press Update on the "Maps out of date" prompt or re-import.

v4n: Spawn-block bots (multi activate) now use the same bot start-up as the restartfix build you sent: every spawned bot runs the game's own per-bot setup (func 6091) plus WakeUp, and spawned bots are switched off on restart. Press Update on the "Maps out of date" prompt or re-import.

v4p: FIX for the restart / scene-change crash (memory access out of bounds) with Spawn-block bots, usually after the bot died and lost limbs or its hat. Cause: the game's per-bot setup, run on spawned copies, subscribes every limb to its event stream (func 20139); those subscriptions outlive the scene. Spawned bots now run the full setup EXCEPT that one subscription loop, so they keep their AI and the other hooks. (v4o skipped all three hooks, which was too much and broke bot behaviour.) Press Update on the "Maps out of date" prompt or re-import your maps once.

v4q: Spawned bots keep the limb event loop again (so they take hits, die and lose limbs like level bots). Only the registration of those subscriptions in the bot's disposable container is skipped for spawned bots. EXPERIMENTAL: not run in a browser. Press Update on the "Maps out of date" prompt, then test: spawn bots, let them die, press R several times. If it still crashes, tell me and I'll bisect the callback.

v4r: Spawned bots are now registered with the Game exactly like level bots (the same two setup calls Game.Start makes), so the Game's own cleanup reaches them on restart / level change. The limb loop runs in full, so spawned bots take hits, die and lose limbs. EXPERIMENTAL, not run in a browser. Press Update on the "Maps out of date" prompt or re-import maps, then test: spawn bots, let them die, press R, change level.

v4w: Restart / level-change crash with Spawn-block bots FIXED (found by bisecting which limb's event subscription crashed teardown: limb index 4). Spawned bots now keep all other limb subscriptions, so they take hits and die. That one limb does not get its subscription on spawned bots. Press Update on the "Maps out of date" prompt or re-import maps once.

v4x: (1) All triggers (Remove / Move / Resize / Spawn / Win) now do nothing until the game is actually running (the level's Game exists and is switched on), so objects touching a trigger while the level loads no longer fire it. (2) New Spawn Trigger object UI: a list with a picture, name and summary per object, a full property form for each one (position + pick on map, rotation, scale, width/height, flip, anchored, collide, grab, opacity, layer, speed, chain/rope options, bot facing), duplicate/remove buttons, and an "Add object" window with search, categories and pictures instead of the long dropdown. Press Update on the "Maps out of date" prompt once (needs internet) so the game picks up the patched wasm. NOT runtime-tested in the game (wasm validates; editor UI tested headless).

v4x+: Spawn picker has no category chips any more (just search + all objects).

v4y (editor only, the game files are unchanged): Spawn Trigger objects now show as dots on the map while the trigger is selected (drag to move with grid snap, Alt = free; the open object also has a rotate handle: snaps to the Rotate snap or 15 degrees, Shift = 90, Alt = free). Player start marker: keeps your grab offset, snaps its feet to the grid, only sticks to a surface when very close. Rotating / flipping (R, F) while dragging no longer breaks the drag. Trigger link view (top bar button or Shift+L). Explorer is now "Layers": front on top, dropping an object next to another gives it that layer, layer numbers show as badges. Notes per object (shown on the map, never exported). Duplicate with offset card.

v4y fix: pressing R / F while dragging keeps the exact spot you grabbed under the cursor (the object turns around that spot).

v4z (editor only): Layers list redesigned (matches the rest of the editor, help text at the bottom removed, right-click menu on rows). The player start now behaves like other objects: it is a row in Layers, selecting it shows a plain 'Player start' bar, and right-clicking it (map or Layers) opens a menu. It cannot be scaled or deleted.

v5 (editor only): the player start is now a real object on the map: hover highlight, same outline as other objects, and it snaps to other objects (pink guide lines) while dragging. Hold Alt to move it freely.

v5 (editor only): anchored defaults fixed for more parts; special blocks (triggers, Kill, Win) start with Can collide off, can never be grabbed, and always show as anchored.

v6: Spawn Trigger bots can hold a game weapon or a TNT barrel (Holds dropdown on the bot in the spawn list). Pressing Delete with objects and a player start selected removes the objects and just unselects the start. Press Update on the "Maps out of date" prompt once (importer changed). Spawned-bot holding is NOT runtime-tested in the game.

v7 (music + align, editor and game page): Level music (Map tab) has a custom player (play/pause, seek bar, back to start) instead of the browser's, and settings: Volume, Speed, Start at (with a "Here" button), Fade in, Loop. They are saved in the map (musicOpt) and the game page plays the song with them (index.html changed, so no wasm update is needed, but re-import your maps once so the settings reach the game). New Align bar under the selection bar when 2+ objects are selected (left / centre / right, top / middle / bottom, spread sideways / up-down). The bottom-left info line (zoom, objects, x y, snap) was removed.

v7b (editor + importer): new "Blank Blocks" group: Solid Block (square / rectangle, use Width / Height) and Circle Block. Plain coloured parts with real collision; pick the colour in the Selected tab (picker, hex box, swatches). Both are anchored by default and can be un-anchored (Behaviour > Anchored off = loose physics object). The importer changed, so press Update on the "Maps out of date" prompt (needs internet once) or re-import your maps. NOT tested inside the real game (the game booted headless with a patched test level, but I did not get to look at the blocks in play).

v7d (editor + game page): "Touch the Win block" now has an optional Time limit (seconds). Reach the Win block before the countdown ends or the level is lost. Set it in Map tab > How to win. Re-export / re-import your map once. NOT tested on the real game screen yet (headless tests only).

--- v9 checkpoint 1: accounts ---
* Email verification, usernames and profiles (DEV/src/rhonline.js, DEV/src/online_screen.js).
* You MUST publish the new DEV/firebase.rules in the Firebase console (Firestore > Rules > Publish).
* Also: Firebase console > Authentication > Sign-in method: Email/Password must be ON.
* Levels with 5+ reports are hidden from Browse (HIDE_AT in online_screen.js).
* After editing anything in DEV/src: run  python3 DEV/tools/build.py all

--- v9 checkpoint 2: level select redesign ---
* DEV/src/levelselect.css = the whole level select look (header, sidebar, cards, pack banner, info popup, dialogs).
* Edit it, then run  python3 DEV/tools/build.py all
v9ag: dev only (no game change): DEV/src/rhsync_limbs.js = limb collector for the online-sync work, see DEV/NOTES.md.
v9ah: dev only: local two-page limb mirroring proven (DEV/tools/netprobe/sync_local.js).
v9ai: ONLINE 2 PLAYER (experimental): level select -> Play online -> Host a room / Join with code. Host = P1 (WASD), guest = P2 (arrows). Publish the new 'rooms' rule from DEV/firebase.rules in Firebase first (see FIREBASE_SETUP.txt).
v9aj: online 2P: the host's 2-player map loads automatically on both sides, both players use W A S D + Left Shift (host = BLUE, guest = RED), you cannot control the other player.
v9ak: online 2P sync fixes (velocity on remote limbs, host-driven round restarts, key fixes). Untested after the change.
v9al: online 2P sync fixes: limbs matched by mass instead of height (fixes wrong spots), wake-up key taps only press YOUR player's keys (fixes inputs hitting both), out-of-order packets dropped, 30 Hz. Untested in a browser.
v9am: online 2P: auto-switches to 2 Players + auto-starts after connecting, locked in (menus hidden, Esc blocked, watchdog returns to the map), limbs split by where they first appeared (fixes P1 moving P2), repeated round-restart bug fixed. Untested in a browser.
v9an: online 2P inputs fixed (P1 no longer moves P2): the mid-round limb reset used to fire the both-player wake-up key taps again during play. Tested headless with 2 pages + real key presses.
