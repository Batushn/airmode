// Turntable and interior viewer for the urban and indoor kits, drawn by the real engine and the real instancing.
//   /dev/urban.html?show=car,van?kind=x     prefabs in a row, params after "?" (write %26 for & and %23 for # inside the address)
//   &sky=noon_clouds &rot=0 &ev=0 &quality=high &ground=worn_asphalt|none &bake=1 (baked light, default for the indoor category)
//   &yaw= &pitch= &fov= &k= or &cam=x,y,z,tx,ty,tz,fov   &lens=120 (FPV lens) &col=1 (colliders) &hud=1 &still=1 &p.param=value
//   &ui=1 shows the list; drag to orbit, wheel to zoom, right drag to pan
// window.__app: show('id?floors=6&lit=0.5 , id2'), cam([x,y,z],[tx,ty,tz],fov), fit(yaw,pitch,fov,k), sky(id,ev), info(), ids(), atlas(i), setT(t), col(on) for the next show()
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GRAPHICS_PRESETS } from '../src/core/defaults';
import type { BuiltWorld, PrefabParams, PrefabResult, QualityLevel, Vec3 } from '../src/core/types';
import { Engine, type MapLight } from '../src/render/engine';
import type { WorldLight } from '../src/world/build';
import { CollisionBuilder, localColliders } from '../src/world/collision';
import { InstanceSystem } from '../src/world/instancing';
import { bakeProbes } from '../src/world/probes';
import { createPrefabContext } from '../src/world/prefabs/context';
import { allPrefabs, getPrefab, loadPrefabModules, resolveParams } from '../src/world/prefabs/registry';
import { atlasCanvas, atlasStats } from '../src/world/prefabs/urban/lib/atlas';

const q = new URLSearchParams(location.search), num = (k: string, d: number): number => (q.has(k) ? Number(q.get(k)) : d);
const canvas = document.getElementById('c') as HTMLCanvasElement, hud = document.getElementById('hud')!, list = document.getElementById('list')!;
const engine = await Engine.create(canvas, { ...GRAPHICS_PRESETS[(q.get('quality') ?? 'high') as QualityLevel], auto_resolution: false, motion_blur: 0 });
const { scene, camera } = engine, ctx = createPrefabContext(engine), controls = new OrbitControls(camera, canvas);
await loadPrefabModules();

const groundId = q.get('ground') ?? 'worn_asphalt';
const ground = new THREE.Mesh(new THREE.CircleGeometry(900, 64).rotateX(-Math.PI / 2), engine.materials.material(groundId === 'none' ? 'asphalt_02' : groundId));
ground.receiveShadow = true; ground.position.y = -0.01; ground.visible = groundId !== 'none';
const extras = new THREE.Group(); scene.add(ground, extras);
let inst = new InstanceSystem(), shown: { r: PrefabResult; m: THREE.Matrix4 }[] = [];

function parse(s: string): { id: string; params: PrefabParams }[] {
  return s.split(',').map((x) => x.trim()).filter(Boolean).map((x) => { const at = x.indexOf('?'); return { id: at < 0 ? x : x.slice(0, at), params: Object.fromEntries(new URLSearchParams(at < 0 ? '' : x.slice(at + 1))) }; });
}
async function show(spec: string, gap = 2): Promise<string> {
  inst.root.removeFromParent(); inst.dispose(); inst = new InstanceSystem(); scene.add(inst.root); shown = []; extras.clear();
  let x = 0; const out: string[] = [], lights: MapLight[] = [], solids = new CollisionBuilder(), box = new THREE.Box3(), baked: WorldLight[] = [];
  let indoor = false;
  for (const [i, it] of parse(spec).entries()) {
    const def = getPrefab(it.id); if (!def) { console.error(`unknown prefab ${it.id}`); continue; }
    if (i === 0) for (const [k, v] of q) if (k.startsWith('p.')) it.params[k.slice(2)] ??= v;
    const params = resolveParams(def, it.params);
    await ctx.preload([{ def, params }]);
    const t0 = performance.now(), r = def.build(ctx, params), ms = performance.now() - t0;
    indoor ||= def.category === 'indoor';
    if (i > 0) x += gap - r.bounds.min.x;
    const m = new THREE.Matrix4().makeTranslation(x, 0, 0); x += r.bounds.max.x;
    inst.add(inst.addProto(r), m); shown.push({ r, m }); box.union(r.bounds.clone().applyMatrix4(m));
    for (const l of r.lights ?? []) {
      const pos = new THREE.Vector3(...l.pos).applyMatrix4(m), dir = new THREE.Vector3(...(l.dir ?? [0, -1, 0])), color = new THREE.Color(l.color).multiplyScalar(l.intensity);
      if (l.realtime) lights.push({ type: l.type, pos, dir, color, range: l.range, angle: l.angle ?? 45 });
      if (l.bake) baked.push({ pos, dir, color, def: l });
    }
    for (const c of localColliders(r.colliders)) solids.add(c, m);
    if (q.has('col')) for (const c of localColliders(r.colliders)) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(c.positions, 3)); g.setIndex(new THREE.BufferAttribute(c.indices, 1));
      const w = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#00ff66', wireframe: true })); w.applyMatrix4(m); extras.add(w);
    }
    const lod = (d: number): string => { let tri = 0; const mats = new Set<string>(); for (const p of r.parts) if (!p.range || (d >= p.range[0] && d < p.range[1])) { tri += (p.geometry.index?.count ?? p.geometry.attributes.position.count) / 3; mats.add(p.material.uuid); } return `${Math.round(tri)}t/${mats.size}mat`; };
    out.push(`${it.id}: near ${lod(0)}, 60 m ${lod(60)}, 300 m ${lod(300)}, ${r.colliders.length} colliders, ${r.bounds.getSize(new THREE.Vector3()).toArray().map((v) => v.toFixed(2)).join(' x ')} m, ${ms.toFixed(0)} ms, ${r.lights?.length ?? 0} lights, ${r.openings?.length ?? 0} openings`);
  }
  inst.flush(); engine.setLights(q.has('nolights') ? [] : lights); engine.invalidateShadows(); engine.cut();
  hud.textContent = q.has('hud') ? out.join('\n') : '';
  await engine.materials.settled();
  if (q.get('bake') === '1' || (indoor && q.get('bake') !== '0')) await bake(solids, box, baked); else engine.setProbes(null);
  return out.join('\n');
}
/** The bake of a real map: the volume, the density and the rays are the ones the game would use for a whoop map of this size. */
async function bake(solids: CollisionBuilder, box: THREE.Box3, lamps: WorldLight[]): Promise<void> {
  const size = box.getSize(new THREE.Vector3()), t0 = performance.now();
  const world = { def: { scale: Math.max(size.x, size.z) > 40 ? 'normal' : 'whoop', bounds: { radius: size.length(), ceiling: 0 }, objects: [], spawns: [], courses: [] }, lights: lamps } as unknown as BuiltWorld;
  const v = await bakeProbes(world, solids.build(), engine, { min: box.min.toArray(), max: box.max.toArray() });
  engine.setProbes(v);
  console.log('[dev] bake', Math.round(performance.now() - t0), 'ms');
}
function cam(p: Vec3, t: Vec3, fov = 60): void { camera.position.set(...p); camera.fov = fov; controls.target.set(...t); controls.update(); engine.cut(); }
/** Frames everything from a direction. */
function fit(yaw = 35, pitch = 16, fov = 40, k = 1): void {
  const b = new THREE.Box3(); for (const s of shown) b.union(s.r.bounds.clone().applyMatrix4(s.m));
  const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()), a = (yaw * Math.PI) / 180, e = (pitch * Math.PI) / 180, aspect = innerWidth / innerHeight;
  const dir = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
  const wv = Math.abs(s.x * Math.cos(a)) + Math.abs(s.z * Math.sin(a)), hv = s.y * Math.cos(e) + (Math.abs(s.x * Math.sin(a)) + Math.abs(s.z * Math.cos(a))) * Math.sin(e);
  const p = c.clone().addScaledVector(dir, (Math.max(hv, wv / aspect) / 2 / Math.tan((fov * Math.PI) / 360)) * 1.12 * k + (Math.abs(s.x * Math.sin(a)) + Math.abs(s.z * Math.cos(a))) * 0.4);
  cam([p.x, Math.max(0.3, p.y), p.z], [c.x, c.y, c.z], fov);
}
const sky = async (id: string, ev = 0): Promise<void> => { await engine.setEnvironment({ sky: id, sky_rotation: num('rot', 0), exposure: ev }); };

let t = 0, last = performance.now(), moving = !q.has('still');
const eye = new THREE.Vector3();
function frame(): void {
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now; if (moving) t += dt;
  camera.updateMatrixWorld(); inst.update(t, eye.setFromMatrixPosition(camera.matrixWorld));
  engine.render(dt); requestAnimationFrame(frame);
}
Object.assign(window, { __app: { show, cam, fit, sky, engine, THREE, col: (on: boolean) => { if (on) q.set('col', '1'); else q.delete('col'); }, ids: () => allPrefabs().map((d) => `${d.category}:${d.id}`), setT: (v: number) => { t = v; moving = false; },
  lens: (fovDeg?: number) => engine.setLens(fovDeg ? { fovDeg, fisheye: 0.5 } : null),
  atlas: (i = 0) => { const c = atlasCanvas(i); if (c) { c.style.cssText = 'position:fixed;inset:0;height:100vh;width:auto;z-index:9'; document.body.append(c); } return atlasStats(); },
  info: () => ({ ...engine.stats, ...engine.timings }) } });
await sky(q.get('sky') ?? 'noon_clouds', num('ev', 0));
if (q.has('lens')) engine.setLens({ fovDeg: num('lens', 120), fisheye: 0.5 });
if (q.has('ui')) { document.body.classList.remove('shot'); for (const d of allPrefabs()) { const a = document.createElement('a'); a.textContent = `${d.category} / ${d.id}`; a.onclick = () => { void show(d.id).then(() => fit()); }; list.append(a); } }
console.log('[dev]', await show(q.get('show') ?? 'car'));
if (q.has('cam')) { const v = q.get('cam')!.split(',').map(Number) as number[]; cam([v[0]!, v[1]!, v[2]!], [v[3]!, v[4]!, v[5]!], v[6] ?? 60); } else fit(num('yaw', 35), num('pitch', 16), num('fov', 40), num('k', 1));
frame();
setTimeout(() => { (window as unknown as { __ready: boolean }).__ready = true; }, 400);
