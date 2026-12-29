// Terraced gardens on the steep banks of the hills: lime-washed walls on a rubble footing with a limestone coping, each holding a strip of earth with its
// shrubs, a stair (escadinhas) up the middle between low cheek walls, an iron railing along the top. Front at z = 0 looking downhill (+Z),
// the foot on y = 0, the terraces climbing towards -Z.
import type { PrefabParams } from '../../core/types';
import { flag, num, type Build } from '../../world/prefabs/urban/lib/build';
import { def, pBool, pNum } from '../../world/prefabs/urban/lib/def';

function terraces(b: Build, p: PrefabParams): void {
  const L = num(p, 'length', 28), W = num(p, 'width', 20), rise = num(p, 'rise', 15), n = Math.max(1, Math.round(num(p, 'steps', 4))), stair = flag(p, 'stair', true);
  const h = rise / n, d = W / n, sw = 2.0, sink = 3.5;
  const wall = b.tex('white_plaster_02', { tint: '#e4d9bf' }), foot = b.tex('rock_wall_08', { tint: '#b8ad98' }), coping = b.tex('white_plaster_02', { tint: '#e2dccd', roughness: 0.9 }), earth = b.pal('#6b5a43', 0.95), iron = b.pal('#1e2022', 0.55, 0.4);
  b.wear = (_x, y) => [Math.min(1, 0.45 * Math.exp(-Math.max(0, ((y % h) + h) % h) / 0.7) + 0.1), 0.08];
  // Pieces of every terrace: left and right of the stair
  const spans: [number, number][] = stair ? [[-L / 2, -sw / 2 - 0.35], [sw / 2 + 0.35, L / 2]] : [[-L / 2, L / 2]];
  for (const [lod, near, far] of [[0, 0, 70], [1, 70, 1e5]] as const) b.lod(near, far, () => {
    for (let i = 0; i < n; i++) {
      const top = (i + 1) * h, z0 = -i * d, z1 = -(i + 1) * d, y0 = i * h - sink;
      for (const [x0, x1] of spans) {
        const w = x1 - x0, cx = (x0 + x1) / 2;
        // Wall face, and the earth of the terrace behind it
        b.box(wall, [w, top - i * h - 0.6, 0.6], [cx, (top + i * h + 0.6) / 2, z0 - 0.3], { skip: lod ? 'yY' : 'y' }); b.box(foot, [w + 0.04, i * h + 0.6 - y0, 0.64], [cx, (i * h + 0.6 + y0) / 2, z0 - 0.3], { skip: 'yY' });
        b.quad(earth, [x0, top - 0.05, z0 - 0.6], [x1, top - 0.05, z0 - 0.6], [x1, top - 0.05, z1], [x0, top - 0.05, z1], { tone: 0.9 });
        b.box(coping, [w + 0.1, 0.16, 0.72], [cx, top + 0.08, z0 - 0.3], { skip: 'y' });
        if (lod === 0 && i === n - 1) b.shadow(false, () => { b.box(iron, [w, 0.04, 0.04], [cx, top + 1.05, z0 - 0.3]); const m = Math.round(w / 0.16); for (let k = 0; k <= m; k++) b.box(iron, [0.018, 0.9, 0.018], [x0 + (w * k) / m, top + 0.6, z0 - 0.3], { skip: 'yY' }); });
      }
    }
    if (!stair) return;
    // The stair: steps of 17 cm the whole way up, a landing at every terrace, cheek walls with a coping
    const steps = Math.round(rise / 0.17), run = W / steps;
    for (let k = 0; k < steps; k++) {
      const y = (k + 1) * (rise / steps), z = -k * run;
      if (lod === 0) b.box(coping, [sw, y - (k * (rise / steps)) + 0.25, run + 0.02], [0, y - (y - k * (rise / steps) + 0.25) / 2, z - run / 2], { skip: 'y' });
    }
    if (lod === 1) b.quad(coping, [-sw / 2, 0.05, 0], [sw / 2, 0.05, 0], [sw / 2, rise, -W], [-sw / 2, rise, -W], { tone: 0.85 });
  });
  for (let i = 0; i < n; i++) b.cbox('concrete', [L, h + sink, d], [0, (i + 1) * h - (h + sink) / 2, -(i + 0.5) * d]);
}

export const BANK_PREFABS = [
  def('lx_terraces', ['Terraced garden with a stair', 'Merdivenli teraslı bahçe'], 'structure', [
    pNum('length', ['Length', 'Uzunluk'], 28, 6, 80, 0.5), pNum('width', ['Depth up the slope', 'Yamaç derinliği'], 20, 4, 40, 0.5), pNum('rise', ['Rise', 'Yükselti'], 15, 2, 30, 0.5),
    pNum('steps', ['Terraces', 'Teras'], 4, 1, 8), pBool('stair', ['Stair', 'Merdiven'], true),
  ], terraces, ['lisbon', 'old town']),
];
