import { chromium } from 'playwright-core';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const logs = []; page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
await page.goto(process.env.GAME_URL || 'http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready === true || !!window.__bootError, null, { timeout: 150000 });
await page.evaluate(() => document.getElementById('btn-tutorial').click());
await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 8000 });
const out = await page.evaluate(() => {
  const g = window.__game, THREE = g.camera.position.constructor;
  const res = {};
  const hc = g.house.containers.foyer_drawer;
  res.drawer = { center: hc.center.toArray(), promptPos: hc.promptPos.toArray(), openPoint: hc.openPoint.toArray(), dir: hc.dir.toArray(), def: { x: hc.def.x, z: hc.def.z, rot: hc.def.rot, w: hc.def.w, d: hc.def.d, h: hc.def.h } };
  // place as test does
  const pp = hc.promptPos, len = Math.hypot(pp.x - hc.center.x, pp.z - hc.center.z) || 1;
  const dx = (pp.x - hc.center.x) / len, dz = (pp.z - hc.center.z) / len;
  g.debugTeleport(hc.center.x + dx * (len + 0.65), 0, hc.center.z + dz * (len + 0.65), 0);
  g.debugLookAt(pp.x, pp.y, pp.z);
  res.afterTeleport = { pos: g.player.pos.toArray(), yaw: g.player.yaw, pitch: g.player.pitch, cam: g.camera.position.toArray(), floor: g.player.floor };
  res.scan = g.debugInteract();
  res.posAfterScan = g.player.pos.toArray();
  // compute distances manually to main door
  const eye = g.camera.position; res.eye = eye.toArray();
  const cands = [];
  for (const [id, door] of Object.entries(g.house.doors)) { const d = door.def; if (d.kind === 'arch') continue; cands.push([id, d.kind, Math.hypot(d.x - eye.x, (d.level === 'ground' ? 1.1 : 4.3) - eye.y, d.z - eye.z).toFixed(2)]); }
  res.doorDists = cands;
  // stair sim: manual steps with keys
  g.debugTeleport(-3.45, 0, 8.3, 0); g.keys.clear(); g.keys.add('KeyW'); g.keys.add('ShiftLeft');
  const trace = [];
  for (let i = 0; i < 80; i++) { g.debugAdvance(1 / 30); if (i % 8 === 0) trace.push({ i, x: +g.player.pos.x.toFixed(2), y: +g.player.pos.y.toFixed(2), z: +g.player.pos.z.toFixed(2), floor: g.player.floor }); }
  g.keys.clear(); res.stairTrace = trace;
  // colliders near stair bottom
  res.colsNear = g.house.activeColliders.filter((c) => c.x2 > -4.6 && c.x1 < -2.2 && c.z2 > 7.2 && c.z1 < 8.7).map((c) => ({ id: c.id, kind: c.kind, x: [c.x1, c.x2], z: [c.z1, c.z2], y: [c.y1, c.y2] }));
  res.traps = g.traps ? g.traps.map((t) => ({ id: t.id, x: t.x, z: t.z, r: t.r, sprung: t.sprung })) : null;
  // hide spot data
  res.hide = g.house.hiding.foyer_cupboard ? { enter: g.house.hiding.foyer_cupboard.enter.toArray(), def: g.house.hiding.foyer_cupboard.def } : null;
  return res;
});
console.log(JSON.stringify(out, null, 1));
if (logs.length) console.log(logs.join('\n'));
await browser.close();
