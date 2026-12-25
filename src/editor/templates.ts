// Starting points for a new map. Each one is a place to build in: ground, light and a few large pieces, but no gates yet.
import { L } from '../core/i18n';
import type { L10n, MapDef, ObjectDef, PrefabParams, ScatterDef, TerrainDef, TerrainLayer, Vec3 } from '../core/types';
import { getPrefab } from '../world/prefabs/registry';
import { newMapId } from './ops';

export type TemplateId = 'field' | 'hall' | 'canyon' | 'forest' | 'city' | 'stadium' | 'whoop';
export interface Template { id: TemplateId; name: L10n; text: L10n; category: MapDef['category']; make(author: string): MapDef }

/** Pieces come from many modules. A template uses the first one of its choices that is there and leaves out what is missing. */
export class Kit {
  readonly objects: ObjectDef[] = [];
  put(prefab: string | string[], pos: Vec3, yaw = 0, params?: PrefabParams, extra?: Partial<ObjectDef>): boolean {
    const id = [prefab].flat().find((p) => getPrefab(p));
    if (!id) return false;
    this.objects.push({ id: `o${this.objects.length + 1}`, prefab: id, pos, ...(yaw ? { rot: [0, yaw, 0] as Vec3 } : {}), ...(params ? { params } : {}), ...extra });
    return true;
  }
}
const mix = (...items: [prefab: string, weight: number][]): ScatterDef['items'] => items.filter(([p]) => getPrefab(p)).map(([prefab, weight]) => ({ prefab, weight }));
const scatters = (...list: ScatterDef[]): ScatterDef[] => list.filter((s) => s.items.length > 0);

/** Three paint channels are ready in every outdoor template, so the paint brush works at once. */
const PAINT: TerrainLayer[] = [
  { texture: 'dirt_floor', mask: 'paint0', material: 'dirt', noise: 0.4 },
  { texture: 'gravel_ground_01', mask: 'paint1', material: 'dirt', noise: 0.3 },
  { texture: 'asphalt_02', mask: 'paint2', material: 'asphalt', noise: 0.05 },
];

interface Parts extends Partial<Omit<MapDef, 'terrain'>> { name: L10n; category: MapDef['category']; terrain?: TerrainDef }
function base(author: string, p: Parts): MapDef {
  return {
    version: 1, id: newMapId(), author, blurb: L('', ''), scale: 'normal', difficulty: 2, tags: [],
    env: { sky: 'noon_clouds' }, objects: [], scatter: [], spawns: [{ pos: [0, 0.1, 0], yaw: 0, ...(p.terrain ? { snap: true } : {}) }], courses: [],
    bounds: { radius: (p.terrain?.size ?? 60) / 2, ceiling: 120 }, ...p,
  };
}

export const TEMPLATES: Template[] = [
  {
    id: 'field', name: L('Empty field', 'Boş çayır'), text: L('Flat grass and a wide sky. The quickest way to a race track.', 'Düz çimen, geniş gökyüzü. Yarış pistine giden en kısa yol.'), category: 'race',
    make: (author) => base(author, {
      name: L('My track', 'Pistim'), category: 'race', difficulty: 2, tags: ['field'],
      env: { sky: 'noon_clouds', fog: { density: 0.0006, height_falloff: 0.015 }, wind: { x: 2, z: 1, turbulence: 0.25, gust: 1.5 }, ambience: ['meadow', 'wind'] },
      terrain: {
        size: 300, resolution: 257, horizon: 'forest', grass: { density: 0.9, height: 0.12 },
        ops: [{ op: 'flat', height: 0 }, { op: 'fbm', amp: 1.1, freq: 0.006, octaves: 4, seed: 11 }, { op: 'mask_radial', x: 0, z: 0, inner: 80, outer: 140, target: 0 }],
        layers: [{ texture: 'leafy_grass', material: 'grass', grass: 1 }, { texture: 'sparse_grass', mask: 'noise', noise: 0.6, material: 'grass', grass: 0.5 }, ...PAINT],
      },
      scatter: scatters(
        { items: mix(['tree_oak', 2], ['tree_linden', 2], ['tree_birch', 1], ['bush_a', 1]), count: 70, seed: 4, area: { shape: 'path', points: [[-135, -135], [135, -135], [135, 135], [-135, 135], [-135, -135]], width: 22 }, min_distance: 6, cluster: 0.5, scale: [0.8, 1.15] },
      ),
      bounds: { radius: 145, ceiling: 100 },
    }),
  },
  {
    id: 'hall', name: L('Indoor hall', 'Kapalı salon'), text: L('An arched hangar with lights. No wind, tight lines.', 'Işıklı, kemerli bir hangar. Rüzgâr yok, dar çizgiler var.'), category: 'indoor',
    make: (author) => {
      const k = new Kit();
      k.put('hangar', [0, 0, 0], 0, { width: 44, length: 84, open: 0.4, broken: 0.05, lights: true });
      return base(author, {
        name: L('Hall race', 'Salon yarışı'), category: 'indoor', difficulty: 3, tags: ['hall'], objects: k.objects,
        env: { sky: 'overcast', fog: { density: 0.0008 }, wind: { x: 0, z: 0, turbulence: 0, gust: 0 }, ambience: ['indoor'] },
        terrain: { size: 200, resolution: 129, horizon: 'plains', ops: [{ op: 'flat', height: 0 }], layers: [{ texture: 'hangar_concrete_floor', material: 'concrete' }, { texture: 'leafy_grass', mask: 'paint0', material: 'grass', grass: 0.8 }, { texture: 'asphalt_02', mask: 'paint1', material: 'asphalt' }] },
        spawns: [{ pos: [0, 0.1, 30], yaw: 0, snap: true }], bounds: { radius: 90, ceiling: 40 },
      });
    },
  },
  {
    id: 'canyon', name: L('Canyon', 'Kanyon'), text: L('Red rock with a winding floor. Fly low, dive from the rim.', 'Kıvrılan tabanıyla kızıl kayalar. Alçaktan uç, kenardan dal.'), category: 'freestyle',
    make: (author) => base(author, {
      name: L('My canyon', 'Kanyonum'), category: 'freestyle', difficulty: 3, tags: ['canyon', 'dry'],
      env: { sky: 'clear_morning', fog: { density: 0.0004, height_falloff: 0.004 }, wind: { x: 3, z: -1, turbulence: 0.4, gust: 2 }, ambience: ['wind'], grade: { temperature: 0.08 } },
      terrain: {
        size: 600, resolution: 513, horizon: 'mountains',
        ops: [
          { op: 'flat', height: 36 }, { op: 'fbm', amp: 9, freq: 0.004, octaves: 6, seed: 7, warp: 0.3 },
          { op: 'canyon', path: [[-300, 120], [-180, 60], [-90, 90], [0, 0], [70, -80], [180, -60], [300, -140]], width: 95, depth: 44, wall: 0.75, floor_width: 34, noise: 0.45 },
          { op: 'erode', iterations: 50, strength: 0.6, seed: 3 },
        ],
        layers: [{ texture: 'dry_ground_rocks', tint: '#ffd9bd', material: 'dirt' }, { texture: 'red_laterite_soil_stones', mask: 'noise', noise: 0.6, material: 'dirt' }, { texture: 'cliff_side', slope: [31, 40, 90, 91], scale: 9, tint: '#ffc8a6', material: 'rock', noise: 0.5 }, ...PAINT.slice(0, 2)],
      },
      scatter: scatters({ items: mix(['bush_dry', 5], ['tree_dead', 1], ['tree_acacia', 1]), count: 260, seed: 9, slope_max: 22, min_distance: 3, cluster: 0.4, scale: [0.7, 1.2] }),
      spawns: [{ pos: [0, 0.1, 0], yaw: -43, snap: true }], bounds: { radius: 290, ceiling: 180 },
    }),
  },
  {
    id: 'forest', name: L('Forest', 'Orman'), text: L('Conifers on soft hills with a clearing in the middle.', 'Yumuşak tepelerde çamlar, ortada bir açıklık.'), category: 'race',
    make: (author) => base(author, {
      name: L('Forest run', 'Orman koşusu'), category: 'race', difficulty: 4, tags: ['forest'],
      env: { sky: 'misty', fog: { density: 0.003, height_falloff: 0.03 }, wind: { x: 1, z: 0, turbulence: 0.15, gust: 0.8 }, ambience: ['forest'] },
      terrain: {
        size: 320, resolution: 257, horizon: 'forest', grass: { density: 0.45, height: 0.16 },
        ops: [{ op: 'flat', height: 0 }, { op: 'fbm', amp: 6, freq: 0.007, octaves: 5, seed: 21, warp: 0.2 }, { op: 'mask_radial', x: 0, z: 0, inner: 12, outer: 34, target: 0 }],
        layers: [{ texture: 'forrest_ground_01', material: 'grass', grass: 0.25 }, { texture: 'leafy_grass', mask: 'noise', noise: 0.7, material: 'grass', grass: 1 }, { texture: 'rock_face_03', slope: [34, 44, 90, 91], material: 'rock' }, ...PAINT.slice(0, 2)],
      },
      scatter: scatters(
        { items: mix(['tree_spruce', 4], ['tree_pine', 4], ['tree_birch', 1]), count: 900, seed: 5, exclude: [{ x: 0, z: 0, r: 24 }], min_distance: 5, cluster: 0.25, scale: [0.75, 1.2], slope_max: 32 },
        { items: mix(['sapling_spruce', 2], ['bush_b', 3], ['bush_a', 2]), count: 260, seed: 6, exclude: [{ x: 0, z: 0, r: 18 }], min_distance: 2, cluster: 0.6, scale: [0.7, 1.2], slope_max: 34 },
      ),
      bounds: { radius: 155, ceiling: 90 },
    }),
  },
  {
    id: 'city', name: L('City block', 'Şehir bloğu'), text: L('Two streets and four corners full of buildings to dive.', 'İki cadde, dört köşe ve dalınacak bir sürü bina.'), category: 'freestyle',
    make: (author) => {
      const k = new Kit();
      // The crossing is open, the four blocks keep 13 m to the middle of the street
      const row: [string | string[], number, number, number, PrefabParams][] = [
        ['apartment_block', -32, -28, 0, { floors: 6, seed: 1 }], ['apartment_block', -32, -58, 0, { floors: 7, seed: 2 }], ['office_block', 36, -32, 0, { floors: 9, seed: 3 }], ['glass_tower', 38, -78, 0, { floors: 26, seed: 4 }],
        ['office_block', -36, 32, 180, { floors: 7, seed: 5 }], ['apartment_block', -34, 66, 180, { floors: 5, seed: 6 }], [['highrise_site', 'concrete_frame'], 36, 34, 180, { floors: 8, seed: 7 }], ['apartment_block', 34, 74, 180, { floors: 6, seed: 8 }],
      ];
      for (const [p, x, z, yaw, params] of row) k.put(p, [x, 0, z], yaw, params, { snap: true });
      // Streets: a crossing of four lanes, its arms end 16.85 m from the middle, then two pieces of 54 m to every side
      const street = { group: 'street', snap: true };
      k.put('road_junction', [0, 0, 0], 0, { lanes: 4 }, street);
      for (const [yaw, x, z] of [[0, 0, -1], [180, 0, 1], [90, -1, 0], [270, 1, 0]] as const) for (const at of [16.85, 70.85]) k.put('road', [x * at, 0, z * at], yaw, { lanes: 4, length: 54, ...(at > 17 ? { crossing: 'start' } : {}) }, street);
      for (const [x, z, yaw] of [[-8.2, -30, 270], [8.2, -52, 90], [-8.2, 34, 270], [8.2, 58, 90], [32, -8.2, 0], [-32, 8.2, 180], [58, 8.2, 180], [-58, -8.2, 0]] as const) k.put('street_lamp', [x, 0.12, z], yaw, undefined, { snap: true });
      for (const [x, z, yaw] of [[-5, -36, 180], [5, 26, 0], [-5, 44, 180], [24, -5, 90], [-28, 5, 270], [5, -64, 0]] as const) k.put(['car', 'van'], [x, 0.02, z], yaw, { seed: Math.abs(x + z) }, { snap: true });
      return base(author, {
        name: L('My city', 'Şehrim'), category: 'freestyle', difficulty: 3, tags: ['city'], objects: k.objects,
        env: { sky: 'golden_hour', sky_rotation: 326, fog: { density: 0.0009, height_falloff: 0.01 }, wind: { x: 2, z: 0, turbulence: 0.5, gust: 2 }, ambience: ['city'] },
        terrain: {
          size: 260, resolution: 257, horizon: 'city', ops: [{ op: 'flat', height: 0 }],
          layers: [{ texture: 'concrete_pavers', material: 'concrete' }, { texture: 'leafy_grass', mask: 'paint0', material: 'grass', grass: 0.9 }, { texture: 'asphalt_02', mask: 'paint1', material: 'asphalt' }, { texture: 'gravel_ground_01', mask: 'paint2', material: 'dirt' }],
        },
        spawns: [{ pos: [0, 0.15, 40], yaw: 0, snap: true }], bounds: { radius: 125, ceiling: 160 },
      });
    },
  },
  {
    id: 'stadium', name: L('Night stadium', 'Gece stadyumu'), text: L('Dark sky, floodlights and LED gates.', 'Karanlık gökyüzü, projektörler ve LED kapılar.'), category: 'race',
    make: (author) => {
      const k = new Kit();
      // Masts shine along their -Z side, stands look to their +Z side
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.put('floodlight_mast', [sx * 40, 0, sz * 32], Math.round((Math.atan2(sx * 40, sz * 32) * 180) / Math.PI), { height: 20, lamps: 14 }, { snap: true });
      for (const [x, z, yaw] of [[0, -50, 0], [0, 50, 180], [-62, 0, 90], [62, 0, 270]] as const) k.put('grandstand', [x, 0, z], yaw, { lit: 1, sections: z ? 4 : 3 }, { snap: true });
      k.put('scoreboard', [-34, 0, -39], 35, { width: 8, height: 4 }, { snap: true });
      return base(author, {
        name: L('Night race', 'Gece yarışı'), category: 'race', difficulty: 3, tags: ['night', 'led'], objects: k.objects,
        env: { sky: 'night', exposure: 0.9, fog: { density: 0.0022, height_falloff: 0.02 }, bloom: 1.2, wind: { x: 0.5, z: 0, turbulence: 0.1, gust: 0.4 }, ambience: ['night', 'crowd'] },
        terrain: {
          size: 200, resolution: 129, horizon: 'city', ops: [{ op: 'flat', height: 0 }], grass: { density: 0.5, height: 0.05 },
          layers: [{ texture: 'leafy_grass', material: 'grass', grass: 0.7 }, { texture: 'rubberized_track', mask: 'paint0', material: 'asphalt' }, ...PAINT.slice(1)],
        },
        spawns: [{ pos: [0, 0.1, 6], yaw: 0, snap: true }], bounds: { radius: 95, ceiling: 60 },
      });
    },
  },
  {
    id: 'whoop', name: L('Whoop house', 'Whoop evi'), text: L('A living room for tiny drones. Every gap counts.', 'Minik dronlar için bir oturma odası. Her aralık önemli.'), category: 'indoor',
    make: (author) => {
      const k = new Kit();
      // Two rooms with an arch between them. The kitchen is turned around: its open side meets the wall of the living room.
      k.put(['living_room', 'room'], [0, 0, 0], 0, { w: 6, d: 4.8, wall_s: 'arch', wall_s_at: -0.9, lit: 0.5 });
      k.put(['kitchen', 'room'], [0.6, 0, 4.42], 180, { w: 4.8, d: 3.8, wall_n: 'solid', wall_s: 'none', lit: 0.6 });
      return base(author, {
        name: L('Living room GP', 'Oturma odası GP'), category: 'indoor', scale: 'whoop', difficulty: 2, tags: ['whoop'], drone: 'whoop-65', objects: k.objects,
        env: { sky: 'indoor_day', wind: { x: 0, z: 0, turbulence: 0, gust: 0 }, ambience: ['indoor'] },
        spawns: [{ pos: [0.9, 0.05, 1.7], yaw: 0 }], bounds: { radius: 10, ceiling: 6 },
      });
    },
  },
];
export const templateById = (id: string): Template | undefined => TEMPLATES.find((t) => t.id === id);

/** A copy that belongs to the user, with a new id. */
export function duplicateMap(map: MapDef, author: string): MapDef {
  const c = structuredClone(map);
  return { ...c, id: newMapId(), author, name: L(`${map.name.en} copy`.slice(0, 80), `${map.name.tr} kopyası`.slice(0, 80)) };
}
