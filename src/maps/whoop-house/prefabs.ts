// Pieces that only exist in the whoop house: its shell, the furniture of every room, and boxes to fly through.
import { registerPrefabs } from '../../world/prefabs/registry';
import { def, pColor, pNum, pSeed, pSel } from '../../world/prefabs/urban/lib/def';
import { num, str, type Build } from '../../world/prefabs/urban/lib/build';
import { ROOMS, type RoomId } from './rooms';
import { shell } from './shell';

/** Cardboard box without front and back: a gate that children leave behind. */
function boxTunnel(b: Build, w: number, h: number, d: number): void {
  const s = b.pal('#a57d51', 0.85), s2 = b.pal('#b58b5c', 0.85), t = 0.012, mark = b.pal('#e2542b', 0.6); b.at([0, 0, 0], () => {
    b.box(s, [w + 2 * t, t, d], [0, t / 2, 0], { c: 'wood' }); b.box(s, [w + 2 * t, t, d], [0, h + t * 1.5, 0], { c: 'wood' }); for (const g of [-1, 1]) b.box(s, [t, h, d], [g * (w / 2 + t / 2), h / 2 + t, 0], { c: 'wood' });
    for (const z of [-1, 1]) { for (const g of [-1, 1]) b.box(s2, [w * 0.34, h - 0.02, 0.006], [g * (w / 2 + w * 0.15), h / 2 + t, z * (d / 2 + w * 0.08)], { rot: [0, g * z * 28, 0] }); b.box(mark, [w + 2 * t + 0.004, 0.05, 0.004], [0, h + t + 0.05, z * (d / 2 - 0.001)], { skip: 'yYxX' }); b.box(mark, [w + 0.03, 0.002, 0.05], [0, h + t * 2 + 0.001, z * (d / 2 - 0.03)]); }
    b.opening([0, h / 2 + t, 0], [w - 0.02, h - 0.02]);
  });
}

/** House across the hedge: render below, boards above, a steep dark roof. Only seen from the windows. Front faces -z. */
function neighbour(b: Build, w: number, d: number, wall: string): void {
  const render = b.tex('white_plaster_02', { tint: wall }), larch = b.tuv('raw_plank_wall', { tint: '#a98a68' }), dark = b.pal('#2c2e31', 0.6), glass = b.pal('#1b242c', 0.08, 0.1), white = b.pal('#e9e6df', 0.5), g = 2.9, e = 4.3, r = e + d * 0.42;
  b.box(render, [w, g, d], [0, g / 2, 0], { c: 'concrete' }); b.box(larch, [w - 0.02, e - g, d - 0.02], [0, (g + e) / 2, 0], { c: 'wood' });
  for (const s of [-1, 1]) b.quad(larch, [(s * w) / 2, e, (s * d) / 2], [(s * w) / 2, e, (-s * d) / 2], [(s * w) / 2, r, -s * 0.02], [(s * w) / 2, r, s * 0.02]);
  const slope = Math.atan2(r - e, d / 2) * 57.2958, len = Math.hypot(r - e, d / 2) + 0.5;
  for (const s of [-1, 1]) b.box(dark, [w + 0.7, 0.14, len], [0, (e + r) / 2 - 0.08, s * (d / 4 + 0.13)], { rot: [s * slope, 0, 0], c: 'metal' });
  b.box(render, [0.7, 1.5, 0.7], [w * 0.28, r - 0.1, 0.6], { c: 'concrete' });
  const window = (x: number, y: number, z: number, ww: number, h: number): void => { b.box(white, [ww + 0.16, h + 0.16, 0.06], [x, y, z]); b.box(glass, [ww, h, 0.08], [x, y, z]); b.box(white, [0.06, h, 0.1], [x, y, z]); };
  for (const s of [-1, 1]) { for (const x of [-0.3, 0.06, 0.34]) if (s > 0 || x !== 0.06) window(x * w, 1.5, (s * d) / 2, 1.5, 1.3); for (const x of [-0.26, 0.26]) window(x * w, 3.6, (s * d) / 2, 1.2, 0.8); }
  b.box(b.pal('#7a3b2c', 0.5), [1, 2.1, 0.08], [0.06 * w, 1.05, -d / 2 - 0.01], { bevel: 0.01 });
}

registerPrefabs([
  def('whoop_neighbour', ['House next door', 'Komşu ev'], 'structure', [pNum('w', ['Width', 'Genişlik'], 10, 6, 16, 0.5), pNum('d', ['Depth', 'Derinlik'], 7.5, 5, 12, 0.5), pColor('wall', ['Walls', 'Duvar'], '#efe6d6')], (b, p) => neighbour(b, num(p, 'w', 10), num(p, 'd', 7.5), str(p, 'wall', '#efe6d6')), ['whoop']),
  def('whoop_house', ['Whoop house', 'Whoop evi'], 'structure', [pSeed()], shell, ['indoor', 'whoop']),
  def('whoop_room', ['Furniture of a room', 'Oda eşyası'], 'indoor', [pSel('room', ['Room', 'Oda'], 'living', { living: ['Living room', 'Salon'], kitchen: ['Kitchen', 'Mutfak'], divider: ['Room divider', 'Ara kitaplık'], hall: ['Hall', 'Hol'], den: ['Pilot den', 'Pilot odası'], workshop: ['Workshop', 'Atölye'], kids: ['Children’s room', 'Çocuk odası'], gallery: ['Gallery', 'Galeri'], bathroom: ['Bathroom', 'Banyo'], bedroom: ['Bedroom', 'Yatak odası'], terrace: ['Terrace', 'Teras'] }), pSeed()], (b, p) => {
    const r = ROOMS[str(p, 'room', 'living') as RoomId] ?? ROOMS.living; b.at([-r.at[0], -r.at[1], -r.at[2]], () => b.lod(0, r.far, () => r.build(b)));
  }, ['indoor', 'whoop']),
  def('box_tunnel', ['Cardboard tunnel', 'Karton tünel'], 'gate', [pNum('w', ['Width', 'Genişlik'], 0.62, 0.4, 1, 0.02), pNum('h', ['Height', 'Yükseklik'], 0.5, 0.35, 1, 0.02), pNum('d', ['Length', 'Uzunluk'], 0.8, 0.3, 2, 0.05)], (b, p) => boxTunnel(b, num(p, 'w', 0.62), num(p, 'h', 0.5), num(p, 'd', 0.8)), ['indoor', 'whoop', 'gate']),
]);
