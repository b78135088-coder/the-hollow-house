// Extra runtime checks: enemy opens closed doors while pathing; walk animation rate follows movement speed.
import { chromium } from 'playwright-core';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const logs = []; page.on('pageerror', (e) => logs.push('PE ' + e.message));
await page.goto(process.env.GAME_URL || 'http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready === true || !!window.__bootError, null, { timeout: 180000 });
await page.evaluate(() => document.getElementById('btn-easy').click());
await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 15000 });
await page.waitForTimeout(400);

const door = await page.evaluate(() => {
  const g = window.__game, e = g.enemy;
  g.enemy.aiPaused = false; g.player.torchOn = false;
  // Dining/kitchen door: open floor 1.1 m on the kitchen side and 1.8 m on the dining side in the expanded layout.
  const cand = g.house.doors.dining_kitchen || Object.values(g.house.doors).find((d) => d.def.kind === 'door' && !d.def.exterior && !d.open && !d.locked);
  const d = cand.def, y0 = { ground: 0, upstairs: 3.2, basement: -3 }[d.level];
  const nx = d.axis === 'z' ? 1 : 0, nz = d.axis === 'z' ? 0 : 1;
  const ex = d.x - nx * 1.1, ez = d.z - nz * 1.1;
  g.debugEnemy(ex, y0, ez, 'PATROL');
  e.goal = { x: d.x + nx * 1.8, y: y0, z: d.z + nz * 1.8 };
  if (e._repath) e._repath();
  const trace = [];
  for (let i = 0; i < 6; i++) { g.debugAdvance(0.25); trace.push({ open: cand.open, pos: [+e.pos.x.toFixed(2), +e.pos.z.toFixed(2)], state: e.state }); }
  return { id: d.id, opened: cand.open, trace };
});
console.log('door check:', JSON.stringify(door));

const anim = await page.evaluate(() => {
  const g = window.__game, e = g.enemy;
  // Player waits in the basement; enemy patrols the pantry corridor (clear straight stretch on the ground floor).
  g.debugTeleport(0.2, -3, -2.2, 0); g.player.torchOn = false; g.player.update(0, new Set(), g.house.activeColliders);
  g.debugEnemy(-0.2, 0, -5.0, 'PATROL');
  e.listenTimer = 0; e.grace = 0; e.danceTimer = 0;
  e.goal = { x: 0, y: 0, z: 0.7 };
  if (e._repath) e._repath();
  g.debugAdvance(0.9);
  const patrol = { speed: +e.speed.toFixed(2), ts: +e.walkAction.timeScale.toFixed(2), expected: +(e.speed / e.baseWalkSpeed).toFixed(2), state: e.state, z: +e.pos.z.toFixed(2), pathLen: e.path ? e.path.length : 0 };
  // Chase: player steps into the south end of the corridor, 4 m away and in plain view.
  g.debugTeleport(0, 0, 0.55, 0); g.player.torchOn = true; g.player.update(0, new Set(), g.house.activeColliders);
  e.grace = 0; e.danceTimer = 0; e.listenTimer = 0;
  const ez = Math.max(-4.2, Math.min(patrol.z - 0.2, -3.4));
  g.debugEnemy(0, 0, ez, 'CHASE'); e.hasLOS = true; e.lostTimer = 0;
  e.goal = { x: 0, y: 0, z: 0.55 }; if (e._repath) e._repath();
  g.debugAdvance(0.9);
  const chase = { speed: +e.speed.toFixed(2), ts: +e.walkAction.timeScale.toFixed(2), expected: +(e.speed / e.baseWalkSpeed).toFixed(2), state: e.state, z: +e.pos.z.toFixed(2), dist: +e.distToPlayer.toFixed(2) };
  return { patrol, chase, baseWalkSpeed: e.baseWalkSpeed, cfg: g.mode.enemy };
});
console.log('anim check:', JSON.stringify(anim));
const yard = await page.evaluate(() => {
  const g = window.__game;
  g.debugEnemy(-6.5, -3, 4.0, 'LISTEN'); g.enemy.aiPaused = true;
  // Expanded kitchen (8.4, -7.6) facing the garden door at (8.4, -9).
  g.debugTeleport(8.4, 0, -7.6, 0); g.debugLookAt(8.4, 1.2, -9.0);
  g.hand = null; g.ui.setHand(null, null);
  const noKey = g.debugInteract();
  g.debugGive('rusty_key'); g.debugLookAt(8.4, 1.2, -9.0);
  const unlock = g.debugInteract();
  const lockedNow = g.house.doors.yard_door.locked;
  g.debugLookAt(8.4, 1.2, -9.0);
  const open = g.debugInteract();
  const isOpen = g.house.doors.yard_door.open;
  g.debugTeleport(8.4, 0, -7.6, 0); g.debugLookAt(8.4, 1.5, -11.4); g.keys.clear();
  return { noKey, unlock, lockedNow, open, isOpen, hand: g.hand };
});
await page.keyboard.down('KeyW');
await page.evaluate(() => window.__game.debugAdvance(2.4));
await page.keyboard.up('KeyW');
const yardPos = await page.evaluate(() => ({ x: +window.__game.player.pos.x.toFixed(2), y: +window.__game.player.pos.y.toFixed(2), z: +window.__game.player.pos.z.toFixed(2), floor: window.__game.player.floor, room: window.__game.debugInfo().room }));
console.log('yard check:', JSON.stringify({ yard, yardPos }));
const okYard = yard.noKey && yard.noKey.type === 'yarddoor' && yard.lockedNow === false && yard.hand === null && yard.isOpen === true && yardPos.z < -11.5 && Math.abs(yardPos.y) < 0.05;
const okDoor = door.opened === true;
const okAnim = anim.chase.speed > anim.patrol.speed && Math.abs(anim.chase.ts - anim.chase.expected) < 0.05 && anim.chase.ts > anim.patrol.ts;
console.log(okYard ? 'PASS garden door unlocks with rusty key and player walks into the yard' : 'FAIL garden door / yard');
console.log(okDoor ? 'PASS enemy opens closed doors' : 'FAIL enemy opens closed doors');
console.log(okAnim ? 'PASS walk animation speeds up with movement speed' : 'FAIL walk animation speeds up with movement speed');
console.log('errors', JSON.stringify(await page.evaluate(() => window.__errors)), JSON.stringify(logs));
await browser.close();
process.exit(okDoor && okAnim && okYard ? 0 : 1);
