// Enlarges a picture that was drawn smaller than the screen. FSR 1 of AMD FidelityFX (MIT licence, github.com/GPUOpen-Effects/FidelityFX-FSR),
// ported to WebGL 2: EASU finds the direction of every edge from twelve pixels and stretches a Lanczos-like kernel along it, so edges stay sharp
// where a smooth stretch makes them soft; RCAS then sharpens as far as the neighbours allow, without halos. Both passes run on the finished,
// display-encoded picture, as FSR 1 expects.
//
// Costs about 17 texture reads per pixel of the screen, a fraction of what the scene and its effects cost at the larger size.
//
// The two shaders below are derived from ffx_fsr1.h:
//   Copyright (c) 2021 Advanced Micro Devices, Inc. All rights reserved.
//   Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the
//   "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish,
//   distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to
//   the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions
//   of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
//   WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS
//   BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
//   CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
import * as THREE from 'three';
import type { Screen } from './post';

const LDR: THREE.RenderTargetOptions = { type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };

/** Edge adaptive spatial upsampling. Port of FsrEasuF in ffx_fsr1.h, with texelFetch instead of gathers. */
const EASU = /* glsl */ `
varying highp vec2 vUv; uniform sampler2D tSrc;
ivec2 last;
vec3 T(ivec2 p) { return texelFetch(tSrc, clamp(p, ivec2(0), last), 0).rgb; }
float luma(vec3 c) { return c.b * 0.5 + (c.r * 0.5 + c.g); }
// Direction and length of the edge from one 2 x 2 quad of the kernel, weighted bilinearly by where the pixel sits.
void edge(inout vec2 dir, inout float len, float w, float lA, float lB, float lC, float lD, float lE) {
  float dc = lD - lC, cb = lC - lB;
  float lenX = 1.0 / max(max(abs(dc), abs(cb)), 1.0 / 32768.0);
  float dirX = lD - lB;
  dir.x += dirX * w;
  lenX = clamp(abs(dirX) * lenX, 0.0, 1.0); lenX *= lenX;
  len += lenX * w;
  float ec = lE - lC, ca = lC - lA;
  float lenY = 1.0 / max(max(abs(ec), abs(ca)), 1.0 / 32768.0);
  float dirY = lE - lA;
  dir.y += dirY * w;
  lenY = clamp(abs(dirY) * lenY, 0.0, 1.0); lenY *= lenY;
  len += lenY * w;
}
void tap(inout vec3 aC, inout float aW, vec2 off, vec2 dir, vec2 len, float lob, float clp, vec3 c) {
  vec2 v = vec2(dot(off, dir), dot(off, vec2(-dir.y, dir.x))) * len;
  float d2 = min(dot(v, v), clp);
  float wB = 0.4 * d2 - 1.0, wA = lob * d2 - 1.0;
  wB *= wB; wA *= wA;
  wB = 1.5625 * wB - 0.5625;
  float w = wB * wA;
  aC += c * w; aW += w;
}
void main() {
  ivec2 size = textureSize(tSrc, 0);
  last = size - 1;
  //    b c
  //  e f g h
  //  i j k l
  //    n o
  vec2 pp = vUv * vec2(size) - 0.5;
  vec2 fp = floor(pp);
  pp -= fp;
  ivec2 p = ivec2(fp);
  vec3 b = T(p + ivec2(0, -1)), c = T(p + ivec2(1, -1));
  vec3 e = T(p + ivec2(-1, 0)), f = T(p), g = T(p + ivec2(1, 0)), h = T(p + ivec2(2, 0));
  vec3 i = T(p + ivec2(-1, 1)), j = T(p + ivec2(0, 1)), k = T(p + ivec2(1, 1)), l = T(p + ivec2(2, 1));
  vec3 n = T(p + ivec2(0, 2)), o = T(p + ivec2(1, 2));
  float bL = luma(b), cL = luma(c), eL = luma(e), fL = luma(f), gL = luma(g), hL = luma(h);
  float iL = luma(i), jL = luma(j), kL = luma(k), lL = luma(l), nL = luma(n), oL = luma(o);
  vec2 dir = vec2(0.0); float len = 0.0;
  edge(dir, len, (1.0 - pp.x) * (1.0 - pp.y), bL, eL, fL, gL, jL);
  edge(dir, len, pp.x * (1.0 - pp.y), cL, fL, gL, hL, kL);
  edge(dir, len, (1.0 - pp.x) * pp.y, fL, iL, jL, kL, nL);
  edge(dir, len, pp.x * pp.y, gL, jL, kL, lL, oL);
  float dirR = dot(dir, dir);
  bool zero = dirR < 1.0 / 32768.0;
  dirR = zero ? 1.0 : inversesqrt(dirR);
  dir.x = zero ? 1.0 : dir.x;
  dir *= dirR;
  len = len * 0.5; len *= len;
  float stretch = dot(dir, dir) / max(abs(dir.x), abs(dir.y));
  vec2 len2 = vec2(1.0 + (stretch - 1.0) * len, 1.0 - 0.5 * len);
  float lob = 0.5 + ((1.0 / 4.0 - 0.04) - 0.5) * len;
  float clp = 1.0 / lob;
  vec3 lo = min(min(f, g), min(j, k)), hi = max(max(f, g), max(j, k));
  vec3 aC = vec3(0.0); float aW = 0.0;
  tap(aC, aW, vec2(0.0, -1.0) - pp, dir, len2, lob, clp, b);
  tap(aC, aW, vec2(1.0, -1.0) - pp, dir, len2, lob, clp, c);
  tap(aC, aW, vec2(-1.0, 1.0) - pp, dir, len2, lob, clp, i);
  tap(aC, aW, vec2(0.0, 1.0) - pp, dir, len2, lob, clp, j);
  tap(aC, aW, vec2(0.0, 0.0) - pp, dir, len2, lob, clp, f);
  tap(aC, aW, vec2(-1.0, 0.0) - pp, dir, len2, lob, clp, e);
  tap(aC, aW, vec2(1.0, 1.0) - pp, dir, len2, lob, clp, k);
  tap(aC, aW, vec2(2.0, 1.0) - pp, dir, len2, lob, clp, l);
  tap(aC, aW, vec2(2.0, 0.0) - pp, dir, len2, lob, clp, h);
  tap(aC, aW, vec2(1.0, 0.0) - pp, dir, len2, lob, clp, g);
  tap(aC, aW, vec2(1.0, 2.0) - pp, dir, len2, lob, clp, o);
  tap(aC, aW, vec2(0.0, 2.0) - pp, dir, len2, lob, clp, n);
  // The kernel has negative lobes: the result is kept within the four nearest pixels, which removes ringing.
  gl_FragColor = vec4(clamp(aC / aW, lo, hi), 1.0);
}`;

/** Robust contrast adaptive sharpening. Port of FsrRcasF in ffx_fsr1.h, with its noise detection, so that grain and analog noise are not sharpened. */
const RCAS = /* glsl */ `
varying highp vec2 vUv; uniform sampler2D tSrc; uniform float uSharp;
ivec2 last;
vec3 T(ivec2 p) { return texelFetch(tSrc, clamp(p, ivec2(0), last), 0).rgb; }
float luma(vec3 c) { return c.b * 0.5 + (c.r * 0.5 + c.g); }
void main() {
  ivec2 size = textureSize(tSrc, 0);
  last = size - 1;
  ivec2 p = ivec2(vUv * vec2(size));
  //   b
  // d e f
  //   h
  vec3 b = T(p + ivec2(0, 1)), d = T(p + ivec2(-1, 0)), e = T(p), f = T(p + ivec2(1, 0)), h = T(p + ivec2(0, -1));
  vec3 mn4 = min(min(b, d), min(f, h)), mx4 = max(max(b, d), max(f, h));
  // How far the centre may be pushed before a channel leaves 0..1.
  vec3 hitMin = min(mn4, e) / max(4.0 * mx4, 1e-4);
  vec3 hitMax = (1.0 - max(mx4, e)) / min(4.0 * mn4 - 4.0, -1e-4);
  vec3 lobeRGB = max(-hitMin, hitMax);
  float lobe = max(-0.1875, min(max(lobeRGB.r, max(lobeRGB.g, lobeRGB.b)), 0.0)) * uSharp;
  float bL = luma(b), dL = luma(d), eL = luma(e), fL = luma(f), hL = luma(h);
  float nz = abs(0.25 * (bL + dL + fL + hL) - eL) / max(max(max(bL, dL), max(eL, max(fL, hL))) - min(min(bL, dL), min(eL, min(fL, hL))), 1e-4);
  lobe *= -0.5 * clamp(nz, 0.0, 1.0) + 1.0;
  gl_FragColor = vec4((lobe * (b + d + f + h) + e) / (4.0 * lobe + 1.0), 1.0);
}`;

const STRETCH = /* glsl */ `varying highp vec2 vUv; uniform sampler2D tSrc; void main() { gl_FragColor = vec4(textureLod(tSrc, vUv, 0.0).rgb, 1.0); }`;

export class Upscaler {
  private easu: THREE.ShaderMaterial;
  private rcas: THREE.ShaderMaterial;
  private copy: THREE.ShaderMaterial;
  private big: THREE.WebGLRenderTarget | null = null;
  private small: THREE.WebGLRenderTarget | null = null;

  constructor(private screen: Screen) {
    this.easu = screen.material('FsrEasu', EASU, { tSrc: { value: null } });
    this.rcas = screen.material('FsrRcas', RCAS, { tSrc: { value: null }, uSharp: { value: 1 } });
    this.copy = screen.material('Stretch', STRETCH, { tSrc: { value: null } });
  }

  /** The target the smaller picture is drawn into. */
  source(w: number, h: number): THREE.WebGLRenderTarget {
    if (!this.small || this.small.width !== w || this.small.height !== h) { this.small?.dispose(); this.small = new THREE.WebGLRenderTarget(w, h, LDR); }
    return this.small;
  }

  /**
   * Enlarges `source()` into the part `rect` of the canvas. sharpen 0..1: 0 leaves the enlarged picture as it is, 1 is the strongest RCAS
   * (0.1 stops); FSR recommends 0.2 stops, about 0.9 here.
   */
  render(rect: { x: number; y: number; w: number; h: number }, sharpen: number): void {
    const src = this.small!;
    this.easu.uniforms.tSrc!.value = src.texture;
    if (sharpen <= 0.01) { this.screen.draw(this.easu, null, rect); return; }
    if (!this.big || this.big.width !== rect.w || this.big.height !== rect.h) { this.big?.dispose(); this.big = new THREE.WebGLRenderTarget(rect.w, rect.h, LDR); }
    this.screen.draw(this.easu, this.big);
    const u = this.rcas.uniforms;
    u.tSrc!.value = this.big.texture;
    // Sharpness in stops below the maximum, as FsrRcasCon takes it: 0 is the strongest, every stop halves it.
    u.uSharp!.value = 2 ** -(0.1 + 1.9 * (1 - Math.min(1, sharpen)));
    this.screen.draw(this.rcas, null, rect);
  }

  /** Plain bilinear enlargement, as the browser would do it. */
  stretch(rect: { x: number; y: number; w: number; h: number }): void {
    this.copy.uniforms.tSrc!.value = this.small!.texture;
    this.screen.draw(this.copy, null, rect);
  }

  dispose(): void {
    this.easu.dispose(); this.rcas.dispose(); this.copy.dispose();
    this.big?.dispose(); this.small?.dispose();
    this.big = this.small = null;
  }
}
