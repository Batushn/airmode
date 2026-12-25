// Soft shadow of the drone on the bench: its outline is projected from many points of the soft boxes and added up over a few frames.
// The result is what an area light really does: hard under the feet, melting away under the props.
import * as THREE from 'three';
import { lightSamples, type LightSample } from './light';

const SAMPLES = 256;
const tmp = new THREE.Color();

export class ContactShadow {
  /** Light that is taken away, per channel. */
  readonly texture: THREE.Texture;
  /** Half of the side of the square covered on the bench, metres. */
  readonly extent = { value: 1 };
  /** Turns the running sum into an estimate, so the shadow is there with the first frame and only gets cleaner. */
  readonly gain = { value: 1 };
  private readonly target: THREE.WebGLRenderTarget;
  private readonly scene = new THREE.Scene();
  /** The shader projects on its own. This one only has to contain everything, or small drones are culled and cast nothing. */
  private readonly camera = new THREE.OrthographicCamera(-50, 50, 50, -50, -50, 50);
  private readonly material: THREE.ShaderMaterial;
  private readonly fade: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly samples: LightSample[] = lightSamples(SAMPLES);
  private done = 0;
  private moving = false;
  private turn = 0;

  constructor(private readonly renderer: THREE.WebGLRenderer, readonly size = 768) {
    this.target = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    this.texture = this.target.texture;
    this.material = new THREE.ShaderMaterial({
      name: 'DroneContact', side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      // All fragments of one sample share a depth: the first one counts, the rest is behind it.
      depthFunc: THREE.LessDepth, depthWrite: true,
      uniforms: { uDir: { value: new THREE.Vector3(0, 1, 0) }, uColor: { value: new THREE.Color() }, uScale: { value: 1 } },
      vertexShader: 'attribute vec4 aCol; varying float vA; uniform vec3 uDir; uniform float uScale; void main() { vec3 p = (modelMatrix * vec4(position, 1.0)).xyz; vec2 q = p.xz - uDir.xz * (max(p.y, 0.0) / uDir.y); vA = aCol.a; gl_Position = vec4(q * uScale, 0.5, 1.0); }',
      fragmentShader: 'varying float vA; uniform vec3 uColor; void main() { gl_FragColor = vec4(uColor * vA, 1.0); }',
    });
    this.scene.overrideMaterial = this.material;
    this.scene.matrixWorldAutoUpdate = false;
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.fade = new THREE.Mesh(tri, new THREE.ShaderMaterial({
      name: 'DroneContactFade', transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { uKeep: { value: 0 } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform float uKeep; void main() { gl_FragColor = vec4(uKeep); }',
    }));
    this.fade.frustumCulled = false;
  }

  /** Start again, e.g. for another drone. `moving` keeps a rolling average while parts are on their way. */
  restart(moving = false): void { this.moving = moving; if (!moving) this.done = 0; }
  get settled(): boolean { return this.done >= SAMPLES && !this.moving; }

  /** Adds a few samples. `what` is the level of the model to project; its world matrices have to be current. */
  update(what: THREE.Object3D, extent: number, perFrame = 8): void {
    if (this.settled) return;
    const r = this.renderer, keep = r.getRenderTarget(), u = this.material.uniforms;
    this.extent.value = extent;
    r.setRenderTarget(this.target);
    if (this.moving) {
      // Exponential average: old samples fade while new ones come in.
      const k = Math.min(1, (perFrame / SAMPLES) * 7);
      this.fade.material.uniforms.uKeep!.value = 1 - k;
      r.render(this.fade, this.camera);
      this.turn = (this.turn + perFrame) % SAMPLES;
      this.draw(what, this.turn, perFrame, k * SAMPLES / perFrame, u);
      this.done = 0; this.gain.value = 1;
    } else {
      if (this.done === 0) { const a = r.getClearAlpha(); r.getClearColor(tmp); r.setClearColor(0x000000, 0); r.clear(true, true, false); r.setClearColor(tmp, a); }
      this.draw(what, this.done, Math.min(perFrame, SAMPLES - this.done), 1, u);
      this.done = Math.min(SAMPLES, this.done + perFrame);
      this.gain.value = SAMPLES / this.done;
    }
    r.setRenderTarget(keep);
  }

  private draw(what: THREE.Object3D, from: number, n: number, gain: number, u: Record<string, THREE.IUniform>): void {
    const r = this.renderer, visible = what.visible;
    u.uScale!.value = 1 / this.extent.value;
    what.visible = true;
    // Borrowed, not moved: the drone stays a child of its own parent.
    this.scene.children = [what];
    for (let i = 0; i < n; i++) {
      const s = this.samples[(from + i) % SAMPLES]!;
      (u.uDir!.value as THREE.Vector3).copy(s.dir);
      (u.uColor!.value as THREE.Color).copy(s.color).multiplyScalar(gain);
      r.clear(false, true, false);
      r.render(this.scene, this.camera);
    }
    this.scene.children = [];
    what.visible = visible;
  }
  dispose(): void { this.target.dispose(); this.material.dispose(); this.fade.geometry.dispose(); this.fade.material.dispose(); }
}
