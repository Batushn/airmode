// The land around the playable square: a coarse map of 8 km and more that continues the terrain, plus what grows and stands on it.
import type { TerrainDef, TerrainLayer } from '../../core/types';
import { Field, splat } from './fields';
import { fbmNoise } from './noise';

export type Theme = 'lush' | 'dry' | 'snow' | 'arid';

const text = (l: TerrainLayer) => `${l.texture} ${l.material ?? ''}`;
const isRock = (l: TerrainLayer) => /rock|cliff|quarry|stone_wall/.test(text(l)) && !/sand_rocks|ground_rocks/.test(l.texture);
const isSnow = (l: TerrainLayer) => /snow|ice/.test(text(l));

const GREEN = /(?<!withered_)grass|forr?est|leaves|moss|wood_chip/;
const BUILT = /concrete|asphalt|tiles|brick|pav(ing|ement)|cobble|hangar|metal|planks|rubber/;

/** A layer without any rule would only lie in patches. */
const EVERYWHERE: [number, number, number, number] = [-2e5, -1e5, 1e5, 2e5];

export function themeOf(def: TerrainDef): Theme {
  if (def.country) return def.country;
  const base = def.layers[0];
  if (base && isSnow(base)) return 'snow';
  // what somebody painted into the square says nothing about the country around it
  const own = def.layers.filter((l) => !/^(paint|path)/.test(l.mask ?? ''));
  if (own.some((l) => GREEN.test(text(l)))) return 'lush';
  if (own.some((l) => /withered/.test(l.texture))) return 'dry';
  return base && !BUILT.test(text(base)) && /dry_ground|mud_cracked|laterite|sandstone|sand|desert/.test(text(base)) ? 'arid' : 'lush';
}

/** The layers of the map plus what the country around needs and the map itself does not have: rock and snow for mountains, grass around paved places. */
export function wideLayers(def: TerrainDef, relief: number): TerrainLayer[] {
  const out = def.layers.slice(0, 6);
  if (out[0] && BUILT.test(text(out[0]))) {
    const k = out.findIndex((l) => GREEN.test(text(l)));
    if (k >= 0) out[k] = { ...out[k]!, mask: undefined, slope: undefined, height: EVERYWHERE };
    else if (out.length < 6) out.push({ texture: 'leafy_grass', height: EVERYWHERE });
  }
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
  /** Half the edge of the playable square. */
  private readonly half: number;
  /** Three RGBA8 slices: layer weights like the terrain itself, then forest, farmland, town, free. */
  readonly splat: Uint8Array;
  readonly forest: boolean;
  readonly farmland: boolean;
  /** Houses stand somewhere: a town around the square or villages between the fields. */
  readonly town: boolean;
  /** Middle of the town with its towers. */
  readonly core: { x: number; z: number } | null;
  readonly canopy = 13;

  constructor(readonly def: TerrainDef, heights: Float32Array, masks: Float32Array, n: number, size: number, readonly layers: TerrainLayer[], readonly relief: number, inner: Field, readonly res: number) {
    this.field = new Field(n, size, heights, masks);
    this.blend = this.fit(inner);
    this.half = inner.size / 2;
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
    this.town = kind === 'city' || (this.farmland && theme === 'lush');
    const turn = (def.ops.length * 2.4 + this.half * 0.013) % (Math.PI * 2), away = this.half + 1300;
    this.core = kind === 'city' ? { x: Math.cos(turn) * away, z: Math.sin(turn) * away } : null;
    if (this.forest || this.town) this.plant(kind, theme);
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
    const { def, res, splat: s, field: f } = this;
    const slice = res * res * 4 * 2;
    const treeLine = this.relief > 900 ? this.relief * 0.3 : 1e9;
    const share = kind === 'forest' ? 0.78 : kind === 'hills' ? 0.42 : kind === 'mountains' ? 0.52 : kind === 'sea' ? 0.3 : 0.2;
    const low = f.heights.reduce((a, b) => Math.min(a, b), 1e9), coast = def.ops.some((o) => o.op === 'coast'), shore = kind === 'sea' ? 2 : coast ? 0.5 : -1e9;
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
      if (def.wooded_above !== undefined) w += 1.8 * Math.min(1, Math.max(0, (h - def.wooded_above) / 70));
      // The edge of the woods runs in bays and spurs, it does not follow the border of the map
      const od = Math.hypot(Math.max(Math.abs(x) - this.half, 0), Math.max(Math.abs(z) - this.half, 0));
      const back = od > 140 ? 0 : 6 + Math.max(0, fbmNoise(x - 250, z + 610, 105) * 2.6 - 0.75) * 62;
      const forest = Math.min(1, Math.max(0, w + 0.5)) * (od > 140 ? 1 : Math.min(1, Math.max(0, (od - back) / 16)));
      const flat = 1 - Math.min(1, Math.max(0, (slope - 0.1) / 0.14));
      let town = 0;
      if (this.core) {
        const d = Math.hypot(x - this.core.x, z - this.core.z);
        town = ((fbmNoise(x + 70, z + 810, 1100) - 0.52) * 2 + 0.42 * Math.exp(-((od / 520) ** 2)) + 0.95 * Math.exp(-((d / 850) ** 2)) + 0.12) * Math.min(1, od / 14);
        if (def.dense_town) town = Math.max(town, (0.62 + (fbmNoise(x - 410, z + 230, 700) - 0.5) * 0.6) * Math.min(1, od / 14));
      } else if (this.town) town = Math.min(0.5, (fbmNoise(x + 2000, z - 900, 900) - 0.70) * 7) * Math.min(1, Math.max(0, (od - 380) / 60));
      town = Math.min(1, Math.max(0, town)) * Math.min(1, flat * 1.6 + (def.dense_town ? 0.65 : 0)) * Math.min(1, Math.max(0, h - shore));
      const open = 1 - Math.min(1, Math.max(0, (town - 0.18) / 0.1));
      s[o] = (this.forest && (!coast || h > shore) ? forest : 0) * open * 255;
      s[o + 2] = town * 255;
      if (this.farmland) {
        s[o + 1] = 255 * open * Math.min(1, Math.max(0, flat * (1 - forest) * (0.75 + (fbmNoise(x - 5000, z, 1500) - 0.5) * 2.2) * Math.min(1, (h - low) / 3)));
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
  /** Density of the town 0..1, smooth like the texture in the shader. */
  townAt(x: number, z: number): number {
    const { res } = this, u = (x / this.field.size + 0.5) * res - 0.5, v = (z / this.field.size + 0.5) * res - 0.5, i = Math.floor(u), j = Math.floor(v);
    if (i < 0 || j < 0 || i >= res - 1 || j >= res - 1) return 0;
    const at = (a: number, b: number) => this.splat[res * res * 8 + (b * res + a) * 4 + 2]! / 255, p = u - i, q = v - j;
    return (at(i, j) * (1 - p) + at(i + 1, j) * p) * (1 - q) + (at(i, j + 1) * (1 - p) + at(i + 1, j + 1) * p) * q;
  }
  private at(x: number, z: number, use: 0 | 1): number {
    const u = Math.floor((x / this.field.size + 0.5) * this.res), v = Math.floor((z / this.field.size + 0.5) * this.res);
    return u < 0 || v < 0 || u >= this.res || v >= this.res ? 0 : this.splat[this.res * this.res * 8 + (v * this.res + u) * 4 + use] / 255;
  }
}
