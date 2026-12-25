// Cascaded sun shadows in one depth atlas. Cascades surround the camera instead of following the view frustum: an FPV lens sees almost
// everything around it anyway, and far cascades stay valid while the drone turns, so they are redrawn a few times per second only.
import * as THREE from 'three';
import type { FrameBlock } from './frame';
import { MAX_CASCADES } from './frame';

/** Objects on this layer cast shadows but are not drawn by the camera. */
export const LAYER_SHADOW_ONLY = 1;
const LAYER_TRIGGER = 30;

interface Cascade {
  radius: number;
  /** Longest time between two updates in seconds. */
  period: number;
  camera: THREE.OrthographicCamera;
  frustum: CasterFrustum;
  viewport: THREE.Vector4;
  center: THREE.Vector3; // light space, snapped
  age: number;
  valid: boolean;
}

/** Skips casters that would cover less than a texel or two. */
class CasterFrustum extends THREE.Frustum {
  minRadius = 0;
  override intersectsSphere(s: THREE.Sphere): boolean { return s.radius >= this.minRadius && super.intersectsSphere(s); }
}

const LEVELS: { tile: number; radii: number[]; filter: number }[] = [
  { tile: 0, radii: [], filter: 0 },
  { tile: 1024, radii: [16, 95], filter: 1 },
  { tile: 1536, radii: [11, 48, 230], filter: 2 },
  { tile: 2048, radii: [8, 32, 135, 620], filter: 3 },
];
const PERIODS = [0, 1 / 40, 0.14, 0.9];
/** Height of the slab above a cascade in which casters are found. */
const CASTER_RANGE = 700;

/** Feeds three's shadow pass with whichever tiles of the atlas are due. */
class AtlasShadow extends THREE.LightShadow {
  due: Cascade[] = [];
  constructor(private owner: SunShadows) { super(new THREE.OrthographicCamera()); }
  override updateMatrices(): void { /* the cascades are placed by SunShadows */ }
  override getViewportCount(): number { return this.due.length; }
  override getFrameExtents(): THREE.Vector2 { return this.owner.grid; }
  override getViewport(i: number): THREE.Vector4 {
    // three clears once before the first tile, the scissor of the target limits that. Later tiles are cleared here.
    if (i > 0) this.owner.clearTile(this.due[i]!);
    return this.due[i]!.viewport;
  }
  getCamera(i = 0): THREE.Camera { return this.due[i]!.camera; }
  override getFrustum(i = 0): THREE.Frustum { return this.due[i]!.frustum; }
}

export class SunShadows {
  readonly grid = new THREE.Vector2(1, 1);
  readonly light = new THREE.DirectionalLight(0xffffff, 0);
  readonly debug = { drawn: 0 };
  filter = 0;
  target: THREE.WebGLRenderTarget | null = null;
  blockers: THREE.WebGLRenderTarget | null = null;
  private shadow = new AtlasShadow(this);
  private cascades: Cascade[] = [];
  private tile = 0;
  private trigger = new THREE.PerspectiveCamera();
  /**
   * The world under another name. three keeps the set of lamps per scene, and a set that changes between the shadow pass and the picture makes it
   * look up the program of every material again, in every frame: a fifth of all script time and most of the garbage.
   */
  private readonly stage = new THREE.Scene();
  private dir = new THREE.Vector3(0, 1, 0);
  private toLight = new THREE.Matrix4();
  private fromLight = new THREE.Matrix4();
  private softness = 0;
  private reversed: boolean;
  private quad: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private quadCam = new THREE.OrthographicCamera();
  private canSoften: boolean;
  private tmp = new THREE.Vector3();
  private fwd = new THREE.Vector3();
  private want = new THREE.Vector3();
  private box = new THREE.Vector4();
  private clip = new THREE.Matrix4();

  constructor(private renderer: THREE.WebGLRenderer, private frame: FrameBlock) {
    this.light.castShadow = true;
    this.light.layers.set(LAYER_TRIGGER);
    (this.light as { shadow: unknown }).shadow = this.shadow;
    this.trigger.layers.set(LAYER_TRIGGER);
    this.shadow.camera.layers.mask = 1 | (1 << LAYER_SHADOW_ONLY);
    this.shadow.autoUpdate = false;
    this.stage.matrixWorldAutoUpdate = false;
    this.reversed = renderer.state.buffers.depth.getReversed();
    this.canSoften = renderer.extensions.has('OES_texture_float_linear') && renderer.extensions.has('EXT_color_buffer_float');
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      name: 'ShadowBlockers', depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      uniforms: { tDepth: { value: null }, uTile: { value: new THREE.Vector4() }, uTexel: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      // Highest caster of a 16 texel neighbourhood. The overlap with the next cell lets bilinear lookups see a caster just outside.
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform highp sampler2D tDepth; uniform vec4 uTile; uniform float uTexel;
        void main() {
          float top = 0.0;
          for (int y = 0; y < 8; y++) for (int x = 0; x < 8; x++) {
            vec2 t = vUv + (vec2(float(x), float(y)) - 3.5) * 2.0 * uTexel;
            if (min(t.x, t.y) < 0.0 || max(t.x, t.y) > 1.0) continue;
            float d = textureLod(tDepth, t * uTile.zw + uTile.xy, 0.0).r;
            ${this.reversed ? '' : 'd = 1.0 - d;'}
            top = max(top, d);
          }
          gl_FragColor = vec4(top);
        }`,
    }));
    this.quad.frustumCulled = false;
  }

  get count(): number { return this.cascades.length; }

  configure(level: number, viewDistance: number): void {
    const def = LEVELS[THREE.MathUtils.clamp(level, 0, 3)]!;
    const maxTile = Math.floor(this.renderer.capabilities.maxTextureSize / 2);
    const tile = Math.min(def.tile, maxTile);
    this.filter = def.filter === 3 && !this.canSoften ? 2 : def.filter;
    if (tile === this.tile && def.radii.length === this.cascades.length) { this.stretch(def.radii, viewDistance); return; }
    this.disposeTargets();
    this.tile = tile;
    const n = def.radii.length;
    this.grid.set(n > 1 ? 2 : 1, n > 2 ? 2 : 1);
    this.cascades = def.radii.map((radius, i) => ({
      radius, period: PERIODS[i]!, camera: new THREE.OrthographicCamera(), frustum: new CasterFrustum(),
      viewport: new THREE.Vector4(i % 2, i >> 1, 1, 1), center: new THREE.Vector3(), age: 1e9, valid: false,
    }));
    this.stretch(def.radii, viewDistance);
    if (!n) return;
    const w = tile * this.grid.x, h = tile * this.grid.y;
    const depth = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    depth.format = THREE.DepthFormat;
    depth.compareFunction = this.reversed ? THREE.GreaterEqualCompare : THREE.LessEqualCompare;
    depth.minFilter = depth.magFilter = THREE.LinearFilter;
    // The colour attachment is never read, one byte per texel is the smallest legal one.
    this.target = new THREE.WebGLRenderTarget(w, h, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthTexture: depth, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.target.scissorTest = true;
    this.shadow.map = this.target;
    this.shadow.mapSize.set(tile, tile);
    if (this.filter === 3) {
      this.blockers = new THREE.WebGLRenderTarget(w / 8, h / 8, { format: THREE.RedFormat, type: THREE.FloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    }
    this.prepare();
  }
  /** Creates the textures right away. A sky without sun never draws into them, but the materials still bind them. */
  prepare(): void { for (const t of [this.target, this.blockers]) if (t) this.renderer.initRenderTarget(t); }

  private stretch(radii: number[], viewDistance: number): void {
    const last = radii.length - 1;
    this.cascades.forEach((c, i) => {
      const r = i === last && i > 0 ? radii[i]! * THREE.MathUtils.clamp(viewDistance, 0.6, 1.5) : radii[i]!;
      if (r !== c.radius) { c.radius = r; c.valid = false; }
    });
  }

  /** dir points towards the sun, softness is the apparent size of the sun in radians. */
  setSun(dir: THREE.Vector3, softness: number): void {
    this.dir.copy(dir).normalize();
    this.softness = softness;
    const up = Math.abs(this.dir.y) > 0.99 ? this.tmp.set(0, 0, 1) : this.tmp.set(0, 1, 0);
    this.fromLight.lookAt(this.dir, new THREE.Vector3(), up);
    this.toLight.copy(this.fromLight).transpose();
    this.invalidate();
  }
  /** Forces a redraw of all cascades, e.g. after the world changed. */
  invalidate(): void { for (const c of this.cascades) c.valid = false; }

  clearTile(c: Cascade): void {
    const t = this.tile;
    this.renderer.state.scissor(this.box.set(c.viewport.x * t, c.viewport.y * t, t, t));
    this.renderer.clear(false, true, false);
  }

  /** Draws the tiles that are due and writes the lookup constants. `pixel` is half the angle of a pixel. */
  update(scene: THREE.Scene, camera: THREE.Camera, dt: number, enabled: boolean, pixel: number): void {
    this.debug.drawn = 0;
    const f = this.frame, n = this.cascades.length;
    if (!enabled || !n || !this.target) { f.set('shMisc', 0, 0, 0, 0); return; }
    const e = this.toLight.elements;
    f.set('shX', e[0]!, e[4]!, e[8]!, 0); f.set('shY', e[1]!, e[5]!, e[9]!, 0); f.set('shZ', e[2]!, e[6]!, e[10]!, 0);
    camera.getWorldDirection(this.fwd);
    const pos = this.tmp.setFromMatrixPosition(camera.matrixWorld);
    const due = this.shadow.due;
    due.length = 0;
    let best: Cascade | null = null, bestScore = 1;
    const want = this.want;
    for (let i = 0; i < n; i++) {
      const c = this.cascades[i]!;
      c.age += dt;
      // Lean towards the view direction, less for the far ones that should survive a turn.
      want.copy(pos).addScaledVector(this.fwd, c.radius * (i === 0 ? 0.45 : 0.2)).applyMatrix4(this.toLight);
      const drift = c.valid ? Math.max(Math.abs(want.x - c.center.x), Math.abs(want.y - c.center.y), Math.abs(want.z - c.center.z) * 0.4) / c.radius : 1e9;
      if (i === 0 || !c.valid || drift > 0.45) { this.place(c, want); due.push(c); continue; }
      const score = Math.max(c.age / c.period, drift / 0.15);
      if (score > bestScore) { bestScore = score; best = c; }
    }
    // At most one of the far cascades per frame, whichever waits longest: the cost per frame stays even.
    if (best && due.length < 2) {
      const i = this.cascades.indexOf(best);
      want.copy(pos).addScaledVector(this.fwd, best.radius * (i === 0 ? 0.45 : 0.2)).applyMatrix4(this.toLight);
      this.place(best, want);
      due.push(best);
    }
    this.draw(scene);
    f.set('shMisc', n, this.softness, 1 / (this.tile * this.grid.x), pixel);
    const t = this.tile;
    for (let i = 0; i < n; i++) {
      const c = this.cascades[i]!;
      const s = 0.5 / c.radius;
      f.set('shC', s, 0.5 - c.center.x * s, 0.5 - c.center.y * s, (2 * c.radius) / t, i);
      f.set('shT', c.viewport.x / this.grid.x, c.viewport.y / this.grid.y, 1 / this.grid.x, 1 / this.grid.y, i);
      const range = c.camera.far - c.camera.near;
      f.set('shD', 1 / range, 1 - (c.camera.position.dot(this.dir) - c.camera.near) / range, 0, 0, i);
    }
    for (let i = n; i < MAX_CASCADES; i++) f.set('shC', 0, -9, -9, 1, i);
  }

  private place(c: Cascade, want: THREE.Vector3): void {
    const texel = (2 * c.radius) / this.tile;
    c.center.set(Math.round(want.x / texel) * texel, Math.round(want.y / texel) * texel, Math.round(want.z / 8) * 8);
    const cam = c.camera;
    cam.left = -c.radius; cam.right = c.radius; cam.top = c.radius; cam.bottom = -c.radius;
    cam.near = 0; cam.far = CASTER_RANGE + c.radius * 2.5;
    cam.position.set(c.center.x, c.center.y, c.center.z + CASTER_RANGE).applyMatrix4(this.fromLight);
    cam.quaternion.setFromRotationMatrix(this.fromLight);
    (cam as unknown as { _reversedDepth: boolean })._reversedDepth = this.reversed;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    c.frustum.setFromProjectionMatrix(this.clip.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), THREE.WebGLCoordinateSystem, this.reversed);
    c.frustum.minRadius = texel * 1.6;
    c.age = 0;
    c.valid = true;
  }

  private draw(scene: THREE.Scene): void {
    const r = this.renderer, due = this.shadow.due, target = this.target!;
    if (!due.length) return;
    const t = this.tile, first = due[0]!;
    target.scissor.set(first.viewport.x * t, first.viewport.y * t, t, t);
    this.shadow.needsUpdate = true;
    // A render with a camera that sees nothing runs three's shadow pass alone. The world pass afterwards has no casting light,
    // which keeps three's own shadow code out of the materials.
    const auto = r.autoClear;
    r.autoClear = false;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    this.stage.children = scene.children;
    r.render(this.stage, this.trigger);
    r.shadowMap.enabled = false;
    this.debug.drawn = due.length;
    if (this.blockers) this.reduce(due);
    r.autoClear = auto;
  }

  private reduce(due: Cascade[]): void {
    const r = this.renderer, gl = r.getContext() as WebGL2RenderingContext;
    const depth = this.target!.depthTexture!;
    const u = this.quad.material.uniforms;
    u.tDepth!.value = depth;
    u.uTexel!.value = 1 / this.tile;
    // The comparison mode belongs to the texture, a plain read needs it off for the moment.
    const handle = (r.properties.get(depth) as { __webglTexture?: WebGLTexture }).__webglTexture!;
    r.state.activeTexture(gl.TEXTURE0);
    r.state.bindTexture(gl.TEXTURE_2D, handle);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.NONE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    const b = this.blockers!, s = this.tile / 8;
    for (const c of due) {
      u.uTile!.value.set(c.viewport.x / this.grid.x, c.viewport.y / this.grid.y, 1 / this.grid.x, 1 / this.grid.y);
      b.viewport.set(c.viewport.x * s, c.viewport.y * s, s, s);
      r.setRenderTarget(b);
      r.render(this.quad, this.quadCam);
    }
    r.state.activeTexture(gl.TEXTURE0);
    r.state.bindTexture(gl.TEXTURE_2D, handle);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  }

  private disposeTargets(): void {
    this.target?.depthTexture?.dispose();
    this.target?.dispose();
    this.blockers?.dispose();
    this.target = this.blockers = null;
    (this.shadow as { map: THREE.WebGLRenderTarget | null }).map = null;
  }
  dispose(): void { this.disposeTargets(); this.quad.geometry.dispose(); this.quad.material.dispose(); }
}
