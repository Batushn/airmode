// Planar reflection for ultra: the scene seen from below the water, at half resolution, cut off at the water plane.
import * as THREE from 'three';
import type { Engine } from '../../render/engine';
import type { Terrain } from '../terrain/terrain';

const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

export class Mirror {
  /** World position -> picture coordinates of the reflection. */
  readonly matrix = new THREE.Matrix4();
  private readonly target = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
  private readonly camera = new THREE.PerspectiveCamera();
  private readonly plane = new THREE.Plane();
  private readonly v = new THREE.Vector4();
  private readonly q = new THREE.Vector4();
  private readonly look = new THREE.Vector3();
  private readonly at = new THREE.Vector3();

  constructor(private readonly engine: Engine, private readonly y: number) { this.camera.matrixAutoUpdate = false; this.camera.matrixWorldAutoUpdate = false; }
  get texture(): THREE.Texture { return this.target.texture; }

  render(main: THREE.PerspectiveCamera, surface: THREE.Object3D, terrain: Terrain | undefined, t: number): void {
    const { engine, camera: c } = this, r = engine.renderer;
    this.at.setFromMatrixPosition(main.matrixWorld);
    const above = this.at.y - this.y;
    surface.visible = true;
    if (above < 0.02 || above > 500) return;
    const w = Math.max(16, engine.size.x >> 1), h = Math.max(16, engine.size.y >> 1);
    if (this.target.width !== w || this.target.height !== h) this.target.setSize(w, h);

    c.near = main.near; c.far = main.far; c.fov = Math.min(150, main.fov * 1.08); c.aspect = main.aspect;
    c.up.set(0, -1, 0).transformDirection(main.matrixWorld); c.up.y *= -1; c.up.negate();
    this.look.set(0, 0, -1).transformDirection(main.matrixWorld); this.look.y *= -1;
    c.position.set(this.at.x, 2 * this.y - this.at.y, this.at.z);
    // up of the mirrored picture: the real one with y turned around, so left and right stay where they are
    c.up.set(0, 1, 0).transformDirection(main.matrixWorld); c.up.y *= -1;
    c.lookAt(this.look.add(c.position));
    c.updateMatrix();
    c.matrixWorld.copy(c.matrix);
    c.matrixWorldInverse.copy(c.matrixWorld).invert();
    (c as { coordinateSystem: number }).coordinateSystem = main.coordinateSystem;
    const reversed = (main as { reversedDepth?: boolean }).reversedDepth ?? false;
    Object.assign(c, { _reversedDepth: reversed });
    c.updateProjectionMatrix();
    this.clip(c, reversed);
    this.matrix.copy(BIAS).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);

    const old = r.getRenderTarget();
    surface.visible = false;
    terrain?.update(0, t, c);
    r.setRenderTarget(this.target);
    r.clear(true, true, false);
    r.render(engine.scene, c);
    r.setRenderTarget(old);
    terrain?.update(0, t, main);
    surface.visible = true;
  }

  /** Moves the near plane onto the water (Lengyel), so that the ground below it does not hide the reflection. */
  private clip(c: THREE.PerspectiveCamera, reversed: boolean): void {
    this.plane.set(this.look.set(0, 1, 0), -(this.y - 0.05)).applyMatrix4(c.matrixWorldInverse);
    const { v, q } = this, e = c.projectionMatrix.elements;
    v.set(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant);
    q.set((Math.sign(v.x) + e[8]) / e[0], (Math.sign(v.y) + e[9]) / e[5], -1, 0);
    if (reversed) {
      // depth 1 at the plane, 0 far away: row3 = row4 - a * plane, with a chosen so that the far corner lands on 0
      q.w = 1 / c.far;
      const a = -q.z / Math.max(v.dot(q), 1e-9);
      e[2] = -a * v.x; e[6] = -a * v.y; e[10] = -1 - a * v.z; e[14] = -a * v.w;
    } else {
      q.w = (1 + e[10]) / e[14];
      const a = 2 / Math.max(v.dot(q), 1e-9);
      e[2] = a * v.x; e[6] = a * v.y; e[10] = a * v.z + 1; e[14] = a * v.w;
    }
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
  }
  dispose(): void { this.target.dispose(); }
}
