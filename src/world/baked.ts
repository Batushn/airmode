// Bounce light that comes with a map (MapDef.probe.baked) instead of being baked while it loads: for large maps, where the baker would take many
// seconds. Made offline: tools/bake-light.mjs does it for every map (public/assets/maps/<id>.light), a map can also bring its own, see
// src/maps/red-canyon/bake/light.ts. The stamp says which state of the map it belongs to; after any change of what stands
// in it (the map designer moves an object, another sky) the light is baked live again.
import { deflateSync, inflateSync } from 'fflate';
import type { MapDef, Vec3 } from '../core/types';
import type { ProbeVolumeData } from '../sim/api';

const STEPS = 200, STOPS = 16;
/** L0 as a logarithm in 16 bits, the three others relative to it in 8 bits. The baker keeps |L1| <= 2 L0. */
export function packProbeBytes(min: Vec3, max: Vec3, dims: Vec3, values: ArrayLike<number>, stamp: string): Uint8Array {
  const n = dims[0] * dims[1] * dims[2], head = new TextEncoder().encode(JSON.stringify({ v: 1, stamp, min, max, dims })), out = new Uint8Array(4 + head.length + n * 15);
  new DataView(out.buffer).setUint32(0, head.length, true); out.set(head, 4);
  let o = 4 + head.length;
  for (let c = 0; c < 3; c++) {
    // neighbours resemble each other: differences along x, high and low bytes apart
    let last = 0;
    for (let i = 0; i < n; i++) {
      const v = Math.max(0, Math.min(STEPS * STOPS * 2, Math.round((Math.log2(Math.max(values[i * 12 + c * 4]!, 1e-6)) + STOPS) * STEPS))), d = (v - last) & 0xffff;
      out[o + i] = d >> 8; out[o + n + i] = d & 255; last = v;
    }
    o += 2 * n;
    for (let k = 1; k < 4; k++, o += n) for (let i = 0; i < n; i++) out[o + i] = Math.round(Math.max(-1, Math.min(1, values[i * 12 + c * 4 + k]! / (2 * Math.max(values[i * 12 + c * 4]!, 1e-6)))) * 127) & 255;
  }
  return deflateSync(out, { level: 9 });
}
export function toText(z: Uint8Array): string {
  let s = '';
  for (let i = 0; i < z.length; i += 8190) s += btoa(String.fromCharCode(...z.subarray(i, i + 8190)));
  return s;
}
export const packProbes = (min: Vec3, max: Vec3, dims: Vec3, values: ArrayLike<number>, stamp: string): string => toText(packProbeBytes(min, max, dims, values, stamp));

export function unpackProbes(from: string | Uint8Array, toHalf: (v: number) => number): { stamp: string; data: ProbeVolumeData } | null {
  try {
    let z: Uint8Array;
    if (typeof from === 'string') { const t = atob(from); z = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) z[i] = t.charCodeAt(i); } else z = from;
    const b = inflateSync(z), hl = new DataView(b.buffer, b.byteOffset).getUint32(0, true);
    const { v: version, stamp, min, max, dims } = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + hl))) as { v: number; stamp: string; min: Vec3; max: Vec3; dims: Vec3 };
    const n = dims[0] * dims[1] * dims[2]; let o = 4 + hl;
    if (version !== 1 || b.length < o + n * 15) return null;
    const out = [0, 1, 2].map(() => new Uint16Array(n * 4)) as [Uint16Array, Uint16Array, Uint16Array];
    for (const a of out) {
      let v = 0;
      for (let i = 0; i < n; i++) {
        v = (v + ((b[o + i]! << 8) | b[o + n + i]!)) & 0xffff;
        const l = 2 ** (v / STEPS - STOPS); a[i * 4] = toHalf(l);
        for (let k = 1; k < 4; k++) a[i * 4 + k] = toHalf((((b[o + (k + 1) * n + i]! << 24) >> 24) / 127) * 2 * l);
      }
      o += n * 5;
    }
    return { stamp, data: { min, max, dims, r: out[0], g: out[1], b: out[2] } };
  } catch { return null; }
}

/** Hash of everything in the map that the light depends on. Coordinates count to the centimetre, so that rounding in another browser does not matter. */
export function probeStamp(def: MapDef): string {
  const t = def.terrain, e = def.env;
  const s = JSON.stringify([
    def.objects.map((o) => [o.prefab, o.pos, o.rot, o.scale, o.params, o.snap]), def.scatter, t && [t.size, t.resolution, t.ops, t.sculpt?.length, t.layers.map((l) => l.material ?? l.texture)],
    e.sky, e.sky_rotation, e.sun_intensity, e.ambient_intensity, def.water?.y, def.probe?.min, def.probe?.max,
  ], (_, v: unknown) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v));
  let a = 0x811c9dc5, b = 0x9e3779b9;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x85ebca6b); b ^= b >>> 13; }
  return [a, b].map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
}
