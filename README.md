# THE HOLLOW HOUSE

A first-person Three.js horror escape game for desktop browsers. You wake in the foyer of a rotting house.
A small boy in a burgundy tracksuit roams the three floors and the yard. Find the padlock key, enter the
keypad code, pry off three planks, cut the alarm and unlock the front door with the master key — before
your fifth night runs out.

Everything in the house (geometry, textures, sounds, names, puzzle layout) is original and generated in
code. The only external assets are the supplied FBX character files, which are used **unmodified**.

**Play online:** <https://b78135088-coder.github.io/the-hollow-house/> — desktop browser with WebGL2
(Chrome, Edge or Firefox). The first load streams about 110 MB of character FBX files, so give the loading
screen a moment.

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

Click **Tutorial**, **Easy** or **Daylight** on the main menu, click the house to capture the mouse, and play.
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
- The enemy is the supplied character exactly as authored. His FBX materials (`MeshPhongMaterial`, `model`,
  colour `#cccccc`, diffuse + normal map, shininess 25, specular `#cccccc`) are **not tinted, re-graded,
  swapped or touched**; only shadow/culling flags are set. Readability comes from scene lighting only.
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

There is **no run clip** in any package. `preview.html` (`npm run dev` then `/preview.html`) shows the three
models side by side for comparison; original zips and `base.fbx` in the project root were never modified.

## Project layout

```
index.html            UI markup (loading, menu, HUD, pause, settings, modals, end screens)
src/config.js         modes, player/device constants, items, steps
src/layout.js         hand-authored floor plan + generateLayout(seed) random item placement & validation
src/house.js          procedural house builder, doors, containers, hiding, traps, bulbs, batching
src/props.js          furniture/props builders
src/textures.js       procedural canvas textures (wallpaper, wood, tiles...)
src/physics.js        floorAt, capsule movement, colliders, stairs
src/nav.js            nav grid builder, A*, LOS, portals, disconnected-pocket pruning
src/player.js         first-person controller, camera, torch, hiding camera
src/enemy.js          enemy FSM, senses, path following, animation playback, dance
src/assets.js         FBX loading, root-motion strip, dance retarget, authored-material preservation
src/audio.js          WebAudio procedural SFX / ambience / positional sound
src/ui.js             DOM UI controller
src/game.js           orchestration: day cycle, interactions, puzzles, settings, debug API
src/main.js           entry point, error reporting (window.__errors, window.__bootError)
tests/                logic, probe, smoke, e2e and visual QA scripts
screenshots/          QA screenshots and reports (local, not committed)
.github/workflows/    deploy.yml — builds and publishes to GitHub Pages on push to main
PLAN.md, PROGRESS.md  working plan and progress log
```

## Tests

With the dev server running on `http://127.0.0.1:5173`:

```bash
npm run test:logic    # Node-only: layout solvability (400 seeds), nav connectivity, config invariants (35 checks)
npm run test:e2e      # headless Chrome playthrough, incl. Daylight, respawn & pursuit -> screenshots/e2e-report.json (94 checks)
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
  target on an 8 GB PC is unverified.
- Modes are Tutorial, Easy and Daylight — there is no Normal/Hard difficulty, as requested.
- Chase uses the walk clip sped up because no run clip was supplied.
- Procedural audio was exercised through the game logic but not listened to by a human.
- Pointer-lock mouse look was exercised through code paths/keys, not by hand with a physical mouse.
- The yard is a player-only area (reached with the Rusty Key); the garden door is enemy-blocked by design, so he
  waits inside rather than following you into the garden.
- Test-only scripts (`tests/debug*.mjs`) were scratch diagnostics and are not part of the suite.
