// Safe loading of map files (they come from strangers) and the checks behind the problem list of the map designer.
import * as THREE from 'three';
import type { CourseDef, EnvDef, GateDef, L10n, MapDef, ObjectDef, PrefabParams, ResolvedGate, ScatterDef, TerrainDef, TerrainLayer, TerrainOp, Vec3, WaterDef } from '../core/types';
import { L } from '../core/i18n';
import { MATERIAL_ID, type SurfaceMaterial } from '../sim/gen';
import { getPrefab, resolveParams } from './prefabs/registry';

export interface MapProblem { level: 'error' | 'warning'; text: L10n; object?: string; course?: string; gate?: number; spawn?: number }

export const MAP_VERSION = 1;
export const LIMITS = { objects: 8000, scatters: 48, scatterCount: 20000, scatterTotal: 40000, courses: 16, gates: 200, spawns: 32, spots: 64, ops: 64, layers: 6, line: 2000, file: 24e6 } as const;

// ───────────────────────────── Parsing

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const obj = (v: unknown): Raw => (isObj(v) ? v : {});
const list = (v: unknown, max: number): unknown[] => (Array.isArray(v) ? v.slice(0, max) : []);
function num(v: unknown, def: number, min: number, max: number): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
}
const optNum = (v: unknown, min: number, max: number): number | undefined => {
  if (v === undefined || v === null) return undefined;
  const n = num(v, NaN, min, max);
  return Number.isNaN(n) ? undefined : n;
};
const int = (v: unknown, def: number, min: number, max: number): number => Math.round(num(v, def, min, max));
const text = (v: unknown, def: string, max = 80): string => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) || def : def);
const ident = (v: unknown): string | undefined => (typeof v === 'string' && /^[\w.\-:]{1,80}$/.test(v) && v !== '__proto__' ? v : undefined);
const color = (v: unknown): string | undefined => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : undefined);
const l10n = (v: unknown, def: string, max = 80): L10n => {
  if (typeof v === 'string') { const s = text(v, def, max); return { en: s, tr: s }; }
  const o = obj(v);
  const en = text(o.en, text(o.tr, def, max), max);
  return { en, tr: text(o.tr, en, max) };
};
const oneOf = <T extends string | number>(v: unknown, all: readonly T[], def: T): T => (all.includes(v as T) ? (v as T) : def);
const vec3 = (v: unknown, def: Vec3, min: number, max: number): Vec3 => { const a = Array.isArray(v) ? v : []; return [num(a[0], def[0], min, max), num(a[1], def[1], min, max), num(a[2], def[2], min, max)]; };
const pair = (v: unknown, def: [number, number], min: number, max: number): [number, number] => { const a = Array.isArray(v) ? v : []; return [num(a[0], def[0], min, max), num(a[1], def[1], min, max)]; };
const points = (v: unknown): [number, number][] => list(v, 256).map((p) => pair(p, [0, 0], -4000, 4000));
/** Drops keys without a value so that optional fields stay absent. */
function compact<T extends object>(o: T): T {
  for (const k of Object.keys(o) as (keyof T)[]) if (o[k] === undefined) delete o[k];
  return o;
}

/** Like compact, but the compiler complains when a field of the type is not mentioned: whoever adds one has to decide here how to read it. */
const whole = <T extends object>(o: { [K in keyof Required<T>]: T[K] | undefined }): T => compact(o) as unknown as T;

function readEnv(v: unknown): EnvDef {
  const o = obj(v);
  const fog = isObj(o.fog) ? o.fog : undefined;
  const grade = isObj(o.grade) ? o.grade : undefined;
  const weather = isObj(o.weather) ? o.weather : undefined;
  const flood = isObj(o.floodlight) ? o.floodlight : undefined;
  const wind = isObj(o.wind) ? o.wind : undefined;
  const ambience = ['meadow', 'forest', 'wind', 'sea', 'city', 'industrial', 'indoor', 'night', 'rain', 'crowd', 'river'] as const;
  return whole<EnvDef>({
    sky: ident(o.sky) ?? 'noon_clouds',
    sky_rotation: optNum(o.sky_rotation, -360, 360), exposure: optNum(o.exposure, -6, 6), sun_intensity: optNum(o.sun_intensity, 0, 5), ambient_intensity: optNum(o.ambient_intensity, 0, 5),
    floodlight: flood && compact({ elevation: num(flood.elevation, 45, 5, 90), azimuth: flood.azimuth === undefined ? undefined : num(flood.azimuth, 0, -360, 360), lux: num(flood.lux, 30, 0, 1e6), radius: num(flood.radius, 100, 5, 4000), color: color(flood.color), glow: optNum(flood.glow, 0, 10) }),
    fog: fog && compact({ density: num(fog.density, 0.0005, 0, 0.2), height_falloff: optNum(fog.height_falloff, 0, 1), base_y: optNum(fog.base_y, -500, 2000), color: color(fog.color), max_opacity: optNum(fog.max_opacity, 0, 1) }),
    grade: grade && compact({ contrast: optNum(grade.contrast, 0.5, 2), saturation: optNum(grade.saturation, 0, 2), temperature: optNum(grade.temperature, -1, 1), tint: optNum(grade.tint, -1, 1), lift: optNum(grade.lift, -0.5, 0.5), gain: optNum(grade.gain, 0.2, 3) }),
    bloom: optNum(o.bloom, 0, 3), wetness: optNum(o.wetness, 0, 1),
    weather: weather && { type: oneOf(weather.type, ['none', 'rain', 'snow', 'dust', 'leaves'] as const, 'none'), amount: num(weather.amount, 0.5, 0, 1) },
    wind: wind && { x: num(wind.x, 0, -30, 30), z: num(wind.z, 0, -30, 30), turbulence: num(wind.turbulence, 0, 0, 3), gust: num(wind.gust, 0, 0, 3) },
    air_density: optNum(o.air_density, 0.5, 1.5), temperature_c: optNum(o.temperature_c, -60, 60),
    ambience: Array.isArray(o.ambience) ? ambience.filter((a) => (o.ambience as unknown[]).includes(a)) : undefined,
  });
}

const M = 4000; // farthest coordinate anything may have
function readOp(v: unknown): TerrainOp | null {
  const o = obj(v);
  const n = (k: string, d: number, a: number, b: number) => num(o[k], d, a, b);
  const opt = (k: string, a: number, b: number) => optNum(o[k], a, b);
  const seed = opt('seed', -1e9, 1e9), warp = opt('warp', 0, 500);
  const noise = { amp: n('amp', 5, -1500, 1500), freq: n('freq', 0.01, 0, 2), octaves: int(o.octaves, 4, 1, 10), seed, warp };
  switch (o.op) {
    case 'flat': return { op: 'flat', height: n('height', 0, -500, 2000) };
    case 'fbm': return compact({ op: 'fbm', ...noise, gain: opt('gain', 0, 1), lacunarity: opt('lacunarity', 1, 4) });
    case 'ridged': return compact({ op: 'ridged', ...noise, gain: opt('gain', 0, 1), sharpness: opt('sharpness', 0.1, 8) });
    case 'billow': return compact({ op: 'billow', ...noise });
    case 'terrace': return { op: 'terrace', steps: n('steps', 6, 1, 100), sharpness: n('sharpness', 0.5, 0, 1), strength: n('strength', 0.5, 0, 1) };
    case 'canyon': return compact({ op: 'canyon', path: points(o.path), width: n('width', 30, 1, 1000), depth: n('depth', 20, -500, 1000), wall: n('wall', 0.5, 0, 100), floor_width: opt('floor_width', 0, 1000), noise: opt('noise', 0, 100) });
    case 'mound': return compact({ op: 'mound', x: n('x', 0, -M, M), z: n('z', 0, -M, M), radius: n('radius', 10, 0.1, M), height: n('height', 2, -1000, 1500), shape: o.shape === undefined ? undefined : oneOf(o.shape, ['smooth', 'cone', 'plateau', 'crater'] as const, 'smooth'), noise: opt('noise', 0, 100) });
    case 'mask_radial': return { op: 'mask_radial', x: n('x', 0, -M, M), z: n('z', 0, -M, M), inner: n('inner', 10, 0, M), outer: n('outer', 20, 0, 2 * M), target: n('target', 0, -500, 2000) };
    case 'mask_rect': return compact({ op: 'mask_rect', x: n('x', 0, -M, M), z: n('z', 0, -M, M), hx: n('hx', 10, 0, M), hz: n('hz', 10, 0, M), rot: opt('rot', -360, 360), falloff: n('falloff', 5, 0, M), target: n('target', 0, -500, 2000) });
    case 'coast': return compact({ op: 'coast', angle: n('angle', 0, -360, 360), offset: n('offset', 0, -M, M), width: n('width', 50, 0.1, M), depth: n('depth', 10, 0, 500), cliff: n('cliff', 0, 0, 500), noise: opt('noise', 0, 500) });
    case 'path': return compact({ op: 'path', points: points(o.points), width: n('width', 3, 0.1, 500), falloff: n('falloff', 2, 0, 500), smooth: n('smooth', 0.5, 0, 100), lower: opt('lower', -100, 100) });
    case 'erode': return compact({ op: 'erode', iterations: int(o.iterations, 60, 0, 200), strength: n('strength', 0.5, 0, 2), seed });
    case 'thermal': return { op: 'thermal', iterations: int(o.iterations, 10, 0, 200), angle: n('angle', 35, 5, 85) };
    default: return null;
  }
}
const range4 = (v: unknown, min: number, max: number): [number, number, number, number] | undefined => (Array.isArray(v) && v.length === 4 ? [num(v[0], min, min, max), num(v[1], min, min, max), num(v[2], max, min, max), num(v[3], max, min, max)] : undefined);
function readTerrain(v: unknown): TerrainDef | undefined {
  if (!isObj(v)) return undefined;
  const base64 = (x: unknown): string | undefined => (typeof x === 'string' && x.length < 8e6 && /^[A-Za-z0-9+/=_-]*$/.test(x) ? x : undefined);
  const layers = list(v.layers, LIMITS.layers).map((l): TerrainLayer => {
    const o = obj(l);
    return whole<TerrainLayer>({
      texture: ident(o.texture) ?? 'leafy_grass', scale: optNum(o.scale, 0.1, 200), slope: range4(o.slope, -90, 180), height: range4(o.height, -2000, 5000),
      mask: o.mask === undefined ? undefined : oneOf(o.mask, ['flow', 'sediment', 'rock', 'paint0', 'paint1', 'paint2', 'paint3', 'noise', 'path'] as const, 'noise'),
      noise: optNum(o.noise, 0, 1), tint: color(o.tint), albedo: color(o.albedo), roughness: optNum(o.roughness, 0, 3),
      material: typeof o.material === 'string' && Object.hasOwn(MATERIAL_ID, o.material) ? (o.material as SurfaceMaterial) : undefined, grass: optNum(o.grass, 0, 1),
      cover: o.cover === undefined ? undefined : oneOf(o.cover, ['meadow', 'lawn', 'dry', 'forest', 'heath', 'dune', 'wheat', 'sunflowers', 'reeds', 'snow', 'none'] as const, 'meadow'),
    });
  });
  const g = isObj(v.grass) ? v.grass : undefined;
  return whole<TerrainDef>({
    size: num(v.size, 256, 16, 4096), resolution: oneOf(v.resolution, [129, 257, 513, 1025] as const, 257),
    ops: list(v.ops, LIMITS.ops).map(readOp).filter((x): x is TerrainOp => x !== null),
    layers: layers.length ? layers : [{ texture: 'leafy_grass', grass: 1 }],
    sculpt: base64(v.sculpt), paint: base64(v.paint),
    horizon: v.horizon === undefined ? undefined : oneOf(v.horizon, ['none', 'plains', 'hills', 'mountains', 'sea', 'city', 'forest'] as const, 'none'),
    old_town: v.old_town === true ? true : undefined,
    skyline: v.skyline === false ? false : undefined,
    whitewash: v.whitewash === true ? true : undefined, wooded_above: optNum(v.wooded_above, -500, 3000),
    dense_town: v.dense_town === true ? true : undefined,
    bare_town: v.bare_town === true ? true : undefined,
    country: (['lush', 'dry', 'arid', 'snow'] as const).find((c) => c === v.country),
    grass: g && compact({ density: num(g.density, 0.5, 0, 2), height: num(g.height, 0.15, 0.01, 2), color: color(g.color), dry: optNum(g.dry, 0, 1) }),
  });
}
function readWater(v: unknown): WaterDef | undefined {
  if (!isObj(v)) return undefined;
  const b = isObj(v.bounds) ? v.bounds : undefined;
  return whole<WaterDef>({
    y: num(v.y, 0, -500, 2000), color: color(v.color), clarity: optNum(v.clarity, 0, 50), wave: num(v.wave, 0.3, 0, 5), flow: Array.isArray(v.flow) ? pair(v.flow, [0, 0], -20, 20) : undefined,
    kind: v.kind === undefined ? undefined : oneOf(v.kind, ['lake', 'sea', 'river', 'pool'] as const, 'lake'),
    frozen: v.frozen === true ? true : undefined,
    bounds: b && { x: num(b.x, 0, -M, M), z: num(b.z, 0, -M, M), hx: num(b.hx, 10, 0.1, 2 * M), hz: num(b.hz, 10, 0.1, 2 * M) },
  });
}
function readParams(v: unknown): PrefabParams | undefined {
  if (!isObj(v)) return undefined;
  const out: PrefabParams = {};
  for (const [k, x] of Object.entries(v).slice(0, 64)) {
    if (!ident(k)) continue;
    if (typeof x === 'number' && Number.isFinite(x)) out[k] = Math.min(1e6, Math.max(-1e6, x));
    else if (typeof x === 'boolean') out[k] = x;
    else if (typeof x === 'string') out[k] = x.slice(0, 120);
  }
  return Object.keys(out).length ? out : undefined;
}
function readObject(v: unknown, i: number, used: Set<string>): ObjectDef | null {
  const o = obj(v);
  const prefab = ident(o.prefab);
  if (!prefab) return null;
  let id = ident(o.id) ?? `o${i}`;
  for (let n = i, base = id.slice(0, 66); used.has(id); n++) id = `${base}_${n}`;
  used.add(id);
  return whole<ObjectDef>({
    id, prefab, pos: vec3(o.pos, [0, 0, 0], -M, M),
    rot: Array.isArray(o.rot) ? vec3(o.rot, [0, 0, 0], -3600, 3600) : undefined,
    scale: typeof o.scale === 'number' ? num(o.scale, 1, 0.02, 50) : Array.isArray(o.scale) ? vec3(o.scale, [1, 1, 1], 0.02, 50) : undefined,
    params: readParams(o.params), snap: o.snap === true ? true : undefined, group: ident(o.group),
  });
}
function readScatter(v: unknown): ScatterDef | null {
  const o = obj(v);
  const items = list(o.items, 24).map((x) => { const i = obj(x); const prefab = ident(i.prefab); return prefab ? compact({ prefab, weight: optNum(i.weight, 0, 1000), params: readParams(i.params) }) : null; }).filter((x) => x !== null);
  if (!items.length) return null;
  const a = isObj(o.area) ? o.area : undefined;
  const area: ScatterDef['area'] = !a ? undefined
    : a.shape === 'circle' ? { shape: 'circle', x: num(a.x, 0, -M, M), z: num(a.z, 0, -M, M), r: num(a.r, 20, 0.1, M) }
    : a.shape === 'path' ? { shape: 'path', points: points(a.points), width: num(a.width, 10, 0.1, 1000) }
    : compact({ shape: 'rect' as const, x: num(a.x, 0, -M, M), z: num(a.z, 0, -M, M), hx: num(a.hx, 20, 0.1, M), hz: num(a.hz, 20, 0.1, M), rot: optNum(a.rot, -360, 360) });
  return whole<ScatterDef>({
    items, count: int(o.count, 100, 0, LIMITS.scatterCount), seed: int(o.seed, 1, -2e9, 2e9), area,
    exclude: Array.isArray(o.exclude) ? list(o.exclude, 256).map((e) => { const x = obj(e); return { x: num(x.x, 0, -M, M), z: num(x.z, 0, -M, M), r: num(x.r, 5, 0, M) }; }) : undefined,
    slope_max: optNum(o.slope_max, 0, 90), height: Array.isArray(o.height) ? pair(o.height, [-2000, 5000], -2000, 5000) : undefined, min_distance: optNum(o.min_distance, 0, 500),
    scale: Array.isArray(o.scale) ? pair(o.scale, [1, 1], 0.02, 20) : undefined, cluster: optNum(o.cluster, 0, 1), align: optNum(o.align, 0, 1), sink: optNum(o.sink, -20, 20),
    collide: typeof o.collide === 'boolean' ? o.collide : undefined,
  });
}
function readGate(v: unknown): GateDef {
  const o = obj(v);
  return whole<GateDef>({
    object: ident(o.object), pos: Array.isArray(o.pos) ? vec3(o.pos, [0, 0, 0], -M, M) : undefined, rot: Array.isArray(o.rot) ? vec3(o.rot, [0, 0, 0], -3600, 3600) : undefined,
    size: Array.isArray(o.size) ? pair(o.size, [1.52, 1.52], 0.1, 500) : undefined, opening: o.opening === undefined ? undefined : int(o.opening, 0, 0, 64), both: typeof o.both === 'boolean' ? o.both : undefined,
    kind: o.kind === undefined ? undefined : oneOf(o.kind, ['gate', 'flag', 'dive', 'checkpoint', 'finish'] as const, 'gate'),
  });
}
function readCourse(v: unknown, i: number): CourseDef {
  const o = obj(v);
  const m = obj(o.medals);
  return whole<CourseDef>({
    id: ident(o.id) ?? `course${i + 1}`, name: l10n(o.name, `Course ${i + 1}`), kind: oneOf(o.kind, ['race', 'sprint', 'freestyle_line', 'whoop'] as const, 'race'), laps: int(o.laps, 3, 1, 100),
    gates: list(o.gates, LIMITS.gates).map(readGate),
    medals: { bronze: num(m.bronze, 120, 0, 36000), silver: num(m.silver, 90, 0, 36000), gold: num(m.gold, 60, 0, 36000), author: num(m.author, 45, 0, 36000) },
    line: Array.isArray(o.line) ? list(o.line, LIMITS.line).map((p) => vec3(p, [0, 0, 0], -M, M)) : undefined, drone: ident(o.drone),
  });
}

/** Reads a map from any JSON value. Everything is copied, clamped and completed; returns null only if it cannot be a map at all. */
export function readMap(json: unknown): { map: MapDef; problems: MapProblem[] } | null {
  let src = json;
  if (typeof src === 'string') {
    if (src.length > LIMITS.file) return null;
    try { src = JSON.parse(src) as unknown; } catch { return null; }
  }
  if (!isObj(src)) return null;
  // Exports may wrap the map: { app: 'airmode', map: {...} }
  if (isObj(src.map) && !('objects' in src)) src = src.map;
  const o = src as Raw;
  if (!('objects' in o) && !('terrain' in o) && !('env' in o) && !('courses' in o)) return null;
  const problems: MapProblem[] = [];
  const warn = (en: string, tr: string) => problems.push({ level: 'warning', text: L(en, tr) });
  const version = num(o.version, 1, 0, 1e6);
  if (version > MAP_VERSION) warn('The map was made with a newer version, some things may be missing.', 'Harita daha yeni bir sürümle yapılmış, bazı şeyler eksik olabilir.');
  if (Array.isArray(o.objects) && o.objects.length > LIMITS.objects) warn(`Too many objects, only the first ${LIMITS.objects} are used.`, `Çok fazla nesne var, sadece ilk ${LIMITS.objects} tanesi kullanılıyor.`);

  const used = new Set<string>();
  const raw = list(o.objects, LIMITS.objects);
  const objects = raw.map((x, i) => readObject(x, i, used)).filter((x): x is ObjectDef => x !== null);
  if (objects.length < raw.length) warn(`${raw.length - objects.length} broken objects were skipped.`, `${raw.length - objects.length} bozuk nesne atlandı.`);
  const scatter = list(o.scatter, LIMITS.scatters).map(readScatter).filter((x): x is ScatterDef => x !== null);
  let left = LIMITS.scatterTotal;
  for (const s of scatter) { s.count = Math.min(s.count, left); left -= s.count; }
  const spawns = list(o.spawns, LIMITS.spawns).map((s) => { const x = obj(s); return compact({ pos: vec3(x.pos, [0, 0, 0], -M, M), yaw: num(x.yaw, 0, -3600, 3600), snap: x.snap === true ? true : undefined }); });
  const b = obj(o.bounds);
  const p = isObj(o.probe) ? o.probe : undefined;
  const th = isObj(o.thumb) ? o.thumb : undefined;
  const map = whole<MapDef>({
    version: 1, id: ident(o.id) ?? `map-${Date.now().toString(36)}`, name: l10n(o.name, 'Untitled'), author: text(o.author, 'Unknown', 40), blurb: l10n(o.blurb, '', 400),
    category: oneOf(o.category, ['training', 'race', 'freestyle', 'cinematic', 'indoor'] as const, 'freestyle'), scale: oneOf(o.scale, ['whoop', 'normal', 'large'] as const, 'normal'),
    difficulty: oneOf(o.difficulty, [1, 2, 3, 4, 5] as const, 2), tags: list(o.tags, 12).map((t) => text(t, '', 24)).filter(Boolean),
    env: readEnv(o.env), terrain: readTerrain(o.terrain), water: readWater(o.water), objects, scatter,
    spawns: spawns.length ? spawns : [{ pos: [0, 0, 0], yaw: 0, snap: true }],
    courses: list(o.courses, LIMITS.courses).map(readCourse),
    spots: Array.isArray(o.spots) ? list(o.spots, LIMITS.spots).map((s) => { const x = obj(s); return compact({ name: l10n(x.name, 'Spot'), pos: vec3(x.pos, [0, 2, 0], -M, M), yaw: num(x.yaw, 0, -3600, 3600), pitch: optNum(x.pitch, -90, 90) }); }) : undefined,
    bounds: { radius: num(b.radius, 150, 3, M), ceiling: num(b.ceiling, 120, 2, 3000) },
    probe: p && compact({ min: vec3(p.min, [-30, -1, -30], -M, M), max: vec3(p.max, [30, 15, 30], -M, M), cell: optNum(p.cell, 0.2, 50) }),
    drone: ident(o.drone), thumb: th && compact({ pos: vec3(th.pos, [0, 5, 20], -M, M), yaw: num(th.yaw, 0, -3600, 3600), pitch: num(th.pitch, -10, -90, 90), fov: optNum(th.fov, 20, 130) }),
  });
  const ids = new Set<string>();
  for (const c of map.courses) { while (ids.has(c.id)) c.id += '_2'; ids.add(c.id); }
  return { map, problems };
}

// ───────────────────────────── Checks

/** Answers that need the built world. Without it only the definition is checked. */
export interface WorldProbe {
  groundHeight(x: number, z: number): number;
  objectBounds?(id: string): THREE.Box3 | null;
  gates?: ResolvedGate[][];
  /** How many openings a built object has. */
  openings?(id: string): number;
  /** Free distance around a point, e.g. from the simulator. */
  clear?(p: THREE.Vector3, radius: number): boolean;
}

export function validateMap(def: MapDef, world?: WorldProbe): MapProblem[] {
  const out: MapProblem[] = [];
  const add = (level: MapProblem['level'], en: string, tr: string, ref: Partial<MapProblem> = {}) => out.push({ level, text: L(en, tr), ...ref });
  const ids = new Map<string, ObjectDef>();
  for (const o of def.objects) {
    if (ids.has(o.id)) add('error', `Two objects are called “${o.id}”.`, `İki nesnenin adı da “${o.id}”.`, { object: o.id });
    ids.set(o.id, o);
    if (!getPrefab(o.prefab)) add('error', `Unknown object type “${o.prefab}”.`, `Bilinmeyen nesne türü: “${o.prefab}”.`, { object: o.id });
    if (![...o.pos, ...(o.rot ?? [])].every(Number.isFinite)) add('error', `“${o.id}” has a broken position.`, `“${o.id}” nesnesinin konumu bozuk.`, { object: o.id });
    if (Math.hypot(o.pos[0], o.pos[2]) > def.bounds.radius * 1.6) add('warning', `“${o.id}” is far outside the flying area.`, `“${o.id}” uçuş alanının çok dışında.`, { object: o.id });
  }
  for (const s of def.scatter) for (const i of s.items) if (!getPrefab(i.prefab)) add('error', `Scatter uses the unknown type “${i.prefab}”.`, `Serpiştirmede bilinmeyen tür var: “${i.prefab}”.`);
  const count = def.objects.length + def.scatter.reduce((n, s) => n + s.count, 0);
  if (def.objects.length > LIMITS.objects) add('error', `A map can hold ${LIMITS.objects} pieces, this one has ${def.objects.length}. The rest is lost when it is shared.`, `Bir harita en çok ${LIMITS.objects} parça taşır, bunda ${def.objects.length} var. Paylaşınca fazlası kaybolur.`);
  if (count > 12000) add('warning', `${count} objects are a lot, slow computers will struggle.`, `${count} nesne çok fazla, yavaş bilgisayarlar zorlanır.`);

  if (!def.spawns.length) add('error', 'The map has no start point.', 'Haritada başlangıç noktası yok.');
  def.spawns.forEach((s, i) => {
    const n = i + 1;
    if (Math.hypot(s.pos[0], s.pos[2]) > def.bounds.radius) add('error', `Start point ${n} is outside the flying area.`, `${n}. başlangıç noktası uçuş alanının dışında.`, { spawn: i });
    if (!world) return;
    const y = s.snap ? world.groundHeight(s.pos[0], s.pos[2]) + s.pos[1] : s.pos[1];
    if (def.terrain && y < world.groundHeight(s.pos[0], s.pos[2]) - 0.05) add('error', `Start point ${n} is below the ground.`, `${n}. başlangıç noktası yerin altında.`, { spawn: i });
    const p = new THREE.Vector3(s.pos[0], y + 0.25, s.pos[2]);
    const r = def.scale === 'whoop' ? 0.06 : 0.2;
    if (world.clear ? !world.clear(p, r) : def.objects.some((o) => solidAt(o, world, p))) add('error', `Start point ${n} is inside an object.`, `${n}. başlangıç noktası bir nesnenin içinde.`, { spawn: i });
  });

  if (def.courses.length === 0 && def.category === 'race') add('warning', 'A race map needs at least one course.', 'Yarış haritasında en az bir parkur olmalı.');
  const courseIds = new Set<string>();
  def.courses.forEach((c, ci) => {
    const ref = { course: c.id };
    const name = c.name.en, isim = c.name.tr;
    if (courseIds.has(c.id)) add('error', `Two courses have the id “${c.id}”.`, `İki parkurun kimliği aynı: “${c.id}”.`, ref);
    courseIds.add(c.id);
    if (c.gates.length < 2) add('error', `“${name}” needs at least two gates.`, `“${isim}” parkurunda en az iki kapı olmalı.`, ref);
    const m = c.medals;
    if (!(m.author <= m.gold && m.gold <= m.silver && m.silver <= m.bronze)) add('warning', `“${name}”: medal times are in the wrong order.`, `“${isim}”: madalya süreleri yanlış sırada.`, ref);
    if (m.author <= 0) add('warning', `“${name}” has no author time yet.`, `“${isim}” için henüz yapımcı süresi yok.`, ref);
    const gates = world?.gates?.[ci];
    c.gates.forEach((g, i) => {
      const n = i + 1;
      const at = { ...ref, gate: i };
      if (g.object) {
        const o = ids.get(g.object);
        if (!o) { add('error', `“${name}”, gate ${n} points to the missing object “${g.object}”.`, `“${isim}”, ${n}. kapı olmayan bir nesneye bağlı: “${g.object}”.`, at); return; }
        const p = getPrefab(o.prefab);
        const hint = p && (p.tags?.includes('gate') || p.category === 'gate' || p.category === 'race' || p.category === 'training');
        if (p && !hint && !g.size && !world?.openings?.(o.id)) add('warning', `“${name}”, gate ${n}: “${o.id}” has no opening, its bounds are used.`, `“${isim}”, ${n}. kapı: “${o.id}” nesnesinin açıklığı yok, dış sınırları kullanılıyor.`, at);
      } else if (!g.pos) add('error', `“${name}”, gate ${n} has neither an object nor a position.`, `“${isim}”, ${n}. kapının nesnesi de konumu da yok.`, at);
      const same = c.gates.findIndex((x, j) => j < i && !!g.object && x.object === g.object && (x.opening ?? 0) === (g.opening ?? 0));
      if (same === i - 1 && same >= 0) add('error', `“${name}”: gates ${same + 1} and ${n} are the same opening.`, `“${isim}”: ${same + 1}. ve ${n}. kapı aynı açıklık.`, at);
      const r = gates?.[i];
      if (!r || !world) return;
      const e = r.matrix.elements;
      const [x, y, z] = [e[12]!, e[13]!, e[14]!];
      if (def.terrain && y < world.groundHeight(x, z) - r.size[1] * 0.25) add('error', `“${name}”, gate ${n} is below the ground.`, `“${isim}”, ${n}. kapı yerin altında.`, at);
      if (Math.hypot(x, z) > def.bounds.radius) add('error', `“${name}”, gate ${n} is outside the flying area.`, `“${isim}”, ${n}. kapı uçuş alanının dışında.`, at);
      if (y > def.bounds.ceiling) add('error', `“${name}”, gate ${n} is above the ceiling.`, `“${isim}”, ${n}. kapı yükseklik sınırının üstünde.`, at);
      const prev = gates[i - 1];
      if (prev && r.kind !== 'dive') {
        // Entering a gate from behind right after the previous one is nearly always a gate that was placed the wrong way round
        const q = prev.matrix.elements;
        const dx = x - q[12]!, dy = y - q[13]!, dz = z - q[14]!;
        const len = Math.hypot(dx, dy, dz);
        const along = -(dx * e[8]! + dy * e[9]! + dz * e[10]!) / (len || 1);
        if (!r.both && len > 6 && along < -0.75) add('warning', `“${name}”: gate ${n} seems to face the wrong way.`, `“${isim}”: ${n}. kapı ters duruyor gibi.`, at);
      }
    });
  });
  return out;
}

function solidAt(o: ObjectDef, world: WorldProbe, p: THREE.Vector3): boolean {
  const def = getPrefab(o.prefab);
  // Start blocks are made to stand on, open structures cannot be judged by their box
  if (!def || !['rock', 'tree', 'vehicle', 'prop'].includes(def.category)) return false;
  return world.objectBounds?.(o.id)?.containsPoint(p) ?? false;
}

/** Fills in the defaults of an object, for the property panel of the editor. */
export const fullParams = (o: ObjectDef): PrefabParams => { const d = getPrefab(o.prefab); return d ? resolveParams(d, o.params) : { ...o.params }; };
