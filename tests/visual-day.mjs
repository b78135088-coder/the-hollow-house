// Visual + behaviour QA for the Daylight mode (lit rooms, no torch, enemy true-tone pass in daylight).
import { chromium } from 'playwright-core';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const logs = []; page.on('console', (m) => { if (m.type() === 'error') logs.push('[console.error] ' + m.text()); }); page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
await page.goto(process.env.GAME_URL || 'http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready === true || !!window.__bootError, null, { timeout: 180000 });
const G = (fn, arg) => page.evaluate(fn, arg);
await page.screenshot({ path: 'screenshots/day-menu.png', timeout: 120000 });
console.log('shot day-menu');
await page.evaluate(() => document.getElementById('btn-day').click());
await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 20000 });
await page.waitForTimeout(1200);
const st = await G(() => { const g = window.__game; return { mode: g.modeId, daylight: g.isDayMode(), torch: g.player.torchOn, badge: document.getElementById('hud-mode').textContent, torchLbl: document.getElementById('status-torch').textContent, uses: String(g.deviceUsesLeft), days: g.mode.days, bg: g.scene.background.getHexString(), hemi: g.house.hemi.intensity, sun: g.house.moon.intensity, lightScale: g.house.lightScale, exposure: +g.renderer.toneMappingExposure.toFixed(3), bodyClass: document.body.className, errs: window.__errors.length }; });
console.log('day state:', JSON.stringify(st));
// F must not enable the torch in Daylight
await G(() => window.__game.toggleTorch());
const afterF = await G(() => ({ torch: window.__game.player.torchOn, vmTorch: window.__game.vmTorch ? window.__game.vmTorch.visible : null, torchLight: window.__game.player.torch.visible }));
console.log('after toggleTorch:', JSON.stringify(afterF));

// Freeze gameplay and set a clean first-person view.
const view = async (px, py, pz, lx, ly, lz, enemy, hideEnemy) => {
  await G(([px, py, pz, lx, ly, lz, enemy, hideEnemy]) => {
    const g = window.__game; g.enemy.aiPaused = true; g.debug.godMode = true; g.keys.clear();
    g.debugTeleport(px, py, pz, 0); g.debugLookAt(lx, ly, lz);
    if (enemy) { g.debugEnemy(enemy[0], enemy[1], enemy[2], 'PATROL'); g.enemy.yaw = 0; g.enemy.group.rotation.y = 0; g.enemy.group.visible = true; }
    else { g.enemy.group.visible = !hideEnemy; }
  }, [px, py, pz, lx, ly, lz, enemy || null, !!hideEnemy]);
  await page.waitForTimeout(700);
};
const shot = async (name, hideHud = false) => {
  await G((h) => { document.getElementById('hud').style.visibility = h ? 'hidden' : ''; }, hideHud);
  await page.waitForTimeout(450);
  await page.screenshot({ path: `screenshots/${name}.png`, timeout: 120000 });
  await G(() => { document.getElementById('hud').style.visibility = ''; });
  console.log('shot', name);
};
// The enemy is frozen for repeatable screenshots: re-assert its pose after the frame settles.
const enemyAt = async (x, y, z, yaw = 0) => G(([x, y, z, yaw]) => { const g = window.__game; g.debugEnemy(x, y, z, null); g.enemy.yaw = yaw; g.enemy.group.rotation.y = yaw; }, [x, y, z, yaw]);

// Rooms without the enemy in frame (he waits out of sight in the boiler room)
const NO_ENEMY = [-5.0, -3.0, -4.5];
await view(0.75, 0, 7.3, 0.75, 1.35, 0.0, NO_ENEMY); await shot('day-foyer-door');
await view(-5.0, 0, 5.2, -8.2, 1.1, 5.2, NO_ENEMY); await shot('day-living');
await view(8.4, 0, 0.45, 8.4, 1.15, -5.4, NO_ENEMY); await shot('day-kitchen');
await view(1.2, 3.2, 7.35, 1.2, 4.2, 1.5, NO_ENEMY); await shot('day-landing');
await view(0.6, -3.0, 1.7, -1.4, -1.9, -5.0, NO_ENEMY); await shot('day-basement');
await view(8.4, 0, -10.6, 5.0, 1.3, -16.0, NO_ENEMY); await shot('day-yard');
await view(5.6, 0, -14.6, 7.8, 1.7, -9.0, NO_ENEMY); await shot('day-yard-house');

// Enemy in daylight: foyer, 3.2 m ahead, facing the player
await view(0.75, 0, 7.2, 0.75, 1.15, 4.0, [0.75, 0, 4.0]); await enemyAt(0.75, 0, 4.0, 0); await page.waitForTimeout(500); await shot('day-enemy-foyer', true);
// Enemy in daylight: living room, 3.2 m ahead under the room bulb, facing the player (yaw = atan2(3.2, 0) = PI/2)
await view(-5.0, 0, 5.2, -8.2, 1.1, 5.2, [-8.2, 0, 5.2]); await enemyAt(-8.2, 0, 5.2, Math.PI / 2); await page.waitForTimeout(500); await shot('day-enemy-living', true);
// Enemy in daylight: basement hall, 3 m ahead in the open corridor
await view(0.8, -3.0, 1.3, 0.8, -1.75, -1.7, [0.8, -3.0, -1.7]); await enemyAt(0.8, -3.0, -1.7, 0); await page.waitForTimeout(500); await shot('day-enemy-basement', true);

console.log('errors:', JSON.stringify(await G(() => window.__errors)), 'logs:', JSON.stringify(logs.slice(0, 5)));
await browser.close();
