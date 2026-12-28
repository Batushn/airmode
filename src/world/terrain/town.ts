// Towns and villages beyond the playable square. One street grid, bent a little, is known to three parties: the ground shader paints streets, yards and
// lawns, the list of buildings fills the blocks, and the trees of the scenery keep to pavements and gardens.
import * as THREE from 'three';
import type { Engine } from '../../render/engine';
import { rng } from '../../render/noise';

/** Size of a block from the middle of one street to the next. */
const U = 96, V = 70, BEND = 26, LX = 290, LZ = 340, C = Math.cos(0.47), S = Math.sin(0.47);
/** From the middle of the street to the kerb, to the end of the pavement and to the houses. */
const KERB = 4.2, PATH = 6.4, FRONT = 9.5;
const enum Block { Perimeter, Slabs, Halls, Park, Houses }

const toGrid = (x: number, z: number): [number, number] => { const a = x + BEND * Math.sin(z / LX), b = z + BEND * Math.sin(x / LZ); return [C * a + S * b, C * b - S * a]; };
function fromGrid(u: number, v: number): [number, number] {
  const a = C * u - S * v, b = S * u + C * v;
  let x = a, z = b;
  for (let i = 0; i < 5; i++) { const n = a - BEND * Math.sin(z / LX); z = b - BEND * Math.sin(x / LZ); x = n; }
  return [x, z];
}
/** 0..1 per block, the same integers as in the shader. */
function dice(i: number, j: number): number {
  let h = Math.imul(i + 4096, 73856093) ^ Math.imul(j + 4096, 19349663);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) & 1023) / 1023;
}
const blockOf = (density: number, id: number): Block =>
  density > 0.55 ? (id < 0.52 ? Block.Perimeter : id < 0.76 ? Block.Slabs : id < 0.88 ? Block.Halls : Block.Park) : id < 0.86 ? Block.Houses : id < 0.93 ? Block.Halls : Block.Park;
/** Below this density there is no block. */
const BUILT = 0.3;
/** Blocks whose middle is nearer to the square than this have no room for all of their houses and stay green. */
const GREEN = 75;
const outside = (x: number, z: number, half: number): number => Math.hypot(Math.max(Math.abs(x) - half, 0), Math.max(Math.abs(z) - half, 0));

const f = (n: number) => n.toFixed(4);
export const TOWN_GLSL = /* glsl */ `
vec2 terTownPlace(vec2 g) {
  vec2 a = vec2(${f(C)} * g.x - ${f(S)} * g.y, ${f(S)} * g.x + ${f(C)} * g.y), p = a;
  for (int i = 0; i < 4; i++) p = a - ${f(BEND)} * sin(p.yx / vec2(${f(LX)}, ${f(LZ)}));
  return p;
}
void terTown(highp vec3 p, float dist, vec4 n1, vec4 n2, float snow, inout vec4 a, inout vec3 g, inout vec3 r) {
  vec2 bent = p.xz + ${f(BEND)} * sin(p.zx / vec2(${f(LX)}, ${f(LZ)}));
  vec2 q = vec2(${f(C)} * bent.x + ${f(S)} * bent.y, ${f(C)} * bent.y - ${f(S)} * bent.x), size = vec2(${f(U)}, ${f(V)}), cell = floor(q / size), in0 = q - cell * size, in1 = min(in0, size - in0);
  vec2 centre = terTownPlace((cell + 0.5) * size);
  float density = textureLod(terSO, vec3(1.0 - abs(mod(centre / terWide.x + 0.5, 2.0) - 1.0), 2.0), 0.0).b;
  if (density < ${f(BUILT)}) return;
  uvec2 k = uvec2(ivec2(cell) + 4096);
  uint h = k.x * 73856093u ^ k.y * 19349663u; h = (h ^ (h >> 13)) * 1274126177u;
  float id = float((h ^ (h >> 16)) & 1023u) / 1023.0;
  float od = length(max(abs(centre) - terGeo.w, 0.0));
  bool green = od < ${f(GREEN)}, dense = density > 0.55, paved = !green && (dense ? id < 0.52 || (id >= 0.76 && id < 0.88) : id >= 0.86 && id < 0.93);
  float b = min(in1.x, in1.y), along = in1.x < in1.y ? in0.y : in0.x, w = max(fwidth(q.x) + fwidth(q.y), 0.02) * 0.5;
  vec3 lawn = mix(vec3(0.052, 0.074, 0.021), vec3(0.098, 0.104, 0.040), clamp(n1.r * 1.3 - 0.2, 0.0, 1.0)) * (0.7 + 0.6 * n2.r);
  vec3 yard = vec3(0.235, 0.225, 0.205) * (0.72 + 0.4 * n2.r) * (0.8 + 0.4 * n1.g);
  // gardens: beds, drives and terraces between the grass
  vec2 lot = floor(q / vec2(8.7, 11.0)); float use = fract(sin(dot(mod(lot, 97.0), vec2(12.9898, 78.233))) * 437.585);
  vec3 col = paved ? yard : dense || green ? lawn : use < 0.62 ? lawn : use < 0.82 ? yard : mix(lawn, vec3(0.085, 0.060, 0.040), 0.7);
  // far away the houses are not drawn one by one any more: the blocks keep the colour of their roofs
  float roofs = smoothstep(1300.0, 2300.0, dist) * smoothstep(${f(FRONT - 1)}, ${f(FRONT + 1)}, b) * smoothstep(${f(FRONT + 16)}, ${f(FRONT + 11)}, b);
  col = mix(col, use < 0.5 ? vec3(0.23, 0.115, 0.075) : vec3(0.22, 0.215, 0.205), roofs * (id < 0.88 ? 0.85 : 0.0));
  vec3 slabs = vec3(0.30, 0.29, 0.27) * (0.8 + 0.4 * n2.g) * (1.0 - 0.25 * smoothstep(0.06, 0.0, abs(fract(along / 1.5) - 0.5) - 0.44) * smoothstep(0.3, 0.05, w));
  col = mix(slabs, col, smoothstep(${f(PATH)} - w, ${f(PATH)} + w, b));
  vec3 road = vec3(0.080, 0.080, 0.083) * (0.78 + 0.45 * n2.b) * (0.8 + 0.4 * n1.b);
  road = mix(road, vec3(0.42), smoothstep(0.09 + w, 0.09 - w, b) * step(0.45, fract(along / 7.0)) * 0.6);
  // parked cars, good enough from the air
  float slot = along / 6.1, car = fract(sin(dot(mod(cell, 61.0) + floor(slot) * 3.7 + (in1.x < in1.y ? 9.0 : 0.0) + (dot(in0, vec2(1.0)) > 83.0 ? 5.0 : 0.0), vec2(41.3, 17.7))) * 437.585);
  vec2 box = vec2(abs(fract(slot) - 0.5) * 6.1, abs(b - 3.15));
  float body = smoothstep(2.15 + w, 2.15 - w, box.x) * smoothstep(0.88 + w, 0.88 - w, box.y) * step(car, density * 0.5) * smoothstep(1.5, 0.4, w) * step(190.0, od);
  vec3 paint = fract(car * 37.0) < 0.3 ? vec3(0.45) : fract(car * 37.0) < 0.55 ? vec3(0.035) : fract(car * 37.0) < 0.8 ? vec3(0.20, 0.21, 0.23) : fract(car * 91.0) < 0.5 ? vec3(0.28, 0.035, 0.025) : vec3(0.04, 0.09, 0.20);
  road = mix(road, mix(paint, vec3(0.02), step(box.y, 0.66) * step(0.75, box.x) * step(box.x, 1.35)), body);
  col = mix(road, col, smoothstep(${f(KERB)} - w, ${f(KERB)} + w, b));
  float in2 = 1.0 - 0.75 * snow;
  a.rgb = mix(a.rgb, col, in2); g *= 0.35; r = mix(r, vec3(0.95, mix(0.88, 0.35, body), 0.0), in2);
}
`;

/** Where trees may stand in a town around a square of 2 `half` metres: chance at this place, -1 where there is no town. */
export function townTree(x: number, z: number, half: number, density: (x: number, z: number) => number): number {
  const [u, v] = toGrid(x, z), i = Math.floor(u / U), j = Math.floor(v / V), centre = fromGrid((i + 0.5) * U, (j + 0.5) * V), d = density(...centre);
  if (d < BUILT) return -1;
  const kind = outside(...centre, half) < GREEN ? Block.Park : blockOf(d, dice(i, j)), b = Math.min(u - i * U, U - u + i * U, v - j * V, V - v + j * V);
  if (b > PATH - 0.9 && b < FRONT - 1.6) return 0.16;
  if (kind === Block.Park) return b > FRONT ? 0.34 : 0;
  if (kind === Block.Houses) return b > 25 ? 0.22 : 0;
  return kind === Block.Slabs && Math.abs(v - (j + 0.5) * V) > 21 && b > FRONT ? 0.12 : 0;
}

export interface TownGround { readonly half: number; density(x: number, z: number): number; height(x: number, z: number): number; core: { x: number; z: number } | null; /** Rows of houses in place of slab blocks. */ old?: boolean; /** No towers in the centre. */ low?: boolean; /** Whitewashed walls under terracotta roofs. */ white?: boolean }
const enum Style { House, Old, Slab, Hall, Tower, Hut, Car }

/** Buildings around the square, the nearest first. */
export class Town {
  readonly mesh: THREE.InstancedMesh;
  private readonly info: Float32Array;
  /** 0 by day, 1 when the windows are lit. */
  private readonly night = { value: 0 };
  private readonly white = { value: 0 };
  private readonly far: number[] = [];
  private n = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly at = new THREE.Vector3();
  private readonly dim = new THREE.Vector3();

  constructor(private readonly ground: TownGround, engine: Engine, private readonly max: number, reach: number) {
    this.info = new Float32Array(max * 4);
    this.white.value = ground.white ? 1 : 0;
    this.mesh = new THREE.InstancedMesh(shape(), facade(engine, this.night, this.white), max);
    const { half, core } = ground, r = rng(4711), blocks: { i: number; j: number; d: number; od: number }[] = [];
    const R = Math.ceil(((half + reach) * 1.45) / V);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const [x, z] = fromGrid((i + 0.5) * U, (j + 0.5) * V), od = outside(x, z, half);
      if (od > reach) continue;
      const d = ground.density(x, z);
      if (d >= BUILT) blocks.push({ i, j, d, od });
    }
    // towers of the centre belong to the skyline wherever they stand, so they come before the ordinary houses use up the budget
    if (core && !ground.low) for (const b of blocks) {
      const [x, z] = fromGrid((b.i + 0.5) * U, (b.j + 0.5) * V), near = Math.exp(-((Math.hypot(x - core.x, z - core.z) / 520) ** 2));
      if (b.od < 120 || r() > near * 0.8 || this.n > max * 0.1) continue;
      const h = 38 + 120 * near * r() ** 1.5, w = 19 + 9 * r(), l = 17 + 7 * r(), u = (b.i + 0.5) * U + (r() - 0.5) * 24, v = (b.j + 0.5) * V;
      this.put(u, v, w, h, l, Style.Tower, 0, r);
      if (r() < 0.7) this.put(u, v, w * 0.62, h + 7 + 9 * r(), l * 0.6, Style.Tower, 0, r);
    }
    blocks.sort((a, b) => a.od - b.od);
    for (const b of blocks) { if (this.n > max - 80) break; this.fill(b, r); if (b.od < 190 && max > 1500) this.park(b, r); }
    this.finish();
  }

  /** Parked along the kerbs of the nearest streets: body and cabin. */
  private park({ i, j, d }: { i: number; j: number; d: number }, r: () => number): void {
    for (const [side, len] of [[0, U], [1, U], [2, V], [3, V]] as const) for (let s = 12; s < len - 12; s += 5.9) {
      if (r() > d * 0.5) continue;
      const k = side & 1 ? KERB - 1.05 : -(KERB - 1.05), a = s + (r() - 0.5) * 0.7, cross = side > 1, line = (cross ? i * U : j * V) + (side & 1 ? 0 : cross ? U : V) + k;
      const u = cross ? line : i * U + a, v = cross ? j * V + a : line, paint = r(), l = 1.72 + 0.12 * r(), w = 3.9 + 0.7 * r(), tall = 0.55 + 0.35 * r();
      if (this.put(u, v, w, 0.92, l, Style.Car, 0, () => paint, cross)) this.put(u + (cross ? 0 : -0.2), v + (cross ? -0.2 : 0), w * 0.55, 0.92 + tall, l * 0.86, Style.Car, 0, () => paint, cross);
    }
  }

  private fill({ i, j, d, od }: { i: number; j: number; d: number; od: number }, r: () => number): void {
    const u0 = i * U, v0 = j * V, type = od < GREEN ? Block.Park : blockOf(d, dice(i, j)), kind = this.ground.old && type === Block.Slabs ? Block.Perimeter : type, rough = od > 900 ? 2 : 1, uc = u0 + U / 2, vc = v0 + V / 2;
    if (kind === Block.Perimeter) {
      // closed rows along the street, every house of its own height and age
      const deep = 12 + 2 * r(), floors = () => 3.1 * Math.round(3 + 2.4 * d * (0.4 + 0.9 * r()));
      for (const side of [0, 1]) {
        const v = side ? v0 + V - FRONT - deep / 2 : v0 + FRONT + deep / 2;
        for (let u = u0 + FRONT; u < u0 + U - FRONT - 6;) {
          const w = Math.min((15 + 12 * r()) * rough, u0 + U - FRONT - u);
          if (r() < 0.93) this.put(u + w / 2, v, w, 1 + floors(), deep, Style.Old, r() < 0.62 ? 3.4 + 1.6 * r() : 0, r);
          u += w;
        }
        const u = side ? u0 + U - FRONT - deep / 2 : u0 + FRONT + deep / 2, free = V - 2 * FRONT - 2 * deep;
        if (r() < 0.8) this.put(u, vc, free, 1 + floors(), deep, Style.Old, r() < 0.62 ? 3.4 + 1.6 * r() : 0, r, true);
      }
    } else if (kind === Block.Slabs) {
      const h = 3 * Math.round(6 + 6 * r()), w = 46 + 24 * r();
      for (const k of [-1, 1]) {
        // with the house of its lift on the roof
        if (this.put(uc + (r() - 0.5) * 8, vc + k * 15, w, h + 0.8, 11.5, Style.Slab, 0, r) && rough < 2) this.put(uc + (r() - 0.5) * w * 0.6, vc + k * 15, 5, h + 3.4, 4.4, Style.Hut, 0, r);
      }
    } else if (kind === Block.Halls) {
      const w = 44 + 24 * r(), l = 30 + 10 * r(), h = 7 + 4 * r();
      if (this.put(uc, vc, w, h, l, Style.Hall, r() < 0.4 ? 2 : 0, r) && r() < 0.6) this.put(uc + w * 0.3, vc + l * 0.3, 15, h + 3.5, 11, Style.Old, 0, r);
    } else if (kind === Block.Houses) {
      for (const side of [0, 1]) for (let u = u0 + FRONT; u < u0 + U - FRONT - 10; u += 15.4 * rough) {
        if (r() < 0.12) continue;
        const w = rough > 1 ? 24 : 9.5 + 3 * r(), l = 7.8 + 1.6 * r(), back = 1.5 + 2.5 * r();
        this.put(u + (7 + (r() - 0.5) * 2) * rough, side ? v0 + V - FRONT - back - l / 2 : v0 + FRONT + back + l / 2, w, 0.6 + 2.9 * (r() < 0.55 ? 2 : 1), l, Style.House, 2.6 + 1.1 * r(), r, r() < 0.3 && rough < 2);
      }
    }
  }

  /** One building: centre in the grid, size, style and height of a pitched roof. `cross` turns it by a quarter. */
  private put(u: number, v: number, w: number, h: number, l: number, style: Style, roof: number, r: () => number, cross = false): boolean {
    if (this.n >= this.max) return false;
    const { half } = this.ground, [x, z] = fromGrid(u, v), [ax, az] = fromGrid(u + (cross ? 0 : 4), v + (cross ? 4 : 0));
    const od = outside(x, z, half);
    if (od < 24 + Math.hypot(w, l) / 2) return false;
    // the walls reach far below the floor, so that slopes leave no gap
    const y = Math.max(this.ground.height(x, z), (this.ground.height(ax, az) + this.ground.height(2 * x - ax, 2 * z - az)) / 2) + (style === Style.Car ? 0 : 0.2);
    this.m.compose(this.at.set(x, y, z), this.q.setFromAxisAngle(UP, -Math.atan2(az - z, ax - x)), this.dim.set(w, h, l));
    this.mesh.setMatrixAt(this.n, this.m);
    this.info.set([r(), r(), style, roof], this.n * 4);
    this.far[this.n++] = od;
    return true;
  }

  private finish(): void {
    const { mesh, info, far, n } = this, src = mesh.instanceMatrix.array.slice(0, n * 16), order = far.map((_, i) => i).sort((a, b) => far[a]! - far[b]!), house = new Float32Array(n * 4);
    order.forEach((from, to) => { mesh.instanceMatrix.array.set(src.subarray(from * 16, from * 16 + 16), to * 16); house.set(info.subarray(from * 4, from * 4 + 4), to * 4); });
    const near = far.filter((d) => d < 260).length;
    mesh.geometry.setAttribute('house', new THREE.InstancedBufferAttribute(house, 4));
    mesh.count = n;
    mesh.name = 'town';
    mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.raycast = () => undefined;
    mesh.receiveShadow = mesh.castShadow = true;
    mesh.onBeforeShadow = () => { mesh.count = near; };
    mesh.onAfterShadow = () => { mesh.count = n; };
  }
  setNight(on: number): void { this.night.value = on; }
  dispose(): void { this.mesh.dispose(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
const UP = new THREE.Vector3(0, 1, 0);

/** A box whose lid can rise to a ridge. part.x: 0 wall, 1 eaves, 2 ridge; part.y: 1 on the triangles at both ends, wall under a gable and roof when hipped. */
function shape(): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], part: number[] = [];
  const add = (p: [number, number, number][], n: [number, number, number], kinds: number[], end = 0) => {
    for (const i of p.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) { pos.push(...p[i]!); nor.push(...n); part.push(kinds[i]!, end); }
  };
  const a = -0.5, b = 0.5;
  add([[a, 0, b], [b, 0, b], [b, 1, b], [a, 1, b]], [0, 0, 1], [0, 0, 0, 0]);
  add([[b, 0, a], [a, 0, a], [a, 1, a], [b, 1, a]], [0, 0, -1], [0, 0, 0, 0]);
  add([[b, 0, b], [b, 0, a], [b, 1, a], [b, 1, b]], [1, 0, 0], [0, 0, 0, 0]);
  add([[a, 0, a], [a, 0, b], [a, 1, b], [a, 1, a]], [-1, 0, 0], [0, 0, 0, 0]);
  add([[a, 1, b], [b, 1, b], [b, 1, 0], [a, 1, 0]], [0, 1, 0], [1, 1, 2, 2]);
  add([[b, 1, a], [a, 1, a], [a, 1, 0], [b, 1, 0]], [0, 1, 0], [1, 1, 2, 2]);
  add([[b, 1, b], [b, 1, a], [b, 1, 0]], [1, 0, 0], [1, 1, 2], 1);
  add([[a, 1, a], [a, 1, b], [a, 1, 0]], [-1, 0, 0], [1, 1, 2], 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('part', new THREE.Float32BufferAttribute(part, 2));
  return g;
}

const VERTEX = /* glsl */ `
vec3 dim = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
vec3 transformed = position;
vHouse = house; vSide = normal; vDim = dim; vRoof = part.x > 0.5 ? 1.0 : 0.0;
bool pitched = house.w > 0.5, hipped = pitched && house.y > 0.45;
if (part.x < 0.5 && position.y < 0.5) transformed.y = (house.z > 5.5 ? 0.22 : -6.0) / dim.y;
if (part.x > 1.5) { transformed.y += house.w / dim.y; if (hipped) transformed.x *= max(1.0 - dim.z / dim.x, 0.0); }
if (part.y > 0.5 && !hipped) vRoof = 0.5;
else if (part.x > 0.5 && pitched) { vec2 out1 = sign(position.xz) * vec2(part.x > 1.5 && hipped ? 0.0 : 0.45, part.x > 1.5 ? 0.0 : 0.45) / dim.xz; transformed.xz += out1; if (part.x < 1.5) transformed.y -= 0.25 / dim.y; }
vAt = transformed * dim;
`;

const FRAGMENT = /* glsl */ `
{
  float kind = vHouse.z, R = vHouse.x, Q = vHouse.y, away = distance(vAmPos, cameraPosition);
  vec4 dirt = texture(amNoise, vec2(vAt.x + vAt.z, vAt.y * 0.7) / 11.0 + R * 7.0);
  vec3 wall = R < 0.22 ? vec3(0.60, 0.56, 0.48) : R < 0.38 ? vec3(0.52, 0.41, 0.26) : R < 0.52 ? vec3(0.27, 0.135, 0.095) : R < 0.66 ? vec3(0.40, 0.385, 0.36) : R < 0.78 ? vec3(0.52, 0.40, 0.33) : R < 0.92 ? vec3(0.66, 0.65, 0.62) : vec3(0.36, 0.40, 0.36);
  if (kind > 1.5 && kind < 2.5) wall = mix(vec3(0.46, 0.45, 0.43), wall, 0.35);
  if (kind > 2.5 && kind < 3.5) wall = mix(vec3(0.42, 0.44, 0.46), wall, 0.3);
  if (kind > 3.5) wall = mix(vec3(0.34, 0.35, 0.36), wall, 0.25);
  wall *= 0.78 + 0.3 * Q;
  wall = mix(wall, vec3(0.74, 0.72, 0.67) * (0.9 + 0.12 * Q), townWhite * step(R, 0.86));
  vec3 col = wall * (0.86 + 0.28 * dirt.r);
  if (kind > 5.5) {
    // cars: paint, dark glass around the cabin, wheels in the shadow below the sills
    vec3 paint = R < 0.26 ? vec3(0.62) : R < 0.46 ? vec3(0.022) : R < 0.70 ? vec3(0.22, 0.23, 0.25) : R < 0.80 ? vec3(0.10, 0.11, 0.12) : R < 0.88 ? vec3(0.26, 0.022, 0.018) : R < 0.96 ? vec3(0.025, 0.06, 0.17) : vec3(0.30, 0.25, 0.16);
    bool cabin = vDim.y > 1.2;
    col = paint; skyGlass = 0.55;
    if (cabin && vRoof < 0.25 && vAt.y > 0.92 && vAt.y < vDim.y - 0.07) { col = vec3(0.012); skyGlass = 1.0; }
    if (vAt.y < 0.36) { col = vec3(0.012); skyGlass = 0.0; }
    if (abs(vSide.z) > 0.5 && !cabin && length(vec2(abs(vAt.x) - vDim.x * 0.31, vAt.y - 0.3)) < 0.33) { col = vec3(0.014); skyGlass = 0.1; }
  } else if (vRoof > 0.75) {
    float worn = texture(amNoise, vAt.xz / 9.0 + Q * 5.0).g;
    if (vHouse.w > 0.5) {
      col = (R < mix(0.55, 0.85, townWhite) ? vec3(0.225, 0.105, 0.068) : R < 0.80 ? vec3(0.150, 0.095, 0.072) : vec3(0.098, 0.098, 0.105)) * (0.55 + 0.8 * worn) * (0.8 + 0.4 * Q);
      float rows = abs(fract(vAt.y * 3.4) - 0.5) * 2.0, wr = fwidth(vAt.y * 3.4);
      col *= 1.0 - 0.28 * smoothstep(0.55, 1.0, rows) * smoothstep(1.0, 0.3, wr);
    } else {
      col = mix(vec3(0.17, 0.168, 0.165), vec3(0.30, 0.29, 0.275), worn);
      vec2 e = vDim.xz * 0.5 - abs(vAt.xz); float rim = min(e.x, e.y), wr = fwidth(rim);
      col = mix(wall * 0.9, col * mix(0.55, 1.0, smoothstep(0.3, 1.4, rim)), smoothstep(0.32 - wr, 0.32 + wr, rim));
      // plant and hatches with their shadows
      vec2 c = vAt.xz / 5.3 + Q * 13.0, cell = floor(c); float id = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
      vec2 d = abs(fract(c) - 0.5 - vec2(id - 0.5, 0.5 - id) * 0.4), d1 = abs(fract(c) - 0.56 - vec2(id - 0.5, 0.5 - id) * 0.4);
      if (id > 0.72 && rim > 1.5 && wr < 1.2) { if (max(d.x, d.y * 1.4) < 0.17) col = vec3(0.42, 0.43, 0.43) * (0.7 + 0.5 * id); else if (max(d1.x, d1.y * 1.4) < 0.19) col *= 0.4; }
    }
  } else if (vRoof < 0.25 && kind < 4.5) {
    bool side = abs(vSide.x) > 0.5;
    float width = side ? vDim.z : vDim.x, x = (side ? vAt.z : vAt.x) + width * 0.5, top = kind > 2.5 && kind < 3.5 ? vDim.y : vDim.y - (kind < 0.5 ? 0.3 : 0.9);
    float storey = kind > 2.5 && kind < 3.5 ? top : 3.05, storeys = max(floor(top / storey + 0.3), 1.0), bay = kind < 0.5 ? 3.5 : kind < 1.5 ? mix(2.5, 3.3, Q) : kind < 2.5 ? mix(3.0, 4.2, Q) : kind < 3.5 ? 6.0 : 1.7;
    vec2 q = vec2(x / width * max(floor(width / bay + 0.2), 1.0), vAt.y / top * storeys), w = max(fwidth(q), vec2(1e-3)), cell = floor(q), e = q - cell - 0.5;
    float fine = 1.0 - smoothstep(0.35, 1.0, max(w.x, w.y));
    vec2 id = fract(sin(vec2(dot(cell + R * 71.0, vec2(12.9898, 78.233)), dot(cell + Q * 53.0, vec2(39.346, 11.135)))) * 43758.5453);
    vec2 size = kind < 0.5 ? vec2(0.17, 0.23) : kind < 1.5 ? (Q > 0.6 ? vec2(0.24, 0.27) : vec2(0.19, 0.30)) : kind < 2.5 ? vec2(0.33, 0.25) : kind < 3.5 ? vec2(0.42, 0.08) : vec2(0.45, 0.41);
    float lift = kind > 2.5 && kind < 3.5 ? 0.26 : 0.03;
    bool shop = kind > 0.5 && kind < 1.5 && cell.y < 0.5;
    if (shop) { size = vec2(0.42, 0.36); lift = -0.04; }
    // some houses have no windows in a side wall
    if (side && kind < 1.5 && R > 0.35) size = vec2(-1.0);
    vec2 s1 = clamp((size - abs(e - vec2(0.0, lift))) / w + 0.5, 0.0, 1.0), s2 = clamp((size + vec2(0.035, 0.03) - abs(e - vec2(0.0, lift))) / w + 0.5, 0.0, 1.0);
    float glass = s1.x * s1.y, frame = s2.x * s2.y, inside = step(0.0, vAt.y) * step(vAt.y, top);
    float mean = max(size.x, 0.0) * max(size.y, 0.0) * 4.0;
    // balconies: a parapet in front of dark loggias
    if (kind > 1.5 && kind < 2.5 && Q > 0.3 && !side && mod(cell.x, 3.0) == 1.0) {
      float rail = clamp((-0.16 - e.y) / w.y + 0.5, 0.0, 1.0) * step(0.4, cell.y);
      col = mix(col * 0.32, mix(wall * 1.12, vec3(0.42, 0.24, 0.13), step(0.8, R)), rail); glass *= 1.0 - rail; frame *= 1.0 - rail;
    }
    // bands between the storeys, a cornice on top
    if (kind > 0.5 && kind < 2.5) col *= 1.0 - 0.12 * smoothstep(0.47, 0.49, abs(e.y)) * fine;
    col = mix(col, wall * 1.15, smoothstep(top + 0.1, top + 0.3, vAt.y) * step(0.5, kind));
    if (shop) { float sign1 = smoothstep(0.36, 0.38, e.y - lift) * fine; float hue = fract(sin(dot(floor(q.x / 2.0) + R * 31.0, 12.9898)) * 43758.5453); col = mix(col, hue < 0.4 ? wall * 0.8 : hue < 0.6 ? vec3(0.30, 0.05, 0.04) : hue < 0.8 ? vec3(0.04, 0.10, 0.20) : vec3(0.05, 0.14, 0.08), sign1 * inside); }
    col = mix(col, kind > 3.5 ? vec3(0.16) : vec3(0.55, 0.54, 0.51), frame * fine * inside * 0.8);
    // curtains and blinds behind some panes, the shadow of the lintel on all
    vec3 pane = mix(vec3(0.018, 0.022, 0.026), vec3(0.30, 0.285, 0.255) * (0.6 + 0.6 * id.y), step(0.58, id.x) * step(1.0 - 2.0 * id.y, (e.y - lift) / max(size.y, 0.01)) * (kind > 2.5 ? 0.35 : 0.8));
    pane *= 1.0 - 0.6 * smoothstep(size.y - 0.09, size.y - 0.02, e.y - lift);
    skyGlass = mix(mean * 0.9, glass, fine) * inside;
    col = mix(col, mix(vec3(0.075, 0.075, 0.072), pane, fine), skyGlass);
    // farther off single windows melt into brighter and darker storeys
    float crowd = fract(sin(dot(floor(q / vec2(3.0, 2.0)) + R * 17.0, vec2(12.9898, 78.233))) * 43758.5453);
    skyLit = mix(0.42 * mean * crowd * crowd, step(0.66, id.y) * glass, fine) * inside * (kind > 2.5 && kind < 3.5 ? 0.3 : 1.0);
    // splash water and shadow at the foot
    col *= 1.0 - 0.38 * exp(-max(vAt.y, 0.0) / 1.1);
  }
  diffuseColor.rgb = col;
}
`;

function facade(engine: Engine, night: THREE.IUniform<number>, white: THREE.IUniform<number>): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ name: 'town', roughness: 0.85, flatShading: true });
  const swap = (s: string, a: string, b: string) => { if (!s.includes(a)) throw new Error(`town shader: ${a} is missing`); return s.replace(a, () => b); };
  const pars = 'flat varying vec4 vHouse; varying highp vec3 vAt; flat varying vec3 vSide; flat varying vec3 vDim; flat varying float vRoof;';
  m.onBeforeCompile = (s) => {
    s.uniforms.townNight = night; s.uniforms.townWhite = white;
    s.vertexShader = swap(swap(s.vertexShader, '#include <common>', `#include <common>\nattribute vec4 house; attribute vec2 part; ${pars}`), '#include <begin_vertex>', VERTEX);
    let c = swap(s.fragmentShader, '#include <common>', `#include <common>\n${pars} float skyGlass = 0.0; float skyLit = 0.0; uniform float townNight; uniform float townWhite;`);
    c = swap(c, '#include <map_fragment>', FRAGMENT);
    c = swap(c, '#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.88, 0.10, skyGlass);');
    // at dusk the windows are lit
    c = swap(c, '#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += mix(vec3(1.0, 0.66, 0.34), vec3(0.9, 0.92, 1.0), step(0.8, fract(vHouse.y * 7.0))) * skyLit * 0.8 * townNight;');
    s.fragmentShader = c;
  };
  m.customProgramCacheKey = () => 'terrain-town';
  return engine.materials.patch(m);
}
