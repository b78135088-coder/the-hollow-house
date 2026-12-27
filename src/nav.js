// Multi-floor navigation grid, A* pathfinding, LOS and walkability helpers.
import { STAIRS, LEVEL_Y, stairY, inStairRect, FOOTPRINT, DOORS } from './layout.js';
import { floorAt, circleHits, insideHouse } from './physics.js';

class MinHeap {
  constructor() { this.a = []; }
  push(item) { const a = this.a; a.push(item); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p].f <= a[i].f) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() { const a = this.a; const top = a[0], last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < a.length && a[l].f < a[m].f) m = l; if (r < a.length && a[r].f < a[m].f) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; }
  get size() { return this.a.length; }
}

const CELL = 0.5;
const CLEAR_R = 0.31;
// String-pull smoothing keeps this clearance from colliders; with 0.1 m sampling that is a real
// clearance of at least 0.43 m, leaving room for the hunter's 0.31 m capsule plus corner cutting.
const SMOOTH_R = 0.48;

export class NavGraph {
  constructor(colliders, height = 1.72) {
    this.colliders = colliders;
    this.height = height;
    this.nodes = [];
    this.adj = [];
    this._build();
  }

  _addNode(x, y, z, level, stair = null) {
    const id = this.nodes.length;
    this.nodes.push({ id, x, y, z, level, stair });
    this.adj.push([]);
    return id;
  }
  _link(a, b) {
    if (a === b) return;
    const na = this.nodes[a], nb = this.nodes[b];
    const w = Math.hypot(na.x - nb.x, na.y - nb.y, na.z - nb.z);
    if (!this.adj[a].some((e) => e.to === b)) { this.adj[a].push({ to: b, w }); this.adj[b].push({ to: a, w }); }
  }

  _inAnyStair(x, z) { for (const s of STAIRS) if (inStairRect(s, x, z, 0.12)) return s; return null; }

  _build() {
    const levels = [['ground', LEVEL_Y.ground], ['upstairs', LEVEL_Y.upstairs], ['basement', LEVEL_Y.basement]];
    const grid = new Map(); // "level:ix:iz" -> id
    const half = CELL / 2;
    for (const [lvl, y] of levels) {
      for (let ix = Math.floor(FOOTPRINT.x1 / CELL); ix <= Math.ceil(FOOTPRINT.x2 / CELL); ix++) {
        for (let iz = Math.floor(FOOTPRINT.z1 / CELL); iz <= Math.ceil(FOOTPRINT.z2 / CELL); iz++) {
          const x = ix * CELL + half, z = iz * CELL + half;
          if (!insideHouse(x, z)) continue;
          if (this._inAnyStair(x, z)) continue;
          const f = floorAt(x, z, y);
          if (!f || f.level !== lvl || f.y !== y) continue;
          if (circleHits(x, z, y, this.height, CLEAR_R, this.colliders)) continue;
          const id = this._addNode(x, y, z, lvl);
          grid.set(`${lvl}:${ix}:${iz}`, id);
        }
      }
    }
    // Grid edges (4-connected)
    for (const [lvl] of levels) {
      for (let ix = Math.floor(FOOTPRINT.x1 / CELL); ix <= Math.ceil(FOOTPRINT.x2 / CELL); ix++) {
        for (let iz = Math.floor(FOOTPRINT.z1 / CELL); iz <= Math.ceil(FOOTPRINT.z2 / CELL); iz++) {
          const a = grid.get(`${lvl}:${ix}:${iz}`);
          if (a === undefined) continue;
          const b = grid.get(`${lvl}:${ix + 1}:${iz}`), c = grid.get(`${lvl}:${ix}:${iz + 1}`);
          if (b !== undefined) this._link(a, b);
          if (c !== undefined) this._link(a, c);
        }
      }
    }
    // Stair chains. Endpoints sit just OUTSIDE the stair footprint so they join the
    // level grids cleanly (a point inside the footprint has no same-level floor).
    this.stairNodes = {};
    for (const s of STAIRS) {
      const cx = (s.x1 + s.x2) / 2;
      const zA = s.z2 + 0.22, zB = s.z1 - 0.22;
      const n = 10;
      let prev = null; const chain = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n, z = zA + (zB - zA) * t, y = stairY(s, z);
        const id = this._addNode(cx, y, z, 'stairs', s.id);
        chain.push(id);
        if (prev !== null) this._link(prev, id);
        prev = id;
      }
      this.stairNodes[s.id] = chain;
      // connect bottom (index 0, near z2) and top (index n, near z1) to nearest grid nodes on the respective levels
      const bottomY = s.level === 'ground' ? (s.yAtZ2) : s.yAtZ2;
      const topFloor = s.id === 'cellar' ? 'basement' : 'upstairs';
      const topY = s.id === 'cellar' ? LEVEL_Y.basement : LEVEL_Y.upstairs;
      const connectEnd = (nodeId, targetY, lvlName) => {
        const nd = this.nodes[nodeId];
        // search grid nodes within 1.6m radius on target level
        let best = null, bd = 1e9;
        for (const [key, gid] of grid) {
          if (!key.startsWith(lvlName + ':')) continue;
          const g = this.nodes[gid];
          const d = Math.hypot(g.x - nd.x, g.z - nd.z);
          if (d < 1.8 && d < bd && Math.abs(g.y - targetY) < 0.1) {
            // verify walkable line at the right height using floor checks
            if (this._clearStraightAtLevel(g.x, g.y, g.z, nd.x, nd.z)) { bd = d; best = gid; }
          }
        }
        if (best !== null) this._link(nodeId, best);
      };
      connectEnd(chain[0], bottomY, s.level);
      connectEnd(chain[chain.length - 1], topY, topFloor);
    }
    // Door portals: a 0.5 m grid cannot place a cell centre inside a 0.9 m doorway with
    // 0.31 m body clearance, so add an explicit waypoint through every interior doorway.
    this.portalNodes = {};
    for (const d of DOORS) {
      if (d.kind === 'arch' || d.exterior || d.enemyBlocked || d.kind === 'main') continue;
      const y = LEVEL_Y[d.level];
      const nx = d.axis === 'x' ? 0 : 1, nz = d.axis === 'x' ? 1 : 0;
      const pts = [[d.x, d.z], [d.x + nx * 0.56, d.z + nz * 0.56], [d.x - nx * 0.56, d.z - nz * 0.56]];
      const ok = pts.map(([px, pz]) => !circleHits(px, pz, y, this.height, 0.22, this.colliders));
      if (!ok[0]) continue; // doorway physically obstructed (e.g. by furniture)
      const ids = pts.map(([px, pz]) => this._addNode(px, y, pz, d.level, null));
      this._link(ids[0], ids[1]); this._link(ids[0], ids[2]);
      for (let s = 1; s <= 2; s++) {
        if (!ok[s]) continue;
        const nd = this.nodes[ids[s]];
        let best = null, bd = 1e9;
        for (const [key, gid] of grid) {
          if (!key.startsWith(d.level + ':')) continue;
          const g = this.nodes[gid];
          const dist = Math.hypot(g.x - nd.x, g.z - nd.z);
          if (dist < 1.5 && dist < bd && this._clearStraightAtLevel(g.x, g.y, g.z, nd.x, nd.z, 0.2)) { bd = dist; best = gid; }
        }
        if (best !== null) this._link(ids[s], best);
      }
      this.portalNodes[d.id] = ids[0];
    }
    this.grid = grid;
    this._pruneDisconnected();
  }

  // Keep only the largest connected component (the walkable house); small pockets sealed off by
  // furniture or stair holes are marked dead so neither A* nor nearestNode can ever pick them.
  _pruneDisconnected() {
    const n = this.nodes.length, comp = new Int32Array(n).fill(-1);
    const sizes = [];
    for (let i = 0; i < n; i++) {
      if (comp[i] >= 0) continue;
      const c = sizes.length, stack = [i]; comp[i] = c; let size = 0;
      while (stack.length) { const a = stack.pop(); size++; for (const e of this.adj[a]) if (comp[e.to] < 0) { comp[e.to] = c; stack.push(e.to); } }
      sizes.push(size);
    }
    let best = 0; for (let c = 1; c < sizes.length; c++) if (sizes[c] > sizes[best]) best = c;
    this.componentSizes = sizes;
    this.prunedNodes = n - sizes[best];
    if (sizes.length <= 1) return;
    for (let i = 0; i < n; i++) if (comp[i] !== best) { this.nodes[i].dead = true; this.adj[i] = []; }
    for (let i = 0; i < n; i++) { if (this.nodes[i].dead) continue; this.adj[i] = this.adj[i].filter((e) => !this.nodes[e.to].dead); }
    for (const k of Object.keys(this.portalNodes)) if (this.nodes[this.portalNodes[k]].dead) delete this.portalNodes[k];
  }

  _clearStraightAtLevel(ax, ay, az, bx, bz, radius = CLEAR_R) {
    const dist = Math.hypot(bx - ax, bz - az);
    // 0.1 m sampling so thin rail ends / newel corners are never stepped over
    const steps = Math.max(1, Math.ceil(dist / 0.1));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      const f = floorAt(x, z, ay);
      if (!f || Math.abs(f.y - ay) > 0.22 || f.kind === 'stairs') return false;
      if (circleHits(x, z, ay, this.height, radius, this.colliders)) return false;
    }
    return true;
  }

  // Which staircase (if any) a point is standing on: inside its footprint (small pad) and close to
  // the ramp height. A hunter mid-flight must snap to the stair chain when repathing; snapping to a
  // floor node at the bottom/top instead used to send him back down (into the side railing).
  _stairAt(x, y, z) {
    for (const s of STAIRS) {
      if (!inStairRect(s, x, z, 0.25)) continue;
      if (Math.abs(stairY(s, z) - y) < 0.9) return s;
    }
    return null;
  }

  nearestNode(x, y, z, opts = {}) {
    const maxD = opts.maxDist ?? 4.0;
    const preferLevel = opts.level || null;
    const requireLOS = opts.requireWalkable !== false;
    const stair = opts.allowStairs === false ? null : this._stairAt(x, y, z);
    let best = null, bd = 1e9;
    for (const n of this.nodes) {
      if (n.dead) continue;
      if (stair) {
        // On a staircase: the nearest node of that stair chain (ignore the floor-level filter).
        if (n.stair !== stair.id) continue;
      } else {
        if (n.level === 'stairs') continue;
        if (preferLevel && n.level !== preferLevel) continue;
      }
      const dx = n.x - x, dz = n.z - z, dy = n.y - y;
      const d = dx * dx + dz * dz + dy * dy * 2.2;
      if (d > maxD * maxD) continue;
      if (d < bd) { bd = d; best = n; }
    }
    if (best && best.level === 'stairs') return best;
    if (best && requireLOS) {
      // Prefer a node that is directly walkable from (x,z)
      if (this._clearStraightAtLevel(x, y, z, best.x, best.z, 0.2)) return best;
      // fallback: scan nearby for a directly reachable node
      let b2 = null, bd2 = 1e9;
      for (const n of this.nodes) {
        if (n.dead || n.level === 'stairs' || (preferLevel && n.level !== preferLevel)) continue;
        const d = Math.hypot(n.x - x, n.z - z);
        if (d > 2.6 || Math.abs(n.y - y) > 0.6) continue;
        if (d < bd2 && this._clearStraightAtLevel(x, y, z, n.x, n.z, 0.2)) { bd2 = d; b2 = n; }
      }
      if (b2) return b2;
    }
    return best;
  }

  // A* between 3D positions; returns array of {x,y,z} from start (inclusive, snapped) to goal.
  findPath(start, goal, opts = {}) {
    const sLevel = opts.startLevel || null, gLevel = opts.goalLevel || null;
    const sNode = this.nearestNode(start.x, start.y, start.z, { level: sLevel });
    const gNode = this.nearestNode(goal.x, goal.y, goal.z, { level: gLevel });
    if (!sNode || !gNode) return null;
    if (sNode.id === gNode.id) return [{ x: goal.x, y: goal.y, z: goal.z }];
    const nodes = this.nodes;
    const open = new MinHeap();
    const gScore = new Map(), came = new Map(), closed = new Set();
    const h = (n) => Math.hypot(n.x - goal.x, n.y - goal.y, n.z - goal.z);
    gScore.set(sNode.id, 0);
    open.push({ id: sNode.id, f: h(sNode) });
    let found = false;
    while (open.size) {
      const cur = open.pop();
      if (closed.has(cur.id)) continue;
      closed.add(cur.id);
      if (cur.id === gNode.id) { found = true; break; }
      const cg = gScore.get(cur.id);
      for (const e of this.adj[cur.id]) {
        if (closed.has(e.to)) continue;
        const nb = nodes[e.to];
        let w = e.w;
        if (nb.stair && opts.avoidStairs && nb.stair !== opts.allowStair) w *= 1;
        const ng = cg + w;
        if (ng < (gScore.get(e.to) ?? Infinity)) {
          gScore.set(e.to, ng); came.set(e.to, cur.id);
          open.push({ id: e.to, f: ng + h(nb) });
        }
      }
    }
    if (!found) return null;
    const ids = [];
    let c = gNode.id;
    while (c !== undefined) { ids.push(c); c = came.get(c); }
    ids.reverse();
    let pts = ids.map((id) => ({ x: nodes[id].x, y: nodes[id].y, z: nodes[id].z, stair: nodes[id].stair }));
    // string-pull smoothing on flat sections
    pts = this._smooth(pts);
    // replace last with exact goal if it is walkable on same level as last node
    const last = pts[pts.length - 1];
    if (last && Math.abs(last.y - goal.y) < 0.6 && !last.stair) {
      const f = floorAt(goal.x, goal.z, last.y);
      if (f && Math.abs(f.y - last.y) < 0.25 && !circleHits(goal.x, goal.z, last.y, this.height, 0.24, this.colliders)) {
        pts[pts.length - 1] = { x: goal.x, y: goal.y, z: goal.z };
      }
    }
    return pts;
  }

  _smooth(pts) {
    if (pts.length <= 2) return pts;
    const out = [pts[0]];
    let i = 0;
    while (i < pts.length - 1) {
      let j = pts.length - 1;
      for (; j > i + 1; j--) {
        const a = pts[i], b = pts[j];
        if (a.stair || b.stair) continue;
        if (Math.abs(a.y - b.y) > 0.05) continue;
        // Generous clearance: the hunter cuts corners by up to ~0.3 m when a waypoint is
        // accepted, so a smoothed line that only just clears a rail end or wall corner used
        // to jam him (e.g. at the top of the cellar stairs). Require CLEAR_R + 0.17.
        if (this._clearStraightAtLevel(a.x, a.y, a.z, b.x, b.z, SMOOTH_R)) break;
      }
      out.push(pts[j]); i = j;
    }
    return out;
  }

  // Random reachable node for respawn / relocation, optionally filtered
  randomNode(rng, filter = null) {
    const pool = this.nodes.filter((n) => !n.dead && n.level !== 'stairs' && (!filter || filter(n)));
    if (!pool.length) return null;
    return pool[Math.floor(rng() * pool.length)];
  }
  nodeCount() { return this.nodes.length; }
}

// Ray-march LOS test against occluder boxes (walls + closed doors). Origin/target: {x,y,z}.
export function segmentBlocked(ox, oy, oz, tx, ty, tz, occluders, step = 0.16) {
  const dx = tx - ox, dy = ty - oy, dz = tz - oz;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-4) return false;
  const steps = Math.ceil(dist / step);
  for (let i = 1; i < steps; i++) {
    const t = i / steps, x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
    for (const c of occluders) {
      if (c.disabled) continue;
      if (x > c.x1 && x < c.x2 && z > c.z1 && z < c.z2 && y > c.y1 && y < c.y2) return true;
    }
  }
  return false;
}
