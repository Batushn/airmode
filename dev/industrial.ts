// The industrial kit put together the way a map does it, through buildWorld(). Single prefabs: dev/world.html?prefab=<id>.
//   ?scene=works|port|site|rail|power   &sky=<id> &quality=low|medium|high|ultra &probes=0 &hud=1
// Drag to look, W A S D Q E to fly, shift is faster.
// window.__app: scene(id, sky?), cam([pos], [target], fov?), sky(id), stats(), views (named cameras of the scene), view(name)
import * as THREE from 'three';
import { GRAPHICS_PRESETS } from '../src/core/defaults';
import type { EnvDef, MapDef, ObjectDef, PrefabParams, QualityLevel, Vec3 } from '../src/core/types';
import { Engine } from '../src/render/engine';
import { buildWorld, type LiveWorld } from '../src/world/build';
import { loadPrefabModules } from '../src/world/prefabs/registry';

type Item = [prefab: string, x: number, z: number, yaw?: number, params?: PrefabParams, y?: number];
interface Scene { ground: string; sky: string; radius: number; items: Item[]; views: Record<string, [Vec3, Vec3, number?]> }

const SCENES: Record<string, Scene> = {
  // Abandoned works: frame building, hall, warehouse, chimney, pipes between them
  works: {
    ground: 'dry_ground_rocks', sky: 'industrial_sunset', radius: 90,
    items: [
      ['concrete_frame', -24, -12, 0, { floors: 4, bays_x: 5, bays_z: 3 }], ['factory_hall', 18, -20, 0, { broken: 0.6 }], ['brick_warehouse', -26, 30, 90, { floors: 3 }],
      ['chimney', 2, -44, 0, { height: 46, open: true }], ['water_tower', 44, 22, 20], ['pipe_bridge', -2, 8, 90, { span: 30, height: 6 }], ['pipe_rack', 24, 18, 0, { bays: 5 }],
      ['container', 6, 24, 62, { doors: 'through', color: 'red', graffiti: 0.8 }], ['container', 14, 32, 8, { length: '6', color: 'blue', doors: 'open' }], ['rubble_pile', -4, -8, 0, { radius: 3.4, height: 1.4, slabs: 6 }], ['rubble_pile', -10, 16, 40, { seed: 4 }],
      ['chainlink_fence', 40, 44, 0, { panels: 12, holes: 0.25 }], ['yard_clutter', 2, 14, 0, { type: 'mixed', count: 12, radius: 3 }], ['yard_clutter', -9, -1, 0, { type: 'tyres', count: 7 }], ['cable_drum', 10, 12, 30], ['cable_drum', 12.4, 13, 80, { lying: true, cable: 0 }],
      ['pallet_stack', 5, 5, 12, { type: 'empty', count: 3 }], ['skip', 30, 4, 25, {}], ['bunker', 50, -34, -20], ['conveyor', 46, -4, 90, { length: 30, rise: 10 }], ['silo', 62, -16, 90, { count: 3 }],
    ],
    views: { yard: [[8, 2.4, 40], [-8, 5, -10], 80], roof: [[-46, 24, 26], [0, 6, -14], 65], inside: [[-34, 1.9, -8], [-14, 1.8, -14], 90], hall: [[14, 2.6, 0], [20, 3, -34], 90], bridge: [[-2, 7.6, 26], [-2, 7.4, -10], 90] },
  },
  // Container terminal. The water side is -z.
  port: {
    ground: 'worn_asphalt', sky: 'golden_hour', radius: 190,
    items: [
      ['sts_crane', -36, 4, 0, { raise: 0 }], ['sts_crane', 34, 4, 0, { raise: 0, color: '#b5342a', trolley: 0.7 }],
      ...[0, 1, 2].flatMap((r): Item[] => [-62, -20, 22, 64].map((x, i): Item => ['container_stack', x, 44 + r * 26, 0, { seed: 1 + i + r * 4, cols: 5, rows: 2, tiers: 4 }])),
      ['gantry_crane', -20, 70, 0, { span: 32, height: 17 }], ['straddle_carrier', 4, 28, 90], ['reach_stacker', -52, 26, 30], ['container', 12, 22, 78, { doors: 'through' }], ['container', -6, 18, 100, { doors: 'open', color: 'orange' }],
      ['floodlight_mast', 0, 57, 0, { height: 30 }], ['floodlight_mast', 84, 57, 0, { height: 30 }], ['jersey_barrier', 46, 24, 0, { count: 8, type: 'striped' }],
    ],
    views: { quay: [[-70, 6, 22], [0, 14, 0], 75], lane: [[-41, 3, 22], [-41, 4, 110], 85], crane: [[-36, 22, 40], [-36, 26, -30], 80], high: [[90, 46, 110], [0, 6, 30], 60] },
  },
  // Building site around a tall skeleton
  site: {
    ground: 'dirt_floor', sky: 'overcast', radius: 80,
    items: [
      ['concrete_frame', 0, -12, 0, { floors: 12, bays_x: 4, bays_z: 3, walls: 0.12, broken: 0.05, graffiti: 0, stairs: true }], ['scaffolding', 0, -1, 0, { bays: 9, levels: 9, net: 0.45 }], ['tower_crane', 22, -18, 0, { height: 62, jib: 48, load: 'beams' }],
      ['hoarding', -4, 40, 0, { panels: 18, type: 'ply', graffiti: 0.6 }], ['excavator', -22, 14, 140, { boom: 38 }], ['mixer_truck', 10, 20, -60], ['material_pile', -26, 26, 0, { type: 'gravel' }], ['material_pile', -14, 30, 0, { type: 'sand', radius: 3 }], ['site_cabin', 28, 22, 90, { levels: 2 }],
      ['site_toilet', 24, 34, 200], ['ibeam_stack', 4, 30, 12], ['pipe_stack', -6, 22, 90], ['pallet_stack', 14, 32, 4, { type: 'bricks', count: 3 }], ['pallet_stack', 18, 30, 10, { type: 'bags', count: 2 }], ['concrete_mixer', 0, 12, 40], ['wheel_loader', -30, 4, 60], ['work_light', -8, 8, 180], ['skip', 34, 4, 90], ['cable_drum', 8, 12, 0],
    ],
    views: { gate: [[-30, 3, 36], [6, 14, -10], 80], up: [[14, 4, 14], [2, 34, -12], 85], floor: [[-9, 27, -4], [6, 26.5, -18], 90], top: [[34, 60, 30], [0, 34, -12], 65] },
  },
  // Goods yard with a tunnel at one end and a viaduct
  rail: {
    ground: 'gravel_ground_01', sky: 'noon_clouds', radius: 130,
    items: [
      ['rail_track', 0, 0, 0, { length: 150, tracks: 4 }], ['freight_wagon', -20, -6.3, 0, { track: false, type: 'box', count: 3 }, 0.61], ['freight_wagon', 30, -2.1, 0, { track: false, type: 'tank', count: 2, seed: 3 }, 0.61], ['freight_wagon', -34, 2.1, 0, { track: false, type: 'gondola', count: 2, seed: 5, color: '#3f5a6b' }, 0.61], ['freight_wagon', 34, 6.3, 0, { track: false, type: 'flat', count: 2, seed: 7 }, 0.61],
      ['catenary', 0, 0, 0, { masts: 4, spacing: 45, type: 'portal', tracks: 4 }], ['viaduct', 0, 46, 0, { type: 'arch', spans: 6, span: 16, height: 14, graffiti: 0.6 }], ['truss_bridge', 0, -50, 0, { spans: 3 }], ['tunnel_portal', 78, 0, -90, { width: 9 }], ['loading_dock', -40, 26, 180, { doors: 4 }], ['forklift', -34, 18, 200, { load: true, lift: 0.6 }],
      ['tank_farm', 60, 24, 0, { cols: 2, rows: 1 }], ['yard_clutter', -10, 14, 0, { type: 'barrels', count: 10 }], ['chainlink_fence', 20, 14, 0, { panels: 16, barbed: true }],
    ],
    views: { yard: [[-60, 3, 12], [10, 3, -4], 80], arches: [[-30, 5, 66], [10, 6, 30], 80], under: [[-26, 2.6, 4.2], [40, 3, 4.2], 85], truss: [[-56, 14, -50], [40, 12, -50], 80] },
  },
  // Power station: towers, turbine hall, coal, lines
  power: {
    ground: 'withered_grass', sky: 'clear_morning', radius: 330,
    items: [
      ['cooling_tower', -90, -60, 0, { height: 90 }], ['cooling_tower', -10, -110, 0, { height: 90, seed: 2 }], ['cooling_tower', 80, -90, 0, { height: 90, seed: 3 }], ['power_station', 0, 20, 0], ['conveyor', 60, 20, 180, { length: 60, rise: 22, cover: 'gallery' }], ['material_pile', 100, 24, 0, { type: 'coal', radius: 20, height: 9, stretch: 1.6 }],
      ['pipe_bridge', -40, 6, 0, { span: 36, height: 8, size: 3 }], ['tank_farm', -80, 50, 0], ['power_pylon', 60, 100, 0], ['power_pylon', 60, 190, 0], ['wind_turbine', 180, -60, 30], ['wind_turbine', 240, 40, 30, { seed: 3 }], ['solar_field', -120, 120, 0, { rows: 6, tables: 5 }], ['wheel_loader', 78, 40, 40], ['dump_truck', 70, 52, -80],
    ],
    views: { wide: [[150, 40, 170], [0, 34, -40], 60], leg: [[-90, 4, 0], [-90, 24, -60], 90], yard: [[40, 5, 70], [0, 20, 0], 80], inside: [[-14, 4, 30], [14, 6, 10], 90] },
  },
};

const q = new URLSearchParams(location.search), n = (k: string, d: number): number => (q.has(k) ? Number(q.get(k)) : d);
const canvas = document.getElementById('c') as HTMLCanvasElement, hud = document.getElementById('hud')!;
const engine = await Engine.create(canvas, { ...GRAPHICS_PRESETS[(q.get('quality') ?? 'high') as QualityLevel], auto_resolution: false, probes: n('probes', 1) > 0, motion_blur: 0 });
engine.setLens(null);
engine.setFeed({ style: 'clean', signal: 1, vignette: 0, grain: 0, sharpen: 0.2 });
await loadPrefabModules();
const cam = engine.camera, ground = new THREE.Mesh(new THREE.CircleGeometry(1200, 64).rotateX(-Math.PI / 2));
ground.receiveShadow = true;
engine.scene.add(ground);

let world: LiveWorld | null = null, current: Scene = SCENES.works!, built = 0, time = 0;
const env: EnvDef = { sky: 'noon_clouds', exposure: n('ev', 0), wind: { x: 2.5, z: 1, turbulence: 0.3, gust: 0.4 } };
const frames = async (k: number): Promise<void> => { for (let i = 0; i < k; i++) await new Promise((r) => requestAnimationFrame(r)); };
function look(pos: Vec3, target: Vec3, fov = 80): void { cam.fov = fov; cam.position.set(...pos); cam.lookAt(...target); engine.cut(); }
function view(name: string): void { const v = current.views[name]; if (v) look(...v); }
async function sky(id: string): Promise<void> { env.sky = id; await engine.setEnvironment({ ...env }); if (world) await world.setEnvironment({ ...env }); await frames(20); }
async function scene(id: string, skyId?: string): Promise<object> {
  current = SCENES[id] ?? current;
  env.sky = skyId ?? current.sky;
  await engine.setEnvironment({ ...env });
  ground.material = engine.materials.material(current.ground);
  const objects = current.items.map(([prefab, x, z, yaw = 0, params, y = 0], i): ObjectDef => ({ id: `${prefab}-${i}`, prefab, pos: [x, y, z], rot: [0, yaw, 0], params }));
  const def: MapDef = { version: 1, id: `industrial-${id}`, name: { en: id, tr: id }, author: 'dev', blurb: { en: '', tr: '' }, category: 'freestyle', scale: 'large', difficulty: 1, tags: [], env: { ...env }, objects, scatter: [], spawns: [{ pos: [0, 0.3, 20], yaw: 0 }], courses: [], bounds: { radius: current.radius, ceiling: 150 } };
  world?.dispose();
  const t = performance.now();
  world = await buildWorld(def, engine, null);
  built = performance.now() - t;
  for (const p of world.problems()) console.warn(`${p.object ?? ''}: ${p.text.en}`);
  view(Object.keys(current.views)[0]!);
  await engine.materials.settled();
  await frames(30);
  return stats();
}
const stats = (): object => ({ buildMs: Math.round(built), calls: engine.stats.calls, ktris: Math.round(engine.stats.triangles / 1000), gpuMs: +engine.stats.gpuMs.toFixed(2), frameMs: +engine.stats.frameMs.toFixed(2) });

const keys = new Set<string>(), move = new THREE.Vector3(), euler = new THREE.Euler(0, 0, 0, 'YXZ');
addEventListener('keydown', (e) => keys.add(e.code));
addEventListener('keyup', (e) => keys.delete(e.code));
canvas.addEventListener('pointermove', (e) => { if (!e.buttons) return; euler.setFromQuaternion(cam.quaternion); euler.y -= e.movementX * 0.003; euler.x = Math.max(-1.55, Math.min(1.55, euler.x - e.movementY * 0.003)); euler.z = 0; cam.quaternion.setFromEuler(euler); });
let last = performance.now(), count = 0;
function loop(now: number): void {
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)), key = (a: string, b: string): number => Number(keys.has(a)) - Number(keys.has(b));
  last = now; time += dt;
  move.set(key('KeyD', 'KeyA'), key('KeyE', 'KeyQ'), key('KeyS', 'KeyW')).multiplyScalar(dt * (keys.has('ShiftLeft') ? 40 : 10)).applyQuaternion(cam.quaternion);
  cam.position.add(move);
  cam.updateMatrixWorld();
  world?.update(dt, time, cam);
  engine.render(dt);
  if (q.has('hud') && ++count % 20 === 0) hud.textContent = JSON.stringify(stats());
  requestAnimationFrame(loop);
}
Object.assign(window, { __app: { engine, scene, sky, stats, view, cam: look, views: () => Object.keys(current.views), get world() { return world; } } });
requestAnimationFrame(loop);
console.log('[dev]', JSON.stringify(await scene(q.get('scene') ?? 'works', q.get('sky') ?? undefined)));
Object.assign(window, { __ready: true });
