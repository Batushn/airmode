// Vegetation viewer on the real engine and the real ground.
//   ?view=trees&ids=tree_pine,tree_birch&variant=1&season=summer   specimens side by side (gap, dist, look)
//   ?view=forest&ids=tree_pine,tree_spruce&n=3000&half=200         a wood with a clearing along -Z
//   ?view=meadow   grass and flowers          ?view=rocks   rock field
//   ?view=atlas&ids=pine | cover              baked twig pictures of a species, or all ground plants
//   &sky=noon_clouds &rot=0 &q=high &ground=meadow|lawn|dry|forest|heath|dune|wheat|sunflowers|reeds|snow &grass=1 &h=0.27 &wind=3 &wet=0
//   &col=1 colliders, &hud=1 numbers
// Drag to look, WASD + QE to fly. window.__app: cam([x,y,z],[tx,ty,tz],fov), put(id,x,z,params,scale,yaw), stats(), parts(id), bench()
import * as THREE from 'three';
import { GRAPHICS_PRESETS } from '../src/core/defaults';
import type { EnvDef, GroundCover, PrefabParams, QualityLevel, TerrainDef } from '../src/core/types';
import { Engine } from '../src/render/engine';
import { simTools } from '../src/sim/tools';
import { localColliders } from '../src/world/collision';
import { InstanceSystem } from '../src/world/instancing';
import { createPrefabContext } from '../src/world/prefabs/context';
import { allPrefabs, getPrefab, resolveParams } from '../src/world/prefabs/registry';
import { Terrain } from '../src/world/terrain/terrain';
import { Grass, useRenderer, vegetationReady } from '../src/world/vegetation/index';
import { coverAtlas } from '../src/world/vegetation/cover';
import { SPECIES } from '../src/world/vegetation/species';

const q = new URLSearchParams(location.search), num = (k: string, d: number): number => (q.has(k) ? Number(q.get(k)) : d);
const canvas = document.querySelector<HTMLCanvasElement>('#view')!, hud = document.querySelector<HTMLDivElement>('#hud')!;
const view = q.get('view') ?? 'trees', quality = (q.get('q') ?? 'high') as QualityLevel;
const engine = await Engine.create(canvas, { ...GRAPHICS_PRESETS[quality], auto_resolution: false, motion_blur: 0, ...(q.has('foliage') ? { foliage: num('foliage', 1) } : {}), ...(q.has('aa') ? { antialias: q.get('aa') as 'msaa' } : {}) });
useRenderer(engine.renderer);
const env: EnvDef = { sky: q.get('sky') ?? 'noon_clouds', sky_rotation: num('rot', 0), wetness: num('wet', 0), wind: { x: num('wind', 3), z: num('wind', 3) * 0.4, turbulence: 0.35, gust: 0.4 } };
await engine.setEnvironment(env);
const cover = (q.get('ground') ?? (view === 'forest' ? 'forest' : view === 'rocks' ? 'heath' : 'meadow')) as GroundCover;
const base: Record<string, string> = { forest: 'forrest_ground_01', dry: 'withered_grass', heath: 'sparse_grass', dune: 'sand_01', snow: 'snow_02', wheat: 'dry_ground_rocks', sunflowers: 'dry_ground_rocks' };
const ground: TerrainDef = {
  size: 512, resolution: 513, horizon: cover === 'snow' ? 'mountains' : 'plains',
  ops: [{ op: 'fbm', amp: num('amp', 3), freq: 0.006, octaves: 4, seed: 4, warp: 0.2, gain: 0.4 }, { op: 'flat', height: 0 }].slice(0, q.has('flat') ? 2 : 1) as TerrainDef['ops'],
  layers: [
    { texture: base[cover] ?? 'leafy_grass', grass: 1, cover, ...(cover === 'forest' ? { tint: '#8d8271' } : {}) },
    { texture: cover === 'forest' ? 'forest_leaves_02' : cover === 'snow' ? 'snow_02' : cover === 'dune' ? 'sand_01' : cover === 'dry' ? 'withered_grass' : 'sparse_grass', mask: 'noise', noise: 0.5, grass: cover === 'forest' ? 0.45 : 0.7, cover, ...(cover === 'forest' ? { tint: '#a89a86' } : {}) },
  ],
  grass: { density: num('grass', 1), height: num('h', 0.27), dry: num('dry', 0) },
};
const terrain = await Terrain.create(ground, engine, env, simTools());
engine.scene.add(terrain.root);
engine.setGround(terrain.albedo);
const grass = num('grass', 1) > 0 ? new Grass(terrain, ground.grass!, engine) : null;
if (grass) engine.scene.add(grass.root);

const world = new InstanceSystem(40), ctx = createPrefabContext(engine);
engine.scene.add(world.root);
const protos = new Map<string, ReturnType<InstanceSystem['addProto']>>(), built: [string, number][] = [];
const extras = new THREE.Group();
engine.scene.add(extras);
async function put(id: string, x: number, z: number, params: PrefabParams = {}, scale = 1, yaw = 0, y = 0): Promise<void> {
  const def = getPrefab(id);
  if (!def) throw new Error(`no prefab ${id}`);
  const p = resolveParams(def, params), key = id + JSON.stringify(p);
  let proto = protos.get(key);
  if (!proto) {
    await ctx.preload([{ def, params: p }]);
    const t = performance.now(), result = def.build(ctx, p);
    built.push([key, Math.round(performance.now() - t)]);
    protos.set(key, (proto = world.addProto(result)));
  }
  const placed = proto, m = new THREE.Matrix4().compose(new THREE.Vector3(x, terrain.height(x, z) + y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(scale, scale, scale));
  world.add(placed, m);
  if (q.has('col')) for (const c of localColliders(placed.result.colliders)) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(c.positions, 3)); g.setIndex(new THREE.BufferAttribute(c.indices, 1));
    const w = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#30ff70', wireframe: true })); w.applyMatrix4(m); extras.add(w);
  }
}
const camera = engine.camera, look = new THREE.Euler(0, 0, 0, 'YXZ');
/** Heights are above the ground at that place. */
function cam(p: number[], t: number[], fov = 50): void {
  camera.position.set(p[0]!, p[1]! + terrain.height(p[0]!, p[2]!), p[2]!);
  camera.fov = fov;
  camera.lookAt(t[0]!, t[1]! + terrain.height(t[0]!, t[2]!), t[2]!);
  look.setFromQuaternion(camera.quaternion);
  engine.cut();
}
let seed = 1;
const rand = (): number => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
async function scatter(ids: string[], n: number, half: number, gap: number, o: { extra?: PrefabParams; scale?: [number, number]; lane?: number; sink?: number } = {}): Promise<void> {
  const kinds = ids.flatMap((id) => { const v = getPrefab(id)?.params?.find((p) => p.key === 'variant'); return Array.from({ length: v?.max ?? 1 }, (_, i) => ({ id, variant: i + 1 })); }) as { id: string; variant: number }[];
  const grid = new Set<string>(), key = (x: number, z: number): string => `${Math.floor(x / gap)},${Math.floor(z / gap)}`;
  for (let i = 0, tries = 0; i < n && tries < n * 20; tries++) {
    const x = (rand() * 2 - 1) * half, z = (rand() * 2 - 1) * half;
    if (Math.abs(x) < (o.lane ?? 0) || grid.has(key(x, z))) continue;
    grid.add(key(x, z));
    const k = kinds[Math.floor(rand() * kinds.length)]!, [a, b] = o.scale ?? [0.75, 1.2];
    await put(k.id, x, z, { ...o.extra, variant: k.variant }, a + rand() * (b - a), rand() * 6.28, -(o.sink ?? 0));
    i++;
  }
}

/** Hangs a baked picture in the sky and looks at it. */
async function showAtlas(id: string, data = q.has('data')): Promise<void> {
  const target = id === 'cover' ? coverAtlas(256) : SPECIES[id]!.twig((q.get('season') ?? 'summer') as 'summer')().target;
  await vegetationReady();
  extras.clear();
  const m = new THREE.MeshBasicMaterial({ map: target.textures[data ? 1 : 0]!, alphaTest: data ? 0 : 0.4, side: THREE.DoubleSide });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry((10 * target.width) / target.height, 10), m), back = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ color: '#59636f' }));
  sheet.position.set(0, 200, 0); back.position.set(0, 200, -0.5);
  extras.add(sheet, back);
  extras.updateMatrixWorld(true);
  camera.position.set(0, 200, 11); look.set(0, 0, 0); camera.fov = 50;
  engine.cut();
}

const extra: PrefabParams = {};
for (const k of ['season', 'snow', 'height', 'variant', 'length', 'width']) { const v = q.get(k); if (v !== null) extra[k] = k === 'snow' ? v === '1' : k === 'season' ? v : Number(v); }
const ids = (q.get('ids') ?? (view === 'forest' ? 'tree_pine,tree_spruce,tree_birch' : 'tree_pine,tree_spruce,tree_birch')).split(',');
if (view === 'trees') {
  const gap = num('gap', 13);
  for (const [i, id] of ids.entries()) await put(id, (i - (ids.length - 1) / 2) * gap, 0, extra);
  cam([0, 1.7, num('dist', 26)], [0, num('look', 7), 0], 50);
} else if (view === 'atlas') {
  await showAtlas(ids[0]!);
} else if (view === 'forest') {
  const n = num('n', 3000);
  await scatter(ids, n, num('half', 200), 2.6, { extra, lane: 3 });
  if (q.has('under')) await scatter((q.get('under') || 'bush_b,sapling_spruce').split(','), Math.round(n / 6), num('half', 200), 2, { lane: 2.5 });
  cam([0, 2.2, 40], [0, 4, 0], 75);
} else if (view === 'meadow') {
  if (q.has('ids')) await scatter(ids, num('n', 60), 180, 9, { extra, lane: 12 });
  cam([0, 1.2, 0], [0, 0.6, -8], 75);
} else if (view === 'rocks') {
  const rocks = allPrefabs().filter((p) => p.category === 'rock').map((p) => p.id);
  if (q.has('ids')) await scatter(ids, num('n', 200), 120, 5, { extra });
  else for (const [i, id] of rocks.entries()) await put(id, ((i % 8) - 3.5) * num('gap', 9), -Math.floor(i / 8) * num('gap', 9), extra);
  cam([0, 4, 16], [0, 0, -8], 60);
}
world.flush();
await engine.materials.settled();
await vegetationReady();
engine.invalidateShadows();

const keys = new Set<string>(), move = new THREE.Vector3();
addEventListener('keydown', (e) => keys.add(e.code));
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('pointermove', (e) => { if (e.buttons) { look.y -= e.movementX * 0.003; look.x = Math.min(1.5, Math.max(-1.5, look.x - e.movementY * 0.003)); } });
let time = 0, last = performance.now(), frames = 0, still = false;
function frame(dt: number): void {
  time += dt;
  move.set(Number(keys.has('KeyD')) - Number(keys.has('KeyA')), Number(keys.has('KeyE')) - Number(keys.has('KeyQ')), Number(keys.has('KeyS')) - Number(keys.has('KeyW'))).multiplyScalar(dt * (keys.has('ShiftLeft') ? 50 : 8));
  camera.quaternion.setFromEuler(look);
  camera.position.add(move.applyQuaternion(camera.quaternion));
  camera.updateMatrixWorld(true);
  world.setLod(engine.settings.view_distance, quality === 'low' ? 2.2 : quality === 'medium' ? 1.5 : 1);
  world.update(time, camera.position);
  terrain.update(dt, time, camera);
  grass?.update(dt, time, camera);
  engine.render(dt);
}
const stats = (): object => ({ calls: engine.stats.calls, tris: engine.stats.triangles, gpu: engine.stats.gpuMs, grass: grass?.stats, terrain: terrain.triangles, ...world.stats(), textures: engine.renderer.info.memory.textures });
/** Milliseconds per frame with a drained queue. */
async function bench(n = 60): Promise<object> {
  const gl = engine.renderer.getContext(), px = new Uint8Array(4), was = still;
  const drain = (): void => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  still = true;
  for (let i = 0; i < 10; i++) frame(1 / 60);
  drain();
  const t0 = performance.now();
  let cpu = 0;
  for (let i = 0; i < n; i++) { const a = performance.now(); frame(1 / 90); cpu += performance.now() - a; if (i % 8 === 0) await new Promise((r) => { setTimeout(r); }); }
  drain();
  still = was;
  const passes = Object.fromEntries(Object.entries((engine as unknown as { timings?: Record<string, number> }).timings ?? {}).map(([k, v]) => [k, Number(v.toFixed(2))]));
  return { wall: Number(((performance.now() - t0) / n).toFixed(2)), cpu: Number((cpu / n).toFixed(2)), passes, ...stats() };
}
function loop(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!still) frame(dt);
  if (++frames % 30 === 0 && q.has('hud')) hud.textContent = `${engine.stats.calls} calls  ${(engine.stats.triangles / 1000).toFixed(0)}k tris  ${engine.stats.gpuMs.toFixed(1)} ms`;
  requestAnimationFrame(loop);
}
Object.assign(window, {
  __app: {
    cam, put, showAtlas, world, terrain, grass, engine, THREE, stats, bench, built, ids: () => allPrefabs().map((p) => p.id),
    parts: (id: string) => { for (const [k, p] of protos) if (k.startsWith(id)) return p.result.parts.map((x) => [x.range?.join('-'), (x.geometry.index?.count ?? 0) / 3, x.geometry.getAttribute('position').count]); return null; },
  },
});
for (let i = 0; i < 20; i++) frame(1 / 30);
requestAnimationFrame(loop);
setTimeout(() => { Object.assign(window, { __ready: true }); }, 600);
