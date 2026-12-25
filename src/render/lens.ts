// Wide angle lens. A flat projection cannot show more than about 120 degrees without wasting most of its pixels on the edges, so very wide
// lenses are drawn as two views turned to the left and right and joined in the output pass. That keeps the centre sharp at roughly the
// cost of a normal picture.
import * as THREE from 'three';

export interface LensDef { fovDeg: number; fisheye: number; aspect?: number }

/** Largest diagonal field of view in degrees that still makes sense for an amount of fisheye. */
export function clampFov(fovDeg: number, fisheye: number): number {
  return Math.min(Math.max(fovDeg, 5), 124 + Math.min(1, fisheye * 2) * 48);
}

/** Radius on the sensor of a ray at angle theta: tan for k = 1 (flat), stereographic at 0.5, equidistant at 0. */
export function lensRadius(theta: number, k: number): number { return k > 1e-3 ? Math.tan(k * theta) / k : theta; }
export function lensAngle(r: number, k: number): number { return k > 1e-3 ? Math.atan(k * r) / k : r; }

/** Camera with an off-centre frustum given as tangents. */
export class ViewCamera extends THREE.PerspectiveCamera {
  /** left, right, bottom, top at distance 1 */
  readonly extent = new THREE.Vector4(-1, 1, -1, 1);
  override updateProjectionMatrix(): void {
    const e = this.extent, n = this.near;
    if (!e) return; // called by the base constructor
    this.projectionMatrix.makePerspective(e.x * n, e.y * n, e.w * n, e.z * n, n, this.far, this.coordinateSystem, (this as unknown as { reversedDepth: boolean }).reversedDepth);
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
  }
}

export interface LensView {
  camera: ViewCamera;
  /** Turn of the view against the logical camera around its Y axis, radians, + to the left. */
  yaw: number;
  width: number;
  height: number;
}

const dir = new THREE.Vector3();

export class Lens {
  /** Flat picture straight from the logical camera. */
  flat = true;
  k = 1;
  rMax = 1;
  thetaMax = 1;
  aspect = 16 / 9;
  views: LensView[] = [];
  /** The cameras of the views. */
  readonly eyes: THREE.PerspectiveCamera[] = [];
  private cameras = [new ViewCamera(), new ViewCamera()];

  /** Direction in camera space of a point of the picture, x and y in -1..1. */
  direction(x: number, y: number, out: THREE.Vector3): THREE.Vector3 {
    const d = Math.hypot(this.aspect, 1), px = (x * this.aspect) / d, py = y / d, l = Math.hypot(px, py);
    if (l < 1e-9) return out.set(0, 0, -1);
    const th = lensAngle(l * this.rMax, this.k), s = Math.sin(th) / l;
    return out.set(px * s, py * s, -Math.cos(th));
  }
  /** Inverse of direction(). Returns false behind the lens. */
  picture(v: THREE.Vector3, out: THREE.Vector2): boolean {
    const l = Math.hypot(v.x, v.y), th = Math.atan2(l, -v.z);
    if (this.k * th > 1.5) { out.set(9, 9); return false; }
    const r = l < 1e-9 ? 0 : lensRadius(th, this.k) / this.rMax / l, d = Math.hypot(this.aspect, 1);
    out.set((v.x * r * d) / this.aspect, v.y * r * d);
    return true;
  }

  /**
   * Chooses the views for an output of width x height pixels. budget limits the drawn pixels relative to the output.
   */
  setup(def: LensDef | null, width: number, height: number, near: number, far: number, budget: number): void {
    this.choose(def, width, height, near, far, budget);
    this.eyes.length = 0;
    for (const v of this.views) this.eyes.push(v.camera);
  }
  private choose(def: LensDef | null, width: number, height: number, near: number, far: number, budget: number): void {
    this.aspect = width / height;
    this.flat = !def || def.fisheye < 0.02;
    if (this.flat) { this.views = []; return; }
    this.k = 1 - THREE.MathUtils.clamp(def!.fisheye, 0, 1);
    this.thetaMax = THREE.MathUtils.degToRad(clampFov(def!.fovDeg, def!.fisheye)) / 2;
    this.rMax = lensRadius(this.thetaMax, this.k);
    const single = this.fit(0, 1, width, height);
    if (single.pixels <= budget * 1.15) { this.views = [this.view(0, single, budget, near, far)]; return; }
    // Turn at which the two views need the fewest pixels.
    let best = this.fit(0.2, 2, width, height), yaw = 0.2;
    for (let a = 0.24; a < 0.95; a += 0.04) { const f = this.fit(a, 2, width, height); if (f.pixels < best.pixels) { best = f; yaw = a; } }
    this.views = best.pixels * 1.25 > single.pixels ? [this.view(0, single, budget, near, far)] : [this.view(yaw, best, budget, near, far), this.view(-yaw, best, budget, near, far)];
  }

  /** Extent of a view and the pixels it needs so that the picture is sharp in the centre and acceptable at the edges. */
  private fit(yaw: number, views: 1 | 2, width: number, height: number): { ext: THREE.Vector4; w: number; h: number; pixels: number } {
    // The right half of the picture for two views, everything for one.
    const c = Math.cos(yaw), s = Math.sin(yaw), x0 = views === 2 ? 0 : -1;
    let l = Infinity, r = -Infinity, t = 0;
    const project = (x: number, y: number): [number, number] => {
      this.direction(x, y, dir);
      // Rotate by the inverse of a turn to the right.
      const vx = dir.x * c + dir.z * s, vz = -dir.x * s + dir.z * c;
      return [vx / -vz, dir.y / -vz];
    };
    for (let i = 0; i <= 16; i++) {
      const u = i / 16;
      for (const [x, y] of [[x0 + (1 - x0) * u, 1], [1, u], [x0, u]] as const) {
        const [px, py] = project(x, y);
        l = Math.min(l, px); r = Math.max(r, px); t = Math.max(t, Math.abs(py));
      }
    }
    const pad = 0.012 * (r - l);
    l -= pad; r += pad; t += pad;
    // Density needed along both axes: source pixels per output pixel, relaxed towards the edges.
    let needX = 0, needY = 0;
    const e = 1e-3;
    for (let j = 0; j <= 4; j++) for (let i = 0; i <= 8; i++) {
      const x = x0 + (1 - x0) * (i / 8), y = j / 4, d = Math.min(1, Math.hypot(x * this.aspect, y) / Math.hypot(this.aspect, 1));
      const want = 1 - 0.42 * Math.pow(d, 1.4);
      const a = project(x, y), bx = project(x - Math.sign(x || 1) * e, y), by = project(x, y - (y > 0 ? e : -e));
      const dx = Math.hypot(a[0] - bx[0], 0) / e, dy = Math.hypot(0, a[1] - by[1]) / e;
      needX = Math.max(needX, want / Math.max(dx, 1e-6)); needY = Math.max(needY, want / Math.max(dy, 1e-6));
    }
    // d(tangent) per unit of picture coordinate; one unit is half the output size.
    const w = needX * (r - l) * (width / 2), h = needY * 2 * t * (height / 2);
    return { ext: new THREE.Vector4(l, r, -t, t), w, h, pixels: (w * h * views) / (width * height) };
  }

  private view(yaw: number, f: { ext: THREE.Vector4; w: number; h: number; pixels: number }, budget: number, near: number, far: number): LensView {
    const scale = Math.min(1, Math.sqrt(budget / f.pixels));
    const camera = this.cameras[yaw < 0 ? 1 : 0]!;
    // The extent was measured for the right half; the left view is its mirror image.
    if (yaw > 0) camera.extent.set(-f.ext.y, -f.ext.x, f.ext.z, f.ext.w); else camera.extent.copy(f.ext);
    camera.near = near; camera.far = far;
    camera.updateProjectionMatrix();
    return { camera, yaw, width: Math.max(16, Math.round(f.w * scale)), height: Math.max(16, Math.round(f.h * scale)) };
  }

  /** Places the views on the logical camera. */
  follow(camera: THREE.PerspectiveCamera): void {
    for (const v of this.views) {
      v.camera.position.setFromMatrixPosition(camera.matrixWorld);
      v.camera.quaternion.setFromRotationMatrix(camera.matrixWorld);
      v.camera.rotateY(v.yaw);
      v.camera.layers.mask = camera.layers.mask;
      if (v.camera.near !== camera.near || v.camera.far !== camera.far) { v.camera.near = camera.near; v.camera.far = camera.far; v.camera.updateProjectionMatrix(); }
      v.camera.updateMatrixWorld();
    }
  }
}
