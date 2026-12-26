import { chromium } from 'playwright-core';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const logs = []; page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); }); page.on('pageerror', (e) => logs.push('PE ' + e.message));
await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready === true || !!window.__bootError, null, { timeout: 150000 });
await page.evaluate(() => document.getElementById('btn-easy').click());
await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 15000 });
await page.waitForTimeout(1500);
const snap = () => page.evaluate(() => { const g = window.__game; return { state: g.state, t: g.catchInfo ? +g.catchInfo.time.toFixed(3) : null, frames: g.frameCount, fps: +g.fps.toFixed(1), caught: g.caughtCount, day: g.day, errs: window.__errors.length, resp: g.respawning, fadeOn: document.getElementById('fade').classList.contains('on'), jsOn: document.getElementById('fx-jumpscare').classList.contains('on') }; });
console.log('before', JSON.stringify(await snap()));
await page.evaluate(() => { const g = window.__game; g.enemy.grace = 0; g.enemy.danceTimer = 0; g.onCaught('caught'); });
for (let i = 0; i < 14; i++) { await page.waitForTimeout(700); console.log(i, JSON.stringify(await snap())); }
console.log('logs', JSON.stringify(logs.slice(0, 6)));
await browser.close();
