// THE HOLLOW HOUSE — game orchestration: modes, day cycle, puzzles, interactions, UI glue, settings.
import * as THREE from 'three';
import { MODES, PLAYER, DEVICE, ITEMS, LORE_NOTES, MAIN_STEPS, TUTORIAL_STEPS, SPAWN, SAVE_KEY, CHAR_KEY } from './config.js';
import { ROOMS, DOORS, WALLS, CONTAINERS, HIDING_SPOTS, TRAPS, PATROL_POINTS, LEVEL_Y, STAIRS, levelY, roomAt, wallOpenings, generateLayout } from './layout.js';
import { House } from './house.js';
import { floorAt, floorLevel, moveCapsule, circleHits } from './physics.js';
import { NavGraph, segmentBlocked } from './nav.js';
import { Player } from './player.js';
import { Enemy } from './enemy.js';
import { AudioEngine } from './audio.js';
import { UI } from './ui.js';
import { loadEnemyAssets, CHARACTERS, DEFAULT_CHARACTER, characterDef } from './assets.js';
import { QUALITY, detectDevice, qualityDef, pixelRatioFor, tuneForDevice } from './quality.js';
import { TouchControls } from './touch.js';
import { setTextureScale } from './textures.js';

const DEFAULT_SETTINGS = { master: 0.85, sfx: 0.9, music: 0.75, sens: 2.2, bright: 1.0, quality: 'high', guide: 'full' };
// Character 2 catch (the kick): the man steps in from a short run-up, kicks the camera at K.impact,
// then the kick continues in slow motion for the rest of the sequence.
const KICK_SEQ = { startDist: 2.4, lookY: 1.36, impact: 0.5, holdScale: 0.07, total: 1.72 };
const EMPTY_KEYS = new Set();
const CREAK_BOARDS = [
  // Expanded 24 x 18 m plan: creak boards spread along the main walking lanes of all three floors.
  { x: -0.4, z: 6.9, level: 'ground' }, { x: 1.3, z: 5.0, level: 'ground' }, { x: -1.2, z: 3.3, level: 'ground' },
  { x: 2.4, z: 3.6, level: 'ground' }, { x: -0.8, z: -2.4, level: 'ground' }, { x: 5.8, z: 0.5, level: 'ground' },
  { x: -6.3, z: 0.6, level: 'ground' }, { x: 7.8, z: 2.6, level: 'ground' }, { x: 0.6, z: -5.2, level: 'ground' },
  { x: -6.9, z: -3.6, level: 'ground' }, { x: 8.0, z: -6.6, level: 'ground' }, { x: -7.5, z: 5.4, level: 'ground' },
  { x: 0.6, z: 5.0, level: 'upstairs' }, { x: 2.0, z: 2.2, level: 'upstairs' }, { x: -6.4, z: 2.4, level: 'upstairs' },
  { x: -6.3, z: -1.8, level: 'upstairs' }, { x: 6.4, z: 0.6, level: 'upstairs' }, { x: 6.6, z: -4.8, level: 'upstairs' },
  { x: 0.0, z: -3.9, level: 'upstairs' }, { x: 7.8, z: 5.8, level: 'upstairs' }, { x: -7.2, z: 7.4, level: 'upstairs' },
  { x: -1.8, z: -2.2, level: 'basement' }, { x: 1.3, z: -3.3, level: 'basement' }, { x: -5.4, z: -0.6, level: 'basement' },
  { x: 6.3, z: -1.5, level: 'basement' }, { x: -5.4, z: 5.1, level: 'basement' }, { x: 5.7, z: 5.4, level: 'basement' },
  { x: -8.1, z: -3.9, level: 'basement' }, { x: 7.5, z: -5.1, level: 'basement' },
];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

export class Game {
  constructor() {
    this.ui = new UI();
    this.audio = new AudioEngine();
    this.state = 'boot';
    this.modeId = 'easy'; this.mode = MODES.easy;
    this.settings = { ...DEFAULT_SETTINGS };
    this.keys = new Set();
    this.elapsed = 0; this.last = 0; this.fps = 60; this.frameCount = 0;
    this.pointerLocked = false; this.ignoreUnlock = false;
    this.enemyReady = false; this.ready = false;
    // Chosen enemy character (main menu). Assets for the alternate character load lazily.
    this.selectedChar = DEFAULT_CHARACTER; this.charAssets = {}; this.charLoads = {}; this._enemyAssets = null;
    // Mobile / low-RAM detection runs before settings load so a phone's first visit starts in Potato.
    this.device = detectDevice();
    this.touchUI = this.device.touch ? new TouchControls(this) : null;   // built on first use
    this.potatoAuto = false;        // true when Potato was chosen automatically (first visit on phone)
    this._q = null;                 // active quality preset (set by _applySettings)
    this._passOn = false;           // true when the desktop enemy true-tone pass is active (high/low)
    this.viewScale = 1;             // potato dynamic-resolution multiplier (minPixelRatio…1)
    this._resCooldown = 0; this._resFrames = 0; this._resTime = 0;
    this.rng = Math.random;
    this.debug = { godMode: false, aiPaused: false };
    this.catchInfo = null; this.interact = null; this.playerStun = 0; this.hurtFlash = 0;
    this._bindUI(); this._loadSettings(); this._bindInput();
  }

  // ====================================================================== boot
  async init() {
    try {
      this.timings = {}; let _tm = performance.now();
      const mark = (k) => { const n = performance.now(); this.timings[k] = Math.round(n - _tm); _tm = n; };
      this.ui.setLoading(0.05, 'Waking the house…'); await nextFrame();
      const stage = document.getElementById('stage');
      const renderer = new THREE.WebGLRenderer({ antialias: qualityDef(this.settings.quality).antialias, powerPreference: 'high-performance' });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.95;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      stage.appendChild(renderer.domElement);
      renderer.domElement.setAttribute('tabindex', '0');
      this.renderer = renderer; this.canvas = renderer.domElement;
      this._bindCanvas();
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x05070b);
      this.scene.fog = new THREE.FogExp2(0x080b12, 0.028);
      this.camera = new THREE.PerspectiveCamera(72, 1, 0.06, 95);
      this.camera.rotation.order = 'YXZ';
      this.scene.add(this.camera);
      this._onResize(); window.addEventListener('resize', () => this._onResize());
    window.addEventListener('orientationchange', () => this._onResize());
    if (window.visualViewport) window.visualViewport.addEventListener('resize', () => this._onResize());
      this.ui.setLoading(0.18, 'Raising walls and hanging wallpaper…'); await nextFrame();
      // Phones/low-RAM devices paint the procedural textures at half resolution (cheaper upload
      // and far less texture memory). Desktop presets keep the original full-size canvases.
      tuneForDevice(this.settings.quality, this.device);
      setTextureScale(qualityDef(this.settings.quality).texScale);
      this.house = new House(this.scene, 'high');
      this.house.build();
      mark('house');
      this._buildStaticOccluders();
      this._buildCreakDecals();
      this._buildEnemyPass();
      this.ui.setLoading(0.5, 'Waking what walks the halls…'); await nextFrame();
      const assets = await loadEnemyAssets((msg) => this.ui.setLoading(0.62, msg));
      this.assets = assets;
      this.charAssets = { [DEFAULT_CHARACTER]: assets };
      mark('assets');
      this.player = new Player(this.camera, this.scene);
      this.player.onStep = (info) => this._onPlayerStep(info);
      this._buildViewModel();
      this.enemy = new Enemy(this, assets);
      this._enemyAssets = assets;
      this.enemy.group.visible = false;
      this.ui.setLoading(0.8, 'Learning every hallway…'); await nextFrame();
      this.nav = new NavGraph(this.house.staticColliders, 1.72);
      mark('nav');
      this.ui.setLoading(0.94, 'Dimming the lights…'); await nextFrame();
      this._setupTouch();     // layout flags + touch UI must exist before settings pick a preset
      this._applySettings(true);
      mark('settings');
      this.ready = true;
      this.last = performance.now();
      this._loadCharacterPref();
      this._enterMenu(true);
      requestAnimationFrame((t) => this._loop(t));
      this.ui.setLoading(1, 'Ready');
      // A previously chosen second character starts loading in the background right away.
      if (this.selectedChar !== DEFAULT_CHARACTER) this.selectCharacter(this.selectedChar, { silent: true });
    } catch (err) {
      console.error(err);
      this.ui.showFatal((err && err.stack) || String(err));
    }
  }

  _onResize() {
    const w = window.innerWidth, h = window.innerHeight;
    if (this._q && this._q.id === 'potato') this.renderer.setPixelRatio(pixelRatioFor('potato', window.devicePixelRatio || 1, this.viewScale));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h); this.camera.updateProjectionMatrix();
    // Desktop presets keep the full-resolution MSAA target for the enemy pass; in Potato the
    // pass is off, so its target stays a 4x4 stub and never allocates a screen-sized buffer.
    if (this.passRT && this._passOn) { const pr = this.renderer.getPixelRatio(); this.passRT.setSize(Math.max(2, Math.round(w * pr)), Math.max(2, Math.round(h * pr))); }
  }

  // ====================================================================== enemy character choice
  // The first character's assets are loaded during boot (the original fast path). The second
  // character is loaded lazily the first time it is picked, then cached for the rest of the session.
  _loadCharacterPref() {
    let id = DEFAULT_CHARACTER;
    try { const raw = Number(localStorage.getItem(CHAR_KEY)); if (CHARACTERS[raw]) id = raw; } catch (e) { /* ignore */ }
    this.selectedChar = id;
  }
  _saveCharacterPref() { try { localStorage.setItem(CHAR_KEY, String(this.selectedChar)); } catch (e) { /* ignore */ } }
  _applyCharacter(assets) {
    if (!assets || !this.enemy) return;
    if (this._enemyAssets !== assets) { this.enemy.setCharacter(assets); this._enemyAssets = assets; }
  }
  _ensureCharacter(n) {
    if (this.charAssets[n]) return Promise.resolve(this.charAssets[n]);
    if (this.charLoads[n]) return this.charLoads[n];
    const p = loadEnemyAssets((msg) => {
      if (this.selectedChar === n && this.state === 'menu') this.ui.setCharacter(n, { loading: true, status: msg });
    }, n).then((assets) => { this.charAssets[n] = assets; return assets; })
      .catch((err) => { delete this.charLoads[n]; throw err; });
    this.charLoads[n] = p;
    return p;
  }
  async selectCharacter(id, opts = {}) {
    const def = characterDef(Number(id));
    const n = def.id;
    if (!CHARACTERS[n] || !this.ready) return false;
    if (this.state !== 'menu') return false; // the hunter can only be switched from the main menu
    if (!(opts.silent && this.selectedChar === n)) { this.selectedChar = n; this._saveCharacterPref(); }
    const cached = this.charAssets[n];
    if (cached) {
      this._applyCharacter(cached);
      this.ui.setCharacter(n, { loading: false });
      return true;
    }
    this.ui.setCharacter(n, { loading: true, status: n === 2 ? 'Loading the Man…' : 'Loading the Boy…' });
    try {
      const assets = await this._ensureCharacter(n);
      if (this.selectedChar !== n) return true; // a newer choice took over while this one loaded
      this._applyCharacter(assets);
      this.ui.setCharacter(n, { loading: false });
      return true;
    } catch (err) {
      console.error('Character ' + n + ' failed to load', err);
      if (this.selectedChar !== n) return false;
      this.lastCharError = String((err && err.message) || err);
      this.selectedChar = DEFAULT_CHARACTER; this._saveCharacterPref();
      const fallback = this.charAssets[DEFAULT_CHARACTER];
      if (fallback) this._applyCharacter(fallback);
      this.ui.setCharacter(DEFAULT_CHARACTER, { loading: false, error: true, status: 'Could not load him — keeping the Boy. Click the Man to retry.' });
      if (!opts.silent) this.ui.toast('The second hunter failed to load. Keeping the Boy.', 'bad', 3600);
      return false;
    }
  }

  // ====================================================================== settings
  _loadSettings() {
    let savedQuality = null, raw = null;
    try {
      raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const s = JSON.parse(raw);
        if (s && s.quality !== undefined) savedQuality = s.quality;
        for (const k of Object.keys(DEFAULT_SETTINGS)) if (s[k] !== undefined) this.settings[k] = s[k];
      }
    } catch (e) { /* ignore */ }
    const rec = this.device.recommendedQuality;
    if (Object.prototype.hasOwnProperty.call(QUALITY, savedQuality)) {
      // An explicit choice made in this browser is always respected (desktop and mobile).
      this.settings.quality = savedQuality;
    } else if (rec === 'potato') {
      // First visit on a phone / low-RAM device: start in Potato.
      this.settings.quality = 'potato'; this.potatoAuto = true;
    } else {
      // Desktop keeps the original default (High). A corrupt value falls back to High.
      this.settings.quality = 'high';
    }
    if (raw) { try { const s = JSON.parse(raw); if (Object.prototype.hasOwnProperty.call(QUALITY, s.quality)) this.potatoAuto = false; } catch (e) { /* ignore */ } }
    this.settings.sens = clamp(+this.settings.sens || 2.2, 0.8, 5);
    this.ui.applySettingsToControls(this.settings);
  }
  _saveSettings() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.settings)); } catch (e) { /* ignore */ } }

  // Apply the active graphics preset. high/low are the original desktop render paths; potato is
  // the mobile preset (tiny buffer, no shadows/MSAA/depth pass, nearest 3 lights, cheap tone map).
  _applySettings(recompile = false) {
    const s = this.settings;
    const prev = this._q;
    const q = qualityDef(s.quality);
    this._q = q;
    const potato = q.id === 'potato';
    this.audio.setVolumes({ master: s.master, sfx: s.sfx, music: s.music });
    if (this.player) this.player.sensitivity = s.sens / 1000;
    // Resolution: high min(dpr,1.5) · low min(dpr,0.75) · potato dynamic (viewScale 0.34…1 × dprMax)
    if (potato) {
      if (!prev || prev.id !== 'potato') this.viewScale = q.startScale;
      this.renderer.setPixelRatio(pixelRatioFor('potato', window.devicePixelRatio || 1, this.viewScale));
    } else {
      this.viewScale = 1;
      const dpr = window.devicePixelRatio || 1;
      this.renderer.setPixelRatio(pixelRatioFor(q.id, dpr));
    }
    this._onResize();
    // Tone mapping: ACES for desktop presets, cheap linear mapping for potato (no post pass).
    const wantTM = potato ? THREE.LinearToneMapping : THREE.ACESFilmicToneMapping;
    if (this.renderer.toneMapping !== wantTM) this.renderer.toneMapping = wantTM;
    this.renderer.toneMappingExposure = this._exposureFor(!!this.daylight);
    // Shadows: only High (foyer + landing bulbs). Low/Potato disable the shadow map entirely.
    const high = q.id === 'high';
    const wasShadows = this.renderer.shadowMap.enabled;
    this.renderer.shadowMap.enabled = high && q.shadows;
    if (this.house) {
      for (const b of this.house.bulbs) {
        if (!b.light) continue;
        const want = high && (b.def.room === 'foyer' || b.def.room === 'landing');
        if (b.light.castShadow !== want) { b.light.castShadow = want; if (want && !b.light.shadow.mapSize.x) b.light.shadow.mapSize.set(512, 512); }
      }
      // Potato: only the closest few fixtures carry a real light; every other bulb is emissive only.
      this.house.setLightMode(q.lightMode, { maxLights: q.maxPointLights, boost: q.lightBoost });
    }
    // Enemy true-tone pass (depth mask + neutral rig) is a desktop feature. Potato draws him
    // directly in the main scene with the torch / room lights (no render targets at all).
    this._passOn = !potato && q.depthPass;
    if (this.passScene && this.enemyBlob) {
      const host = this._passOn ? this.passScene : this.scene;
      if (this.enemyBlob.parent !== host) host.add(this.enemyBlob);
      if (this.jsLight && this.jsLight.parent !== host) host.add(this.jsLight);
    }
    this.ui.setPotatoChip(potato && this.state === 'playing');
    this.ui.setGuideMinimized(s.guide === 'min');
    if (typeof document !== 'undefined') {
      document.body.classList.toggle('potato', potato);
      document.body.classList.toggle('q-low', q.id === 'low');
    }
    this._refreshTouch();
    // Toggling shadows or the enemy pass changes shader defines: recompile materials once.
    const passChanged = (prev ? prev.depthPass : undefined) !== q.depthPass && !!prev;
    if (recompile && (wasShadows !== this.renderer.shadowMap.enabled || passChanged)) {
      this.scene.traverse((o) => { if (o.material) { const mats = Array.isArray(o.material) ? o.material : [o.material]; for (const m of mats) m.needsUpdate = true; } });
      if (this.passScene) this.passScene.traverse((o) => { if (o.material) { const mats = Array.isArray(o.material) ? o.material : [o.material]; for (const m of mats) m.needsUpdate = true; } });
    }
  }

  // Potato dynamic resolution: nudge viewScale toward a steady ~30 fps on real phones. Skips
  // itself when frames are driven manually (headless tests) or on desktop-class machines.
  _stepDynamicResolution(rawDt) {
    const q = this._q; if (!q || !q.dynamicRes || !this.ready) return;
    if (rawDt <= 0 || rawDt > 4) return;           // tab was hidden or a debug jump
    this._resCooldown -= rawDt;
    this._resFrames++; this._resTime += rawDt;
    if (this._resFrames < 22 || this._resCooldown > 0) return;
    const fps = this._resFrames / this._resTime;
    this._resFrames = 0; this._resTime = 0;
    let next = this.viewScale;
    if (fps < q.minFps) next = Math.max(q.minPixelRatio / q.dprMax, this.viewScale - 0.1);
    else if (fps < q.targetFps - 2) next = Math.max(q.minPixelRatio / q.dprMax, this.viewScale - 0.04);
    else if (fps > q.maxFps) next = Math.min(1, this.viewScale + 0.05);
    next = clamp(Math.round(next * 100) / 100, q.minPixelRatio / q.dprMax, 1);
    this._resCooldown = 1.6;
    if (Math.abs(next - this.viewScale) > 0.001) { this.viewScale = next; this._onResize(); }
  }

  // ====================================================================== touch controls glue
  _setupTouch() {
    this.ui.setTouch(this.device);
    if (!this.touchUI && this.device.touch) this.touchUI = new TouchControls(this);
    if (this.touchUI && !this.touchUI.el) this.touchUI.build();
    this._refreshTouch();
  }
  _isTouchActive() {
    // Touch controls exist only on touch-first devices (phone/tablet). A desktop — even one
    // running the Potato preset — keeps mouse + keyboard + pointer lock.
    return !!this.touchUI;
  }
  _refreshTouch() {
    const show = this._isTouchActive();
    if (show && !this.touchUI.el) this.touchUI.build();
    if (typeof document !== 'undefined') document.body.classList.toggle('touch-on', show);
    this._syncTouchHud();
  }
  _syncTouchHud() {
    this.ui.setPotatoChip(!!(this._q && this._q.id === 'potato') && this.state === 'playing');
    if (!this.touchUI) return;
    const on = this._isTouchActive() && this.state === 'playing' && !this.ui.modal && !this.ui.overlay && !this.finalDance;
    this.touchUI.setVisible(on);
    this.ui.setGuideToggle(on);
    if (!on) return;
    const p = this.player, e = this.enemy;
    const uses = this.deviceUsesLeft;
    this.touchUI.setToggles({ crouch: p.crouched, torch: p.torchOn, boxEmpty: uses !== Infinity && uses <= 0, boxActive: e.state === 'DANCE' });
  }
  onTouchAction(act) {
    if (this.state !== 'playing' || this.ui.modal || this.ui.overlay) return;
    if (act === 'pause') { this.pause(); return; }
    this.audio.init();
    switch (act) {
      case 'use': this._interact(); break;
      case 'crouch': this.toggleCrouch(); break;
      case 'torch': this.toggleTorch(); break;
      case 'box': this.useDevice(); break;
      case 'bag': this.openNotebook(); break;
      default: break;
    }
    this._syncTouchHud();
  }

  // ====================================================================== input
  _bindInput() {
    const dom = () => this.canvas;
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Tab' || e.code === 'Space' || e.code === 'F1' || (e.code.startsWith('Arrow'))) { if (this.state === 'playing') e.preventDefault(); }
      if (this.ui.modal) { if (this.ui.modalKey(e)) { e.preventDefault(); return; } }
      if (e.repeat) return;
      switch (e.code) {
        case 'Escape':
          if (this.state === 'playing') { if (this.ui.overlay === 'settings') { this.ui.closeSettings(); this._lockPointer(); } else if (!this.ui.modal) this.pause(); }
          else if (this.state === 'paused') { if (this.ui.overlay === 'pause') this.resume(); else if (this.ui.overlay === 'settings') this.ui.closeSettings(); }
          break;
        case 'Tab': case 'KeyN': if (this.state === 'playing' && !this.ui.modal) { e.preventDefault(); this.openNotebook(); } break;
        case 'KeyE': if (this.state === 'playing' && !this.ui.modal) this._interact(); break;
        case 'KeyG': if (this.state === 'playing' && !this.ui.modal) this.dropItem(); break;
        case 'KeyF': if (this.state === 'playing' && !this.ui.modal) this.toggleTorch(); break;
        case 'KeyQ': if (this.state === 'playing' && !this.ui.modal) this.useDevice(); break;
        case 'KeyC': if (this.state === 'playing' && !this.ui.modal) this.toggleCrouch(); break;
        default: break;
      }
      if (this.state === 'playing' && !this.ui.modal) this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => { this.keys.delete(e.code); });
    window.addEventListener('blur', () => { this.keys.clear(); });
    window.addEventListener('mousemove', (e) => {
      if (this.state !== 'playing' || !this.pointerLocked || this.ui.modal) return;
      const p = this.player; if (!p) return;
      p.look(e.movementX || 0, e.movementY || 0);
    });
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
      if (this.pointerLocked) { this.ui.setHint(null); this.ignoreUnlock = false; }
      else if (this.state === 'playing' && !this.ui.modal && !this.ignoreUnlock && !this._isTouchActive()) this.pause();
    });
    document.addEventListener('pointerlockerror', () => { this.ui.setHint('Click the house to look around with your mouse'); });
  }

  _bindCanvas() {
    this.canvas.addEventListener('click', () => {
      if (this.state !== 'playing' || this.ui.modal || this.ui.overlay === 'settings') return;
      if (this._isTouchActive()) return;   // the on-screen controls handle input on touch devices
      if (!this.pointerLocked) this._lockPointer();
    });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  _lockPointer() {
    if (!this.canvas || this.state !== 'playing') return;
    if (this.ui.modal || this.ui.overlay) return;
    if (this._isTouchActive()) return;   // touch-first device: there is no mouse pointer to lock
    // Automated / headless test browsers (navigator.webdriver === true) never grab the pointer.
    if (typeof navigator !== 'undefined' && navigator.webdriver) return;
    try { const r = this.canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* ignore */ }
  }
  _unlockPointer() {
    this.ignoreUnlock = true;
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* ignore */ }
    setTimeout(() => { this.ignoreUnlock = false; }, 60);
  }

  toggleCrouch() {
    const p = this.player;
    if (!p || p.hiding) return;
    // Crouch is hold-or-toggle friendly: C toggles. Standing up is blocked under low obstacles rarely; keep simple.
    p.crouched = !p.crouched;
    this.hasCrouched = true;
    this.audio.play('ui', { vol: 0.4 });
  }
  toggleTorch() {
    const p = this.player; if (!p || p.hiding) return;
    if (this.isDayMode()) { this.ui.toast('Daylight fills every room. You do not need the torch here.', 'info', 2400); return; }
    p.torchOn = !p.torchOn; this.audio.play('torch'); this.torchToggled = true;
    this.ui.setStatus({ torch: p.torchOn });
    if (p.torchOn) this.ui.toast('Torch on. It makes you easier to spot.', 'info', 2200);
    else this.ui.toast('Torch off. Darker, but harder to see.', 'info', 2200);
  }

  // ====================================================================== UI glue
  _bindUI() {
    const ui = this.ui;
    ui.on('uiSound', () => { this.audio.init(); this.audio.play('ui'); });
    ui.on('startMode', (m) => this.startGame(m));
    ui.on('selectChar', (id) => this.selectCharacter(id));
    ui.on('openSettings', (from) => { this.audio.init(); this.ui.openSettings(from); this._syncTouchHud(); });
    ui.on('closeSettings', () => { this.ui.closeSettings(); this._syncTouchHud(); if (this.state === 'playing') this._lockPointer(); });
    ui.on('settingsDefaults', () => {
      // Defaults = the original desktop settings (High), except on phones/low-RAM devices where
      // the default is Potato so "Defaults" does not push them back into an unplayable preset.
      const rec = this.device.recommendedQuality;
      this.settings = { ...DEFAULT_SETTINGS, quality: rec };
      this.potatoAuto = rec === 'potato';
      this.ui.applySettingsToControls(this.settings);
      this._applySettings(true);
    });
    ui.on('setting', (key, val) => {
      if (key === 'quality') this.potatoAuto = false;   // explicit choice from now on
      if (key === 'guide') val = val === 'min' ? 'min' : 'full';
      this.settings[key] = val; this._applySettings(true);
    });
    ui.on('toggleGuide', () => {
      // HUD Guide chip (touch): flip between the full guide boxes and the minimized one-line objective.
      this.settings.guide = this.settings.guide === 'min' ? 'full' : 'min';
      this._applySettings(true);
      this.ui.applySettingsToControls(this.settings);
      this._saveSettings();
    });
    ui.on('saveSettings', () => this._saveSettings());
    ui.on('chipSettings', () => {
      if (this.state === 'playing') this.pause();
      this.audio.init();
      this.ui.openSettings(this.state === 'paused' ? 'pause' : 'menu');
      this._syncTouchHud();
    });
    ui.on('dropFromBag', () => {
      if (this.state !== 'playing') return;
      this.ui.closeModalDom(); this.ui.modal = null;
      this._syncTouchHud();
      this._lockPointer();
      this.dropItem();
    });
    ui.on('openHowto', () => { this.audio.init(); this.ui.openOverlay('howto'); this._syncTouchHud(); });
    ui.on('closeOverlay', () => { this.ui.openOverlay(null); this._syncTouchHud(); if (this.state === 'playing') this._lockPointer(); });
    ui.on('resume', () => this.resume());
    ui.on('restart', () => { this.audio.init(); this.startGame(this.modeId); });
    ui.on('quit', () => { this.audio.init(); this._enterMenu(false); });
    ui.on('retry', () => { this.audio.init(); this.startGame(this.modeId); });
    ui.on('toMenu', () => { this.audio.init(); this._enterMenu(false); });
    ui.on('closeModal', () => this.closeModal());
    ui.on('keypadBeep', () => this.audio.play('keypadBeep'));
    ui.on('keypadFull', () => this._keypadAutoSubmit());
    ui.on('keypadSubmit', (v) => this._keypadSubmit(v));
  }

  // ====================================================================== menu / pause
  _enterMenu(first = false) {
    this.state = 'menu';
    this._setDaylight(false); this.mode = MODES.easy; this.modeId = 'easy';
    this.keys.clear();
    if (document.pointerLockElement) this._unlockPointer();
    this.ui.showHUD(false); this.ui.openOverlay(null); this.ui.closeModalDom(); this.ui.modal = null;
    this.ui.showJumpscare(false); this.ui.setHiding(false); this.ui.setAlert(''); this.ui.setPrompt(null); this.ui.setHint(null); this.ui.clearToasts();
    this.ui.showScreen('menu');
    this._syncTouchHud();
    if (this.enemy) { this.enemy.group.visible = false; this.enemy.catchLock = false; this.enemy.playingDance = false; }
    if (this.player) { this.player.hiding = null; this.player.frozen = false; this.player.torchOn = false; this.player.torch.visible = false; }
    if (this.viewModel) this.viewModel.visible = false;
    if (this.jsLight) this.jsLight.visible = false;
    this.camera.fov = 58; this.camera.updateProjectionMatrix();
    this.audio.setEnemyState({ pos: { x: 0, y: -20, z: 0 }, state: 'MENU', speed: 0, dist: 99, threat: 0 });
    this._menuT = 0; this.menuCamInit = false;
    if (this.enemy && this.enemy.kicking) this.enemy.stopKick();
    this.catchInfo = null; this._restoreEnemyTransform();
    this.ui.setCharacter(this.selectedChar, { loading: !this.charAssets[this.selectedChar] });
    this.ui.fade(false, 350);
    void first;
  }

  _updateMenuCamera(dt) {
    const t = this._menuT;
    const cam = this.camera;
    cam.position.set(2.35 + Math.sin(t * 0.11) * 0.28, 1.55 + Math.sin(t * 0.19) * 0.025, 4.9 + Math.cos(t * 0.08) * 0.2);
    cam.rotation.set(0, 0, 0);
    cam.lookAt(-0.9 + Math.sin(t * 0.07) * 0.32, 1.42 + Math.sin(t * 0.13) * 0.04, 8.3);
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused'; this.keys.clear();
    this.ui.setPrompt(null); this.ui.setHint(null);
    this.ui.openOverlay('pause');
    this._syncTouchHud();
    if (document.pointerLockElement) this._unlockPointer();
    this.audio.play('ui');
  }
  resume() {
    if (this.state !== 'paused') return;
    this.state = 'playing'; this.last = performance.now();
    this.ui.openOverlay(null);
    this._syncTouchHud();
    this.audio.play('ui');
    this._lockPointer();
  }

  // ====================================================================== host app hooks (Android WebView)
  // Hardware / gesture Back: close whatever is open, else pause. Returns false when there is
  // nothing left to close, so the host app can leave the game. Desktop browsers never call this.
  androidBack() {
    if (!this.ready) return false;
    const ui = this.ui;
    if (ui.modal) { this.closeModal(); return true; }
    if (ui.overlay === 'settings') { this.ui.closeSettings(); this._syncTouchHud(); return true; }
    if (ui.overlay === 'howto') { this.ui.closeOverlay(); this._syncTouchHud(); return true; }
    if (ui.overlay === 'pause') { this.resume(); return true; }
    if (this.state === 'playing') { this.pause(); return true; }
    if (this.state === 'paused') { this.resume(); return true; }
    return false;
  }
  // App moved to the background / came back: pause audio and don't let the clock jump on return.
  appBackground() { this.suspendAudio(); }
  appForeground() { this.last = performance.now(); this.audio.resume(); }
  suspendAudio() { try { if (this.audio && this.audio.ctx && this.audio.ctx.suspend) this.audio.ctx.suspend(); } catch (e) { /* ignore */ } }
  installHostHooks() {
    window.__hollowBack = () => this.androidBack();
    window.__hollowAppPause = () => this.appBackground();
    window.__hollowAppResume = () => this.appForeground();
  }

  // ====================================================================== game start / reset
  isDayMode() { return !!(this.mode && this.mode.daylight); }

  _modeBadge() {
    if (this.modeId === 'tutorial') return 'TUTORIAL · HE NEVER CATCHES';
    const n = this.caughtCount + 1;
    if (this.mode && this.mode.daylight) return 'DAYLIGHT · DAY ' + n + ' / ' + this.mode.days;
    return 'EASY · NIGHT ' + n + ' / ' + this.mode.days;
  }

  // Day/night look of the house itself. Night values below are the original horror lighting.
  // Daylight raises a grey-blue sky, neutralises the moonlight and drops the orange bulbs to embers,
  // so every room is readable with no torch at all. The enemy's neutral pass adapts on its own.
  _setDaylight(on) {
    on = !!on; this.daylight = on;
    const H = this.house, s = this.scene; if (!H) return;
    const glass = H._mats && H._mats.glass;
    // Opposite-side sky fill that only exists in Daylight: it lights the faces the sun leaves in shade.
    if (!this.dayFill) {
      const f = new THREE.DirectionalLight(0xdde8f4, 0); f.position.set(-7, 8, -5); f.target.position.set(0, 1, 0);
      s.add(f); s.add(f.target); this.dayFill = f;
    }
    if (on) {
      s.background.setHex(0xa3b7ca); s.fog.color.setHex(0xa3b7ca); s.fog.density = 0.0105;
      H.hemi.color.setHex(0xf3f6fb); H.hemi.groundColor.setHex(0xa99b88); H.hemi.intensity = 4.3;
      H.moon.color.setHex(0xfff3de); H.moon.intensity = 2.9; H.moon.position.set(7, 17, 10);
      this.dayFill.intensity = 1.7;
      H.lightScale = 0.08;
      if (glass) { glass.color.setHex(0xcfe2f5); glass.emissive.setHex(0xb6d2ec); glass.emissiveIntensity = 1.3; glass.opacity = 0.6; }
    } else {
      s.background.setHex(0x05070b); s.fog.color.setHex(0x080b12); s.fog.density = 0.028;
      H.hemi.color.setHex(0x394a63); H.hemi.groundColor.setHex(0x1a130d); H.hemi.intensity = 0.34;
      H.moon.color.setHex(0x7f97c4); H.moon.intensity = 0.42; H.moon.position.set(13, 19, -13);
      this.dayFill.intensity = 0;
      H.lightScale = 1;
      if (glass) { glass.color.setHex(0x18283a); glass.emissive.setHex(0x16263c); glass.emissiveIntensity = 0.5; glass.opacity = 0.42; }
    }
    if (this.renderer) this.renderer.toneMappingExposure = this._exposureFor(on);
    if (document.body) document.body.classList.toggle('daylight', on);
  }
  _exposureFor(day) {
    const potato = this._q && this._q.id === 'potato';
    return 0.95 * this.settings.bright * (day ? 1.16 : 1) * (potato ? 1.25 : 1);
  }

  async startGame(modeId) {
    if (!this.ready) return;
    const token = (this._startToken = (this._startToken || 0) + 1);
    let assets = this.charAssets[this.selectedChar];
    if (!assets) {
      const want = this.selectedChar;
      this.ui.setCharacter(want, { loading: true, status: want === 2 ? 'Loading the Man…' : 'Loading the Boy…' });
      try { assets = await this._ensureCharacter(want); } catch (e) { console.error(e); assets = null; }
      if (token !== this._startToken) return; // a newer start click superseded this one
      if (this.selectedChar !== want) {
        assets = this.charAssets[this.selectedChar];
        if (!assets) return; // the newly chosen hunter is still loading; wait for its click
      } else if (!assets) {
        // The alternate character failed to load: fall back to the original so a game can always start.
        this.selectedChar = DEFAULT_CHARACTER; this._saveCharacterPref();
        assets = this.charAssets[DEFAULT_CHARACTER];
        if (!assets) return;
        this.ui.setCharacter(DEFAULT_CHARACTER, { loading: false, status: 'Could not load that hunter — keeping the Boy.' });
        this.ui.toast('The second character failed to load. Keeping the Boy.', 'bad', 3600);
      }
    }
    this.ui.setCharacter(this.selectedChar, { loading: false });
    this._applyCharacter(assets);
    this.audio.init(); this.audio.resume();
    this.modeId = MODES[modeId] ? modeId : 'easy';
    this.mode = MODES[this.modeId];
    this.caughtCount = 0;
    this._setDaylight(!!this.mode.daylight);
    this.keys.clear();
    this.ui.openOverlay(null); this.ui.closeModalDom(); this.ui.modal = null;
    this.ui.showJumpscare(false); this.ui.setAlert(''); this.ui.setHiding(false); this.ui.clearToasts(); this.ui.setPrompt(null);
    this.catchInfo = null; this.viewDance = 0; this.finalDance = false;
    // ---- puzzle state
    this.seed = (Math.floor(Math.random() * 0x7fffffff) ^ (Date.now() & 0xffff)) >>> 0;
    this.layout = generateLayout(this.seed);
    this.code = this.layout.code;
    this.containers = {};
    for (const c of CONTAINERS) this.containers[c.id] = { searched: false, contents: (this.layout.containers[c.id] || []).slice(), open: false };
    this.resetPuzzleState();
    // ---- run state
    this.elapsed = 0; this.playTime = 0; this.daysLost = 0; this.nightsSurvived = 0;
    this.caughtCount = 0; this.containersOpened = 0; this.creakCooldown = 0;
    this.deviceUsesLeft = this.mode.deviceUses; this.deviceCooldown = 0; this.deviceHintShown = false;
    this.tutIndex = 0; this.tutDone = false; this.tutMoved = 0; this.tutRunTime = 0; this.hasCrouched = false; this.torchToggled = false;
    this.recentSearch = 0; this.enemyNoiseSeen = 0; this.lastMoodKey = ''; this.lastDeviceKey = ''; this.lastObjKey = '';
    this.winPending = false; this.modalTarget = null;
    this._resetWorld();
    // ---- player + enemy
    const sp = SPAWN.player;
    this.player.reset({ x: sp.x, y: sp.y, z: sp.z, yaw: sp.yaw });
    this.player.frozen = false;
    if (this.mode.daylight) { this.player.torchOn = false; this.player.torch.visible = false; this.player.torch.intensity = 0; if (this.vmTorch) this.vmTorch.visible = false; }
    this.ui.setHiding(false);
    if (this.viewModel) this.viewModel.visible = true;
    this.enemy.reset({ ...SPAWN.enemy }, this.mode);
    this.enemy.group.visible = true;
    this.enemy.catchLock = false;
    this._setEnemyModeDef();
    // ---- UI
    this.ui.showScreen(''); this.ui.showHUD(true);
    this.ui.setHand(null, null);
    this._badgeText = this._modeBadge(); this.ui.setBadge(this._badgeText);
    this.ui.setHint(this.pointerLocked ? null : 'Click the house to look around with your mouse');
    this.ui.fade(false, 450);
    this._updateUI(true);
    this.state = 'playing'; this.last = performance.now();
    this._syncTouchHud();
    this._lockPointer();
    if (this.modeId === 'tutorial') this.ui.toast('Tutorial: follow the steps on the left. He will follow you, but he cannot catch you.', 'info', 5200);
    else if (this.mode.daylight) this.ui.toast('Daylight. Every room is readable without a torch. He is still hunting. Press Tab for your notebook.', 'info', 5200);
    else this.ui.toast('Night 1. Find a way out before he finds you. Press Tab for your notebook.', 'info', 4600);
  }

  _setEnemyModeDef() {
    // Tutorial uses the same enemy speeds but never catches; follow logic lives in Enemy.update.
    this.enemy.modeDef = this.mode;
  }

  resetPuzzleState() {
    this.hand = null;              // item id in hand
    this.groundItems = [];         // { id, kind:'item'|'clue'|'lore', ref, x,y,z, mesh, taken }
    this.found = { clue_first: false, clue_second: false, clue_mirror: false };
    this.clues = []; this.notes = []; this.readLore = new Set();
    this.padlockOn = true; this.keypadUnlocked = false; this.planksLeft = 3; this.alarmOn = true; this.masterUnlocked = false;
    this.doorUnlocked = false; this.escapeReady = false;
    this.searchedCache = new Set();
  }

  _resetWorld() {
    const H = this.house;
    // Doors back to initial state
    for (const [id, door] of Object.entries(H.doors)) {
      const d = door.def;
      const initial = d.kind === 'arch' ? true : (id === 'living_foyer' || id === 'foyer_pantry' || id === 'landing_back' || id === 'back_bath' || id === 'bhall_drying' || id === 'drying_root');
      door.locked = d.kind === 'arch' ? false : (id === 'main' || id === 'yard_door');
      door.open = initial; door.target = initial ? H._openAngle(d) : 0; door.angle = door.target;
      if (door.hinge) door.hinge.rotation.y = door.baseRot + door.angle;
    }
    H._rebuildActiveColliders();
    H.setPadlock(true); H.setPlanks(3); H.setAlarmOn(true); H.keypadUnlocked = false;
    H.setKeypadDisplay('----', '#ff5a4a');
    if (H.keypadLed) H.keypadLed.material.color.setHex(0xff3b2f);
    // Containers & hiding spots
    for (const c of Object.values(H.containers)) {
      c.open = false; c.amount = 0;
      if (c.animType === 'slide') { if (c.basePos) c.animated.position.copy(c.basePos); }
      else if (c.animType === 'lid') c.animated.rotation.x = 0;
      else if (c.animType === 'swing') c.animated.rotation.y = 0;
    }
    for (const s of Object.values(H.hiding)) { s.active = false; if (s.doors) for (const dd of s.doors) dd.rotation.y = 0; }
    // Traps reset
    for (const [id, t] of Object.entries(H.trapMeshes || {})) {
      t.sprung = false; t.teeth.position.y = 0; t.teeth.scale.set(1, 1, 1); t.base.rotation.y = 0;
    }
    // Ground items from a previous run
    if (this._groundGroup) { this.scene.remove(this._groundGroup); this._groundGroup.traverse((o) => { if (o.isMesh) { o.geometry?.dispose?.(); } }); }
    this._groundGroup = new THREE.Group(); this._groundGroup.name = 'GroundItems'; this.scene.add(this._groundGroup);
    // Enemy light / overlay
    this.ui.setAlert(''); this.ui.setHiding(false); this.ui.showJumpscare(false);
    if (this.jsLight) this.jsLight.intensity = 0;
  }

  // ====================================================================== scene helpers
  _buildStaticOccluders() {
    const occ = [];
    for (const w of WALLS) {
      const [ax, az] = w.a, [bx, bz] = w.b;
      const alongX = Math.abs(bx - ax) > Math.abs(bz - az);
      const lo = alongX ? Math.min(ax, bx) : Math.min(az, bz);
      const hi = alongX ? Math.max(ax, bx) : Math.max(az, bz);
      const fixed = alongX ? az : ax;
      const t = (w.t || 0.16) + 0.02;
      const y0 = levelY(w.level), h = w.h;
      const openings = wallOpenings(w).sort((p, q) => p.a - q.a);
      const push = (s, e, yb, yt) => {
        if (e - s < 0.03 || yt - yb < 0.03) return;
        if (alongX) occ.push({ x1: s, x2: e, z1: fixed - t / 2, z2: fixed + t / 2, y1: y0 + yb, y2: y0 + yt });
        else occ.push({ x1: fixed - t / 2, x2: fixed + t / 2, z1: s, z2: e, y1: y0 + yb, y2: y0 + yt });
      };
      let cur = lo;
      for (const o of openings) {
        const a = Math.max(lo, o.a), b = Math.min(hi, o.b);
        if (a > cur) push(cur, a, 0, h);
        if (o.bottom > 0.25) push(a, b, 0, o.bottom);
        if (o.top < h - 0.25) push(a, b, o.top, h);
        cur = Math.max(cur, b);
      }
      if (cur < hi) push(cur, hi, 0, h);
    }
    this._occluders = occ;
  }

  getOccluders() {
    const out = this._occluders.slice();
    for (const door of Object.values(this.house.doors)) {
      const d = door.def;
      if (d.kind === 'arch' || d.id === 'main' || d.id === 'yard_door') continue;
      if (!door.open) out.push(door.collider);
    }
    return out;
  }

  _buildCreakDecals() {
    const mat = new THREE.MeshStandardMaterial({ color: 0x1a120c, roughness: 1, transparent: true, opacity: 0.55 });
    for (const b of CREAK_BOARDS) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.012, 0.16), mat);
      m.position.set(b.x, levelY(b.level) + 0.012, b.z); m.receiveShadow = true; this.house.root.add(m);
    }
  }

  // ====================================================================== neutral enemy lighting pass
  // The house is lit by warm bulbs and a cold moon. The enemy has his own render pass with neutral,
  // moderate lights so his authored FBX material and texture read true (dark skin, burgundy clothes,
  // natural matte) instead of picking up the orange bulb cast and the hot highlight of the torch.
  // Nothing on the model, its materials, maps or colours is modified: only the lights around him and
  // the order in which the frame is drawn.
  _buildEnemyPass() {
    const rt = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: true, stencilBuffer: false, samples: 4 });
    rt.texture.name = 'EnemyTrueTonePass'; rt.texture.generateMipmaps = false;
    this.passRT = rt;
    const ps = new THREE.Scene(); ps.name = 'EnemyTrueTonePassScene'; this.passScene = ps;
    // Neutral rig, synced to the camera every frame. It mirrors the neutral studio light the model was
    // previewed in (soft cool sky fill + a warm-white key offset up and to the right of the viewer).
    // Deliberately NOT coaxial: a light at the eye makes the authored Phong specular flare straight
    // back at the viewer and the whole figure looks lacquered.
    // The rig is deliberately diffuse-dominant: hemisphere light (sky above, floor bounce below) shades the
    // model without producing ANY specular, so the authored Phong material reads as matte fabric and true
    // colour. Only a whisper of directional light is added for form; the stronger that light, the more the
    // material's specular c0 pushes it back toward lacquered pink.
    const rig = new THREE.Group(); rig.name = 'EnemyNeutralRig'; ps.add(rig); this.enemyRig = rig;
    const hemi = new THREE.HemisphereLight(0xf3f6fb, 0x574c44, 2.3); rig.add(hemi);
    const key = new THREE.DirectionalLight(0xfff4e6, 0.2); key.position.set(0.85, 1.5, 0.95); key.target.position.set(0, -0.15, -2.4); rig.add(key); rig.add(key.target);
    const fill = new THREE.DirectionalLight(0xdfe8f6, 0.1); fill.position.set(-1.4, 0.3, 0.8); fill.target.position.set(0, -0.1, -2.4); rig.add(fill); rig.add(fill.target);
    const rim = new THREE.DirectionalLight(0xcfdcf2, 0.12); rim.position.set(-0.5, 1.4, -2.4); rim.target.position.set(0, 0, 1); rig.add(rim); rig.add(rim.target);
    this.enemyLights = { hemi, key, fill, rim, base: {
      torch: { hemi: 2.05, key: 0.2, fill: 0.0, rim: 0.0 },
      dark: { hemi: 1.55, key: 0.15, fill: 0.0, rim: 0.0 },
      day: { hemi: 2.35, key: 0.15, fill: 0.0, rim: 0.0 },
    } };
    // Jumpscare flash lives in this pass too, so the face is lit neutrally rather than orange.
    const js = new THREE.PointLight(0xfff3e2, 0, 3.6, 1.3); ps.add(js); this.jsLight = js;
    // Soft contact shadow under him: the house's warm shadow maps (pass 1) cannot include him.
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const cx = cv.getContext('2d'); const g = cx.createRadialGradient(64, 64, 6, 64, 64, 62);
    g.addColorStop(0, 'rgba(0,0,0,0.74)'); g.addColorStop(0.55, 'rgba(0,0,0,0.4)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    cx.fillStyle = g; cx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.82, fog: false }));
    blob.rotation.x = -Math.PI / 2; blob.renderOrder = -1; blob.visible = false; ps.add(blob); this.enemyBlob = blob;
    // Depth-only material used to mask him behind walls and furniture.
    this._passDepthMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true });
  }

  // Per-frame look of the neutral pass: how strong the white spot is, contact shadow, day/night.
  _syncEnemyPassLook() {
    const e = this.enemy, p = this.player, L = this.enemyLights; if (!L) return;
    const day = this.isDayMode();
    const gp = e.group.position, blob = this.enemyBlob;
    if (blob) {
      blob.visible = this._passOn ? true : (!!e.group.visible && !!e.group.parent);
      blob.position.set(gp.x, gp.y + 0.022, gp.z);
      const s = (e.state === 'DANCE' ? 0.82 : 0.95) * (e.modelScale || 1);
      blob.scale.set(s, s * 0.86, 1);
      blob.material.opacity = day ? 0.5 : 0.8;
    }
    const look = (p && p.torchOn) ? L.base.torch : (day ? L.base.day : L.base.dark);
    L.hemi.intensity = look.hemi; L.key.intensity = look.key; L.fill.intensity = look.fill; L.rim.intensity = look.rim;
    if (e.state === 'DANCE') { L.key.intensity *= 0.82; L.hemi.intensity *= 0.9; }
  }

  // Draw the frame: pass 1 = the house as lit by its bulbs/moon/torch; pass 2 = only him, masked by
  // the house depth and lit by the neutral rig, added on top.
  _renderFrame() {
    const r = this.renderer, e = this.enemy, cam = this.camera, ps = this.passScene, rt = this.passRT;
    r.setRenderTarget(null); r.autoClear = true;
    if (!this._passOn) {
      // Potato: a single plain forward render of the main scene (the enemy is parented there, so
      // no render targets, depth mask, MSAA buffer or blend pass are needed). The contact blob
      // and the jumpscare flash live in the main scene too.
      const vis = !!(e && e.group.visible && e.group.parent);
      if (vis) this._syncEnemyPassLook();
      else if (this.enemyBlob) this.enemyBlob.visible = false;
      if (this.jsLight) this.jsLight.visible = this.state === 'caught' && this.jsLight.intensity > 0;
      r.render(this.scene, cam);
      return;
    }
    r.render(this.scene, cam);
    if (!ps || !rt || !e || !e.group.visible || !e.group.parent) return;
    const db = r.getDrawingBufferSize(this._dbSize || (this._dbSize = new THREE.Vector2()));
    if (rt.width !== db.x || rt.height !== db.y) rt.setSize(Math.max(2, db.x), Math.max(2, db.y));
    const scene = this.scene, group = e.group, home = group.parent;
    const shadowAuto = r.shadowMap.autoUpdate, shadowDirty = r.shadowMap.needsUpdate;
    // The rig follows the viewer, like a held light.
    this.enemyRig.position.copy(cam.position); this.enemyRig.quaternion.copy(cam.quaternion);
    this.enemyRig.updateMatrixWorld(true);
    // 2a: depth of the house only (he is hidden in this pass)
    r.setRenderTarget(rt); r.autoClear = true; r.shadowMap.autoUpdate = false;
    scene.overrideMaterial = this._passDepthMat; group.visible = false;
    r.render(scene, cam);
    scene.overrideMaterial = null; group.visible = true;
    // 2b: him, lit by the neutral rig, blended over the warm-lit frame
    this._syncEnemyPassLook();
    ps.add(group);
    r.setRenderTarget(null); r.autoClear = false;
    r.render(ps, cam);
    r.autoClear = true;
    home.add(group);
    r.shadowMap.autoUpdate = shadowAuto; if (shadowDirty) r.shadowMap.needsUpdate = true;
  }

  _buildViewModel() {
    const vm = new THREE.Group(); vm.name = 'ViewModel'; this.camera.add(vm); this.viewModel = vm;
    const torch = new THREE.Group(); vm.add(torch); this.vmTorch = torch;
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: 0.42, metalness: 0.75 });
    const gripMat = new THREE.MeshStandardMaterial({ color: 0x15120f, roughness: 0.92 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.22, 12), gripMat); body.rotation.x = Math.PI / 2; torch.add(body);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.032, 0.075, 14), bodyMat); head.rotation.x = Math.PI / 2; head.position.z = -0.14; torch.add(head);
    const glow = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.006, 6, 18), new THREE.MeshBasicMaterial({ color: 0xffe6bd })); glow.position.z = -0.178; torch.add(glow);
    torch.position.set(0.24, -0.215, -0.38); torch.rotation.set(0.08, 0.12, -0.06);
    const mb = new THREE.Group(); vm.add(mb); this.vmDevice = mb;
    const woodM = new THREE.MeshStandardMaterial({ color: 0x5a3b22, roughness: 0.5, metalness: 0.1, emissive: 0x2a1608, emissiveIntensity: 0.6 });
    const brassM = new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.3, metalness: 0.85 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.095, 0.11), woodM); mb.add(box);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.156, 0.018, 0.116), brassM); lid.position.y = 0.055; mb.add(lid);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.1, 0.114), brassM); band.position.x = -0.05; mb.add(band);
    const crank = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.085, 6), brassM); crank.rotation.z = Math.PI / 2; crank.position.set(0.105, 0, 0); mb.add(crank);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 6), brassM); knob.position.set(0.15, 0.024, 0); mb.add(knob);
    mb.position.set(0.21, -0.245, -0.36); mb.rotation.set(0.12, -0.32, 0.05);
    mb.visible = false; this.vmCrank = crank; this.vmKnob = knob;
    vm.visible = false;
  }

  _updateViewModel(dt) {
    const vm = this.viewModel, p = this.player; if (!vm || !p) return;
    vm.visible = !p.hiding && this.state === 'playing';
    if (!vm.visible) return;
    const bob = Math.sin(p.bobPhase * 2) * p.bobAmt * 0.35;
    const bobX = Math.cos(p.bobPhase) * p.bobAmt * 0.25;
    if (this.vmTorch) {
      this.vmTorch.visible = p.torchOn;
      this.vmTorch.position.set(0.24 + bobX, -0.215 - bob + (p.crouched ? 0.02 : 0), -0.38);
      this.vmTorch.rotation.z = -0.06 + bobX * 0.6;
    }
    const dancing = this.enemy && (this.enemy.state === 'DANCE' || this.enemy.grace > 0) && this.enemy.blindByDevice;
    if (this.vmDevice) {
      this.vmDevice.visible = !!dancing;
      if (dancing) {
        this.vmDevice.position.set(0.21 + bobX, -0.245 - bob + 0.025 * Math.sin(this.elapsed * 2.4), -0.36);
        this.vmDevice.rotation.y = -0.32 + 0.18 * Math.sin(this.elapsed * 1.7);
        const spin = this.elapsed * 5.2;
        if (this.vmKnob) { this.vmKnob.position.y = 0.024 * Math.cos(spin); this.vmKnob.position.z = 0.024 * Math.sin(spin); }
        if (this.vmCrank) this.vmCrank.rotation.x = spin;
      }
    }
  }

  // ====================================================================== main loop
  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));
    if (!this.ready) return;
    const rawDt = (now - this.last) / 1000; this.last = now;
    const dt = clamp(Number.isFinite(rawDt) ? rawDt : 0.016, 0.001, 0.05);
    if (rawDt > 0) this.fps += (1 / rawDt - this.fps) * 0.05;
    this._stepDynamicResolution(rawDt);
    this.frameCount++;
    if (this.state === 'menu' || this.state === 'boot') {
      this._menuT = (this._menuT || 0) + dt;
      this._updateMenuCamera(dt);
      this.house.update(dt, this._menuT, this.camera.position);
    } else if (this.state === 'playing') {
      this._step(dt);
    } else if (this.state === 'caught') {
      this._stepCaught(dt);
    }
    if (this.touchUI) this._syncTouchHud();   // keep touch pad / potato chip in step with state + overlays
    this._renderFrame();
  }

  // ====================================================================== per-frame gameplay
  _step(dt) {
    const p = this.player, e = this.enemy, H = this.house;
    this.elapsed += dt; this.playTime += dt;
    if (this.deviceCooldown > 0) this.deviceCooldown -= dt;
    if (this.playerStun > 0) this.playerStun -= dt;
    if (this.creakCooldown > 0) this.creakCooldown -= dt;
    if (this.hurtFlash > 0) this.hurtFlash -= dt;
    this.noiseLevel = Math.max(0, (this.noiseLevel || 0) - dt * 0.85);
    const modal = !!this.ui.modal || !!this.ui.overlay;
    if (modal) this.keys.clear();
    // Touch controls feed the same look / movement code the mouse and WASD use.
    let analog = null;
    if (this.touchUI && !modal) {
      const ld = this.touchUI.consumeLook();
      if (ld.x || ld.y) p.look(ld.x, ld.y, 2.4);
      const mv = this.touchUI.move();
      if (mv.x || mv.y) analog = mv;
    }
    p.frozen = this.playerStun > 0 || this.finalDance || modal;
    p.update(dt, p.frozen ? EMPTY_KEYS : this.keys, H.activeColliders, (p.frozen || !analog) ? null : analog);
    // player input-driven tutorial checks
    if (!p.hiding) {
      if (p.moveSpeed > 0.5) this.tutMoved += p.moveSpeed * dt;
      const running = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || !!(analog && analog.run);
      if (running && p.moveSpeed > 3.0) this.tutRunTime += dt;
    }
    this._updateViewModel(dt);
    if (p.torch && p.torchOn) p.torch.intensity = p.torchBase * (0.93 + 0.07 * Math.sin(this.elapsed * 41) * Math.sin(this.elapsed * 17.3));
    // enemy
    if (!this.debug.aiPaused) e.update(dt);
    else { e.group.position.copy(e.pos); e.mixer.update(dt * 0.5); }
    // interaction
    if (this.state === 'playing') this._scanInteract();
    this._updatePrompt();
    this._updatePickups();
    // house animation (potato uses the player position to pick its nearest 3 lights)
    H.update(dt, this.elapsed, p.pos);
    // audio listener + enemy state
    const eye = p.camera.position;
    const fwd = p.forwardVector(new THREE.Vector3());
    this.audio.setListener({ x: eye.x, y: eye.y, z: eye.z }, fwd);
    const threat = this._computeThreat();
    this._lastThreat = threat;
    const st = (e.state === 'SEARCH' && e.searchTimer > 0) ? 'CHASE' : e.state;
    this.audio.setEnemyState({ pos: { x: e.pos.x, y: e.pos.y, z: e.pos.z }, state: st, speed: e.speed, dist: e.distToPlayer, threat });
    this.audio.update(dt);
    // win check: stepping out onto the porch
    if (this.doorUnlocked && p.pos.z > 6.52 && Math.abs(p.pos.x) < 1.35) { this._win(); return; }
    this._updateUI();
    this._ambientTick(dt);
  }

  _computeThreat() {
    const p = this.player, e = this.enemy;
    if (e.isBlind() || this.mode.neverCatch) return 0;
    const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) + Math.abs(e.pos.y - p.pos.y) * 0.6;
    let t = clamp(1 - (d - 1.5) / 11, 0, 1) * 0.45;
    if (e.state === 'CHASE') t = Math.max(t, 0.95);
    else if (e.state === 'INVESTIGATE' || e.state === 'SEARCH') t = Math.max(t, 0.6);
    else if (e.hasLOS) t = Math.max(t, 0.75);
    return clamp(t, 0, 1);
  }

  _ambientTick(dt) {
    this._creakTimer = (this._creakTimer ?? 5) - dt;
    if (this._creakTimer <= 0) {
      this._creakTimer = 7 + Math.random() * 9;
      const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * 7;
      const x = this.player.pos.x + Math.cos(a) * r, z = this.player.pos.z + Math.sin(a) * r;
      const f = floorAt(x, z, this.player.pos.y);
      this.audio.play('houseCreak', { pos: { x, y: (f ? f.y : this.player.pos.y) + 1.2, z }, vol: 0.8 });
    }
  }

  // ====================================================================== noise
  _noise(x, y, z, radius, label = '') {
    if (!this.enemy || !(radius > 0)) return;
    this.enemy.hearNoise({ x, y, z, radius, label, time: this.elapsed });
  }

  _onPlayerStep(info) {
    const p = this.player;
    const { surface, mode, x, y, z } = info;
    const surfMul = surface === 'dirt' ? 0.75 : surface === 'tile' ? 1.08 : 1.0;
    this.audio.play('step', { surface, vol: mode === 'run' ? 1.0 : mode === 'crouch' ? 0.32 : 0.66 });
    let radius = (mode === 'crouch' ? 1.7 : mode === 'run' ? 8.6 : 4.6) * surfMul;
    this.noiseLevel = Math.max(this.noiseLevel || 0, mode === 'crouch' ? 0.12 : mode === 'run' ? 0.95 : 0.42);
    // creaky floorboards
    const lvl = floorLevel(y);
    if (this.creakCooldown <= 0) {
      for (let i = 0; i < CREAK_BOARDS.length; i++) {
        const b = CREAK_BOARDS[i];
        if (b.level !== lvl) continue;
        const dx = x - b.x, dz = z - b.z;
        if (dx * dx + dz * dz < 0.42 * 0.42) {
          this.creakCooldown = 1.3;
          this.audio.play('floorCreak', { pos: { x: b.x, y: y + 0.1, z: b.z }, vol: 1.0 });
          const cr = mode === 'crouch' ? 3.0 : mode === 'run' ? 10.0 : 7.2;
          radius = Math.max(radius, cr);
          this.noiseLevel = Math.max(this.noiseLevel, 0.8);
          this._noise(x, y, z, cr, 'creak');
          if (!this._creakToastT || this.elapsed - this._creakToastT > 7) { this._creakToastT = this.elapsed; this.ui.toast('A floorboard groans under your weight.', 'warn', 2400); }
          break;
        }
      }
    }
    // bear traps (crouching steps over them safely)
    if (mode !== 'crouch' && this.playerStun <= 0) {
      for (const t of TRAPS) {
        if (t.level !== lvl) continue;
        const tm = this.house.trapMeshes[t.id];
        if (!tm || tm.sprung) continue;
        const dx = x - t.x, dz = z - t.z;
        if (dx * dx + dz * dz < 0.4 * 0.4) {
          tm.sprung = true; tm.teeth.scale.set(0.86, 1.8, 0.86); tm.teeth.position.y = 0.02;
          this.playerStun = 1.1;
          this.audio.play('trap', { pos: { x: t.x, y: y + 0.1, z: t.z } });
          this._noise(t.x, y, t.z, 12.5, 'trap');
          this.noiseLevel = 1.2;
          this.ui.toast('A trap snaps shut on your ankle! The whole house heard it.', 'bad', 3600);
          this.hurtFlash = 1.0;
          break;
        }
      }
    }
    this._noise(x, y, z, radius, 'step');
  }

  // ====================================================================== interaction scanning
  _scanInteract() {
    const p = this.player, H = this.house;
    if (p.hiding) {
      const spot = HIDING_SPOTS.find((h) => h.id === p.hiding);
      this.interact = { type: 'unhide', text: spot && spot.type === 'bed' ? 'Crawl out from under the bed' : `Leave the ${spot ? spot.label.toLowerCase() : 'hiding place'}` };
      return;
    }
    const eye = p.camera.position;
    const fwd = p.forwardVector(this._fwd || (this._fwd = new THREE.Vector3()));
    let best = null, bestScore = 1e9;
    const consider = (dx, dy, dz, maxDist, dotMin, bonus, obj) => {
      const dist = Math.hypot(dx, dy, dz);
      if (dist > maxDist) return;
      const dot = (dx * fwd.x + dy * fwd.y + dz * fwd.z) / Math.max(0.001, dist);
      if (dot < dotMin) return;
      const score = dist - bonus + (1 - dot) * 1.3;
      if (score < bestScore) { bestScore = score; best = obj; }
    };
    // 1. items / notes lying in the world
    for (const g of this.groundItems) {
      if (g.taken) continue;
      const dx = g.x - eye.x, dy = g.y + 0.04 - eye.y, dz = g.z - eye.z;
      let text;
      if (g.kind === 'item') text = this.hand ? `Hands full — ${ITEMS[g.ref].name}` : `Take ${ITEMS[g.ref].name}`;
      else if (g.kind === 'clue') text = 'Read the code fragment';
      else text = `Read "${g.title}"`;
      consider(dx, dy, dz, 2.15, 0.18, 0.62, { type: 'pickup', g, text });
    }
    // 2. hiding spots
    for (const s of HIDING_SPOTS) {
      const y0 = levelY(s.level);
      const px = s.enter[0], py = y0 + 1.1, pz = s.enter[1];
      consider(px - eye.x, py - eye.y, pz - eye.z, 2.0, 0.22, 0.12, { type: 'hide', id: s.id, text: s.type === 'bed' ? 'Hide under the bed' : `Hide in the ${s.label.toLowerCase()}` });
    }
    // 3. containers
    for (const [cid, hc] of Object.entries(H.containers)) {
      const c = this.containers[cid];
      const pp = hc.promptPos;
      const text = c && c.searched ? (c.open ? `Close the ${hc.def.name.toLowerCase()}` : `Look in the ${hc.def.name.toLowerCase()}`) : `Search the ${hc.def.name.toLowerCase()}`;
      consider(pp.x - eye.x, pp.y - eye.y, pp.z - eye.z, 2.45, 0.3, 0.16, { type: 'container', id: cid, text });
    }
    // 4. doors
    for (const [id, door] of Object.entries(H.doors)) {
      const d = door.def;
      if (d.kind === 'arch') continue;
      const y0 = levelY(d.level);
      if (d.kind === 'main') {
        const px = 0, py = y0 + 1.25, pz = d.z - 0.16;
        const doorObj = { type: 'main', text: this._mainDoorPrompt() };
        consider(px - eye.x, py - eye.y, pz - eye.z, 2.75, 0.3, 0.1, doorObj);
        // Once the keypad has accepted the code it is inert, so the alarm box beside it is easy to reach.
        if (H.keypadPos && !this.keypadUnlocked) {
          const kp = H.keypadPos;
          const ktext = this.padlockOn ? 'Keypad - remove the padlock first' : 'Use the keypad';
          consider(kp.x - eye.x, kp.y - eye.y, kp.z - eye.z, 1.85, 0.25, 0.34, { type: 'keypad', text: ktext });
        }
        if (H.alarmPos) {
          const ap = H.alarmPos;
          const atext = !this.alarmOn ? 'Alarm box — disabled' : (this.planksLeft > 0 ? 'Alarm box — wired to the boards' : this.hand === 'pliers' ? 'Cut the alarm wire' : 'Alarm box — needs cutting pliers');
          consider(ap.x - eye.x, ap.y - eye.y, ap.z - eye.z, 1.9, 0.25, 0.34, { type: 'alarm', text: atext });
        }
        continue;
      }
      if (d.id === 'yard_door') {
        let text;
        if (door.locked) text = this.hand === 'rusty_key' ? 'Unlock the garden door with the Rusty Key' : 'Garden door — locked (rusty key?)';
        else text = door.open ? 'Close the garden door' : 'Open the garden door';
        consider(d.x - eye.x, y0 + 1.15 - eye.y, d.z + 0.14 - eye.z, 2.35, 0.3, 0.14, { type: 'yarddoor', text });
        continue;
      }
      const text = door.open ? `Close the ${d.name.toLowerCase()}` : `Open the ${d.name.toLowerCase()}`;
      consider(d.x - eye.x, y0 + 1.1 - eye.y, d.z - eye.z, 2.3, 0.34, 0.1, { type: 'door', id, text });
    }
    this.interact = best;
  }

  _mainDoorPrompt() {
    const door = this.house.doors.main;
    if (this.padlockOn) return this.hand === 'padlock_key' ? 'Unlock the padlock with the Padlock Key' : 'Padlock — you need the padlock key';
    if (!this.keypadUnlocked) return 'Keypad bolt locked — use the keypad beside the door';
    if (this.planksLeft > 0) return this.hand === 'hammer' ? `Pry off a plank (${this.planksLeft} left)` : 'Boarded shut — you need a hammer';
    if (this.alarmOn) return this.hand === 'pliers' ? 'Cut the alarm wire' : 'Alarm is armed — you need cutting pliers';
    if (!this.masterUnlocked) return this.hand === 'master_key' ? 'Unlock the deadbolt with the Master Key' : 'Deadbolt locked — you need the master key';
    return door.open ? 'Walk out onto the porch' : 'Open the front door';
  }

  _updatePrompt() {
    const hud = document.getElementById('hud');
    if (this.interact && this.state === 'playing' && !this.ui.modal) {
      this.ui.setPrompt(this.interact.text);
      if (hud) hud.classList.add('has-prompt');
    } else {
      this.ui.setPrompt(null);
      if (hud) hud.classList.remove('has-prompt');
    }
  }

  _interact() {
    const it = this.interact;
    if (!it) return;
    switch (it.type) {
      case 'unhide': this._exitHide(); break;
      case 'hide': this._enterHide(it.id); break;
      case 'container': this._searchContainer(it.id); break;
      case 'pickup': this._takePickup(it.g); break;
      case 'main': this._interactMain(); break;
      case 'keypad': this._useKeypadHotspot(); break;
      case 'alarm': this._interactAlarm(); break;
      case 'yarddoor': this._interactYardDoor(); break;
      case 'door': this._toggleDoor(it.id); break;
      default: break;
    }
  }

  // ====================================================================== containers & pickups
  _pickupOffset(i, dir) {
    const perp = { x: -dir.z, z: dir.x };
    const s = [0, 0.17, -0.17, 0.34, -0.34][i % 5];
    const back = Math.abs(s) > 0.2 ? -0.08 : 0;
    return { x: perp.x * s + dir.x * back, z: perp.z * s + dir.z * back };
  }

  _searchContainer(cid) {
    const c = this.containers[cid], hc = this.house.containers[cid];
    if (!c || !hc) return;
    const def = hc.def;
    const pos = { x: hc.openPoint.x, y: hc.openPoint.y, z: hc.openPoint.z };
    this.audio.play('drawer', { pos, vol: 1 });
    this._noise(pos.x, pos.y, pos.z, 3.4, 'search');
    this.noiseLevel = Math.max(this.noiseLevel || 0, 0.35);
    if (c.searched) {
      c.open = !c.open; this.house.setContainerOpen(cid, c.open);
      return;
    }
    c.searched = true; c.open = true; this.house.setContainerOpen(cid, true);
    this.containersOpened++; this.hasSearched = true;
    const list = c.contents || [];
    if (!list.length) {
      this.ui.toast(`${def.name}: nothing but dust and cobwebs.`, 'info', 2100);
      return;
    }
    list.forEach((entry, i) => {
      const off = this._pickupOffset(i, hc.dir);
      this._spawnPickup(entry, hc.openPoint.x + off.x, Math.max(levelY(def.level) + 0.3, hc.openPoint.y - 0.02), hc.openPoint.z + off.z);
    });
    this.ui.toast(`${def.name} — ${list.length > 1 ? 'several things inside' : 'something inside'}.`, 'info', 2300);
  }

  _makePickupMesh(g) {
    const grp = new THREE.Group();
    grp.position.set(g.x, g.y, g.z);
    grp.rotation.y = (g.x * 7.3 + g.z * 3.1) % (Math.PI * 2);
    let mesh;
    if (g.kind === 'item') {
      const ref = g.ref;
      if (ref === 'padlock_key' || ref === 'master_key' || ref === 'rusty_key') {
        const mat = new THREE.MeshStandardMaterial({ color: ref === 'rusty_key' ? 0x8a5a34 : ref === 'master_key' ? 0x8f8f96 : 0xc9a24a, roughness: 0.35, metalness: 0.85, emissive: 0x2a1c08, emissiveIntensity: 0.8 });
        mesh = new THREE.Group();
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.009, 8, 16), mat); ring.position.x = -0.05; mesh.add(ring);
        const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.016, 0.014), mat); shaft.position.x = 0.03; mesh.add(shaft);
        const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.038, 0.014), mat); t1.position.set(0.075, -0.018, 0); mesh.add(t1);
        const t2 = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.028, 0.014), mat); t2.position.set(0.05, -0.013, 0); mesh.add(t2);
        if (ref === 'padlock_key') { const tag = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.045, 0.008), new THREE.MeshStandardMaterial({ color: 0x9a1f18, roughness: 0.8 })); tag.position.set(-0.1, -0.03, 0); tag.rotation.z = 0.4; mesh.add(tag); }
      } else if (ref === 'hammer') {
        const wood = new THREE.MeshStandardMaterial({ color: 0x7a5630, roughness: 0.8 });
        const steel = new THREE.MeshStandardMaterial({ color: 0x6d7178, roughness: 0.4, metalness: 0.8, emissive: 0x15161a, emissiveIntensity: 0.6 });
        mesh = new THREE.Group();
        const h = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.26, 0.03), wood); mesh.add(h);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.055, 0.05), steel); head.position.y = 0.115; mesh.add(head);
        mesh.rotation.z = 0.9;
      } else {
        const steel = new THREE.MeshStandardMaterial({ color: 0x7d828a, roughness: 0.4, metalness: 0.8, emissive: 0x15161a, emissiveIntensity: 0.6 });
        const grip = new THREE.MeshStandardMaterial({ color: 0x8e2a1e, roughness: 0.85 });
        mesh = new THREE.Group();
        for (const s of [-1, 1]) {
          const arm = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.15, 0.018), s < 0 ? steel : grip); arm.position.set(s * 0.022, -0.05, 0); arm.rotation.z = s * 0.22; mesh.add(arm);
          const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.09, 0.018), steel); jaw.position.set(s * 0.03, 0.055, 0); jaw.rotation.z = -s * 0.3; mesh.add(jaw);
        }
        mesh.rotation.z = 0.5;
      }
      grp.add(mesh);
    } else {
      const paper = new THREE.MeshStandardMaterial({ color: g.kind === 'clue' ? 0xe6d7b0 : 0xcfc5ad, roughness: 0.92, emissive: 0x3a3426, emissiveIntensity: 0.7, side: THREE.DoubleSide });
      mesh = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.008, 0.2), paper);
      mesh.rotation.y = 0.3; mesh.rotation.x = 0.06; grp.add(mesh);
      if (g.kind === 'clue') { const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.01, 10), new THREE.MeshStandardMaterial({ color: 0x9c2318, roughness: 0.5, emissive: 0x3a0a06, emissiveIntensity: 0.8 })); seal.position.set(0.02, 0.008, 0.04); grp.add(seal); }
    }
    grp.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    // soft halo so items stay findable in dim rooms
    if (!this._haloTex) {
      const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
      const cx = cv.getContext('2d'); const gr = cx.createRadialGradient(32, 32, 2, 32, 32, 30);
      gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.35, 'rgba(255,236,190,0.45)'); gr.addColorStop(1, 'rgba(255,220,160,0)');
      cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64);
      this._haloTex = new THREE.CanvasTexture(cv); this._haloTex.colorSpace = THREE.SRGBColorSpace;
    }
    if (!this._haloMats) {
      this._haloMats = {
        item: new THREE.SpriteMaterial({ map: this._haloTex, color: 0xffd28a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }),
        note: new THREE.SpriteMaterial({ map: this._haloTex, color: 0xbfd4ff, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }),
      };
    }
    const halo = new THREE.Sprite(g.kind === 'item' ? this._haloMats.item : this._haloMats.note);
    halo.position.y = 0.02; halo.scale.set(0.42, 0.42, 1); grp.add(halo);
    g.halo = halo; g.phase = (g.x * 3.7 + g.z * 1.9) % 6.28;
    g.mesh = grp;
    this._groundGroup.add(grp);
  }

  _spawnPickup(entry, x, y, z) {
    const g = { kind: entry.kind, ref: entry.item || entry.clue || entry.lore, title: '', x, y, z, taken: false, mesh: null, halo: null };
    if (g.kind === 'item') g.title = ITEMS[g.ref] ? ITEMS[g.ref].name : 'Item';
    else if (g.kind === 'clue') g.title = 'Code Fragment';
    else { const l = LORE_NOTES.find((n) => n.id === g.ref); g.title = l ? l.title : 'Note'; }
    this._makePickupMesh(g);
    this.groundItems.push(g);
    return g;
  }

  _removePickup(g) {
    g.taken = true;
    if (g.mesh && g.mesh.parent) g.mesh.parent.remove(g.mesh);
    g.mesh = null;
  }

  _updatePickups() {
    const t = this.elapsed;
    for (const g of this.groundItems) {
      if (g.taken || !g.halo) continue;
      const s = 0.4 + Math.sin(t * 2.3 + g.phase) * 0.06;
      g.halo.scale.set(s, s, 1);
    }
  }

  _clueNote(kind) {
    const c = String(this.code), rev = c.split('').reverse().join('');
    if (kind === 'code_first') return { kind: 'CODE FRAGMENT · FIRST HALF', title: 'Code Fragment (First Half)', body: `The first two digits of the front door code are:\n\n    ${c.slice(0, 2)}\n\n(The last two are written on another scrap.)`, short: `First two digits of the front door code: ${c.slice(0, 2)}` };
    if (kind === 'code_second') return { kind: 'CODE FRAGMENT · SECOND HALF', title: 'Code Fragment (Second Half)', body: `The last two digits of the front door code are:\n\n    ${c.slice(2)}\n\n(The first two are written on another scrap.)`, short: `Last two digits of the front door code: ${c.slice(2)}` };
    return { kind: 'CODE FRAGMENT · MIRROR', title: 'Note Stuck to a Mirror', body: `Written backwards so a mirror can read it:\n\n    ${rev}\n\nHold it to a mirror — or reverse it in your head.`, short: `In the mirror the code reads "${rev}" — reverse it.` };
  }

  _takePickup(g) {
    if (!g || g.taken) return;
    if (g.kind === 'item') {
      const def = ITEMS[g.ref];
      if (this.hand) {
        this.audio.play('lock', { vol: 0.35 });
        this.ui.toast(`Your hands are full. Press G to drop the ${ITEMS[this.hand].name.toLowerCase()} first.`, 'warn', 2600);
        return;
      }
      this.hand = g.ref; this.pickedUpAny = true;
      this._removePickup(g);
      this.audio.play('pickup');
      this.ui.setHand(g.ref, def);
      this.ui.toast(`${def.name} — ${def.desc}`, 'good', 4200);
      return;
    }
    if (g.kind === 'clue') {
      const note = this._clueNote(g.ref);
      this._removePickup(g);
      this.audio.play('paper');
      if (!this.clues.some((c) => c.id === g.ref)) {
        this.clues.push({ id: g.ref, title: note.title, text: note.short });
        this.found[g.ref] = true;
      }
      this._openNote(note, 'Clue added to your notebook (Tab).');
      return;
    }
    const lore = LORE_NOTES.find((n) => n.id === g.ref) || { title: 'Torn Note', text: 'The ink has run. Only one line is legible: "Do not let him hear you."' };
    this._removePickup(g);
    this.audio.play('paper');
    if (!this.readLore.has(lore.id)) { this.readLore.add(lore.id); this.notes.push({ id: lore.id, title: lore.title, text: lore.text }); }
    this._openNote({ kind: 'NOTE', title: lore.title, body: lore.text }, 'Note saved to your notebook (Tab).');
  }

  _openNote(note, hint) {
    this.ui.openNote(note);
    this._unlockPointer();
    this._syncTouchHud();
    this._noteHint = hint || '';
    if (this._noteHint) this.ui.toast(this._noteHint, 'clue', 3200);
  }

  dropItem() {
    if (this.player.hiding) return;
    if (!this.hand) { this.ui.toast('Your hand is empty.', 'info', 1600); return; }
    const id = this.hand, def = ITEMS[id], p = this.player;
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    let dx = p.pos.x + fx * 0.72, dz = p.pos.z + fz * 0.72;
    let f = floorAt(dx, dz, p.pos.y);
    if (!f || Math.abs(f.y - p.pos.y) > 0.6) { dx = p.pos.x + fx * 0.35; dz = p.pos.z + fz * 0.35; f = floorAt(dx, dz, p.pos.y) || { y: p.pos.y }; }
    this.hand = null;
    this.ui.setHand(null, null);
    this.audio.play('drop', { pos: { x: dx, y: f.y + 0.1, z: dz } });
    this._noise(dx, f.y, dz, 6.5, 'drop');
    this.noiseLevel = Math.max(this.noiseLevel || 0, 0.75);
    this._spawnPickup({ kind: 'item', item: id }, dx, f.y + 0.07, dz);
    this.ui.toast(`Dropped the ${def.name.toLowerCase()}. It clatters loudly.`, 'warn', 2600);
  }

  // ====================================================================== doors & main puzzle
  _toggleDoor(id) {
    const H = this.house, door = H.doors[id];
    if (!door) return;
    const d = door.def, open = !door.open;
    H.setDoorOpen(id, open);
    const pos = { x: d.x, y: levelY(d.level) + 1.2, z: d.z };
    this.audio.play(open ? 'doorCreak' : 'doorClose', { pos, vol: 0.9 });
    this._noise(d.x, levelY(d.level) + 1.0, d.z, open ? 3.0 : 3.6, 'door');
    this.noiseLevel = Math.max(this.noiseLevel || 0, 0.3);
  }

  _interactYardDoor() {
    const H = this.house, door = H.doors.yard_door, d = door.def;
    const pos = { x: d.x, y: 1.2, z: d.z };
    if (door.locked) {
      if (this.hand === 'rusty_key') {
        door.locked = false; this.hand = null; this.ui.setHand(null);
        this.audio.play('lock', { pos }); this._noise(d.x, 1.1, d.z, 4.0, 'yard');
        this.ui.toast('The rusty key turns. The garden door is unlocked.', 'good', 3200);
        this.yardUnlocked = true;
      } else {
        this.audio.play('lock', { pos, vol: 0.4 });
        this.ui.toast('Locked tight. A long rusty key would fit this lock.', 'warn', 2600);
      }
      return;
    }
    const open = !door.open;
    H.setDoorOpen('yard_door', open);
    this.audio.play(open ? 'doorCreak' : 'doorClose', { pos, vol: 0.9 });
    this._noise(d.x, 1.0, d.z, 3.2, 'door');
  }

  _useKeypadHotspot() {
    const H = this.house;
    if (this.padlockOn) {
      this.audio.play('keypadFail', { vol: 0.5 });
      this.ui.toast('The padlock still holds the bolt. The keypad is dead until it is removed.', 'warn', 3000);
      return;
    }
    if (this.keypadUnlocked) {
      this.audio.play('keypadOk', { vol: 0.45 });
      this.ui.toast('The keypad glows green. The bolt is already released.', 'info', 2400);
      return;
    }
    this.ui.openKeypad();
    this._unlockPointer();
    this.audio.play('keypadBeep', { vol: 0.6 });
    void H;
  }

  _openKeypad() {
    this.ui.modal = 'keypad'; this.ui.kpValue = ''; this.ui.kpBusy = false;
    const m = document.getElementById('modal-keypad'); if (m) m.classList.remove('hidden');
    const d = document.getElementById('kp-display'); if (d) d.textContent = '----';
    const s = document.getElementById('kp-sub'); if (s) { s.textContent = 'Enter the 4-digit code'; s.className = 'kp-sub'; }
    this._unlockPointer();
    this._syncTouchHud();
    this.audio.play('keypadBeep', { vol: 0.6 });
  }

  _keypadAutoSubmit() {
    setTimeout(() => {
      if (this.ui.modal === 'keypad' && !this.ui.kpBusy && this.ui.kpValue.length === 4) this._keypadSubmit(this.ui.kpValue);
    }, 240);
  }

  _keypadSubmit(v) {
    if (this.ui.modal !== 'keypad' || this.ui.kpBusy) return;
    const H = this.house;
    if (!v || v.length !== 4) {
      this.audio.play('keypadFail', { vol: 0.6 });
      this.ui.keypadFeedback(false, 'Enter 4 digits');
      return;
    }
    if (v === String(this.code)) {
      this.keypadUnlocked = true; H.keypadUnlocked = true;
      H.setKeypadDisplay('OPEN', '#7dff8a');
      this.audio.play('keypadOk');
      this.ui.keypadFeedback(true, 'Accepted — bolt released');
      setTimeout(() => {
        if (this.ui.modal === 'keypad') {
          this.closeModal();
          this.ui.toast('The keypad accepts the code. A bolt slides back inside the door.', 'good', 3400);
        }
      }, 720);
    } else {
      this.audio.play('keypadFail');
      this.ui.keypadFeedback(false, 'Incorrect code');
      this._noise(H.keypadPos.x, H.keypadPos.y, H.keypadPos.z, 4.5, 'keypad');
      this.noiseLevel = Math.max(this.noiseLevel || 0, 0.4);
    }
  }

  _interactAlarm() {
    const H = this.house, pos = H.alarmPos ? { x: H.alarmPos.x, y: H.alarmPos.y, z: H.alarmPos.z } : { x: 0, y: 1.6, z: 5.8 };
    if (!this.alarmOn) { this.ui.toast('The alarm box is dead and silent.', 'info', 2000); return; }
    if (this.planksLeft > 0) {
      this.audio.play('alarmBeep', { pos });
      this.ui.toast('A conduit runs from the alarm box into the boards. Pry the planks off the door first.', 'warn', 3200);
      return;
    }
    if (this.hand !== 'pliers') {
      this.audio.play('alarmBeep', { pos });
      this.ui.toast('The alarm box blinks red. You need cutting pliers to snip the wire.', 'warn', 2800);
      return;
    }
    this.alarmOn = false; this.hand = null; H.setAlarmOn(false); this.ui.setHand(null, null);
    this.audio.play('alarmCut', { pos });
    this._noise(pos.x, pos.y, pos.z, 5.0, 'alarm');
    this.ui.toast('You snip the alarm wire. The red light dies.', 'good', 3000);
  }

  _interactMain() {
    const H = this.house, door = H.doors.main, dpos = { x: 0, y: 1.2, z: 5.9 };
    if (this.padlockOn) {
      if (this.hand === 'padlock_key') {
        this.padlockOn = false; this.hand = null; H.setPadlock(false); this.ui.setHand(null, null);
        this.audio.play('lock', { pos: dpos }); this.audio.play('drop', { pos: dpos, vol: 0.55 });
        this._noise(dpos.x, dpos.y, dpos.z, 4.5, 'padlock');
        this.ui.toast('The padlock clicks open and drops to the floor.', 'good', 3000);
      } else {
        this.audio.play('lock', { pos: dpos, vol: 0.45 });
        this.ui.toast('A heavy padlock. You need the padlock key.', 'warn', 2600);
      }
      return;
    }
    if (!this.keypadUnlocked) {
      this.audio.play('keypadFail', { vol: 0.55 });
      this.ui.toast('The keypad holds a second bolt. Enter the code on the keypad beside the door.', 'warn', 3200);
      return;
    }
    if (this.planksLeft > 0) {
      if (this.hand === 'hammer') {
        this.planksLeft--; H.setPlanks(this.planksLeft);
        this.audio.play('hammer', { pos: dpos }); this.audio.play('drop', { pos: dpos, vol: 0.4 });
        this._noise(dpos.x, dpos.y, dpos.z, 11.5, 'hammer');
        this.noiseLevel = 1.15; this.hurtFlash = 0.3;
        if (this.planksLeft === 0) {
          this.hand = null; this.ui.setHand(null, null);
          this.ui.toast('The last plank splinters off. The hammer slips from your grip.', 'good', 3400);
        } else {
          this.ui.toast(`You pry off a plank. ${this.planksLeft} left. The hammering echoes through the house.`, 'warn', 3000);
        }
      } else {
        this.audio.play('hammer', { pos: dpos, vol: 0.3 });
        this.ui.toast('Thick planks are nailed across the door. You need a hammer.', 'warn', 2800);
      }
      return;
    }
    if (this.alarmOn) { this._interactAlarm(); return; }
    if (!this.masterUnlocked) {
      if (this.hand === 'master_key') {
        this.masterUnlocked = true; this.hand = null; H.keypadUnlocked = true; H.setKeypadDisplay('OPEN', '#7dff8a'); this.ui.setHand(null, null);
        this.audio.play('lock', { pos: dpos }); this._noise(dpos.x, dpos.y, dpos.z, 4.0, 'deadbolt');
        this.ui.toast('The deadbolt turns. The front door is free — open it and run.', 'good', 3800);
      } else {
        this.audio.play('lock', { pos: dpos, vol: 0.45 });
        this.ui.toast('A heavy deadbolt, locked from inside. You need the master key.', 'warn', 2800);
      }
      return;
    }
    if (!door.open) {
      H.setDoorOpen('main', true); this.doorUnlocked = true; this.escapeReady = true;
      this.audio.play('doorCreak', { pos: dpos, vol: 1.2 });
      this._noise(dpos.x, dpos.y, dpos.z, 6.0, 'door');
      this.ui.toast('The front door swings open. Cold night air. GO!', 'good', 3600);
    }
  }

  // ====================================================================== hiding
  _enterHide(id) {
    const spot = HIDING_SPOTS.find((h) => h.id === id);
    if (!spot) return;
    const e = this.enemy;
    const x = spot.x, z = spot.z, y = levelY(spot.level);
    this.player.enterHide(spot, y);
    this.house.setHidingActive(id, true);
    this.ui.setHiding(true, spot.type);
    this.audio.play('hide');
    this._noise(x, y + 1, z, 2.2, 'hide');
    if (e && e.hasLOS && (e.state === 'CHASE' || e.state === 'INVESTIGATE' || e.state === 'SEARCH')) e.seenHide = { id, time: this.elapsed };
    this.hasHidden = true;
    this.interact = null; this.ui.setPrompt(null);
  }

  _exitHide() {
    const id = this.player.hiding;
    if (!id) return;
    const spot = HIDING_SPOTS.find((h) => h.id === id);
    this.house.setHidingActive(id, false);
    this.ui.setHiding(false);
    if (spot) this.player.exitHide({ x: spot.enter[0], y: levelY(spot.level), z: spot.enter[1], yaw: spot.yaw });
    else this.player.exitHide({ x: this.player.pos.x, y: this.player.pos.y, z: this.player.pos.z, yaw: this.player.yaw });
    this.audio.play('hide', { vol: 0.55 });
    this.interact = null;
  }

  // ====================================================================== dance device
  useDevice() {
    if (this.player.hiding) return;
    const e = this.enemy, p = this.player;
    if (this.deviceCooldown > 0) return;
    const uses = this.deviceUsesLeft;
    if (uses !== Infinity && uses <= 0) {
      this.deviceCooldown = 0.4;
      this.audio.play('ui', { vol: 0.5 });
      this.ui.toast('The music box is silent. No uses left.', 'warn', 2400);
      return;
    }
    if (e.state === 'DANCE' || e.grace > 0) {
      this.deviceCooldown = 0.4;
      this.ui.toast('He is still under the spell of the music.', 'info', 2000);
      return;
    }
    const dx = e.pos.x - p.pos.x, dy = e.pos.y - p.pos.y, dz = e.pos.z - p.pos.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > DEVICE.range) {
      this.deviceCooldown = 0.4;
      this.audio.play('ui', { vol: 0.5 });
      this.ui.toast(`Too far away — the music box only reaches ${DEVICE.range} m. (He is ${Math.round(dist)} m away.)`, 'warn', 3000);
      return;
    }
    if (uses !== Infinity) this.deviceUsesLeft = uses - 1;
    this.deviceCooldown = DEVICE.cooldown;
    this.usedDevice = true;
    e.startDance();
    this.audio.play('danceStart');
    this._noise(p.pos.x, p.pos.y + 1, p.pos.z, 0, 'dance');
    this.ui.toast(`You wind the music box. He stops dead and begins to dance! (${DEVICE.danceTime} seconds)`, 'good', 3600);
  }

  onDanceEnd() {
    this.audio.play('danceStop');
    if (this.state === 'playing') this.ui.toast('The music stops. He is waking up — move!', 'warn', 3000);
  }

  enemyOpenDoor(id) {
    const H = this.house, door = H.doors[id];
    if (!door || door.open || door.locked) return false;
    const d = door.def;
    if (d.kind === 'main' || d.kind === 'arch') return false;
    H.setDoorOpen(id, true);
    this.audio.play('doorCreak', { pos: { x: d.x, y: levelY(d.level) + 1.2, z: d.z }, vol: 0.8 });
    return true;
  }

  // ====================================================================== caught / day cycle / game over
  onCaught(reason) {
    if (this.state !== 'playing') return;
    // While the music box is playing (and during the 2 s safety window afterwards) he is blind
    // and cannot catch the player, even if something tries to trigger a catch.
    const en = this.enemy;
    if (en && (en.state === 'DANCE' || en.danceTimer > 0 || en.grace > 0)) return;
    if (this.mode.neverCatch || this.debug.godMode) {
      // Tutorial: he can never catch you. If he somehow reaches you, he simply backs off.
      const e = this.enemy, p = this.player;
      if (reason === 'found_hiding') { this._exitHide(); }
      const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, d = Math.hypot(dx, dz) || 1;
      const r = moveCapsule(e.pos, (dx / d) * 0.9, (dz / d) * 0.9, 1.78, 0.31, this.house.activeColliders, 0.55);
      e.pos.set(r.x, r.y, r.z); e.targetSpeed = 0; e.speed = 0; e.catchLock = false;
      return;
    }
    this.catchInfo = { reason: reason || 'caught', time: 0 };
    this.state = 'caught'; this.keys.clear();
    this._syncTouchHud();
    this.ui.setPrompt(null); this.ui.setHint(null);
    this.ui.openOverlay(null);
    // Close the notebook / a note / the keypad if it was open — otherwise the modal would still be up
    // after waking and its "modal open" state freezes the player (the second way to get stuck on respawn).
    this.ui.closeModalDom(); this.ui.modal = null;
    this.audio.play('jumpscare');
    this._startJumpscare();
    this._unlockPointer();
  }

  _startJumpscare() {
    const cam = this.camera, e = this.enemy, p = this.player;
    const info = this.catchInfo;
    const kick = !!(info && e.hasKick);
    // Character 2's catch lets the scene show through the overlay (the kick is the scare);
    // character 1 keeps the original opaque red-black flash.
    this.ui.showJumpscare(true, kick);
    this.ui.setJumpscareHit(false);
    const fwd = p.forwardVector(this._jsFwd || (this._jsFwd = new THREE.Vector3()));
    // save the enemy's world transform so he can be put back afterwards
    this._jsSaved = { pos: e.group.position.clone(), yaw: e.group.rotation.y };
    const fx = fwd.x, fz = fwd.z, fl = Math.hypot(fx, fz) || 1;
    const nx = fx / fl, nz = fz / fl;
    // Character 2 (the Man) kicks: he starts a couple of metres out so the authored lunge brings the
    // boot into frame. The start distance and look height scale with his display height so the
    // taller body keeps the tuned framing and the boot still lands on the camera. If a wall is right
    // in front of the player, shorten the run-up so he never spawns inside geometry (the kick still
    // connects, just closer).
    let dist = 0.92;
    if (kick) {
      const ks = e.modelScale || 1;
      dist = KICK_SEQ.startDist * ks;
      const gy0 = p.pos.y;
      const blockedAt = (d) => {
        const x = cam.position.x + nx * d, z = cam.position.z + nz * d;
        return !!(circleHits(x, z, gy0, 1.78, 0.26, this.house.activeColliders) || !floorAt(x, z, gy0 + 0.4));
      };
      while (dist > 1.05 && blockedAt(dist)) dist -= 0.2;
    }
    const ex = cam.position.x + nx * dist, ez = cam.position.z + nz * dist;
    const gy = p.pos.y + (p.crouched ? 0.0 : 0.0);
    e.group.position.set(ex, gy, ez);
    e.group.rotation.y = Math.atan2(-nx, -nz);
    if (e.model) e.model.rotation.set(0, e.modelYawOffset, 0);
    e.group.visible = true;
    if (this.jsLight) { this.jsLight.visible = true; this.jsLight.position.set(cam.position.x + nx * 0.55, cam.position.y + 0.5, cam.position.z + nz * 0.55); this.jsLight.intensity = 1.5; }
    this._jsYaw = Math.atan2(-nx, -nz) + Math.PI;
    this.jsShake = 0;
    if (kick) {
      this._jsPos = new THREE.Vector3(ex, gy + KICK_SEQ.lookY * (e.modelScale || 1), ez);
      this._jsCamBase = cam.position.clone(); this._jsBaseFov = cam.fov;
      this._jsDirX = nx; this._jsDirZ = nz; this._kickDist = dist;
      if (info) { info.kick = true; info.impacted = false; }
      e.startKick();
    } else {
      if (info) info.kick = false;
      // make sure the walk pose is showing (not mid-dance)
      e.blend = 0; e.animMode = 'walk';
      this._jsPos = new THREE.Vector3(ex, gy + 1.62, ez);
    }
  }

  // The boot lands: red hit flash, heavy light spike, thud and camera knock.
  _applyKickImpact() {
    this.hurtFlash = 1.0;
    this.ui.setJumpscareHit(true);
    this.audio.play('kickHit');
    this.jsShake = 0;
  }

  _stepCaught(dt) {
    const info = this.catchInfo; if (!info) { this.state = 'playing'; return; }
    info.time += dt;
    const cam = this.camera, t = info.time;
    if (info.kick) return this._stepCaughtKick(dt, info);
    // lunge + shake: camera snaps toward his face and judders
    const target = this._jsPos || new THREE.Vector3();
    const shake = 0.035 * Math.max(0, 1.1 - t * 0.6);
    this.jsShake += dt * 55;
    cam.position.x += Math.sin(this.jsShake * 1.7) * shake * dt * 12;
    cam.position.y += Math.sin(this.jsShake * 2.3) * shake * dt * 12;
    cam.lookAt(target.x + Math.sin(this.jsShake) * 0.03, target.y + Math.cos(this.jsShake * 1.3) * 0.03, target.z);
    cam.rotateZ(Math.sin(t * 40) * 0.035 * Math.max(0, 1.1 - t));
    if (this.jsLight) this.jsLight.intensity = 1.5 * (0.65 + 0.35 * Math.abs(Math.sin(t * 46)));
    this.house.update(dt, this.elapsed + t, this.player.pos);
    this._updateViewModel(dt);
    if (t >= 1.18) this._afterCaught();
  }

  // Character 2 catch: he steps in and kicks. The authored clip plays at full speed until the boot
  // reaches the camera (K.impact), then holds in slow motion for the rest of the sequence.
  _stepCaughtKick(dt, info) {
    const K = KICK_SEQ, cam = this.camera, e = this.enemy, t = info.time;
    const target = this._jsPos || (this._jsPos = new THREE.Vector3());
    const base = this._jsCamBase || cam.position;
    if (e && e.kicking) e.stepKick(dt, t < K.impact ? 1 : K.holdScale);
    if (!info.impacted && t >= K.impact) { info.impacted = true; this._applyKickImpact(); }
    const since = t - K.impact;
    const hit = since < 0 ? 0 : Math.min(1, since / 0.11);              // sharp knock ramp after the boot lands
    const follow = since < 0 ? 0 : Math.exp(-since * 2.4);              // decaying judder afterwards
    const shakeAmt = since < 0 ? 0.003 + 0.007 * (t / K.impact) : 0.04 * follow + 0.002;
    this.jsShake += dt * (since < 0 ? 44 : 82);
    const sx = Math.sin(this.jsShake * 1.7) * shakeAmt, sy = Math.cos(this.jsShake * 2.3) * shakeAmt;
    cam.position.copy(base);
    cam.position.x += -this._jsDirX * 0.16 * hit + sx;
    cam.position.z += -this._jsDirZ * 0.16 * hit;
    cam.position.y += 0.05 * hit + sy;
    const jx = Math.sin(this.jsShake * 1.3) * 0.018, jy = Math.cos(this.jsShake * 1.1) * 0.018;
    cam.lookAt(target.x + jx, target.y + jy - 0.06 * hit, target.z);
    cam.rotateZ(0.1 * hit * Math.exp(-Math.max(0, since) * 1.5) + Math.sin(this.jsShake * 0.9) * shakeAmt * 0.5);
    if (this._jsBaseFov !== undefined) {
      const fov = this._jsBaseFov - 8 * Math.min(1, Math.max(0, since) / 0.12);
      if (Math.abs(cam.fov - fov) > 0.001) { cam.fov = fov; cam.updateProjectionMatrix(); }
    }
    if (this.jsLight) {
      const flick = 0.82 + 0.18 * Math.abs(Math.sin(this.jsShake * 1.4));
      const baseI = since < 0 ? 1.25 + 0.55 * (t / K.impact) : 1.5 + 2.3 * Math.exp(-since * 5.0);
      this.jsLight.intensity = baseI * flick;
    }
    this.house.update(dt, this.elapsed + t, this.player.pos);
    this._updateViewModel(dt);
    if (t >= K.total) this._afterCaught();
  }

  _restoreEnemyTransform() {
    const e = this.enemy, s = this._jsSaved;
    if (e && e.kicking) e.stopKick();
    if (e && s) { e.group.position.copy(s.pos); e.group.rotation.y = s.yaw; }
    this._jsSaved = null; this._jsPos = null; this._jsCamBase = null;
    if (this._jsBaseFov !== undefined) {
      if (this.camera) { this.camera.fov = this._jsBaseFov; this.camera.updateProjectionMatrix(); }
      this._jsBaseFov = undefined;
    }
    this.ui.setJumpscareHit(false);
    if (this.jsLight) { this.jsLight.visible = false; this.jsLight.intensity = 0; }
  }

  async _afterCaught() {
    const info = this.catchInfo; this.catchInfo = null;
    this.ui.showJumpscare(false);
    this._restoreEnemyTransform();
    this.caughtCount++; this.daysLost++;
    if (this.caughtCount >= this.mode.days) { this._gameOver(); return; }
    this.state = 'respawning';
    this._syncTouchHud();
    await this.ui.fade(true, 320);
    const p = this.player, e = this.enemy;
    // Wake up with a clean slate: no open modal/overlay, no held keys, no stun.
    this.ui.closeModalDom(); this.ui.modal = null; this.ui.openOverlay(null); this.keys.clear();
    // drop whatever was in hand where you were caught (if still on the floor)
    if (this.hand) {
      const f = floorAt(p.pos.x, p.pos.z, p.pos.y) || { y: p.pos.y };
      this._spawnPickup({ kind: 'item', item: this.hand }, p.pos.x, f.y + 0.07, p.pos.z);
      this.hand = null; this.ui.setHand(null, null);
    }
    if (p.hiding) { this.house.setHidingActive(p.hiding, false); p.hiding = null; p.hideSpot = null; this.ui.setHiding(false); }
    let sp = SPAWN.respawns[this.caughtCount % SPAWN.respawns.length];
    // Safety net: never wake up embedded in a wall or furniture — if the spot is blocked, use the foyer spawn.
    if (circleHits(sp.x, sp.z, sp.y, 1.72, PLAYER.radius, this.house.activeColliders)) sp = SPAWN.player;
    p.reset({ x: sp.x, y: sp.y, z: sp.z, yaw: sp.yaw });
    p.update(0, EMPTY_KEYS, this.house.activeColliders);
    p.torchOn = !this.mode.daylight; p.torch.visible = p.torchOn; p.torch.intensity = p.torchOn ? p.torchBase : 0;
    if (this.vmTorch) this.vmTorch.visible = p.torchOn;
    p.crouched = false; p.frozen = false; this.playerStun = 0;
    // enemy wakes somewhere far from the player
    const far = PATROL_POINTS.filter((pt) => Math.hypot(pt.x - sp.x, pt.z - sp.z) + Math.abs(pt.y - sp.y) > 9);
    const pick = far[Math.floor(Math.random() * far.length)] || SPAWN.enemy;
    e.reset({ x: pick.x, y: pick.y, z: pick.z, yaw: Math.random() * 6.28 }, this.mode);
    e.catchLock = false; e.group.visible = true;
    this._badgeText = this._modeBadge(); this.ui.setBadge(this._badgeText);
    this.ui.setStatus({ torch: this.isDayMode() ? 'day' : true });
    this.ui.setAlert('');
    this.last = performance.now();
    await this.ui.fade(false, 420);
    this.state = 'playing';
    this._syncTouchHud();
    this.ui.toast(`You wake up elsewhere. ${this.mode.daylight ? 'Day' : 'Night'} ${this.caughtCount + 1} of ${this.mode.days}. He is still here.`, 'warn', 4200);
    this._lockPointer();
  }

  _stats() {
    const t = Math.max(0, Math.floor(this.playTime || 0));
    const mm = Math.floor(t / 60), ss = t % 60;
    const uses = this.mode.deviceUses === Infinity ? '∞' : String(this.mode.deviceUses - this.deviceUsesLeft);
    return [
      { v: `${mm}:${String(ss).padStart(2, '0')}`, k: 'Time' },
      { v: String(this.caughtCount), k: 'Times caught' },
      { v: String(this.containersOpened || 0), k: 'Places searched' },
      { v: uses, k: 'Music box uses' },
    ];
  }

  _gameOver() {
    this.state = 'gameover';
    this._syncTouchHud();
    this.ui.showHUD(false); this.ui.showScreen('gameover');
    this.ui.showGameOver(this._stats());
    this.enemy.group.visible = false; this.viewModel.visible = false;
    this.audio.setEnemyState({ pos: { x: 0, y: -30, z: 0 }, state: 'MENU', speed: 0, dist: 99, threat: 0 });
    this.audio.play('lose');
    if (document.pointerLockElement) this._unlockPointer();
  }

  async _win() {
    if (this.state !== 'playing') return;
    this.state = 'win'; this.keys.clear();
    this._syncTouchHud();
    this.ui.setPrompt(null); this.ui.setHint(null); this.ui.setAlert(''); this.ui.setHiding(false);
    this.audio.play('win');
    this.audio.setEnemyState({ pos: { x: 0, y: -30, z: 0 }, state: 'MENU', speed: 0, dist: 99, threat: 0 });
    if (this.player.hiding) { this.house.setHidingActive(this.player.hiding, false); this.player.hiding = null; }
    this._unlockPointer();
    await this.ui.fade(true, 650);
    this.ui.showHUD(false); this.ui.showJumpscare(false);
    this.enemy.group.visible = false; this.viewModel.visible = false;
    const sub = this.caughtCount === 0 ? 'You walked out of the Hollow House without being caught once.' : `You walked out of the Hollow House. He caught you ${this.caughtCount} time${this.caughtCount === 1 ? '' : 's'}.`;
    this.ui.showWin(this._stats(), sub);
    // Fade back in from black so the win screen is revealed (the fade overlay sits above the screens).
    await this.ui.fade(false, 900);
  }

  // ====================================================================== notebook / modals
  openNotebook() {
    if (this.state !== 'playing' || this.ui.modal) return;
    this.openedNotebook = true;
    this.ui.openNotebook(this.clues, this.notes, this.hand ? ITEMS[this.hand] : null);
    this._unlockPointer();
    this._syncTouchHud();
    this.audio.play('paper', { vol: 0.7 });
  }

  closeModal() {
    const was = this.ui.modal;
    this.ui.closeModalDom();
    this._syncTouchHud();
    if (was === 'keypad' && this.state === 'playing') this.audio.play('ui', { vol: 0.5 });
    if (this.state === 'playing') this._lockPointer();
  }

  // ====================================================================== HUD state
  _objectiveSteps() {
    const done = {
      padlock: !this.padlockOn, keypad: this.keypadUnlocked, planks: this.planksLeft === 0,
      alarm: !this.alarmOn, master: this.masterUnlocked, escape: this.doorUnlocked,
    };
    const hints = {
      padlock: 'Find the padlock key.',
      keypad: this.clues.length >= 2 ? 'You have code fragments — press Tab to read them.' : this.clues.length === 1 ? 'Find the rest of the code fragments.' : 'Find the code fragments hidden in the house.',
      planks: 'Find a hammer.',
      alarm: 'Find cutting pliers.',
      master: 'Find the master key.',
      escape: 'Open the front door and run.',
    };
    const list = MAIN_STEPS.map((s) => ({ id: s.id, label: s.label, hint: hints[s.id], done: !!done[s.id] }));
    list.push({ id: 'escape', label: 'Escape through the front door', hint: hints.escape, done: false });
    let activeSet = false;
    for (const s of list) { if (!s.done && !activeSet) { s.active = true; activeSet = true; } }
    return list;
  }

  _tutorialDone() {
    return {
      move: this.tutMoved > 2.4,
      run: this.tutRunTime > 0.7 && this.hasCrouched,
      torch: !!this.torchToggled,
      search: !!this.hasSearched,
      pickup: !!this.pickedUpAny,
      notebook: !!this.openedNotebook,
      hide: !!this.hasHidden,
      dance: !!this.usedDevice,
      escape: !!this.doorUnlocked,
    };
  }

  _updateTutorial() {
    if (this.modeId !== 'tutorial') { this.ui.setTutorial(false); return; }
    const done = this._tutorialDone();
    while (this.tutIndex < TUTORIAL_STEPS.length && done[TUTORIAL_STEPS[this.tutIndex].id]) {
      this.tutIndex++;
      if (this.tutIndex < TUTORIAL_STEPS.length) {
        this.audio.play('pickup', { vol: 0.35 });
        this.ui.toast(`Tutorial step complete — ${TUTORIAL_STEPS[this.tutIndex].text}`, 'good', 3600);
      } else if (!this.tutDone) {
        this.tutDone = true;
        this.audio.play('keypadOk', { vol: 0.4 });
        this.ui.toast('Tutorial complete. The house is yours to explore — escape when you are ready.', 'good', 5200);
      }
    }
    if (this.tutIndex >= TUTORIAL_STEPS.length) {
      this.ui.setTutorial(true, TUTORIAL_STEPS.length - 1, TUTORIAL_STEPS.length, 'All steps done. Explore, practise hiding and the music box, or escape through the front door.');
    } else {
      this.ui.setTutorial(true, this.tutIndex, TUTORIAL_STEPS.length, TUTORIAL_STEPS[this.tutIndex].text);
    }
  }

  _updateUI(force = false) {
    const p = this.player, e = this.enemy, ui = this.ui;
    ui.setObjectives(this._objectiveSteps());
    this._updateTutorial();
    ui.setHand(this.hand, this.hand ? ITEMS[this.hand] : null);
    // music box slot
    const uses = this.deviceUsesLeft;
    const dancing = e.state === 'DANCE';
    const dazed = !dancing && e.grace > 0 && e.blindByDevice;
    let pct, cls = '';
    if (dancing) { pct = Math.max(0, e.danceTimer / DEVICE.danceTime); cls = 'active'; }
    else if (dazed) { pct = Math.max(0, e.grace / DEVICE.safetyTime); cls = 'dazed'; }
    else if (uses !== Infinity && uses <= 0) { pct = 0; cls = 'empty'; }
    else pct = 1;
    const usesText = uses === Infinity ? 'Unlimited' : uses <= 0 ? 'No uses left' : `${uses} use${uses === 1 ? '' : 's'} left`;
    ui.setDevice({ usesText, pct, cls });
    // status panel
    const noise = this.noiseLevel || 0;
    const nCls = noise < 0.2 ? 'quiet' : noise < 0.62 ? 'normal' : noise < 0.95 ? 'loud' : 'veryloud';
    const nTxt = noise < 0.2 ? 'Quiet' : noise < 0.62 ? 'Steady' : noise < 0.95 ? 'Loud' : 'Very loud';
    ui.setStatus({ torch: this.isDayMode() ? 'day' : p.torchOn, noise: nTxt });
    const nEl = document.getElementById('status-noise'); if (nEl && nEl.className !== 'v ' + nCls) nEl.className = 'v ' + nCls;
    // mood readout + alert frame
    let mood, mCls = 'calm';
    const blind = e.isBlind ? e.isBlind() : false;
    if (dancing || dazed) { mood = 'DANCING'; mCls = 'dance'; }
    else if (this.mode.neverCatch) { mood = e.distToPlayer < 6 ? 'CLOSE BY' : 'FOLLOWING'; mCls = e.distToPlayer < 6 ? 'warn' : 'calm'; }
    else if (e.state === 'CHASE') { mood = 'HUNTING YOU'; mCls = 'danger'; }
    else if (e.state === 'INVESTIGATE' || e.state === 'SEARCH' || e.state === 'LISTEN') { mood = 'SUSPICIOUS'; mCls = 'warn'; }
    else if (e.distToPlayer < 6) { mood = 'NEARBY'; mCls = 'warn'; }
    else mood = 'CALM';
    ui.setMood(mood, mCls);
    const threat = this._lastThreat ?? 0;
    ui.setAlert(!blind && e.state === 'CHASE' && !this.mode.neverCatch ? 'chase' : (!blind && threat > 0.5 && !this.mode.neverCatch ? 'near' : ''));
    // day badge (also refreshed on respawn)
    {
      const want = this._modeBadge();
      if (want !== this._badgeText) { this._badgeText = want; ui.setBadge(want); }
    }
    this._syncTouchHud();
    void force;
  }

  // ====================================================================== debug / test API
  debugAdvance(seconds, dt = 1 / 30) {
    let t = 0, guard = 0;
    while (t < seconds - 1e-6 && guard < 50000) {
      if (this.state !== 'playing' && this.state !== 'caught') break;
      const step = Math.min(dt, seconds - t);
      if (this.state === 'playing') this._step(step); else this._stepCaught(step);
      t += step; guard++;
    }
    return this.debugInfo();
  }
  debugInteract() {
    this._scanInteract();
    const it = this.interact;
    const out = it ? { type: it.type, id: it.id || null, text: it.text } : null;
    if (it) this._interact();
    return out;
  }
  debugTeleport(x, y, z, yaw) {
    const p = this.player;
    if (p.hiding) this._exitHide();
    p.pos.set(x, y, z); p.vel.set(0, 0);
    if (yaw !== undefined) p.yaw = yaw;
    p.pitch = 0; p.floor = floorLevel(y);
    p.update(0, EMPTY_KEYS, this.house.activeColliders);
    return { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw };
  }
  debugLookAt(x, y, z) {
    const p = this.player;
    const ex = p.pos.x, ey = p.pos.y + (p.crouched ? PLAYER.eyeCrouch : PLAYER.eyeStand), ez = p.pos.z;
    const dx = x - ex, dy = y - ey, dz = z - ez;
    p.yaw = Math.atan2(-dx, -dz);
    p.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    p.update(0, EMPTY_KEYS, this.house.activeColliders);
    return { yaw: p.yaw, pitch: p.pitch };
  }
  debugEnemy(x, y, z, state) {
    const e = this.enemy;
    e.pos.set(x, y, z); e.path = null; e.goal = null; e.group.position.copy(e.pos);
    if (state) { e._setState(state); e.targetSpeed = 0; e.speed = 0; }
    return { x: e.pos.x, y: e.pos.y, z: e.pos.z, state: e.state };
  }
  debugGive(id) {
    if (!ITEMS[id]) return false;
    this.hand = id; this.ui.setHand(id, ITEMS[id]);
    return true;
  }
  debugSearchAll() {
    // Test helper: reveal everything (used by automated tests to verify the puzzle chain).
    for (const cid of Object.keys(this.containers)) {
      const c = this.containers[cid], hc = this.house.containers[cid];
      if (c.searched) continue;
      c.searched = true; c.open = true; this.house.setContainerOpen(cid, true);
      (c.contents || []).forEach((entry, i) => {
        const off = this._pickupOffset(i, hc.dir);
        this._spawnPickup(entry, hc.openPoint.x + off.x, Math.max(levelY(hc.def.level) + 0.3, hc.openPoint.y - 0.02), hc.openPoint.z + off.z);
      });
    }
    return this.groundItems.filter((g) => !g.taken).map((g) => ({ kind: g.kind, ref: g.ref, x: g.x, y: g.y, z: g.z }));
  }
  debugOpenMainDoor() {
    this.padlockOn = false; this.house.setPadlock(false);
    this.keypadUnlocked = true; this.house.keypadUnlocked = true;
    this.planksLeft = 0; this.house.setPlanks(0);
    this.alarmOn = false; this.house.setAlarmOn(false);
    this.masterUnlocked = true;
    this.house.setKeypadDisplay('OPEN', '#7dff8a');
    return true;
  }
  debugRespawns() { return SPAWN.respawns; }

  debugSelectChar(id) { return this.selectCharacter(id); }
  debugInfo() {
    const p = this.player, e = this.enemy;
    return {
      state: this.state, mode: this.modeId, day: this.caughtCount + 1, caught: this.caughtCount,
      character: this.selectedChar, characterLoaded: !!this.charAssets[this.selectedChar],
      catchSeq: this.catchInfo ? { time: +this.catchInfo.time.toFixed(2), kick: !!this.catchInfo.kick, impacted: !!this.catchInfo.impacted } : null,
      hand: this.hand, deviceUsesLeft: this.deviceUsesLeft === Infinity ? 'inf' : this.deviceUsesLeft,
      doorUnlocked: this.doorUnlocked, padlockOn: this.padlockOn, keypadUnlocked: this.keypadUnlocked,
      planksLeft: this.planksLeft, alarmOn: this.alarmOn, masterUnlocked: this.masterUnlocked,
      code: this.code || '', clues: (this.clues || []).map((c) => c.id), notes: (this.notes || []).length,
      player: { x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2), yaw: +p.yaw.toFixed(2), hiding: p.hiding, torch: p.torchOn, crouched: p.crouched, floor: p.floor, daylight: this.isDayMode() },
      enemy: { x: +e.pos.x.toFixed(2), y: +e.pos.y.toFixed(2), z: +e.pos.z.toFixed(2), state: e.state, speed: +e.speed.toFixed(2), dist: +e.distToPlayer.toFixed(2), grace: +e.grace.toFixed(2), danceTimer: +e.danceTimer.toFixed(2), hasLOS: !!e.hasLOS, pathLen: e.path ? e.path.length : 0, anim: e.animMode, danceCount: e.danceCount, kicking: !!e.kicking, hasKick: !!e.hasKick },
      fps: Math.round(this.fps), elapsed: +this.elapsed.toFixed(1), timings: this.timings || null,
      quality: this.settings.quality, passOn: !!this._passOn, touch: this._isTouchActive(), device: this.device,
      viewScale: this.viewScale, pixelRatio: this.renderer ? this.renderer.getPixelRatio() : 1,
    };
  }
  debugSetViewScale(s) { this.viewScale = clamp(+s || 1, 0.2, 1); this._onResize(); return this.viewScale; }


}
