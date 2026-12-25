// Everything behind the drone in the showroom goes through a camera with a wide open lens: drawn once, blurred by distance from the focus plane,
// then shown behind the sharp drone. Bright points in the workshop become round discs like in a photograph.
import * as THREE from 'three';
import { HDR_GLSL } from '../../render/glsl';

const FULL = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** Distance in metres from a depth texel, both depth conventions. */
const DEPTH = /* glsl */ `
uniform highp sampler2D tDepth; uniform vec4 uCam; // near, far, focus distance, strength (radius of the blur far away as part of the picture height)
float dist(vec2 uv) {
  float d = textureLod(tDepth, uv, 0.0).r;
  #ifdef REVERSED
    d = 1.0 - d;
  #endif
  return uCam.x * uCam.y / max(uCam.y - d * (uCam.y - uCam.x), 1e-6);
}
float coc(vec2 uv) { float z = dist(uv); return clamp(abs(1.0 - uCam.z / z) - 0.05, 0.0, 1.0) * uCam.w; }
`;

export class Backdrop {
  readonly scene = new THREE.Scene();
  /** Add this to the scene of the engine: it shows the finished picture behind everything. */
  readonly quad: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private sharp: THREE.WebGLRenderTarget | null = null;
  private soft: THREE.WebGLRenderTarget | null = null;
  private fine: THREE.WebGLRenderTarget | null = null;
  private readonly gather: THREE.ShaderMaterial;
  private readonly fill: THREE.ShaderMaterial;
  private readonly screen: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly ortho = new THREE.OrthographicCamera();
  private readonly cam4 = { value: new THREE.Vector4() };
  private readonly px = { value: new THREE.Vector2() };
  calls = 0;

  constructor(private readonly renderer: THREE.WebGLRenderer, taps: number, private readonly samples: number, private readonly scale: number) {
    this.scene.matrixWorldAutoUpdate = false;
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const defines: Record<string, number> = renderer.state.buffers.depth.getReversed() ? { REVERSED: 1 } : {};
    this.gather = new THREE.ShaderMaterial({
      name: 'ShowroomBlur', depthTest: false, depthWrite: false, blending: THREE.NoBlending, defines: { ...defines, TAPS: taps },
      uniforms: { tColor: { value: null }, tDepth: { value: null }, uCam: this.cam4, uPx: this.px },
      vertexShader: FULL,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform sampler2D tColor; uniform vec2 uPx;
        ${HDR_GLSL}
        ${DEPTH}
        void main() {
          float z0 = dist(vUv), c0 = coc(vUv);
          vec3 sum = amDecode(textureLod(tColor, vUv, 0.0).rgb); float w = 1.0;
          // Spiral over the largest disc; a tap counts when its own disc reaches this pixel. That lets lamps spread and keeps sharp things from smearing.
          float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
          for (int i = 1; i <= TAPS; i++) {
            float r = sqrt(float(i) / float(TAPS)) * uCam.w, a = float(i) * 2.39996323 + spin;
            vec2 uv = vUv + vec2(cos(a), sin(a)) * r * vec2(uPx.y / uPx.x, 1.0);
            float c = coc(uv);
            // Something behind the focus plane cannot bleed over a sharper thing in front of it.
            if (dist(uv) > z0) c = min(c, max(c0, 0.0005));
            float k = smoothstep(r - 1.2 / uPx.y, r + 1.2 / uPx.y, c);
            sum += amDecode(textureLod(tColor, uv, 0.0).rgb) * k; w += k;
          }
          gl_FragColor = vec4(amEncode(sum / w), 1.0);
        }`,
    });
    // The spiral leaves gaps in large discs, a second small one closes them.
    this.fill = new THREE.ShaderMaterial({
      name: 'ShowroomBlurFill', depthTest: false, depthWrite: false, blending: THREE.NoBlending, defines: { ...defines },
      uniforms: { tColor: { value: null }, tDepth: { value: null }, uCam: this.cam4, uPx: this.px, uFill: { value: 1.7 / Math.sqrt(taps) } },
      vertexShader: FULL,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform sampler2D tColor; uniform vec2 uPx; uniform float uFill;
        ${HDR_GLSL}
        ${DEPTH}
        void main() {
          float c0 = coc(vUv); vec3 sum = amDecode(textureLod(tColor, vUv, 0.0).rgb) * 1.5; float w = 1.5;
          for (int i = 0; i < 12; i++) {
            float r = (i < 5 ? 0.5 : 1.0) * uFill * c0, a = float(i) * (i < 5 ? 1.2566 : 0.8976);
            vec2 uv = vUv + vec2(cos(a), sin(a)) * r * vec2(uPx.y / uPx.x, 1.0);
            float k = step(c0 * 0.5, coc(uv));
            sum += amDecode(textureLod(tColor, uv, 0.0).rgb) * k; w += k;
          }
          gl_FragColor = vec4(amEncode(sum / w), 1.0);
        }`,
    });
    this.screen = new THREE.Mesh(tri, this.gather);
    this.screen.frustumCulled = false;
    this.quad = new THREE.Mesh(tri, new THREE.ShaderMaterial({
      name: 'ShowroomBackdrop', depthTest: true, depthWrite: true, defines: { ...defines },
      uniforms: { tColor: { value: null }, tSoft: { value: null }, tDepth: { value: null }, uCam: this.cam4, uPx: this.px },
      vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5;
        #ifdef REVERSED
          gl_Position = vec4(position.xy, 1e-5, 1.0);
        #else
          gl_Position = vec4(position.xy, 0.99998, 1.0);
        #endif
      }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform sampler2D tColor; uniform sampler2D tSoft; uniform vec2 uPx;
        ${HDR_GLSL}
        ${DEPTH}
        void main() {
          float c = 0.0; vec2 h = 1.5 / uPx;
          // The widest disc nearby decides, otherwise soft things would end in a hard edge.
          for (int i = 0; i < 4; i++) c = max(c, coc(vUv + (vec2(float(i & 1), float(i >> 1)) * 2.0 - 1.0) * h));
          vec3 soft = vec3(0.0); for (int i = 0; i < 4; i++) soft += textureLod(tSoft, vUv + (vec2(float(i & 1), float(i >> 1)) * 2.0 - 1.0) * h * 0.8, 0.0).rgb * 0.25;
          vec3 col = mix(textureLod(tColor, vUv, 0.0).rgb, soft, smoothstep(0.6, 2.2, c * uPx.y));
          // Alpha 0: the occlusion pass has nothing to darken here.
          gl_FragColor = vec4(col, 0.0);
        }`,
    }));
    this.quad.frustumCulled = false;
    this.quad.renderOrder = -10;
    this.quad.matrixAutoUpdate = false;
  }

  /** Draws the workshop for this camera. `focus` is the distance that stays sharp, `blur` the size of the discs far away as part of the picture height. */
  render(camera: THREE.PerspectiveCamera, width: number, height: number, focus: number, blur: number): void {
    const r = this.renderer, w = Math.max(16, Math.round(width * this.scale)), h = Math.max(16, Math.round(height * this.scale));
    if (!this.sharp || this.sharp.width !== w || this.sharp.height !== h) {
      this.free();
      const depth = new THREE.DepthTexture(w, h, THREE.FloatType);
      depth.format = THREE.DepthFormat;
      this.sharp = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.samples, depthTexture: depth, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
      const half = () => new THREE.WebGLRenderTarget(w >> 1, h >> 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
      this.soft = half(); this.fine = half();
      for (const m of [this.gather, this.fill, this.quad.material]) { m.uniforms.tColor!.value = this.sharp.texture; m.uniforms.tDepth!.value = depth; }
      this.fill.uniforms.tColor!.value = this.soft.texture;
      this.quad.material.uniforms.tSoft!.value = this.fine.texture;
    }
    this.px.value.set(w, h);
    this.cam4.value.set(camera.near, camera.far, focus, blur);
    const keep = r.getRenderTarget(), before = r.info.render.calls;
    this.scene.updateMatrixWorld();
    r.setRenderTarget(this.sharp);
    r.clear(true, true, false);
    r.render(this.scene, camera);
    this.screen.material = this.gather; r.setRenderTarget(this.soft); r.render(this.screen, this.ortho);
    this.screen.material = this.fill; r.setRenderTarget(this.fine); r.render(this.screen, this.ortho);
    r.setRenderTarget(keep);
    this.calls = r.info.render.calls - before;
  }
  private free(): void { this.sharp?.depthTexture?.dispose(); this.sharp?.dispose(); this.soft?.dispose(); this.fine?.dispose(); this.sharp = this.soft = this.fine = null; }
  dispose(): void { this.free(); this.gather.dispose(); this.fill.dispose(); this.quad.material.dispose(); this.quad.geometry.dispose(); }
}
