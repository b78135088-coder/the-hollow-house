# THE HOLLOW HOUSE

A first-person Three.js horror escape game for desktop browsers — with a **mobile-friendly version** (touch controls + a **Potato** graphics preset for 4 GB RAM phones) and a **signed offline Android APK** (see *Android APK* below). You wake in the foyer of a rotting house.
Pick who hunts you on the main menu: the Boy in a burgundy tracksuit, or the Man who walks in and kicks.
Either one roams the three floors and the yard. Find the padlock key, enter the keypad code, pry off three
planks, cut the alarm and unlock the front door with the master key — before your fifth night runs out.

Everything in the house (geometry, textures, sounds, names, puzzle layout) is original and generated in
code. The only external assets are the supplied FBX character files, which are used **unmodified**.

**Play online:** <https://b78135088-coder.github.io/the-hollow-house/> — desktop browser with WebGL2
(Chrome, Edge or Firefox), or a phone/tablet browser (Chrome / Safari). On a phone or tablet the game switches
to touch controls and selects the **Potato** preset automatically; on a desktop nothing changes (High by
default, Low and Potato available in Settings). The first load streams about 110 MB of character FBX files,
so give the loading screen a moment. The second hunter (the Man) is only downloaded the first time you pick
him (~46 MB) and is cached for the rest of the session.

---

## Run it

Requires Node.js 18+ and a desktop browser with WebGL2 (Chrome / Edge / Firefox).

Easiest way on Windows: double-click **`PLAY.bat`** in the project folder. It serves the built game from
`dist/` at http://127.0.0.1:4173 and opens your browser automatically (no `npm install` needed; just Node.js).
If `dist/` is missing (for example in a fresh GitHub clone, where build output is not committed), run
`npm install` and `npm run build` once first.

From a terminal:

```bash
npm install          # only needed once
npm run dev          # -> http://127.0.0.1:5173
node play.mjs        # serve the built game in dist/ -> http://127.0.0.1:4173
```

Production build:

```bash
npm run build        # outputs dist/
npm run preview      # -> http://127.0.0.1:4173
```

Pushing to `main` on GitHub automatically rebuilds `dist/` and deploys the game to GitHub Pages through
`.github/workflows/deploy.yml` (asset URLs are relative, so the build works under the `/<repo>/` sub-path).

## Android APK

A signed Android app (Android 8.0+ / API 26+) is attached to the
[GitHub Releases page](https://github.com/b78135088-coder/the-hollow-house/releases): download
`TheHollowHouse-v1.0.1.apk` on your phone and open it (allow "install unknown apps" for the browser or file
manager when Android asks). It is the same game as the website, bundled **offline** inside the APK — there is
no INTERNET permission, no ads and no network requests. The app is **locked to landscape** (`sensorLandscape`:
it launches horizontal and rotates only between the two landscape directions, never portrait). Touch
controls and Potato are on by default, the screen stays awake, the game is fullscreen edge-to-edge (camera
cut-outs are padded around), the hardware / gesture **Back** button closes panels first, then pauses, then
resumes, and only leaves the app when there is nothing left to close, and audio suspends while the app is in
the background. v1.0.1 also ships the hunter stair-navigation fix and the bigger 90 kg Man.

To build it yourself (Windows, JDK 17 + Android SDK platform 35 / build-tools 35.0.0 + Node.js):

```powershell
npm run apk     # = powershell -ExecutionPolicy Bypass -File android/build-apk.ps1
```

The script runs `npm run build`, copies `dist/` into the APK assets (the four FBX variants the game never
loads are left out, saving ~52 MB), runs Gradle `assembleRelease` (R8 minify + resource shrink), signs the APK,
copies it to `dist-apk/TheHollowHouse-v<version>.apk` and verifies it with `zipalign` + `apksigner`. The release
signing key lives in `android/keystore/hollow-release.jks` (gitignored — a signing key is never committed to a
public repo; it is included in the local `backups/` zip) and can be overridden with `HOLLOW_KEYSTORE`,
`HOLLOW_STORE_PASS`, `HOLLOW_KEY_ALIAS`, `HOLLOW_KEY_PASS`. Keep that keystore: every update must be signed with
the same key to install over the previous APK.

Click **Tutorial**, **Easy** or **Daylight** on the main menu, click the house to capture the mouse, and play.
Under **Choose your hunter** pick **The Boy** or **The Man** before starting (see *The two hunters* below).
Press `Esc` to pause. When you first start, a black loading screen appears for ~20-40 s while the
house is generated and the character FBX is parsed and its dance clip retargeted.

## Controls

| Input | Action |
| --- | --- |
| `W A S D` / arrows | Move |
| Mouse | Look |
| `Shift` | Run (faster, but louder — he hears running) |
| `C` | Crouch (slower, quieter; changes what you can see under beds) |
| `E` | Use / search / open / pick up / hide |
| `G` | Drop the item in hand (makes noise that attracts him) |
| `F` | Torch on/off — on is easier to see, but makes you easier to spot (Daylight mode: stays off) |
| `Q` | Wind the music box (see below) |
| `Tab` | Notebook (code fragments, notes, objectives) |
| `Esc` | Pause / close |

### Touch controls (phones and tablets)

Touch controls exist only on touch-first devices (phones/tablets); on a computer — even with Potato selected —
the mouse + keyboard + pointer-lock controls above are used unchanged.

| Touch input | Action |
| --- | --- |
| Left thumb (anywhere in the lower-left stick zone) | Move — the stick appears where your thumb lands; push further to walk faster |
| Drag anywhere else on the screen | Look around (2.4× the mouse sensitivity) |
| **USE** | Use / search / open / pick up / hide (same as `E`) |
| **RUN** | Toggle run on/off (louder — he hears running) |
| **CROUCH** | Toggle crouch |
| **TORCH** | Torch on/off |
| **♫** | Wind the music box (shows dim when empty, purple while he dances) |
| **BAG** | Notebook; while holding an item a **Drop** button appears in it (same as `G`) |
| **II** | Pause (Resume, Settings, Restart, Quit) |
| **Guide** chip (top-left, next to the Potato chip) | Minimize the guide boxes: the objectives panel shrinks to the current step and the tutorial/hint boxes hide, leaving the view clear. Same option in Settings → **Guide Boxes** (Full / Minimized), remembered on the device. Desktop is unchanged |
| Keypad / menus | All buttons, keypad keys and sliders work by tap |

## Graphics presets (High / Low / Potato)

Settings → Graphics (also opened by tapping the **POTATO GRAPHICS** chip in the top-left HUD):

| Preset | What it is | Anti-alias | Shadows | Pixel ratio | Lights | Enemy pass | Extras |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **High** | the original desktop look | MSAA | yes | up to 1.5 | all fixtures (12 bulbs + torch + furnace + moon/hemi) | yes (true-tone rig) | full-res procedural textures, ACES tone mapping, film grain, blur panels |
| **Low** | the original desktop "Low" | no | no | up to 0.75 | all | yes | full-res textures, ACES |
| **Potato** | for 4 GB RAM phones and weak devices | no | no | starts 0.7, **dynamic** down to 0.34 (retunes toward ~31 fps) | **nearest 3 ceiling fixtures** around you (the rest are switched off; 1.35× boost; furnace glow only within 12 m of the boiler room) | **no** — enemy drawn in the main scene with a single forward pass, no depth/render targets | procedural textures painted at half size, linear tone mapping + a small exposure lift, no film grain, no backdrop blur, HUD chrome thinned on touch |

- **Automatic choice:** a phone/tablet gets **Potato** on first visit; a desktop gets **High** (even with 4 GB
  RAM). Pressing **Defaults** in Settings resolves to Potato on touch-first devices and High on desktop.
- **Manual choice:** pick any preset in Settings on any device. An explicit saved choice (`localStorage`) is
  always respected on the next visit; clearing site data returns to the automatic choice.
- **Device tuning:** on top of the Potato base (start scale 0.7, floor 0.34, ~31 fps target), devices reporting
  ≤ 2 GB RAM run a 0.66 ceiling / 0.3 floor / ~26 fps target, ≤ 3 GB run 0.8 ceiling / 0.32 floor / ~28 fps, and
  ≤ 4 CPU cores lower the pixel-ratio ceiling to 0.85 (a 4 GB / 4-core phone therefore starts around 0.6× DPR).
- **PC version:** on a desktop at High or Low, the render path, lighting, post effects, mouse capture and HUD
  are exactly as before. Potato on a desktop still uses the mouse and keyboard — it only changes rendering.
- **Touch controls** are tied to the device (touch-first), not to the preset: a phone on High or Low still gets
  the touch pad, and a desktop on Potato never does.

## Modes

- **Tutorial** — guided steps in the top-left panel. He roams and follows you around, but he never
  catches you and stops about 2 m away. The music box has unlimited uses.
- **Easy** — 5 nights. Each time he catches you there is a short, non-gory jumpscare and you wake up
  at the next night. On the 5th catch the game ends. The music box has 3 uses per game.
- **Daylight** — the same five-day hunt as Easy (same speeds, 3 music-box uses, he can catch you), but the
  house is lit by a grey morning sky: pale blue windows, sun from the front of the house, a cool sky fill,
  bulbs turned down to embers. Every room — including the basement — is readable with **no torch**, and the
  torch stays off for the whole run (`F` only reminds you it is not needed). HUD reads `DAYLIGHT — DAY n / 5`
  and the torch row reads `DAYLIGHT`. Going back to the menu or starting another mode restores the night look.

## The music box (device)

The music box sits in its own permanent slot next to your hand. Press `Q`:

- within **10 m** of him he stops everything and **dances for 8 seconds** (blind — cannot see or catch you),
  then a **2 second safety window** follows before he resumes;
- out of range nothing is consumed;
- Easy and Daylight: 3 uses per game. Tutorial: unlimited.

## How to escape

The front door has five layers, in order:

1. **Padlock** — use the *Padlock Key* on the front door.
2. **Keypad** — the 4-digit code is split over 3 *Code Fragments* in random containers. Read them (they are
   saved in the notebook, `Tab`) and enter the code on the keypad beside the door.
3. **Planks** — pry off 3 boards with the *Hammer*.
4. **Alarm** — snip the wire on the alarm box with the *Cutting Pliers* (only possible after the planks are off).
5. **Master Key** — unlock the door, open it, and step out onto the porch.

Every new game shuffles the 5 key items, the 3 code fragments and 5 lore notes across the 33 searchable
containers (drawers, cupboards, crates, shelves, trunks, the fridge...). Each shuffle is checked for
solvability (progression-gated room reachability + spread of items across rooms) before it is used.
You can carry only one item in hand. The **Rusty Key** opens the garden door in the kitchen to the small yard.

## The house and the enemy

- **Floor plan:** the house is an expanded **24 × 18 m** footprint: every room is 1.5× the floor area of the
  first cramped plan (storey heights stay 3.2 m on the ground floor, 3.0 m upstairs, 3.0 m in the basement),
  and the garden yard is 10.5 × 9 m. Furniture keeps its normal size and is hugged to walls or grouped, so
  the middle of every room is open floor and doorways are sized to the larger rooms. Stairwell ceiling
  openings are trimmed around the three flights (main, back, cellar) so the stairs open up cleanly.
- **Ground floor:** foyer, living room, dining room, kitchen, pantry, laundry, store room, garden, yard.
- **Upstairs:** landing, master bedroom, child's room, guest room, back landing, study, bathroom.
- **Basement:** basement hall, boiler room, workshop, drying room, cold room, root cellar.
- Three staircases (grand, back, cellar). 10 hiding spots (under 3 beds, in 7 wardrobes/cupboards — he
  checks any hiding place he saw you enter). 6 bear traps, creaky boards and noisy drops alert him.
- **Enemy AI states:** PATROL, LISTEN, INVESTIGATE, CHASE, SEARCH, RETURN (plus FOLLOW in Tutorial, DANCE
  for the music box). Vision cone + line of sight, hearing by loudness and distance, multi-floor A* on a
  0.5 m nav graph (one connected component), opens doors himself, stuck recovery, walk speed matched to
  movement speed, walk animation speeds up when chasing. There is no run clip in the supplied asset, so
  chase uses the walk clip played faster.
- **How the hunt works:** his sight reaches 8.5 m in the dark (up to 12.5 m if you carry the torch or run),
  and seeing you is not the same as spotting you — he has to notice you first, fast up close and in your
  torch light, slow at the far edge of his range. He chases at 2.2 m/s (you walk 2.55 m/s and run 4.05 m/s).
  If he loses sight of you he keeps hunting for up to 4 s (or drops it within about a second once you are
  7 m or more away), and after 13 s of sprinting he has to slow to a fast walk. When he gives up he walks to
  the **last place he saw you**, looks around there, then goes back to his patrol — he never paths to your
  live position through walls.
- **If he catches you:** after the jumpscare you wake up on the next day at one of five open-floor respawn
  spots — foyer, master bedroom, foyer, dining room, guest room — facing that spot's door, with room to walk
  in every direction and any open notebook or keypad closed. Whatever was in your hand is dropped where you
  were caught, and he restarts from a far patrol point (over 9 m away). In Easy / Daylight the fifth catch
  ends the run; in Tutorial he never catches you.
- **The two hunters (main menu selector):** both use the same enemy AI, senses, speeds and modes — only the
  character on screen and the catch animation differ.
  - **The Boy** (default) — the original fbx: walk clip + retargeted dance clip, and his old close-up catch
    (the camera snaps to his face behind the original red-black jumpscare flash).
  - **The Man** — `character2`: his own walk (`walk_basic_pbr.fbx`), dance (`human_000009_base.fbx`) and
    kick (`human_000018_base.fbx`) clips, all from the supplied files unmodified. He is drawn as a big, heavy
    90 kg man: the supplied 1.71 m slim rig is shown at 1.28× height (2.19 m tall) plus 1.20× width and 1.12×
    depth on the walk model, with his walk playback and catch distance scaled by the height factor so his
    feet stay in sync and the kick still lands on the camera; his navigation capsule is unchanged so he moves
    through doors and up stairs like any hunter. When he catches you he
    steps in and kicks: the catch sequence spawns him 2.4 m × 1.28 = 3.07 m ahead of you (shortened in 0.2 m
    steps, min 1.05 m, if a wall is behind him), plays the authored 1.5 s kick clip at full speed, and the boot
    lands at 0.5 s — red hit flash, 0.16 m camera knockback with a small upward pop and roll, fov punch of −8,
    light spike and a low kick thud. The rest of the clip holds in slow motion until 1.72 s, then the normal
    respawn takes over. The overlay stays see-through during his kick so the kick is visible, with a soft
    vignette and the red flash on impact.
  - **The Man's look (runtime only, character 2 only):** the authored material (white specular `#cccccc`,
    shininess 25) and very dark texture made him read as a shiny black figure. At load his material is made
    matte (base colour white, specular `#080808`, shininess 4) and his diffuse map is lifted at runtime
    (gamma 0.74, gain 1.04) into a new canvas texture that also serves as a soft emissive map (0.11), so his
    real colours read normally in torch, dark and daylight. The FBX files are untouched and the Boy's
    materials, scale and lighting stay exactly as authored.
  - The choice is saved (`localStorage`) so the game remembers it next time. The Man is loaded lazily the
    first time you pick him; his card shows a loading spinner and Start waits for him if needed. If he
    cannot be loaded the game keeps the Boy with an error line and a toast, and the card can be clicked to
    retry. The hunter can only be changed from the main menu.
  - Both characters' FBX files are copied **unmodified** from the supplied packages; the Boy's authored
    materials are never tinted, re-graded, swapped or edited, and both share the same true-tone lighting rig
    (the Man's runtime look lift described above is applied to character 2's material in code only).
- The Boy is the supplied character exactly as authored. His FBX materials (`MeshPhongMaterial`, `model`,
  colour `#cccccc`, diffuse + normal map, shininess 25, specular `#cccccc`) are **not tinted, re-graded,
  swapped or touched**; only shadow/culling flags are set. Readability comes from scene lighting only. (The
  Man keeps the same authored lighting rig and untouched FBX files, with a runtime-only matte/bright lift on
  his own material described above.)
- **How he is lit (true-tone pass):** the house is rendered first, lit by its warm bulbs, moon and your torch.
  He is then drawn in a second pass by the same renderer and camera, but in a separate scene with his own
  neutral rig. The rig is deliberately **diffuse-dominant**: a soft sky-above / floor-below hemisphere light
  (which produces no specular highlight at all) plus only a whisper of warm-white directional key, so the
  authored `MeshPhongMaterial` (specular `#cccccc`, shininess 25) shows its real diffuse texture — medium/dark
  brown skin and a matte rose tracksuit — instead of the golden cast and wet glare the orange bulbs and the
  torch used to pull out of it. A depth-only pass of the house masks him behind walls and furniture; a soft
  contact-shadow blob grounds him because the house shadow maps do not include him. The jumpscare flash lives
  in his pass too. The rig has three looks (torch on, dark, daylight). None of this modifies the model, its
  materials, maps, colours, shininess or textures.

## FBX assets (unmodified originals in `public/assets/fbx/`)

| Original file | Role |
| --- | --- |
| `12e08a14-...dafbcb.zip` -> `character/character_base.fbx` (also `_basic_pbr`, `_basic_shaded`) | Static character (not used at runtime) |
| `12e08a14-...dafbcb (3).zip` -> `walk/walk_basic_pbr.fbx` (also `_base`, `_basic_shaded`) | **Rig + mesh + textures used for the enemy.** Walk clip `Armature|human_000089` (1.033 s, 52 bones). Its top-level hip forward motion is stripped at load so the game moves him. |
| `base.fbx` -> `dance/dance_base.fbx` | **Dance clip only** (`Armature|human_000010`, 15.2 s). It has a taller, untextured, differently shaped mesh, so the clip is retargeted at load onto the walk rig (world-space rest-pose deltas) and the dance mesh is discarded. |
| `character2/...zip` -> `character2/walk_basic_pbr.fbx` | **Character 2 (the Man)** — rig + mesh + textures, walk clip `Armature|human_000089` (1.033 s). Its hips track travels 1.534 m per cycle, measured at load as 1.485 m/s for walk playback, rescaled by his 1.28× height (and 1.20× width / 1.12× depth girth) to 2.13 m/s against the same AI movement speeds, drawn 2.19 m tall. Material is tuned in code at load (white base, matte specular, lifted diffuse/emissive map). |
| `character2/...zip` -> `character2/human_000009_base.fbx` | Character 2's **dance clip only** (`Armature|human_000009`), retargeted at load onto his walk rig (`DanceRetargeted`). |
| `character2/...zip` -> `character2/human_000018_base.fbx` | Character 2's **catch kick clip only** (`Armature|human_000018`, 1.5 s), retargeted at load onto his walk rig (`KickRetargeted`, 52 bones) and played once at catch time. |

There is **no run clip** in any package. `preview.html` (`npm run dev` then `/preview.html`) shows the three
models from the original packages side by side for comparison; original zips, `base.fbx` and the supplied
`character2/` folder in the project root were never modified. The menu portraits `public/assets/ui/enemy-1.png`
and `enemy-2.png` are static renders of the two hunters for the selector cards.

## Project layout

```
index.html            UI markup (loading, menu, HUD, pause, settings, modals, end screens)
src/config.js         modes, player/device constants, items, steps
src/layout.js         hand-authored floor plan + generateLayout(seed) random item placement & validation
src/house.js          procedural house builder, doors, containers, hiding, traps, bulbs, batching
src/props.js          furniture/props builders
src/textures.js       procedural canvas textures (wallpaper, wood, tiles...), half-size painting for Potato
src/quality.js        High / Low / Potato presets, device detection, dynamic-resolution tuning
src/touch.js          touch controls: thumb stick, drag-look layer, button pad
src/physics.js        floorAt, capsule movement, colliders, stairs
src/nav.js            nav grid builder, A*, LOS, portals, disconnected-pocket pruning
src/player.js         first-person controller, camera, torch, hiding camera
src/enemy.js          enemy FSM, senses, path following, animation playback, dance
src/assets.js         FBX loading, root-motion strip, dance/kick retarget, authored-material preservation, both hunters
src/audio.js          WebAudio procedural SFX / ambience / positional sound
src/ui.js             DOM UI controller (menu, hunter selector, HUD, overlays)
src/game.js           orchestration: day cycle, hunter choice, interactions, puzzles, settings, debug API
src/main.js           entry point, error reporting (window.__errors, window.__bootError)
public/assets/fbx/    unmodified FBX copies: walk/dance/character/ (the Boy) and character2/ (the Man)
public/assets/ui/     enemy-1.png / enemy-2.png menu portraits for the hunter selector
android/              Android shell: MainActivity.java (WebView + offline asset loader + Back/background hooks),
                      Manifest (no permissions), adaptive icon, build-apk.ps1, gradle project; keystore/ is local
tests/                logic, character, mobile, android-hooks, probe, smoke, e2e and visual QA scripts
screenshots/          QA screenshots and reports (local, not committed)
.github/workflows/    deploy.yml — builds and publishes to GitHub Pages on push to main
PLAN.md, PROGRESS.md  working plan and progress log
```

## Tests

With the dev server running on `http://127.0.0.1:5173`:

```bash
npm run test:logic    # Node-only: layout solvability (400 seeds), nav connectivity, config invariants (35 checks)
npm run test:e2e      # headless Chrome playthrough, incl. Daylight, respawn & pursuit -> screenshots/e2e-report.json (94 checks)
npm run test:character # character selector, lazy load, persistence, failure fallback, Man look/size (90 kg: 1.28x height + girth), the Man's dance + kick catch (36 checks)
npm run test:mobile   # headless 4 GB Android phone (390x844 touch) + 4 GB desktop: auto Potato, touch stick/look/buttons, Guide minimize chip + setting, dynamic resolution, desktop unchanged (67 checks)
npm run test:android  # Android shell config (landscape lock, version) + WebView host hooks in a headless phone viewport: Back closes panels/pauses/resumes, app pause suspends audio, app resume wakes audio + resets the frame clock (16 checks)
npm run test:stairs   # basement-stair floor cut-out: terrain hole + raycasts + walking down the cellar stairs on PC (W) and phone (thumb stick) (23 checks)
npm run test:hunter-stairs # both hunters (Boy + Man) chasing up/down all three staircases with 0.3 s repathing: no rail jams/stuck (36 checks)
npm run apk           # build + sign + verify the Android APK -> dist-apk/TheHollowHouse-v<version>.apk (see Android APK)
node tests/check-extra.mjs # enemy opens doors, walk anim rate follows speed, garden door + yard
node tests/visual.mjs # enemy/room screenshots (night) -> screenshots/visual-*.png
node tests/visual-day.mjs # Daylight mode screenshots -> screenshots/day-*.png
node tests/visual-fix.mjs # stairwell ceilings, stair flights and respawn-spot views -> screenshots/fix-*.png
node tests/enemy-rig.mjs  # enemy lighting rig (torch / dark / Daylight) close-ups -> screenshots/rig-*.png
node tests/probe.mjs  # assets, clips, batching, render stats (JSON)
```

The E2E suite runs in software WebGL (SwiftShader) which is far below real time; it drives gameplay with
`window.__game.debugAdvance(seconds)` where needed and waits on conditions rather than wall-clock delays.
Launch flags and Chrome path are at the top of each test (`C:/Program Files/Google/Chrome/Application/chrome.exe`).

## Known limitations

- Frame rate was only measured under software rendering (SwiftShader), not on a real GPU, so the 60 FPS
  target on an 8 GB PC is unverified; the mobile Potato preset is tuned for 4 GB RAM phones but has not been
  profiled on a physical handset (only in a headless 390×844 touch emulation with 4 GB / 4-core overrides).
- Pointer lock is replaced by touch controls on phones; address-bar height changes are handled by `resize` /
  `orientationchange` / `visualViewport` listeners and controls respect `safe-area-inset` padding, verified in
  emulation only (not on a physical phone).
- On the very first mobile load the ~110 MB character FBX files still have to be downloaded and parsed, which
  on a slow phone connection and low-end CPU can take a while; the loading screen stays up until it is ready.
- The Android APK was verified statically (`apksigner` v2 signature, `zipalign`, `aapt2` badging incl.
  `android:screenOrientation="sensorLandscape"`, bundled `assets/www` = Vite build minus the four unused FBX
  variants) and its WebView hooks (`window.__hollowBack`, `__hollowAppPause`, `__hollowAppResume`) were tested
  headlessly in Chrome at a phone viewport; no Android device or emulator was available, so it has not been
  installed/launched on a real handset yet (the landscape lock itself is enforced by Android from the manifest).

## Fixed: hunters getting stuck on the stairs (v1.0.1)

Both hunters (the Boy and the Man share the same AI and capsule) could jam against a stair railing. Two
causes, both fixed in shared code so PC web, mobile web and the APK get the fix:
- **Repathing mid-stair snapped to the wrong floor.** `NavGraph.nearestNode()` skipped stair-chain nodes, so
  any repath while a hunter was part-way up or down a flight snapped him to a floor node at the bottom/top of
  the stairs — on the far side of the rail — and sent him straight into it. CHASE repaths every 0.3 s, so he
  oscillated/jammed at the stair foot. `nearestNode()` now detects when the hunter is standing on a staircase
  (`_stairAt`) and snaps to the nearest node of that stair's own chain instead.
- **Smoothed paths grazed rail ends.** String-pull smoothing used a 0.3 m clearance with 0.2 m sampling, so a
  diagonal could pass just ~0.3 m from a rail end while the hunter's capsule is 0.31 m (and he cuts corners by
  up to ~0.3 m at each waypoint). This jammed him at the top landing of the cellar stairs. Smoothing now checks
  at 0.1 m steps with 0.48 m clearance (`SMOOTH_R`), so shortcuts that hug rail ends or wall corners are
  rejected and the path stays on the safe grid line.

`npm run test:hunter-stairs` (36 checks) proves, for both the Boy and the Man, on all three staircases
(grand, back, cellar), up and down: a repath from mid-stair starts on the stair chain and keeps going the same
way, a single planned path reaches the other floor, chase-style repathing every 0.3 s still arrives with zero
stuck events, and a real CHASE update with the player standing mid-flight climbs up and catches him.

## Fixed: basement stairs floor

Walking down the cellar stairs used to go *through* the floor: the outdoor dirt plane (a 96 x 96 m sheet at
y = -0.03, inside the ground-floor slab) still covered the stair opening that the slab cuts out. The terrain is
now built from a shape with the ground-floor stair opening (cellar stairwell, plus a 6 cm seam tucked under the
slab edge) cut out of it; the surrounding dirt, texture scale and physics are unchanged. This is shared house
geometry, so the fix applies to both the PC and the mobile version. `npm run test:stairs` covers it in headless
Chrome (terrain mesh checks, raycasts, and walking from the pantry down to the basement on PC and on a phone).
- Modes are Tutorial, Easy and Daylight — there is no Normal/Hard difficulty, as requested.
- Chase uses the walk clip sped up because no run clip was supplied.
- The Man (character 2) is loaded on demand (about 46 MB of FBX): first pick in a browser without a warm
  cache takes a few seconds on a normal connection. Under SwiftShader software rendering the headless tests
  see ~20-50 s for that first load; a spinning loader on his card shows it is working.
- Procedural audio was exercised through the game logic but not listened to by a human.
- Pointer-lock mouse look was exercised through code paths/keys, not by hand with a physical mouse.
- The yard is a player-only area (reached with the Rusty Key); the garden door is enemy-blocked by design, so he
  waits inside rather than following you into the garden.
- Test-only scripts (`tests/debug*.mjs`) were scratch diagnostics and are not part of the suite.
