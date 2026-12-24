// Ghost of a recorded run: a translucent drone that fades away when it comes close to the camera, so that it never covers the gate.
import { BufferAttribute, BufferGeometry, CircleGeometry, Color, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, type Material, type Object3D, type Vector3 } from 'three';
import type { DroneConfig, DroneModel, Recording } from '../core/types';
import { P } from '../sim/gen';
import { smoothstep } from './maths';
import { Playback, makePose, type Pose } from './recording';

export type GhostKind = 'best' | 'author';
const TINT: Record<GhostKind, number> = { best: 0x7fd4ff, author: 0xffc861 };

/** Position, normal and index of everything solid in a model, merged and relative to `root`. Screws and glass are left out. */
export function mergeSolid(root: Object3D): BufferGeometry {
  root.updateWorldMatrix(true, true);
  const inv = root.matrixWorld.clone().invert();
  const parts: { g: BufferGeometry; m: Mesh }[] = [];
  let verts = 0;
  let count = 0;
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh || !visible(mesh, root)) return;
    const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as Material;
    if (mat.transparent) return;
    const g = mesh.geometry;
    if (!g.getAttribute('position')) return;
    if (!g.boundingSphere) g.computeBoundingSphere();
    if (g.boundingSphere!.radius < 0.004) return;
    parts.push({ g, m: mesh });
    verts += g.getAttribute('position').count;
    count += g.index ? g.index.count : g.getAttribute('position').count;
  });
  const pos = new Float32Array(verts * 3);
  const nor = new Float32Array(verts * 3);
  const idx = new Uint32Array(count);
  let v = 0;
  let k = 0;
  for (const { g, m } of parts) {
    const t = g.clone().applyMatrix4(inv.clone().multiply(m.matrixWorld));
    const p = t.getAttribute('position');
    const n = t.getAttribute('normal');
    for (let i = 0; i < p.count; i++) {
      pos[(v + i) * 3] = p.getX(i); pos[(v + i) * 3 + 1] = p.getY(i); pos[(v + i) * 3 + 2] = p.getZ(i);
      if (n) { nor[(v + i) * 3] = n.getX(i); nor[(v + i) * 3 + 1] = n.getY(i); nor[(v + i) * 3 + 2] = n.getZ(i); }
    }
    if (t.index) for (let i = 0; i < t.index.count; i++) idx[k++] = t.index.getX(i) + v; else for (let i = 0; i < p.count; i++) idx[k++] = v + i;
    v += p.count;
    t.dispose();
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(pos, 3));
  out.setAttribute('normal', new BufferAttribute(nor, 3));
  out.setIndex(new BufferAttribute(idx, 1));
  return out;
}
function visible(o: Object3D, root: Object3D): boolean { for (let x: Object3D | null = o; x && x !== root; x = x.parent) if (!x.visible) return false; return true; }

export interface GhostBuilder {
  model(c: DroneConfig): Promise<DroneModel>;
  params(c: DroneConfig): Float32Array;
  patch<T extends Material>(m: T): T;
}

export class Ghost {
  readonly root = new Group();
  readonly pose: Pose = makePose();
  private readonly play: Playback;
  private readonly body: MeshStandardMaterial;
  private readonly depth: MeshBasicMaterial;
  private readonly discs: MeshBasicMaterial;
  private readonly geometries: BufferGeometry[] = [];
  /** Seconds at every gate of the run, if known. */
  constructor(readonly recording: Recording, readonly kind: GhostKind, solid: BufferGeometry, params: Float32Array, patch: GhostBuilder['patch']) {
    this.play = new Playback(recording.data);
    this.root.name = `ghost ${kind}`;
    const color = new Color(TINT[kind]);
    this.body = patch(new MeshStandardMaterial({ color, roughness: 0.45, metalness: 0, transparent: true, opacity: 0.4, depthWrite: false }));
    // Writing the depth first keeps the inner parts from shining through, the ghost reads as one clear shape.
    this.depth = new MeshBasicMaterial({ colorWrite: false, transparent: true });
    this.discs = patch(new MeshBasicMaterial({ color, transparent: true, opacity: 0.12, depthWrite: false, side: 2 }));
    const back = new Mesh(solid, this.depth);
    const front = new Mesh(solid, this.body);
    back.renderOrder = 10; front.renderOrder = 11;
    const rotor = new CircleGeometry(params[P['prop.diameter']] / 2, 24).rotateX(-Math.PI / 2);
    this.geometries.push(solid, rotor);
    this.root.add(back, front);
    for (let i = 0; i < 4; i++) {
      const d = new Mesh(rotor, this.discs);
      const o = P['veh.m0_x'] + i * 3;
      d.position.set(params[o], params[o + 1], params[o + 2]);
      d.renderOrder = 12;
      this.root.add(d);
    }
    this.root.traverse((o) => { o.castShadow = o.receiveShadow = false; });
    this.root.visible = false;
  }
  static async create(recording: Recording, kind: GhostKind, b: GhostBuilder): Promise<Ghost> {
    const model = await b.model(recording.drone);
    const solid = mergeSolid(model.root);
    model.dispose();
    return new Ghost(recording, kind, solid, b.params(recording.drone), (m) => b.patch(m));
  }
  get duration(): number { return this.play.end; }

  /** @param t time since GO */
  update(t: number, camera: Vector3, on: boolean): void {
    if (!on || t < 0 || t > this.play.end + 0.6) { this.root.visible = false; return; }
    const p = this.play.sample(t, this.pose);
    this.root.position.copy(p.pos);
    this.root.quaternion.copy(p.quat);
    const fade = smoothstep(0.9, 4.5, camera.distanceTo(p.pos)) * (1 - smoothstep(this.play.end, this.play.end + 0.6, t));
    this.root.visible = fade > 0.02;
    this.body.opacity = 0.42 * fade;
    this.discs.opacity = 0.12 * fade;
  }
  dispose(): void {
    this.root.removeFromParent();
    for (const g of this.geometries) g.dispose();
    this.body.dispose(); this.depth.dispose(); this.discs.dispose();
  }
}
