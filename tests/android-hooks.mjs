// Android WebView host-hook test for THE HOLLOW HOUSE. Headless, phone viewport.
// Usage: node tests/android-hooks.mjs   (needs the dev server on 127.0.0.1:5173, or GAME_URL)
// Verifies the JS hooks MainActivity calls:
//   window.__hollowBack()       hardware / gesture Back -> close panel, pause, or return false to leave
//   window.__hollowAppPause()   app went to background -> audio suspended
//   window.__hollowAppResume()  app came back -> clock reset + audio resumed
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL = process.env.GAME_URL || 'http://127.0.0.1:5173/';
const MOBILE_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';

const results = [];
let failed = 0;
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok });
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -> ' + String(detail).slice(0, 260) : ''}`);
};
const section = (s) => console.log('\n== ' + s + ' ==');

const browser = await chromium.launch({
  executablePath: CHROME, headless: true,
  args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: MOBILE_UA });
await ctx.addInitScript(() => {
  try { Object.defineProperty(navigator, 'deviceMemory', { get: () => 4, configurable: true }); } catch (e) { /* ignore */ }
  try { Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 4, configurable: true }); } catch (e) { /* ignore */ }
});
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('[console.error] ' + m.text()); });
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready === true || !!window.__bootError, null, { timeout: 180000 });
await page.waitForTimeout(500);
const G = (fn, arg) => page.evaluate(fn, arg);
const center = async (sel) => G((s) => { const el = document.querySelector(s); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; }, sel);
const tapSel = async (sel) => { const c = await center(sel); if (!c) throw new Error('missing ' + sel); await page.touchscreen.tap(c.x, c.y); await page.waitForTimeout(180); };
const back = () => G(() => window.__hollowBack());
const snap = () => G(() => { const g = window.__game; return { hook: typeof window.__hollowBack, p: typeof window.__hollowAppPause, r: typeof window.__hollowAppResume, state: g.state, overlay: g.ui.overlay, modal: g.ui.modal, touchVis: !document.getElementById('touch-ui').classList.contains('hidden'), pauseVis: !document.getElementById('screen-pause').classList.contains('hidden') }; });

section('android shell config');
{
  const manifestPath = 'android/app/src/main/AndroidManifest.xml';
  let manifest = '';
  try { manifest = fs.readFileSync(manifestPath, 'utf8'); } catch (e) { /* reported below */ }
  const m = manifest.match(/android:screenOrientation="([^"]+)"/);
  check('Android activity is locked to horizontal/landscape (sensorLandscape) on launch, never portrait/fullSensor',
    !!m && m[1] === 'sensorLandscape' && !/fullSensor|portrait|unspecified/.test(manifest), m ? m[1] : 'screenOrientation missing');
  const gradlePath = 'android/app/build.gradle';
  let gradle = '';
  try { gradle = fs.readFileSync(gradlePath, 'utf8'); } catch (e) { /* reported below */ }
  const vm = gradle.match(/versionName\s+'([^']+)'/), vc = gradle.match(/versionCode\s+(\d+)/);
  check('Android build carries the landscape fix release (version code >= 2, version 1.0.1+)', !!vm && !!vc && parseInt(vc[1], 10) >= 2 && /^1\.0\.[1-9]/.test(vm[1]), JSON.stringify({ versionName: vm && vm[1], versionCode: vc && vc[1] }));
}

section('hooks installed');
const s0 = await snap();
check('MainActivity hooks exist in the page (back / app pause / app resume)', s0.hook === 'function' && s0.p === 'function' && s0.r === 'function', JSON.stringify(s0));
check('phone boots clean in Potato on a fresh install', !(await G(() => window.__bootError)) && (await G(() => window.__game.settings.quality)) === 'potato', JSON.stringify(await G(() => ({ q: window.__game.settings.quality, err: window.__bootError || null }))));

section('main menu');
const mMenu = await G(() => ({ ret: window.__hollowBack(), state: window.__game.state, overlay: window.__game.ui.overlay }));
check('Back on the main menu returns false (host leaves the app)', mMenu.ret === false && mMenu.state === 'menu' && mMenu.overlay === null, JSON.stringify(mMenu));

await tapSel('#btn-howto');
const howOpen = await snap();
const mHow = await G(() => ({ ret: window.__hollowBack(), overlay: window.__game.ui.overlay, state: window.__game.state, vis: !document.getElementById('screen-howto').classList.contains('hidden') }));
check('Back closes How to Play instead of leaving the app', howOpen.overlay === 'howto' && mHow.ret === true && mHow.overlay === null && mHow.state === 'menu' && mHow.vis === false, JSON.stringify({ howOpen, mHow }));

await tapSel('#btn-settings');
const setOpen = await snap();
const mSet = await G(() => ({ ret: window.__hollowBack(), overlay: window.__game.ui.overlay, state: window.__game.state, vis: !document.getElementById('screen-settings').classList.contains('hidden') }));
check('Back closes Settings (opened from the menu) and stays on the menu', setOpen.overlay === 'settings' && mSet.ret === true && mSet.overlay === null && mSet.state === 'menu' && mSet.vis === false, JSON.stringify({ setOpen, mSet }));

section('in game');
await tapSel('#btn-easy');
await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 8000 });
await page.waitForTimeout(300);
const g0 = await snap();
check('Easy starts playing with touch controls visible', g0.state === 'playing' && g0.touchVis, JSON.stringify(g0));

const b1 = await back(); await page.waitForTimeout(120);
const g1 = await snap();
check('Back while playing pauses the game and shows the pause screen', b1 === true && g1.state === 'paused' && g1.overlay === 'pause' && g1.pauseVis && !g1.touchVis, JSON.stringify({ b1, g1 }));

const b2 = await back(); await page.waitForTimeout(120);
const g2 = await snap();
check('Back on the pause screen resumes play and restores touch controls', b2 === true && g2.state === 'playing' && g2.overlay === null && g2.touchVis, JSON.stringify({ b2, g2 }));

// Notebook modal (BAG button)
await tapSel('#touch-bag'); await page.waitForTimeout(200);
const n0 = await snap();
const nb = await back(); await page.waitForTimeout(160);
const n1 = await snap();
check('Back closes the notebook first (does not pause)', n0.modal === 'notebook' && nb === true && n1.modal === null && n1.state === 'playing' && n1.touchVis, JSON.stringify({ n0, nb, n1 }));

// On-screen pause button -> Settings -> Back returns to pause, then Back resumes
await tapSel('#touch-pause'); await page.waitForTimeout(160);
await tapSel('#btn-pause-settings'); await page.waitForTimeout(200);
const p0 = await snap();
const pb1 = await back(); await page.waitForTimeout(160);
const p1 = await snap();
const pb2 = await back(); await page.waitForTimeout(160);
const p2 = await snap();
check('Back in Settings (opened from pause) returns to the pause screen, not out of the game', p0.state === 'paused' && p0.overlay === 'settings' && pb1 === true && p1.state === 'paused' && p1.overlay === 'pause' && !p1.touchVis, JSON.stringify({ p0, pb1, p1 }));
check('second Back resumes the game', pb2 === true && p2.state === 'playing' && p2.overlay === null && p2.touchVis, JSON.stringify({ pb2, p2 }));

// App background / foreground hooks
const audio = await G(async () => {
  const g = window.__game;
  g.audio.init(); g.audio.resume();
  await new Promise((r) => setTimeout(r, 250));
  const before = { state: g.audio.ctx ? g.audio.ctx.state : 'none', last: g.last };
  window.__hollowAppPause();
  await new Promise((r) => setTimeout(r, 250));
  const paused = g.audio.ctx ? g.audio.ctx.state : 'none';
  await new Promise((r) => setTimeout(r, 60));
  g.last -= 5000;   // simulate the game having been in the background for a while
  const staleLast = g.last;
  window.__hollowAppResume();
  for (let i = 0; i < 40 && g.audio.ctx && g.audio.ctx.state !== 'running'; i++) await new Promise((r) => setTimeout(r, 100));
  const after = { state: g.audio.ctx ? g.audio.ctx.state : 'none', last: g.last, staleLast };
  return { before, paused, after, now: performance.now() };
});
check('app pause suspends the AudioContext', audio.before.state === 'running' && audio.paused === 'suspended', JSON.stringify(audio));
check('app resume wakes audio and resets the frame clock so the game does not jump', audio.after.state === 'running' && audio.after.last >= audio.now - 500 && audio.after.last > audio.after.staleLast + 1000, JSON.stringify(audio));

check('no runtime errors during the Android hook session', logs.length === 0 && (await G(() => (window.__errors || []).length)) === 0, JSON.stringify({ logs, errs: await G(() => window.__errors || []) }));

console.log('\n== summary ==');
console.log(`TOTAL ${results.length}, PASS ${results.length - failed}, FAIL ${failed}`);
await browser.close();
process.exit(failed ? 1 : 0);
