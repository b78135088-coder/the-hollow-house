// Visual QA screenshots: enemy readability (authored FBX look preserved) + rooms.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('[console.error] ' + m.text()); });
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
await page.goto(process.env.GAME_URL || 'http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready === true || !!window.__bootError, null, { timeout: 180000 });
const G = (fn, arg) => page.evaluate(fn, arg);
console.log('authored enemy materials:', JSON.stringify(await G(() => window.__game.enemy.meta.authoredMaterials)));
await page.evaluate(() => document.getElementById('btn-tutorial').click());
try { await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 15000 }); } catch (e) { console.log('start failed', JSON.stringify(await G(() => ({ state: window.__game.state, errs: window.__errors, logs: window.__bootError }))), JSON.stringify(logs)); await browser.close(); process.exit(1); }

// hide HUD occasionally
const shot = async (name, hideHud = false) => {
  await page.evaluate((h) => { document.getElementById('hud').style.visibility = h ? 'hidden' : ''; }, hideHud);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `screenshots/${name}.png`, timeout: 120000 });
  await page.evaluate(() => { document.getElementById('hud').style.visibility = ''; });
  console.log('shot', name);
};

// Scenario A: foyer, enemy 3.2 m in front, just north of the foyer bulb, player looking at him, torch on.
await G(() => {
  const g = window.__game; g.enemy.aiPaused = true; g.keys.clear();
  g.debugTeleport(0.75, 0, 7.2, 0); g.debugLookAt(0.75, 1.15, 4.0);
  g.debugEnemy(0.75, 0, 4.0, 'PATROL'); g.enemy.yaw = 0; g.enemy.group.rotation.y = 0;
});
await page.waitForTimeout(900);
await G(() => { const g = window.__game; g.debugTeleport(0.75, 0, 7.2, 0); g.debugLookAt(0.75, 1.15, 4.0); g.enemy.yaw = 0; g.enemy.group.rotation.y = 0; g.enemy.group.position.set(0.75, 0, 4.0); });
await shot('visual-enemy-foyer-torch', true);

// Scenario B: darker room (living room, torch OFF) — enemy ~3.2 m away, facing the player.
const LIV = { px: -6.0, pz: 7.45, ex: -8.4, ez: 5.0 };
LIV.yaw = Math.atan2(LIV.px - LIV.ex, LIV.pz - LIV.ez); // enemy forward is (sin yaw, cos yaw)
await G((L) => {
  const g = window.__game; g.player.torchOn = false; g.player.torch.visible = false; g.player.torch.intensity = 0;
  g.debugTeleport(L.px, 0, L.pz, 0); g.debugLookAt(L.ex, 1.1, L.ez);
  g.debugEnemy(L.ex, 0, L.ez, 'PATROL'); g.enemy.yaw = L.yaw; g.enemy.group.rotation.y = L.yaw;
}, LIV);
await page.waitForTimeout(900);
await G((L) => {
  const g = window.__game; g.player.torchOn = false; g.player.torch.intensity = 0; g.player.update(0, new Set(), g.house.activeColliders);
  g.debugTeleport(L.px, 0, L.pz, 0); g.debugLookAt(L.ex, 1.1, L.ez);
  g.enemy.yaw = L.yaw; g.enemy.group.rotation.y = L.yaw; g.enemy.group.position.set(L.ex, 0, L.ez);
}, LIV);
await shot('visual-enemy-living-notorch', true);
await G((L) => {
  const g = window.__game; g.player.torchOn = true; g.player.torch.visible = true; g.player.torch.intensity = g.player.torchBase;
  g.debugTeleport(L.px, 0, L.pz, 0); g.debugLookAt(L.ex, 1.1, L.ez);
  g.enemy.yaw = L.yaw; g.enemy.group.rotation.y = L.yaw; g.enemy.group.position.set(L.ex, 0, L.ez);
}, LIV);
await shot('visual-enemy-living-torch', true);

// Scenario C: general atmosphere views (no enemy)
await G(() => { const g = window.__game; g.enemy.group.visible = false; g.player.torchOn = true; g.debugTeleport(0.75, 0, 7.3, Math.PI); });
await shot('visual-foyer-door', false);
await G(() => { const g = window.__game; g.debugTeleport(-6.2, 0, 7.45, 0.7); });
await shot('visual-living', false);
await G(() => { const g = window.__game; g.debugTeleport(1.2, 3.2, 7.35, 0); });
await shot('visual-landing', false);
await G(() => { const g = window.__game; g.debugTeleport(0.3, -3.0, 0.2, Math.PI); });
await shot('visual-basement', false);
console.log('errors:', JSON.stringify(await G(() => window.__errors)), 'logs:', JSON.stringify(logs.slice(0, 5)));
await browser.close();
