// Character selector + second hunter (the Man) test for THE HOLLOW HOUSE.
// Usage: node tests/character.mjs        (needs the dev server on 127.0.0.1:5173, or GAME_URL)
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL = process.env.GAME_URL || 'http://127.0.0.1:5173/';
fs.mkdirSync('screenshots', { recursive: true });

const results = [];
let failed = 0;
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail: String(detail).slice(0, 400) });
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -> ' + String(detail).slice(0, 240) : ''}`);
};
const section = (s) => console.log('\n== ' + s + ' ==');

const browser = await chromium.launch({
  executablePath: CHROME, headless: true,
  args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('[console.error] ' + m.text()); });
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')));

const G = (fn, arg) => page.evaluate(fn, arg);
const clickDom = (id) => page.evaluate((i) => { const el = document.getElementById(i); if (el) el.click(); }, id);
const errs = () => G(() => window.__errors.slice());

const rect = (sel) => G((s) => {
  const el = document.querySelector(s); if (!el) return null;
  const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
  return { x: +r.x.toFixed(0), y: +r.y.toFixed(0), w: +r.width.toFixed(0), h: +r.height.toFixed(0), right: +r.right.toFixed(0), bottom: +r.bottom.toFixed(0),
    visible: cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0 && r.width > 0 && r.height > 0 };
}, sel);

const menuState = () => G(() => {
  const g = window.__game, sel = document.getElementById('char-select');
  return {
    state: g.state, selected: g.selectedChar, saved: localStorage.getItem('hollow-house-character-v1'),
    active: [...document.querySelectorAll('.char-card.active')].map((e) => e.id),
    loadingCard: [...document.querySelectorAll('.char-card.loading')].map((e) => e.id),
    loading: sel.classList.contains('loading'), error: sel.classList.contains('error'),
    status: document.getElementById('char-status').textContent,
    hasKick: !!g.enemy.hasKick, enemyChar: g.enemy.assets && g.enemy.assets.meta ? g.enemy.assets.meta.character : null,
    loaded: !!g.charAssets[g.selectedChar], errs: window.__errors.slice(),
  };
});

const t0 = Date.now();
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready === true || !!window.__bootError, null, { timeout: 180000 });
console.log('boot ms', Date.now() - t0, 'bootError', await G(() => window.__bootError || null));
await page.waitForTimeout(500);

// ====================================================================== 1. boot & default hunter
section('boot & default hunter');
{
  const m = await menuState();
  const fx = await G(() => document.getElementById('fx-jumpscare').className);
  check('boots to the menu with the original Boy selected by default', m.state === 'menu' && m.selected === 1 && m.active.join() === 'char-1' && m.loaded && !m.hasKick && m.enemyChar === 1, JSON.stringify({ ...m, errs: undefined }));
  check('default hunter has no kick action (original catch path)', m.hasKick === false && m.enemyChar === 1);
  check('Boy status line shown, no loading/error state', /Boy/.test(m.status) && !m.loading && !m.error, m.status);
  check('jumpscare overlay is not in kick mode by default', !/\bkick\b/.test(fx), fx);
  const imgs = await G(() => ['enemy-1.png', 'enemy-2.png'].map((f) => { const im = [...document.querySelectorAll('.char-portrait img')].find((e) => (e.getAttribute('src') || '').includes(f)); return im ? { f, ok: im.complete && im.naturalWidth > 0, w: im.naturalWidth, h: im.naturalHeight } : { f, ok: false }; }));
  check('both character portraits load', imgs.every((i) => i.ok), JSON.stringify(imgs));
  const sel = await rect('#char-select'), note = await rect('.menu-note');
  check('1280x720: selector and note visible, no overlap, both inside the viewport',
    sel && note && sel.visible && note.visible && sel.bottom <= note.y && sel.x >= 0 && sel.right <= 1280 && note.bottom <= 720 && sel.y >= 0,
    JSON.stringify({ sel, note }));
}

// ====================================================================== 2. responsive selector
section('responsive selector');
{
  await page.setViewportSize({ width: 900, height: 700 }); await page.waitForTimeout(350);
  const sel = await rect('#char-select'), note = await rect('.menu-note'), c1 = await rect('#char-1'), c2 = await rect('#char-2'), easy = await rect('#btn-easy');
  const overflow = await G(() => document.documentElement.scrollWidth - window.innerWidth);
  check('900x700: selector stays visible above the title, paper note hidden',
    sel && sel.visible && sel.x >= 0 && sel.right <= 900 && sel.y >= 0 && sel.bottom <= 700 && note && !note.visible && (await rect('.menu-left')).visible,
    JSON.stringify({ sel, note, easy }));
  check('900x700: both hunter cards fit side by side, no horizontal overflow',
    c1 && c2 && c1.visible && c2.visible && c1.right <= c2.x && c2.right <= sel.right && overflow <= 1, JSON.stringify({ c1, c2, overflow }));

  await page.setViewportSize({ width: 1280, height: 600 }); await page.waitForTimeout(350);
  const sel2 = await rect('#char-select'), note2 = await rect('.menu-note');
  check('1280x600 (short desktop): selector and note still fit without overlap',
    sel2 && note2 && sel2.visible && note2.visible && sel2.y >= 0 && note2.bottom <= 600 && (sel2.bottom <= note2.y || note2.bottom <= sel2.y),
    JSON.stringify({ sel: sel2, note: note2 }));

  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(350);
  const sel3 = await rect('#char-select'), c13 = await rect('#char-1'), c23 = await rect('#char-2');
  const overflow3 = await G(() => document.documentElement.scrollWidth - window.innerWidth);
  check('390x844 (phone): selector fits and both cards stay usable', sel3 && sel3.visible && sel3.x >= 0 && sel3.right <= 390 && c13 && c23 && c23.right <= sel3.right && overflow3 <= 1, JSON.stringify({ sel: sel3, c13, c23, overflow: overflow3 }));

  await page.setViewportSize({ width: 1280, height: 720 }); await page.waitForTimeout(350);
}

// ====================================================================== 3. pick the Man (lazy load)
section('pick the Man (lazy load)');
const SCALE2 = 1.28, BULK_X2 = 1.20, BULK_Z2 = 1.12, WALK2 = 1.485;
let char2LoadMs = 0;
{
  await clickDom('char-2');
  await page.waitForTimeout(60);
  const during = await menuState();
  check('clicking the Man starts a loading state on his card, saved choice = 2', during.selected === 2 && during.active.join() === 'char-2' && during.loading && during.loadingCard.join() === 'char-2' && during.saved === '2' && !during.loaded,
    JSON.stringify({ sel: during.selected, active: during.active, loading: during.loading, status: during.status }));
  const tl = Date.now();
  await page.waitForFunction(() => { const g = window.__game; return g.selectedChar === 2 && !!g.charAssets[2] && g.enemy.hasKick && !document.getElementById('char-select').classList.contains('loading'); }, null, { timeout: 180000 });
  char2LoadMs = Date.now() - tl;
  const m = await menuState();
  const meta = await G(() => {
    const g = window.__game, a = g.charAssets[2], m = a.meta, e = g.enemy;
    let sk = null, mat = null;
    e.model.traverse((o) => { if (!sk && o.isSkinnedMesh) sk = o; if (!mat && o.isMesh) mat = o.material; });
    let height = 0;
    if (sk) {
      sk.updateWorldMatrix(true, false); sk.geometry.computeBoundingBox();
      const b = sk.geometry.boundingBox.clone().applyMatrix4(sk.matrixWorld);
      height = +(b.max.y - b.min.y).toFixed(3);
    }
    return {
      char: m.character, walkSpeed: m.walk.baseWalkSpeed, loadMs: Math.round(m.loadMs || 0),
      walkClip: a.walkClip.name, danceClip: a.danceClip.name, kickClip: a.kickClip && a.kickClip.name, kickDur: a.kickClip && +a.kickClip.duration.toFixed(2),
      danceSrc: m.dance && m.dance.name, kickSrc: m.kick && m.kick.name,
      kickBones: m.kick && m.kick.retargetedBones, hipsRatio: m.kick && m.kick.hipsRatio,
      baseWalkSpeed: e.baseWalkSpeed, modelScale: e.modelScale, scale: m.scale, bulk: m.bulk, height,
      rootScale: e.model.scale.toArray().map((v) => +v.toFixed(6)), manLook: m.look, authored: m.authoredMaterials && m.authoredMaterials[0],
      mat: mat ? { type: mat.type, color: mat.color.getHexString(), specular: mat.specular.getHexString(), shininess: mat.shininess, emissive: mat.emissive.getHexString(), ei: mat.emissiveIntensity, emap: !!mat.emissiveMap, mapW: mat.map && mat.map.image && mat.map.image.width, mapTag: mat.map && mat.map.image && mat.map.image.tagName, mapName: mat.map && mat.map.name } : null,
      kickDurEnemy: e.kickDuration,
      kickLoop: e.kickAction && e.kickAction.loop, kickClamp: e.kickAction && e.kickAction.clampWhenFinished,
      modelParented: e.model.parent === e.group, groupChildren: e.group.children.length, animMode: e.animMode,
    };
  });
  console.log('char2 load ms', char2LoadMs, JSON.stringify(meta));
  check('Man finishes loading: active card, status line, cached assets', m.selected === 2 && m.active.join() === 'char-2' && /Man/.test(m.status) && !m.loading && !m.error && m.loaded && m.saved === '2', JSON.stringify({ ...m, errs: undefined }));
  check('Man brings the kick action (hasKick) and replaces the Boy on the same enemy', m.hasKick && m.enemyChar === 2 && meta.modelParented && meta.groupChildren === 1 && meta.animMode === 'walk', JSON.stringify(meta));
  check('Man clips are the authored character2 files (walk / dance / kick)', /human_000089/.test(meta.walkClip) && /human_000009/.test(meta.danceSrc) && /human_000018/.test(meta.kickSrc) && meta.kickClip === 'KickRetargeted' && meta.kickDur >= 1.4 && meta.kickDur <= 1.6, JSON.stringify({ walk: meta.walkClip, danceSrc: meta.danceSrc, kickSrc: meta.kickSrc, kickClip: meta.kickClip, kickDur: meta.kickDur }));
  check('kick clip retargeted onto the rig and set to play once and hold', meta.kickBones >= 40 && meta.kickLoop === 2200 && meta.kickClamp === true, JSON.stringify({ bones: meta.kickBones, loop: meta.kickLoop, clamp: meta.kickClamp }));
  check('Man is drawn as a big 90 kg man: 1.28x height (~2.19 m) with 1.20x/1.12x girth, and walk speed scaled to match his stride', meta.scale === SCALE2 && meta.modelScale === SCALE2 && meta.bulk && meta.bulk.x === BULK_X2 && meta.bulk.z === BULK_Z2 && Math.abs(meta.rootScale[0] - 0.01 * SCALE2 * BULK_X2) < 1e-6 && Math.abs(meta.rootScale[1] - 0.01 * SCALE2) < 1e-6 && Math.abs(meta.rootScale[2] - 0.01 * SCALE2 * BULK_Z2) < 1e-6 && meta.height > 2.14 && meta.height < 2.24 && meta.walkSpeed > WALK2 * BULK_Z2 - 0.03 && meta.walkSpeed < WALK2 * BULK_Z2 + 0.03 && Math.abs(meta.baseWalkSpeed - meta.walkSpeed * SCALE2) < 1e-6, JSON.stringify({ scale: meta.scale, modelScale: meta.modelScale, bulk: meta.bulk, rootScale: meta.rootScale, height: meta.height, walkSpeed: meta.walkSpeed, baseWalkSpeed: meta.baseWalkSpeed, hipsRatio: meta.hipsRatio }));
  check('Man look: matte white-boosted material with the lifted diffuse+emissive map (authored snapshot still cccccc/25)', meta.manLook && meta.manLook.gamma === 0.74 && meta.manLook.gain === 1.04 && meta.manLook.emissive === 0.11 && meta.mat && meta.mat.type === 'MeshPhongMaterial' && meta.mat.color === 'ffffff' && meta.mat.specular === '080808' && meta.mat.shininess === 4 && meta.mat.emissive === 'ffffff' && Math.abs(meta.mat.ei - 0.11) < 1e-6 && meta.mat.emap === true && meta.mat.mapW === 2048 && meta.mat.mapTag === 'CANVAS' && /_ManLift$/.test(meta.mat.mapName) && meta.authored && meta.authored.color === 'cccccc' && meta.authored.specular === 'cccccc' && meta.authored.shininess === 25, JSON.stringify({ mat: meta.mat, authored: meta.authored }));
  const di = await G(() => window.__game.debugInfo());
  check('debugInfo reports character 2 loaded with kick', di.character === 2 && di.characterLoaded === true && di.enemy.hasKick === true && di.enemy.kicking === false, JSON.stringify({ character: di.character, characterLoaded: di.characterLoaded, hasKick: di.enemy.hasKick }));
}

// ====================================================================== 4. switching between cached hunters
section('switching cached hunters');
{
  await clickDom('char-1'); await page.waitForTimeout(450);
  const a = await menuState();
  const m1 = await G(() => {
    const e = window.__game.enemy; let mat = null;
    e.model.traverse((o) => { if (!mat && o.isMesh) mat = o.material; });
    return { anim: e.animMode, walkRunning: e.walkAction.isRunning(), modelParented: e.model.parent === e.group, groupChildren: e.group.children.length, baseWalkSpeed: e.baseWalkSpeed, color: mat.color.getHexString(), specular: mat.specular.getHexString(), shininess: mat.shininess, ei: mat.emissiveIntensity, emap: !!mat.emissiveMap, scale: e.model.scale.x };
  });
  check('picking the Boy back is instant: no kick, original Boy materials/scale restored untouched (cccccc, shininess 25, no emissive), saved choice = 1', a.selected === 1 && a.active.join() === 'char-1' && !a.hasKick && a.enemyChar === 1 && !a.loading && a.saved === '1' && /Boy/.test(a.status) && m1.modelParented && m1.groupChildren === 1 && m1.anim === 'walk' && m1.color === 'cccccc' && m1.specular === 'cccccc' && m1.shininess === 25 && m1.ei === 0 && m1.emap === false && Math.abs(m1.scale - 0.01) < 1e-6 && Math.abs(m1.baseWalkSpeed - 1.14) < 0.02, JSON.stringify({ ...a, errs: undefined, m1 }));
  await clickDom('char-2'); await page.waitForTimeout(450);
  const b = await menuState();
  const m2 = await G(() => { const e = window.__game.enemy; let mat = null; e.model.traverse((o) => { if (!mat && o.isMesh) mat = o.material; }); return { color: mat.color.getHexString(), specular: mat.specular.getHexString(), shininess: mat.shininess, emap: !!mat.emissiveMap, ei: mat.emissiveIntensity, scale: e.model.scale.x, baseWalkSpeed: e.baseWalkSpeed }; });
  check('picking the Man again is instant from cache: kick restored, look + height still applied, saved choice = 2', b.selected === 2 && b.active.join() === 'char-2' && b.hasKick && b.enemyChar === 2 && !b.loading && b.saved === '2' && m2.color === 'ffffff' && m2.specular === '080808' && m2.shininess === 4 && m2.emap && Math.abs(m2.ei - 0.11) < 1e-6 && Math.abs(m2.scale - 0.01 * SCALE2 * BULK_X2) < 1e-6 && Math.abs(m2.baseWalkSpeed - WALK2 * BULK_Z2 * SCALE2) < 0.03, JSON.stringify({ ...b, errs: undefined, m2 }));
}

// ====================================================================== 5. Easy with the Man: dance + kick catch
section('Easy with the Man: music-box dance and kick catch');
{
  await G(() => window.__game.audio.init());
  await clickDom('btn-easy');
  await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 15000 }).catch(async () => { console.log('start retry', JSON.stringify(await G(() => ({ state: window.__game.state, audio: window.__game.audio.ready, errs: window.__errors })))); await clickDom('btn-easy'); await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 15000 }); });
  await page.waitForTimeout(300);
  const p = await G(() => { const g = window.__game, e = g.enemy, i = g.debugInfo(); return { state: g.state, mode: i.mode, character: i.character, enemyChar: g._enemyAssets.meta.character, hasKick: i.enemy.hasKick, anim: i.enemy.anim, walkRunning: e.walkAction.isRunning(), kickRunning: e.kickAction.isRunning(), modelParented: e.model.parent === e.group, groupChildren: e.group.children.length, baseWalkSpeed: e.baseWalkSpeed, uses: i.deviceUsesLeft, fov: +g.camera.fov.toFixed(1) }; });
  check('Easy starts with the Man as the hunter (kick action live, authored walk playing)', p.state === 'playing' && p.mode === 'easy' && p.character === 2 && p.enemyChar === 2 && p.hasKick && p.anim === 'walk' && p.walkRunning && !p.kickRunning && p.modelParented && p.groupChildren === 1 && p.uses === 3, JSON.stringify(p));

  // music box: the Man dances with his own dance clip
  const dance = await G(() => {
    const g = window.__game, e = g.enemy;
    g.keys.clear(); e.aiPaused = false; g.debugEnemy(0.75, 0, 4.6, 'PATROL'); g.debugTeleport(0.75, 0, 7.3, Math.PI);
    g.deviceCooldown = 0; e.grace = 0; e.danceTimer = 0; e.path = null;
    const usesBefore = g.deviceUsesLeft;
    g.useDevice();
    g.debugAdvance(0.6, 1 / 60);
    const during = { state: e.state, anim: e.animMode, danceRunning: e.danceAction.isRunning(), danceClip: e.danceAction.getClip().name, clipSrc: e.meta && e.meta.dance && e.meta.dance.name, weight: +e.danceAction.weight.toFixed(2), walkWeight: +e.walkAction.weight.toFixed(2), uses: g.deviceUsesLeft, danceCount: e.danceCount, danceTime: +e.danceAction.time.toFixed(2) };
    g.debugAdvance(8.4, 1 / 30);
    const after = { state: e.state, anim: e.animMode, grace: +e.grace.toFixed(2), danceCount: e.danceCount, usesBefore };
    e.aiPaused = true; e.grace = 0; e.danceTimer = 0; g.deviceCooldown = 0;
    return { during, after };
  });
  check('music box: the Man dances with the character2 dance clip and consumes one use', dance.during.state === 'DANCE' && dance.during.anim === 'dance' && dance.during.danceRunning && /human_000009/.test(dance.during.clipSrc) && dance.during.weight > 0.8 && dance.during.walkWeight < 0.2 && dance.during.uses === 2, JSON.stringify({ during: dance.during, after: dance.after }));
  check('dance ends after ~8 s with the safety window and walk resumes', dance.after.state !== 'DANCE' && dance.after.anim === 'walk' && dance.after.grace > 0 && dance.after.danceCount === 1, JSON.stringify(dance.after));

  // kick catch timeline (deterministic fixed-step advance)
  const k = await G(() => {
    const g = window.__game, e = g.enemy, fx = document.getElementById('fx-jumpscare');
    g.keys.clear(); e.aiPaused = true;
    g.debugTeleport(0.75, 0, 7.3, Math.PI); g.debugAdvance(1.2, 1 / 60);
    const base = { fov: +g.camera.fov.toFixed(2), cam: g.camera.position.toArray().map((v) => +v.toFixed(3)), yaw: +g.player.yaw.toFixed(3) };
    g.debugEnemy(0.75, 0, 12, 'PATROL');
    g.onCaught('caught');
    const start = { state: g.state, kickDist: +(g._kickDist || 0).toFixed(2), lookY: g._jsPos ? +g._jsPos.y.toFixed(2) : 0, kick: !!(g.catchInfo && g.catchInfo.kick), seq: g.debugInfo().catchSeq, fx: fx.className, kicking: e.kicking, anim: e.animMode, kickRunning: e.kickAction.isRunning() };
    g.debugAdvance(0.49, 1 / 60);
    const pre = { t: +g.catchInfo.time.toFixed(3), impacted: g.catchInfo.impacted, hit: fx.classList.contains('hit'), kickCls: fx.classList.contains('kick'), hidden: fx.classList.contains('hidden'), kickTime: +e.kickAction.time.toFixed(3), timeScale: e.kickAction.timeScale, fov: +g.camera.fov.toFixed(2), light: +g.jsLight.intensity.toFixed(2), cam: g.camera.position.toArray().map((v) => +v.toFixed(3)) };
    g.debugAdvance(0.02, 1 / 60);
    const hit = { t: +g.catchInfo.time.toFixed(3), impacted: g.catchInfo.impacted, hit: fx.classList.contains('hit'), seq: g.debugInfo().catchSeq, light: +g.jsLight.intensity.toFixed(2), fov: +g.camera.fov.toFixed(2), timeScale: e.kickAction.timeScale, kickTime: +e.kickAction.time.toFixed(3) };
    g.debugAdvance(0.12, 1 / 60);
    const peak = { t: +g.catchInfo.time.toFixed(3), fov: +g.camera.fov.toFixed(2), cam: g.camera.position.toArray().map((v) => +v.toFixed(3)), hit: fx.classList.contains('hit'), timeScale: e.kickAction.timeScale, kickTime: +e.kickAction.time.toFixed(3), hurtFlash: g.hurtFlash };
    g.debugAdvance(0.45, 1 / 60);
    const hold = { t: +g.catchInfo.time.toFixed(3), kickTime: +e.kickAction.time.toFixed(3), fov: +g.camera.fov.toFixed(2), light: +g.jsLight.intensity.toFixed(2), hit: fx.classList.contains('hit'), state: g.state };
    g.debugAdvance(0.60, 1 / 60);
    const near = { t: +g.catchInfo.time.toFixed(3), state: g.state, hit: fx.classList.contains('hit'), seq: g.debugInfo().catchSeq };
    g.debugAdvance(0.10, 1 / 60);
    return { base, start, pre, hit, peak, hold, near, stateEnd: g.state, seqEnd: g.debugInfo().catchSeq, fxEnd: fx.className };
  });
  check('catch: the Man starts his kick 3.07 m ahead (2.4 × 1.28 height scale, look height 1.74) and the scene-through overlay is on (kick mode, no hit yet)', k.start.state === 'caught' && k.start.kick && k.start.kickDist === 3.07 && k.start.lookY > 1.71 && k.start.lookY < 1.77 && k.start.seq && k.start.seq.kick === true && k.start.kicking && k.start.anim === 'kick' && k.start.kickRunning && /\bon\b/.test(k.start.fx) && /\bkick\b/.test(k.start.fx) && !/\bhit\b/.test(k.start.fx), JSON.stringify(k.start));
  check('kick wind-up: at 0.49 s the boot has not landed yet (no hit class, fov still 72, camera still)', !k.pre.impacted && !k.pre.hit && !k.pre.hidden && k.pre.kickCls && Math.abs(k.pre.fov - k.base.fov) < 0.05 && Math.abs(k.pre.fov - 72) < 0.1 && Math.abs(k.pre.cam[2] - k.base.cam[2]) < 0.02 && k.pre.timeScale === 1 && k.pre.kickTime >= 0.44 && k.pre.kickTime <= 0.52, JSON.stringify(k.pre));
  check('impact at ~0.5 s: hit flash on, slow-motion hold, light spike, hurt flash', k.hit.impacted && k.hit.hit && k.hit.seq && k.hit.seq.impacted && k.hit.timeScale <= 0.08 && k.hit.light > 2.5 && k.hit.fov < 72, JSON.stringify(k.hit));
  check('impact kickback: camera punches back ~0.16 m, pops up ~0.05 m and fov punches in by 8', Math.abs(k.peak.cam[0] - k.base.cam[0]) < 0.06 && Math.abs(k.peak.cam[2] - (k.base.cam[2] - 0.16)) < 0.05 && Math.abs(k.peak.cam[1] - (k.base.cam[1] + 0.05)) < 0.03 && Math.abs(k.peak.fov - (k.base.fov - 8)) < 0.3, JSON.stringify({ base: k.base, peak: k.peak }));
  check('slow-motion hold: clip barely advances during the remaining half second, hit stays on', k.hold.kickTime > k.peak.kickTime && k.hold.kickTime - k.peak.kickTime < 0.08 && k.hold.hit && k.hold.kickTime >= 0.48 && k.hold.kickTime <= 0.62, JSON.stringify({ peak: k.peak.kickTime, hold: k.hold }));
  check('kick sequence still holds at 1.68 s then ends at ~1.72 s and hands over to the respawn fade', k.near.state === 'caught' && k.near.t >= 1.62 && k.near.t < 1.72 && k.near.hit && k.stateEnd === 'respawning' && k.seqEnd === null && k.fxEnd.includes('hidden'), JSON.stringify({ near: k.near, stateEnd: k.stateEnd, seqEnd: k.seqEnd, fxEnd: k.fxEnd }));

  await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 15000 });
  await G(() => window.__game.debugAdvance(0.5, 1 / 60));
  const after = await G(() => {
    const g = window.__game, e = g.enemy, fx = document.getElementById('fx-jumpscare'), i = g.debugInfo();
    return { state: i.state, caught: i.caught, day: i.day, character: i.character, enemyChar: g._enemyAssets.meta.character, hasKick: i.enemy.hasKick, kicking: i.enemy.kicking, anim: i.enemy.anim, kickRunning: e.kickAction.isRunning(), walkRunning: e.walkAction.isRunning(), seq: i.catchSeq, fx: fx.className, hit: fx.classList.contains('hit'), kickCls: fx.classList.contains('kick'), fov: +g.camera.fov.toFixed(1), modelParented: e.model.parent === e.group, groupChildren: e.group.children.length, errs: window.__errors.slice() };
  });
  check('after the kick: one day lost, Man restored to walk on the same character, overlays cleared, fov restored', after.state === 'playing' && after.caught === 1 && after.day === 2 && after.character === 2 && after.enemyChar === 2 && after.hasKick && !after.kicking && after.anim === 'walk' && after.walkRunning && !after.kickRunning && after.seq === null && !after.hit && !after.kickCls && after.fx.includes('hidden') && Math.abs(after.fov - 72) < 1.5 && after.modelParented && after.groupChildren === 1, JSON.stringify(after));
  check('no runtime errors after dance + kick catch', (await errs()).length === 0, JSON.stringify(await errs()));
}

// ====================================================================== 6. reload: saved choice boots into the Man, starting waits for the background load
section('reload with saved Man');
{
  const savedBefore = await G(() => localStorage.getItem('hollow-house-character-v1'));
  const t1 = Date.now();
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__ready === true || !!window.__bootError, null, { timeout: 180000 });
  console.log('reload boot ms', Date.now() - t1);
  const atReady = await menuState();
  check('reload remembers the Man (active card, saved choice 2) and starts loading him in the background', savedBefore === '2' && atReady.state === 'menu' && atReady.selected === 2 && atReady.active.join() === 'char-2' && atReady.saved === '2', JSON.stringify({ ...atReady, errs: undefined }));
  console.log('at ready', JSON.stringify({ loading: atReady.loading, loaded: atReady.loaded, status: atReady.status, hasKick: atReady.hasKick }));
  // start Easy right away (while the background load may still be running): startGame must await the pending load
  await G(() => window.__game.audio.init());
  await clickDom('btn-easy');
  const t2 = Date.now();
  await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 180000 });
  const waitMs = Date.now() - t2;
  await page.waitForTimeout(250);
  const p = await G(() => { const g = window.__game, i = g.debugInfo(); return { state: i.state, character: i.character, characterLoaded: i.characterLoaded, enemyChar: g._enemyAssets.meta.character, hasKick: i.enemy.hasKick, anim: i.enemy.anim, baseWalkSpeed: g.enemy.baseWalkSpeed, saved: localStorage.getItem('hollow-house-character-v1'), cards: [...document.querySelectorAll('.char-card')].map((e) => e.id + ':' + e.className), status: document.getElementById('char-status').textContent }; });
  console.log('start waited ms', waitMs, JSON.stringify(p));
  check('clicking Start while the Man is still loading waits for him and starts the game with him', p.state === 'playing' && p.character === 2 && p.characterLoaded && p.enemyChar === 2 && p.hasKick && p.anim === 'walk' && p.saved === '2' && p.cards.every((c) => !/loading/.test(c)) && Math.abs(p.baseWalkSpeed - WALK2 * BULK_Z2 * SCALE2) < 0.03, JSON.stringify(p));
  await G(() => window.__game._enterMenu());
  await page.waitForTimeout(300);
}

// ====================================================================== 7. load failure keeps the Boy
section('load failure falls back to the Boy');
{
  await page.route(/\/character2\//, (r) => r.abort('failed'));
  await G(() => { const g = window.__game; delete g.charAssets[2]; delete g.charLoads[2]; });
  await clickDom('char-2');
  await page.waitForFunction(() => window.__game.selectedChar === 1 && document.getElementById('char-status').textContent.includes('Could not load'), null, { timeout: 30000 });
  await page.waitForTimeout(200);
  const f = await G(() => { const g = window.__game; const sel = document.getElementById('char-select'); return { selected: g.selectedChar, saved: localStorage.getItem('hollow-house-character-v1'), active: [...document.querySelectorAll('.char-card.active')].map((e) => e.id), loading: sel.classList.contains('loading'), error: sel.classList.contains('error'), status: document.getElementById('char-status').textContent, hasKick: !!g.enemy.hasKick, enemyChar: g.enemy.assets && g.enemy.assets.meta.character, cached2: !!g.charAssets[2], toasts: [...document.querySelectorAll('#hud-toasts .toast')].map((e) => e.textContent), modelParented: g.enemy.model.parent === g.enemy.group, groupChildren: g.enemy.group.children.length, lastErr: g.lastCharError || '' }; });
  check('failed load: falls back to the Boy, clears loading, shows error line + toast, saved choice = 1', f.selected === 1 && f.saved === '1' && f.active.join() === 'char-1' && !f.loading && f.error && /keeping the Boy/.test(f.status) && !f.hasKick && f.enemyChar === 1 && !f.cached2 && f.modelParented && f.groupChildren === 1 && f.toasts.some((t) => /failed to load/i.test(t)), JSON.stringify(f));

  await page.unroute(/\/character2\//);
  await clickDom('char-2');
  await page.waitForTimeout(120);
  const retry = await menuState();
  await clickDom('char-1'); await page.waitForTimeout(350);
  const back = await menuState();
  check('after a failure clicking the Man retries (loading starts again) and the Boy can be kept', retry.selected === 2 && retry.loading && retry.loadingCard.join() === 'char-2' && !retry.error && back.selected === 1 && back.active.join() === 'char-1' && !back.loading && !back.hasKick && back.saved === '1', JSON.stringify({ retry: { selected: retry.selected, loading: retry.loading, status: retry.status }, back: { selected: back.selected, loading: back.loading, saved: back.saved, hasKick: back.hasKick } }));
}

// ====================================================================== summary
section('summary');
const runtimeErrs = await errs();
const realErrs = logs.filter((l) => !/GL Driver Message|ReadPixels/.test(l) && !/Character 2 failed to load|net::ERR_FAILED|Failed to load resource/.test(l));
console.log('runtime __errors:', JSON.stringify(runtimeErrs));
console.log('console/page errors:', realErrs.length ? realErrs.slice(0, 8).join('\n') : 'none');
check('no unexpected runtime or console errors', runtimeErrs.length === 0 && realErrs.length === 0, JSON.stringify({ runtimeErrs, realErrs: realErrs.slice(0, 3) }));
console.log(`\nTOTAL ${results.length}, PASS ${results.length - failed}, FAIL ${failed}`);
fs.writeFileSync('screenshots/character-report.json', JSON.stringify({ when: new Date().toISOString(), char2LoadMs, results, runtimeErrs, consoleErrors: realErrs }, null, 2));
await browser.close();
process.exit(failed ? 1 : 0);
