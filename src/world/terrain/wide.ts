// The land around the playable square: a coarse map of 8 km and more that continues the terrain, plus what grows and stands on it.
import type { TerrainDef, TerrainLayer } from '../../core/types';
import { Field, splat } from './fields';
import { fbmNoise } from './noise';

export type Theme = 'lush' | 'dry' | 'snow' | 'arid';

const text = (l: TerrainLayer) => `${l.texture} ${l.material ?? ''}`;
const isRock = (l: TerrainLayer) => /rock|cliff|quarry|stone_wall/.test(text(l)) && !/sand_rocks|ground_rocks/.test(l.texture);
const isSnow = (l: TerrainLayer) => /snow|ice/.test(text(l));

export function themeOf(def: TerrainDef): Theme {
  const base = def.layers[0] ? text(def.layers[0]) : '';
  if (/snow|ice/.test(base)) return 'snow';
  if (/withered|dry_ground|mud_cracked/.test(base)) return 'dry';
  if (/grass|forr?est|leaves|moss|wood_chip/.test(base)) return 'lush';
  return 'arid';
}

/** The layers of the map plus what distant mountains need and the map itself does not have. */
export function wideLayers(def: TerrainDef, relief: number): TerrainLayer[] {
  const out = def.layers.slice(0, 6);
  if (relief < 200) return out;
  const theme = themeOf(def);
  if (out.length < 6 && !out.some(isRock)) out.push({ texture: theme === 'arid' ? 'red_sandstone_wall' : 'rock_face_03', slope: [30, 43, 90, 91], noise: 0.6, ...(theme === 'arid' ? {} : { tint: '#c4c4c0' }) });
  if (relief > 900 && theme !== 'arid' && out.length < 6 && !out.some(isSnow)) out.push({ texture: 'snow_02', height: [relief * 0.34, relief * 0.52, 1e5, 1e5], slope: [0, 0, 44, 58], noise: 0.6 });
  return out;
}

export class Wide {
  readonly field: Field;
  /** Distance over which the difference at the border fades out. */
  readonly blend: number;
  /** Three RGBA8 slices: layer weights like the terrain itself, then forest, farmland, settlement, free. */
  readonly splat: Uint8Array;
  readonly forest: boolean;
  readonly farmland: boolean;
  readonly canopy = 13;

  constructor(readonly def: TerrainDef, heights: Float32Array, masks: Float32Array, n: number, size: number, readonly layers: TerrainLayer[], readonly relief: number, inner: Field, readonly res: number) {
    this.field = new Field(n, size, heights, masks);
    this.blend = this.fit(inner);
    this.splat = new Uint8Array(res * res * 4 * 3);
    const theme = themeOf(def);
    // slopes of a 16 m grid are flatter than the real ones
    const S = this.field.slope;
    for (let i = 0; i < S.length; i++) S[i] *= 1.35;
    splat({ field: this.field, layers, res }, this.splat);
    for (let i = 0; i < S.length; i++) S[i] /= 1.35;
    const kind = def.horizon ?? 'none';
    const green = theme === 'lush' || theme === 'snow' || theme === 'dry';
    this.forest = kind === 'forest' || (green && kind !== 'none');
    this.farmland = (theme === 'lush' || theme === 'dry') && (kind === 'plains' || kind === 'city' || kind === 'hills' || kind === 'sea');
    if (this.forest) this.plant(kind, theme);
  }

  /** The worse the wide map fits at the border, the longer the transition. */
  private fit(inner: Field): number {
    const h = inner.size / 2;
    let sum = 0;
    for (let i = 0; i < 128; i++) {
      const t = (i / 127) * 2 - 1;
      for (const [x, z] of [[t * h, -h], [t * h, h], [-h, t * h], [h, t * h]]) sum += Math.abs(inner.height(x, z) - this.field.height(x, z));
    }
    return Math.min(inner.size * 0.8, Math.max(45, 30 + (sum / 512) * 12));
  }

  private plant(kind: string, theme: Theme): void {
    const { res, splat: s, field: f } = this;
    const slice = res * res * 4 * 2;
    const treeLine = this.relief > 900 ? this.relief * 0.3 : 1e9;
    const share = kind === 'forest' ? 0.78 : kind === 'hills' ? 0.42 : kind === 'mountains' ? 0.52 : kind === 'sea' ? 0.3 : 0.2;
    const low = f.heights.reduce((a, b) => Math.min(a, b), 1e9);
    for (let tz = 0; tz < res; tz++) for (let tx = 0; tx < res; tx++) {
      const x = ((tx + 0.5) / res - 0.5) * f.size, z = ((tz + 0.5) / res - 0.5) * f.size;
      const h = f.height(x, z), gx = f.sample(f.slope, 2, 0, x, z), gz = f.sample(f.slope, 2, 1, x, z), slope = Math.hypot(gx, gz) * 1.2;
      const o = slice + (tz * res + tx) * 4;
      const n = fbmNoise(x + 900, z - 300, 620);
      const damp = f.sample(f.masks, 4, 1, x, z);
      // woods prefer slopes and hollows, people keep the flat ground
      let w = (n - 0.5) * 3.4 + (share - 0.5) * 2.2 + Math.min(0.5, slope * 0.9) + damp * 0.35;
      w -= Math.max(0, slope - 0.75) * 3.5;
      w -= Math.max(0, (h - treeLine) / 70 + (n - 0.5) * 2);
      if (theme === 'dry') w -= 0.5;
      const forest = Math.min(1, Math.max(0, w + 0.5));
      s[o] = forest * 255;
      if (this.farmland) {
        const flat = 1 - Math.min(1, Math.max(0, (slope - 0.1) / 0.14));
        s[o + 1] = 255 * Math.min(1, Math.max(0, flat * (1 - forest) * (0.75 + (fbmNoise(x - 5000, z, 1500) - 0.5) * 2.2) * Math.min(1, (h - low) / 3)));
      }
    }
  }

  /** Height of the wide map alone, the same function as terWideH in the shader without the canopy. */
  height(x: number, z: number): number {
    const { n, size, heights: h } = this.field, m = n - 1;
    const at = (v: number) => { const u = v / size + 0.5, q = ((u % 2) + 2) % 2; return Math.min(m - 0.001, Math.max(0, (1 - Math.abs(q - 1)) * m)); };
    const ease = (t: number) => t * t * (3 - 2 * t) * 0.35 + t * 0.65;
    const fx = at(x), fz = at(z), ix = Math.floor(fx), iz = Math.floor(fz), u = ease(fx - ix), v = ease(fz - iz), i = iz * n + ix;
    const a = h[i] + (h[i + 1] - h[i]) * u, b = h[i + n] + (h[i + n + 1] - h[i + n]) * u;
    return a + (b - a) * v;
  }
  /** Distance to the nearest border of the fields the ground shader draws at this place, or -1 where there is no farmland. */
  fieldBorder(x: number, z: number): number {
    if (!this.farmland) return -1;
    const wx = x + 16 * Math.sin(z / 310), wz = z + 16 * Math.sin(x / 270), bx = Math.floor(wx / 900), bz = Math.floor(wz / 900);
    const h = bx * 0.7548 + bz * 0.5698 + 0.31, a = 0.35 + 0.9 * (h - Math.floor(h)), c = Math.cos(a), s = Math.sin(a);
    // the columns of the matrix in the shader are (cos, -sin) and (sin, cos)
    const v = (-s * wx + c * wz) / 220, row = Math.floor(v), u = (c * wx + s * wz) / 90 + 0.4 * row;
    const cu = Math.floor(u) + 0.5 - 0.4 * row, cv = row + 0.5, mx = c * cu * 90 - s * cv * 220, mz = s * cu * 90 + c * cv * 220;
    if (this.at(mx, mz, 1) < 0.4) return -1;
    return Math.min((0.5 - Math.abs(u - Math.floor(u) - 0.5)) * 90, (0.5 - Math.abs(v - row - 0.5)) * 220);
  }
  /** Share of forest 0..1. */
  forestAt(x: number, z: number): number { return this.at(x, z, 0); }
  private at(x: number, z: number, use: 0 | 1): number {
    const u = Math.floor((x / this.field.size + 0.5) * this.res), v = Math.floor((z / this.field.size + 0.5) * this.res);
    return u < 0 || v < 0 || u >= this.res || v >= this.res ? 0 : this.splat[this.res * this.res * 8 + (v * this.res + u) * 4 + use] / 255;
  }
}
