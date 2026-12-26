import { chromium } from 'playwright-core';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const logs = []; page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
await page.goto(process.env.GAME_URL || 'http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready === true || !!window.__bootError, null, { timeout: 150000 });
const out = await page.evaluate(async () => {
  const g = window.__game, THREE = await import('/node_modules/.vite/deps/three.js').catch(() => null);
  const e = g.enemy, model = e.model;
  model.updateWorldMatrix(true, true);
  const hips = model.getObjectByName('Hips');
  const wp = hips.getWorldPosition(new (hips.position.constructor)());
  const parentWp = hips.parent.getWorldPosition(new (hips.position.constructor)());
  const worldHipsY = wp.y;
  const local = hips.position;
  const names = new Set(); let meshes = 0, tris = 0, mats = new Set();
  model.traverse((o) => { if (o.name) names.add(o.name); if (o.isMesh) { meshes++; const pa = o.geometry.attributes.position; tris += (o.geometry.index ? o.geometry.index.count : pa.count) / 3; mats.add(o.material && o.material.type); } });
  const miss = (clip) => clip.tracks.filter((t) => !names.has(t.name.split('.')[0])).map((t) => t.name);
  let hMeshes = 0, hTris = 0, hLights = 0, hShadow = 0;
  g.house.root.traverse((o) => { if (o.isMesh) { hMeshes++; const pa = o.geometry.attributes.position; hTris += (o.geometry.index ? o.geometry.index.count : pa.count) / 3; } if (o.isLight) { hLights++; if (o.castShadow) hShadow++; } });
  const info = g.renderer.info;
  const dyn = new Set();
  for (const d of Object.values(g.house.doors)) if (d.hinge) dyn.add(d.hinge);
  for (const c of Object.values(g.house.containers)) dyn.add(c.group);
  for (const h of Object.values(g.house.hiding)) dyn.add(h.group);
  for (const t of Object.values(g.house.trapMeshes || {})) dyn.add(t.group);
  for (const b of g.house.bulbs) dyn.add(b.group);
  const cat = {}; let totalMeshes = 0;
  g.scene.traverse((o) => {
    if (!o.isMesh && !o.isLine && !o.isSprite) return; totalMeshes++;
    let p = o, tag = 'other';
    while (p) { if (p === g.house.root) { tag = 'house'; break; } if (p === g.enemy.group) { tag = 'enemy'; break; } if (p === g.viewModel) { tag = 'viewmodel'; break; } p = p.parent; }
    if (tag === 'house') { let q = o; let sub = 'static'; while (q && q !== g.house.root) { if (dyn.has(q)) { sub = q === g.house.doors && false ? 'door' : 'dyn'; break; } q = q.parent; } tag += ':' + sub; }
    cat[tag] = (cat[tag] || 0) + 1;
  });
  let dynKids = 0; for (const d of Object.values(g.house.doors)) if (d.hinge) d.hinge.traverse((o) => { if (o.isMesh) dynKids++; });
  const contKids = []; for (const c of Object.values(g.house.containers)) { let n = 0; c.group.traverse((o) => { if (o.isMesh) n++; }); contKids.push(n); }
  const hideKids = []; for (const h of Object.values(g.house.hiding)) { let n = 0; h.group.traverse((o) => { if (o.isMesh) n++; }); hideKids.push(n); }
  // nav checks
  const nav = g.nav; const paths = {};
  const tryPath = (label, a, b) => { const p = nav.findPath({ x: a.x, y: a.y, z: a.z }, { x: b.x, y: b.y, z: b.z }, { goalLevel: b.level }); paths[label] = p ? { n: p.length, last: p[p.length - 1] } : null; };
  // Expanded layout: every endpoint is a PATROL_POINTS spot (open floor, walkable).
  tryPath('store->foyer', { x: -7.6, y: 0, z: -5.8 }, { x: 0.75, y: 0, z: 7.3 });
  tryPath('foyer->landing', { x: 0.75, y: 0, z: 7.3 }, { x: 1.2, y: 3.2, z: 4.6 });
  tryPath('foyer->basement', { x: 0.75, y: 0, z: 7.3 }, { x: 0.4, y: -3.0, z: -2.8 });
  tryPath('landing->child', { x: 1.2, y: 3.2, z: 4.6 }, { x: 7.2, y: 3.2, z: 5.2 });
  tryPath('basement->root', { x: 0.4, y: -3.0, z: -2.8 }, { x: 8.2, y: -3.0, z: 5.4 });
  paths.nodes = nav.nodeCount();
  const ptResults = []; let ptFail = 0;
  for (const a of g.constructor.PATROL_POINTS || []) {}
  return { paths, fog: g.scene.fog && g.scene.fog.density, pixelRatio: g.renderer.getPixelRatio(), shadows: g.renderer.shadowMap.enabled,
    hipsWorld: wp.toArray().map((v) => +v.toFixed(3)), hipsLocal: local.toArray().map((v) => +v.toFixed(3)), parentWorldY: +parentWp.y.toFixed(3),
    hipsScaleRatio: +(wp.y / local.z).toFixed(3),
    enemyMeshes: meshes, enemyTris: Math.round(tris), enemyMats: [...mats],
    walkMissingTracks: miss(e.walkAction.getClip()).slice(0, 8), danceMissingTracks: miss(e.danceAction.getClip()).slice(0, 8),
    walkClipDur: e.walkAction.getClip().duration, danceClipDur: e.danceAction.getClip().duration,
    houseMeshes: hMeshes, houseTris: Math.round(hTris), houseLights: hLights, houseShadowLights: hShadow,
    render: { calls: info.render.calls, triangles: info.render.triangles, geometries: info.memory.geometries, textures: info.memory.textures },
    baseWalkSpeed: e.baseWalkSpeed, metaWalk: e.meta.walk, batch: g.house.batchStats, timings: g.timings,
    walkStripped: g.assets.meta.walk,
  };
});
console.log(JSON.stringify(out, null, 1));
if (logs.length) console.log(logs.join('\n'));
await browser.close();
