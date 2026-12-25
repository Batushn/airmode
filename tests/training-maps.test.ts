// Lessons on other maps: the places they send the pilot to exist, and the demonstration finds its way there without flying through a wall.
import { existsSync, readFileSync } from 'node:fs';
import { inflateSync } from 'fflate';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { MapDef, Vec3 } from '../src/core/types';

const surface = (): unknown => new Proxy({ measureText: (s: string) => ({ width: String(s).length * 10 }) } as Record<string | symbol, unknown>, {
  get: (t, k) => (k in t ? t[k] : () => (String(k).startsWith('create') || k === 'getImageData' ? { addColorStop: () => undefined, data: new Uint8ClampedArray(4) } : undefined)),
  set: (t, k, v) => { t[k] = v; return true; },
});
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, style: {}, getContext: surface }) });
vi.stubGlobal('fetch', () => new Promise(() => undefined));
const { mapMeshes, mapSource } = await import('./training.map');
const { loadPrefabModules } = await import('../src/world/prefabs/registry');
await loadPrefabModules();
const { MAPS } = await import('../src/maps/index');
const { resolveCourse } = await import('../src/world/gates');
const { instantiate } = await import('../src/sim/wasm');
const { P } = await import('../src/sim/gen');
const { PRESETS, toSimParams } = await import('../src/drone/index');
const { CraftModel } = await import('../src/game/autopilot');
const { courseGates, courseRoute } = await import('../src/game/lesson-course');
const { LESSON_DEFS, lessonMeta } = await import('../src/game/lessons/index');
const { flyLesson, GHOST_STRIDE } = await import('../src/game/lessons/ghost');
const { fromText } = await import('../src/maps/red-canyon/codec');

const file = 'public/airmode_sim.wasm', real = existsSync(file) && readFileSync(file).length > 100_000;
interface Site { ground(x: number, z: number): number; heights: Float32Array; n: number; size: number; skip?: RegExp }
/** Height of the ground as the map really has it; null where only the terrain generator knows it. */
async function site(map: MapDef): Promise<Site | null> {
  if (map.id === 'whoop-house') { const { LAWN } = await import('../src/maps/whoop-house/plan'); return { ground: () => LAWN, heights: new Float32Array(33 * 33).fill(LAWN), n: 33, size: 80, skip: /^(townhouse|harbour_house|farmhouse|car)$/ }; }
  if (map.id !== 'red-canyon') return null;
  const raw = inflateSync(fromText(map.terrain!.sculpt!)), n = 1025, heights = Float32Array.from(new Int16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)), (v) => v / 100);
  return { ground: (x, z) => heights[Math.round(z + 512) * n + Math.round(x + 512)]!, heights, n, size: 1024 };
}

describe('lessons on other maps', () => {
  for (const def of LESSON_DEFS.filter((d) => d.map)) it.skipIf(!real)(def.id, async () => {
    const entry = MAPS.find((m) => m.id === def.map);
    expect(entry, `${def.map} is not in the game`).toBeDefined();
    const map = await entry!.load(), here = await site(map), ground = here?.ground ?? ((): number => 0);
    const placed = { ...map, objects: map.objects.map((o) => (o.snap ? { ...o, snap: false, pos: [o.pos[0], o.pos[1] + ground(o.pos[0], o.pos[2]), o.pos[2]] as Vec3 } : o)) };
    const source = mapSource(placed), gates = map.courses.map((c) => resolveCourse(c, source)), courses = courseGates(map, gates), spots = (map.spots ?? []).map((s) => s.pos);
    const spawns = map.spawns.map((s) => ({ at: [s.pos[0], s.pos[1] + (s.snap ? ground(s.pos[0], s.pos[2]) : 0), s.pos[2]] as Vec3, heading: -s.yaw }));
    for (const s of def.steps) {
      if (s.goal.type === 'course') expect(courses[s.goal.course]?.length, s.goal.course).toBeGreaterThan(3);
      if (s.goal.type === 'spots') for (const i of s.goal.spots) { expect(spots[i], `spot ${i}`).toBeDefined(); expect(Math.hypot(spots[i][0], spots[i][2])).toBeLessThan(map.bounds.radius); expect(spots[i][1]).toBeLessThan(map.bounds.ceiling); }
    }
    const sim = await instantiate(await WebAssembly.compile(readFileSync(file))), drone = PRESETS.find((d) => d.id === lessonMeta(def.id)!.drone)!, params = toSimParams(drone);
    params[P['env.wind_x']] = params[P['env.wind_z']] = params[P['env.turbulence']] = params[P['env.gust']] = 0;
    if (here) sim.setWorld({ meshes: mapMeshes(placed, (p) => here.skip?.test(p) ?? false), dynamics: [], heightfield: { heights: here.heights, materials: new Uint8Array(0), nx: here.n, nz: here.n, x0: -here.size / 2, z0: -here.size / 2, sx: here.size, sz: here.size } });
    sim.setParams(params);
    const hit = (a: THREE.Vector3, b: THREE.Vector3): boolean => { const d = a.distanceTo(b); return d > 1e-4 && !!sim.raycast([a.x, a.y, a.z], [(b.x - a.x) / d, (b.y - a.y) / d, (b.z - a.z) / d], d); };
    // On the bare mountain the way itself keeps clear of the ground, there is no ground to look at in this test
    const r = flyLesson(def, { ground: here ? ground : () => -1000, courses, spots, spawns, record: true, route: courseRoute(map, gates, new CraftModel(sim, params), here ? (a, b) => !hit(a, b) : undefined) });
    expect({ finished: r.finished, step: r.runner.step.id, fails: r.fails }).toEqual({ finished: true, step: def.steps.at(-1)!.id, fails: [] });
    expect(r.ghosts.length).toBe(def.steps.length);
    if (!here) return;
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    for (const g of r.ghosts) for (let i = 4; i < g.n; i += 4) {
      a.fromArray(g.data, (i - 4) * GHOST_STRIDE); b.fromArray(g.data, i * GHOST_STRIDE);
      expect(hit(a, b), `${def.id}/${def.steps[g.step].id} flies through something at ${b.toArray().map((v) => v.toFixed(1))}`).toBe(false);
    }
  }, 240_000);
});
