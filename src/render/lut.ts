// Tone curve and colour grade baked into one 3D texture, so the output pass pays a single lookup for all of it.
import * as THREE from 'three';
import type { EnvDef } from '../core/types';

const N = 40;
/** The lookup is logarithmic from 2^LOG_MIN over LOG_RANGE stops. */
export const LUT_GLSL = /* glsl */ `
vec3 amGrade(sampler3D lut, vec3 c) {
  vec3 x = clamp((log2(max(c, 0.0) + 0.0004) + 11.3) / 18.3, 0.0, 1.0);
  return textureLod(lut, x * ${((N - 1) / N).toFixed(6)} + ${(0.5 / N).toFixed(6)}, 0.0).rgb;
}
`;

const mul = (m: readonly number[], v: number[]): number[] => [
  m[0]! * v[0]! + m[1]! * v[1]! + m[2]! * v[2]!, m[3]! * v[0]! + m[4]! * v[1]! + m[5]! * v[2]!, m[6]! * v[0]! + m[7]! * v[1]! + m[8]! * v[2]!,
];
// Row major. The channels are mixed a little before the curve and unmixed afterwards (the idea of AgX by Troy Sobotka): bright saturated
// light then burns out towards white like on film, without the hue shifts of a curve per channel. The mix is weaker than in AgX,
// so that LEDs and painted gates keep their colour.
const MIX = [0.90, 0.066, 0.034, 0.092, 0.838, 0.07, 0.074, 0.053, 0.873];
const UNMIX = new THREE.Matrix3().set(...(MIX as [number, number, number, number, number, number, number, number, number])).invert().transpose().elements;

/** Camera curve after Timothy Lottes: slope around middle grey, soft shoulder. Middle grey -> 0.215, white paper -> 0.77, clips at 5. */
const CONTRAST = 1.3, SHOULDER = 1.03, PEAK = 5, MID_IN = 0.18, MID_OUT = 0.215;
const pm = PEAK ** (CONTRAST * SHOULDER), mm = MID_IN ** (CONTRAST * SHOULDER);
const CB = (PEAK ** CONTRAST * MID_OUT - MID_IN ** CONTRAST) / ((pm - mm) * MID_OUT);
const CC = (pm * MID_IN ** CONTRAST - PEAK ** CONTRAST * mm * MID_OUT) / ((pm - mm) * MID_OUT);
function curve(x: number, contrast: number): number {
  // The contrast of a map turns around middle grey.
  const v = Math.min(PEAK, contrast === 1 ? x : MID_IN * (x / MID_IN) ** contrast);
  return v ** CONTRAST / (v ** (CONTRAST * SHOULDER) * CB + CC);
}
const lum = (c: number[]): number => 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
/** Pulls colours outside of the display gamut towards grey instead of clipping single channels. */
function intoGamut(c: number[]): number[] {
  const l = Math.min(1, Math.max(0, lum(c))), lo = Math.min(...c), hi = Math.max(...c);
  let k = 1;
  if (lo < 0) k = Math.min(k, l / Math.max(l - lo, 1e-9));
  if (hi > 1) k = Math.min(k, (1 - l) / Math.max(hi - l, 1e-9));
  return k === 1 ? c : c.map((v) => l + (v - l) * k);
}

export function gradeLut(grade: EnvDef['grade'] = {}, into?: THREE.Data3DTexture): THREE.Data3DTexture {
  const contrast = grade.contrast ?? 1, saturation = 1.06 * (grade.saturation ?? 1);
  const temperature = grade.temperature ?? 0, tint = grade.tint ?? 0, lift = grade.lift ?? 0, gain = grade.gain ?? 1;
  // Von Kries style white balance on linear light, temperature and tint in -1..1.
  const wb = [1 + 0.16 * temperature + 0.04 * tint, 1 - 0.06 * tint + 0.01 * temperature, 1 - 0.22 * temperature + 0.04 * tint];
  const wl = 0.2126 * wb[0]! + 0.7152 * wb[1]! + 0.0722 * wb[2]!;
  const axis = Float64Array.from({ length: N }, (_, i) => Math.max(0, 2 ** ((i / (N - 1)) * 18.3 - 11.3) - 0.0004));
  const data = (into?.image.data as Uint16Array | undefined) ?? new Uint16Array(N * N * N * 4);
  let o = 0;
  for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) {
    let c = [axis[r]! * wb[0]! * gain / wl, axis[g]! * wb[1]! * gain / wl, axis[b]! * wb[2]! * gain / wl];
    // Part of the picture keeps the ratio of the channels, so a low sun stays golden and a blue LED blue when they are far too bright.
    const peak = Math.max(...c, 1e-9), kept = curve(peak, contrast) / peak, plain = c;
    c = mul(UNMIX, mul(MIX, c).map((v) => curve(v, contrast) ** (1 / 2.2)));
    c = intoGamut(c).map((v, i) => (0.65 * Math.max(0, v) ** 2.2 + 0.35 * plain[i]! * kept) ** (1 / 2.2));
    const l = lum(c);
    c = c.map((v) => l + (v - l) * saturation);
    c = intoGamut(c).map((v) => Math.max(0, v) ** 2.2);
    for (let k = 0; k < 3; k++) {
      let v = Math.min(1, c[k]! * 0.998 + 0.002);
      v = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
      v = lift * 0.2 * (1 - v) + v;
      data[o++] = THREE.DataUtils.toHalfFloat(Math.min(1, Math.max(0, v)));
    }
    data[o++] = 0x3c00;
  }
  const t = into ?? new THREE.Data3DTexture(data, N, N, N);
  t.format = THREE.RGBAFormat;
  t.type = THREE.HalfFloatType;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}
