// Rain, snow, dust and leaves around the camera. All movement happens in the vertex shader, the CPU only sets a few numbers per frame.
import * as THREE from 'three';
import type { EnvDef } from '../../core/types';
import type { Engine } from '../../render/engine';
import { lateFunctions } from '../terrain/shader';
import type { Terrain } from '../terrain/terrain';
import { FLAKE_FRAGMENT, FLAKE_VERTEX, LEAF_FRAGMENT, LEAF_VERTEX, LIT, RAIN_FRAGMENT, RAIN_VERTEX, SPLASH_FRAGMENT, SPLASH_VERTEX, VEIL_FRAGMENT, VEIL_VERTEX } from './shaders';

type Kind = 'none' | 'rain' | 'snow' | 'dust' | 'leaves';
interface Layer { mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; max: number; u: Record<string, THREE.IUniform> }
/** Particles at amount 1 on `high`. */
const COUNT = { low: 0.35, medium: 0.7, high: 1, ultra: 1.6 } as const;

function quads(max: number): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const r = new Float32Array(max * 4);
  // golden ratio sequence: even coverage with every count
  for (let i = 0; i < max; i++) { r[i * 4] = (i * 0.8191725134) % 1; r[i * 4 + 1] = (i * 0.6710436067) % 1; r[i * 4 + 2] = (i * 0.5497004779) % 1; r[i * 4 + 3] = (i * 0.6180339887) % 1; }
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(r, 4));
  return g;
}

export class Weather {
  readonly root = new THREE.Group();
  /** 0..1: water on the lens. The feed of the goggles may show it. */
  lens = 0;
  private kind: Kind = 'none';
  private amount = 0;
  private layers: Layer[] = [];
  private quality = '';
  private readonly eye = new THREE.Vector3();
  private readonly last = new THREE.Vector3();
  private readonly speed = new THREE.Vector3();
  private readonly fall = new THREE.Vector3();
  private readonly drift = new THREE.Vector3();
  private readonly forward = new THREE.Vector3();
  private fresh = true;

  constructor(private readonly engine: Engine, env: EnvDef, private readonly terrain?: Terrain) {
    this.root.name = 'weather';
    this.setEnvironment(env);
  }

  setEnvironment(env: EnvDef): void {
    const w = env.weather, kind: Kind = w && w.amount > 0 ? w.type : 'none';
    this.amount = Math.min(1, Math.max(0, w?.amount ?? 0));
    if (kind === this.kind && this.quality === this.engine.settings.quality) return;
    this.kind = kind;
    this.build();
  }

  private build(): void {
    this.clear();
    this.quality = this.engine.settings.quality;
    const k = COUNT[this.engine.settings.quality];
    if (this.kind === 'rain') {
      this.add('rain near', RAIN_VERTEX, RAIN_FRAGMENT, 10000 * k, { wBox: new THREE.Vector4(22, 15, 1, 0.75) });
      this.add('rain far', RAIN_VERTEX, RAIN_FRAGMENT, 15000 * k, { wBox: new THREE.Vector4(74, 34, 2.4, 0.7) });
      if (this.quality !== 'low') this.add('splashes', SPLASH_VERTEX, SPLASH_FRAGMENT, 2200 * k, { wBox: new THREE.Vector4(26, 0, 1, 1) });
    } else if (this.kind === 'snow') {
      this.add('snow near', FLAKE_VERTEX, FLAKE_FRAGMENT, 12000 * k, { wBox: new THREE.Vector4(20, 14, 1, 0) });
      this.add('snow far', FLAKE_VERTEX, FLAKE_FRAGMENT, 16000 * k, { wBox: new THREE.Vector4(70, 36, 2.2, 0) });
    } else if (this.kind === 'dust') {
      this.add('dust', FLAKE_VERTEX, FLAKE_FRAGMENT, 4200 * k, { wBox: new THREE.Vector4(24, 12, 0.6, 1) });
      if (this.quality !== 'low') this.add('dust veils', VEIL_VERTEX, VEIL_FRAGMENT, 110 * k, { wBox: new THREE.Vector4(90, 12, 6, 1) });
    } else if (this.kind === 'leaves') this.add('leaves', LEAF_VERTEX, LEAF_FRAGMENT, 2400 * k, { wBox: new THREE.Vector4(40, 20, 1, 0) }, false);
  }

  private add(name: string, vertexShader: string, fragmentShader: string, count: number, own: Record<string, THREE.Vector4>, transparent = true): void {
    const max = Math.round(count);
    const u: Record<string, THREE.IUniform> = {
      wBox: { value: own.wBox }, wFall: { value: this.fall }, wDrift: { value: this.drift }, wSpeed: { value: this.speed }, wEye: { value: this.eye }, wAmount: { value: 0 },
      wPixel: { value: 0.001 },
      ...(this.terrain ? { terGeo: this.terrain.uniforms.terGeo, terH: this.terrain.uniforms.terH } : {}),
    };
    const m = new THREE.ShaderMaterial({ name, vertexShader, fragmentShader, uniforms: u, transparent, depthWrite: !transparent, side: THREE.DoubleSide });
    if (this.terrain) m.defines = { W_GROUND: 1 };
    this.engine.materials.patch(m, transparent ? { glass: true } : {});
    lateFunctions(m, LIT);
    const mesh = new THREE.Mesh(quads(max), m);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.renderOrder = 20;
    mesh.raycast = () => undefined;
    this.root.add(mesh);
    this.layers.push({ mesh, max, u });
  }

  /** `velocity` of the camera makes streaks lean into the flight; without it the movement of the camera is used. */
  update(dt: number, _t: number, camera: THREE.Camera, velocity?: THREE.Vector3): void {
    if (this.quality !== this.engine.settings.quality) this.build();
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    if (velocity) this.speed.copy(velocity);
    else if (dt > 1e-4) {
      const k = 1 - Math.exp(-dt * 12);
      this.forward.copy(this.eye).sub(this.last).divideScalar(dt);
      // a cut of the camera is not a movement
      if (this.fresh || this.forward.lengthSq() > 90 * 90) this.speed.set(0, 0, 0); else this.speed.lerp(this.forward, k);
    }
    this.last.copy(this.eye);
    this.fresh = false;

    const wind = this.engine.env?.wind, wx = wind?.x ?? 1.2, wz = wind?.z ?? 0.5;
    if (this.kind === 'rain') this.fall.set(wx * 0.9, -9, wz * 0.9);
    else if (this.kind === 'snow') this.fall.set(wx * 0.8, -1.3, wz * 0.8);
    else if (this.kind === 'dust') this.fall.set(wx, -0.04, wz);
    else this.fall.set(wx * 0.7, -1.1, wz * 0.7);
    // Position in the falling pattern. After some hours it starts over, so that floats stay exact.
    this.drift.addScaledVector(this.fall, dt);
    if (this.drift.lengthSq() > 1e10) this.drift.set(0, 0, 0);

    const size = this.engine.drawn, cam = this.engine.camera, pixel = (2 * Math.tan((cam.fov * Math.PI) / 360)) / Math.max(size.y, 1);
    for (const l of this.layers) {
      l.u.wAmount!.value = this.amount;
      l.u.wPixel!.value = pixel;
      l.mesh.geometry.instanceCount = Math.round(l.max * (0.15 + 0.85 * this.amount));
    }
    // Drops hit the lens when it points into the rain or flies into it, and dry in some seconds
    if (this.kind === 'rain') {
      this.forward.set(0, 0, -1).transformDirection(camera.matrixWorld);
      const hit = Math.max(0, -(this.fall.x - this.speed.x) * this.forward.x - (this.fall.y - this.speed.y) * this.forward.y - (this.fall.z - this.speed.z) * this.forward.z);
      this.lens += (Math.min(1, (hit / 14) * this.amount) - this.lens) * (1 - Math.exp(-dt * 0.5));
    } else this.lens = Math.max(0, this.lens - dt * 0.2);
  }

  private clear(): void {
    for (const l of this.layers) { l.mesh.removeFromParent(); l.mesh.geometry.dispose(); l.mesh.material.dispose(); }
    this.layers = [];
  }
  dispose(): void { this.clear(); this.root.removeFromParent(); }
}
