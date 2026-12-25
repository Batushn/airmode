// Ready-made choices for terrain, light and planting, with their names. Data only.
import { L } from '../core/i18n';
import type { EnvDef, L10n, TerrainDef, TerrainLayer, TerrainOp } from '../core/types';
import { getPrefab } from '../world/prefabs/registry';
import type { ScatterRecipe } from './tools/scatter';

const N = (en: string, tr: string): L10n => L(en, tr);

/** Textures that make sense on the ground, in the order of the picker. */
export const GROUND: Record<string, L10n> = {
  leafy_grass: N('Leafy grass', 'Yapraklı çimen'), sparse_grass: N('Sparse grass', 'Seyrek çimen'), withered_grass: N('Dry grass', 'Kuru çimen'), aerial_grass_rock: N('Grass and rock', 'Çimen ve kaya'), grass_path_2: N('Grass path', 'Çimen patika'),
  forrest_ground_01: N('Forest floor', 'Orman zemini'), forest_leaves_02: N('Fallen leaves', 'Dökülmüş yapraklar'), brown_mud_leaves_01: N('Muddy leaves', 'Çamurlu yapraklar'), wood_chip_path: N('Wood chips', 'Talaş yol'),
  dirt_floor: N('Dirt', 'Toprak'), muddy_tracks: N('Muddy tracks', 'Çamurlu izler'), red_laterite_soil_stones: N('Red soil', 'Kızıl toprak'), dry_ground_rocks: N('Dry stony ground', 'Kuru taşlı zemin'), mud_cracked_dry_03: N('Cracked mud', 'Çatlak çamur'),
  gravel_ground_01: N('Gravel', 'Çakıl'), gravel_floor: N('Fine gravel', 'İnce çakıl'), dry_riverbed_rock: N('River bed', 'Dere yatağı'), sand_01: N('Sand', 'Kum'), aerial_beach_01: N('Beach', 'Kumsal'), coast_sand_rocks_02: N('Shore stones', 'Kıyı taşları'),
  rocky_terrain_02: N('Rocky ground', 'Kayalık zemin'), rock_face_03: N('Rock face', 'Kaya yüzü'), cliff_side: N('Cliff', 'Uçurum'), rock_wall_10: N('Layered rock', 'Katmanlı kaya'), red_sandstone_wall: N('Red sandstone', 'Kızıl kumtaşı'), quarry_wall: N('Quarry wall', 'Ocak duvarı'),
  snow_02: N('Snow', 'Kar'), snow_field_aerial: N('Snow field', 'Kar alanı'), snow_floor: N('Trodden snow', 'Basılmış kar'),
  asphalt_02: N('Asphalt', 'Asfalt'), worn_asphalt: N('Worn asphalt', 'Yıpranmış asfalt'), clean_asphalt: N('Fresh asphalt', 'Yeni asfalt'), asphalt_track: N('Race tarmac', 'Pist asfaltı'), rubberized_track: N('Running track', 'Koşu pisti'),
  concrete_pavers: N('Concrete pavers', 'Beton parke'), brick_pavement_02: N('Brick pavement', 'Tuğla kaldırım'), cobblestone_floor_04: N('Cobblestone', 'Arnavut kaldırımı'), hangar_concrete_floor: N('Hangar floor', 'Hangar zemini'), concrete_floor_worn_001: N('Worn concrete', 'Yıpranmış beton'),
};
export const groundName = (id: string): L10n => GROUND[id] ?? N(id.replace(/_\d+$/, '').replace(/_/g, ' '), id.replace(/_\d+$/, '').replace(/_/g, ' '));

export const SKIES: Record<string, L10n> = {
  clear_morning: N('Clear morning', 'Açık sabah'), noon_clouds: N('Noon with clouds', 'Bulutlu öğle'), summer_field: N('Summer', 'Yaz'), high_clouds: N('High clouds', 'Yüksek bulutlar'), autumn: N('Autumn', 'Sonbahar'), desert: N('Desert', 'Çöl'),
  golden_hour: N('Golden hour', 'Altın saat'), sunset: N('Sunset', 'Gün batımı'), red_sunset: N('Red sunset', 'Kızıl gün batımı'), industrial_sunset: N('Hazy sunset', 'Puslu gün batımı'), overcast: N('Overcast', 'Kapalı'), misty: N('Misty morning', 'Sisli sabah'), snow: N('Winter', 'Kış'),
  dawn: N('Dawn', 'Şafak'), dusk: N('Dusk', 'Alacakaranlık'), night: N('Night', 'Gece'), cloudy_night: N('Cloudy night', 'Bulutlu gece'), moonrise: N('Moonrise', 'Ay doğuşu'),
  indoor_day: N('Room by day', 'Gündüz oda'), indoor_warm: N('Warm room', 'Sıcak oda'), indoor_night: N('Room by night', 'Gece oda'), indoor_hall: N('Hall', 'Salon'), indoor_parking: N('Car park', 'Otopark'), studio: N('Studio', 'Stüdyo'),
};
export const skyName = (id: string): L10n => SKIES[id] ?? N(id.replace(/_/g, ' '), id.replace(/_/g, ' '));

/** Ways to shape the ground. `k` 0..1.5 is the height slider, sizes follow the map. */
export interface Shape { id: string; name: L10n; ops(size: number, k: number, seed: number): TerrainOp[] }
const clear = (size: number): TerrainOp => ({ op: 'mask_radial', x: 0, z: 0, inner: size * 0.05, outer: size * 0.16, target: 0 });
const r1 = (v: number): number => Math.round(v * 100) / 100;
export const SHAPES: Shape[] = [
  { id: 'flat', name: N('Flat', 'Düz'), ops: () => [{ op: 'flat', height: 0 }] },
  { id: 'rolling', name: N('Rolling', 'Dalgalı'), ops: (s, k, seed) => [{ op: 'flat', height: 0 }, { op: 'fbm', amp: r1(s * 0.012 * k), freq: 2.2 / s, octaves: 4, seed, warp: 0.2 }] },
  { id: 'hills', name: N('Hills', 'Tepeler'), ops: (s, k, seed) => [{ op: 'flat', height: 0 }, { op: 'fbm', amp: r1(s * 0.05 * k), freq: 2.4 / s, octaves: 6, seed, warp: 0.3 }, clear(s), { op: 'erode', iterations: 40, strength: 0.5, seed }] },
  { id: 'mountains', name: N('Mountains', 'Dağlar'), ops: (s, k, seed) => [{ op: 'flat', height: 0 }, { op: 'ridged', amp: r1(s * 0.26 * k), freq: 1.7 / s, octaves: 7, seed, sharpness: 1.4, warp: 0.3 }, { op: 'erode', iterations: 90, strength: 0.8, seed }, { op: 'thermal', iterations: 12, angle: 42 }, { op: 'mask_radial', x: 0, z: 0, inner: s * 0.04, outer: s * 0.2, target: 0 }] },
  { id: 'canyon', name: N('Canyon', 'Kanyon'), ops: (s, k, seed) => { const h = r1(s * 0.07 * k), a = s / 2; return [{ op: 'flat', height: r1(h * 0.85) }, { op: 'fbm', amp: r1(h * 0.2), freq: 2.6 / s, octaves: 6, seed, warp: 0.3 }, { op: 'canyon', path: [[-a, a * 0.4], [-a * 0.5, a * 0.2], [-a * 0.2, a * 0.3], [0, 0], [a * 0.3, -a * 0.25], [a * 0.6, -a * 0.2], [a, -a * 0.5]], width: r1(s * 0.16), depth: h, wall: 0.75, noise: 0.45 }, { op: 'erode', iterations: 50, strength: 0.6, seed }]; } },
  { id: 'terraces', name: N('Terraces', 'Teraslar'), ops: (s, k, seed) => [{ op: 'flat', height: 0 }, { op: 'mound', x: 0, z: 0, radius: r1(s * 0.42), height: r1(-s * 0.09 * k), shape: 'smooth', noise: 0.3 }, { op: 'fbm', amp: r1(s * 0.012 * k), freq: 3 / s, octaves: 4, seed }, { op: 'terrace', steps: 6, sharpness: 0.8, strength: 0.9 }] },
  { id: 'dunes', name: N('Dunes', 'Kumullar'), ops: (s, k, seed) => [{ op: 'flat', height: 0 }, { op: 'billow', amp: r1(s * 0.05 * k), freq: 4.5 / s, octaves: 3, seed, warp: 0.6 }, { op: 'thermal', iterations: 20, angle: 32 }] },
  { id: 'coast', name: N('Coast', 'Kıyı'), ops: (s, k, seed) => [{ op: 'flat', height: r1(2 + s * 0.01 * k) }, { op: 'fbm', amp: r1(s * 0.02 * k), freq: 2.5 / s, octaves: 5, seed, warp: 0.2 }, { op: 'coast', angle: 90, offset: r1(s * 0.15), width: r1(s * 0.09), depth: r1(s * 0.03), cliff: r1(s * 0.04 * k), noise: 0.5 }, { op: 'erode', iterations: 40, strength: 0.5, seed }] },
  { id: 'crater', name: N('Crater', 'Krater'), ops: (s, k, seed) => [{ op: 'flat', height: 0 }, { op: 'fbm', amp: r1(s * 0.012 * k), freq: 3 / s, octaves: 5, seed }, { op: 'mound', x: 0, z: 0, radius: r1(s * 0.3), height: r1(s * 0.09 * k), shape: 'crater', noise: 0.35 }, { op: 'erode', iterations: 40, strength: 0.5, seed }] },
];

const paint = (...t: [string, TerrainLayer['material']][]): TerrainLayer[] => t.map(([texture, material], i) => ({ texture, material, mask: `paint${i}` as TerrainLayer['mask'], noise: material === 'asphalt' || material === 'concrete' ? 0.05 : 0.35 }));
/** Sets of materials that belong together. Two or three paint channels are always included. */
export const PALETTES: { id: string; name: L10n; layers: TerrainLayer[]; grass?: TerrainDef['grass'] }[] = [
  { id: 'meadow', name: N('Meadow', 'Çayır'), grass: { density: 0.9, height: 0.13 }, layers: [{ texture: 'leafy_grass', material: 'grass', grass: 1 }, { texture: 'sparse_grass', mask: 'noise', noise: 0.6, material: 'grass', grass: 0.5 }, { texture: 'rock_face_03', slope: [34, 44, 90, 91], material: 'rock' }, ...paint(['dirt_floor', 'dirt'], ['gravel_ground_01', 'dirt'], ['asphalt_02', 'asphalt'])] },
  { id: 'forest', name: N('Forest', 'Orman'), grass: { density: 0.45, height: 0.16 }, layers: [{ texture: 'forrest_ground_01', material: 'grass', grass: 0.25 }, { texture: 'leafy_grass', mask: 'noise', noise: 0.7, material: 'grass', grass: 1 }, { texture: 'rock_face_03', slope: [34, 44, 90, 91], material: 'rock' }, ...paint(['wood_chip_path', 'dirt'], ['dirt_floor', 'dirt'])] },
  { id: 'desert', name: N('Desert', 'Çöl'), layers: [{ texture: 'dry_ground_rocks', tint: '#ffd9bd', material: 'dirt' }, { texture: 'cliff_side', slope: [31, 40, 90, 91], scale: 9, tint: '#ffc8a6', material: 'rock', noise: 0.4 }, { texture: 'red_laterite_soil_stones', mask: 'flow', material: 'dirt', noise: 0.4 }, ...paint(['sand_01', 'sand'], ['gravel_ground_01', 'dirt'])] },
  { id: 'alpine', name: N('Alpine', 'Dağ'), grass: { density: 0.5, height: 0.08, dry: 0.3 }, layers: [{ texture: 'aerial_grass_rock', material: 'grass', grass: 0.6 }, { texture: 'cliff_side', slope: [32, 42, 90, 91], material: 'rock', noise: 0.4 }, { texture: 'rocky_terrain_02', mask: 'sediment', material: 'rock' }, ...paint(['gravel_ground_01', 'dirt'], ['snow_02', 'snow'])] },
  { id: 'winter', name: N('Winter', 'Kış'), layers: [{ texture: 'snow_02', material: 'snow' }, { texture: 'cliff_side', slope: [36, 46, 90, 91], material: 'rock', noise: 0.5 }, { texture: 'snow_field_aerial', mask: 'noise', noise: 0.5, material: 'snow' }, ...paint(['snow_floor', 'snow'], ['asphalt_02', 'asphalt'])] },
  { id: 'beach', name: N('Beach', 'Kumsal'), layers: [{ texture: 'sand_01', material: 'sand' }, { texture: 'coast_sand_rocks_02', mask: 'noise', noise: 0.4, material: 'sand' }, { texture: 'rock_face_03', slope: [30, 42, 90, 91], material: 'rock' }, ...paint(['leafy_grass', 'grass'], ['aerial_beach_01', 'sand'])] },
  { id: 'paved', name: N('Paved', 'Beton'), layers: [{ texture: 'concrete_pavers', material: 'concrete' }, ...paint(['asphalt_02', 'asphalt'], ['leafy_grass', 'grass'], ['gravel_floor', 'dirt'])] },
];

/** A road step only levels the ground. This gives it a surface of its own, below everything that is painted. A full list gives up its last paint, as long as nothing is painted yet. */
export function withRoad(x: TerrainDef): TerrainDef {
  if (!x.ops.some((o) => o.op === 'path') || x.layers.some((l) => l.mask === 'path') || (x.layers.length >= 6 && x.paint)) return x;
  const layers = x.layers.slice(0, 5), at = layers.findIndex((l) => l.mask?.startsWith('paint'));
  layers.splice(at < 0 ? layers.length : at, 0, { texture: 'dirt_floor', mask: 'path', noise: 0.5, tint: '#bcdcfc', material: 'dirt' });
  return { ...x, layers };
}

export const HORIZONS: Record<NonNullable<TerrainDef['horizon']>, L10n> = {
  none: N('Nothing', 'Boş'), plains: N('Plains', 'Ova'), hills: N('Hills', 'Tepeler'), mountains: N('Mountains', 'Dağlar'), sea: N('Sea', 'Deniz'), city: N('City', 'Şehir'), forest: N('Forest', 'Orman'),
};
/** Floodlights light a night track like a sun of its own, with shadows. The eye closes for them, so exposure and the light of the sky belong to it. */
export const FLOODLIT = { exposure: -4, ambient_intensity: 3.2, floodlight: { elevation: 48, lux: 50, radius: 95, color: '#eef3ff' } } satisfies Partial<EnvDef>;
/** Whole moods for the environment panel: sky, air and picture in one click. */
export const MOODS: { id: string; name: L10n; /** For maps that are a room without land around it. */ room?: true; env: EnvDef }[] = [
  { id: 'summer', name: N('Summer day', 'Yaz günü'), env: { sky: 'noon_clouds', fog: { density: 0.0005, height_falloff: 0.015 }, wind: { x: 2, z: 1, turbulence: 0.25, gust: 1.5 }, ambience: ['meadow', 'wind'] } },
  { id: 'golden', name: N('Warm evening', 'Sıcak akşam'), env: { sky: 'golden_hour', fog: { density: 0.0012, height_falloff: 0.012 }, wind: { x: 1.5, z: 0, turbulence: 0.2, gust: 1 }, ambience: ['meadow'], grade: { temperature: 0.08, contrast: 1.03 } } },
  { id: 'mist', name: N('Morning mist', 'Sabah sisi'), env: { sky: 'misty', fog: { density: 0.0045, height_falloff: 0.05 }, wind: { x: 0.5, z: 0, turbulence: 0.1, gust: 0.4 }, ambience: ['forest'] } },
  { id: 'storm', name: N('Rain and wind', 'Yağmur ve rüzgâr'), env: { sky: 'overcast', fog: { density: 0.0022, height_falloff: 0.008 }, wetness: 0.85, weather: { type: 'rain', amount: 0.6 }, wind: { x: 6, z: 3, turbulence: 0.8, gust: 3 }, ambience: ['wind', 'rain'], grade: { saturation: 0.9 } } },
  { id: 'winter', name: N('Snowfall', 'Kar yağışı'), env: { sky: 'snow', fog: { density: 0.0025, height_falloff: 0.006 }, weather: { type: 'snow', amount: 0.5 }, wind: { x: 2, z: 1, turbulence: 0.3, gust: 1.5 }, ambience: ['wind'], temperature_c: -6 } },
  { id: 'night', name: N('Night race', 'Gece yarışı'), env: { sky: 'night', exposure: 0.4, bloom: 1.2, fog: { density: 0.002, height_falloff: 0.02 }, wind: { x: 0.5, z: 0, turbulence: 0.1, gust: 0.4 }, ambience: ['night', 'crowd'] } },
  { id: 'floodlit', name: N('Under floodlights', 'Projektör altında'), env: { sky: 'night', ...FLOODLIT, bloom: 1.1, fog: { density: 0.0022, height_falloff: 0.03 }, wind: { x: 0.5, z: 0, turbulence: 0.1, gust: 0.4 }, ambience: ['city', 'crowd'], grade: { contrast: 1.05, saturation: 1.08 } } },
  { id: 'room', name: N('Room by day', 'Gündüz oda'), room: true, env: { sky: 'indoor_day', wind: { x: 0, z: 0, turbulence: 0, gust: 0 }, ambience: ['indoor'] } },
  { id: 'lamps', name: N('Lamps in the evening', 'Akşam, lambalar açık'), room: true, env: { sky: 'indoor_warm', bloom: 1.1, wind: { x: 0, z: 0, turbulence: 0, gust: 0 }, ambience: ['indoor'], grade: { temperature: 0.05 } } },
  { id: 'dark', name: N('Dark room', 'Karanlık oda'), room: true, env: { sky: 'indoor_night', exposure: -0.4, bloom: 1.4, wind: { x: 0, z: 0, turbulence: 0, gust: 0 }, ambience: ['indoor'] } },
];

/** Mixes for the planting brush. Entries whose prefabs are missing are left out. */
interface Mix { id: string; name: L10n; icon: string; items: [prefab: string, weight: number][]; density: number; min: number; scale: [number, number]; cluster?: number; slope?: number; align?: number }
const MIXES: Mix[] = [
  { id: 'conifers', name: N('Conifers', 'Çamlar'), icon: 'tree_spruce', items: [['tree_spruce', 4], ['tree_pine', 4], ['sapling_spruce', 2]], density: 1.6, min: 4, scale: [0.75, 1.2], slope: 34 },
  { id: 'broadleaf', name: N('Broadleaf trees', 'Yapraklı ağaçlar'), icon: 'tree_oak', items: [['tree_oak', 3], ['tree_linden', 3], ['tree_birch', 2]], density: 1, min: 6, scale: [0.8, 1.15], slope: 30 },
  { id: 'poplars', name: N('Row of poplars', 'Kavak sırası'), icon: 'tree_poplar', items: [['tree_poplar', 1]], density: 1.4, min: 6, scale: [0.85, 1.1] },
  { id: 'dry', name: N('Dry trees', 'Kurak ağaçlar'), icon: 'tree_olive', items: [['tree_olive', 3], ['tree_acacia', 2], ['bush_dry', 3]], density: 0.9, min: 5, scale: [0.8, 1.2], slope: 30 },
  { id: 'dead', name: N('Dead wood', 'Ölü ağaçlar'), icon: 'tree_dead', items: [['tree_dead', 3], ['tree_snag', 2]], density: 0.7, min: 6, scale: [0.8, 1.2] },
  { id: 'bushes', name: N('Bushes', 'Çalılar'), icon: 'bush_a', items: [['bush_a', 3], ['bush_b', 2], ['bush_flower', 1]], density: 4, min: 1.6, scale: [0.7, 1.3], cluster: 0.5 },
  { id: 'scrub', name: N('Dry scrub', 'Kuru çalı'), icon: 'bush_dry', items: [['bush_dry', 1]], density: 5, min: 1.2, scale: [0.6, 1.2], cluster: 0.4 },
];
export function mixes(): { id: string; name: L10n; icon: string; recipe: ScatterRecipe }[] {
  return MIXES.flatMap((m) => {
    const items = m.items.filter(([p]) => getPrefab(p)).map(([prefab, weight]) => ({ prefab, weight }));
    return items.length ? [{ id: m.id, name: m.name, icon: getPrefab(m.icon) ? m.icon : items[0].prefab, recipe: { items, density: m.density, min_distance: m.min, scale: m.scale, cluster: m.cluster ?? 0.2, slope_max: m.slope ?? 35, ...(m.align ? { align: m.align } : {}) } }] : [];
  });
}
