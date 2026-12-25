// Dev page of the ground: ?map=meadow&view=high&q=high. Drag to look, WASD + QE to fly, Shift is fast, 1..9 jump between the views, N next map.
// Also: &grass, &dry (no water), &sky=, &wet=0..1, &weather=rain|snow|dust|leaves&amount=, &still, &nohud. Scripts use window.__app.
import * as THREE from 'three';
import { GRAPHICS_PRESETS } from '../src/core/defaults';
import type { EnvDef, QualityLevel, SkyId } from '../src/core/types';
import { Engine } from '../src/render/engine';
import { simTools } from '../src/sim/tools';
import { Terrain } from '../src/world/terrain/terrain';
import { Water } from '../src/world/water/water';
import { Grass, useRenderer, vegetationReady } from '../src/world/vegetation/index';
import { Weather } from '../src/world/weather/weather';
import { PRESETS, type Preset, type View } from './terrain.presets';

declare global { interface Window { __ready?: boolean; __app?: unknown } }

const q = new URLSearchParams(location.search);
const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const hud = document.querySelector<HTMLDivElement>('#hud')!;
const engine = await Engine.create(canvas, { ...GRAPHICS_PRESETS[(q.get('q') ?? 'high') as QualityLevel], auto_resolution: false, resolution_scale: Number(q.get('res') ?? 1), motion_blur: 0 });
useRenderer(engine.renderer);

interface World { name: string; preset: Preset; env: EnvDef; terrain: Terrain; water: Water | null; weather: Weather; grass: Grass | null }
let world: World | null = null;
const cam = engine.camera;
const look = new THREE.Euler(0, 0, 0, 'YXZ');
let time = 0;

function unload(): void {
  if (!world) return;
  world.grass?.dispose(); world.weather.dispose(); world.water?.dispose(); world.terrain.dispose();
  world.grass?.root.removeFromParent();
  world = null;
}
async function load(name: string, view?: string, over: Partial<EnvDef> = {}): Promise<string> {
  unload();
  const preset = structuredClone(PRESETS[name] ?? PRESETS.meadow!);
  const env: EnvDef = { ...preset.env, ...(q.has('sky') ? { sky: q.get('sky') as SkyId } : {}), ...(q.has('wet') ? { wetness: Number(q.get('wet')) } : {}), ...over };
  if (q.has('weather')) env.weather = { type: q.get('weather') as 'rain', amount: Number(q.get('amount') ?? 0.7) };
  await engine.setEnvironment(env);
  const t0 = performance.now();
  const terrain = await Terrain.create(preset.terrain, engine, env, simTools());
  engine.scene.add(terrain.root);
  engine.setGround(terrain.albedo);
  await terrain.ready;
  const water = preset.water && !q.has('dry') ? new Water(preset.water, engine, terrain) : null;
  if (water) engine.scene.add(water.root);
  const weather = new Weather(engine, env, terrain);
  engine.scene.add(weather.root);
  const grass = q.has('grass') ? new Grass(terrain, preset.terrain.grass ?? { density: 1, height: 0.16 }, engine) : null;
  if (grass) engine.scene.add(grass.root);
  await vegetationReady();
  world = { name, preset, env, terrain, water, weather, grass };
  Object.assign(app, world);
  go(view ?? Object.keys(preset.views)[0]!);
  const line = `${name} ${engine.settings.quality} loaded in ${(performance.now() - t0).toFixed(0)} ms ${JSON.stringify(Object.fromEntries(Object.entries(terrain.timings).map(([k, v]) => [k, Math.round(v)])))} ${settle(30)}`;
  console.log('[dev]', line);
  return line;
}

function go(v: View | string): string {
  const w = typeof v === 'string' ? world!.preset.views[v] : v, level = world!.preset.water?.y;
  if (!w) return `no view ${String(v)}`;
  const y = (w.abs ? level ?? 0 : Math.max(world!.terrain.height(w.x, w.z), level ?? -1e9)) + w.up;
  cam.position.set(w.x, y, w.z);
  look.set((w.pitch * Math.PI) / 180, (-w.yaw * Math.PI) / 180, 0);
  cam.fov = w.fov ?? 65;
  engine.cut();
  return y.toFixed(1);
}

const keys = new Set<string>();
addEventListener('keydown', (e) => {
  keys.add(e.code);
  const v = world && Object.keys(world.preset.views)[Number(e.key) - 1];
  if (v) go(v);
  if (e.code === 'KeyN' && world) { const all = Object.keys(PRESETS); void load(all[(all.indexOf(world.name) + 1) % all.length]!); }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('pointermove', (e) => { if (e.buttons) { look.y -= e.movementX * 0.003; look.x = Math.min(1.5, Math.max(-1.5, look.x - e.movementY * 0.003)); } });
const move = new THREE.Vector3();

function frame(dt: number): void {
  if (!world) return;
  time += dt;
  const on = (k: string) => Number(keys.has(k));
  move.set(on('KeyD') - on('KeyA'), on('KeyE') - on('KeyQ'), on('KeyS') - on('KeyW')).multiplyScalar(dt * (keys.has('ShiftLeft') ? 120 : 14));
  cam.quaternion.setFromEuler(look);
  cam.position.add(move.applyQuaternion(cam.quaternion));
  cam.updateMatrixWorld(true);
  world.terrain.update(dt, time, cam);
  world.water?.update(dt, time, cam);
  world.weather.update(dt, time, cam);
  world.grass?.update(dt, time, cam);
  engine.render(dt);
}
/** Several frames, so that exposure and shadow cascades settle. */
function settle(n = 40, dt = 1 / 30): string {
  for (let i = 0; i < n; i++) frame(dt);
  const s = engine.stats, t = world!.terrain;
  return `${s.calls} calls ${(s.triangles / 1e3).toFixed(0)}k tris, ground ${t.patches} patches ${(t.triangles / 1e3).toFixed(0)}k`;
}
/** Time per frame with a drained queue, so the wall clock includes the GPU. */
async function bench(n = 60): Promise<object> {
  const gl = engine.renderer.getContext(), px = new Uint8Array(4);
  const drain = (): void => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  settle(10); drain();
  const t0 = performance.now();
  let cpu = 0;
  for (let i = 0; i < n; i++) { const a = performance.now(); frame(1 / 90); cpu += performance.now() - a; if (i % 8 === 0) await new Promise((r) => { setTimeout(r); }); }
  drain();
  const round = (v: number): number => Number(v.toFixed(2));
  return { wall: round((performance.now() - t0) / n), cpu: round(cpu / n), passes: Object.fromEntries(Object.entries(engine.timings).map(([k, v]) => [k, round(v)])), calls: engine.stats.calls, tris: engine.stats.triangles };
}

const app = { engine, cam, look, load, go, settle, bench, frame, THREE };
window.__app = app;
await load(q.get('map') ?? 'meadow', q.get('view') ?? undefined);

let last = performance.now();
const still = q.has('still');
function loop(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!still) frame(dt);
  if (!q.has('nohud') && world) hud.textContent = `${world.name}  ${engine.settings.quality}  ${engine.stats.fps.toFixed(0)} fps  ${engine.stats.calls} calls  ${(engine.stats.triangles / 1e3).toFixed(0)}k tris\n${cam.position.toArray().map((v) => v.toFixed(1)).join(' ')}  yaw ${((-look.y * 180) / Math.PI).toFixed(0)} pitch ${((look.x * 180) / Math.PI).toFixed(0)}`;
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
window.__ready = true;
