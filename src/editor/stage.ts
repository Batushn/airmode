// The live world behind the designer: applies map changes step by step, answers rays, runs sculpting on the real terrain.
import * as THREE from 'three';
import { L } from '../core/i18n';
import type { L10n, MapDef, ObjectDef, PrefabOpening, ResolvedGate, Vec3 } from '../core/types';
import type { Engine } from '../render/engine';
import type { ISim } from '../sim/api';
import { buildWorld, type LiveWorld } from '../world/build';
import { decodePaint, decodeSculpt, rectAround, type HeightGrid, type Rect } from './brush';
import { diffMaps, nothingChanged, type MapDiff } from './diff';

export interface Hit { point: THREE.Vector3; normal: THREE.Vector3; object: string | null; distance: number }
export interface Busy { label: L10n; p?: number }
export const GHOST = '~ghost';
const UP = new THREE.Vector3(0, 1, 0);

/** First point where a ray goes below a height function. Steps shrink near the ground, then a bisection finds the exact spot. */
export function rayTerrain(ray: THREE.Ray, height: (x: number, z: number) => number, half: number, cell: number, max: number): number | null {
  const o = ray.origin, d = ray.direction;
  // Enter the square of the terrain first
  let t0 = 0, t1 = max;
  for (const [p, v] of [[o.x, d.x], [o.z, d.z]] as const) {
    if (Math.abs(v) < 1e-9) { if (Math.abs(p) > half) return null; continue; }
    const a = (-half - p) / v, b = (half - p) / v;
    t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
  }
  if (t0 >= t1) return null;
  const above = (t: number): number => o.y + d.y * t - height(o.x + d.x * t, o.z + d.z * t);
  let t = t0, h = above(t);
  if (h < 0) return null;
  for (let i = 0; i < 700 && t < t1; i++) {
    const next = Math.min(t1, t + Math.max(cell * 0.5, h * 0.45));
    const hn = above(next);
    if (hn < 0) {
      let a = t, b = next;
      for (let k = 0; k < 24; k++) { const m = (a + b) / 2; if (above(m) < 0) b = m; else a = m; }
      return (a + b) / 2;
    }
    t = next; h = hn;
  }
  return null;
}

const LABEL = {
  terrain: L('Shaping the terrain', 'Arazi şekilleniyor'),
  scatter: L('Placing plants and clutter', 'Bitkiler ve ayrıntılar yerleşiyor'),
  bake: L('Baking bounce light', 'Yansıyan ışık hesaplanıyor'),
};

/** What the bounce light was calculated from, besides the geometry. */
const LIT_BY = ['sky', 'sky_rotation', 'sun_intensity', 'ambient_intensity', 'floodlight'] as const;
const lightOf = (env: MapDef['env']): string => JSON.stringify(LIT_BY.map((k) => env[k] ?? null));
/** Up to this many pieces the bounce light follows a new sky by itself, above it waits for the button. */
const RELIGHT = 600;
/** Work that waits until the user pauses. */
const IDLE = { terrain: false, scatter: false, water: false, layers: false, grass: false };

export class Stage {
  /** Map as it is shown right now. */
  private applied: MapDef;
  private hidden: ReadonlySet<string> = new Set();
  private ghost: ObjectDef | null = null;
  private wantGhost: ObjectDef | null | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private slow = { ...IDLE };
  private queue: Promise<void> = Promise.resolve();
  private envWork: Promise<void> | null = null;
  private envNext: MapDef['env'] | null = null;
  private baking: Promise<void> | null = null;
  private relit: ReturnType<typeof setTimeout> | undefined;
  private lent = false;
  /** The bounce light was taken out because it belonged to another sky, and the new one is not there yet. */
  private unlit = false;
  /** True once geometry or sky changed after the last bake. */
  lightStale = false;
  onBusy: (b: Busy | null) => void = () => undefined;
  /** After gates or spawns were resolved again. */
  onCourses: () => void = () => undefined;
  private dead = false;

  private constructor(readonly world: LiveWorld, readonly engine: Engine, map: MapDef) { this.applied = map; }

  static async create(map: MapDef, engine: Engine, sim: ISim | null, onProgress?: (p: number, l: L10n) => void): Promise<Stage> {
    return new Stage(await buildWorld(working(map), engine, sim, onProgress, false), engine, map);
  }

  get map(): MapDef { return this.applied; }
  readonly ground = (x: number, z: number): number => this.world.groundHeight(x, z);
  get gates(): readonly ResolvedGate[][] { return this.world.gates; }
  get size(): number { return this.world.terrain?.size ?? this.applied.bounds.radius * 2; }

  // ── applying edits

  apply(map: MapDef, hidden: ReadonlySet<string>): void {
    if (this.dead) return;
    const d = diffMaps(this.applied, map);
    const hideChanged = hidden !== this.hidden;
    if (nothingChanged(d) && !hideChanged) { this.applied = map; return; }
    const was = this.hidden, before = this.applied;
    this.hidden = hidden;
    this.applied = map;
    this.applyObjects(map, d, was);
    const def = this.world.def;
    def.bounds = map.bounds; def.probe = map.probe;
    if (d.courses || d.spawns) { def.courses = map.courses; def.spawns = map.spawns; this.world.refreshCourses(); }
    if (d.courses || d.spawns || d.added.length || d.updated.length || d.removed.length || hideChanged) this.onCourses();
    if (d.env) this.setEnv(map.env);
    if (d.scatter) { def.scatter = map.scatter; this.slow.scatter = true; }
    if (d.water) { def.water = map.water; this.slow.water = true; }
    if (d.terrain) this.applyTerrain(map, d.terrain);
    // Trees keep clear of gates and buildings, so they are placed again once the hand rests
    if (map.scatter.length && (d.added.length || d.updated.length || d.removed.length || d.courses || d.spawns)) this.slow.scatter = true;
    if (d.env && lightOf(before.env) !== lightOf(map.env)) this.relight();
    if (d.added.length || d.updated.length || d.removed.length || d.terrain) { this.lightStale = true; this.engine.invalidateShadows(); }
    if (Object.values(this.slow).some(Boolean)) this.later();
  }
  /** Sculpting, paint and layers change the running terrain; everything else generates it again. */
  private applyTerrain(map: MapDef, d: NonNullable<MapDiff['terrain']>): void {
    this.world.def.terrain = map.terrain && { ...map.terrain };
    const t = this.world.terrain, def = map.terrain;
    if (d.full || !t || !def) { this.slow.terrain = true; return; }
    if (d.sculpt) {
      const delta = decodeSculpt(def.sculpt, t.n);
      for (let i = 0; i < delta.length; i++) t.heights[i] = t.generated[i] + delta[i];
      t.refreshHeights();
      this.world.resnap();
      this.onCourses();
      this.slow.scatter ||= map.scatter.length > 0;
      this.slow.grass = true;
    }
    if (d.paint) { t.paintData.set(decodePaint(def.paint)); t.refreshPaint(); this.slow.grass = true; }
    if (d.layers) this.slow.layers = this.slow.grass = true;
    if (d.grass) this.slow.grass = true;
  }
  private applyObjects(map: MapDef, d: MapDiff, was: ReadonlySet<string>): void {
    const show: ObjectDef[] = [], hide: string[] = [];
    for (const o of d.added) if (!this.hidden.has(o.id)) show.push(o);
    for (const o of d.updated) if (!this.hidden.has(o.id)) show.push(o);
    hide.push(...d.removed);
    if (was !== this.hidden) {
      const touched = new Set(show.map((o) => o.id));
      for (const o of map.objects) {
        if (this.hidden.has(o.id) && !was.has(o.id)) hide.push(o.id);
        else if (!this.hidden.has(o.id) && was.has(o.id) && !touched.has(o.id)) show.push(o);
      }
    }
    if (!show.length && !hide.length) return;
    this.world.batch(() => {
      for (const id of hide) this.world.removeObject(id);
      if (show.length) void Promise.all(show.map((o) => this.world.updateObject(o))).then(() => this.onCourses());
    });
  }
  private setEnv(env: MapDef['env']): void {
    this.world.def.env = env;
    this.envNext = env;
    this.envWork ??= (async () => {
      while (this.envNext && !this.dead) { const e = this.envNext; this.envNext = null; await this.world.setEnvironment(e).catch((x: unknown) => console.error('environment', x)); }
      this.envWork = null;
    })();
  }
  /** Bounce light belongs to its sky: that of noon would glow in the night. The plain light of the new sky takes over at once, its bounce light follows. */
  private relight(): void {
    this.lightStale = this.unlit = true;
    this.engine.setProbes(null);
    clearTimeout(this.relit);
    if (!this.lent && this.engine.settings.probes && this.applied.objects.length <= RELIGHT) this.relit = setTimeout(() => { void this.bake(); }, 900);
  }
  /** Expensive parts wait until the user pauses. */
  private later(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.settle(), 280);
  }
  /** Runs what is pending, in order. Resolves when the world matches the map. */
  settle(): Promise<void> {
    clearTimeout(this.timer);
    const todo = this.slow;
    this.slow = { ...IDLE };
    if (!Object.values(todo).some(Boolean)) return this.queue;
    return (this.queue = this.queue.then(async () => {
      if (this.dead) return;
      try {
        if (todo.terrain) { this.onBusy({ label: LABEL.terrain }); await this.world.rebuildTerrain(); this.onCourses(); }
        else {
          const layers = this.applied.terrain?.layers;
          if (todo.layers && layers) await this.world.terrain?.setLayers(structuredClone(layers));
          if (todo.grass) await this.world.rebuildGrass();
        }
        if (todo.water || todo.terrain) await this.world.rebuildWater();
        if (todo.scatter || todo.terrain) { if (this.applied.scatter.length > 0) this.onBusy({ label: LABEL.scatter }); await this.world.refreshScatter(); }
      } catch (e) { console.error('updating the world failed', e); }
      this.engine.invalidateShadows();
      this.onBusy(null);
    }));
  }
  bake(): Promise<void> {
    clearTimeout(this.relit);
    return (this.baking ??= this.bakeNow().catch((e: unknown) => console.error('bounce light', e)).finally(() => { this.baking = null; }));
  }
  private async bakeNow(): Promise<void> {
    await this.settle();
    await this.envWork;
    if (this.dead) return;
    this.setGhost(null); this.flushGhost();
    const map = this.applied;
    this.onBusy({ label: LABEL.bake, p: 0 });
    // Another sky while it runs: the light of the old one is worth nothing any more
    let late = false;
    const old = (): boolean => (late ||= lightOf(map.env) !== lightOf(this.applied.env));
    try { await this.world.rebake((p) => { if (!this.dead) this.onBusy({ label: LABEL.bake, p }); }, old); } finally { this.onBusy(null); }
    if (this.dead) return;
    // The map may have moved on in the meantime
    if (old()) { this.relight(); return; }
    this.unlit = false;
    this.lightStale = map.objects !== this.applied.objects || map.terrain !== this.applied.terrain;
    this.onBusy(null);
  }

  // ── ghost: the piece on the cursor is a real object, so it looks exactly like it will after the click

  setGhost(o: Omit<ObjectDef, 'id'> | null): void { this.wantGhost = o && { ...o, id: GHOST }; }
  private flushGhost(): void {
    const g = this.wantGhost;
    if (g === undefined) return;
    this.wantGhost = undefined;
    this.engine.invalidateShadows();
    if (!g) { if (this.ghost) this.world.removeObject(GHOST); this.ghost = null; return; }
    this.ghost = g;
    void this.world.updateObject(g).then(() => { if (!this.ghost) this.world.removeObject(GHOST); });
  }

  // ── questions

  hit(ray: THREE.Ray, ignore?: ReadonlySet<string>, terrainOnly = false): Hit | null {
    const t = this.world.terrain;
    let ground: number | null;
    if (t) ground = rayTerrain(ray, this.ground, t.size / 2, t.size / (t.n - 1), 6000);
    else ground = ray.direction.y < -1e-4 && ray.origin.y > 0 ? -ray.origin.y / ray.direction.y : null;
    const skip = (id: string): boolean => id === GHOST || (ignore?.has(id) ?? false);
    const o = terrainOnly ? null : this.world.raycast(ray, ground ?? 6000, skip);
    if (o) {
      const point = ray.at(o.distance, new THREE.Vector3());
      return { point, normal: this.normalAt(ray, o.id, o.distance, point), object: o.id, distance: o.distance };
    }
    if (ground === null) return null;
    const point = ray.at(ground, new THREE.Vector3());
    return { point, normal: t ? t.normal(point.x, point.z, new THREE.Vector3()) : UP.clone(), object: null, distance: ground };
  }
  /** Two more rays next to the first one give the plane of the surface. */
  private normalAt(ray: THREE.Ray, id: string, dist: number, p: THREE.Vector3): THREE.Vector3 {
    const a = new THREE.Vector3(0, 1, 0).cross(ray.direction);
    if (a.lengthSq() < 1e-6) a.set(1, 0, 0);
    a.normalize();
    const b = a.clone().cross(ray.direction);
    const r = new THREE.Ray(ray.origin.clone(), new THREE.Vector3());
    const skip = (x: string): boolean => x !== id;
    const side = (v: THREE.Vector3): THREE.Vector3 | null => {
      r.direction.copy(ray.direction).addScaledVector(v, 0.0015).normalize();
      const h = this.world.raycast(r, dist * 1.2 + 0.1, skip);
      return h && r.at(h.distance, new THREE.Vector3()).sub(p);
    };
    const u = side(a), v = side(b);
    if (!u || !v) return UP.clone();
    const n = u.cross(v);
    if (n.lengthSq() < 1e-16) return UP.clone();
    n.normalize();
    return n.dot(ray.direction) > 0 ? n.negate() : n;
  }
  bounds(id: string): THREE.Box3 | null { return this.world.objectBounds(id); }
  /** Local bounds and openings of a placed object. */
  info(id: string): { bounds: THREE.Box3; openings: readonly PrefabOpening[]; lights: number } | null { return this.world.objectInfo(id); }
  matrix(id: string): THREE.Matrix4 | null { return this.world.objectMatrix(id); }
  /** Highest solid thing below a point, for "drop to ground". */
  floorBelow(x: number, y: number, z: number, ignore: ReadonlySet<string>): number {
    const g = this.ground(x, z);
    const hit = this.world.raycast(new THREE.Ray(new THREE.Vector3(x, y, z), new THREE.Vector3(0, -1, 0)), Math.max(0.01, y - g + 0.01), (id) => id === GHOST || ignore.has(id));
    return hit ? Math.max(g, y - hit.distance) : g;
  }

  // ── terrain editing on the live arrays

  get grid(): HeightGrid | null { return this.world.terrain; }
  /** Refreshes mesh, normals and layer weights of the touched samples. */
  heightsChanged(r: Rect): void { this.world.terrain?.refreshHeights(r); this.engine.invalidateShadows(); }
  get paint(): Uint8Array | null { return this.world.terrain?.paintData ?? null; }
  paintChanged(r: Rect): void { this.world.terrain?.refreshPaint(r); }
  /** Sculpted part of the live heights: what is there minus what the generator made. */
  sculptDelta(): Float32Array | null {
    const t = this.world.terrain;
    if (!t) return null;
    const out = new Float32Array(t.heights.length);
    for (let i = 0; i < out.length; i++) out[i] = t.heights[i] - t.generated[i];
    return out;
  }
  /** A stroke ended: the map gets the new data, the world shows it already. */
  adopt(map: MapDef): void {
    this.applied = map;
    this.world.def.terrain = map.terrain && { ...map.terrain };
    this.lightStale = true;
    this.slow.grass = true;
    this.later();
  }
  resnapNear(x: number, z: number, r: number): boolean {
    const g = this.grid;
    if (!g || !rectAround(g, x, z, r)) return false;
    this.world.resnap();
    this.onCourses();
    return true;
  }
  replant(): void { if (this.applied.scatter.length) { this.slow.scatter = true; this.later(); } }

  update(dt: number, t: number, camera: THREE.Camera): void { this.flushGhost(); this.world.update(dt, t, camera); }

  // ── test flights borrow the world

  /** Prepares the running world for a flight. `spawn` replaces the start block. */
  async lend(spawn?: MapDef['spawns'][number]): Promise<LiveWorld> {
    this.lent = true;
    clearTimeout(this.relit);
    this.setGhost(null); this.flushGhost();
    await this.settle();
    await new Promise((r) => { setTimeout(r, 0); }); // objects that were hidden arrive a moment later
    if (spawn) { this.world.def.spawns = [spawn]; this.world.refreshCourses(); }
    this.world.syncPhysics();
    return this.world;
  }
  /** Puts the world back after the flight. */
  restore(): void {
    this.lent = false;
    this.world.def.spawns = this.applied.spawns;
    this.world.refreshCourses();
    this.engine.setFeed({ style: 'clean', signal: 1, vignette: 0, grain: 0, sharpen: 0 });
    if (this.unlit) this.relight(); // the sky was changed right before the take-off
    this.engine.cut();
    this.engine.invalidateShadows();
  }
  dispose(): void { this.dead = true; clearTimeout(this.timer); clearTimeout(this.relit); this.world.dispose(); }
}

/** The world edits its own copy of the lists, the document stays immutable. */
export const working = (map: MapDef): MapDef => ({ ...map, objects: [...map.objects], terrain: map.terrain && { ...map.terrain } });
export const centerOf = (b: THREE.Box3): Vec3 => [(b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2];
