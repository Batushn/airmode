// Viewer of the industrial kit without the engine: textures, sky and sun only, so that a page load stays cheap.
//   /dev/industrial.html?show=concrete_frame;floors=6;seed=3
// window.__app: show('id;key=value'), cam(px,py,pz, tx,ty,tz, fov), fit(yaw, pitch, fov, zoom), stats(), row(['id;..', ..], gap)
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import type { MaterialOpts, PrefabContext, PrefabParams, PrefabResult } from '../src/core/types';
import { INDUSTRIAL } from '../src/world/prefabs/industrial/index';

const q = new URLSearchParams(location.search);
const canvas = document.getElementById('c') as HTMLCanvasElement, hud = document.getElementById('hud')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.toneMapping = THREE.AgXToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.05, 4000), controls = new OrbitControls(camera, canvas);

const sky = new Sky();
sky.scale.setScalar(3000);
const sun = new THREE.DirectionalLight('#fff0dc', 4.2);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
const pm = new THREE.PMREMGenerator(renderer);
function light(elevation: number, azimuth: number): void {
  const dir = new THREE.Vector3().setFromSphericalCoords(1, (90 - elevation) * Math.PI / 180, azimuth * Math.PI / 180);
  const u = sky.material.uniforms;
  u.turbidity.value = 4; u.rayleigh.value = 1.4; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.8; u.sunPosition.value.copy(dir); u.showSunDisc.value = 0;
  sun.position.copy(dir);
  const s = new THREE.Scene(); s.add(sky);
  const rt = pm.fromScene(s, 0, 0.1, 4000);
  scene.environment = rt.texture; scene.environmentIntensity = 0.5;
  scene.background = rt.texture; scene.backgroundIntensity = 0.45;
  renderer.toneMappingExposure = 0.7;
}
light(Number(q.get('el') ?? 38), Number(q.get('az') ?? 40));

// ── stand-in for the engine context
const sizes = (await (await fetch('/.cache/industrial-tex/meta.json')).json().catch(() => ({}))) as Record<string, number>;
const loader = new THREE.TextureLoader();
const pending: Promise<unknown>[] = [];
const cache = new Map<string, THREE.MeshStandardMaterial>();
const images = new Map<string, THREE.Texture>();
function image(id: string, map: string, scale: number, srgb: boolean): THREE.Texture {
  const key = `${id}/${map}/${scale}`;
  let t = images.get(key);
  if (!t) {
    let done!: (v: unknown) => void;
    pending.push(new Promise((r) => (done = r)));
    t = loader.load(`/.cache/industrial-tex/${id}/${map}.jpg`, done, undefined, done);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.repeat.setScalar(1 / scale);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    images.set(key, t);
  }
  return t;
}
const get = (key: string, make: () => THREE.MeshStandardMaterial) => { let m = cache.get(key); if (!m) cache.set(key, (m = make())); return m; };
const ctx: PrefabContext = {
  material: (id, o: MaterialOpts = {}) => get(id + JSON.stringify(o), () => {
    const s = o.scale ?? sizes[id] ?? 2;
    const m = new THREE.MeshStandardMaterial({ vertexColors: o.vertexColors ?? false, side: o.doubleSide ? THREE.DoubleSide : THREE.FrontSide });
    if (sizes[id]) { m.map = image(id, 'diff', s, true); m.normalMap = image(id, 'nor', s, false); m.roughnessMap = m.metalnessMap = m.aoMap = image(id, 'arm', s, false); m.metalness = 1; } else m.color.set('#8f8a82');
    return m;
  }),
  plain: (o) => get(JSON.stringify(o), () => new THREE.MeshStandardMaterial({ color: o.color, roughness: o.roughness ?? 0.6, metalness: o.metalness ?? 0, emissive: o.emissive ?? '#000000', emissiveIntensity: o.emissiveIntensity ?? 1 })),
  model: (id) => ({ lods: [{ distance: 0, parts: [{ geometry: new THREE.CylinderGeometry(0.29, 0.29, 0.88, 16).translate(0, 0.44, 0), material: get(`model${id}`, () => new THREE.MeshStandardMaterial({ color: '#7a5a4a', roughness: 0.7 })), matrix: new THREE.Matrix4() }] }], bounds: new THREE.Box3(new THREE.Vector3(-0.3, 0, -0.3), new THREE.Vector3(0.3, 0.88, 0.3)) }),
  rng: (seed) => { let a = (Math.floor(seed) ^ 0x9e3779b9) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; },
};
const ground = new THREE.Mesh(new THREE.CircleGeometry(700, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: image('dirt_floor', 'diff', 1, true).clone(), roughness: 0.95, color: '#b9b3a8' }));
(ground.material as THREE.MeshStandardMaterial).map!.repeat.setScalar(500);
ground.receiveShadow = true;
scene.add(ground);

interface Shown { r: PrefabResult; group: THREE.Group; items: { mesh: THREE.Mesh; range?: [number, number]; node?: number; base: THREE.Matrix4 }[] }
let shown: Shown[] = [];
let info = '';
function add(spec: string, x: number): Shown | null {
  const [id, ...rest] = spec.split(';');
  const def = INDUSTRIAL.find((d) => d.id === id);
  if (!def) { console.error(`unknown prefab ${id}`); return null; }
  const params: PrefabParams = Object.fromEntries((def.params ?? []).map((s) => [s.key, s.default]));
  for (const kv of rest) { const [key, v] = kv.split('='); params[key] = v === 'true' ? true : v === 'false' ? false : Number.isNaN(Number(v)) ? v : Number(v); }
  const t0 = performance.now(), r = def.build(ctx, params), ms = performance.now() - t0;
  const group = new THREE.Group(), items: Shown['items'] = [];
  group.position.x = x;
  for (const p of r.parts) {
    const mesh = new THREE.Mesh(p.geometry, p.material);
    mesh.castShadow = p.castShadow ?? !p.material.transparent; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
    if (p.matrix) mesh.matrix.copy(p.matrix);
    if (p.material.polygonOffset) mesh.renderOrder = 1;
    group.add(mesh);
    items.push({ mesh, range: p.range, node: p.node, base: mesh.matrix.clone() });
  }
  if (q.has('lights')) for (const l of (r.lights ?? []).slice(0, 12)) { const L = l.type === 'spot' ? new THREE.SpotLight(l.color, l.intensity * 40, l.range, Math.min(1.5, (l.angle ?? 60) * Math.PI / 180), 0.7, 1.8) : new THREE.PointLight(l.color, l.intensity * 25, l.range, 1.8); L.position.set(...l.pos); group.add(L); if (L instanceof THREE.SpotLight && l.dir) { L.target.position.set(l.pos[0] + l.dir[0], l.pos[1] + l.dir[1], l.pos[2] + l.dir[2]); group.add(L.target); } }
  if (q.has('col')) for (const c of r.colliders) if (c.shape === 'mesh') group.add(new THREE.Mesh(c.geometry, new THREE.MeshBasicMaterial({ color: '#00ff66', wireframe: true })));
  if (q.has('open')) for (const o of r.openings ?? []) { const g = new THREE.Mesh(new THREE.PlaneGeometry(...o.size), new THREE.MeshBasicMaterial({ color: '#ff3377', transparent: true, opacity: 0.4, side: THREE.DoubleSide })); g.position.set(...o.pos); if (o.rot) g.rotation.set(o.rot[0] * Math.PI / 180, o.rot[1] * Math.PI / 180, o.rot[2] * Math.PI / 180, 'YXZ'); group.add(g); }
  scene.add(group);
  info += `${id}: ${ms.toFixed(0)} ms, ${r.parts.length} parts, ${r.openings?.length ?? 0} openings, ${r.lights?.length ?? 0} lights\n`;
  return { r, group, items };
}
function clear(): void { for (const s of shown) scene.remove(s.group); shown = []; info = ''; }
async function show(spec: string): Promise<string> { clear(); const s = add(spec, 0); if (s) shown.push(s); await settle(); return info; }
async function row(specs: string[], gap = 3): Promise<string> {
  clear();
  let x = 0;
  for (const spec of specs) { const s = add(spec, 0); if (!s) continue; x -= s.r.bounds.min.x; s.group.position.x = x; x += s.r.bounds.max.x + gap; shown.push(s); }
  for (const s of shown) s.group.position.x -= (x - gap) / 2;
  await settle();
  return info;
}
function box(): THREE.Box3 { const b = new THREE.Box3(); for (const s of shown) { s.group.updateMatrixWorld(true); b.union(s.r.bounds.clone().translate(s.group.position)); } return b; }
function cam(px: number, py: number, pz: number, tx: number, ty: number, tz: number, fov = 60): void { camera.position.set(px, py, pz); controls.target.set(tx, ty, tz); camera.fov = fov; camera.updateProjectionMatrix(); controls.update(); draw(); }
function fit(yaw = 35, pitch = 14, fov = 42, zoom = 1): void {
  const b = box(), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()), a = yaw * Math.PI / 180, e = pitch * Math.PI / 180;
  const w = Math.abs(s.x * Math.cos(a)) + Math.abs(s.z * Math.sin(a)), depth = Math.abs(s.x * Math.sin(a)) + Math.abs(s.z * Math.cos(a)), h = s.y * Math.cos(e) + depth * Math.sin(e);
  const d = Math.max(h, w / camera.aspect) / 2 / Math.tan(fov * Math.PI / 360) * 1.08 / zoom + depth * 0.4;
  cam(c.x + Math.sin(a) * Math.cos(e) * d, Math.max(0.4, c.y + Math.sin(e) * d), c.z + Math.cos(a) * Math.cos(e) * d, c.x, c.y, c.z, fov);
}
let time = 0;
const node = new THREE.Matrix4();
function draw(): void {
  const b = box(), sp = b.getBoundingSphere(new THREE.Sphere()), r = Math.min(sp.radius * 1.05, 130), c = sun.shadow.camera;
  const target = sp.radius > 130 ? controls.target : sp.center;
  const dir = sun.position.clone().sub(sun.target.position).normalize();
  sun.target.position.copy(target); sun.position.copy(target).addScaledVector(dir, 400); sun.target.updateMatrixWorld();
  c.left = c.bottom = -r; c.right = c.top = r; c.near = 50; c.far = 900; c.updateProjectionMatrix();
  for (const s of shown) {
    const sphere = s.r.bounds.getBoundingSphere(new THREE.Sphere());
    const d = Math.max(0, camera.position.distanceTo(sphere.center.clone().add(s.group.position)) - sphere.radius);
    for (const it of s.items) {
      it.mesh.visible = !it.range || (d >= it.range[0] && d < it.range[1]);
      if (it.node !== undefined && s.r.nodes) { s.r.nodes[it.node].animate(time, node); it.mesh.matrix.multiplyMatrices(node, it.base); }
    }
  }
  renderer.render(scene, camera);
}
async function settle(): Promise<void> { await Promise.all(pending); draw(); }
const resize = (): void => { renderer.setPixelRatio(devicePixelRatio); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', () => { resize(); draw(); });
resize();
const stats = () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, info });
Object.assign(window, { __app: { show, row, cam, fit, light, stats, draw, THREE, scene }, show, row, cam, fit, light, stats });
await show(q.get('show') ?? 'concrete_frame');
fit(Number(q.get('yaw') ?? 35), Number(q.get('pitch') ?? 12));
if (q.has('hud')) hud.textContent = info;
if (q.has('ui')) { const loop = (t: number): void => { time = t / 1000; controls.update(); draw(); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
(window as unknown as { __ready: boolean }).__ready = true;
