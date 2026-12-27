// Touch controls for phones / tablets: dynamic left-thumb joystick, drag-to-look on the rest of
// the screen, and an on-screen button pad (use, run, crouch, torch, music box, bag, pause).
// Only created on touch-first devices; the desktop mouse/keyboard path is untouched.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class TouchControls {
  constructor(game) {
    this.game = game;
    this.el = null;
    this.visible = false;          // shown while actually playing (not in menus/modals)
    // joystick state
    this.joy = { id: null, ox: 0, oy: 0, dx: 0, dy: 0, homeX: 16, homeY: 120 };
    // look state (accumulated CSS px, consumed by the game each frame)
    this.look = { id: null, lx: 0, ly: 0, dx: 0, dy: 0 };
    this.run = false;
    this._bound = false;
  }

  build() {
    if (this.el) return this.el;
    const d = document.createElement('div');
    d.id = 'touch-ui';
    d.className = 'hidden';
    d.innerHTML = `
      <div id="touch-look" aria-hidden="true"></div>
      <div id="touch-stick" aria-label="Move">
        <div id="touch-stick-base"><div id="touch-stick-nub"></div></div>
      </div>
      <div id="touch-pad">
        <div class="touch-row">
          <button id="touch-pause" class="touch-btn touch-mini" data-act="pause" aria-label="Pause">II</button>
          <button id="touch-bag" class="touch-btn touch-mini" data-act="bag" aria-label="Notebook">BAG</button>
          <button id="touch-box" class="touch-btn touch-mini" data-act="box" aria-label="Music box">&#9835;</button>
        </div>
        <div class="touch-row">
          <button id="touch-torch" class="touch-btn touch-mid" data-act="torch" aria-label="Torch">TORCH</button>
          <button id="touch-crouch" class="touch-btn touch-mid" data-act="crouch" aria-label="Crouch">CROUCH</button>
        </div>
        <div class="touch-row">
          <button id="touch-run" class="touch-btn touch-run" data-act="run" aria-label="Run">RUN</button>
          <button id="touch-use" class="touch-btn touch-use" data-act="use" aria-label="Use">USE</button>
        </div>
      </div>`;
    document.getElementById('app').appendChild(d);
    this.el = d;
    this.stickEl = d.querySelector('#touch-stick');
    this.baseEl = d.querySelector('#touch-stick-base');
    this.nubEl = d.querySelector('#touch-stick-nub');
    this.lookEl = d.querySelector('#touch-look');
    this._bind();
    this._homeStick();
    return d;
  }

  _homeStick() {
    if (!this.stickEl || !this.baseEl) return;
    const rad = (this.baseEl.offsetWidth || 104) / 2;
    this.baseEl.style.left = this.joy.homeX + 'px';
    this.baseEl.style.top = (this.stickEl.clientHeight || 220) - rad * 2 - 18 + 'px';
    this.baseEl.classList.remove('active');
    this.nubEl.style.transform = 'translate(0px, 0px)';
  }

  _bind() {
    if (this._bound) return; this._bound = true;
    const j = this.joy, l = this.look;
    // ---- joystick zone (bottom-left)
    const stick = this.stickEl;
    stick.addEventListener('pointerdown', (e) => {
      if (j.id !== null) return;
      e.preventDefault(); e.stopPropagation();
      const r = stick.getBoundingClientRect();
      const rad = (this.baseEl.offsetWidth || 104) / 2;
      j.id = e.pointerId;
      j.ox = clamp(e.clientX, r.left + rad + 2, r.right - rad - 2);
      j.oy = clamp(e.clientY, r.top + rad + 2, r.bottom - rad - 2);
      j.dx = 0; j.dy = 0;
      this.baseEl.classList.add('active');
      this.baseEl.style.left = (j.ox - r.left - rad) + 'px';
      this.baseEl.style.top = (j.oy - r.top - rad) + 'px';
      this.nubEl.style.transform = 'translate(0px, 0px)';
      try { stick.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });
    stick.addEventListener('pointermove', (e) => {
      if (e.pointerId !== j.id) return;
      e.preventDefault();
      const rad = (this.baseEl.offsetWidth || 104) / 2;
      const max = rad * 0.62;
      let dx = e.clientX - j.ox, dy = e.clientY - j.oy;
      const m = Math.hypot(dx, dy);
      if (m > max) { dx = dx / m * max; dy = dy / m * max; }
      j.dx = dx / max; j.dy = dy / max;
      this.nubEl.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    });
    const endStick = (e) => {
      if (e.pointerId !== j.id) return;
      j.id = null; j.dx = 0; j.dy = 0;
      this._homeStick();
    };
    stick.addEventListener('pointerup', endStick);
    stick.addEventListener('pointercancel', endStick);
    stick.addEventListener('lostpointercapture', endStick);

    // ---- look layer (the rest of the screen)
    const lookEl = this.lookEl;
    lookEl.addEventListener('pointerdown', (e) => {
      if (l.id !== null) return;
      e.preventDefault();
      l.id = e.pointerId; l.lx = e.clientX; l.ly = e.clientY;
      try { lookEl.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });
    lookEl.addEventListener('pointermove', (e) => {
      if (e.pointerId !== l.id) return;
      e.preventDefault();
      // coalesced events give smoother looking on high-rate touch screens
      const evs = (typeof e.getCoalescedEvents === 'function' && e.getCoalescedEvents().length) ? e.getCoalescedEvents() : [e];
      for (const ev of evs) {
        l.dx += ev.clientX - l.lx; l.dy += ev.clientY - l.ly;
        l.lx = ev.clientX; l.ly = ev.clientY;
      }
    });
    const endLook = (e) => { if (e.pointerId === l.id) { l.id = null; l.lx = 0; l.ly = 0; } };
    lookEl.addEventListener('pointerup', endLook);
    lookEl.addEventListener('pointercancel', endLook);
    lookEl.addEventListener('lostpointercapture', endLook);

    // ---- buttons (instant response on pointerdown; no 300 ms click delay)
    this.el.querySelectorAll('.touch-btn').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        btn.classList.add('down');
        try { btn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        this._act(btn.dataset.act);
      });
      const up = () => btn.classList.remove('down');
      btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up); btn.addEventListener('lostpointercapture', up);
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    });
    // safety: a hidden tab / lost focus must never leave the player running
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') this.reset(); });
    window.addEventListener('blur', () => this.reset());
    window.addEventListener('resize', () => { if (j.id === null) this._homeStick(); });
  }

  _act(act) {
    if (!this.visible) return;
    if (act === 'run') { this.run = !this.run; this._syncRun(); return; }
    const g = this.game;
    if (typeof g.onTouchAction === 'function') g.onTouchAction(act);
  }

  _syncRun() { if (this.el) { const b = this.el.querySelector('#touch-run'); if (b) b.classList.toggle('on', this.run); } }

  // Called by the game while playing: show only during active gameplay (not while a modal,
  // pause menu or notebook is open).
  setVisible(on) {
    on = !!on;
    if (!this.el) return;
    if (on === this.visible) return;
    this.visible = on;
    this.el.classList.toggle('hidden', !on);
    if (!on) this.reset();
  }

  reset() {
    const j = this.joy, l = this.look;
    j.id = null; j.dx = 0; j.dy = 0;
    l.id = null; l.dx = 0; l.dy = 0; l.lx = 0; l.ly = 0;
    this.run = false; this._syncRun();
    if (this.baseEl) this._homeStick();
    if (this.el) this.el.querySelectorAll('.touch-btn.down').forEach((b) => b.classList.remove('down'));
  }

  // Movement vector in screen space: x right (+), y forward (+), mag 0..1.
  move() {
    const j = this.joy; if (j.id === null) return { x: 0, y: 0, run: false };
    const x = j.dx, y = -j.dy;
    const m = Math.hypot(x, y);
    if (m < 0.14) return { x: 0, y: 0, run: false };
    const k = Math.min(1, (m - 0.14) / 0.72) / (m || 1);
    return { x: x * k, y: y * k, run: this.run };
  }

  // Drag deltas in CSS px since the last call (resets the accumulator).
  consumeLook() {
    const l = this.look; const out = { x: l.dx, y: l.dy }; l.dx = 0; l.dy = 0; return out;
  }

  // Button state mirrors.
  setToggles(s = {}) {
    if (!this.el) return;
    const set = (id, cls, on) => { const b = this.el.querySelector('#' + id); if (b) b.classList.toggle(cls, !!on); };
    if (s.run !== undefined) set('touch-run', 'on', s.run);
    if (s.crouch !== undefined) set('touch-crouch', 'on', s.crouch);
    if (s.torch !== undefined) set('touch-torch', 'on', s.torch);
    if (s.boxEmpty !== undefined) set('touch-box', 'dim', s.boxEmpty);
    if (s.boxActive !== undefined) set('touch-box', 'active', s.boxActive);
  }
}
