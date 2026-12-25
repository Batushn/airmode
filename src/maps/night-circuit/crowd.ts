// People of the Night Circuit: light figures of a few dozen triangles with coloured vertices, thousands of them share one material.
import * as THREE from 'three';
import type { PrefabContext } from '../../core/types';
import type { Kit } from '../../world/prefabs/race/kit';
import { custom } from '../../world/prefabs/race/print';

export interface Person { x: number; y: number; z: number; yaw: number; pose: 'sit' | 'stand'; arms: 0 | 1 | 2; seed: number }

const RGB = new Map<string, readonly [number, number, number]>();
const rgb = (hex: string): readonly [number, number, number] => { let v = RGB.get(hex); if (!v) { const c = new THREE.Color(hex); RGB.set(hex, (v = [c.r, c.g, c.b])); } return v; };

/** Most people come in dark jackets, the rest in the colours of the teams. */
const SHIRTS = ['#1c2027', '#23262c', '#2b3440', '#3a3d42', '#17191d', '#4a4640', '#5b2a26', '#d8d6cf', '#c9c7c0', '#f26a1b', '#f26a1b', '#e2571c', '#1f58b8', '#2a78c9', '#f2c21a', '#0c6f5a', '#a31f2c', '#7a2a72', '#8a8f94', '#c8563a'];
const SKIN = ['#d9a583', '#c98f6c', '#e2b596', '#a56c49', '#7b4b30', '#cf9a78', '#5a3625'], HAIR = ['#17120e', '#241a13', '#3b2a1b', '#0f0e0d', '#6a4a2a', '#a07a48', '#777370'], CAPS = ['#f26a1b', '#14181d', '#1f58b8', '#d8d6cf', '#a31f2c'];
const TROUSERS = ['#1b2230', '#22262b', '#2f3b52', '#3a3631', '#15171a'];

class Mesh {
  p: number[] = []; n: number[] = []; c: number[] = []; i: number[] = [];
  private ox = 0; private oy = 0; private oz = 0; private cs = 1; private sn = 0;
  place(x: number, y: number, z: number, yaw: number): void { this.ox = x; this.oy = y; this.oz = z; this.cs = Math.cos(yaw); this.sn = Math.sin(yaw); }
  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: readonly number[], k = 1): number {
    const { cs, sn } = this;
    this.p.push(this.ox + x * cs + z * sn, this.oy + y, this.oz - x * sn + z * cs);
    this.n.push(nx * cs + nz * sn, ny, -nx * sn + nz * cs);
    this.c.push(c[0]! * k, c[1]! * k, c[2]! * k);
    return this.p.length / 3 - 1;
  }
  /** Rings from bottom to top [x, y, z, rx, rz], closed at the top. `shade` darkens the lower end, where neighbours keep the light away. */
  loft(rings: readonly (readonly [number, number, number, number, number])[], sides: number, colors: readonly (readonly number[])[], shade = 1): void {
    for (let r = 0; r + 1 < rings.length; r++) {
      const a = rings[r]!, b = rings[r + 1]!, col = colors[Math.min(r, colors.length - 1)]!, base = this.p.length / 3, up = (a[3] - b[3]) / Math.max(0.05, b[1] - a[1]) * 0.8;
      for (const [q, k] of [[a, r === 0 ? shade : 1], [b, 1]] as const) for (let s = 0; s < sides; s++) {
        const t = ((s + 0.5) / sides) * Math.PI * 2, c = Math.cos(t), d = Math.sin(t), l = Math.hypot(1, up);
        this.vertex(q[0] + c * q[3], q[1], q[2] - d * q[4], c / l, up / l, -d / l, col, k);
      }
      for (let s = 0; s < sides; s++) { const e = (s + 1) % sides; this.i.push(base + s, base + e, base + sides + s, base + e, base + sides + e, base + sides + s); }
      if (r + 2 === rings.length) for (let s = 1; s + 1 < sides; s++) this.i.push(base + sides, base + sides + s, base + sides + s + 1);
    }
  }
  box(x: number, y: number, z: number, w: number, h: number, l: number, col: readonly number[], shade = 1): void {
    const X = w / 2, Y = h / 2, Z = l / 2;
    const face = (n: readonly number[], q: readonly (readonly number[])[], k: number): void => { const b = this.p.length / 3; for (const v of q) this.vertex(x + v[0]!, y + v[1]!, z + v[2]!, n[0]!, n[1]!, n[2]!, col, k * (v[1]! < 0 ? shade : 1)); this.i.push(b, b + 1, b + 2, b, b + 2, b + 3); };
    face([0, 0, 1], [[-X, -Y, Z], [X, -Y, Z], [X, Y, Z], [-X, Y, Z]], 1); face([0, 1, 0], [[-X, Y, Z], [X, Y, Z], [X, Y, -Z], [-X, Y, -Z]], 1);
    face([1, 0, 0], [[X, -Y, Z], [X, -Y, -Z], [X, Y, -Z], [X, Y, Z]], 1); face([-1, 0, 0], [[-X, -Y, -Z], [-X, -Y, Z], [-X, Y, Z], [-X, Y, -Z]], 1);
  }
  /** Upright picture card facing the pitch, for people who are a few pixels tall. */
  card(x: number, y: number, z: number, w: number, h: number, col: readonly number[]): void {
    const b = this.p.length / 3;
    for (const [u, v] of [[-1, 0], [1, 0], [0.8, 1], [-0.8, 1]] as const) this.vertex(x + (u * w) / 2, y + v * h, z, u * 0.5, 0.35, 0.8, col, v ? 1 : 0.55);
    // both sides: the terraces are also seen from behind and above
    this.i.push(b, b + 1, b + 2, b, b + 2, b + 3, b, b + 2, b + 1, b, b + 3, b + 2);
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), 3));
    g.setIndex(this.i);
    return g;
  }
}

function figure(m: Mesh, q: Person, r: () => number, detail: 0 | 1 | 2): void {
  const of = <T>(l: readonly T[]): T => l[Math.floor(r() * l.length)]!;
  const shirt = rgb(of(SHIRTS)), skin = rgb(of(SKIN)), legs = rgb(of(TROUSERS)), cap = r() < 0.24, hair = rgb(cap ? of(CAPS) : of(HAIR));
  const sit = q.pose === 'sit', s = 0.93 + r() * 0.14, lean = (r() - 0.35) * 0.09, hip = sit ? 0.46 : 0.86 * s, neck = hip + 0.55 * s, w = 0.19 + r() * 0.035;
  m.place(q.x, q.y, q.z, q.yaw + (r() - 0.5) * 0.7);
  if (detail === 2) { m.card(0, sit ? 0.4 : 0, 0, w * 2.4, neck - (sit ? 0.4 : 0), shirt); m.card(lean, neck + 0.02, 0.02, 0.2, 0.24, skin); if (q.arms) m.card(0.2, neck - 0.1, 0.03, 0.09, 0.62, skin); return; }
  const n = detail === 0 ? 6 : 4;
  if (detail === 0) m.loft([[0, hip, 0, w * 0.86, 0.12], [lean * 0.5, hip + 0.24, 0, w * 0.9, 0.125], [lean, neck - 0.08, 0, w * 1.08, 0.12], [lean, neck, 0, 0.07, 0.07]], n, [shirt], 0.5);
  else m.loft([[0, hip, 0, w, 0.13], [lean, neck - 0.04, 0, w * 1.12, 0.12]], n, [shirt], 0.5);
  const hx = lean * 1.3, hy = neck + 0.015, hz = 0.02;
  if (detail === 0) m.loft([[hx, hy, hz, 0.062, 0.07], [hx, hy + 0.07, hz, 0.082, 0.098], [hx, hy + 0.14, hz, 0.086, 0.104], [hx, hy + 0.215, hz - 0.01, 0.055, 0.066]], n, [skin, skin, hair]);
  else m.loft([[hx, hy, hz, 0.08, 0.09], [hx, hy + 0.13, hz, 0.09, 0.1], [hx, hy + 0.22, hz, 0.06, 0.07]], n, [skin, hair]);
  if (detail === 0 && cap) m.box(hx, hy + 0.145, hz + 0.13, 0.12, 0.015, 0.09, hair);
  for (const e of [-1, 1] as const) {
    const up = q.arms === 2 || (q.arms === 1 && e > 0), x = e * (w + 0.045) + lean, sh = neck - 0.1;
    if (up) m.loft([[x, sh, 0.02, 0.05, 0.05], [x + e * 0.06, sh + 0.28, 0.08, 0.042, 0.042], [x + e * 0.01, sh + 0.53, 0.1, 0.034, 0.034]], detail === 0 ? 4 : 3, [shirt, skin]);
    else if (detail === 0) m.loft([[x * 0.8, hip + 0.1, sit ? 0.24 : 0.06, 0.036, 0.036], [x * 1.08, sh - 0.24, 0.03, 0.045, 0.045], [x, sh + 0.04, 0, 0.052, 0.052]], 4, [skin, shirt]);
    if (!sit) m.loft([[e * 0.09, 0, 0, 0.055, 0.075], [e * 0.085, hip, 0, 0.085, 0.09]], detail === 0 ? 4 : 3, [legs], 0.35);
  }
  if (sit) { m.box(0, 0.47, 0.2, 0.34, 0.13, 0.42, legs); if (detail === 0) m.box(0, 0.22, 0.38, 0.3, 0.42, 0.11, legs, 0.3); }
}

const cloth = (ctx: PrefabContext): THREE.MeshStandardMaterial => custom(ctx, 'night crowd', () => new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.86, metalness: 0 }));
const phone = (ctx: PrefabContext, tint: string): THREE.MeshStandardMaterial => custom(ctx, `night phone ${tint}`, () => new THREE.MeshStandardMaterial({ color: '#101214', emissive: tint, emissiveIntensity: 5, roughness: 0.4 }));

/** Adds the people in three levels of detail and a few phones and light sticks. */
export function crowd(k: Kit, people: readonly Person[], near = 24, mid = 62): void {
  const edges = [0, near, mid, Infinity], mat = cloth(k.ctx);
  for (const d of [0, 1, 2] as const) {
    const m = new Mesh();
    for (const q of people) figure(m, q, k.ctx.rng(q.seed), d);
    if (m.i.length) k.add({ geometry: m.build(), material: mat, castShadow: false, receiveShadow: true, range: [edges[d]!, edges[d + 1]!] });
  }
  k.noShadow(() => people.forEach((q, i) => {
    if ((q.seed * 7919) % 23 > 1) return;
    const y = q.y + (q.pose === 'sit' ? 1.0 : 1.42), up = q.arms ? 0.42 : -0.08;
    k.box(phone(k.ctx, ['#dfeaff', '#ffffff', '#38c8ff', '#ff8a3a'][i % 4]!), [0.05, 0.09, 0.012], [q.x + 0.2, y + up, q.z + 0.26], 0);
  }));
}
