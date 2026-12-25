// The workshop around the drone: a bench with a cutting mat, tools and spares, and a room that is only ever seen out of focus.
import * as THREE from 'three';
import type { Engine } from '../../render/engine';
import { HDR_GLSL } from '../../render/glsl';
import { computeLayout } from '../layout';
import { Atlas, plaque, rng } from '../model/atlas';
import { Build } from '../model/ctx';
import { Geo, PAT, surf, tint, type V3 } from '../model/geo';
import { airframeMaterial, makeUniforms } from '../model/material';
import { buildBattery, motorBell, motorStator, propGeo } from '../model/power';
import { circle, cut, rbox, taper, union } from '../model/sdf';
import { PRESETS } from '../presets';
import { ContactShadow } from './contact';

/** Falloff of the studio light away from the middle of the bench. */
const POOL = '2.6';
const MAT = { w: 0.92, l: 0.62, h: 0.003 };
const BENCH = { w: 2.3, l: 1.25, h: 0.045 };

export class Workshop {
  readonly root = new THREE.Group();
  /** Brightness of the room lights, follows the exposure of the engine. */
  readonly level = { value: 1 };
  private readonly owned: { dispose(): void }[] = [];

  /** Shade of everything that lies on the bench for good, drawn once. */
  private readonly still: ContactShadow;
  private readonly spares: THREE.Mesh;
  /** Printed brand field of the cutting mat: picture and place in it. */
  private readonly brand = { tBrand: { value: null as THREE.Texture | null }, uBrand: { value: new THREE.Vector4() } };

  constructor(private readonly engine: Engine, shadow: ContactShadow) {
    this.still = this.own(new ContactShadow(engine.renderer, 1024));
    this.bench(shadow);
    this.spares = this.tools();
    this.room();
  }
  /** Finishes the shade of the tools over the first frames. */
  update(): void { this.still.update(this.spares, 1.2, 16); }
  private own<T extends { dispose(): void }>(x: T): T { this.owned.push(x); return x; }

  /** Adds the shadow of the drone and the pool of light around it to a lit material. */
  private lit<T extends THREE.MeshStandardMaterial>(m: T, shadow: ContactShadow, print: boolean): T {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.brand, { tShade: { value: shadow.texture }, uShade: shadow.extent, uGain: shadow.gain, uSoft: { value: 1.15 / shadow.size }, tStill: { value: this.still.texture }, uStill: this.still.extent, uStillGain: this.still.gain });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz; vWn = normal;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', () => `#include <common>\nvarying vec3 vW; varying vec3 vWn; uniform sampler2D tShade; uniform float uShade; uniform float uGain; uniform float uSoft; uniform sampler2D tStill; uniform float uStill; uniform float uStillGain;\n${NOISE}${print ? MAT_PRINT : WOOD_PRINT}`)
        .replace('#include <color_fragment>', () => `#include <color_fragment>\nsurfacePrint(diffuseColor.rgb);`)
        .replace('#include <roughnessmap_fragment>', () => `#include <roughnessmap_fragment>\nroughnessFactor = matRough;`)
        .replace('#include <aomap_fragment>', () => /* glsl */ `#include <aomap_fragment>
          {
            vec2 q = vW.xz / uShade * 0.5 + 0.5; vec2 e = abs(q - 0.5) * 2.0;
            vec3 open = vec3(1.0);
            if (vWn.y > 0.5) {
              // A small disc of taps melts the outlines of the single light samples into one another.
              vec3 sh = texture2D(tShade, q).rgb * 0.2; for (int i = 0; i < 8; i++) { float a = float(i) * 2.39996; sh += texture2D(tShade, q + vec2(cos(a), sin(a)) * sqrt(float(i) + 0.8) * uSoft).rgb * 0.1; }
              open = 1.0 - clamp(sh * uGain, 0.0, 1.0) * (1.0 - smoothstep(0.85, 1.0, max(e.x, e.y)));
            }
            if (vWn.y > 0.5) open *= 1.0 - clamp(texture2D(tStill, vW.xz / uStill * 0.5 + 0.5).rgb * uStillGain, 0.0, 1.0);
            // The soft boxes hang over the middle of the bench.
            float pool = 1.0 / pow(1.0 + dot(vW.xz, vW.xz) * ${POOL}, 1.6);
            reflectedLight.indirectDiffuse *= open * pool;
            // A polariser in front of the lens takes most of the haze off the vinyl and the oil.
            reflectedLight.indirectSpecular *= open * mix(pool, 1.0, 0.3) * ${print ? '0.42' : '0.6'};
          }`);
    };
    m.customProgramCacheKey = () => `showroom-bench-${print ? 1 : 0}`;
    return m;
  }

  private bench(shadow: ContactShadow): void {
    const g = new Geo(), e = this.engine;
    g.at([0, (-MAT.h - BENCH.h / 2) * 1000, 0], () => g.box(BENCH.w * 1000, BENCH.h * 1000, BENCH.l * 1000, 3));
    const top = new THREE.Mesh(this.own(g.toBufferGeometry()), this.own(e.materials.patch(this.lit(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.55 }), shadow, false))));
    const mg = new Geo();
    mg.plate(new Build(computeLayout(PRESETS[0]!), 1, null as never).shape('mat', rbox(0, 0, MAT.w * 500, MAT.l * 500, 9), [-MAT.w * 510, -MAT.l * 510, MAT.w * 510, MAT.l * 510]), -MAT.h * 1000, 0, 0.5);
    const mat = new THREE.Mesh(this.own(mg.toBufferGeometry()), this.own(e.materials.patch(this.lit(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 }), shadow, true))));
    this.root.add(top, mat);
  }

  /** Spares and tools. They reuse the part builders, so the battery on the bench is one that can be bought in the garage. */
  private tools(): THREE.Mesh {
    const atlas = this.own(new Atlas(1024, 0.5)), u = makeUniforms(), out = new Geo();
    u.dAtlas.value = atlas.texture;
    const place = (g: Geo, p: V3, yaw: number, tiltX = 0, tiltZ = 0) => out.append(g, new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX, yaw, tiltZ, 'YXZ')), new THREE.Vector3(1, 1, 1)));
    const by = -MAT.h * 1000;

    // Batteries: two lying, one leaning
    const pack = (preset: string): { g: Geo; h: number } => {
      const l = computeLayout(PRESETS.find((p) => p.id === preset)!), b = new Build({ ...l, battery_: { ...l.battery_, pos: [0, l.battery_.size[1] / 2, 0] }, topPlateY: 5, topPlateTop: 5, width: 40, zBack: l.battery_.size[2] / 2 + 20 }, 1, atlas);
      buildBattery(b);
      return { g: b.groups.get('battery')!.geo, h: l.battery_.size[1] };
    };
    const a = pack('race-5'), c = pack('trainer-5'), d = pack('cine-35');
    place(a.g, [-505, by, 190], 0.5); place(c.g, [-565, by, 95], 1.9); place(d.g, [-520, by + a.h, 180], 0.2);

    // A fan of propellers and two loose motors
    [['bando-4s', -0.4], ['race-5', 0.3], ['spec-race', 1.1], ['poyraz-6', 0.8]].forEach(([id, yaw], i) => { const l = computeLayout(PRESETS.find((p) => p.id === id)!); place(propGeo(l, i % 2 ? 1 : -1, 1), [430 + i * 14, by + 8 + i * 9, 250 - i * 10], yaw as number); });
    for (const [id, x, z, up] of [['punch-8s', 505, 40, 1], ['spec-race', 455, 80, 0]] as const) {
      const l = computeLayout(PRESETS.find((p) => p.id === id)!), b = new Build(l, 1, atlas), m = new Geo();
      m.append(motorStator(b)); m.append(motorBell(b));
      place(m, [x, by + (up ? 0 : l.motorDim.od / 2), z], 0.6, up ? 0 : Math.PI / 2);
    }

    // Hex drivers in a printed stand
    const st = new Geo(), colors = ['#d9542b', '#2f7f93', '#e8b52b', '#7c5bd6'];
    st.s = surf('#26282d', 0.66, 0, PAT.print); st.at([0, 16, 0], () => st.box(128, 32, 34, 2));
    colors.forEach((col, i) => st.at([-45 + i * 30, 32, 0], () => {
      st.s = surf('#c8cbd0', 0.25, 1); st.lathe([[1.4, -8], [1.4, 42], [3.4, 44]], 10);
      st.s = surf(col, 0.3, 1, PAT.turned); st.lathe([[3.4, 44], [6.2, 47], [6.2, 60], [5.2, 64], [5.2, 104], [6.4, 110], [6.4, 118], [4.4, 121], [0, 121]], 22);
      st.s = surf('#1a1b1e', 0.5); for (let k = 0; k < 6; k++) st.lathe([[5.4, 68 + k * 6], [5.75, 69.5 + k * 6], [5.75, 71 + k * 6], [5.4, 72.5 + k * 6]], 18);
      st.s = surf('#d8dade', 0.3, 1); st.lathe([[3.2, 121], [3.2, 124], [0, 124]], 14);
    }));
    place(st, [655, by, 395], 0.55);

    // Side cutters
    const cu = new Geo();
    cu.s = surf('#b4202a', 0.42, 0, PAT.grain, 0.3);
    for (const s of [-1, 1]) cu.tube([[s * 4, 5, -6], [s * 15, 5.5, 22], [s * 19, 5.5, 55], [s * 14, 5, 96]], (t) => 4.4 + 2.2 * Math.sin(Math.min(1, t * 1.2) * Math.PI), 12, 22, true);
    cu.s = surf('#9b9ea3', 0.34, 1, PAT.brushed);
    for (const s of [-1, 1]) cu.tube([[s * 5, 5, 0], [s * 7, 5, -10], [s * 3.4, 5, -24], [s * 0.7, 5, -34]], (t) => 5.6 - 3.8 * t, 10, 14, true);
    cu.at([0, 0, -4], () => cu.cyl(7, 11, 20, 1));
    place(cu, [250, by, -330], 2.2);

    // Solder on a reel, iron in its stand
    const so = new Geo();
    so.s = surf('#1f4f9c', 0.4, 0, PAT.plain, 0.3); for (const s of [0, 1]) so.lathe([[8, s * 34], [30, s * 34], [30, s * 34 + 2.4], [8, s * 34 + 2.4], [8, s * 34]], 34);
    so.s = surf('#c4c6c9', 0.3, 1, PAT.copper); so.lathe([[22, 2.4], [23, 18], [22, 34]], 34);
    place(so, [-330, by, 392], 0);
    const ir = new Geo();
    ir.s = surf('#2a2c31', 0.4, 1); ir.at([0, 0, 0], () => ir.box(92, 9, 70, 2));
    ir.s = surf('#b9bcc1', 0.3, 1);
    const coil: V3[] = []; for (let i = 0; i <= 60; i++) { const t = i / 60, an = t * Math.PI * 14; coil.push([Math.cos(an) * (15 - 4 * t), 38 + Math.sin(an) * (15 - 4 * t) * 0.9 - t * 18, 40 - t * 78]); }
    ir.tube(coil, 1.2, 6, 260);
    ir.s = surf('#23479a', 0.46, 0, PAT.grain, 0.2); ir.tube([[0, 48, 62], [0, 66, 110], [0, 88, 168]], (t) => 8.4 + 2.2 * Math.sin(t * 9) * (1 - t) * 0.5 - t * 1.5, 16, 24, true);
    ir.s = surf('#17181b', 0.6); ir.tube([[0, 88, 168], [4, 92, 205], [60, 30, 260], [190, 4, 250], [330, 4, 160]], 2.6, 8, 40);
    ir.s = surf('#c8cbd0', 0.24, 1); ir.tube([[0, 48, 62], [0, 40, 40], [0, 26, -2]], (t) => 3.4 - 2.2 * t * t, 10, 10, true);
    place(ir, [-640, by, 330], 2.5);

    // Tray with screws
    const tr = new Geo(), r = rng(12);
    tr.s = surf('#4c5056', 0.42, 1, PAT.brushed); tr.lathe([[0, 0], [44, 0], [52, 12], [53.5, 12], [45, -1.4], [0, -1.4]].map(([x, y]) => [x!, y! + 2]), 48);
    for (let i = 0; i < 46; i++) { const an = r() * 6.28, q = Math.sqrt(r()) * 36; tr.s = r() > 0.4 ? surf('#1b1c1f', 0.32, 1) : surf('#c2a254', 0.3, 1); tr.put([Math.cos(an) * q, 3.4 + r() * 3, Math.sin(an) * q], [80 + r() * 20, r() * 360, 0], () => { tr.cyl(1.4, 7 + r() * 5, 7); tr.cyl(2.8, 1.7, 9); }); }
    place(tr, [-250, by, -400], 0);

    this.radio(out, by);
    this.mug(out, by);
    const uv = plaque(atlas, 'mat', 150, 26, { base: '#000000', ink: '#ffffff', big: 'AIRMODE', small: 'BUILD MAT  92 x 62' });
    this.brand.tBrand.value = atlas.texture; this.brand.uBrand.value.set(...uv);

    atlas.texture.needsUpdate = true;
    const material = airframeMaterial(u, false);
    material.defines = { ...material.defines, DRONE_POOL: POOL };
    const mesh = new THREE.Mesh(this.own(out.toBufferGeometry()), this.own(this.engine.materials.patch(material)));
    this.root.add(mesh);
    return mesh;
  }

  private radio(out: Geo, by: number): void {
    const g = new Geo(), body = surf('#1b1d21', 0.44, 0, PAT.grain, 0.25);
    g.s = body;
    const L0 = new Build(computeLayout(PRESETS[0]!), 1, null as never);
    const f = union(26, rbox(0, 0, 74, 46, 22), taper(-66, 14, -78, 70, 24, 19), taper(66, 14, 78, 70, 24, 19));
    g.plate(L0.shape('radio', f, [-110, -60, 110, 100]), 0, 40, 6, body, 0, false);
    for (const s of [-1, 1]) g.at([s * 46, 40, -4], () => {
      g.s = surf('#2a2d33', 0.3, 1, PAT.turned); g.ring(17, 23, 3, 40, 1);
      g.s = surf('#0c0d0f', 0.6); g.lathe([[17, 1], [10, -5], [0, -6]].reverse() as [number, number][], 30);
      g.s = surf('#c9ccd1', 0.25, 1, PAT.turned); g.put([0, -5, 0], [s * 8, 0, s * -6], () => { g.lathe([[2, 0], [2, 20], [3.6, 21], [3.6, 27], [2.6, 29], [0, 28.4]], 18); });
    });
    g.s = surf('#ffffff', 0.12, 0, PAT.glow); let v = g.nv;
    g.s = surf([0.02, 0.12, 0.13], 0.12, 0, PAT.glow, 1); v = g.nv; g.at([0, 40.5, 24], () => g.box(46, 0.8, 26)); g.setUv(v, -1, 0);
    g.s = surf('#8f939a', 0.3, 1); for (const s of [-1, 1]) for (const k of [0, 1]) g.put([s * (66 + k * 14), 40, -34 + k * 4], [-18, 0, 0], () => { g.cyl(3.4, 3, 12, 0.5); g.lathe([[1.2, 3], [2.1, 14], [0, 15]], 10); });
    g.s = surf('#d9542b', 0.4); g.at([0, 40, -33], () => g.cyl(5, 2.4, 18, 0.7));
    g.s = surf('#141518', 0.5); g.put([0, 26, -44], [-62, 0, 0], () => { g.cyl(4.6, 18, 14, 1); g.at([0, 18, 0], () => g.box(12, 68, 9, 3)); });
    out.append(g, new THREE.Matrix4().compose(new THREE.Vector3(560, by, -330), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -0.5, 0)), new THREE.Vector3(1, 1, 1)));
  }
  private mug(out: Geo, by: number): void {
    const g = new Geo();
    g.s = surf('#23434c', 0.22, 0, PAT.plain, 0.9);
    g.lathe([[0, 0], [38, 0], [41, 4], [41, 92], [39.6, 94], [38, 92], [38, 10], [0, 8]], 56);
    g.tube([[40, 76, 0], [62, 76, 0], [70, 58, 0], [64, 34, 0], [40, 24, 0]], 5.4, 12, 30);
    g.s = surf('#1d0f08', 0.08); g.at([0, 74, 0], () => g.lathe([[38, 0], [0, 0.01]], 40));
    out.append(g, new THREE.Matrix4().makeTranslation(-800, by, -260).multiply(new THREE.Matrix4().makeRotationY(2.3)));
  }

  // ── The room: flat colours and lamps, seen as a blur
  private room(): void {
    const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], r = rng(77), c = new THREE.Color();
    /** `glow` > 0 turns the colour into the radiance of a lamp. */
    const box = (x: number, y: number, z: number, w: number, h: number, l: number, color: string, glow = 0, yaw = 0) => {
      c.set(color);
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      for (const [nx, ny, nz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as V3[]) {
        const b = pos.length / 3, u: V3 = nx ? [0, 1, 0] : [1, 0, 0], v: V3 = nx ? [0, 0, 1] : ny ? [0, 0, 1] : [0, 1, 0];
        for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const px = (nx + u[0] * s! + v[0] * t!) * w / 2, py = (ny + u[1] * s! + v[1] * t!) * h / 2, pz = (nz + u[2] * s! + v[2] * t!) * l / 2;
          pos.push(x + px * cy + pz * sy, y + py, z - px * sy + pz * cy); nor.push(nx * cy + nz * sy, ny, -nx * sy + nz * cy); col.push(c.r, c.g, c.b, glow);
        }
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
    };
    const F = -0.92, X = 3.3, Z = 3.0, T = 1.95;
    // Shell: painted walls, dark concrete floor
    box(0, F - 0.05, 0, 2 * X, 0.1, 2 * Z, '#3a3835'); box(0, T + 0.05, 0, 2 * X, 0.1, 2 * Z, '#4a4844');
    box(X + 0.05, 0.5, 0, 0.1, 3, 2 * Z, '#4d4a45'); box(-X - 0.05, 0.5, 0, 0.1, 3, 2 * Z, '#3e4a50'); box(0, 0.5, Z + 0.05, 2 * X, 3, 0.1, '#4c4a48'); box(0, 0.5, -Z - 0.05, 2 * X, 3, 0.1, '#46423e');
    // Mostly dark plastic and cardboard, colour stays the exception.
    const bins = ['#2a2d32', '#1d2024', '#34383e', '#8f7754', '#a48c67', '#6f5d44', '#24272c', '#9c978c', '#4b5159', '#7a6548', '#8e4a2c', '#2c5560', '#1a1d20', '#a08443'];
    const shelf = (x: number, z: number, w: number, yaw: number, levels: number, y0: number, warm: boolean) => {
      const cy = Math.cos(yaw), sy = Math.sin(yaw), at = (u: number, d: number): [number, number] => [x + u * cy + d * sy, z - u * sy + d * cy];
      for (let k = 0; k <= levels; k++) {
        const y = y0 + k * 0.44, [sx, sz] = at(0, 0);
        box(sx, y, sz, w, 0.03, 0.38, '#6d5338', 0, yaw);
        if (k === levels) break;
        if (warm) { const [lx, lz] = at(0, 0.18); box(lx, y + 0.41, lz, w * 0.96, 0.011, 0.014, '#ffa95c', 2.6, yaw); }
        for (let u = -w / 2 + 0.05; u < w / 2 - 0.12;) {
          const bw = 0.045 + r() * r() * 0.24, [px, pz] = at(u + bw / 2, (r() - 0.5) * 0.1);
          // Stacks of small boxes, each with a paper label
          for (let top = y + 0.015, n = 1 + Math.floor(r() * 3); n > 0 && r() > 0.1; n--) {
            const bh = 0.05 + r() * 0.13; if (top + bh > y + 0.37) break;
            const lean = yaw + (r() - 0.5) * 0.12, deep = 0.16 + r() * 0.12;
            box(px, top + bh / 2, pz, bw * 0.93, bh, deep, bins[Math.floor(r() * bins.length)]!, 0, lean);
            if (r() > 0.45) { const [fx, fz] = at(u + bw / 2, deep / 2 + 0.055); box(fx, top + bh * 0.5, fz, bw * 0.4, bh * 0.28, 0.004, '#cfccc2', 0, yaw); }
            top += bh;
          }
          if (r() > 0.9) { const [qx, qz] = at(u + bw / 2, 0.18); box(qx, y + 0.05, qz, 0.008, 0.008, 0.008, r() > 0.5 ? '#40ff9a' : '#ff5030', 7, yaw); }
          u += bw + 0.01;
        }
      }
      for (const s of [-1, 1]) { const [px, pz] = at(s * w / 2, 0); box(px, y0 + levels * 0.22, pz, 0.035, levels * 0.44, 0.38, '#1f2226', 0, yaw); }
    };
    // Behind the drone as seen from its nose: the long wall of spares
    shelf(-1.35, Z - 0.22, 2.2, Math.PI, 5, F + 0.12, true); shelf(1.3, Z - 0.22, 1.9, Math.PI, 5, F + 0.12, true);
    shelf(-X + 0.22, -1.2, 2.0, Math.PI / 2, 5, F + 0.12, false);
    // Window with the evening outside
    for (const k of [0, 1, 2]) for (const j of [0, 1]) box(X - 0.02, 0.35 + j * 0.62, 0.5 + k * 0.66, 0.02, 0.58, 0.62, j ? '#5f8fd0' : '#d59a78', j ? 0.85 : 0.75);
    box(X - 0.03, -0.02, 1.16, 0.14, 0.05, 2.2, '#c9c4ba');
    // Desk with two screens
    box(X - 0.42, F + 0.74, -1.5, 0.8, 0.04, 1.9, '#5a4632'); box(X - 0.42, F + 0.36, -2.3, 0.7, 0.7, 0.4, '#24272c');
    for (const s of [0, 1]) {
      const z = -1.85 + s * 0.68, y = F + 1.14;
      box(X - 0.36, y, z, 0.03, 0.38, 0.62, '#0c0e11'); box(X - 0.378, y, z, 0.004, 0.35, 0.59, '#0f2b33', 0.6);
      for (let i = 0; i < 9; i++) box(X - 0.382, y + 0.12 - i * 0.03, z - 0.04 + (r() - 0.5) * 0.2, 0.003, 0.010, 0.12 + r() * 0.3, ['#36e0c8', '#ff7a3a', '#e9edf0'][i % 3]!, 1.7);
    }
    box(X - 0.7, F + 0.3, -1.4, 0.45, 0.08, 0.45, '#17181b', 0, 0.4); box(X - 0.9, F + 0.72, -1.35, 0.08, 0.7, 0.45, '#17181b', 0, 0.4);
    // Pegboard with tools at the nose side
    box(0.2, 0.42, -Z + 0.03, 2.4, 1.1, 0.03, '#9a7b52');
    for (let i = 0; i < 26; i++) { const x = -0.86 + (i % 13) * 0.18, y = 0.68 - Math.floor(i / 13) * 0.46, h = 0.12 + r() * 0.24; box(x, y - h / 2, -Z + 0.08, 0.02 + r() * 0.05, h, 0.03, ['#b4b8bd', '#1c1e22', '#c4322a', '#d9a02a', '#2b6fb0'][Math.floor(r() * 5)]!); }
    box(0.2, F + 0.86, -Z + 0.3, 2.8, 0.05, 0.6, '#6d5338'); box(-0.9, F + 1.02, -Z + 0.3, 0.42, 0.26, 0.3, '#c4582c'); box(-0.3, F + 0.98, -Z + 0.32, 0.3, 0.18, 0.24, '#30343a'); box(0.9, F + 1.08, -Z + 0.3, 0.34, 0.38, 0.34, '#d8d6d0');
    box(-X + 0.35, F + 0.45, 1.9, 0.6, 0.9, 0.5, '#a3312a'); box(-X + 0.35, F + 1.0, 1.9, 0.5, 0.16, 0.4, '#30343a');
    // Bulbs on a cable and a few work lamps: these become the discs of light
    for (let i = 0; i < 11; i++) { const t = i / 10, x = -2.9 + t * 5.8, y = 0.34 - Math.sin((t * 3 % 1) * Math.PI) * 0.15; box(x, y, Z - 0.55 - 0.2 * Math.sin(t * 5), 0.026, 0.032, 0.026, '#ffb469', 34); }
    for (let i = 0; i < 7; i++) { const t = i / 6; box(-X + 0.6, 0.34 - Math.sin((t * 2 % 1) * Math.PI) * 0.15, -2.5 + t * 4.2, 0.026, 0.032, 0.026, '#ffb469', 34); }
    box(1.9, 0.2, -Z + 0.4, 0.09, 0.05, 0.09, '#ffd9a8', 16); box(-1.6, 1.1, -Z + 0.35, 0.5, 0.02, 0.05, '#dfeaff', 9);

    const g = this.own(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx);
    const m = this.own(new THREE.ShaderMaterial({
      name: 'ShowroomRoom', side: THREE.DoubleSide, uniforms: { uLevel: this.level },
      vertexShader: 'attribute vec4 color; varying vec4 vC; varying vec3 vP; varying vec3 vN; void main() { vC = color; vP = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec4 vC; varying vec3 vP; varying vec3 vN; uniform float uLevel;
        ${HDR_GLSL}
        vec3 lamp(vec3 p, vec3 c, float soft) { vec3 d = p - vP; float r2 = dot(d, d) + soft; return c * (0.25 + 0.75 * max(dot(normalize(d), vN), 0.0)) / r2; }
        void main() {
          vec3 e = vec3(0.045, 0.05, 0.062);
          // Spill of the soft boxes, the warm cable, the desk and the window
          e += lamp(vec3(0.0, 0.7, 0.0), vec3(0.42, 0.40, 0.37), 0.7) + lamp(vec3(-1.6, 0.4, 2.1), vec3(0.55, 0.30, 0.13), 0.25) + lamp(vec3(1.7, 0.4, 2.1), vec3(0.50, 0.28, 0.12), 0.25)
             + lamp(vec3(-2.5, 0.4, -0.4), vec3(0.42, 0.24, 0.11), 0.3) + lamp(vec3(2.6, 0.3, -1.5), vec3(0.05, 0.16, 0.16), 0.2) + lamp(vec3(2.9, 0.6, 1.1), vec3(0.16, 0.24, 0.42), 0.4)
             + lamp(vec3(1.9, 0.2, -2.4), vec3(0.45, 0.33, 0.19), 0.1) + lamp(vec3(-1.6, 1.0, -2.5), vec3(0.24, 0.28, 0.33), 0.15);
          vec3 c = vC.a > 0.0 ? vC.rgb * vC.a : vC.rgb * e;
          gl_FragColor = vec4(amEncode(c * uLevel), 0.0);
        }`,
    }));
    this.root.add(new THREE.Mesh(g, m));
  }

  dispose(): void { this.root.removeFromParent(); for (const o of this.owned) o.dispose(); }
}

/** Cutting mat: vinyl with a printed grid in millimetres. Lines are filtered analytically, so they stay crisp from a hand's width and calm from far. */
const MAT_PRINT = /* glsl */ `
float matRough = 0.6; uniform sampler2D tBrand; uniform vec4 uBrand;
float mLine(float x, float period, float half_, float fw) { float d = abs(fract(x / period + 0.5) - 0.5) * period; return clamp((half_ - d) / max(fw, 0.02) + 0.5, 0.0, 1.0) * min(1.0, 2.0 * half_ / max(fw, 2.0 * half_)); }
void surfacePrint(inout vec3 c) {
  vec2 p = vW.xz * 1000.0; vec2 fw = fwidth(p); float f = max(fw.x, fw.y);
  vec2 lim = vec2(440.0, 290.0);
  float inside = step(abs(p.x), lim.x + 0.3) * step(abs(p.y), lim.y + 0.3);
  float fine = max(mLine(p.x, 10.0, 0.11, f), mLine(p.y, 10.0, 0.11, f)), bold = max(mLine(p.x, 50.0, 0.22, f), mLine(p.y, 50.0, 0.22, f));
  float edge = max(clamp((0.6 - abs(abs(p.x) - lim.x)) / f + 0.5, 0.0, 1.0) * step(abs(p.y), lim.y + 0.6), clamp((0.6 - abs(abs(p.y) - lim.y)) / f + 0.5, 0.0, 1.0) * step(abs(p.x), lim.x + 0.6));
  // Protractor circles around the middle, where the drone stands
  float r = length(p), fr = f * 1.1; float ring = clamp((0.2 - abs(r - 150.0)) / fr + 0.5, 0.0, 1.0) + clamp((0.2 - abs(r - 250.0)) / fr + 0.5, 0.0, 1.0);
  float a = atan(p.y, p.x) * 57.29578; float tick = step(abs(r - 256.0), mod(a + 0.25, 45.0) < 0.5 ? 9.0 : 4.0) * mLine(a, 5.0, 0.055 * 57.3 / 14.0, f / max(r, 1.0) * 57.3) * step(250.0, r);
  float ink = max(max(fine * 0.34, bold * 0.62), max(edge, max(ring, tick) * 0.9)) * inside;
  // Brand field in the corner next to the nose, readable from there
  vec2 bq = (p - vec2(-250.0, -262.0)) / vec2(-150.0, 26.0) + 0.5; vec2 bc = clamp(bq, 0.0, 1.0);
  float bin = step(abs(bq.x - 0.5), 0.52) * step(abs(bq.y - 0.5), 0.62);
  ink = mix(ink, texture2D(tBrand, mix(uBrand.xy, uBrand.zw, bc)).r * 0.8, bin);
  float n = mNoise(p * 0.045) * 0.6 + mNoise(p * 0.21) * 0.4, grain = mNoise(p * 2.6);
  // Old cuts healed into thin pale lines
  float cutv = 0.0;
  for (int i = 0; i < 5; i++) { float k = float(i); vec2 o = vec2(mHash(vec2(k, 3.0)) - 0.5, mHash(vec2(k, 7.0)) - 0.5) * vec2(760.0, 480.0); float an = mHash(vec2(k, 11.0)) * 3.1416; vec2 q = p - o; float u = q.x * cos(an) + q.y * sin(an), v = -q.x * sin(an) + q.y * cos(an) + sin(u * 0.01) * 3.0; cutv = max(cutv, clamp((0.09 - abs(v)) / f + 0.5, 0.0, 1.0) * (1.0 - smoothstep(30.0, 95.0, abs(u)))); }
  vec3 base = mix(vec3(0.0095, 0.0125, 0.0145), vec3(0.0165, 0.0205, 0.0225), n) * (0.9 + 0.2 * grain * (1.0 - smoothstep(0.1, 0.5, f)));
  c = mix(base, vec3(0.27, 0.32, 0.34), ink * (0.62 + 0.38 * smoothstep(0.25, 0.6, n)) * 0.8);
  c = mix(c, vec3(0.075, 0.082, 0.085), cutv * 0.55);
  matRough = clamp(0.60 + 0.18 * n + 0.08 * (grain - 0.5) - 0.08 * ink, 0.2, 1.0);
}
`;
const NOISE = /* glsl */ `
float mHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float mNoise(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(mHash(i), mHash(i + vec2(1, 0)), f.x), mix(mHash(i + vec2(0, 1)), mHash(i + vec2(1, 1)), f.x), f.y); }
`;
/** Oiled walnut boards, glued along the long side of the bench. */
const WOOD_PRINT = /* glsl */ `
float matRough = 0.5;
void surfacePrint(inout vec3 c) {
  vec2 p = vW.xz * 1000.0; if (abs(vWn.y) < 0.5) p = vec2(vW.x + vW.z, vW.y) * 1000.0;
  float f = length(fwidth(p)), row = floor(p.y / 142.0), seam = abs(fract(p.y / 142.0) - 0.5) * 142.0; seam = 71.0 - seam;
  vec2 q = p + vec2(mHash(vec2(row, 5.0)) * 900.0, mHash(vec2(row, 9.0)) * 300.0);
  // Year rings cut at a flat angle: long arches that lean on slow noise.
  float warp = mNoise(q * vec2(0.0021, 0.012)) * 46.0 + mNoise(q * vec2(0.007, 0.035)) * 9.0;
  float ring = fract((q.y + warp) * 0.062); ring = smoothstep(0.0, 0.7, ring) * (1.0 - smoothstep(0.86, 1.0, ring));
  float fibre = mNoise(q * vec2(0.03, 1.7)) * 0.55 + mNoise(q * vec2(0.11, 5.1)) * 0.45 * (1.0 - smoothstep(0.1, 0.3, f));
  float pore = smoothstep(0.80, 0.94, mNoise(q * vec2(0.06, 2.9))) * (1.0 - smoothstep(0.15, 0.5, f));
  float tone = mHash(vec2(row, 2.0));
  c = mix(vec3(0.050, 0.026, 0.0145), vec3(0.150, 0.082, 0.045), ring * 0.55 + fibre * 0.45) * (0.72 + 0.5 * tone);
  c *= (1.0 - 0.55 * pore) * (1.0 - 0.7 * clamp((0.35 - seam) / max(f, 0.05) + 0.5, 0.0, 1.0));
  float stain = mNoise(p * 0.012) * 0.6 + mNoise(p * 0.05) * 0.4;
  c *= 0.74 + 0.22 * stain;
  matRough = clamp(0.40 + 0.22 * fibre + 0.16 * stain + 0.2 * pore, 0.2, 1.0);
}
`;
