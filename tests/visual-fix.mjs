// Visual QA: stairwell ceilings (no ceiling cutting across the stairs) and the new respawn spots.
import { chromium } from 'playwright-core';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const logs = []; page.on('console', (m) => { if (m.type() === 'error') logs.push('[console.error] ' + m.text()); }); page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
await page.goto(process.env.GAME_URL || 'http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready === true || !!window.__bootError, null, { timeout: 180000 });
const G = (fn, arg) => page.evaluate(fn, arg);
await G(() => { document.getElementById('btn-easy').click(); });
await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 60000 });
await page.waitForTimeout(700);
await G(() => { const g = window.__game; g.enemy.aiPaused = true; g.debug.godMode = true; g.keys.clear(); });

const view = async (name, x, y, z, lx, ly, lz, hideHud = true) => {
  const r = await G(([x, y, z, lx, ly, lz]) => {
    const g = window.__game; g.debugTeleport(x, y, z, 0); g.debugLookAt(lx, ly, lz);
    return { at: [+g.player.pos.x.toFixed(2), +g.player.pos.y.toFixed(2), +g.player.pos.z.toFixed(2)] };
  }, [x, y, z, lx, ly, lz]);
  if (hideHud) await G(() => { document.getElementById('hud').style.visibility = 'hidden'; });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `screenshots/${name}.png`, timeout: 120000 });
  if (hideHud) await G(() => { document.getElementById('hud').style.visibility = ''; });
  console.log('shot', name, JSON.stringify(r));
};

const which = process.argv[2] || 'all';
if (which === 'all' || which === 'stairs') {
  // main staircase, mid-way up, looking up toward the top landing / stairwell opening
  await view('fix-main-stairs-up', -3.45, 1.5, 5.4, -3.45, 4.9, 3.3);
  // main staircase bottom looking up the flight
  await view('fix-main-stairs-bottom', -3.45, 0, 8.4, -3.45, 2.4, 3.9);
  // on the landing looking down the stairwell
  await view('fix-main-stairs-down', -3.45, 3.2, 2.7, -3.45, 0.7, 5.2);
  // back staircase mid-way looking up
  await view('fix-back-stairs-up', 1.95, 1.6, -3.6, 1.95, 4.8, -6.3);
  // landing near the back stairs looking north across the opening
  await view('fix-back-stairs-landing', 1.95, 3.2, -7.5, 1.95, 3.0, -0.9);
  // cellar stairs halfway down looking up at the ground-floor ceiling opening
  await view('fix-cellar-stairs-up', -1.95, -1.5, -3.9, -1.95, 3.2, -2.4);
  // basement hall looking up the cellar stairs
  await view('fix-cellar-stairs-bottom', -1.95, -3.0, -8.1, -1.95, 0.6, -1.8);
  // on the cellar stairs looking straight up through the ceiling opening
  await view('fix-cellar-stairs-ceiling', -1.95, -1.5, -3.9, -1.95, 3.2, -3.9);
  // ground floor pantry, standing at the top of the cellar stairs looking down
  await view('fix-cellar-stairs-top', -1.95, 0, -0.15, -1.95, -1.7, -5.6);
  // main staircase: on the stairs looking straight up at the stairwell ceiling
  await view('fix-main-stairs-ceiling', -3.45, 1.6, 5.25, -3.45, 6.2, 5.25);
  // back stairs: on the stairs looking straight up
  await view('fix-back-stairs-ceiling', 1.95, 1.6, -3.9, 1.95, 6.2, -3.9);
}
if (which === 'all' || which === 'respawn') {
  // respawn spots from SPAWN.respawns (what the player sees the moment they wake up)
  await view('fix-respawn-master', -6.6, 3.2, 2.9, -6.6 - Math.sin(-1.249) * 3, 3.2 + 1.5, 2.9 - Math.cos(-1.249) * 3, false);
  await view('fix-respawn-dining', 6.1, 0, 7.6, 6.1 - Math.sin(0.583) * 3, 1.5, 7.6 - Math.cos(0.583) * 3, false);
  await view('fix-respawn-guest', -6.2, 3.2, -0.4, -6.2 - Math.sin(-1.24) * 3, 3.2 + 1.5, -0.4 - Math.cos(-1.24) * 3, false);
  console.log('respawn table:', JSON.stringify(await G(() => window.__game.debugRespawns())));
}
console.log('errors:', JSON.stringify(await G(() => window.__errors)), 'logs:', JSON.stringify(logs.slice(0, 5)));
await browser.close();
