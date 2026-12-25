// Twig cards: leaves and needles cut from photographs are arranged in 3D on generated twigs and rendered into a small atlas per species.
import * as THREE from 'three';
import { ATLAS_SIZE, GROUND_SPRITES, LEAF_SPRITES, type GroundSprite, type LeafSprite, type Sprite } from './atlas/sprites';
import { atlasTarget, bake, drawAtlas, sprites } from './bake';
import type { CellRect } from './mesh';
import { Rng, clamp, lerp } from './rand';
import { type V3, add, cross, norm, sub } from './skeleton';

export type Rgb = [number, number, number];
export interface LeafLook { sprite: LeafSprite | GroundSprite; weight: number; tint?: Rgb }

/** Collects the triangles of one atlas. Positions are atlas coordinates 0..1, z decides what covers what. */
export class TwigSheet {
  private readonly p: number[] = []; private readonly uv: number[] = []; private readonly n: number[] = []; private readonly t: number[] = []; private readonly c: number[] = []; private readonly r: number[] = []; private readonly index: number[] = [];
  private rect: [number, number, number, number] = [0, 0, 1, 1];
  private scale: [number, number] = [1, 1];
  constructor(readonly source: 'leaf' | 'ground', readonly cols: number, readonly rows: number) {}

  /** Selects a cell that shows `w` x `h` metres, the origin is the middle of its lower edge. */
  cell(i: number, w: number, h: number): void {
    const cw = 1 / this.cols, ch = 1 / this.rows;
    this.rect = [(i % this.cols) * cw, Math.floor(i / this.cols) * ch, cw, ch];
    this.scale = [cw / w, ch / h];
  }
  private vertex(q: V3, uv: [number, number], n: V3, t: V3, c: Rgb, kind: number): number {
    const [x, y, w] = this.rect;
    this.p.push(x + w * 0.5 + q[0] * this.scale[0], y + q[1] * this.scale[1], clamp(0.5 + q[2] * 0.8, 0.01, 0.99));
    this.uv.push(uv[0], uv[1]); this.n.push(...n); this.t.push(...t); this.c.push(c[0], c[1], c[2], kind); this.r.push(...this.rect);
    return this.p.length / 3 - 1;
  }

  /** One photographed leaf, folded along its midrib and bent towards the tip. */
  leaf(id: LeafSprite | GroundSprite, at: V3, dir: V3, side: V3, length: number, tint: Rgb, o: { fold?: number; curl?: number; trans?: number; lobes?: number; width?: number } = {}): void {
    const s: Sprite = this.source === 'leaf' ? LEAF_SPRITES[id as LeafSprite] : GROUND_SPRITES[id as GroundSprite];
    const [sx, sy, sw, sh, ox, oy, len] = s;
    const k = length / len;
    const d = norm(dir);
    const e = norm(sub(side, [d[0] * (side[0] * d[0] + side[1] * d[1] + side[2] * d[2]), d[1] * (side[0] * d[0] + side[1] * d[1] + side[2] * d[2]), d[2] * (side[0] * d[0] + side[1] * d[1] + side[2] * d[2])]));
    let n = cross(e, d);
    if (n[2] < 0) n = [-n[0], -n[1], -n[2]];
    const fold = o.fold ?? 0.25, curl = o.curl ?? 0.12;
    const rows = o.lobes ? 18 : 3;
    const uv = (u: number, v: number): [number, number] => [(sx + u + ox) / ATLAS_SIZE, (sy + sh - (v + oy)) / ATLAS_SIZE];
    const trans = o.trans ?? 1;
    const start = this.p.length / 3;
    for (let j = 0; j < rows; j++) {
      const t = j / (rows - 1);
      const v = -oy + sh * t;
      let l = -ox, r = sw - ox;
      if (o.lobes) {
        // rounded lobes, widest above the middle: the outline of an oak leaf cut out of the photograph of another one
        const w = Math.min(ox, sw - ox) * 0.96 * Math.pow(Math.sin(Math.PI * Math.pow(clamp(t, 0.004, 0.997), 1.35)), 0.62);
        const wave = (q: number) => 0.68 + 0.32 * Math.pow(Math.abs(Math.sin(Math.PI * (t * o.lobes! + q))), 0.7);
        l = -w * wave(0); r = w * wave(0.42);
        if (t < 0.1) { l = Math.max(l, -sw * 0.022); r = Math.min(r, sw * 0.022); }
      }
      const bend = curl * (v * k) * (v / len);
      for (const u of [l, 0, r]) {
        const lift = Math.abs(u) * k * fold;
        const q = add(add(add(at, d, v * k), e, u * k * (o.width ?? 1)), n, lift - bend);
        const tilt = u === 0 ? 0 : -Math.sign(u) * fold;
        const nn = norm(add(add(n, e, tilt), d, (2 * curl * v) / len));
        this.vertex(q, uv(u, v), nn, e, tint, 1 + trans);
      }
      if (j) { const b = start + j * 3; this.index.push(b - 3, b - 2, b, b - 2, b + 1, b, b - 2, b - 1, b + 1, b - 1, b + 2, b + 1); }
    }
  }

  /** Round stem or needle along a polyline. */
  stem(pts: V3[], r0: number, r1: number, color: Rgb, trans = 0, root = 1): void {
    const start = this.p.length / 3;
    pts.forEach((p, i) => {
      const d = norm(sub(pts[Math.min(i + 1, pts.length - 1)]!, pts[Math.max(0, i - 1)]!));
      const e = norm([d[1], -d[0], 0]);
      const r = lerp(r0, r1, i / (pts.length - 1)), k = lerp(root, 1, i / (pts.length - 1)), c: Rgb = [color[0] * k, color[1] * k, color[2] * k];
      this.vertex(add(p, e, -r), [-1, 0], [0, 0, 1], e, c, trans);
      this.vertex(add(p, e, r), [1, 0], [0, 0, 1], e, c, trans);
      if (i) { const b = start + i * 2; this.index.push(b - 2, b - 1, b, b - 1, b + 1, b); }
    });
  }

  /** Painted narrow leaf with a keel, widest before the middle. `r` is half its width. */
  strip(pts: V3[], r: number, color: Rgb, trans: number, root: number): void {
    const start = this.p.length / 3, n = pts.length - 1;
    pts.forEach((p, i) => {
      const t = i / n, d = norm(sub(pts[Math.min(i + 1, n)]!, pts[Math.max(0, i - 1)]!)), e = norm([d[1], -d[0], 0]);
      const w = r * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 1.25 + 0.12))) * (t > 0.7 ? Math.max(0.04, (1 - t) / 0.3) : 1), k = lerp(root, 1, Math.min(1, t * 2));
      const c: Rgb = [color[0] * k, color[1] * k, color[2] * k], dark: Rgb = [c[0] * 0.72, c[1] * 0.74, c[2] * 0.7];
      this.vertex(add(p, e, -w), [-0.6, 0], [0, 0, 1], e, c, trans);
      this.vertex(p, [0, 0], [0, 0, 1], e, dark, trans);
      this.vertex(add(p, e, w), [0.6, 0], [0, 0, 1], e, c, trans);
      if (i) { const b = start + i * 3; this.index.push(b - 3, b - 2, b, b - 2, b + 1, b, b - 2, b - 1, b + 1, b - 1, b + 2, b + 1); }
    });
  }

  /** A photographed blade laid along a curved line. `r` is half its width at the widest point. */
  blade(id: LeafSprite | GroundSprite, pts: V3[], r: number, tint: Rgb, o: { trans?: number; dark?: number } = {}): void {
    const [sx, sy, sw, sh, ox] = this.source === 'leaf' ? LEAF_SPRITES[id as LeafSprite] : GROUND_SPRITES[id as GroundSprite];
    const n = pts.length - 1, start = this.p.length / 3;
    pts.forEach((p, i) => {
      const t = i / n;
      const d = norm(sub(pts[Math.min(i + 1, n)]!, pts[Math.max(0, i - 1)]!));
      const e = norm([d[1], -d[0], 0]);
      const k = lerp(o.dark ?? 0.62, 1, clamp(t * 1.8, 0, 1));
      const c: Rgb = [tint[0] * k, tint[1] * k, tint[2] * k];
      for (const q of [-1, 0, 1]) {
        const u = q < 0 ? 0 : q > 0 ? sw : ox;
        this.vertex(add(p, e, r * q), [(sx + clamp(u, 0, sw)) / ATLAS_SIZE, (sy + sh * (1 - t)) / ATLAS_SIZE], norm([e[0] * q * 0.55, e[1] * q * 0.55, 1]), e, c, 1 + (o.trans ?? 0.8));
      }
      if (i) { const b = start + i * 3; this.index.push(b - 3, b - 2, b, b - 2, b + 1, b, b - 2, b - 1, b + 1, b - 1, b + 2, b + 1); }
    });
  }

  /** Painted petals around a centre, seen under `tilt` (1 = from the front, 0 = from the side). */
  flower(at: V3, r: number, petals: number, width: number, color: Rgb, heart: Rgb, heartSize: number, tilt: number, turn: number, rng: Rng, layers = 1): void {
    const flat = (a: number, l: number, z: number): V3 => { const x = Math.cos(a) * l, y = Math.sin(a) * l * tilt; return [at[0] + x * Math.cos(turn) - y * Math.sin(turn), at[1] + x * Math.sin(turn) + y * Math.cos(turn), at[2] + z]; };
    for (let j = 0; j < layers; j++) for (let i = 0; i < petals; i++) {
      const a = ((i + j * 0.5) / petals) * Math.PI * 2 + rng.spread(0.1), l = r * rng.range(0.86, 1.06) * (1 - j * 0.16);
      const k = rng.range(0.82, 1.08);
      const c: Rgb = [color[0] * k, color[1] * k, color[2] * k], root: Rgb = [c[0] * 0.72, c[1] * 0.66, c[2] * 0.6];
      const w = (width * Math.PI) / petals, n: V3 = norm([Math.cos(a) * 0.35, Math.sin(a) * 0.35, 1]);
      const start = this.p.length / 3, z = 0.004 * j + rng.next() * 0.003;
      const ring: [number, number, Rgb][] = [[0, 0.12, root], [-w, 0.5, c], [w, 0.5, c], [-w * 0.85, 0.86, c], [w * 0.85, 0.86, c], [0, 1, c]];
      for (const [da, q, col] of ring) this.vertex(flat(a + da / Math.max(q, 0.35) * 0.5, l * q, z), [0, 0], n, [1, 0, 0], col, 0.7);
      this.index.push(start, start + 2, start + 1, start + 1, start + 2, start + 3, start + 2, start + 4, start + 3, start + 3, start + 4, start + 5);
    }
    // the heart is a small dome
    const seg = 14, start = this.p.length / 3;
    this.vertex(add(flat(0, 0, 0.012), [0, 0, 0]), [0, 0], [0, 0, 1], [1, 0, 0], [heart[0] * 1.1, heart[1] * 1.1, heart[2] * 1.1], 0.1);
    for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; this.vertex(flat(a, r * heartSize, 0.01), [0, 0], norm([Math.cos(a), Math.sin(a), 0.7]), [1, 0, 0], [heart[0] * 0.7, heart[1] * 0.7, heart[2] * 0.7], 0.1); }
    for (let i = 0; i < seg; i++) this.index.push(start, start + 1 + i, start + 2 + i);
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    const set = (name: string, a: number[], n: number) => g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(a), n));
    set('position', this.p, 3); set('uv', this.uv, 2); set('normal', this.n, 3); set('aTan', this.t, 3); set('tint', this.c, 4); set('rect', this.r, 4);
    g.setIndex(this.index);
    return g;
  }
}

let sheetMaterial: THREE.ShaderMaterial | null = null;
function material(): THREE.ShaderMaterial {
  return (sheetMaterial ??= new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide,
    uniforms: { color: { value: null }, relief: { value: null } },
    vertexShader: /* glsl */ `
      in vec3 aTan; in vec4 tint; in vec4 rect;
      out vec2 vUv; out vec3 vN; out vec3 vT; out vec4 vC; out vec2 vP; flat out vec4 vR;
      void main() { vUv = uv; vN = normal; vT = aTan; vC = tint; vP = position.xy; vR = rect;
        #ifdef USE_REVERSED_DEPTH_BUFFER
          gl_Position = vec4(position.xy * 2.0 - 1.0, position.z, 1.0);
        #else
          gl_Position = vec4(position.xy * 2.0 - 1.0, 1.0 - position.z * 2.0, 1.0);
        #endif
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D color, relief;
      in vec2 vUv; in vec3 vN; in vec3 vT; in vec4 vC; in vec2 vP; flat in vec4 vR;
      layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
      void main() {
        vec2 c = vP - vR.xy;
        if (c.x < vR.z * 0.006 || c.y < 0.0 || c.x > vR.z * 0.994 || c.y > vR.w * 0.994) discard;
        vec3 n, rgb; float trans;
        if (vC.a >= 1.0) {
          vec4 t = texture(color, vUv, -0.5);
          if (t.a < 0.42) discard;
          rgb = t.rgb * vC.rgb; trans = vC.a - 1.0;
          vec3 N = normalize(vN), T = normalize(vT), B = normalize(cross(N, T));
          vec3 m = texture(relief, vUv).xyz * 2.0 - 1.0;
          n = normalize(T * m.x + B * m.y + N * m.z);
        } else {
          rgb = vC.rgb; trans = vC.a;
          n = normalize(normalize(vT) * vUv.x + vec3(0.0, 0.0, 1.0) * sqrt(max(1.0 - vUv.x * vUv.x, 0.0)));
        }
        if (n.z < 0.0) n = -n;
        o0 = vec4(rgb, 1.0);
        o1 = vec4(n * 0.5 + 0.5, trans);
      }`,
  }));
}

export interface TwigAtlas { target: THREE.WebGLRenderTarget; cells: CellRect[] }

/** Bakes a sheet. `aspect` is width / height of a cell in metres, `base` the share of the height below the stem point. */
export function bakeSheet(sheet: TwigSheet, size: [number, number], aspect: (i: number) => number, base: number): TwigAtlas {
  const target = atlasTarget(size[0], size[1]);
  const cells: CellRect[] = [];
  const inset = 0.5 / size[0];
  for (let i = 0; i < sheet.cols * sheet.rows; i++) {
    const u = (i % sheet.cols) / sheet.cols, v = Math.floor(i / sheet.cols) / sheet.rows;
    cells.push({ u0: u + inset, u1: u + 1 / sheet.cols - inset, v0: v + inset, v1: v + 1 / sheet.rows - inset, aspect: aspect(i), base });
  }
  const geometry = sheet.geometry();
  void bake(sprites(sheet.source), (r, s) => {
    const m = material();
    m.uniforms.color!.value = s.color;
    m.uniforms.relief!.value = s.normal;
    drawSheet(r, target, geometry);
  });
  return { target, cells };
}
const sheetScene = new THREE.Scene();
const sheetCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
function drawSheet(r: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, geometry: THREE.BufferGeometry): void {
  const mesh = new THREE.Mesh(geometry, material());
  mesh.frustumCulled = false;
  sheetScene.add(mesh);
  drawAtlas(r, target, 2, () => r.render(sheetScene, sheetCamera));
  sheetScene.remove(mesh);
  geometry.dispose();
}

// ───────────────────────────── Twigs

const shade = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
function pick(rng: Rng, looks: LeafLook[]): LeafLook {
  let q = rng.next() * looks.reduce((s, l) => s + l.weight, 0);
  for (const l of looks) if ((q -= l.weight) <= 0) return l;
  return looks[0]!;
}

export interface BroadTwig {
  looks: LeafLook[];
  /** Leaf length and number of leaves per metre of twig, in units of the card height. */
  leaf: number;
  density: number;
  /** Angle between leaf and twig, degrees. */
  spread: number;
  sides: number;
  stem: Rgb;
  /** Makes the leaves hang. */
  hang?: number;
  lobes?: number;
  fold?: number;
  /** Darkening of the leaves that lie below others. */
  depth?: number;
  flowers?: { sprite: LeafSprite; share: number; size: number; tint?: Rgb };
}

/** Broad leaves alternating along a branched twig. The card is 1 high and `w` wide. */
export function broadTwig(sheet: TwigSheet, cell: number, rng: Rng, w: number, o: BroadTwig): void {
  sheet.cell(cell, w, 1);
  const lines: { pts: V3[]; r: number }[] = [];
  const grow = (from: V3, d: V3, length: number, r: number, n: number): V3[] => {
    const pts = [from];
    let q = d;
    for (let i = 1; i <= n; i++) { q = norm([q[0] + rng.spread(0.16), q[1] + rng.spread(0.1), q[2] + rng.spread(0.12)]); pts.push(add(pts[i - 1]!, q, length / n)); }
    lines.push({ pts, r });
    return pts;
  };
  const main = grow([0, 0, 0], [rng.spread(0.08), 1, 0.02], 0.9 - o.leaf * 0.55, 0.0075, 7);
  for (let i = 0; i < o.sides; i++) {
    const t = lerp(0.12, 0.8, (i + rng.next() * 0.5) / o.sides);
    const f = t * 7, k = Math.floor(f);
    const p = add(main[k]!, sub(main[Math.min(7, k + 1)]!, main[k]!), f - k);
    const q = i % 2 ? 1 : -1;
    const a = lerp(62, 34, t) * (Math.PI / 180) * rng.range(0.85, 1.15);
    grow(p, [Math.sin(a) * q, Math.cos(a), rng.spread(0.35)], Math.min(w * 0.46, lerp(0.42, 0.22, t)) * rng.range(0.8, 1.1), 0.0045, 4);
  }
  const leaves: { p: V3; d: V3; e: V3; l: number; z: number; look: LeafLook }[] = [];
  for (const { pts, r } of lines) {
    let total = 0;
    for (let i = 1; i < pts.length; i++) total += Math.hypot(...sub(pts[i]!, pts[i - 1]!));
    const n = Math.max(3, Math.round(total * o.density));
    for (let i = 0; i <= n; i++) {
      const t = clamp((i + rng.spread(0.3)) / n, 0.04, 1), f = t * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(f));
      const p = add(pts[k]!, sub(pts[k + 1]!, pts[k]!), f - k);
      const d = norm(sub(pts[k + 1]!, pts[k]!));
      const q = i === n ? rng.spread(0.3) : (i % 2 ? 1 : -1) * rng.range(0.7, 1.25);
      const a = o.spread * (Math.PI / 180) * q;
      const z = rng.spread(0.55);
      let dir = norm([d[0] * Math.cos(a) + d[1] * Math.sin(a), d[1] * Math.cos(a) - d[0] * Math.sin(a), z]);
      if (o.hang) dir = norm(add(dir, [0, 1, 0], o.hang * rng.range(0.5, 1.3)));
      const e = norm([dir[1], -dir[0], rng.spread(0.75)]);
      leaves.push({ p: [p[0], p[1], p[2] + rng.spread(0.05)], d: dir, e, l: o.leaf * rng.range(0.7, 1.15) * (t > 0.9 ? 0.85 : 1), z: 0, look: pick(rng, o.looks) });
    }
    sheet.stem(pts, r, 0.0018, shade(o.stem, rng.range(0.85, 1.1)));
  }
  for (const l of leaves) {
    const top = clamp(0.5 + l.p[2] * 5 + l.d[2] * 0.6, 0, 1);
    const k = lerp(1 - (o.depth ?? 0.4), 1.06, top) * rng.range(0.86, 1.14);
    const warm = rng.spread(0.07);
    const c = l.look.tint ?? [1, 1, 1];
    sheet.leaf(l.look.sprite, l.p, l.d, l.e, l.l, [c[0] * k * (1 + warm), c[1] * k, c[2] * k * (1 - warm)], { fold: o.fold ?? rng.range(0.1, 0.42), curl: rng.range(-0.1, 0.35), lobes: o.lobes });
  }
  if (o.flowers) for (let i = 0; i < leaves.length * o.flowers.share; i++) {
    const l = rng.pick(leaves);
    sheet.leaf(o.flowers.sprite, [l.p[0], l.p[1], 0.12], norm([rng.spread(1), rng.spread(1), 0.2]), norm([rng.spread(1), rng.spread(1), 0.3]), o.flowers.size * rng.range(0.7, 1.15), o.flowers.tint ?? [1, 1, 1], { fold: 0.1, trans: 0.7 });
  }
}

/** Shoots of a pine: long needles in open brushes, drawn one by one. The gaps between them matter as much as the needles. */
export function pineTwig(sheet: TwigSheet, cell: number, rng: Rng, w: number, tint: Rgb): void {
  sheet.cell(cell, w, 1);
  const shoot = (from: V3, d: V3, L: number, count: number, light: number): void => {
    const pts: V3[] = [from];
    let q = d;
    for (let i = 1; i <= 5; i++) { q = norm([q[0] + rng.spread(0.12), q[1] + 0.09, q[2] + rng.spread(0.1)]); pts.push(add(pts[i - 1]!, q, L / 5)); }
    sheet.stem(pts, 0.0085, 0.0055, [0.15 * rng.range(0.8, 1.1), 0.1, 0.06]);
    const phase = rng.range(0, 6.283);
    for (let i = 0; i < count; i++) {
      // needles stand in rings of bundles, the youngest ones close up around the bud
      const t = Math.pow((Math.floor((i / count) * 15) + rng.next() * 0.35) / 15, 0.72), f = Math.min(t, 0.999) * 5, k = Math.floor(f);
      const p = add(pts[k]!, sub(pts[k + 1]!, pts[k]!), f - k);
      const dd = norm(sub(pts[k + 1]!, pts[k]!));
      const a = phase + Math.floor(i / 2) * 2.4 + rng.spread(0.25), open = lerp(1.25, 0.3, t * t) * rng.range(0.8, 1.15);
      const s: V3 = Math.hypot(dd[0], dd[1]) > 0.2 ? norm([dd[1], -dd[0], 0]) : [1, 0, 0];
      const s2 = cross(dd, s);
      const out: V3 = [s[0] * Math.cos(a) + s2[0] * Math.sin(a), s[1] * Math.cos(a) + s2[1] * Math.sin(a), s[2] * Math.cos(a) + s2[2] * Math.sin(a)];
      const nd = norm(add([dd[0] * Math.cos(open), dd[1] * Math.cos(open), dd[2] * Math.cos(open)], out, Math.sin(open)));
      const l = rng.range(0.12, 0.175) * (t > 0.92 ? 0.8 : 1);
      const old = t < 0.3 && rng.chance(0.1);
      const up = clamp(0.5 + nd[2] * 0.5, 0, 1);
      const g = lerp(0.36, 1.1, up) * rng.range(0.75, 1.25) * light;
      const c: Rgb = old ? [0.2 * g, 0.14 * g, 0.05 * g] : [0.056 * g * tint[0], 0.098 * g * tint[1], 0.04 * g * tint[2]];
      const mid = add(p, nd, l * 0.5), bow = rng.spread(0.008);
      sheet.stem([p, [mid[0] + bow, mid[1] + bow, mid[2]], add(p, nd, l)], 0.002, 0.0009, c, 0.35, 0.42);
    }
  };
  // four different figures, otherwise the crown shows the same hand again and again
  const lean = rng.spread(0.12);
  const main: V3[] = [[0, 0, 0], [lean * 0.4 + rng.spread(0.03), 0.22, 0], [lean + rng.spread(0.05), 0.46, 0.01]];
  sheet.stem(main, 0.011, 0.0085, [0.13, 0.09, 0.055]);
  shoot(main[2]!, [lean + rng.spread(0.3), 1, 0.05], rng.range(0.26, 0.36), 140, 1);
  const sides: [at: number, angle: number, length: number, front: number][] = [
    [[2, 0.95, 0.3, 0.2], [1, -1.05, 0.2, -0.3], [2, -0.5, 0.2, -0.4], [1, 0.45, 0.24, -0.5]],
    [[1, 0.8, 0.34, -0.3], [2, -1.15, 0.22, 0.3], [2, 0.42, 0.2, -0.5], [1, -0.6, 0.3, -0.45]],
    [[2, 0.6, 0.24, -0.4], [2, -0.75, 0.28, 0.3], [1, 1.2, 0.2, 0.3], [1, -1.3, 0.16, -0.4], [1, -0.4, 0.28, -0.5]],
    [[1, -0.7, 0.36, 0.3], [2, 0.8, 0.18, -0.3], [1, 1.25, 0.24, -0.4], [2, -0.35, 0.18, -0.5]],
  ][cell % 4]! as [number, number, number, number][];
  for (const [at, angle, length, front] of sides) { const a = angle + rng.spread(0.15); shoot(main[at]!, [Math.sin(a), Math.cos(a), front], length, Math.round(length * 420), front > 0 ? 1.12 : 0.6); }
  // shoots that point at the viewer show as stars of needles
  if (cell % 2 === 0) shoot([main[1]![0] + rng.spread(0.1), 0.34, 0.1], norm([rng.spread(0.6), 0.3, 0.8]), 0.13, 80, 1.2);
}

/** Flat spray of a spruce or fir, put together from photographed shoots. */
export function firTwig(sheet: TwigSheet, cell: number, rng: Rng, w: number, tint: Rgb, tips: Rgb): void {
  sheet.cell(cell, w, 1);
  const main: V3[] = [[0, 0, 0]];
  let x = 0;
  for (let i = 1; i <= 6; i++) { x += rng.spread(0.012); main.push([x, i * 0.13, 0]); }
  sheet.stem(main, 0.0085, 0.0035, [0.13, 0.088, 0.055]);
  const at = (t: number): V3 => { const f = clamp(t, 0, 0.999) * 6, k = Math.floor(f); return add(main[k]!, sub(main[k + 1]!, main[k]!), f - k); };
  const put = (p: V3, a: number, l: number, id: LeafSprite, z: number, k: number): void => {
    const c = rng.range(0.85, 1.15) * k;
    const young = rng.chance(0.25);
    const m = young ? tips : tint;
    sheet.leaf(id, [p[0], p[1], z], [Math.sin(a), Math.cos(a), rng.spread(0.12)], [Math.cos(a), -Math.sin(a), rng.spread(0.35)], l, [m[0] * c, m[1] * c, m[2] * c], { fold: 0.12, curl: 0.05, trans: 0.35 });
  };
  const big: LeafSprite[] = ['fir_a', 'fir_c', 'fir_b'], small: LeafSprite[] = ['fir_d', 'fir_b', 'fir_e'];
  const n = 9;
  for (let layer = 0; layer < 2; layer++) for (let i = 0; i < n; i++) {
    const t = lerp(0.04, 0.86, (i + rng.next() * 0.6) / n), q = (i + layer) % 2 ? 1 : -1;
    const reach = Math.min(w * 0.5, lerp(0.42, 0.26, t)) * rng.range(0.82, 1.1);
    put(at(t), lerp(1.0, 0.66, t) * q * rng.range(0.85, 1.12), reach, t < 0.6 ? rng.pick(big) : rng.pick(small), layer * 0.05 + rng.spread(0.015), layer ? 1.05 : 0.7);
  }
  for (let i = 0; i < 4; i++) put(at(0.2 + i * 0.2), rng.spread(0.3), 0.3, 'fir_f', 0.07, 1);
  put(at(0.74), rng.spread(0.05), 0.3, 'fir_d', 0.09, 1.1);
}

/** Feathered leaves in a loose rosette. */
export function frondTwig(sheet: TwigSheet, cell: number, rng: Rng, w: number, tint: Rgb): void {
  sheet.cell(cell, w, 1);
  const main: V3[] = [[0, 0, 0], [rng.spread(0.03), 0.3, 0], [rng.spread(0.05), 0.58, 0.02]];
  sheet.stem(main, 0.01, 0.005, [0.2, 0.15, 0.1]);
  const n = 11;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), q = i % 2 ? 1 : -1;
    const p = t < 0.5 ? add(main[0]!, sub(main[1]!, main[0]!), t * 2) : add(main[1]!, sub(main[2]!, main[1]!), t * 2 - 1);
    const a = lerp(1.35, 0.25, t) * q * rng.range(0.8, 1.15);
    const k = rng.range(0.72, 1.15) * (i % 3 === 0 ? 0.72 : 1);
    sheet.leaf(rng.chance(0.5) ? 'acacia_a' : 'acacia_b', [p[0], p[1], rng.spread(0.12)], [Math.sin(a), Math.cos(a), rng.spread(0.45)], [Math.cos(a), -Math.sin(a), rng.spread(0.6)], rng.range(0.34, 0.46), [tint[0] * k, tint[1] * k, tint[2] * k], { fold: 0.16, curl: 0.3 });
  }
}

/** Bare twigs for winter and dead wood. */
export function bareTwig(sheet: TwigSheet, cell: number, rng: Rng, w: number, tint: Rgb): void {
  sheet.cell(cell, w, 1);
  const ids: LeafSprite[] = ['bare_b', 'bare_a', 'bare_c'];
  const put = (p: V3, a: number, l: number, id: LeafSprite): void => {
    const k = rng.range(0.75, 1.15);
    sheet.leaf(id, p, [Math.sin(a), Math.cos(a), rng.spread(0.15)], [Math.cos(a) * (rng.chance(0.5) ? 1 : -1), -Math.sin(a), 0.1], l, [tint[0] * k, tint[1] * k, tint[2] * k], { fold: 0, curl: 0, trans: 0 });
  };
  put([0, 0, 0], rng.spread(0.06), 0.95, ids[cell % 2]!);
  for (let i = 0; i < 5; i++) { const t = 0.12 + i * 0.13; put([rng.spread(0.01), t, rng.spread(0.06)], (i % 2 ? 1 : -1) * rng.range(0.45, 0.8), rng.range(0.34, 0.5), rng.pick(ids)); }
}

/** Leaf of a palm: a rib with two rows of narrow leaflets. */
export function palmFrond(sheet: TwigSheet, cell: number, rng: Rng, w: number, dead: boolean): void {
  sheet.cell(cell, w, 1);
  const rib = (t: number): V3 => [Math.sin(t * 2.2 + cell) * 0.012, t, 0];
  const n = 82;
  for (let i = 0; i < n; i++) for (const q of [-1, 1]) {
    const t = 0.09 + ((i + rng.spread(0.3)) / (n - 1)) * 0.86;
    if (dead && rng.chance(0.28)) continue;
    const p = rib(t), a = lerp(1.2, 0.42, t * t) * rng.range(0.9, 1.1) + (dead ? rng.spread(0.4) : 0);
    const l = Math.min((1 - t) * 1.6 + 0.05, ((w * 0.47) / Math.max(0.55, Math.sin(a))) * Math.pow(Math.sin(Math.PI * clamp(0.14 + 0.8 * t, 0, 1)), 0.55)) * rng.range(0.84, 1.04);
    const z = rng.spread(0.12), droop = rng.range(0.02, 0.34), bend = dead ? rng.spread(0.5) : 0;
    const pts = [0, 1, 2, 3, 4, 5].map((k): V3 => { const u = k / 5, b = a + (droop + bend) * u * u; return [p[0] + Math.sin(b) * q * l * u, p[1] + Math.cos(b) * l * u, z * u]; });
    const g = rng.range(0.72, 1.2) * (z > 0 ? 1.1 : 0.72), tip = rng.chance(0.12);
    const c: Rgb = dead ? [0.27 * g, 0.18 * g, 0.092 * g] : tip ? [0.16 * g, 0.145 * g, 0.045 * g] : [0.072 * g, 0.108 * g, 0.03 * g];
    sheet.strip(pts, rng.range(0.0052, 0.0072), c, dead ? 0.25 : 0.7, 0.6);
  }
  sheet.stem([0, 0.25, 0.5, 0.75, 1].map((t): V3 => { const p = rib(t * 0.96); return [p[0], p[1], 0.14]; }), 0.0085, 0.0014, dead ? [0.26, 0.18, 0.1] : [0.2, 0.19, 0.06]);
}
