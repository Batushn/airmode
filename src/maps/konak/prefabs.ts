// Pieces that only Konak Square has. Ids start with kk_.
import * as THREE from 'three';
import type { PrefabDef, PrefabParams, PrefabPart, Vec3 } from '../../core/types';
import { getPrefab, registerPrefabs } from '../../world/prefabs/registry';
import { Kit } from '../../world/prefabs/race/kit';
import { canvasTexture, clothMaterial, custom } from '../../world/prefabs/race/print';
import type { Build, P2 } from '../../world/prefabs/urban/lib/build';
import { num, str, flag as yes } from '../../world/prefabs/urban/lib/build';
import { def, pBool, pColor, pNum, pSeed, pSel } from '../../world/prefabs/urban/lib/def';
import { entrance, shade, shops, string, teaTable } from './bazaar';
import { mansion, mosque, wing } from './buildings';
import { far } from './far';
import { bikes, canopy, feed, kiosk } from './furniture';
import { slab, type SlabStyle } from './offices';
import { person, type Pose } from './people';
import { balloons, cart, ferry, flock, footbridge, jets, lamp, pierHall, pigeons, square, tram, tramLine } from './square';
import { clockTower, slimShadow } from './tower';

/** The Turkish flag after the law of 1983: hoist 1, fly 1.5. */
const flag: PrefabDef = {
  id: 'kk_flag', name: { en: 'Flag pole', tr: 'Bayrak direği' }, category: 'urban', tags: ['flag'], params: [pNum('height', ['Height', 'Yükseklik'], 12, 4, 30), pNum('size', ['Hoist', 'Bayrak eni'], 2, 0.6, 8, 0.1), pNum('turn', ['Direction', 'Yön'], 0, -180, 180)],
  build(ctx, p: PrefabParams) {
    const h = num(p, 'height', 12), G = num(p, 'size', 2), k = new Kit(ctx), pole = custom(ctx, 'kk pole', () => new THREE.MeshStandardMaterial({ color: '#d8dbdc', roughness: 0.35, metalness: 0.6 })), gold = custom(ctx, 'kk gold', () => new THREE.MeshStandardMaterial({ color: '#c79a3a', roughness: 0.3, metalness: 0.8 }));
    const m = clothMaterial(ctx, 'kk flag', canvasTexture('kk flag', 768, 512, 1.5, 1, (c) => { c.fillStyle = '#d3131d'; c.fillRect(0, 0, 1.5, 1); c.fillStyle = '#fff'; c.beginPath(); c.arc(0.5, 0.5, 0.25, 0, 7); c.fill(); c.fillStyle = '#d3131d'; c.beginPath(); c.arc(0.5625, 0.5, 0.2, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); const x = 0.6958 + 0.125; for (let i = 0; i < 10; i++) { const a = Math.PI + (i * Math.PI) / 5, r = i % 2 ? 0.125 * 0.382 : 0.125; c.lineTo(x + Math.cos(a) * r, 0.5 + Math.sin(a) * r); } c.fill(); }), [1.5 * G, G], { doubleSide: true, roughness: 0.7 });
    k.lods(() => { k.lathe(pole, [[0.09, 0], [0.09, 0.1], [0.06, 0.12], [0.032, h]] as P2[], 10); k.lathe2(gold, [0, h, 0], [[0.0, 0], [0.09, 0.05], [0.09, 0.13], [0, 0.18]] as P2[], 10); k.at([0, 0, 0], [0, num(p, 'turn', 0), 0], () => k.cloth(m, 22, 10, (u, v): Vec3 => [u * 1.5 * G * 0.95 + 0.05, h - 0.2 - (1 - v) * G - 0.16 * G * u * u, 0.13 * G * u * Math.sin(u * 7.5 + v * 0.9) ], { wind: (u) => [0.5 * u, 0.9 * u], phase: (h * 0.37) % 1 })); }, 60, 200);
    k.colliders.push({ shape: 'cylinder', pos: [0, h / 2, 0], r: 0.08, h, material: 'metal' }); return k.finish();
  },
};

/** A piece of the library that is drawn from its own plan up to `near` metres and as a few boxes from there on. */
const light = (id: string, of: string, near: number, coarse: (b: Build, p: PrefabParams) => void): PrefabDef => {
  const base = (): PrefabDef => getPrefab(of)!, far = def(id, ['', ''], 'urban', [], (b, p) => b.ghost(() => coarse(b, p)));
  return {
    get name() { return base().name; }, get category() { return base().category; }, get params() { return base().params; }, id, tags: ['city'], needs: (p) => { const a = base().needs?.(p) ?? {}, c = far.needs!(p); return { models: a.models, textures: [...new Set([...(a.textures ?? []), ...(c.textures ?? [])])] }; },
    build(ctx, p) { const r = base().build(ctx, p), c = far.build(ctx, p), n = r.nodes?.length ?? 0; return { ...r, parts: [...r.parts.filter((q) => (q.range?.[0] ?? 0) < near).map((q) => ({ ...q, range: [q.range?.[0] ?? 0, Math.min(q.range?.[1] ?? 1e9, near)] as [number, number] })), ...c.parts.map((q) => ({ ...q, range: [near, 1e9] as [number, number], ...(n ? { node: 0 } : {}) }))] }; },
  };
};
/** The closest shape throws the shadow of the next one: a shadow map does not show balusters, bevels and wheel nuts. */
const calm = (parts: PrefabPart[]): PrefabPart[] => {
  const second = Math.min(...parts.map((q) => (q.range?.[0] ? q.range[0] : 1e9)));
  if (second >= 1e9) return parts;
  return [...parts.map((q) => (q.range && !q.range[0] && q.range[1] <= second ? { ...q, castShadow: false } : q)), ...parts.filter((q) => q.range?.[0] === second && (q.castShadow ?? !q.material.transparent)).map((q) => ({ ...q, shadowOnly: true, range: [0, second] as [number, number] }))];
};
/** Blocks of flats throw their shadow as one box around their farthest shape: roof plant and balconies cost every cascade and show in none. */
const CASTER = new THREE.MeshBasicMaterial();
const boxed = (parts: PrefabPart[]): PrefabPart[] => {
  const all = new THREE.Box3(), one = new THREE.Box3();
  for (const q of parts) {
    if (q.shadowOnly || (q.range && q.range[1] < 1e8) || q.node !== undefined) continue;
    if (!q.geometry.boundingBox) q.geometry.computeBoundingBox();
    all.union(one.copy(q.geometry.boundingBox!).applyMatrix4(q.matrix ?? new THREE.Matrix4()));
  }
  if (all.isEmpty()) return parts;
  const size = all.getSize(new THREE.Vector3()), mid = all.getCenter(new THREE.Vector3());
  return [...parts.filter((q) => !q.shadowOnly).map((q) => ({ ...q, castShadow: false })), { geometry: new THREE.BoxGeometry(size.x, size.y, size.z).translate(mid.x, mid.y, mid.z), material: CASTER, shadowOnly: true, castShadow: true }];
};
/** A piece of the library whose simpler shapes come earlier, for places with dozens of them; `box` throws its shadow as a box. */
const closer = (id: string, of: string, k: number, box = false): PrefabDef => {
  const base = (): PrefabDef => getPrefab(of)!;
  return {
    get name() { return base().name; }, get category() { return base().category; }, get params() { return base().params; }, id, tags: ['city'], needs: (p) => base().needs?.(p) ?? {},
    build(ctx, p) { const r = base().build(ctx, p), parts = r.parts.map((q) => (q.range ? { ...q, range: [q.range[0] * k, q.range[1] < 1e8 ? q.range[1] * k : q.range[1]] as [number, number] } : q)); return { ...r, parts: box ? boxed(parts) : calm(parts) }; },
  };
};
const PAINT: Record<string, string> = { white: '#dfe1e0', silver: '#9ea3a8', graphite: '#3b4046', black: '#0d0e10', red: '#8f1016', blue: '#143a72', green: '#27483a', sand: '#a4917a' };
/** Length, width, height, belt line and the four corners of the cabin from the front, as shares of the length: bottom, roof, roof, bottom. */
const BODIES: Record<string, [number, number, number, number, number, number, number, number]> = { hatch: [4.06, 1.77, 1.46, 0.96, 0.24, 0.45, 0.88, 0.97], sedan: [4.68, 1.83, 1.44, 0.95, 0.27, 0.46, 0.72, 0.88], suv: [4.52, 1.87, 1.67, 1.08, 0.24, 0.42, 0.9, 0.97], van: [5.15, 1.95, 1.98, 1.1, 0.16, 0.32, 0.97, 0.995] };
/** A car as body and cabin, `k` times as wide and long. */
const block = (b: Build, [L, W, H, belt, z0, z1, z2, z3]: (typeof BODIES)[string], color: string, k: number): void => {
  const s = b.pal(color, 0.38, 0.2), glass = b.pal('#0d1113', 0.12), dark = b.pal('#0c0c0d', 0.9), at = (t: number): number => (t - 0.5) * L * k, w = (W / 2) * k, t = w * 0.72, y = belt * k - 0.03, h = H * k;
  b.box(s, [w * 2, y - 0.3, L * k * 0.99], [0, (y + 0.3) / 2, 0], { skip: 'y' }); b.box(dark, [w * 1.9, 0.36, L * k * 0.8], [0, 0.18, 0], { skip: 'yY' });
  b.quad(glass, [w * 0.95, y, at(z0)], [-w * 0.95, y, at(z0)], [-t, h, at(z1)], [t, h, at(z1)]); b.quad(glass, [-w * 0.95, y, at(z3)], [w * 0.95, y, at(z3)], [t, h, at(z2)], [-t, h, at(z2)]);
  b.quad(glass, [w * 0.95, y, at(z3)], [w * 0.95, y, at(z0)], [t, h, at(z1)], [t, h, at(z2)]); b.quad(glass, [-w * 0.95, y, at(z0)], [-w * 0.95, y, at(z3)], [-t, h, at(z2)], [-t, h, at(z1)]);
  b.quad(s, [-t, h, at(z2)], [t, h, at(z2)], [t, h, at(z1)], [-t, h, at(z1)]);
};
/** A car of the library that throws the shadow of a few boxes from 25 metres on and is drawn as such at the far end of the road. */
const distant = (base: PrefabDef): PrefabDef => {
  const looks = (p: PrefabParams): (typeof BODIES)[string] => BODIES[str(p, 'body', base.id === 'kk_van' ? 'van' : 'hatch')] ?? BODIES.hatch!, LAST = 75;
  const seen = def(base.id, ['', ''], 'vehicle', [], (b, p) => b.ghost(() => block(b, looks(p), PAINT[str(p, 'paint', 'silver')] ?? PAINT.silver!, 1))), thrown = def(base.id, ['', ''], 'vehicle', [], (b, p) => b.ghost(() => block(b, looks(p), PAINT.silver!, 0.94)));
  return Object.defineProperties({}, { ...Object.getOwnPropertyDescriptors(base), build: { enumerable: true, value: (ctx: Parameters<PrefabDef['build']>[0], p: PrefabParams) => {
    const r = base.build(ctx, p), from = Math.max(...r.parts.map((q) => (q.range && q.range[1] > 1e8 ? q.range[0] : 0)));
    return { ...r, parts: [
      ...r.parts.flatMap((q) => (!q.range ? [{ ...q, range: [0, LAST] as [number, number], castShadow: false }, ...((q.castShadow ?? !q.material.transparent) ? [{ ...q, range: [0, from] as [number, number], shadowOnly: true }] : [])] : q.range[1] > 1e8 ? [{ ...q, range: [q.range[0], LAST] as [number, number], castShadow: false }] : [q])),
      ...seen.build(ctx, p).parts.map((q) => ({ ...q, range: [LAST, 1e9] as [number, number], castShadow: false })), ...thrown.build(ctx, p).parts.map((q) => ({ ...q, range: [from, 1e9] as [number, number], shadowOnly: true }))] };
  } } }) as PrefabDef;
};
const tower: PrefabDef = (() => { const d = def('kk_tower', ['İzmir Clock Tower', 'İzmir Saat Kulesi'], 'urban', [], (b) => clockTower(b)); return { ...d, build: (ctx, p) => slimShadow(d.build(ctx, p)) }; })();
const HULLS: Record<string, string> = { blue: '#1f5d8c', white: '#dcd9cf', navy: '#1d3557' };
/** Hull of `L` metres, bow at -z, deck `y` above the water. */
const hull = (b: Build, L: number, W: number, y: number, color: string): void => {
  const s = b.pal(color, 0.4), deck = b.pal('#b7a88c', 0.8), P: P2[] = [[-0.42, 0.5], [0.42, 0.5], [0.5, 0.05], [0.36, -0.28], [0, -0.5], [-0.36, -0.28], [-0.5, 0.05]];
  P.forEach(([x, z], i) => { const [u, v] = P[(i + 1) % 7]!, h = (t: number): number => y * (1 + (t < 0 ? -t : 0)); b.quad(s, [x * W * 0.8, -0.3, z * L * 0.92], [u * W * 0.8, -0.3, v * L * 0.92], [u * W, h(v), v * L], [x * W, h(z), z * L]); });
  b.mesh(deck, P.flatMap(([x, z]) => [x * W, y * (1 + (z < 0 ? -z : 0)) - 0.1, z * L]), P.flatMap(() => [0, 1, 0]), [0, 1, 6, 1, 2, 6, 2, 5, 6, 2, 3, 5, 3, 4, 5]);
};

registerPrefabs([
  flag, distant(closer('kk_car', 'car', 0.5)), distant(closer('kk_van', 'van', 0.5)), closer('kk_house', 'townhouse', 0.7, true), closer('kk_arch', 'finish_arch', 0.6), closer('kk_flats', 'apartment_block', 0.6, true), closer('kk_office', 'office_block', 0.45),
  light('kk_bench', 'bench', 26, (b) => { const w = b.pal('#6f553c', 0.8), i = b.pal('#23282a', 0.5, 0.5); b.box(w, [1.8, 0.035, 0.44], [0, 0.45, 0.03], { skip: 'xX' }); b.box(w, [1.8, 0.34, 0.03], [0, 0.72, -0.28], { rot: [-14, 0, 0], skip: 'xXyY' }); for (const x of [-0.7, 0.7]) for (const z of [-0.18, 0.21]) b.box(i, [0.04, 0.44, 0.04], [x, 0.22, z], { skip: 'yY' }); }),
  light('kk_fishing', 'fishing_boat', 30, (b, p) => { const L = num(p, 'length', 11), k = L / 11, c = HULLS[str(p, 'color', 'blue')]!, cabin = b.pal('#e4e0d4', 0.42), dark = b.pal('#10171a', 0.1, 0.2), steel = b.pal('#8d9294', 0.42, 0.85); hull(b, L, 3.9 * k, 1.15 * k, c); b.box(cabin, [1.9 * k, 2.15 * k, 2.3 * k], [0, 2.05 * k, -0.7 * k], { skip: 'y' }); b.box(dark, [1.94 * k, 0.6 * k, 1.9 * k], [0, 2.55 * k, -0.74 * k], { skip: 'yY' }); b.box(b.pal(c, 0.4), [2.26 * k, 0.1, 2.9 * k], [0, 3.17 * k, -0.7 * k]); b.box(steel, [0.09, 2.6 * k, 0.09], [0, 4.4 * k, -0.3 * k], { skip: 'yY' }); }),
  light('kk_sailing', 'sailing_boat', 45, (b, p) => { const L = num(p, 'length', 10), k = L / 10, sail = b.pal('#e9e6dc', 0.8), alu = b.pal('#c3c7c9', 0.3, 0.85); hull(b, L, 3.2 * k, 1.05 * k, HULLS[str(p, 'color', 'white')] ?? '#dfe0dc'); b.box(b.pal('#e2e2dd', 0.25), [1.7 * k, 0.5 * k, 3.6 * k], [0, 1.2 * k, -0.5 * k], { skip: 'y' }); for (const [y0, y1, z0, z1, top] of [[2.45, 12.25, -0.93, 2.82, -0.83], [1.4, 11.8, -4.8, -1.2, -1.2]] as const) for (const [u, v] of [[z0, z1], [z1, z0]] as const) b.quad(sail, [0.1, y0 * k, u * k], [0.1, y0 * k, v * k], [0, y1 * k, top * k], [0, y1 * k, top * k - 0.01 * Math.sign(v - u)]); b.box(alu, [0.12, 12 * k, 0.12], [0, 7 * k, -0.9 * k], { skip: 'yY' }); }),
  def('kk_person', ['Passer-by', 'Yoldan geçen'], 'urban', [pNum('look', ['Look', 'Görünüm'], 0, 0, 31), pSel('pose', ['Pose', 'Duruş'], 'stand', { stand: ['Standing', 'Ayakta'], walk: ['Walking', 'Yürüyor'], phone: ['With a phone', 'Telefonla'], sit: ['Sitting', 'Oturuyor'] })], (b, p) => person(b, num(p, 'look', 0), str(p, 'pose', 'stand') as Pose)),
  tower,
  def('kk_mosque', ['Yalı Mosque', 'Yalı Camii'], 'urban', [], (b) => mosque(b)),
  def('kk_mansion', ["Governor's Mansion", 'Hükûmet Konağı'], 'urban', [], (b) => mansion(b)),
  def('kk_wing', ['Wing of the mansion', 'Konağın kanadı'], 'urban', [pNum('width', ['Width', 'Genişlik'], 40, 10, 80), pNum('depth', ['Depth', 'Derinlik'], 12, 6, 20)], (b, p) => wing(b, num(p, 'width', 40), num(p, 'depth', 12))),
  def('kk_square', ['Konak Square', 'Konak Meydanı'], 'urban', [], (b) => square(b)),
  def('kk_jets', ['Fountain jets', 'Fıskiyeler'], 'urban', [], (b) => jets(b)),
  def('kk_bridge', ['Footbridge', 'Yaya köprüsü'], 'urban', [], (b) => footbridge(b)),
  def('kk_tramline', ['Shore tramway', 'Sahil tramvay hattı'], 'urban', [], (b) => tramLine(b)),
  def('kk_tram', ['Tram', 'Tramvay'], 'urban', [pNum('phase', ['Phase', 'Faz'], 0, 0, 1, 0.01)], (b, p) => tram(b, num(p, 'phase', 0))),
  def('kk_pier', ['Ferry pier', 'Vapur iskelesi'], 'urban', [], (b) => pierHall(b)),
  def('kk_ferry', ['City ferry', 'Şehir vapuru'], 'urban', [pNum('sail', ['Crossing (m)', 'Sefer (m)'], 0, 0, 900)], (b, p) => ferry(b, num(p, 'sail', 0))),
  def('kk_shops', ['Bazaar shops', 'Çarşı dükkânları'], 'urban', [pNum('count', ['Shops', 'Dükkân sayısı'], 4, 1, 8), pNum('width', ['Width', 'Genişlik'], 20, 4, 48, 0.1), pNum('depth', ['Depth', 'Derinlik'], 8, 5, 14), pBool('awnings', ['Awnings', 'Tenteler'], true), pSeed()], (b, p) => shops(b, num(p, 'count', 4), num(p, 'width', 20), num(p, 'depth', 8), yes(p, 'awnings', true))),
  def('kk_shade', ['Cloth over the lane', 'Sokak gölgeliği'], 'urban', [pNum('length', ['Length', 'Uzunluk'], 5, 2, 9, 0.1), pNum('width', ['Width', 'Genişlik'], 5, 2, 9, 0.1), pColor('color', ['Colour', 'Renk'], '#b3242b'), pBool('striped', ['Striped', 'Çizgili'], false)], (b, p) => shade(b, num(p, 'length', 5), num(p, 'width', 5), str(p, 'color', '#b3242b'), yes(p, 'striped', false))),
  def('kk_entrance', ['Way into the bazaar', 'Çarşı girişi'], 'urban', [pNum('width', ['Width', 'Genişlik'], 7, 4, 12, 0.1)], (b, p) => entrance(b, num(p, 'width', 7))),
  def('kk_tea', ['Tea table', 'Çay masası'], 'urban', [pSeed()], (b) => teaTable(b)),
  def('kk_string', ['String of lamps', 'Ampul dizisi'], 'urban', [pNum('width', ['Width', 'Genişlik'], 7, 3, 14, 0.1)], (b, p) => string(b, num(p, 'width', 7))),
  def('kk_lamp', ['Lamp of the square', 'Meydan lambası'], 'urban', [], (b) => lamp(b)),
  def('kk_cart', ['Gevrek seller', 'Gevrekçi'], 'urban', [pBool('tea', ['Chestnuts', 'Kestaneci'], false)], (b, p) => (yes(p, 'tea', false) ? cart(b, 'KESTANE', '#2a5a48') : cart(b, 'GEVREK', '#b3241f'))),
  def('kk_balloons', ['Balloon seller', 'Baloncu'], 'urban', [], (b) => balloons(b)),
  def('kk_pigeons', ['Pigeons', 'Güvercinler'], 'urban', [pNum('count', ['Birds', 'Kuş sayısı'], 40, 4, 120), pNum('radius', ['Radius', 'Yarıçap'], 5, 1, 20, 0.1), pSeed()], (b, p) => pigeons(b, num(p, 'count', 40), num(p, 'radius', 5))),
  def('kk_flock', ['Flock of birds', 'Kuş sürüsü'], 'urban', [pNum('count', ['Birds', 'Kuş sayısı'], 16, 2, 40), pNum('radius', ['Radius', 'Yarıçap'], 18, 6, 80), pNum('height', ['Height', 'Yükseklik'], 14, 2, 60), pNum('speed', ['Speed', 'Hız'], 8, 2, 14), pBool('gulls', ['Gulls', 'Martı'], false), pSeed()], (b, p) => flock(b, num(p, 'count', 16), num(p, 'radius', 18), num(p, 'height', 14), num(p, 'speed', 8), yes(p, 'gulls', false))),
  def('kk_slab', ['Office block', 'Büro bloğu'], 'urban', [pNum('floors', ['Floors', 'Kat'], 11, 3, 30), pNum('bays', ['Bays', 'Aks'], 12, 3, 20), pNum('side_bays', ['Side bays', 'Yan aks'], 4, 2, 10), pSel('style', ['Style', 'Tarz'], 'ribbon', { ribbon: ['Ribbon windows', 'Bant pencere'], piers: ['Stone piers', 'Taş ayaklar'] }), pColor('color', ['Colour', 'Renk'], '#eeece6'), pSeed()], (b, p) => slab(b, num(p, 'floors', 11), num(p, 'bays', 12), num(p, 'side_bays', 4), str(p, 'style', 'ribbon') as SlabStyle, str(p, 'color', '#eeece6'), num(p, 'seed', 1))),
  def('kk_kiosk', ['Kiosk', 'Büfe'], 'urban', [pSel('word', ['Trade', 'Satılan'], 'BÜFE', { 'BÜFE': ['Snacks', 'Büfe'], GAZETE: ['Papers', 'Gazete'] }), pColor('color', ['Colour', 'Renk'], '#2e6b57')], (b, p) => kiosk(b, str(p, 'word', 'BÜFE'), str(p, 'color', '#2e6b57'))),
  def('kk_bikes', ['Bicycle rack', 'Bisiklet parkı'], 'urban', [pNum('count', ['Bicycles', 'Bisiklet'], 6, 1, 12)], (b, p) => bikes(b, num(p, 'count', 6))),
  def('kk_canopy', ['Shaded seats', 'Gölgelik'], 'urban', [pNum('length', ['Length', 'Uzunluk'], 7.2, 3, 14, 0.1)], (b, p) => canopy(b, num(p, 'length', 7.2))),
  def('kk_feed', ['Pigeon seed seller', 'Yemci'], 'urban', [], (b) => feed(b)),
  def('kk_far', ['Hills and far shore', 'Tepeler ve karşı kıyı'], 'urban', [pNum('part', ['Part', 'Parça'], 0, 0, 75)], (b, p) => far(b, num(p, 'part', 0))),
]);
