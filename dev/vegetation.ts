// Vegetation viewer.
//   ?view=trees&ids=tree_pine,tree_birch&variant=1&season=summer   specimens side by side
//   ?view=lod&ids=tree_pine       one tree at three distances
//   ?view=forest | meadow | rocks | atlas
//   ?engine=0                     small stand-in instead of the real engine
// window.__app.cam([x,y,z],[tx,ty,tz],fov) moves the camera, window.__app.stats() prints costs.
import * as THREE from 'three';
import type { PrefabContext, PrefabParams } from '../src/core/types';
import { InstanceSystem } from '../src/world/instancing';
import { getPrefab, resolveParams } from '../src/world/prefabs/registry';
import { vegetationReady, useRenderer } from '../src/world/vegetation/index';
import { SPECIES } from '../src/world/vegetation/species';
import { localStage } from './vegetation.stage';

const q = new URLSearchParams(location.search);
const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const hud = document.querySelector<HTMLDivElement>('#hud')!;
const stage = await localStage(canvas, q);
const { scene, camera, ctx, renderer } = stage;
useRenderer(renderer);

const world = new InstanceSystem(40);
scene.add(world.root);
const protos = new Map<string, ReturnType<InstanceSystem['addProto']>>();
function put(id: string, x: number, z: number, params: PrefabParams = {}, scale = 1, yaw = 0, y = 0): void {
  const def = getPrefab(id);
  if (!def) throw new Error(`no prefab ${id}`);
  const p = resolveParams(def, params);
  const key = id + JSON.stringify(p);
  let proto = protos.get(key);
  if (!proto) {
    def.needs?.(p);
    const t = performance.now();
    proto = world.addProto(def.build(ctx, p));
    built.push([key, performance.now() - t]);
    protos.set(key, proto);
  }
  world.add(proto, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(scale, scale, scale)));
}
const built: [string, number][] = [];
const target = new THREE.Vector3(0, 6, 0);
function cam(p: number[], t: number[], fov = 50): void {
  camera.position.set(p[0]!, p[1]!, p[2]!);
  target.set(t[0]!, t[1]!, t[2]!);
  camera.fov = fov;
  camera.updateProjectionMatrix();
  camera.lookAt(target);
}
let seed = 1;
const rand = (): number => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const extra: PrefabParams = {};
for (const k of ['season', 'snow', 'height', 'variant']) { const v = q.get(k); if (v !== null) extra[k] = k === 'snow' ? v === '1' : k === 'season' ? v : Number(v); }
const view = q.get('view') ?? 'trees';
const ids = (q.get('ids') ?? 'tree_pine,tree_spruce,tree_birch').split(',');

if (view === 'trees') {
  const gap = Number(q.get('gap') ?? 13);
  ids.forEach((id, i) => put(id, (i - (ids.length - 1) / 2) * gap, 0, extra));
  cam([0, 1.7, Number(q.get('dist') ?? 26)], [0, Number(q.get('look') ?? 7), 0], 50);
} else if (view === 'lod') {
  ids.forEach((id, i) => { put(id, i * 14, 0, extra); });
  cam([0, 5, 16], [0, 6, 0]);
} else if (view === 'atlas') {
  const s = SPECIES[ids[0]!]!;
  const atlas = s.twig((q.get('season') ?? 'summer') as 'summer')();
  await vegetationReady();
  scene.background = new THREE.Color('#7f8fa8');
  const n = q.has('data') ? 1 : 0;
  const m = new THREE.MeshBasicMaterial({ map: atlas.target.textures[n]!, alphaTest: n ? 0 : 0.4, toneMapped: false });
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(10, 10), m).translateY(200));
  cam([0, 200, 11], [0, 200, 0], 50);
} else if (view === 'forest') {
  const n = Number(q.get('n') ?? 3000), half = Number(q.get('half') ?? 200);
  const kinds = ids.flatMap((id) => [1, 2, 3, 4].map((variant) => ({ id, variant })));
  const taken: [number, number][] = [];
  for (let i = 0, tries = 0; i < n && tries < n * 20; tries++) {
    const x = (rand() * 2 - 1) * half, z = (rand() * 2 - 1) * half;
    if (Math.abs(x) < 3 && z > -60) continue;
    if (taken.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < 7)) continue;
    taken.push([x, z]);
    const k = kinds[Math.floor(rand() * kinds.length)]!;
    put(k.id, x, z, { ...extra, variant: k.variant }, 0.75 + rand() * 0.45, rand() * 6.28);
    i++;
  }
  cam([0, 2.2, 40], [0, 4, 0], 75);
}
world.flush();
await vegetationReady();

let frames = 0;
const t0 = performance.now();
const quiet = q.has('shot');
function frame(): void {
  const t = (performance.now() - t0) / 1000;
  world.update(t, camera.position);
  stage.render(1 / 60);
  frames++;
  if (frames % 30 === 0 && !quiet) hud.textContent = `${renderer.info.render.calls} calls  ${(renderer.info.render.triangles / 1000).toFixed(0)}k tris`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
(window as unknown as { __app: unknown }).__app = {
  cam, put, world, scene, renderer, THREE,
  stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, ...world.stats(), textures: renderer.info.memory.textures, built }),
  parts: (id: string) => { for (const [k, p] of protos) if (k.startsWith(id)) return p.result.parts.map((x) => [x.range?.join('-'), (x.geometry.index?.count ?? 0) / 3, x.geometry.getAttribute('position').count]); return null; },
};
setTimeout(() => { (window as unknown as { __ready: boolean }).__ready = true; }, 1200);
export type { PrefabContext };
