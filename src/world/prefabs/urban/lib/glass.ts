// Windows with a room behind them. Every pane ray-casts a small furnished box in the fragment shader: real parallax, lamps, curtains and
// blinds for two triangles per window. Frames and mullions are also painted in the shader so that far LODs need no frame geometry.
import * as THREE from 'three';
import type { PrefabContext } from '../../../../core/types';
import type { Build, P3 } from './build';
import { smudgeTexture } from './palette';

/** Radiance of lamps seen through windows, shared by all buildings. */
export const windowGlow = { value: 1.6 };

const VERT_PARS = /* glsl */ `
attribute vec4 aRoom; attribute vec4 aOpt; attribute vec4 aPane; attribute vec2 aIn; attribute vec3 aFrameC; attribute vec4 aGlass;
varying vec2 vIn; varying vec3 vEye; varying vec2 vPaneUv; flat varying vec3 vFrameC;
flat varying vec4 vRoom; flat varying vec4 vOpt; flat varying vec2 vPaneSz; flat varying float vRoomCode; flat varying vec3 vGlassTint; flat varying float vGlassF0;
`;
const VERT = /* glsl */ `
#include <project_vertex>
{
  mat4 wm = modelMatrix;
  #ifdef USE_INSTANCING
    wm = wm * instanceMatrix;
  #endif
  #ifdef USE_BATCHING
    wm = wm * batchingMatrix;
  #endif
  vec3 N0 = normalize(vec3(normal.x, 0.0, normal.z)), B0 = vec3(0.0, 1.0, 0.0), T0 = normalize(cross(B0, N0));
  mat3 rs = mat3(wm);
  vec3 e = cameraPosition - (wm * vec4(position, 1.0)).xyz;
  float s2 = dot(rs[1], rs[1]);
  vEye = vec3(dot(e, rs * T0), dot(e, rs * B0), dot(e, rs * N0)) / s2;
  vIn = aIn; vRoom = aRoom; vOpt = vec4(aOpt.xyz, mod(aOpt.w, 100.0)); vRoomCode = floor(aOpt.w / 100.0);
  vPaneUv = aPane.xy * aPane.zw; vPaneSz = aPane.zw; vFrameC = aFrameC; vGlassTint = aGlass.rgb; vGlassF0 = aGlass.w;
}
`;
const FRAG_PARS = /* glsl */ `
uniform float uGlow; uniform sampler2D uSmudge;
varying vec2 vIn; varying vec3 vEye; varying vec2 vPaneUv; flat varying vec3 vFrameC;
flat varying vec4 vRoom; flat varying vec4 vOpt; flat varying vec2 vPaneSz; flat varying float vRoomCode; flat varying vec3 vGlassTint; flat varying float vGlassF0;
float wh(float n) { return fract(sin(n * 127.13 + vRoom.w * 311.7) * 43758.5453); }
float wbox(vec3 ro, vec3 rd, vec3 c, vec3 h, out vec3 n) { vec3 m = 1.0 / rd, k = abs(m) * h, a = -m * (ro - c) - k, b = -m * (ro - c) + k; float tn = max(max(a.x, a.y), a.z), tf = min(min(b.x, b.y), b.z); if (tn > tf || tn < 0.0) return -1.0; n = -sign(rd) * step(a.yzx, a.xyz) * step(a.zxy, a.xyz); return tn; }
vec3 wpal(float h) { return h < 0.2 ? vec3(0.62, 0.57, 0.49) : h < 0.4 ? vec3(0.55, 0.58, 0.6) : h < 0.55 ? vec3(0.45, 0.5, 0.42) : h < 0.7 ? vec3(0.64, 0.5, 0.4) : h < 0.85 ? vec3(0.66, 0.63, 0.58) : vec3(0.38, 0.42, 0.5); }
/** A bus or a cab: rows of seats, poles, light strips and windows on the far side. With front it is seen through the windscreen, along the rows. */
void windowCabin(bool front, float lit, vec3 R, vec3 p, vec3 rd, inout float t, inout vec3 h, inout vec3 n, out vec3 alb, out vec3 glow, out float day) {
  glow = vec3(0.0); alb = vec3(0.3, 0.31, 0.32); day = 0.2;
  if (n.y > 0.5) alb = vec3(0.07, 0.075, 0.08) * (0.8 + 0.4 * step(0.5, fract(h.x * 1.3)));
  else if (n.y < -0.5) { alb = vec3(0.5); if (abs(abs(front ? h.x - R.x * 0.5 : h.z + R.z * 0.5) - 0.55) < 0.07) glow = vec3(4.6, 4.4, 4.0) * lit; }
  else if (h.y > 0.8 && h.y < 2.02 && (!front || n.z < 0.5) && abs(fract((front ? -h.z : h.x) / 1.6) - 0.5) < 0.46) { alb = vec3(0.6, 0.65, 0.7); day = 0.62; }
  vec3 bn; float way = rd.x > 0.0 ? 1.0 : -1.0, first = floor(p.x / 0.82);
  for (int j = 0; j < 2; j++) for (int k = 0; k < 5; k++) {
    float side = float(j), f = float(k); vec3 c = front ? vec3(mix(0.55, R.x - 0.55, side), 0.72, -(1.75 + 0.82 * f)) : vec3((first + way * f + 0.5) * 0.82, 0.72, -mix(0.5, R.z - 0.5, side)), e = front ? vec3(0.42, 0.4, 0.05) : vec3(0.05, 0.4, 0.42);
    float q = wbox(p, rd, c, e, bn); if (q > 0.0 && q < t) { t = q; h = p + rd * t; n = bn; glow = vec3(0.0); day = 0.2; float top = h.y - c.y; alb = top > 0.33 ? vec3(0.4, 0.29, 0.03) : vec3(0.05, 0.09, 0.2) * (0.8 + 0.7 * step(0.5, fract(top * 9.0 + (front ? h.x : h.z) * 5.0))); }
  }
  if (front) { // dashboard and the seat of the driver
    float q = wbox(p, rd, vec3(R.x * 0.5, 0.42, -0.35), vec3(R.x * 0.5, 0.36, 0.33), bn); if (q > 0.0 && q < t) { t = q; h = p + rd * t; n = bn; glow = vec3(0.0); alb = vec3(0.045); day = 0.3; }
    q = wbox(p, rd, vec3(R.x * 0.7, 0.85, -1.3), vec3(0.24, 0.5, 0.06), bn); if (q > 0.0 && q < t) { t = q; h = p + rd * t; n = bn; glow = vec3(0.0); alb = vec3(0.05, 0.055, 0.065); day = 0.3; }
    vec3 w = p + rd * ((0.8 + p.z) / -rd.z); float ring = abs(length((w.xy - vec2(R.x * 0.7, 0.86)) * vec2(1.0, 1.25)) - 0.22); if (ring < 0.018) { alb = vec3(0.02); glow = vec3(0.0); day = 0.3; }
  }
  for (int k = 0; k < 4; k++) { // poles
    vec2 c = front ? vec2(R.x * (k < 2 ? 0.36 : 0.64), -(2.6 + 2.4 * float(k & 1))) : vec2((floor(p.x / 2.46) + way * float(k) + 0.5) * 2.46, -R.z * 0.5), o = p.xz - c; float s = -dot(o, rd.xz) / dot(rd.xz, rd.xz);
    if (s > 0.0 && s < t && length(o + rd.xz * s) < 0.018) { alb = vec3(0.42, 0.3, 0.03); glow = vec3(0.0); day = 0.3; }
  }
  glow += alb * vec3(1.0, 0.95, 0.86) * 0.85 * lit;
}
/** Colour of the room (rgb) and how much of the outside light reaches it (a). */
void windowRoom(out vec3 alb, out vec3 glow, out float day) {
  vec3 R = vRoom.xyz; vec3 rd = -normalize(vEye); rd.z = min(rd.z, -0.02); rd += vec3(1e-4, 1.3e-4, 0.0);
  vec3 p = vec3(vIn, 0.0);
  float kind = floor(vOpt.w + 0.5), lit = vOpt.x;
  float tx = ((rd.x > 0.0 ? R.x : 0.0) - p.x) / rd.x, ty = ((rd.y > 0.0 ? R.y : 0.0) - p.y) / rd.y, tz = -R.z / rd.z;
  // ANGLE/D3D11 can lose the context compiling scalar sign() calls inside these branches.
  vec2 face = -sign(rd.xy);
  float t = min(min(tx, ty), tz); vec3 h = p + rd * t, n = t == tz ? vec3(0, 0, 1) : t == tx ? vec3(face.x, 0, 0) : vec3(0, face.y, 0);
  if (kind > 2.5) { windowCabin(kind > 3.5, lit, R, p, rd, t, h, n, alb, glow, day); return; }
  vec3 wall = wpal(wh(1.0)); bool office = kind > 0.5 && kind < 1.5, shop = kind > 1.5;
  if (office) wall = vec3(0.6, 0.61, 0.6);
  vec3 lampPos = vec3(R.x * 0.5, R.y - 0.45, -R.z * 0.5); vec3 lampC = office || shop ? vec3(1.0, 0.95, 0.86) : mix(vec3(1.0, 0.66, 0.36), vec3(1.0, 0.86, 0.7), wh(2.0));
  alb = wall; glow = vec3(0.0);
  if (n.y > 0.5) { alb = office ? vec3(0.17, 0.18, 0.2) : mix(vec3(0.3, 0.19, 0.11), vec3(0.42, 0.38, 0.34), step(0.6, wh(3.0))); alb *= 0.85 + 0.15 * step(0.08, fract(h.x * 5.0)); }
  else if (n.y < -0.5) { alb = vec3(0.7); if (office || shop) { vec2 q = abs(fract(vec2(h.x / 1.6, h.z / 2.0)) - 0.5); if (q.x < 0.32 && q.y < 0.09) glow = lampC * 5.0 * lit; } }
  else if (n.z > 0.5) {
    // door, picture and shelf on the back wall
    float dx = R.x * (0.2 + 0.6 * wh(4.0)); if (abs(h.x - dx) < 0.45 && h.y < 2.05) alb = mix(vec3(0.36, 0.24, 0.15), vec3(0.62, 0.6, 0.56), step(0.5, wh(5.0)));
    vec2 q = abs(vec2(h.x - R.x * wh(6.0), h.y - 1.65)); if (q.x < 0.4 && q.y < 0.28) alb = q.x < 0.37 && q.y < 0.25 ? 0.6 * wpal(fract(wh(7.0) * 5.0)) : vec3(0.1);
    if (shop && h.y < 2.2) { float row = fract(h.y / 0.45); alb = row < 0.08 ? vec3(0.5, 0.42, 0.3) : wpal(fract(sin(floor(h.x / 0.17) * 17.3 + floor(h.y / 0.45) * 7.7) * 91.7)) * (0.4 + 0.7 * fract(sin(floor(h.x / 0.17) * 9.1) * 71.3)); }
  }
  // three pieces of furniture as boxes
  for (int i = 0; i < 3; i++) {
    float f = float(i) * 5.0 + 11.0; vec3 bh = office ? vec3(0.7, 0.37, 0.35) : i == 0 ? vec3(0.95, 0.38, 0.42) : i == 1 ? vec3(0.4, 0.95, 0.24) : vec3(0.32, 0.27, 0.32); vec3 bn;
    vec3 bc = vec3(R.x * (0.15 + 0.7 * wh(f)), bh.y, i == 1 && !office ? -R.z + 0.25 : -(0.7 + (R.z - 1.3) * wh(f + 1.0)));
    float bt = wbox(p, rd, bc, bh, bn); if (bt > 0.0 && bt < t) { t = bt; h = p + rd * t; n = bn; glow = vec3(0.0); alb = 0.75 * wpal(wh(f + 2.0)) * (0.35 + 0.6 * wh(f + 3.0)); if (i == 1) alb *= 0.75 + 0.25 * step(0.12, fract(h.y * 2.7)); }
  }
  vec3 L = lampPos - h; float d2 = dot(L, L); float li = max(0.12, dot(n, L) / sqrt(d2)) / (0.35 + d2 * 0.3) + 0.16;
  float lampD = length(cross(lampPos - p, rd)); if (!office && !shop && lampD < 0.17 && dot(lampPos - p, rd) < t) { glow = lampC * 6.0 * lit; alb = vec3(0.8); }
  else glow += alb * lampC * li * lit * 1.3;
  day = 0.42 * exp2(-(-h.z) * 0.55) * (n.z > 0.5 ? 1.0 : 0.75) + 0.02;
  // curtains and blinds hang 8 cm behind the glass
  vec2 c = vPaneUv + rd.xy * (0.08 / -rd.z), sz = vPaneSz; float cu = vOpt.y;
  if (cu > 0.02 && c.x > 0.0 && c.x < sz.x && !office) {
    float e = min(c.x, sz.x - c.x), a = sz.x * 0.5 * cu; float net = step(0.62, wh(21.0));
    if (e < a || (net > 0.5 && cu < 0.9)) {
      float ple = sin(c.x * 46.0 + sin(c.x * 13.0 + vRoom.w * 40.0) * 1.7), sh = 0.72 + 0.28 * ple; vec3 cc = e < a ? mix(wpal(wh(22.0)), vec3(0.72, 0.7, 0.66), step(0.4, wh(23.0))) : vec3(0.75);
      float op = e < a ? 1.0 : 0.62; alb = mix(alb, cc * sh, op); glow = mix(glow, cc * lampC * lit * 0.5 * (0.8 + 0.2 * ple) * (0.6 + 0.4 * c.y / sz.y), op); day = mix(day, 0.75, op);
    }
  }
  float bl = vOpt.z; if (bl > 0.02 && c.y > sz.y * (1.0 - bl)) {
    float s = fract(c.y * (kind > 0.5 ? 26.0 : 20.0)), fw = clamp(fwidth(c.y) * 24.0, 0.0, 1.0), m = mix(smoothstep(0.0, 0.25, s) * 0.45 + 0.55, 0.78, fw); vec3 bc = mix(vec3(0.66, 0.65, 0.62), vec3(0.45, 0.42, 0.38), step(0.75, wh(24.0)));
    alb = mix(alb, bc * m, 0.94); day = mix(day, 0.7, 0.94); glow = mix(glow, bc * lampC * lit * 0.28, 0.94);
  }
}
`;
const FRAG_COLOR = /* glsl */ `
vec3 wAlb, wGlow; float wDay; windowRoom(wAlb, wGlow, wDay);
vec2 wsz = vPaneSz; vec2 wn = max(vec2(1.0), vec2(mod(vRoomCode, 8.0), floor(vRoomCode / 8.0)));
vec2 wcell = wsz / wn; vec2 wq = abs(fract(vPaneUv / wcell + 0.5) - 0.5) * wcell; float wfw = max(fwidth(vPaneUv.x), fwidth(vPaneUv.y));
float wEdge = min(min(vPaneUv.x, wsz.x - vPaneUv.x), min(vPaneUv.y, wsz.y - vPaneUv.y));
float wFrame = max(1.0 - smoothstep(0.05 - wfw * 0.5, 0.05 + wfw * 0.5 + 1e-4, wEdge), 1.0 - smoothstep(0.028 - wfw * 0.5, 0.028 + wfw * 0.5 + 1e-4, min(wn.x > 1.5 ? wq.x : 9.0, wn.y > 1.5 ? wq.y : 9.0)));
vec3 wsm = texture2D(uSmudge, vPaneUv * 0.45 + vRoom.w * 7.0).rgb;
diffuseColor.rgb = mix(wAlb * wDay * vGlassTint + 0.012 * wsm.g, vFrameC, wFrame);
totalEmissiveRadiance = wGlow * uGlow * (1.0 - wFrame) * vGlassTint;
`;

let shared: THREE.MeshStandardMaterial | undefined;
const mats = new WeakMap<PrefabContext, THREE.MeshStandardMaterial>();
function material(ctx: PrefabContext): THREE.MeshStandardMaterial {
  const hit = mats.get(ctx); if (hit) return hit;
  let m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0 });
  m.name = 'window'; m.defines = { ...m.defines, WINDOW_ROOM: '' };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGlow = windowGlow; sh.uniforms.uSmudge = { value: smudgeTexture() };
    sh.vertexShader = VERT_PARS + sh.vertexShader.replace('#include <project_vertex>', VERT);
    sh.fragmentShader = FRAG_PARS + sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + FRAG_COLOR)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.035 + 0.09 * wsm.b * wsm.g, 0.5, wFrame);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = material.specularColorBlended = vec3(mix(vGlassF0, 0.04, wFrame));');
  };
  m.customProgramCacheKey = () => 'airmode-window';
  if (ctx.patch) m = ctx.patch(m, { triplanar: false });
  shared = m; mats.set(ctx, m);
  return m;
}

export interface WindowOpts {
  /** Panes across and up: painted mullions. */
  panes?: [number, number];
  frame?: string;
  lit?: boolean;
  /** Strength of the light in a lit room, 1 by default. Less keeps the warm colour of the lamps on a dark map. */
  glow?: number;
  /** 0 open .. 1 closed */
  curtain?: number;
  blind?: number;
  /** cabin: side window of a bus; cockpit: its windscreen. */
  kind?: 'home' | 'office' | 'shop' | 'cabin' | 'cockpit';
  room?: { size: P3; /** window centre inside the room, from the left and from the floor */ at: [number, number] };
  seed?: number;
  tint?: string;
  /** Reflectance at normal incidence: 0.08 clear double glazing, 0.3 sun protection. */
  f0?: number;
  /** Degrees of random tilt of each pane; reflections break up from window to window like on real facades. */
  wobble?: number;
  /** Split into separate panes with their own tilt. */
  split?: boolean;
}
const _c = new THREE.Color();

/** Collects window quads; one draw call for all windows of a building. */
export class Windows {
  private p: number[] = []; private n: number[] = []; private i: number[] = [];
  private room: number[] = []; private opt: number[] = []; private pane: number[] = []; private inn: number[] = []; private fc: number[] = []; private gl: number[] = [];
  constructor(private b: Build) {}
  /** Window of w x h centred at pos, facing +Z before the rotation around Y (degrees). */
  add(w: number, h: number, pos: P3, rotY = 0, o: WindowOpts = {}): void {
    if (this.b.dry) return;
    const r = this.b.rng, seed = o.seed ?? r(), size = o.room?.size ?? [Math.max(3.2, w * 1.7), 2.6, 4.2], at = o.room?.at ?? [size[0] / 2, Math.min(size[1] - h / 2 - 0.12, 0.9 + h / 2)];
    const [px, py] = o.panes ?? [1, 1], code = (px & 7) + 8 * py, kind = ['home', 'office', 'shop', 'cabin', 'cockpit'].indexOf(o.kind ?? 'home');
    const wob = (o.wobble ?? 0.7) * (Math.PI / 180), sx = o.split ? px : 1, sy = o.split ? py : 1;
    const c = Math.cos((rotY * Math.PI) / 180), s = Math.sin((rotY * Math.PI) / 180), M = this.b.matrix, v = new THREE.Vector3(), nv = new THREE.Vector3();
    _c.set(o.frame ?? '#e8e6e0'); const fr = [_c.r, _c.g, _c.b]; _c.set(o.tint ?? '#ffffff'); const gt = [_c.r, _c.g, _c.b];
    for (let a = 0; a < sx; a++) for (let q = 0; q < sy; q++) {
      const base = this.p.length / 3, tx = (r() - 0.5) * 2 * wob, ty = (r() - 0.5) * 2 * wob, bow = (r() - 0.3) * wob * 0.9;
      for (const [u, k] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const U = (a + u) / sx, V = (q + k) / sy, x = (U - 0.5) * w, y = (V - 0.5) * h;
        v.set(pos[0] + x * c, pos[1] + y, pos[2] - x * s).applyMatrix4(M); this.p.push(v.x, v.y, v.z);
        const nx = tx + (u - 0.5) * 2 * bow, ny = ty + (k - 0.5) * 2 * bow; nv.set(nx * c + s, ny, -nx * s + c).transformDirection(M); this.n.push(nv.x, nv.y, nv.z);
        this.room.push(size[0], size[1], size[2], seed); this.opt.push(o.lit ? o.glow ?? 1 : 0, o.curtain ?? 0, o.blind ?? 0, kind + code * 100);
        this.pane.push(U, V, w, h); this.inn.push(at[0] + x, at[1] + y); this.fc.push(...fr); this.gl.push(...gt, o.f0 ?? 0.085);
      }
      this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  flush(): void {
    if (!this.i.length) return;
    const g = new THREE.BufferGeometry(), f = (a: number[], n: number): THREE.BufferAttribute => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('aRoom', f(this.room, 4)); g.setAttribute('aOpt', f(this.opt, 4));
    g.setAttribute('aPane', f(this.pane, 4)); g.setAttribute('aIn', f(this.inn, 2)); g.setAttribute('aFrameC', f(this.fc, 3)); g.setAttribute('aGlass', f(this.gl, 4));
    g.setIndex(this.p.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1));
    this.b.part({ geometry: g, material: material(this.b.ctx), castShadow: true, matrix: this.b.matrix.invert() });
    this.p = []; this.n = []; this.i = []; this.room = []; this.opt = []; this.pane = []; this.inn = []; this.fc = []; this.gl = [];
  }
}
export function windowMaterial(): THREE.MeshStandardMaterial | undefined { return shared; }
