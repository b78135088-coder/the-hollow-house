// Graphics presets and device detection for THE HOLLOW HOUSE.
//   high   — the original desktop look (shadows, MSAA, 1.5x DPR, full light set).
//   low    — the original desktop "Low" (no shadows, 0.75x DPR, full light set).
//   potato — for phones / 4 GB RAM devices: small render buffer with dynamic resolution,
//            no shadows, no MSAA, no render targets, only the nearest few room lights,
//            half-size procedural textures, cheap tone mapping and no film grain.
// Desktop stays on high/low exactly as before; potato is opt-in (and the default on phones).

export const QUALITY = {
  high: {
    id: 'high', label: 'High',
    antialias: true, dprMax: 1.5, minPixelRatio: 0.5,
    shadows: true, lightMode: 'full', maxPointLights: Infinity, lightBoost: 1,
    depthPass: true, toneMapping: 'aces', texScale: 1,
  },
  low: {
    id: 'low', label: 'Low',
    antialias: false, dprMax: 0.75, minPixelRatio: 0.75,
    shadows: false, lightMode: 'full', maxPointLights: Infinity, lightBoost: 1,
    depthPass: true, toneMapping: 'aces', texScale: 1,
  },
  potato: {
    id: 'potato', label: 'Potato',
    antialias: false, dprMax: 1, minPixelRatio: 0.34,
    shadows: false, lightMode: 'focus', maxPointLights: 3, lightBoost: 1.35,
    depthPass: false, toneMapping: 'linear', texScale: 0.5,
    dynamicRes: true, targetFps: 31, minFps: 24, maxFps: 57, startScale: 0.7,
  },
};

export const POTATO_BASE = { ...QUALITY.potato };

export function qualityDef(id) { return QUALITY[id] || QUALITY.high; }

// Best preset for this machine. Only phones / tablets / handhelds are sent to Potato
// automatically; a desktop (mouse + keyboard, even a 4 GB one) always starts at the original High.
// Low-RAM desktops can still pick Potato by hand in Settings.
export function detectDevice(nav) {
  const n = nav || (typeof navigator !== 'undefined' ? navigator : {});
  let touch = false, mobileUA = false, smallScreen = false, coarse = false, anyFine = true;
  try {
    touch = (n.maxTouchPoints || 0) > 0 || (typeof window !== 'undefined' && 'ontouchstart' in window);
    mobileUA = /Android|iPhone|iPad|iPod|Mobile|HarmonyOS|Silk|Kindle/i.test(n.userAgent || '');
    if (typeof globalThis.matchMedia === 'function') {
      coarse = globalThis.matchMedia('(pointer: coarse)').matches;
      anyFine = globalThis.matchMedia('(any-pointer: fine)').matches;
    }
    smallScreen = typeof screen !== 'undefined' && Math.min(screen.width || 9999, screen.height || 9999) <= 820;
  } catch (e) { /* ignore */ }
  const mem = Number(n.deviceMemory) || 0;      // GB, Chromium only (capped at 8)
  const cores = Number(n.hardwareConcurrency) || 0;
  const lowMem = mem > 0 && mem <= 4;
  // A touch-first device: phone/tablet UA, or a coarse/touch screen with no fine pointer.
  const touchPrimary = mobileUA || ((coarse || touch) && smallScreen && !anyFine);
  const potato = touchPrimary;
  return {
    touch: touchPrimary, hasTouch: touch, mobileUA, coarse, smallScreen,
    mem, cores, lowMem, touchPrimary,
    recommendedQuality: potato ? 'potato' : 'high',
  };
}

// Pixel-ratio target for a preset. `dpr` is window.devicePixelRatio. For potato `scale` is the
// dynamic-resolution multiplier (minPixelRatio/dprMax … 1) driven by measured FPS in the game loop.
export function pixelRatioFor(q, dpr, scale = 1) {
  const dev = Math.max(0.5, dpr || 1);
  const qd = qualityDef(q);
  if (qd.id === 'potato') return Math.min(dev, Math.max(qd.minPixelRatio, qd.dprMax * Math.max(0.1, scale)));
  return Math.min(dev, qd.dprMax);
}

// Per-device caps for the potato preset (applied once at boot; mutates the shared potato entry).
export function tuneForDevice(q, device) {
  Object.assign(QUALITY.potato, POTATO_BASE);
  if (q !== 'potato' || !device) return;
  const Q = QUALITY.potato, d = device;
  if (d.mem > 0 && d.mem <= 2) { Q.dprMax = 0.66; Q.minPixelRatio = 0.3; Q.targetFps = 26; Q.minFps = 20; Q.maxFps = 48; }
  else if (d.mem > 0 && d.mem <= 3) { Q.dprMax = 0.8; Q.minPixelRatio = 0.32; Q.targetFps = 28; Q.minFps = 22; Q.maxFps = 52; }
  else if (d.cores > 0 && d.cores <= 4) { Q.dprMax = Math.min(Q.dprMax, 0.85); }
}
