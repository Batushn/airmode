// MapDef -> living scene: terrain, water, objects, scatter, gates, lights, collision and baked light. Objects can be edited while it runs.
import * as THREE from 'three';
import { L } from '../core/i18n';
import type { BuiltWorld, L10n, MapDef, ObjectDef, PrefabLight, PrefabOpening, PrefabParams, PrefabResult, ResolvedGate, Vec3, WaterDef } from '../core/types';
import type { Engine } from '../render/engine';
import type { CollisionGeometry, ISim } from '../sim/api';
import { MATERIAL_ID } from '../sim/gen';
import { simTools } from '../sim/tools';
import { CollisionBuilder, floorsOf, localColliders, type Floor, type LocalCollider } from './collision';
import { composeMatrix, resolveCourse, type GateSource } from './gates';
import { InstanceSystem, type Proto } from './instancing';
import { bakeProbes, packLight } from './probes';
import { createPrefabContext } from './prefabs/context';
import { getPrefab, loadPrefabModules, protoKey, resolveParams } from './prefabs/registry';
import { keepOutOf, scatter, type Ground, type ScatterItemInfo } from './scatter';
import type { Terrain } from './terrain/terrain';
import { validateMap, type MapProblem } from './validate';
import type { Grass, GrassGap } from './vegetation/index';
import type { Water } from './water/water';
import type { Weather } from './weather/weather';

/** Prefab + params that are in use, shared by all their objects. */
interface Kind { key: string; category: string; result: PrefabResult; proto: Proto; colliders: LocalCollider[]; floors: Floor[] }
interface Entry { def: ObjectDef; kind: Kind; handle: number; dynamic: number }
interface Mover { id: number; node: number; pos: THREE.Vector3; quat: THREE.Quaternion; fresh: boolean }

export interface WorldLight { pos: THREE.Vector3; dir: THREE.Vector3; def: PrefabLight; color: THREE.Color }

/** The built map plus incremental editing, used by the map designer. */
export interface LiveWorld extends BuiltWorld {
  readonly terrain: Terrain | null;
  readonly water: Water | null;
  /** Rain, snow, dust, leaves. `weather.lens` is the amount of drops on the lens. */
  readonly weather: Weather | null;
  readonly instances: InstanceSystem;
  readonly lights: readonly WorldLight[];
  /** Resolves when the object is visible: its models may have to be loaded first. */
  addObject(def: ObjectDef): Promise<void>;
  updateObject(def: ObjectDef): Promise<void>;
  removeObject(id: string): void;
  pick(ray: THREE.Ray, maxDistance?: number): string | null;
  /** Like pick, with the distance. Objects for which `skip` returns true are transparent. */
  raycast(ray: THREE.Ray, maxDistance?: number, skip?: (id: string) => boolean): { id: string; distance: number } | null;
  /** Bounds and openings in the local frame of the object. */
  objectInfo(id: string): { bounds: THREE.Box3; openings: readonly PrefabOpening[]; lights: number } | null;
  /** Many edits at once: geometry and courses are refreshed one time at the end. */
  batch(edits: () => void): void;
  /** After def.terrain (or def.water) was replaced. */
  rebuildTerrain(): Promise<void>;
  rebuildWater(): Promise<void>;
  /** Changes sky, sun, haze and weather of the running world. */
  setEnvironment(env: MapDef['env']): Promise<void>;
  /** After grass settings, layers, paint or heights changed. */
  rebuildGrass(): Promise<void>;
  /** World-space bounds, or null for unknown ids. */
  objectBounds(id: string): THREE.Box3 | null;
  objectMatrix(id: string): THREE.Matrix4 | null;
  /** Puts snapped objects back on the ground after sculpting. */
  resnap(): void;
  /** Resolves gates and spawns again after courses or objects changed. */
  refreshCourses(): void;
  /** Places scatter again (seeded, so untouched definitions look the same). */
  refreshScatter(): Promise<void>;
  collision(): CollisionGeometry;
  /** Sends the current geometry to the simulator. */
  syncPhysics(): void;
  /** Bakes bounce light for the current geometry. */
  /** `stop` ends the calculation early, what was lit before stays then. A disposed world stops by itself. */
  rebake(onProgress?: (p: number) => void, stop?: () => boolean): Promise<void>;
  problems(): MapProblem[];
}

type Progress = (p: number, label: L10n) => void;
const LABEL = {
  start: L('Opening the map', 'Harita açılıyor'),
  sky: L('Sky and light', 'Gökyüzü ve ışık'),
  terrain: L('Shaping the terrain', 'Arazi şekilleniyor'),
  assets: L('Loading models and textures', 'Modeller ve kaplamalar yükleniyor'),
  objects: L('Placing objects', 'Nesneler yerleştiriliyor'),
  nature: L('Growing plants', 'Bitkiler büyüyor'),
  shaders: L('Preparing shaders', 'Gölgelendiriciler hazırlanıyor'),
  physics: L('Preparing collisions', 'Çarpışmalar hazırlanıyor'),
  probes: L('Baking bounce light', 'Yansıyan ışık hesaplanıyor'),
  ready: L('Ready to fly', 'Uçuşa hazır'),
};

/** `light` false: nobody waits for the bounce light, the caller asks for it with `rebake()` when it suits. */
export async function buildWorld(def: MapDef, engine: Engine, sim: ISim | null, onProgress?: Progress, light = true): Promise<LiveWorld> {
  const report: Progress = (p, l) => onProgress?.(p, l);
  report(0, LABEL.start);
  const world = new World(def, engine, sim);
  try { await world.build(report, light); } catch (e) { world.dispose(); throw e; }
  report(1, LABEL.ready);
  return world;
}

/** Lets the loading screen draw. Hidden tabs get no frames and slow timers, so nothing waits there. */
const breathe = (): Promise<void> => (globalThis.document?.hidden ? Promise.resolve() : new Promise((r) => { setTimeout(r, 0); }));
/** Longest time in ms that placing objects blocks the page. One heavy prefab can still take longer. */
const SLICE = 32;
const IDLE_KINDS = 8;
const NATURE = new Set(['nature', 'rock', 'tree']);
const inWater = ({ bounds: b }: WaterDef, x: number, z: number): boolean => !b || (Math.abs(x - b.x) <= b.hx && Math.abs(z - b.z) <= b.hz);

class World implements LiveWorld {
  readonly root = new THREE.Group();
  readonly instances: InstanceSystem;
  readonly lights: WorldLight[] = [];
  gates: ResolvedGate[][] = [];
  spawns: BuiltWorld['spawns'] = [];
  terrain: Terrain | null = null;
  water: Water | null = null;
  weather: Weather | null = null;
  private grass: Grass | null = null;
  private readonly context;
  private readonly kinds = new Map<string, Kind>();
  private readonly entries = new Map<string, Entry>();
  private readonly byHandle = new Map<number, string>();
  /** Scatter instances: handle -> kind, with their definition's collide flag. */
  private readonly scattered = new Map<number, { kind: Kind; collide: boolean }>();
  private readonly movers = new Map<number, Mover[]>();
  /** Place of an object in def.objects: moving thousands of pieces must not search the list for each of them. */
  private readonly slots: Map<string, number>;
  private nextDynamic = 1;
  private readonly inverse = new THREE.Matrix4();
  private disposed = false;

  constructor(readonly def: MapDef, private readonly engine: Engine, private readonly sim: ISim | null) {
    this.root.name = `map ${def.id}`;
    this.slots = new Map(def.objects.map((o, i) => [o.id, i]));
    this.context = createPrefabContext(engine);
    this.instances = new InstanceSystem(Math.min(96, Math.max(8, def.bounds.radius / 6)));
    this.root.add(this.instances.root);
  }

  async build(report: Progress, light: boolean): Promise<void> {
    const { def, engine } = this;
    report(0.02, LABEL.sky);
    const sky = engine.setEnvironment(def.env);
    await loadPrefabModules();
    const items = [
      ...def.objects.map((o) => ({ prefab: o.prefab, params: o.params })),
      ...def.scatter.flatMap((s) => s.items),
    ];
    // Shapes are built while the terrain is computed and textures arrive, both of which happen in other threads.
    let loaded = 0, shaped = 0;
    const tell = (): void => report(0.05 + loaded * 0.4 + shaped * 0.15, loaded < 1 ? LABEL.assets : LABEL.objects);
    const ground = Promise.all([sky, this.makeTerrain(report)]);
    // Awaited below, a failure in the meantime is not a second one.
    ground.catch(() => undefined);
    let assets: Promise<void> = Promise.resolve();
    await new Promise<void>((models, failed) => { assets = this.preload(items, (d, n) => { loaded = d / Math.max(1, n); tell(); }, models); assets.catch(failed); });
    loaded ||= items.length ? 0 : 1;
    if (this.disposed) return;
    if (!(await this.prepare(items, (p) => { shaped = p; tell(); }))) return;
    await ground;
    if (this.disposed) return;
    for (const o of def.objects) this.insert(o);
    this.refreshCourses();

    report(0.6, LABEL.nature);
    await breathe();
    this.placeScatter();
    await this.rebuildGrass();
    await Promise.all([this.rebuildWater(), this.makeWeather()]);
    if (this.disposed) return;
    this.instances.flush();
    // The first picture should be complete: textures, and the woods in the distance.
    await Promise.all([assets, this.terrain?.ready]);
    if (this.disposed) return;
    engine.scene.add(this.root);
    engine.invalidateShadows();

    report(0.68, LABEL.shaders);
    await engine.precompile(this.root);
    if (this.disposed) return;

    report(0.72, LABEL.physics);
    await breathe();
    this.syncPhysics();

    if (light && engine.settings.probes) {
      report(0.76, LABEL.probes);
      await this.rebake((p) => report(0.76 + p * 0.23, LABEL.probes));
    } else engine.setProbes(null);
  }

  private async makeTerrain(report: Progress): Promise<void> {
    const { def, engine } = this;
    if (!def.terrain) { engine.setGround(BARE); return; }
    report(0.05, LABEL.terrain);
    const { Terrain: T } = await import('./terrain/terrain');
    this.terrain = await T.create(def.terrain, engine, def.env, simTools());
    this.root.add(this.terrain.root);
    engine.setGround(this.terrain.albedo);
  }
  private async makeWeather(): Promise<void> {
    const { Weather: W } = await import('./weather/weather');
    if (this.disposed) return;
    this.weather?.root.removeFromParent();
    this.weather?.dispose();
    this.weather = new W(this.engine, this.def.env, this.terrain ?? undefined);
    this.root.add(this.weather.root);
  }
  async setEnvironment(env: MapDef['env']): Promise<void> {
    this.def.env = env;
    await this.engine.setEnvironment(env);
    if (this.disposed || this.def.env !== env) return;
    if (this.terrain) this.engine.setGround(this.terrain.albedo);
    this.weather?.setEnvironment(env);
  }

  async rebuildGrass(): Promise<void> {
    const { def, engine } = this;
    this.grass?.root.removeFromParent();
    this.grass?.dispose();
    this.grass = null;
    if (!this.terrain || !def.terrain?.grass || def.terrain.grass.density <= 0) return;
    const { Grass: G } = await import('./vegetation/index');
    if (this.disposed) return;
    this.grass = new G(this.terrain, def.terrain.grass, engine);
    this.root.add(this.grass.root);
    this.placeGaps();
  }
  async rebuildWater(): Promise<void> {
    const { def, engine } = this;
    this.water?.root.removeFromParent();
    this.water?.dispose();
    this.water = null;
    if (!def.water) return;
    const { Water: W } = await import('./water/water');
    if (this.disposed || !def.water) return;
    this.water = new W(def.water, engine, this.terrain ?? undefined);
    this.root.add(this.water.root);
  }
  async rebuildTerrain(): Promise<void> {
    const { def, engine } = this;
    const { Terrain: T } = await import('./terrain/terrain');
    // The old ground stays visible until the new one is ready
    const next = def.terrain ? await T.create(def.terrain, engine, def.env, simTools()) : null;
    if (this.disposed) { next?.dispose(); return; }
    this.terrain?.root.removeFromParent();
    this.terrain?.dispose();
    this.terrain = next;
    if (next) this.root.add(next.root);
    engine.setGround(next?.albedo ?? BARE);
    // They read heights and colours of the ground
    await Promise.all([this.rebuildGrass(), this.rebuildWater(), this.makeWeather()]);
    if (!this.disposed) this.resnap();
  }

  // ── kinds

  private async preload(items: { prefab: string; params?: PrefabParams }[], onProgress?: (d: number, n: number) => void, onModels?: () => void): Promise<void> {
    const seen = new Map<string, { def: NonNullable<ReturnType<typeof getPrefab>>; params: PrefabParams }>();
    for (const i of items) {
      const d = getPrefab(i.prefab);
      if (!d) continue;
      const params = resolveParams(d, i.params);
      seen.set(protoKey(d.id, params), { def: d, params });
    }
    await this.context.preload([...seen.values()], onProgress, onModels);
  }
  /** Builds shapes in slices, so that the loading screen stays alive. False when the map was closed meanwhile. */
  private async prepare(items: { prefab: string; params?: PrefabParams }[], onProgress: (p: number) => void): Promise<boolean> {
    let since = performance.now();
    for (let i = 0; i < items.length && !this.disposed; i++) {
      if (getPrefab(items[i]!.prefab)) this.kind(items[i]!.prefab, items[i]!.params);
      if (performance.now() - since < SLICE) continue;
      onProgress((i + 1) / items.length);
      await breathe();
      since = performance.now();
    }
    return !this.disposed;
  }
  private kind(prefab: string, raw?: PrefabParams): Kind | null {
    const d = getPrefab(prefab);
    if (!d) { console.warn(`unknown prefab ${prefab}`); return null; }
    const params = resolveParams(d, raw);
    const key = protoKey(prefab, params);
    let k = this.kinds.get(key);
    if (!k) {
      let result: PrefabResult;
      try { result = d.build(this.context, params); } catch (e) { console.error(`prefab ${key} failed to build`, e); return null; }
      k = { key, category: d.category, result, proto: this.instances.addProto(result), colliders: localColliders(result.colliders), floors: floorsOf(result.colliders) };
      this.kinds.set(key, k);
    }
    return k;
  }

  // ── objects

  private matrixFor(o: ObjectDef): THREE.Matrix4 {
    const y = o.snap && this.terrain ? this.terrain.height(o.pos[0], o.pos[2]) + o.pos[1] : o.pos[1];
    return composeMatrix([o.pos[0], y, o.pos[2]], o.rot, o.scale);
  }
  private insert(o: ObjectDef): void {
    const kind = this.kind(o.prefab, o.params);
    if (!kind) return;
    const handle = this.instances.add(kind.proto, this.matrixFor(o));
    this.entries.set(o.id, { def: o, kind, handle, dynamic: 0 });
    this.byHandle.set(handle, o.id);
    this.addMovers(handle, kind);
  }
  private addMovers(handle: number, kind: Kind): void {
    const nodes = [...new Set(kind.colliders.filter((c) => c.node >= 0).map((c) => c.node))];
    if (nodes.length) this.movers.set(handle, nodes.map((node) => ({ id: this.nextDynamic++, node, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fresh: true })));
  }

  addObject(o: ObjectDef): Promise<void> { return this.updateObject(o); }
  async updateObject(o: ObjectDef): Promise<void> {
    const old = this.entries.get(o.id);
    const i = this.slots.get(o.id);
    if (i !== undefined) this.def.objects[i] = o; else { this.slots.set(o.id, this.def.objects.length); this.def.objects.push(o); }
    const d = getPrefab(o.prefab);
    if (old && d && protoKey(o.prefab, resolveParams(d, o.params)) === old.kind.key) {
      old.def = o;
      this.instances.move(old.handle, this.matrixFor(o));
      for (const m of this.movers.get(old.handle) ?? []) m.fresh = true;
      this.edited();
      return;
    }
    await this.preload([o]);
    await this.soon(() => {
      // The object may have been changed again or deleted while its assets were loading
      if (this.def.objects[this.slots.get(o.id) ?? -1] !== o) return;
      this.drop(o.id);
      this.insert(o);
    });
  }
  private jobs: (() => void)[] = [];
  private jobRun: Promise<void> | null = null;
  /** Changes that arrive together (a pasted group, undo) share one geometry upload, and an object never disappears for a frame while its shape changes. */
  private soon(job: () => void): Promise<void> {
    this.jobs.push(job);
    return (this.jobRun ??= breathe().then(() => {
      const jobs = this.jobs;
      this.jobs = [];
      this.jobRun = null;
      if (this.disposed) return;
      this.batch(() => { for (const j of jobs) j(); this.edited(); });
    }));
  }
  removeObject(id: string): void {
    this.drop(id);
    const i = this.slots.get(id), last = this.def.objects.pop();
    if (last && i === undefined) this.def.objects.push(last);
    else if (last && last.id !== id) { this.def.objects[i!] = last; this.slots.set(last.id, i!); }
    this.slots.delete(id);
    this.edited();
  }
  private drop(id: string): void {
    const e = this.entries.get(id);
    if (!e) return;
    this.instances.remove(e.handle);
    this.byHandle.delete(e.handle);
    this.movers.delete(e.handle);
    this.entries.delete(id);
  }
  private holding = 0;
  private waiting = false;
  batch(edits: () => void): void {
    this.holding++;
    try { edits(); } finally { if (--this.holding === 0 && this.waiting) { this.waiting = false; this.edited(); } }
  }
  /** Forgets shapes that no object uses any more, except the newest ones: undo and sliders come back to them. */
  private purge(): void {
    const idle = [...this.kinds.values()].filter((k) => k.proto.uses === 0);
    if (idle.length <= IDLE_KINDS * 2) return;
    for (const k of idle.slice(0, -IDLE_KINDS)) { this.instances.removeProto(k.proto); this.kinds.delete(k.key); }
    this.context.trim(new Set([...this.kinds.values()].flatMap((k) => k.result.parts.map((p) => p.material))));
  }
  private edited(): void {
    if (this.holding) { this.waiting = true; return; }
    this.purge();
    this.instances.flush();
    this.engine.invalidateShadows();
    this.refreshCourses();
    this.gapsDue = 0.35;
  }
  resnap(): void {
    for (const e of this.entries.values()) if (e.def.snap) this.instances.move(e.handle, this.matrixFor(e.def));
    this.engine.invalidateShadows();
    this.refreshCourses();
  }

  pick(ray: THREE.Ray, maxDistance = Infinity): string | null {
    const hit = this.instances.raycast(ray, maxDistance, (o) => this.byHandle.has(o));
    return hit ? this.byHandle.get(hit.object)! : null;
  }
  raycast(ray: THREE.Ray, maxDistance = Infinity, skip?: (id: string) => boolean): { id: string; distance: number } | null {
    const hit = this.instances.raycast(ray, maxDistance, (o) => { const id = this.byHandle.get(o); return id !== undefined && !skip?.(id); });
    return hit && { id: this.byHandle.get(hit.object)!, distance: hit.distance };
  }
  objectInfo(id: string): { bounds: THREE.Box3; openings: readonly PrefabOpening[]; lights: number } | null {
    const r = this.entries.get(id)?.kind.result;
    return r ? { bounds: r.bounds, openings: r.openings ?? [], lights: r.lights?.length ?? 0 } : null;
  }
  objectBounds(id: string): THREE.Box3 | null { const e = this.entries.get(id); return e ? this.instances.boundsOf(e.handle) : null; }
  crowns(): THREE.Box3[] {
    const out: THREE.Box3[] = [];
    const take = (kind: Kind, handle: number): void => {
      if (kind.category !== 'tree') return;
      const b = this.instances.boundsOf(handle);
      if (b.max.y - b.min.y > 1) out.push(b);
    };
    for (const e of this.entries.values()) take(e.kind, e.handle);
    for (const [h, s] of this.scattered) take(s.kind, h);
    return out;
  }
  objectMatrix(id: string): THREE.Matrix4 | null { const e = this.entries.get(id); return e ? this.instances.matrixOf(e.handle).clone() : null; }

  // ── courses, scatter, lights

  refreshCourses(): void {
    const source: GateSource = {
      object: (id) => {
        const e = this.entries.get(id);
        return e && { matrix: this.instances.matrixOf(e.handle), openings: e.kind.result.openings ?? [], bounds: e.kind.result.bounds };
      },
    };
    this.gates = this.def.courses.map((c) => resolveCourse(c, source));
    this.spawns = this.def.spawns.map((s) => ({
      pos: new THREE.Vector3(s.pos[0], s.snap && this.terrain ? this.terrain.height(s.pos[0], s.pos[2]) + s.pos[1] : s.pos[1], s.pos[2]),
      quat: new THREE.Quaternion().setFromAxisAngle(UP, (s.yaw * Math.PI) / 180),
    }));
    const starts = JSON.stringify(this.def.spawns);
    if (starts !== this.trodden) { this.trodden = starts; this.gapsDue = 0.35; }
    this.collectLights();
  }

  private placeScatter(): void {
    const { def, terrain } = this;
    if (!def.scatter.length) return;
    const ground: Ground = {
      height: (x, z) => this.groundHeight(x, z),
      normal: (x, z, out) => (terrain ? terrain.normal(x, z, out) : out.set(0, 1, 0)),
    };
    const keep = keepOutOf(def, this.gates);
    for (const e of this.entries.values()) if (!NATURE.has(e.kind.category)) keep.footprint(e.kind.result.bounds, this.instances.matrixOf(e.handle), 0.3);
    const half = terrain ? terrain.size / 2 - 2 : def.bounds.radius;
    const minY = def.water ? def.water.y + 0.05 : -Infinity;
    for (const s of def.scatter) {
      const items = s.items.map((i) => ({ i, kind: this.kind(i.prefab, i.params) })).filter((x): x is { i: typeof x.i; kind: Kind } => x.kind !== null);
      if (!items.length) continue;
      const size = new THREE.Vector3();
      const info: ScatterItemInfo[] = items.map(({ kind }) => { kind.result.bounds.getSize(size); return { radius: Math.max(size.x, size.z) / 2, height: size.y, organic: NATURE.has(kind.category) }; });
      for (const p of scatter({ ...s, items: items.map((x) => x.i) }, info, ground, keep, half, minY)) {
        const kind = items[p.item]!.kind;
        const handle = this.instances.add(kind.proto, p.matrix, p.tint);
        this.scattered.set(handle, { kind, collide: s.collide !== false });
        if (s.collide !== false) this.addMovers(handle, kind);
      }
    }
    this.collectLights();
  }
  async refreshScatter(): Promise<void> {
    await this.preload(this.def.scatter.flatMap((s) => s.items));
    if (this.disposed) return;
    for (const h of this.scattered.keys()) { this.instances.remove(h); this.movers.delete(h); }
    this.scattered.clear();
    this.placeScatter();
    this.purge();
    this.instances.flush();
    this.engine.invalidateShadows();
  }

  private collectLights(): void {
    this.lights.length = 0;
    const take = (kind: Kind, handle: number) => {
      for (const l of kind.result.lights ?? []) {
        const m = this.instances.matrixOf(handle);
        this.lights.push({
          pos: new THREE.Vector3(...l.pos).applyMatrix4(m), dir: new THREE.Vector3(...(l.dir ?? [0, -1, 0])).transformDirection(m), def: l,
          color: new THREE.Color(l.color).multiplyScalar(l.intensity),
        });
      }
    };
    for (const e of this.entries.values()) take(e.kind, e.handle);
    for (const [h, s] of this.scattered) take(s.kind, h);
    this.engine.setLights(this.lights.filter((l) => l.def.realtime).map((l) => ({ type: l.def.type, pos: l.pos, dir: l.dir, color: l.color, range: l.def.range, angle: l.def.angle ?? 45 })));
  }

  // ── physics and baked light

  collision(): CollisionGeometry {
    const b = new CollisionBuilder();
    const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scale = new THREE.Vector3();
    const m = new THREE.Matrix4();
    const add = (kind: Kind, handle: number) => {
      const w = this.instances.matrixOf(handle);
      for (const c of kind.colliders) if (c.node < 0) b.add(c, w);
      for (const mv of this.movers.get(handle) ?? []) {
        m.multiplyMatrices(w, kind.proto.nodeMatrices[mv.node]!).decompose(pos, quat, scale);
        b.addDynamic(mv.id, kind.colliders.filter((c) => c.node === mv.node), scale);
        mv.fresh = true;
      }
    };
    for (const e of this.entries.values()) add(e.kind, e.handle);
    for (const [h, s] of this.scattered) if (s.collide) add(s.kind, h);
    const t = this.terrain;
    return b.build(t ? { ...this.frozenGround(t), nx: t.n, nz: t.n, x0: -t.size / 2, z0: -t.size / 2, sx: t.size, sz: t.size } : undefined);
  }
  /** Ice carries a drone: the ground of the physics is the higher one of terrain and frozen water. */
  private frozenGround(t: Terrain): { heights: Float32Array; materials: Uint8Array } {
    const w = this.def.water;
    if (!w?.frozen) return { heights: t.heights, materials: t.materialIds };
    const heights = t.heights.slice(), materials = t.materialIds.slice();
    for (let iz = 0, i = 0; iz < t.n; iz++) {
      const z = (iz / (t.n - 1) - 0.5) * t.size;
      for (let ix = 0; ix < t.n; ix++, i++) {
        if (heights[i]! >= w.y || !inWater(w, (ix / (t.n - 1) - 0.5) * t.size, z)) continue;
        heights[i] = w.y;
        materials[i] = MATERIAL_ID.ice;
      }
    }
    return { heights, materials };
  }
  syncPhysics(): void { this.sim?.setWorld(this.collision()); }

  async rebake(onProgress?: (p: number) => void, stop?: () => boolean): Promise<void> {
    const probe = this.probeBounds();
    if (!probe) { this.engine.setProbes(null); return; }
    let over = false;
    const late = (): boolean => (over ||= this.disposed || (stop?.() ?? false));
    const data = await bakeProbes(this, this.collision(), this.engine, probe, onProgress, late);
    if (!late()) this.engine.setProbes(data);
  }
  private probeBounds(): { min: Vec3; max: Vec3 } | undefined {
    const box = new THREE.Box3();
    for (const id of this.entries.keys()) box.union(this.objectBounds(id)!);
    return this.def.probe ?? (box.isEmpty() ? undefined : { min: box.min.toArray() as Vec3, max: box.max.toArray() as Vec3 });
  }
  /** The bounce light as a file for tools/bake-light.mjs. */
  async packLight(): Promise<Awaited<ReturnType<typeof packLight>>> { return packLight(this, this.collision(), this.engine, this.probeBounds()); }
  problems(): MapProblem[] {
    return validateMap(this.def, { groundHeight: (x, z) => this.groundHeight(x, z), objectBounds: (id) => this.objectBounds(id), gates: this.gates, openings: (id) => this.objectInfo(id)?.openings.length ?? 0 });
  }

  // ── frame loop

  groundHeight(x: number, z: number): number {
    const y = this.terrain ? this.terrain.height(x, z) : 0, w = this.def.water;
    return w?.frozen && y < w.y && inWater(w, x, z) ? w.y : y;
  }

  update(dt: number, t: number, camera: THREE.Camera): void {
    const g = this.engine.settings;
    this.instances.setLod(g.view_distance * (g.quality === 'low' ? 0.7 : 1), g.quality === 'low' ? 2.2 : g.quality === 'medium' ? 1.5 : 1);
    EYE.setFromMatrixPosition(camera.matrixWorld);
    this.dt = dt;
    this.instances.update(t, EYE, this.moveBodies);
    this.terrain?.update(dt, t, camera);
    this.grass?.update(dt, t, camera);
    this.water?.update(dt, t, camera);
    this.weather?.update(dt, t, camera);
    if (this.gapsDue > 0 && (this.gapsDue -= Math.max(dt, 0.004)) <= 0) this.placeGaps();
  }
  /** Seconds until the grass under moved objects is cut, 0 = nothing to do. */
  private gapsDue = 0;
  /** Start blocks the grass was last cut for. */
  private trodden = '';
  /** Nothing grows through floors, mats and foundations, and a take-off spot in a meadow is trodden down. */
  private placeGaps(): void {
    this.gapsDue = 0;
    if (!this.grass) return;
    const out: GrassGap[] = [];
    for (const e of this.entries.values()) {
      if (!e.kind.floors.length || NATURE.has(e.kind.category)) continue;
      const m = this.instances.matrixOf(e.handle);
      for (const f of e.kind.floors) {
        P.set(f.x, f.y, f.z).applyMatrix4(m);
        if (Math.abs(P.y - this.groundHeight(P.x, P.z)) > 0.7) continue;
        const a = m.elements;
        out.push({ x: P.x, z: P.z, hx: f.hx * Math.hypot(a[0]!, a[2]!), hz: f.hz * Math.hypot(a[8]!, a[10]!), yaw: Math.atan2(-a[2]!, a[0]!) + f.yaw });
      }
    }
    this.def.spawns.forEach((s, i) => {
      const p = this.spawns[i]!.pos;
      if (Math.abs(p.y - this.groundHeight(p.x, p.z)) < 0.4) out.push({ x: p.x, z: p.z, hx: 0.9, hz: 0.9, yaw: (s.yaw * Math.PI) / 180 });
    });
    this.grass.setGaps(out);
  }
  private dt = 0;
  private readonly moveBodies = (handle: number, proto: Proto): void => {
    const list = this.sim && this.movers.get(handle);
    if (!list) return;
    for (const m of list) {
      M.multiplyMatrices(this.instances.matrixOf(handle), proto.nodeMatrices[m.node]!).decompose(P, Q, S);
      const k = m.fresh || this.dt <= 1e-5 ? 0 : 1 / this.dt;
      VEL[0] = (P.x - m.pos.x) * k; VEL[1] = (P.y - m.pos.y) * k; VEL[2] = (P.z - m.pos.z) * k;
      // Rotation since the last frame as a vector: 2 * vector part of the quaternion difference
      if (Q.dot(m.quat) < 0) Q.set(-Q.x, -Q.y, -Q.z, -Q.w);
      D.copy(m.quat).conjugate().premultiply(Q);
      ANG[0] = 2 * D.x * k; ANG[1] = 2 * D.y * k; ANG[2] = 2 * D.z * k;
      m.pos.copy(P); m.quat.copy(Q); m.fresh = false;
      POS[0] = P.x; POS[1] = P.y; POS[2] = P.z;
      ROT[0] = Q.x; ROT[1] = Q.y; ROT[2] = Q.z; ROT[3] = Q.w;
      this.sim!.setDynamic(m.id, POS, ROT, VEL, ANG);
    }
  };

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.root.removeFromParent();
    this.instances.dispose();
    this.terrain?.dispose();
    this.grass?.dispose();
    this.water?.dispose();
    this.weather?.dispose();
    for (const k of this.kinds.values()) for (const p of k.result.parts) p.geometry.dispose();
    this.engine.setLights([]);
    this.engine.setProbes(null);
    this.sim?.setWorld(null);
    this.context.dispose();
    this.engine.materials.trim(this.engine.scene);
    this.kinds.clear();
    this.entries.clear();
    this.scattered.clear();
    this.movers.clear();
  }
}

/** Light that bounces up in maps without terrain: worn concrete and asphalt. */
const BARE = new THREE.Color(0.13, 0.125, 0.118);
const UP = new THREE.Vector3(0, 1, 0);
const EYE = new THREE.Vector3();
const M = new THREE.Matrix4();
const P = new THREE.Vector3();
const Q = new THREE.Quaternion();
const D = new THREE.Quaternion();
const S = new THREE.Vector3();
const POS: Vec3 = [0, 0, 0];
const VEL: Vec3 = [0, 0, 0];
const ANG: Vec3 = [0, 0, 0];
const ROT: [number, number, number, number] = [0, 0, 0, 1];
