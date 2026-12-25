// Course tools without a scene: order and direction of gates, the automatic racing line and an estimate of the lap time.
import * as THREE from 'three';
import type { CourseDef, GateDef, MapDef, ResolvedGate, Vec3 } from '../core/types';
import { L } from '../core/i18n';
import { dirOf, objectXform, refObject, round, setXforms, wrapDeg, yawOf, type Ground, type Xform } from './xform';
import { getPrefab } from '../world/prefabs/registry';
import { planLine, speedProfile, type CraftLimits } from '../game/line';
import { isCircuit } from '../game/race';
import { withGates } from './ops';

export { isCircuit };

export function newCourse(map: MapDef, whoop = map.scale === 'whoop'): CourseDef {
  const used = new Set(map.courses.map((c) => c.id));
  let n = map.courses.length + 1;
  while (used.has(`course-${n}`)) n++;
  return { id: `course-${n}`, name: L(`Course ${n}`, `Parkur ${n}`), kind: whoop ? 'whoop' : 'race', laps: 3, gates: [], medals: { bronze: 0, silver: 0, gold: 0, author: 0 } };
}
export const patchCourse = (map: MapDef, id: string, fn: (c: CourseDef) => CourseDef): MapDef => {
  let hit = false;
  const courses = map.courses.map((c) => { if (c.id !== id) return c; const n = fn(c); if (n !== c) hit = true; return n; });
  return hit ? { ...map, courses } : map;
};
export function moveGate(c: CourseDef, from: number, to: number): CourseDef {
  if (from === to || !c.gates[from]) return c;
  const gates = [...c.gates];
  const [g] = gates.splice(from, 1);
  gates.splice(Math.max(0, Math.min(gates.length, to)), 0, g);
  return withGates(c, gates);
}
export const patchGate = (c: CourseDef, i: number, patch: Partial<GateDef>): CourseDef => withGates(c, c.gates.map((g, k) => {
  if (k !== i) return g;
  const n: GateDef = { ...g, ...patch };
  for (const key of Object.keys(n) as (keyof GateDef)[]) if (n[key] === undefined) delete n[key];
  return n;
}));
/** The whole course the other way round: order and every direction. Gate 1 stays the start. */
export function reverseCourse(map: MapDef, id: string): MapDef {
  const c = map.courses.find((x) => x.id === id);
  if (!c || !c.gates.length) return map;
  const gates = isCircuit(c) ? [c.gates[0], ...c.gates.slice(1).reverse()] : [...c.gates].reverse();
  let out = patchCourse(map, id, (x) => withGates(x, gates));
  for (const i of gates.keys()) out = flipGate(out, id, i);
  return out;
}
const turned = (r: Vec3 | undefined): Vec3 => [r?.[0] ?? 0, round((((r?.[1] ?? 0) + 360) % 360) - 180, 0.01), r?.[2] ?? 0];
/** Pieces made to be flown through, unlike a container or a house that happens to have an opening. */
export const isGate = (prefab: string | undefined): boolean => { const d = prefab ? getPrefab(prefab) : undefined; return !!d && (d.category === 'gate' || !!d.tags?.includes('gate')); };
/**
 * Turns one gate around. The object turns as a whole, so that an arch shows its front to the pilot again. When other gates use the same object
 * (a tower with several openings), or when it is a building, only the direction inside this opening changes.
 */
export function flipGate(map: MapDef, id: string, i: number): MapDef {
  const g = map.courses.find((c) => c.id === id)?.gates[i];
  if (!g) return map;
  const o = map.objects.find((x) => x.id === g.object), inside = g.object && (!isGate(o?.prefab) || map.courses.reduce((n, c) => n + c.gates.filter((x) => x.object === g.object).length, 0) > 1);
  if (!g.object) return patchCourse(map, id, (c) => patchGate(c, i, { rot: turned(g.rot) }));
  if (inside) { const rot = turned(g.rot); return patchCourse(map, id, (c) => patchGate(c, i, { rot: rot[0] || rot[1] || rot[2] ? rot : undefined })); }
  return patchCourse({ ...map, objects: map.objects.map((o) => (o.id === g.object ? { ...o, rot: turned(o.rot) } : o)) }, id, (c) => withGates(c, c.gates));
}

/** Yaw for every gate so that the course flows: the bisector of the way in and the way out. `closed` joins last and first. */
export function flowYaws(pts: readonly Vec3[], closed: boolean): number[] {
  const n = pts.length;
  return pts.map((p, i) => {
    const a = i > 0 ? pts[i - 1] : closed && n > 2 ? pts[n - 1] : null;
    const b = i < n - 1 ? pts[i + 1] : closed && n > 2 ? pts[0] : null;
    let x = 0, z = 0;
    const add = (dx: number, dz: number): void => { const l = Math.hypot(dx, dz); if (l > 0.01) { x += dx / l; z += dz / l; } };
    if (a) add(p[0] - a[0], p[2] - a[2]);
    if (b) add(b[0] - p[0], b[2] - p[2]);
    // A hairpin: fly across it, away from the way in
    if (Math.hypot(x, z) < 0.05 && a) return yawOf(p[0] - a[0], p[2] - a[2]);
    return Math.hypot(x, z) < 1e-6 ? 0 : yawOf(x, z);
  });
}
/** Where the gates of a course stand, null while one of them points to nothing. */
export function gatePlaces(map: MapDef, c: CourseDef, ground: Ground): Xform[] | null {
  const byId = new Map(map.objects.map((o) => [o.id, o])), out: Xform[] = [];
  for (const g of c.gates) {
    const o = g.object ? byId.get(g.object) : undefined;
    if (o) out.push(objectXform(o, ground)); else if (g.pos) out.push({ pos: g.pos, rot: g.rot ?? [0, 0, 0], scale: [1, 1, 1] }); else return null;
  }
  return out;
}
/**
 * Turns every gate along the way the course flows. `facing` is the heading of the opening inside its piece, null when the piece has to stay:
 * buildings, dive gates. Towers that are flown more than once stay too.
 */
export function aimCourse(map: MapDef, id: string, ground: Ground, facing: (g: GateDef) => number | null): MapDef {
  const c = map.courses.find((x) => x.id === id), at = c && c.gates.length > 1 ? gatePlaces(map, c, ground) : null;
  if (!c || !at) return map;
  const yaws = flowYaws(at.map((x) => x.pos), isCircuit(c)), uses = new Map<string, number>(), turn = new Map<string, Xform>();
  for (const x of map.courses) for (const g of x.gates) if (g.object) uses.set(g.object, (uses.get(g.object) ?? 0) + 1);
  let gates = c.gates;
  c.gates.forEach((g, i) => {
    if (!g.object) { if (Math.abs(wrapDeg(yaws[i] - (g.rot?.[1] ?? 0))) > 0.1) gates = gates.map((x, k) => (k === i ? { ...x, rot: [x.rot?.[0] ?? 0, round(yaws[i], 0.1), x.rot?.[2] ?? 0] as Vec3 } : x)); return; }
    const own = uses.get(g.object) === 1 ? facing(g) : null;
    if (own !== null && Math.abs(wrapDeg(yaws[i] - own - at[i].rot[1])) > 0.1) turn.set(refObject(g.object), { ...at[i], rot: [at[i].rot[0], round(wrapDeg(yaws[i] - own), 0.1), at[i].rot[2]] });
  });
  return turn.size || gates !== c.gates ? patchCourse(setXforms(map, turn, ground), id, (x) => withGates(x, gates)) : map;
}
/** Start block behind gate 1, looking through it. */
export function startBlock(gate: { pos: Vec3; yaw: number }, distance: number): { pos: Vec3; yaw: number; snap: true } {
  const [dx, dz] = dirOf(gate.yaw);
  return { pos: [round(gate.pos[0] - dx * distance), 0.1, round(gate.pos[2] - dz * distance)], yaw: round(gate.yaw, 0.01), snap: true };
}

// ───────────────────────────── Racing line

export interface LineResult { points: Vec3[]; /** metres of one lap */ length: number; /** flying lap, seconds */ lap: number; /** whole race, seconds */ total: number; topSpeed: number }
/** Typical craft for the instant estimate while gates are being placed. A real run of the autopilot with the chosen drone replaces it. */
export const TYPICAL: Record<'normal' | 'whoop', { limits: CraftLimits; radius: number }> = {
  normal: { limits: { thrust: 48, vmax: 28, drag: 0.045, turn: 5.6 }, radius: 0.16 },
  whoop: { limits: { thrust: 21, vmax: 8.5, drag: 0.2, turn: 5.6 }, radius: 0.05 },
};
export const craftFor = (map: Pick<MapDef, 'scale'>, course?: Pick<CourseDef, 'kind'>): keyof typeof TYPICAL => (map.scale === 'whoop' || course?.kind === 'whoop' ? 'whoop' : 'normal');

/** Racing line and time of a course, some 10 ms. Null while there are not enough gates. */
export function estimateCourse(c: CourseDef, gates: readonly ResolvedGate[], craft: keyof typeof TYPICAL, start?: { pos: THREE.Vector3; quat: THREE.Quaternion }): LineResult | null {
  if (gates.length < 2) return null;
  const { limits, radius } = TYPICAL[craft];
  const circuit = isCircuit(c);
  // Two laps show the difference between the standing start and a flying lap, more laps add nothing new
  const passes = circuit ? gates.length * 2 + 1 : gates.length;
  try {
    const line = planLine({ gates: [...gates], circuit, passes, limits, radius, cut: 0.5, start: start && { pos: start.pos.clone(), dir: new THREE.Vector3(0, 0, -1).applyQuaternion(start.quat) } });
    const profile = speedProfile(line, limits, 0.5, 0);
    const at = (s: number): number => profile.time[Math.min(line.n - 1, Math.round(s / line.ds))];
    const n = gates.length;
    const from = circuit ? line.gateS[n] : line.gateS[0], to = circuit ? line.gateS[2 * n] : line.gateS[n - 1];
    const lap = at(to) - at(from);
    const points: Vec3[] = [];
    // A point about every half metre is plenty for drawing and for CourseDef.line
    const every = Math.max(1, Math.round((craft === 'whoop' ? 0.15 : 0.6) / line.ds), Math.ceil((to - from) / line.ds / 1800));
    let topSpeed = 0;
    for (let i = Math.round(from / line.ds); i <= Math.min(line.n - 1, Math.round(to / line.ds)); i++) {
      topSpeed = Math.max(topSpeed, profile.speed[i]);
      if ((i - Math.round(from / line.ds)) % every === 0) points.push([round(line.pos[i * 3], 0.01), round(line.pos[i * 3 + 1], 0.01), round(line.pos[i * 3 + 2], 0.01)]);
    }
    return { points, length: to - from, lap, total: circuit ? at(line.gateS[n]) + (Math.max(1, c.laps) - 1) * lap : at(to), topSpeed };
  } catch (e) {
    console.warn('the racing line could not be planned', e);
    return null;
  }
}
