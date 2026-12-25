import { it, vi } from 'vitest';
import * as THREE from 'three';
import { readFileSync, writeFileSync } from 'node:fs';
const surface = (): unknown => new Proxy({ measureText: (s: string) => ({ width: String(s).length * 10 }) } as Record<string | symbol, unknown>, {
  get: (t, k) => (k in t ? t[k] : (...a: unknown[]) => (void a, String(k).startsWith('create') || k === 'getImageData' ? { addColorStop: () => undefined, data: new Uint8ClampedArray(4) } : undefined)),
  set: (t, k, v) => { t[k] = v; return true; },
});
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, style: {}, getContext: surface }) });
const { mapSource, mapMeshes } = await import('./training.map');
await import('../src/world/prefabs/indoor/index');
const map = (await import('../src/maps/highrise-site')).default;
const G = await import('../src/maps/highrise-site/ground');
const { getPrefab } = await import('../src/world/prefabs/registry');
const { validateMap } = await import('../src/world/validate');
const { resolveCourse } = await import('../src/world/gates');
const { instantiate } = await import('../src/sim/wasm');
const { PRESETS, toSimParams } = await import('../src/drone/index');
const { CraftModel } = await import('../src/game/autopilot');
const { flyCourse } = await import('../src/game/bot-flight');
const { P, S } = await import('../src/sim/gen');
const { Race } = await import('../src/game/race');
const SP = process.env.SP!;
const out: string[] = [];
const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;
const up = Race.prototype.update; let was = false; const RG: number[][] = [];
Race.prototype.update = function (this: any, dt: number, a: any, b: any, c: any) { up.call(this, dt, a, b, c); RG.push([+this.state.time.toFixed(2), ...b.toArray().map((v: number) => +v.toFixed(1)), this.state.gate]); if (RG.length > 520) RG.shift(); const s = this.state, m = s.missed || s.wrong_way; if (m && !was) out.push(`   ${s.missed ? 'miss' : 'wrong'} gate ${s.gate + 1} lap ${s.lap} t ${s.time.toFixed(1)} at ${b.toArray().map((v: number) => v.toFixed(1))}`); was = m; } as any;
it('map', async () => {
  for (const o of map.objects) {
    const d = getPrefab(o.prefab); if (!d) { out.push('NO PREFAB ' + o.id + ' ' + o.prefab); continue; }
    for (const [k, v] of Object.entries(o.params ?? {})) {
      const s = d.params?.find((p) => p.key === k);
      if (!s) out.push(`PARAM ${o.id} ${o.prefab}.${k} unknown`);
      else if (s.type === 'number' && (Number(v) < (s.min ?? -1e9) || Number(v) > (s.max ?? 1e9))) out.push(`PARAM ${o.id} ${k}=${v} out of ${s.min}..${s.max}`);
      else if (s.type === 'select' && !s.options!.some((x) => x.value === String(v))) out.push(`PARAM ${o.id} ${k}=${v} not in ${s.options!.map((x) => x.value)}`);
    }
  }
  const src = mapSource(map, G.ground), gates = map.courses.map((c) => resolveCourse(c, src as any));
  for (const p of validateMap(map, { groundHeight: G.ground, gates, openings: (id) => src.object(id)?.openings.length ?? 0, objectBounds: (id) => src.object(id)?.world ?? null })) out.push(p.level + ' ' + p.text.en);
  let near = 0, mid = 0; const eye = new THREE.Vector3(...map.spawns[0]!.pos), by: Record<string, number> = {}, mats = new Set<unknown>(); let lights = 0;
  for (const o of map.objects) { const b = src.object(o.id); if (!b) continue; const c = b.world.distanceToPoint(eye); let n = 0; for (const p of b.result.parts) { mats.add(p.material); if (!p.range || (p.range[0] <= c && p.range[1] > c)) n += tris(p.geometry); } near += n; by[o.prefab] = (by[o.prefab] ?? 0) + n; lights += (b.result.lights ?? []).filter((l) => l.type === 'spot').length; void mid; }
  out.push(`objects ${map.objects.length} scatter ${map.scatter.reduce((n, s) => n + s.count, 0)} tris from spawn ${Math.round(near)} materials ${mats.size} spots ${lights}`);
  out.push(Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 18).map(([k, v]) => `${k} ${Math.round(v)}`).join(', '));
  if (process.env.NOFLY) { writeFileSync(SP + '/map' + (process.env.OUT ?? '') + '.txt', out.join('\n')); return; }
  // Without a snap the helper takes the ground as flat, so heights are folded in here
  const flat = { ...map, objects: map.objects.map((o) => (o.snap ? { ...o, snap: false, pos: [o.pos[0], o.pos[1] + G.ground(o.pos[0], o.pos[2]), o.pos[2]] as [number, number, number] } : o)) };
  const meshes = mapMeshes(flat, (p) => /^(glass_tower|office|apartment|townhouse|car|van)/.test(p));
  const sim = await instantiate(await WebAssembly.compile(readFileSync('public/airmode_sim.wasm')));
  const n = 513, heights = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) heights[j * n + i] = G.ground(-160 + (i * 320) / (n - 1), -160 + (j * 320) / (n - 1));
  sim.setWorld({ meshes, dynamics: [], heightfield: { heights, materials: new Uint8Array(0), nx: n, nz: n, x0: -160, z0: -160, sx: 320, sz: 320 } });
  const clear = (a: THREE.Vector3, b: THREE.Vector3) => { const d = a.distanceTo(b); return d < 1e-4 || !sim.raycast([a.x, a.y, a.z], [(b.x - a.x) / d, (b.y - a.y) / d, (b.z - a.z) / d], d); };
  for (const sp of [...map.spots!, ...map.spawns.map((x) => ({ name: { en: 'spawn' }, pos: [x.pos[0], x.pos[1] + 0.3 + (x.snap ? G.ground(x.pos[0], x.pos[2]) : 0), x.pos[2]] as [number, number, number] }))]) { const free = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((d) => sim.raycast(sp.pos, d as [number, number, number], 50)?.t ?? 50); out.push(`${sp.name.en}: free ${free.map((v) => v.toFixed(1))}`); }
  const ids = (process.env.DRONES ?? 'race-5').split(','), levels = (process.env.LEVELS ?? '0.35,0.6,1').split(',').map(Number);
  const only = process.env.COURSE;
  for (let ci = 0; ci < map.courses.length; ci++) {
    const course = map.courses[ci]!; if (only && course.id !== only) continue;
    for (const id of ids) for (const level of levels) {
      const drone = PRESETS.find((x) => x.id === id)!, p = toSimParams(drone);
      const w = map.env.wind; if (w) { p[P['env.wind_x']] = w.x; p[P['env.wind_z']] = w.z; p[P['env.turbulence']] = w.turbulence; p[P['env.gust']] = w.gust; }
      sim.setParams(p);
      const craft = new CraftModel(sim, p), sp = map.spawns[ci === 9 ? 0 : 1]!;
      const y = (sp.snap ? G.ground(sp.pos[0], sp.pos[2]) : 0) + sp.pos[1];
      const hit = sim.raycast([sp.pos[0], y + 1, sp.pos[2]], [0, -1, 0], 6), floor = hit ? y + 1 - hit.t : y;
      const spawn = { pos: new THREE.Vector3(sp.pos[0], floor - p[P['col.body_bottom']] + 0.012, sp.pos[2]), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (sp.yaw * Math.PI) / 180, 0)) };
      const r = flyCourse(sim, p, craft, course, gates[ci]!, { level, spawn, drone, map: map.id, clear });
      out.push(`${course.id} ${id} ${level}: planned ${r.planned.toFixed(1)} flown ${r.time.toFixed(2)} laps ${r.laps.map((v) => v.toFixed(2))} splits ${r.splits.length} off ${r.deviation.toFixed(2)} top ${r.topSpeed.toFixed(1)} misses ${r.misses} crashed ${r.crashed} finished ${r.finished} blocked ${r.blocked}`);
      if (process.env.TRACE) { const st = (r.recording as any); if (r.crashed || !r.finished) out.push('   RG ' + RG.filter((_, i) => i % 8 === 0).map((v) => v.join(' ')).join(' | ')), out.push('   last ' + JSON.stringify([sim.state[S.px], sim.state[S.py], sim.state[S.pz]].map((v) => +v!.toFixed(1)))); void st; }
    }
  }
  writeFileSync(SP + '/map' + (process.env.OUT ?? '') + '.txt', out.join('\n'));
}, 600000);
