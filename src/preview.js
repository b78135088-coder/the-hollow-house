import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';

const info = document.getElementById('info');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x20242a);
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.05, 100);
camera.position.set(0, 1.15, 4.4);
camera.lookAt(0, 0.9, 0);

scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x40352c, 1.2));
const dir = new THREE.DirectionalLight(0xfff1dd, 2.4);
dir.position.set(3, 6, 4);
dir.castShadow = true;
scene.add(dir);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshStandardMaterial({ color: 0x4a4742, roughness: 0.9 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
for (let i = -3; i <= 3; i++) {
  const g = new THREE.GridHelper(12, 12, 0x666666, 0x333333);
  g.position.set(0, 0.005, 0);
  scene.add(g);
  break;
}

const loader = new FBXLoader();
const manager = new THREE.LoadingManager();
const clock = new THREE.Clock();
const models = [];
const mixers = [];
window.__preview = { ready: false, log: [], info: {} };

function load(url) {
  return new Promise((resolve, reject) => {
    loader.load(url, (obj) => resolve(obj), (e) => {
      if (e.total) info.textContent = `loading ${url.split('/').pop()} ${Math.round((e.loaded / e.total) * 100)}%`;
    }, reject);
  });
}

function describe(root) {
  const box = new THREE.Box3().setFromObject(root);
  const meshes = [];
  root.traverse((o) => {
    if (o.isMesh || o.isSkinnedMesh) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      meshes.push({
        name: o.name, type: o.type, verts: o.geometry?.attributes?.position?.count,
        tris: o.geometry?.index ? o.geometry.index.count / 3 : (o.geometry?.attributes?.position?.count || 0) / 3,
        mats: mats.map((m) => ({ type: m.type, name: m.name, color: m.color?.getHexString(), map: !!m.map, emissiveMap: !!m.emissiveMap, normalMap: !!m.normalMap, roughnessMap: !!m.roughnessMap, metalnessMap: !!m.metalnessMap, emissive: m.emissive?.getHexString(), emissiveIntensity: m.emissiveIntensity, roughness: m.roughness, metalness: m.metalness, transparent: m.transparent, side: m.side })),
      });
    }
  });
  const bones = [];
  root.traverse((o) => { if (o.isBone) bones.push(o.name); });
  return { bbox: { min: box.min.toArray().map((n) => +n.toFixed(3)), max: box.max.toArray().map((n) => +n.toFixed(3)), size: box.getSize(new THREE.Vector3()).toArray().map((n) => +n.toFixed(3)) }, meshes, bones: bones.length, boneNames: bones.slice(0, 6) };
}

async function main() {
  const t0 = performance.now();
  const base = import.meta.env.BASE_URL || './';
  const [charPbr, walkPbr, danceBase] = await Promise.all([
    load(base + 'assets/fbx/character/character_basic_pbr.fbx'),
    load(base + 'assets/fbx/walk/walk_basic_pbr.fbx'),
    load(base + 'assets/fbx/dance/dance_base.fbx'),
  ]);
  const loaded = [
    { key: 'static', root: charPbr, x: -1.7 },
    { key: 'walk', root: walkPbr, x: 0 },
    { key: 'dance', root: danceBase, x: 1.7 },
  ];
  const report = {};
  for (const item of loaded) {
    item.root.scale.setScalar(0.01);
    item.root.position.x = item.x;
    item.root.traverse((o) => { if (o.isMesh || o.isSkinnedMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
    scene.add(item.root);
    report[item.key] = { ...describe(item.root), clips: (item.root.animations || []).map((a) => ({ name: a.name, duration: a.duration, tracks: a.tracks.length })) };
    if (item.root.animations?.length) {
      const mixer = new THREE.AnimationMixer(item.root);
      const action = mixer.clipAction(item.root.animations[0]);
      action.play();
      mixers.push(mixer);
    }
    models.push(item.root);
  }
  info.style.display = 'none';
  window.__preview = { ready: true, info: report, log: [] };
  window.__preview.report = report;
  window.__preview.elapsed = performance.now() - t0;
  console.log('ASSET_PREVIEW', JSON.stringify({ elapsed: window.__preview.elapsed, report }));
}

function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();
  mixers.forEach((m) => m.update(dt));
  renderer.render(scene, camera);
}
animate();
main().catch((err) => { console.error(err); info.textContent = 'ERROR: ' + err.message; window.__preview.error = String(err); });
