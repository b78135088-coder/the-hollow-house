// Structural builder for THE HOLLOW HOUSE: floors, walls, stairs, doors, containers, hiding spots, lights, decor.
import * as THREE from 'three';
import {
  WALLS, DOORS, ROOMS, STAIRS, CONTAINERS, HIDING_SPOTS, BULBS, FOOTPRINT, YARD, LEVEL_Y,
  wallOpenings, levelY, stairY, roomAt,
} from './layout.js';
import { wallTextureFor, floorTexFor, woodTexture, plasterTexture, brickTexture, sidingTexture, metalTexture, fabricTexture, paintingTexture, noteTexture, cloneTiled, cobwebTexture } from './textures.js';
import { addSolid, EXTRA_SOLIDS, buildStaticColliders, makeDoorCollider } from './physics.js';
import { buildProps } from './props.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const FACE = { PX: 0, NX: 1, PY: 2, NY: 3, PZ: 4, NZ: 5 };
const LIT_ROOMS = new Set(['foyer', 'living', 'dining', 'kitchen', 'pantry', 'landing', 'master', 'child', 'study', 'bhall', 'boiler', 'yard']);
const INITIAL_OPEN = new Set(['living_foyer', 'foyer_pantry', 'landing_back', 'back_bath', 'bhall_drying', 'drying_root']);

function splitRect(rect, holes) {
  let pieces = [rect];
  for (const h of holes) {
    const next = [];
    for (const p of pieces) {
      if (h.x2 <= p.x1 || h.x1 >= p.x2 || h.z2 <= p.z1 || h.z1 >= p.z2) { next.push(p); continue; }
      const ix1 = Math.max(p.x1, h.x1), ix2 = Math.min(p.x2, h.x2), iz1 = Math.max(p.z1, h.z1), iz2 = Math.min(p.z2, h.z2);
      if (p.x1 < ix1 - 0.001) next.push({ x1: p.x1, x2: ix1, z1: p.z1, z2: p.z2 });
      if (ix2 < p.x2 - 0.001) next.push({ x1: ix2, x2: p.x2, z1: p.z1, z2: p.z2 });
      if (p.z1 < iz1 - 0.001) next.push({ x1: ix1, x2: ix2, z1: p.z1, z2: iz1 });
      if (iz2 < p.z2 - 0.001) next.push({ x1: ix1, x2: ix2, z1: iz2, z2: p.z2 });
    }
    pieces = next;
  }
  return pieces.filter((p) => p.x2 - p.x1 > 0.02 && p.z2 - p.z1 > 0.02);
}

export class House {
  constructor(scene, quality = 'high') {
    this.scene = scene;
    this.quality = quality;
    this.root = new THREE.Group();
    this.root.name = 'House';
    scene.add(this.root);
    this.doors = {};
    this.containers = {};
    this.hiding = {};
    this.bulbs = [];
    this.lights = [];
    this.cobwebs = [];
    this.time = 0;
    this.staticColliders = [];
    this.activeColliders = [];
    this.lightScale = 1; // bulbs are dimmed to glowing embers in Daylight mode
    // Potato mode: 'focus' keeps only the few fixtures nearest the player alive (giving every
    // other room a single cheap point light) so fragment shaders loop over 3 lights instead of 21.
    this.fixtureGroups = [];
    this.lightMode = 'full';
    this.focusLights = 3;
    this.focusBoost = 1;
    this._focusPos = null;
    this._mats = {};
  }

  mat(key, factory) { if (!this._mats[key]) this._mats[key] = factory(); return this._mats[key]; }
  wood(kind = 'old') { return this.mat('wood_' + kind, () => new THREE.MeshStandardMaterial({ map: cloneTiled(woodTexture(kind), 1, 1), roughness: 0.88, metalness: 0.02 })); }
  darkMetal() { return this.mat('metal_dark', () => new THREE.MeshStandardMaterial({ map: cloneTiled(metalTexture('iron'), 1, 1), roughness: 0.55, metalness: 0.65 })); }
  rustMetal() { return this.mat('metal_rust', () => new THREE.MeshStandardMaterial({ map: cloneTiled(metalTexture('rust'), 1, 1), roughness: 0.8, metalness: 0.35 })); }
  brass() { return this.mat('brass', () => new THREE.MeshStandardMaterial({ color: 0x9c7a3a, roughness: 0.38, metalness: 0.85 })); }
  plaster(tone = 'warm') { return this.mat('plaster_' + tone, () => new THREE.MeshStandardMaterial({ map: cloneTiled(plasterTexture(tone), 1, 1), roughness: 0.96 })); }

  box(w, h, d, mat, x, y, z, parent = this.root, cast = true, recv = true) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = recv; parent.add(m); return m;
  }

  build() {
    EXTRA_SOLIDS.length = 0;
    this._buildFloorsAndCeilings();
    this._buildWalls();
    this._buildStairs();
    this._buildDoors();
    this._buildContainers();
    this._buildHiding();
    this._buildLights();
    this._buildCobwebs();
    this._buildExterior();
    buildProps(this);
    this.staticColliders = buildStaticColliders();
    this._rebuildActiveColliders();
    this._batchStatics();
    return this;
  }

  // Merge all non-animated meshes by material to cut draw calls from thousands to a few dozen.
  _batchStatics() {
    const t0 = performance.now();
    const dynamic = new Set();
    const addDyn = (o) => { if (o) dynamic.add(o); };
    for (const d of Object.values(this.doors)) addDyn(d.hinge);
    for (const c of Object.values(this.containers)) addDyn(c.group);
    for (const h of Object.values(this.hiding)) addDyn(h.group);
    for (const t of Object.values(this.trapMeshes || {})) addDyn(t.group);
    for (const b of this.bulbs) addDyn(b.group);
    const isDyn = (o) => { let p = o; while (p && p !== this.root) { if (dynamic.has(p)) return true; p = p.parent; } return false; };
    this.root.updateWorldMatrix(true, true);
    const invRoot = new THREE.Matrix4().copy(this.root.matrixWorld).invert();
    const buckets = new Map(); const remove = [];
    this.root.traverse((o) => {
      if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh) return;
      if (Array.isArray(o.material) || o.userData.noBatch || isDyn(o)) return;
      const key = o.material.uuid + '|' + (o.castShadow ? 1 : 0) + '|' + (o.receiveShadow ? 1 : 0);
      let b = buckets.get(key);
      if (!b) { b = { material: o.material, cast: o.castShadow, recv: o.receiveShadow, geos: [] }; buckets.set(key, b); }
      let g;
      try { g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); } catch (e) { return; }
      for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
      if (!g.attributes.position) { g.dispose(); return; }
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      const m = new THREE.Matrix4().multiplyMatrices(invRoot, o.matrixWorld);
      g.applyMatrix4(m);
      // drop degenerate triangles (NaN / zero area) so bounds stay finite
      const pa = g.attributes.position.array; let bad = false;
      for (let i = 0; i < pa.length; i++) if (!Number.isFinite(pa[i])) { bad = true; break; }
      if (bad) { g.dispose(); return; }
      b.geos.push(g); remove.push(o);
    });
    for (const o of remove) { if (o.parent) o.parent.remove(o); }
    let merged = 0, failed = 0;
    for (const b of buckets.values()) {
      if (!b.geos.length) continue;
      const geo = mergeGeometries(b.geos, false);
      for (const g of b.geos) g.dispose();
      if (!geo) { failed++; continue; }
      geo.computeBoundingSphere(); geo.computeBoundingBox();
      const mesh = new THREE.Mesh(geo, b.material); mesh.castShadow = b.cast; mesh.receiveShadow = b.recv;
      mesh.name = 'batched_' + merged; mesh.matrixAutoUpdate = false; mesh.userData.noBatch = true;
      this.root.add(mesh); merged++;
    }
    // Merge rigid sub-assemblies inside animated groups (door leaves, container bodies, hide furniture, traps).
    let rigid = 0;
    for (const d of Object.values(this.doors)) {
      if (!d.hinge) continue;
      const ex = new Set(); if (d.padlockGroup) ex.add(d.padlockGroup); for (const p of d.plankGroups || []) ex.add(p);
      rigid += this._mergeRigid(d.hinge, ex, 'door_' + d.def.id);
    }
    for (const c of Object.values(this.containers)) {
      const ex = new Set(); if (c.animated) ex.add(c.animated);
      rigid += this._mergeRigid(c.group, ex, 'cont_' + c.def.id);
    }
    for (const h of Object.values(this.hiding)) {
      const ex = new Set(h.doors || []);
      rigid += this._mergeRigid(h.group, ex, 'hide_' + h.def.id);
    }
    for (const t of Object.values(this.trapMeshes || {})) {
      const ex = new Set([t.base, t.teeth].filter(Boolean));
      rigid += this._mergeRigid(t.group, ex, 'trap_' + t.def.id);
    }
    this.batchStats = { removed: remove.length, merged, failed, rigid, ms: Math.round(performance.now() - t0) };
  }

  _mergeRigid(group, exclude, label) {
    if (!group) return 0;
    group.updateWorldMatrix(true, true);
    const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
    const buckets = new Map(); const remove = [];
    group.traverse((o) => {
      if (o === group || !o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || Array.isArray(o.material)) return;
      let p = o; while (p && p !== group) { if (exclude.has(p)) return; p = p.parent; }
      const key = o.material.uuid + '|' + (o.castShadow ? 1 : 0) + '|' + (o.receiveShadow ? 1 : 0);
      let b = buckets.get(key);
      if (!b) { b = { material: o.material, cast: o.castShadow, recv: o.receiveShadow, geos: [] }; buckets.set(key, b); }
      let g;
      try { g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); } catch (e) { return; }
      for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
      if (!g.attributes.position) { g.dispose(); return; }
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      b.geos.push(g); remove.push(o);
    });
    if (!remove.length) return 0;
    for (const o of remove) if (o.parent) o.parent.remove(o);
    let merged = 0;
    for (const b of buckets.values()) {
      const geo = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false);
      if (b.geos.length > 1) for (const g of b.geos) g.dispose();
      if (!geo) continue;
      geo.computeBoundingSphere(); geo.computeBoundingBox();
      const mesh = new THREE.Mesh(geo, b.material); mesh.castShadow = b.cast; mesh.receiveShadow = b.recv;
      mesh.name = label + '_m' + merged; mesh.userData.noBatch = true;
      group.add(mesh); merged++;
    }
    return merged;
  }

  // ------------------------------------------------------------------ floors
  _floorSurface(roomId) {
    if (['kitchen', 'bath', 'laundry', 'pantry'].includes(roomId)) return 'tile';
    if (['boiler', 'workshop', 'drying', 'cold', 'bhall'].includes(roomId)) return 'concrete';
    if (roomId === 'root') return 'dirt';
    return 'wood';
  }

  _buildFloorsAndCeilings() {
    const holesByLevel = { ground: [], upstairs: [], basement: [] };
    for (const s of STAIRS) if (s.hole) holesByLevel[s.hole.floor].push(s.hole);
    for (const [rid, r] of Object.entries(ROOMS)) {
      if (r.floor === 'yard') continue;
      const lvl = r.floor, y = levelY(lvl);
      const wallH = lvl === 'upstairs' ? 3.0 : 3.2;
      const rect = { x1: r.x1, x2: r.x2, z1: r.z1, z2: r.z2 };
      const pieces = splitRect(rect, holesByLevel[lvl] || []);
      const surf = this._floorSurface(rid);
      for (const p of pieces) {
        const w = p.x2 - p.x1, d = p.z2 - p.z1;
        const tex = cloneTiled(floorTexFor(surf), w / 2.2, d / 2.2);
        const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: surf === 'tile' ? 0.6 : 0.92, metalness: 0, color: 0xd8d2c8 });
        const m = this.box(w, 0.14, d, mat, (p.x1 + p.x2) / 2, y - 0.07, (p.z1 + p.z2) / 2, this.root, false, true);
        m.userData.room = rid;
      }
      // ceiling plane facing down, cut around stairwell holes so the stairs open up instead of
      // punching through a solid ceiling (the ground rooms' ceiling IS the upstairs floor)
      if (lvl !== 'ground' || rid === 'foyer' || rid === 'pantry') {
        const cy = lvl === 'ground' ? LEVEL_Y.upstairs - 0.142 : lvl === 'basement' ? -0.142 : LEVEL_Y.upstairs + 3.0 - 0.004;
        // ground ceiling = underside of the upstairs floor → cut the upstairs stair holes;
        // basement ceiling = underside of the ground floor → cut the cellar stair hole.
        const cHoles = lvl === 'ground' ? holesByLevel.upstairs : lvl === 'basement' ? holesByLevel.ground : [];
        const cpieces = splitRect(rect, cHoles);
        for (const p of cpieces) {
          const w = p.x2 - p.x1, d = p.z2 - p.z1;
          const tex = cloneTiled(plasterTexture('ceiling'), w / 2.6, d / 2.6);
          const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.97, side: THREE.DoubleSide, color: 0xb9b3a6 });
          const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
          m.rotation.x = Math.PI / 2; m.position.set((p.x1 + p.x2) / 2, cy, (p.z1 + p.z2) / 2); m.receiveShadow = true; this.root.add(m);
        }
      }
    }
    // Ground under yard and outside.
    // The terrain plane sits at y = -0.03, inside the ground-floor slab, so where the slab is cut for
    // the cellar stairs it used to close the stairwell back up: walking down the basement stairs you
    // sank through that dirt sheet. Cut every ground-floor stair opening out of the terrain (slightly
    // wider than the slab hole so no lip of dirt pokes into the stairwell; the extra margin hides
    // under the slab). The plane keeps its old 96 x 96 extent and UVs.
    const dirt = cloneTiled(floorTexFor('dirt'), 10, 10);
    const groundMat = new THREE.MeshStandardMaterial({ map: dirt, roughness: 1, color: 0x8f9384 });
    const outerW = 96, outerD = 96, outerZ = -5, seam = 0.06;
    const shape = new THREE.Shape();
    shape.moveTo(-outerW / 2, -outerD / 2); shape.lineTo(outerW / 2, -outerD / 2);
    shape.lineTo(outerW / 2, outerD / 2); shape.lineTo(-outerW / 2, outerD / 2); shape.closePath();
    for (const h of holesByLevel.ground) {
      // Shape space is the plane's local XY before the -90 deg X rotation: world x = shape x,
      // world z = outerZ - shape y.
      const hole = new THREE.Path();
      hole.moveTo(h.x1 - seam, outerZ - (h.z1 - seam));
      hole.lineTo(h.x1 - seam, outerZ - (h.z2 + seam));
      hole.lineTo(h.x2 + seam, outerZ - (h.z2 + seam));
      hole.lineTo(h.x2 + seam, outerZ - (h.z1 - seam));
      hole.closePath();
      shape.holes.push(hole);
    }
    const outerGeo = new THREE.ShapeGeometry(shape);
    const opos = outerGeo.attributes.position, ouv = outerGeo.attributes.uv;
    for (let i = 0; i < opos.count; i++) ouv.setXY(i, opos.getX(i) / outerW + 0.5, opos.getY(i) / outerD + 0.5);
    ouv.needsUpdate = true;
    const outer = new THREE.Mesh(outerGeo, groundMat);
    outer.rotation.x = -Math.PI / 2; outer.position.set(0, -0.03, outerZ); outer.receiveShadow = true; this.root.add(outer);
    // Yard surface (slightly raised)
    const yw = YARD.x2 - YARD.x1, yd = YARD.z2 - YARD.z1;
    const ytex = cloneTiled(floorTexFor('dirt'), yw / 2.4, yd / 2.4);
    const ym = this.box(yw, 0.06, yd, new THREE.MeshStandardMaterial({ map: ytex, roughness: 0.98 }), (YARD.x1 + YARD.x2) / 2, -0.03, (YARD.z1 + YARD.z2) / 2, this.root, false, true);
    ym.userData.room = 'yard';
    // subtle dirt path stones in yard
    const stone = new THREE.MeshStandardMaterial({ color: 0x4a4943, roughness: 0.95 });
    for (let i = 0; i < 5; i++) {
      const s = this.box(0.85 - i * 0.04, 0.03, 0.56, stone, 8.4 + Math.sin(i * 1.3) * 0.2, 0.015, -9.75 - i * 1.6, this.root, false, true);
      s.rotation.y = i * 0.23;
    }
  }

  // ------------------------------------------------------------------- walls
  _wallMat(theme, w, h) {
    const key = `w_${theme}_${w.toFixed(2)}_${h.toFixed(2)}`;
    return this.mat(key, () => new THREE.MeshStandardMaterial({ map: cloneTiled(wallTextureFor(theme), w / 2.6, h / 2.8), roughness: 0.94, color: 0xd6d0c4 }));
  }
  _extMat(theme, w, h, kind = 'siding') {
    const key = `e_${theme}_${kind}_${w.toFixed(2)}_${h.toFixed(2)}`;
    return this.mat(key, () => new THREE.MeshStandardMaterial({ map: cloneTiled(kind === 'brick' ? brickTexture() : sidingTexture(), w / 2.4, h / 2.4), roughness: 0.95, color: 0xc9c4ba }));
  }

  _addWallSeg(w, alongX, fixed, a, b, y0, y1, thick, theme, extFace, kind, winBottom = null, winTop = null) {
    const len = b - a, h = y1 - y0;
    if (len < 0.02 || h < 0.02) return;
    const base = this._wallMat(theme, len, h);
    const ext = extFace !== null ? this._extMat(theme, len, h, kind === 'yard' ? 'brick' : 'siding') : null;
    let mats;
    if (extFace === null) mats = base;
    else if (extFace === FACE.PX || extFace === FACE.NX) mats = [extFace === FACE.PX ? ext : base, extFace === FACE.NX ? ext : base, base, base, base, base];
    else mats = [base, base, base, base, extFace === FACE.PZ ? ext : base, extFace === FACE.NZ ? ext : base];
    if (kind === 'yard') mats = [this._extMat(theme, len, h, 'brick'), this._extMat(theme, len, h, 'brick'), this._extMat(theme, len, h, 'brick'), this._extMat(theme, len, h, 'brick'), this._extMat(theme, len, h, 'brick'), this._extMat(theme, len, h, 'brick')];
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(alongX ? len : thick, h, alongX ? thick : len), mats);
    mesh.position.set(alongX ? (a + b) / 2 : fixed, y0 + h / 2, alongX ? fixed : (a + b) / 2);
    mesh.castShadow = true; mesh.receiveShadow = true;
    this.root.add(mesh);
  }

  _buildWalls() {
    const trimMat = this.wood('dark');
    const glassMat = this.mat('glass', () => new THREE.MeshStandardMaterial({ color: 0x18283a, roughness: 0.12, metalness: 0.25, transparent: true, opacity: 0.42, emissive: 0x16263c, emissiveIntensity: 0.5, side: THREE.DoubleSide }));
    for (const w of WALLS) {
      const [ax, az] = w.a, [bx, bz] = w.b;
      const alongX = Math.abs(bx - ax) > Math.abs(bz - az);
      const lo = alongX ? Math.min(ax, bx) : Math.min(az, bz);
      const hi = alongX ? Math.max(ax, bx) : Math.max(az, bz);
      const fixed = alongX ? az : ax;
      const thick = w.t || 0.16, h = w.h || 3.2, y0 = levelY(w.level);
      // Determine wallpaper theme + exterior face
      let theme = w.theme || null;
      if (!theme) {
        // pick theme from room just inside the wall
        const probe = alongX ? { x: (lo + hi) / 2, z: fixed + (fixed < 0 ? 0.4 : -0.4) } : { x: fixed + (fixed < 0 ? 0.4 : -0.4), z: (lo + hi) / 2 };
        const rid = roomAt(probe.x, probe.z, w.level) || (w.level === 'upstairs' ? 'landing' : 'foyer');
        theme = (ROOMS[rid] && ROOMS[rid].theme) || 'foyer';
      }
      let extFace = null, kind = w.kind || 'int';
      if (w.kind === 'ext') {
        if (alongX) extFace = fixed >= 0 ? FACE.PZ : FACE.NZ;
        else extFace = fixed >= 0 ? FACE.PX : FACE.NX;
      } else if (w.kind === 'yard') kind = 'yard';
      const openings = wallOpenings(w).sort((p, q) => p.a - q.a);
      let cur = lo;
      const emit = (a, b, ya, yb) => this._addWallSeg(w, alongX, fixed, a, b, ya, yb, thick, theme, extFace, kind);
      for (const o of openings) {
        if (o.a > cur) emit(cur, o.a, y0, y0 + h);
        if (o.bottom > 0.05) emit(o.a, o.b, y0, y0 + o.bottom);
        if (o.top < h - 0.05) emit(o.a, o.b, y0 + o.top, y0 + h);
        // frames
        if (o.window) {
          const sill = y0 + o.bottom, top = y0 + o.top, ow = o.b - o.a, oh = top - sill;
          const cx = alongX ? (o.a + o.b) / 2 : fixed, cz = alongX ? fixed : (o.a + o.b) / 2;
          const frameD = thick + 0.07, bar = 0.085;
          const mk = (lenX, lenY, lenZ, px, py, pz) => this.box(lenX, lenY, lenZ, trimMat, px, py, pz, this.root, true, true);
          if (alongX) {
            mk(ow + 0.16, bar, frameD, cx, sill - bar / 2, cz); mk(ow + 0.16, bar, frameD, cx, top + bar / 2, cz);
            mk(bar, oh, frameD, o.a - bar / 2, sill + oh / 2, cz); mk(bar, oh, frameD, o.b + bar / 2, sill + oh / 2, cz);
            mk(0.05, oh, 0.06, cx, sill + oh / 2, cz); mk(ow, 0.05, 0.06, cx, sill + oh * 0.52, cz);
            const glass = new THREE.Mesh(new THREE.PlaneGeometry(ow, oh), glassMat); glass.position.set(cx, sill + oh / 2, cz); this.root.add(glass);
            // occasional boarded window
            const hash = (Math.round(o.a * 13) + w.id.charCodeAt(0)) % 3;
            if (hash === 0 && w.kind === 'ext') {
              for (let k = 0; k < 2; k++) {
                const b = mk(ow + 0.3, 0.14, 0.04, cx, sill + oh * (0.32 + k * 0.36), cz - Math.sign(cz) * (thick / 2 + 0.03));
                b.rotation.z = (k ? -1 : 1) * 0.16;
              }
            }
          } else {
            mk(frameD, bar, ow + 0.16, cx, sill - bar / 2, cz); mk(frameD, bar, ow + 0.16, cx, top + bar / 2, cz);
            mk(frameD, oh, bar, cx, sill + oh / 2, o.a - bar / 2); mk(frameD, oh, bar, cx, sill + oh / 2, o.b + bar / 2);
            mk(0.06, oh, 0.05, cx, sill + oh / 2, cz); mk(0.06, 0.05, ow, cx, sill + oh * 0.52, cz);
            const glass = new THREE.Mesh(new THREE.PlaneGeometry(ow, oh), glassMat); glass.rotation.y = Math.PI / 2; glass.position.set(cx, sill + oh / 2, cz); this.root.add(glass);
            const hash = (Math.round(o.a * 17) + w.id.charCodeAt(0)) % 3;
            if (hash === 0 && w.kind === 'ext') {
              for (let k = 0; k < 2; k++) {
                const b = mk(0.04, 0.14, ow + 0.3, cx - Math.sign(cx) * (thick / 2 + 0.03), sill + oh * (0.32 + k * 0.36), cz);
                b.rotation.x = (k ? -1 : 1) * 0.16;
              }
            }
          }
        } else if (o.door && o.door.kind === 'arch') {
          const jw = 0.1, fh = h;
          if (alongX) {
            this.box(jw, fh, thick + 0.06, trimMat, o.a - jw / 2, y0 + fh / 2, fixed);
            this.box(jw, fh, thick + 0.06, trimMat, o.b + jw / 2, y0 + fh / 2, fixed);
            this.box(o.b - o.a + jw * 2, 0.12, thick + 0.08, trimMat, (o.a + o.b) / 2, y0 + o.top + 0.06, fixed);
          } else {
            this.box(thick + 0.06, fh, jw, trimMat, fixed, y0 + fh / 2, o.a - jw / 2);
            this.box(thick + 0.06, fh, jw, trimMat, fixed, y0 + fh / 2, o.b + jw / 2);
            this.box(thick + 0.08, 0.12, o.b - o.a + jw * 2, trimMat, fixed, y0 + o.top + 0.06, (o.a + o.b) / 2);
          }
        }
        cur = Math.max(cur, o.b);
      }
      if (cur < hi) emit(cur, hi, y0, y0 + h);
    }
  }

  // ------------------------------------------------------------------ stairs
  _beam(p1, p2, thick, mat, parent = this.root) {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    const m = new THREE.Mesh(new THREE.BoxGeometry(thick, thick, len), mat);
    m.position.copy(p1).add(p2).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.normalize());
    m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  }

  _buildStairs() {
    const mat = this.wood('stair');
    const dark = this.wood('dark');
    for (const s of STAIRS) {
      const baseY = Math.min(s.yAtZ1, s.yAtZ2);
      const stepH = Math.abs(s.yAtZ1 - s.yAtZ2) / s.steps;
      const d = (s.z2 - s.z1) / s.steps;
      const w = s.x2 - s.x1, cx = (s.x1 + s.x2) / 2;
      const goingUpNorth = s.yAtZ1 > s.yAtZ2;
      for (let i = 0; i < s.steps; i++) {
        const zc = s.z2 - (i + 0.5) * d;
        const topY = goingUpNorth ? s.yAtZ2 + (i + 1) * stepH : s.yAtZ2 - (i + 1) * stepH;
        // tread
        this.box(w, 0.13, d + 0.03, mat, cx, topY - 0.065, zc, this.root, true, true);
        // riser at front (the side facing downhill)
        this.box(w, stepH, 0.045, dark, cx, topY - stepH / 2, zc + d / 2 - 0.02, this.root, false, true);
      }
      // stringers
      for (const sx of [s.x1 + 0.06, s.x2 - 0.06]) {
        const p1 = new THREE.Vector3(sx, s.yAtZ2 - 0.05, s.z2);
        const p2 = new THREE.Vector3(sx, s.yAtZ1 - 0.05, s.z1);
        this._beam(p1, p2, 0.24, dark);
      }
      // handrails and posts
      const railH = 0.94;
      for (const sx of [s.x1 + 0.03, s.x2 - 0.03]) {
        const p1 = new THREE.Vector3(sx, s.yAtZ2 + railH, s.z2);
        const p2 = new THREE.Vector3(sx, s.yAtZ1 + railH, s.z1);
        this._beam(p1, p2, 0.085, dark);
        const nPosts = 5;
        for (let k = 0; k < nPosts; k++) {
          const t = k / (nPosts - 1);
          const z = s.z2 + (s.z1 - s.z2) * t;
          const y = s.yAtZ2 + (s.yAtZ1 - s.yAtZ2) * t;
          this.box(0.075, railH + 0.12, 0.075, dark, sx, y + (railH + 0.12) / 2, z, this.root, true, true);
        }
        // newel caps at both ends
        for (const [z, y] of [[s.z2, s.yAtZ2], [s.z1, s.yAtZ1]]) {
          this.box(0.13, 1.2, 0.13, mat, sx, y + 0.6, z, this.root, true, true);
          const ball = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), dark); ball.position.set(sx, y + 1.26, z); ball.castShadow = true; this.root.add(ball);
        }
      }
      // under-stair shadow box for main staircase (closed storage look) - only high part stays walkable
      if (s.id === 'main') {
        const zBack = s.z2 - 0.05, zFront = s.z1 + 0.05;
        // side skirt boards following slope
        for (const sx of [s.x1 + 0.02, s.x2 - 0.02]) {
          this._beam(new THREE.Vector3(sx, s.yAtZ2 + 0.55, s.z2), new THREE.Vector3(sx, s.yAtZ1 + 0.55, s.z1), 0.05, dark);
        }
        // dusty storage boxes under stairs
        this.box(0.55, 0.45, 0.5, this.wood('old'), s.x1 + 0.45, 0.24, s.z1 + 0.85);
      }
    }
  }

  // ------------------------------------------------------------------- doors
  _buildDoors() {
    for (const d of DOORS) {
      const y0 = levelY(d.level);
      const hinge = d.kind === 'arch' ? null : new THREE.Group();
      let baseRot = 0;
      if (d.kind !== 'arch') {
        let hx, hz;
        if (d.axis === 'x') { hx = d.x + d.hinge * d.w / 2; hz = d.z; baseRot = d.hinge < 0 ? 0 : Math.PI; }
        else { hx = d.x; hz = d.z + d.hinge * d.w / 2; baseRot = d.hinge < 0 ? -Math.PI / 2 : Math.PI / 2; }
        hinge.position.set(hx, y0, hz); hinge.rotation.y = baseRot; this.root.add(hinge);
        const isMain = d.kind === 'main';
        const leafMat = this.wood(isMain ? 'dark' : 'door');
        const panel = this.box(d.w - 0.07, d.h - 0.07, 0.065, leafMat, d.w / 2, d.h / 2, 0, hinge, true, true);
        // recessed panels
        const inset = this.wood('dark');
        for (const side of [-1, 1]) {
          const zz = side * 0.037;
          this.box(d.w * 0.34, d.h * 0.3, 0.016, inset, d.w * 0.28, d.h * 0.27, zz, hinge, false, false);
          this.box(d.w * 0.34, d.h * 0.3, 0.016, inset, d.w * 0.72, d.h * 0.27, zz, hinge, false, false);
          this.box(d.w * 0.34, d.h * 0.3, 0.016, inset, d.w * 0.28, d.h * 0.7, zz, hinge, false, false);
          this.box(d.w * 0.34, d.h * 0.3, 0.016, inset, d.w * 0.72, d.h * 0.7, zz, hinge, false, false);
          // handles
          const hMat = isMain ? this.rustMetal() : this.brass();
          const knob = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), hMat); knob.position.set(d.w - 0.13, 1.02, zz * 2.3); hinge.add(knob);
          this.box(0.05, 0.16, 0.018, hMat, d.w - 0.13, 1.02, zz * 1.4, hinge, false, false);
          if (d.id === 'yard_door') {
            const plate = this.box(0.09, 0.16, 0.014, this.rustMetal(), d.w - 0.13, 1.02, zz * 1.9, hinge, false, false);
            void plate;
          }
        }
        if (isMain) {
          // heavy crossbars
          for (const yy of [0.55, 1.65]) this.box(d.w - 0.12, 0.11, 0.095, this.rustMetal(), d.w / 2, yy, 0, hinge, true, true);
          this._buildMainDoorHardware(hinge, d);
        }
      }
      const obj = {
        def: d, hinge, baseRot, open: d.kind === 'arch' ? true : INITIAL_OPEN.has(d.id), angle: 0, target: 0,
        locked: d.kind === 'arch' ? false : d.id === 'main' ? true : !!d.locked, collider: makeDoorCollider(d), colliderOn: false,
        swing: d.swing || 1, planks: 3, padlock: true, alarm: true, keypadUnlocked: false,
      };
      obj.target = obj.open ? this._openAngle(d) : 0;
      obj.angle = obj.target;
      if (obj.hinge) obj.hinge.rotation.y = obj.baseRot + obj.angle;
      this.doors[d.id] = obj;
    }
  }

  _openAngle(d) { return d.kind === 'arch' ? 0 : (d.swing || 1) * 1.32; }

  _buildMainDoorHardware(hinge, d) {
    // interior face is local -Z for the main door (hinge at left, local +X points east, local -Z points north/inside)
    const zi = -0.075;
    const iron = this.rustMetal();
    // padlock + hasp
    const lockG = new THREE.Group(); lockG.position.set(d.w - 0.19, 1.14, zi); hinge.add(lockG);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.15, 0.06), iron); body.castShadow = true; lockG.add(body);
    const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.016, 8, 14, Math.PI), iron); shackle.position.y = 0.075; shackle.rotation.y = Math.PI / 2; lockG.add(shackle);
    const hasp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.045, 0.02), iron); hasp.position.set(-0.06, 0.11, 0); lockG.add(hasp);
    this.padlockGroup = lockG;
    // planks across the door
    this.plankGroups = [];
    for (let i = 0; i < 3; i++) {
      const pg = new THREE.Group(); pg.position.set(d.w / 2, 0.78 + i * 0.52, zi - 0.035);
      const pl = new THREE.Mesh(new THREE.BoxGeometry(d.w + 0.34, 0.17, 0.05), this.wood('old'));
      pl.rotation.z = (i % 2 ? -1 : 1) * 0.035; pl.castShadow = true; pg.add(pl);
      for (const sx of [-d.w * 0.36, d.w * 0.36]) {
        const nail = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 6), iron); nail.rotation.x = Math.PI / 2; nail.position.set(sx, 0, -0.035); pg.add(nail);
      }
      hinge.add(pg); this.plankGroups.push(pg);
    }
    // keypad on the wall to the right of the door
    const kpCanvas = this._keypadCanvas(); this.keypadCtx = kpCanvas.getContext('2d'); this.keypadTex = new THREE.CanvasTexture(kpCanvas); this.keypadTex.colorSpace = THREE.SRGBColorSpace;
    const kp = new THREE.Group(); kp.position.set(d.x + 1.36, 1.36, d.z - 0.165); kp.rotation.y = Math.PI; this.root.add(kp);
    this.box(0.3, 0.42, 0.06, this.darkMetal(), 0, 0, 0, kp);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.25), new THREE.MeshBasicMaterial({ map: this.keypadTex })); screen.position.set(0, 0.02, 0.036); kp.add(screen);
    // glow from keypad
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff3b2f })); led.position.set(0.1, 0.16, 0.04); kp.add(led); this.keypadLed = led;
    this.keypadPos = new THREE.Vector3(d.x + 1.36, 1.36, d.z - 0.22);
    // alarm box
    const al = new THREE.Group(); al.position.set(d.x + 2.04, 1.72, d.z - 0.16); this.root.add(al);
    this.box(0.34, 0.26, 0.1, this.rustMetal(), 0, 0, 0, al);
    const alLight = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff2a1a })); alLight.position.set(0.09, 0.04, 0.065); al.add(alLight);
    this.alarmLight = alLight;
    const wireMat = new THREE.MeshBasicMaterial({ color: 0x1a1410 });
    const wire = this.box(0.025, 0.6, 0.025, wireMat, -0.08, 0.38, 0.02, al, false, false);
    wire.rotation.z = 0.12;
    this.alarmPos = new THREE.Vector3(d.x + 2.04, 1.72, d.z - 0.22);
    this.alarmGroup = al;
  }

  _keypadCanvas() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    this._drawKeypad(c.getContext('2d'), '----', '#7dff8a');
    return c;
  }
  _drawKeypad(ctx, display, color) {
    ctx.fillStyle = '#141517'; ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#33363a'; ctx.lineWidth = 6; ctx.strokeRect(8, 8, 240, 240);
    ctx.fillStyle = '#081008'; ctx.fillRect(30, 26, 196, 54);
    ctx.strokeStyle = '#1f2a1f'; ctx.lineWidth = 2; ctx.strokeRect(30, 26, 196, 54);
    ctx.fillStyle = color; ctx.font = 'bold 36px monospace'; ctx.textAlign = 'center'; ctx.fillText(display, 128, 65);
    const labels = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
    for (let i = 0; i < 12; i++) {
      const col = i % 3, row = Math.floor(i / 3), x = 34 + col * 66, y = 96 + row * 42;
      ctx.fillStyle = '#25282b'; ctx.fillRect(x, y, 54, 32);
      ctx.strokeStyle = '#3d4145'; ctx.lineWidth = 2; ctx.strokeRect(x, y, 54, 32);
      ctx.fillStyle = '#b8b29f'; ctx.font = 'bold 20px monospace'; ctx.fillText(labels[i], x + 27, y + 23);
    }
  }
  setKeypadDisplay(text, color = '#7dff8a') { if (this.keypadCtx) { this._drawKeypad(this.keypadCtx, text, color); this.keypadTex.needsUpdate = true; } }
  setPadlock(on) { if (this.padlockGroup) this.padlockGroup.visible = on; }
  setPlanks(n) { this.plankGroups.forEach((g, i) => { g.visible = i < n; }); }
  setAlarmOn(on) { if (this.alarmGroup) this.alarmGroup.visible = on; if (this.alarmLight) this.alarmLight.material.color.setHex(on ? 0xff2a1a : 0x220806); }

  setDoorOpen(id, open, instant = false) {
    const d = this.doors[id]; if (!d || d.def.kind === 'arch') return;
    d.open = open; d.target = open ? this._openAngle(d.def) : 0;
    if (instant) { d.angle = d.target; d.hinge.rotation.y = d.baseRot + d.angle; }
    this._rebuildActiveColliders();
  }
  isDoorOpen(id) { const d = this.doors[id]; return !d || d.open || d.def.kind === 'arch'; }
  _rebuildActiveColliders() {
    this.activeColliders = this.staticColliders.slice();
    for (const d of Object.values(this.doors)) {
      if (d.def.kind === 'arch') continue;
      if (!d.open) this.activeColliders.push(d.collider);
    }
  }

  // --------------------------------------------------------------- containers
  _buildContainers() {
    for (const c of CONTAINERS) this._buildContainer(c);
  }

  _containerDir(c) {
    const r = ROOMS[c.room];
    if (!r) return new THREE.Vector3(0, 0, 1);
    let dx = (r.x1 + r.x2) / 2 - c.x, dz = (r.z1 + r.z2) / 2 - c.z;
    // If a container sits against a wall, push directly away from nearest wall.
    if (c.room === 'yard') { dx = c.x < 6.75 ? 0.3 : -0.6; dz = 1; }
    const l = Math.hypot(dx, dz) || 1;
    return new THREE.Vector3(dx / l, 0, dz / l);
  }

  _buildContainer(c) {
    const y0 = levelY(c.level);
    const g = new THREE.Group(); g.position.set(c.x, y0, c.z); g.rotation.y = c.rot || 0; this.root.add(g);
    const dir = this._containerDir(c);
    const { w, d, h } = c;
    const wood = this.wood(c.kind === 'crate' || c.kind === 'chest' ? 'old' : 'dark');
    const wood2 = this.wood('old');
    const iron = this.rustMetal();
    let animated = null, animType = 'slide';
    const knobs = [];
    const knob = (parent, x, y, z) => {
      const k = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), this.brass()); k.position.set(x, y, z); parent.add(k); knobs.push(k);
    };
    const mkDrawerFront = (y, hh, parent) => {
      const fr = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, hh, 0.035), wood2); fr.position.set(0, y, d / 2 + 0.02); fr.castShadow = true; parent.add(fr);
      knob(fr, 0, 0, 0.035);
    };
    if (['drawer', 'cabinet', 'sideboard', 'desk', 'shelf', 'clock'].includes(c.kind)) {
      this.box(w, h, d, wood, 0, h / 2, 0, g);
      // top slab
      this.box(w + 0.06, 0.05, d + 0.05, wood2, 0, h + 0.025, 0, g);
      // feet
      for (const sx of [-w / 2 + 0.06, w / 2 - 0.06]) for (const sz of [-d / 2 + 0.05, d / 2 - 0.05]) this.box(0.07, 0.08, 0.07, wood, sx, -0.02, sz, g, false, false);
      animated = new THREE.Group(); g.add(animated);
      if (c.kind === 'shelf') {
        // open shelves with dark interior + books
        this.box(w * 0.86, h * 0.86, 0.02, new THREE.MeshStandardMaterial({ color: 0x120e0a, roughness: 1 }), 0, h / 2, d / 2 - 0.015, g, false, false);
        for (let s = 0; s < 4; s++) {
          const sy = 0.18 + s * (h - 0.35) / 3.2;
          this.box(w * 0.88, 0.04, d * 0.9, wood2, 0, sy, d * 0.05, g);
          // book row (static, recessed)
          const n = 4 + ((s * 3 + c.id.length) % 4);
          for (let b = 0; b < n; b++) {
            const bw = 0.035 + ((b * 7) % 3) * 0.012, bh = 0.2 + ((b + s) % 3) * 0.035;
            const col = [0x3b2a22, 0x26322e, 0x3d3424, 0x2a2230][(b + s) % 4];
            this.box(bw, bh, d * 0.55, new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 }), -w * 0.38 + b * 0.06, sy + 0.02 + bh / 2, d * 0.02, g, false, false);
          }
        }
        // top drawer slides out
        const fr = new THREE.Group(); fr.position.set(0, h - 0.11, d / 2 + 0.02); g.add(fr);
        const face = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.14, 0.035), wood2); face.castShadow = true; fr.add(face); knob(face, 0, 0, 0.035);
        animated = fr;
      } else if (c.kind === 'clock') {
        // clock face + pendulum window
        const faceTex = this._clockFace();
        const face = new THREE.Mesh(new THREE.CircleGeometry(0.16, 24), new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.6, emissive: 0x2a2114, emissiveIntensity: 0.35 })); face.position.set(0, h - 0.42, d / 2 + 0.006); g.add(face);
        const win = this.box(w * 0.45, h * 0.42, 0.02, new THREE.MeshStandardMaterial({ color: 0x0a0908, roughness: 0.3 }), 0, h * 0.34, d / 2 + 0.012, g, false, false);
        void win;
        this.box(0.025, 0.35, 0.015, this.brass(), 0, h * 0.38, d / 2 + 0.03, g, false, false);
        const disc = new THREE.Mesh(new THREE.CircleGeometry(0.055, 12), this.brass()); disc.position.set(0, h * 0.28, d / 2 + 0.04); g.add(disc);
        const fr = new THREE.Group(); fr.position.set(0, 0.34, d / 2 + 0.02); g.add(fr);
        const faceD = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, 0.15, 0.035), wood2); fr.add(faceD); knob(faceD, 0, 0, 0.035); animated = fr;
      } else {
        // drawers / doors
        const isDesk = c.kind === 'desk';
        const rows = h > 0.85 ? 3 : 2;
        for (let r = 0; r < rows; r++) {
          const yy = 0.16 + r * ((h - 0.28) / rows) + ((h - 0.28) / rows) * 0.42;
          const hh = (h - 0.3) / rows - 0.05;
          if (r === 0 && !isDesk && c.kind !== 'cabinet' && c.kind !== 'sideboard') {
            animated = new THREE.Group(); animated.position.set(0, yy, d / 2 + 0.02); g.add(animated);
            const fr = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, hh, 0.035), wood2); fr.castShadow = true; animated.add(fr); knob(fr, 0, 0, 0.035);
          } else {
            if (c.kind === 'cabinet' || c.kind === 'sideboard') {
              // two doors for top row, drawer below
              if (r === rows - 1) {
                for (const sx of [-w * 0.21, w * 0.21]) {
                  const dm = this.box(w * 0.4, hh + 0.04, 0.03, wood2, sx, yy, d / 2 + 0.02, g);
                  knob(dm, sx < 0 ? w * 0.15 : -w * 0.15, 0, 0.03);
                }
                continue;
              }
            }
            mkDrawerFront(yy, hh, g);
          }
        }
        if (isDesk) {
          // knee hole dark + chair space; leave body as top drawers only visually
          this.box(w * 0.42, h * 0.55, 0.03, new THREE.MeshStandardMaterial({ color: 0x0d0a08, roughness: 1 }), 0, h * 0.38, d / 2 + 0.018, g, false, false);
        }
      }
    } else if (c.kind === 'fridge') {
      this.box(w, h, d, this.mat('fridge', () => new THREE.MeshStandardMaterial({ map: cloneTiled(metalTexture('iron'), 1, 1), color: 0xc9cdc8, roughness: 0.45, metalness: 0.35 })), 0, h / 2, 0, g);
      animated = new THREE.Group(); animated.position.set(-w / 2 + 0.03, 0, d / 2 + 0.035); g.add(animated); animType = 'swing';
      const door = this.box(w - 0.07, h - 0.1, 0.06, this.mat('fridge2', () => new THREE.MeshStandardMaterial({ map: cloneTiled(metalTexture('iron'), 1, 1), color: 0xbfc3bd, roughness: 0.5, metalness: 0.3 })), (w - 0.07) / 2, h / 2, 0, animated);
      void door;
      const handle = this.box(0.04, 0.55, 0.05, this.darkMetal(), w - 0.15, h * 0.55, 0.06, animated); void handle;
      // freezer line
      this.box(w - 0.06, 0.025, 0.07, this.darkMetal(), 0, h * 0.68, 0.01, g, false, false);
      this.box(w - 0.08, 0.03, 0.015, new THREE.MeshStandardMaterial({ color: 0x161513, roughness: 1 }), 0, h * 0.71, d / 2 + 0.03, g, false, false);
    } else if (c.kind === 'chest') {
      this.box(w, h * 0.78, d, wood, 0, h * 0.39, 0, g);
      for (const sx of [-w * 0.36, w * 0.36]) this.box(0.05, h * 0.8, d + 0.02, iron, sx, h * 0.4, 0, g, false, false);
      const lid = new THREE.Group(); lid.position.set(0, h * 0.78, -d / 2); g.add(lid); animated = lid; animType = 'lid';
      this.box(w + 0.04, 0.1, d + 0.04, wood2, 0, 0.05, d / 2, lid);
      this.box(w * 0.95, 0.03, 0.02, iron, 0, 0.1, d + 0.02, lid, false, false);
      const latch = this.box(0.08, 0.1, 0.03, this.brass(), 0, 0.03, d + 0.035, lid, false, false); void latch;
      this.box(w * 0.88, 0.04, d * 0.86, new THREE.MeshStandardMaterial({ color: 0x0c0a08, roughness: 1 }), 0, h * 0.78, 0.0, g, false, false);
    } else if (c.kind === 'crate') {
      this.box(w, h, d, wood2, 0, h / 2, 0, g);
      for (const sx of [-w / 2 + 0.03, w / 2 - 0.03]) for (const sz of [-d / 2 + 0.03, d / 2 - 0.03]) this.box(0.065, h + 0.02, 0.065, wood, sx, h / 2, sz, g);
      this.box(w + 0.02, 0.06, 0.06, wood, 0, h - 0.04, d / 2 + 0.005, g);
      const lid = new THREE.Group(); lid.position.set(0, h, -d / 2); g.add(lid); animated = lid; animType = 'lid';
      this.box(w + 0.04, 0.05, d + 0.04, wood, 0, 0.025, d / 2, lid);
    } else if (c.kind === 'basket') {
      const mat = this.mat('wicker', () => new THREE.MeshStandardMaterial({ map: cloneTiled(fabricTexture('#5c4a32', 'stripes'), 2, 2), roughness: 1 }));
      this.box(w, h, d, mat, 0, h / 2, 0, g);
      this.box(w * 0.82, 0.04, d * 0.82, new THREE.MeshStandardMaterial({ color: 0x100d0a, roughness: 1 }), 0, h - 0.01, 0, g, false, false);
      animated = new THREE.Group(); g.add(animated); animType = 'none';
    } else {
      // cushion (sofa cushions are part of props; use small box here)
      this.box(w, h, d, this.mat('cushion', () => new THREE.MeshStandardMaterial({ map: cloneTiled(fabricTexture('#3c3038', 'floral'), 1.5, 1.5), roughness: 0.98 })), 0, h / 2, 0, g);
      animated = new THREE.Group(); g.add(animated); animType = 'none';
    }
    // prompt point in front of container toward room centre
    const ext = Math.max(w, d) / 2;
    const pp = new THREE.Vector3(c.x + dir.x * (ext + 0.28), y0 + Math.min(h * 0.78, 1.25), c.z + dir.z * (ext + 0.28));
    const op = new THREE.Vector3(c.x + dir.x * (ext + 0.34), y0 + Math.min(h * 0.86, 1.3), c.z + dir.z * (ext + 0.34));
    if (c.kind === 'basket') op.y = y0 + h * 0.6;
    this.containers[c.id] = {
      def: c, group: g, animated, animType, dir, open: false, amount: 0, promptPos: pp, openPoint: op, knobs,
      center: new THREE.Vector3(c.x, y0 + h / 2, c.z),
    };
  }

  _clockFace() {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128; const x = c.getContext('2d');
    x.fillStyle = '#b8aa88'; x.beginPath(); x.arc(64, 64, 62, 0, 6.3); x.fill();
    x.strokeStyle = '#2a2016'; x.lineWidth = 4; x.stroke();
    x.fillStyle = '#2a2016'; x.font = 'bold 14px Georgia'; x.textAlign = 'center';
    for (let i = 1; i <= 12; i++) { const a = (i / 12) * Math.PI * 2 - Math.PI / 2; x.fillText(String(i), 64 + Math.cos(a) * 46, 64 + Math.sin(a) * 46 + 5); }
    x.strokeStyle = '#1b130c'; x.lineWidth = 4; x.beginPath(); x.moveTo(64, 64); x.lineTo(64, 30); x.stroke();
    x.lineWidth = 3; x.beginPath(); x.moveTo(64, 64); x.lineTo(90, 74); x.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  setContainerOpen(id, open) { const c = this.containers[id]; if (c) c.open = open; }

  // ------------------------------------------------------------ hiding spots
  _buildHiding() {
    for (const s of HIDING_SPOTS) this._buildHideSpot(s);
  }

  _buildHideSpot(s) {
    const y0 = levelY(s.level);
    const g = new THREE.Group(); g.position.set(s.x, y0, s.z); this.root.add(g);
    const doors = [];
    if (s.type === 'bed') {
      const rot = s.rot || 0;
      g.rotation.y = rot;
      const bw = 1.48, bl = 2.08, frameH = 0.5;
      const wood = this.wood('dark'), wood2 = this.wood('old');
      // legs & frame
      for (const sx of [-bw / 2 + 0.07, bw / 2 - 0.07]) for (const sz of [-bl / 2 + 0.07, bl / 2 - 0.07]) this.box(0.11, frameH, 0.11, wood, sx, frameH / 2, sz, g);
      this.box(bw, 0.12, bl, wood, 0, frameH - 0.06, 0, g);
      for (const sx of [-bw / 2 + 0.04, bw / 2 - 0.04]) this.box(0.08, 0.2, bl, wood, sx, frameH - 0.1, 0, g);
      // headboard & footboard
      this.box(bw + 0.08, 1.05, 0.09, wood, 0, 0.52, -bl / 2 - 0.02, g);
      this.box(bw + 0.08, 0.62, 0.09, wood, 0, 0.31, bl / 2 + 0.02, g);
      // mattress
      const mattressMat = this.mat('mattress', () => new THREE.MeshStandardMaterial({ map: cloneTiled(fabricTexture('#8a8272', 'plain'), 2, 2), roughness: 1, color: 0xa8a08e }));
      this.box(bw - 0.12, 0.22, bl - 0.16, mattressMat, 0, frameH + 0.11, 0, g);
      // pillow(s)
      const pilMat = this.mat('pillow', () => new THREE.MeshStandardMaterial({ map: cloneTiled(fabricTexture('#9a9488', 'plain'), 1, 1), roughness: 1 }));
      for (const sx of [-0.34, 0.34]) { const p = this.box(0.58, 0.14, 0.4, pilMat, sx, frameH + 0.29, -bl / 2 + 0.36, g); p.rotation.x = -0.08; }
      // rumpled blanket
      const blanketColor = s.room === 'child' ? '#3f4c56' : s.room === 'guest' ? '#4a3d33' : '#3c2a2c';
      const blMat = this.mat('blanket_' + blanketColor, () => new THREE.MeshStandardMaterial({ map: cloneTiled(fabricTexture(blanketColor, 'floral'), 2, 2), roughness: 1 }));
      const blanket = this.box(bw - 0.08, 0.08, bl * 0.58, blMat, 0, frameH + 0.25, bl * 0.18, g);
      blanket.rotation.x = 0.03;
      const fold = this.box(bw - 0.14, 0.05, 0.32, this.mat('sheet', () => new THREE.MeshStandardMaterial({ color: 0x9a968c, roughness: 1 })), 0, frameH + 0.285, -bl * 0.09, g);
      void fold;
      // hanging dark under-bed skirt so hiding feels enclosed
      this.box(bw, 0.34, 0.03, new THREE.MeshStandardMaterial({ color: 0x0b0a09, roughness: 1 }), 0, 0.24, -bl / 2 + 0.16, g, false, false);
      // solids (bed frame occupies footprint)
      const swap = Math.abs(Math.sin(rot)) > 0.7;
      const hw = (swap ? bl : bw) / 2, hd = (swap ? bw : bl) / 2;
      addSolid(s.x - hw, s.x + hw, s.z - hd, s.z + hd, y0, y0 + frameH + 0.3, s.id);
      // collider for headboard? already included.
      this.hiding[s.id] = { def: s, group: g, doors: [], active: false, enter: new THREE.Vector3(s.enter[0], y0, s.enter[1]) };
    } else {
      // cupboard / wardrobe, opening faces -Z local (doors on local -Z side). Determine facing from def.yaw: camera looks along forward = (-sin yaw, -cos yaw).
      // Local doors should be on the side facing the camera direction. Use yaw = def.yaw: if camera looks west (yaw=PI/2), doors face west (-X), so rotate group +PI/2 (local -Z -> -X).
      const yaw = s.yaw;
      // local -Z after rotation Y=yaw maps to (-sin(yaw)*? ) compute: rotY(yaw) maps (0,0,-1) -> (-sin yaw, 0, -cos yaw) = camera forward. Perfect.
      g.rotation.y = yaw;
      const w = 1.02, h = 2.02, d = 0.66;
      const wood = this.wood('dark'), wood2 = this.wood('old');
      // body shell (back, sides, top, bottom) so interior is hollow
      this.box(w, h, 0.05, wood, 0, h / 2, d / 2 - 0.025, g);
      this.box(0.06, h, d, wood, -w / 2 + 0.03, h / 2, 0, g);
      this.box(0.06, h, d, wood, w / 2 - 0.03, h / 2, 0, g);
      this.box(w, 0.07, d, wood, 0, h - 0.035, 0, g);
      this.box(w, 0.09, d, wood, 0, 0.045, 0, g);
      // crown
      this.box(w + 0.12, 0.09, d + 0.1, wood, 0, h + 0.02, 0, g);
      // shelf inside
      this.box(w - 0.12, 0.04, d - 0.1, wood2, 0, 1.72, 0, g, false, false);
      // doors
      const doorMat = new THREE.MeshStandardMaterial({ map: cloneTiled(woodTexture('door'), 1, 2), roughness: 0.86, transparent: true, opacity: 1 });
      for (const side of [-1, 1]) {
        const pivot = new THREE.Group(); pivot.position.set(side * w / 2, 0, -d / 2 - 0.015); g.add(pivot);
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(w / 2 - 0.025, h - 0.1, 0.04), doorMat); leaf.position.set(-side * (w / 4 - 0.01), h / 2, 0); leaf.castShadow = true; pivot.add(leaf);
        // recessed panel & handle
        const inset = new THREE.Mesh(new THREE.BoxGeometry(w / 2 - 0.16, h * 0.36, 0.012), this.wood('dark')); inset.position.set(-side * (w / 4 - 0.01), h * 0.28, -0.025); pivot.add(inset);
        const inset2 = inset.clone(); inset2.position.y = h * 0.72; pivot.add(inset2);
        const handle = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), this.brass()); handle.position.set(-side * (w / 2 - 0.12), 1.05, -0.045); pivot.add(handle);
        // louver slats so hiding view reads as looking through door
        for (let k = 0; k < 5; k++) {
          const slat = new THREE.Mesh(new THREE.BoxGeometry(w / 2 - 0.18, 0.022, 0.035), wood); slat.position.set(-side * (w / 4 - 0.01), 1.32 + k * 0.075, -0.03); pivot.add(slat);
        }
        doors.push(pivot);
      }
      // hanging coat inside (for atmosphere when doors open)
      this.box(0.5, 0.85, 0.08, new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 1 }), 0.05, 1.2, d / 2 - 0.15, g, false, false);
      // solid collider rotated
      const swap = Math.abs(Math.sin(yaw)) > 0.7;
      const hw = (swap ? d : w) / 2, hd = (swap ? w : d) / 2;
      addSolid(s.x - hw, s.x + hw, s.z - hd, s.z + hd, y0, y0 + h, s.id);
      this.hiding[s.id] = { def: s, group: g, doors, doorMat, active: false, enter: new THREE.Vector3(s.enter[0], y0, s.enter[1]) };
    }
  }

  setHidingActive(id, active) {
    const h = this.hiding[id]; if (!h) return;
    h.active = active;
    if (h.doorMat) {
      h.doorMat.opacity = active ? 0.04 : 1;
      h.doorMat.depthWrite = !active;
      h.doorMat.needsUpdate = true;
      for (const p of h.doors) p.rotation.y = active ? (p.position.x < 0 ? -0.05 : 0.05) : 0;
    }
  }

  // ------------------------------------------------------------------ lights
  _buildLights() {
    const hemi = new THREE.HemisphereLight(0x394a63, 0x1a130d, 0.34); this.scene.add(hemi); this.hemi = hemi;
    const moon = new THREE.DirectionalLight(0x7f97c4, 0.42);
    moon.position.set(13, 19, -13); moon.target.position.set(0, 1, 0); this.scene.add(moon); this.scene.add(moon.target); this.moon = moon;
    const fixtureMat = this.darkMetal();
    for (const b of BULBS) {
      const g = new THREE.Group(); g.position.set(b.x, b.y, b.z); this.root.add(g);
      this.fixtureGroups.push({ group: g, def: b });
      const ceilY = b.y + 0.42;
      this.box(0.025, 0.5, 0.025, new THREE.MeshStandardMaterial({ color: 0x15120e, roughness: 0.9 }), 0, 0.25, 0, g, false, false);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.16, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0x2b251d, roughness: 0.7, metalness: 0.4, side: THREE.DoubleSide })); shade.position.y = 0.06; g.add(shade);
      const bulbMat = new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: new THREE.Color(b.color), emissiveIntensity: 2.2, roughness: 0.3 });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), bulbMat); bulb.position.y = -0.025; g.add(bulb);
      const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.06, 8), fixtureMat); socket.position.y = 0.02; g.add(socket);
      let light = null;
      if (LIT_ROOMS.has(b.room)) {
        light = new THREE.PointLight(b.color, b.intensity, b.dist, 2.0);
        light.position.set(0, -0.02, 0); g.add(light);
        if (this.quality === 'high' && (b.room === 'foyer' || b.room === 'landing')) {
          light.castShadow = true; light.shadow.mapSize.set(512, 512); light.shadow.bias = -0.004; light.shadow.camera.near = 0.15; light.shadow.camera.far = b.dist;
        }
        this.lights.push(light);
      }
      this.bulbs.push({ def: b, group: g, light, bulbMat, phase: Math.random() * 100, flicker: b.flicker || 0, base: b.intensity, baseEmissive: light ? 2.2 : 0.35 });
      if (!light) bulbMat.emissiveIntensity = 0.25;
      void ceilY;
    }
    // small furnace glow in boiler room
    const glow = new THREE.PointLight(0xff6a22, 4.5, 4.6, 2); glow.position.set(-9.6, -1.7, -6.4); this.scene.add(glow);
    this.furnaceLight = glow;
  }

  // ----------------------------------------------------------------- cobwebs
  _buildCobwebs() {
    const mat = new THREE.LineBasicMaterial({ color: 0xb9b9b0, transparent: true, opacity: 0.32 });
    let idx = 0;
    for (const [rid, r] of Object.entries(ROOMS)) {
      if (r.floor === 'yard') continue;
      const y = levelY(r.floor) + (r.floor === 'upstairs' ? 2.88 : 3.02);
      const corners = [
        { x: r.x1 + 0.06, z: r.z1 + 0.06, dx: 1, dz: 1 }, { x: r.x2 - 0.06, z: r.z1 + 0.06, dx: -1, dz: 1 },
        { x: r.x1 + 0.06, z: r.z2 - 0.06, dx: 1, dz: -1 }, { x: r.x2 - 0.06, z: r.z2 - 0.06, dx: -1, dz: -1 },
      ];
      const use = [corners[idx % 4], corners[(idx + 2) % 4]];
      idx++;
      for (const c of use) {
        if ((rid.length + idx + Math.round(c.x)) % 3 === 0) continue;
        const pts = [];
        const n = 5, size = 0.65 + ((idx * 13) % 5) * 0.1;
        const corner = new THREE.Vector3(c.x, y, c.z);
        for (let i = 1; i <= n; i++) {
          const t = i / n, L = size * t;
          pts.push(corner.x, corner.y, corner.z, c.x + c.dx * L, y - 0.06 * t, c.z);
          pts.push(corner.x, corner.y, corner.z, c.x, y - 0.06 * t, c.z + c.dz * L);
          if (i > 1) {
            const tp = (i - 1) / n, Lp = size * tp;
            pts.push(c.x + c.dx * Lp, y - 0.06 * tp, c.z, c.x + c.dx * L, y - 0.06 * t, c.z + c.dz * L * 0.25);
            pts.push(c.x, y - 0.06 * tp, c.z + c.dz * Lp, c.x + c.dx * L * 0.25, y - 0.06 * t, c.z + c.dz * L);
          }
        }
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        const web = new THREE.LineSegments(geo, mat); this.root.add(web); this.cobwebs.push(web);
      }
    }
  }

  // ---------------------------------------------------------------- exterior
  _buildExterior() {
    const stone = new THREE.MeshStandardMaterial({ map: cloneTiled(floorTexFor('concrete'), 2, 1), roughness: 0.95, color: 0xb0aca2 });
    // Wider front porch for the 1.9 m main door (top at y = 0, lower step at y = -0.14).
    this.box(4.6, 0.24, 2.1, stone, 0, -0.12, 10.15, this.root, true, true);
    this.box(5.0, 0.16, 0.62, stone, 0, -0.22, 11.45, this.root, true, true);
    // porch posts + roof
    const wood = this.wood('dark');
    for (const sx of [-2.12, 2.12]) this.box(0.16, 2.88, 0.16, wood, sx, 1.44, 10.9, this.root, true, true);
    this.box(4.7, 0.18, 2.4, this.wood('dark'), 0, 2.88, 10.15, this.root, true, true);
    this.box(4.9, 0.12, 2.6, new THREE.MeshStandardMaterial({ color: 0x1a1816, roughness: 0.9 }), 0, 3.02, 10.15, this.root, true, true);
    // dark sign over the door
    this.box(1.5, 0.3, 0.05, wood, 0, 2.56, 9.17, this.root, false, true);
    // dead vines on facade, flanking the main door
    const vineMat = new THREE.MeshStandardMaterial({ color: 0x1c2014, roughness: 1 });
    for (let i = 0; i < 8; i++) {
      const vx = i < 4 ? -4.1 + i * 0.85 : 1.45 + (i - 4) * 0.85;
      const v = this.box(0.035, 1.2 + (i % 3) * 0.5, 0.035, vineMat, vx, 1.2 + (i % 2) * 0.4, 9.15, this.root, false, false);
      v.rotation.z = (i % 2 ? 1 : -1) * (0.15 + (i % 3) * 0.12);
    }
  }

  // ------------------------------------------------------------------ light budget (potato mode)
  setLightMode(mode, opts = {}) {
    this.lightMode = mode === 'focus' ? 'focus' : 'full';
    if (opts.maxLights !== undefined) this.focusLights = Math.max(1, opts.maxLights | 0);
    if (opts.boost !== undefined) this.focusBoost = opts.boost;
    if (this.lightMode === 'full') {
      for (const f of this.fixtureGroups) f.group.visible = true;
      for (const b of this.bulbs) if (b.light) b.light.visible = true;
      if (this.furnaceLight) this.furnaceLight.visible = true;
      this._focusPos = null;
    } else {
      this._updateFocusLights(this._focusPos || { x: 0.75, y: 0, z: 7.3 });
    }
  }

  _updateFocusLights(focusPos) {
    if (focusPos) this._focusPos = focusPos; else focusPos = this._focusPos;
    if (!focusPos || !this.fixtureGroups.length) return;
    const max = Math.max(1, this.focusLights | 0);
    const fx = focusPos.x, fy = (focusPos.y || 0) + 1.5, fz = focusPos.z;
    const ranked = this._ranked || (this._ranked = []);
    ranked.length = 0;
    for (const f of this.fixtureGroups) {
      const d = f.def, dx = d.x - fx, dz = d.z - fz, dy = (d.y - fy) * 2.2;
      f._d2 = dx * dx + dz * dz + dy * dy;
      f._on = false; ranked.push(f);
    }
    ranked.sort((a, b) => a._d2 - b._d2);
    const mult = this.lightScale * this.focusBoost;
    const bulbByDef = this._bulbByDef || (this._bulbByDef = new Map(this.bulbs.map((b) => [b.def, b])));
    for (let i = 0; i < ranked.length; i++) {
      const f = ranked[i];
      const on = i < max && f._d2 <= 17 * 17;
      if (f.group.visible !== on) f.group.visible = on;
      if (on) { const b = bulbByDef.get(f.def); if (b && b.light) b.light.intensity = b.base * (b.k === undefined ? 1 : b.k) * mult; }
    }
    // The boiler furnace glow is only kept while the player is down near it.
    if (this.furnaceLight) {
      const fx0 = -9.6 - fx, fy0 = -1.7 - fy, fz0 = -6.4 - fz;
      this.furnaceLight.visible = (fx0 * fx0 + fz0 * fz0 + fy0 * fy0) < 12 * 12;
    }
  }

  // ------------------------------------------------------------------ update
  update(dt, elapsed, focusPos = null) {
    this.time = elapsed;
    for (const d of Object.values(this.doors)) {
      if (!d.hinge) continue;
      if (Math.abs(d.angle - d.target) > 0.002) {
        d.angle += (d.target - d.angle) * Math.min(1, dt * 7);
        d.hinge.rotation.y = d.baseRot + d.angle;
      }
    }
    for (const c of Object.values(this.containers)) {
      const target = c.open ? 1 : 0;
      if (Math.abs(c.amount - target) > 0.001) {
        c.amount += (target - c.amount) * Math.min(1, dt * 9);
        if (c.animType === 'slide') c.animated.position.addScaledVector(c.dir, 0);
        if (c.animType === 'slide') {
          // animate in world direction by adjusting group-local coordinates
          const local = c.dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -(c.def.rot || 0));
          // base position was set at construction; recompute each frame from stored base
          if (!c.basePos) c.basePos = c.animated.position.clone().addScaledVector(local, -0.28 * c.amount);
          c.animated.position.copy(c.basePos).addScaledVector(local, 0.28 * c.amount);
        } else if (c.animType === 'lid') c.animated.rotation.x = -1.15 * c.amount;
        else if (c.animType === 'swing') c.animated.rotation.y = -1.25 * c.amount;
      }
    }
    // bulb flicker
    for (const b of this.bulbs) {
      const f = b.flicker;
      let k = 1;
      if (f > 0) {
        const t = elapsed * (7 + f * 20) + b.phase;
        const n = Math.sin(t) * 0.5 + Math.sin(t * 2.7 + 1.3) * 0.3 + Math.sin(t * 0.37) * 0.2;
        k = 1 - f * 0.45 * Math.max(0, n) - (Math.sin(elapsed * 0.7 + b.phase) > 0.985 ? 0.5 : 0);
      }
      b.k = k;
      if (b.light && this.lightMode === 'full') b.light.intensity = b.base * k * this.lightScale;
      b.bulbMat.emissiveIntensity = b.baseEmissive * (0.75 + 0.25 * k) * (0.3 + 0.7 * this.lightScale);
    }
    if (this.furnaceLight) this.furnaceLight.intensity = (3.8 + Math.sin(elapsed * 3.1) * 0.7 + Math.sin(elapsed * 7.7) * 0.35) * this.lightScale * (this.lightMode === 'focus' ? this.focusBoost : 1);
    if (this.alarmLight) this.alarmLight.material.color.setHex(Math.sin(elapsed * 4) > 0 ? 0xff2a1a : 0x5a0c08);
    if (this.keypadLed) this.keypadLed.material.color.setHex(Math.sin(elapsed * 2) > 0 ? 0xff3b2f : 0x50100c);
    if (this.lightMode === 'focus') this._updateFocusLights(focusPos);
  }
}
