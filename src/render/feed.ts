// What the radio link does to the picture. Analog goes through a real composite signal: brightness and modulated colour share one wire per
// line, noise is added to the wire, a simple receiver takes it apart again. Dot crawl, colour bleed, coloured snow and streaks follow by
// themselves. Digital works on macroblocks like a video codec that runs out of bits.
import * as THREE from 'three';
import { rng } from './noise';
import type { Screen } from './post';

export interface FeedOpts {
  style: 'clean' | 'digital' | 'analog';
  /** 1 perfect, 0 lost */
  signal: number;
  vignette: number;
  grain: number;
  sharpen: number;
  /** 0..1 water on the lens, see Weather.lens. */
  drops?: number;
  /** 0..1 echoes from walls and metal nearby (analog). Default follows the signal. */
  multipath?: number;
  standard?: 'ntsc' | 'pal';
}

/** Four samples per colour carrier cycle, as many cycles as fit into the visible part of a line. */
const SAMPLES = 752;
const LINES = { ntsc: 480, pal: 576 } as const;

const HASH = /* glsl */ `
float h12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`;
const VARY = 'varying highp vec2 vUv;';

const ENCODE = /* glsl */ `
${VARY} uniform sampler2D tSrc; uniform vec4 uSize; uniform vec4 uLink; uniform vec4 uSync; uniform vec4 uSeed; uniform float uSharp; uniform float uTexel;
// uLink: noise, clicks, echo, picture level. uSync: roll, line jitter, tear, blanking. uSeed: random, time, frame parity, fading
${HASH}
const vec3 Y = vec3(0.299, 0.587, 0.114), I = vec3(0.596, -0.274, -0.322), Q = vec3(0.211, -0.523, 0.312);
vec3 yiq(vec2 uv) { vec3 c = textureLod(tSrc, uv, 0.0).rgb; return vec3(dot(c, Y), dot(c, I), dot(c, Q)); }
float smoothNoise(float x) { float i = floor(x), f = x - i; f = f * f * (3.0 - 2.0 * f); return mix(h12(vec2(i, 3.7)), h12(vec2(i + 1.0, 3.7)), f); }
void main() {
  vec2 px = floor(gl_FragCoord.xy);
  float line = uSize.y - 1.0 - px.y;
  // Fades hit a band of lines, not the whole picture.
  float band = smoothNoise(line * 0.021 + uSeed.y * 5.3) * 0.6 + smoothNoise(line * 0.11 - uSeed.y * 13.0) * 0.4;
  float bad = clamp(1.0 + (band - 0.5) * 2.4 * uSeed.w, 0.0, 2.6);
  // Horizontal oscillator: every line starts a bit early or late, a disturbed group of lines swings back over the next ones.
  float jit = (h12(vec2(line, uSeed.x)) - 0.5) * uSync.y * bad;
  float g = floor(line / 23.0);
  float kick = h12(vec2(g, floor(uSeed.y * 9.0) + 11.0));
  jit += step(1.0 - uSync.z, kick) * (h12(vec2(g, 5.0 + uSeed.x)) - 0.5) * 0.30 * exp(-fract(line / 23.0) * 3.2);
  jit += uSync.z * 0.05 * exp(-line * 0.03) * sin(uSeed.y * 21.0);
  float y = fract((line + 0.5) * uSize.w + uSync.x);
  float x = (px.x + 0.5) * uSize.z + jit;
  vec2 uv = vec2(x, 1.0 - y);
  vec3 c = yiq(uv);
  // The camera sharpens before it sends, that is where the white rims around dark branches come from.
  vec3 s = yiq(uv - vec2(uTexel, 0.0)) + yiq(uv + vec2(uTexel, 0.0));
  c.x += (c.x - s.x * 0.5) * uSharp * (1.0 - 0.8 * textureLod(tSrc, uv, 0.0).a);
  c = mix(c, (c + s * 0.5) * 0.5, vec3(0.35, 0.8, 0.8));
  float inside = step(0.0, x) * step(x, 1.0);
  float phase = mod(px.x + 2.0 * mod(line + uSeed.z, 2.0), 4.0);
  vec2 carrier = phase < 0.5 ? vec2(1.0, 0.0) : phase < 1.5 ? vec2(0.0, 1.0) : phase < 2.5 ? vec2(-1.0, 0.0) : vec2(0.0, -1.0);
  float v = c.x + dot(c.yz, carrier);
  if (uLink.z > 0.0) {
    // Echo: the same signal again, a few hundred nanoseconds later and with turned carrier, shifting while the drone moves.
    float d = 0.012 + 0.02 * smoothNoise(uSeed.y * 0.7 + 4.0);
    vec3 e = yiq(uv - vec2(d, 0.0));
    v += (e.x - 0.35 + dot(e.yz, vec2(-carrier.y, carrier.x))) * uLink.z * (0.5 + 0.8 * band) * (h12(vec2(3.0, floor(uSeed.y * 2.0))) > 0.5 ? 1.0 : -0.7);
  }
  v = mix(0.02, v, inside);
  // Vertical blanking: dark bar with the bright sync serrations, only seen when the picture rolls.
  if (uSync.w > 0.0 && y < 0.055) v = y > 0.02 && y < 0.032 ? 0.32 * step(0.4, fract(x * 2.0)) - 0.05 : 0.0;
  float level = clamp(uLink.w * (2.0 - bad * (1.0 - uLink.w)), 0.0, 1.0);
  float n = h12(px + uSeed.x * vec2(127.1, 311.7)) + h12(px * 1.7 + uSeed.x * vec2(269.5, 183.3)) - 1.0;
  float snow = h12(px * vec2(0.5, 1.0) + uSeed.x * vec2(419.2, 371.9));
  v = mix(snow * snow * 0.95, v, level) + n * uLink.x * bad;
  // Below the threshold of FM reception single clicks turn into bright or dark streaks along the line.
  float cell = floor(px.x / 48.0);
  for (int i = 0; i < 2; i++) {
    float k = cell - float(i);
    float r = h12(vec2(k, line) + uSeed.x * vec2(71.0, 33.0));
    if (r < uLink.y * bad) {
      float q = fract(r * 7919.0), at = px.x - (k + q) * 48.0;
      if (at > 0.0) v += (fract(r * 1237.0) > 0.42 ? 1.0 : -0.9) * exp(-at / (2.0 + 26.0 * q * q)) * (0.5 + 0.5 * fract(r * 331.0));
    }
  }
  gl_FragColor = vec4(v);
}`;

const DECODE = /* glsl */ `
${VARY} uniform sampler2D tSig; uniform vec4 uSize; uniform vec4 uColor; uniform float uParity;
// uColor: saturation, hue error, line phase error, contrast
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float line = uSize.y - 1.0 - float(p.y);
  float luma = 0.0; vec2 chroma = vec2(0.0); float w = 0.0;
  for (int i = -7; i <= 7; i++) {
    int x = clamp(p.x + i, 0, ${SAMPLES - 1});
    float s = texelFetch(tSig, ivec2(x, p.y), 0).r;
    // The short filter has its notch exactly on the carrier. Sharp colour edges slip through it as crawling dots.
    int a = i < 0 ? -i : i;
    if (a <= 2) luma += s * (a == 2 ? 0.125 : 0.25);
    float h = 0.5 + 0.5 * cos(float(i) * 0.39);
    float ph = mod(float(x) + 2.0 * mod(line + uParity, 2.0), 4.0);
    chroma += (ph < 0.5 ? vec2(1.0, 0.0) : ph < 1.5 ? vec2(0.0, 1.0) : ph < 2.5 ? vec2(-1.0, 0.0) : vec2(0.0, -1.0)) * s * h;
    w += h;
  }
  chroma *= 2.0 / w * uColor.x;
  float e = uColor.y + uColor.z * (fract(sin(line * 12.9) * 43758.5) - 0.5);
  chroma = mat2(cos(e), sin(e), -sin(e), cos(e)) * chroma;
  luma = (luma - 0.5) * uColor.w + 0.5 + 0.012;
  gl_FragColor = vec4(clamp(vec3(luma + 0.956 * chroma.x + 0.621 * chroma.y, luma - 0.272 * chroma.x - 0.647 * chroma.y, luma - 1.106 * chroma.x + 1.703 * chroma.y), 0.0, 1.0), 1.0);
}`;

const GOGGLE = /* glsl */ `
${VARY} uniform sampler2D tSrc; uniform vec4 uSize;
void main() {
  // The scaler of the goggles: smooth along the line, a little of the line structure stays.
  float l = vUv.y * uSize.y - 0.5, i = floor(l), f = l - i;
  f = smoothstep(0.12, 0.88, f);
  vec3 c = textureLod(tSrc, vec2(vUv.x, (i + 0.5 + f) * uSize.w), 0.0).rgb;
  gl_FragColor = vec4(c * (0.985 + 0.015 * cos(6.2831853 * (l - i))), 1.0);
}`;

const DIGITAL = /* glsl */ `
${VARY} uniform sampler2D tSrc; uniform vec4 uSize; uniform vec4 uRate; uniform vec2 uSeed; uniform float uSharp;
#ifdef HISTORY
  uniform sampler2D tOld;
#endif
// uRate: dead zone of the detail, share of lost blocks, damaged slices, size of a pixel of the codec
${HASH}
void main() {
  vec2 size = uSize.xy / uRate.w;
  vec2 px = vUv * size;
  vec2 mb = floor(px / 16.0);
  vec2 bl = floor(px / 8.0), in8 = px / 8.0 - bl;
  vec4 mid = textureLod(tSrc, vUv, 0.0);
  vec3 c = mid.rgb;
  vec2 t = uSize.zw;
  {
    // Alpha says how much the motion blurred this pixel: the pattern of the blur is smoothed instead of sharpened.
    vec3 n = textureLod(tSrc, vUv + vec2(t.x, 0.0), 0.0).rgb + textureLod(tSrc, vUv - vec2(t.x, 0.0), 0.0).rgb + textureLod(tSrc, vUv + vec2(0.0, t.y), 0.0).rgb + textureLod(tSrc, vUv - vec2(0.0, t.y), 0.0).rgb;
    c = clamp(c + clamp((c - n * 0.25) * uSharp * 1.4, -0.12, 0.12), 0.0, 1.0);
    if (mid.a > 0.01) {
      vec2 h = t * 0.6667;
      c = mix(c, 0.25 * (textureLod(tSrc, vUv + h, 0.0).rgb + textureLod(tSrc, vUv - h, 0.0).rgb + textureLod(tSrc, vUv + vec2(h.x, -h.y), 0.0).rgb + textureLod(tSrc, vUv + vec2(-h.x, h.y), 0.0).rgb), mid.a);
    }
  }
  // Low frequencies of the 8x8 block: four samples joined linearly inside the block only, so neighbours do not match when little else is sent.
  // The worse the rate, the further inside the samples sit and the less a deblocking filter could hide the grid.
  vec2 o = bl * 8.0; vec2 s = 1.0 / size; float i0 = mix(0.55, 1.5, smoothstep(0.02, 0.11, uRate.x)), i1 = 8.0 - i0;
  vec3 a00 = textureLod(tSrc, (o + vec2(i0, i0)) * s, 0.0).rgb, a10 = textureLod(tSrc, (o + vec2(i1, i0)) * s, 0.0).rgb;
  vec3 a01 = textureLod(tSrc, (o + vec2(i0, i1)) * s, 0.0).rgb, a11 = textureLod(tSrc, (o + vec2(i1, i1)) * s, 0.0).rgb;
  vec2 f = clamp((in8 * 8.0 - i0) / (i1 - i0), 0.0, 1.0);
  vec3 low = mix(mix(a00, a10, f.x), mix(a01, a11, f.x), f.y);
  float busy = dot(abs(a00 - a11) + abs(a10 - a01), vec3(0.6));
  float T = uRate.x * (0.55 + 1.5 * clamp(busy, 0.0, 1.0)) * (0.8 + 0.4 * h12(mb + 3.0));
  vec3 d = c - low;
  float dl = dot(d, vec3(0.299, 0.587, 0.114));
  vec3 dc = d - dl;
  // Weak detail costs bits and goes first, colour detail even earlier.
  dl = sign(dl) * max(abs(dl) - T, 0.0) * (1.0 + T);
  dc *= clamp(1.0 - T * 9.0, 0.0, 1.0);
  vec3 r = low + dl + dc;
  float q = T * 0.35 + 0.0001;
  r = mix(r, floor(r / q + 0.5) * q, clamp(uRate.x * 9.0 - 0.35, 0.0, 0.8));
  #ifdef HISTORY
    float slice = floor(mb.y / 2.0);
    float hurt = step(h12(vec2(slice, uSeed.x)), uRate.z) * step(h12(vec2(slice, uSeed.x + 9.0)), px.x / size.x);
    float lost = max(step(h12(mb + uSeed.x * 17.0), uRate.y), hurt * step(0.25, h12(mb + 31.0 + uSeed.x)));
    if (lost > 0.5) {
      // Lost blocks keep the old picture, moved by a wrong vector now and then.
      vec2 mv = hurt > 0.5 ? (vec2(h12(vec2(slice, uSeed.x + 2.0)), h12(vec2(slice, uSeed.x + 4.0))) - 0.5) * 48.0 : vec2(0.0);
      r = textureLod(tOld, vUv + mv * s, 0.0).rgb;
    }
  #endif
  gl_FragColor = vec4(clamp(r, 0.0, 1.0), 1.0);
}`;

const COPY = `${VARY} uniform sampler2D tSrc; uniform float uGain; void main() { gl_FragColor = vec4(textureLod(tSrc, vUv, 0.0).rgb * uGain, 1.0); }`;

type Rect = { x: number; y: number; w: number; h: number };
const v4 = () => ({ value: new THREE.Vector4() });

export class Feed {
  readonly opts: FeedOpts = { style: 'clean', signal: 1, vignette: 0.35, grain: 0.25, sharpen: 0.3 };
  private width = 1;
  private height = 1;
  private rand = rng(4711);
  private frame = 0;
  private roll = 0;
  private rollSpeed = 0;
  private colour = 1;
  private colourGoal = 1;
  private colourFor = 0;
  private freeze = 0;
  private flash = 1;
  private seed = 0;
  private wobble = 0;
  private sig: THREE.WebGLRenderTarget | null = null;
  private dec: THREE.WebGLRenderTarget | null = null;
  private hist: THREE.WebGLRenderTarget[] = [];
  private fresh = false;
  private mEncode: THREE.ShaderMaterial;
  private mDecode: THREE.ShaderMaterial;
  private mGoggle: THREE.ShaderMaterial;
  private mDigital: THREE.ShaderMaterial;
  private mDigitalHist: THREE.ShaderMaterial;
  private mCopy: THREE.ShaderMaterial;

  constructor(private screen: Screen) {
    this.mEncode = screen.material('CompositeEncode', ENCODE, { tSrc: { value: null }, uSize: v4(), uLink: v4(), uSync: v4(), uSeed: v4(), uSharp: { value: 0 }, uTexel: { value: 0 } });
    this.mDecode = screen.material('CompositeDecode', DECODE, { tSig: { value: null }, uSize: v4(), uColor: v4(), uParity: { value: 0 } });
    this.mGoggle = screen.material('Goggles', GOGGLE, { tSrc: { value: null }, uSize: v4() });
    const d = () => ({ tSrc: { value: null }, tOld: { value: null }, uSize: v4(), uRate: v4(), uSeed: { value: new THREE.Vector2() }, uSharp: { value: 0 } });
    this.mDigital = screen.material('DigitalVideo', DIGITAL, d());
    this.mDigitalHist = screen.material('DigitalVideoLossy', DIGITAL, d(), { HISTORY: 1 });
    this.mCopy = screen.material('Copy', COPY, { tSrc: { value: null }, uGain: { value: 1 } });
  }

  private target: THREE.WebGLRenderTarget | null = null;

  get active(): boolean { return this.opts.style !== 'clean'; }
  resize(w: number, h: number): void {
    if (w === this.width && h === this.height) return;
    this.width = w; this.height = h;
    for (const t of this.hist) t.dispose();
    this.hist = [];
    this.fresh = false;
  }

  /** Draws into `target`, or into the part `out` of the canvas when that is null. */
  render(src: THREE.WebGLRenderTarget, target: THREE.WebGLRenderTarget | null, out: Rect, dt: number, time: number): void {
    this.target = target;
    this.frame++;
    this.seed = this.rand();
    if (this.opts.style === 'analog') this.analog(src, out, dt, time); else this.digital(src, out, dt);
  }

  private analog(src: THREE.WebGLRenderTarget, out: Rect, dt: number, time: number): void {
    const o = this.opts, s = THREE.MathUtils.clamp(o.signal, 0, 1), lines = LINES[o.standard ?? 'ntsc'];
    if (!this.sig || this.sig.height !== lines) {
      this.sig?.dispose(); this.dec?.dispose();
      const base: THREE.RenderTargetOptions = { depthBuffer: false, generateMipmaps: false };
      this.sig = new THREE.WebGLRenderTarget(SAMPLES, lines, { ...base, format: THREE.RedFormat, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
      this.dec = new THREE.WebGLRenderTarget(SAMPLES, lines, { ...base, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    }
    // FM keeps the picture clean for long and then falls off a cliff.
    const weak = 1 - s, cliff = THREE.MathUtils.smoothstep(weak, 0.62, 0.97);
    const noise = 0.022 + 0.10 * weak * weak + 0.30 * cliff;
    const clicks = 0.18 * Math.max(0, weak - 0.38) ** 2.2 + 0.30 * cliff ** 2;
    const level = 1 - 0.94 * THREE.MathUtils.smoothstep(weak, 0.74, 1);
    const echo = (o.multipath ?? 0.55 * THREE.MathUtils.smoothstep(weak, 0.2, 0.6)) * 0.34;

    // Vertical hold slips when the sync pulses drown.
    const slip = THREE.MathUtils.smoothstep(weak, 0.66, 0.92);
    if (this.rollSpeed === 0) { if (slip > 0 && this.rand() < slip * dt * 2.2) this.rollSpeed = (this.rand() < 0.75 ? 1 : -1) * (0.35 + this.rand() * 1.4); }
    else {
      this.roll += this.rollSpeed * dt;
      if (this.rand() < (1.3 - slip) * dt * 2.5) { this.rollSpeed = 0; }
    }
    if (this.rollSpeed === 0 && this.roll !== 0) {
      this.roll -= Math.round(this.roll);
      this.roll *= Math.exp(-dt * 9);
      if (Math.abs(this.roll) < 0.002) this.roll = 0;
    }
    // The receiver drops the colour when it cannot find the burst.
    this.colourFor -= dt;
    if (this.colourFor <= 0) {
      const p = THREE.MathUtils.smoothstep(weak, 0.5, 0.86);
      this.colourGoal = this.rand() < p ? 0 : 1;
      this.colourFor = 0.05 + this.rand() * (this.colourGoal ? 0.8 : 0.35);
    }
    this.colour += (this.colourGoal - this.colour) * Math.min(1, dt * 30);

    const e = this.mEncode.uniforms;
    e.tSrc!.value = src.texture;
    e.uSize!.value.set(SAMPLES, lines, 1 / SAMPLES, 1 / lines);
    e.uLink!.value.set(noise * (0.6 + 1.6 * o.grain), clicks, echo, level);
    e.uSync!.value.set(this.roll, 0.0004 + 0.0022 * weak * weak + 0.02 * cliff, 0.5 * THREE.MathUtils.smoothstep(weak, 0.45, 0.95), this.roll !== 0 ? 1 : 0);
    e.uSeed!.value.set(this.seed, time % 600, this.frame & 1, THREE.MathUtils.smoothstep(weak, 0.1, 0.55));
    e.uSharp!.value = 0.35 + o.sharpen * 1.6;
    e.uTexel!.value = 1 / SAMPLES;
    this.screen.draw(this.mEncode, this.sig);
    const d = this.mDecode.uniforms;
    d.tSig!.value = this.sig.texture;
    d.uSize!.value.copy(e.uSize!.value);
    d.uColor!.value.set(0.92 * this.colour, 0.05 * Math.sin(time * 0.6) + weak * 0.12 * Math.sin(time * 2.1), 0.25 * weak, 1.06 - 0.22 * cliff);
    d.uParity!.value = this.frame & 1;
    this.screen.draw(this.mDecode, this.dec);
    this.mGoggle.uniforms.tSrc!.value = this.dec!.texture;
    this.mGoggle.uniforms.uSize!.value.copy(e.uSize!.value);
    this.screen.draw(this.mGoggle, this.target, out);
  }

  private digital(src: THREE.WebGLRenderTarget, out: Rect, dt: number): void {
    const o = this.opts, s = THREE.MathUtils.clamp(o.signal, 0, 1), weak = 1 - s;
    // The bit rate follows the link in steps, with some hunting around the weak spots.
    this.wobble += (this.rand() - 0.5) * dt * 3 - this.wobble * dt * 2;
    const load = THREE.MathUtils.clamp(weak + this.wobble * 0.5 * weak, 0, 1);
    const zone = 0.006 + 0.012 * load + 0.12 * THREE.MathUtils.smoothstep(load, 0.35, 0.95);
    const lossy = s < 0.62;
    const m = lossy && this.fresh ? this.mDigitalHist : this.mDigital;
    if (lossy) {
      this.freeze -= dt;
      const p = THREE.MathUtils.smoothstep(weak, 0.55, 0.95);
      if (this.freeze < -0.12 && this.rand() < p * dt * 5) this.freeze = 0.06 + this.rand() * (0.12 + 0.75 * p * p);
      if (s <= 0.02) this.freeze = 0.1;
    } else this.freeze = 0;
    const dead = THREE.MathUtils.smoothstep(weak, 0.97, 1);
    this.flash += ((1 - 0.55 * dead) - this.flash) * Math.min(1, dt * 2);
    if (this.freeze > 0 && this.fresh) { this.show(out); return; }
    const u = m.uniforms;
    u.tSrc!.value = src.texture;
    u.uSize!.value.set(this.width, this.height, 1 / this.width, 1 / this.height);
    // Codec pixels: these systems send 720 to 1080 lines.
    const lines = weak > 0.6 ? 540 : weak > 0.4 ? 720 : 1080;
    u.uRate!.value.set(zone, 0.5 * THREE.MathUtils.smoothstep(weak, 0.55, 1), 0.55 * THREE.MathUtils.smoothstep(weak, 0.62, 0.98), Math.max(1, this.height / lines));
    u.uSeed!.value.set(Math.floor(this.seed * 1000), 0);
    u.uSharp!.value = o.sharpen;
    if (!lossy) { this.fresh = false; this.screen.draw(m, this.target, out); return; }
    if (!this.hist.length) for (let i = 0; i < 2; i++) this.hist.push(new THREE.WebGLRenderTarget(this.width, this.height, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }));
    this.hist.reverse();
    u.tOld!.value = this.hist[1]!.texture;
    this.screen.draw(m, this.hist[0]!);
    this.fresh = true;
    this.show(out);
  }
  private show(out: Rect): void {
    this.mCopy.uniforms.tSrc!.value = this.hist[0]!.texture;
    this.mCopy.uniforms.uGain!.value = this.flash;
    this.screen.draw(this.mCopy, this.target, out);
  }

  dispose(): void {
    this.sig?.dispose(); this.dec?.dispose();
    for (const t of this.hist) t.dispose();
    for (const m of [this.mEncode, this.mDecode, this.mGoggle, this.mDigital, this.mDigitalHist, this.mCopy]) m.dispose();
  }
}
