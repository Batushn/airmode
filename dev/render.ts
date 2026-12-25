// Renderer test page.
//   ?sky=noon_clouds&quality=low|medium|high|ultra&feed=clean|digital|analog&signal=1&fov=120&fisheye=0.5&aspect=1.333&probes=0
//   &view=wide|balls|room|room2|window|tree|gate|far|sign|close|top|ground|door&wet=0..1&fog=0.002&rain=1&drops=0..1&hud=0&still=1&spin=60 (deg/s yaw)&props=1&depth=log
//   window.__app.set({...same keys}) changes the running page, window.__app.bench(seconds) measures it.
import * as THREE from 'three';
import { GRAPHICS_PRESETS } from '../src/core/defaults';
import type { EnvDef, GraphicsSettings, QualityLevel } from '../src/core/types';
import { Engine, type MapLight } from '../src/render/engine';
import { bakeRoom, buildScene } from './render.scene';

type Opt = Record<string, string | number | undefined>;
const opt: Opt = Object.fromEntries(new URLSearchParams(location.search));
const num = (k: string, d: number): number => (opt[k] === undefined ? d : Number(opt[k]));

const VIEWS: Record<string, [pos: [number, number, number], target: [number, number, number]]> = {
  wide: [[3.5, 2.0, 10.5], [-1.2, 1.3, -3]], balls: [[0.2, 1.15, 5.6], [0, 0.55, 2.4]], room: [[-7.2, 1.55, -0.95], [-11, 1.1, -5]], room2: [[-11.4, 1.7, -4.9], [-6.5, 1.0, -1.2]],
  window: [[-10.5, 1.5, -3], [-3, 1.4, -2.6]], tree: [[-0.6, 1.4, -3.2], [-2.6, 4.2, -8.2]], gate: [[1.3, 1.25, 0.4], [2.6, 1.2, -6]], far: [[13, 3.2, 8], [6, 9, -300]],
  close: [[4.6, 0.55, -5.4], [6.8, 0.35, -7]], top: [[2, 26, 18], [0, 0, -4]], ground: [[4, 0.35, 8], [-2, 0.5, -10]], door: [[-7.9, 1.6, 6.5], [-9.4, 1.3, -3]], sign: [[-34, 5, 20], [-30, 5, -300]],
};

const canvas = document.getElementById('c') as HTMLCanvasElement, hud = document.getElementById('hud')!;
const preset = (): GraphicsSettings => {
  const q = String(opt.quality ?? 'high') as QualityLevel, g = { ...GRAPHICS_PRESETS[q], auto_resolution: opt.auto === '1' || opt.auto === 1 };
  for (const k of ['shadows', 'ao', 'motion_blur', 'bloom', 'resolution_scale', 'target_fps', 'view_distance'] as const) if (opt[k] !== undefined) (g as unknown as Record<string, unknown>)[k] = Number(opt[k]);
  if (opt.aa) g.antialias = String(opt.aa) as GraphicsSettings['antialias'];
  return g;
};
if (opt.depth === 'log') {
  // Pretends that reversed depth is missing. The attributes have to match those of Engine.create().
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' })!, ask = gl.getExtension.bind(gl);
  gl.getExtension = ((name: string) => (name === 'EXT_clip_control' ? null : ask(name))) as typeof gl.getExtension;
}
const engine = await Engine.create(canvas, preset());
engine.camera.near = 0.03;
const known = engine.assets.manifest.textures;
const scene = buildScene(engine, (...ids) => ids.find((i) => known[i as keyof typeof known]) ?? ids[ids.length - 1]!);

// Two blurred blades and a camera plate that travel with the camera, to check the near range and the motion blur mask.
const rig = new THREE.Group();
const blade = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.004, 0.012), engine.materials.plain({ color: '#e8581a', roughness: 0.35 }));
blade.position.set(0.075, 0.05, -0.1); blade.castShadow = false; rig.add(blade);
engine.scene.add(rig);

async function env(): Promise<void> {
  const e: EnvDef = {
    sky: String(opt.sky ?? 'noon_clouds'), sky_rotation: num('rot', 0), exposure: num('ev', 0), wetness: num('wet', 0), wind: { x: num('wind', 3), z: 1, turbulence: 0.3, gust: 0.4 },
    ...(opt.fog ? { fog: { density: num('fog', 0.002), height_falloff: num('falloff', 0.01), base_y: 0 } } : {}), ...(opt.rain ? { weather: { type: 'rain' as const, amount: num('rain', 1) } } : {}),
    grade: { contrast: num('contrast', 1), saturation: num('sat', 1), temperature: num('temp', 0) },
  };
  await engine.setEnvironment(e);
  engine.setGround(new THREE.Color(0.17, 0.135, 0.085));
  const lamps = num('lamps', 1);
  const list: MapLight[] = lamps ? [
    { type: 'point', pos: new THREE.Vector3(2, 2.0, -3.8), color: new THREE.Color('#18a0ff').multiplyScalar(0.8), range: 9 },
    { type: 'point', pos: new THREE.Vector3(6, 1.4, -13.6), color: new THREE.Color('#ff2a18').multiplyScalar(0.8), range: 9 },
    { type: 'spot', pos: new THREE.Vector3(9, 5.5, -2), dir: new THREE.Vector3(-0.35, -1, -0.8), color: new THREE.Color('#ffe2b0').multiplyScalar(6), range: 24, angle: 70 },
    { type: 'point', pos: new THREE.Vector3(-9, 2.6, -3), color: new THREE.Color('#ffd9a8').multiplyScalar(1.2), range: 8 },
  ] : [];
  engine.setLights(list);
  engine.setProbes(num('probes', 1) ? await bakeRoom(engine, scene.solids, list) : null);
}
function apply(): void {
  engine.setLens(opt.fov ? { fovDeg: num('fov', 120), fisheye: num('fisheye', 0), aspect: opt.aspect ? num('aspect', 1.777) : undefined } : null);
  engine.camera.fov = num('vfov', 62);
  engine.setFeed({ style: String(opt.feed ?? 'clean') as 'clean', signal: num('signal', 1), vignette: num('vignette', 0.35), grain: num('grain', 0.25), sharpen: num('sharpen', 0.3), multipath: opt.multipath === undefined ? undefined : num('multipath', 0), drops: num('drops', 0) });
  rig.visible = num('props', 0) > 0;
  hud.style.display = num('hud', 0) ? '' : 'none';
}
let yaw = 0, time = 0, last = performance.now(), frames = 0;
const target = new THREE.Vector3();
function frame(dt: number): void {
  time += dt; frames++;
  scene.update(time);
  const [p, t] = VIEWS[String(opt.view ?? 'wide')] ?? VIEWS.wide!;
  engine.camera.position.set(...p); engine.camera.lookAt(target.set(...t));
  yaw += THREE.MathUtils.degToRad(num('spin', 0)) * dt;
  // Sweeps back and forth at a constant rate, so every picture shows the same speed.
  engine.camera.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), num('spin', 0) ? Math.abs(((yaw / 0.5) % 2) - 1) * 0.5 - 0.25 : 0);
  engine.camera.rotateZ(THREE.MathUtils.degToRad(num('roll', 0)));
  rig.position.copy(engine.camera.position); rig.quaternion.copy(engine.camera.quaternion); blade.rotation.y = time * 90;
  engine.render(dt);
}
function loop(): void {
  const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  frame(num('still', 0) ? 1 / 60 : dt);
  if (frames % 30 === 0) { const s = engine.stats; hud.textContent = `${s.fps.toFixed(0)} fps  gpu ${s.gpuMs.toFixed(2)} ms  ${s.calls} calls  ${(s.triangles / 1000).toFixed(0)}k tris  scale ${s.scale.toFixed(2)}  ${engine.size.x}x${engine.size.y}\n${Object.entries(engine.timings).map(([k, v]) => `${k} ${v.toFixed(2)}`).join('  ')}`; }
  requestAnimationFrame(loop);
}
const settle = async (n: number): Promise<void> => { for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(r)); };

await env();
apply();
await engine.materials.settled();
const t0 = performance.now();
await engine.precompile();
console.log(`[dev] shaders ready in ${(performance.now() - t0).toFixed(0)} ms, ${engine.renderer.info.programs?.length} programs`);
requestAnimationFrame(loop);
await settle(40);

const ENV = ['sky', 'rot', 'ev', 'wet', 'fog', 'falloff', 'rain', 'wind', 'probes', 'lamps', 'contrast', 'sat', 'temp'];
const GFX = ['quality', 'shadows', 'ao', 'motion_blur', 'bloom', 'resolution_scale', 'aa', 'auto', 'target_fps', 'view_distance'];
const app = {
  engine, scene, THREE,
  async set(o: Opt): Promise<void> {
    for (const [k, v] of Object.entries(o)) if (v === null) delete opt[k]; else opt[k] = v;
    if (Object.keys(o).some((k) => GFX.includes(k))) engine.applySettings(preset());
    if (Object.keys(o).some((k) => ENV.includes(k))) await env();
    apply();
    engine.cut();
    await settle(50);
  },
  async bench(seconds = 2): Promise<object> {
    await settle(20);
    (engine as unknown as { timer: { reset(): void } }).timer.reset();
    const start = performance.now();
    while (performance.now() - start < seconds * 1000) await settle(5);
    const s = engine.stats;
    return { fps: Math.round(s.fps), gpu: +s.gpuMs.toFixed(2), calls: s.calls, ktris: Math.round(s.triangles / 1000), size: engine.size.toArray(), scale: s.scale, passes: engine.timings, programs: engine.renderer.info.programs?.length };
  },
};
Object.assign(window, { __app: app, __ready: true });
