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
// Row major. AgX after Troy Sobotka, with the Rec.2020 working space used by Blender and Filament.
const TO_2020 = [0.6274, 0.3293, 0.0433, 0.0691, 0.9195, 0.0113, 0.0164, 0.088, 0.8956];
const FROM_2020 = [1.6605, -0.5876, -0.0728, -0.1246, 1.1329, -0.0083, -0.0182, -0.1006, 1.1187];
const INSET = [0.856627153315983, 0.0951212405381588, 0.0482516061458583, 0.137318972929847, 0.761241990602591, 0.101439036467562, 0.11189821299995, 0.0767994186031903, 0.811302368396859];
const OUTSET = [1.1271005818144368, -0.11060664309660323, -0.016493938717834573, -0.1413297634984383, 1.157823702216272, -0.016493938717834257, -0.14132976349843826, -0.11060664309660294, 1.2519364065950405];

/** Filmic curve on the log encoded value: slope and shoulder of a camera profile, black slightly lifted like a real sensor. */
function curve(x: number): number {
  const x2 = x * x, x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
}

export function gradeLut(grade: EnvDef['grade'] = {}, into?: THREE.Data3DTexture): THREE.Data3DTexture {
  const contrast = 1.16 * (grade.contrast ?? 1), saturation = 1.22 * (grade.saturation ?? 1);
  const temperature = grade.temperature ?? 0, tint = grade.tint ?? 0, lift = grade.lift ?? 0, gain = grade.gain ?? 1;
  // Von Kries style white balance on linear light, temperature and tint in -1..1.
  const wb = [1 + 0.16 * temperature + 0.04 * tint, 1 - 0.06 * tint + 0.01 * temperature, 1 - 0.22 * temperature + 0.04 * tint];
  const wl = 0.2126 * wb[0]! + 0.7152 * wb[1]! + 0.0722 * wb[2]!;
  const axis = Float64Array.from({ length: N }, (_, i) => Math.max(0, 2 ** ((i / (N - 1)) * 18.3 - 11.3) - 0.0004));
  const data = (into?.image.data as Uint16Array | undefined) ?? new Uint16Array(N * N * N * 4);
  let o = 0;
  for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) {
    let c = [axis[r]! * wb[0]! * gain / wl, axis[g]! * wb[1]! * gain / wl, axis[b]! * wb[2]! * gain / wl];
    c = mul(INSET, mul(TO_2020, c)).map((v) => curve(Math.min(1, Math.max(0, (Math.log2(Math.max(v, 1e-10)) + 12.47393) / 16.5))));
    // Look: more contrast around middle grey and more colour than the neutral base, as cameras do it.
    const l = 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
    c = c.map((v) => {
      const s = Math.max(0, l + (v - l) * saturation);
      const p = 0.46;
      return s < p ? p * (s / p) ** contrast : 1 - (1 - p) * (Math.max(0, 1 - s) / (1 - p)) ** contrast;
    });
    c = mul(OUTSET, c).map((v) => Math.max(0, v) ** 2.2);
    c = mul(FROM_2020, c);
    for (let k = 0; k < 3; k++) {
      let v = Math.min(1, Math.max(0, c[k]!));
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
