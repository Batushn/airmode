import { existsSync, readFileSync } from 'node:fs';
import type { Vec3 } from '../src/core/types';
import { PRESETS, toSimParams } from '../src/drone/index';
import { defaultSettings } from '../src/core/defaults';
import { CraftModel } from '../src/game/autopilot';
import { withTune } from '../src/game/params';
import { lessonMeta } from '../src/game/lessons/index';
import type { AutoPilotOptions } from '../src/game/lessons/pilot';
import { P } from '../src/sim/gen';
import { instantiate, type Wasm } from '../src/sim/wasm';
import type { CollisionMesh } from '../src/sim/api';
import { BOXES, fieldHeight, WALL } from '../src/game/lessons/field';
import type { DemoOptions } from '../src/game/lessons/ghost';
import type { GateSpec, LessonDef } from '../src/game/lessons/types';
import { CIRCUIT } from '../src/game/lessons/field';

/** Terrain plus the platforms, which count as ground for a craft without collision shapes. */
const withBoxes = (x: number, z: number): number => { for (const b of BOXES) if (Math.abs(x - b.at[0]) < b.side / 2 && Math.abs(z - b.at[2]) < b.side / 2) return b.at[1]; return fieldHeight(x, z); };
export const trainingGround = (def: LessonDef): ((x: number, z: number) => number) => (def.map ? () => 0 : def.id === 'box-landing' ? withBoxes : fieldHeight);
/** The long wall as the only obstacle. */
export function wallRay(o: Vec3, d: Vec3, max: number): { t: number; normal: Vec3 } | null {
  const face = WALL.x - WALL.thick / 2;
  if (d[0] <= 1e-6 || o[0] >= face) return null;
  const t = (face - o[0]) / d[0], y = o[1] + d[1] * t, z = o[2] + d[2] * t;
  return t <= max && y >= 0 && y <= WALL.h && z <= WALL.from && z >= WALL.to ? { t, normal: [-1, 0, 0] } : null;
}
/** Lessons on other maps get a stand-in with the same kind of content: a loop course, spots and a spawn. */
export function demoSites(def: LessonDef): Pick<DemoOptions, 'courses' | 'spots' | 'spawns' | 'raycast'> {
  if (!def.map) return { raycast: wallRay };
  const whoop = def.map === 'whoop-house';
  const course: GateSpec[] = whoop ? Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * 360; return { at: [Math.sin((a * Math.PI) / 180) * 5, 1.2, -Math.cos((a * Math.PI) / 180) * 5] as Vec3, heading: a + 90, size: [0.9, 0.9] as const }; }) : CIRCUIT;
  return { courses: { '#0': course, '#1': course, dive: course }, spots: [[0, 8, -60], [40, 14, -120], [90, 20, -160], [140, 16, -90], [60, 9, 0], [120, 18, -200], [180, 12, -220]], spawns: [whoop ? { at: [-5, 0, 3], heading: 0 } : { at: [32, 0, 58], heading: 0 }] };
}

// ───────── the real physics

const file = new URL('../public/airmode_sim.wasm', import.meta.url);
export const hasSim = existsSync(file) && readFileSync(file).length > 100_000;
export const newSim = async (): Promise<Wasm> => instantiate(await WebAssembly.compile(readFileSync(file)));

function box(x: number, y: number, z: number, hx: number, hy: number, hz: number): CollisionMesh {
  const positions = new Float32Array(24);
  for (let i = 0; i < 8; i++) { positions[i * 3] = x + (i & 1 ? hx : -hx); positions[i * 3 + 1] = y + (i & 2 ? hy : -hy); positions[i * 3 + 2] = z + (i & 4 ? hz : -hz); }
  return { positions, indices: Uint32Array.from([0, 4, 6, 0, 6, 2, 1, 3, 7, 1, 7, 5, 0, 1, 5, 0, 5, 4, 2, 6, 7, 2, 7, 3, 0, 2, 3, 0, 3, 1, 4, 5, 7, 4, 7, 6]), material: 1 };
}
/** Ground, platforms and the wall; gates are checked by the lessons and need no frames here. */
export function buildField(sim: Wasm, def: LessonDef): void {
  const n = 181, size = 360, ground = def.map ? (): number => 0 : fieldHeight, heights = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) heights[j * n + i] = ground(-size / 2 + (i * size) / (n - 1), -size / 2 + (j * size) / (n - 1));
  const meshes = def.map ? [] : [...BOXES.map((b) => box(b.at[0], b.at[1] / 2, b.at[2], b.side / 2, b.at[1] / 2, b.side / 2)), box(WALL.x, WALL.h / 2, (WALL.from + WALL.to) / 2, WALL.thick / 2, WALL.h / 2, (WALL.from - WALL.to) / 2)];
  sim.setWorld({ meshes, dynamics: [], heightfield: { heights, materials: new Uint8Array(0), nx: n, nz: n, x0: -size / 2, z0: -size / 2, sx: size, sz: size } });
}
/** The drone of the lesson in the real simulator, with the settings the lesson asks for. */
export function realCraft(sim: Wasm, def: LessonDef): { options: Partial<DemoOptions> } {
  const drone = PRESETS.find((d) => d.id === lessonMeta(def.id)!.drone)!;
  const base = toSimParams(drone, { ...defaultSettings().gameplay, ...def.gameplay });
  for (const k of ['env.wind_x', 'env.wind_z', 'env.turbulence', 'env.gust'] as const) base[P[k]] = 0;
  const pilot: Partial<AutoPilotOptions> = {};
  const tune = (t: Parameters<typeof withTune>[1]): void => {
    const p = withTune(base, t);
    sim.setParams(p);
    const c = new CraftModel(sim, p), perf = sim.performance(p);
    Object.assign(pilot, { hover: perf.hover_throttle, rates: (a: 0 | 1 | 2, r: number) => c.stickForRate(a, r), thrust: (a: number) => c.stickForThrust(a), angle_limit: p[P['fc.angle_limit']] });
  };
  buildField(sim, def);
  tune(null);
  return { options: { craft: sim, pilot, setTune: tune } };
}
