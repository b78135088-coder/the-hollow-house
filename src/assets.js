// FBX loading, material cleanup, root-motion stripping and dance retargeting.
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';

const loader = new FBXLoader();
// Public assets are addressed relative to the page (Vite `base: './'`) so the built game works both at
// the site root (dev server / local `dist/`) and under a GitHub Pages project sub-path (`/<repo>/`).
const base = import.meta.env.BASE_URL || './';
export const ASSET_URLS = {
  walk: base + 'assets/fbx/walk/walk_basic_pbr.fbx',
  dance: base + 'assets/fbx/dance/dance_base.fbx',
  static: base + 'assets/fbx/character/character_basic_pbr.fbx',
};

// Selectable enemy characters (main menu). Every file is the supplied FBX, unmodified.
//   1 = the original boy (walk + dance). His catch jumpscare is the original close-up.
//   2 = the man (walk + dance + kick). He kills with his kick when he gets close enough.
// Character 2 is loaded lazily, only when it is selected, so the default boot stays unchanged.
export const CHARACTERS = {
  1: {
    id: 1,
    walk: ASSET_URLS.walk,
    dance: ASSET_URLS.dance,
  },
  2: {
    id: 2,
    walk: base + 'assets/fbx/character2/walk_basic_pbr.fbx',
    dance: base + 'assets/fbx/character2/human_000009_base.fbx',
    kick: base + 'assets/fbx/character2/human_000018_base.fbx',
    // The supplied Man rig is authored at the same 1.71 m as the Boy (a slim build in the same
    // 171-unit armature). He is a 90 kg grown man hunting a child-sized house, so he is drawn at
    // 1.28x height (~2.19 m) with extra girth on top of that: 1.20x wider shoulders/torso/limbs
    // and 1.12x deeper. The FBX is untouched; walk playback speed is rescaled with the height
    // factor so his feet still match his stride.
    scale: 1.28,
    bulkX: 1.20,
    bulkZ: 1.12,
  },
};
export const DEFAULT_CHARACTER = 1;
export function characterDef(id) { return CHARACTERS[id] || CHARACTERS[DEFAULT_CHARACTER]; }

function loadFBX(url) {
  return new Promise((resolve, reject) => loader.load(url, resolve, undefined, (e) => reject(new Error('Failed to load ' + url + ': ' + (e?.message || e)))));
}

function collectBones(root) {
  const map = new Map();
  root.traverse((o) => { if (o.isBone && !map.has(o.name)) map.set(o.name, o); });
  return map;
}

function relativeQuat(obj, root, qRootInv) {
  obj.getWorldQuaternion(new THREE.Quaternion());
  const q = obj.getWorldQuaternion(new THREE.Quaternion());
  return q.premultiply(qRootInv);
}

// Capture rest-pose globals (relative to the model root) and rest locals.
function captureRest(root) {
  root.updateWorldMatrix(true, true);
  const qRootInv = root.getWorldQuaternion(new THREE.Quaternion()).invert();
  const bones = collectBones(root);
  const restGlobal = new Map(), restLocal = new Map(), parentName = new Map();
  const boneSet = new Set(bones.values());
  for (const [name, bone] of bones) {
    restGlobal.set(name, relativeQuat(bone, root, qRootInv.clone()));
    restLocal.set(name, bone.quaternion.clone());
    let p = bone.parent; let pn = null;
    while (p && p !== root) { if (p.isBone && boneSet.has(p)) { pn = p.name; break; } p = p.parent; }
    parentName.set(name, pn);
    // If the nearest ancestor isn't a mapped bone, remember the parent object's rest global.
    if (!pn) {
      const po = bone.parent;
      parentName.set(name + '::obj', relativeQuat(po, root, qRootInv.clone()));
    }
  }
  return { bones, restGlobal, restLocal, parentName };
}

// Remove horizontal root motion from the walk clip (keeps vertical bob).
export function stripRootMotion(clip, root) {
  const c = clip.clone();
  const bones = collectBones(root);
  let hipsName = null;
  for (const n of bones.keys()) if (/hips/i.test(n)) { hipsName = n; break; }
  let stripped = 0;
  for (const track of c.tracks) {
    if (!track.name.endsWith('.position')) continue;
    const node = track.name.slice(0, -'.position'.length);
    const last = node.split('.').pop();
    if (last !== hipsName && !/hips/i.test(last)) continue;
    // FBX armature space is Z-up: the hips' local Y is the walking direction (Z is height, X lateral).
    // Lock the forward axis to its starting value so the cycle plays in place.
    const v = track.values, n = v.length / 3;
    const y0 = v[1];
    for (let i = 0; i < n; i++) v[i * 3 + 1] = y0;
    stripped++;
  }
  c.resetDuration();
  return { clip: c, stripped, hipsName };
}

// Retarget the dance clip onto the walk rig with world/rest-pose deltas.
export function retargetDance(walkRoot, danceRoot, walkClip, danceClip, opts = {}) {
  const fps = opts.fps || 30;
  const duration = danceClip.duration;
  const frames = Math.max(2, Math.round(duration * fps));
  const wRest = captureRest(walkRoot);
  const dRest = captureRest(danceRoot);
  const wBones = wRest.bones, dBones = dRest.bones;
  const names = [...wBones.keys()].filter((n) => dBones.has(n) && wBones.get(n).isBone);
  const qRootInvD = danceRoot.getWorldQuaternion(new THREE.Quaternion()).invert();
  const qRootInvW = walkRoot.getWorldQuaternion(new THREE.Quaternion()).invert();

  // Hips position handling
  let hipsName = null;
  for (const n of names) if (/hips/i.test(n)) { hipsName = n; break; }
  const wHips = hipsName ? wBones.get(hipsName) : null;
  const dHips = hipsName ? dBones.get(hipsName) : null;
  let hipsRatio = 1;
  let dHipsRestWorld = null, wHipsRestWorld = null, wHipsRestLocal = null, dHipsRestLocal = null;
  if (wHips && dHips) {
    dHipsRestWorld = new THREE.Vector3(); dHips.getWorldPosition(dHipsRestWorld);
    wHipsRestWorld = new THREE.Vector3(); wHips.getWorldPosition(wHipsRestWorld);
    hipsRatio = wHipsRestWorld.y / Math.max(1e-5, dHipsRestWorld.y);
    wHipsRestLocal = wHips.position.clone();
    dHipsRestLocal = dHips.position.clone();
  }

  // Mixer for sampling the dance clip on the dance rig
  const mixer = new THREE.AnimationMixer(danceRoot);
  const action = mixer.clipAction(danceClip);
  action.play();

  const times = new Float32Array(frames + 1);
  const quatData = new Map(names.map((n) => [n, new Float32Array((frames + 1) * 4)]));
  const hipsPos = hipsName ? new Float32Array((frames + 1) * 3) : null;

  const qd = new THREE.Quaternion(), qw = new THREE.Quaternion(), qp = new THREE.Quaternion(), tmp = new THREE.Quaternion();
  const wp = new THREE.Vector3(), dwp = new THREE.Vector3();

  for (let f = 0; f <= frames; f++) {
    const t = Math.min(duration, (f / frames) * duration);
    times[f] = (f / frames) * duration;
    mixer.setTime(t);
    danceRoot.updateWorldMatrix(true, true);
    // 1. Compute desired global quats for all walk bones.
    const desired = new Map();
    for (const n of names) {
      const db = dBones.get(n), wb = wBones.get(n);
      // Qd_b(t) relative to dance root
      db.getWorldQuaternion(qd).premultiply(qRootInvD);
      // D = Qd * inv(Gd)
      tmp.copy(dRest.restGlobal.get(n)).invert();
      qd.multiply(tmp);
      // Qw = D * Gw
      qw.copy(qd).multiply(wRest.restGlobal.get(n));
      desired.set(n, qw.clone());
      void wb;
    }
    // 2. Convert to locals using parent desired globals.
    for (const n of names) {
      const pn = wRest.parentName.get(n);
      if (pn) qp.copy(desired.get(pn));
      else qp.copy(wRest.parentName.get(n + '::obj'));
      qw.copy(qp).invert().multiply(desired.get(n));
      // ensure shortest-arc continuity vs previous sample
      const arr = quatData.get(n), prev = f > 0 ? new THREE.Quaternion(arr[(f - 1) * 4], arr[(f - 1) * 4 + 1], arr[(f - 1) * 4 + 2], arr[(f - 1) * 4 + 3]) : null;
      if (prev && prev.dot(qw) < 0) { qw.x *= -1; qw.y *= -1; qw.z *= -1; qw.w *= -1; }
      arr[f * 4] = qw.x; arr[f * 4 + 1] = qw.y; arr[f * 4 + 2] = qw.z; arr[f * 4 + 3] = qw.w;
    }
    // 3. Hips position: map world delta into walk root space, scaled by hip ratio.
    if (hipsName) {
      dHips.getWorldPosition(wp);
      wp.applyQuaternion(qRootInvD); // dance-root space
      dwp.copy(wp).sub(new THREE.Vector3(0, dHipsRestWorld.y, 0).applyQuaternion(qRootInvD));
      // walk rest hip in walk-root space
      const wRestRoot = wHipsRestWorld.clone().applyQuaternion(qRootInvW);
      const target = wRestRoot.add(dwp.multiplyScalar(hipsRatio));
      // convert to walk hips local: parent world inverse * target (parent of hips is armature object, static)
      const parent = wHips.parent;
      const pq = new THREE.Quaternion(); parent.getWorldQuaternion(pq);
      const pp = new THREE.Vector3(); parent.getWorldPosition(pp);
      const ps = new THREE.Vector3(); parent.getWorldScale(ps);
      // target is in walk-root space; convert to world
      const targetWorld = target.clone().applyQuaternion(walkRoot.getWorldQuaternion(new THREE.Quaternion())).add(walkRoot.getWorldPosition(new THREE.Vector3()));
      targetWorld.sub(pp).applyQuaternion(pq.invert());
      targetWorld.x /= ps.x; targetWorld.y /= ps.y; targetWorld.z /= ps.z;
      hipsPos[f * 3] = targetWorld.x; hipsPos[f * 3 + 1] = targetWorld.y; hipsPos[f * 3 + 2] = targetWorld.z;
    }
  }
  // Reset dance mixer / restore dance rig rest
  action.stop(); mixer.uncacheRoot(danceRoot);
  for (const [n, b] of dBones) b.quaternion.copy(dRest.restLocal.get(n));
  for (const [n, b] of dBones) b.position.copy(dRest.restLocal.get(n + '::pos') || b.position);

  const tracks = [];
  for (const n of names) tracks.push(new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, times, quatData.get(n)));
  if (hipsName) tracks.push(new THREE.VectorKeyframeTrack(`${hipsName}.position`, times, hipsPos));
  const clip = new THREE.AnimationClip('DanceRetargeted', duration, tracks);
  return { clip, bones: names.length, frames, hipsName, hipsRatio };
}

// Character 2 only (the Man): runtime look tune. The FBX files stay untouched and the Boy's
// materials keep every authored value. The Man's diffuse map is very dark (black tee, dark jeans,
// dark cap) and the authored Phong material carries a bright white specular (#cccccc, shininess 25),
// so under the neutral rig he read as a lacquered black silhouette. Lift the map's shadows/midtones
// (gamma + small gain), kill the plastic specular and add a soft self-lit copy of the same map so
// his real colours (blue plaid scarf, black tee, grey jeans, tan skin) read normally in torch,
// dark and daylight.
export const MAN_LOOK = { gamma: 0.74, gain: 1.04, emissive: 0.11, specular: 0x080808, shininess: 4 };

// Texture half of the Man look: lift the diffuse map (gamma + gain) into a new canvas texture and
// use the same lifted map as a soft self-illumination so his colours read in dim rooms too.
function liftManMap(m, entry) {
  const L = MAN_LOOK;
  const src = m.map;
  const img = src && src.image;
  const w = img && (img.width || img.naturalWidth), h = img && (img.height || img.naturalHeight);
  if (w && h) {
    try {
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, w, h);
      const id = ctx.getImageData(0, 0, w, h), d = id.data;
      const lut = new Uint8Array(256);
      for (let i = 0; i < 256; i++) lut[i] = Math.max(0, Math.min(255, Math.round(255 * Math.pow(i / 255, L.gamma) * L.gain)));
      for (let i = 0; i < d.length; i += 4) { d[i] = lut[d[i]]; d[i + 1] = lut[d[i + 1]]; d[i + 2] = lut[d[i + 2]]; }
      ctx.putImageData(id, 0, 0);
      const tex = new THREE.CanvasTexture(cv);
      tex.name = (src.name || 'man_diffuse') + '_ManLift';
      tex.colorSpace = src.colorSpace; tex.flipY = src.flipY;
      tex.wrapS = src.wrapS; tex.wrapT = src.wrapT;
      tex.minFilter = src.minFilter; tex.magFilter = src.magFilter;
      tex.anisotropy = src.anisotropy;
      if (src.channel !== undefined) tex.channel = src.channel;
      tex.needsUpdate = true;
      m.map = tex; m.emissiveMap = tex;
      if (m.emissive) m.emissive.setHex(0xffffff);
      m.emissiveIntensity = L.emissive;
      entry.manLook = { gamma: L.gamma, gain: L.gain, emissive: L.emissive, specular: L.specular.toString(16).padStart(6, '0'), shininess: L.shininess, mapSize: `${w}x${h}` };
    } catch (e) { /* keep the authored map if the browser cannot read it back */ }
  }
  m.needsUpdate = true;
}

// Character 1 (the Boy): keep the authored FBX materials exactly as supplied: no colour tint, no
// roughness/metalness overrides, no texture swaps, no emissive boosts. Only render flags are set.
// Any readability problem in dark rooms is solved with scene lighting, never with the character.
async function prepareEnemyModel(root, characterId = DEFAULT_CHARACTER) {
  const info = [];
  const isMan = characterId === 2;
  const manMats = [];
  root.traverse((o) => {
    if (!o.isMesh && !o.isSkinnedMesh) return;
    o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m) continue;
      const entry = {
        type: m.type, name: m.name || '', color: m.color ? m.color.getHexString() : null,
        map: m.map ? { w: m.map.image?.width || 0, h: m.map.image?.height || 0, colorSpace: m.map.colorSpace } : null,
        normalMap: !!m.normalMap, roughnessMap: !!m.roughnessMap, metalnessMap: !!m.metalnessMap,
        roughness: m.roughness, metalness: m.metalness, shininess: m.shininess, specular: m.specular ? m.specular.getHexString() : null,
      };
      if (isMan) {
        const L = MAN_LOOK;
        if (m.color) m.color.setHex(0xffffff);
        if (m.specular) m.specular.setHex(L.specular);
        if ('shininess' in m) m.shininess = L.shininess;
        m.needsUpdate = true;
        manMats.push({ m, entry });
      }
      info.push(entry);
    }
  });
  if (isMan && manMats.length) {
    // FBXLoader returns before its embedded textures finish decoding, so wait briefly for the map.
    const ready = (m) => !!(m.map && m.map.image && (m.map.image.width || m.map.image.naturalWidth || m.map.image.videoWidth));
    const t0 = performance.now();
    while (!manMats.every(({ m }) => ready(m)) && performance.now() - t0 < 5000) await new Promise((r) => setTimeout(r, 40));
    for (const { m, entry } of manMats) liftManMap(m, entry);
  }
  return info;
}

export async function loadEnemyAssets(onProgress = () => {}, characterId = DEFAULT_CHARACTER) {
  const def = characterDef(characterId);
  const t0 = performance.now();
  onProgress(def.id === 1 ? 'Loading character rig…' : 'Loading second character…');
  const jobs = [loadFBX(def.walk), loadFBX(def.dance)];
  if (def.kick) jobs.push(loadFBX(def.kick));
  const [walkRoot, danceRoot, kickRoot = null] = await Promise.all(jobs);
  const tLoad = performance.now() - t0;
  onProgress('Preparing animations…');
  const walkClipRaw = walkRoot.animations[0];
  const danceClipRaw = danceRoot.animations[0];
  if (!walkClipRaw || !danceClipRaw) throw new Error('FBX animation clips missing');

  // Strip root motion on walk clip before anything else.
  const { clip: walkClip, stripped, hipsName } = stripRootMotion(walkClipRaw, walkRoot);

  // Retarget dance clip onto walk rig (before scaling walkRoot so raw units match).
  const tR0 = performance.now();
  const retarget = retargetDance(walkRoot, danceRoot, walkClip, danceClipRaw, { fps: 30 });
  const danceClip = retarget.clip;

  // Optional kick clip (character 2): retargeted the same way, keeping its authored forward lunge so
  // the catch jumpscare can play the real kick. Only used for the catch, never for normal AI motion.
  let kickClip = null, kickInfo = null;
  if (kickRoot) {
    const kickClipRaw = kickRoot.animations[0];
    if (!kickClipRaw) throw new Error('FBX kick clip missing');
    const kr = retargetDance(walkRoot, kickRoot, walkClip, kickClipRaw, { fps: 30 });
    kickClip = kr.clip; kickClip.name = 'KickRetargeted';
    kickInfo = { name: kickClipRaw.name, duration: kickClipRaw.duration, tracks: kickClipRaw.tracks.length, retargetedBones: kr.bones, frames: kr.frames, hipsName: kr.hipsName, hipsRatio: +kr.hipsRatio.toFixed(3) };
    // free the kick source mesh; the retargeted clip is kept
    kickRoot.traverse((o) => { if (o.isMesh) { o.geometry?.dispose?.(); } });
  }
  const tRetarget = performance.now() - tR0;
  const tM0 = performance.now();
  onProgress(def.id === 1 ? 'Preparing materials…' : 'Preparing second character…');

  // Scale walk model to metres (times the character's display scale: the Man's 1.28x height,
  // 1.20x width and 1.12x depth) and upgrade materials.
  const modelScale = def.scale || 1;
  const bulkX = def.bulkX || 1, bulkZ = def.bulkZ || 1;
  walkRoot.scale.set(0.01 * modelScale * bulkX, 0.01 * modelScale, 0.01 * modelScale * bulkZ);
  walkRoot.position.set(0, 0, 0);
  walkRoot.rotation.set(0, 0, 0);
  const authoredMaterials = await prepareEnemyModel(walkRoot, def.id);

  // Measure clip stats: base walk speed from raw root motion (only trust sensible values).
  // FBX armature space is Z-up, so the walking direction is whichever hips axis travels the furthest
  // (it is the local Y axis for both supplied rigs). The track values are in the hips parent's local
  // units; convert them to metres with the world length of that axis (robust to the rig's -90 deg X
  // rotation and to the non-uniform girth scale, which getWorldScale would mix up), then divide out
  // the display height scale so baseWalkSpeed stays the clip's ground speed at authored size. The
  // enemy multiplies it by meta.scale so his feet stay in sync with his stride.
  let baseWalkSpeed = 1.14;
  const posTracks = [];
  walkRoot.updateMatrixWorld(true);
  let axisScale = [1, 1, 1];
  try {
    let hipsBone = null;
    walkRoot.traverse((o) => { if (!hipsBone && o.isBone && /hips/i.test(o.name)) hipsBone = o; });
    if (hipsBone && hipsBone.parent) {
      const m = hipsBone.parent.matrixWorld.elements;
      // Column lengths = world scale along the parent's local X / Y / Z axes.
      axisScale = [0, 1, 2].map((c) => Math.hypot(m[c * 4], m[c * 4 + 1], m[c * 4 + 2]) / modelScale);
    }
  } catch (e) { /* keep 1 */ }
  try {
    for (const tr of walkClipRaw.tracks) {
      if (!tr.name.endsWith('.position')) continue;
      const v = tr.values, n = v.length / 3;
      const dx = v[(n - 1) * 3] - v[0], dy = v[(n - 1) * 3 + 1] - v[1], dz = v[(n - 1) * 3 + 2] - v[2];
      posTracks.push({ name: tr.name, start: [+v[0].toFixed(2), +v[1].toFixed(2), +v[2].toFixed(2)], end: [+v[(n - 1) * 3].toFixed(2), +v[(n - 1) * 3 + 1].toFixed(2), +v[(n - 1) * 3 + 2].toFixed(2)], moved: +Math.hypot(dx, dy, dz).toFixed(2) });
      if (/hips/i.test(tr.name)) {
        const ax = Math.abs(dx), ay = Math.abs(dy), az = Math.abs(dz);
        const dom = ax >= ay && ax >= az ? 0 : (ay >= az ? 1 : 2);
        const sp = Math.max(ax, ay, az) * (axisScale[dom] || 1) / walkClipRaw.duration;
        if (sp > 0.3 && sp < 4) baseWalkSpeed = sp;
      }
    }
  } catch (e) { /* default */ }

  const meta = {
    character: def.id,
    scale: modelScale,
    bulk: { x: bulkX, z: bulkZ },
    look: def.id === 2 ? { ...MAN_LOOK } : null,
    loadMs: Math.round(performance.now() - t0),
    timing: { load: Math.round(tLoad), retarget: Math.round(tRetarget), materials: Math.round(performance.now() - tM0) },
    walk: { name: walkClipRaw.name, duration: walkClipRaw.duration, tracks: walkClipRaw.tracks.length, stripped, hipsName, baseWalkSpeed: +baseWalkSpeed.toFixed(3) },
    dance: { name: danceClipRaw.name, duration: danceClipRaw.duration, tracks: danceClipRaw.tracks.length, retargetedBones: retarget.bones, frames: retarget.frames, hipsName: retarget.hipsName, hipsRatio: +retarget.hipsRatio.toFixed(3) },
    kick: kickInfo,
    walkTrackNames: walkClipRaw.tracks.slice(0, 4).map((t) => t.name),
    authoredMaterials,
    posTracks,
  };
  // Dispose dance source to free memory; keep only retargeted clip.
  danceRoot.traverse((o) => { if (o.isMesh) { o.geometry?.dispose?.(); } });
  onProgress('Ready');
  return { id: def.id, model: walkRoot, walkClip, danceClip, kickClip, meta };
}

// A lightweight non-skinned silhouette used only for the jumpscare close-up / menu if needed.
export function makeEmptyEnemyAnchor() { return new THREE.Group(); }
