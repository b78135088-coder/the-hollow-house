# PROGRESS

Status legend: [ ] not started, [~] in progress, [x] done and tested.

## Phase 0 — Inspection (complete)
- [x] Inspected 3 packages read-only; original files untouched.
- [x] Identified static character zip, walk zip, dance base.fbx.
- [x] Verified 52-bone rig names/hierarchy match walk vs dance; rest poses/proportions differ.
- [x] Reported issues (no run, dance different mesh, no dance textures, root motion, 10 influences, finger pop, loop seam).

## Build
- [x] PLAN.md written.
- [x] Project skeleton + dependencies (Vite + three 0.188 + playwright-core).
- [x] Copy FBX assets into `public/assets/fbx/` without altering originals.
- [x] Asset preview / FBX load / walk root-motion strip / dance retarget onto the walk rig.
- [x] Enemy uses the authored walk FBX material untouched (no tint, no grading, no material swap).
- [x] Enemy true-tone render pass: he is drawn in a second pass with his own diffuse-dominant neutral rig (hemisphere
      light + tiny directional key), house depth masks him, contact-shadow blob, neutral jumpscare light. Fixes the
      golden/shiny look caused by the orange bulbs + torch; model, textures, materials and colours stay untouched.
- [x] House geometry (21 rooms + garden yard, expanded 24 x 18 m footprint), procedural textures, lighting,
      collision, 3 stairs, porch, stairwell ceilings cut around the three stair openings.
- [x] Player controller, controls, torch, head-bob, creaks/traps, crouch, hiding camera.
- [x] Interactables, doors, containers, inventory, clues/notebook, keypad, alarm, planks, main door chain, yard door.
- [x] Random layout + solvability validation (400/400 random seeds OK in logic test).
- [x] Hiding spots (3 beds, 7 cupboards) + enemy seen-enter logic.
- [x] Enemy FSM, nav graph/A*, portals, pruning, vision, hearing, doors, stuck recovery, animation sync.
- [x] Modes (Tutorial follow / never catches / stops 2 m; Easy 5 days; Daylight 5 days with sun-lit rooms and no
      torch), day cycle, jumpscare, game over/win.
- [x] Music box device (10 m, 8 s dance + 2 s safety, 3 uses Easy and Daylight / unlimited Tutorial, no use consumed out of range, blind & cannot catch while dancing).
- [x] Audio synthesis.
- [x] HUD/menus/pause/settings/tutorial guidance.
- [x] Polish pass (cobwebs, broken furniture, flicker, fog, grain, batching for draw calls).
- [x] Automated logic tests (`npm run test:logic`, 35 checks).
- [x] Browser E2E tests + screenshots + fixes (`npm run test:e2e`, 94 checks incl. Daylight mode and
      respawn/pursuit).
- [x] Expansion for open space: old shell/rooms/doors/stairs/yard scaled x1.5 on x,z (rooms 1.5x floor area,
      footprint 24 x 18 m, yard 10.5 x 9 m; storey heights 3.2 / 3.0 m, player and furniture sizes kept);
      doors resized; furniture re-laid out room by room in `props.js` (wall-hugging props keep their wall
      offsets, central floor left open); `landing_master` door moved to z 2.2; stairwell ceiling planes split
      around the stair holes (no gaps / poke-through).
- [x] Respawn + pursuit pass: 5 open-floor respawn spots (foyer, master bedroom, foyer, dining room, guest
      room) facing their door, 0.42 m clearance; waking closes any open modal/overlay, drops the held item
      where you were caught and restarts him at a far patrol point (> 9 m); chase sight 8.5 m base / 12.5 m
      max with noticing time, 4 s memory, 7 m early give-up, 13 s stamina; a lost chase walks to the last
      place he saw you, searches, then patrols (never your live position).
- [x] Daylight mode: `MODES.day`, menu button, `house.setDaylight(on)` (sky/fog/sun/hemisphere/sky-fill/glass/bulb
      embers/exposure/body film-look class), torch forced off and `F` refused with a toast, badge `DAYLIGHT - DAY n / 5`,
      torch row `DAYLIGHT`; night look restored on quit or starting another mode.
- [x] README + final report.

## Notable fixes made during testing
- Nav graph: grid cells could not fit inside 0.9 m doorways → explicit portal nodes per interior door; stair
  chain endpoints moved outside stair footprints; `living_foyer` door moved clear of the staircase;
  `laundry_pantry` / `store_pantry` doors moved clear of furniture; small sealed pockets pruned.
- `under_main` stair blocker lowered below step height so the main staircase can be climbed.
- Foyer console drawer, dining sideboard and master dresser were rotated 180° (drawers faced the wall) — fixed.
- Camera was not synced inside the debug teleport/look helpers (tests saw a stale eye position) — fixed.
- Keypad hotspot is inert after the code is accepted so the alarm box beside it is reachable.
- Win screen was hidden behind the black fade overlay (fade(z) sits above the screens); `_win()` now fades back in
  from black after showing the screen (caught by reviewing `screenshots/e2e-win.png`).
- Extra runtime checks added (`tests/check-extra.mjs`): enemy opens closed doors while pathing, walk animation rate
  equals speed / baseWalkSpeed (patrol 1.01x at 1.15 m/s, chase 1.93x at 2.2 m/s), garden door unlocks with the
  Rusty Key and the player can walk into the yard.
- Enemy catch is ignored while he is dancing / in the 2 s safety window.
- Enemy materials: removed the MeshStandardMaterial conversion and tint; the FBX Phong material is rendered as supplied.
- Enemy still looked golden-brown and lacquered in game: the warm bulbs (0xffb26b etc., intensity 7-15) and the hot
  torch (34) blew up the authored Phong specular (specular #cccccc, shininess 25). Fixed with the second render pass
  (no material edits). First directional rig still read glossy/dark; switched to a diffuse-dominant hemisphere rig
  with only a 0.15-0.2 directional whisper, which removes the sheen entirely and shows the true matte rose/burgundy
  tracksuit and brown skin (verified in `screenshots/rig-*.png`, `screenshots/visual-enemy-*.png`, `screenshots/day-enemy-*.png`).
- Daylight first pass was too dim (hemi 2.15 / exposure 0.95x): raised to hemi 4.3, sun 2.9, sky fill 1.7, exposure
  x1.16, dimmer vignette/grain via `body.daylight`; all six sample rooms including basement and yard are readable.
- In Daylight, `toggleTorch` was refusing but the view-model torch was still drawn for the first frames because
  `startGame` set `torchOn=false` without hiding the torch light/view-model until the next update; now hidden
  immediately on start and every render. E2E also caught that `debugInfo().day` is the day counter, not a flag.
- Static geometry merged by material and rigid sub-assemblies merged inside animated groups to cut draw calls.
- Cobweb NaN positions fixed.
- Expansion QA: E2E, logic, check-extra, visual, visual-day, enemy-rig and visual-fix coordinates were moved
  to the expanded plan (test intent unchanged). check-extra now drives the `dining_kitchen` door
  (8.4, 0, 0.4 -> 3.3) and the garden door at (8.4, -9); logic checks assert the 24 x 18 m footprint,
  33 containers, 10 hiding spots, 20 patrol points, 5 clear respawns and 400/400 solvable layouts.
- Stairwell ceilings: ground/basement ceiling planes are now split around the upstairs/cellar stair holes and
  the upstairs ceiling is emitted per room, so looking up from any flight shows closed plaster (verified in
  `screenshots/fix-*-stairs-*.png`) with no sky gap or slab cutting through the stairs.
- Pursuit: a chase that lost the player could home on the live position; it now paths to `lastKnownPos`, and
  gives up by memory / early give-up range / stamina rules (E2E section 8: 9 m dark still player unnoticed,
  5.5 m plain-sight noticed in < 1.5 s and chased, lost chase dropped in <= 2 s, reaches the last-seen spot
  and never comes within 3.5 m of the live position).
- Respawn: a catch while the notebook was open could wake the player frozen behind the still-open modal;
  `_afterCaught` now closes modals/overlays, clears keys/stun/hiding, places the player on an open-floor
  respawn spot facing its door, drops the held item on the floor and resets the enemy far away (E2E: all 5
  spots clear and walkable in 4 directions, player walks straight away after a catch, notebook case too).
- `debugInfo()` carries no room name; QA scripts rely on positions and `debugRespawns()`.

## Update: main-menu hunter selector (the Man / character 2)
- [x] `public/assets/fbx/character2/` copies (walk_basic_pbr.fbx, human_000009_base.fbx, human_000018_base.fbx) and
  menu portraits `public/assets/ui/enemy-1.png` / `enemy-2.png`; supplied `character2/` source zips untouched and
  ignored by git. Unused `public/.../character2/walk_base.fbx` copy removed.
- [x] `CHARACTERS` / `DEFAULT_CHARACTER` / `CHAR_KEY` config; character 2 is lazy-loaded on first pick and cached;
  saved choice in `localStorage` boots with background load and `startGame` awaits any pending load; failed load
  falls back to the Boy with an error line + toast and allows retry; newer clicks cancel older pending picks.
- [x] `Enemy.setCharacter()` swaps model/mixer/actions on the same enemy without touching AI state; char 2 gets
  walk + retargeted dance + retargeted kick clips (`KickRetargeted`, 52 bones, 1.5 s, play once + clamp).
- [x] Walk speed measured from raw hips travel scaled by the rig scale: Boy 1.14 m/s (unchanged), Man 1.485 m/s
  (was falling back to 1.14 before the rig-scale fix).
- [x] Kick catch: spawns 2.4 m ahead along player forward (shortened by 0.2 m steps to min 1.05 m if blocked),
  full-speed clip to impact at 0.5 s, then slow-motion hold (0.07x) to 1.72 s; impact = `hit` red flash, 0.16 m
  camera knockback + 0.05 m up, roll ~0.1, fov −8, light spike, `kickHit` thud, `hurtFlash`. Scene-through
  `#fx-jumpscare.kick` overlay (vignette, red flash on hit) so the kick is actually visible; Boy's close-up
  catch and opaque flash unchanged (`info.kick=false`).
- [x] Menu selector UI: `#char-select` panel above the note (amber active card, spinner, status line, error line),
  responsive ≤900 px (panel on top, note hidden), fits 1280×720, 900×700, 1280×600 and 390×844 in headless QA.
- [x] `tests/character.mjs` (`npm run test:character`, 36 checks): default Boy, menu layout/responsive, Man lazy
  load, clip/meta checks, Man height/walk scaling + runtime look tune (and Boy's authored material/scale
  untouched), cached switching, Easy dance + kick timeline + respawn, reload persistence with Start
  waiting for the load, failure fallback + retry. `debugInfo` adds `character`, `characterLoaded`, `catchSeq`,
  `enemy.kicking`, `enemy.hasKick`; e2e stays at 94/94 with `hasKick:false` for the default Boy.

## Update: Man (character 2) look + height
- [x] User feedback: the Man "looks too black and shiny" and "too small, he is a man". Scoped to character 2
  only: display scale 1.15 (1.97 m, `meta.scale`), `enemy.modelScale`, walk playback rate `baseWalkSpeed × 1.15`
  (1.708) so the feet still match AI speed, contact blob scaled with him; kick spawn distance 2.4 → 2.76 m and
  look height 1.36 → 1.56 m so the tuned kick framing and boot impact stay the same.
- [x] Runtime material tune for the Man (`MAN_LOOK` in `src/assets.js`, applied after FBXLoader's async texture
  decode): base colour `#ffffff`, specular `#080808`, shininess 4 (no plastic shine), diffuse map lifted via
  gamma 0.74 × gain 1.04 into a canvas texture reused as emissiveMap at 0.11. FBX files untouched; Boy's
  authored material (`#cccccc`, shininess 25, no emissive) and 1.71 m scale remain byte-for-byte the same
  behaviour. Verified visually in torch, dark and daylight plus kick frames at 0.30/0.44/0.52/0.62 s.

## Update: mobile version + Potato graphics preset (PC version unchanged)
- [x] `src/quality.js`: `QUALITY` presets — `high` (original: MSAA, shadows, DPR ≤ 1.5, full lights, enemy pass,
  ACES, full-res textures) and `low` (original: no shadows, DPR ≤ 0.75, full lights, enemy pass) are unchanged;
  new `potato` (no MSAA, no shadows, DPR ceiling 0.7 × start scale 0.7 → min 0.34 with dynamic resolution
  toward ~31 fps, nearest 3 ceiling fixtures + 1.35× boost + furnace glow only within 12 m, enemy pass off —
  single forward pass, no screen-size render target, procedural textures painted at half size (256/128),
  linear tone mapping + 1.25× exposure, anisotropy 1, no film grain / backdrop blur). `detectDevice()` measures
  touch-primary vs desktop (UA / coarse+touch / small screen without fine pointer, RAM, cores);
  `tuneForDevice()` tightens caps for ≤ 2 GB / ≤ 3 GB RAM and ≤ 4 cores.
- [x] Auto-select: touch-first devices default to **Potato**, desktops stay **High** (even at 4 GB RAM);
  explicit saved `quality` always wins; Settings → Defaults resolves to Potato on touch-first devices, High on
  desktop; Settings buttons are Potato / Low / High with updated help text.
- [x] Touch controls (`src/touch.js`, built only on touch-first devices): dynamic left-thumb joystick (analog
  speed, run toggle), drag-anywhere look layer (2.4× mouse sensitivity via `Player.look(dx, dy, gain)`), button
  pad [II][BAG][♫] / [TORCH][CROUCH] / [RUN][USE] with pressed/on/dim/active states; pause/bag/torch/crouch/run
  toggles stay in sync; touch controls hide in menus, modals, pause, settings, catch/respawn and end screens.
  Touch-only **Drop** button in the notebook (`#nb-drop`, hidden on desktop) replaces `G`. On-screen keypad
  buttons fixed (`#kp-grid` id) and enlarged, all menus/notes scroll and respect safe-area insets. Pointer lock
  is never requested on touch devices; click-to-lock, Escape, keyboard and HUD are unchanged on desktop.
- [x] `src/house.js`: `setLightMode('focus')` keeps the nearest 3 fixture groups/lights visible around the
  player (`House.update(dt, elapsed, focusPos)`), restoring everything in `'full'` mode.
- [x] `src/textures.js`: `setTextureScale()` halves procedural canvas textures in Potato before the first build.
- [x] `src/game.js`: preset application (renderer DPR, tone mapping/exposure, shadow map, house light mode,
  enemy pass reparenting of the contact blob/torch light, material recompile on shadow/pass change, body classes
  `potato` / `q-low`), dynamic-resolution stepper, touch state sync (`_syncTouchHud` on every state/modal/overlay
  change), touch input in `_step`, potato render path renders the scene once with the enemy in the main scene.
  `debugInfo` adds `quality, passOn, touch, device, viewScale, pixelRatio`; `debugSetViewScale`.
- [x] `src/ui.js` + `index.html` + `src/style.css`: potato HUD chip (tap → Settings), touch hint copy, `.touch-only`
  How-to steps, compact touch HUD, portrait layout lifts hotbar/prompt/toasts above the controls, landscape media
  query, touch-safe scrolling, notebook Drop button (touch only), `touch-action`/tap-highlight/overscroll guards.
- [x] `tests/mobile.mjs` (`npm run test:mobile`, 60 checks, headless): 4 GB / 4-core Android phone 390×844 DPR 3
  (boot detection, auto Potato, renderer/tone map/AA/shadows/pass off, tiny buffer, half-res textures, focus
  lighting, How-to single column + sticky Back, layout in portrait + landscape, look drag via CDP touch,
  joystick movement + release, button pad toggles, notebook + Drop, keypad by tap, pause, chip → Settings
  (touch sliders/quality buttons fit the sheet), High/Low/Potato switching on a phone, dynamic resolution
  up/down/floor, saved manual choice, no pointer lock, zero errors) and 4 GB desktop
  (auto High, original render path, no touch UI, manual Potato renders cheap without touch controls, pointer
  lock path intact, back to High restores everything, Defaults = High, saved choice + corrupt fallback).
- [x] Regression: `test:logic` (all pass), `test:e2e` (94/94), `test:character` (36/36), `test:mobile` (60/60),
  `npm run build`; docs updated; published to GitHub Pages.

## Update: basement (cellar) stairs floor cut-out
- [x] Bug: walking down the cellar stairs went *through* the floor. Cause: the outdoor ground plane
  (`PlaneGeometry(96, 96)` at y = -0.03, inside the ground-floor slab) still covered the cellar stair opening
  that the ground-floor slabs cut out, so the dirt sheet sat across the stairs at floor level.
- [x] Fix in `src/house.js` `_buildFloorsAndCeilings()`: the terrain is now a `ShapeGeometry` of the same
  96 x 96 m extents with every ground-floor stair hole (`holesByLevel.ground` = cellar stairwell) cut out as a
  `Path`, enlarged by a 6 cm seam that tucks under the slab edge; UVs are recomputed to the old 0..1 mapping
  so the dirt tiling matches the removed `PlaneGeometry`. Same material, same y, same shadow flags. Shared
  geometry, so PC and mobile both get the fix; the mesh is batched with the other static surfaces as before
  in High, Low and Potato.
- [x] `tests/basement-stairs.mjs` (`npm run test:stairs`, 23 checks, headless): terrain mesh extent/UV/area
  (96x96 minus the cut-out hole, no triangles inside the stairwell), 27 straight-down rays over the stair
  hit wooden treads, rays up from inside the stairwell reach the ceiling, outside rays still hit the dirt;
  then real-input walks from the pantry down to the basement (y 0 -> -3, monotone, hugging the ramp) on a
  desktop PC with the W key (High) and on an emulated 4 GB Android phone with the on-screen thumb stick
  (Potato), plus screenshots from the top / middle / bottom of the stairs. `debugInfo` unchanged.
- [x] Regression: `test:logic`, `test:e2e` (94/94), `test:character` (36/36), `test:mobile` (60/60),
  `test:stairs` (23/23), `npm run build`; docs updated; published to GitHub Pages.

## Update: Android APK + touch Guide minimize (wrapper started by another model, finished and verified)
- [x] `android/` — thin Android WebView shell around the same Vite build (package `com.hollowhouse.game`,
  label "The Hollow House", version 1.0.0 / code 1, minSdk 26 = Android 8.0, compile/targetSdk 35, Gradle 8.9,
  AGP 8.7.3, Java 17). `MainActivity.java`: hardware-accelerated WebView loading the bundled offline game from
  APK assets through `WebViewAssetLoader` (`https://appassets.androidplatform.net/assets/www/index.html`), so
  localStorage (settings, chosen hunter) works as on the web; no INTERNET permission and no network access;
  fullscreen immersive edge-to-edge with display-cut-out padding, screen kept on; adaptive vector icon (house
  with amber roof + lit windows); R8 minify + resource shrink; WebView renderer-crash recreation. Back goes
  through `window.__hollowBack()` (close modal → close Settings/How-to → return from Settings to pause → resume
  pause, pause/resume while playing; returns false on the menu so the host app leaves). `onPause`/`onResume`
  call `window.__hollowAppPause()` / `__hollowAppResume()` (AudioContext suspended; frame clock reset so no
  time jump; WebView timers paused).
- [x] `src/game.js` `installHostHooks()` (called from `src/main.js` before `init`) installs the three hooks;
  `src/audio.js` `resume()` swallows a rejected `resume()` promise (WebView autoplay policies).
- [x] `android/app/build.gradle` task `syncWebAssets` copies `dist/` into `android/app/src/main/assets/www`
  before every build and excludes the four FBX variants the game never requests (`character_base`,
  `character_basic_shaded`, `walk_base`, `walk_basic_shaded`) — 12 files instead of 16, ~52 MB smaller APK.
  Every FBX the game loads is packaged (Boy walk/dance, Man walk/dance/kick). Verified by serving the packaged
  `assets/www` tree as `/www/` to headless Chrome (headless phone emulation, fresh install): boots in Potato
  with the host hooks present, starts Easy with the Boy, loads the Man and starts Easy with him (kick clip
  loaded), zero missing requests and zero console/page errors.
- [x] `android/build-apk.ps1` / `npm run apk`: `npm run build` → Gradle `assembleRelease` → copy to
  `dist-apk/TheHollowHouse-v<version>.apk` → `zipalign -c 4` + `apksigner verify` (deletes the output and
  fails if the APK is unsigned or misaligned). Release signing key `android/keystore/hollow-release.jks` stays
  local and gitignored (included in the backups zip; env overrides `HOLLOW_KEYSTORE`, `HOLLOW_STORE_PASS`,
  `HOLLOW_KEY_ALIAS`, `HOLLOW_KEY_PASS`). Key: RSA 2048, DN `CN=The Hollow House, OU=Game, O=Hollow House,
  C=US`, certificate SHA-256 `1bbcacff5322ca8b8111e414bd3f5f46fa8b984270ec215a0f35ce6b614b9439`. APK signed
  with APK Signature Scheme v2 and zipaligned.
- [x] Touch-only **Guide** minimize (the other model's in-progress feature, completed and tested): HUD
  **Guide** chip next to the Potato chip, plus Settings → Guide Boxes (Full / Minimized), default Full, saved
  as `settings.guide` in `localStorage`. Minimized leaves the objectives panel showing only the current step
  and hides the tutorial and hint boxes (`#hud.guide-min`, CSS scoped to `body.touch-on`), leaving the
  top-left of a phone screen clear; desktop is untouched. `tests/mobile.mjs` grew from 60 to 67 checks.
- [x] `tests/android-hooks.mjs` (`npm run test:android`, 14 checks, headless 390×844 phone): hooks installed,
  clean Potato boot on a fresh install, Back on the menu returns false, Back closes How-to and Settings, Easy
  starts, Back pauses and resumes, Back closes the notebook first, Back in Settings (from pause) returns to
  the pause screen, second Back resumes, app pause suspends the AudioContext, app resume wakes audio and
  resets the frame clock, no runtime errors.
- [x] Verified: `test:logic` pass, `test:android` 14/14, `test:mobile` 67/67, `test:e2e` 94/94,
  `test:character` 36/36, `test:stairs` 23/23; `npm run apk` → `dist-apk/TheHollowHouse-v1.0.0.apk`
  (95,056,191 bytes / 90.65 MB, SHA-256 `ED60997A9F91F5D6E47D5D72DA414C4C5CBDC90A4009AEC83FA826857B32071A`),
  `apksigner` v2 + `zipalign` OK, `aapt2` badging `com.hollowhouse.game` 1.0.0 (1), minSdk 26, targetSdk 35,
  no requested permissions; bundled `www` matches `dist/` minus the four unused FBX files. Published as GitHub
  Release `v1.0.0` with the APK attached.

## Session log
- Phase 0 completed; START received. User notes: no run clip, only walk; dance mesh differs from walk character.
- Implemented all modules, wrote tests, ran headless smoke + probe, then full E2E.
- User feedback: "keep the enemy character as it is (just like I gave you) without any change" — reverted the
  FBX material upgrade so the enemy renders with the authored material/textures.
- User feedback: enemy "looks totally golden brown and shiny. just keep it as it is." -> true-tone second render
  pass (neutral rig, depth masking, contact blob); only lights and draw order changed, materials untouched.
- User feedback: "so do it + add a day mode in which no torch is needed." -> implemented Daylight mode.
- User feedback: "in your day mode screenshots, the character still looks dark and shiny" -> rig reworked to a
  diffuse-dominant hemisphere rig (no specular sheen, brighter skin, matte tracksuit) in all three looks.
- User feedback: "the houose is too congested and small . expand it so it has more open space" -> expanded
  shell/rooms/doors/stairs/yard x1.5 (24 x 18 m footprint) with furniture re-laid out room by room, resized
  doors, trimmed stairwell ceilings, open-floor respawn spots and the pursuit rework. User answered "go ahead"
  to the remaining QA/doc/backup plan.
- Asked to upload the game to GitHub so someone else can play: published public repo
  https://github.com/b78135088-coder/the-hollow-house with `.github/workflows/deploy.yml` (Actions build +
  GitHub Pages) -> live at https://b78135088-coder.github.io/the-hollow-house/. FBX asset URLs in
  `src/assets.js` / `src/preview.js` are now built from `import.meta.env.BASE_URL` (relative to the page) so
  the game also runs under the `/<repo>/` project sub-path; added `.gitignore` (keeps `node_modules`, `dist`,
  `screenshots`, `backups` and the original root asset packages out of git). Verified the built game boots
  into Easy mode with zero console/request errors both from a simulated `/the-hollow-house/` sub-path and
  from the live Pages URL (headless Chrome). Local dev server stopped after publishing.
- Final state: `npm run build` OK (`dist/index.html` has `btn-day`), `npm run test:logic` 35/35 pass,
  `npm run test:e2e` 94/94 pass, `tests/check-extra.mjs` 3/3 pass, `tests/visual-fix.mjs`,
  `tests/enemy-rig.mjs`, `tests/visual.mjs`, `tests/visual-day.mjs` all exit 0 with `__errors` empty;
  temp generators/probe files removed; backup zip refreshed in `backups/`; live on GitHub Pages.
- Update (other model paused): add main-menu character selection between the original Boy and the supplied
  `character2` Man (walk / dance / kick, kick kills on catch), keep everything else as updated, publish to
  GitHub. Completed character selector + lazy load + persistence + kick catch sequence; fixed walk-speed
  measurement for the Man's larger hips track; made the kick overlay see-through so the authored kick is
  visible; headless QA + full regression green; build, docs, backup and Pages deploy refreshed.
- Update (other model paused mid-way): Android APK project. Located the half-finished `android/` wrapper and
  the WebView host hooks / touch Guide feature left uncommitted; finished them (test:android passes, Guide
  minimize tested), added `zipalign` + `apksigner` verification to `build-apk.ps1`, gitignored the release
  keystore, ran all six suites (logic, android 14/14, mobile 67/67, e2e 94/94, character 36/36, stairs 23/23),
  rebuilt and verified the signed APK through `npm run apk`, published GitHub Release `v1.0.0` with
  `TheHollowHouse-v1.0.0.apk`, refreshed README/PROGRESS and the backup zip.
- Update v1.0.1 (user feedback: "both characters get stuck on stairs, fix it for pc and apk. also the mobile
  version start vertical, it has to be horizontal only"; "also the 2nd character still looks small. he is a
  90kg man"):
  - Stairs: root cause was `NavGraph.nearestNode()` skipping stair-chain nodes, so any repath mid-flight (CHASE
    repaths every 0.3 s) snapped the hunter to a floor node on the far side of the rail and sent him into it;
    `_repath` also mislabelled mid-stair goals. Added `_stairAt()` and stair-chain snapping in `nearestNode`
    (src/nav.js, shared by PC web, mobile web and the APK). Found and fixed a second jam at the top landing of
    the cellar stairs: string-pull smoothing passed ~0.30 m from the rail end (capsule 0.31 m + corner
    cutting); `_smooth` now checks at 0.1 m steps with 0.48 m clearance (`SMOOTH_R`).
  - Man: `scale: 1.28` (2.19 m), `bulkX: 1.20`, `bulkZ: 1.12` on the walk model (character 2 only, Boy stays
    0.01/1.0); walk-speed measurement now uses world axis lengths of the hips parent so the girth doesn't
    distort baseWalkSpeed, rescaled by height (WALK2 1.485 × 1.12 × 1.28 ≈ 2.13 m/s); catch distance 3.07 m,
    look height 1.74 m; capsule unchanged (1.78 m) so doors/stairs still work. FBX files untouched.
  - Android: `android:screenOrientation="sensorLandscape"` (landscape only, both directions, never portrait),
    version 1.0.1 / versionCode 2.
  - Tests: new `tests/enemy-stairs.mjs` (`npm run test:hunter-stairs`, 36 checks: Boy + Man, grand/back/cellar,
    up/down: mid-stair repath direction, single path, chase repath every 0.3 s with zero stuck, real CHASE
    catching a player mid-flight); `tests/character.mjs` updated for the 90 kg Man; `tests/android-hooks.mjs`
    +2 static manifest/version checks (16 checks).
  - Results: `test:logic` 35/35, `test:hunter-stairs` 36/36, `test:character` 36/36, `test:android` 16/16,
    `test:stairs` 23/23, `test:e2e` 94/94, `test:mobile` 67/67, `tests/check-extra.mjs` 3/3, packaged APK
    `assets/www` booted headlessly into Easy with zero errors/missing requests.
  - `npm run apk` -> `dist-apk/TheHollowHouse-v1.0.1.apk` (95,056,367 bytes, SHA-256
    `1977CC321B4EEFF43D7865CDCA51CEB8C621CD5E80846EAF770EBB67FB8E4935`): `apksigner` v2 OK with the same
    release key (cert SHA-256 `1bbcacff...`), `zipalign` OK, `aapt2` badging `com.hollowhouse.game` 1.0.1 (2),
    screenOrientation = 6 (sensorLandscape), zero permissions (offline); bundled `assets/www` matches the fresh
    Vite build (`index-DCrpeH7H.js`, `index-DDjur1Is.css`). One build attempt failed on a locked stale Gradle
    incremental dir; stopped the daemon, removed `packageRelease` intermediates, rebuilt clean.
  - Commit `cc98f07` pushed to `main` (Pages deploy run success, live site serves the new bundle); GitHub
    Release `v1.0.1` published with `TheHollowHouse-v1.0.1.apk` (download URL verified, HTTP 200). Still
    static/headless verification only: no physical Android device or emulator was available, so the landscape
    lock on a real handset is enforced by the manifest but not observed on-device.

## Still unverified / not done
- Real-GPU frame rate (only SwiftShader software rendering measured).
- Human listening test of procedural audio; physical mouse pointer-lock feel.
- The Man's kick was verified through deterministic headless frames (`screenshots/_qa-kick2-*.png`) and timing
  assertions, not played by hand on a real GPU.
- The Android APK has not been installed or launched on a physical Android device or emulator (none available
  on this machine): it is verified statically (`apksigner` v2, `zipalign`, `aapt2` badging, APK asset list)
  and through headless Chrome tests of the host hooks and of the packaged `assets/www` bundle.
- Android build signing was only exercised on this PC: `android/keystore/hollow-release.jks` is local
  (gitignored), so a fresh clone builds an unsigned release APK unless that keystore is restored or the
  `HOLLOW_KEYSTORE` / `HOLLOW_STORE_PASS` / `HOLLOW_KEY_ALIAS` / `HOLLOW_KEY_PASS` variables are set.
