// Floor resolution, circle-vs-AABB sliding collision and helper queries.
import { WALLS, DOORS, STAIRS, CONTAINERS, HIDING_SPOTS, LEVEL_Y, FOOTPRINT, YARD, wallOpenings, stairY, inStairRect, levelY } from './layout.js';
import { PLAYER } from './config.js';

export function insideHouse(x, z) {
  return x >= FOOTPRINT.x1 - 0.03 && x <= FOOTPRINT.x2 + 0.03 && z >= FOOTPRINT.z1 - 0.05 && z <= FOOTPRINT.z2 + 0.03;
}
export function insideYard(x, z) {
  return x >= YARD.x1 - 0.02 && x <= YARD.x2 + 0.02 && z >= YARD.z1 - 0.02 && z <= YARD.z2 + 0.04;
}

const MAIN = STAIRS.find((s) => s.id === 'main');
const BACK = STAIRS.find((s) => s.id === 'back');
const CELLAR = STAIRS.find((s) => s.id === 'cellar');
const inRect = (r, x, z) => x >= r.x1 && x <= r.x2 && z >= r.z1 && z <= r.z2;

// Returns the walkable surface nearest to currentY, or null if nothing is walkable.
export function floorAt(x, z, currentY = 0) {
  const cands = [];
  const yard = insideYard(x, z) && z < -8.99;
  if (yard) cands.push({ y: 0, level: 'ground', kind: 'yard', surface: 'dirt' });
  // Front porch (outside the main door) and its lower step.
  if (z > 8.99 && x >= -2.3 && x <= 2.3 && z <= 11.2) cands.push({ y: 0, level: 'ground', kind: 'porch', surface: 'wood' });
  if (z > 11.15 && x >= -2.5 && x <= 2.5 && z <= 11.82) cands.push({ y: -0.14, level: 'ground', kind: 'porch', surface: 'wood' });
  if (insideHouse(x, z)) {
    // Ground floor
    if (!inRect(CELLAR.hole, x, z)) {
      let blocked = false;
      if (inRect(MAIN, x, z)) { const sy = stairY(MAIN, z); if (sy > 0.12 && sy < 1.86) blocked = true; }
      if (inRect(BACK, x, z)) { const sy = stairY(BACK, z); if (sy > 0.12 && sy < 1.86) blocked = true; }
      if (!blocked) cands.push({ y: 0, level: 'ground', kind: 'house', surface: 'wood' });
    }
    // Upstairs floor (with stairwell holes)
    if (!inRect(MAIN.hole, x, z) && !inRect(BACK.hole, x, z)) {
      cands.push({ y: LEVEL_Y.upstairs, level: 'upstairs', kind: 'house', surface: 'wood' });
    }
    // Basement floor
    let bBlocked = false;
    if (inRect(CELLAR, x, z)) {
      const sy = stairY(CELLAR, z);
      if (sy > -2.95 && sy - LEVEL_Y.basement < 1.86) bBlocked = true;
    }
    if (!bBlocked) cands.push({ y: LEVEL_Y.basement, level: 'basement', kind: 'house', surface: 'concrete' });
    // Stair surfaces
    if (inRect(MAIN, x, z)) cands.push({ y: stairY(MAIN, z), level: 'stairs', stair: 'main', surface: 'wood' });
    if (inRect(BACK, x, z)) cands.push({ y: stairY(BACK, z), level: 'stairs', stair: 'back', surface: 'wood' });
    if (inRect(CELLAR, x, z)) cands.push({ y: stairY(CELLAR, z), level: 'stairs', stair: 'cellar', surface: 'wood' });
  }
  if (!cands.length) return null;
  let best = cands[0], bd = Math.abs(best.y - currentY);
  for (let i = 1; i < cands.length; i++) {
    const d = Math.abs(cands[i].y - currentY);
    if (d < bd - 1e-6) { best = cands[i]; bd = d; }
  }
  return best;
}

export function floorLevel(y) {
  if (y < -1.4) return 'basement';
  if (y > 2.2) return 'upstairs';
  return 'ground';
}

// Build static collision boxes from walls, rails and solid furniture.
export function buildStaticColliders() {
  const cols = [];
  for (const w of WALLS) {
    const [ax, az] = w.a, [bx, bz] = w.b;
    const alongX = Math.abs(bx - ax) > Math.abs(bz - az);
    const lo = alongX ? Math.min(ax, bx) : Math.min(az, bz);
    const hi = alongX ? Math.max(ax, bx) : Math.max(az, bz);
    const fixed = alongX ? az : ax;
    const t = (w.t || 0.16) + 0.02;
    const y1 = levelY(w.level), y2 = y1 + w.h;
    const openings = wallOpenings(w).filter((o) => o.bottom < 1.0).sort((a, b) => a.a - b.a);
    let cur = lo;
    const pushSeg = (s, e) => {
      if (e - s < 0.03) return;
      if (alongX) cols.push({ x1: s, x2: e, z1: fixed - t / 2, z2: fixed + t / 2, y1, y2, kind: 'wall', level: w.level });
      else cols.push({ x1: fixed - t / 2, x2: fixed + t / 2, z1: s, z2: e, y1, y2, kind: 'wall', level: w.level });
    };
    for (const o of openings) {
      if (o.a > cur) pushSeg(cur, Math.min(o.a, hi));
      cur = Math.max(cur, o.b);
    }
    if (cur < hi) pushSeg(cur, hi);
  }
  // Stair rails: long colliders that block walking off the sides of each staircase.
  const rail = (x1, x2, z1, z2, y1, y2, id) => cols.push({ x1, x2, z1, z2, y1, y2, kind: 'rail', id });
  // Rail boxes hug the stringer edges of each staircase.
  const railAt = (s, x1, x2, y1, y2, id) => rail(x1, x2, s.z1 - 0.05, s.z2 + 0.03, y1, y2, id);
  // Main stair rails (both sides, tall)
  railAt(MAIN, MAIN.x2 - 0.05, MAIN.x2 + 0.05, -0.1, 6.4, 'rail_main_e');
  railAt(MAIN, MAIN.x1 - 0.05, MAIN.x1 + 0.05, -0.1, 6.4, 'rail_main_w');
  // Back stair rails
  railAt(BACK, BACK.x1 - 0.05, BACK.x1 + 0.05, -0.1, 6.4, 'rail_back_w');
  railAt(BACK, BACK.x2 - 0.05, BACK.x2 + 0.05, -0.1, 6.4, 'rail_back_e');
  // Cellar stair rails
  railAt(CELLAR, CELLAR.x2 - 0.05, CELLAR.x2 + 0.05, -3.1, 3.3, 'rail_cellar_e');
  railAt(CELLAR, CELLAR.x1 - 0.05, CELLAR.x1 + 0.05, -3.1, 3.3, 'rail_cellar_w');
  // Under-stair blockers: stop walkers from entering the low-headroom zone beneath the high ends of staircases.
  // Main: ground floor exists under the stair where rise >= 1.86 m (z up to ~4.9); block that whole footprint.
  cols.push({ x1: MAIN.x1 - 0.07, x2: MAIN.x2 + 0.03, z1: MAIN.z1 - 0.05, z2: 4.55, y1: -0.1, y2: 0.3, kind: 'understair', id: 'under_main' });
  // Back: ground floor under stair where rise >= 1.86 m is z in [-7.2, -4.44]; extend past the top edge to the wall.
  cols.push({ x1: BACK.x1 - 0.02, x2: BACK.x2 + 0.07, z1: BACK.z1 - 0.15, z2: -4.4, y1: -0.1, y2: 0.8, kind: 'understair', id: 'under_back' });
  // Cellar: basement floor under stair where rise >= 1.86 m is z in [-7.2, -4.69]; block from there to past the bottom edge.
  cols.push({ x1: CELLAR.x1 - 0.06, x2: CELLAR.x2 + 0.06, z1: -4.6, z2: CELLAR.z2 + 0.1, y1: -3.1, y2: -2.3, kind: 'understair', id: 'under_cellar' });
  // Solid containers
  for (const c of CONTAINERS) {
    if (!c.solid) continue;
    const y0 = levelY(c.level) + 0.02;
    const swap = Math.abs(Math.sin(c.rot || 0)) > 0.7;
    const hw = (swap ? c.d : c.w) / 2, hd = (swap ? c.w : c.d) / 2;
    cols.push({ x1: c.x - hw, x2: c.x + hw, z1: c.z - hd, z2: c.z + hd, y1: y0, y2: y0 + c.h, kind: 'furniture', id: c.id });
  }
  cols.push({ x1: -2.2, x2: -2.04, z1: 10.82, z2: 10.98, y1: 0, y2: 2.7, kind: 'solid', id: 'porchpost_w' });
  cols.push({ x1: 2.04, x2: 2.2, z1: 10.82, z2: 10.98, y1: 0, y2: 2.7, kind: 'solid', id: 'porchpost_e' });
  // Big furniture and structural blocks added by the house builder register here.
  for (const b of EXTRA_SOLIDS) cols.push({ ...b });
  return cols;
}

// Extra solids (bed frames, tables, stairs undersides etc.) filled by house.js.
export const EXTRA_SOLIDS = [];
export function addSolid(x1, x2, z1, z2, y1, y2, id = 'solid') {
  EXTRA_SOLIDS.push({ x1, x2, z1, z2, y1, y2, kind: 'solid', id });
}

export function makeDoorCollider(d) {
  const y0 = levelY(d.level) + 0.02;
  const t = 0.16;
  if (d.axis === 'x') return { x1: d.x - d.w / 2, x2: d.x + d.w / 2, z1: d.z - t / 2, z2: d.z + t / 2, y1: y0, y2: y0 + d.h, kind: 'door', id: d.id };
  return { x1: d.x - t / 2, x2: d.x + t / 2, z1: d.z - d.w / 2, z2: d.z + d.w / 2, y1: y0, y2: y0 + d.h, kind: 'door', id: d.id };
}

// Collision query for a circle at (x,z) with vertical extent [feetY+0.15, feetY+height].
export function circleHits(x, z, feetY, height, radius, colliders) {
  const yLo = feetY + 0.18, yHi = feetY + height - 0.12;
  for (const c of colliders) {
    if (c.disabled) continue;
    if (c.y2 <= yLo || c.y1 >= yHi) continue;
    const nx = Math.max(c.x1, Math.min(x, c.x2));
    const nz = Math.max(c.z1, Math.min(z, c.z2));
    const dx = x - nx, dz = z - nz;
    if (dx * dx + dz * dz < radius * radius) return c;
  }
  return null;
}

// Move a player-like capsule with axis-separated sliding. Returns {x,z,y,blockedX,blockedZ,floor}.
export function moveCapsule(pos, dx, dz, height, radius, colliders, stepHeight = 0.48) {
  let x = pos.x, z = pos.z, y = pos.y;
  const startFloor = floorAt(x, z, y);
  let blockedX = false, blockedZ = false;
  // X axis
  const nx = x + dx;
  const fx = floorAt(nx, z, y);
  if (fx && Math.abs(fx.y - y) <= stepHeight + 0.02 && !circleHits(nx, z, y, height, radius, colliders)) x = nx;
  else blockedX = true;
  // Z axis
  const nz = z + dz;
  const fz = floorAt(x, nz, y);
  if (fz && Math.abs(fz.y - y) <= stepHeight + 0.02 && !circleHits(x, nz, y, height, radius, colliders)) z = nz;
  else blockedZ = true;
  // Vertical follow
  const f = floorAt(x, z, y);
  let targetY = f ? f.y : (startFloor ? startFloor.y : y);
  if (f) {
    const diff = targetY - y;
    y += diff * 0.34;
    if (Math.abs(targetY - y) < 0.012) y = targetY;
  }
  return { x, y, z, blockedX, blockedZ, floor: f };
}

export function raySphere(origin, dir, center, radius) {
  const ox = center.x - origin.x, oy = center.y - origin.y, oz = center.z - origin.z;
  const t = ox * dir.x + oy * dir.y + oz * dir.z;
  if (t < 0) return null;
  const d2 = ox * ox + oy * oy + oz * oz - t * t;
  if (d2 > radius * radius) return null;
  return t - Math.sqrt(radius * radius - d2);
}
