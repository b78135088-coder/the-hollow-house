import { chromium } from 'playwright-core';
import fs from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL = process.env.GAME_URL || 'http://127.0.0.1:5173/';
fs.mkdirSync('screenshots', { recursive: true });

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1400, height: 800 } });
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}\n${e.stack || ''}`));
const t0 = Date.now();
await page.goto(URL, { waitUntil: 'domcontentloaded' });
try {
  await page.waitForFunction(() => window.__ready === true || !!window.__bootError, null, { timeout: 120000 });
} catch (e) { logs.push('WAIT ERROR: ' + e.message); }
console.log('load ms', Date.now() - t0);
const fatal = await page.evaluate(() => { const f = document.getElementById('fatal'); return f && !f.classList.contains('hidden') ? f.textContent : null; });
if (fatal) console.log('FATAL:', fatal.slice(0, 3000));
await page.waitForTimeout(1200);
await page.screenshot({ path: 'screenshots/smoke-menu.png' });
let info = await page.evaluate(() => (window.__game ? { state: window.__game.state, info: window.__game.debugInfo(), errs: window.__errors, meta: window.__game.assets && window.__game.assets.meta } : null));
console.log('META', JSON.stringify({ timing: info && info.meta && info.meta.timing, loadMs: info && info.meta && info.meta.loadMs, walk: info && info.meta && info.meta.walk, dance: info && info.meta && info.meta.dance, posTracks: info && info.meta && info.meta.posTracks }));
const nanScan = await page.evaluate(() => {
  const out = []; const g = window.__game;
  const scan = (root, label) => { if (!root) return; root.traverse((o) => { const pa = o.geometry && o.geometry.attributes && o.geometry.attributes.position; if (!pa) return; let bad = 0; for (let i = 0; i < pa.array.length; i++) if (!Number.isFinite(pa.array[i])) bad++; if (bad) out.push({ label, name: o.name, type: o.type, bad, total: pa.count, parent: o.parent && o.parent.name, pos: o.position.toArray().map((v) => +v.toFixed(2)) }); }); };
  scan(g.house && g.house.root, 'house'); scan(g.enemy && g.enemy.group, 'enemy');
  return { bad: out.length, sample: out.slice(0, 12) };
});
console.log('NAN', JSON.stringify(nanScan));
const report = { logs };
if (info && info.state === 'menu') {
  await page.click('#btn-tutorial');
  await page.waitForTimeout(2500);
  info = await page.evaluate(() => ({ state: window.__game.state, info: window.__game.debugInfo(), errs: window.__errors }));
  console.log('PLAY', JSON.stringify(info));
  await page.screenshot({ path: 'screenshots/smoke-tutorial.png' });
  await page.waitForTimeout(4000);
  info = await page.evaluate(() => ({ state: window.__game.state, info: window.__game.debugInfo(), errs: window.__errors }));
  console.log('PLAY+4s', JSON.stringify(info));
  await page.screenshot({ path: 'screenshots/smoke-tutorial2.png' });
  report.play = info;
}
report.nan = nanScan;
fs.writeFileSync('screenshots/smoke-report.json', JSON.stringify(report, null, 2));
fs.writeFileSync('screenshots/smoke-logs.txt', logs.join('\n'));
console.log('LOGS (' + logs.length + '):\n' + logs.slice(0, 8).join('\n').slice(0, 3000));
await browser.close();
