// Models and textures in the light, haze, shadows and post processing of the game.
//   ?ids=Barrel_01,wooden_crate_01,...   models, set up in rows on the ground (manifest ids, tags or prefixes)
//   &width=12        length of a row in metres      &gap=0.6     space between the models
//   &sky=noon_clouds &ground=asphalt_02             &quality=low|medium|high|ultra
//   &yaw=25&pitch=14&dist=1&fov=50                  camera around the middle of the yard, dist 1 = everything in view
//   &compose=kit/wall@0,0,0;kit/wall@3,0,0,90      models at fixed places instead of rows: x,y,z and rotation in degrees
//   &walls=red_brick,concrete_wall_008,...          3 x 3 m panels with these textures behind the models
//   &lod=0..3        fixed level, default: by distance like in the game
//   window.__app.set({...same keys}) changes the running page, __app.stats() returns calls, triangles, ms and memory.
import * as THREE from 'three';
import type { LoadedModel } from '../src/core/assets';
import { GRAPHICS_PRESETS } from '../src/core/defaults';
import type { QualityLevel } from '../src/core/types';
import { Engine } from '../src/render/engine';

type Options = Record<string, string | number | undefined>;
declare global { interface Window { __ready?: boolean; __app?: unknown } }
const opt: Options = Object.fromEntries(new URLSearchParams(location.search));
const num = (k: string, d: number): number => (opt[k] === undefined ? d : Number(opt[k]));

const engine = await Engine.create(document.getElementById('c') as HTMLCanvasElement, { ...GRAPHICS_PRESETS[String(opt.quality ?? 'high') as QualityLevel], auto_resolution: false });
const { assets, scene, camera, materials } = engine;
const yard = new THREE.Group(), box = new THREE.Box3();
scene.add(yard);
interface Item { levels: { distance: number; group: THREE.Group }[]; at: THREE.Vector3 }
let items: Item[] = [];

function pick(ids: string): string[] {
  const all = assets.manifest.models;
  return ids.split(',').filter(Boolean).flatMap((q) => {
    if (q in all) return [q];
    const byTag = Object.keys(all).filter((id) => all[id]!.tags.includes(q) && !id.includes('/'));
    return byTag.length ? byTag : Object.keys(all).filter((id) => id.startsWith(q));
  });
}

function place(model: LoadedModel, x: number, y: number, z: number, turn = 0): Item {
  const at = new THREE.Vector3(x, y, z);
  const levels = model.lods.map((lod) => {
    const group = new THREE.Group();
    for (const p of lod.parts) {
      const m = new THREE.Mesh(p.geometry, p.material);
      m.applyMatrix4(p.matrix);
      m.castShadow = !p.material.transparent || !!p.material.userData.depthMaterial;
      m.receiveShadow = true;
      group.add(m);
    }
    group.position.copy(at);
    group.rotation.y = THREE.MathUtils.degToRad(turn);
    yard.add(group);
    return { distance: lod.distance, group };
  });
  return { levels, at };
}

async function build(): Promise<void> {
  yard.clear();
  items = [];
  box.makeEmpty();
  const fixed = String(opt.compose ?? '').split(';').filter(Boolean).map((t) => { const [id, at] = t.split('@'); return { id: id!, at: (at ?? '0,0,0').split(',').map(Number) }; });
  await Promise.all(fixed.map(async ({ id, at: [x = 0, y = 0, z = 0, turn = 0] }) => {
    const m = materials.adopt(await assets.model(id)), item = place(m, x, y, z, turn);
    items.push(item);
    box.union(m.bounds.clone().applyMatrix4(new THREE.Matrix4().makeRotationY(THREE.MathUtils.degToRad(turn)).setPosition(x, y, z)));
  }));
  const ids = fixed.length ? [] : pick(String(opt.ids ?? 'Barrel_01,wooden_crate_01,concrete_road_barrier,boulder_01')), width = num('width', 12), gap = num('gap', 0.6);
  const models = await Promise.all(ids.map(async (id) => materials.adopt(await assets.model(id))));
  let x = 0, z = 0, depth = 0;
  const row: Item[] = [], size = new THREE.Vector3();
  const flush = (): void => { for (const i of row) { i.at.x -= (x - gap) / 2; for (const l of i.levels) l.group.position.x = i.at.x; } row.length = 0; };
  for (const m of models) {
    m.bounds.getSize(size);
    if (x > 0 && x + size.x > width) { flush(); z += depth + gap; x = 0; depth = 0; }
    // Lamps hang at 3 m, things on walls at 1.4 m, everything else stands on the ground.
    const y = m.info.tags.includes('ceiling') ? 3 - m.bounds.max.y : m.info.tags.includes('wall') && size.y < 1.2 ? 1.4 : -m.bounds.min.y;
    row.push(place(m, x - m.bounds.min.x, y, z - m.bounds.min.z));
    items.push(row.at(-1)!);
    box.expandByPoint(new THREE.Vector3(0, y + m.bounds.max.y, z)).expandByPoint(new THREE.Vector3(0, 0, z + size.z));
    x += size.x + gap;
    depth = Math.max(depth, size.z);
    box.min.x = Math.min(box.min.x, -x / 2); box.max.x = Math.max(box.max.x, x / 2);
  }
  if (row.length) flush();
  const walls = String(opt.walls ?? '').split(',').filter(Boolean), edge = box.min.z - 1.2;
  walls.forEach((id, i) => {
    const w = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 0.2), materials.material(id));
    w.position.set((i - (walls.length - 1) / 2) * 3.1, 1.5, edge);
    w.castShadow = w.receiveShadow = true;
    yard.add(w);
    box.expandByObject(w);
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), materials.material(String(opt.ground ?? 'asphalt_02')));
  ground.receiveShadow = true;
  yard.add(ground);
  yard.updateMatrixWorld(true);
}

async function env(): Promise<void> {
  await engine.setEnvironment({ sky: String(opt.sky ?? 'noon_clouds'), sky_rotation: num('rot', 0), exposure: num('ev', 0), wetness: num('wet', 0), wind: { x: num('wind', 2), z: 1, turbulence: 0.3, gust: 0.3 } });
  engine.setGround(new THREE.Color(0.12, 0.11, 0.1));
}

const centre = new THREE.Vector3(), extent = new THREE.Vector3();
function look(): void {
  box.getCenter(centre); box.getSize(extent);
  const yaw = THREE.MathUtils.degToRad(num('yaw', 25)), pitch = THREE.MathUtils.degToRad(num('pitch', 14)), fov = num('fov', 50);
  engine.setLens(null);
  camera.fov = fov;
  const t = Math.tan(THREE.MathUtils.degToRad(fov / 2)), a = innerWidth / innerHeight;
  const d = (Math.max((extent.x / 2) * Math.cos(yaw) + (extent.z / 2) * Math.abs(Math.sin(yaw)), extent.y * 0.55 * a) / (t * a) + extent.z * 0.35) * num('dist', 1);
  camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(d).add(centre);
  camera.position.y = Math.max(0.15, camera.position.y);
  camera.lookAt(centre.x + num('panx', 0), centre.y + num('pany', 0), centre.z);
}
function frame(dt: number): void {
  for (const i of items) {
    const d = camera.position.distanceTo(i.at), fixed = opt.lod === undefined ? -1 : Math.min(num('lod', 0), i.levels.length - 1);
    let use = 0;
    i.levels.forEach((l, k) => { if (d >= l.distance) use = k; });
    i.levels.forEach((l, k) => { l.group.visible = k === (fixed < 0 ? use : fixed); });
  }
  engine.render(dt);
}
let last = performance.now();
function loop(): void {
  const now = performance.now();
  frame(Math.min(0.05, (now - last) / 1000));
  last = now;
  requestAnimationFrame(loop);
}
const settle = async (n: number): Promise<void> => { for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(r)); };

const app = {
  engine, THREE,
  async set(o: Options): Promise<void> {
    for (const [k, v] of Object.entries(o)) if (v === null) delete opt[k]; else opt[k] = v;
    if (['ids', 'compose', 'width', 'gap', 'walls', 'ground'].some((k) => k in o)) await build();
    if (['sky', 'rot', 'ev', 'wet', 'wind'].some((k) => k in o)) await env();
    await materials.settled();
    look();
    engine.cut();
    await settle(45);
  },
  stats: () => ({ calls: engine.stats.calls, triangles: engine.stats.triangles, gpuMs: +engine.stats.gpuMs.toFixed(2), fps: Math.round(engine.stats.fps), texturesMB: Math.round(assets.memory.textures / 1048576), geometryMB: +(assets.memory.geometry / 1048576).toFixed(1) }),
};
await Promise.all([build(), env()]);
await materials.settled();
look();
await engine.precompile();
requestAnimationFrame(loop);
await settle(45);
console.info('[dev]', JSON.stringify(app.stats()));
Object.assign(window, { __app: app, __ready: true });
