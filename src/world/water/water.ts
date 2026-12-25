// Lakes, seas, rivers, pools and ice. One draw call: a camera centred disc (or the rectangle of a pool) with its own shader on top of the frame data of the engine.
import * as THREE from 'three';
import type { WaterDef } from '../../core/types';
import type { Engine } from '../../render/engine';
import type { Terrain } from '../terrain/terrain';
import { lateFunctions } from '../terrain/shader';
import { FRAGMENT, FUNCTIONS, VERTEX } from './shader';
import { Mirror } from './mirror';
import { foamTexture, rippleTexture } from './waves';

type Kind = NonNullable<WaterDef['kind']>;
/** murk: share of the light that dies in every colour alike. Rivers carry silt, so they turn dark and brown rather than emerald. */
const KIND: Record<Kind, { color: string; clarity: number; swell: number; foam: number; murk: number }> = {
  lake: { color: '#12383a', clarity: 3.5, swell: 0.02, foam: 0.15, murk: 0.25 },
  sea: { color: '#0a4250', clarity: 7, swell: 1, foam: 1, murk: 0.25 },
  river: { color: '#33402c', clarity: 2, swell: 0, foam: 0.5, murk: 0.7 },
  pool: { color: '#2a9fb8', clarity: 18, swell: 0, foam: 0, murk: 0.25 },
};
const REACH = 40000;

/** Rings whose distance grows with the radius: about square cells everywhere, waves near the camera are finely resolved. */
function disc(RINGS: number, SEGMENTS: number): THREE.BufferGeometry {
  const pos = new Float32Array((RINGS * SEGMENTS + 1) * 3), idx = new Uint16Array(((RINGS - 1) * 2 + 1) * SEGMENTS * 3);
  const grow = (REACH / 0.4) ** (1 / (RINGS - 1));
  let k = 0;
  for (let r = 0; r < RINGS; r++) for (let s = 0; s < SEGMENTS; s++) {
    const a = ((s + (r % 2) * 0.5) / SEGMENTS) * Math.PI * 2, d = 0.4 * grow ** r, o = (1 + r * SEGMENTS + s) * 3;
    pos[o] = Math.cos(a) * d; pos[o + 1] = d * (grow - 1); pos[o + 2] = Math.sin(a) * d; // y: length of a cell, waves shorter than that are left out
  }
  const at = (r: number, s: number) => 1 + r * SEGMENTS + (s % SEGMENTS);
  for (let s = 0; s < SEGMENTS; s++) { idx[k++] = 0; idx[k++] = at(0, s + 1); idx[k++] = at(0, s); }
  for (let r = 0; r + 1 < RINGS; r++) for (let s = 0; s < SEGMENTS; s++) {
    const a = at(r, s), b = at(r, s + 1), odd = r % 2, c = at(r + 1, s + odd), d = at(r + 1, s + odd + 1);
    idx[k++] = a; idx[k++] = b; idx[k++] = c; idx[k++] = b; idx[k++] = d; idx[k++] = c;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}
function plate(b: NonNullable<WaterDef['bounds']>): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(b.hx * 2, b.hz * 2, 16, 16).rotateX(-Math.PI / 2).translate(b.x, 0, b.z);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  return g;
}

/** Heights of the ground relative to the water, filterable in every browser. */
function depthMap(heights: Float32Array, n: number, y: number, into?: THREE.DataTexture): THREE.DataTexture {
  const t = into ?? new THREE.DataTexture(new Uint16Array(n * n), n, n, THREE.RedFormat, THREE.HalfFloatType);
  const out = t.image.data as unknown as Uint16Array, half = THREE.DataUtils.toHalfFloat;
  for (let i = 0; i < out.length; i++) out[i] = half(Math.min(8000, Math.max(-500, heights[i] - y)));
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export class Water {
  readonly root = new THREE.Group();
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly u: Record<string, THREE.IUniform>;
  private inner: THREE.DataTexture | null = null;
  private outer: THREE.DataTexture | null = null;
  private seen = -1;
  private wait = 0;
  private quality = '';
  private coarse?: boolean;
  private mirror: Mirror | null = null;
  private readonly drift = new THREE.Vector2();
  private readonly eye = new THREE.Vector3();

  constructor(readonly def: WaterDef, private readonly engine: Engine, private readonly terrain?: Terrain) {
    const kind = def.kind ?? 'lake', look = KIND[kind], ice = !!def.frozen;
    this.root.name = 'water';
    const c = new THREE.Color(def.color ?? look.color);
    const clear = Math.max(0.2, def.clarity ?? look.clarity);
    // The colour of deep water is what its absorption leaves over: the weakest channel of the colour dies first.
    const top = Math.max(c.r, c.g, c.b, 1e-3), absorb = (v: number) => (look.murk + 1.6 * (1 - Math.sqrt(v / top))) * (1.5 / clear);
    const sigma = new THREE.Vector3(absorb(c.r), absorb(c.g), absorb(c.b));
    const b = def.bounds, tier = engine.settings.quality;
    this.u = {
      watRipple: { value: rippleTexture() }, watFoamTex: { value: foamTexture() }, watIn: { value: null }, watOut: { value: null }, watCol: { value: null }, watMirror: { value: null }, watMirrorM: { value: new THREE.Matrix4() },
      watDeep: { value: c }, watSigma: { value: sigma },
      watA: { value: new THREE.Vector4(def.y, 0, look.swell * def.wave, look.foam * Math.min(1, 0.35 + def.wave)) },
      watB: { value: new THREE.Vector4() }, // wind direction, slope of the ripples, size of the largest ripples
      watFlow: { value: new THREE.Vector4() }, // offset of the flowing water, speed, time
      watRect: { value: b ? new THREE.Vector4(b.x, b.z, b.hx, b.hz) : new THREE.Vector4(0, 0, 1e9, 1e9) },
      terGeo: terrain ? terrain.uniforms.terGeo : { value: new THREE.Vector4(1, 1, 2, 0.5) },
      terWide: terrain ? terrain.uniforms.terWide : { value: new THREE.Vector4(1, 2, 1, 0) },
      watTop: { value: 0 },
    };
    const m = new THREE.ShaderMaterial({ name: 'water', vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    m.defines = { ...(terrain ? { WAT_GROUND: 1 } : {}), ...(kind === 'sea' && !ice ? { WAT_SEA: 1 } : {}), ...(ice ? { WAT_ICE: 1 } : {}), ...(b && kind === 'pool' ? { WAT_PLATE: 1 } : {}) };
    this.mesh = new THREE.Mesh(b && kind === 'pool' ? plate(b) : new THREE.BufferGeometry(), m);
    engine.materials.patch(m, { glass: true });
    lateFunctions(m, FUNCTIONS);
    this.mesh.name = 'water surface';
    this.mesh.frustumCulled = !!b; // a lake behind the camera costs nothing, see update()
    this.mesh.renderOrder = -1;
    this.mesh.raycast = () => undefined;
    this.root.add(this.mesh);
    this.configure(tier);
    if (terrain) {
      terrain.setWater(ice ? null : { y: def.y, sigma, still: kind === 'pool' });
      this.outer = depthMap(terrain.wide.field.heights, terrain.wide.field.n, def.y);
      this.u.watOut!.value = this.outer;
      this.u.watCol!.value = terrain.colorMap();
      this.ground();
    }
  }

  private configure(tier: string): void {
    this.quality = tier;
    const m = this.mesh.material, d = m.defines as Record<string, unknown>;
    delete d.WAT_STEPS; delete d.WAT_MIRROR;
    const steps = { low: 0, medium: 14, high: 22, ultra: 26 }[tier] ?? 14;
    if (this.terrain && steps && this.def.kind !== 'pool') d.WAT_STEPS = steps;
    d.WAT_LAYERS = tier === 'low' ? 2 : 3;
    if (!d.WAT_PLATE && (tier === 'low') !== this.coarse) {
      this.coarse = tier === 'low';
      this.mesh.geometry.dispose();
      this.mesh.geometry = this.coarse ? disc(68, 104) : disc(104, 160);
    }
    this.mirror?.dispose();
    this.mirror = null;
    if (tier === 'ultra' && this.def.wave < 0.55) { this.mirror = new Mirror(this.engine, this.def.y); d.WAT_MIRROR = 1; this.u.watMirror!.value = this.mirror.texture; this.u.watMirrorM!.value = this.mirror.matrix; }
    m.needsUpdate = true;
  }

  private ground(): void {
    const t = this.terrain!;
    this.seen = t.version;
    this.inner = depthMap(t.heights, t.n, this.def.y, this.inner ?? undefined);
    this.u.watIn!.value = this.inner;
    let top = 0;
    for (let i = 0; i < t.heights.length; i += 7) top = Math.max(top, t.heights[i]);
    for (const h of t.wide.field.heights) top = Math.max(top, h);
    this.u.watTop!.value = top + t.wide.canopy - this.def.y;
  }

  update(dt: number, t: number, camera: THREE.Camera): void {
    const q = this.engine.settings.quality;
    if (q !== this.quality) this.configure(q);
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    const { def, u } = this, wind = this.engine.env?.wind, wx = wind?.x ?? 1.2, wz = wind?.z ?? 0.5, speed = Math.hypot(wx, wz);
    const flow = def.flow;
    if (flow) this.drift.set((this.drift.x + flow[0] * dt) % 1840, (this.drift.y + flow[1] * dt) % 1840);
    const run = flow ? Math.hypot(flow[0], flow[1]) : 0;
    const dx = run > 0.05 ? flow![0] / run : speed > 0.05 ? wx / speed : 0.9, dz = run > 0.05 ? flow![1] / run : speed > 0.05 ? wz / speed : 0.436;
    // rms slope after Cox and Munk: 0.05 for a breeze on a pond, 0.2 for a rough sea
    const kind = def.kind ?? 'lake', slope = def.frozen ? 0 : Math.sqrt(0.0003 + 0.034 * Math.min(1.5, def.wave)) * (kind === 'pool' ? 0.6 : 1);
    (u.watB!.value as THREE.Vector4).set(dx, dz, slope, kind === 'sea' ? 27 : kind === 'pool' ? 5 : kind === 'river' ? 7 : 14);
    (u.watFlow!.value as THREE.Vector4).set(this.drift.x, this.drift.y, run, t % 3600);
    if (this.terrain && this.seen !== this.terrain.version && (this.wait -= dt) <= 0) { this.wait = 0.15; this.ground(); }
    if (def.kind !== 'pool' || !def.bounds) { this.mesh.position.set(this.eye.x, 0, this.eye.z); this.mesh.updateMatrixWorld(); }
    if (def.bounds) {
      // The disc of water follows the camera, only the part inside the bounds is seen
      const b = def.bounds, s = (this.mesh.geometry.boundingSphere ??= new THREE.Sphere()), at = this.mesh.position;
      s.center.set(b.x - at.x, def.y - at.y, b.z - at.z); s.radius = Math.hypot(b.hx, b.hz) + 3;
    }
    if (this.mirror && camera instanceof THREE.PerspectiveCamera) this.mirror.render(camera, this.mesh, this.terrain, t);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.terrain?.setWater(null);
    this.mirror?.dispose();
    this.inner?.dispose(); this.outer?.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
