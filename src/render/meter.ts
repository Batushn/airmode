// Light meter that never makes the page wait for the graphics card. Reading pixels back costs a round trip through the browser's GPU
// process, and while the card is the bottleneck that trip waits for whole frames: 20 ms, five times a second, on a busy laptop. Query
// results come back on their own instead. The weighted mean of the meter picture is worked out on the card and written as 16 bits; one
// occlusion query per bit then draws a single pixel that is thrown away when its bit is 0. Two control draws catch drivers whose queries
// cannot be trusted, which then go back to reading pixels.
import * as THREE from 'three';
import type { Screen } from './post';

const BITS = 16;
const ONE: THREE.RenderTargetOptions = { type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false };

/** Mean of the meter picture in stops, the same weights as the old read back: a soft spot in the middle. */
const REDUCE = /* glsl */ `
uniform highp sampler2D tMeter;
void main() {
  highp float sum = 0.0, weight = 0.0;
  for (int y = 0; y < 18; y++) for (int x = 0; x < 48; x++) {
    highp float u = (float(x) - 23.5) / 24.0, v = (float(y) - 8.5) / 9.0, w = exp(-(u * u + v * v) * 1.1);
    sum += w * (texelFetch(tMeter, ivec2(x, y), 0).r * 20.0 - 12.0);
    weight += w;
  }
  highp float q = floor(clamp((sum / weight + 12.0) / 20.0, 0.0, 1.0) * 65535.0 + 0.5);
  gl_FragColor = vec4(floor(q / 256.0) / 255.0, mod(q, 256.0) / 255.0, 0.0, 1.0);
}`;
/** Survives when bit uBit of the mean is set. uBit 16 always survives, 17 never: the two controls. */
const BIT = /* glsl */ `
uniform highp sampler2D tMean;
uniform float uBit;
void main() {
  highp vec2 c = floor(texelFetch(tMean, ivec2(0), 0).rg * 255.0 + 0.5);
  highp float q = c.r * 256.0 + c.g;
  if (uBit > 16.5 || (uBit < 15.5 && mod(floor(q / exp2(uBit)), 2.0) < 0.5)) discard;
  gl_FragColor = vec4(1.0);
}`;

/** The mean of a measurement in stops, from 16 bits. */
export function meanOf(bits: readonly boolean[]): number {
  let q = 0;
  for (let i = 0; i < BITS; i++) if (bits[i]) q += 2 ** i;
  return (q / 65535) * 20 - 12;
}

export class LightMeter {
  /** False after the controls failed once, or when the context has no queries: the engine reads pixels then. */
  usable = true;
  private readonly gl: WebGL2RenderingContext;
  private readonly mean = new THREE.WebGLRenderTarget(1, 1, ONE);
  private readonly sink = new THREE.WebGLRenderTarget(1, 1, ONE);
  private readonly mReduce: THREE.ShaderMaterial;
  private readonly mBit: THREE.ShaderMaterial;
  private queries: WebGLQuery[] = [];
  private waiting = false;

  constructor(private readonly screen: Screen, source: THREE.WebGLRenderTarget) {
    this.gl = screen.renderer.getContext() as WebGL2RenderingContext;
    this.mReduce = screen.material('MeterMean', REDUCE, { tMeter: { value: source.texture } });
    this.mBit = screen.material('MeterBit', BIT, { tMean: { value: this.mean.texture }, uBit: { value: 0 } });
  }

  /** Measures what the meter picture holds now. False while the last answer is still on its way. */
  start(): boolean {
    if (this.waiting || !this.usable) return false;
    const gl = this.gl;
    if (!this.queries.length) {
      for (let i = 0; i < BITS + 2; i++) { const q = gl.createQuery(); if (!q) { this.usable = false; return false; } this.queries.push(q); }
    }
    this.screen.draw(this.mReduce, this.mean);
    const u = this.mBit.uniforms.uBit!;
    for (let i = 0; i < BITS + 2; i++) {
      u.value = i;
      gl.beginQuery(gl.ANY_SAMPLES_PASSED, this.queries[i]!);
      this.screen.draw(this.mBit, this.sink);
      gl.endQuery(gl.ANY_SAMPLES_PASSED);
    }
    this.waiting = true;
    return true;
  }

  /** The mean in stops once the card has answered, else null. Never blocks. */
  poll(): number | null {
    if (!this.waiting) return null;
    const gl = this.gl, q = this.queries;
    for (const x of q) if (!gl.getQueryParameter(x, gl.QUERY_RESULT_AVAILABLE)) return null;
    this.waiting = false;
    const bits = q.map((x) => !!gl.getQueryParameter(x, gl.QUERY_RESULT));
    if (!bits[BITS] || bits[BITS + 1]) { this.usable = false; return null; }
    return meanOf(bits);
  }

  /** The context went away and with it the queries. */
  lost(): void { this.queries = []; this.waiting = false; }

  dispose(): void {
    for (const q of this.queries) this.gl.deleteQuery(q);
    this.queries = [];
    this.mean.dispose(); this.sink.dispose(); this.mReduce.dispose(); this.mBit.dispose();
  }
}
