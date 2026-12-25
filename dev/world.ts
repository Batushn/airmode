// World and prefab viewer. Everything goes through buildWorld(), so what you see is what a map gets.
//   ?prefab=<id>&p.<param>=<value>   turntable of any registered prefab (several: ?prefab=cone,tyre_stack)
//   ?category=<category|tag>         contact sheet with labels
//   ?map=<demo | demo-night | id of src/maps | url of a json file>
//   ?stress=4000                     thousands of mixed objects, prints build time, calls and triangles
//   &quality=low|medium|high|ultra &sky=<id> &ground=<texture id|none> &probes=1 &yaw=35 &pitch=12 &dist=1 (times the size) &fov=40 &hud=1
//   &sim=1 loads the real simulator, then __app.colliders(n) compares collision shapes with what is drawn (percent of rays that disagree, per prefab)
//   window.__app: show(spec, params?), sheet(category), orbit(yaw, pitch, dist, target?), cam([pos],[target],fov?), sky(id, env?), floor(id), stats(), bench(s), preset(level), slow(n) (build time per prefab), leaks()
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GRAPHICS_PRESETS } from '../src/core/defaults';
import type { EnvDef, MapDef, ObjectDef, PrefabDef, PrefabParams, QualityLevel, Vec3 } from '../src/core/types';
import { Engine } from '../src/render/engine';
import { DEMOS } from './world.demo';
import { buildWorld, type LiveWorld } from '../src/world/build';
import { rng } from '../src/world/prefabs/context';
import { allPrefabs, getPrefab, loadPrefabModules, resolveParams } from '../src/world/prefabs/registry';
import { readMap } from '../src/world/validate';
import { loadSim } from '../src/sim/sim';

const q = new URLSearchParams(location.search);
// three.js reports broken geometry without saying where it came from
const report = console.error;
console.error = (...a: unknown[]) => report(...a, String(a[0]).includes('NaN') ? new Error().stack?.split('\n').slice(2, 9).join(' < ') : '');
const canvas = document.getElementById('c') as HTMLCanvasElement, hud = document.getElementById('hud')!, labels = document.getElementById('labels')!;
const n = (k: string, d: number): number => (q.has(k) ? Number(q.get(k)) : d);
const quality = (q.get('quality') ?? 'high') as QualityLevel;
const engine = await Engine.create(canvas, { ...GRAPHICS_PRESETS[quality], auto_resolution: false, probes: n('probes', 0) > 0, motion_blur: 0 });
const cam = engine.camera;
const controls = new OrbitControls(cam, canvas);
engine.setLens(null);
engine.setFeed({ style: 'clean', signal: 1, vignette: 0, grain: 0, sharpen: 0.2 });
await loadPrefabModules();
// how long each prefab takes to build, for __app.slow()
const spent = new Map<string, { ms: number; builds: number }>();
for (const d of allPrefabs()) {
  const build = d.build.bind(d);
  d.build = (ctx, p) => { const t = performance.now(); try { return build(ctx, p); } finally { const e = spent.get(d.id) ?? { ms: 0, builds: 0 }; e.ms += performance.now() - t; e.builds++; spent.set(d.id, e); } };
}
const slow = (count = 12): string => [...spent].sort((a, b) => b[1].ms - a[1].ms).slice(0, count).map(([id, e]) => `${id} ${e.ms.toFixed(0)} ms / ${e.builds}`).join(', ');
const sim = q.has('sim') ? await loadSim() : null;

const env: EnvDef = { sky: q.get('sky') ?? 'noon_clouds', exposure: n('ev', 0), wind: { x: 2.5, z: 1, turbulence: 0.3, gust: 0.4 } };
const ground = new THREE.Mesh(new THREE.CircleGeometry(900, 64).rotateX(-Math.PI / 2));
ground.receiveShadow = true;
function floor(id: string): void {
  ground.visible = id !== 'none';
  if (id !== 'none') ground.material = engine.materials.material(id);
}
floor(q.get('ground') ?? 'asphalt_track');
engine.scene.add(ground);

let world: LiveWorld | null = null, time = 0, built = 0;
const base = (id: string, objects: ObjectDef[], over: Partial<MapDef> = {}): MapDef => ({
  version: 1, id, name: { en: id, tr: id }, author: 'dev', blurb: { en: '', tr: '' }, category: 'freestyle', scale: 'normal', difficulty: 1, tags: [], env, objects, scatter: [], spawns: [{ pos: [0, 0.3, 20], yaw: 0 }], courses: [], bounds: { radius: 200, ceiling: 100 }, ...over,
});
async function load(def: MapDef): Promise<void> {
  world?.dispose();
  const t0 = performance.now();
  let last = t0, name = '';
  const log: string[] = [];
  world = await buildWorld(def, engine, sim, (_p, l) => { if (l.en === name) return; const now = performance.now(); if (name) log.push(`${name} ${(now - last).toFixed(0)}`); name = l.en; last = now; });
  built = performance.now() - t0;
  console.log(`[dev] ${def.id}: ${def.objects.length} objects in ${built.toFixed(0)} ms (${log.join(', ')})`);
  await engine.materials.settled();
  labels.replaceChildren();
}
const settle = async (k: number): Promise<void> => { for (let i = 0; i < k; i++) await new Promise((r) => requestAnimationFrame(r)); };
const parse = (s: string): string | number | boolean => (s === 'true' ? true : s === 'false' ? false : s.trim() !== '' && Number.isFinite(Number(s)) ? Number(s) : s);

const box = new THREE.Box3(), size = new THREE.Vector3(), mid = new THREE.Vector3();
let fov = n('fov', 40);
/** Looks at the current bounds. dist 1 fills the picture. */
function orbit(yaw = 35, pitch = 12, dist = 1, target?: Vec3): void {
  if (target) mid.set(...target); else box.getCenter(mid);
  box.getSize(size);
  const half = Math.tan(THREE.MathUtils.degToRad(fov / 2)), wide = Math.hypot(size.x, size.z) / 2 / Math.min(1.6, cam.aspect);
  const d = dist * (Math.max(size.y / 2, wide) / half) * 1.2 + (dist > 0.6 ? Math.min(size.x, size.z) / 2 : 0);
  const a = THREE.MathUtils.degToRad(yaw), b = THREE.MathUtils.degToRad(pitch);
  cam.fov = fov;
  cam.position.set(mid.x + Math.sin(a) * Math.cos(b) * d, Math.max(0.08, mid.y + Math.sin(b) * d), mid.z + Math.cos(a) * Math.cos(b) * d);
  cam.lookAt(mid);
  controls.target.copy(mid);
  engine.cut();
}
function look(pos: Vec3, target: Vec3, f = fov): void { cam.fov = f; cam.position.set(...pos); cam.lookAt(...target); controls.target.set(...target); engine.cut(); }

/** One or more prefabs side by side: 'gate_5ft', 'cone,tyre_stack' or 'gate_5ft;style=pvc;number=4,pylon'. */
async function show(spec: string, params: PrefabParams = {}, yaw = n('yaw', 35), pitch = n('pitch', 12), dist = n('dist', 1)): Promise<object> {
  const items = spec.split(',').map((s) => { const [id, ...rest] = s.split(';'); return { id: id!, params: { ...params, ...Object.fromEntries(rest.map((r) => { const [k, v] = r.split('='); return [k!, parse(v ?? '')]; })) } }; });
  const objects: ObjectDef[] = [];
  floor(q.get('ground') ?? 'asphalt_track');
  await load(base(spec.slice(0, 60), []));
  let x = 0;
  for (const [i, it] of items.entries()) {
    const o: ObjectDef = { id: `p${i}`, prefab: it.id, pos: [0, 0, 0], params: it.params };
    await world!.addObject(o);
    const b = world!.objectBounds(o.id);
    if (!b) { console.warn(`unknown prefab ${it.id}`); continue; }
    if (i > 0) { x -= b.min.x - 0.5; await world!.updateObject({ ...o, pos: [x, 0, 0] }); }
    x += Math.max(0.3, b.max.x);
    objects.push(o);
  }
  box.makeEmpty();
  for (const o of objects) box.union(world!.objectBounds(o.id)!);
  if (engine.settings.probes) await world!.rebake();
  orbit(yaw, pitch, dist);
  await engine.materials.settled();
  await settle(24);
  return stats();
}
const matches = (d: PrefabDef, c: string): boolean => d.category === c || !!d.tags?.includes(c) || c === 'all';
async function sheet(category: string, yaw = 28, pitch = 24): Promise<object> {
  const defs = allPrefabs().filter((d) => matches(d, category));
  floor(q.get('ground') ?? 'asphalt_track');
  await load(base(`sheet ${category}`, []));
  const cols = Math.ceil(Math.sqrt(defs.length * 1.6));
  let z = 0, x = 0, deep = 0;
  const at: { text: string; pos: THREE.Vector3 }[] = [];
  for (const [i, d] of defs.entries()) {
    await world!.addObject({ id: d.id, prefab: d.id, pos: [0, 0, 0] });
    const b = world!.objectBounds(d.id);
    if (!b) continue;
    if (i % cols === 0) { x = 0; z -= deep + 2; deep = 0; }
    const s = b.getSize(new THREE.Vector3());
    await world!.updateObject({ id: d.id, prefab: d.id, pos: [x - b.min.x, 0, z - b.max.z] });
    at.push({ text: d.id, pos: new THREE.Vector3(x + s.x / 2, 0, z + 0.3) });
    x += s.x + 1; deep = Math.max(deep, s.z);
  }
  box.makeEmpty();
  for (const d of defs) { const b = world!.objectBounds(d.id); if (b) box.union(b); }
  orbit(yaw, pitch, 0.62);
  for (const l of at) { const e = document.createElement('span'); e.textContent = l.text; labels.append(e); tags.push({ e, pos: l.pos }); }
  await engine.materials.settled();
  await settle(24);
  return stats();
}
let tags: { e: HTMLElement; pos: THREE.Vector3 }[] = [];

async function stress(count: number): Promise<object> {
  const r = rng(7), defs = allPrefabs().filter((d) => !d.needs && !['building', 'indoor'].includes(d.category));
  const pool: ObjectDef[] = defs.slice(0, 60).map((d, i) => ({ id: `d${i}`, prefab: d.id, pos: [0, 0, 0] }));
  const side = Math.sqrt(count) * 6;
  const objects = Array.from({ length: count }, (_, i): ObjectDef => {
    const p = pool[Math.floor(r() * pool.length)]!;
    return { ...p, id: `o${i}`, pos: [(r() - 0.5) * side, 0, (r() - 0.5) * side], rot: [0, r() * 360, 0], scale: 0.85 + r() * 0.3 };
  });
  await load(base(`stress ${count}`, objects, { bounds: { radius: side / 2, ceiling: 100 } }));
  box.set(new THREE.Vector3(-side / 2, 0, -side / 2), new THREE.Vector3(side / 2, 5, side / 2));
  look([0, 3, side * 0.25], [0, 2, 0], 75);
  await settle(40);
  return stats();
}
async function map(id: string): Promise<object> {
  const isUrl = /[/.]/.test(id);
  let raw: unknown;
  if (DEMOS[id]) raw = DEMOS[id];
  else if (isUrl) raw = await (await fetch(id)).json();
  else {
    const mod = import.meta.glob('../src/maps/index.ts');
    const entry = Object.values(mod)[0];
    if (!entry) throw new Error('src/maps/index.ts does not exist');
    const maps = ((await entry()) as { MAPS: { id: string; load(): Promise<MapDef> }[] }).MAPS;
    raw = await maps.find((m) => m.id === id)?.load();
  }
  const r = readMap(raw);
  if (!r) throw new Error(`no map ${id}`);
  floor(r.map.terrain ? 'none' : q.get('ground') ?? 'asphalt_track');
  // The game takes our own maps as they are (shipped bounce light included), only foreign ones go through the reader
  await load(DEMOS[id] || isUrl ? r.map : raw as MapDef);
  for (const p of [...r.problems, ...world!.problems()]) console.log(`[dev] ${p.level}: ${p.text.en} ${p.object ?? ''}`);
  const s = world!.spawns[0];
  box.setFromCenterAndSize(new THREE.Vector3(), new THREE.Vector3(60, 10, 60));
  if (s) { const f = new THREE.Vector3(0, 0, -10).applyQuaternion(s.quat); look([s.pos.x, s.pos.y + 1.2, s.pos.z], [s.pos.x + f.x, s.pos.y + 1, s.pos.z + f.z], 80); }
  await settle(40);
  return stats();
}

function stats(): object {
  const s = engine.stats;
  const b = box.getSize(new THREE.Vector3()).toArray().map((v) => +v.toFixed(2));
  return { ms: Math.round(built), calls: s.calls, ktris: Math.round(s.triangles / 1000), gpu: +s.gpuMs.toFixed(2), size: b, ...world?.instances.stats() };
}
async function bench(seconds = 2): Promise<object> {
  await settle(20);
  const w = world!;
  let cpu = 0, k = 0;
  const end = performance.now() + seconds * 1000;
  while (performance.now() < end) { const t = performance.now(); w.update(1 / 120, time, cam); cpu += performance.now() - t; k++; if (k % 20 === 0) await settle(1); }
  return { updateMs: +(cpu / k).toFixed(3), fps: Math.round(engine.stats.fps), gpu: +engine.stats.gpuMs.toFixed(2), frameMs: +engine.stats.frameMs.toFixed(2), calls: engine.stats.calls, ktris: Math.round(engine.stats.triangles / 1000) };
}
/** Switches the graphics preset of the running page and measures it. */
async function preset(level: QualityLevel): Promise<object> {
  engine.applySettings({ ...GRAPHICS_PRESETS[level], auto_resolution: false, probes: n('probes', 0) > 0, motion_blur: 0 });
  await settle(30);
  return { level, ...(await bench(1.5)), passes: engine.timings };
}
/** Rays from all around every object: what the simulator hits against the triangles on screen. 5 cm apart counts as different. */
function colliders(rays = 200): object {
  const w = world!;
  if (!sim) return { error: 'open the page with &sim=1' };
  w.syncPhysics(); w.update(1 / 60, time, cam);
  const r = rng(5), ray = new THREE.Ray(), b = new THREE.Vector3(), c = new THREE.Vector3(), out: Record<string, { missing: number; extra: number; moved: number; n: number }> = {};
  for (const o of w.def.objects) {
    const bounds = w.objectBounds(o.id);
    if (!bounds) continue;
    bounds.getCenter(c); bounds.getSize(b);
    const reach = b.length() * 0.8 + 1, e = (out[o.prefab] ??= { missing: 0, extra: 0, moved: 0, n: 0 });
    for (let i = 0; i < rays; i++) {
      const a = r() * Math.PI * 2, h = r() * 1.1 - 0.1;
      ray.origin.set(c.x + Math.cos(a) * reach, Math.max(bounds.min.y + 0.05, c.y + h * reach), c.z + Math.sin(a) * reach);
      ray.direction.set(c.x + (r() - 0.5) * b.x, c.y + (r() - 0.5) * b.y, c.z + (r() - 0.5) * b.z).sub(ray.origin).normalize();
      const seen = w.raycast(ray, reach * 2.2)?.distance ?? Infinity, ground = w.terrain ? null : ray.direction.y < 0 ? -ray.origin.y / ray.direction.y : null;
      const t = sim.raycast(ray.origin.toArray(), ray.direction.toArray(), reach * 2.2)?.t ?? Infinity;
      if (ground !== null && ground < Math.min(seen, t)) continue;
      e.n++;
      if (Number.isFinite(seen) && t > seen + 0.05) e[Number.isFinite(t) ? 'moved' : 'missing']++; else if (Number.isFinite(t) && t < seen - 0.05) e[Number.isFinite(seen) ? 'moved' : 'extra']++;
    }
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, (['missing', 'extra', 'moved'] as const).map((x) => Math.round((100 * v[x]) / Math.max(1, v.n))).join('/')]));
}
/** Builds and disposes the current world a few times and compares what the renderer holds. */
async function leaks(times = 3): Promise<object> {
  const def = world!.def, mem = engine.renderer.info.memory, out: object[] = [];
  for (let i = 0; i < times; i++) { await load(structuredClone(def)); await settle(5); world!.dispose(); world = null; await settle(5); out.push({ geometries: mem.geometries, textures: mem.textures, programs: engine.renderer.info.programs?.length }); }
  await load(structuredClone(def));
  return out;
}
async function sky(id: string, over: Partial<EnvDef> = {}): Promise<void> { Object.assign(env, over, { sky: id }); await (world ? world.setEnvironment({ ...env }) : engine.setEnvironment(env)); await settle(30); }

const P = new THREE.Vector2();
let last = performance.now(), frames = 0;
function loop(now: number): void {
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now; time += dt; frames++;
  cam.updateMatrixWorld();
  world?.update(dt, time, cam);
  engine.render(dt);
  for (const t of tags) { const ok = t.e.isConnected && engine.project(t.pos, P); t.e.style.display = ok ? '' : 'none'; if (ok) { t.e.style.left = `${P.x * 100}vw`; t.e.style.top = `${P.y * 100}vh`; } }
  if (q.has('hud') && frames % 20 === 0) hud.textContent = `${engine.stats.fps.toFixed(0)} fps  ${JSON.stringify(stats())}`;
  requestAnimationFrame(loop);
}
Object.assign(window, { __app: { engine, THREE, get world() { return world; }, show, sheet, stress, map, orbit, cam: look, sky, floor, stats, bench, slow, preset, leaks, colliders, settle, prefabs: () => allPrefabs().map((d) => d.id), defaults: (id: string) => resolveParams(getPrefab(id)!, {}) } });
await engine.setEnvironment(env);
requestAnimationFrame(loop);
const params: PrefabParams = {};
for (const [k, v] of q) if (k.startsWith('p.')) params[k.slice(2)] = parse(v);
try {
  const r = q.has('map') ? await map(q.get('map')!) : q.has('stress') ? await stress(n('stress', 4000)) : q.has('category') ? await sheet(q.get('category')!) : await show(q.get('prefab') ?? 'gate_5ft', params);
  console.log('[dev]', JSON.stringify(r));
} catch (e) { console.error(e); }
Object.assign(window, { __ready: true });
