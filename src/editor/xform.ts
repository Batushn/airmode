// Placement math of the designer: euler angles as MapDef stores them, groups, mirrors, arrays, alignment. No scene access.
import * as THREE from 'three';
import type { GateDef, MapDef, ObjectDef, Vec3 } from '../core/types';

const DEG = Math.PI / 180;
/** World placement. `rot` is [pitch, yaw, roll] in degrees, order YXZ, like ObjectDef. */
export interface Xform { pos: Vec3; rot: Vec3; scale: Vec3 }
export type Ground = (x: number, z: number) => number;

export const round = (v: number, step = 0.001): number => { const r = Math.round(v / step) * step; return Math.abs(r) < step / 2 ? 0 : Number(r.toFixed(6)); };
export const wrapDeg = (a: number): number => { const r = ((a + 180) % 360 + 360) % 360 - 180; return r === -180 ? 180 : r; };
export const snapTo = (v: number, step: number): number => (step > 0 ? Math.round(v / step) * step : v);

export function toQuat(rot: Vec3, out = new THREE.Quaternion()): THREE.Quaternion {
  return out.setFromEuler(new THREE.Euler(rot[0] * DEG, rot[1] * DEG, rot[2] * DEG, 'YXZ'));
}
export function fromQuat(q: THREE.Quaternion): Vec3 {
  const e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
  return [round(wrapDeg(e.x / DEG), 0.01), round(wrapDeg(e.y / DEG), 0.01), round(wrapDeg(e.z / DEG), 0.01)];
}
export function toMatrix(x: Xform, out = new THREE.Matrix4()): THREE.Matrix4 {
  return out.compose(new THREE.Vector3(...x.pos), toQuat(x.rot), new THREE.Vector3(...x.scale));
}
export const scaleVec = (s: number | Vec3 | undefined): Vec3 => (s === undefined ? [1, 1, 1] : typeof s === 'number' ? [s, s, s] : [s[0], s[1], s[2]]);
/** Yaw of a direction on the ground so that local -Z points along it. */
export const yawOf = (dx: number, dz: number): number => Math.atan2(-dx, -dz) / DEG;
export const dirOf = (yaw: number): [number, number] => [-Math.sin(yaw * DEG), -Math.cos(yaw * DEG)];

// ── Entities. Everything with a position can be selected: objects, start blocks, stand-alone openings, named spots.
export type EntityRef = string;
export const refObject = (id: string): EntityRef => `o:${id}`;
export const refSpawn = (i: number): EntityRef => `s:${i}`;
export const refGate = (course: string, i: number): EntityRef => `g:${course}:${i}`;
export const refSpot = (i: number): EntityRef => `p:${i}`;
export type ParsedRef = { kind: 'object'; id: string } | { kind: 'spawn'; index: number } | { kind: 'gate'; course: string; index: number } | { kind: 'spot'; index: number };
export function parseRef(ref: EntityRef): ParsedRef {
  const body = ref.slice(2);
  switch (ref[0]) {
    case 's': return { kind: 'spawn', index: Number(body) };
    case 'p': return { kind: 'spot', index: Number(body) };
    case 'g': { const at = body.lastIndexOf(':'); return { kind: 'gate', course: body.slice(0, at), index: Number(body.slice(at + 1)) }; }
    default: return { kind: 'object', id: body };
  }
}

export function objectXform(o: ObjectDef, ground: Ground): Xform {
  return { pos: [o.pos[0], o.pos[1] + (o.snap ? ground(o.pos[0], o.pos[2]) : 0), o.pos[2]], rot: o.rot ? [...o.rot] : [0, 0, 0], scale: scaleVec(o.scale) };
}
/** Writes a world placement back. Snapped objects keep storing the offset to the terrain. */
export function withXform(o: ObjectDef, x: Xform, ground: Ground): ObjectDef {
  const y = x.pos[1] - (o.snap ? ground(x.pos[0], x.pos[2]) : 0);
  const out: ObjectDef = { ...o, pos: [round(x.pos[0]), round(y), round(x.pos[2])] };
  const rot: Vec3 = [round(wrapDeg(x.rot[0]), 0.01), round(wrapDeg(x.rot[1]), 0.01), round(wrapDeg(x.rot[2]), 0.01)];
  if (rot[0] || rot[1] || rot[2]) out.rot = rot; else delete out.rot;
  const s: Vec3 = [round(clampScale(x.scale[0])), round(clampScale(x.scale[1])), round(clampScale(x.scale[2]))];
  if (s[0] === s[1] && s[1] === s[2]) { if (s[0] === 1) delete out.scale; else out.scale = s[0]; } else out.scale = s;
  return out;
}
/** The same limits as in readMap, otherwise a shared map would look different on the other side. */
const clampScale = (s: number): number => Math.min(50, Math.max(0.02, Math.abs(s)));

export function getXform(map: MapDef, ref: EntityRef, ground: Ground): Xform | null {
  const r = parseRef(ref);
  switch (r.kind) {
    case 'object': { const o = map.objects.find((x) => x.id === r.id); return o ? objectXform(o, ground) : null; }
    case 'spawn': { const s = map.spawns[r.index]; return s ? { pos: [s.pos[0], s.pos[1] + (s.snap ? ground(s.pos[0], s.pos[2]) : 0), s.pos[2]], rot: [0, s.yaw, 0], scale: [1, 1, 1] } : null; }
    case 'gate': { const g = map.courses.find((c) => c.id === r.course)?.gates[r.index]; return g?.pos ? { pos: [...g.pos], rot: g.rot ? [...g.rot] : [0, 0, 0], scale: [1, 1, 1] } : null; }
    case 'spot': { const p = map.spots?.[r.index]; return p ? { pos: [...p.pos], rot: [p.pitch ?? 0, p.yaw, 0], scale: [1, 1, 1] } : null; }
  }
}
/** Applies many placements at once and returns the new map. */
export function setXforms(map: MapDef, list: ReadonlyMap<EntityRef, Xform>, ground: Ground): MapDef {
  if (!list.size) return map;
  let { objects, spawns, courses, spots } = map;
  if ([...list.keys()].some((k) => k[0] === 'o')) {
    objects = objects.map((o) => { const x = list.get(refObject(o.id)); return x ? withXform(o, x, ground) : o; });
  }
  for (const [ref, x] of list) {
    const r = parseRef(ref);
    if (r.kind === 'spawn') {
      spawns = spawns.map((s, i) => (i === r.index ? { ...s, pos: [round(x.pos[0]), round(x.pos[1] - (s.snap ? ground(x.pos[0], x.pos[2]) : 0)), round(x.pos[2])] as Vec3, yaw: round(wrapDeg(x.rot[1]), 0.01) } : s));
    } else if (r.kind === 'gate') {
      courses = courses.map((c) => (c.id !== r.course ? c : { ...c, gates: c.gates.map((g, i) => (i === r.index ? ({ ...g, pos: x.pos.map((v) => round(v)) as Vec3, rot: x.rot.map((v) => round(wrapDeg(v), 0.01)) as Vec3, ...(g.size ? { size: [round(g.size[0] * x.scale[0]), round(g.size[1] * x.scale[1])] as [number, number] } : {}) } satisfies GateDef) : g)) }));
    } else if (r.kind === 'spot') {
      spots = spots?.map((p, i) => (i === r.index ? { ...p, pos: x.pos.map((v) => round(v)) as Vec3, yaw: round(wrapDeg(x.rot[1]), 0.01), pitch: round(x.rot[0], 0.01) } : p));
    }
  }
  return { ...map, objects, spawns, courses, ...(spots ? { spots } : {}) };
}

/** Keeps the height above the terrain when something moved sideways. */
export const followGround = (from: Xform, to: Xform, ground: Ground): Xform => ({ ...to, pos: [to.pos[0], to.pos[1] + ground(to.pos[0], to.pos[2]) - ground(from.pos[0], from.pos[2]), to.pos[2]] });

// ── Moving several things around one pivot
export function pivotOf(list: Iterable<Xform>): Vec3 {
  const b = new THREE.Box3();
  const p = new THREE.Vector3();
  for (const x of list) b.expandByPoint(p.set(...x.pos));
  if (b.isEmpty()) return [0, 0, 0];
  b.getCenter(p);
  return [p.x, b.min.y, p.z];
}
export const translated = (x: Xform, d: Vec3): Xform => ({ ...x, pos: [x.pos[0] + d[0], x.pos[1] + d[1], x.pos[2] + d[2]] });
export function rotatedAround(x: Xform, pivot: Vec3, q: THREE.Quaternion): Xform {
  const p = new THREE.Vector3(x.pos[0] - pivot[0], x.pos[1] - pivot[1], x.pos[2] - pivot[2]).applyQuaternion(q);
  return { pos: [p.x + pivot[0], p.y + pivot[1], p.z + pivot[2]], rot: fromQuat(toQuat(x.rot).premultiply(q)), scale: x.scale };
}
/** Scales positions in the frame `frame` (world or the rotation of the lead object) and sizes in the object's own axes. */
export function scaledAround(x: Xform, pivot: Vec3, k: Vec3, frame: THREE.Quaternion | null): Xform {
  const p = new THREE.Vector3(x.pos[0] - pivot[0], x.pos[1] - pivot[1], x.pos[2] - pivot[2]);
  const inv = frame?.clone().invert();
  if (inv) p.applyQuaternion(inv);
  p.set(p.x * k[0], p.y * k[1], p.z * k[2]);
  if (frame) p.applyQuaternion(frame);
  // A turned object cannot be sheared: each of its axes takes the factor of the frame axis it points along most.
  const own = toQuat(x.rot);
  const s = [0, 1, 2].map((axis) => {
    const v = new THREE.Vector3(axis === 0 ? 1 : 0, axis === 1 ? 1 : 0, axis === 2 ? 1 : 0).applyQuaternion(own);
    if (inv) v.applyQuaternion(inv);
    const a = [Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)];
    return x.scale[axis] * k[a.indexOf(Math.max(...a))];
  }) as Vec3;
  return { pos: [p.x + pivot[0], p.y + pivot[1], p.z + pivot[2]], rot: x.rot, scale: s };
}
/** Mirror across a vertical plane through the pivot. The shapes themselves stay unmirrored, which is right for gates, walls and trees. */
export function mirrored(x: Xform, pivot: Vec3, axis: 'x' | 'z'): Xform {
  const pos: Vec3 = [...x.pos];
  if (axis === 'x') pos[0] = 2 * pivot[0] - pos[0]; else pos[2] = 2 * pivot[2] - pos[2];
  // S R Sx: the second reflection keeps it a proper rotation. It is always the local X axis, the one gates and props are symmetric in,
  // so the direction of flight ends up truly mirrored.
  const q = toQuat(x.rot);
  if (axis === 'x') q.set(q.x, -q.y, -q.z, q.w);
  else q.set(-q.x, -q.y, q.z, q.w).multiply(new THREE.Quaternion(0, 1, 0, 0));
  return { pos, rot: fromQuat(q), scale: x.scale };
}

export function linearArray(list: readonly Xform[], count: number, step: Vec3): Xform[][] {
  return Array.from({ length: Math.max(0, count - 1) }, (_, i) => list.map((x) => translated(x, [step[0] * (i + 1), step[1] * (i + 1), step[2] * (i + 1)])));
}
export function radialArray(list: readonly Xform[], count: number, center: Vec3, sweepDeg: number, turn: boolean): Xform[][] {
  // A full circle closes on itself, an arc has copies on both ends.
  const step = Math.abs(sweepDeg) >= 359.99 ? sweepDeg / count : sweepDeg / Math.max(1, count - 1);
  return Array.from({ length: Math.max(0, count - 1) }, (_, i) => {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), step * (i + 1) * DEG);
    return list.map((x) => { const r = rotatedAround(x, center, q); return turn ? r : { ...r, rot: x.rot }; });
  });
}

/** Smooth curve through the points, about `step` metres between samples. */
export function smoothCurve(pts: readonly Vec3[], step: number): Vec3[] {
  const clean = pts.filter((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]) > 0.02);
  if (clean.length < 3) return clean.map((p) => [...p]);
  const c = new THREE.CatmullRomCurve3(clean.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  return c.getSpacedPoints(Math.min(2000, Math.max(clean.length * 4, Math.ceil(c.getLength() / step)))).map((v) => v.toArray());
}
/**
 * `count` places along a polyline, evenly spaced, the first one is where the piece stands already. It keeps its distance to the line and its angle to
 * the direction of the line, so one barrier beside the track is enough to describe a whole row. `level`: the height of the line does not matter to piece i.
 */
export function pathArray(list: readonly Xform[], count: number, pivot: Vec3, line: readonly Vec3[], closed: boolean, level: (i: number) => boolean): Xform[][] {
  const pts = closed && line.length > 2 ? [...line, line[0]] : [...line];
  if (pts.length < 2 || count < 2) return [];
  const at: number[] = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]));
  const total = at[at.length - 1];
  const spot = (s: number): { p: Vec3; yaw: number } => {
    let i = 1;
    while (i < pts.length - 1 && at[i] < s) i++;
    const a = pts[i - 1], b = pts[i], l = at[i] - at[i - 1] || 1, k = Math.min(1, Math.max(0, (s - at[i - 1]) / l));
    return { p: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k], yaw: yawOf(b[0] - a[0], b[2] - a[2]) };
  };
  // The place on the line that belongs to the piece
  let from = 0, best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dz = b[2] - a[2], l2 = dx * dx + dz * dz || 1e-9;
    const k = Math.min(1, Math.max(0, ((pivot[0] - a[0]) * dx + (pivot[2] - a[2]) * dz) / l2)), d = Math.hypot(a[0] + dx * k - pivot[0], a[2] + dz * k - pivot[2]);
    if (d < best) { best = d; from = at[i - 1] + (at[i] - at[i - 1]) * k; }
  }
  const first = spot(from), step = closed ? total / count : (total - from) / (count - 1);
  return Array.from({ length: count - 1 }, (_, i) => {
    const s = from + step * (i + 1), q = spot(closed ? s % total : s);
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (q.yaw - first.yaw) * DEG);
    return list.map((x, k) => {
      const r = rotatedAround(x, first.p, turn);
      return { ...r, pos: [r.pos[0] + q.p[0] - first.p[0], r.pos[1] + (level(k) ? 0 : q.p[1] - first.p[1]), r.pos[2] + q.p[2] - first.p[2]] as Vec3 };
    });
  });
}

export type AlignMode = 'min' | 'center' | 'max';
/** `boxes` are world bounds in the same order as `list`. */
export function aligned(list: readonly Xform[], boxes: readonly THREE.Box3[], axis: 0 | 1 | 2, mode: AlignMode): Xform[] {
  const k = (['x', 'y', 'z'] as const)[axis];
  const all = new THREE.Box3();
  for (const b of boxes) all.union(b);
  const at = (b: THREE.Box3): number => (mode === 'min' ? b.min[k] : mode === 'max' ? b.max[k] : (b.min[k] + b.max[k]) / 2);
  const target = at(all);
  return list.map((x, i) => { const d: Vec3 = [0, 0, 0]; d[axis] = target - at(boxes[i]); return translated(x, d); });
}
/** Equal gaps between the bounds along an axis; the outer two stay. */
export function distributed(list: readonly Xform[], boxes: readonly THREE.Box3[], axis: 0 | 1 | 2): Xform[] {
  const k = (['x', 'y', 'z'] as const)[axis];
  if (list.length < 3) return [...list];
  const order = list.map((_, i) => i).sort((a, b) => boxes[a].min[k] + boxes[a].max[k] - boxes[b].min[k] - boxes[b].max[k]);
  const first = boxes[order[0]], last = boxes[order[order.length - 1]];
  const sizes = order.reduce((s, i) => s + boxes[i].max[k] - boxes[i].min[k], 0);
  const gap = (last.max[k] - first.min[k] - sizes) / (list.length - 1);
  const out = [...list];
  let at = first.min[k];
  order.forEach((i, n) => {
    const d: Vec3 = [0, 0, 0];
    if (n > 0 && n < order.length - 1) d[axis] = at - boxes[i].min[k];
    out[i] = translated(list[i], d);
    at += boxes[i].max[k] - boxes[i].min[k] + gap;
  });
  return out;
}

// ── Snapping to neighbours: faces meet, edges and centres line up.
export interface Obb { center: Vec3; half: Vec3; yaw: number }
export function obbOf(x: Xform, bounds: THREE.Box3): Obb {
  const c = bounds.getCenter(new THREE.Vector3()).multiply(new THREE.Vector3(...x.scale)).applyQuaternion(toQuat(x.rot));
  const h = bounds.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  // Pieces lying on their side still snap with the box they cover.
  const half = new THREE.Vector3(h.x * x.scale[0], h.y * x.scale[1], h.z * x.scale[2]);
  if (Math.abs(x.rot[0]) > 0.5 || Math.abs(x.rot[2]) > 0.5) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x.rot[0] * DEG, 0, x.rot[2] * DEG, 'YXZ')).elements;
    half.set(
      Math.abs(m[0]) * half.x + Math.abs(m[4]) * half.y + Math.abs(m[8]) * half.z,
      Math.abs(m[1]) * half.x + Math.abs(m[5]) * half.y + Math.abs(m[9]) * half.z,
      Math.abs(m[2]) * half.x + Math.abs(m[6]) * half.y + Math.abs(m[10]) * half.z,
    );
  }
  return { center: [x.pos[0] + c.x, x.pos[1] + c.y, x.pos[2] + c.z], half: [half.x, half.y, half.z], yaw: x.rot[1] };
}
export interface SnapHit { delta: Vec3; yaw: number | null; /** What lined up, world space, for the guide lines. */ guides: [Vec3, Vec3][] }
/**
 * Finds the best way to attach `m` to a neighbour. Per axis of the neighbour the closest of "face to face", "flush" and "centred" wins when it is
 * within `reach` metres; at least one axis must be face to face, otherwise the pieces have nothing to do with each other.
 */
export function snapToNeighbours(m: Obb, others: readonly Obb[], reach: number): SnapHit | null {
  let best: { score: number; hit: SnapHit } | null = null;
  for (const o of others) {
    const rel = ((m.yaw - o.yaw) % 90 + 90) % 90;
    const turn = Math.min(rel, 90 - rel);
    if (turn > 12) continue;
    const quarter = Math.round((m.yaw - o.yaw) / 90);
    const mh: Vec3 = quarter % 2 ? [m.half[2], m.half[1], m.half[0]] : m.half;
    const s = Math.sin(o.yaw * DEG), c = Math.cos(o.yaw * DEG);
    const dx = m.center[0] - o.center[0], dz = m.center[2] - o.center[2];
    // Into the frame of the neighbour
    const p: Vec3 = [dx * c - dz * s, m.center[1] - o.center[1], dx * s + dz * c];
    const sum: Vec3 = [o.half[0] + mh[0], o.half[1] + mh[1], o.half[2] + mh[2]];
    if ([0, 1, 2].some((k) => Math.abs(p[k]) > sum[k] + reach)) continue;
    let d: Vec3 | null = null;
    let touching = -1;
    for (let face = 0; face < 3; face++) {
      const gap = Math.sign(p[face] || 1) * sum[face] - p[face];
      if (Math.abs(gap) >= reach) continue;
      const c3: Vec3 = [0, 0, 0];
      c3[face] = gap;
      let meets = true;
      for (let k = 0; k < 3; k++) {
        if (k === face) continue;
        const diff = o.half[k] - mh[k];
        let near = reach;
        for (const target of [0, diff, -diff]) { const e = target - p[k]; if (Math.abs(e) < near) { near = Math.abs(e); c3[k] = e; } }
        // Faces that only share an edge do not hold each other
        if (Math.abs(p[k] + c3[k]) > sum[k] - 0.01) meets = false;
      }
      if (meets && (!d || Math.hypot(...c3) < Math.hypot(...d))) { d = c3; touching = face; }
    }
    if (!d) continue;
    const score = Math.hypot(d[0], d[1], d[2]) + turn * 0.02;
    if (best && best.score <= score) continue;
    const world = (v: Vec3): Vec3 => [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
    const at = (v: Vec3): Vec3 => { const w = world(v); return [w[0] + o.center[0], w[1] + o.center[1], w[2] + o.center[2]]; };
    const face: Vec3 = [0, 0, 0];
    face[touching] = Math.sign(p[touching] || 1) * o.half[touching];
    const side = touching === 0 ? 2 : 0;
    const a: Vec3 = [...face], b: Vec3 = [...face];
    a[side] = -Math.max(o.half[side], mh[side]); b[side] = -a[side];
    a[1] = b[1] = touching === 1 ? face[1] : -o.half[1];
    best = { score, hit: { delta: world(d), yaw: wrapDeg(o.yaw + quarter * 90), guides: [[at(a), at(b)]] } };
  }
  return best?.hit ?? null;
}

/** Rotation that puts local +Y on a surface normal and keeps the heading. */
export function alignToNormal(yaw: number, n: Vec3): Vec3 {
  const up = new THREE.Vector3(...n).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up).multiply(toQuat([0, yaw, 0]));
  return fromQuat(q);
}
