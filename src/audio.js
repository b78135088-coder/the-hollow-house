// Procedural Web Audio engine: every sound in the game is synthesised at runtime.
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.volumes = { master: 0.85, sfx: 0.9, music: 0.75 };
    this.listenerPos = { x: 0, y: 1.6, z: 0 };
    this.heartTimer = 0;
    this.chaseNext = 0;
    this.danceNext = 0;
    this.chaseActive = false;
    this.danceActive = false;
    this.enemyPos = { x: 0, y: 0, z: 0 };
    this._lastStep = 0;
  }

  init() {
    if (this.ready) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -16; this.comp.knee.value = 22; this.comp.ratio.value = 5;
    this.comp.attack.value = 0.004; this.comp.release.value = 0.22;
    this.master.connect(this.comp); this.comp.connect(ctx.destination);
    this.sfx = ctx.createGain(); this.sfx.connect(this.master);
    this.music = ctx.createGain(); this.music.connect(this.master);
    this.amb = ctx.createGain(); this.amb.connect(this.master);
    // white noise buffer
    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolumes();
    this._startAmbience();
    this._startBreathing();
    this.ready = true;
  }

  resume() { if (this.ctx && this.ctx.state === 'suspended') { try { const p = this.ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ } } }
  applyVolumes() {
    if (!this.ready) return;
    this.master.gain.setTargetAtTime(this.volumes.master, this.ctx.currentTime, 0.03);
    this.sfx.gain.setTargetAtTime(this.volumes.sfx, this.ctx.currentTime, 0.03);
    this.music.gain.setTargetAtTime(this.volumes.music, this.ctx.currentTime, 0.03);
    this.amb.gain.setTargetAtTime(0.55 + this.volumes.sfx * 0.45, this.ctx.currentTime, 0.05);
  }
  setVolumes(v) { Object.assign(this.volumes, v); this.applyVolumes(); }

  setListener(pos, forward, up = { x: 0, y: 1, z: 0 }) {
    this.listenerPos = { ...pos };
    if (!this.ready) return;
    const l = this.ctx.listener, t = this.ctx.currentTime;
    if (l.positionX) {
      l.positionX.setTargetAtTime(pos.x, t, 0.02); l.positionY.setTargetAtTime(pos.y, t, 0.02); l.positionZ.setTargetAtTime(pos.z, t, 0.02);
      l.forwardX.setTargetAtTime(forward.x, t, 0.02); l.forwardY.setTargetAtTime(forward.y, t, 0.02); l.forwardZ.setTargetAtTime(forward.z, t, 0.02);
      l.upX.setTargetAtTime(up.x, t, 0.02); l.upY.setTargetAtTime(up.y, t, 0.02); l.upZ.setTargetAtTime(up.z, t, 0.02);
    } else {
      l.setPosition(pos.x, pos.y, pos.z);
      l.setOrientation(forward.x, forward.y, forward.z, up.x, up.y, up.z);
    }
  }

  _startAmbience() {
    const ctx = this.ctx;
    // Low wind bed
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 240; lp.Q.value = 0.7;
    const g = ctx.createGain(); g.gain.value = 0.16;
    src.connect(lp); lp.connect(g); g.connect(this.amb); src.start();
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoG = ctx.createGain(); lfoG.gain.value = 0.07;
    lfo.connect(lfoG); lfoG.connect(g.gain); lfo.start();
    // Eerie drone: two detuned low oscillators
    for (const [f, v, det] of [[48, 0.045, 0], [72.4, 0.03, 7], [96.6, 0.012, -9]]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
      const f2 = ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = 180;
      const og = ctx.createGain(); og.gain.value = v;
      o.connect(f2); f2.connect(og); og.connect(this.amb); o.start();
      const sl = ctx.createOscillator(); sl.frequency.value = 0.03 + Math.random() * 0.04;
      const sg = ctx.createGain(); sg.gain.value = 0.018; sl.connect(sg); sg.connect(og.gain); sl.start();
    }
    // distant high whistle bed
    const ws = ctx.createOscillator(); ws.type = 'sine'; ws.frequency.value = 880;
    const wg = ctx.createGain(); wg.gain.value = 0.0025;
    const wl = ctx.createOscillator(); wl.frequency.value = 0.05; const wlg = ctx.createGain(); wlg.gain.value = 0.002;
    wl.connect(wlg); wlg.connect(wg.gain); ws.connect(wg); wg.connect(this.amb); ws.start(); wl.start();
  }

  _startBreathing() {
    const ctx = this.ctx;
    this.breathPanner = ctx.createPanner();
    this.breathPanner.panningModel = 'HRTF'; this.breathPanner.distanceModel = 'inverse';
    this.breathPanner.refDistance = 1.4; this.breathPanner.maxDistance = 18; this.breathPanner.rolloffFactor = 1.5;
    this.breathGain = ctx.createGain(); this.breathGain.gain.value = 0;
    this.breathPanner.connect(this.breathGain); this.breathGain.connect(this.sfx);
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.9;
    const bp2 = ctx.createBiquadFilter(); bp2.type = 'bandpass'; bp2.frequency.value = 1150; bp2.Q.value = 1.4;
    const g1 = ctx.createGain(); g1.gain.value = 0.55; const g2 = ctx.createGain(); g2.gain.value = 0.2;
    src.connect(bp); bp.connect(g1); g1.connect(this.breathPanner);
    src.connect(bp2); bp2.connect(g2); g2.connect(this.breathPanner);
    // breathing LFO (slow inhale/exhale)
    this.breathLfo = ctx.createOscillator(); this.breathLfo.type = 'sine'; this.breathLfo.frequency.value = 0.32;
    const depth = ctx.createGain(); depth.gain.value = 0.6;
    const mid = ctx.createConstantSource(); mid.offset.value = 0.4;
    this.breathAmp = ctx.createGain(); this.breathAmp.gain.value = 1;
    mid.connect(this.breathAmp); this.breathLfo.connect(depth); depth.connect(this.breathAmp.gain);
    this.breathAmp.connect(g1.gain); this.breathAmp.connect(g2.gain);
    src.start(); this.breathLfo.start(); mid.start();
  }

  _panner(pos, ref = 1.8, rolloff = 1.3) {
    const ctx = this.ctx, p = ctx.createPanner();
    p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref; p.maxDistance = 30; p.rolloffFactor = rolloff;
    if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y, pos.z);
    return p;
  }

  _noiseBurst({ dur = 0.15, freq = 600, q = 1, gain = 0.3, type = 'bandpass', pos = null, attack = 0.005, bus = null, rate = 1 }) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true; src.playbackRate.value = rate;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g);
    let out = bus || this.sfx;
    if (pos) { const p = this._panner(pos); g.connect(p); p.connect(out); } else g.connect(out);
    src.start(t); src.stop(t + dur + 0.05);
  }

  _tone({ freq = 220, endFreq = null, dur = 0.2, type = 'sine', gain = 0.2, pos = null, attack = 0.008, bus = null, pan = null, delay = 0, vibrato = 0 }) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    if (vibrato) { const l = ctx.createOscillator(); l.frequency.value = 5.2; const lg = ctx.createGain(); lg.gain.value = vibrato; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + 0.05); }
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    let out = bus || this.sfx;
    if (pos) { const p = this._panner(pos); g.connect(p); p.connect(out); } else if (pan !== null) { const sp = ctx.createStereoPanner(); sp.pan.value = pan; g.connect(sp); sp.connect(out); } else g.connect(out);
    o.start(t); o.stop(t + dur + 0.06);
  }

  // ---------------- public one-shots ----------------
  play(name, opts = {}) {
    if (!this.ready) return;
    const pos = opts.pos || null;
    const vol = opts.vol ?? 1;
    switch (name) {
      case 'step':
        this._noiseBurst({ dur: 0.1, freq: opts.surface === 'tile' ? 900 : opts.surface === 'dirt' ? 380 : 320, q: 1.1, gain: 0.16 * vol, pos: null });
        this._tone({ freq: opts.surface === 'tile' ? 120 : 75, endFreq: 45, dur: 0.11, type: 'sine', gain: 0.16 * vol });
        break;
      case 'jump': this._tone({ freq: 110, endFreq: 55, dur: 0.16, type: 'sine', gain: 0.25 * vol }); this._noiseBurst({ dur: 0.09, freq: 400, gain: 0.12 * vol }); break;
      case 'enemyStep':
        this._tone({ freq: 58, endFreq: 34, dur: 0.19, type: 'sine', gain: 0.5 * vol, pos });
        this._noiseBurst({ dur: 0.12, freq: 240, q: 0.8, gain: 0.22 * vol, pos });
        break;
      case 'creak': case 'houseCreak':
        this._tone({ freq: 180 + Math.random() * 220, endFreq: 70 + Math.random() * 50, dur: 0.5 + Math.random() * 0.5, type: 'sawtooth', gain: 0.05 * vol, pos, vibrato: 18 });
        this._noiseBurst({ dur: 0.35, freq: 700, q: 4, gain: 0.05 * vol, pos });
        break;
      case 'floorCreak':
        this._tone({ freq: 260 + Math.random() * 120, endFreq: 95, dur: 0.38, type: 'sawtooth', gain: 0.11 * vol, vibrato: 22 });
        this._noiseBurst({ dur: 0.25, freq: 520, q: 5, gain: 0.09 * vol });
        break;
      case 'doorCreak':
        this._tone({ freq: 140, endFreq: 260, dur: 0.85, type: 'sawtooth', gain: 0.08 * vol, pos, vibrato: 24 });
        this._tone({ freq: 300, endFreq: 170, dur: 0.7, type: 'square', gain: 0.025 * vol, pos, delay: 0.1 });
        break;
      case 'doorClose':
        this._tone({ freq: 85, endFreq: 42, dur: 0.22, type: 'sine', gain: 0.35 * vol, pos });
        this._noiseBurst({ dur: 0.16, freq: 260, q: 0.7, gain: 0.22 * vol, pos });
        break;
      case 'drawer':
        this._noiseBurst({ dur: 0.34, freq: 900, q: 1.8, gain: 0.12 * vol, pos, type: 'bandpass' });
        this._tone({ freq: 190, endFreq: 95, dur: 0.3, type: 'sawtooth', gain: 0.045 * vol, pos, vibrato: 12 });
        break;
      case 'pickup':
        this._tone({ freq: 520, endFreq: 760, dur: 0.12, type: 'triangle', gain: 0.11 * vol });
        this._tone({ freq: 780, dur: 0.1, type: 'sine', gain: 0.07 * vol, delay: 0.07 });
        break;
      case 'drop':
        this._tone({ freq: 120, endFreq: 55, dur: 0.2, type: 'sine', gain: 0.34 * vol });
        this._noiseBurst({ dur: 0.15, freq: 420, q: 1.2, gain: 0.24 * vol });
        break;
      case 'hide': this._noiseBurst({ dur: 0.35, freq: 600, q: 1, gain: 0.1 * vol }); this._tone({ freq: 160, endFreq: 110, dur: 0.3, type: 'sawtooth', gain: 0.04 * vol, vibrato: 9 }); break;
      case 'torch': this._tone({ freq: 1300, endFreq: 1900, dur: 0.06, type: 'square', gain: 0.04 * vol }); break;
      case 'ui': this._tone({ freq: 330, endFreq: 250, dur: 0.07, type: 'triangle', gain: 0.09 * vol }); break;
      case 'paper': this._noiseBurst({ dur: 0.22, freq: 2400, q: 0.8, gain: 0.1 * vol, type: 'highpass' }); break;
      case 'keypadBeep': this._tone({ freq: 880, dur: 0.09, type: 'square', gain: 0.06 * vol }); break;
      case 'keypadOk':
        this._tone({ freq: 660, dur: 0.12, type: 'triangle', gain: 0.12 }); this._tone({ freq: 990, dur: 0.18, type: 'triangle', gain: 0.12, delay: 0.1 });
        break;
      case 'keypadFail':
        this._tone({ freq: 180, endFreq: 110, dur: 0.32, type: 'sawtooth', gain: 0.15 }); this._tone({ freq: 130, endFreq: 85, dur: 0.36, type: 'square', gain: 0.08, delay: 0.06 });
        break;
      case 'lock':
        this._tone({ freq: 280, endFreq: 160, dur: 0.12, type: 'square', gain: 0.08 }); this._tone({ freq: 420, endFreq: 240, dur: 0.14, type: 'triangle', gain: 0.1, delay: 0.1 });
        break;
      case 'hammer':
        this._noiseBurst({ dur: 0.12, freq: 1800, q: 0.9, gain: 0.4 }); this._tone({ freq: 190, endFreq: 70, dur: 0.26, type: 'triangle', gain: 0.3 });
        this._noiseBurst({ dur: 0.22, freq: 500, q: 0.7, gain: 0.2, delay: 0.02 });
        break;
      case 'pliers':
        this._noiseBurst({ dur: 0.06, freq: 3200, q: 2, gain: 0.25 }); this._tone({ freq: 1700, endFreq: 500, dur: 0.22, type: 'sawtooth', gain: 0.07, delay: 0.03 });
        break;
      case 'alarmCut':
        this._tone({ freq: 1900, endFreq: 140, dur: 0.5, type: 'sawtooth', gain: 0.11 }); this._noiseBurst({ dur: 0.08, freq: 2800, q: 2, gain: 0.28 });
        break;
      case 'trap':
        this._tone({ freq: 520, endFreq: 380, dur: 0.2, type: 'triangle', gain: 0.32 }); this._noiseBurst({ dur: 0.25, freq: 1500, q: 1.4, gain: 0.3 });
        this._tone({ freq: 760, dur: 0.3, type: 'triangle', gain: 0.2, delay: 0.08 }); this._tone({ freq: 880, dur: 0.32, type: 'triangle', gain: 0.16, delay: 0.2 });
        break;
      case 'jumpscare':
        this._noiseBurst({ dur: 1.1, freq: 900, q: 0.6, gain: 0.75, type: 'lowpass' });
        this._tone({ freq: 92, endFreq: 38, dur: 1.2, type: 'sawtooth', gain: 0.55, vibrato: 16 });
        this._tone({ freq: 1240, endFreq: 340, dur: 1.0, type: 'sawtooth', gain: 0.16, vibrato: 30 });
        this._tone({ freq: 61, endFreq: 30, dur: 1.5, type: 'sine', gain: 0.6 });
        break;
      case 'kickHit': // boot connects: a heavy body thud and a short, bright crack
        this._noiseBurst({ dur: 0.16, freq: 260, q: 0.7, gain: 0.9, type: 'lowpass' });
        this._tone({ freq: 74, endFreq: 27, dur: 0.42, type: 'sine', gain: 0.8 });
        this._tone({ freq: 150, endFreq: 52, dur: 0.2, type: 'sawtooth', gain: 0.42 });
        this._noiseBurst({ dur: 0.05, freq: 2300, q: 0.9, gain: 0.36, type: 'highpass' });
        break;
      case 'win':
        [220, 277, 330, 440, 554].forEach((f, i) => this._tone({ freq: f, dur: 1.6, type: 'triangle', gain: 0.12, delay: i * 0.22 }));
        this._noiseBurst({ dur: 2.2, freq: 300, q: 0.5, gain: 0.14, type: 'lowpass' });
        break;
      case 'lose':
        [196, 155, 123, 82].forEach((f, i) => this._tone({ freq: f, endFreq: f * 0.8, dur: 1.5, type: 'sawtooth', gain: 0.11, delay: i * 0.32 }));
        this._noiseBurst({ dur: 2.4, freq: 180, q: 0.6, gain: 0.3, type: 'lowpass' });
        break;
      case 'danceStart':
        this._tone({ freq: 660, dur: 0.16, type: 'triangle', gain: 0.14 }); this._tone({ freq: 880, dur: 0.16, type: 'triangle', gain: 0.14, delay: 0.14 }); this._tone({ freq: 1320, dur: 0.3, type: 'triangle', gain: 0.12, delay: 0.28 });
        break;
      case 'danceStop':
        this._tone({ freq: 880, endFreq: 330, dur: 0.5, type: 'triangle', gain: 0.12 });
        break;
      case 'heartbeat':
        this._tone({ freq: 62, endFreq: 38, dur: 0.16, type: 'sine', gain: 0.45 * vol });
        this._tone({ freq: 52, endFreq: 34, dur: 0.2, type: 'sine', gain: 0.34 * vol, delay: 0.17 });
        break;
      case 'alarmBeep':
        this._tone({ freq: 980, dur: 0.1, type: 'square', gain: 0.05, pos });
        break;
    }
  }

  setEnemyState({ pos, state, speed = 0, dist = 99, threat = 0 }) {
    if (!this.ready) return;
    this.enemyPos = pos;
    const ctx = this.ctx, t = ctx.currentTime;
    // breathing positional
    const p = this.breathPanner;
    if (p.positionX) { p.positionX.setTargetAtTime(pos.x, t, 0.05); p.positionY.setTargetAtTime(pos.y + 1.5, t, 0.05); p.positionZ.setTargetAtTime(pos.z, t, 0.05); } else p.setPosition(pos.x, pos.y + 1.5, pos.z);
    const chase = state === 'CHASE' || state === 'SEARCH';
    const breathLevel = dist < 16 ? Math.min(0.55, 0.5 / Math.max(1.2, dist)) * (chase ? 2.4 : 1.25) : 0;
    this.breathGain.gain.setTargetAtTime(breathLevel, t, 0.25);
    this.breathLfo.frequency.setTargetAtTime(chase ? 0.7 : 0.34, t, 0.4);
    // heartbeat scheduling
    this.heartTimer -= 1 / 60;
    const rate = threat > 0.65 ? 0.44 : threat > 0.35 ? 0.62 : 0.9;
    if (threat > 0.08) {
      if (this.heartTimer <= 0) { this.play('heartbeat', { vol: Math.min(1, 0.35 + threat * 0.8) }); this.heartTimer = rate; }
    } else this.heartTimer = 0.15;
    // chase music
    this.chaseActive = state === 'CHASE';
    if (this.chaseActive && t >= this.chaseNext) {
      this.chaseNext = t + 0.34;
      const roots = [55, 58.3, 55, 49, 55, 61.7, 58.3, 46.2];
      const idx = Math.floor((t * 2.94)) % roots.length;
      const f = roots[idx];
      this._tone({ freq: f, dur: 0.5, type: 'sawtooth', gain: 0.11, bus: this.music, attack: 0.02 });
      this._tone({ freq: f * 2.01, dur: 0.3, type: 'square', gain: 0.03, bus: this.music });
      if (idx % 2 === 0) this._noiseBurst({ dur: 0.07, freq: 3200, q: 0.7, gain: 0.05, bus: this.music, type: 'highpass' });
      if (idx % 4 === 2) this._tone({ freq: 1244, endFreq: 932, dur: 0.7, type: 'sawtooth', gain: 0.025, bus: this.music, vibrato: 28 });
    }
    // dance music box from enemy position
    this.danceActive = state === 'DANCE';
    if (this.danceActive && t >= this.danceNext) {
      this.danceNext = t + 0.24;
      const tune = [659, 784, 988, 784, 880, 1047, 988, 784, 659, 587, 659, 784, 988, 880, 784, 659];
      const i = Math.floor(t / 0.24) % tune.length;
      this._tone({ freq: tune[i], dur: 0.42, type: 'triangle', gain: 0.13, pos: { x: pos.x, y: pos.y + 1.4, z: pos.z }, bus: this.music });
      this._tone({ freq: tune[i] * 2, dur: 0.2, type: 'sine', gain: 0.05, pos: { x: pos.x, y: pos.y + 1.4, z: pos.z }, bus: this.music });
      if (i % 4 === 0) this._tone({ freq: 165, dur: 0.3, type: 'triangle', gain: 0.1, pos: { x: pos.x, y: pos.y + 1.2, z: pos.z }, bus: this.music });
    }
  }

  update(dt) {
    if (!this.ready) return;
    // clamp scheduled times if audio has been idle
    const t = this.ctx.currentTime;
    if (this.chaseNext < t - 1) this.chaseNext = t;
    if (this.danceNext < t - 1) this.danceNext = t;
  }
}
