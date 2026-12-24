// Stand-in for the engine: a sun with one shadow map, a sky, flat ground and photoscanned textures from the asset folder when they exist.
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import type { MaterialOpts, PrefabContext } from '../src/core/types';

export interface Stage { scene: THREE.Scene; camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer; ctx: PrefabContext; render(dt: number): void }

export async function localStage(canvas: HTMLCanvasElement, q: URLSearchParams): Promise<Stage> {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 0.8;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 3000);
  const sky = new Sky();
  sky.scale.setScalar(2500);
  const u = sky.material.uniforms;
  u.turbidity!.value = 2.5; u.rayleigh!.value = 1.1; u.mieCoefficient!.value = 0.004; u.mieDirectionalG!.value = 0.8;
  const height = Number(q.get('sun') ?? 38), turn = Number(q.get('turn') ?? 50);
  const dir = new THREE.Vector3().setFromSphericalCoords(1, ((90 - height) * Math.PI) / 180, (turn * Math.PI) / 180);
  (u.sunPosition!.value as THREE.Vector3).copy(dir);
  u.showSunDisc!.value = 0;
  const sun = new THREE.DirectionalLight(0xfff0dc, 3.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.normalBias = 0.05; sun.shadow.bias = -0.0004;
  scene.add(sun, sun.target);
  const s = new THREE.Scene();
  s.add(sky);
  const env = new THREE.PMREMGenerator(renderer).fromScene(s, 0, 0.1, 3000);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.55;
  scene.background = env.texture;
  scene.backgroundIntensity = 0.55;
  const ground = new THREE.Mesh(new THREE.CircleGeometry(900, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#4e5236', roughness: 1 }));
  ground.receiveShadow = true;
  scene.add(ground);
  const loader = new THREE.TextureLoader();
  const cache = new Map<string, THREE.MeshStandardMaterial>();
  const src = '/.cache/vegetation-src/';
  const ctx: PrefabContext = {
    material: (id, o: MaterialOpts = {}) => {
      const key = id + JSON.stringify(o);
      let m = cache.get(key);
      if (!m) {
        cache.set(key, (m = new THREE.MeshStandardMaterial({ color: o.tint ?? '#ffffff', roughness: 0.9, side: o.doubleSide ? THREE.DoubleSide : THREE.FrontSide })));
        const mat = m;
        const get = (file: string, srgb: boolean) => loader.loadAsync(src + file).then((t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; });
        void Promise.all([get(`${id}__diff.jpg`, true), get(`${id}__nor.jpg`, false)]).then(([a, b]) => { mat.map = a; mat.normalMap = b; mat.needsUpdate = true; }, () => mat.color.set('#6b5847'));
      }
      return m;
    },
    plain: (o) => new THREE.MeshStandardMaterial({ color: o.color, roughness: o.roughness ?? 0.6 }),
    model: () => ({ lods: [], bounds: new THREE.Box3() }),
    rng: (seed) => { let a = seed * 7919 + 1; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; },
  };
  const resize = (): void => { renderer.setPixelRatio(devicePixelRatio); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
  addEventListener('resize', resize);
  resize();
  return {
    scene, camera, renderer, ctx,
    render: () => {
      const reach = Number(q.get('reach') ?? 45), c = sun.shadow.camera;
      const f = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).setY(0).normalize();
      sun.target.position.copy(camera.position).addScaledVector(f, reach * 0.7).setY(0);
      sun.position.copy(sun.target.position).addScaledVector(dir, 120);
      if (c.right !== reach) { c.left = c.bottom = -reach; c.right = c.top = reach; c.near = 1; c.far = 260; c.updateProjectionMatrix(); }
      renderer.render(scene, camera);
    },
  };
}
