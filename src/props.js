// Furniture, clutter, yard structures, traps and set dressing for THE HOLLOW HOUSE.
import * as THREE from 'three';
import { TRAPS, levelY } from './layout.js';
import { fabricTexture, paintingTexture, cloneTiled, metalTexture } from './textures.js';
import { addSolid } from './physics.js';

export function buildProps(H) {
  const root = H.root;
  const solid = (x, z, w, d, y0, h, id) => addSolid(x - w / 2, x + w / 2, z - d / 2, z + d / 2, y0, y0 + h, id);
  const fabricMat = (color, pattern = 'plain', rx = 1, ry = 1) => H.mat(`fab_${color}_${pattern}_${rx}_${ry}`, () => new THREE.MeshStandardMaterial({ map: cloneTiled(fabricTexture(color, pattern), rx, ry), roughness: 0.97 }));
  const paint = (i, x, y, z, rotY, w = 0.7, h = 0.9) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY; root.add(g);
    H.box(w + 0.14, h + 0.14, 0.07, H.wood('dark'), 0, 0, 0, g, true, true);
    const img = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: paintingTexture(i), roughness: 0.85 }));
    img.position.z = 0.04; g.add(img); return g;
  };
  const rug = (x, z, y, w, d, color = '#4a2a2a', pattern = 'floral', rot = 0) => {
    const mat = new THREE.MeshStandardMaterial({ map: cloneTiled(fabricTexture(color, pattern), Math.max(1, w / 1.4), Math.max(1, d / 1.4)), roughness: 1, color: 0xbcb4a6 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.025, d), mat); m.position.set(x, y + 0.016, z); m.rotation.y = rot; m.receiveShadow = true; root.add(m); return m;
  };
  const table = (x, z, y, w, d, h, id, woodKind = 'dark') => {
    const g = new THREE.Group(); g.position.set(x, y, z); root.add(g);
    const wood = H.wood(woodKind);
    H.box(w, 0.07, d, wood, 0, h - 0.035, 0, g);
    H.box(w - 0.12, 0.09, d - 0.12, H.wood('old'), 0, h - 0.11, 0, g);
    for (const sx of [-w / 2 + 0.07, w / 2 - 0.07]) for (const sz of [-d / 2 + 0.07, d / 2 - 0.07]) H.box(0.075, h - 0.07, 0.075, wood, sx, (h - 0.07) / 2, sz, g);
    if (id) solid(x, z, w, d, y, h, id);
    return g;
  };
  const chair = (x, z, y, rot, id, broken = false) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot; root.add(g);
    const wood = H.wood('dark');
    H.box(0.44, 0.055, 0.44, wood, 0, 0.46, 0, g);
    H.box(0.42, 0.5, 0.05, wood, 0, 0.76, -0.2, g);
    for (const sx of [-0.19, 0.19]) for (const sz of [-0.19, 0.19]) H.box(0.045, 0.46, 0.045, wood, sx, 0.23, sz, g);
    if (broken) { g.rotation.z = 0.32; g.position.y += 0.08; H.box(0.05, 0.5, 0.05, wood, 0.28, 0.2, 0.1, g).rotation.z = 1.1; }
    if (id) solid(x, z, 0.5, 0.5, y, 0.9, id);
    return g;
  };
  const barrel = (x, z, y, r = 0.33, h = 0.95, id) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r, h, 14), H.wood('old'));
    m.position.set(x, y + h / 2, z); m.castShadow = true; m.receiveShadow = true; root.add(m);
    for (const yy of [0.18, 0.5, 0.82]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r * (yy === 0.5 ? 1.0 : 0.92) + 0.01, 0.018, 6, 16), H.rustMetal()); ring.rotation.x = Math.PI / 2; ring.position.set(x, y + h * yy, z); root.add(ring); }
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.86, r * 0.86, 0.03, 14), H.wood('dark')); lid.position.set(x, y + h, z); root.add(lid);
    if (id) solid(x, z, r * 1.8, r * 1.8, y, h, id);
    return m;
  };
  const sofa = (x, z, y, rot, w, d, col, id) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot; root.add(g);
    const fab = fabricMat(col, 'floral', 2, 1.4), wood = H.wood('dark');
    H.box(w, 0.24, d, fab, 0, 0.28, 0, g);
    H.box(w, 0.62, 0.2, fab, 0, 0.62, -d / 2 + 0.1, g);
    H.box(0.2, 0.5, d, fab, -w / 2 + 0.1, 0.5, 0, g);
    H.box(0.2, 0.5, d, fab, w / 2 - 0.1, 0.5, 0, g);
    for (const sx of [-w / 2 + 0.08, w / 2 - 0.08]) for (const sz of [-d / 2 + 0.08, d / 2 - 0.08]) H.box(0.07, 0.16, 0.07, wood, sx, 0.08, sz, g);
    if (id) { const swap = Math.abs(Math.sin(rot)) > 0.7; solid(x, z, swap ? d : w, swap ? w : d, y, 0.85, id); }
    return g;
  };
  const deadPlant = (x, y, z, s = 1) => {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * s, 0.09 * s, 0.2 * s, 10), new THREE.MeshStandardMaterial({ color: 0x3a2a20, roughness: 0.9 })); pot.position.set(x, y + 0.1 * s, z); pot.castShadow = true; root.add(pot);
    for (let i = 0; i < 5; i++) { const st = H.box(0.018, 0.45 * s, 0.018, new THREE.MeshStandardMaterial({ color: 0x2a2418, roughness: 1 }), x, y + 0.38 * s, z, root, false, false); st.rotation.z = (i - 2) * 0.3; st.rotation.x = (i % 2 ? 1 : -1) * 0.2; }
  };
  const cobwebMat = new THREE.LineBasicMaterial({ color: 0xbfbfb4, transparent: true, opacity: 0.28 });
  const shelfUnit = (x, z, y, rot, w, h, d, id) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot; root.add(g);
    const wood = H.wood('dark');
    H.box(0.05, h, d, wood, -w / 2, h / 2, 0, g); H.box(0.05, h, d, wood, w / 2, h / 2, 0, g); H.box(w, 0.05, d, wood, 0, h - 0.025, 0, g); H.box(w, 0.05, d, wood, 0, 0.025, 0, g);
    H.box(w, h, 0.03, wood, 0, h / 2, -d / 2 + 0.015, g);
    for (let s = 1; s < 4; s++) H.box(w, 0.04, d, wood, 0, (h / 4) * s, 0, g);
    for (let s = 0; s < 4; s++) {
      const n = 3 + (s % 2);
      for (let b = 0; b < n; b++) H.box(0.06 + (b % 2) * 0.03, 0.22 + (b % 3) * 0.04, d * 0.6, new THREE.MeshStandardMaterial({ color: [0x33261e, 0x25302c, 0x3a3122, 0x2a2230][(b + s) % 4], roughness: 0.95 }), -w / 2 + 0.14 + b * 0.14, (h / 4) * s + 0.04 + 0.11 + (b % 3) * 0.02, 0.02, g, false, false);
    }
    if (id) { const swap = Math.abs(Math.sin(rot)) > 0.7; solid(x, z, swap ? d : w, swap ? w : d, y, h, id); }
    return g;
  };
  const sheetLine = (x1, x2, z, y, len, col, yTop, opacity = 0.92) => {
    const rope = H.box(Math.abs(x2 - x1), 0.018, 0.018, new THREE.MeshStandardMaterial({ color: 0x1c1812, roughness: 1 }), (x1 + x2) / 2, yTop, z, root, false, false);
    void rope;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, yTop - y - 0.15), new THREE.MeshStandardMaterial({ map: cloneTiled(fabricTexture(col, 'plain'), 1.5, 2), roughness: 1, side: THREE.DoubleSide, transparent: opacity < 1, opacity }));
    m.position.set((x1 + x2) / 2, (yTop + y) / 2 - 0.05, z); m.castShadow = true; root.add(m);
    // torn ragged bottom edge
    for (let i = 0; i < 3; i++) { const t = H.box(len * 0.18, 0.22 + (i % 2) * 0.1, 0.01, new THREE.MeshStandardMaterial({ color: 0x2a2822, roughness: 1, side: THREE.DoubleSide }), (x1 + x2) / 2 - len * 0.3 + i * len * 0.3, y + 0.02, z, root, false, false); t.rotation.z = (i - 1) * 0.3; }
  };
  const y0 = 0, y1 = 3.2, yb = -3.0;

  // ================================================================== FOYER
  rug(0.3, 5.3, y0, 3.0, 4.6, '#3c2622', 'floral');
  paint(0, 4.36, 1.98, 3.0, -Math.PI / 2, 0.72, 0.88);
  paint(1, 4.36, 1.98, 6.35, -Math.PI / 2, 0.62, 0.82);
  deadPlant(3.8, 0, 2.05, 0.9);
  // coat stand by the door
  { const g = new THREE.Group(); g.position.set(2.5, 0, 7.95); root.add(g); const wood = H.wood('dark');
    H.box(0.07, 1.8, 0.07, wood, 0, 0.9, 0, g); H.box(0.55, 0.06, 0.08, wood, 0, 1.72, 0, g); H.box(0.08, 0.06, 0.55, wood, 0, 1.72, 0, g);
    const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.24, 1.15, 9), new THREE.MeshStandardMaterial({ color: 0x1a1714, roughness: 1 })); coat.position.set(0.18, 1.08, 0.06); coat.castShadow = true; g.add(coat);
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.03, 12), new THREE.MeshStandardMaterial({ color: 0x14120f, roughness: 1 })); hat.position.set(-0.2, 1.76, 0); g.add(hat);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.14, 12), hat.material); crown.position.set(-0.2, 1.84, 0); g.add(crown);
    solid(2.5, 7.95, 0.3, 0.3, 0, 1.8, 'coatstand');
  }
  // staircase-side portrait (north wall, east of the pantry arch)
  paint(2, 2.1, 2.02, 1.62, 0, 0.6, 0.8);

  // ================================================================== LIVING
  sofa(-6.4, 8.33, y0, Math.PI, 2.5, 0.95, '#3c2f38', 'sofa');
  table(-6.4, 6.75, y0, 1.2, 0.62, 0.42, 'coffee_table', 'old');
  // books and dead candle on coffee table
  H.box(0.26, 0.045, 0.2, new THREE.MeshStandardMaterial({ color: 0x2a211a, roughness: 1 }), -6.62, 0.445, 6.75, root, false, false).rotation.y = 0.3;
  H.box(0.22, 0.04, 0.17, new THREE.MeshStandardMaterial({ color: 0x30362a, roughness: 1 }), -6.61, 0.49, 6.77, root, false, false).rotation.y = -0.2;
  { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.16, 8), new THREE.MeshStandardMaterial({ color: 0xb8ad94, roughness: 0.8 })); c.position.set(-6.02, 0.51, 6.7); root.add(c); }
  { const g = new THREE.Group(); g.position.set(-8.55, 0, 6.55); g.rotation.y = 0.55; root.add(g);
    const fab = fabricMat('#33272c', 'stripes', 1.5, 1.5);
    H.box(0.85, 0.22, 0.8, fab, 0, 0.32, 0, g); H.box(0.85, 0.62, 0.18, fab, 0, 0.66, -0.32, g);
    H.box(0.16, 0.45, 0.8, fab, -0.36, 0.5, 0, g); H.box(0.16, 0.45, 0.8, fab, 0.36, 0.5, 0, g);
    for (const sx of [-0.34, 0.34]) for (const sz of [-0.32, 0.32]) H.box(0.07, 0.14, 0.07, H.wood('dark'), sx, 0.07, sz, g);
    addSolid(-8.55 - 0.42, -8.55 + 0.42, 6.55 - 0.42, 6.55 + 0.42, 0, 0.9, 'armchair');
  }
  // fireplace on west wall
  { const g = new THREE.Group(); g.position.set(-11.75, 0, 5.1); root.add(g);
    const brick = new THREE.MeshStandardMaterial({ map: cloneTiled(metalTexture('rust'), 2, 2), color: 0x8a6a58, roughness: 0.95 });
    H.box(0.36, 1.35, 1.8, brick, 0, 0.675, 0, g); H.box(0.5, 0.1, 2.05, H.wood('dark'), 0.02, 1.38, 0, g);
    H.box(0.05, 0.85, 0.9, new THREE.MeshStandardMaterial({ color: 0x080706, roughness: 1 }), 0.19, 0.5, 0, g, false, false);
    for (let i = 0; i < 3; i++) H.box(0.07, 0.07, 0.5, H.wood('old'), 0.22, 0.12 + i * 0.05, -0.1 + i * 0.1, g).rotation.x = 0.2 * i;
    solid(-11.58, 5.1, 0.5, 2.0, 0, 1.4, 'fireplace');
    const mirror = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 1.0), new THREE.MeshStandardMaterial({ color: 0x1c2226, roughness: 0.15, metalness: 0.7 })); mirror.rotation.y = Math.PI / 2; mirror.position.set(0.2, 2.05, 0); g.add(mirror);
    H.box(0.06, 1.14, 0.99, H.wood('dark'), 0.18, 2.05, 0, g);
  }
  chair(-9.9, 2.7, y0, 0.9, 'brokenchair', true);
  // torn curtains on south window
  { const m = fabricMat('#2a2420', 'plain', 1, 2); H.box(0.55, 1.7, 0.06, m, -9.2, 1.7, 8.82, root, false, false); H.box(0.55, 1.7, 0.06, m, -7.9, 1.7, 8.82, root, false, false); }
  paint(3, -4.62, 2.05, 3.4, -Math.PI / 2, 0.55, 0.72);

  // ================================================================== DINING
  rug(8.5, 5.0, y0, 2.9, 3.6, '#2a3430', 'floral');
  table(8.5, 5.0, y0, 1.6, 2.3, 0.78, 'dining_table');
  chair(7.45, 4.2, y0, Math.PI / 2, 'dchair1'); chair(7.45, 5.8, y0, Math.PI / 2, 'dchair2');
  chair(9.55, 4.2, y0, -Math.PI / 2, 'dchair3'); chair(9.55, 5.8, y0, -Math.PI / 2, 'dchair4');
  // candelabra + plates on table
  for (const sx of [-0.42, 0.42]) for (const sz of [-0.62, 0.0, 0.62]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.025, 14), new THREE.MeshStandardMaterial({ color: 0x9a958a, roughness: 0.5 })); p.position.set(8.5 + sx, 0.8, 5.0 + sz); root.add(p);
  }
  { const g = new THREE.Group(); g.position.set(8.5, 0.78, 5.0); root.add(g);
    const brass = H.brass(); const base = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 0.06, 10), brass); base.position.y = 0.03; g.add(base);
    for (const [dx, dz, hh] of [[0, 0, 0.34], [0.13, 0.05, 0.26], [-0.12, -0.06, 0.24], [0.03, -0.14, 0.28]]) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, hh, 8), brass); st.position.set(dx, 0.06 + hh / 2, dz); g.add(st);
      const cd = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.14, 8), new THREE.MeshStandardMaterial({ color: 0xb0a48a, roughness: 0.8 })); cd.position.set(dx, 0.06 + hh + 0.07, dz); g.add(cd);
    }
  }
  paint(4, 10.75, 2.05, 8.82, Math.PI, 0.8, 0.85);
  // side decor near south-west corner
  deadPlant(5.15, 0, 8.35, 0.8);

  // ================================================================== KITCHEN
  // counter run along west wall
  { const g = new THREE.Group(); g.position.set(3.47, 0, -3.9); root.add(g);
    H.box(0.62, 0.86, 4.1, H.wood('old'), 0, 0.43, 0, g); H.box(0.7, 0.06, 4.2, H.wood('dark'), 0.01, 0.89, 0, g);
    for (let i = 0; i < 4; i++) { H.box(0.03, 0.66, 0.86, H.wood('dark'), 0.32, 0.45, -1.5 + i * 1.0, g, false, false); const kn = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), H.brass()); kn.position.set(0.35, 0.62, -1.5 + i * 1.0 + 0.3); g.add(kn); }
    // sink basin + faucet
    H.box(0.42, 0.04, 0.62, new THREE.MeshStandardMaterial({ color: 0x17191a, roughness: 0.4, metalness: 0.5 }), 0.02, 0.925, 0.9, g, false, false);
    const f1 = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.3, 8), H.darkMetal()); f1.position.set(-0.22, 1.05, 0.9); g.add(f1);
    const f2 = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.2, 8), H.darkMetal()); f2.rotation.z = Math.PI / 2; f2.position.set(-0.13, 1.2, 0.9); g.add(f2);
    solid(3.47, -3.9, 0.64, 4.1, 0, 0.95, 'kcounter');
    // upper cabinets on wall
    H.box(0.3, 0.72, 3.6, H.wood('old'), -0.28, 1.95, 0.1, g); H.box(0.33, 0.05, 3.7, H.wood('dark'), -0.27, 1.58, 0.1, g);
    for (let i = 0; i < 5; i++) H.box(0.025, 0.6, 0.64, H.wood('dark'), -0.12, 1.95, -1.3 + i * 0.72, g, false, false);
  }
  // jars and bottles on counter
  for (let i = 0; i < 5; i++) { const j = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.16 + (i % 2) * 0.05, 8), new THREE.MeshStandardMaterial({ color: [0x3a3324, 0x2c2f24, 0x40302a][i % 3], roughness: 0.4 })); j.position.set(3.38 + (i % 2) * 0.14, 1.03, -5.55 + i * 0.34); root.add(j); }
  // island
  { const g = new THREE.Group(); g.position.set(7.0, 0, -3.8); root.add(g);
    H.box(1.4, 0.82, 0.8, H.wood('old'), 0, 0.41, 0, g); H.box(1.55, 0.07, 0.95, H.wood('dark'), 0, 0.855, 0, g);
    for (const sx of [-0.55, 0.55]) for (const sz of [-0.3, 0.3]) H.box(0.08, 0.82, 0.08, H.wood('dark'), sx, 0.41, sz, g);
    H.box(0.42, 0.03, 0.28, H.wood('dark'), -0.2, 0.905, 0.1, g).rotation.y = 0.3; // cutting board
    const knife = H.box(0.24, 0.012, 0.03, H.darkMetal(), -0.15, 0.925, 0.12, g); knife.rotation.y = -0.4;
    solid(7.0, -3.8, 1.55, 0.95, 0, 0.9, 'kisland');
  }
  // stove on east wall
  { const g = new THREE.Group(); g.position.set(11.42, 0, -1.2); root.add(g);
    H.box(0.74, 0.9, 0.74, H.darkMetal(), 0, 0.45, 0, g); H.box(0.78, 0.05, 0.78, new THREE.MeshStandardMaterial({ color: 0x1b1c1d, roughness: 0.5, metalness: 0.4 }), 0, 0.92, 0, g);
    for (const [dx, dz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.025, 12), new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: 0.8 })); b.position.set(dx, 0.955, dz); g.add(b); }
    H.box(0.6, 0.42, 0.05, H.wood('old'), 0, 0.5, 0.38, g); H.box(0.56, 0.04, 0.04, H.brass(), 0, 0.74, 0.42, g);
    // pot
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.13, 0.16, 12), H.darkMetal()); pot.position.set(-0.18, 1.04, -0.18); pot.castShadow = true; g.add(pot);
    solid(11.42, -1.2, 0.8, 0.8, 0, 0.95, 'kstove');
  }
  // hanging pots from ceiling above island
  { const bar = H.box(0.025, 0.025, 1.3, H.darkMetal(), 7.0, 2.75, -3.8, root, false, false); void bar;
    for (let i = 0; i < 4; i++) { const ch = H.box(0.015, 0.45 + (i % 2) * 0.15, 0.015, H.darkMetal(), 7.0, 2.5 - (i % 2) * 0.07, -4.3 + i * 0.32, root, false, false); void ch;
      const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.05, 12), H.darkMetal()); pan.position.set(7.0, 2.25 - (i % 2) * 0.14, -4.3 + i * 0.32); root.add(pan); }
  }
  // kitchen table against south-east corner
  table(10.45, 1.0, y0, 0.9, 0.7, 0.74, 'ktable', 'old');
  deadPlant(10.1, 0.76, 1.0, 0.55);
  paint(5, 4.7, 2.0, -8.82, 0, 0.6, 0.7);

  // ================================================================== PANTRY
  // hanging herbs & dried goods from ceiling in north walkway
  for (let i = 0; i < 6; i++) {
    const x = -0.72 + i * 0.29, z = -4.0 - (i % 2) * 0.5;
    H.box(0.012, 0.55, 0.012, new THREE.MeshStandardMaterial({ color: 0x2a2418, roughness: 1 }), x, 2.85, z, root, false, false);
    const herb = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.32, 6), new THREE.MeshStandardMaterial({ color: [0x2f2c1c, 0x3a3020, 0x24261a][i % 3], roughness: 1 })); herb.position.set(x, 2.45, z); herb.rotation.x = Math.PI; root.add(herb);
  }
  // wall shelves decor along pantry south area
  shelfUnit(2.72, 1.05, y0, -Math.PI / 2, 0.7, 1.6, 0.26, null);
  // sacks
  for (const [sx, sz] of [[-2.35, 1.22], [-2.12, 1.3]]) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.2, 9, 7), fabricMat('#5a5040', 'plain', 1, 1)); s.scale.set(1, 0.85, 1); s.position.set(sx, 0.17, sz); s.castShadow = true; root.add(s); }

  // ================================================================== LAUNDRY
  // twin wash tubs with wringers along north wall
  for (const tx of [-6.6, -5.5]) {
    const g = new THREE.Group(); g.position.set(tx, 0, -2.55); root.add(g);
    H.box(0.9, 0.62, 0.66, H.wood('old'), 0, 0.5, 0, g);
    H.box(0.82, 0.08, 0.58, new THREE.MeshStandardMaterial({ color: 0x1a1c1b, roughness: 0.3, metalness: 0.2 }), 0, 0.82, 0, g, false, false);
    for (const sx of [-0.38, 0.38]) for (const sz of [-0.26, 0.26]) H.box(0.07, 0.2, 0.07, H.wood('dark'), sx, 0.1, sz, g);
    // wringer rollers
    for (const dz of [-0.05, 0.05]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.62, 10), H.wood('dark')); r.rotation.z = Math.PI / 2; r.position.set(0, 1.0, dz); g.add(r); }
    H.box(0.06, 0.34, 0.04, H.darkMetal(), 0.36, 1.12, 0, g); H.box(0.06, 0.34, 0.04, H.darkMetal(), -0.36, 1.12, 0, g);
    solid(tx, -2.55, 0.92, 0.68, 0, 0.95, 'washtub' + tx);
  }
  sheetLine(-11.3, -7.9, 0.15, 1.0, 1.7, '#8a867c', 2.72);
  sheetLine(-11.3, -7.9, 0.7, 1.0, 1.3, '#5a564e', 2.72, 0.9);
  // laundry line prop: second line crossing
  sheetLine(-7.0, -4.3, 1.0, 1.15, 1.2, '#767066', 2.72, 0.9);
  paint(6, -4.0, 2.0, -2.88, 0, 0.55, 0.68);

  // ================================================================== STORE
  shelfUnit(-11.6, -6.0, y0, Math.PI / 2, 1.8, 2.0, 0.46, 'storeshelf');
  barrel(-9.6, -4.2, y0, 0.34, 0.95, 'barrel1');
  barrel(-7.9, -6.5, y0, 0.32, 0.9, 'barrel2');
  // stacked crates decor
  { const g = new THREE.Group(); g.position.set(-5.0, 0, -6.2); root.add(g); H.box(0.5, 0.42, 0.46, H.wood('old'), 0, 0.21, 0, g); H.box(0.42, 0.36, 0.4, H.wood('old'), 0.06, 0.6, 0.02, g).rotation.y = 0.25; solid(-5.0, -6.2, 0.55, 0.5, 0, 0.8, 'storecrate2'); }
  paint(7, -4.4, 2.0, -8.82, 0, 0.6, 0.7);
  // hanging chains from ceiling
  for (const [cx, cz] of [[-4.6, -4.4], [-6.3, -3.8]]) H.box(0.025, 1.0, 0.025, H.darkMetal(), cx, 2.65, cz, root, false, false);

  // ================================================================== YARD
  // shed at north-west
  { const g = new THREE.Group(); g.position.set(1.65, 0, -17.87); root.add(g);
    const wood = H.wood('dark'), wood2 = H.wood('old');
    H.box(2.3, 0.1, 2.3, wood2, 1.12, 2.42, 1.12, g); // roof slab (positioned z center 1.12 from north wall)
    const roof = H.box(2.6, 0.08, 2.6, new THREE.MeshStandardMaterial({ color: 0x23211d, roughness: 0.95 }), 1.15, 2.5, 1.14, g); roof.rotation.z = 0.08;
    H.box(0.12, 2.4, 0.12, wood, 2.2, 1.2, 2.22, g); H.box(0.12, 2.4, 0.12, wood, 0.1, 1.2, 2.22, g);
    H.box(0.1, 2.3, 1.3, wood2, 2.22, 1.15, 0.65, g); // side wall east
    H.box(2.3, 0.1, 0.1, wood, 1.12, 2.36, 2.22, g);
    // shelf of pots inside
    H.box(0.7, 0.05, 0.3, wood, 0.6, 1.3, 0.2, g); H.box(0.7, 0.05, 0.3, wood, 0.6, 1.75, 0.2, g);
    for (let i = 0; i < 3; i++) { const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.16, 9), H.rustMetal()); pot.position.set(0.4 + i * 0.22, 1.42, 0.22); g.add(pot); }
    // hanging tools
    H.box(0.03, 0.5, 0.03, wood, 1.4, 1.9, 0.12, g); H.box(0.16, 0.05, 0.03, H.rustMetal(), 1.4, 1.64, 0.12, g);
    solid(3.9, -17.2, 0.14, 1.3, 0, 2.4, 'shed_eastwall');
    solid(3.88, -15.65, 0.12, 0.12, 0, 2.4, 'shed_post1');
    solid(1.75, -15.65, 0.12, 0.12, 0, 2.4, 'shed_post2');
  }
  // well at (10.2,-10.5), in the north-east corner of the yard
  { const g = new THREE.Group(); g.position.set(10.2, 0, -10.5); root.add(g);
    const stone = new THREE.MeshStandardMaterial({ color: 0x55544c, roughness: 0.98 });
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.86, 0.86, 16, 1, true), stone); ring.position.y = 0.43; ring.castShadow = true; ring.receiveShadow = true; g.add(ring);
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.86, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0x2c2c28, roughness: 1, side: THREE.BackSide })); inner.position.y = 0.43; g.add(inner);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.1, 8, 18), stone); rim.rotation.x = Math.PI / 2; rim.position.y = 0.86; g.add(rim);
    const water = new THREE.Mesh(new THREE.CircleGeometry(0.66, 18), new THREE.MeshStandardMaterial({ color: 0x070b0c, roughness: 0.1, metalness: 0.5 })); water.rotation.x = -Math.PI / 2; water.position.y = 0.55; g.add(water);
    for (const sx of [-0.88, 0.88]) H.box(0.11, 2.5, 0.11, H.wood('dark'), sx, 1.25, 0, g);
    H.box(2.0, 0.09, 0.09, H.wood('dark'), 0, 2.45, 0, g);
    const roofA = H.box(1.25, 0.07, 1.7, new THREE.MeshStandardMaterial({ color: 0x26231f, roughness: 0.95 }), -0.42, 2.68, 0, g); roofA.rotation.z = 0.5;
    const roofB = H.box(1.25, 0.07, 1.7, roofA.material, 0.42, 2.68, 0, g); roofB.rotation.z = -0.5;
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 8), H.wood('old')); axle.rotation.z = Math.PI / 2; axle.position.y = 2.3; g.add(axle);
    H.box(0.015, 1.2, 0.015, new THREE.MeshStandardMaterial({ color: 0x3a3226, roughness: 1 }), 0.35, 1.72, 0, g);
    H.box(0.02, 1.0, 0.02, H.darkMetal(), -0.3, 1.82, 0.05, g).rotation.z = 0.5;
    solid(10.2, -10.5, 1.85, 1.85, 0, 0.9, 'well');
  }
  // dead tree
  { const g = new THREE.Group(); g.position.set(3.2, 0, -12.2); root.add(g);
    const bark = new THREE.MeshStandardMaterial({ color: 0x1d1913, roughness: 1 });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 2.6, 9), bark); trunk.position.y = 1.3; trunk.castShadow = true; g.add(trunk);
    const mkBranch = (x1, y1, z1, x2, y2, z2, th) => { const a = new THREE.Vector3(x1, y1, z1), b = new THREE.Vector3(x2, y2, z2); const d = b.clone().sub(a); const m = new THREE.Mesh(new THREE.CylinderGeometry(th * 0.6, th, d.length(), 6), bark); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); m.castShadow = true; g.add(m); };
    mkBranch(0, 2.3, 0, 1.0, 3.5, 0.3, 0.11); mkBranch(0, 2.5, 0, -1.1, 3.6, -0.4, 0.1); mkBranch(0, 2.0, 0, 0.7, 2.8, -0.7, 0.08);
    mkBranch(1.0, 3.5, 0.3, 1.7, 4.1, 0.1, 0.05); mkBranch(1.0, 3.5, 0.3, 1.1, 4.3, 0.8, 0.045); mkBranch(-1.1, 3.6, -0.4, -1.8, 4.2, -0.1, 0.05); mkBranch(-1.1, 3.6, -0.4, -1.2, 4.4, -0.9, 0.045);
    mkBranch(0.7, 2.8, -0.7, 1.3, 3.0, -1.2, 0.04); mkBranch(0, 2.6, 0, 0.2, 4.2, -0.2, 0.07);
    solid(3.2, -12.2, 0.5, 0.5, 0, 2.2, 'deadtree');
  }
  // gravestones
  for (const [gx, gz, gr] of [[9.9, -16.5, 0.15], [10.95, -16.8, -0.2], [4.6, -14.0, 0.1]]) {
    const s = H.box(0.5, 0.72, 0.14, new THREE.MeshStandardMaterial({ color: 0x4a4a45, roughness: 0.98 }), gx, 0.34, gz, root, true, true); s.rotation.y = gr; s.rotation.z = 0.06;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.14, 12), s.material); top.rotation.x = Math.PI / 2; top.rotation.z = Math.PI / 2; top.position.set(gx, 0.7, gz); root.add(top);
    solid(gx, gz, 0.52, 0.3, 0, 0.85, 'grave' + gx);
  }
  // raised garden bed along east wall
  { const bed = H.box(0.65, 0.26, 2.8, H.wood('old'), 11.52, 0.13, -14.4, root, true, true); void bed;
    solid(11.52, -14.4, 0.65, 2.8, 0, 0.3, 'gardenbed');
    for (let i = 0; i < 6; i++) { const st = H.box(0.02, 0.32 + (i % 3) * 0.08, 0.02, new THREE.MeshStandardMaterial({ color: 0x2a2a1c, roughness: 1 }), 11.37 + (i % 2) * 0.25, 0.42, -15.5 + i * 0.42, root, false, false); st.rotation.z = (i % 2 ? 1 : -1) * 0.2; }
  }
  // locked yard gate on north wall (decor)
  { const g = new THREE.Group(); g.position.set(8.4, 0, -17.84); root.add(g);
    for (let i = 0; i < 7; i++) H.box(0.11, 1.7, 0.05, H.wood('old'), -0.6 + i * 0.2, 0.9, 0, g);
    H.box(1.5, 0.09, 0.06, H.rustMetal(), 0, 1.25, 0.03, g); H.box(1.5, 0.09, 0.06, H.rustMetal(), 0, 0.55, 0.03, g);
    const lock = H.box(0.14, 0.18, 0.08, H.rustMetal(), 0.1, 0.9, 0.06, g);
  }

  // ================================================================== LANDING
  rug(0.9, 4.9, y1, 1.9, 4.8, '#3d2a2a', 'stripes');
  table(3.58, 6.9, y1, 0.4, 0.95, 0.8, 'landingtable', 'old');
  deadPlant(3.58, y1 + 0.8, 6.6, 0.6);
  paint(1, 4.36, y1 + 1.8, 2.9, -Math.PI / 2, 0.62, 0.84);
  paint(2, 4.36, y1 + 1.8, 3.75, -Math.PI / 2, 0.5, 0.68);
  paint(0, -4.36, y1 + 1.85, 5.2, Math.PI / 2, 0.72, 0.94);
  paint(3, -4.36, y1 + 1.85, 6.5, Math.PI / 2, 0.56, 0.72);
  paint(4, 1.4, y1 + 1.85, 8.82, Math.PI, 0.6, 0.78);
  // small dead plant near the back-landing arch
  deadPlant(3.8, y1, 2.1, 0.75);

  // ================================================================== MASTER
  rug(-7.6, 5.0, y1, 2.8, 2.6, '#2f2a38', 'floral');
  { const g = new THREE.Group(); g.position.set(-4.95, y1, 6.6); root.add(g);
    H.box(0.95, 0.05, 0.44, H.wood('dark'), 0, 0.76, 0, g); H.box(0.9, 0.14, 0.38, H.wood('old'), 0, 0.66, 0, g);
    for (const sx of [-0.4, 0.4]) for (const sz of [-0.16, 0.16]) H.box(0.055, 0.74, 0.055, H.wood('dark'), sx, 0.37, sz, g);
    solid(-4.95, 6.6, 0.95, 0.44, y1, 0.8, 'vanity');
    const mir = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.95), new THREE.MeshStandardMaterial({ color: 0x1d2529, roughness: 0.12, metalness: 0.7 })); mir.position.set(0, 1.55, -0.2); g.add(mir);
    H.box(0.86, 1.1, 0.06, H.wood('dark'), 0, 1.55, -0.24, g);
    const brush = H.box(0.05, 0.04, 0.16, H.wood('old'), 0.2, 0.81, 0.02, g); brush.rotation.y = 0.5;
  }
  paint(1, -11.86, y1 + 1.95, 6.3, Math.PI / 2, 0.62, 0.84);
  paint(5, -4.1, y1 + 2.0, 8.82, Math.PI, 0.55, 0.7);
  deadPlant(-4.05, y1, 8.4, 0.8);

  // ================================================================== GUEST
  rug(-6.6, -3.6, y1, 2.6, 2.6, '#333a2e', 'floral');
  { const g = new THREE.Group(); g.position.set(-3.95, y1, -3.9); g.rotation.y = -0.6; root.add(g);
    const fab = fabricMat('#2e3328', 'stripes', 1.5, 1.5);
    H.box(0.85, 0.22, 0.8, fab, 0, 0.32, 0, g); H.box(0.85, 0.62, 0.18, fab, 0, 0.66, -0.32, g);
    H.box(0.16, 0.45, 0.8, fab, -0.36, 0.5, 0, g); H.box(0.16, 0.45, 0.8, fab, 0.36, 0.5, 0, g);
    for (const sx of [-0.34, 0.34]) for (const sz of [-0.32, 0.32]) H.box(0.07, 0.14, 0.07, H.wood('dark'), sx, 0.07, sz, g);
    solid(-3.95, -3.9, 0.85, 0.85, y1, 0.9, 'guestchair');
  }
  // luggage & trunk decor
  { const g = new THREE.Group(); g.position.set(-3.6, y1, -7.1); g.rotation.y = 0.3; root.add(g);
    H.box(0.75, 0.42, 0.48, H.wood('old'), 0, 0.21, 0, g); H.box(0.78, 0.07, 0.51, H.wood('dark'), 0, 0.43, 0, g);
    for (const sx of [-0.26, 0.26]) H.box(0.07, 0.44, 0.5, H.rustMetal(), sx, 0.22, 0, g);
    solid(-3.6, -7.1, 0.8, 0.6, y1, 0.5, 'guestluggage');
  }
  paint(2, -11.86, y1 + 1.95, -5.2, Math.PI / 2, 0.62, 0.84);
  paint(3, -10.4, y1 + 1.95, -8.82, 0, 0.6, 0.8);
  sheetLine(-10.4, -7.4, 0.15, 3.8, 1.4, '#6c6a62', y1 + 2.85, 0.92);

  // ================================================================== CHILD
  rug(6.3, 5.6, y1, 2.4, 2.4, '#3b3a4a', 'floral');
  table(5.0, 4.7, y1, 0.9, 0.5, 0.7, 'childdesk', 'old');
  // child's chair tipped over
  { const g = new THREE.Group(); g.position.set(5.0, y1 + 0.22, 4.15); g.rotation.set(0.3, 0.5, 1.45); root.add(g);
    const wood = H.wood('dark'); H.box(0.4, 0.05, 0.4, wood, 0, 0.44, 0, g); H.box(0.38, 0.46, 0.045, wood, 0, 0.72, -0.18, g);
    for (const sx of [-0.17, 0.17]) for (const sz of [-0.17, 0.17]) H.box(0.04, 0.44, 0.04, wood, sx, 0.22, sz, g);
  }
  // toys on floor
  for (const [tx, tz, tc, tr] of [[6.4, 5.5, 0x5a3a2a, 0.4], [6.8, 5.1, 0x2e3c48, 1.2], [6.0, 5.3, 0x4a3a20, 2.1]]) {
    const b = H.box(0.14, 0.14, 0.14, new THREE.MeshStandardMaterial({ color: tc, roughness: 0.9 }), tx, y1 + 0.07, tz, root, true, true); b.rotation.y = tr;
  }
  // rocking horse
  { const g = new THREE.Group(); g.position.set(5.3, y1, 2.6); g.rotation.y = 0.5; root.add(g);
    const wood = H.wood('old'); const body = H.box(0.7, 0.28, 0.22, wood, 0, 0.72, 0, g);
    H.box(0.2, 0.34, 0.18, wood, 0.36, 0.92, 0, g).rotation.z = -0.35; H.box(0.22, 0.16, 0.16, wood, 0.5, 1.06, 0, g);
    for (const sx of [-0.24, 0.24]) { H.box(0.07, 0.36, 0.07, wood, sx, 0.5, 0.08, g).rotation.x = 0.2; H.box(0.07, 0.36, 0.07, wood, sx, 0.5, -0.08, g).rotation.x = -0.2; }
    const rock = H.box(0.95, 0.06, 0.07, wood, 0, 0.26, 0, g); rock.rotation.z = 0.02;
    const mane = H.box(0.08, 0.3, 0.2, new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: 1 }), 0.28, 0.95, 0, g); mane.rotation.z = -0.35;
    void body;
  }
  // crayon drawings on wall
  for (let i = 0; i < 4; i++) { const d = H.box(0.32, 0.42, 0.01, new THREE.MeshStandardMaterial({ map: paintingTexture(i + 7), roughness: 0.9 }), 7.2 + i * 0.38, y1 + 1.45 + (i % 2) * 0.14, 8.82, root, false, false); d.rotation.z = (i % 2 ? 1 : -1) * 0.06; }
  paint(0, 4.62, y1 + 1.9, 7.0, -Math.PI / 2, 0.5, 0.66);

  // ================================================================== BACK LANDING
  rug(-0.8, -4.2, y1, 1.2, 4.4, '#3a2f2c', 'stripes');
  { const g = new THREE.Group(); g.position.set(-2.55, y1, -6.2); root.add(g);
    H.box(0.5, 0.58, 0.48, fabricMat('#5a4d38', 'stripes', 1, 1), 0, 0.29, 0, g);
    const lid = H.box(0.54, 0.05, 0.52, H.wood('old'), 0, 0.6, 0, g); lid.rotation.x = -0.5; lid.position.z = -0.1; lid.position.y = 0.68;
    solid(-2.55, -6.2, 0.54, 0.52, y1, 0.7, 'hamper');
  }
  paint(5, 1.3, y1 + 1.85, -8.82, 0, 0.66, 0.86);
  paint(6, -0.4, y1 + 1.85, -8.82, 0, 0.5, 0.66);
  // attic ladder hatch on ceiling
  H.box(0.8, 0.04, 0.9, H.wood('old'), -1.2, y1 + 2.95, 0.2, root, false, false);

  // ================================================================== STUDY
  rug(5.6, -6.0, y1, 3.0, 2.3, '#3f2c26', 'floral');
  chair(6.4, -7.62, y1, Math.PI, 'studychair');
  shelfUnit(11.72, -5.6, y1, -Math.PI / 2, 1.4, 2.15, 0.34, 'studybookcase');
  { const g = new THREE.Group(); g.position.set(4.1, y1, -3.75); g.rotation.y = 0.4; root.add(g);
    H.box(0.5, 0.52, 0.5, H.wood('old'), 0, 0.26, 0, g); H.box(0.4, 0.3, 0.4, H.wood('old'), 0.05, 0.62, 0.02, g).rotation.y = 0.3;
    solid(4.1, -3.75, 0.55, 0.55, y1, 0.8, 'studycrates');
  }
  // globe on stand
  { const g = new THREE.Group(); g.position.set(10.9, y1, -4.3); root.add(g);
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.16, 0.75, 8), H.wood('dark')); st.position.y = 0.38; g.add(st);
    const gl = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), new THREE.MeshStandardMaterial({ color: 0x4a4030, roughness: 0.8 })); gl.position.y = 0.95; gl.castShadow = true; g.add(gl);
    solid(10.9, -4.3, 0.35, 0.35, y1, 1.1, 'globe');
  }
  paint(1, 8.0, y1 + 1.9, -8.82, 0, 0.7, 0.9);
  paint(2, 9.3, y1 + 1.9, -8.82, 0, 0.55, 0.72);
  // scattered papers
  for (let i = 0; i < 6; i++) { const p = H.box(0.22, 0.006, 0.3, new THREE.MeshStandardMaterial({ color: 0x8f8874, roughness: 1 }), 5.2 + (i * 0.37) % 1.8, y1 + 0.02, -5.4 - (i * 0.53) % 1.4, root, false, false); p.rotation.y = i * 0.7; }

  // ================================================================== BATH
  // bathtub along north wall
  { const g = new THREE.Group(); g.position.set(10.95, y1, -0.7); root.add(g);
    const enamel = new THREE.MeshStandardMaterial({ color: 0xb8b6ac, roughness: 0.35, metalness: 0.1 });
    H.box(1.7, 0.58, 0.78, enamel, 0, 0.42, 0, g);
    H.box(1.5, 0.06, 0.6, new THREE.MeshStandardMaterial({ color: 0x1c1f1d, roughness: 0.2, metalness: 0.3 }), 0, 0.7, 0, g, false, false);
    for (const sx of [-0.72, 0.72]) for (const sz of [-0.3, 0.3]) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), H.brass()); f.position.set(sx, 0.09, sz); g.add(f); }
    const f1 = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 8), H.brass()); f1.position.set(-0.78, 0.82, 0); g.add(f1);
    H.box(0.08, 0.14, 0.08, H.brass(), -0.78, 0.74, 0, g);
    solid(10.95, -0.7, 1.72, 0.8, y1, 0.75, 'bathtub');
  }
  // sink & mirror on west wall
  { const g = new THREE.Group(); g.position.set(4.82, y1, -0.55); root.add(g);
    const enamel = new THREE.MeshStandardMaterial({ color: 0xb2b0a6, roughness: 0.35 });
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.72, 8), enamel); ped.position.y = 0.36; g.add(ped);
    H.box(0.52, 0.14, 0.42, enamel, 0.06, 0.78, 0, g);
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.16, 6), H.brass()); f.position.set(-0.08, 0.92, 0); g.add(f);
    const mir = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.7), new THREE.MeshStandardMaterial({ color: 0x222a2c, roughness: 0.1, metalness: 0.75 })); mir.rotation.y = Math.PI / 2; mir.position.set(-0.22, 1.55, 0); g.add(mir);
    H.box(0.04, 0.8, 0.6, H.wood('dark'), -0.2, 1.55, 0, g);
    solid(4.82, -0.55, 0.6, 0.44, y1, 0.9, 'sink');
  }
  // toilet at south-east
  { const g = new THREE.Group(); g.position.set(11.45, y1, 0.6); root.add(g);
    const enamel = new THREE.MeshStandardMaterial({ color: 0xa9a79e, roughness: 0.4 });
    H.box(0.42, 0.72, 0.2, enamel, 0.22, 0.52, 0, g); H.box(0.46, 0.4, 0.42, enamel, 0, 0.22, 0, g);
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.19, 0.06, 12), enamel); seat.position.set(0, 0.43, 0.06); g.add(seat);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 12), H.wood('old')); lid.position.set(0.2, 0.9, 0); lid.rotation.z = 1.35; g.add(lid);
    solid(11.45, 0.6, 0.48, 0.5, y1, 0.85, 'toilet');
  }
  // mop bucket + grime
  { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.3, 10), H.rustMetal()); b.position.set(6.1, y1 + 0.15, 1.15); b.castShadow = true; root.add(b);
    const mop = H.box(0.035, 1.25, 0.035, H.wood('old'), 6.2, y1 + 0.75, 1.13, root, false, false); mop.rotation.z = -0.18; }
  H.box(1.2, 0.02, 0.75, new THREE.MeshStandardMaterial({ color: 0x3c3830, roughness: 1 }), 6.6, y1 + 0.02, -2.0, root, false, true);

  // ================================================================== BASEMENT HALL
  rug(0.25, 0.4, yb, 1.8, 2.4, '#332d27', 'stripes');
  // ceiling pipes
  for (const [pz, py, pr] of [[-3.2, yb + 2.72, 0.07], [-3.05, yb + 2.56, 0.045], [0.9, yb + 2.74, 0.06]]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr, 5.2, 8), H.rustMetal()); p.rotation.z = Math.PI / 2; p.position.set(0, py, pz); root.add(p);
  }
  // mop & bucket
  { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.32, 10), H.rustMetal()); b.position.set(2.55, yb + 0.16, 2.45); root.add(b);
    const m = H.box(0.035, 1.3, 0.035, H.wood('old'), 2.45, yb + 0.75, 2.5, root, false, false); m.rotation.z = -0.15; }
  // fuse box on east wall
  H.box(0.12, 0.5, 0.4, H.rustMetal(), 2.88, yb + 1.5, 0.3, root, false, false);
  paint(5, 2.9, yb + 1.85, -1.0, -Math.PI / 2, 0.5, 0.66);

  // ================================================================== BOILER
  { const g = new THREE.Group(); g.position.set(-9.6, yb, -6.4); root.add(g);
    const iron = H.rustMetal();
    H.box(1.65, 2.05, 1.65, iron, 0, 1.025, 0, g);
    H.box(1.8, 0.16, 1.8, H.darkMetal(), 0, 2.1, 0, g);
    // fire door with glowing grate
    H.box(0.1, 0.78, 0.86, H.darkMetal(), 0.86, 0.72, 0, g);
    const glowMat = new THREE.MeshStandardMaterial({ color: 0x1a0a04, emissive: 0xff5a14, emissiveIntensity: 2.2, roughness: 0.6 });
    const grate = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.52), glowMat); grate.rotation.y = Math.PI / 2; grate.position.set(0.92, 0.72, 0); g.add(grate);
    for (let i = 0; i < 4; i++) H.box(0.03, 0.6, 0.05, H.darkMetal(), 0.94, 0.72, -0.24 + i * 0.16, g, false, false);
    // chimney pipe
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.0, 10), iron); pipe.position.set(-0.3, 2.6, -0.3); g.add(pipe);
    const pipe2 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.4, 10), iron); pipe2.rotation.z = Math.PI / 2; pipe2.position.set(-1.9, 1.9, 0.2); g.add(pipe2);
    // pressure gauge
    const gauge = new THREE.Mesh(new THREE.CircleGeometry(0.1, 12), new THREE.MeshStandardMaterial({ color: 0xa89e84, roughness: 0.6 })); gauge.rotation.y = Math.PI / 2; gauge.position.set(0.84, 1.72, 0.45); g.add(gauge);
    solid(-9.6, -6.4, 1.8, 1.8, yb, 2.3, 'furnace');
    H.glowMat = glowMat;
  }
  { const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1.7, 12), H.rustMetal()); wh.position.set(-11.2, yb + 0.85, -8.05); wh.castShadow = true; root.add(wh); solid(-11.2, -8.05, 0.72, 0.72, yb, 1.7, 'waterheater'); }
  // coal pile
  { const coal = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 7), new THREE.MeshStandardMaterial({ color: 0x0e0d0c, roughness: 0.9 })); coal.scale.set(1.3, 0.55, 1); coal.position.set(-6.6, yb + 0.2, -7.2); root.add(coal);
    for (let i = 0; i < 8; i++) { const c = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09 + (i % 3) * 0.03), coal.material); c.position.set(-7.4 + (i * 0.37) % 1.7, yb + 0.14, -7.6 + (i * 0.53) % 0.9); c.rotation.set(i, i * 2, i * 0.5); root.add(c); } }
  chair(-4.3, -6.0, yb, 0.5, 'boilerchair', true);
  for (const [px, pz] of [[-4.4, -6.3], [-4.1, -6.7]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.7, 8), H.rustMetal()); p.position.set(px, yb + 1.6, pz); root.add(p); }
  paint(6, -3.12, yb + 1.85, -4.7, Math.PI / 2, 0.5, 0.66);

  // ================================================================== WORKSHOP
  // pegboard with tools on west wall
  { const g = new THREE.Group(); g.position.set(-11.8, yb + 1.55, 0.9); g.rotation.y = Math.PI / 2; root.add(g);
    H.box(1.5, 1.0, 0.04, H.wood('old'), 0, 0, 0, g);
    for (let i = 0; i < 5; i++) {
      const x = -0.58 + i * 0.28;
      if (i % 2 === 0) { H.box(0.035, 0.42, 0.03, H.wood('dark'), x, 0.02, 0.04, g); H.box(0.16, 0.08, 0.05, H.darkMetal(), x, 0.25, 0.045, g); }
      else { H.box(0.035, 0.3, 0.03, H.wood('dark'), x, 0.04, 0.04, g); H.box(0.13, 0.05, 0.04, H.rustMetal(), x, 0.2, 0.045, g); }
    }
  }
  // table saw
  { const g = new THREE.Group(); g.position.set(-10.4, yb, 0.8); root.add(g);
    H.box(1.0, 0.8, 0.7, H.wood('old'), 0, 0.4, 0, g); H.box(1.06, 0.06, 0.76, H.darkMetal(), 0, 0.83, 0, g);
    const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 16), H.darkMetal()); blade.position.set(0.1, 0.99, 0); g.add(blade);
    H.box(0.5, 0.3, 0.03, H.rustMetal(), 0.1, 0.98, 0.02, g, false, false);
    solid(-10.4, 0.8, 1.06, 0.76, yb, 1.05, 'tablesaw');
  }
  // leaning lumber against the east wall, north of the hall doorway
  for (let i = 0; i < 4; i++) { const p = H.box(0.14, 2.3, 0.045, H.wood('old'), -3.5 + i * 0.16, yb + 1.05, -2.35, root, true, true); p.rotation.x = -0.2; }
  // chains hanging
  for (const [cx, cz] of [[-4.3, -0.6], [-8.3, 2.2]]) { H.box(0.02, 1.3, 0.02, H.darkMetal(), cx, yb + 2.35, cz, root, false, false); const hook = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.018, 5, 10, Math.PI * 1.4), H.darkMetal()); hook.position.set(cx, yb + 1.68, cz); root.add(hook); }
  barrel(-3.75, 2.35, yb, 0.3, 0.8, 'workshopbarrel');
  paint(7, -3.12, yb + 1.9, -1.0, Math.PI / 2, 0.5, 0.66);

  // ================================================================== DRYING ROOM
  for (const [lz, col, op, len, cx] of [[-0.7, '#77736a', 0.95, 1.6, 4.2], [-0.4, '#4a463e', 0.92, 1.1, 6.0], [-1.7, '#6d6a60', 0.94, 1.4, 3.6], [-1.95, '#3c302c', 0.95, 1.0, 6.2], [0.7, '#5c5850', 0.92, 1.5, 4.8], [0.95, '#6e6a5e', 0.9, 1.0, 3.3]]) {
    sheetLine(3.9, 11.0, lz, yb + 1.0, len, col, yb + 2.62, op);
    const sh = root.children[root.children.length - 1];
    void sh;
  }
  // extra sheet nearer the west side
  sheetLine(3.4, 5.6, -1.15, yb + 1.1, 1.3, '#6b675d', yb + 2.62, 0.93);
  // vats (north-west corner)
  for (const [vx, vz, vr, vh, id] of [[4.6, -6.6, 0.46, 0.85, 'vat1'], [6.7, -6.7, 0.44, 0.8, 'vat2']]) {
    const v = new THREE.Mesh(new THREE.CylinderGeometry(vr, vr * 0.86, vh, 14), H.wood('old')); v.position.set(vx, yb + vh / 2, vz); v.castShadow = true; root.add(v);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(vr, 0.035, 6, 16), H.rustMetal()); rim.rotation.x = Math.PI / 2; rim.position.set(vx, yb + vh, vz); root.add(rim);
    const liquid = new THREE.Mesh(new THREE.CircleGeometry(vr * 0.9, 14), new THREE.MeshStandardMaterial({ color: 0x14100c, roughness: 0.15, metalness: 0.3 })); liquid.rotation.x = -Math.PI / 2; liquid.position.set(vx, yb + vh - 0.06, vz); root.add(liquid);
    solid(vx, vz, vr * 1.8, vr * 1.8, yb, vh, id);
  }
  // drying rack frame
  { const g = new THREE.Group(); g.position.set(9.3, yb, -1.2); root.add(g);
    const wood = H.wood('old');
    for (const sx of [-0.65, 0.65]) { H.box(0.07, 1.55, 0.07, wood, sx, 0.775, -0.3, g); H.box(0.07, 1.55, 0.07, wood, sx, 0.775, 0.3, g); }
    for (const sy of [0.5, 0.95, 1.4]) for (const sz of [-0.3, 0.3]) H.box(1.36, 0.05, 0.05, wood, 0, sy, sz, g);
    for (let i = 0; i < 3; i++) { const pelt = H.box(0.32, 0.5, 0.015, fabricMat(['#4a3a2c', '#3a3630', '#2e2a26'][i], 'plain', 1, 1), -0.42 + i * 0.42, 0.92, 0.33, g, false, false); pelt.rotation.z = (i - 1) * 0.05; }
    solid(9.3, -1.2, 1.4, 0.7, yb, 1.6, 'dryingrack');
  }
  // drain
  { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 14), H.darkMetal()); d.position.set(10.2, yb + 0.012, -4.6); root.add(d); }
  paint(0, 7.0, yb + 1.9, -8.82, 0, 0.55, 0.7);

  // ================================================================== COLD STORAGE
  // hanging meat hooks
  for (const [hx, hz, hh] of [[-5.4, 4.6, 1.3], [-6.4, 5.8, 1.1], [-4.5, 6.2, 1.45], [-7.4, 4.9, 0.95]]) {
    H.box(0.02, hh, 0.02, H.darkMetal(), hx, yb + 2.85 - hh / 2, hz, root, false, false);
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.02, 5, 10, Math.PI * 1.3), H.darkMetal()); hook.position.set(hx, yb + 2.85 - hh, hz); root.add(hook);
    const meat = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.34, 4, 8), new THREE.MeshStandardMaterial({ color: 0x3a1c18, roughness: 0.7 })); meat.position.set(hx, yb + 2.85 - hh - 0.36, hz); meat.castShadow = true; root.add(meat);
  }
  // pallet with crates
  { const g = new THREE.Group(); g.position.set(-7.6, yb, 8.35); root.add(g);
    H.box(1.0, 0.12, 0.8, H.wood('old'), 0, 0.06, 0, g); H.box(0.5, 0.42, 0.5, H.wood('old'), -0.18, 0.33, 0, g); H.box(0.34, 0.3, 0.4, H.wood('dark'), 0.26, 0.27, 0.05, g).rotation.y = 0.3;
    solid(-7.6, 8.35, 1.0, 0.8, yb, 0.56, 'coldpallet');
  }
  barrel(-2.6, 7.9, yb, 0.32, 0.9, 'coldbarrel1');
  barrel(-10.5, 3.6, yb, 0.3, 0.85, 'coldbarrel2');
  // frost patches
  for (const [fx, fz, fr] of [[-5.6, 5.4, 0.8], [-7.6, 6.6, 0.62], [-3.4, 4.4, 0.55]]) { const f = new THREE.Mesh(new THREE.CircleGeometry(fr, 12), new THREE.MeshStandardMaterial({ color: 0x8f9aa0, roughness: 0.6, transparent: true, opacity: 0.28 })); f.rotation.x = -Math.PI / 2; f.position.set(fx, yb + 0.015, fz); root.add(f); }
  paint(1, -0.12, yb + 1.9, 4.5, -Math.PI / 2, 0.5, 0.66);

  // ================================================================== ROOT CELLAR
  // stone well ring in centre
  { const g = new THREE.Group(); g.position.set(5.6, yb, 6.1); root.add(g);
    const stone = new THREE.MeshStandardMaterial({ color: 0x484640, roughness: 0.98 });
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.78, 0.55, 14, 1, true), stone); ring.position.y = 0.275; ring.castShadow = true; g.add(ring);
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.55, 14, 1, true), new THREE.MeshStandardMaterial({ color: 0x24231f, roughness: 1, side: THREE.BackSide })); inner.position.y = 0.275; g.add(inner);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.09, 7, 16), stone); rim.rotation.x = Math.PI / 2; rim.position.y = 0.55; g.add(rim);
    const dark = new THREE.Mesh(new THREE.CircleGeometry(0.58, 14), new THREE.MeshStandardMaterial({ color: 0x050606, roughness: 1 })); dark.rotation.x = -Math.PI / 2; dark.position.y = 0.2; g.add(dark);
    solid(5.6, 6.1, 1.56, 1.56, yb, 0.6, 'rootwell');
  }
  // roots hanging from ceiling and creeping along walls
  { const bark = new THREE.MeshStandardMaterial({ color: 0x2c2218, roughness: 1 });
    const mkRoot = (x1, y1, z1, x2, y2, z2, th) => { const a = new THREE.Vector3(x1, y1, z1), b = new THREE.Vector3(x2, y2, z2); const d = b.clone().sub(a); const m = new THREE.Mesh(new THREE.CylinderGeometry(th * 0.5, th, d.length(), 5), bark); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); root.add(m); };
    for (let i = 0; i < 24; i++) {
      const x = 1.0 + (i * 1.37) % 10.2, z = 3.0 + (i * 0.71) % 5.2, len = 0.7 + (i % 4) * 0.35;
      mkRoot(x, yb + 3.0, z, x + Math.sin(i) * 0.25, yb + 3.0 - len, z + Math.cos(i * 1.7) * 0.2, 0.035 + (i % 3) * 0.015);
      if (i % 2 === 0) mkRoot(x + Math.sin(i) * 0.25, yb + 3.0 - len, z + Math.cos(i * 1.7) * 0.2, x + Math.sin(i) * 0.25 + 0.25, yb + 3.0 - len - 0.4, z + 0.2, 0.02);
    }
    for (let i = 0; i < 7; i++) mkRoot(0.35, yb + 2.9 - i * 0.3, 3.5 + i * 0.75, 0.62, yb + 2.2 - i * 0.3, 4.0 + i * 0.75, 0.05);
  }
  // dirt mounds
  for (const [mx, mz, mr] of [[3.0, 6.9, 0.6], [8.4, 4.2, 0.5], [1.9, 8.0, 0.45]]) { const m = new THREE.Mesh(new THREE.SphereGeometry(mr, 9, 6), new THREE.MeshStandardMaterial({ color: 0x2a251c, roughness: 1 })); m.scale.set(1.2, 0.35, 1); m.position.set(mx, yb + 0.08, mz); m.receiveShadow = true; root.add(m); }
  // support posts
  for (const [px, pz] of [[0.4, 3.4], [11.6, 3.4], [0.4, 8.6], [11.6, 8.6]]) { const p = H.box(0.2, 3.0, 0.2, H.wood('old'), px, yb + 1.5, pz, root, true, true); solid(px, pz, 0.24, 0.24, yb, 3.0, 'rootpost' + px); }

  // ================================================================== TRAPS
  H.trapMeshes = {};
  for (const t of TRAPS) {
    const y = levelY(t.level);
    const g = new THREE.Group(); g.position.set(t.x, y + 0.02, t.z); root.add(g);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.035, 12), H.rustMetal()); base.position.y = 0.02; base.castShadow = true; base.receiveShadow = true; g.add(base);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.022, 6, 14), H.darkMetal()); ring.rotation.x = Math.PI / 2; ring.position.y = 0.055; g.add(ring);
    const teeth = new THREE.Group(); g.add(teeth);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const th = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.14, 5), H.darkMetal()); th.position.set(Math.cos(a) * 0.2, 0.1, Math.sin(a) * 0.2); th.rotation.z = -Math.cos(a) * 0.5; th.rotation.x = Math.sin(a) * 0.5; teeth.add(th); }
    const lever = H.box(0.04, 0.03, 0.3, H.rustMetal(), 0.26, 0.05, 0, g); lever.rotation.y = 0.5;
    H.trapMeshes[t.id] = { def: t, group: g, base, teeth, sprung: false };
  }
}
