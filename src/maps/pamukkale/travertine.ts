// The white slope: basins with rounded rims, curtains of flowstone and stalactites below them, warm milky water at thirty five levels.
// The shape comes from STEPS in plan.ts. It is cut into pieces around the bowl, each with four levels of detail; the same surface is what a craft touches.
import * as THREE from 'three';
import type { PrefabContext, PrefabDef, PrefabPart } from '../../core/types';
import { settings } from '../../core/store';
import { extend, swap } from '../../world/vegetation/foliage';
import { num } from '../../world/prefabs/industrial/define';
import { age, band, BANDS, BOWL, dice, face, fade, flow, noise, PHI0, PHI1, ramp, rib, rimR, slantAt, smooth, type Basin } from './plan';

/** Pieces around the bowl and from top to bottom. */
export const AROUND = 20, GROUPS = [0, 4, 8, 13, 18, 23, 29, BANDS] as const;
export const PIECES = AROUND * (GROUPS.length - 1);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);

// ───────── materials

const stones = new WeakMap<THREE.Material, THREE.Material>(), waters = new WeakMap<THREE.Material, THREE.Material>();
/** Chalk white crust. Vertex colour: stain and shade, alpha: how much water runs over it. uv: metres along the rim and along the profile. */
function crust(ctx: PrefabContext): THREE.Material {
  const base = ctx.material('white_plaster_02', { triplanar: false, vertexColors: true, scale: 1.7, variation: 0.22, normalScale: 1.1 }), have = stones.get(base); if (have) return have;
  const m = base.clone(); m.color.setRGB(2.62, 2.70, 2.96); m.name = 'pamukkale travertine';
  extend(m, 'pamukkale-travertine', (s) => {
    if (!s.fragmentShader.includes('#include <lights_physical_fragment>')) return;
    s.fragmentShader = swap(s.fragmentShader, 'void main() {', /* glsl */ `
      // Relief in metres: hanging folds on steep faces, crumbs and low rimstone dams where it is level. o = how deep inside a crease
      float pmRel(vec2 u, vec3 P, float steep, float px, vec4 nA, vec4 nB, out float o) {
        float x = u.x / 0.36 + nA.r * 1.5 + nB.g * 0.35, a = fract(x) * 2.0 - 1.0, f1 = 1.0 - a * a, x2 = u.x / 0.115 + nA.g * 2.4 + nB.r * 0.5, b = fract(x2) * 2.0 - 1.0, f2 = 1.0 - b * b;
        float k1 = 1.0 - smoothstep(0.03, 0.11, px), k2 = 1.0 - smoothstep(0.008, 0.035, px);
        float fold = (0.034 * f1 + 0.010 * nB.r) * k1 + 0.0055 * f2 * k2;
        float dam = (0.012 * nB.r + 0.012 * nA.g + 0.004 * nB.b) * k1;
        o = mix((1.0 - nB.r) * 0.2 * k1, (1.0 - f1) * (1.0 - f1) * 0.85 * k1 + (1.0 - f2) * 0.2 * k2, steep);
        return mix(dam, fold, steep);
      }
      void main() {`);
    s.fragmentShader = swap(s.fragmentShader, '#include <lights_physical_fragment>', /* glsl */ `
      {
        vec2 u = vAmUv; vec3 P = vAmPos; float px = max(length(dFdx(P)), length(dFdy(P))), wet = vColor.a;
        // Steepness of the shape, not of the normal map: its grain would jump between the two reliefs from pixel to pixel and leave black specks in the bend
        vec3 wn = transformNormalByInverseViewMatrix(nonPerturbedNormal, viewMatrix); float steep = 1.0 - smoothstep(0.45, 0.86, wn.y);
        // The values are mixed, not the coordinates: those would run through the whole noise in the bend
        vec4 nA = mix(texture(amNoise, P.xz / 3.1), texture(amNoise, vec2(u.x / 5.3, u.y / 11.0)), steep), nB = mix(texture(amNoise, P.zx / 0.83), texture(amNoise, vec2(u.x / 1.4, u.y / 3.7)), steep), nC = texture(amNoise, vec2(u.x / 2.3, u.y / 14.0)), nD = texture(amNoise, P.xz / 23.0 + P.y / 37.0);
        float o, o1, h = pmRel(u, P, steep, px, nA, nB, o), hx = pmRel(u + dFdx(u), P, steep, px, nA + dFdx(nA), nB + dFdx(nB), o1), hy = pmRel(u + dFdy(u), P, steep, px, nA + dFdy(nA), nB + dFdy(nB), o1);
        // Ochre and grey streaks where the water has stopped, a breath of cream everywhere, blue green film in wet creases
        float dry = 1.0 - wet, streak = smoothstep(0.42, 0.80, nC.g * 0.65 + nB.r * 0.35) * steep, patchy = smoothstep(0.40, 0.72, nD.r * 0.7 + nA.g * 0.3);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.90, 0.82, 0.69), streak * (0.05 + 0.34 * dry));
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.87, 0.865, 0.85), patchy * (0.04 + 0.24 * dry));
        diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.64, 0.66, 0.68), vec3(0.74, 0.79, 0.80), wet), o * 0.6);
        // Water film: it darkens a little, shines, and runs downhill
        float film = wet * smoothstep(0.30, 0.62, nC.r * 0.55 + nB.g * 0.45 + 0.12 + 0.5 * smoothstep(0.8, 1.0, wet));
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.88, 0.92, 0.93), film);
        roughnessFactor = mix(clamp(roughnessFactor * 1.1, 0.62, 1.0), 0.17, film);
        vec2 fl = mix(vec2(P.x, P.z) * 0.9, vec2(u.x * 1.6, u.y * 0.5), steep) - vec2(0.0, amCam.w * mix(0.10, 0.75, steep));
        float run = texture(amNoise, fl).r * 0.6 + texture(amNoise, fl * 2.7 + 0.3).g * 0.4, k = film * 0.012 * (1.0 - smoothstep(0.015, 0.09, px));
        h += run * k; hx += (run + dFdx(run)) * k; hy += (run + dFdy(run)) * k;
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
        vec3 gr = sign(det) * ((hx - h) * r1 + (hy - h) * r2); gr *= min(1.0, 1.6 * abs(det) / max(length(gr), 1e-9)); normal = normalize(abs(det) * normal - gr);
      }
      #include <lights_physical_fragment>`);
    // White stone lights white stone: the sunny steps fill the shade of their neighbours, which the light of the sky alone would leave grey and blue
    s.fragmentShader = swap(s.fragmentShader, '#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vec3(1.62, 1.54, 1.42);\n#include <aomap_fragment>');
  });
  stones.set(base, m); return m;
}
/** Water full of lime: it scatters light itself, so the colour is in the vertices. Alpha below one lets the bottom show (antique pool). */
export function milk(ctx: PrefabContext, clear = false): THREE.Material {
  const base = ctx.plain(clear ? { color: '#fefefe', roughness: 0.06, transparent: true, opacity: 0.999 } : { color: '#fefefe', roughness: 0.07 }), have = waters.get(base); if (have) return have;
  const m = base.clone(); m.vertexColors = true; m.name = clear ? 'pamukkale spring' : 'pamukkale basin'; if (clear) m.opacity = 1;
  extend(m, clear ? 'pamukkale-spring' : 'pamukkale-basin', (s) => {
    if (!s.fragmentShader.includes('#include <lights_physical_fragment>')) return;
    s.fragmentShader = swap(s.fragmentShader, '#include <lights_physical_fragment>', /* glsl */ `
      {
        vec3 P = vAmPos; float px = 0.5 * (fwidth(P.x) + fwidth(P.z)), t = amCam.w; vec2 w = amWind.xz * 0.02 * t;
        vec2 a = P.xz / 1.9 + w + vec2(t * 0.013, t * 0.021), b = P.zx / 0.74 - w * 1.7 + vec2(t * 0.031, -t * 0.017), c = P.xz / 9.0 + w * 0.3;
        // Slope of the ripples from differences of the noise; gusts leave calm and rough patches
        const float e = 0.035; float calm = 0.25 + 0.95 * smoothstep(0.35, 0.7, texture(amNoise, c).g), k = (1.0 - smoothstep(0.02, 0.22, px)) * calm * ${clear ? '0.016' : '0.010'};
        a *= 0.7; float a0 = texture(amNoise, a).r, b0 = texture(amNoise, b).g;
        vec2 g = vec2(texture(amNoise, a + vec2(e, 0.0)).r - a0, texture(amNoise, a + vec2(0.0, e)).r - a0) / e * 0.55 + vec2(texture(amNoise, b + vec2(0.0, e)).g - b0, texture(amNoise, b + vec2(e, 0.0)).g - b0) / e * 0.45;
        normal = normalize(mat3(viewMatrix) * normalize(vec3(-g.x * k, 1.0, -g.y * k)));
        roughnessFactor = mix(0.06, 0.16, smoothstep(0.02, 0.5, px) * calm);
        // Clouds of lime drift in the water
        float cloud = texture(amNoise, P.xz / 6.3 + vec2(t * 0.004, 0.0)).b * 0.6 + texture(amNoise, P.xz / 2.1).r * 0.4;
        diffuseColor.rgb *= mix(vec3(0.965, 0.99, 0.995), vec3(1.02, 1.005, 1.0), smoothstep(0.25, 0.75, cloud));${clear ? '' : `
        // Lime settles in drifts on the floor; it shows where the water is shallow
        float sed = smoothstep(0.52, 0.8, texture(amNoise, P.xz / 3.7).g * 0.55 + texture(amNoise, P.zx / 1.15).r * 0.45), sh = smoothstep(0.5, 0.85, dot(diffuseColor.rgb, vec3(0.333)));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.05, 1.03, 0.96) + vec3(0.035, 0.03, 0.02), sed * (0.12 + 0.5 * sh));`}
      }
      #include <lights_physical_fragment>`);
  });
  // The engine blends with one opacity for the whole surface, here the depth decides. Its patch comes after the edit above, so this one waits for it
  if (clear) { const patched = m.onBeforeCompile; m.onBeforeCompile = function (this: THREE.Material, s, r) { patched.call(this, s, r); s.fragmentShader = s.fragmentShader.replace('totalDiffuse * opacity', 'totalDiffuse * diffuseColor.a').replace('opacity + amF * (1.0 - opacity)', 'diffuseColor.a + amF * (1.0 - diffuseColor.a)'); }; }
  waters.set(base, m); return m;
}

// ───────── shape

/** Rows of the profile of one band: t >= 0 along the tread, f along the face below the rim. The next band starts at the foot of the face. */
type Row = { t: number } | { f: number };
/** The last point of a face is the first one of the next tread: twice, because each has its own metres along the rim. */
const PROFILE: Row[] = [0, 1, 2, 3, 4, 5, 6, 7].map((t): Row => ({ t })).concat([0.04, 0.12, 0.25, 0.42, 0.62, 0.82, 1].map((f): Row => ({ f })));
const ROWS: Row[][] = [PROFILE, [0, 1, 3, 5, 7, 9, 11, 12, 14].map((i) => PROFILE[i]!), [0, 3, 7, 9, 11, 12, 14].map((i) => PROFILE[i]!), [0, 3, 7, 14].map((i) => PROFILE[i]!)];
/** Column spacing and end of the range in metres. */
const PITCH = [0.38, 1.1, 2.5, 3.6], REACH = [44, 150, 230, 1e5];
/** The small presets have fewer columns. What a craft touches and what throws a shadow is the same everywhere. */
const thin = (lod: number): number => PITCH[lod]! * { low: 1.5, medium: 1.25, high: 1, ultra: 1 }[settings.value.graphics.quality];
/** The finest level reaches less far on the smaller presets. */
const reach = (lod: number): number => REACH[lod]! * (lod ? 1 : { low: 0.7, medium: 0.78, high: 1, ultra: 1 }[settings.value.graphics.quality]);
interface Spot { p: [number, number, number]; u: number; v: number; c: [number, number, number]; wet: number }

const RADIUS = Array.from({ length: BANDS }, (_, k) => { const b = band(k, (PHI0 + PHI1) / 2); return rimR((PHI0 + PHI1) / 2) - b.e; });
/** Metres along the rim of band k: the scale of its folds. */
export const along = (k: number, phi: number): number => phi * RADIUS[Math.max(0, k)]!;
const hang = (b: Basin, s: number): number => (b.hollow ? smooth(0.03, 0.4, s) * smooth(0.97, 0.55, s) * (0.7 + 0.5 * noise(s * 7 + b.hue * 90, b.p0 * 50, 58)) : 0);
/** Fresh deposit is chalk white, old dry crust cream, grey in the grooves and where rain has washed it; ochre and green films where water stood. */
const CHALK = [0.94, 0.937, 0.925], CREAM = [0.9, 0.835, 0.71], OCHRE = [0.8, 0.68, 0.48], GREY = [0.64, 0.65, 0.65], ALGAE = [0.58, 0.60, 0.42], WETTED = [0.86, 0.9, 0.915];
type Band = ReturnType<typeof band>;
/** Metres along the basin to its nearest end that has a dam. */
const toEnd = (b: Band, k: number): number => { const len = (b.basin.p1 - b.basin.p0) * RADIUS[k]!; return Math.min(b.basin.joinL ? 9 : b.s * len, b.basin.joinR ? 9 : (1 - b.s) * len); };
/** Width of the dry crest in front of the water, from a thread to a broad ledge. */
const rimOf = (b: Band, u: number, k: number, w: number): number => clamp(b.basin.rim * (0.6 + 0.8 * (0.5 + 0.5 * noise(u / 2.3, k * 4.3, 60))), 0.07, Math.max(0.07, 0.42 * w));
/** 1 in the notch where a full basin spills over its rim. */
const spillOf = (b: Band, k: number): number => { if (!b.basin.full) return 0; const len = (b.basin.p1 - b.basin.p0) * RADIUS[k]!; let q = 0; for (const [j, s] of b.basin.spill.entries()) q = Math.max(q, Math.exp(-((((b.s - s) * len) / (0.3 + 0.5 * dice(j, k, 61))) ** 2))); return q; };

/** Foot of the face above band k: where its tread starts. */
function foot(k: number, phi: number, b: Band, up: Band | null): number { return k && up ? up.e + face(phi * 170, k - 1, up.y - b.y, 1, 0, up.reach) : b.a; }
/** What all rows of band k share at the angle phi. */
function column(k: number, phi: number, cache: (k: number) => Band | null) {
  const b = cache(k)!, up = cache(k - 1), dn = k + 1 < BANDS ? cache(k + 1) : null, a = foot(k, phi, b, up), e = Math.max(b.e, a + 0.3), w = e - a, u = along(k, phi), ends = toEnd(b, k), slant = up ? slantAt(phi * 170, k - 1) * up.fall : 0, full = b.basin.full && w > 0.85 && slant < 0.1, spill = spillOf(b, k);
  // The straight run of a cascade: from the rim above to this one over the tread, from this rim to the next one over the face
  const over = (d: number): number => (slant ? slant * (ramp(up!.e, up!.y, e, b.y, d) - b.y) : 0), under = (d: number, y: number): number => (dn && b.fall ? lerp(y, ramp(e, b.y, Math.max(dn.e, e + 0.6), b.next, d) - b.y, slantAt(phi * 170, k) * b.fall) : y);
  return { b, a, e, w, u, h: b.y - b.next, ends, over, under, slant, dam: smooth(0.05, 0.75, ends), run: flow(phi, k), full, rim: rimOf(b, u, k, w), spill, crest: 0.035 + 0.035 * noise(u / 0.9, k * 3.3, 50) + (full ? -0.05 * spill : 0.05), hAbove: up ? up.y - b.y : 0, hollow: hang(b.basin, b.s) };
}
/** One point of the profile; `plain`: only the place, for shadows and collisions. */
function spot(k: number, row: Row, phi: number, R: number, sink: number, col: ReturnType<typeof column>, plain: boolean): Spot {
  const { b, a, e, w, u, h, ends, dam, run, full, rim, spill, crest, hAbove, hollow, over, under } = col; let d = 0, y = 0, v = 0, ao = 1, wet = 0, margin = 0;
  if ('t' in row) {
    // The floor of the basin, then the crest: a thread of a rim or a broad dry ledge
    const t = row.t, deep = (full ? 0.15 + 0.06 * b.basin.hue : w > 1.4 ? 0.2 + 0.12 * b.basin.hue : 0.05) * dam * smooth(0.5, 1.6, w), bump = 0.05 * noise(phi * R / 1.1, k * 4.7 + t, 51) * (full ? 0.4 : 1), pool = w - rim;
    d = a + [0, Math.min(0.28, 0.15 * pool), 0.32 * pool, 0.62 * pool, pool - Math.min(0.5, 0.2 * pool), pool, w - Math.max(0.05, rim * 0.42), w - 0.03][t]!;
    y = b.y + [0.07, -deep * 0.7 + 0.015, -deep, -deep, -deep * 0.8, full ? 0.035 : -deep * 0.2, crest * 0.8 + (rim > 0.5 ? 0.02 : 0), crest][t]! + (t > 0 && t < 5 ? bump : 0) + (t > 0 && t < 6 ? 0.085 * (1 - smooth(0.05, 0.42, Math.abs(ends + 0.22 * noise(d / 0.9, k * 5.7 + Math.round(b.s < 0.5 ? b.basin.p0 * 900 : b.basin.p1 * 900), 59)))) * smooth(0.5, 1.6, w) : 0);
    const free = d - a; ao = 1 - 0.42 * Math.min(1, hAbove / 1.6) * Math.exp(-free / (0.35 + 0.32 * hAbove)) - (t > 1 && t < 6 && !full ? 0.05 * dam : 0); v = -(e - d);
    // Wet margins all round the water, a dry crest unless it spills
    margin = full ? (t === 0 || t === 1 || t === 4 || t === 5 ? 1 : 0) : 0;
    wet = full ? (t > 5 ? 0.3 + 0.65 * spill + 0.3 * smooth(0.4, 0.1, rim) : t === 0 || t === 5 ? 1 : 0.7) : run * 0.4 * (t > 4 ? 1 : 0.6);
    if (k === 0 && d < -8) y -= 0.6 * smooth(-8, -12.5, d);
    y += over(d);
  } else {
    const f = row.f; d = e + face(phi * 170, k, h, f, hollow, b.reach); y = b.y + crest * (1 - f) * (1 - 0.8 * b.fall) + under(d, -h * f) + (f === 1 ? 0.07 : 0); v = h * f + 0.05;
    const hole = hollow * smooth(0.06, 0.2, f) * smooth(1, 0.7, f); ao = (1 - 0.36 * f ** 2.2 * Math.min(1, h / 1.5)) * (1 - 0.55 * hole);
    // Water runs down the face in the channels below the notches, and in threads all over an active cascade
    const thread = b.fall * run * smooth(0.1, 0.5, noise(u / 1.6, k * 3.1 + f, 62) + 0.3);
    wet = full ? Math.max(0.22 * (1 - f), 0.95 * spill * (1 - 0.25 * f), thread) : Math.max(run * 0.35, thread);
  }
  // Ribs of a cascade stand out of it at the same height, from the rim above down to the next one
  { const q = 't' in row ? (k ? col.slant : 0) : slantAt(phi * 170, k) * b.fall; if (q > 0.02) d += q * rib(phi * 170) * ('t' in row ? smooth(0, 0.6, d - a) : 1); }
  if (plain) { const r = R - d; return { p: [BOWL[0] + Math.cos(phi) * r, y - sink, BOWL[1] - Math.sin(phi) * r], u, v, c: [1, 1, 1], wet: 0 }; }
  // Colour: chalk where water works, cream and grey crust where it stopped long ago, ochre at the outlets and in empty basins
  const x = phi * R, dryness = clamp(1.15 - wet * 1.1 - run * 0.35), old = clamp(Math.max(b.basin.dry * 1.4 - 0.25 + 0.5 * noise(x / 16, k * 0.37, 63), age(phi, k)) - (full ? 0.6 : 0)), stain = clamp(0.5 + 0.9 * noise(x / 9, k * 0.9, 52) + 0.4 * noise(x / 2.6, k * 2.1, 53)), rusty = clamp(noise(x / 6, k * 1.7, 54) * 1.6 - 0.1);
  let c: [number, number, number] = [CHALK[0]!, CHALK[1]!, CHALK[2]!]; const mix = (o: number[], q: number): void => { c = [lerp(c[0], o[0]!, q), lerp(c[1], o[1]!, q), lerp(c[2], o[2]!, q)]; };
  mix(CREAM, old * (0.55 + 0.35 * dryness)); mix([0.8, 0.765, 0.69], old * old * 0.75); mix(GREY, clamp(dryness * stain * 0.34)); mix(OCHRE, clamp((dryness * 0.7 + 0.04) * rusty * 0.5)); if ('t' in row && !full && row.t > 0 && row.t < 6 && w > 1.4) mix(b.basin.hue < 0.35 ? ALGAE : OCHRE, 0.13 * dam * b.basin.hue + 0.02);
  // Cascades are streaked down their length: grey and ochre where they dried, white threads where water still runs
  // and every old face has the dark runoff of rain on it, in streaks that go on from step to step
  const fall = 'f' in row ? 1 : b.fall, streak = Math.max(b.fall, 0.35 + 0.65 * old) * fall * smooth(0.2, 0.62, noise(x / 1.8, (k + ('f' in row ? row.f : 0)) * 0.13, 66) + 0.35 * noise(x / 0.6, k * 0.4, 67));
  mix(rusty > 0.5 ? OCHRE : GREY, streak * (0.12 + 0.55 * dryness * (0.4 + 0.6 * old))); mix([0.55, 0.53, 0.5], streak * old * dryness * 0.35);
  mix(WETTED, Math.max(margin * 0.5, 'f' in row ? wet * 0.45 : 0)); if (ao < 0.7) mix([0.6, 0.58, 0.54], (0.7 - ao) * 0.7);
  const r = R - d; return { p: [BOWL[0] + Math.cos(phi) * r, y - sink, BOWL[1] - Math.sin(phi) * r], u, v, c: [c[0] * ao, c[1] * ao, c[2] * ao], wet: clamp(wet) };
}

/** One piece at one level of detail. */
function shape(tile: number, lod: number, pitch = PITCH[lod]!, slim = 0, plain = slim > 0): THREE.BufferGeometry {
  const g = Math.floor(tile / AROUND), c = tile % AROUND, k0 = GROUPS[g]!, k1 = GROUPS[g + 1]!, rows = ROWS[lod]!, p0 = lerp(PHI0, PHI1, c / AROUND), p1 = lerp(PHI0, PHI1, (c + 1) / AROUND);
  const n = Math.max(2, Math.round(((p1 - p0) * RADIUS[Math.floor((k0 + k1) / 2)]!) / pitch)), list: [number, Row][] = [];
  if (k0) list.push([k0 - 1, rows.at(-1)!]); for (let k = k0; k < k1; k++) for (const r of rows) list.push([k, r]);
  if (k1 < BANDS) { list.push([k1, rows[0]!]); } else list.push([BANDS - 1, { f: 1.12 }]);
  const M = list.length, first = k0 ? 1 : 0, last = M - 2, W0 = n + 3, sub = slim ? (pitch < 1.5 ? 3 : 2) : 1, W1 = (W0 - 1) * sub + 1, W = slim ? W1 : W0; let pos = new Float32Array(W * M * 3); const U = new Float32Array(W * M * 2), C = new Uint8Array(W * M * 4);
  for (let i = 0; i < W; i++) {
    const phi = lerp(p0, p1, (i / sub - 1) / n), R = rimR(phi), sink = fade(phi), memo = new Map<number, ReturnType<typeof band>>(), get = (k: number): ReturnType<typeof band> | null => { if (k < 0) return null; let b = memo.get(k); if (!b) memo.set(k, (b = band(k, phi))); return b; };
    let at = -1, col: ReturnType<typeof column> | null = null;
    for (let j = 0; j < M; j++) { const k = list[j]![0]; if (k !== at) { col = column(k, phi, get); at = k; } const s = spot(k, list[j]![1], phi, R, sink, col!, plain), o = j * W + i; pos.set(s.p, o * 3); U[o * 2] = s.u; U[o * 2 + 1] = s.v; C[o * 4] = s.c[0] * 255; C[o * 4 + 1] = s.c[1] * 255; C[o * 4 + 2] = s.c[2] * 255; C[o * 4 + 3] = s.wet * 255; }
  }
  // Shadow casters never stand in front of the surface: in the notch between two rims a chord would, so every point draws back to the deepest place between its neighbours.
  // The notches are narrower than the columns of a caster, that is why they are looked for between them
  if (slim) {
    const out = new Float32Array(W0 * M * 3);
    for (let j = 0; j < M; j++) for (let i = 0; i < W0; i++) {
      const o = (j * W1 + i * sub) * 3, v = (j * W0 + i) * 3, own = Math.hypot(pos[o]! - BOWL[0], pos[o + 2]! - BOWL[1]); let far = own, low = pos[o + 1]!;
      if (i && i < W0 - 1) for (let k = -sub; k <= sub; k++) { const q = o + k * 3; far = Math.max(far, Math.hypot(pos[q]! - BOWL[0], pos[q + 2]! - BOWL[1])); low = Math.min(low, pos[q + 1]!); }
      out[v] = BOWL[0] + ((pos[o]! - BOWL[0]) * far) / own; out[v + 1] = low; out[v + 2] = BOWL[1] + ((pos[o + 2]! - BOWL[1]) * far) / own;
    }
    pos = out;
  }
  const nv = (n + 1) * (last - first + 1), P = new Float32Array(nv * 3), NN = new Int8Array(nv * 4), UV = new Float32Array(nv * 2), CC = new Uint8Array(nv * 4), seam = (j: number): boolean => { const r = list[j + first]![1]; return 'f' in r && r.f === 1; }, I: number[] = []; let v = 0;
  for (let j = first; j <= last; j++) for (let i = 1; i <= n + 1; i++, v++) {
    const o = j * W0 + i, l = (o - 1) * 3, r = (o + 1) * 3, t = Math.max(0, j - 1) * W0 * 3 + i * 3, d = (j + 1) * W0 * 3 + i * 3, ax = pos[r]! - pos[l]!, ay = pos[r + 1]! - pos[l + 1]!, az = pos[r + 2]! - pos[l + 2]!, bx = pos[d]! - pos[t]!, by = pos[d + 1]! - pos[t + 1]!, bz = pos[d + 2]! - pos[t + 2]!;
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const m = 1 / Math.max(1e-6, Math.hypot(nx, ny, nz)); nx *= m; ny *= m; nz *= m;
    P[v * 3] = pos[o * 3]! - nx * slim; P[v * 3 + 1] = pos[o * 3 + 1]! - ny * slim; P[v * 3 + 2] = pos[o * 3 + 2]! - nz * slim; NN[v * 4] = nx * 127; NN[v * 4 + 1] = ny * 127; NN[v * 4 + 2] = nz * 127; UV[v * 2] = U[o * 2]!; UV[v * 2 + 1] = U[o * 2 + 1]!; CC.set(C.subarray(o * 4, o * 4 + 4), v * 4);
  }
  const S = n + 1; for (let j = 0; j < last - first; j++) if (!seam(j)) for (let i = 0; i < n; i++) { const a = j * S + i; I.push(a, a + 1, a + S, a + 1, a + S + 1, a + S); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  if (!slim) { geo.setAttribute('normal', new THREE.BufferAttribute(NN, 4, true)); geo.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); geo.setAttribute('color', new THREE.BufferAttribute(CC, 4, true)); }
  geo.setIndex(new THREE.BufferAttribute(Uint16Array.from(I), 1)); geo.computeBoundingBox(); geo.computeBoundingSphere(); return geo;
}

/** Milky white over a thin layer of water, turquoise where it is deep, a deep cyan in the middle of the biggest basins. */
const PALE = [0.83, 0.9, 0.88], MID = [0.42, 0.69, 0.71], DEEP = [0.13, 0.43, 0.5], SILT = [0.8, 0.79, 0.7], MUD = [0.84, 0.82, 0.74];
/** The basins of one piece. The water ends under the crest, so the stone draws its outline; where the level is low, the floor does. */
function basins(tile: number, lod: 0 | 1 | 2): THREE.BufferGeometry | null {
  const g = Math.floor(tile / AROUND), c = tile % AROUND, p0 = lerp(PHI0, PHI1, c / AROUND), p1 = lerp(PHI0, PHI1, (c + 1) / AROUND), P: number[] = [], C: number[] = [], I: number[] = [], rows = [[0, 0.06, 0.16, 0.34, 0.62, 0.84, 0.95, 1], [0, 0.2, 0.7, 1], [0, 0.35, 1]][lod]!, pitch = [0.55, 2.2, 3.6][lod]!;
  for (let k = GROUPS[g]!; k < GROUPS[g + 1]!; k++) {
    const n = Math.max(2, Math.round(((p1 - p0) * RADIUS[k]!) / pitch)); let open = false, last = -1;
    for (let i = 0; i <= n; i++) {
      const phi = lerp(p0, p1, i / n), b = band(k, phi), up = k ? band(k - 1, phi) : null, a0 = foot(k, phi, b, up), e0 = Math.max(b.e, a0 + 0.3), w0 = e0 - a0, u = along(k, phi), rim = rimOf(b, u, k, w0);
      const a = a0 - 0.12, e = e0 - rim + 0.1, w = e - a, R = rimR(phi);
      if (!b.basin.full || w0 < 0.85 || (up && slantAt(phi * 170, k - 1) * up.fall >= 0.1)) { open = false; continue; }
      // A dam between two basins of their own ends the sheet of water
      if (open && b.i !== last && !(b.basin.joinL && b.i === last + 1)) open = false;
      last = b.i;
      const side = toEnd(b, k), low = b.basin.low, y = b.y - fade(phi) + 0.012 - low * 0.13, at = P.length / 3, hue = b.basin.hue, silt = smooth(0.15, 0.6, noise(u / 3.1, k * 2.3, 64) + 0.25 * noise(u / 0.9, k * 5.3, 65));
      for (const t of rows) {
        const d = lerp(a, e, t), r = R - d, edge = Math.min(side * 1.1, t * w * 1.2, (1 - t) * w * 1.6 + 0.04), deep = clamp((1 - Math.exp(-edge / 0.42)) * (0.3 + 0.85 * hue) * clamp(0.3 + w0 * 0.14, 0, 1.15) * (1 - 0.55 * low) * (1 - 0.35 * silt * (1 - t)));
        P.push(BOWL[0] + Math.cos(phi) * r, y, BOWL[1] - Math.sin(phi) * r);
        // A basin that is drying out keeps water only in its middle: a margin of wet pale sediment shows inside the rim
        const bare = low > 0 ? smooth(0.1 + 0.3 * low, 0.03, Math.min(t * 1.2, 1 - t)) : 0;
        const col = mixed(deep < 0.5 ? mixed(PALE, MID, deep * 2 * (1 - bare)) : mixed(MID, DEEP, deep * 2 - 1), MUD, bare * 0.9), q = silt * 0.3 * (1 - deep) + low * 0.25 * (1 - bare);
        for (let j = 0; j < 3; j++) C.push(lerp(col[j]!, SILT[j]!, q)); C.push(1);
      }
      const m = rows.length; if (open) for (let j = 0; j + 1 < m; j++) { const v = at - m + j; I.push(v, v + m, v + 1, v + 1, v + m, v + m + 1); } open = true;
    }
  }
  if (!I.length) return null;
  const geo = new THREE.BufferGeometry(), nor = new Float32Array(P.length); for (let i = 1; i < nor.length; i += 3) nor[i] = 1;
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(Uint8Array.from(C, (v) => clamp(v) * 255), 4, true)); geo.setIndex(I); geo.computeBoundingBox(); geo.computeBoundingSphere(); return geo;
}
const mixed = (a: number[], b: number[], t: number): number[] => [lerp(a[0]!, b[0]!, t), lerp(a[1]!, b[1]!, t), lerp(a[2]!, b[2]!, t)];
/** Stalactites that hang from the rim in front of a hollow. */
function icicles(tile: number, seg: number, step: number): THREE.BufferGeometry | null {
  const g = Math.floor(tile / AROUND), c = tile % AROUND, p0 = lerp(PHI0, PHI1, c / AROUND), p1 = lerp(PHI0, PHI1, (c + 1) / AROUND), P: number[] = [], N: number[] = [], U: number[] = [], C: number[] = [], I: number[] = [];
  for (let k = GROUPS[g]!; k < GROUPS[g + 1]!; k++) {
    const n = Math.floor(((p1 - p0) * RADIUS[k]!) / 0.21);
    for (let i = 0; i < n; i += step) {
      const phi = lerp(p0, p1, (i + 0.8 * dice(i, k, 21)) / n), b = band(k, phi), hw = hang(b.basin, b.s), h = b.y - b.next; if (hw < 0.3 || dice(i, k, 22) < 0.12 + 0.75 * smooth(-0.1, 0.4, noise(i * 0.16, k * 2.7, 56))) continue;
      const len = h * (0.12 + 0.34 * (0.5 + 0.5 * noise(i * 0.21, k * 1.3, 57)) + 0.42 * dice(i, k, 23) ** 2.2) * hw, rad = (0.035 + 0.075 * dice(i, k, 24)) * (step > 1 ? 1.7 : 1), up = k ? band(k - 1, phi) : null, a = foot(k, phi, b, up), d = Math.max(b.e, a + 0.3) + 0.03 + 0.12 * (dice(i, k, 25) - 0.4), R = rimR(phi) - d, x = BOWL[0] + Math.cos(phi) * R, z = BOWL[1] - Math.sin(phi) * R, y = b.y - fade(phi) - 0.05, at = P.length / 3, wet = b.basin.full ? 230 : 90, tint = 0.72 + 0.26 * dice(i, k, 26);
      const rings: [number, number][] = [[0, 1.5], [0.22, 1], [0.6, 0.72], [0.88, 0.42]];
      for (const [f, q] of rings) for (let s = 0; s <= seg; s++) { const t = (s / seg) * Math.PI * 2, cx = Math.cos(t), sz = Math.sin(t); P.push(x + cx * rad * q, y - len * f, z + sz * rad * q); N.push(cx * 0.97, -0.2, sz * 0.97); U.push(along(k, phi) + (t * rad) / 1, len * f); C.push(240 * tint, 234 * tint, 220 * tint, wet); }
      const tip = P.length / 3; P.push(x, y - len, z); N.push(0, -1, 0); U.push(along(k, phi), len); C.push(240 * tint, 234 * tint, 220 * tint, wet); const S = seg + 1;
      for (let r = 0; r < 3; r++) for (let s = 0; s < seg; s++) { const v = at + r * S + s; I.push(v, v + 1, v + S, v + 1, v + S + 1, v + S); } for (let s = 0; s < seg; s++) I.push(at + 3 * S + s, at + 3 * S + s + 1, tip);
    }
  }
  if (!I.length) return null;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setAttribute('color', new THREE.BufferAttribute(Uint8Array.from(C), 4, true)); geo.setIndex(I); geo.computeBoundingBox(); geo.computeBoundingSphere(); return geo;
}

export const travertine: PrefabDef = {
  id: 'pamukkale_travertine', name: { en: 'Travertine terraces', tr: 'Traverten terasları' }, category: 'nature', tags: ['rock', 'landmark', 'pamukkale'], params: [num('piece', 'Piece', 'Parça', 0, 0, PIECES - 1)],
  needs: () => ({ textures: ['white_plaster_02'] }),
  build(ctx, p) {
    const tile = Math.min(PIECES - 1, Math.max(0, Math.round(Number(p.piece)))), stone = crust(ctx), parts: PrefabPart[] = [], near = shape(tile, 0, thin(0));
    const last = shape(tile, 2, 3.6, 0.8);
    [shape(tile, 1, 1.05, 0.3), shape(tile, 2, 1.8, 0.45), last, last].forEach((caster, lod) => parts.push({ geometry: lod ? shape(tile, lod, thin(lod)) : near, material: stone, caster, receiveShadow: true, range: [lod ? reach(lod - 1) : 0, reach(lod)] }));
    const blue = milk(ctx); ([[0, 90], [90, 230], [230, 1e5]] as [number, number][]).forEach((range, lod) => { const g = basins(tile, lod as 0 | 1 | 2); if (g) parts.push({ geometry: g, material: blue, castShadow: false, receiveShadow: true, range }); });
    const i0 = icicles(tile, 6, 1), i1 = icicles(tile, 3, 2); if (i0) parts.push({ geometry: i0, material: stone, receiveShadow: true, range: [0, 45] }); if (i1) parts.push({ geometry: i1, material: stone, castShadow: false, receiveShadow: true, range: [45, 150] });
    return { parts, colliders: [{ shape: 'mesh', geometry: shape(tile, 1, 0.8, 0, true), material: 'rock' }], bounds: near.boundingBox!.clone() };
  },
};
