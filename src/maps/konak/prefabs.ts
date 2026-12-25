// Pieces that only Konak Square has. Ids start with kk_.
import * as THREE from 'three';
import type { PrefabDef, PrefabParams, Vec3 } from '../../core/types';
import { registerPrefabs } from '../../world/prefabs/registry';
import { Kit } from '../../world/prefabs/race/kit';
import { canvasTexture, clothMaterial, custom } from '../../world/prefabs/race/print';
import type { P2 } from '../../world/prefabs/urban/lib/build';
import { num, str, flag as yes } from '../../world/prefabs/urban/lib/build';
import { def, pBool, pColor, pNum, pSeed, pSel } from '../../world/prefabs/urban/lib/def';
import { entrance, shade, shops, string } from './bazaar';
import { mansion, mosque, wing } from './buildings';
import { far } from './far';
import { person, type Pose } from './people';
import { balloons, cart, ferry, flock, footbridge, jets, lamp, pierHall, pigeons, square, tram, tramLine } from './square';
import { clockTower } from './tower';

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

registerPrefabs([
  flag,
  def('kk_person', ['Passer-by', 'Yoldan geçen'], 'urban', [pNum('look', ['Look', 'Görünüm'], 0, 0, 31), pSel('pose', ['Pose', 'Duruş'], 'stand', { stand: ['Standing', 'Ayakta'], walk: ['Walking', 'Yürüyor'], phone: ['With a phone', 'Telefonla'], sit: ['Sitting', 'Oturuyor'] })], (b, p) => person(b, num(p, 'look', 0), str(p, 'pose', 'stand') as Pose)),
  def('kk_tower', ['İzmir Clock Tower', 'İzmir Saat Kulesi'], 'urban', [], (b) => clockTower(b)),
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
  def('kk_string', ['String of lamps', 'Ampul dizisi'], 'urban', [pNum('width', ['Width', 'Genişlik'], 7, 3, 14, 0.1)], (b, p) => string(b, num(p, 'width', 7))),
  def('kk_lamp', ['Lamp of the square', 'Meydan lambası'], 'urban', [], (b) => lamp(b)),
  def('kk_cart', ['Gevrek seller', 'Gevrekçi'], 'urban', [pBool('tea', ['Chestnuts', 'Kestaneci'], false)], (b, p) => (yes(p, 'tea', false) ? cart(b, 'KESTANE', '#2a5a48') : cart(b, 'GEVREK', '#b3241f'))),
  def('kk_balloons', ['Balloon seller', 'Baloncu'], 'urban', [], (b) => balloons(b)),
  def('kk_pigeons', ['Pigeons', 'Güvercinler'], 'urban', [pNum('count', ['Birds', 'Kuş sayısı'], 40, 4, 120), pNum('radius', ['Radius', 'Yarıçap'], 5, 1, 20, 0.1), pSeed()], (b, p) => pigeons(b, num(p, 'count', 40), num(p, 'radius', 5))),
  def('kk_flock', ['Flock of birds', 'Kuş sürüsü'], 'urban', [pNum('count', ['Birds', 'Kuş sayısı'], 16, 2, 40), pNum('radius', ['Radius', 'Yarıçap'], 18, 6, 80), pNum('height', ['Height', 'Yükseklik'], 14, 2, 60), pNum('speed', ['Speed', 'Hız'], 8, 2, 14), pBool('gulls', ['Gulls', 'Martı'], false), pSeed()], (b, p) => flock(b, num(p, 'count', 16), num(p, 'radius', 18), num(p, 'height', 14), num(p, 'speed', 8), yes(p, 'gulls', false))),
  def('kk_far', ['Hills and far shore', 'Tepeler ve karşı kıyı'], 'urban', [pNum('part', ['Quarter', 'Çeyrek'], 0, 0, 3)], (b, p) => far(b, num(p, 'part', 0))),
]);
