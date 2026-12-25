import * as THREE from 'three';
import type { PartKind } from '../../core/types';
import type { Layout } from '../layout';
import type { Atlas } from './atlas';
import { Geo, PAT, surf, type PlateShape, type Surf, type V2, type V3 } from './geo';
import { fill, outline, type Sdf } from './sdf';

/** Triangle budget class: 0 garage, 1 chase view, 2 far away and shadows. */
export type Detail = 0 | 1 | 2;

export interface Palette {
  carbon: Surf; armCarbon: Surf; edge: Surf; armEdge: Surf; accent: Surf; alu: Surf; steel: Surf; blackSteel: Surf; tpu: Surf; tpuAlt: Surf; plastic: Surf; rubber: Surf; gold: Surf; tin: Surf; heat: Surf; strap: Surf;
  red: Surf; black: Surf; yellow: Surf; foam: Surf; copper: Surf; ceramic: Surf; magnet: Surf; stator: Surf;
}
export interface Group { kind: PartKind; geo: Geo; /** Direction and distance in mm of the exploded view. */ explode: V3 }

export class Build {
  readonly groups = new Map<string, Group>();
  readonly lens: Geo = new Geo();
  readonly pal: Palette;
  private shapes = new Map<string, PlateShape>();
  /** `outlines` is shared by the levels of one model: the close-up and the chase view cut their plates from the same trace. */
  constructor(readonly l: Layout, readonly q: Detail, readonly atlas: Atlas, private readonly outlines = new Map<string, V2[][]>()) { this.pal = palette(l); }

  group(name: string, kind: PartKind, explode: V3): Geo {
    let g = this.groups.get(name);
    if (!g) { g = { kind, geo: new Geo(), explode }; this.groups.set(name, g); }
    return g.geo;
  }
  /** Segment counts by detail class. */
  n(hi: number, mid = Math.max(4, Math.round(hi * 0.45)), lo = Math.max(3, Math.round(hi * 0.25))): number { return this.q === 0 ? hi : this.q === 1 ? mid : lo; }
  shape(key: string, f: Sdf, b: [number, number, number, number]): PlateShape {
    let s = this.shapes.get(key);
    if (!s) {
      const span = Math.max(b[2] - b[0], b[3] - b[1]), id = this.q === 2 ? `${key}#` : key;
      let o = this.outlines.get(id);
      if (!o) { o = outline(f, b, Math.max(span / 320, this.q === 2 ? 0.8 : 0.34)); this.outlines.set(id, o); }
      s = fill(f, o, this.q === 0 ? 0.02 : this.q === 1 ? 0.2 : 0.45);
      this.shapes.set(key, s);
    }
    return s;
  }
}

function palette(l: Layout): Palette {
  const a = l.config.appearance;
  const fin = a.carbon_finish, pat = fin === 'forged' ? PAT.forged : PAT.twill;
  const coat = fin === 'gloss' ? 1 : fin === 'forged' ? 0.85 : 0.22, rough = fin === 'matte' ? 0.46 : 0.36;
  // Dyed resin keeps most of the black of the fibre.
  const c = new THREE.Color(a.arm_color), carbonBase = new THREE.Color(0x2a2b2e), k = (x: THREE.Color): [number, number, number] => [x.r * 1.5 + 0.012, x.g * 1.5 + 0.012, x.b * 1.5 + 0.013];
  return {
    carbon: surf(k(carbonBase), rough, 0, pat, coat), armCarbon: surf(k(c), rough, 0, pat, coat), edge: surf([0.02, 0.02, 0.021], 0.78, 0, PAT.layers), armEdge: surf([c.r * 0.5 + 0.012, c.g * 0.5 + 0.012, c.b * 0.5 + 0.012], 0.78, 0, PAT.layers),
    accent: surf(a.frame_color, 0.34, 1, PAT.turned), alu: surf([0.72, 0.73, 0.75], 0.32, 1, PAT.turned), steel: surf([0.55, 0.55, 0.56], 0.28, 1), blackSteel: surf([0.045, 0.045, 0.048], 0.38, 1),
    tpu: surf(a.tpu_color, 0.62, 0, PAT.print), tpuAlt: surf('#1c1d20', 0.66, 0, PAT.print), plastic: surf('#17181b', 0.5, 0, PAT.grain), rubber: surf('#141416', 0.82), gold: surf([1.0, 0.74, 0.32], 0.26, 1), tin: surf([0.78, 0.78, 0.76], 0.3, 1),
    heat: surf('#111114', 0.42, 0), strap: surf(a.strap_color, 0.86, 0, PAT.strap), red: surf('#b3131b', 0.46), black: surf('#131315', 0.46), yellow: surf('#f0b41c', 0.42, 0, PAT.grain), foam: surf('#1a1a1c', 0.95, 0, PAT.foam),
    copper: surf([0.85, 0.40, 0.18], 0.34, 0.92, PAT.copper), ceramic: surf('#b9a27c', 0.6), magnet: surf([0.55, 0.55, 0.57], 0.32, 1), stator: surf([0.05, 0.055, 0.07], 0.42, 0.25),
  };
}

/** Button head screw with a hex socket; the seat is y = 0, it points down. */
export function screw(b: Build, g: Geo, r = 2.8, h = 1.6, s: Surf = b.pal.blackSteel): void {
  g.s = s;
  if (b.q === 2) return;
  if (b.q === 1) { g.lathe([[r, 0], [r * 0.86, h * 0.8], [0, h]], 7); return; }
  g.lathe([[r, 0], [r, h * 0.28], [r * 0.93, h * 0.62], [r * 0.74, h * 0.92], [r * 0.60, h], [r * 0.46, h]], 14);
  g.s = { ...s, c: [18, 18, 18], rough: 0.6 };
  g.lathe([[r * 0.46, h], [r * 0.42, h * 0.35], [0, h * 0.3]], 6);
}
export const tapScrew = (b: Build, g: Geo, x: number, y: number, z: number, r = 2.8, down = false): void => g.put([x, y, z], [down ? 180 : 0, (x * 37 + z * 53) % 60, 0], () => screw(b, g, r, r * 0.57));
