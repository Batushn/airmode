// Stages for the prefab viewer: the real engine, or (?local=1) a small stand-in without assets to judge pure geometry.
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import type { PrefabContext } from '../src/core/types';
import type { Stage } from './urban';

const guess: [RegExp, string][] = [[/brick/, '#8d5440'], [/plaster|white|beige|painted_wall/, '#cfc6b6'], [/asphalt/, '#3d3d3f'], [/concrete|paver|garage|hangar/, '#9a968e'], [/walnut|bark|roots/, '#5a3d28'], [/oak|wood|plank|parquet|laminate|plywood|strand|veneer/, '#a9845c'],
  [/roof_tiles|clay/, '#9c5338'], [/slates|bitumen|rubber/, '#4a4c50'], [/grass|leaf|moss/, '#59683a'], [/snow/, '#eef2f6'], [/sand|gravel|dirt|soil/, '#a8926c'], [/iron|metal|container|rust|shutter|box_profile|factory/, '#8f9296'], [/carpet|fabric|wool|denim|hessian|boucle/, '#8d8880'], [/leather/, '#8a5b3c'], [/tile|marble|terrazzo/, '#c9c4bb'], [/rock|stone|castle|cobble/, '#87807a']];

export async function localStage(canvas: HTMLCanvasElement, q: URLSearchParams): Promise<Stage> {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 0.75; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.02, 3000);
  const sky = new Sky(); sky.scale.setScalar(2500); const u = sky.material.uniforms; u.turbidity.value = 3; u.rayleigh.value = 1.2; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.8;
  const sun = new THREE.DirectionalLight(0xfff2e0, 3.4); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.normalBias = 0.03; sun.shadow.bias = -0.0002;
  scene.add(sun, sun.target);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(600, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#6f6d68', roughness: 0.95 })); ground.receiveShadow = true; ground.position.y = -0.004;
  if (!q.has('noground')) scene.add(ground);
  const pm = new THREE.PMREMGenerator(renderer);
  const setSky = async (id: string): Promise<void> => {
    const night = id === 'night', ang = night ? -8 : id === 'sunset' ? 6 : 42, dir = new THREE.Vector3().setFromSphericalCoords(1, ((90 - ang) * Math.PI) / 180, 0.9);
    u.sunPosition.value.copy(dir); sun.position.copy(dir).multiplyScalar(80); sun.intensity = night ? 0 : 3.4;
    const s = new THREE.Scene(); s.add(sky); const rt = pm.fromScene(s, 0, 0.1, 3000); scene.environment = rt.texture; scene.environmentIntensity = night ? 0.25 : 0.55; scene.background = rt.texture; scene.backgroundIntensity = 0.5;
    renderer.toneMappingExposure = night ? 1.6 : 0.8;
  };
  const cache = new Map<string, THREE.MeshStandardMaterial>();
  const get = (k: string, f: () => THREE.MeshStandardMaterial): THREE.MeshStandardMaterial => { let m = cache.get(k); if (!m) { m = f(); cache.set(k, m); } return m; };
  const ctx: PrefabContext = {
    material: (id, o = {}) => get(id + JSON.stringify(o), () => { const c = new THREE.Color(guess.find(([r]) => r.test(id))?.[1] ?? '#a0a0a0'); if (o.tint) c.multiply(new THREE.Color(o.tint)); return new THREE.MeshStandardMaterial({ color: c, roughness: 0.75 * (o.roughness ?? 1), metalness: o.metalness ?? 0, side: o.doubleSide ? THREE.DoubleSide : THREE.FrontSide, vertexColors: o.vertexColors ?? false }); }),
    plain: (o) => get(JSON.stringify(o), () => { const m = o.clearcoat ? new THREE.MeshPhysicalMaterial({ clearcoat: o.clearcoat, clearcoatRoughness: 0.04 }) : new THREE.MeshStandardMaterial(); m.color.set(o.color); m.roughness = o.roughness ?? 0.6; m.metalness = o.metalness ?? 0; if (o.emissive) { m.emissive.set(o.emissive); m.emissiveIntensity = o.emissiveIntensity ?? 1; } m.transparent = o.transparent ?? false; m.opacity = o.opacity ?? 1; if (o.transparent) m.depthWrite = false; if (o.doubleSide) m.side = THREE.DoubleSide; return m; }),
    model: (id) => { const g = new THREE.BoxGeometry(0.6, 0.6, 0.6).translate(0, 0.3, 0); return { lods: [{ distance: 0, parts: [{ geometry: g, material: get('mdl' + id, () => new THREE.MeshStandardMaterial({ color: '#b08a9a' })), matrix: new THREE.Matrix4() }] }], bounds: new THREE.Box3(new THREE.Vector3(-0.3, 0, -0.3), new THREE.Vector3(0.3, 0.6, 0.3)) }; },
    rng: (seed) => { let a = seed * 7919 + 1; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; },
  };
  const resize = (): void => { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(devicePixelRatio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  addEventListener('resize', resize); resize();
  return {
    scene, camera, ctx, renderer, sky: setSky, load: async () => {}, settled: async () => {},
    render: () => {
      const d = Math.min(220, Math.max(8, camera.position.length() * 1.1)), c = sun.shadow.camera; if (c.right !== d) { c.left = c.bottom = -d; c.right = c.top = d; c.far = 400; c.near = 1; c.updateProjectionMatrix(); }
      renderer.render(scene, camera);
    },
  };
}
