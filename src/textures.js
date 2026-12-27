// Procedural textures for THE HOLLOW HOUSE. Everything is painted in code at runtime.
import * as THREE from 'three';
import { mulberry32 } from './layout.js';

const TEX = new Map();

// Potato mode paints every procedural texture at half resolution (set once before the house is
// built). Desktop presets keep the original 1:1 canvases.
let TEX_SCALE = 1;
export function setTextureScale(s) { TEX_SCALE = Math.max(0.25, Math.min(1, Number(s) || 1)); }

function canvas(w = 512, h = 512) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function downscale(c) {
  const w = Math.max(32, Math.round(c.width * TEX_SCALE)), h = Math.max(32, Math.round(c.height * TEX_SCALE));
  const d = document.createElement('canvas'); d.width = w; d.height = h;
  const ctx = d.getContext('2d'); ctx.imageSmoothingEnabled = true;
  try { ctx.imageSmoothingQuality = 'medium'; } catch (e) { /* ignore */ }
  ctx.drawImage(c, 0, 0, w, h);
  return d;
}

function finish(c, { repeat = true, srgb = true } = {}) {
  const src = TEX_SCALE < 1 ? downscale(c) : c;
  const t = new THREE.CanvasTexture(src);
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = TEX_SCALE < 1 ? 1 : 4;
  t.needsUpdate = true;
  return t;
}

export function cloneTiled(tex, rx, ry) {
  const t = tex.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(Math.max(0.25, rx), Math.max(0.25, ry));
  t.needsUpdate = true;
  return t;
}

function noise(ctx, w, h, rng, amount = 0.1, count = 9000) {
  for (let i = 0; i < count; i++) {
    const x = rng() * w, y = rng() * h, s = 0.5 + rng() * 2.2;
    const dark = rng() < 0.55;
    ctx.fillStyle = dark ? `rgba(0,0,0,${amount * rng()})` : `rgba(255,240,210,${amount * 0.55 * rng()})`;
    ctx.fillRect(x, y, s, s);
  }
}

function stains(ctx, w, h, rng, n = 7, strength = 0.35) {
  for (let i = 0; i < n; i++) {
    const x = rng() * w, y = rng() * h, r = 30 + rng() * 120;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const col = rng() < 0.4 ? '20,14,6' : '52,36,16';
    g.addColorStop(0, `rgba(${col},${strength * (0.4 + rng() * 0.6)})`);
    g.addColorStop(0.6, `rgba(${col},${strength * 0.2})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Drips running down from random points
  for (let i = 0; i < n; i++) {
    const x = rng() * w, y = rng() * h * 0.6, len = 40 + rng() * 140;
    const g = ctx.createLinearGradient(0, y, 0, y + len);
    g.addColorStop(0, `rgba(18,12,5,${0.25 + rng() * 0.25})`);
    g.addColorStop(1, 'rgba(18,12,5,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, 2 + rng() * 6, len);
  }
}

function cracks(ctx, w, h, rng, n = 4, color = 'rgba(10,8,6,0.55)') {
  ctx.strokeStyle = color;
  for (let i = 0; i < n; i++) {
    let x = rng() * w, y = rng() * h, a = rng() * Math.PI * 2;
    ctx.lineWidth = 0.6 + rng() * 1.4;
    ctx.beginPath(); ctx.moveTo(x, y);
    const seg = 6 + Math.floor(rng() * 12);
    for (let j = 0; j < seg; j++) {
      a += (rng() - 0.5) * 1.5;
      x += Math.cos(a) * (8 + rng() * 26); y += Math.sin(a) * (8 + rng() * 26);
      ctx.lineTo(x, y);
      if (rng() < 0.25) { ctx.moveTo(x, y); ctx.lineTo(x + (rng() - 0.5) * 30, y + (rng() - 0.5) * 30); ctx.moveTo(x, y); }
    }
    ctx.stroke();
  }
}

function peeling(ctx, w, h, rng, n = 4, plaster = '#8a7f6a') {
  for (let i = 0; i < n; i++) {
    const cx = rng() * w, cy = rng() * h, r = 18 + rng() * 55;
    ctx.beginPath();
    const pts = 8 + Math.floor(rng() * 5);
    for (let j = 0; j < pts; j++) {
      const a = (j / pts) * Math.PI * 2, rr = r * (0.55 + rng() * 0.6);
      const x = cx + Math.cos(a) * rr * 1.3, y = cy + Math.sin(a) * rr;
      if (j === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = plaster;
    ctx.fill();
    ctx.strokeStyle = 'rgba(15,10,5,0.5)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,240,210,0.12)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - r * 0.5, cy - r * 0.6); ctx.lineTo(cx + r * 0.4, cy - r * 0.8); ctx.stroke();
  }
}

function damask(ctx, w, h, rng, ink, step = 64) {
  ctx.strokeStyle = ink; ctx.fillStyle = ink;
  for (let y = 0; y <= h; y += step) {
    for (let x = 0; x <= w; x += step) {
      const ox = ((Math.round(y / step) % 2) ? step / 2 : 0);
      const cx = x + ox, cy = y + step * 0.5;
      ctx.save(); ctx.translate(cx, cy); ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.moveTo(0, -step * 0.34); ctx.bezierCurveTo(step * 0.26, -step * 0.16, step * 0.2, step * 0.12, 0, step * 0.34);
      ctx.bezierCurveTo(-step * 0.2, step * 0.12, -step * 0.26, -step * 0.16, 0, -step * 0.34);
      ctx.stroke(); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(0, 0, step * 0.09, step * 0.18, 0, 0, 6.3); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-step * 0.28, 0); ctx.quadraticCurveTo(-step * 0.36, -step * 0.14, -step * 0.2, -step * 0.2);
      ctx.moveTo(step * 0.28, 0); ctx.quadraticCurveTo(step * 0.36, -step * 0.14, step * 0.2, -step * 0.2); ctx.stroke();
      ctx.restore();
    }
  }
}

const THEME_STYLES = {
  foyer: { base: '#3b3528', stripe: '#4a402d', ink: 'rgba(120,96,55,0.35)', plaster: '#7a6f5c' },
  living: { base: '#4a2b28', stripe: '#5a322c', ink: 'rgba(160,120,80,0.32)', plaster: '#84715d' },
  dining: { base: '#243b3a', stripe: '#2c4946', ink: 'rgba(150,140,100,0.3)', plaster: '#7f7868' },
  kitchen: { base: '#4b4a3d', stripe: '#585646', ink: 'rgba(170,160,120,0.18)', plaster: '#8c8574' },
  pantry: { base: '#3f3a2e', stripe: '#4b4434', ink: 'rgba(150,125,80,0.22)', plaster: '#837866' },
  laundry: { base: '#3c4440', stripe: '#48524c', ink: 'rgba(150,160,140,0.18)', plaster: '#8a8b80' },
  store: { base: '#3a352c', stripe: '#443d32', ink: 'rgba(130,110,80,0.2)', plaster: '#7c7465' },
  landing: { base: '#3f3029', stripe: '#4c3a30', ink: 'rgba(150,110,70,0.3)', plaster: '#82715f' },
  master: { base: '#333d47', stripe: '#3d4a56', ink: 'rgba(150,160,170,0.25)', plaster: '#7f7f7a' },
  guest: { base: '#3d463b', stripe: '#485444', ink: 'rgba(150,155,120,0.25)', plaster: '#83806f' },
  child: { base: '#4d4535', stripe: '#5a5040', ink: 'rgba(160,130,80,0.25)', plaster: '#8a806c' },
  backlanding: { base: '#39342f', stripe: '#443e37', ink: 'rgba(140,120,90,0.22)', plaster: '#7e776b' },
  study: { base: '#402b25', stripe: '#4d332b', ink: 'rgba(150,105,70,0.3)', plaster: '#806d5e' },
  bath: { base: '#5a625f', stripe: '#66706c', ink: 'rgba(200,210,200,0.15)', plaster: '#8e918a' },
  bhall: { base: '#3a3833', stripe: '#44413b', ink: 'rgba(120,110,95,0.2)', plaster: '#6f6a60' },
  boiler: { base: '#3a322b', stripe: '#463c33', ink: 'rgba(140,110,80,0.2)', plaster: '#6d6358' },
  workshop: { base: '#38362f', stripe: '#434036', ink: 'rgba(130,115,90,0.2)', plaster: '#6e695d' },
  drying: { base: '#37352f', stripe: '#413e37', ink: 'rgba(130,120,100,0.18)', plaster: '#6c685e' },
  cold: { base: '#343a3c', stripe: '#3e4648', ink: 'rgba(140,155,160,0.18)', plaster: '#6d7274' },
  root: { base: '#322e28', stripe: '#3b362e', ink: 'rgba(110,95,75,0.2)', plaster: '#665f54' },
};

export function wallpaperTexture(theme = 'foyer') {
  const key = 'wall_' + theme;
  if (TEX.has(key)) return TEX.get(key);
  const st = THEME_STYLES[theme] || THEME_STYLES.foyer;
  const seed = [...theme].reduce((a, c) => a + c.charCodeAt(0) * 17, 7);
  const rng = mulberry32(seed);
  const c = canvas(512, 512), ctx = c.getContext('2d');
  ctx.fillStyle = st.base; ctx.fillRect(0, 0, 512, 512);
  // Stripes
  for (let x = 0; x < 512; x += 64) {
    ctx.fillStyle = st.stripe; ctx.fillRect(x, 0, 30, 512);
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(x + 30, 0, 2, 512);
  }
  const basement = ['bhall', 'boiler', 'workshop', 'drying', 'cold', 'root'].includes(theme);
  if (basement) {
    // Stone blocks instead of wallpaper
    ctx.fillStyle = '#34332f'; ctx.fillRect(0, 0, 512, 512);
    for (let row = 0; row < 8; row++) {
      for (let col = -1; col < 5; col++) {
        const x = col * 128 + ((row % 2) ? 64 : 0), y = row * 64;
        const v = 42 + Math.floor(rng() * 26);
        ctx.fillStyle = `rgb(${v + 4},${v + 2},${v - 3})`;
        ctx.fillRect(x + 3, y + 3, 122, 58);
        ctx.strokeStyle = 'rgba(8,8,7,0.75)'; ctx.lineWidth = 3; ctx.strokeRect(x + 2, y + 2, 124, 60);
      }
    }
    stains(ctx, 512, 512, rng, 9, 0.5);
    cracks(ctx, 512, 512, rng, 5, 'rgba(6,6,5,0.65)');
    noise(ctx, 512, 512, rng, 0.16, 7000);
  } else if (theme === 'bath' || theme === 'kitchen') {
    // Grimy tile with dark grout
    ctx.fillStyle = st.base; ctx.fillRect(0, 0, 512, 512);
    for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) {
      const x = col * 64, y = row * 64;
      const d = Math.floor(rng() * 18) - 9;
      ctx.fillStyle = `rgba(${150 + d},${152 + d},${140 + d},0.28)`;
      ctx.fillRect(x + 2, y + 2, 60, 60);
      ctx.strokeStyle = 'rgba(12,12,10,0.6)'; ctx.lineWidth = 2.5; ctx.strokeRect(x + 1, y + 1, 62, 62);
    }
    stains(ctx, 512, 512, rng, 8, 0.42);
    cracks(ctx, 512, 512, rng, 5);
    noise(ctx, 512, 512, rng, 0.14, 6000);
  } else {
    damask(ctx, 512, 512, rng, st.ink, theme === 'child' ? 80 : 64);
    // Wainscot hint at bottom
    ctx.fillStyle = 'rgba(18,12,8,0.35)'; ctx.fillRect(0, 440, 512, 72);
    ctx.strokeStyle = 'rgba(20,14,8,0.7)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(0, 438); ctx.lineTo(512, 438); ctx.stroke();
    peeling(ctx, 512, 512, rng, theme === 'child' ? 3 : 5, st.plaster);
    stains(ctx, 512, 512, rng, 8, 0.42);
    cracks(ctx, 512, 512, rng, 4);
    noise(ctx, 512, 512, rng, 0.12, 8000);
  }
  const t = finish(c);
  TEX.set(key, t);
  return t;
}

export function woodTexture(kind = 'floor') {
  const key = 'wood_' + kind;
  if (TEX.has(key)) return TEX.get(key);
  const rng = mulberry32(kind.split('').reduce((a, c) => a + c.charCodeAt(0), 3));
  const c = canvas(512, 512), ctx = c.getContext('2d');
  const palettes = {
    floor: ['#2f2117', '#3b2a1c', '#46311f', '#271b12'],
    dark: ['#231811', '#2e2016', '#3a281a', '#1b120c'],
    old: ['#3b2e22', '#493a2b', '#2f241a', '#54432f'],
    stair: ['#2a1d14', '#35251a', '#402d1f', '#20160f'],
    door: ['#2b1e15', '#37271b', '#453223', '#1f150e'],
  };
  const pal = palettes[kind] || palettes.floor;
  ctx.fillStyle = pal[0]; ctx.fillRect(0, 0, 512, 512);
  const planks = 8, ph = 512 / planks;
  for (let p = 0; p < planks; p++) {
    const y = p * ph;
    ctx.fillStyle = pal[Math.floor(rng() * pal.length)];
    ctx.fillRect(0, y, 512, ph - 2);
    // grain
    for (let g = 0; g < 26; g++) {
      ctx.strokeStyle = `rgba(${rng() < 0.5 ? '8,5,3' : '120,90,60'},${0.08 + rng() * 0.16})`;
      ctx.lineWidth = 0.6 + rng() * 1.4;
      ctx.beginPath();
      const gy = y + 4 + rng() * (ph - 8), amp = 1 + rng() * 5;
      ctx.moveTo(0, gy);
      for (let x = 0; x <= 512; x += 32) ctx.lineTo(x, gy + Math.sin(x * 0.02 + g) * amp + (rng() - 0.5) * 2);
      ctx.stroke();
    }
    // plank seams
    ctx.fillStyle = 'rgba(5,3,2,0.85)'; ctx.fillRect(0, y + ph - 3, 512, 3);
    const seam = Math.floor(rng() * 4) * 128 + 40 + rng() * 60;
    ctx.fillRect(seam, y, 2, ph - 2);
    // nail heads
    for (const nx of [seam - 8, seam + 10]) {
      ctx.fillStyle = 'rgba(10,8,6,0.9)'; ctx.beginPath(); ctx.arc(nx, y + ph / 2, 2.2, 0, 6.3); ctx.fill();
    }
    // worn edge highlight
    ctx.fillStyle = 'rgba(160,120,80,0.06)'; ctx.fillRect(0, y, 512, 3);
  }
  stains(ctx, 512, 512, rng, 5, 0.35);
  noise(ctx, 512, 512, rng, 0.12, 5000);
  const t = finish(c);
  TEX.set(key, t);
  return t;
}

export function floorTexture(kind = 'wood') {
  const key = 'floor_' + kind;
  if (TEX.has(key)) return TEX.get(key);
  let t;
  const rng = mulberry32(kind.length * 97 + 5);
  const c = canvas(512, 512), ctx = c.getContext('2d');
  if (kind === 'wood') {
    t = woodTexture('floor');
  } else if (kind === 'tile') {
    ctx.fillStyle = '#4c4c44'; ctx.fillRect(0, 0, 512, 512);
    for (let r = 0; r < 8; r++) for (let q = 0; q < 8; q++) {
      const even = (r + q) % 2 === 0;
      const v = even ? 112 : 52;
      ctx.fillStyle = `rgb(${v + Math.floor(rng() * 14)},${v + 6},${v - 4})`;
      ctx.fillRect(q * 64 + 2, r * 64 + 2, 60, 60);
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(q * 64 + 2, r * 64 + 2, 60, 4);
    }
    stains(ctx, 512, 512, rng, 9, 0.5);
    cracks(ctx, 512, 512, rng, 7);
    noise(ctx, 512, 512, rng, 0.16, 7000);
    t = finish(c);
  } else if (kind === 'concrete') {
    ctx.fillStyle = '#44423c'; ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 260; i++) {
      const x = rng() * 512, y = rng() * 512, r = 6 + rng() * 36;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const d = rng() < 0.5 ? '24,23,20' : '92,88,78';
      g.addColorStop(0, `rgba(${d},0.16)`); g.addColorStop(1, `rgba(${d},0)`);
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    stains(ctx, 512, 512, rng, 10, 0.55);
    cracks(ctx, 512, 512, rng, 8, 'rgba(8,8,7,0.7)');
    noise(ctx, 512, 512, rng, 0.2, 12000);
    t = finish(c);
  } else if (kind === 'dirt') {
    ctx.fillStyle = '#2b2920'; ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 400; i++) {
      const x = rng() * 512, y = rng() * 512, r = 8 + rng() * 42;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const cols = ['20,26,12', '52,44,28', '32,40,22', '15,15,12'];
      g.addColorStop(0, `rgba(${cols[Math.floor(rng() * 4)]},0.3)`); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // puddles
    for (let i = 0; i < 4; i++) {
      const x = rng() * 512, y = rng() * 512, rx = 20 + rng() * 50, ry = 10 + rng() * 25;
      const g = ctx.createRadialGradient(x, y, 2, x, y, rx);
      g.addColorStop(0, 'rgba(70,86,95,0.55)'); g.addColorStop(0.7, 'rgba(30,40,45,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, 6.3); ctx.fill(); ctx.restore();
    }
    noise(ctx, 512, 512, rng, 0.2, 10000);
    t = finish(c);
  } else {
    t = woodTexture('floor');
  }
  TEX.set(key, t);
  return t;
}

export function plasterTexture(tone = 'warm') {
  const key = 'plaster_' + tone;
  if (TEX.has(key)) return TEX.get(key);
  const rng = mulberry32(tone.length * 131 + 3);
  const c = canvas(512, 512), ctx = c.getContext('2d');
  const base = tone === 'ceiling' ? '#5f5a4e' : tone === 'cold' ? '#6d6f68' : '#8a8171';
  ctx.fillStyle = base; ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 200; i++) {
    const x = rng() * 512, y = rng() * 512, r = 20 + rng() * 80;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const col = rng() < 0.5 ? '40,34,24' : '190,178,150';
    g.addColorStop(0, `rgba(${col},0.14)`); g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  stains(ctx, 512, 512, rng, 8, 0.4);
  cracks(ctx, 512, 512, rng, 5);
  peeling(ctx, 512, 512, rng, 4, '#6e6656');
  noise(ctx, 512, 512, rng, 0.16, 8000);
  const t = finish(c);
  TEX.set(key, t);
  return t;
}

export function brickTexture() {
  const key = 'brick';
  if (TEX.has(key)) return TEX.get(key);
  const rng = mulberry32(1337);
  const c = canvas(512, 512), ctx = c.getContext('2d');
  ctx.fillStyle = '#2a2825'; ctx.fillRect(0, 0, 512, 512);
  const bh = 32, bw = 88;
  for (let row = 0; row < 16; row++) {
    for (let col = -1; col < 7; col++) {
      const x = col * bw + ((row % 2) ? bw / 2 : 0), y = row * bh;
      const r = 64 + Math.floor(rng() * 34), g = 36 + Math.floor(rng() * 20), b = 28 + Math.floor(rng() * 14);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x + 2, y + bh - 8, bw - 4, 4);
      ctx.fillStyle = 'rgba(255,220,180,0.06)'; ctx.fillRect(x + 2, y + 2, bw - 4, 3);
    }
  }
  stains(ctx, 512, 512, rng, 10, 0.5);
  noise(ctx, 512, 512, rng, 0.18, 9000);
  const t = finish(c);
  TEX.set(key, t);
  return t;
}

export function sidingTexture() {
  const key = 'siding';
  if (TEX.has(key)) return TEX.get(key);
  const rng = mulberry32(4242);
  const c = canvas(512, 512), ctx = c.getContext('2d');
  ctx.fillStyle = '#33322c'; ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) {
    const v = 42 + Math.floor(rng() * 18);
    ctx.fillStyle = `rgb(${v + 4},${v + 3},${v - 2})`; ctx.fillRect(0, y, 512, 30);
    ctx.fillStyle = 'rgba(5,5,4,0.8)'; ctx.fillRect(0, y + 29, 512, 3);
    ctx.fillStyle = 'rgba(160,150,130,0.06)'; ctx.fillRect(0, y, 512, 2);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = 'rgba(10,8,6,0.1)'; ctx.fillRect(rng() * 512, y, 1 + rng() * 3, 30);
    }
  }
  stains(ctx, 512, 512, rng, 12, 0.55);
  noise(ctx, 512, 512, rng, 0.18, 7000);
  const t = finish(c);
  TEX.set(key, t);
  return t;
}

export function metalTexture(tone = 'rust') {
  const key = 'metal_' + tone;
  if (TEX.has(key)) return TEX.get(key);
  const rng = mulberry32(tone.length * 313 + 9);
  const c = canvas(256, 256), ctx = c.getContext('2d');
  ctx.fillStyle = tone === 'rust' ? '#4b3a2d' : tone === 'iron' ? '#2c2e30' : '#4a4d4e';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 500; i++) {
    const x = rng() * 256, y = rng() * 256, r = 2 + rng() * 22;
    const col = rng() < 0.5 ? '92,52,22' : '20,20,22';
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${col},0.35)`); g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 60; i++) {
    ctx.strokeStyle = `rgba(${rng() < 0.5 ? '150,120,90' : '10,10,10'},0.14)`;
    ctx.beginPath(); const x = rng() * 256, y = rng() * 256; ctx.moveTo(x, y); ctx.lineTo(x + rng() * 40 - 20, y + rng() * 8 - 4); ctx.stroke();
  }
  noise(ctx, 256, 256, rng, 0.16, 4000);
  const t = finish(c);
  TEX.set(key, t);
  return t;
}

export function fabricTexture(color = '#4a3a3a', pattern = 'plain') {
  const key = 'fabric_' + color + pattern;
  if (TEX.has(key)) return TEX.get(key);
  const rng = mulberry32(color.length * 71 + pattern.length * 13);
  const c = canvas(256, 256), ctx = c.getContext('2d');
  ctx.fillStyle = color; ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) {
    ctx.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(rng() * 256, rng() * 256, 1 + rng() * 2, 1 + rng() * 2);
  }
  if (pattern === 'stripes') {
    ctx.fillStyle = 'rgba(210,190,150,0.16)';
    for (let x = 0; x < 256; x += 28) ctx.fillRect(x, 0, 10, 256);
  } else if (pattern === 'floral') {
    for (let i = 0; i < 18; i++) {
      const x = rng() * 256, y = rng() * 256;
      ctx.fillStyle = 'rgba(190,150,130,0.18)';
      for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(x + Math.cos(k * 1.256) * 6, y + Math.sin(k * 1.256) * 6, 4, 0, 6.3); ctx.fill(); }
      ctx.fillStyle = 'rgba(60,40,30,0.3)'; ctx.beginPath(); ctx.arc(x, y, 3, 0, 6.3); ctx.fill();
    }
  }
  stains(ctx, 256, 256, rng, 5, 0.4);
  const t = finish(c);
  TEX.set(key, t);
  return t;
}

export function paintingTexture(i) {
  const key = 'painting_' + i;
  if (TEX.has(key)) return TEX.get(key);
  const rng = mulberry32(900 + i * 53);
  const c = canvas(256, 320), ctx = c.getContext('2d');
  const dark = ['#1d1a14', '#241b14', '#171c1c', '#211719'][i % 4];
  ctx.fillStyle = dark; ctx.fillRect(0, 0, 256, 320);
  // moody background
  const g = ctx.createRadialGradient(128, 130, 10, 128, 150, 200);
  g.addColorStop(0, ['#6a5a3c', '#5c4633', '#3d4a4a', '#5a3b2f'][i % 4]);
  g.addColorStop(1, dark);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 320);
  if (i % 3 === 0) {
    // distant house silhouette
    ctx.fillStyle = '#0e0c0a';
    ctx.beginPath(); ctx.moveTo(70, 250); ctx.lineTo(70, 170); ctx.lineTo(105, 130); ctx.lineTo(140, 170); ctx.lineTo(140, 140); ctx.lineTo(160, 140); ctx.lineTo(160, 250); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(220,160,70,0.7)'; ctx.fillRect(110, 175, 12, 16); ctx.fillRect(130, 190, 8, 12);
    ctx.fillStyle = '#0d0e0c'; ctx.fillRect(0, 250, 256, 70);
  } else if (i % 3 === 1) {
    // portrait silhouette
    ctx.fillStyle = '#16110d'; ctx.beginPath(); ctx.ellipse(128, 122, 42, 54, 0, 0, 6.3); ctx.fill();
    ctx.beginPath(); ctx.moveTo(52, 320); ctx.quadraticCurveTo(62, 195, 128, 190); ctx.quadraticCurveTo(194, 195, 204, 320); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(210,180,140,0.28)'; ctx.beginPath(); ctx.ellipse(120, 112, 22, 30, -0.15, 0, 6.3); ctx.fill();
    ctx.fillStyle = 'rgba(20,10,5,0.9)'; ctx.beginPath(); ctx.ellipse(112, 112, 5, 3, 0, 0, 6.3); ctx.fill(); ctx.beginPath(); ctx.ellipse(136, 112, 5, 3, 0, 0, 6.3); ctx.fill();
  } else {
    // dead trees and moon
    ctx.fillStyle = 'rgba(210,205,180,0.55)'; ctx.beginPath(); ctx.arc(180, 78, 30, 0, 6.3); ctx.fill();
    ctx.strokeStyle = '#0c0b09'; ctx.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      const bx = 50 + k * 55; ctx.lineWidth = 8 - k * 2;
      ctx.beginPath(); ctx.moveTo(bx, 300); ctx.quadraticCurveTo(bx - 15, 210, bx + 10, 140); ctx.stroke();
      ctx.lineWidth = 3;
      for (let b = 0; b < 4; b++) { const yy = 160 + b * 28; ctx.beginPath(); ctx.moveTo(bx + 2, yy); ctx.lineTo(bx + (b % 2 ? 40 : -35), yy - 26); ctx.stroke(); }
    }
    ctx.fillStyle = '#0c0b09'; ctx.fillRect(0, 286, 256, 34);
  }
  // craquelure and grime
  cracks(ctx, 256, 320, rng, 6, 'rgba(10,8,6,0.4)');
  stains(ctx, 256, 320, rng, 5, 0.5);
  const t = finish(c, { repeat: false });
  TEX.set(key, t);
  return t;
}

export function noteTexture(kind = 'clue') {
  // tiny paper label is drawn via CSS/DOM for readability; this is the physical paper prop.
  const key = 'note_' + kind;
  if (TEX.has(key)) return TEX.get(key);
  const c = canvas(256, 256), ctx = c.getContext('2d');
  ctx.fillStyle = '#b8ab8a'; ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(50,35,20,0.5)'; ctx.lineWidth = 2;
  for (let y = 52; y < 240; y += 22) {
    ctx.beginPath(); ctx.moveTo(24, y); ctx.lineTo(170 + Math.random() * 50, y + (Math.random() - 0.5) * 3); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(30,20,12,0.8)';
  if (kind === 'clue') { ctx.font = 'bold 64px Georgia'; ctx.fillText('? ? ?', 34, 100); }
  ctx.fillStyle = 'rgba(60,40,20,0.35)'; ctx.fillRect(0, 0, 256, 10); ctx.fillRect(0, 246, 256, 10);
  const t = finish(c, { repeat: false });
  TEX.set(key, t);
  return t;
}

export function makeKeypadCanvas() {
  const c = canvas(256, 256), ctx = c.getContext('2d');
  ctx.fillStyle = '#141517'; ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#33363a'; ctx.lineWidth = 6; ctx.strokeRect(8, 8, 240, 240);
  ctx.fillStyle = '#0a0f0a'; ctx.fillRect(30, 26, 196, 54);
  ctx.strokeStyle = '#1f2a1f'; ctx.lineWidth = 2; ctx.strokeRect(30, 26, 196, 54);
  ctx.fillStyle = '#7dff8a'; ctx.font = 'bold 34px monospace'; ctx.textAlign = 'center'; ctx.fillText('----', 128, 64);
  const labels = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
  for (let i = 0; i < 12; i++) {
    const col = i % 3, row = Math.floor(i / 3);
    const x = 34 + col * 66, y = 96 + row * 42;
    ctx.fillStyle = '#25282b'; ctx.fillRect(x, y, 54, 32);
    ctx.strokeStyle = '#3d4145'; ctx.lineWidth = 2; ctx.strokeRect(x, y, 54, 32);
    ctx.fillStyle = '#b8b29f'; ctx.font = 'bold 20px monospace'; ctx.fillText(labels[i], x + 27, y + 23);
  }
  return c;
}

// Aliases used by the house builder.
export const wallTextureFor = (theme) => wallpaperTexture(theme);
export function floorTexFor(surface) {
  if (surface === 'wood') return woodTexture('floor');
  return floorTexture(surface);
}
export function cobwebTexture() { return null; }
