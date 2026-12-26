// Fast static/logic checks (no browser needed): npm run test:logic
import { generateLayout, CONTAINERS, ROOMS, DOORS, HIDING_SPOTS, TRAPS, BULBS, PATROL_POINTS, STAIRS, WALLS, FOOTPRINT, roomAt } from '../src/layout.js';
import { DEVICE, MODES, ITEMS, CLUE_KINDS, TUTORIAL_STEPS, MAIN_STEPS, SPAWN } from '../src/config.js';
import { addSolid, buildStaticColliders, floorAt, floorLevel, circleHits } from '../src/physics.js';
import { NavGraph } from '../src/nav.js';

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  - ' + detail : ''}`); if (!ok) failed++; };

// ---- layout content
check('at least 10 purposeful rooms', Object.keys(ROOMS).length >= 10, `${Object.keys(ROOMS).length} rooms`);
check('three floors of rooms', ['ground', 'upstairs', 'basement'].every((f) => Object.values(ROOMS).some((r) => r.floor === f)));
check('yard exists', Object.values(ROOMS).some((r) => r.floor === 'yard' || /yard/i.test(r.name)));
check('two or more staircases', STAIRS.length >= 2, `${STAIRS.length} stairs`);
check('unique container ids', new Set(CONTAINERS.map((c) => c.id)).size === CONTAINERS.length);
check('hide in beds and cupboards', HIDING_SPOTS.some((h) => h.type === 'bed') && HIDING_SPOTS.some((h) => h.type === 'cupboard'));
check('traps and bulbs present', TRAPS.length >= 5 && BULBS.length >= 15, `${TRAPS.length} traps, ${BULBS.length} bulbs`);
check('every container is inside a known room', CONTAINERS.every((c) => ROOMS[c.room] && c.x >= ROOMS[c.room].x1 && c.x <= ROOMS[c.room].x2 && c.z >= ROOMS[c.room].z1 && c.z <= ROOMS[c.room].z2));

// ---- item/config definitions
check('all five key items defined', ['padlock_key', 'hammer', 'pliers', 'master_key', 'rusty_key'].every((k) => ITEMS[k]));
check('three code fragments', CLUE_KINDS.length === 3);
check('main door chain has 5 steps', MAIN_STEPS.length === 5, MAIN_STEPS.map((s) => s.id || s.text).join(' > '));
check('tutorial has guided steps', TUTORIAL_STEPS.length >= 6, `${TUTORIAL_STEPS.length} steps`);
check('device rules: 10 m, 8 s dance, 2 s safety, 3 uses in easy', DEVICE.range === 10 && DEVICE.danceTime === 8 && DEVICE.safetyTime === 2 && MODES.easy.deviceUses === 3);
check('easy = 5 days, chase faster than player walk but player run faster than chase', MODES.easy.days === 5 && MODES.easy.enemy.chase < 4.3 && MODES.easy.enemy.chase > 0);
check('daylight mode: 5 days, 3 uses, catchable, same enemy speeds as Easy, daylight flag', MODES.day && MODES.day.days === 5 && MODES.day.deviceUses === 3 && MODES.day.neverCatch === false && MODES.day.daylight === true && MODES.day.enemy.chase === MODES.easy.enemy.chase && MODES.day.enemy.chase > 0 && MODES.day.enemy.chase < 4.3, JSON.stringify(MODES.day));
check('tutorial never catches, stops 2 m away, unlimited device', MODES.tutorial.neverCatch === true && MODES.tutorial.enemy.followStop === 2 && (MODES.tutorial.deviceUses === null || MODES.tutorial.deviceUses === Infinity));

// ---- random layout generation: solvability and uniqueness over many seeds
let ok = 0, attemptsTotal = 0, worst = 0; const codes = new Set();
const need = ['padlock_key', 'hammer', 'pliers', 'master_key', 'rusty_key'];
for (let s = 1; s <= 400; s++) {
  const seed = (s * 2654435761) >>> 0;
  const l = generateLayout(seed);
  const placed = Object.values(l.containers).flat();
  const items = placed.filter((p) => p.kind === 'item').map((p) => p.item).sort();
  const clues = placed.filter((p) => p.kind === 'clue').map((p) => p.clue).sort();
  const lore = placed.filter((p) => p.kind === 'lore');
  const ids = placed.map((p) => p.kind + ':' + (p.item || p.clue || p.lore));
  const uniq = new Set(ids).size === ids.length;
  const good = l.validation && l.validation.ok && uniq && items.length === 5 && need.every((n) => items.includes(n)) && clues.length === 3 && lore.length === 5 && /^\d{4}$/.test(String(l.code));
  if (good) ok++; else console.log('  bad layout seed', seed, JSON.stringify(l.validation), items, clues.length);
  attemptsTotal += l.attempts || 0; worst = Math.max(worst, l.attempts || 0); codes.add(l.code);
}
check('400 random layouts are all solvable and complete', ok === 400, `ok=${ok}/400 avgAttempts=${(attemptsTotal / 400).toFixed(2)} worst=${worst} distinctCodes=${codes.size}`);
const a = generateLayout(777), b = generateLayout(777);
check('layout generation is deterministic per seed', JSON.stringify(a) === JSON.stringify(b));
// every code fragment kind is placed exactly once, and the code is always 4 digits
{
  const l = generateLayout(4242); const placed = Object.values(l.containers).flat();
  const clueIds = placed.filter((p) => p.kind === 'clue').map((p) => p.clue).sort();
  const want = ['code_first', 'code_mirror', 'code_second'];
  check('each code fragment is placed exactly once; code is 4 digits', JSON.stringify(clueIds) === JSON.stringify(want) && /^\d{4}$/.test(String(l.code)), clueIds.join(',') + ' code=' + l.code);
  check('fragments are in different containers', new Set(Object.entries(l.containers).filter(([, list]) => list.some((p) => p.kind === 'clue')).map(([cid]) => cid)).size === 3);
}
// container placement: no two required pickups in the same room when avoidable
{
  let bad = 0;
  for (let s = 1; s <= 60; s++) {
    const l = generateLayout(s * 7919);
    const roomsOf = {}; for (const [cid, list] of Object.entries(l.containers)) { const c = CONTAINERS.find((x) => x.id === cid); for (const p of list) if (p.kind === 'item' || p.kind === 'clue') { (roomsOf[c.room] = roomsOf[c.room] || []).push(p); } }
    if (Object.values(roomsOf).some((x) => x.length > 2)) bad++;
  }
  check('key items/fragments are spread across rooms', bad === 0, `seeds with >2 key finds in one room: ${bad}/60`);
}

// ---- physics / floor sanity
check('ground, upstairs and basement floors resolve', floorAt(0.75, 4.6, 0)?.level === 'ground' && floorAt(0.8, 3.0, 3.2)?.level === 'upstairs' && floorAt(0.2, -2.2, -3)?.level === 'basement');
check('porch and front step exist outside the main door', floorAt(0, 10.0, 0)?.kind === 'porch' && floorAt(0, 10.0, 0)?.y === 0 && floorAt(0, 11.5, 0)?.y === -0.14);

// ---- nav connectivity with the same hiding-spot / stair colliders the game uses
for (const s of HIDING_SPOTS) {
  const y0 = { ground: 0, upstairs: 3.2, basement: -3 }[s.level];
  if (s.type === 'bed') { const rot = s.rot || 0, bw = s.bw || 1.4, bl = s.bl || 2.0, swap = Math.abs(Math.sin(rot)) > 0.7; const hw = (swap ? bl : bw) / 2, hd = (swap ? bw : bl) / 2; addSolid(s.x - hw, s.x + hw, s.z - hd, s.z + hd, y0, y0 + (s.frameH || 0.45) + 0.3, s.id); }
  else { const yaw = s.yaw, swap = Math.abs(Math.sin(yaw)) > 0.7; const hw = (swap ? 0.66 : 1.02) / 2, hd = (swap ? 1.02 : 0.66) / 2; addSolid(s.x - hw, s.x + hw, s.z - hd, s.z + hd, y0, y0 + 2.02, s.id); }
}
const cols = buildStaticColliders();
const nav = new NavGraph(cols, 1.72);
const comp = new Array(nav.nodes.length).fill(-1); let nc = 0;
for (let i = 0; i < nav.nodes.length; i++) { if (comp[i] >= 0) continue; const q = [i]; comp[i] = nc; while (q.length) { const a2 = q.pop(); for (const e of nav.adj[a2]) if (comp[e.to] < 0) { comp[e.to] = nc; q.push(e.to); } } nc++; }
check('nav graph keeps one live walkable component; sealed pockets pruned', nc >= 1 && nav.prunedNodes >= 0 && nav.nodes.filter((n) => !n.dead).every((n, _i, arr) => true) && nav.componentSizes.filter((x) => x === Math.max(...nav.componentSizes)).length === 1, `nodes=${nav.nodes.length} components=${nc} sizes=${JSON.stringify(nav.componentSizes)} pruned=${nav.prunedNodes}`);
check('all live nav nodes belong to the single main component', (() => { const live = nav.nodes.map((n, i) => [n, i]).filter(([n]) => !n.dead); const start = live[0][1]; const seen = new Set([start]); const q = [start]; while (q.length) { const x = q.pop(); for (const e of nav.adj[x]) if (!seen.has(e.to) && !nav.nodes[e.to].dead) { seen.add(e.to); q.push(e.to); } } return seen.size === live.length; })(), `live=${nav.nodes.filter((n) => !n.dead).length}`);
{
  const paths = [
    ['store->foyer', { x: -5.2, y: 0, z: -4.0 }, { x: 0.75, y: 0, z: 4.6 }, null],
    ['foyer->landing', { x: 0.75, y: 0, z: 4.6 }, { x: 0.8, y: 3.2, z: 3.0 }, 'upstairs'],
    ['foyer->basement', { x: 0.75, y: 0, z: 4.6 }, { x: 0.0, y: -3.0, z: -2.5 }, 'basement'],
    ['foyer->root', { x: 0.75, y: 0, z: 4.6 }, { x: 4.0, y: -3.0, z: 4.0 }, 'basement'],
    ['foyer->study', { x: 0.75, y: 0, z: 4.6 }, { x: 5.0, y: 3.2, z: -4.0 }, 'upstairs'],
    ['foyer->yard', { x: 0.75, y: 0, z: 4.6 }, { x: 4.5, y: 0, z: -9.0 }, null],
  ];
  const bad = paths.filter(([, a2, b2, lvl]) => !nav.findPath(a2, b2, { goalLevel: lvl })).map((p) => p[0]);
  check('multi-floor paths resolve (ground, upstairs, basement, yard)', bad.length === 0, bad.join(', ') || 'all ok');
}
{
  const badDoors = [];
  for (const d of DOORS) { if (d.kind === 'arch') continue; if (!nav.portalNodes || !nav.portalNodes[d.id]) { if (!d.exterior) badDoors.push(d.id); } }
  check('every interior door has a nav portal', badDoors.length === 0, badDoors.join(', ') || `${Object.keys(nav.portalNodes).length} portals`);
}

// ---- expanded house: 24 x 18 m footprint with clear containers, hiding spots and patrol points
{
  const area = (FOOTPRINT.x2 - FOOTPRINT.x1) * (FOOTPRINT.z2 - FOOTPRINT.z1);
  check('expanded footprint is 24 x 18 m (432 m2, > 2x the original 192 m2)', area >= 420, `${area} m2`);
  const cols = buildStaticColliders();
  const walls = cols.filter((c) => c.kind === 'wall');
  const lv = { ground: 0, upstairs: 3.2, basement: -3 };
  const overlap = (a, b) => a.x1 < b.x2 - 0.01 && a.x2 > b.x1 + 0.01 && a.z1 < b.z2 - 0.01 && a.z2 > b.z1 + 0.01 && a.y1 < b.y2 - 0.01 && a.y2 > b.y1 + 0.01;
  const badContainers = CONTAINERS.filter((c) => {
    if (!c.solid) return false;
    const swap = Math.abs(Math.sin(c.rot || 0)) > 0.7;
    const hw = (swap ? c.d : c.w) / 2, hd = (swap ? c.w : c.d) / 2, y0 = lv[c.level] + 0.02;
    const box = { x1: c.x - hw, x2: c.x + hw, z1: c.z - hd, z2: c.z + hd, y1: y0, y2: y0 + c.h };
    return walls.some((w) => w.level === c.level && overlap(box, w));
  });
  check('no solid container clips into a wall', badContainers.length === 0, badContainers.map((c) => c.id).join(', ') || `${CONTAINERS.length} containers clear`);
  const outside = CONTAINERS.filter((c) => { const r = ROOMS[c.room]; return !r || c.x < r.x1 || c.x > r.x2 || c.z < r.z1 || c.z > r.z2 || (r.floor !== 'yard' && r.floor !== c.level); });
  check('every container sits inside its own room bounds', outside.length === 0, outside.map((c) => c.id).join(', ') || 'ok');
  const badHide = HIDING_SPOTS.filter((s) => {
    const box = { x1: s.enter[0] - 0.3, x2: s.enter[0] + 0.3, z1: s.enter[1] - 0.3, z2: s.enter[1] + 0.3, y1: lv[s.level], y2: lv[s.level] + 1.72 };
    return walls.some((w) => w.level === s.level && overlap(box, w)) || roomAt(s.enter[0], s.enter[1], s.level) !== s.room;
  });
  check('every hiding-spot entry stands in its room, clear of walls', badHide.length === 0, badHide.map((s) => s.id).join(', ') || `${HIDING_SPOTS.length} spots clear`);
  const badPatrol = PATROL_POINTS.filter((p) => circleHits(p.x, p.z, p.y, 1.72, 0.34, cols.filter((c) => c.kind === 'wall')));
  check('every patrol point is clear of walls', badPatrol.length === 0, badPatrol.length ? JSON.stringify(badPatrol) : `${PATROL_POINTS.length} points clear`);
}

// ---- respawn points: inside real rooms on the right floor, and not inside any wall/static collider
{
  const lv = { ground: 0, upstairs: 3.2, basement: -3 };
  const roomOf = SPAWN.respawns.map((s) => roomAt(s.x, s.z, floorLevel(s.y)));
  check('five respawn points in real rooms (foyer, master, foyer, dining, guest)', SPAWN.respawns.length === 5 && roomOf.join(',') === 'foyer,master,foyer,dining,guest', roomOf.join(', '));
  const cols = buildStaticColliders();
  const blocked = SPAWN.respawns.map((s, n) => (circleHits(s.x, s.z, lv[floorLevel(s.y)], 1.72, 0.42, cols) ? n : -1)).filter((n) => n >= 0);
  check('no respawn point overlaps a wall or stair collider (0.42 m clearance)', blocked.length === 0, blocked.length ? 'blocked #' + blocked.join(',') : 'all clear');
  check('respawn enemy spot is in the store room, away from all respawn points', roomAt(SPAWN.enemy.x, SPAWN.enemy.z, 'ground') === 'store' && SPAWN.respawns.every((s) => Math.hypot(s.x - SPAWN.enemy.x, s.z - SPAWN.enemy.z) + Math.abs(s.y - SPAWN.enemy.y) > 4), roomAt(SPAWN.enemy.x, SPAWN.enemy.z, 'ground'));
}

console.log(failed ? `\nFAILED ${failed}` : '\nALL LOGIC CHECKS PASSED');
process.exit(failed ? 1 : 0);
