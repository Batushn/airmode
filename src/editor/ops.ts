// Edits of a MapDef as pure functions: (map, ...) -> new map. The editor wraps them in undo steps.
import type { CourseDef, GateDef, MapDef, ObjectDef, PrefabDef, PrefabParams, ScatterDef, Vec3 } from '../core/types';
import { resolveParams } from '../world/prefabs/registry';
import type { Clip } from './codec';
import { parseRef, refObject, round, scaleVec, type EntityRef } from './xform';

/** Ids short enough for links: o1, o2, ... Continues after the highest number in use. */
export function idSource(map: MapDef, prefix = 'o'): () => string {
  const used = new Set(map.objects.map((o) => o.id));
  let n = 0;
  const re = new RegExp(`^${prefix}(\\d+)$`);
  for (const id of used) { const m = re.exec(id); if (m) n = Math.max(n, Number(m[1])); }
  return () => { do n++; while (used.has(prefix + n)); const id = prefix + n; used.add(id); return id; };
}
export function newGroupId(map: MapDef): string {
  const used = new Set(map.objects.map((o) => o.group));
  let n = 1;
  while (used.has(`g${n}`)) n++;
  return `g${n}`;
}
export const newMapId = (): string => `user-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const addObjects = (map: MapDef, list: readonly ObjectDef[]): MapDef => (list.length ? { ...map, objects: [...map.objects, ...list] } : map);

const splitRefs = (refs: Iterable<EntityRef>): { objects: Set<string>; spawns: Set<number>; spots: Set<number>; gates: Map<string, Set<number>> } => {
  const out = { objects: new Set<string>(), spawns: new Set<number>(), spots: new Set<number>(), gates: new Map<string, Set<number>>() };
  for (const ref of refs) {
    const r = parseRef(ref);
    if (r.kind === 'object') out.objects.add(r.id);
    else if (r.kind === 'spawn') out.spawns.add(r.index);
    else if (r.kind === 'spot') out.spots.add(r.index);
    else out.gates.set(r.course, (out.gates.get(r.course) ?? new Set()).add(r.index));
  }
  return out;
};
/** Removes the entities, and the gates that used a removed object. The last start block stays. */
export function removeRefs(map: MapDef, refs: Iterable<EntityRef>): MapDef {
  const s = splitRefs(refs);
  const out: MapDef = { ...map };
  if (s.objects.size) out.objects = map.objects.filter((o) => !s.objects.has(o.id));
  if (s.objects.size || s.gates.size) {
    out.courses = map.courses.map((c) => {
      const gates = c.gates.filter((g, i) => !(g.object && s.objects.has(g.object)) && !s.gates.get(c.id)?.has(i));
      return gates.length === c.gates.length ? c : withGates(c, gates);
    });
  }
  if (s.spawns.size) { const left = map.spawns.filter((_, i) => !s.spawns.has(i)); out.spawns = left.length ? left : map.spawns.slice(0, 1); }
  if (s.spots.size && map.spots) out.spots = map.spots.filter((_, i) => !s.spots.has(i));
  return out;
}
/** A course whose gates changed loses the line that was computed for the old ones. */
export function withGates(c: CourseDef, gates: GateDef[]): CourseDef {
  const { line: _, ...rest } = c;
  return { ...rest, gates };
}

export const patchObjects = (map: MapDef, ids: ReadonlySet<string>, fn: (o: ObjectDef) => ObjectDef): MapDef => {
  let changed = false;
  const objects = map.objects.map((o) => { if (!ids.has(o.id)) return o; const n = fn(o); if (n !== o) changed = true; return n; });
  return changed ? { ...map, objects } : map;
};
export function setGroup(map: MapDef, ids: ReadonlySet<string>, group: string | null): MapDef {
  return patchObjects(map, ids, (o) => {
    if (group) return o.group === group ? o : { ...o, group };
    if (!o.group) return o;
    const { group: _, ...rest } = o;
    return rest;
  });
}
/** Selecting one member of a group selects all of it. */
export function expandGroups(map: MapDef, refs: Iterable<EntityRef>): EntityRef[] {
  const out = new Set<EntityRef>(refs);
  const groups = new Set<string>();
  const byId = new Map(map.objects.map((o) => [o.id, o]));
  for (const ref of out) if (ref[0] === 'o') { const g = byId.get(ref.slice(2))?.group; if (g) groups.add(g); }
  if (groups.size) for (const o of map.objects) if (o.group && groups.has(o.group)) out.add(refObject(o.id));
  return [...out];
}

/** Copies of objects with fresh ids. Groups are kept together under new names. */
export function cloneObjects(map: MapDef, list: readonly ObjectDef[]): { objects: ObjectDef[]; ids: Map<string, string> } {
  const next = idSource(map);
  const usedGroups = new Set(map.objects.map((o) => o.group));
  const groups = new Map<string, string>();
  const ids = new Map<string, string>();
  let gn = 1;
  const objects = list.map((o) => {
    const id = next();
    ids.set(o.id, id);
    const c: ObjectDef = { ...structuredClone(o), id };
    if (o.group) {
      let g = groups.get(o.group);
      if (!g) { while (usedGroups.has(`g${gn}`)) gn++; g = `g${gn}`; usedGroups.add(g); groups.set(o.group, g); }
      c.group = g;
    }
    return c;
  });
  return { objects, ids };
}
export function pasteClip(map: MapDef, clip: Clip, at: Vec3, courseId?: string): { map: MapDef; sel: EntityRef[] } {
  const { objects, ids } = cloneObjects(map, clip.objects);
  for (const o of objects) {
    o.pos = [round(o.pos[0] - clip.pivot[0] + at[0]), o.snap ? o.pos[1] : round(o.pos[1] - clip.pivot[1] + at[1]), round(o.pos[2] - clip.pivot[2] + at[2])];
  }
  let out = addObjects(map, objects);
  if (clip.gates?.length && courseId) {
    const add = clip.gates.map((g) => ({ ...g, object: ids.get(g.object)! }));
    out = { ...out, courses: out.courses.map((c) => (c.id === courseId ? withGates(c, [...c.gates, ...add]) : c)) };
  }
  return { map: out, sel: objects.map((o) => refObject(o.id)) };
}

/** Scale presets multiply, so a group keeps its proportions. */
export const multiplyScale = (o: ObjectDef, k: number): ObjectDef => { const s = scaleVec(o.scale).map((v) => round(v * k)) as Vec3; return { ...o, scale: s[0] === s[1] && s[1] === s[2] ? s[0] : s }; };

/** Weight of the exported file, for the budget meter. */
export function mapWeight(map: MapDef): { objects: number; scatter: number; sculptKb: number } {
  return { objects: map.objects.length, scatter: map.scatter.reduce((s, x) => s + x.count, 0), sculptKb: ((map.terrain?.sculpt?.length ?? 0) + (map.terrain?.paint?.length ?? 0)) / 1024 };
}
/** Only what differs from the defaults is stored, so maps stay small and get better defaults for free. */
export function withParams(o: ObjectDef, def: PrefabDef, patch: PrefabParams): ObjectDef {
  const all = resolveParams(def, { ...o.params, ...patch }), out: PrefabParams = {};
  for (const s of def.params ?? []) if (all[s.key] !== s.default) out[s.key] = all[s.key];
  const { params: _, ...rest } = o;
  return Object.keys(out).length ? { ...rest, params: out } : rest;
}

type Spot = NonNullable<ScatterDef['exclude']>[number];
const MAX_SPOTS = 250;
/** Cleared spots of a rule plus new ones. Rules that do not reach there stay as they are; over the limit neighbours melt into one, so that old spots never grow back. */
export function clearSpots(s: ScatterDef, holes: Spot[]): ScatterDef {
  const inside = (a: Spot, b: Spot): boolean => Math.hypot(a.x - b.x, a.z - b.z) + a.r <= b.r + 1e-6;
  const near = holes.filter((h) => reaches(s.area, h));
  if (!near.length) return s;
  const out = (s.exclude ?? []).filter((e) => !near.some((h) => inside(e, h)));
  for (const h of near) if (!out.some((e) => inside(h, e))) out.push(h);
  while (out.length > MAX_SPOTS) {
    let best = 0, r = 0, grow = Infinity;
    for (let i = 0; i + 1 < out.length; i++) {
      const a = out[i], b = out[i + 1], m = Math.max(a.r, b.r, (Math.hypot(a.x - b.x, a.z - b.z) + a.r + b.r) / 2), g = m * m - (a.r * a.r + b.r * b.r) / 2;
      if (g < grow) { grow = g; best = i; r = m; }
    }
    const a = out[best], b = out[best + 1], d = Math.hypot(b.x - a.x, b.z - a.z), k = d > 0 ? Math.min(1, Math.max(0, (r - a.r) / d)) : 0;
    out.splice(best, 2, { x: round(a.x + (b.x - a.x) * k, 0.1), z: round(a.z + (b.z - a.z) * k, 0.1), r: Math.ceil((r + 0.05) * 10) / 10 });
  }
  return { ...s, exclude: out };
}
function reaches(a: ScatterDef['area'], h: Spot): boolean {
  if (!a) return true;
  if (a.shape === 'circle') return Math.hypot(a.x - h.x, a.z - h.z) < a.r + h.r;
  if (a.shape === 'rect') return Math.hypot(a.x - h.x, a.z - h.z) < Math.hypot(a.hx, a.hz) + h.r;
  return a.points.some((p, i) => {
    const q = a.points[i + 1] ?? p, dx = q[0] - p[0], dz = q[1] - p[1], l = dx * dx + dz * dz, k = l ? Math.min(1, Math.max(0, ((h.x - p[0]) * dx + (h.z - p[1]) * dz) / l)) : 0;
    return Math.hypot(p[0] + dx * k - h.x, p[1] + dz * k - h.z) < a.width / 2 + h.r;
  });
}
