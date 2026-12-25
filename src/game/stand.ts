// Start stand of a race: a wedge that leans the craft forward. A racing camera looks 40 degrees and more above the nose, from flat ground it
// would show nothing but sky until the start signal.
import { BoxGeometry, BufferGeometry, Float32BufferAttribute, Group, Mesh, Quaternion, Vector3 } from 'three';
import type { Engine } from '../render/engine';
import { DEG, clamp } from './maths';

/** The flight controller refuses to arm beyond 25 degrees. */
const MOST = 22;
const X = new Vector3(1, 0, 0);
const q = new Quaternion();

/** Nose down angle on the stand in degrees, 0 when the camera sees enough from flat ground. */
export function standLean(cameraTilt: number): number {
  const lean = clamp(cameraTilt - 16, 0, MOST);
  return lean < 4 ? 0 : lean;
}
/** @param half half length of the craft, metres */
export function leanOn(pos: Vector3, quat: Quaternion, lean: number, half: number): void {
  pos.y += Math.sin(lean * DEG) * half + (lean ? 0.02 : 0);
  quat.multiply(q.setFromAxisAngle(X, -lean * DEG));
}

export class StartStand {
  readonly root = new Group();
  private readonly geometries: BufferGeometry[] = [];

  constructor(engine: Engine, lean: number, half: number) {
    const { materials } = engine;
    const w = half * 0.42;
    const l = half * 0.8;
    const low = 0.012;
    const high = low + Math.tan(lean * DEG) * 2 * l;
    // Side view: a triangle that rises towards the tail (+Z)
    const P = [[-w, 0, -l], [w, 0, -l], [w, 0, l], [-w, 0, l], [-w, low, -l], [w, low, -l], [w, high, l], [-w, high, l]];
    const pos: number[] = [];
    for (const f of [[4, 7, 6, 5], [0, 4, 5, 1], [2, 6, 7, 3], [1, 5, 6, 2], [3, 7, 4, 0]]) for (const i of [0, 1, 2, 0, 2, 3]) pos.push(...P[f[i]]);
    const body = new BufferGeometry();
    body.setAttribute('position', new Float32BufferAttribute(pos, 3));
    body.setAttribute('uv', new Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    body.computeVertexNormals();
    const foam = new BoxGeometry(w * 0.3, 0.012, l * 1.9);
    this.geometries.push(body, foam);
    const add = (g: BufferGeometry, color: string, roughness: number): Mesh => {
      const m = new Mesh(g, materials.plain({ color, roughness }));
      m.castShadow = m.receiveShadow = true;
      this.root.add(m);
      return m;
    };
    add(body, '#1d2023', 0.6);
    for (const s of [-1, 1]) {
      const m = add(foam, '#f26a1b', 0.9);
      m.position.set(s * w * 0.72, (low + high) / 2 + 0.006, 0);
      m.rotation.x = -lean * DEG;
    }
    this.root.name = 'start stand';
  }
  dispose(): void { this.root.removeFromParent(); for (const g of this.geometries) g.dispose(); }
}
