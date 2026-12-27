// Regression test for the basement (cellar) staircase floor bug.
// Usage: node tests/basement-stairs.mjs   (dev server on 127.0.0.1:5173, or GAME_URL)
// The outdoor dirt plane sits at y = -0.03 inside the ground-floor slab, so before the fix it closed
// the cellar stair opening back up and the player walked down "through the floor".
// Checks the terrain cut + stairwell rays in High (desktop) and Potato (phone), and walks down the
// stairs on both with real inputs (W key / touch joystick). All headless.
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL = process.env.GAME_URL || 'http://127.0.0.1:5173/';
const MOBILE_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
const TERRAIN_COLOR = 0x8f9384;
fs.mkdirSync('screenshots', { recursive: true });

const results = [];
let failed = 0;
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail: String(detail).slice(0, 500) });
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -> ' + String(detail).slice(0, 320) : ''}`);
};
const section = (s) => console.log('\n== ' + s + ' ==');

// Cellar stair geometry (src/layout.js): x [-2.92, -0.98], z [-7.2, -0.6], y 0 at z=-0.6 -> -3 at z=-7.2.
const ST = { x1: -2.92, x2: -0.98, z1: -7.2, z2: -0.6, yTop: 0, yBot: -3, steps: 15 };
const stairY = (z) => ST.yTop + (ST.yBot - ST.yTop) * Math.max(0, Math.min(1, (ST.z2 - z) / (ST.z2 - ST.z1)));
const stepTop = (z) => {
  const d = (ST.z2 - ST.z1) / ST.steps, stepH = Math.abs(ST.yBot - ST.yTop) / ST.steps;
  const i = Math.min(ST.steps - 1, Math.max(0, Math.floor((ST.z2 - z) / d)));
  return ST.yTop - (i + 1) * stepH;
};

// In-page helpers -----------------------------------------------------------
// Ray vs every visible mesh in the house (world space, Moller-Trumbore). Returns the nearest hit.
const RAYCAST_FN = `(function (origin, dir) {
  const g = window.__game;
  g.scene.updateMatrixWorld(true);
  const V = g.camera.position.constructor;
  const o = new V(), a = new V(), b = new V(), c = new V(), e1 = new V(), e2 = new V(), pv = new V(), tv = new V(), qv = new V();
  const ox = origin[0], oy = origin[1], oz = origin[2], dx = dir[0], dy = dir[1], dz = dir[2];
  let best = null;
  const tri = (ax, ay, az, bx, by, bz, cx, cy, cz, mesh) => {
    e1.set(bx - ax, by - ay, bz - az); e2.set(cx - ax, cy - ay, cz - az);
    pv.set(dy * e2.z - dz * e2.y, dz * e2.x - dx * e2.z, dx * e2.y - dy * e2.x);
    const det = e1.x * pv.x + e1.y * pv.y + e1.z * pv.z;
    if (det > -1e-8 && det < 1e-8) return;
    const inv = 1 / det;
    tv.set(ox - ax, oy - ay, oz - az);
    const u = (tv.x * pv.x + tv.y * pv.y + tv.z * pv.z) * inv;
    if (u < 0 || u > 1) return;
    qv.set(tv.y * e1.z - tv.z * e1.y, tv.z * e1.x - tv.x * e1.z, tv.x * e1.y - tv.y * e1.x);
    const v = (dx * qv.x + dy * qv.y + dz * qv.z) * inv;
    if (v < 0 || u + v > 1) return;
    const t = (e2.x * qv.x + e2.y * qv.y + e2.z * qv.z) * inv;
    if (t <= 1e-4) return;
    if (!best || t < best.t) best = { t, y: oy + dy * t, x: ox + dx * t, z: oz + dz * t, color: mesh.material && mesh.material.color ? mesh.material.color.getHex() : null, mesh: mesh.name, mat: mesh.material && mesh.material.uuid };
  };
  g.house.root.traverse((m) => {
    if (!m.isMesh || Array.isArray(m.material) || !m.geometry) return;
    let p = m; while (p && p !== g.house.root.parent) { if (!p.visible) return; p = p.parent; }
    const geo = m.geometry, pos = geo.attributes.position; if (!pos) return;
    const mw = m.matrixWorld, idx = geo.index, n = idx ? idx.count : pos.count;
    const get = (i, out) => { out.set(pos.getX(i), pos.getY(i), pos.getZ(i)); if (out.applyMatrix4) out.applyMatrix4(mw); return out; };
    const wv = [new V(), new V(), new V()];
    for (let i = 0; i < n; i += 3) {
      for (let k = 0; k < 3; k++) get(idx ? idx.getX(i + k) : i + k, wv[k]);
      tri(wv[0].x, wv[0].y, wv[0].z, wv[1].x, wv[1].y, wv[1].z, wv[2].x, wv[2].y, wv[2].z, m);
    }
  });
  return best ? { y: +best.y.toFixed(3), x: +best.x.toFixed(3), z: +best.z.toFixed(3), t: +best.t.toFixed(3), color: best.color, hex: best.color != null ? '0x' + best.color.toString(16) : null, mesh: best.mesh } : null;
})`;

// Properties of the terrain / outer-ground mesh (unique material colour 0x8f9384).
const TERRAIN_FN = `(function () {
  const g = window.__game; g.scene.updateMatrixWorld(true);
  let mesh = null;
  g.house.root.traverse((m) => { if (m.isMesh && !Array.isArray(m.material) && m.material && m.material.color && m.material.color.getHex() === ${TERRAIN_COLOR}) mesh = m; });
  if (!mesh) return { found: false };
  const geo = mesh.geometry, pos = geo.attributes.position, uv = geo.attributes.uv, idx = geo.index;
  const mw = mesh.matrixWorld, n = idx ? idx.count : pos.count;
  const wv = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const out = { found: true, tris: Math.floor(n / 3), area: 0, inHole: 0, inStairs: 0, minX: 1e9, maxX: -1e9, minZ: 1e9, maxZ: -1e9, ys: new Set(), uMin: 1e9, uMax: -1e9, vMin: 1e9, vMax: -1e9 };
  const e = mesh.matrixWorld.elements;
  for (let i = 0; i < n; i += 3) {
    for (let k = 0; k < 3; k++) {
      const vi = idx ? idx.getX(i + k) : i + k;
      const x = pos.getX(vi), y = pos.getY(vi), z = pos.getZ(vi);
      const wx = e[0] * x + e[4] * y + e[8] * z + e[12], wy = e[1] * x + e[5] * y + e[9] * z + e[13], wz = e[2] * x + e[6] * y + e[10] * z + e[14];
      wv[k * 3] = wx; wv[k * 3 + 1] = wy; wv[k * 3 + 2] = wz;
      if (i < 600) out.ys.add(+wy.toFixed(3));
    }
    const ax = wv[3] - wv[0], ay = wv[4] - wv[1], az = wv[5] - wv[2], bx = wv[6] - wv[0], by = wv[7] - wv[1], bz = wv[8] - wv[2];
    const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
    out.area += 0.5 * Math.hypot(cx, cy, cz);
    const tx = (wv[0] + wv[3] + wv[6]) / 3, tz = (wv[2] + wv[5] + wv[8]) / 3;
    out.minX = Math.min(out.minX, wv[0], wv[3], wv[6]); out.maxX = Math.max(out.maxX, wv[0], wv[3], wv[6]);
    out.minZ = Math.min(out.minZ, wv[2], wv[5], wv[8]); out.maxZ = Math.max(out.maxZ, wv[2], wv[5], wv[8]);
    // inside the cellar stair opening itself, and inside the wider cut (stair + 0.05 m seam)
    if (tx > -2.92 && tx < -0.98 && tz > -7.2 && tz < -0.6) out.inStairs++;
    if (tx > -2.97 && tx < -0.93 && tz > -7.25 && tz < -0.55) out.inHole++;
  }
  out.ys = [...out.ys];
  if (uv) for (let i = 0; i < uv.count; i++) { out.uMin = Math.min(out.uMin, uv.getX(i)); out.uMax = Math.max(out.uMax, uv.getX(i)); out.vMin = Math.min(out.vMin, uv.getY(i)); out.vMax = Math.max(out.vMax, uv.getY(i)); }
  for (const k of ['area', 'minX', 'maxX', 'minZ', 'maxZ', 'uMin', 'uMax', 'vMin', 'vMax']) out[k] = +out[k].toFixed(3);
  return out;
})`;

// Walk samples (0.1 s cadence) must hug the wooden treads all the way down: never sink below the
// tread surface (the "through the floor" bug), never float above it, y never rises, and the walk
// ends standing on the basement floor.
// Walk samples (0.1 s cadence) must hug the stair ramp all the way down: the physics walks the
// smooth ramp = the tread noses, so the feet must stay on it (never sink below it, never jump
// above it), y must never rise, and the walk ends standing on the basement floor. Before the fix
// the outdoor dirt sheet at y = -0.03 closed the opening the camera passes through here.
function analyzeWalk(samples, final) {
  const onStairs = samples.filter((p) => p.z < -0.62 && p.z > -7.18 && p.floor === 'stairs');
  let monotone = true;
  for (let i = 1; i < samples.length; i++) if (samples[i].y > samples[i - 1].y + 0.005) monotone = false;
  const off = onStairs.filter((p) => p.y < stairY(p.z) - 0.1 || p.y > stairY(p.z) + 0.22).map((p) => ({ ...p, ramp: +stairY(p.z).toFixed(3) }));
  const reached = final.floor === 'basement' && Math.abs(final.y + 3) < 0.02 && final.z < -7.2 && samples[samples.length - 1].floor === 'basement';
  const lowest = Math.min(...samples.map((p) => p.y));
  return { onStairCount: onStairs.length, monotone, off: off.slice(0, 4), offCount: off.length, reached, lowest, first: samples[0], last: samples[samples.length - 1], final };
}

const browser = await chromium.launch({
  executablePath: CHROME, headless: true,
  args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});

const LOW_RAM = () => {
  try { Object.defineProperty(navigator, 'deviceMemory', { get: () => 4, configurable: true }); } catch (e) { /* ignore */ }
  try { Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 4, configurable: true }); } catch (e) { /* ignore */ }
};

const centroid = async (page, sel) => page.evaluate((s) => { const el = document.querySelector(s); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel);

async function stairSweep(page, G) {
  const xs = [-2.6, -1.95, -1.3], zs = [-0.9, -1.5, -2.2, -3.0, -3.9, -4.8, -5.7, -6.6, -7.05];
  return G(({ xs, zs, ST }) => {
    const rc = eval(window.__rcFn);
    const stairY = (z) => ST.yTop + (ST.yBot - ST.yTop) * Math.max(0, Math.min(1, (ST.z2 - z) / (ST.z2 - ST.z1)));
    const stepTop = (z) => { const d = (ST.z2 - ST.z1) / ST.steps, h = Math.abs(ST.yBot - ST.yTop) / ST.steps; const i = Math.min(ST.steps - 1, Math.max(0, Math.floor((ST.z2 - z) / d))); return ST.yTop - (i + 1) * h; };
    const out = { down: [], up: [] };
    for (const z of zs) for (const x of xs) {
      const hit = rc([x, 1.0, z], [0, -1, 0]);
      out.down.push({ x, z, want: +stepTop(z).toFixed(3), ramp: +stairY(z).toFixed(3), hit });
    }
    // from inside the stairwell straight up: must reach the ceilings, never stop on the terrain sheet
    for (const [x, y, z] of [[-1.95, -1.4, -3.9], [-2.5, -2.2, -5.6], [-1.3, -2.6, -6.6]]) out.up.push({ x, y, z, hit: rc([x, y, z], [0, 1, 0]) });
    // the dirt terrain outside the house is still there
    out.outside = [[30, 4, 30], [-35, 4, -30], [0, 4, -38]].map(([x, y, z]) => ({ x, z, hit: rc([x, y, z], [0, -1, 0]) }));
    return out;
  }, { xs, zs, ST });
}

function verifySweep(label, sw, terrain) {
  check(`${label}: terrain mesh still spans the 96 x 96 m surroundings`, terrain.found && Math.abs(terrain.minX + 48) < 0.01 && Math.abs(terrain.maxX - 48) < 0.01 && Math.abs(terrain.minZ + 53) < 0.01 && Math.abs(terrain.maxZ - 43) < 0.01 && terrain.ys.length === 1 && Math.abs(terrain.ys[0] + 0.03) < 0.001 && terrain.uMin === 0 && terrain.uMax === 1 && terrain.vMin === 0 && terrain.vMax === 1, JSON.stringify({ ...terrain, ys: terrain.ys }));
  check(`${label}: terrain has a hole exactly at the cellar stairwell (no terrain triangles inside the stair opening or its 5 cm cut margin)`, terrain.inStairs === 0 && terrain.inHole === 0 && terrain.tris > 2, JSON.stringify({ tris: terrain.tris, inStairs: terrain.inStairs, inHole: terrain.inHole }));
  const wantArea = 96 * 96 - (ST.x2 - ST.x1 + 0.12) * (ST.z2 - ST.z1 + 0.12);
  check(`${label}: terrain area = 96x96 minus the cut-out stair hole (nothing more was removed)`, Math.abs(terrain.area - wantArea) < 0.05, `area=${terrain.area} want=${wantArea.toFixed(2)}`);
  const bad = sw.down.filter((s) => !s.hit || s.hit.color === TERRAIN_COLOR || s.hit.y > s.want + 0.03 || s.hit.y < s.want - 0.08);
  check(`${label}: straight-down rays over 27 points of the stairwell hit the wooden treads (never the dirt sheet)`, bad.length === 0, JSON.stringify(bad.slice(0, 4)));
  check(`${label}: every stairwell column is fully open column-of-sight (no terrain hit at y = -0.03 anywhere)`, sw.down.every((s) => s.hit && Math.abs(s.hit.y + 0.03) > 0.01), JSON.stringify(sw.down.filter((s) => !s.hit || Math.abs(s.hit.y + 0.03) <= 0.01).slice(0, 3)));
  const upBad = sw.up.filter((s) => !s.hit || s.hit.color === TERRAIN_COLOR || s.hit.y < s.y + 2.5);
  check(`${label}: rays fired straight up from inside the stairwell pass through the opening to the ceiling`, upBad.length === 0, JSON.stringify(sw.up));
  check(`${label}: terrain still exists outside the house (3 outside rays hit the dirt at y = -0.03)`, sw.outside.every((s) => s.hit && s.hit.color === TERRAIN_COLOR && Math.abs(s.hit.y + 0.03) < 0.001), JSON.stringify(sw.outside));
}

// ============================================================================ A. desktop PC (High)
section('desktop PC (1280x720, High)');
{
  const logs = [];
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript(LOW_RAM);
  const page = await ctx.newPage();
  await ctx.addInitScript(`window.__rcFn = ${JSON.stringify(RAYCAST_FN)};`);
  page.on('console', (m) => { if (m.type() === 'error') logs.push('[console.error] ' + m.text()); });
  page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
  const t0 = Date.now();
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__ready === true || !!window.__bootError, null, { timeout: 180000 });
  console.log('boot ms', Date.now() - t0, 'bootError', await page.evaluate(() => window.__bootError || null));
  await page.waitForTimeout(500);
  const G = (fn, arg) => page.evaluate(fn, arg);
  check('desktop boots on High', await G(() => window.__game.settings.quality === 'high'));
  await G(() => document.getElementById('btn-easy').click());
  await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 8000 });
  await page.waitForTimeout(300);
  await G(() => { const g = window.__game; g.debug.aiPaused = true; g.debug.godMode = true; });

  const terrain = await G(eval(TERRAIN_FN));
  const sw = await stairSweep(page, G);
  verifySweep('PC', sw, terrain);

  // walk down the cellar stairs with the real W key
  const walk = await G((ST) => {
    const g = window.__game; g.debugTeleport(-1.95, 0, -0.1, 0);
    g.keys.add('KeyW');
    const samples = [];
    for (let i = 0; i < 46; i++) { g.debugAdvance(0.1, 1 / 30); const p = g.player; samples.push({ t: +(0.1 * (i + 1)).toFixed(1), x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(3), z: +p.pos.z.toFixed(2), floor: p.floor }); }
    g.keys.delete('KeyW');
    return { samples, final: g.debugInfo().player };
  }, ST);
  const s = walk.samples;
  const ana = analyzeWalk(s, walk.final);
  const midS = s.find((p) => p.z <= -3.9) || s[0];
  check('PC: holding W from the pantry walks smoothly down the cellar stairs on the treads (0 -> -3, no sinking through the floor)', ana.reached && ana.monotone && ana.onStairCount >= 15 && ana.offCount === 0 && ana.lowest < -2.5 && ana.first.y > -0.25, JSON.stringify({ ...ana, mid: midS }));
  check('PC: the player stays on the stair centreline (no sideways slide off the opening)', s.every((p) => Math.abs(p.x + 1.95) < 0.15), JSON.stringify(s.map((p) => p.x)));

  // screenshots for visual QA
  const shot = async (name, x, y, z, lx, ly, lz) => {
    await G(([x, y, z, lx, ly, lz]) => { const g = window.__game; g.debugTeleport(x, y, z, 0); g.debugLookAt(lx, ly, lz); }, [x, y, z, lx, ly, lz]);
    await page.waitForTimeout(350);
    await page.screenshot({ path: `screenshots/${name}.png` });
  };
  await shot('stairs-fix-pc-top', -1.95, 0, -0.2, -1.95, -1.6, -4.6);
  await shot('stairs-fix-pc-mid', -1.95, -1.5, -3.9, -1.95, -2.8, -6.8);
  await shot('stairs-fix-pc-bottom-up', -1.95, -3, -8.1, -1.95, 0.6, -1.8);

  const errs = await G(() => window.__errors.slice());
  check('PC: no runtime or console errors', errs.length === 0 && logs.length === 0, JSON.stringify({ errs, logs }));
  await ctx.close();
}

// ============================================================================ B. phone (4 GB Android, Potato + touch)
section('4 GB Android phone (390x844, touch, Potato)');
{
  const logs = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: MOBILE_UA });
  await ctx.addInitScript(LOW_RAM);
  await ctx.addInitScript(`window.__rcFn = ${JSON.stringify(RAYCAST_FN)};`);
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') logs.push('[console.error] ' + m.text()); });
  page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
  const t0 = Date.now();
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__ready === true || !!window.__bootError, null, { timeout: 180000 });
  console.log('boot ms', Date.now() - t0, 'bootError', await page.evaluate(() => window.__bootError || null));
  await page.waitForTimeout(500);
  const G = (fn, arg) => page.evaluate(fn, arg);
  check('phone boots on Potato with touch controls', await G(() => { const g = window.__game; return g.settings.quality === 'potato' && !!g.touchUI; }));
  const b = await centroid(page, '#btn-easy');
  await page.touchscreen.tap(b.x, b.y);
  await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 8000 });
  await page.waitForTimeout(300);
  await G(() => { const g = window.__game; g.debug.aiPaused = true; g.debug.godMode = true; });

  const terrain = await G(eval(TERRAIN_FN));
  const sw = await stairSweep(page, G);
  verifySweep('Phone', sw, terrain);
  check('Phone (Potato): house textures are still the half-size set', await G(() => { const w = new Set(); window.__game.house.root.traverse((o) => { if (o.material && o.material.map && o.material.map.image && o.material.map.image.width) w.add(o.material.map.image.width); }); return [...w].sort((a, b) => a - b).join(',') === '128,256'; }));

  // walk down the cellar stairs with the on-screen thumb stick
  await G(() => { const g = window.__game; g.debugTeleport(-1.95, 0, -0.1, 0); g.debugLookAt(-1.95, -1.6, -4.6); g.debugAdvance(0.05, 1 / 60); });
  const cdp = await ctx.newCDPSession(page);
  const base = await centroid(page, '#touch-stick-base');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: base.x, y: base.y, id: 31 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: base.x, y: base.y - 58, id: 31 }] });
  await page.waitForTimeout(120);
  const stick = await G(() => { const t = window.__game.touchUI; return { id: t.joy.id, mv: t.move() }; });
  const samples = [];
  for (let i = 0; i < 46; i++) {
    await G(() => window.__game.debugAdvance(0.1, 1 / 30));
    samples.push(await G(() => { const p = window.__game.player; return { x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(3), z: +p.pos.z.toFixed(2), floor: p.floor }; }));
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(120);
  const final = await G(() => window.__game.debugInfo().player);
  const ana = analyzeWalk(samples, final);
  const midS = samples.find((p) => p.z <= -4.2) || samples[0];
  check('Phone: holding the thumb stick walks smoothly down the cellar stairs on the treads (0 -> -3, no sinking through the floor)', ana.reached && ana.monotone && ana.onStairCount >= 15 && ana.offCount === 0 && ana.lowest < -2.5 && ana.first.y > -0.25, JSON.stringify({ ...ana, mid: midS }));
  check('Phone: the player stays on the stair centreline', samples.every((p) => Math.abs(p.x + 1.95) < 0.15), JSON.stringify(samples.map((p) => p.x)));

  // screenshots: top of the stairs looking down, and bottom looking up
  await G(() => { const g = window.__game; g.debugTeleport(-1.95, 0, -0.2, 0); g.debugLookAt(-1.95, -1.6, -4.6); });
  await page.waitForTimeout(350);
  await page.screenshot({ path: 'screenshots/stairs-fix-phone-top.png' });
  await G(() => { const g = window.__game; g.debugTeleport(-1.95, -3, -8.1, 0); g.debugLookAt(-1.95, 0.6, -1.8); });
  await page.waitForTimeout(350);
  await page.screenshot({ path: 'screenshots/stairs-fix-phone-bottom-up.png' });

  const errs = await G(() => window.__errors.slice());
  check('Phone: no runtime or console errors', errs.length === 0 && logs.length === 0, JSON.stringify({ errs, logs }));
  await ctx.close();
}

await browser.close();
section('summary');
console.log(`TOTAL ${results.length}, PASS ${results.length - failed}, FAIL ${failed}`);
if (failed) process.exit(1);
