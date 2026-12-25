// Help drawn into the world: brackets on the next gate, a trail of soft arrows along the racing line. Out of sight the gate gets a pointer in the interface (Session.pointAtGate).
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, ShaderMaterial, Vector3 } from 'three';
import type { ResolvedGate } from '../core/types';
import { lineAt, nearestOn, type LinePath } from './line';
import { clamp, ease, smoothstep } from './maths';

const ARROWS = 24;
const CORNERS = 8;

/** Unlit, a constant brightness in the picture whatever the exposure of the map is. `aFade` and `aTint` are per instance or per vertex. */
export function glow(): ShaderMaterial {
  return new ShaderMaterial({
    name: 'guide', transparent: true, depthWrite: false, side: DoubleSide,
    uniforms: { uLevel: { value: 1 }, uNear: { value: 0 } },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute float aFade; attribute vec3 aTint; varying float vFade; varying vec3 vTint; uniform float uNear;
      void main() {
        vec4 at = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          at = instanceMatrix * at;
        #endif
        vec4 mvPosition = modelViewMatrix * at;
        gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        // Nothing bright may hang right in front of the lens.
        vFade = aFade * (uNear > 0.0 ? smoothstep(uNear * 0.3, uNear, length(mvPosition.xyz)) : 1.0); vTint = aTint;
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform float uLevel; varying float vFade; varying vec3 vTint;
      void main() {
        if (vFade < 0.004) discard;
        #include <logdepthbuf_fragment>
        gl_FragColor = vec4(vTint * uLevel, vFade);
      }`,
  });
}
class Marks {
  readonly mesh: InstancedMesh;
  readonly fade: InstancedBufferAttribute;
  readonly tint: InstancedBufferAttribute;
  constructor(geometry: BufferGeometry, material: ShaderMaterial, count: number) {
    this.fade = new InstancedBufferAttribute(new Float32Array(count), 1);
    this.tint = new InstancedBufferAttribute(new Float32Array(count * 3).fill(1), 3);
    geometry.setAttribute('aFade', this.fade);
    geometry.setAttribute('aTint', this.tint);
    this.mesh = new InstancedMesh(geometry, material, count);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = false;
    this.mesh.renderOrder = 20;
  }
  dirty(): void { this.mesh.instanceMatrix.needsUpdate = this.fade.needsUpdate = this.tint.needsUpdate = true; }
}

function shape(p: number[], index: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(p, 3));
  g.setIndex(index);
  return g;
}
/** Arrow head in the XZ plane, 1 m wide, points to -Z. */
const chevron = (): BufferGeometry => shape([-0.5, 0, 0.3, 0, 0, -0.18, 0.5, 0, 0.3, 0.5, 0, 0.52, 0, 0, 0.06, -0.5, 0, 0.52], [0, 1, 4, 0, 4, 5, 1, 2, 3, 1, 3, 4]);
/** Corner bracket in the XY plane, outer corner at the origin, legs along -X and -Y, 1 m long. It lies inside the opening: the frame would hide it. */
const bracket = (): BufferGeometry => { const w = -0.11; return shape([0, 0, 0, -1, 0, 0, -1, w, 0, w, w, 0, w, -1, 0, 0, -1, 0], [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5]); };

const m = new Matrix4();
const m2 = new Matrix4();
const p = new Vector3();
const t = new Vector3();
const r = new Vector3();
const u = new Vector3();
const s = new Vector3();
const q = new Quaternion();
const UP = new Vector3(0, 1, 0);
export const NEXT = new Color(0.16, 1.0, 0.62);
export const AFTER = new Color(0.85, 0.92, 1.0);
export const MISS = new Color(1.0, 0.36, 0.12);
const LINE = new Color(0.55, 0.9, 1.0);
/** The arrows stand up towards the pilot. Flat ones would be seen edge on from the height of the line. */
const RAISE = (52 * Math.PI) / 180;

export class RaceGuide {
  readonly root = new Group();
  private readonly material = glow();
  private readonly arrows = new Marks(chevron(), this.material, ARROWS);
  private readonly corners = new Marks(bracket(), this.material, CORNERS);
  private line: LinePath | null = null;
  private strong = false;
  private at = 0;
  private shown = 0;
  private time = 0;
  private gate: ResolvedGate | undefined;
  private second: ResolvedGate | undefined;
  private missed = false;

  /** Gate that is due now. */
  get target(): ResolvedGate | undefined { return this.gate; }
  get off(): boolean { return this.missed; }

  constructor() {
    this.root.name = 'race guide';
    this.root.add(this.arrows.mesh, this.corners.mesh);
    this.arrows.mesh.visible = false;
    this.corners.mesh.visible = false;
  }
  /** @param strong for pilots who do not know the way yet: brighter arrows in the colour of the next gate */
  setLine(line: LinePath | null, strong = false): void { this.line = line; this.strong = strong; this.at = 0; this.arrows.mesh.visible = !!line; }
  /** Jumps to the part of the line that belongs to a gate pass (0 = from the start). */
  seek(pass: number): void { this.at = pass > 0 && this.line ? this.line.gateS[Math.min(pass, this.line.gateS.length) - 1] ?? 0 : 0; }

  setGates(next: ResolvedGate | undefined, after: ResolvedGate | undefined, missed: boolean): void {
    if (next === this.gate && after === this.second && missed === this.missed) return;
    this.gate = next; this.second = after; this.missed = missed;
    this.corners.mesh.visible = !!next;
    this.place(0, next, missed ? MISS : NEXT, 0.95);
    this.place(4, after === next ? undefined : after, AFTER, 0.3);
    this.corners.dirty();
  }
  private place(first: number, g: ResolvedGate | undefined, tint: Color, fade: number): void {
    for (let i = 0; i < 4; i++) {
      this.corners.fade.setX(first + i, g ? fade : 0);
      this.corners.tint.setXYZ(first + i, tint.r, tint.g, tint.b);
      if (!g) continue;
      const sx = i & 1 ? 1 : -1;
      const sy = i & 2 ? 1 : -1;
      const size = clamp(Math.min(g.size[0], g.size[1]) * 0.24, 0.05, 1.2);
      m2.makeScale(sx * size, sy * size, size).setPosition((sx * g.size[0]) / 2, (sy * g.size[1]) / 2, 0);
      this.corners.mesh.setMatrixAt(first + i, m.multiplyMatrices(g.matrix, m2));
    }
  }

  /** @param exposure exposure of the renderer, so that the marks look the same by day and at night */
  update(dt: number, drone: Vector3, speed: number, exposure: number, showLine: boolean): void {
    this.time += dt;
    this.material.uniforms.uLevel.value = 0.85 / Math.max(1e-4, exposure);
    if (this.gate) {
      // The brackets step back while flying through, nothing may cover the view into the gate.
      const d = p.setFromMatrixPosition(this.gate.matrix).distanceTo(drone);
      const near = smoothstep(this.gate.size[0] * 0.8, this.gate.size[0] * 4, d);
      const pulse = this.missed ? 0.7 + 0.3 * Math.sin(this.time * 7) : 1;
      for (let i = 0; i < 4; i++) this.corners.fade.setX(i, (0.15 + 0.8 * near) * pulse);
      this.corners.fade.needsUpdate = true;
    }
    const line = this.line;
    this.shown += ((showLine && line ? 1 : 0) - this.shown) * ease(dt, 0.25);
    this.arrows.mesh.visible = !!line && this.shown > 0.01;
    if (!line || !this.arrows.mesh.visible) return;
    this.at = Math.max(this.at, nearestOn(line, drone, this.at - 2, this.at + 12 + speed * 0.5));
    const scale = clamp(line.length / Math.max(1, line.gateS.length) / 28, 0.16, 1);
    const gap = 3.4 * scale, tint = this.strong ? NEXT : LINE;
    const first = Math.ceil((this.at + 2.2 * scale) / gap);
    for (let i = 0; i < ARROWS; i++) {
      const d = (first + i) * gap;
      const ahead = d - this.at;
      const fade = d >= line.length ? 0 : smoothstep(2 * scale, 9 * scale, ahead) * (1 - smoothstep(ARROWS * gap * 0.45, ARROWS * gap * 0.95, ahead)) * (this.strong ? 0.9 : 0.55) * this.shown;
      this.arrows.fade.setX(i, fade);
      this.arrows.tint.setXYZ(i, tint.r, tint.g, tint.b);
      if (fade <= 0) continue;
      lineAt(line.pos, line, d, p);
      lineAt(line.tan, line, d, t).normalize();
      r.crossVectors(t, UP);
      if (r.lengthSq() < 0.02) r.set(1, 0, 0);
      r.normalize();
      u.crossVectors(r, t);
      p.addScaledVector(u, -0.55 * scale);
      const back = t.negate().multiplyScalar(Math.cos(RAISE)).addScaledVector(u, -Math.sin(RAISE));
      m.makeBasis(r, u.crossVectors(back, r), back);
      q.setFromRotationMatrix(m);
      this.arrows.mesh.setMatrixAt(i, m.compose(p, q, s.setScalar(0.7 * scale)));
    }
    this.arrows.dirty();
  }
  dispose(): void {
    this.root.removeFromParent();
    this.arrows.mesh.geometry.dispose(); this.corners.mesh.geometry.dispose();
    this.arrows.mesh.dispose(); this.corners.mesh.dispose();
    this.material.dispose();
  }
}
