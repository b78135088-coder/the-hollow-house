// Regression test for hunters getting stuck on the staircases (PC web, mobile web and APK all share
// this code). Root cause: NavGraph.nearestNode() skipped stair-chain nodes, so every repath while a
// hunter was mid-flight snapped to a floor node at the bottom/top of the staircase and sent him back
// down — straight into the side railing (CHASE repaths every 0.3 s, so he jammed there). The Man's
// larger 90 kg frame uses the same navigation capsule, so he hit the same wall.
// Checks, for BOTH hunters (Boy + Man) and all three staircases:
//   1. a repath from mid-stair starts on the stair chain and keeps going the same way (no backtrack)
//   2. one planned path followed without repathing reaches the other floor
//   3. chase-style periodic repathing (every 0.3 s) still climbs/descends to the target, never stuck
//   4. a real CHASE update() with the player standing mid-stair catches the player (no rail jam)
// Usage: node tests/enemy-stairs.mjs   (needs the dev server on 127.0.0.1:5173, or GAME_URL)
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL = process.env.GAME_URL || 'http://127.0.0.1:5173/';
fs.mkdirSync('screenshots', { recursive: true });

const results = [];
let failed = 0;
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail: String(detail).slice(0, 600) });
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -> ' + String(detail).slice(0, 340) : ''}`);
};
const section = (s) => console.log('\n== ' + s + ' ==');

// Stair trips (src/layout.js): bottom floor start, top floor goal, mid-stair point, and the reverse.
const TRIPS = [
  { id: 'main', name: 'Grand Staircase', bottom: { x: -3.45, y: 0, z: 8.6 }, top: { x: 0.6, y: 3.2, z: 5.0 }, upGoal: { x: 0.6, y: 3.2, z: 5.0 }, downGoal: { x: 0.75, y: 0, z: 7.3 }, mid: { x: -3.45, y: 1.6, z: 5.3 }, midUpGoal: { x: 0.6, y: 3.2, z: 5.0 }, midDownGoal: { x: 0.75, y: 0, z: 7.3 } },
  { id: 'back', name: 'Back Staircase', bottom: { x: 1.9, y: 0, z: -0.1 }, top: { x: 0.0, y: 3.2, z: -2.5 }, upGoal: { x: 0.0, y: 3.2, z: -2.5 }, downGoal: { x: 1.9, y: 0, z: -0.1 }, mid: { x: 1.96, y: 1.6, z: -3.9 }, midUpGoal: { x: 0.0, y: 3.2, z: -2.5 }, midDownGoal: { x: 1.9, y: 0, z: -0.1 } },
  { id: 'cellar', name: 'Cellar Staircase', bottom: { x: -1.95, y: 0, z: -0.1 }, top: { x: -0.5, y: -3.0, z: -2.0 }, upGoal: { x: -0.5, y: -3.0, z: -2.0 }, downGoal: { x: -1.95, y: 0, z: -0.1 }, mid: { x: -1.95, y: -1.5, z: -3.9 }, midUpGoal: { x: -1.95, y: 0, z: -0.1 }, midDownGoal: { x: -0.5, y: -3.0, z: -2.0 } },
];

const browser = await chromium.launch({
  executablePath: CHROME, headless: true,
  args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('[console.error] ' + m.text()); });
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
const G = (fn, arg) => page.evaluate(fn, arg);

const t0 = Date.now();
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready === true || !!window.__bootError, null, { timeout: 180000 });
console.log('boot ms', Date.now() - t0, 'bootError', await G(() => window.__bootError || null));
await page.waitForTimeout(400);

// In-page simulation helper (runs in the live game): plans paths and follows them with the real
// enemy path follower + real movement capsule + real active colliders.
const INSTALL_FN = `window.__stairTest = (function () {
  function resetEnemy(e, start) {
    e.pos.set(start.x, start.y, start.z);
    e.path = null; e.pathIndex = 0; e.goal = null; e.stuckCount = 0; e.stuckTimer = 0; e.speed = 0; e.targetSpeed = 0;
    e.grace = 0; e.danceTimer = 0;
  }
  function sim(e, start, goal, opt) {
    const speed = opt.speed, seconds = opt.seconds || 18, repathEvery = opt.repathEvery || 0, dt = 1 / 30;
    resetEnemy(e, start);
    e._openDoorsAhead = () => {};
    const origRepath = e._repath.bind(e);
    let repaths = 0, recoverCalls = 0, stuckEvents = 0;
    const origRecover = e._stuckRecover.bind(e);
    e._repath = (...a) => { repaths++; return origRepath(...a); };
    e._stuckRecover = (...a) => { recoverCalls++; return origRecover(...a); };
    e.goal = { x: goal.x, y: goal.y, z: goal.z };
    let repathT = 0;
    if (repathEvery > 0) { e._repath(); repathT = repathEvery; }
    else { e._repath(); repathT = 1e9; }
    const firstPath = e.path ? e.path.map((p) => ({ x: p.x, y: p.y, z: p.z, stair: p.stair || null })) : null;
    let t = 0, arrivedAt = null, maxStuck = 0, maxY = -1e9, minY = 1e9;
    for (let i = 0; i < Math.round(seconds / dt); i++) {
      if (repathEvery > 0 && repathT <= 0) { e.goal = { x: goal.x, y: goal.y, z: goal.z }; e._repath(); repathT = repathEvery; }
      repathT -= dt;
      const arrived = e._followPath(dt, speed);
      t += dt;
      maxStuck = Math.max(maxStuck, e.stuckCount);
      maxY = Math.max(maxY, e.pos.y); minY = Math.min(minY, e.pos.y);
      if (arrived || (Math.hypot(e.pos.x - goal.x, e.pos.z - goal.z) < 0.45 && Math.abs(e.pos.y - goal.y) < 0.35)) { arrivedAt = +t.toFixed(2); break; }
    }
    e._repath = origRepath; e._stuckRecover = origRecover;
    const end = { x: +e.pos.x.toFixed(2), y: +e.pos.y.toFixed(2), z: +e.pos.z.toFixed(2) };
    return { arrivedAt, end, repaths, recoverCalls, maxStuck, maxY: +maxY.toFixed(2), minY: +minY.toFixed(2), firstPath, goalY: goal.y };
  }
  function midRepath(e, start, goal) {
    resetEnemy(e, start);
    e.goal = { x: goal.x, y: goal.y, z: goal.z };
    const ok = e._repath();
    const p = e.path ? e.path.map((q) => ({ x: q.x, y: q.y, z: q.z, stair: q.stair || null })) : null;
    return { ok, path: p };
  }
  return { sim, midRepath };
})();`;
await page.addScriptTag({ content: INSTALL_FN });

async function runSuite(charId, label) {
  section(`${label} — stair navigation (Boy/Man share the same AI + capsule)`);
  const data = await G(({ TRIPS, charId }) => {
    const g = window.__game, e = g.enemy, T = window.__stairTest;
    const speed = g.mode.enemy.chase;
    const R = { char: e.assets.meta.character, modelScale: e.modelScale, speed, mids: {}, single: {}, chase: {} };
    for (const t of TRIPS) {
      const up = T.midRepath(e, t.mid, t.midUpGoal);
      const down = T.midRepath(e, t.mid, t.midDownGoal);
      R.mids[t.id] = { up, down };
      R.single[t.id + '_up'] = T.sim(e, t.bottom, t.upGoal, { speed, seconds: 18, repathEvery: 0 });
      R.single[t.id + '_down'] = T.sim(e, t.top, t.downGoal, { speed, seconds: 18, repathEvery: 0 });
      R.chase[t.id + '_up'] = T.sim(e, t.bottom, t.upGoal, { speed, seconds: 18, repathEvery: 0.3 });
      R.chase[t.id + '_down'] = T.sim(e, t.top, t.downGoal, { speed, seconds: 18, repathEvery: 0.3 });
    }
    return R;
  }, { TRIPS, charId });
  check(`${label}: enemy is character ${charId} (model scale ${data.modelScale})`, data.char === charId, JSON.stringify({ char: data.char, modelScale: data.modelScale, speed: data.speed }));

  for (const t of TRIPS) {
    const m = data.mids[t.id];
    const stairNodes = (p) => (p || []).filter((q) => q.stair === t.id);
    const upP = m.up.path || [], dnP = m.down.path || [];
    const upSn = stairNodes(upP), dnSn = stairNodes(dnP);
    const startOK = (p) => p.length > 0 && p[0].stair === t.id && Math.abs(p[0].y - t.mid.y) < 0.05 && Math.hypot(p[0].x - t.mid.x, p[0].z - t.mid.z) < 0.2;
    const upDirOK = upSn.length >= 2 && upSn.every((q) => q.y >= t.mid.y - 0.05) && upSn[upSn.length - 1].y > upSn[0].y + 0.15;
    const dnDirOK = dnSn.length >= 2 && dnSn.every((q) => q.y <= t.mid.y + 0.05) && dnSn[dnSn.length - 1].y < dnSn[0].y - 0.15;
    const lastUp = upP[upP.length - 1], lastDn = dnP[dnP.length - 1];
    const upEndOK = !!lastUp && Math.abs(lastUp.y - t.midUpGoal.y) < 0.05;
    const dnEndOK = !!lastDn && Math.abs(lastDn.y - t.midDownGoal.y) < 0.05;
    check(`${label} / ${t.name}: repath from mid-stair snaps to the stair chain and plans straight on (no backtrack)`,
      m.up.ok && m.down.ok && startOK(upP) && startOK(dnP) && upDirOK && dnDirOK && upEndOK && dnEndOK,
      JSON.stringify({ upStart: upP[0], upStair: upSn.map((q) => +q.y.toFixed(2)), upLastY: lastUp && lastUp.y, dnStart: dnP[0], dnStair: dnSn.map((q) => +q.y.toFixed(2)), dnLastY: lastDn && lastDn.y }));

    for (const [dir, key, goalY] of [['up', t.id + '_up', t.upGoal.y], ['down', t.id + '_down', t.downGoal.y]]) {
      const s = data.single[key], c = data.chase[key];
      check(`${label} / ${t.name}: ${dir} — one planned path climbs/descends the whole flight and reaches the target floor`,
        s.arrivedAt !== null && Math.abs(s.end.y - goalY) < 0.08 && s.recoverCalls === 0 && s.maxStuck === 0,
        JSON.stringify({ arrivedAt: s.arrivedAt, end: s.end, goalY, stuck: s.maxStuck, recover: s.recoverCalls, repaths: s.repaths }));
      check(`${label} / ${t.name}: ${dir} — chase repath every 0.3 s still reaches the target floor (never jams on the railing)`,
        c.arrivedAt !== null && Math.abs(c.end.y - goalY) < 0.08 && c.recoverCalls === 0 && c.maxStuck === 0,
        JSON.stringify({ arrivedAt: c.arrivedAt, end: c.end, goalY, stuck: c.maxStuck, recover: c.recoverCalls, repaths: c.repaths }));
    }
  }

  // Real CHASE state through the actual update() loop: the player stands mid-flight on the Grand
  // Staircase, the hunter starts at the bottom in the foyer and must climb up and catch him.
  await G(() => {
    const g = window.__game, e = g.enemy;
    g.debug.aiPaused = false; g.debug.godMode = true; g.keys.clear();
    g.debugTeleport(-3.45, 1.6, 5.3, 0);
    g.player.torchOn = false; g.player.update(0, new Set(), g.house.activeColliders);
    g.debugEnemy(-3.45, 0, 8.6, 'CHASE');
    e.yaw = Math.PI; e.awareness = 1; e.lostTimer = 0; e.chaseTimer = 0; e.chaseBest = 99; e.grace = 0; e.danceTimer = 0; e.listenTimer = 0; e.stuckCount = 0; e.stuckTimer = 0; e.catchLock = false;
    e.lastKnownPos.copy(g.player.pos); e.hasLastKnown = true;
    e.goal = { x: g.player.pos.x, y: g.player.pos.y, z: g.player.pos.z }; e.repathTimer = 0;
    const origCaught = g.onCaught.bind(g);
    g.__chaseLog = { catches: 0, maxY: 0, maxStuck: 0, recoverCalls: 0, trace: [] };
    g.onCaught = (reason) => { g.__chaseLog.catches++; return origCaught(reason); };
    const origRecover = e._stuckRecover.bind(e);
    e._stuckRecover = (...a) => { g.__chaseLog.recoverCalls++; return origRecover(...a); };
  });
  const chase = await G(() => {
    const g = window.__game, e = g.enemy, L = g.__chaseLog;
    let t = 0;
    for (let i = 0; i < 90 && L.catches === 0; i++) {
      g.debugAdvance(0.1, 1 / 30);
      t += 0.1;
      L.maxY = Math.max(L.maxY, e.pos.y); L.maxStuck = Math.max(L.maxStuck, e.stuckCount);
      if (i % 5 === 0) L.trace.push({ t: +t.toFixed(1), x: +e.pos.x.toFixed(2), y: +e.pos.y.toFixed(2), z: +e.pos.z.toFixed(2), st: e.state });
    }
    const p = g.player.pos;
    return { catches: L.catches, t: +t.toFixed(2), maxY: +L.maxY.toFixed(2), maxStuck: L.maxStuck, recoverCalls: L.recoverCalls, end: { x: +e.pos.x.toFixed(2), y: +e.pos.y.toFixed(2), z: +e.pos.z.toFixed(2) }, player: { x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2) }, state: g.state, trace: L.trace };
  });
  check(`${label}: real CHASE — hunter at the foot of the Grand Staircase climbs to the player mid-flight and catches him (no rail jam, no stuck recovery)`,
    // godMode makes onCaught() push the hunter back instead of ending the run, so a "catch"
    // here means he actually reached the player part-way up the flight.
    chase.catches > 0 && chase.state === 'playing' && chase.maxY > 0.85 && chase.maxStuck === 0 && chase.recoverCalls === 0,
    JSON.stringify({ catches: chase.catches, t: chase.t, maxY: chase.maxY, maxStuck: chase.maxStuck, recoverCalls: chase.recoverCalls, end: chase.end, player: chase.player, trace: chase.trace.slice(-6) }));
  // restore the real onCaught / stuckRecover for the next character
  await G(() => { const g = window.__game, e = g.enemy; delete g.onCaught; delete e._stuckRecover; g.debug.aiPaused = true; g.__chaseLog = null; });
}

// ============================================================================ Boy (default)
await G(() => window.__game.audio.init());
await G(() => document.getElementById('btn-easy').click());
await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 20000 });
await page.waitForTimeout(300);
await G(() => { const g = window.__game; g.debug.aiPaused = true; g.debug.godMode = true; });
await runSuite(1, 'Boy');

// ============================================================================ Man
await G(() => window.__game._enterMenu());
await page.waitForTimeout(400);
await G(() => document.getElementById('char-2').click());
await page.waitForFunction(() => { const g = window.__game; return g.selectedChar === 2 && !!g.charAssets[2] && !document.getElementById('char-select').classList.contains('loading'); }, null, { timeout: 180000 });
await G(() => { window.__game.audio.init(); document.getElementById('btn-easy').click(); });
await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 20000 });
await page.waitForTimeout(300);
await G(() => { const g = window.__game; g.debug.aiPaused = true; g.debug.godMode = true; });
const manInfo = await G(() => { const g = window.__game, e = g.enemy; let sk = null; e.model.traverse((o) => { if (!sk && o.isSkinnedMesh) sk = o; }); let height = 0; if (sk) { sk.updateWorldMatrix(true, false); sk.geometry.computeBoundingBox(); const b = sk.geometry.boundingBox.clone().applyMatrix4(sk.matrixWorld); height = +(b.max.y - b.min.y).toFixed(3); } return { scale: e.modelScale, height, walkSpeed: +e.baseWalkSpeed.toFixed(3) }; });
check('Man (90 kg frame): loaded at his bigger height before the stair run', manInfo.scale === 1.28 && manInfo.height > 2.14 && manInfo.height < 2.24, JSON.stringify(manInfo));
await runSuite(2, 'Man');

const errs = await G(() => (window.__errors || []).slice());
const realLogs = logs.filter((l) => !/GL Driver Message|ReadPixels/.test(l));
check('no runtime or console errors during the stair sessions', errs.length === 0 && realLogs.length === 0, JSON.stringify({ errs, realLogs: realLogs.slice(0, 4) }));

section('summary');
console.log(`TOTAL ${results.length}, PASS ${results.length - failed}, FAIL ${failed}`);
fs.writeFileSync('screenshots/enemy-stairs-report.json', JSON.stringify({ when: new Date().toISOString(), results }, null, 2));
await browser.close();
process.exit(failed ? 1 : 0);
