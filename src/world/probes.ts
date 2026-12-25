// Bounce light of a map: picks the probe volume, gathers sun, sky and lamps, lets the simulator bake and remembers the result.
//
// Probe (0, 0, 0) sits exactly at `min` and the last one at `max`, the cell is the distance between neighbours.
import { DataUtils } from 'three';
import type { BuiltWorld, MapDef, Vec3 } from '../core/types';
import { db } from '../core/db';
import type { Engine } from '../render/engine';
import type { BakeRequest, CollisionGeometry, ISimTools, ProbeVolumeData } from '../sim/api';
import { simTools, toHalf } from '../sim/tools';
import { packProbeBytes, probeStamp, unpackProbes } from './baked';
import { LIGHT } from './light-list';
import type { WorldLight } from './build';

export type ProbeQuality = 'low' | 'medium' | 'high' | 'ship';
export interface ProbeEnv {
  /** Towards the sun. */
  sunDir: Vec3;
  /** Irradiance on a surface facing the sun, scene units. Black without a sun. */
  sunColor: Vec3;
  /** 9 x RGB, basis of THREE.SphericalHarmonics3, radiance in scene units. */
  skySh: number[][];
  /** Candela in scene units of a lamp with intensity 1. */
  lampScale?: number;
}
export interface ProbeOptions {
  quality?: ProbeQuality;
  /** Where the objects are, if the caller knows. Otherwise it is measured from the collision meshes. `MapDef.probe` wins over both. */
  bounds?: { min: Vec3; max: Vec3 };
  onProgress?: (p: number) => void;
  /** True once nobody wants the result any more. */
  stop?: () => boolean;
}
export interface ProbeGrid { min: Vec3; cell: Vec3; dims: Vec3 }

/** Raise when the baker or the choice of the grid changes, so that old results are not used any more. */
const VERSION = 4;
const HARD_LIMIT = 60000;
/**
 * Probes aimed for, rays spent on the whole volume, most rays for one probe, bounces. A hall lit through a window is 12 % too dark in its
 * darkest corner with two bounces, 7 % with three and 5 % with four; the time goes up by about a quarter per bounce.
 */
const QUALITY: Record<ProbeQuality, { probes: number; rays: number; most: number; bounces: number }> = {
  low: { probes: 12000, rays: 1.5e6, most: 128, bounces: 2 },
  medium: { probes: 28000, rays: 4e6, most: 256, bounces: 3 },
  high: { probes: 56000, rays: 10e6, most: 384, bounces: 4 },
  ship: { probes: 60000, rays: 30e6, most: 768, bounces: 5 },
};
/**
 * Smallest useful cell, largest volume and space around the objects per map scale. Beyond the volume light comes from the sky alone, which is
 * right for open ground. The space is what the outer walls and the roof need to be lit too; a room has nobody outside and gets the probes inside.
 */
const SCALE: Record<MapDef['scale'], { cell: number; size: Vec3; margin: number }> = {
  whoop: { cell: 0.25, size: [44, 12, 44], margin: 0.6 },
  normal: { cell: 0.8, size: [170, 32, 170], margin: 3 },
  large: { cell: 1.5, size: [280, 56, 280], margin: 4 },
};
const MAX_LIGHTS = 256;

/** Part of `lo..hi` that a volume of at most `size` should cover: where nearly all the `spots` are, small if they are close together. */
function part(lo: number, hi: number, size: number, margin: number, spots: number[]): [number, number] {
  if (hi - lo <= size) return [lo, hi];
  const v = spots.filter((s) => s >= lo && s <= hi).sort((a, b) => a - b), last = v.length - 1;
  if (last < 0) return [(lo + hi - size) / 2, (lo + hi + size) / 2];
  const a = v[Math.floor(last * 0.05)]!, b = v[Math.ceil(last * 0.95)]!, spread = b - a + 2 * margin;
  const take = Math.min(size, Math.max(size / 2, spread)), from = (spread > size ? v[last >> 1]! : (a + b) / 2) - take / 2;
  const start = Math.min(hi - take, Math.max(lo, from));
  return [start, start + take];
}

function meshBounds(g: CollisionGeometry): { min: Vec3; max: Vec3 } | null {
  const min: Vec3 = [Infinity, Infinity, Infinity], max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const m of g.meshes) for (let i = 0; i + 2 < m.positions.length; i += 3) for (let k = 0; k < 3; k++) {
    const v = m.positions[i + k]!;
    if (v < min[k]!) min[k] = v;
    if (v > max[k]!) max[k] = v;
  }
  return min[0] <= max[0] ? { min, max } : null;
}

/** Lowest point of the terrain inside a rectangle, null without a terrain. */
function lowestGround(g: CollisionGeometry, min: readonly number[], max: readonly number[]): number | null {
  const h = g.heightfield;
  if (!h) return null;
  const col = (x: number) => Math.min(h.nx - 1, Math.max(0, Math.round(((x - h.x0) / h.sx) * (h.nx - 1))));
  const row = (z: number) => Math.min(h.nz - 1, Math.max(0, Math.round(((z - h.z0) / h.sz) * (h.nz - 1))));
  let low = Infinity;
  for (let z = row(min[2]!); z <= row(max[2]!); z++) for (let x = col(min[0]!); x <= col(max[0]!); x++) low = Math.min(low, h.heights[z * h.nx + x]!);
  return Number.isFinite(low) ? low : null;
}

/** Chooses volume and spacing. Null when there is nothing that could throw light back. */
export function probeGrid(def: MapDef, geometry: CollisionGeometry, quality: ProbeQuality = 'high', bounds?: { min: Vec3; max: Vec3 }): ProbeGrid | null {
  const scale = SCALE[def.scale] ?? SCALE.normal;
  let min: Vec3, max: Vec3;
  if (def.probe) {
    min = [0, 1, 2].map((k) => Math.min(def.probe!.min[k]!, def.probe!.max[k]!)) as Vec3;
    max = [0, 1, 2].map((k) => Math.max(def.probe!.min[k]!, def.probe!.max[k]!)) as Vec3;
  } else {
    const b = geometry.meshes.some((m) => m.indices.length) ? bounds ?? meshBounds(geometry) : null;
    if (!b) return null;
    // Where things happen: decides which part of a map that is too big for the volume gets it.
    const at = (pos: Vec3, snap?: boolean): Vec3 => [pos[0], pos[1] + (snap ? lowestGround(geometry, pos, pos) ?? 0 : 0), pos[2]];
    const spots = [
      ...def.objects.map((o) => at(o.pos, o.snap)), ...def.spawns.map((s) => at(s.pos, s.snap)),
      ...def.courses.flatMap((c) => c.gates.flatMap((g) => (g.pos ? [at(g.pos)] : []))),
    ];
    const { margin } = scale, reach = def.bounds.radius + margin;
    min = [0, 0, 0]; max = [0, 0, 0];
    for (const k of [0, 2] as const) {
      let lo = Math.max(b.min[k] - margin, -reach), hi = Math.min(b.max[k] + margin, reach);
      if (hi <= lo) { lo = b.min[k] - margin; hi = b.max[k] + margin; }
      [min[k], max[k]] = part(lo, hi, scale.size[k], margin, spots.map((s) => s[k]));
    }
    const ground = lowestGround(geometry, min, max);
    const lo = ground === null ? b.min[1] : Math.max(ground, b.min[1] - margin);
    let hi = Math.max(b.max[1], lo) + margin;
    if (def.bounds.ceiling > 0) hi = Math.max(lo + 2, Math.min(hi, def.bounds.ceiling + margin));
    // On a mountain the lowest ground can be far below everything. The light is at the foot of things, so the volume goes up from there.
    const feet = spots.filter((s) => s[0] >= min[0] && s[0] <= max[0] && s[2] >= min[2] && s[2] <= max[2]).map((s) => s[1]).sort((p, q) => p - q);
    const foot = feet[Math.floor((feet.length - 1) * 0.05)] ?? lo;
    min[1] = Math.max(lo, Math.min(foot - margin, hi - scale.size[1]));
    max[1] = Math.min(hi, min[1] + scale.size[1]);
  }
  const size = [0, 1, 2].map((k) => Math.max(max[k]! - min[k]!, 0.5));
  if (!size.every(Number.isFinite)) return null;

  const limit = Math.min(QUALITY[quality].probes, HARD_LIMIT);
  let cell = def.probe?.cell && def.probe.cell > 0 ? def.probe.cell : Math.max(scale.cell, Math.cbrt((size[0]! * size[1]! * size[2]!) / limit) * 0.8);
  const fixed = !!def.probe?.cell;
  // Light changes faster with height than along the ground, so free grids are a bit denser vertically.
  const counts = () => [cell, fixed ? cell : cell * 0.8, cell].map((c, k) => Math.min(256, Math.max(2, Math.ceil(size[k]! / c - 1e-6) + 1)));
  let dims = counts();
  while (dims[0]! * dims[1]! * dims[2]! > limit) { cell *= 1.03; dims = counts(); }
  return { min, dims: dims as Vec3, cell: size.map((s, k) => s / (dims[k]! - 1)) as Vec3 };
}

/** Lamps in the format of the baker, see BakeRequest.points: range < 0 = the renderer draws its direct light, range 0 = cone of the lamp before. */
export function bakeLights(lights: readonly WorldLight[], grid: ProbeGrid, lampScale: number): BakeRequest['points'] {
  const max = grid.min.map((v, k) => v + grid.cell[k]! * (grid.dims[k]! - 1));
  const picked = lights
    .filter((l) => l.def.bake !== false && l.def.range > 0 && l.def.intensity > 0)
    .map((l) => {
      const pos = l.pos.toArray() as Vec3;
      const away = Math.hypot(...pos.map((v, k) => Math.max(grid.min[k]! - v, 0, v - max[k]!)));
      return { l, pos, away, power: (l.color.r + l.color.g + l.color.b) * l.def.range };
    })
    // a lamp outside can light a wall that the probes see
    .filter((c) => c.away < c.l.def.range + 10)
    .sort((a, b) => b.power - a.power)
    .slice(0, MAX_LIGHTS);
  return picked.flatMap(({ l, pos }) => {
    const lamp = { pos, color: [l.color.r * lampScale, l.color.g * lampScale, l.color.b * lampScale] as Vec3, range: l.def.realtime ? -l.def.range : l.def.range };
    if (l.def.type !== 'spot') return [lamp];
    const half = ((l.def.angle ?? 45) * Math.PI) / 360;
    return [lamp, { pos: l.dir.toArray() as Vec3, color: [Math.cos(half), Math.cos(half * 0.6), 0] as Vec3, range: 0 }];
  });
}

/** Two independent 32 bit hashes over everything that goes into a bake. */
class Hash {
  private a = 0x9e3779b9;
  private b = 0x85ebca6b;
  words(w: Uint32Array): void {
    let { a, b } = this;
    for (let i = 0; i < w.length; i++) {
      const v = w[i]!;
      a = Math.imul(a ^ v, 0x01000193); a ^= a >>> 15;
      b = Math.imul(b + v, 0xcc9e2d51); b = (b << 13) | (b >>> 19);
    }
    this.a = Math.imul(a ^ w.length, 0x01000193); this.b = b ^ w.length;
  }
  array(v: Float32Array | Uint32Array | Uint8Array): void {
    if (v.byteOffset % 4 === 0 && v.byteLength % 4 === 0) this.words(new Uint32Array(v.buffer, v.byteOffset, v.byteLength / 4));
    else { const c = new Uint8Array((v.byteLength + 3) & ~3); c.set(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)); this.words(new Uint32Array(c.buffer)); }
  }
  numbers(v: number[]): void { this.words(new Uint32Array(new Float32Array(v).buffer)); }
  toString(): string { return [this.a, this.b].map((v) => (v >>> 0).toString(16).padStart(8, '0')).join(''); }
}

export function bakeKey(g: CollisionGeometry, r: BakeRequest): string {
  const h = new Hash();
  h.numbers([VERSION, r.rays, r.bounces, ...r.min, ...r.cell, ...r.dims, ...r.sunDir, ...r.sunColor, ...r.skySh.flat(), ...r.points.flatMap((p) => [...p.pos, ...p.color, p.range])]);
  for (const m of g.meshes) { h.numbers([m.material]); h.array(m.positions); h.array(m.indices); }
  const t = g.heightfield;
  if (t) { h.numbers([t.nx, t.nz, t.x0, t.z0, t.sx, t.sz]); h.array(t.heights); h.array(t.materials); }
  return `probes:${h.toString()}`;
}

const INDEX = 'probes-index';
const KEEP = 32;
/** Probes deep inside solids are marked with a negative L0 until `fixInvalid` has filled them. A wasm file without that pass leaves the marks in. */
const finished = (d: ProbeVolumeData): boolean => {
  // halves above 0x8000 are negative, 0x8000 itself is -0
  for (let i = 0; i < d.r.length; i += 4) if (d.r[i]! > 0x8000) return false;
  return true;
};
async function load(key: string): Promise<ProbeVolumeData | undefined> {
  try { return await db.get<ProbeVolumeData>('cache', key); } catch { return undefined; }
}
/** Stores a volume and forgets the oldest ones. A full disk must not keep anybody from flying. */
async function store(key: string, data: ProbeVolumeData): Promise<void> {
  try {
    const keys = ((await db.get<string[]>('cache', INDEX)) ?? []).filter((k) => k !== key);
    await db.set('cache', key, data);
    keys.push(key);
    for (const old of keys.splice(0, Math.max(0, keys.length - KEEP))) await db.delete('cache', old);
    await db.set('cache', INDEX, keys);
  } catch (e) { console.warn('bounce light could not be cached', e); }
}

/** Light that tools/bake-light.mjs has made for this state of the map. A failed download is not a problem, the light is baked here then. */
async function shippedLight(def: MapDef): Promise<ProbeVolumeData | null> {
  if (!LIGHT[def.id] || LIGHT[def.id] !== probeStamp(def)) return null;
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}assets/maps/${def.id}.light?${LIGHT[def.id]}`);
    if (!r.ok) return null;
    const p = unpackProbes(new Uint8Array(await r.arrayBuffer()), toHalf);
    return p?.stamp === LIGHT[def.id] ? p.data : null;
  } catch { return null; }
}
/** For tools/bake-light.mjs: the light of a map with more rays than a player should wait for, as a file. */
export async function packLight(world: BuiltWorld, geometry: CollisionGeometry, engine: Pick<Engine, 'sun' | 'environmentSh' | 'lampScale'>, bounds?: { min: Vec3; max: Vec3 }): Promise<{ stamp: string; bytes: Uint8Array } | null> {
  const { dir, color, visible } = engine.sun, stamp = probeStamp(world.def);
  const plain = { def: { ...world.def, id: '', probe: world.def.probe && { ...world.def.probe, baked: undefined } }, lights: (world as Partial<{ lights: unknown }>).lights };
  const d = await computeProbes(plain as unknown as BuiltWorld, geometry, {
    sunDir: dir.toArray(), sunColor: visible ? (color.toArray() as Vec3) : [0, 0, 0], skySh: engine.environmentSh, lampScale: engine.lampScale,
  }, simTools(), { quality: 'ship', bounds });
  if (!d) return null;
  const n = d.dims[0] * d.dims[1] * d.dims[2], values = new Float32Array(n * 12);
  [d.r, d.g, d.b].forEach((a, c) => { for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) values[i * 12 + c * 4 + k] = DataUtils.fromHalfFloat(a[i * 4 + k]!); });
  return { stamp, bytes: packProbeBytes(d.min, d.max, d.dims, values, stamp) };
}

/** Bakes the bounce light of a map, or takes it from the cache. Null: nothing to bake, the plain sky light is right. */
export async function computeProbes(world: BuiltWorld, geometry: CollisionGeometry, env: ProbeEnv, tools: ISimTools, opts: ProbeOptions = {}): Promise<ProbeVolumeData | null> {
  if (world.def.probe?.baked) {
    const shipped = unpackProbes(world.def.probe.baked, toHalf);
    if (shipped?.stamp === probeStamp(world.def)) { opts.onProgress?.(1); return shipped.data; }
  }
  const file = await shippedLight(world.def);
  if (file) { opts.onProgress?.(1); return file; }
  const quality = opts.quality ?? 'high';
  const grid = probeGrid(world.def, geometry, quality, opts.bounds);
  if (!grid) return null;
  const q = QUALITY[quality];
  const lights = (world as Partial<{ lights: readonly WorldLight[] }>).lights ?? [];
  const rays = Math.round(Math.min(q.most, Math.max(64, q.rays / (grid.dims[0] * grid.dims[1] * grid.dims[2]))) / 16) * 16;
  const request: BakeRequest = {
    ...grid, rays, bounces: q.bounces,
    sunDir: [...env.sunDir], sunColor: [...env.sunColor],
    skySh: Array.from({ length: 9 }, (_, i) => [0, 1, 2].map((k) => env.skySh[i]?.[k] ?? 0)),
    points: bakeLights(lights, grid, env.lampScale ?? 1),
  };
  // Moving objects are not part of the bake, so they should not invalidate it either.
  const still: CollisionGeometry = { ...geometry, dynamics: [] };
  const key = bakeKey(still, request);
  const cached = await load(key);
  if (cached && finished(cached)) { opts.onProgress?.(1); return cached; }
  const data = await tools.bake(still, request, opts.onProgress, opts.stop);
  if (finished(data)) void store(key, data);
  else console.warn('probes inside walls were not filled, the volume is not cached: airmode_sim.wasm has no am_fix_invalid');
  return data;
}

/** `computeProbes` with everything taken from the engine. A failed bake costs the bounce light, not the map. */
export async function bakeProbes(
  world: BuiltWorld, geometry: CollisionGeometry, engine: Pick<Engine, 'sun' | 'environmentSh' | 'lampScale' | 'settings'>,
  bounds?: { min: Vec3; max: Vec3 }, onProgress?: (p: number) => void, stop?: () => boolean,
): Promise<ProbeVolumeData | null> {
  const { dir, color, visible } = engine.sun;
  const quality = engine.settings.quality === 'ultra' ? 'high' : engine.settings.quality;
  try {
    return await computeProbes(world, geometry, {
      sunDir: dir.toArray(), sunColor: visible ? (color.toArray() as Vec3) : [0, 0, 0], skySh: engine.environmentSh, lampScale: engine.lampScale,
    }, simTools(), { quality, bounds, onProgress, stop });
  } catch (e) {
    if (!stop?.()) console.warn('bounce light could not be baked', e);
    return null;
  }
}
