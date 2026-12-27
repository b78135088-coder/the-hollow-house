// Mobile / Potato preset test for THE HOLLOW HOUSE.
// Usage: node tests/mobile.mjs   (needs the dev server on 127.0.0.1:5173, or GAME_URL)
// Emulates a 4 GB Android phone (390x844, DPR 3, touch) and a 4 GB desktop PC, all headless.
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL = process.env.GAME_URL || 'http://127.0.0.1:5173/';
const MOBILE_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
const SAVE_KEY = 'hollow-house-settings-v1';
fs.mkdirSync('screenshots', { recursive: true });

const results = [];
let failed = 0;
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail: String(detail).slice(0, 400) });
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -> ' + String(detail).slice(0, 260) : ''}`);
};
const section = (s) => console.log('\n== ' + s + ' ==');

const browser = await chromium.launch({
  executablePath: CHROME, headless: true,
  args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});

const LOW_RAM = () => {
  try { Object.defineProperty(navigator, 'deviceMemory', { get: () => 4, configurable: true }); } catch (e) { /* ignore */ }
  try { Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 4, configurable: true }); } catch (e) { /* ignore */ }
};

async function boot(ctx, logs) {
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') logs.push('[console.error] ' + m.text()); });
  page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')));
  const t0 = Date.now();
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__ready === true || !!window.__bootError, null, { timeout: 180000 });
  console.log('boot ms', Date.now() - t0, 'bootError', await page.evaluate(() => window.__bootError || null));
  await page.waitForTimeout(500);
  return page;
}

const rect = (page, sel) => page.evaluate((s) => {
  const el = document.querySelector(s); if (!el) return null;
  const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
  return { x: +r.x.toFixed(0), y: +r.y.toFixed(0), w: +r.width.toFixed(0), h: +r.height.toFixed(0), right: +r.right.toFixed(0), bottom: +r.bottom.toFixed(0),
    visible: cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0 && r.width > 0 && r.height > 0 };
}, sel);

const center = async (page, sel) => page.evaluate((s) => { const el = document.querySelector(s); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel);
const tapAt = async (page, x, y) => { await page.touchscreen.tap(x, y); await page.waitForTimeout(120); };
const tapSel = async (page, sel) => { const c = await center(page, sel); if (!c) throw new Error('missing ' + sel); await tapAt(page, c.x, c.y); };

// ====================================================================== A. 4 GB Android phone
section('mobile phone (4 GB, 390x844, touch)');
const mobileLogs = [];
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: MOBILE_UA });
  await ctx.addInitScript(LOW_RAM);
  const page = await boot(ctx, mobileLogs);
  const G = (fn, arg) => page.evaluate(fn, arg);
  const cdp = await ctx.newCDPSession(page);
  const errs = () => G(() => window.__errors.slice());

  // ---- boot: device detection + automatic Potato
  const bootInfo = await G(() => {
    const g = window.__game, info = g.debugInfo();
    const gl = g.renderer.getContext();
    return {
      state: g.state, info, body: document.body.className,
      pixelRatio: g.renderer.getPixelRatio(), shadows: g.renderer.shadowMap.enabled,
      antialias: !!gl.getContextAttributes().antialias, toneMapping: g.renderer.toneMapping,
      touchUIExists: !!document.getElementById('touch-ui'), touchBuilt: !!g.touchUI,
      canvas: [g.renderer.domElement.width, g.renderer.domElement.height],
      passRT: g.passRT ? [g.passRT.width, g.passRT.height] : null,
      enemyParent: g.enemy && g.enemy.group ? (g.enemy.group.parent === g.scene ? 'scene' : 'other') : null,
      blobParent: g.enemyBlob ? (g.enemyBlob.parent === g.scene ? 'scene' : 'other') : null,
      qualityButtons: [...document.querySelectorAll('#set-quality button')].map((b) => b.dataset.q),
      howtoTouchHidden: getComputedStyle(document.querySelector('.howto-grid .touch-only')).display,
    };
  });
  check('phone boots without boot error', !(await G(() => window.__bootError)), '');
  check('detects touch-first phone with 4 GB RAM', bootInfo.info.device.touch === true && bootInfo.info.device.touchPrimary === true && bootInfo.info.device.mem === 4 && bootInfo.info.device.lowMem === true, JSON.stringify(bootInfo.info.device));
  check('first visit on a phone auto-selects Potato', bootInfo.info.quality === 'potato' && bootInfo.info.device.recommendedQuality === 'potato', `quality=${bootInfo.info.quality} rec=${bootInfo.info.device.recommendedQuality}`);
  check('Potato renderer: no shadows, no MSAA, linear tone mapping', bootInfo.shadows === false && bootInfo.antialias === false && bootInfo.toneMapping === 1, JSON.stringify({ shadows: bootInfo.shadows, antialias: bootInfo.antialias, tm: bootInfo.toneMapping }));
  check('Potato enemy pass is off: enemy + contact blob live in the main scene', bootInfo.info.passOn === false && bootInfo.enemyParent === 'scene' && bootInfo.blobParent === 'scene', JSON.stringify({ passOn: bootInfo.info.passOn, enemyParent: bootInfo.enemyParent, blobParent: bootInfo.blobParent }));
  check('Potato keeps a tiny dynamic-resolution buffer (no screen-size render target)', bootInfo.pixelRatio <= 0.7 && bootInfo.pixelRatio >= 0.4 && bootInfo.canvas[0] <= 300 && bootInfo.canvas[1] <= 600 && bootInfo.passRT && bootInfo.passRT[0] <= 8, JSON.stringify({ pr: bootInfo.pixelRatio, canvas: bootInfo.canvas, passRT: bootInfo.passRT }));
  check('mobile body flags set (is-touch, is-mobile, potato) before play', /\bis-touch\b/.test(bootInfo.body) && /\bis-mobile\b/.test(bootInfo.body) && /\bpotato\b/.test(bootInfo.body), bootInfo.body);
  check('Settings offers Potato / Low / High', bootInfo.qualityButtons.join(',') === 'potato,low,high', bootInfo.qualityButtons.join(','));
  check('How-to swaps keyboard list for touch steps on phones', bootInfo.howtoTouchHidden === 'block', bootInfo.howtoTouchHidden);
  const texW = await G(() => { const s = new Set(); window.__game.house.root.traverse((o) => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) if (m.map && m.map.image && m.map.image.width) s.add(m.map.image.width); }); return [...s].sort((a, b) => a - b); });
  check('procedural textures painted at half resolution in Potato (house only)', texW.length > 0 && Math.max(...texW) <= 512 && texW.includes(256) && texW.includes(128), JSON.stringify(texW));
  await page.screenshot({ path: 'screenshots/mobile-menu.png' });

  // ---- How to Play on a phone: single-column touch instructions, no sideways overflow
  await tapSel(page, '#btn-howto');
  await page.waitForTimeout(250);
  const howto = await G(() => {
    const sheet = document.querySelector('#screen-howto .sheet');
    const cols = document.querySelectorAll('#screen-howto .howto-grid > div');
    return { open: window.__game.ui.overlay === 'howto', cols: cols.length, stacked: cols[1].getBoundingClientRect().top >= cols[0].getBoundingClientRect().bottom - 1,
      keysVisible: getComputedStyle(cols[0].querySelector('ul.keys:not(.touch-only)')).display === 'none',
      touchKeysVisible: getComputedStyle(cols[0].querySelector('.keys.touch-only')).display === 'block',
      overflow: sheet.scrollWidth - sheet.clientWidth, fits: sheet.getBoundingClientRect().bottom <= 844 && sheet.getBoundingClientRect().right <= 390 };
  });
  const backBtn = await rect(page, '#btn-howto-close');
  check('phone How to Play: touch instructions only, stacked single column, fits the screen', howto.open && howto.stacked && howto.keysVisible && howto.touchKeysVisible && howto.overflow <= 1 && howto.fits, JSON.stringify(howto));
  check('phone How to Play: Back button stays reachable without scrolling', backBtn && backBtn.visible && backBtn.y >= 0 && backBtn.bottom <= 844 && backBtn.x >= 0 && backBtn.right <= 390 && backBtn.h >= 40, JSON.stringify(backBtn));
  await page.screenshot({ path: 'screenshots/mobile-howto.png' });
  await tapSel(page, '#btn-howto-close');
  await page.waitForTimeout(300);

  // ---- touch UI appears when playing and the layout fits a 390x844 screen
  const easyBtn = await center(page, '#btn-easy');
  await tapAt(page, easyBtn.x, easyBtn.y);
  await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 8000 });
  await page.waitForTimeout(300);
  const play = await G(() => {
    const g = window.__game;
    const vis = (sel) => { const el = document.querySelector(sel); if (!el) return false; const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && el.getBoundingClientRect().width > 0; };
    const lit = g.house.bulbs.filter((b) => b.light && b.light.visible && b.group.visible).length;
    return {
      state: g.state, touchActive: g._isTouchActive(), touchVis: vis('#touch-ui'), chipVis: vis('#potato-chip'), keyhint: getComputedStyle(document.getElementById('hud-keyhint')).display,
      hudVis: vis('#hud'), lit, furnace: g.house.furnaceLight ? g.house.furnaceLight.visible : null, fixtureGroupsOn: g.house.fixtureGroups.filter((f) => f.group.visible).length,
      body: document.body.className, hint: document.getElementById('hud-hint').textContent,
      slotKeyDisplay: getComputedStyle(document.querySelector('.slot .slot-key')).display,
      touchText: document.querySelector('.howto-grid .keys.touch-only').textContent.replace(/\s+/g, ' ').trim().slice(0, 80),
    };
  });
  check('Easy starts on the phone with touch controls visible', play.state === 'playing' && play.touchActive && play.touchVis && play.hudVis, JSON.stringify({ state: play.state, touchActive: play.touchActive, touchVis: play.touchVis }));
  check('Potato chip visible while playing; keyboard hints hidden', play.chipVis && play.keyhint === 'none' && play.slotKeyDisplay === 'none', JSON.stringify({ chip: play.chipVis, keyhint: play.keyhint, slotKey: play.slotKeyDisplay }));
  check('Potato focus lighting: exactly the 3 nearest fixtures on, furnace far away is off', play.fixtureGroupsOn === 3 && play.lit >= 1 && play.lit <= 3 && play.furnace === false, JSON.stringify({ lit: play.lit, groups: play.fixtureGroupsOn, furnace: play.furnace }));
  check('body has touch-on class while playing on a phone', /\btouch-on\b/.test(play.body), play.body);
  check('first-run touch hint explains thumb stick and drag look', /Left thumb/.test(play.hint) && /Drag/.test(play.hint), play.hint);

  const rL = await rect(page, '#hud-top-left'), rR = await rect(page, '#hud-top-right'), rB = await rect(page, '#hud-bottom'),
    rS = await rect(page, '#touch-stick'), rBase = await rect(page, '#touch-stick-base'), rH = await rect(page, '#hud-hotbar'), rP = await rect(page, '#touch-pad');
  check('390x844: top panels fit side by side without overlap', rL && rR && rL.x >= 0 && rR.right <= 390 && rL.right <= rR.x && rL.bottom < 300, JSON.stringify({ rL, rR }));
  check('390x844: raised hotbar clears the joystick base and button pad', rB && rB.visible && rH && rH.x >= rBase.right && rH.bottom <= rP.y && Math.abs((rH.x + rH.right) / 2 - 195) <= 3 && rH.x >= 0 && rH.right <= 390 && rBase.x >= 0 && rP.right <= 390 && rP.bottom <= 844, JSON.stringify({ rB, rH, rBase, rP }));
  check('390x844: joystick and pad stay inside the screen corners', rS && rS.x >= 0 && rS.bottom <= 844 && rP && rP.x > 200 && rP.right <= 390 && rP.bottom <= 844, JSON.stringify({ rS, rP }));
  await page.screenshot({ path: 'screenshots/mobile-potato-portrait.png' });

  // ---- guide boxes: HUD "Guide" chip minimizes them; Settings > Guide Boxes does the same and remembers
  const gFull = await G(() => {
    const vis = (sel) => { const el = document.querySelector(sel); return !!el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0; };
    const obj = document.getElementById('hud-objectives').getBoundingClientRect();
    const gt = document.getElementById('guide-toggle').getBoundingClientRect();
    return { guide: window.__game.settings.guide, toggleVis: vis('#guide-toggle'), chipVis: vis('#potato-chip'), expanded: document.getElementById('guide-toggle').getAttribute('aria-expanded'),
      items: [...document.querySelectorAll('#obj-list li')].filter((li) => getComputedStyle(li).display !== 'none').length,
      objH: Math.round(obj.height), objW: Math.round(obj.width), hintVis: vis('#hud-hint'),
      gt: { x: Math.round(gt.x), y: Math.round(gt.y), w: Math.round(gt.width), h: Math.round(gt.height) } };
  });
  check('Guide chip sits on the phone HUD next to the Potato chip (touch-size target); guide starts full', gFull.guide === 'full' && gFull.toggleVis && gFull.chipVis && gFull.expanded === 'true' && gFull.items >= 5 && gFull.objH > 60 && gFull.gt.h >= 28 && gFull.gt.x >= 0 && gFull.gt.y > 0, JSON.stringify(gFull));
  await tapSel(page, '#guide-toggle');
  await page.waitForTimeout(200);
  const gMin = await G((key) => {
    const vis = (sel) => { const el = document.querySelector(sel); return !!el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0; };
    const panel = document.getElementById('hud-objectives'), pr = panel.getBoundingClientRect();
    const visItems = [...document.querySelectorAll('#obj-list li')].filter((li) => getComputedStyle(li).display !== 'none');
    const tut = document.getElementById('hud-tutorial'); tut.classList.remove('hidden');
    const tutDisplay = getComputedStyle(tut).display; tut.classList.add('hidden');
    let saved = null; try { saved = JSON.parse(localStorage.getItem(key)); } catch (e) { /* ignore */ }
    return { guide: window.__game.settings.guide, cls: document.getElementById('hud').classList.contains('guide-min'), expanded: document.getElementById('guide-toggle').getAttribute('aria-expanded'),
      items: visItems.length, activeText: visItems[0] ? visItems[0].textContent.trim() : '', activeCls: visItems[0] ? visItems[0].classList.contains('active') : false,
      objH: Math.round(pr.height), objW: Math.round(pr.width), objBg: getComputedStyle(panel).backgroundColor, hintVis: vis('#hud-hint'), tutDisplay,
      titleDisplay: getComputedStyle(panel.querySelector('.panel-title')).display, savedGuide: saved && saved.guide, toggleVis: vis('#guide-toggle') };
  }, SAVE_KEY);
  check('tapping Guide minimizes the boxes: one-line current objective, tutorial + hint hidden, saved', gMin.guide === 'min' && gMin.cls && gMin.expanded === 'false' && gMin.toggleVis && gMin.items === 1 && gMin.activeCls && gMin.activeText.length > 3 &&
    gMin.objH < gFull.objH - 30 && gMin.objBg === 'rgba(0, 0, 0, 0)' && gMin.titleDisplay === 'none' && gMin.hintVis === false && gMin.tutDisplay === 'none' && gMin.savedGuide === 'min', JSON.stringify({ ...gMin, fullObjH: gFull.objH }));
  const rLMin = await rect(page, '#hud-top-left');
  check('minimized guide leaves the top-left of the phone view clear (stack ends above 160 px)', rLMin && rLMin.bottom <= 160 && rLMin.bottom < rL.bottom, JSON.stringify({ min: rLMin, full: rL.bottom }));
  await page.screenshot({ path: 'screenshots/mobile-guide-min.png' });

  // Settings has the same option; switching to Full restores everything, back to Minimized is remembered
  await tapSel(page, '#potato-chip');
  await page.waitForTimeout(250);
  const setG = await G(() => {
    const sheet = document.querySelector('#screen-settings .sheet'), r = document.querySelector('.guide-row');
    const b = [...document.querySelectorAll('#set-guide button')].map((x) => x.getBoundingClientRect());
    return { overlay: window.__game.ui.overlay, active: [...document.querySelectorAll('#set-guide button.active')].map((x) => x.dataset.g).join(), out: document.getElementById('out-guide').textContent,
      vis: getComputedStyle(r).display, overflow: r.scrollWidth - r.clientWidth, h: Math.min(...b.map((x) => Math.round(x.height))), right: +Math.max(...b.map((x) => x.right)).toFixed(0), sheetRight: +sheet.getBoundingClientRect().right.toFixed(0),
      sheetOverflow: sheet.scrollWidth - sheet.clientWidth };
  });
  check('Settings > Guide Boxes shows Minimized and the row fits the phone sheet (touch-size buttons)', setG.overlay === 'settings' && setG.active === 'min' && setG.out === 'Minimized' && setG.vis !== 'none' && setG.overflow <= 1 && setG.sheetOverflow <= 1 && setG.h >= 40 && setG.right <= setG.sheetRight, JSON.stringify(setG));
  await page.screenshot({ path: 'screenshots/mobile-settings-guide.png' });
  await tapSel(page, '#set-guide button[data-g="full"]');
  await page.waitForTimeout(150);
  const gBack = await G(() => ({ guide: window.__game.settings.guide, cls: document.getElementById('hud').classList.contains('guide-min'), expanded: document.getElementById('guide-toggle').getAttribute('aria-expanded'),
    items: [...document.querySelectorAll('#obj-list li')].filter((li) => getComputedStyle(li).display !== 'none').length, out: document.getElementById('out-guide').textContent }));
  check('Settings > Guide Boxes > Full restores the full objectives panel immediately', gBack.guide === 'full' && !gBack.cls && gBack.expanded === 'true' && gBack.items >= 5 && gBack.out === 'Full', JSON.stringify(gBack));
  await tapSel(page, '#set-guide button[data-g="min"]');
  await page.waitForTimeout(120);
  await tapSel(page, '#btn-settings-close');
  await page.waitForTimeout(200);
  const afterSetClose = await G(() => ({ overlay: window.__game.ui.overlay, state: window.__game.state }));
  await tapSel(page, '#btn-resume');
  await page.waitForTimeout(200);
  const gResumed = await G(() => ({ state: window.__game.state, guide: window.__game.settings.guide, cls: document.getElementById('hud').classList.contains('guide-min'),
    touchVis: !document.getElementById('touch-ui').classList.contains('hidden'), toggleVis: !document.getElementById('guide-toggle').classList.contains('hidden') }));
  check('closing Settings returns to pause; Resume keeps the minimized guide and touch controls', afterSetClose.overlay === 'pause' && gResumed.state === 'playing' && gResumed.guide === 'min' && gResumed.cls && gResumed.touchVis && gResumed.toggleVis, JSON.stringify({ afterSetClose, gResumed }));

  // ---- touch look drag
  const yaw0 = await G(() => window.__game.player.yaw);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: 300, id: 11 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 250, y: 310, id: 11 }] });
  await page.waitForTimeout(100);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await G(() => window.__game.debugAdvance(0.05, 1 / 60));
  const lookRes = await G(() => ({ yaw: window.__game.player.yaw, pitch: window.__game.player.pitch, active: window.__game.touchUI.look.id, dx: window.__game.touchUI.look.dx }));
  check('dragging the view rotates the camera (touch look)', Math.abs(lookRes.yaw - yaw0) > 0.08 && lookRes.active === null && lookRes.dx === 0, JSON.stringify({ yaw0: +yaw0.toFixed(3), yaw: +lookRes.yaw.toFixed(3), active: lookRes.active, dx: lookRes.dx }));

  // ---- touch joystick movement
  const base = await center(page, '#touch-stick-base');
  await G(() => window.__game.debugAdvance(0.3, 1 / 30)); // settle look/frame
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: base.x, y: base.y, id: 21 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: base.x, y: base.y - 58, id: 21 }] });
  await page.waitForTimeout(100);
  const stickState = await G(() => { const t = window.__game.touchUI; return { id: t.joy.id, dx: t.joy.dx, dy: t.joy.dy, mv: t.move(), active: t.baseEl.classList.contains('active') }; });
  const before = await G(() => { const p = window.__game.player; return { x: p.pos.x, z: p.pos.z, yaw: p.yaw }; });
  await G(() => window.__game.debugAdvance(0.7, 1 / 30));
  const after = await G(() => { const p = window.__game.player; return { x: p.pos.x, z: p.pos.z }; });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(100);
  const stickAfter = await G(() => { const t = window.__game.touchUI; return { id: t.joy.id, dx: t.joy.dx, dy: t.joy.dy, mv: t.move(), active: t.baseEl.classList.contains('active') }; });
  const dx = after.x - before.x, dz = after.z - before.z, moved = Math.hypot(dx, dz);
  const fwdDot = dx * (-Math.sin(before.yaw)) + dz * (-Math.cos(before.yaw));
  check('left-thumb joystick reads forward and steers the player that way', stickState.id !== null && stickState.mv.y > 0.8 && Math.abs(stickState.mv.x) < 0.15 && stickState.active, JSON.stringify(stickState));
  check('holding the joystick walks the player forward', moved > 0.5 && fwdDot > 0.45 && Math.abs(dx * Math.cos(before.yaw) - dz * Math.sin(before.yaw)) < 0.25, JSON.stringify({ moved: +moved.toFixed(2), fwd: +fwdDot.toFixed(2), dx: +dx.toFixed(2), dz: +dz.toFixed(2) }));
  check('releasing the joystick stops movement and re-centres it', stickAfter.id === null && stickAfter.dx === 0 && stickAfter.dy === 0 && stickAfter.mv.x === 0 && stickAfter.mv.y === 0 && !stickAfter.active, JSON.stringify(stickAfter));

  // ---- touch button pad
  const b0 = await G(() => ({ torch: window.__game.player.torchOn, crouch: window.__game.player.crouched, run: window.__game.touchUI.run }));
  await tapSel(page, '#touch-torch');
  await tapSel(page, '#touch-crouch');
  await tapSel(page, '#touch-run');
  const b1 = await G(() => { const g = window.__game; return { torch: g.player.torchOn, crouch: g.player.crouched, run: g.touchUI.run, runCls: document.getElementById('touch-run').classList.contains('on'), crouchCls: document.getElementById('touch-crouch').classList.contains('on') }; });
  check('TORCH button toggles the torch', b1.torch === !b0.torch, JSON.stringify({ before: b0.torch, after: b1.torch }));
  check('CROUCH button crouches and lights up', b1.crouch === true && b1.crouchCls === true, JSON.stringify({ crouch: b1.crouch, cls: b1.crouchCls }));
  check('RUN button toggles run mode and lights up', b1.run === true && b1.runCls === true, JSON.stringify({ run: b1.run, cls: b1.runCls }));
  await tapSel(page, '#touch-crouch'); await tapSel(page, '#touch-run');
  const b2 = await G(() => ({ crouch: window.__game.player.crouched, run: window.__game.touchUI.run }));
  check('CROUCH and RUN toggle back off', b2.crouch === false && b2.run === false, JSON.stringify(b2));

  // ---- notebook, drop button (touch), keypad buttons, pause
  await tapSel(page, '#touch-bag');
  const nb = await G(() => { const g = window.__game; return { modal: g.ui.modal, dom: !document.getElementById('modal-notebook').classList.contains('hidden'), touchVis: !document.getElementById('touch-ui').classList.contains('hidden'), dropHidden: document.getElementById('nb-drop').classList.contains('hidden') }; });
  check('BAG opens the notebook and hides touch controls', nb.modal === 'notebook' && nb.dom && !nb.touchVis && nb.dropHidden, JSON.stringify(nb));
  await G(() => { const g = window.__game; g.hand = 'hammer'; g.ui.lastHandKey = '__force'; g.ui.setHand('hammer', { name: 'Hammer', icon: 'hammer' }); });
  await tapSel(page, '#nb-close');
  await page.waitForTimeout(200);
  await tapSel(page, '#touch-bag');
  const nb2 = await G(() => ({ dropHidden: document.getElementById('nb-drop').classList.contains('hidden'), dropText: document.getElementById('nb-drop').textContent, modal: window.__game.ui.modal }));
  check('holding an item shows the touch Drop button in the notebook', nb2.modal === 'notebook' && !nb2.dropHidden && /Drop Hammer/.test(nb2.dropText), JSON.stringify(nb2));
  await tapSel(page, '#nb-drop');
  const dropped = await G(() => { const g = window.__game; return { modal: g.ui.modal, hand: g.hand, touchVis: !document.getElementById('touch-ui').classList.contains('hidden'), ground: g.groundItems.length, state: g.state }; });
  check('touch Drop button drops the item, closes the notebook and restores controls', dropped.modal === null && dropped.hand === null && dropped.touchVis && dropped.state === 'playing' && dropped.ground >= 1, JSON.stringify(dropped));

  await G(() => window.__game._openKeypad());
  await page.waitForTimeout(150);
  const kp = await G(() => ({ modal: window.__game.ui.modal, touchVis: !document.getElementById('touch-ui').classList.contains('hidden'), hint: getComputedStyle(document.querySelector('.kp-hint')).display }));
  await tapSel(page, '#kp-grid button[data-k="4"]');
  await tapSel(page, '#kp-grid button[data-k="7"]');
  const kpVal = await G(() => ({ val: window.__game.ui.kpValue, disp: document.getElementById('kp-display').textContent }));
  check('on-screen keypad buttons work by touch (grid id + big keys)', kp.modal === 'keypad' && !kp.touchVis && kp.hint === 'none' && kpVal.val === '47' && kpVal.disp === '47--', JSON.stringify({ kp, kpVal }));
  await tapSel(page, '#kp-close');
  await page.waitForTimeout(150);

  await tapSel(page, '#touch-pause');
  const paused = await G(() => { const g = window.__game; return { state: g.state, overlay: g.ui.overlay, pauseVis: !document.getElementById('screen-pause').classList.contains('hidden'), touchVis: !document.getElementById('touch-ui').classList.contains('hidden') }; });
  check('pause button pauses the game and hides touch controls', paused.state === 'paused' && paused.overlay === 'pause' && paused.pauseVis && !paused.touchVis, JSON.stringify(paused));

  // ---- potato chip opens Settings; quality switching on a phone keeps touch controls
  await tapSel(page, '#btn-resume');
  await page.waitForTimeout(200);
  await tapSel(page, '#potato-chip');
  await page.waitForTimeout(200);
  const set1 = await G(() => {
    const g = window.__game;
    return { overlay: g.ui.overlay, from: g.ui.settingsFrom, state: g.state, active: [...document.querySelectorAll('#set-quality button.active')].map((b) => b.dataset.q), out: document.getElementById('out-quality').textContent };
  });
  check('tapping the POTATO chip pauses and opens Settings with Potato selected', set1.overlay === 'settings' && set1.from === 'pause' && set1.active.join() === 'potato' && /Potato/.test(set1.out), JSON.stringify(set1));
  const fit = await G(() => {
    const sheet = document.querySelector('#screen-settings .sheet'), sr = sheet.getBoundingClientRect();
    const qb = [...document.querySelectorAll('#set-quality button')].map((b) => b.getBoundingClientRect());
    const rows = [...document.querySelectorAll('#screen-settings .slider-row')].map((r) => r.scrollWidth - r.clientWidth);
    return { overflow: sheet.scrollWidth - sheet.clientWidth, rows, qRight: +Math.max(...qb.map((r) => r.right)).toFixed(0), sheetRight: +sr.right.toFixed(0),
      qWidths: qb.map((r) => Math.round(r.width)), qHeights: qb.map((r) => Math.round(r.height)), sheetLeft: +sr.left.toFixed(0), qLeft: +Math.min(...qb.map((r) => r.left)).toFixed(0), rangeH: Math.round(document.getElementById('set-master').getBoundingClientRect().height) };
  });
  check('phone Settings fits: quality buttons and sliders stay inside the sheet (touch-size targets)', fit.overflow <= 1 && fit.rows.every((x) => x <= 3) && fit.qRight <= fit.sheetRight && fit.qLeft >= fit.sheetLeft && Math.min(...fit.qWidths) >= 70 && Math.min(...fit.qHeights) >= 40, JSON.stringify(fit));
  await page.screenshot({ path: 'screenshots/mobile-settings.png' });

  await tapSel(page, '#set-quality button[data-q="high"]');
  const hi = await G(() => {
    const g = window.__game;
    return { q: g.settings.quality, passOn: g._passOn, shadows: g.renderer.shadowMap.enabled, tm: g.renderer.toneMapping, pr: g.renderer.getPixelRatio(),
      enemyParent: g._passOn ? 'pass' : 'main', touchBuilt: !!g.touchUI, chipHidden: document.getElementById('potato-chip').classList.contains('hidden'), body: document.body.className, viewScale: g.viewScale, out: document.getElementById('out-quality').textContent };
  });
  check('phone High switches back to the full desktop render path', hi.q === 'high' && hi.passOn === true && hi.shadows === true && hi.tm === 4 && hi.pr > 1 && hi.enemyParent === 'pass' && hi.viewScale === 1 && hi.out === 'High', JSON.stringify(hi));
  await tapSel(page, '#set-quality button[data-q="low"]');
  const lo = await G(() => { const g = window.__game; return { q: g.settings.quality, passOn: g._passOn, shadows: g.renderer.shadowMap.enabled, pr: g.renderer.getPixelRatio(), touchBuilt: !!g.touchUI, body: document.body.className }; });
  check('phone Low uses the original Low preset', lo.q === 'low' && lo.passOn === true && lo.shadows === false && lo.pr <= 0.75 && lo.body.includes('q-low'), JSON.stringify(lo));
  await tapSel(page, '#set-quality button[data-q="potato"]');
  const po = await G(() => { const g = window.__game; return { q: g.settings.quality, passOn: g._passOn, shadows: g.renderer.shadowMap.enabled, tm: g.renderer.toneMapping, pr: g.renderer.getPixelRatio(), touchBuilt: !!g.touchUI, body: document.body.className, chipHidden: document.getElementById('potato-chip').classList.contains('hidden'), viewScale: g.viewScale, out: document.getElementById('out-quality').textContent }; });
  check('phone back to Potato restores the cheap path', po.q === 'potato' && po.passOn === false && po.shadows === false && po.tm === 1 && po.pr <= 0.7 && po.touchBuilt && po.body.includes('potato') && po.viewScale === 0.7 && po.out === 'Potato' && po.chipHidden, JSON.stringify(po));
  await tapSel(page, '#btn-settings-close');
  await page.waitForTimeout(200);
  const backPause = await G(() => ({ overlay: window.__game.ui.overlay, state: window.__game.state }));
  await tapSel(page, '#btn-resume');
  await page.waitForTimeout(200);
  const backPlay = await G(() => { const g = window.__game; return { state: g.state, touchVis: !document.getElementById('touch-ui').classList.contains('hidden'), chipVis: !document.getElementById('potato-chip').classList.contains('hidden'), canvas: [g.renderer.domElement.width, g.renderer.domElement.height] }; });
  check('closing Settings returns to pause, Resume restores Potato play + touch UI', backPause.overlay === 'pause' && backPlay.state === 'playing' && backPlay.touchVis && backPlay.chipVis, JSON.stringify({ backPause, backPlay }));

  // ---- dynamic resolution
  const dyn = await G(() => {
    const g = window.__game;
    const snap = () => ({ scale: +g.viewScale.toFixed(3), pr: +g.renderer.getPixelRatio().toFixed(3), w: g.renderer.domElement.width });
    g.debugSetViewScale(0.7);
    const start = snap();
    g._resCooldown = 0; g._resFrames = 25; g._resTime = 25 / 15;
    g._stepDynamicResolution(0.02);
    const slow = snap();
    g._resCooldown = 0; g._resFrames = 40; g._resTime = 40 / 60;
    g._stepDynamicResolution(0.01);
    const fast = snap();
    g.debugSetViewScale(0.01);
    const floor = snap();
    g.debugSetViewScale(0.7);
    const reset = snap();
    return { start, slow, fast, floor, reset };
  });
  check('dynamic resolution drops the render scale when frames are slow', dyn.slow.scale < dyn.start.scale && dyn.slow.pr < dyn.start.pr && dyn.slow.w < dyn.start.w, JSON.stringify({ start: dyn.start, slow: dyn.slow }));
  check('dynamic resolution climbs back when frames are fast', dyn.fast.scale > dyn.slow.scale && dyn.fast.pr > dyn.slow.pr, JSON.stringify({ slow: dyn.slow, fast: dyn.fast }));
  check('dynamic resolution respects the minimum pixel-ratio floor', Math.abs(dyn.floor.pr - 0.34) < 0.011, JSON.stringify(dyn.floor));

  // ---- explicit saved choice is respected (desktop-style manual override on a phone)
  const saved = await G((key) => {
    const g = window.__game;
    localStorage.setItem(key, JSON.stringify({ quality: 'low' }));
    g._loadSettings();
    const a = { q: g.settings.quality, auto: g.potatoAuto };
    localStorage.setItem(key, JSON.stringify({ quality: 'potato' }));
    g._loadSettings();
    const b = { q: g.settings.quality, auto: g.potatoAuto };
    localStorage.removeItem(key);
    return { a, b };
  }, SAVE_KEY);
  check('a saved manual quality on the phone is respected (low or potato)', saved.a.q === 'low' && saved.a.auto === false && saved.b.q === 'potato' && saved.b.auto === false, JSON.stringify(saved));

  // ---- touch controls remain manual (never pointer lock) on touch devices
  const lock = await G(() => {
    const g = window.__game; let locked = false; const c = g.canvas; const orig = c.requestPointerLock; c.requestPointerLock = () => { locked = true; };
    const proto = Object.getPrototypeOf(navigator), desc = Object.getOwnPropertyDescriptor(proto, 'webdriver');
    try { Object.defineProperty(navigator, 'webdriver', { value: false, configurable: true }); g._lockPointer(); } catch (e) { /* ignore */ }
    if (desc) Object.defineProperty(proto, 'webdriver', desc); else { try { delete navigator.webdriver; } catch (e) { /* ignore */ } }
    c.requestPointerLock = orig; return { locked, touch: g._isTouchActive(), pl: g.pointerLocked };
  });
  check('pointer lock is never requested on a phone', lock.locked === false && lock.touch === true && lock.pl === false, JSON.stringify(lock));

  // ---- landscape layout
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(450);
  const lL = await rect(page, '#hud-top-left'), lR = await rect(page, '#hud-top-right'), lB = await rect(page, '#hud-bottom'), lS = await rect(page, '#touch-stick'), lP = await rect(page, '#touch-pad');
  check('844x390 landscape: hotbar sits centred between joystick and pad', lB && lP && lS && lB.x >= lS.right && lB.right <= lP.x && lB.bottom <= 390 && lB.x >= 0, JSON.stringify({ lB, lS, lP }));
  check('844x390 landscape: panels and controls stay inside the viewport', lL && lR && lL.x >= 0 && lR.right <= 844 && lL.right <= lR.x && lP.right <= 844 && lP.bottom <= 390 && lL.bottom < 200, JSON.stringify({ lL, lR, lP }));
  await page.screenshot({ path: 'screenshots/mobile-potato-landscape.png' });

  const errsM = await errs();
  check('no runtime errors during the mobile session', errsM.length === 0 && mobileLogs.length === 0, JSON.stringify({ errs: errsM, logs: mobileLogs }));
  await ctx.close();
}

// ====================================================================== B. 4 GB desktop PC: unchanged, High by default, Potato opt-in
section('desktop PC (4 GB RAM, mouse + keyboard)');
const deskLogs = [];
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(LOW_RAM);
  const page = await boot(ctx, deskLogs);
  const G = (fn, arg) => page.evaluate(fn, arg);

  const d0 = await G(() => {
    const g = window.__game, gl = g.renderer.getContext();
    return {
      info: g.debugInfo(), touchUI: g.touchUI, touchEl: !!document.getElementById('touch-ui'), body: document.body.className,
      shadows: g.renderer.shadowMap.enabled, antialias: !!gl.getContextAttributes().antialias, tm: g.renderer.toneMapping,
      pr: g.renderer.getPixelRatio(), enemyParent: g._passOn ? 'pass' : 'main',
      qualityButtons: [...document.querySelectorAll('#set-quality button')].map((b) => b.dataset.q),
    };
  });
  check('4 GB desktop still auto-selects High (original default)', d0.info.quality === 'high' && d0.info.device.recommendedQuality === 'high' && d0.info.device.lowMem === true, JSON.stringify({ q: d0.info.quality, rec: d0.info.device.recommendedQuality, device: d0.info.device }));
  check('desktop High render path untouched: MSAA, shadows, ACES, enemy pass, full DPR', d0.antialias === true && d0.shadows === true && d0.tm === 4 && d0.info.passOn === true && d0.enemyParent === 'pass' && d0.pr === 1, JSON.stringify({ aa: d0.antialias, shadows: d0.shadows, tm: d0.tm, pass: d0.info.passOn, pr: d0.pr }));
  check('desktop has no touch UI at all', d0.touchUI === null && d0.touchEl === false && !/\bis-touch\b/.test(d0.body) && !/\btouch-on\b/.test(d0.body), JSON.stringify({ ui: d0.touchUI, el: d0.touchEl, body: d0.body }));
  const dGuide = await G(() => {
    const g = window.__game; const hud = document.getElementById('hud');
    hud.classList.remove('hidden'); g.ui.setGuideMinimized(true);
    const out = { guide: g.settings.guide, gtDisplay: getComputedStyle(document.getElementById('guide-toggle')).display, rowDisplay: getComputedStyle(document.querySelector('.guide-row')).display,
      titleDisplay: getComputedStyle(document.querySelector('#hud-objectives .panel-title')).display };
    hud.classList.add('hidden'); g.ui.setGuideMinimized(false);
    return out;
  });
  check('desktop: Guide toggle + Guide Boxes setting are touch-only and even a forced minimize leaves desktop panels untouched', dGuide.guide === 'full' && dGuide.gtDisplay === 'none' && dGuide.rowDisplay === 'none' && dGuide.titleDisplay !== 'none', JSON.stringify(dGuide));
  check('desktop Settings offers Potato / Low / High', d0.qualityButtons.join(',') === 'potato,low,high', d0.qualityButtons.join(','));

  // choose Potato by hand on desktop
  await page.evaluate(() => document.getElementById('btn-settings').click());
  await page.waitForTimeout(250);
  await page.evaluate(() => document.querySelector('#set-quality button[data-q="potato"]').click());
  await page.waitForTimeout(250);
  const dPot = await G(() => {
    const g = window.__game; const gl = g.renderer.getContext();
    return {
      q: g.settings.quality, passOn: g._passOn, shadows: g.renderer.shadowMap.enabled, tm: g.renderer.toneMapping, pr: g.renderer.getPixelRatio(),
      touchActive: g._isTouchActive(), touchUI: g.touchUI, touchEl: !!document.getElementById('touch-ui'), body: document.body.className,
      blobParent: g.enemyBlob.parent === g.scene ? 'scene' : 'other',
      out: document.getElementById('out-quality').textContent, lit: g.house.bulbs.filter((b) => b.light && b.light.visible && b.group.visible).length,
    };
  });
  check('desktop manual Potato applies the cheap render path', dPot.q === 'potato' && dPot.passOn === false && dPot.shadows === false && dPot.tm === 1 && dPot.pr <= 0.7 && dPot.blobParent === 'scene' && dPot.out === 'Potato', JSON.stringify(dPot));
  check('desktop manual Potato adds NO touch controls (mouse + keyboard only)', dPot.touchActive === false && dPot.touchUI === null && dPot.touchEl === false && /\bpotato\b/.test(dPot.body) && !/\bis-touch\b/.test(dPot.body) && !/\btouch-on\b/.test(dPot.body), JSON.stringify({ active: dPot.touchActive, ui: dPot.touchUI, el: dPot.touchEl, body: dPot.body }));
  check('desktop manual Potato dims the light budget to the nearest fixtures', dPot.lit >= 1 && dPot.lit <= 3, `lit=${dPot.lit}`);

  // start a game in desktop Potato: HUD must keep the desktop key hints and no touch UI
  await page.evaluate(() => document.getElementById('btn-settings-close').click());
  await page.waitForTimeout(250);
  await page.evaluate(() => document.getElementById('btn-easy').click());
  await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 8000 });
  await page.waitForTimeout(250);
  const dPlay = await G(() => {
    const g = window.__game;
    const vis = (sel) => { const el = document.querySelector(sel); if (!el) return false; const cs = getComputedStyle(el); return cs.display !== 'none' && el.getBoundingClientRect().width > 0; };
    return { state: g.state, touchEl: !!document.getElementById('touch-ui'), touchElVisible: vis('#touch-ui'), keyhint: getComputedStyle(document.getElementById('hud-keyhint')).display,
      chip: vis('#potato-chip'), hint: document.getElementById('hud-hint').textContent, pointerLocked: g.pointerLocked, touchActive: g._isTouchActive(), slotsWide: document.querySelector('.slot').getBoundingClientRect().width };
  });
  check('desktop Potato gameplay: keyboard hints + chip, no touch pad, hint unchanged', dPlay.state === 'playing' && dPlay.touchEl === false && !dPlay.touchElVisible && dPlay.keyhint !== 'none' && dPlay.chip && /Click the house/i.test(dPlay.hint) && dPlay.touchActive === false && dPlay.slotsWide > 150, JSON.stringify(dPlay));
  const lockedCall = await G(() => {
    const g = window.__game; let called = 0; const c = g.canvas, orig = c.requestPointerLock; c.requestPointerLock = () => { called++; };
    const proto = Object.getPrototypeOf(navigator), desc = Object.getOwnPropertyDescriptor(proto, 'webdriver');
    let err = null;
    try { Object.defineProperty(navigator, 'webdriver', { value: false, configurable: true }); g._lockPointer(); } catch (e) { err = String(e); }
    if (desc) Object.defineProperty(proto, 'webdriver', desc); else { try { delete navigator.webdriver; } catch (e) { /* ignore */ } }
    c.requestPointerLock = orig; return { called, touch: g._isTouchActive(), err };
  });
  check('desktop Potato still takes the pointer-lock path on canvas click', lockedCall.called === 1 && lockedCall.touch === false, JSON.stringify(lockedCall));

  // turn shadows/quality back to High — original path restored
  await page.evaluate(() => { const g = window.__game; g.settings.quality = 'high'; g._applySettings(true); });
  await page.waitForTimeout(200);
  const dHi = await G(() => {
    const g = window.__game;
    return { q: g.settings.quality, passOn: g._passOn, shadows: g.renderer.shadowMap.enabled, tm: g.renderer.toneMapping, pr: g.renderer.getPixelRatio(), body: document.body.className, enemyParent: g._passOn ? 'pass' : 'main', lit: g.house.bulbs.filter((b) => b.light && b.light.visible && b.group.visible).length };
  });
  check('switching desktop back to High restores the original render path', dHi.q === 'high' && dHi.passOn === true && dHi.shadows === true && dHi.tm === 4 && dHi.pr === 1 && !dHi.body.includes('potato') && dHi.enemyParent === 'pass' && dHi.lit === 12, JSON.stringify(dHi));

  // saved explicit choice on desktop (potato) is respected on next load
  const savedDesk = await G((key) => {
    const g = window.__game;
    localStorage.setItem(key, JSON.stringify({ quality: 'potato' }));
    g._loadSettings(); const a = { q: g.settings.quality, auto: g.potatoAuto };
    localStorage.setItem(key, JSON.stringify({ quality: 'nonsense' }));
    g._loadSettings(); const b = { q: g.settings.quality };
    localStorage.removeItem(key);
    return { a, b };
  }, SAVE_KEY);
  check('desktop respects saved Potato choice; corrupt value falls back to High', savedDesk.a.q === 'potato' && savedDesk.a.auto === false && savedDesk.b.q === 'high', JSON.stringify(savedDesk));

  // Defaults button: High on desktop, Potato on phone (verified through device rules)
  const defs = await G(() => { const g = window.__game; g.ui.openSettings('pause'); document.getElementById('btn-settings-defaults').click(); return { q: g.settings.quality }; });
  check('desktop "Defaults" resolves to High', defs.q === 'high', JSON.stringify(defs));

  const errsD = await G(() => window.__errors.slice());
  check('no runtime errors during the desktop session', errsD.length === 0 && deskLogs.length === 0, JSON.stringify({ errs: errsD, logs: deskLogs }));
  await ctx.close();
}

await browser.close();

section('summary');
console.log(`TOTAL ${results.length}, PASS ${results.length - failed}, FAIL ${failed}`);
if (failed) process.exit(1);
