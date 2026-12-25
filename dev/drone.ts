// Drone test page.
//   ?id=vanta-5-freestyle&view=iso|front|side|rear|top|below|motor|cam|stack|tail|batt|prop|fpv&yaw=&pitch=&dist=(radii)&fov=&at=x,y,z (mm from the arm plane)
//   &explode=0..1&mark=motor&rpm=0&health=1&level=0|1|2&led=rainbow&bells=%23b02a30&onboard=1&quality=high&hud=0
//   &room=home|garage|tune|motor|frame|prop|battery|camera|electronics|top shows the workshop instead of the plain grey stage
//   &sky=noon_clouds puts it in the open, 1.5 m above a plain concrete floor, with sun and shadows; &tilt=30 pitches it forward
//   window.__app.set({...same keys}) changes the running page.
import * as THREE from 'three';
import { GRAPHICS_PRESETS } from '../src/core/defaults';
import type { ShowroomView } from '../src/core/app';
import type { DroneConfig, PartKind, QualityLevel } from '../src/core/types';
import { Engine } from '../src/render/engine';
import { PRESETS, Showroom, buildDroneModel, type DroneModelEx } from '../src/drone/index';
import { studioLight } from '../src/drone/stage/light';

type Opt = Record<string, string | number | undefined>;
const opt: Opt = Object.fromEntries(new URLSearchParams(location.search));
const num = (k: string, d: number): number => (opt[k] === undefined ? d : Number(opt[k]));
const canvas = document.getElementById('c') as HTMLCanvasElement, hud = document.getElementById('hud')!;

const engine = await Engine.create(canvas, { ...GRAPHICS_PRESETS[String(opt.quality ?? 'high') as QualityLevel], auto_resolution: false, ...(opt.sky ? {} : { shadows: 0 }) });
const room = opt.room ? new Showroom(engine) : null;
if (room) await room.enter();
else if (opt.sky) {
  await engine.setEnvironment({ sky: String(opt.sky) });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), engine.materials.patch(new THREE.MeshStandardMaterial({ color: '#8b8881', roughness: 0.9 })));
  floor.position.y = -1.5; floor.receiveShadow = true; engine.scene.add(floor);
} else {
  await engine.setEnvironment({ sky: '', sun_intensity: 0, fog: { density: 0 } });
  engine.scene.environment = new THREE.PMREMGenerator(engine.renderer).fromEquirectangular(studioLight(1 / 0.6)).texture;
  engine.scene.add(new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.20, 0.205, 0.21), side: THREE.BackSide })));
}

/** yaw (0 = nose towards the camera), pitch, distance in radii, look-at in mm relative to the arm plane */
const VIEWS: Record<string, [number, number, number, [number, number, number]?]> = {
  iso: [38, 24, 3.0], front: [0, 8, 3.0], side: [90, 6, 3.0], rear: [205, 24, 3.0], top: [0, 88, 3.4], below: [35, -35, 3.0],
};
let model: DroneModelEx | null = null, loaded = '';
const cam = engine.camera;
async function load(): Promise<void> {
  const base = PRESETS.find((p) => p.id === String(opt.id ?? 'vanta-5-freestyle')) ?? PRESETS[0]!;
  const c: DroneConfig = structuredClone(base);
  if (opt.led) c.appearance.led_mode = String(opt.led) as never;
  if (opt.bells) c.appearance.motor_color = String(opt.bells);
  if (opt.canopy) c.appearance.canopy = String(opt.canopy) as never;
  if (opt.finish) c.appearance.carbon_finish = String(opt.finish) as never;
  if (opt.extras) c.parts.extras = String(opt.extras).split(',');
  for (const k of ['frame', 'motor', 'prop', 'battery', 'camera', 'vtx', 'antenna', 'esc', 'fc', 'receiver'] as const) if (opt[k]) c.parts[k] = String(opt[k]);
  const key = JSON.stringify(c);
  if (key === loaded) return;
  loaded = key;
  const t0 = performance.now();
  if (room) { await room.setDrone(c); console.log(`[dev] ${c.id}: ${Math.round(performance.now() - t0)} ms`); return; }
  const m = await buildDroneModel(c, engine);
  model?.dispose();
  model = m;
  engine.scene.add(m.root);
  console.log(`[dev] ${c.id}: ${Math.round(performance.now() - t0)} ms, triangles ${m.triangles.map((x) => Math.round(x)).join(' / ')}, ${Math.round(m.layout.mass)} g`);
}
function aim(): void {
  if (!model) return;
  const l = model.layout, v = String(opt.view ?? 'iso'), [mx, mz] = l.motors[1]!;
  const near: typeof VIEWS = {
    motor: [40, 24, 1.15, [mx, l.motorDim.height * 0.5, mz]], prop: [30, 40, 2.0, [mx, l.propY, mz]], cam: [24, 12, 1.0, [0, l.camera_.pos[1], l.camera_.pos[2]]], stack: [74, 14, 1.0, [0, l.board.fcY - 2, 0]],
    tail: [205, 24, 1.3, [0, l.topPlateY, l.zBack]], batt: [140, 26, 1.7, l.battery_.pos], arm: [60, 40, 1.2, [mx * 0.6, 0, mz * 0.6]],
  };
  const [y0, p0, d0, a0] = VIEWS[v] ?? near[v] ?? VIEWS.iso!;
  const at = opt.at ? (String(opt.at).split(',').map(Number) as [number, number, number]) : a0;
  const yaw = num('yaw', y0) * Math.PI / 180, pitch = num('pitch', p0) * Math.PI / 180, d = num('dist', d0) * model.radius * (28 / num('fov', 28));
  const c = at ? new THREE.Vector3((at[0] - l.cg[0]) / 1000, (at[1] - l.cg[1]) / 1000, (at[2] - l.cg[2]) / 1000) : new THREE.Vector3(0, 0, 0);
  if (v === 'fpv') { model.cameraMount.updateWorldMatrix(true, false); cam.position.setFromMatrixPosition(model.cameraMount.matrixWorld); cam.quaternion.setFromRotationMatrix(model.cameraMount.matrixWorld); engine.setLens({ fovDeg: num('fov', 150), fisheye: 0.5 }); return; }
  engine.setLens(null);
  cam.fov = num('fov', 28);
  cam.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(d).add(c);
  cam.lookAt(c);
}
function apply(): void {
  if (room) room.setView(String(opt.room) as ShowroomView, num('explode', 0));
  if (!model) return;
  model.setLevel(opt.level === undefined ? null : (num('level', 0) as 0));
  model.setExplode(num('explode', 0));
  model.highlight((opt.mark as PartKind) ?? null);
  model.setOnboard(num('onboard', 0) > 0);
  model.root.rotation.x = -num('tilt', 0) * Math.PI / 180; model.root.updateMatrixWorld(true);
  aim();
}
await load();
apply();
let last = performance.now(), t = 0;
const rpm = [0, 0, 0, 0], health = [1, 1, 1, 1];
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
  const h = String(opt.health ?? '1').split(',').map(Number);
  for (let i = 0; i < 4; i++) { rpm[i] = num('rpm', 0); health[i] = h[i % h.length]!; }
  model?.setRotors(rpm, health, dt);
  model?.setLeds(t, num('thr', 0.4), true);
  room?.update(dt);
  engine.render(dt);
  const s = engine.stats;
  if (opt.hud !== '0' && opt.hud !== 0) hud.textContent = `${opt.id ?? 'vanta-5-freestyle'}  calls ${s.calls}${room ? ` + ${room.backdropCalls}` : ''}  tris ${(s.triangles / 1000).toFixed(0)}k  gpu ${s.gpuMs.toFixed(2)} ms  expo ${(engine.exposure / 0.6).toFixed(2)}`;
  requestAnimationFrame(frame);
}
await engine.precompile();
requestAnimationFrame(frame);
(window as never as Record<string, unknown>).__app = {
  engine, room, set: async (o: Opt) => { Object.assign(opt, o); await load(); apply(); const s = engine.stats; return { calls: s.calls, tris: s.triangles, gpu: s.gpuMs }; }, get model() { return model; },
};
(window as never as Record<string, unknown>).__ready = true;
