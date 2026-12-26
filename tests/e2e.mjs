// End-to-end gameplay test for THE HOLLOW HOUSE.
// Usage: node tests/e2e.mjs [filter]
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
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + String(detail).slice(0, 260) : ''}`);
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

const t0 = Date.now();
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready === true || !!window.__bootError, null, { timeout: 180000 });
console.log('boot ms', Date.now() - t0, 'bootError', await page.evaluate(() => window.__bootError || null));
await page.waitForTimeout(600);

const G = (fn, arg) => page.evaluate(fn, arg);
const clickDom = (id) => page.evaluate((i) => { const el = document.getElementById(i); if (el) el.click(); }, id);
const startMode = async (id) => {
  await page.evaluate(() => { const g = window.__game; if (g.state !== 'menu') g._enterMenu(); });
  await page.waitForTimeout(150);
  await clickDom(id === 'tutorial' ? 'btn-tutorial' : id === 'day' ? 'btn-day' : 'btn-easy');
  await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 8000 });
  await page.waitForTimeout(250);
};
const advance = (s, dt) => G(([s, dt]) => window.__game.debugAdvance(s, dt || 1 / 30), [s, dt || 0]);
const info = () => G(() => window.__game.debugInfo());
const errs = () => G(() => window.__errors.slice());
const waitReal = (ms) => page.waitForTimeout(ms);

// ====================================================================== 1. boot / menu
section('boot & menu');
{
  const m = await G(() => ({
    state: window.__game.state, ready: window.__ready, errs: window.__errors,
    loadingHidden: document.getElementById('screen-loading').classList.contains('hidden'),
    menuVisible: !document.getElementById('screen-menu').classList.contains('hidden'),
    buttons: ['btn-tutorial', 'btn-easy', 'btn-day', 'btn-settings', 'btn-howto'].map((id) => !!document.getElementById(id)),
    canvas: !!window.__game.canvas, renderer: !!window.__game.renderer,
  }));
  check('boots without boot error', !(await G(() => window.__bootError)), '');
  check('menu visible after load', m.state === 'menu' && m.menuVisible && m.loadingHidden, JSON.stringify(m));
  check('all menu buttons present', m.buttons.every(Boolean));
  check('no runtime errors at menu', m.errs.length === 0, JSON.stringify(m.errs));
}

// ====================================================================== 2. tutorial mode
section('tutorial mode');
let tut;
{
  await startMode('tutorial');
  let i = await info();
  check('tutorial starts', i.state === 'playing' && i.mode === 'tutorial', JSON.stringify(i.player));
  check('tutorial has unlimited device uses', i.deviceUsesLeft === 'inf');
  check('tutorial badge shown', await G(() => document.getElementById('hud-mode')?.textContent.includes('TUTORIAL')), await G(() => document.getElementById('hud-mode')?.textContent));
  check('tutorial objectives visible', await G(() => !document.getElementById('hud-tutorial')?.classList.contains('hidden')));

  // he roams / follows and stops ~2 m away, never catches
  await G(() => {
    const g = window.__game, e = g.enemy, p = g.player;
    g.debugTeleport(0.75, 0, 7.3, Math.PI);
    g.debugEnemy(0.75, 0, 4.6, 'FOLLOW');
    e.goal = { x: 0.75, y: 0, z: 7.3 }; e._repath();
  });
  await advance(5.0);
  i = await info();
  check('tutorial enemy follows and stops about 2 m away', (i.enemy.state === 'FOLLOW' || i.enemy.state === 'LISTEN') && i.enemy.dist > 1.6 && i.enemy.dist < 2.45, JSON.stringify(i.enemy));
  await G(() => { window.__game.onCaught('caught'); });
  i = await info();
  check('tutorial never catches (forced catch ignored)', i.state === 'playing' && i.caught === 0, `state=${i.state} caught=${i.caught}`);

  // movement + collision (real keys)
  await G(() => { const g = window.__game; g.debugTeleport(0.75, 0, 7.0, Math.PI); g.keys.clear(); });
  await page.keyboard.down('KeyW');
  await advance(1.2);
  await page.keyboard.up('KeyW');
  let p = (await info()).player;
  check('W moves forward and door/porch stops player', p.z > 8.2 && p.z < 9.0, JSON.stringify(p));
  await G(() => { const g = window.__game; g.debugTeleport(0.75, 0, 7.2, 0); g.keys.clear(); });
  await page.keyboard.down('KeyW');
  await advance(0.8);
  await page.keyboard.up('KeyW');
  p = (await info()).player;
  check('W walks across foyer', p.z < 5.9 && p.z > 4.2 && Math.abs(p.x - 0.75) < 0.1, JSON.stringify(p));

  // stairs (walk up main staircase with real movement)
  await G(() => { const g = window.__game; g.debugTeleport(-3.45, 0, 8.1, 0); g.keys.clear(); });
  await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyW');
  await advance(2.6);
  await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft');
  p = (await info()).player;
  check('main staircase can be climbed to upstairs', Math.abs(p.y - 3.2) < 0.15 && p.z < 3.0 && p.z > 1.5, JSON.stringify(p));

  // container search via scan+interact
  await G(() => {
    const g = window.__game, hc = g.house.containers.foyer_drawer, pp = hc.promptPos;
    const len = Math.hypot(pp.x - hc.center.x, pp.z - hc.center.z) || 1;
    const dx = (pp.x - hc.center.x) / len, dz = (pp.z - hc.center.z) / len;
    g.debugTeleport(hc.center.x + dx * (len + 0.65), 0, hc.center.z + dz * (len + 0.65), 0);
    g.debugLookAt(pp.x, pp.y, pp.z);
  });
  const cRes = await G(() => window.__game.debugInteract());
  const cState = await G(() => ({ searched: window.__game.containers.foyer_drawer.searched, items: window.__game.groundItems.length, opened: window.__game.containersOpened }));
  check('container search works via E interaction scan', cRes && cRes.type === 'container' && cState.searched && cState.opened === 1, JSON.stringify({ cRes, cState }));
  // spawn the rest of the random layout's items on the floor so pickup/note tests have targets
  await G(() => window.__game.debugSearchAll());

  // pickup an item from ground
  const pickRes = await G(() => {
    const g = window.__game, item = g.groundItems.find((x) => x.kind === 'item' && !x.taken);
    if (!item) return { noItem: true, kinds: g.groundItems.map((x) => x.kind) };
    const before = g.hand;
    g._takePickup(item); return { before, after: g.hand, title: item.title };
  });
  check('pickup fills hand and consumes ground item', pickRes.after && pickRes.after !== pickRes.before, JSON.stringify(pickRes));

  // note modal + notebook
  const noteRes = await G(() => {
    const g = window.__game; const note = g.groundItems.find((x) => (x.kind === 'clue' || x.kind === 'lore') && !x.taken);
    if (!note) return { noNote: true, n: g.groundItems.length };
    g._takePickup(note);
    return { modal: g.ui.modal, title: document.getElementById('note-title').textContent, kind: note.kind, clues: g.clues.length, notes: g.notes.length };
  });
  check('reading a note/clue opens note modal and saves it', noteRes.modal === 'note' && noteRes.title.length > 0, JSON.stringify(noteRes));
  await clickDom('note-close');
  await waitReal(120);
  await G(() => window.__game.openNotebook());
  const nb = await G(() => ({ modal: window.__game.ui.modal, visible: !document.getElementById('modal-notebook').classList.contains('hidden'), html: document.getElementById('nb-clues').textContent + '|' + document.getElementById('nb-notes').textContent }));
  check('notebook opens with saved entries', nb.modal === 'notebook' && nb.visible && nb.html.length > 20, JSON.stringify({ modal: nb.modal, len: nb.html.length }));
  await clickDom('nb-close'); await waitReal(120);

  // hide + exit
  const hideRes = await G(() => {
    const g = window.__game; g.debugTeleport(3.27, 0, 7.4, 0);
    g.debugLookAt(4.0, 1.2, 7.4);
    const r = g.debugInteract();
    const hid = g.player.hiding; const shown = document.getElementById('fx-hiding').classList.contains('on');
    const r2 = g.debugInteract(); // exit hide
    return { r, hid, shown, after: g.player.hiding, exitR: r2 };
  });
  check('enter hiding spot with E', hideRes.r && hideRes.r.type === 'hide' && hideRes.hid === 'foyer_cupboard' && hideRes.shown, JSON.stringify(hideRes));
  check('leave hiding spot with E', hideRes.exitR && hideRes.exitR.type === 'unhide' && hideRes.after === null, JSON.stringify({ exitR: hideRes.exitR, after: hideRes.after }));

  // dance device: out of range consumes nothing, in range = 8s dance + 2s safety, unlimited
  const oob = await G(() => {
    const g = window.__game; g.debugTeleport(0.75, 0, 7.3, Math.PI); g.debugEnemy(-8.4, 0, -6.2, 'PATROL');
    g.deviceCooldown = 0; g.enemy.grace = 0; g.enemy.danceTimer = 0;
    const before = g.deviceUsesLeft; g.useDevice();
    return { before: String(before), after: String(g.deviceUsesLeft), state: g.enemy.state, dist: +g.enemy.distToPlayer.toFixed(1), toast: document.getElementById('toast')?.textContent };
  });
  check('music box out of range: no use consumed, no dance', (oob.after === 'inf' || oob.after === 'Infinity') && oob.state !== 'DANCE', JSON.stringify(oob));
  await advance(0.5);
  const dance = await G(() => {
    const g = window.__game; g.debugEnemy(0.75, 0, 4.6, 'PATROL');
    g.deviceCooldown = 0; g.useDevice();
    return { state: g.enemy.state, timer: +g.enemy.danceTimer.toFixed(2), uses: String(g.deviceUsesLeft), blind: g.enemy.isBlind(), speed: g.enemy.speed };
  });
  check('music box starts 8 s dance in tutorial', dance.state === 'DANCE' && dance.timer > 7.8 && dance.timer <= 8.0 && dance.blind, JSON.stringify(dance));
  await advance(7.9);
  let d2 = await info();
  check('enemy still dancing just before 8 s', d2.enemy.state === 'DANCE' && d2.enemy.danceTimer > 0, JSON.stringify(d2.enemy));
  await advance(0.2);
  d2 = await info();
  check('after 8 s dance: 2 s safety grace begins, no catch', d2.enemy.state !== 'DANCE' && d2.enemy.grace > 1.6 && d2.enemy.grace <= 2.0 && d2.state === 'playing', JSON.stringify(d2.enemy));
  await advance(2.05);
  d2 = await info();
  check('after safety grace enemy resumes normal behavior', d2.enemy.grace === 0 && d2.enemy.state !== 'DANCE' && d2.state === 'playing', JSON.stringify(d2.enemy));
  check('no runtime errors after tutorial tests', (await errs()).length === 0, JSON.stringify(await errs()));
  tut = d2;
}

// ====================================================================== 3. easy mode + device rules
section('easy mode & music box');
{
  await startMode('easy');
  let i = await info();
  check('easy starts with 5 nights and 3 device uses', i.state === 'playing' && i.mode === 'easy' && i.deviceUsesLeft === 3, JSON.stringify({ mode: i.mode, uses: i.deviceUsesLeft }));
  const badge = await G(() => document.getElementById('hud-mode')?.textContent);
  check('easy HUD badge shows night 1 / 5', /NIGHT 1 \/ 5/.test(badge || ''), badge);
  // out of range consumes no use
  const oob = await G(() => {
    const g = window.__game; g.debugTeleport(0.75, 0, 7.3, Math.PI); g.debugEnemy(-8.4, 0, -6.2, 'PATROL');
    g.deviceCooldown = 0; g.enemy.grace = 0; g.enemy.danceTimer = 0; g.enemy.state = 'PATROL';
    g.useDevice(); return { uses: g.deviceUsesLeft, state: g.enemy.state, dist: +g.enemy.distToPlayer.toFixed(1) };
  });
  check('easy out-of-range device use consumes no use', oob.uses === 3 && oob.state !== 'DANCE', JSON.stringify(oob));
  await advance(0.5);
  const d1 = await G(() => {
    const g = window.__game; g.debugEnemy(0.75, 0, 4.6, 'PATROL'); g.deviceCooldown = 0; g.useDevice();
    return { uses: g.deviceUsesLeft, state: g.enemy.state, timer: +g.enemy.danceTimer.toFixed(2), dist: +g.enemy.distToPlayer.toFixed(2) };
  });
  check('easy first music box use decrements to 2 and starts dance', d1.uses === 2 && d1.state === 'DANCE' && d1.timer > 7.8, JSON.stringify(d1));
  // while dancing, enemy must not catch even if forced adjacent
  await advance(3.0);
  const mid = await G(() => {
    const g = window.__game; const before = { state: g.enemy.state, timer: +g.enemy.danceTimer.toFixed(2), speed: g.enemy.speed };
    g.enemy.pos.set(g.player.pos.x, g.player.pos.y, g.player.pos.z - 0.5);
    g.onCaught('caught'); // must be ignored while blind? (engine would not call it)
    const after = g.state;
    return { before, after, blind: g.enemy.isBlind() };
  });
  check('enemy is frozen mid-dance', mid.before.state === 'DANCE' && mid.before.timer > 4.7 && mid.before.timer < 5.1 && mid.after === 'playing', JSON.stringify(mid));
  await advance(5.1);
  let s = await info();
  check('dance ends near 8 s → grace ~2 s', s.enemy.state !== 'DANCE' && s.enemy.grace > 1.2 && s.enemy.grace <= 2.0, JSON.stringify(s.enemy));
  await advance(2.0);
  s = await info();
  check('grace expires after 2 s total', s.enemy.grace === 0, JSON.stringify(s.enemy));
  // second + third uses
  const rest = await G(() => {
    const g = window.__game; const out = [];
    for (let k = 0; k < 2; k++) {
      g.debugTeleport(0.75, 0, 7.3, Math.PI); g.debugEnemy(0.75, 0, 4.6, 'PATROL'); g.deviceCooldown = 0; g.enemy.grace = 0; g.enemy.blindByDevice = false; g.enemy._setState('PATROL'); g.enemy.danceTimer = 0;
      g.useDevice(); out.push({ uses: g.deviceUsesLeft, state: g.enemy.state, timer: +g.enemy.danceTimer.toFixed(2) });
      g.debugAdvance(10.2);
    }
    // fourth attempt: exhausted
    g.debugEnemy(0.75, 0, 4.6, 'PATROL'); g.deviceCooldown = 0; g.enemy.grace = 0; g.enemy.danceTimer = 0; g.enemy._setState('PATROL');
    g.useDevice(); out.push({ uses: g.deviceUsesLeft, state: g.enemy.state, toast: document.getElementById('toast')?.textContent });
    return out;
  });
  check('2nd and 3rd uses work, 4th is refused with no dance', rest[0].uses === 1 && rest[0].state === 'DANCE' && rest[1].uses === 0 && rest[1].state === 'DANCE' && rest[2].uses === 0 && rest[2].state !== 'DANCE', JSON.stringify(rest));
  check('no runtime errors after easy device tests', (await errs()).length === 0, JSON.stringify(await errs()));
}

// ====================================================================== 4. full escape chain
section('escape chain & win');
{
  await startMode('easy');
  // search all containers through the real search function to get the random layout's items on the floor
  const spawned = await G(() => {
    const g = window.__game; const out = [];
    for (const cid of Object.keys(g.containers)) {
      const c = g.containers[cid]; const hc = g.house.containers[cid];
      // simulate the real search call by placing the player in front of the container
      const pp = hc.promptPos; const len = Math.hypot(pp.x - hc.center.x, pp.z - hc.center.z) || 1;
      const dx = (pp.x - hc.center.x) / len, dz = (pp.z - hc.center.z) / len;
      g.debugTeleport(hc.center.x + dx * (len + 0.7), hc.center.y - hc.def.h / 2 + 0.1, hc.center.z + dz * (len + 0.7), 0);
      // use actual _searchContainer, which is what E triggers
      g._searchContainer(cid);
    }
    return { total: Object.keys(g.containers).length, items: g.groundItems.filter((x) => !x.taken).map((x) => ({ kind: x.kind, ref: x.ref, x: +x.x.toFixed(2), y: +x.y.toFixed(2), z: +x.z.toFixed(2) })), searched: Object.values(g.containers).filter((c) => c.searched).length };
  });
  const kinds = { item: spawned.items.filter((x) => x.kind === 'item').map((x) => x.ref), clue: spawned.items.filter((x) => x.kind === 'clue').map((x) => x.ref), lore: spawned.items.filter((x) => x.kind === 'lore').length };
  check('all containers searchable; 5 items + 3 clues + 5 notes spawned', spawned.total >= 30 && spawned.searched === spawned.total && kinds.item.length === 5 && kinds.clue.length === 3 && kinds.lore === 5, JSON.stringify({ total: spawned.total, searched: spawned.searched, kinds }));
  check('all 5 required items present in layout', ['padlock_key', 'hammer', 'pliers', 'master_key', 'rusty_key'].every((k) => kinds.item.includes(k)), JSON.stringify(kinds.item));
  check('all 3 code fragments present', ['code_first', 'code_second', 'code_mirror'].every((k) => kinds.clue.includes(k)), JSON.stringify(kinds.clue));

  // read all three clues + notes via _takePickup (the pickup path)
  const readRes = await G(() => {
    const g = window.__game; const out = [];
    for (const kind of ['clue', 'lore']) {
      let guard = 0;
      while (guard++ < 20) {
        const it = g.groundItems.find((x) => x.kind === kind && !x.taken);
        if (!it) break;
        g._takePickup(it);
        out.push({ kind, modal: g.ui.modal, title: document.getElementById('note-title').textContent, body: document.getElementById('note-body').textContent.slice(0, 90) });
        g.closeModal();
      }
    }
    return { out, clues: g.clues.map((c) => c.id + ':' + c.text), notes: g.notes.length, code: String(g.code) };
  });
  check('all 3 code fragments and 5 notes readable and saved', readRes.out.filter((x) => x.kind === 'clue').length === 3 && readRes.notes === 5 && readRes.clues.length === 3, JSON.stringify({ clues: readRes.clues, notes: readRes.notes }));
  const c0 = readRes.code;
  const cluesText = readRes.clues.join(' | ');
  check('clue texts encode the real door code', cluesText.includes(c0.slice(0, 2)) && cluesText.includes(c0.slice(2)) && cluesText.includes(c0.split('').reverse().join('')), `${c0} :: ${cluesText}`);

  // take items one at a time: hand capacity enforced
  const cap = await G(() => {
    const g = window.__game; const items = g.groundItems.filter((x) => x.kind === 'item' && !x.taken);
    const pick = (ref) => items.find((x) => x.ref === ref);
    g._takePickup(pick('padlock_key')); const first = g.hand; const count1 = g.groundItems.filter((x) => x.kind === 'item' && !x.taken).length;
    g._takePickup(pick('hammer')); const second = g.hand; const count2 = g.groundItems.filter((x) => x.kind === 'item' && !x.taken).length;
    return { first, second, count1, count2 };
  });
  check('carry limit: only one item in hand, second pickup refused', cap.first === 'padlock_key' && cap.second === 'padlock_key' && cap.count2 === 4, JSON.stringify(cap));

  // drop item makes noise and spawns ground item
  const dropRes = await G(() => {
    const g = window.__game; g.debugTeleport(0.75, 0, 7.0, Math.PI); g.debugEnemy(-8.4, 0, -6.2, 'PATROL'); g.enemy.grace = 0; g.enemy.danceTimer = 0; g.enemy._setState('PATROL'); g.enemy.hasLastKnown = false;
    const before = g.groundItems.filter((x) => !x.taken).length; g.noiseLevel = 0; g.dropItem();
    return { hand: g.hand, count: g.groundItems.filter((x) => !x.taken).length, before, noise: +g.noiseLevel.toFixed(2), enemyState: g.enemy.state };
  });
  check('dropping an item clears hand, spawns pickup, raises noise', dropRes.hand === null && dropRes.count === dropRes.before + 1 && dropRes.noise > 0.5, JSON.stringify(dropRes));

  // door chain using real hotspot scanning + interactions
  const chain = await G(() => {
    const g = window.__game; const log = [];
    const at = (x, z, look) => { g.debugTeleport(x, 0, z, 0); g.debugLookAt(look[0], look[1], look[2]); };
    const mainDoor = [0, 1.2, 8.9], kp = g.house.keypadPos, al = g.house.alarmPos;
    // 1. padlock with wrong/no item
    at(0, 7.6, mainDoor); g.hand = null; g.ui.setHand(null, null); let r = g.debugInteract(); log.push(['no-key', r, g.padlockOn]);
    at(0, 7.6, mainDoor); g.debugGive('padlock_key'); r = g.debugInteract(); log.push(['padlock', r, g.padlockOn, g.hand]);
    // 2. keypad before padlock? now padlock removed. Open keypad hotspot
    at(kp.x, 7.6, [kp.x, kp.y, kp.z]); r = g.debugInteract(); log.push(['keypad-hotspot', r, g.ui.modal]);
    return log;
  });
  check('padlock: no key refuses, padlock key removes padlock', chain[0][2] === true && chain[1][2] === false && chain[1][3] === null && chain[1][1]?.type === 'main', JSON.stringify(chain));
  check('keypad hotspot opens keypad modal', chain[2][1]?.type === 'keypad' && chain[2][2] === 'keypad', JSON.stringify(chain[2]));
  // wrong code then right code via keypadPress auto-submit
  const wrongCode = await G(() => { const g = window.__game; const c = String(g.code); return c === '0000' ? '1111' : '0000'; });
  await G((code) => { for (const ch of code) window.__game.ui.keypadPress(ch); }, wrongCode);
  await page.waitForFunction(() => /Incorrect/.test(document.getElementById('kp-sub').textContent), null, { timeout: 8000 }).catch(() => {});
  await waitReal(150);
  const kp1 = await G(() => ({ unlocked: window.__game.keypadUnlocked, modal: window.__game.ui.modal, sub: document.getElementById('kp-sub').textContent, val: window.__game.ui.kpValue }));
  check('wrong keypad code rejected and modal stays open', !kp1.unlocked && kp1.modal === 'keypad' && /Incorrect/i.test(kp1.sub) && kp1.val === '', JSON.stringify(kp1));
  await G((code) => { for (const ch of code) window.__game.ui.keypadPress(ch); }, c0);
  await page.waitForFunction(() => window.__game.keypadUnlocked && window.__game.ui.modal === null, null, { timeout: 15000 }).catch(() => {});
  await waitReal(150);
  const kp2 = await G(() => ({ unlocked: window.__game.keypadUnlocked, modal: window.__game.ui.modal, state: window.__game.state }));
  check('correct keypad code accepted, modal closes', kp2.unlocked && kp2.modal === null && kp2.state === 'playing', JSON.stringify(kp2));

  const chain2 = await G(() => {
    const g = window.__game; const log = [];
    const at = (x, z, look) => { g.debugTeleport(x, 0, z, 0); g.debugLookAt(look[0], look[1], look[2]); };
    const mainDoor = [0, 1.2, 8.9], al = g.house.alarmPos;
    // 3. planks
    at(0, 7.6, mainDoor); g.hand = null; g.ui.setHand(null, null); let r = g.debugInteract(); log.push(['planks-no-hammer', r, g.planksLeft]);
    at(0, 7.6, mainDoor); g.debugGive('hammer');
    for (let k = 0; k < 3; k++) { at(0, 7.6, mainDoor); r = g.debugInteract(); log.push(['plank' + (k + 1), r, g.planksLeft, g.hand]); }
    // 4. alarm before pliers (via main door prompt, which delegates to alarm)
    at(0, 7.6, mainDoor); g.hand = null; g.ui.setHand(null, null); r = g.debugInteract(); log.push(['alarm-no-pliers', r, g.alarmOn]);
    at(al.x, 7.6, [al.x, al.y, al.z]); g.debugGive('pliers'); r = g.debugInteract(); log.push(['alarm-pliers', r, g.alarmOn, g.hand]);
    // 5. master key
    at(0, 7.6, mainDoor); g.hand = null; g.ui.setHand(null, null); r = g.debugInteract(); log.push(['master-no-key', r, g.masterUnlocked]);
    at(0, 7.6, mainDoor); g.debugGive('master_key'); r = g.debugInteract(); log.push(['master-key', r, g.masterUnlocked, g.hand]);
    // 6. open door
    at(0, 7.6, mainDoor); r = g.debugInteract(); log.push(['open-door', r, g.house.doors.main.open, g.doorUnlocked]);
    return log;
  });
  check('planks: 3 hammer hits required, hammer breaks after last', chain2[0][2] === 3 && chain2[1][2] === 2 && chain2[2][2] === 1 && chain2[3][2] === 0 && chain2[3][3] === null, JSON.stringify(chain2.slice(0, 4)));
  check('alarm: refuses without pliers, cut with pliers', chain2[4][2] === true && chain2[5][2] === false && chain2[5][3] === null, JSON.stringify(chain2.slice(4, 6)));
  check('master key: refuses without key, unlocks with key', chain2[6][2] === false && chain2[7][2] === true && chain2[7][3] === null, JSON.stringify(chain2.slice(6, 8)));
  check('front door opens after full chain', chain2[8][2] === true && chain2[8][3] === true, JSON.stringify(chain2[8]));

  // walk out the front door with real movement
  const walkOut = await G(() => { const g = window.__game; g.debugTeleport(0, 0, 7.6, Math.PI); g.keys.clear(); g.enemy.distToPlayer = 50; g.enemy._setState('PATROL'); g.debugEnemy(-8.4, 0, -6.2, 'PATROL'); g.enemy.aiPaused = true; return g.debugInfo().player; });
  await page.keyboard.down('KeyW');
  await advance(1.2);
  await page.keyboard.up('KeyW');
  const outInfo = await G(() => ({ state: window.__game.state, player: window.__game.debugInfo().player }));
  check('walking through open front door triggers win state', outInfo.state === 'win', JSON.stringify(outInfo));
  await page.waitForFunction(() => window.__game.state === 'win' && !document.getElementById('screen-win').classList.contains('hidden'), null, { timeout: 15000 }).catch(() => {});
  await page.waitForFunction(() => parseFloat(getComputedStyle(document.getElementById('fade')).opacity) < 0.08, null, { timeout: 15000 }).catch(() => {});
  await waitReal(250);
  const winUI = await G(() => ({ screen: !document.getElementById('screen-win').classList.contains('hidden'), stats: document.getElementById('win-stats')?.textContent, state: window.__game.state, fade: parseFloat(getComputedStyle(document.getElementById('fade')).opacity) }));
  check('win screen visible with stats and revealed (not hidden behind the black fade)', winUI.screen && winUI.stats.length > 5 && winUI.fade < 0.1, JSON.stringify(winUI));
  await page.screenshot({ path: 'screenshots/e2e-win.png', timeout: 90000 });
  check('no runtime errors during escape chain', (await errs()).length === 0, JSON.stringify(await errs()));
}

// ====================================================================== 5. hiding & catches & game over
section('hiding, catches & game over');
{
  await startMode('easy');
  // unseen hide
  const hidden = await G(() => {
    const g = window.__game; g.debugEnemy(-8.4, -3, -6.2, 'LISTEN'); g.enemy.aiPaused = false; g.enemy.listenTimer = 999; g.enemy._setState('LISTEN'); g.enemy.listenTimer = 999;
    g.debugTeleport(3.27, 0, 7.4, 0); g.debugLookAt(4.0, 1.2, 7.4); const r = g.debugInteract();
    return { r, hiding: g.player.hiding, seen: g.enemy.seenHide };
  });
  await advance(2.5);
  let hi = await info();
  check('unseen hiding keeps player safe', hidden.hiding === 'foyer_cupboard' && !hidden.seen && hi.state === 'playing' && hi.enemy.state !== 'CHASE', JSON.stringify({ hidden, enemy: hi.enemy }));
  const exitHide = await G(() => { const r = window.__game.debugInteract(); return { r, hiding: window.__game.player.hiding }; });
  check('exit hiding returns to playing', exitHide.hiding === null && exitHide.r?.type === 'unhide', JSON.stringify(exitHide));

  // seen hiding: enemy in chase nearby sees player enter → finds and catches
  const seen = await G(() => {
    const g = window.__game; g.player.torchOn = true;
    g.debugEnemy(1.4, 0, 6.6, 'CHASE'); g.enemy.aiPaused = false; g.enemy.lostTimer = 0; g.enemy.repathTimer = 0;
    g.enemy.yaw = Math.atan2(3.27 - 1.4, 7.4 - 6.6); g.enemy.group.rotation.y = g.enemy.yaw;
    g.debugTeleport(3.27, 0, 7.4, 0); g.debugLookAt(4.0, 1.2, 7.4);
    g.debugAdvance(1 / 30, 1 / 30); // let him see the player standing right in front of the wardrobe
    const los = g.enemy.hasLOS, st = g.enemy.state;
    g.debugLookAt(4.0, 1.2, 7.4); const r = g.debugInteract();
    return { r, los, st, hiding: g.player.hiding, seen: g.enemy.seenHide && g.enemy.seenHide.id, enemyState: g.enemy.state };
  });
  check('entering hiding while seen records seenHide', seen.hiding === 'foyer_cupboard' && seen.seen === 'foyer_cupboard', JSON.stringify(seen));
  let caughtByHide = false;
  for (let k = 0; k < 8 && !caughtByHide; k++) { await advance(1.0); const st = await G(() => ({ state: window.__game.state, reason: window.__game.catchInfo && window.__game.catchInfo.reason, es: window.__game.enemy.state, ep: [window.__game.enemy.pos.x, window.__game.enemy.pos.z], d: window.__game.enemy.distToPlayer })); if (st.state === 'caught') { caughtByHide = true; check('enemy checks hiding spot he saw you enter and catches you', st.reason === 'found_hiding', JSON.stringify(st)); break; } }
  check('seen hiding leads to a catch', caughtByHide, '');
  // finish the 1.18 s jumpscare deterministically (software rendering here is far below real-time), then let the respawn finish
  await G(() => window.__game.debugAdvance(1.3));
  await page.waitForFunction(() => window.__game.state === 'playing' && window.__game.caughtCount === 1, null, { timeout: 25000 }).catch(() => {});
  let afterCatch = await info();
  check('catch #1 → night 2, player respawned, playing', afterCatch.state === 'playing' && afterCatch.caught === 1 && afterCatch.day === 2, JSON.stringify({ state: afterCatch.state, caught: afterCatch.caught, day: afterCatch.day, player: afterCatch.player }));

  // direct catches 2..5 → game over
  let gameOver = null;
  for (let k = 2; k <= 5; k++) {
    await G(() => { const g = window.__game; g.enemy.grace = 0; g.enemy.danceTimer = 0; if (g.enemy.state === 'DANCE') g.enemy._setState('PATROL'); if (g.player.hiding) g._exitHide(); g.onCaught('caught'); });
    const jump = await G(() => ({ state: window.__game.state, shown: document.getElementById('fx-jumpscare').classList.contains('on'), overlay: window.__game.ui.overlay }));
    if (k === 2) check('jumpscare overlay shown on catch (no gore)', jump.state === 'caught' && jump.shown, JSON.stringify(jump));
    await advance(1.3);
    if (k < 5) await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 20000 }).catch(() => {});
    else await page.waitForFunction(() => window.__game.state === 'gameover', null, { timeout: 20000 }).catch(() => {});
    await waitReal(k < 5 ? 600 : 500);
    const st = await G(() => ({ state: window.__game.state, caught: window.__game.caughtCount, screen: !document.getElementById('screen-gameover').classList.contains('hidden'), stats: document.getElementById('gameover-stats')?.textContent }));
    if (k < 5) { if (st.state !== 'playing') { check(`respawn after catch #${k}`, false, JSON.stringify(st)); } }
    else gameOver = st;
  }
  check('5th catch triggers game over screen', gameOver && gameOver.state === 'gameover' && gameOver.screen && gameOver.caught === 5, JSON.stringify(gameOver));
  await page.screenshot({ path: 'screenshots/e2e-gameover.png', timeout: 90000 });
  check('no runtime errors during hiding/catch tests', (await errs()).length === 0, JSON.stringify(await errs()));
}

// ====================================================================== 6. pause, settings, quality, restart
section('pause, settings, restart');
{
  await startMode('easy');
  // pause via Escape
  await page.keyboard.press('Escape'); await waitReal(250);
  let pz = await G(() => ({ overlay: window.__game.ui.overlay, state: window.__game.state, visible: !document.getElementById('screen-pause').classList.contains('hidden') }));
  check('Escape pauses the game', pz.overlay === 'pause' && pz.visible, JSON.stringify(pz));
  await clickDom('btn-resume'); await waitReal(200);
  pz = await G(() => ({ overlay: window.__game.ui.overlay, state: window.__game.state }));
  check('Resume returns to play', pz.overlay === null && pz.state === 'playing', JSON.stringify(pz));
  // pause → settings → change sliders + low quality
  await page.keyboard.press('Escape'); await waitReal(200);
  await clickDom('btn-pause-settings'); await waitReal(250);
  const setRes = await G(() => {
    const set = (id, v) => { const el = document.getElementById(id); el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
    set('set-sens', 0.004); set('set-master', 0.5); set('set-bright', 1.3);
    const lowBtn = document.querySelector('#set-quality button[data-q="low"]'); if (lowBtn) lowBtn.click();
    return { overlay: window.__game.ui.overlay, settings: window.__game.settings, pixelRatio: window.__game.renderer.getPixelRatio(), shadows: window.__game.renderer.shadowMap.enabled, exposure: window.__game.renderer.toneMappingExposure };
  });
  check('settings sliders apply and persist', Math.abs(setRes.settings.sens - 0.004) < 1e-6 && Math.abs(setRes.settings.master - 0.5) < 1e-6 && Math.abs(setRes.settings.bright - 1.3) < 1e-6, JSON.stringify(setRes.settings));
  check('Low graphics applies lower pixel ratio', setRes.pixelRatio <= 0.8, `pixelRatio=${setRes.pixelRatio} shadows=${setRes.shadows}`);
  await G(() => { const b = document.querySelector('#set-quality button[data-q="high"]'); if (b) b.click(); });
  const hiRes = await G(() => ({ pr: window.__game.renderer.getPixelRatio(), q: window.__game.settings.quality, shadows: window.__game.renderer.shadowMap.enabled }));
  check('High graphics restores quality', hiRes.q === 'high' && hiRes.pr >= 1, JSON.stringify(hiRes));
  await clickDom('btn-settings-close'); await waitReal(250);
  await clickDom('btn-resume'); await waitReal(150);
  // quit to menu then restart easy
  await page.keyboard.press('Escape'); await waitReal(200);
  await clickDom('btn-pause-quit'); await waitReal(300);
  let menu = await G(() => ({ state: window.__game.state, menu: !document.getElementById('screen-menu').classList.contains('hidden') }));
  check('Quit returns to main menu', menu.state === 'menu' && menu.menu, JSON.stringify(menu));
  // howto overlay
  await clickDom('btn-howto'); await waitReal(200);
  const how = await G(() => ({ overlay: window.__game.ui.overlay, visible: !document.getElementById('screen-howto').classList.contains('hidden') }));
  check('How to Play overlay opens', how.overlay === 'howto' && how.visible, JSON.stringify(how));
  await clickDom('btn-howto-close'); await waitReal(150);
  check('no runtime errors during pause/settings tests', (await errs()).length === 0, JSON.stringify(await errs()));
}

// ====================================================================== 7. daylight mode
section('daylight mode');
{
  await startMode('day');
  const s = await G(() => {
    const g = window.__game, p = g.player;
    const glass = g.house._mats.glass;
    return {
      state: g.state, mode: g.modeId, daylight: g.isDayMode(), info: g.debugInfo(),
      badge: document.getElementById('hud-mode').textContent, torchLbl: document.getElementById('status-torch').textContent,
      torchOn: p.torchOn, torchLight: p.torch.visible, vmTorch: g.vmTorch ? g.vmTorch.visible : null,
      uses: String(g.deviceUsesLeft), days: g.mode.days, catchable: !g.mode.neverCatch,
      bg: g.scene.background.getHexString(), fog: g.scene.fog.color.getHexString(), fogD: g.scene.fog.density,
      hemi: g.house.hemi.intensity, sun: g.house.moon.intensity, dayFill: g.dayFill ? g.dayFill.intensity : 0, scale: g.house.lightScale,
      body: document.body.classList.contains('daylight'), exposure: g.renderer.toneMappingExposure, bright: g.settings.bright,
      glass: glass ? [glass.color.getHexString(), glass.emissiveIntensity] : null,
    };
  });
  check('daylight starts from the menu', s.state === 'playing' && s.mode === 'day' && s.daylight === true && s.info.player && s.info.player.daylight === true, JSON.stringify({ state: s.state, mode: s.mode }));
  check('daylight: 5 days, 3 music-box uses, enemy can catch', s.days === 5 && s.uses === '3' && s.catchable === true, JSON.stringify({ days: s.days, uses: s.uses }));
  check('daylight: torch starts off, unlit and hidden (no viewmodel)', s.torchOn === false && s.torchLight === false && s.vmTorch === false, JSON.stringify({ torchOn: s.torchOn, torchLight: s.torchLight, vmTorch: s.vmTorch }));
  check('daylight: HUD badge and torch row read DAYLIGHT', /DAYLIGHT \u00b7 DAY 1 \/ 5/.test(s.badge) && s.torchLbl === 'DAYLIGHT', JSON.stringify({ badge: s.badge, lbl: s.torchLbl }));
  check('daylight: sky, fog, sun, hemisphere, glass and exposure switched', s.bg === 'a3b7ca' && s.fog === 'a3b7ca' && s.fogD < 0.02 && s.hemi > 3 && s.sun > 2 && s.dayFill > 1 && s.body && s.glass && s.glass[1] > 1 && Math.abs(s.exposure - 0.95 * s.bright * 1.16) < 1e-6, JSON.stringify({ bg: s.bg, fogD: s.fogD, hemi: s.hemi, sun: s.sun, dayFill: s.dayFill, exposure: s.exposure, glass: s.glass }));
  // F must not turn the torch on, and must explain why
  await G(() => { const box = document.getElementById('hud-toasts'); if (box) box.textContent = ''; });
  await page.keyboard.press('KeyF'); await waitReal(150);
  const fRes = await G(() => ({ torchOn: window.__game.player.torchOn, torchLight: window.__game.player.torch.visible, vm: window.__game.vmTorch ? window.__game.vmTorch.visible : null, toast: document.getElementById('hud-toasts')?.textContent || '' }));
  check('F does not switch the torch on in daylight; a toast explains it', fRes.torchOn === false && fRes.torchLight === false && fRes.vm === false && /Daylight/i.test(fRes.toast), JSON.stringify(fRes));
  // bulbs are reduced to embers, the furnace glow is dimmed, and the enemy pass uses its daylight look
  await advance(0.1);
  const dim = await G(() => {
    const g = window.__game, H = g.house, L = g.enemyLights;
    g._syncEnemyPassLook();
    const ratios = H.bulbs.filter((b) => b.light).map((b) => b.light.intensity / b.base);
    return { n: ratios.length, max: Math.max(...ratios), furnace: H.furnaceLight ? H.furnaceLight.intensity : 0, key: L.key.intensity, hemi: L.hemi.intensity, baseKey: L.base.day.key, baseHemi: L.base.day.hemi, blob: !!(g.enemyBlob && g.enemyBlob.visible) };
  });
  check('daylight: bulbs dimmed to embers and furnace glow lowered', dim.n > 10 && dim.max <= 0.081 && dim.furnace < 0.6, JSON.stringify(dim));
  check('daylight: enemy pass uses its daylight neutral rig with contact shadow', Math.abs(dim.key - dim.baseKey) < 1e-6 && Math.abs(dim.hemi - dim.baseHemi) < 1e-6 && dim.blob === true, JSON.stringify(dim));
  // the player can walk with no torch
  const walk = await G(() => { const g = window.__game; g.debugTeleport(0.75, 0, 7.0, 0); g.debugLookAt(0.75, 1.3, 0); g.keys.add('KeyW'); g.debugAdvance(0.6); g.keys.clear(); return { z: +g.player.pos.z.toFixed(2), torch: g.player.torchOn }; });
  check('daylight: player walks normally with no torch', walk.z < 6.6 && walk.torch === false, JSON.stringify(walk));
  // the enemy is exactly as dangerous: a chase in daylight catches the player
  const caught = await G(() => {
    const g = window.__game; g.enemy.aiPaused = false; g.enemy.grace = 0; g.enemy.danceTimer = 0;
    g.debugTeleport(0.75, 0, 7.5, 0); g.debugLookAt(0.75, 1.2, 0);
    g.debugEnemy(0.75, 0, 5.6, 'CHASE'); g.enemy.yaw = 0; g.enemy.group.rotation.y = 0; g.enemy.lostTimer = 0; g.enemy.repathTimer = 0;
    for (let i = 0; i < 200 && g.state === 'playing'; i++) g.debugAdvance(1 / 30, 1 / 30);
    return { state: g.state, reason: g.catchInfo && g.catchInfo.reason };
  });
  check('daylight: the enemy still catches the player', caught.state === 'caught', JSON.stringify(caught));
  await G(() => window.__game.debugAdvance(1.3));
  await page.waitForFunction(() => window.__game.state === 'playing' && window.__game.caughtCount === 1, null, { timeout: 25000 }).catch(() => {});
  await waitReal(300);
  const after = await G(() => { const g = window.__game; return { state: g.state, caught: g.caughtCount, dayNum: g.debugInfo().day, badge: document.getElementById('hud-mode').textContent, torch: g.player.torchOn, torchLbl: document.getElementById('status-torch').textContent, bg: g.scene.background.getHexString(), daylight: g.isDayMode(), hemi: g.house.hemi.intensity, body: document.body.classList.contains('daylight') }; });
  check('daylight catch -> day 2 respawn: torch stays off and daylight is kept', after.state === 'playing' && after.caught === 1 && after.dayNum === 2 && after.torch === false && /DAYLIGHT \u00b7 DAY 2 \/ 5/.test(after.badge) && after.torchLbl === 'DAYLIGHT' && after.daylight && after.bg === 'a3b7ca' && after.hemi > 3 && after.body, JSON.stringify(after));
  // quitting to the menu restores the night house, torch and film look
  await page.keyboard.press('Escape'); await waitReal(250);
  await clickDom('btn-pause-quit'); await waitReal(350);
  const back = await G(() => { const g = window.__game, H = g.house, glass = H._mats.glass; return { state: g.state, bg: g.scene.background.getHexString(), fogD: g.scene.fog.density, hemi: H.hemi.intensity, moon: H.moon.intensity, scale: H.lightScale, dayFill: g.dayFill ? g.dayFill.intensity : 0, body: document.body.classList.contains('daylight'), exposure: g.renderer.toneMappingExposure, bright: g.settings.bright, glass: glass ? glass.color.getHexString() : null }; });
  check('quit to menu restores night lighting, exposure and film look', back.state === 'menu' && back.bg === '05070b' && back.fogD > 0.02 && back.hemi === 0.34 && back.moon === 0.42 && back.scale === 1 && back.dayFill === 0 && !back.body && back.glass === '18283a' && Math.abs(back.exposure - 0.95 * back.bright) < 1e-6, JSON.stringify(back));
  // starting Easy afterwards is a normal torch-lit night again
  await startMode('easy');
  const easy = await G(() => { const g = window.__game; return { mode: g.modeId, torch: g.player.torchOn, torchLbl: document.getElementById('status-torch').textContent, badge: document.getElementById('hud-mode').textContent, bg: g.scene.background.getHexString(), daylight: g.isDayMode(), body: document.body.classList.contains('daylight') }; });
  check('Easy after Daylight is a normal night with the torch on', easy.mode === 'easy' && easy.torch === true && easy.torchLbl === 'ON' && /EASY \u00b7 NIGHT 1 \/ 5/.test(easy.badge) && easy.bg === '05070b' && easy.daylight === false && !easy.body, JSON.stringify(easy));
  check('no runtime errors during daylight tests', (await errs()).length === 0, JSON.stringify(await errs()));
}

// ====================================================================== 8. respawn + pursuit
section('respawn and pursuit');
{
  // Every respawn point must be open floor with room to spare, and walking must work in all four directions.
  const spots = await G(() => {
    const g = window.__game, p = g.player;
    const cols = g.house.staticColliders.concat(Object.values(g.house.doors).filter((d) => !d.open).map((d) => d.collider));
    g.enemy.aiPaused = true; g.enemy.grace = 999;
    const hit = (x, z, y, r) => {
      const yLo = y + 0.18, yHi = y + p.height - 0.12;
      for (const c of cols) {
        if (c.y2 <= yLo || c.y1 >= yHi) continue;
        const nx = Math.max(c.x1, Math.min(x, c.x2)), nz = Math.max(c.z1, Math.min(z, c.z2));
        const dx = x - nx, dz = z - nz; if (dx * dx + dz * dz < r * r) return c.id || c.kind;
      }
      return null;
    };
    const table = g.debugRespawns();
    return table.map((sp, n) => {
      p.reset(sp); p.update(0, new Set(), g.house.activeColliders);
      const blocked = hit(sp.x, sp.z, sp.y, 0.42);
      const walks = {};
      for (const k of ['W', 'S', 'A', 'D']) {
        p.reset({ x: sp.x, y: sp.y, z: sp.z, yaw: sp.yaw }); p.update(0, new Set(), g.house.activeColliders);
        for (let i = 0; i < 24; i++) p.update(1 / 30, new Set(['Key' + k]), g.house.activeColliders);
        walks[k] = +Math.hypot(p.pos.x - sp.x, p.pos.z - sp.z).toFixed(2);
      }
      return { n, at: [sp.x, sp.y, sp.z], blocked, walks, minWalk: Math.min(...Object.values(walks)) };
    });
  });
  check('every respawn point is open floor with 0.42 m clearance and walks in all 4 directions', spots.length === 5 && spots.every((s) => s.blocked === null && s.minWalk > 0.8), JSON.stringify(spots.map((s) => ({ n: s.n, blocked: s.blocked, minWalk: s.minWalk }))));
  const distinct = new Set(spots.map((s) => s.at[0] + ',' + s.at[2])).size;
  check('respawn spots cover foyer, master bedroom, dining room and guest room', distinct === 4 && spots[1].at[1] === 3.2 && spots[3].at[1] === 0 && spots[4].at[1] === 3.2, JSON.stringify(spots.map((s) => s.at)));

  // A real chase catch in Easy, then check we can walk the instant we wake up.
  const caught = await G(() => {
    const g = window.__game; g.enemy.aiPaused = false; g.enemy.grace = 0; g.enemy.danceTimer = 0;
    g.debugTeleport(0.75, 0, 6.2, 0); g.debugLookAt(0.75, 1.2, 0);
    g.debugEnemy(0.75, 0, 4.3, 'CHASE'); g.enemy.yaw = 0; g.enemy.group.rotation.y = 0; g.enemy.lostTimer = 0; g.enemy.repathTimer = 0;
    for (let i = 0; i < 200 && g.state === 'playing'; i++) g.debugAdvance(1 / 30, 1 / 30);
    return { state: g.state, reason: g.catchInfo && g.catchInfo.reason };
  });
  check('easy: a real chase catch still catches the player', caught.state === 'caught', JSON.stringify(caught));
  await G(() => window.__game.debugAdvance(1.3));
  await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 25000 }).catch(() => {});
  await waitReal(250);
  const wake = await G(() => {
    const g = window.__game, p = g.player;
    const x0 = p.pos.x, z0 = p.pos.z, y0 = p.pos.y;
    const st0 = g.state;
    g.keys.add('KeyW'); g.debugAdvance(0.7); g.keys.clear();
    return { st0, st: g.state, from: [x0, y0, z0], to: [+p.pos.x.toFixed(2), +p.pos.y.toFixed(2), +p.pos.z.toFixed(2)], moved: +Math.hypot(p.pos.x - x0, p.pos.z - z0).toFixed(2), frozen: p.frozen, modal: g.ui.modal };
  });
  check('after waking from a catch the player can walk straight away', wake.st === 'playing' && wake.moved > 0.7 && !wake.frozen, JSON.stringify(wake));

  // Caught while the notebook is open: the modal must be closed on the way down, or the player wakes up
  // frozen behind an invisible modal and cannot move.
  const modalCatch = await G(() => {
    const g = window.__game; g.enemy.aiPaused = false; g.enemy.grace = 0; g.enemy.danceTimer = 0;
    g.debugTeleport(0.75, 0, 6.2, 0); g.debugLookAt(0.75, 1.2, 0);
    g.openNotebook();
    const opened = g.ui.modal;
    g.debugEnemy(0.75, 0, 4.3, 'CHASE'); g.enemy.yaw = 0; g.enemy.group.rotation.y = 0; g.enemy.lostTimer = 0; g.enemy.repathTimer = 0;
    for (let i = 0; i < 200 && g.state === 'playing'; i++) g.debugAdvance(1 / 30, 1 / 30);
    return { opened, state: g.state, modalAfterCatch: g.ui.modal, modalDomHidden: document.getElementById('modal-notebook').classList.contains('hidden') };
  });
  check('caught with the notebook open: the notebook closes as the jumpscare starts', modalCatch.opened === 'notebook' && modalCatch.state === 'caught' && modalCatch.modalAfterCatch === null && modalCatch.modalDomHidden === true, JSON.stringify(modalCatch));
  await G(() => window.__game.debugAdvance(1.3));
  await page.waitForFunction(() => window.__game.state === 'playing', null, { timeout: 25000 }).catch(() => {});
  await waitReal(250);
  const wake2 = await G(() => {
    const g = window.__game, p = g.player;
    const x0 = p.pos.x, z0 = p.pos.z, y0 = p.pos.y;
    g.keys.add('KeyW'); g.debugAdvance(0.7); g.keys.clear();
    return { st: g.state, from: [x0, y0, z0], to: [+p.pos.x.toFixed(2), +p.pos.y.toFixed(2), +p.pos.z.toFixed(2)], moved: +Math.hypot(p.pos.x - x0, p.pos.z - z0).toFixed(2), frozen: p.frozen, modal: g.ui.modal, overlay: g.ui.overlay };
  });
  check('after a catch with the notebook open the player still wakes free and can walk', wake2.st === 'playing' && wake2.modal === null && wake2.overlay === null && wake2.moved > 0.7 && !wake2.frozen, JSON.stringify(wake2));

  // ---- pursuit rework: sight range / noticing time / giving up
  const sight = await G(() => {
    const g = window.__game, e = g.enemy, p = g.player;
    const res = {};
    // 1) dark player 9 m down the foyer/pantry axis: outside his 8.5 m night sight → never noticed
    g.debugTeleport(0.2, 0, -3.5, 0); p.torchOn = false; p.crouched = false;
    g.debugEnemy(0.2, 0, 5.5, 'PATROL'); e.yaw = Math.PI; e.group.rotation.y = Math.PI; e.awareness = 0; e.grace = 0;
    e.listenTimer = 999; e.listenBaseYaw = Math.PI; e.scanPhase = 0; // stand still facing the player down the corridor
    let noticedFar = false, maxAw = 0;
    for (let i = 0; i < 60; i++) { e.yaw = Math.PI; e.group.rotation.y = Math.PI; e.listenBaseYaw = Math.PI; e.scanPhase = 0; e.update(1 / 30); maxAw = Math.max(maxAw, e.awareness); if (e.state === 'CHASE' || e.awareness > 0.35) noticedFar = true; }
    res.far = { noticedFar, maxAw: +maxAw.toFixed(2), range: +e._visionRange.toFixed(1) };
    // 2) 5.5 m in the open: he notices in under a second and a half and gives chase
    g.debugTeleport(0.2, 0, 0.0, 0); p.torchOn = false;
    g.debugEnemy(0.2, 0, 5.5, 'PATROL'); e.awareness = 0; e.grace = 0; e.listenTimer = 0;
    let firstChase = null;
    for (let i = 0; i < 90 && firstChase === null; i++) { e.yaw = Math.PI; e.group.rotation.y = Math.PI; e.update(1 / 30); if (e.state === 'CHASE') firstChase = +((i + 1) / 30).toFixed(2); }
    res.near = { firstChase };
    e.aiPaused = true; // hold him still for the next block
    return res;
  });
  check('he no longer spots a dark, still player from 9 m away in the corridor', sight.far.noticedFar === false && sight.far.range <= 8.6, JSON.stringify(sight.far));
  check('he notices a player 5.5 m away in plain sight in under 1.5 s and chases', sight.near.firstChase !== null && sight.near.firstChase <= 1.5, JSON.stringify(sight.near));

  // 3) chase with no line of sight and the player far away: he drops it quickly, walks to the LAST place he
  //    saw the player, searches there and goes back to patrol — he never homes onto the live position.
  const giveup = await G(() => {
    const g = window.__game, e = g.enemy, p = g.player;
    g.debugTeleport(8.4, 0, -13.5, 0); p.torchOn = false; p.crouched = false;   // out in the yard, well out of sight
    g.debugEnemy(0.2, 0, 2.6, 'CHASE'); e.yaw = Math.PI; e.group.rotation.y = Math.PI;
    e.lastKnownPos.set(0.2, 0, 4.8); e.hasLastKnown = true;
    e.lostTimer = 0; e.repathTimer = 0; e.chaseTimer = 1.5; e.chaseBest = 3.0; e.awareness = 1; e.grace = 0; e.seenHide = null; e.searchTimer = 0;
    let leftAt = null, minLive = 99, minLast = 99, reachedLastAt = null;
    const trace = [];
    for (let i = 0; i < 600; i++) {
      e.update(1 / 30);
      const t = +((i + 1) / 30).toFixed(2);
      const dLive = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) + Math.abs(e.pos.y - p.pos.y) * 0.5;
      const dLast = Math.hypot(e.pos.x - 0.2, e.pos.z - 4.8) + Math.abs(e.pos.y) * 0.5;
      minLive = Math.min(minLive, dLive); minLast = Math.min(minLast, dLast);
      if (leftAt === null && e.state !== 'CHASE') leftAt = t;
      if (reachedLastAt === null && dLast < 1.0) reachedLastAt = t;
      if (i % 60 === 59) trace.push({ t, st: e.state, pos: [+e.pos.x.toFixed(1), +e.pos.y.toFixed(1), +e.pos.z.toFixed(1)] });
    }
    e.aiPaused = true;
    return { leftAt, reachedLastAt, minLive: +minLive.toFixed(2), minLast: +minLast.toFixed(2), finalState: e.state, trace };
  });
  check('a chase without line of sight is dropped quickly when the player is far (<= 2 s)', giveup.leftAt !== null && giveup.leftAt <= 2.0, JSON.stringify({ leftAt: giveup.leftAt, trace: giveup.trace.slice(0, 4) }));
  check('after losing you he goes to the last place he saw you, searches, then returns (never the live position)', giveup.reachedLastAt !== null && giveup.minLast < 1.0 && giveup.minLive > 3.5 && giveup.finalState !== 'CHASE', JSON.stringify({ reachedLastAt: giveup.reachedLastAt, minLast: giveup.minLast, minLive: giveup.minLive, finalState: giveup.finalState }));
  check('no runtime errors during respawn/pursuit tests', (await errs()).length === 0, JSON.stringify(await errs()));
}

// ====================================================================== summary
section('summary');
const runtimeErrs = await errs();
const realErrs = logs.filter((l) => !/GL Driver Message|ReadPixels/.test(l));
console.log('runtime __errors:', JSON.stringify(runtimeErrs));
console.log('console/page errors:', realErrs.length ? realErrs.slice(0, 8).join('\n') : 'none');
console.log(`\nTOTAL ${results.length}, PASS ${results.length - failed}, FAIL ${failed}`);
fs.writeFileSync('screenshots/e2e-report.json', JSON.stringify({ when: new Date().toISOString(), results, runtimeErrs, consoleErrors: realErrs, logs }, null, 2));
await browser.close();
process.exit(failed ? 1 : 0);
