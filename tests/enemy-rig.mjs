// Fast enemy-lighting iteration: boots once, captures close-ups in Easy (torch on / off) and Daylight.
import { chromium } from 'playwright-core';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const logs = []; page.on('console', (m) => { if (m.type() === 'error') logs.push('[console.error] ' + m.text()); }); page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
await page.goto(process.env.GAME_URL || 'http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready === true || !!window.__bootError, null, { timeout: 180000 });
const G = (fn, arg) => page.evaluate(fn, arg);
const which = process.argv[2] || 'all';
const start = async (id) => {
  await G((id) => { const g = window.__game; if (g.state !== 'menu') g._enterMenu(); document.getElementById(id === 'day' ? 'btn-day' : 'btn-easy').click(); }, id);
  await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 20000 });
  await page.waitForTimeout(700);
};
const pose = async (px, py, pz, lx, ly, lz, ex, ey, ez, yaw) => {
  await G(([px, py, pz, lx, ly, lz, ex, ey, ez, yaw]) => {
    const g = window.__game; g.enemy.aiPaused = true; g.keys.clear();
    g.debugTeleport(px, py, pz, 0); g.debugLookAt(lx, ly, lz);
    g.debugEnemy(ex, ey, ez, null); g.enemy.yaw = yaw; g.enemy.group.rotation.y = yaw; g.enemy.group.visible = true;
    delete g._badgeText; g._updateUI(true);
  }, [px, py, pz, lx, ly, lz, ex, ey, ez, yaw]);
  await page.waitForTimeout(800);
};
const shot = async (name) => { await G(() => { document.getElementById('hud').style.visibility = 'hidden'; }); await page.waitForTimeout(450); await page.screenshot({ path: `screenshots/${name}.png`, timeout: 120000 }); await G(() => { document.getElementById('hud').style.visibility = ''; }); console.log('shot', name); };
const state = () => G(() => { const g = window.__game, p = g.player, L = g.enemyLights; return { state: g.state, mode: g.modeId, torchOn: p.torchOn, torchVis: p.torch.visible, vmVis: g.vmTorch.visible, rig: { hemi: L.hemi.intensity, key: L.key.intensity, fill: L.fill.intensity, rim: L.rim.intensity }, day: g.isDayMode() }; });

if (which === 'all' || which === 'easy') {
  await start('easy');
  await pose(0.75, 0, 7.2, 0.75, 1.15, 4.0, 0.75, 0, 4.0, 0);
  console.log('easy torch:', JSON.stringify(await state()));
  await shot('rig-easy-torch');
  await G(() => { window.__game.toggleTorch(); });
  await pose(0.75, 0, 7.2, 0.75, 1.15, 4.0, 0.75, 0, 4.0, 0);
  console.log('easy dark:', JSON.stringify(await state()));
  await shot('rig-easy-dark');
}
if (which === 'all' || which === 'day') {
  await start('day');
  console.log('day state:', JSON.stringify(await state()));
  await pose(0.75, 0, 7.2, 0.75, 1.15, 4.0, 0.75, 0, 4.0, 0);
  console.log('day foyer:', JSON.stringify(await state()));
  await shot('rig-day-foyer');
  await pose(-5.0, 0, 5.2, -8.2, 1.1, 5.2, -8.2, 0, 5.2, Math.PI / 2);
  console.log('day living:', JSON.stringify(await state()));
  await shot('rig-day-living');
}
console.log('errors:', JSON.stringify(await G(() => window.__errors)), 'logs:', JSON.stringify(logs.slice(0, 5)));
await browser.close();
