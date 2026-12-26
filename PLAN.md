# THE HOLLOW HOUSE — Build Plan

A first-person Three.js horror escape game inspired by the tension, exploration, sound-based stalker and hiding mechanics of classic escape-horror games. All house geometry, textures, sounds, names, puzzle layout and code are original. The user's FBX files are copied into the game untouched and are never rewritten.

## 1. Deliverable

- Browser game (desktop Chrome/Edge/Firefox) served by Vite.
- Entry: `npm run dev` (development) or `npm run preview` after `npm run build`.
- Original source assets stay in the workspace root, unmodified. Game copies live under `public/assets/fbx/`.
- Docs: `PLAN.md`, `PROGRESS.md`, `README.md` (run instructions, mapping, test notes).

## 2. Asset findings and approach

| Asset | Role | Use in game |
|---|---|---|
| `12e08a14-...dafbcb.zip` | Static 3D character (no skeleton) | Loaded in asset self-test; visual reference for enemy appearance |
| `12e08a14-...dafbcb (3).zip` | Walk animation, 52-bone rig | Enemy rig + walk cycle; stripped of forward root motion; chase uses faster playback |
| `base.fbx` | Dance animation, 52-bone rig on a taller/different mesh | Clip retargeted onto the walk rig using rest-pose deltas so the dancing enemy keeps the same body/material as the walker |

Dance brightness: the dance source has no textures and is a different, lighter mesh. In-game the dance clip is applied to the same textured, PBR-lit walk character, so the dancing enemy matches the character and walk appearance. The original `base.fbx` is never modified.

No run clip exists, so chase playback speeds up the walk clip (timeScale = chaseSpeed / baseWalkSpeed).

## 3. Tech stack

- Three.js + `FBXLoader` (local npm package, no runtime CDN).
- Vite for dev server and static production build.
- Procedural CanvasTextures (wallpaper, wood, tile, concrete, brick, cloth, paintings) and procedural geometry.
- Web Audio API synthesis: all sounds are generated at runtime (no external audio).
- CSS UI + DOM overlays on top of the WebGL canvas; no UI framework.
- `playwright-core` driving installed Chrome for automated browser tests and screenshots.

## 4. House layout (meters; X east, Z south, Y up)

Levels: Basement Y=-3.0, Ground Y=0, Upstairs Y=3.2. Footprint X[-8,8], Z[-6,6].

Ground (6 rooms + yard access):
- Foyer (main door, grand staircase), Living Room, Dining Room, Laundry Room, Pantry & Back Hall (back stairs up + cellar stairs down), Kitchen (yard door).

Upstairs (6 rooms):
- Landing, Master Bedroom, Child's Bedroom, Guest Room, Study/Back Landing, Bathroom.

Basement (5 rooms):
- Basement Hall, Boiler Room, Cellar, Workshop, Cold Storage.

Yard (1 area):
- Small walled yard north of the kitchen, reached through a locked back door (Rusty Key), with a shed, well, crates and locked gate.

Vertical links / loops:
- Main staircase: Foyer <-> Landing.
- Back staircase: Pantry <-> Study.
- Cellar staircase: Pantry <-> Basement Hall.
- Ground loop: Foyer -> Living -> Laundry -> Pantry -> Kitchen -> Dining -> Foyer.
- Upstairs loop: Landing -> Child's -> Bathroom -> Study -> Landing (plus Master <-> Guest <-> Study).
- Basement loop: Hall -> Boiler -> Cellar -> Hall and Hall -> Workshop -> Cold Storage -> Hall.

Hiding spots:
- Under beds: Master Bedroom, Child's Bedroom, Guest Room.
- Cupboards/wardrobes: Foyer/Living, Master Bedroom, Guest Room, Child's Bedroom, Study, Cellar.

## 5. Escape puzzle chain (main door)

Strict order:
1. Padlock — use Padlock Key on the front-door padlock.
2. Keypad — enter the 4-digit code from clue notes (two fragments + redundant mirror clue).
3. Planks — use Hammer to pry off three planks.
4. Alarm — use Cutting Pliers on the alarm box to cut its wire.
5. Master Key — use Master Key to open the door and win.

Searchable containers (drawers, cabinets, crates, toolboxes, nightstands, toy chest, etc.) are opened with E. Each game randomizes:
- Key items/tools: Padlock Key, Hammer, Cutting Pliers, Master Key, Rusty Key.
- Clue notes: first two digits, last two digits, mirror copy.
- 4-digit keypad code (digits 0-9, no leading-zero restriction).
- A subset of extra flavor items/notes.

Solvability check (`validateLayout`):
- All required items and clues placed in distinct containers, no duplicates.
- BFS over room graph with progression gates (yard requires Rusty Key; yard contents require Rusty Key; no progression item behind the main door).
- Simulate collection order to confirm padlock key, both code fragments, hammer, pliers, master key are obtainable before the final door.
- If a seed fails, reroll deterministically up to 50 times, then fall back to a guaranteed layout. The accepted layout and check result are logged to `window.__game.layoutValidation`.

## 6. Player & controls

- WASD move, mouse look (pointer lock), Shift run, C toggle crouch, E/click interact, G drop held item, F flashlight, Q dance device, Esc pause.
- One hand slot; picking up while full requires dropping first. Dropping makes a loud noise and spawns the item at the player's feet.
- Smooth capsule-ish circle vs. AABB sliding collision; stair ramps and floor holes resolved by height candidates.
- Flashlight spotlight with battery-free toggle; increases enemy vision range.
- Head bob, footsteps by speed/surface, creaky floorboard zones, 4 sprung traps that make noise and briefly slow the player.

## 7. Enemy AI (the Caretaker)

FSM: `PATROL`, `LISTEN`, `INVESTIGATE`, `CHASE`, `SEARCH`, `RETURN`, `DANCE`, `DAZED`.
- Multi-floor waypoint navmesh + A* (room centers, door portals, stair tops/bottoms, hiding spots, patrol nodes). Doors open automatically when the enemy reaches them; locked yard door is impassable.
- Vision: FOV cone (~75°), LOS raycasts against walls/closed doors, crouch reduces range, flashlight increases it. Near proximity detection at 1.6 m.
- Hearing: loudness + radius per event (steps, run, drop, creak, traps, drawers, locks, wrong keypad, tools). Walls dampen slightly.
- State behavior:
  - PATROL: route through house, pause/listen at nodes.
  - LISTEN: stop and orient to sound, then investigate if warranted or return to patrol.
  - INVESTIGATE: walk to noise point, search around, then return.
  - CHASE: repath to player, faster walk playback, open doors, catch within 1.1 m. Lose sight -> SEARCH last known position.
  - SEARCH: check hiding spots; guaranteed check if the enemy saw the player enter. Nearby unobserved spots may be checked.
  - RETURN: path to nearest patrol node and resume.
- Stuck recovery: repath after no progress; after repeated failures, relocate to nearest nav node when far from the player.
- Hiding: entering a hiding spot while the enemy has line of sight (or is chasing nearby) flags it as seen; he will come inspect. If not seen, hiding is safe unless he searches that exact spot.
- Tutorial: follows the player at a distance, stops 2 m away, never catches; Q unlimited.
- Easy: slower than player (chase 2.05 m/s vs player walk 2.6 / run 4.2 m/s); 5 days; catch -> short no-gore jumpscare -> next day; final catch -> game over.

## 8. Dance device

- Separate permanent slot, shown in hand viewmodel and HUD; Q activates.
- If enemy within 10 m: consumes one use in Easy (3 per game, persists across days), unlimited in Tutorial; enemy enters DANCE for 8 s using retargeted dance clip, blind and unable to catch; then DAZED/safety for 2 s.
- If no enemy within 10 m: message, sound, no use consumed, short cooldown.

## 9. Atmosphere, rendering, audio

- Dim warm bulbs per room with flicker, moonlight directional + cool hemisphere, fog, soft shadows on High, flashlight spotlight.
- CSS film grain, vignette, low-health/danger pulse, fade overlays.
- Procedural audio: ambient wind drone, random house creaks, player/enemy footsteps (positional for enemy), enemy breathing (positional loop), proximity heartbeat, chase music, dance music (positional from enemy), door creaks, drawers, pickups, drops, creaks, traps, tools, keypad, locks, jumpscare hit, win/lose stings.
- Settings: master volume, mouse sensitivity, brightness, graphics Low/High, persisted to localStorage.
- HUD: objectives + lock chain, clues, day counter, hand slot, dance box slot/uses, prompt, crosshair, mode/tutorial tips, toasts.

## 10. Test plan

- Asset preview: load walk rig, static character, dance source; verify scale, materials, animation clips, retargeted dance.
- Node logic tests: layout solvability across many seeds, nav graph connectivity, stair/path sanity.
- Browser E2E (Playwright + Chrome):
  - Both modes start from menu; no console errors; pointer/keyboard input moves player.
  - Tutorial: enemy follows and stops >=2 m, never catches, Q unlimited and out-of-range does not consume.
  - Easy: Q within range consumes use, enemy dances 8 s + 2 s safety; out-of-range no use.
  - Full puzzle solve via real interactions/debug-assisted positioning -> win screen.
  - Five catches -> jumpscare -> day progression -> game over screen.
  - Pause, settings sliders, quality toggle, drop noise, hiding seen/unseen.
- Screenshots at key locations (menu, house rooms, enemy chase/dance, UI modals) reviewed for visual polish/clipping.
- Performance smoke test: frame time sample in headless Chrome at 1280x720; tune lights/shadows if needed.
- Save working copies in `backups/` after major milestones.

## 11. Milestones

1. Docs + project skeleton + unmodified asset copies.
2. Asset preview, FBX load, root-motion strip, dance retarget, material/brightness match.
3. Core engine: renderer, textures, player controller, collision, house geometry, stairs, doors.
4. Interactions: containers, items, clues, keypad, main door, yard, hiding, creaks/traps.
5. Enemy AI + nav graph + animation + hearing/vision/hiding checks.
6. Modes, day cycle, jumpscare, win/lose, dance device.
7. Audio, HUD, menus, settings, polish (lights, fog, grain, cobwebs, props).
8. Automated tests, fixes, performance, docs, final report.
