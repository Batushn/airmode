// Everything the designer draws over the picture: gizmo, selection frames, gate numbers, brush circles, the racing line.
// A 2D canvas instead of scene objects: crisp at every resolution, always on top, and the renderer does not need to know about it.
import * as THREE from 'three';
import type { Vec3 } from '../core/types';

export interface Stroke { color: string; width?: number; dash?: number[]; alpha?: number }
export type P2 = { x: number; y: number };
const NEAR = 0.05;
const _v = new THREE.Vector3();
const CORNERS = Array.from({ length: 8 }, () => new THREE.Vector3());
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]] as const;

export class Overlay {
  readonly ctx: CanvasRenderingContext2D;
  /** CSS pixels */
  w = 1; h = 1;
  private readonly view = new THREE.Matrix4();
  private readonly vp = new THREE.Matrix4();
  readonly eye = new THREE.Vector3();
  readonly dir = new THREE.Vector3();
  private tanY = 1;
  font = '600 13px Archivo, sans-serif';

  constructor(readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas is not available');
    this.ctx = ctx;
  }
  begin(cam: THREE.PerspectiveCamera, w: number, h: number): void {
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
    this.w = w; this.h = h;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.clearRect(0, 0, w, h);
    this.ctx.lineCap = 'round'; this.ctx.lineJoin = 'round';
    this.setCamera(cam);
  }
  setCamera(cam: THREE.PerspectiveCamera): void {
    this.view.copy(cam.matrixWorld).invert();
    // An own projection: the one of the engine may be jittered, reversed or bent
    this.tanY = Math.tan((cam.fov * Math.PI) / 360) / (cam.zoom || 1);
    const a = this.w / this.h;
    this.vp.set(1 / (this.tanY * a), 0, 0, 0, 0, 1 / this.tanY, 0, 0, 0, 0, 0, 0, 0, 0, -1, 0).multiply(this.view);
    this.eye.setFromMatrixPosition(cam.matrixWorld);
    this.dir.set(0, 0, -1).transformDirection(cam.matrixWorld);
  }
  /** Metres per pixel at a point. */
  scaleAt(p: THREE.Vector3): number { const d = Math.max(0.05, _v.copy(p).sub(this.eye).dot(this.dir)); return (2 * d * this.tanY) / this.h; }
  /** Screen position in CSS pixels, null behind the camera. */
  project(x: number, y: number, z: number): (P2 & { depth: number }) | null {
    const e = this.vp.elements;
    const w = e[3] * x + e[7] * y + e[11] * z + e[15];
    if (w < NEAR) return null;
    return { x: ((e[0] * x + e[4] * y + e[8] * z + e[12]) / w * 0.5 + 0.5) * this.w, y: (0.5 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / w * 0.5) * this.h, depth: w };
  }
  /** Ray through a pixel, normalised. */
  ray(px: number, py: number, out = new THREE.Ray()): THREE.Ray {
    const x = (px / this.w) * 2 - 1, y = 1 - (py / this.h) * 2;
    out.origin.copy(this.eye);
    const m = this.view.elements; // rows of the inverse rotation are the camera axes
    const sx = x * this.tanY * (this.w / this.h), sy = y * this.tanY;
    out.direction.set(m[0] * sx + m[1] * sy - m[2], m[4] * sx + m[5] * sy - m[6], m[8] * sx + m[9] * sy - m[10]).normalize();
    return out;
  }
  private stroke(s: Stroke): void {
    const c = this.ctx;
    c.strokeStyle = s.color; c.lineWidth = s.width ?? 1.5; c.globalAlpha = s.alpha ?? 1;
    c.setLineDash(s.dash ?? []);
    c.stroke();
    c.globalAlpha = 1;
  }
  /** Adds a clipped world segment to the current path. */
  private seg(ax: number, ay: number, az: number, bx: number, by: number, bz: number): void {
    const e = this.vp.elements;
    let wa = e[3] * ax + e[7] * ay + e[11] * az + e[15];
    let wb = e[3] * bx + e[7] * by + e[11] * bz + e[15];
    if (wa < NEAR && wb < NEAR) return;
    if (wa < NEAR || wb < NEAR) {
      const t = (NEAR - wa) / (wb - wa);
      const x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t;
      if (wa < NEAR) { ax = x; ay = y; az = z; wa = NEAR; } else { bx = x; by = y; bz = z; wb = NEAR; }
    }
    const sx = (x: number, y: number, z: number, w: number): number => ((e[0] * x + e[4] * y + e[8] * z + e[12]) / w * 0.5 + 0.5) * this.w;
    const sy = (x: number, y: number, z: number, w: number): number => (0.5 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / w * 0.5) * this.h;
    // Canvas gets slow with huge coordinates and dashes
    const lim = 1e5;
    const x0 = sx(ax, ay, az, wa), y0 = sy(ax, ay, az, wa), x1 = sx(bx, by, bz, wb), y1 = sy(bx, by, bz, wb);
    if (Math.abs(x0) > lim || Math.abs(y0) > lim || Math.abs(x1) > lim || Math.abs(y1) > lim) return;
    if ((x0 < -9 && x1 < -9) || (y0 < -9 && y1 < -9) || (x0 > this.w + 9 && x1 > this.w + 9) || (y0 > this.h + 9 && y1 > this.h + 9)) return;
    this.ctx.moveTo(x0, y0);
    this.ctx.lineTo(x1, y1);
  }
  line(a: THREE.Vector3, b: THREE.Vector3, s: Stroke): void { this.ctx.beginPath(); this.seg(a.x, a.y, a.z, b.x, b.y, b.z); this.stroke(s); }
  poly(pts: readonly Vec3[], s: Stroke, closed = false): void {
    this.ctx.beginPath();
    for (let i = 1; i < pts.length; i++) this.seg(...pts[i - 1], ...pts[i]);
    if (closed && pts.length > 2) this.seg(...pts[pts.length - 1], ...pts[0]);
    this.stroke(s);
  }
  /** Wireframe of a local box. */
  box(m: THREE.Matrix4, b: THREE.Box3, s: Stroke): void {
    const c: number[] = [];
    for (let i = 0; i < 8; i++) { _v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(m); c.push(_v.x, _v.y, _v.z); }
    this.ctx.beginPath();
    for (const [i, j] of EDGES) this.seg(c[i * 3], c[i * 3 + 1], c[i * 3 + 2], c[j * 3], c[j * 3 + 1], c[j * 3 + 2]);
    this.stroke(s);
  }
  /** Only the corners of a box: quiet, still shows the size. */
  corners(m: THREE.Matrix4, b: THREE.Box3, s: Stroke, share = 0.22): void { this.ctx.beginPath(); this.cornerPath(m, b, share); this.stroke(s); }
  /** Corners of many boxes in one stroke, a stroke for each would take most of the frame. */
  manyCorners(boxes: readonly (readonly [THREE.Matrix4, THREE.Box3])[], s: Stroke, share: number): void {
    this.ctx.beginPath();
    for (const [m, b] of boxes) this.cornerPath(m, b, share);
    this.stroke(s);
  }
  private cornerPath(m: THREE.Matrix4, b: THREE.Box3, k: number): void {
    const c = CORNERS;
    for (let i = 0; i < 8; i++) c[i].set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(m);
    for (const [i, j] of EDGES) {
      const p = c[i], q = c[j];
      this.seg(p.x, p.y, p.z, p.x + (q.x - p.x) * k, p.y + (q.y - p.y) * k, p.z + (q.z - p.z) * k);
      this.seg(q.x, q.y, q.z, q.x + (p.x - q.x) * k, q.y + (p.y - q.y) * k, q.z + (p.z - q.z) * k);
    }
  }
  /** A small square in the middle of every box, for selections of hundreds of pieces. */
  marks(boxes: readonly (readonly [THREE.Matrix4, THREE.Box3])[], color: string): void {
    const c = this.ctx;
    c.beginPath();
    for (const [m, b] of boxes) { const p = this.project(...b.getCenter(_v).applyMatrix4(m).toArray()); if (p) c.rect(p.x - 2.5, p.y - 2.5, 5, 5); }
    c.fillStyle = color; c.fill();
  }
  /** Circle around `c` in the plane of `a` and `b` (unit vectors). */
  circle(c: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, r: number, s: Stroke, from = 0, to = Math.PI * 2, n = 72, front?: THREE.Vector3): void {
    this.ctx.beginPath();
    let px = 0, py = 0, pz = 0, ok = false;
    for (let i = 0; i <= n; i++) {
      const t = from + ((to - from) * i) / n, u = Math.cos(t) * r, v = Math.sin(t) * r;
      const ox = a.x * u + b.x * v, oy = a.y * u + b.y * v, oz = a.z * u + b.z * v;
      const vis = !front || ox * front.x + oy * front.y + oz * front.z <= r * 0.08;
      const x = c.x + ox, y = c.y + oy, z = c.z + oz;
      if (i && ok && vis) this.seg(px, py, pz, x, y, z);
      px = x; py = y; pz = z; ok = vis;
    }
    this.stroke(s);
  }
  fill(pts: readonly Vec3[], color: string, alpha = 1): void {
    const c = this.ctx;
    c.beginPath();
    let first = true;
    for (const p of pts) { const q = this.project(...p); if (!q) return; if (first) c.moveTo(q.x, q.y); else c.lineTo(q.x, q.y); first = false; }
    c.closePath();
    c.globalAlpha = alpha; c.fillStyle = color; c.fill(); c.globalAlpha = 1;
  }
  dot(x: number, y: number, r: number, color: string, edge?: string): void {
    const c = this.ctx;
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = color; c.fill();
    if (edge) { c.lineWidth = 1.5; c.setLineDash([]); c.strokeStyle = edge; c.stroke(); }
  }
  /** Small plate with text. Returns its rectangle for clicks. */
  plate(x: number, y: number, text: string, o: { bg: string; ink: string; size?: number; pad?: number; edge?: string }): { x: number; y: number; w: number; h: number } {
    const c = this.ctx, size = o.size ?? 13, pad = o.pad ?? 5;
    c.font = this.font.replace(/\d+px/, `${size}px`);
    const w = Math.max(size + pad * 1.2, c.measureText(text).width + pad * 2), h = size + pad * 1.4;
    const r = { x: x - w / 2, y: y - h / 2, w, h };
    c.beginPath(); c.roundRect(r.x, r.y, w, h, 3); c.fillStyle = o.bg; c.fill();
    if (o.edge) { c.lineWidth = 1.5; c.setLineDash([]); c.strokeStyle = o.edge; c.stroke(); }
    c.fillStyle = o.ink; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, x, y + 0.5);
    return r;
  }
  text(x: number, y: number, text: string, color: string, align: CanvasTextAlign = 'left'): void {
    const c = this.ctx;
    c.font = this.font; c.textAlign = align; c.textBaseline = 'middle';
    c.lineWidth = 3; c.strokeStyle = 'rgb(17 23 26 / .75)'; c.setLineDash([]); c.strokeText(text, x, y);
    c.fillStyle = color; c.fillText(text, x, y);
  }
  rect(a: P2, b: P2, color: string): void {
    const c = this.ctx, x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.abs(a.x - b.x), h = Math.abs(a.y - b.y);
    c.globalAlpha = 0.12; c.fillStyle = color; c.fillRect(x, y, w, h);
    c.globalAlpha = 1; c.setLineDash([5, 4]); c.lineWidth = 1.5; c.strokeStyle = color; c.strokeRect(x, y, w, h);
  }
}
