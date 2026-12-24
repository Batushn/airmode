// Dev page of the ground: ?map=meadow&view=high&q=high. Drag to look, WASD + QE to fly, Shift is fast, 1..9 jump between the views.
import * as THREE from 'three';
import { GRAPHICS_PRESETS } from '../src/core/defaults';
import type { EnvDef, QualityLevel } from '../src/core/types';
import { Engine } from '../src/render/engine';
import { simTools } from '../src/sim/tools';
import { Terrain } from '../src/world/terrain/terrain';
import { Water } from '../src/world/water/water';
import { Weather } from '../src/world/weather/weather';
import { PRESETS, type View } from './terrain.presets';

const q = new URLSearchParams(location.search);
const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const hud = document.querySelector<HTMLDivElement>('#hud')!;
const quality = (q.get('q') ?? 'high') as QualityLevel;
const name = q.get('map') ?? 'meadow';
const p = structuredClone(PRESETS[name] ?? PRESETS.meadow!);
const env: EnvDef = { ...p.env, ...(q.has('sky') ? { sky: q.get('sky')! } : {}), ...(q.has('wet') ? { wetness: Number(q.get('wet')) } : {}) };
if (q.has('weather')) env.weather = { type: q.get('weather') as 'rain', amount: Number(q.get('amount') ?? 0.7) };

const engine = await Engine.create(canvas, { ...GRAPHICS_PRESETS[quality], auto_resolution: false, resolution_scale: Number(q.get('res') ?? 1), motion_blur: 0 });
await engine.setEnvironment(env);
const terrain = await Terrain.create(p.terrain, engine, env, simTools());
engine.scene.add(terrain.root);
engine.setGround(terrain.albedo);
const water = p.water && !q.has('dry') ? new Water(p.water, engine, terrain) : null;
if (water) engine.scene.add(water.root);
const weather = new Weather(engine, env, terrain);
engine.scene.add(weather.root);

const cam = engine.camera;
const look = new THREE.Euler(0, 0, 0, 'YXZ');
let time = 0;
function go(v: View | string): string {
  const w = typeof v === 'string' ? p.views[v] : v;
  if (!w) return `no view ${String(v)}`;
  const y = (w.abs ? p.water?.y ?? 0 : Math.max(terrain.height(w.x, w.z), p.water?.y ?? -1e9)) + w.up;
  cam.position.set(w.x, y, w.z);
  look.set((w.pitch * Math.PI) / 180, (-w.yaw * Math.PI) / 180, 0);
  cam.fov = w.fov ?? 65;
  engine.cut();
  return `${y.toFixed(1)}`;
}
go(q.get('view') ?? Object.keys(p.views)[0]!);

const keys = new Set<string>();
addEventListener('keydown', (e) => { keys.add(e.code); const i = Number(e.key) - 1; const v = Object.keys(p.views)[i]; if (v) go(v); });
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('pointermove', (e) => { if (e.buttons) { look.y -= e.movementX * 0.003; look.x = Math.min(1.5, Math.max(-1.5, look.x - e.movementY * 0.003)); } });
const move = new THREE.Vector3();

function frame(dt: number): void {
  time += dt;
  move.set(Number(keys.has('KeyD')) - Number(keys.has('KeyA')), Number(keys.has('KeyE')) - Number(keys.has('KeyQ')), Number(keys.has('KeyS')) - Number(keys.has('KeyW'))).multiplyScalar(dt * (keys.has('ShiftLeft') ? 120 : 14));
  cam.quaternion.setFromEuler(look);
  cam.position.add(move.applyQuaternion(cam.quaternion));
  cam.updateMatrixWorld(true);
  terrain.update(dt, time, cam);
  water?.update(dt, time, cam);
  weather.update(dt, time, cam);
  engine.render(dt);
}
/** Several frames, so that exposure and shadow cascades settle. */
function settle(n = 40, dt = 1 / 30): string {
  for (let i = 0; i < n; i++) frame(dt);
  const s = engine.stats;
  return `${s.calls} calls ${(s.triangles / 1e3).toFixed(0)}k tris, ground ${terrain.patches} patches ${(terrain.triangles / 1e3).toFixed(0)}k`;
}
/** GPU time of a frame: the queue is drained, so the wall clock is honest. */
async function bench(n = 60): Promise<object> {
  const gl = engine.renderer.getContext(), px = new Uint8Array(4);
  const drain = (): void => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  settle(10); drain();
  const t0 = performance.now();
  let cpu = 0;
  for (let i = 0; i < n; i++) { const a = performance.now(); frame(1 / 90); cpu += performance.now() - a; if (i % 8 === 0) await new Promise((r) => { setTimeout(r); }); }
  drain();
  const passes = Object.fromEntries(Object.entries(engine.timings).map(([k, v]) => [k, Number(v.toFixed(2))]));
  return { wall: Number(((performance.now() - t0) / n).toFixed(2)), cpu: Number((cpu / n).toFixed(2)), passes, calls: engine.stats.calls, tris: engine.stats.triangles };
}

Object.assign(window, { __app: { engine, terrain, water, weather, cam, look, go, settle, bench, frame, preset: p, THREE } });
settle(30);
console.log('[dev]', name, quality, JSON.stringify(terrain.timings), settle(1));

let last = performance.now(), still = q.has('still');
Object.assign(window, { __run: (on: boolean) => { still = !on; } });
function loop(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!still) frame(dt);
  if (!q.has('nohud')) hud.textContent = `${name}  ${quality}  ${engine.stats.fps.toFixed(0)} fps  ${engine.stats.calls} calls  ${(engine.stats.triangles / 1e3).toFixed(0)}k tris\n${cam.position.toArray().map((v) => v.toFixed(1)).join(' ')}  yaw ${((-look.y * 180) / Math.PI).toFixed(0)} pitch ${((look.x * 180) / Math.PI).toFixed(0)}`;
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
window.__ready = true;
declare global { interface Window { __ready?: boolean } }
