// The marble of Ephesus and the shapes ancient masons cut out of it: mitred mouldings, Attic bases, Corinthian capitals, entablatures, voussoirs, robed statues.
// One marble material carries veins, patina, joints and carved ornament. The alpha of the vertex colour says which: see MODE.
import * as THREE from 'three';
import type { PrefabContext, PrefabDef, PrefabPart } from '../../core/types';
import { extend, swap } from '../../world/vegetation/foliage';
import { DEG, lerp, type Kit, type P2, type P3 } from '../../world/prefabs/industrial/kit';

export const TEX = ['white_plaster_02', 'rock_wall_08', 'castle_brick_07'];
/** plain = one block, ashlar = wall of squared blocks, paving = worn slabs, carved = frieze of tendrils, flute = fluted shaft. */
export const MODE = { plain: 1, ashlar: 0.8, paving: 0.6, carved: 0.4, letters: 0.2 } as const;
export type Mode = keyof typeof MODE;

const cache = new WeakMap<THREE.Material, THREE.Material>();
function marbleMaterial(ctx: PrefabContext): THREE.Material {
  const base = ctx.material('white_plaster_02', { triplanar: false, vertexColors: true, scale: 1.9, variation: 0.38, normalScale: 0.85 });
  const have = cache.get(base); if (have) return have;
  const m = base.clone(); m.color.setRGB(2.3, 2.28, 2.36); m.name = 'ephesus marble';
  extend(m, 'ephesus-marble', (s) => {
    if (!s.fragmentShader.includes('#include <lights_physical_fragment>')) return;
    s.fragmentShader = swap(s.fragmentShader, 'void main() {', /* glsl */ `
      float efH(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      // Tendrils: a wave with a spiral in every bend
      float efScroll(vec2 p) {
        float c = floor(p.x), f = p.x - c - 0.5, s = mod(c, 2.0) < 0.5 ? 1.0 : -1.0; vec2 q = vec2(f, (p.y - 0.5 + 0.07 * s) * s);
        float r = length(q * vec2(1.0, 1.1)), a = atan(q.y, q.x);
        float spiral = smoothstep(0.1, 0.95, sin(a + r * 24.0)) * smoothstep(0.46, 0.36, r), eye = smoothstep(0.13, 0.05, r);
        float leaf = smoothstep(-0.1, 0.9, sin(a * 7.0 + 1.0 + r * 5.0)) * smoothstep(0.33, 0.42, r) * smoothstep(0.66, 0.48, r) * smoothstep(0.495, 0.42, abs(f));
        float stem = smoothstep(0.075, 0.025, abs(p.y - 0.5 - 0.4 * sin(3.14159 * p.x)));
        return max(max(max(spiral, eye), leaf * 0.8), stem) * smoothstep(0.02, 0.10, p.y) * smoothstep(0.98, 0.90, p.y);
      }
      // Relief in metres at u for one of the modes; o = depth of the joint or cut, two dice of the stone, spare
      float efRel(vec2 u, float mode, vec3 nA, vec3 nB, vec3 nC, float px, out vec4 o) {
        o = vec4(0.0); float h = 0.0;
        if (mode > 0.7 && mode < 0.9) {
          float row = floor(u.y / 0.58), len = 1.0 + 0.75 * efH(vec2(row, 3.0)), x = u.x / len + efH(vec2(row, 9.0)) * 7.0, k = efH(vec2(floor(x), row)); vec2 e = vec2(min(fract(x), 1.0 - fract(x)) * len, min(fract(u.y / 0.58), 1.0 - fract(u.y / 0.58)) * 0.58);
          float d = min(e.x, e.y) - 0.002 - 0.022 * smoothstep(0.50, 0.85, nB.r) * nC.r, joint = 1.0 - smoothstep(0.0, max(0.009, px * 1.4), d); o = vec4(joint, k, efH(vec2(row, floor(x) + 31.0)), d);
          h = (0.006 * smoothstep(0.0, 0.03, d) - 0.010 * joint) * (1.0 - smoothstep(0.012, 0.05, px)) + (k - 0.5) * 0.003;
        } else if (mode > 0.5 && mode < 0.7) {
          float t = u.y / 0.92 + (nA.r - 0.5) * 0.16, row = floor(t), len = 0.9 + 1.25 * efH(vec2(row, 5.0)), sk = (efH(vec2(row, 7.0)) - 0.5) * 0.3, x = u.x / len + efH(vec2(row, 2.0)) * 5.0 + sk * fract(t) + (nB.g - 0.5) * 0.02, b = floor(x);
          vec2 e = vec2(min(fract(x), 1.0 - fract(x)) * len, min(fract(t), 1.0 - fract(t)) * 0.92);
          float k = efH(vec2(b, row)), k2 = efH(vec2(row, b + 40.0)), d = min(e.x, e.y) + (nB.b - 0.5) * 0.014, crack = 1.0;
          if (k2 > 0.66) { float a = k * 6.283; crack = abs(dot(vec2((fract(x) - 0.5) * len, (fract(t) - 0.5) * 0.92), vec2(cos(a), sin(a))) + (k2 - 0.83) * 0.6 + (nB.r - 0.5) * 0.05 + (nA.g - 0.5) * 0.12); }
          float gap = max(1.0 - smoothstep(0.004, 0.013 + px * 1.1, d), 0.55 * (1.0 - smoothstep(0.0015, 0.005 + px, crack))); o = vec4(gap, k, k2, d);
          h = (0.009 * smoothstep(0.0, 0.07, d) - 0.008 * gap) * (1.0 - smoothstep(0.015, 0.07, px)) - 0.004 * nB.r * (1.0 - smoothstep(0.02, 0.1, px));
        } else if (mode > 0.3 && mode < 0.5) {
          float r = efScroll(vec2(u.x / 0.42, fract(u.y))) * (0.4 + 0.6 * smoothstep(0.32, 0.58, nB.g)); o.x = r; h = 0.022 * r * (1.0 - smoothstep(0.02, 0.07, px));
        } else if (mode < 0.3) {
          float line = u.y / 0.092, r = floor(line), f = fract(line), c = floor(u.x / 0.058 + efH(vec2(r, 4.0)) * 3.0), g = fract(u.x / 0.058 + efH(vec2(r, 4.0)) * 3.0), k = efH(vec2(c, r)), q = 0.012 + px / 0.058 * 0.7, v = 0.012 + px / 0.092 * 0.7;
          float bar = smoothstep(0.045 + q, 0.045, abs(g - 0.28)), bar2 = smoothstep(0.045 + q, 0.045, abs(g - 0.70)) * step(0.3, k), cross1 = smoothstep(0.04 + v, 0.04, abs(f - (k < 0.45 ? 0.72 : k < 0.7 ? 0.5 : 0.26))) * step(0.25, g) * step(g, 0.74);
          float a = k < 0.14 ? 0.0 : max(bar, max(bar2, cross1)) * smoothstep(0.16, 0.2, f) * smoothstep(0.80, 0.76, f); a *= 0.35 + 0.65 * smoothstep(0.35, 0.6, nB.g); o.x = a; h = -0.003 * a * (1.0 - smoothstep(0.008, 0.03, px));
        }
        return h;
      }
      void main() {`);
    s.fragmentShader = swap(s.fragmentShader, '#include <lights_physical_fragment>', /* glsl */ `
      {
        vec2 u = vAmUv; float mode = vColor.a, px = max(fwidth(u.x), fwidth(u.y)), h = 0.0; vec3 P = vAmPos;
        vec3 wn = transformNormalByInverseViewMatrix(normal, viewMatrix);
        vec2 q1 = vec2(P.x + P.z * 0.62, P.y + P.z * 0.31), q2 = vec2(P.z - P.x * 0.37, P.y * 0.8 + P.x * 0.22);
        vec4 nA = texture(amNoise, q1 / 4.3), nB = texture(amNoise, q2 / 1.15), nC = texture(amNoise, q1.yx / 0.37);
        // Grey veins that run through the block
        float bed = P.y * 0.55 + P.x * 0.33 - P.z * 0.41, vein = abs(fract(bed * 0.62 + nA.r * 1.9 + nB.g * 0.28) - 0.5) * 2.0;
        vein = smoothstep(0.22, 0.0, vein) * smoothstep(0.35, 0.7, nA.g) * (1.0 - smoothstep(0.02, 0.12, px));
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.72, 0.745, 0.78), vein * 0.75);
        // Ochre patina in broad stains, dark crust in streaks where rain runs and on everything that looks up
        vec4 nS = texture(amNoise, vec2((P.x + P.z) / 1.7, P.y / 9.0)); float worn = mode > 0.5 && mode < 0.7 ? 0.0 : 1.0, side = 1.0 - abs(wn.y);
        float rust = smoothstep(0.42, 0.82, nA.b * 0.7 + nB.r * 0.3), streak = smoothstep(0.50, 0.85, nS.g * 0.7 + nB.b * 0.3) * smoothstep(0.5, 0.9, side), crust = smoothstep(0.55, 0.85, nB.b * 0.45 + nA.g * 0.35 + nC.r * 0.2 + (wn.y > 0.5 ? 0.14 : wn.y < -0.5 ? -0.2 : 0.0));
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.96, 0.84, 0.68), rust * 0.42 * worn);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.56, 0.54, 0.51), max(streak * 0.42, crust * 0.34) * worn);
        roughnessFactor = clamp(roughnessFactor * 0.92, 0.4, 1.0);
        vec4 o, o1; float far = 1.0 - smoothstep(0.08, 0.3, px); h = efRel(u, mode, nA.rgb, nB.rgb, nC.rgb, px, o);
        float hx = efRel(u + dFdx(u), mode, nA.rgb + dFdx(nA.rgb), nB.rgb + dFdx(nB.rgb), nC.rgb, px, o1), hy = efRel(u + dFdy(u), mode, nA.rgb + dFdy(nA.rgb), nB.rgb + dFdy(nB.rgb), nC.rgb, px, o1);
        if (mode > 0.7 && mode < 0.9) {
          // Squared blocks in courses, some replaced by new grey or white ones
          diffuseColor.rgb *= mix(1.0, 0.86 + 0.25 * o.y, far); diffuseColor.rgb *= mix(vec3(1.0), o.y > 0.86 ? vec3(0.80, 0.83, 0.87) : o.y < 0.13 ? vec3(1.04, 0.93, 0.80) : vec3(1.0), far);
          diffuseColor.rgb *= 1.0 - 0.6 * o.x * mix(1.0, 0.2, smoothstep(0.008, 0.05, px));
        } else if (mode > 0.5 && mode < 0.7) {
          // Big worn slabs, polished by two thousand years of feet, dust and dry grass in the open joints
          float rut = smoothstep(0.45, 0.75, nA.g); far = 1.0 - smoothstep(0.15, 0.6, px);
          diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.80, 0.82, 0.85), vec3(1.06, 1.02, 0.95), o.y) * (0.90 + 0.18 * o.z), far) * mix(vec3(0.95, 0.975, 1.01), vec3(0.93, 0.89, 0.82), rut * 0.5);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.33, 0.28, 0.2) * (0.6 + 0.7 * nC.r), o.x * 0.8 * mix(1.0, 0.25, smoothstep(0.01, 0.1, px)));
          roughnessFactor = mix(mix(0.24, 0.58, smoothstep(0.3, 0.72, nB.r * 0.6 + nC.g * 0.4)) + 0.1 * o.y, 0.92, o.x);
        } else if (mode > 0.3 && mode < 0.5) diffuseColor.rgb *= mix(0.9, mix(0.8, 1.04, o.x), 1.0 - smoothstep(0.03, 0.12, px));
        else if (mode < 0.3) diffuseColor.rgb *= mix(0.93, 1.0 - 0.26 * o.x, 1.0 - smoothstep(0.006, 0.02, px));
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
        vec3 gr = sign(det) * ((hx - h) * r1 + (hy - h) * r2); normal = normalize(abs(det) * normal - gr);
      }
      #include <lights_physical_fragment>`);
  });
  cache.set(base, m);
  return m;
}
/** Marble in the given mode; shade is a brightness or a tint. */
export function marble(k: Kit, mode: Mode = 'plain', shade: number | P3 = 0.9): Kit { return k.use(marbleMaterial(k.ctx), shade, MODE[mode]); }
export const GREY: P3 = [0.5, 0.535, 0.58], WARM: P3 = [0.94, 0.86, 0.74], NEW: P3 = [0.99, 0.98, 0.95];

function scan(ctx: PrefabContext, id: string, scale: number, gain: P3): void { const m = ctx.material(id, { ...SCAN, scale }); m.color.setRGB(...gain); }
const SCAN = { triplanar: false, vertexColors: true, variation: 0.42 };
/** Small squared rubble in mortar, the stone of nearly every wall that lost its marble. */
export function rubble(k: Kit, shade: number | P3 = 0.9): Kit { scan(k.ctx, 'rock_wall_08', 2.1, [5.9, 6.1, 6.0]); return k.tex('rock_wall_08', { ...SCAN, scale: 2.1 }, shade); }
export function brick(k: Kit, shade: number | P3 = 0.9): Kit { scan(k.ctx, 'castle_brick_07', 2.2, [2.15, 3.3, 3.7]); return k.tex('castle_brick_07', { ...SCAN, scale: 2.2 }, shade); }

// ───────── levels of detail

/** From here on a column, a statue or a block is a few pixels wide. */
export const REMOTE = 80;
/** Runs `f` for the distances a..b without collision and without touching the dice, so that a simpler shape changes nothing else. */
export function only(k: Kit, a: number, b: number, f: () => void): void {
  const { range, solid, rnd } = k, dice = k as { rnd: () => number }; k.range = [a, b]; k.solid = null; dice.rnd = () => 0.5;
  f();
  k.range = range; k.solid = solid; dice.rnd = rnd;
}
/** The shape that throws the shadow in place of everything written with this material for the distances 0..far. It has to stay inside of what is seen. */
export const caster = (k: Kit, far: number, f: () => void): void => only(k, far, far, f);
/** Up to this distance a shape throws its own shadow, with every leaf. */
const CRISP = 8;
/** Hands the shapes of `caster` over to the parts they belong to. */
export function thrifty(d: PrefabDef): PrefabDef {
  const build = d.build.bind(d);
  return { ...d, build(ctx, params) {
    const r = build(ctx, params) as Awaited<ReturnType<PrefabDef['build']>>, simple = r.parts.filter((p) => p.range && p.range[0] === p.range[1]); if (!simple.length) return r;
    const parts = r.parts.filter((p) => !simple.includes(p)).flatMap((p): PrefabPart[] => {
      const c = p.range && !p.range[0] && p.castShadow !== false ? simple.find((q) => q.material === p.material && q.range![0] === p.range![1]) : undefined;
      return c ? [{ ...p, castShadow: false }, { ...p, range: [0, CRISP], shadowOnly: true }, { ...c, range: [CRISP, p.range![1]], shadowOnly: true }] : [p];
    });
    return { ...r, parts };
  } };
}

/** Rectangle in the ground plane: x0, z0, x1, z1. */
export type Rect = [number, number, number, number];
/** Moulding around a rectangle with mitred corners: the profile is a list of [offset to the outside, height]. `sides` picks from '+x-x+z-z'. */
export function loft(k: Kit, r: Rect, y: number, prof: P2[], o: { sides?: string; top?: boolean; bottom?: boolean; v?: (y: number, arc: number) => number } = {}): void {
  const [x0, z0, x1, z1] = r; let run = 0;
  for (let i = 0; i + 1 < prof.length; i++) {
    const [a, h0] = prof[i]!, [b, h1] = prof[i + 1]!, l = Math.hypot(b - a, h1 - h0); if (l < 1e-5) continue;
    const y0 = y + h0, y1 = y + h1, v0 = o.v ? o.v(h0, run) : y + run, v1 = o.v ? o.v(h1, run + l) : y + run + l; run += l;
    const side = (s: string, p: P3, q: P3, q1: P3, p1: P3, u: (c: P3) => number): void => { if (o.sides && !o.sides.includes(s)) return; k.quad(p, q, q1, p1, { uv: [[u(p), v0], [u(q), v0], [u(q1), v1], [u(p1), v1]] }); };
    side('+z', [x0 - a, y0, z1 + a], [x1 + a, y0, z1 + a], [x1 + b, y1, z1 + b], [x0 - b, y1, z1 + b], (c) => c[0]);
    side('-z', [x1 + a, y0, z0 - a], [x0 - a, y0, z0 - a], [x0 - b, y1, z0 - b], [x1 + b, y1, z0 - b], (c) => -c[0]);
    side('+x', [x1 + a, y0, z1 + a], [x1 + a, y0, z0 - a], [x1 + b, y1, z0 - b], [x1 + b, y1, z1 + b], (c) => -c[2]);
    side('-x', [x0 - a, y0, z0 - a], [x0 - a, y0, z1 + a], [x0 - b, y1, z1 + b], [x0 - b, y1, z0 - b], (c) => c[2]);
  }
  const cap = (d: number, h: number, up: boolean): void => { const c: P3[] = [[x0 - d, h, z1 + d], [x1 + d, h, z1 + d], [x1 + d, h, z0 - d], [x0 - d, h, z0 - d]]; if (up) k.quad(c[0]!, c[1]!, c[2]!, c[3]!, { align: true }); else k.quad(c[3]!, c[2]!, c[1]!, c[0]!, { align: true }); };
  if (o.top !== false) cap(prof.at(-1)![0], y + prof.at(-1)![1], true);
  if (o.bottom) cap(prof[0]![0], y + prof[0]![1], false);
}
/** Runs without collision; the box around it collides. */
export const solidBox = (k: Kit, r: Rect, y0: number, y1: number, grow = 0): void => k.cbox((r[0] + r[2]) / 2, (y0 + y1) / 2, (r[1] + r[3]) / 2, r[2] - r[0] + grow * 2, y1 - y0, r[3] - r[1] + grow * 2, 'concrete');

/** Architrave with three fasciae, carved frieze, dentils, cornice. E is the full height; the cornice reaches 0.42 E beyond the rectangle. */
export function entablature(k: Kit, r: Rect, y: number, E: number, o: { sides?: string; shade?: number | P3; dentils?: boolean; bottom?: boolean; far?: number } = {}): void {
  const s = o.shade ?? 0.92, sides = o.sides, e = (a: number, b: number): P2 => [a * E, b * E];
  const range = k.range;
  k.hit(null, () => {
    if (!range) { only(k, REMOTE, 1e5, () => { marble(k, 'plain', s); loft(k, r, y, [e(0, 0), e(0.03, 0.67), e(0.30, 0.83), e(0.42, 1)], { sides, bottom: o.bottom ?? true }); }); k.range = [0, REMOTE]; }
    marble(k, 'plain', s); loft(k, r, y, [e(0, 0), e(0, 0.12), e(0.02, 0.12), e(0.02, 0.25), e(0.04, 0.25), e(0.04, 0.38), e(0.09, 0.42), e(0.09, 0.45), e(0.03, 0.45)], { sides, top: false, bottom: o.bottom ?? true });
    marble(k, 'carved', s); loft(k, r, y, [e(0.03, 0.45), e(0.05, 0.58), e(0.03, 0.67)], { sides, top: false, v: (h) => (h / E - 0.45) / 0.2201 });
    marble(k, 'plain', s); loft(k, r, y, [e(0.03, 0.67), e(0.10, 0.70), e(0.10, 0.81), e(0.24, 0.82), e(0.30, 0.83), e(0.30, 0.90), e(0.36, 0.93), e(0.42, 0.98), e(0.42, 1)], { sides });
    k.range = range;
    if (o.dentils !== false) k.detail(o.far ?? 55, () => {
      const [x0, z0, x1, z1] = r, w = 0.075 * E, step = w * 1.75, d = 0.17 * E, on = (q: string): boolean => !sides || sides.includes(q);
      const run = (a: number, b: number, put: (c: number) => void): void => { const n = Math.max(1, Math.round((b - a) / step)); for (let i = 0; i < n; i++) if (!k.chance(0.05)) put(lerp(a, b, (i + 0.5) / n)); };
      marble(k, 'plain', s);
      if (on('+z')) run(x0 - d, x1 + d, (c) => k.box(c, y + 0.765 * E, z1 + d, w, 0.09 * E, 0.14 * E, { skip: '-z+y' })); if (on('-z')) run(x0 - d, x1 + d, (c) => k.box(c, y + 0.765 * E, z0 - d, w, 0.09 * E, 0.14 * E, { skip: '+z+y' }));
      if (on('+x')) run(z0 - d, z1 + d, (c) => k.box(x1 + d, y + 0.765 * E, c, 0.14 * E, 0.09 * E, w, { skip: '-x+y' })); if (on('-x')) run(z0 - d, z1 + d, (c) => k.box(x0 - d, y + 0.765 * E, c, 0.14 * E, 0.09 * E, w, { skip: '+x+y' }));
    }, true);
    // The cornice shades them, a small block behind them is all that they add to it from afar
    if (o.dentils !== false) caster(k, o.far ?? 55, () => { marble(k, 'plain', s); k.box((r[0] + r[2]) / 2, y + 0.6 * E, (r[1] + r[3]) / 2, 0.1, 0.1, 0.1); });
  });
  solidBox(k, r, y, y + 0.8 * E, 0.05 * E); solidBox(k, r, y + 0.8 * E, y + E, 0.36 * E);
}

/** Corinthian capital: bell, two rings of eight acanthus leaves, volutes, abacus. r = radius of the shaft below. */
export function capital(k: Kit, x: number, y: number, z: number, r: number, h: number, shade: number | P3 = 0.92, far = 42): void {
  const { solid } = k; k.solid = null;
  k.at(x, y, z, () => {
    k.range = [0, far];
    marble(k, 'plain', shade).lathe([[r * 0.98, 0], [r * 1.06, 0.03 * h], [r * 0.98, 0.06 * h], [r * 0.98, 0.3 * h], [r * 1.08, 0.66 * h], [r * 1.3, 0.86 * h]], 16);
    const leaf = (w: number, hl: number, r0: number, curl: number): void => { k.grid(4, 5, (u, v) => { const s = Math.abs(u - 0.5) * 2, t = Math.max(0, v - 0.62) / 0.38; return [(u - 0.5) * w * (1 - 0.6 * v ** 3) * (1 + 0.12 * Math.sin(v * 16)), hl * (v - 0.22 * t * t), r0 + r * (0.05 + 0.16 * v + curl * t * t + 0.05 * (1 - s))]; }, { back: false }); };
    for (let i = 0; i < 8; i++) { k.at(0, 0.05 * h, 0, () => leaf(r * 0.78, 0.36 * h, r * 0.95, 0.3), i * 45); k.at(0, 0.1 * h, 0, () => leaf(r * 0.7, 0.62 * h, r * 0.97, 0.38), i * 45 + 22.5); }
    for (let i = 0; i < 4; i++) k.at(0, 0, 0, () => { k.grid(2, 5, (u, v) => [(u - 0.5) * r * 0.34, h * (0.46 + 0.42 * v), r * (1.12 + 0.52 * v ** 1.6)]); k.cyl([-r * 0.14, 0.79 * h, r * 1.52], [r * 0.14, 0.79 * h, r * 1.52], 0.13 * h, 0.13 * h, 8, { caps: true }); }, i * 90 + 45);
    const ab: P2[] = []; for (let i = 0; i < 4; i++) for (const t of [-0.94, -0.8, -0.4, 0, 0.4, 0.8, 0.94]) { const a = i * Math.PI / 2, q = r * (1.18 + 0.3 * t * t), p = t * r * 1.62; ab.push([Math.cos(a) * q - Math.sin(a) * p, Math.sin(a) * q + Math.cos(a) * p]); }
    k.at(0, 0.94 * h, 0, () => k.poly(ab, [], 0.12 * h, { bevel: 0.02 * h }), 0, -90);
    caster(k, far, () => { k.lathe([[r * 0.92, 0], [r * 0.95, 0.5 * h], [r * 1.2, 0.9 * h]], 8, { crease: 60 }); k.box(0, 0.95 * h, 0, r * 2.3, 0.08 * h, r * 2.3); });
    k.range = [far, REMOTE];
    marble(k, 'plain', shade).lathe([[r * 0.98, 0], [r * 1.2, 0.3 * h], [r * 1.1, 0.42 * h], [r * 1.38, 0.8 * h], [r * 1.42, 0.88 * h]], 8, { crease: 60 }); k.box(0, 0.94 * h, 0, r * 2.75, 0.12 * h, r * 2.75);
    only(k, REMOTE, 1e5, () => k.lathe([[r * 1.05, 0], [r * 1.5, 0.75 * h], [r * 1.6, h]], 4, { crease: 60 }));
    k.range = undefined; k.solid = solid;
  });
}
export interface ColumnOpts { base?: boolean; capital?: boolean; /** Height of the capital. */ cap?: number; pedestal?: number; shade?: number | P3; broken?: boolean; flutes?: boolean; far?: number }
/** Whole column from y up to y + h, d = lower diameter. Attic base, shaft with entasis, capital. */
export function column(k: Kit, x: number, y: number, z: number, h: number, d: number, o: ColumnOpts = {}): void {
  const r = d / 2, s = o.shade ?? 0.9, ped = o.pedestal ?? 0, far = o.far ?? 42; let y0 = y;
  if (ped) { const w = d * 0.72; k.hit(null, () => pedestal(k, x, y, z, w * 2, ped, w * 2, 0.93)); k.cbox(x, y + ped / 2, z, w * 2.2, ped, w * 2.2, 'concrete'); y0 += ped; }
  const cap = o.capital === false ? 0 : o.cap ?? d * 1.12, top = y + h - cap;
  k.at(x, 0, z, () => {
    const solid = k.solid; k.solid = null; let b = y0;
    if (o.base !== false) {
      const q = d * 0.7; marble(k, 'plain', 0.92); k.range = [0, REMOTE]; k.box(0, b + d * 0.08, 0, q * 2, d * 0.16, q * 2, { bevel: d * 0.02 }); k.range = undefined;
      b += d * 0.16; const t = (y1: number, r1: number, hh: number, n: number): P2[] => Array.from({ length: n + 1 }, (_, i): P2 => { const a = -Math.PI / 2 + (i / n) * Math.PI; return [r1 + Math.cos(a) * hh / 2, y1 + hh / 2 + Math.sin(a) * hh / 2]; });
      k.range = [0, far]; k.lathe([...t(b, r * 1.22, d * 0.15, 5), [r * 1.13, b + d * 0.17], [r * 1.07, b + d * 0.21], [r * 1.12, b + d * 0.25], ...t(b + d * 0.26, r * 1.08, d * 0.1, 4), [r * 1.02, b + d * 0.38]], 24, { crease: 50 });
      caster(k, far, () => k.lathe([[r * 1.12, b], [r * 1.0, b + d * 0.36]], 8)); k.range = [far, REMOTE]; k.lathe([[r * 1.36, b], [r * 1.36, b + d * 0.14], [r * 1.12, b + d * 0.2], [r * 1.18, b + d * 0.36]], 8); k.range = undefined; only(k, REMOTE, 1e5, () => k.box(0, b + d * 0.1, 0, q * 1.9, d * 0.52, q * 1.9, { skip: '-y' })); b += d * 0.38;
    }
    marble(k, 'plain', s); const n = 6, H = top - b, rad = (t: number): number => r * (1 - 0.15 * t ** 1.8), tilt = o.broken ? k.r(0.1, 0.5) * d : 0, dir = k.r(0, 6.28);
    const shaft = (seg: number, rows = o.broken ? 7 : n, thin = 1): void => { k.grid(seg, rows, (u, v) => { const a = -u * Math.PI * 2, f = o.flutes ? 1 - 0.055 * Math.abs(Math.sin(a * 10)) : 1, q = thin * rad(v) * (v < 0.02 ? 1.05 : v > 0.98 && !o.broken ? 1.04 : f); return [Math.cos(a) * q, b + H * v + (o.broken ? v ** 6 * tilt * Math.cos(a - dir) + (v > 0.9 ? Math.sin(a * 3 + dir) * 0.06 * d : 0) : 0), Math.sin(a) * q]; }, { solid: false, uv: (u, v) => [u * Math.PI * d, b + H * v] }); };
    k.range = [0, far]; shaft(o.flutes ? 60 : 22); caster(k, far, () => shaft(9, 3, 0.97)); k.range = [far, REMOTE]; shaft(10, o.broken ? 7 : 3); k.range = undefined; only(k, REMOTE, 1e5, () => shaft(6, 2));
    if (!cap) { const q = rad(1) * (o.broken ? 1 : 1.04), pts: P3[] = Array.from({ length: 12 }, (_, i): P3 => { const a = -(i / 12) * Math.PI * 2; return [Math.cos(a) * q, top + (o.broken ? tilt * Math.cos(a - dir) + Math.sin(a * 3 + dir) * 0.06 * d : 0), Math.sin(a) * q]; }); for (let i = 1; i + 1 < 12; i += 2) k.quad(pts[0]!, pts[i]!, pts[i + 1]!, pts[Math.min(11, i + 2)]!, { align: true }); }
    k.solid = solid; if (solid) { k.ccyl([0, y0, 0], [0, top, 0], r * 1.06, r * 0.9, 9, 'concrete'); if (cap) k.cbox(0, top + cap / 2, 0, d * 1.25, cap, d * 1.25, 'concrete'); }
  }, 0);
  if (cap) capital(k, x, top, z, r * 0.86, cap, s, far);
}
/** Statue base: plinth with mouldings, die, crown. Stands on y. */
export function pedestal(k: Kit, x: number, y: number, z: number, w: number, h: number, d: number, shade: number | P3 = 0.9, face: Mode = 'plain'): void {
  const r: Rect = [x - w / 2, z - d / 2, x + w / 2, z + d / 2], a = Math.min(0.12, w * 0.13), b = Math.min(0.2, h * 0.2), range = k.range;
  if (!range) { only(k, 55, 1e5, () => { marble(k, 'plain', shade); loft(k, r, y, [[a, 0], [0, b], [0, h - b], [a, h - b * 0.4], [a, h]]); }); k.range = [0, 55]; }
  marble(k, 'plain', shade); loft(k, r, y, [[a, 0], [a, b * 0.55], [a * 0.75, b * 0.7], [a * 0.3, b * 0.9], [0, b]], { top: false });
  if (face !== 'plain') { marble(k, face, shade); loft(k, r, y, [[0, b], [0, h - b]], { top: false }); marble(k, 'plain', shade); } else loft(k, r, y, [[0, b], [0, h - b]], { top: false });
  loft(k, r, y, [[0, h - b], [a * 0.35, h - b * 0.85], [a * 0.5, h - b * 0.6], [a, h - b * 0.42], [a, h]]);
  k.range = range;
  if (k.solid) solidBox(k, r, y, y + h, a * 0.5);
}
/** Ring of wedge shaped stones in the XY plane around (cx, cy), from z0 to z1. */
export function voussoirs(k: Kit, cx: number, cy: number, r0: number, r1: number, z0: number, z1: number, n: number, a0 = 0, a1 = Math.PI, tint: (i: number) => P3 | number = () => 0.9, missing: number[] = []): void {
  for (let i = 0; i < n; i++) {
    if (missing.includes(i)) continue;
    const u = lerp(a0, a1, i / n) + 0.004, v = lerp(a0, a1, (i + 1) / n) - 0.004, m = (u + v) / 2, q = 1 / Math.cos((v - u) / 4), out = r1 + k.r(-0.02, 0.02), p = (r: number, a: number): P2 => [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    marble(k, 'plain', tint(i)).poly([p(r0, u), p(out, u), p(out * q, m), p(out, v), p(r0, v), p(r0 * q, m)], [], z1 - z0, { z: (z0 + z1) / 2, bevel: 0.015, align: true });
  }
}
/** Robed figure without arms and often without a head, 1 = life size (1.75 m). */
export function statue(k: Kit, x: number, y: number, z: number, h: number, yaw = 0, o: { head?: boolean; shade?: number | P3; seed?: number; far?: number; /** Mesh density of the near level, 1 by default. */ fine?: number } = {}): void {
  const s = h / 1.8, p = (o.seed ?? 1) * 1.7, e0 = Math.sin(p * 3) > 0 ? 1 : -1, near = o.fine ?? 1;
  let fine = 1;
  const ball = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, n = 14): void => { k.grid(Math.round(n * fine), Math.round(8 * fine), (u, v) => { const a = -u * Math.PI * 2, b = (v - 0.5) * Math.PI; return [(cx + Math.cos(a) * Math.cos(b) * rx) * s, (cy + Math.sin(b) * ry) * s, (cz + Math.sin(a) * Math.cos(b) * rz) * s]; }); };
  k.at(x, y, z, () => {
    marble(k, 'plain', o.shade ?? NEW); const R: [y: number, rx: number, rz: number][] = [[0, 0.25, 0.21], [0.12, 0.225, 0.19], [0.5, 0.2, 0.17], [0.85, 0.205, 0.175], [1.04, 0.165, 0.14], [1.26, 0.185, 0.155], [1.38, 0.19, 0.12], [1.45, 0.13, 0.09], [1.5, 0.068, 0.066], [1.6, 0.052, 0.055]];
    const at = (yy: number): [number, number] => { let i = 0; while (i < R.length - 2 && R[i + 1]![0] < yy) i++; const a = R[i]!, b = R[i + 1]!, f = Math.min(1, (yy - a[0]) / (b[0] - a[0])), g = f * f * (3 - 2 * f); return [lerp(a[1], b[1], (f + g) / 2), lerp(a[2], b[2], (f + g) / 2)]; };
    const old = k.range, far = o.far ?? 26, thin = 0.96; for (const lod of old ? [1] : [1, 0, -1, -2]) k.hit(null, () => {
      // 1 near, 0 from `far` on, -1 the shadow of the near one, -2 a robe and a head some pixels high
      if (!old) k.range = lod === 1 ? [0, far] : lod === 0 ? [far, REMOTE] : lod === -1 ? [far, far] : [REMOTE, 1e5]; fine = lod === 1 ? near : lod === -2 ? 0.4 : 0.55;
      // Tunic in deep vertical folds, over it a mantle drawn from one hip across the breast to the other shoulder, the weight on one leg
      k.grid(lod === 1 ? Math.round(44 * near) : lod === -2 ? 7 : 14, lod === 1 ? Math.round(36 * near) : lod === -2 ? 5 : 10, (u, v) => {
        const a = -u * Math.PI * 2, yy = 1.6 * v, [rx, rz] = at(yy), c = Math.cos(a), f = Math.sin(a), hem = 0.62 + 0.2 * c * e0 + 0.05 * Math.sin(a * 3 + p), over = Math.min(1, Math.max(0, (yy - hem) / 0.035)), low = 1 - over, top = Math.max(0, 1 - Math.max(0, yy - 1.36) / 0.08);
        const pleat = 0.030 * Math.sin(a * 13 + p + 0.5 * Math.sin(yy * 5)) + 0.014 * Math.sin(a * 22 + p * 2), drape = 0.013 * Math.sin((yy * 1.0 + c * e0 * 0.42) * 34 + p) + 0.007 * Math.sin((yy + c * e0 * 0.6) * 61);
        const knee = 0.055 * Math.exp(-(((yy - 0.52) / 0.2) ** 2)) * Math.max(0, Math.cos(a - Math.PI / 2 + 0.55 * e0)) ** 6, bust = 0.028 * Math.exp(-(((yy - 1.24) / 0.07) ** 2)) * Math.max(0, f) * Math.abs(Math.sin(a * 2)) ** 1.5;
        const d = (low * pleat + over * (0.014 + drape)) * top + knee + bust, hip = 0.035 * Math.sin(yy * 2.6) * e0 * (yy < 1.4 ? 1 : 0.6); const w = lod === -1 ? thin : 1; return [(c * (rx + d) * w + hip) * s, yy * s, f * (rz + d) * w * s];
      });
      if (lod === -2) { if (o.head !== false) ball(0.03 * e0, 1.67, 0, 0.085, 0.12, 0.09); return; }
      const sx = 0.035 * Math.sin(3.5) * e0;
      for (const e of [-1, 1]) {
        const bent = e === e0, elbow: P3 = [sx + e * 0.255, 1.08, bent ? 0 : -0.01], hand: P3 = bent ? [sx + e * 0.13, 1.14, 0.2] : [sx + e * 0.25, 0.84, 0.1];
        ball(sx + e * 0.178, 1.355, 0, 0.07, 0.075, 0.07); k.tube(([[sx + e * 0.185, 1.36, 0], [sx + e * 0.235, 1.22, 0], elbow] as P3[]).map((q): P3 => [q[0] * s, q[1] * s, q[2] * s]), 0.052 * s, 9); ball(...elbow, 0.05, 0.05, 0.05, 10); k.tube([elbow, hand].map((q): P3 => [q[0] * s, q[1] * s, q[2] * s]), 0.042 * s, 9); ball(hand[0] - (bent ? e * 0.035 : 0), hand[1] - (bent ? 0 : 0.045), hand[2] + 0.018, bent ? 0.062 : 0.032, bent ? 0.034 : 0.075, 0.042, 10);
        // The mantle falls from the bent arm
        if (bent) k.grid(10, 6, (u, v) => { const t = u * 2 - 1; return [(elbow[0] + t * 0.055 + 0.01 * Math.sin(u * 19 + p)) * s, (1.06 - v * 0.52 - 0.05 * t) * s, (0.05 + 0.02 * Math.sin(u * 14 + p) + 0.02 * v) * s]; }, { back: true });
      }
      if (o.head !== false) { const n = sx * 0.9; ball(n, 1.655, 0.02, 0.074, 0.108, 0.086, 18); ball(n, 1.7, -0.018, 0.09, 0.09, 0.096, 18); ball(n, 1.68, -0.112, 0.045, 0.045, 0.045, 10); k.tube([[n * s, 1.69 * s, 0.1 * s], [n * s, 1.645 * s, 0.114 * s]], 0.011 * s, 6); ball(n, 1.605, 0.082, 0.028, 0.016, 0.022, 8); }
    }); k.range = old;
    if (k.solid) k.ccyl([0, 0, 0], [0, h * (o.head === false ? 0.86 : 1), 0], 0.24 * s, 0.16 * s, 8, 'concrete');
  }, yaw);
}
/** Outline of a wall whose top is broken: x from a to b, height by f(x). */
export function broken(k: Kit, a: number, b: number, y0: number, top: (x: number) => number, step = 0.7, rough = 0.35, slope = 0.55): P2[] {
  const p: P2[] = [[a, y0], [b, y0]];
  for (let x = b, first = true; x > a + 1e-6; first = false) { let to = x - step * k.r(0.55, 1.45); if (to - a < step * 0.4) to = a; const t = top((x + to) / 2) + k.r(-rough, rough * 0.4), w = x - to; p.push([first ? b : x - w * k.r(0.05, slope), t + k.r(-0.05, 0.05)], [to, t]); x = to; }
  return p;
}
export { DEG };
