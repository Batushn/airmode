// Turntable and interior viewer for the urban and indoor kits.
//   /dev/urban.html?show=car,van            prefabs in a row
//   &sky=noon_clouds &night=1 &p.floors=6   environment and params of the first prefab
//   ?ui=1 shows the list; drag to orbit, wheel to zoom, right drag to pan
// window.__app: show('id?floors=6&lit=0.5 , id2'), cam([x,y,z],[tx,ty,tz],fov), info(), sky(id), atlas(i)
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { EnvDef, PrefabContext, PrefabParams, PrefabResult } from '../src/core/types';
import { allPrefabs, getPrefab, loadPrefabModules, resolveParams } from '../src/world/prefabs/registry';
import { atlasCanvas, atlasStats } from '../src/world/prefabs/urban/lib/atlas';
import { localStage } from './urban.stage';

export interface Stage {
  scene: THREE.Scene; camera: THREE.PerspectiveCamera; ctx: PrefabContext; renderer: THREE.WebGLRenderer;
  load(needs: { models?: string[]; textures?: string[] }): Promise<void>;
  sky(id: string, env?: Partial<EnvDef>): Promise<void>;
  render(dt: number): void; settled(): Promise<void>;
}
const q = new URLSearchParams(location.search);
const canvas = document.getElementById('c') as HTMLCanvasElement, hud = document.getElementById('hud')!, list = document.getElementById('list')!;
const stage: Stage = await localStage(canvas, q);
const { scene, camera, ctx } = stage;
const controls = new OrbitControls(camera, canvas);
const world = new THREE.Group(); scene.add(world);
const shown: { r: PrefabResult; g: THREE.Group; items: { o: THREE.Object3D; range?: [number, number]; node?: number; base: THREE.Matrix4 }[]; lights: THREE.Light[] }[] = [];
await loadPrefabModules();

function parse(s: string): { id: string; params: PrefabParams }[] {
  return s.split(',').map((x) => x.trim()).filter(Boolean).map((x) => { const [id, ps] = x.split('?'); return { id, params: Object.fromEntries(new URLSearchParams(ps ?? '')) }; });
}
let buildMs = 0;
async function show(spec: string, gap = 2): Promise<string> {
  for (const s of shown) { world.remove(s.g); }
  shown.length = 0;
  let x = 0; const out: string[] = [];
  for (const [i, it] of parse(spec).entries()) {
    const def = getPrefab(it.id); if (!def) { out.push(`${it.id}: unknown`); continue; }
    if (i === 0) for (const [k, v] of q) if (k.startsWith('p.')) it.params[k.slice(2)] ??= v;
    const params = resolveParams(def, it.params);
    await stage.load(def.needs?.(params) ?? {});
    const t0 = performance.now(), r = def.build(ctx, params); buildMs = performance.now() - t0;
    const g = new THREE.Group(), size = r.bounds.getSize(new THREE.Vector3()), items: (typeof shown)[number]['items'] = [];
    if (i > 0) x += size.x / 2 + gap;
    const c = r.bounds.getCenter(new THREE.Vector3());
    g.position.set(i === 0 ? 0 : x - c.x, 0, 0); x += i === 0 ? r.bounds.max.x : size.x / 2;
    for (const p of r.parts) {
      const m = new THREE.Mesh(p.geometry, p.material); m.castShadow = p.castShadow ?? true; m.receiveShadow = p.receiveShadow ?? true; m.matrixAutoUpdate = false;
      m.matrix.copy(p.matrix ?? new THREE.Matrix4()); g.add(m); items.push({ o: m, range: p.range, node: p.node, base: m.matrix.clone() });
    }
    const lights: THREE.Light[] = [];
    for (const l of r.lights ?? []) if (l.realtime !== false && lights.length < 6 && !q.has('nolights')) {
      const L = l.type === 'spot' ? new THREE.SpotLight(l.color, l.intensity * 6, l.range, ((l.angle ?? 50) * Math.PI) / 360, 0.6, 1.6) : new THREE.PointLight(l.color, l.intensity * 3, l.range, 1.6);
      L.position.set(...l.pos); if (L instanceof THREE.SpotLight && l.dir) { L.target.position.set(l.pos[0] + l.dir[0], l.pos[1] + l.dir[1], l.pos[2] + l.dir[2]); g.add(L.target); }
      g.add(L); lights.push(L);
    }
    if (q.has('col')) for (const col of r.colliders) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x00ff66, wireframe: true });
      const m = col.shape === 'mesh' ? new THREE.Mesh(col.geometry, mat) : col.shape === 'box' ? new THREE.Mesh(new THREE.BoxGeometry(col.half[0] * 2, col.half[1] * 2, col.half[2] * 2), mat) : new THREE.Mesh(new THREE.CylinderGeometry(col.r, col.r, col.h, 12), mat);
      if (col.shape === 'mesh') { if (col.matrix) { m.matrixAutoUpdate = false; m.matrix.copy(col.matrix); } } else { m.position.set(...col.pos); if (col.rot) m.rotation.set(...(col.rot.map((a) => (a * Math.PI) / 180) as [number, number, number]), 'YXZ'); }
      g.add(m);
    }
    world.add(g); shown.push({ r, g, items, lights });
    const lod = (d: number): string => { let tri = 0, dc = 0; for (const p of r.parts) if (!p.range || (d >= p.range[0] && d < p.range[1])) { tri += (p.geometry.index?.count ?? p.geometry.attributes.position.count) / 3; dc++; } return `${Math.round(tri)}t/${dc}dc`; };
    out.push(`${it.id} near ${lod(1)} 60m ${lod(60)} 300m ${lod(300)} col ${r.colliders.length} size ${size.toArray().map((v) => v.toFixed(2)).join('x')} ${buildMs.toFixed(0)}ms lights ${r.lights?.length ?? 0} op ${r.openings?.length ?? 0}`);
  }
  hud.textContent = q.has('hud') ? out.join('\n') : '';
  await stage.settled();
  return out.join(' ; ');
}
function cam(p: [number, number, number], t: [number, number, number], fov = 60): void { camera.position.set(...p); camera.fov = fov; camera.updateProjectionMatrix(); controls.target.set(...t); controls.update(); camera.updateMatrixWorld(); }
/** Frames everything from a direction. */
function fit(yaw = 35, pitch = 18, fov = 40, k = 1): void {
  const b = new THREE.Box3(); for (const s of shown) b.union(s.r.bounds.clone().translate(s.g.position));
  const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()), a = (yaw * Math.PI) / 180, e = (pitch * Math.PI) / 180;
  const dir = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
  const wv = Math.abs(s.x * Math.cos(a)) + Math.abs(s.z * Math.sin(a)), hv = s.y * Math.cos(e) + (Math.abs(s.x * Math.sin(a)) + Math.abs(s.z * Math.cos(a))) * Math.sin(e);
  const d = (Math.max(hv, wv / camera.aspect) / 2 / Math.tan((fov * Math.PI) / 360)) * 1.12 * k + (Math.abs(s.x * Math.sin(a)) + Math.abs(s.z * Math.cos(a))) * 0.4;
  const p = c.clone().addScaledVector(dir, d); cam([p.x, Math.max(0.3, p.y), p.z], [c.x, c.y, c.z], fov);
}
let t = 0, last = performance.now(), moving = !q.has('still');
const _p = new THREE.Vector3(), _m = new THREE.Matrix4();
function frame(): void {
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now; if (moving) t += dt;
  for (const s of shown) for (const it of s.items) {
    if (it.node !== undefined) { s.r.nodes![it.node].animate(t, _m); it.o.matrix.copy(_m).multiply(it.base); it.o.matrixWorldNeedsUpdate = true; }
    if (it.range) { _p.setFromMatrixPosition(it.base).add(s.g.position); const d = camera.position.distanceTo(_p); it.o.visible = d >= it.range[0] && d < it.range[1]; }
  }
  stage.render(dt); requestAnimationFrame(frame);
}
Object.assign(window, { __app: { show, cam, fit, sky: stage.sky, scene, camera, ctx, stage, THREE, shown, ids: () => allPrefabs().map((d) => `${d.category}:${d.id}`), setT: (v: number) => { t = v; moving = false; },
  atlas: (i = 0) => { const c = atlasCanvas(i); if (c) { c.style.cssText = 'position:fixed;inset:0;height:100vh;width:auto;z-index:9'; document.body.append(c); } return atlasStats(); },
  info: () => ({ calls: stage.renderer.info.render.calls, tris: stage.renderer.info.render.triangles, tex: stage.renderer.info.memory.textures }) } });
await stage.sky(q.get('sky') ?? 'noon_clouds');
if (q.has('ui')) { document.body.classList.remove('shot'); for (const d of allPrefabs()) { const a = document.createElement('a'); a.textContent = `${d.category} / ${d.id}`; a.onclick = () => { void show(d.id).then(() => fit()); }; list.append(a); } }
console.log('[dev]', await show(q.get('show') ?? 'car'));
if (q.has('cam')) { const v = q.get('cam')!.split(',').map(Number); cam([v[0], v[1], v[2]], [v[3], v[4], v[5]], v[6] ?? 60); } else fit(Number(q.get('yaw') ?? 35), Number(q.get('pitch') ?? 16), Number(q.get('fov') ?? 40), Number(q.get('k') ?? 1));
frame();
setTimeout(() => { (window as unknown as { __ready: boolean }).__ready = true; }, 300);
