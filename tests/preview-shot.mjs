import { chromium } from 'playwright-core';
import fs from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1400, height: 800 } });
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
await page.goto('http://127.0.0.1:5173/preview.html', { waitUntil: 'domcontentloaded' });
try {
  await page.waitForFunction(() => window.__preview && (window.__preview.ready || window.__preview.error), null, { timeout: 120000 });
} catch (e) { logs.push('WAIT ERROR: ' + e.message); }
await page.waitForTimeout(1500);
const state = await page.evaluate(() => ({ ready: window.__preview?.ready, error: window.__preview?.error, elapsed: window.__preview?.elapsed, report: window.__preview?.report }));
fs.mkdirSync('screenshots', { recursive: true });
await page.screenshot({ path: 'screenshots/asset-preview.png' });
fs.writeFileSync('screenshots/asset-preview.json', JSON.stringify({ state, logs }, null, 2));
console.log(JSON.stringify(state, null, 2).slice(0, 6000));
console.log('LOGS', logs.join('\n').slice(0, 3000));
await browser.close();
