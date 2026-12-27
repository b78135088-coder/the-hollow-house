// DOM user interface: menus, HUD, prompts, toasts, keypad, notes, notebook, settings, end screens.
import { MAIN_STEPS, TUTORIAL_STEPS } from './config.js';

const $ = (id) => document.getElementById(id);
const ICONS = {
  key: '<svg viewBox="0 0 48 48"><circle cx="15" cy="24" r="8" fill="none" stroke="currentColor" stroke-width="3"/><path d="M23 24h19M35 24v7M41 24v5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>',
  hammer: '<svg viewBox="0 0 48 48"><path d="M12 38L30 16" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/><path d="M24 10l14 10-5 6-13-9z" fill="currentColor"/></svg>',
  pliers: '<svg viewBox="0 0 48 48"><path d="M10 38L25 21M38 38L23 21" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><path d="M20 22l-4-10M28 22l4-10M21 17l6 0" stroke="currentColor" stroke-width="3" stroke-linecap="round" fill="none"/></svg>',
  note: '<svg viewBox="0 0 48 48"><rect x="11" y="7" width="26" height="34" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M16 16h16M16 23h16M16 30h10" stroke="currentColor" stroke-width="2"/></svg>',
};

export class UI {
  constructor() {
    this.handlers = {};
    this.modal = null;        // 'keypad' | 'note' | 'notebook' | null
    this.overlay = null;      // 'howto' | 'settings' | 'pause' | null
    this.settingsFrom = 'menu';
    this.touchMode = false;
    this._hintTimer = 0;
    this.kpValue = '';
    this.kpBusy = false;
    this.lastPrompt = null;
    this.lastToasts = new Map();
    this.lastStatus = {};
    this.lastObjectivesKey = '';
    this.lastHandKey = '';
    this.lastDeviceKey = '';
    this.moodTimer = 0;
    this.screen = 'loading';
    this._bind();
  }

  on(name, fn) { this.handlers[name] = fn; }
  _emit(name, ...args) { const fn = this.handlers[name]; if (fn) fn(...args); }

  _bind() {
    const click = (id, name, ...args) => { const el = $(id); if (el) el.addEventListener('click', (e) => { e.preventDefault(); this._emit('uiSound'); this._emit(name, ...args); }); };
    click('btn-tutorial', 'startMode', 'tutorial');
    click('btn-easy', 'startMode', 'easy');
    click('btn-day', 'startMode', 'day');
    click('btn-settings', 'openSettings', 'menu');
    click('btn-howto', 'openHowto');
    click('btn-howto-close', 'closeOverlay');
    click('btn-resume', 'resume');
    click('btn-pause-settings', 'openSettings', 'pause');
    click('btn-pause-restart', 'restart');
    click('btn-pause-quit', 'quit');
    click('btn-settings-close', 'closeSettings');
    click('btn-settings-defaults', 'settingsDefaults');
    click('btn-gameover-retry', 'retry');
    click('btn-gameover-menu', 'toMenu');
    click('btn-win-again', 'retry');
    click('btn-win-menu', 'toMenu');
    click('char-1', 'selectChar', 1);
    click('char-2', 'selectChar', 2);
    // sliders
    for (const [id, key] of [['set-master', 'master'], ['set-sfx', 'sfx'], ['set-music', 'music'], ['set-sens', 'sens'], ['set-bright', 'bright']]) {
      const el = $(id); if (!el) continue;
      el.addEventListener('input', () => { this._emit('setting', key, parseFloat(el.value)); this._refreshSettingOutputs(); });
    }
    document.querySelectorAll('#set-quality button').forEach((b) => b.addEventListener('click', () => {
      this._emit('uiSound'); this._emit('setting', 'quality', b.dataset.q);
      document.querySelectorAll('#set-quality button').forEach((x) => x.classList.toggle('active', x === b));
      this._refreshSettingOutputs();
    }));
    // keypad buttons
    document.querySelectorAll('#kp-grid button').forEach((b) => b.addEventListener('click', () => { this._emit('uiSound'); this.keypadPress(b.dataset.k); }));
    $('kp-close').addEventListener('click', () => { this._emit('uiSound'); this._emit('closeModal'); });
    $('note-close').addEventListener('click', () => { this._emit('uiSound'); this._emit('closeModal'); });
    $('nb-close').addEventListener('click', () => { this._emit('uiSound'); this._emit('closeModal'); });
    const drop = $('nb-drop');
    if (drop) drop.addEventListener('click', () => { this._emit('uiSound'); this._emit('dropFromBag'); });
    const chip = $('potato-chip');
    if (chip) chip.addEventListener('click', (e) => { e.preventDefault(); this._emit('uiSound'); this._emit('chipSettings'); });
    const gt = $('guide-toggle');
    if (gt) gt.addEventListener('click', (e) => { e.preventDefault(); this._emit('uiSound'); this._emit('toggleGuide'); });
    document.querySelectorAll('#set-guide button').forEach((b) => b.addEventListener('click', () => {
      this._emit('uiSound'); this._emit('setting', 'guide', b.dataset.g);
      document.querySelectorAll('#set-guide button').forEach((x) => x.classList.toggle('active', x === b));
      this._refreshSettingOutputs();
    }));
  }

  // Touch-device layout flags + copy. `device` comes from detectDevice() in quality.js.
  setTouch(device) {
    const touch = !!(device && device.touch);
    this.touchMode = touch;
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.toggle('is-touch', touch);
      document.body.classList.toggle('is-mobile', !!(device && (device.mobileUA || device.touchPrimary)));
    }
  }
  setPotatoChip(on) {
    const el = $('potato-chip'); if (el) el.classList.toggle('hidden', !on);
  }
  // Touch HUD: the Guide chip is only offered while playing on a touch device (desktop has no toggle).
  setGuideToggle(on) {
    const el = $('guide-toggle'); if (el) el.classList.toggle('hidden', !on);
  }
  // Guide boxes minimized: objectives shrink to the current step, tutorial + hint boxes hide.
  setGuideMinimized(on) {
    const hud = $('hud'); if (hud) hud.classList.toggle('guide-min', !!on);
    const el = $('guide-toggle');
    if (el) {
      el.setAttribute('aria-expanded', on ? 'false' : 'true');
      el.title = on ? 'Show the full guide boxes' : 'Minimize the guide boxes';
    }
  }

  // ------------------------------------------------------------- screens
  showScreen(name) {
    this.screen = name || '';
    for (const id of ['screen-loading', 'screen-menu', 'screen-gameover', 'screen-win']) {
      const el = $(id); if (el) el.classList.toggle('hidden', id !== 'screen-' + name);
    }
  }
  setLoading(pct, text) {
    const f = $('load-fill'), t = $('load-text');
    if (f) f.style.width = Math.round(pct * 100) + '%';
    if (t && text) t.textContent = text;
  }
  showHUD(on) { $('hud').classList.toggle('hidden', !on); }
  setHint(text) {
    const el = $('hud-hint'); if (!el) return;
    clearTimeout(this._hintTimer); this._hintTimer = 0;
    if (!text) { el.classList.add('hidden'); return; }
    let msg = text;
    if (this.touchMode && /Click the house/i.test(text)) msg = 'Left thumb: move · Drag the view: look around';
    el.textContent = msg; el.classList.remove('hidden');
    // On touch screens there is no pointer-lock event to dismiss the hint, so fade it out.
    if (this.touchMode) this._hintTimer = setTimeout(() => { el.classList.add('hidden'); }, 9000);
  }
  showFatal(msg) { const el = $('fatal'); if (!el) return; el.textContent = 'THE HOLLOW HOUSE failed to start.\n\n' + msg + '\n\nTry reloading. If you opened this file directly, run "npm run dev" and open the local address instead.'; el.classList.remove('hidden'); }

  setBadge(text) { const el = $('hud-mode'); if (el) el.textContent = text; }

  setObjectives(steps) {
    const key = steps.map((s) => `${s.label}|${s.done ? 1 : 0}|${s.active ? 1 : 0}|${s.hint || ''}`).join('~');
    if (key === this.lastObjectivesKey) return; this.lastObjectivesKey = key;
    const ul = $('obj-list'); if (!ul) return;
    ul.innerHTML = '';
    for (const s of steps) {
      const li = document.createElement('li');
      li.className = (s.done ? 'done ' : '') + (s.active ? 'active' : '');
      li.innerHTML = `<span class="mark">${s.done ? '✓' : s.active ? '▸' : '·'}</span><span class="txt">${s.label}${s.active && s.hint ? `<em>${s.hint}</em>` : ''}</span>`;
      ul.appendChild(li);
    }
  }

  setTutorial(visible, idx, total, text) {
    const el = $('hud-tutorial'); if (!el) return;
    el.classList.toggle('hidden', !visible);
    if (!visible) return;
    $('tut-progress').textContent = `${Math.min(idx + 1, total)} / ${total}`;
    $('tut-text').textContent = text;
  }

  setHand(itemId, def) {
    const key = itemId || '';
    if (key === this.lastHandKey) return; this.lastHandKey = key;
    const nameEl = $('slot-hand-name'), iconEl = $('slot-hand-icon'), slot = $('slot-hand');
    if (!nameEl) return;
    if (itemId && def) {
      nameEl.textContent = def.name; iconEl.innerHTML = ICONS[def.icon] || ICONS.key; slot.classList.add('has-item');
    } else { nameEl.textContent = 'Empty'; iconEl.innerHTML = ''; slot.classList.remove('has-item'); }
  }

  setDevice(state) {
    const key = `${state.usesText}|${Math.round(state.pct * 50)}|${state.cls}`;
    if (key === this.lastDeviceKey) return; this.lastDeviceKey = key;
    const n = $('slot-device-name'), f = $('device-meter-fill'), slot = $('slot-device');
    if (n) n.textContent = state.usesText;
    if (f) { f.style.width = Math.round(state.pct * 100) + '%'; }
    if (slot) { slot.classList.toggle('active', state.cls === 'active'); slot.classList.toggle('dazed', state.cls === 'dazed'); slot.classList.toggle('empty', state.cls === 'empty'); }
  }

  setStatus(st) {
    const tv = st.torch === 'day' ? 'day' : !!st.torch;
    if (st.torch !== undefined && tv !== this.lastStatus.torch) {
      const el = $('status-torch'); if (el) {
        const day = st.torch === 'day';
        el.textContent = day ? 'DAYLIGHT' : (st.torch ? 'ON' : 'OFF');
        el.className = 'v ' + (day ? 'day' : (st.torch ? 'on' : 'off'));
      }
      this.lastStatus.torch = st.torch;
    }
    if (st.noise !== undefined && st.noise !== this.lastStatus.noise) {
      const el = $('status-noise'); if (el) { el.textContent = st.noise; el.className = 'v ' + st.noise; }
      this.lastStatus.noise = st.noise;
    }
  }
  setMood(text, cls) {
    const el = $('status-mood'); if (!el) return;
    el.textContent = text; el.className = 'v ' + cls;
  }
  setAlert(level) { const el = $('fx-alert'); if (el) el.className = level || ''; }

  setPrompt(text) {
    if (text === this.lastPrompt) return; this.lastPrompt = text;
    const el = $('hud-prompt'); if (!el) return;
    if (!text) { el.classList.add('hidden'); return; }
    $('prompt-text').textContent = text; el.classList.remove('hidden');
  }

  toast(text, kind = 'info', ms = 3400) {
    const box = $('hud-toasts'); if (!box) return;
    const now = performance.now();
    const prev = this.lastToasts.get(text);
    if (prev && now - prev < 700) return;
    this.lastToasts.set(text, now);
    const el = document.createElement('div'); el.className = 'toast ' + kind; el.textContent = text;
    box.appendChild(el);
    while (box.children.length > 4) box.removeChild(box.firstChild);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 420); }, ms);
  }
  clearToasts() { const box = $('hud-toasts'); if (box) box.innerHTML = ''; this.lastToasts.clear(); }

  setHiding(on, kind = 'bed') {
    const el = $('fx-hiding'); if (!el) return;
    el.classList.toggle('on', !!on); el.classList.toggle('bed', kind === 'bed');
  }

  // ------------------------------------------------------------- overlays
  openOverlay(name) {
    for (const id of ['screen-howto', 'screen-settings', 'screen-pause']) { const el = $(id); if (el) el.classList.add('hidden'); }
    this.overlay = name || null;
    if (!name) return;
    const map = { howto: 'screen-howto', settings: 'screen-settings', pause: 'screen-pause' };
    const el = $(map[name]); if (el) el.classList.remove('hidden');
  }
  openSettings(from) {
    this.settingsFrom = from || 'menu';
    this.openOverlay('settings');
    this._refreshSettingOutputs();
  }
  closeSettings() {
    this._emit('saveSettings');
    const from = this.settingsFrom;
    if (from === 'pause') this.openOverlay('pause'); else this.openOverlay(null);
  }
  closeOverlay() { this.openOverlay(null); }
  _refreshSettingOutputs() {
    const fmt = (id, v, fn) => { const el = $(id); if (el) el.textContent = fn(v); };
    const v = (id) => parseFloat($(id).value);
    fmt('out-master', v('set-master'), (x) => Math.round(x * 100) + '%');
    fmt('out-sfx', v('set-sfx'), (x) => Math.round(x * 100) + '%');
    fmt('out-music', v('set-music'), (x) => Math.round(x * 100) + '%');
    fmt('out-sens', v('set-sens'), (x) => (x * 1000).toFixed(1));
    fmt('out-bright', v('set-bright'), (x) => Math.round(x * 100) + '%');
    const q = document.querySelector('#set-quality button.active');
    const oq = $('out-quality');
    if (oq && q) oq.textContent = q.dataset.q === 'high' ? 'High' : q.dataset.q === 'potato' ? 'Potato' : 'Low';
    const g = document.querySelector('#set-guide button.active');
    const og = $('out-guide');
    if (og) og.textContent = g && g.dataset.g === 'min' ? 'Minimized' : 'Full';
  }
  applySettingsToControls(s) {
    $('set-master').value = s.master; $('set-sfx').value = s.sfx; $('set-music').value = s.music;
    $('set-sens').value = s.sens; $('set-bright').value = s.bright;
    document.querySelectorAll('#set-quality button').forEach((b) => b.classList.toggle('active', b.dataset.q === s.quality));
    document.querySelectorAll('#set-guide button').forEach((b) => b.classList.toggle('active', b.dataset.g === (s.guide === 'min' ? 'min' : 'full')));
    this._refreshSettingOutputs();
  }

  // ------------------------------------------------------------- modals
  openKeypad(maskedCode = true) {
    this.modal = 'keypad'; this.kpValue = ''; this.kpBusy = false;
    $('modal-keypad').classList.remove('hidden');
    $('kp-display').textContent = '----';
    $('kp-sub').textContent = 'Enter the 4-digit code'; $('kp-sub').className = 'kp-sub';
  }
  closeModalDom() {
    for (const id of ['modal-keypad', 'modal-note', 'modal-notebook']) { const el = $(id); if (el) el.classList.add('hidden'); }
    this.modal = null;
  }
  keypadPress(k) {
    if (this.modal !== 'keypad' || this.kpBusy) return;
    if (k === 'clear') { this.kpValue = ''; this._emit('keypadBeep'); }
    else if (k === 'enter') { this._emit('keypadSubmit', this.kpValue); return; }
    else if (this.kpValue.length < 4) { this.kpValue += k; this._emit('keypadBeep'); }
    $('kp-display').textContent = this.kpValue.padEnd(4, '-');
    if (this.kpValue.length === 4) this._emit('keypadFull');
  }
  keypadFeedback(ok, msg) {
    const sub = $('kp-sub'); if (!sub) return;
    sub.textContent = msg; sub.className = 'kp-sub ' + (ok ? 'ok' : 'bad');
    if (!ok) { this.kpValue = ''; $('kp-display').textContent = '----'; }
    else this.kpBusy = true;
  }
  openNote(note) {
    this.modal = 'note';
    $('note-kind').textContent = note.kind || 'NOTE';
    $('note-title').textContent = note.title || '';
    $('note-body').textContent = note.body || '';
    $('modal-note').classList.remove('hidden');
  }
  openNotebook(clues, notes, handDef = null) {
    this.modal = 'notebook';
    const drop = $('nb-drop');
    if (drop) {
      drop.classList.toggle('hidden', !handDef);
      if (handDef) drop.textContent = `Drop ${handDef.name} (makes noise)`;
    }
    const cbox = $('nb-clues'), nbox = $('nb-notes');
    cbox.innerHTML = clues.length ? '' : '<p class="nb-empty">No code fragments yet. Search drawers, crates and cupboards.</p>';
    for (const c of clues) { const d = document.createElement('div'); d.className = 'nb-entry clue'; d.innerHTML = `<b>${c.title}</b><span>${c.text}</span>`; cbox.appendChild(d); }
    nbox.innerHTML = notes.length ? '' : '<p class="nb-empty">No notes found yet.</p>';
    for (const n of notes) { const d = document.createElement('div'); d.className = 'nb-entry'; d.innerHTML = `<b>${n.title}</b><span>${n.text}</span>`; nbox.appendChild(d); }
    $('modal-notebook').classList.remove('hidden');
  }
  modalKey(e) {
    if (!this.modal) return false;
    if (this.modal === 'keypad') {
      if (e.code === 'Escape') { this._emit('closeModal'); return true; }
      if (e.key >= '0' && e.key <= '9') { this.keypadPress(e.key); return true; }
      if (e.key === 'Backspace') { if (!this.kpBusy) { this.kpValue = this.kpValue.slice(0, -1); $('kp-display').textContent = this.kpValue.padEnd(4, '-'); this._emit('keypadBeep'); } return true; }
      if (e.key === 'Enter') { if (!this.kpBusy) this._emit('keypadSubmit', this.kpValue); return true; }
      if (e.key === 'c' || e.key === 'C') { this.keypadPress('clear'); return true; }
      return true;
    }
    if (this.modal === 'note') {
      if (e.code === 'Escape' || e.code === 'KeyE' || e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); this._emit('closeModal'); }
      return true;
    }
    if (this.modal === 'notebook') {
      if (e.code === 'Escape' || e.code === 'Tab' || e.code === 'KeyN') { e.preventDefault(); this._emit('closeModal'); }
      return true;
    }
    return false;
  }

  // ------------------------------------------------------------- enemy callbacks (invoked by Enemy)
  onSpotted() {
    const now = performance.now();
    if (this._spottedT && now - this._spottedT < 2500) return;
    this._spottedT = now;
    this.toast('He has seen you! Run, hide, or use the music box (Q)!', 'bad', 2800);
  }
  onEnemyState(state) { this.enemyState = state; }
  onEnemyHeard(noise) {
    if (!noise || !noise.label || noise.label === 'step' || noise.label === 'dance') return;
    const now = performance.now();
    if (this._heardT && now - this._heardT < 3800) return;
    this._heardT = now;
    const lines = {
      drop: 'Something hit the floor. He heard it.',
      trap: 'The trap snapped — the sound carries through the house.',
      hammer: 'The hammer blows echo through the house.',
      door: 'A door creaks. He is listening.',
      creak: 'A floorboard creaks. He is coming to look.',
      search: 'A drawer rattles. He heard that.',
      alarm: 'The alarm wire snaps. He heard that.',
      keypad: 'The keypad beeps sharply.',
      hide: 'You scramble into hiding.',
    };
    const text = lines[noise.label];
    if (text) this.toast(text, 'warn', 2400);
  }

  // ------------------------------------------------------------- end screens
  showGameOver(stats) {
    $('gameover-sub').textContent = 'He found you five times.';
    $('gameover-stats').innerHTML = stats.map((s) => `<div class="stat"><div class="v">${s.v}</div><div class="k">${s.k}</div></div>`).join('');
    this.showScreen('gameover');
  }
  showWin(stats, sub) {
    $('win-sub').textContent = sub || 'You walked out of the Hollow House.';
    $('win-stats').innerHTML = stats.map((s) => `<div class="stat"><div class="v">${s.v}</div><div class="k">${s.k}</div></div>`).join('');
    this.showScreen('win');
  }
  showJumpscare(on, kick = false) {
    const el = $('fx-jumpscare'); if (!el) return;
    el.classList.toggle('hidden', !on); el.classList.toggle('on', !!on); el.classList.toggle('kick', !!on && !!kick);
    if (!on) el.classList.remove('hit');
    $('fx-alert').className = on ? 'chase' : '';
  }
  setJumpscareHit(on) { const el = $('fx-jumpscare'); if (el) el.classList.toggle('hit', !!on); }

  // ------------------------------------------------------------- character select (main menu)
  // id: 1 (the Boy) or 2 (the Man). opts.loading shows progress, opts.status overrides the status
  // line, opts.error marks a failed load. Purely visual: the game owns the actual selection.
  setCharacter(id, opts = {}) {
    const wrap = $('char-select');
    const loading = !!opts.loading;
    if (wrap) {
      wrap.classList.toggle('loading', loading);
      wrap.classList.toggle('error', !!opts.error);
      wrap.dataset.selected = String(id);
    }
    for (const n of [1, 2]) {
      const b = $('char-' + n); if (!b) continue;
      const on = n === id;
      b.classList.toggle('active', on);
      b.classList.toggle('loading', on && loading);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    const st = $('char-status');
    if (!st) return;
    let text;
    if (opts.error) text = opts.status || 'Could not load him — try again.';
    else if (loading) text = opts.status || 'Loading…';
    else if (opts.status) text = opts.status;
    else text = id === 2 ? 'The Man — walks in and kicks.' : 'The Boy — his old close-up catch.';
    st.textContent = text;
  }
  fade(on, ms = 550) {
    const el = $('fade'); if (!el) return Promise.resolve();
    el.style.transitionDuration = ms + 'ms'; el.classList.toggle('on', !!on);
    return new Promise((r) => setTimeout(r, ms + 30));
  }
}
