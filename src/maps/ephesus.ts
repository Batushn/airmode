// Ephesus: a clear morning over the marble city. Library of Celsus, Curetes Street, the agora and its gate, the Marble Road, the Great Theatre, Harbour Street down to the reeds.
import { L } from '../core/i18n';
import type { CourseDef, MapDef, ObjectDef, PrefabParams, ScatterDef, Vec3 } from '../core/types';
import { AGORA, along, COURT, CURETES, facing, FOUNTAIN, GATE, ground, HADRIAN, HARBOUR, HERCULES, length, LIB, MARBLE, MEMMIUS, OPS, RIDGE, ROOF, SIZE, SPAWN, STREET_YAW, sculpt, THEATRE, THEATRE_Y, type Bend, type XZ } from './ephesus/plan';
import { COURTS } from './ephesus/prefabs';

const row = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
/** Stands on the ground; `y` is an offset. */
const put = (id: string, prefab: string, at: XZ, yaw = 0, params?: PrefabParams, y = 0): ObjectDef => ({ id, prefab, pos: [at[0], y, at[1]], rot: [0, yaw, 0], snap: true, ...(params ? { params } : {}) });
/** Absolute height: whatever belongs to a structure. */
const fix = (id: string, prefab: string, pos: Vec3, yaw = 0, params?: PrefabParams): ObjectDef => ({ id, prefab, pos, rot: [0, yaw, 0], ...(params ? { params } : {}) });
/** The same mixture on every start. */
const dice = (seed: number): (() => number) => { let s = seed * 7919 + 17; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return (s >>> 8) / 16777216; }; };

const INK = '#14181d', WHITE = '#f2f1ec', ORANGE = '#f26a1b', BLUE = '#12459c', YELLOW = '#f2c21a', RED = '#b3221c';

// ───────── the great buildings

const monuments: ObjectDef[] = [
  fix('library', 'ephesus_library', [LIB[0], COURT, LIB[1]], 90),
  fix('gate', 'ephesus_agora_gate', [GATE[0], COURT, GATE[1]], 0),
  fix('court', 'ephesus_floor', [-4.1, COURT + 0.03, 66.6], 0, { width: 15.2, depth: 23.2, height: 0.6 }),
  fix('court_steps', 'ephesus_steps', [9, COURT, 75], -90, { width: 13, rise: 2.15, run: 5.4, seed: 2 }),
  fix('junction', 'ephesus_floor', [17.4, COURT + 2.17, 78], 0, { width: 17, depth: 20, height: 1.4 }),
  fix('agora_steps', 'ephesus_steps', [GATE[0], AGORA.y - 0.1, 48], 180, { width: 16.4, rise: 1.68, run: 3.6, seed: 5 }),
  fix('theatre', 'ephesus_theatre', [THEATRE[0], THEATRE_Y, THEATRE[1]], 0, { seed: 5 }), ...row(5, (i) => fix(`cavea${i}`, 'ephesus_cavea', [THEATRE[0], THEATRE_Y, THEATRE[1]], 0, { wedge: i })),
  put('hadrian', 'ephesus_hadrian', HADRIAN, STREET_YAW), put('fountain', 'ephesus_fountain', FOUNTAIN, STREET_YAW),
  // Paved strip and rope in front of the temple, the steps beside it that led up to the baths
  put('hadrian_floor', 'ephesus_floor', [HADRIAN[0] - 1.5, HADRIAN[1] + 2.64], STREET_YAW, { width: 13.6, depth: 2.6, height: 0.6 }, 0.05), put('hadrian_rope', 'ephesus_rope', [HADRIAN[0] - 1.95, HADRIAN[1] + 3.38], STREET_YAW, { count: 5, spacing: 2, seed: 1 }, 0.06),
  put('hadrian_steps', 'ephesus_steps', [HADRIAN[0] + 6.85, HADRIAN[1] + 0.88], STREET_YAW, { width: 3, rise: 1.8, run: 4, seed: 3 }, -0.05), put('hadrian_landing', 'ephesus_floor', [HADRIAN[0] + 7.9, HADRIAN[1] - 0.94], STREET_YAW, { width: 3, depth: 2.2, height: 2.6 }, 1.72),
  fix('hercules', 'ephesus_hercules', [HERCULES[0], along(CURETES, 219).y - 0.05, HERCULES[1]], facing(-41, -26), { seed: 1 }),
  put('memmius', 'ephesus_memmius', MEMMIUS, facing(30, -16), { seed: 3 }),
  fix('roof', 'ephesus_terrace_roof', [ROOF.at[0], 0, ROOF.at[1]], 0, { seed: 2 }), ...COURTS.map(([band, room]) => fix(`court${band}_${room}`, 'ephesus_terrace_court', [ROOF.at[0], 0, ROOF.at[1]], 0, { band, room })),
];
const streets: ObjectDef[] = ([['curetes', CURETES], ['marble', MARBLE], ['harbour', HARBOUR]] as const).flatMap(([way, r]) => row(Math.ceil(length(r) / 45), (i) => fix(`${way}${i}`, 'ephesus_street', [0, 0, 0], 0, { way, piece: i })));

// ───────── along the streets

/** Kinds of columns, few enough to be drawn in one go each. */
const KINDS: PrefabParams[] = [
  { state: 'whole', height: 5.2, d: 0.6, seed: 1 }, { state: 'whole', height: 4.9, d: 0.56, seed: 2 }, { state: 'whole', height: 5.4, d: 0.62, flutes: true, seed: 8 }, { state: 'shaft', height: 4.4, d: 0.6, seed: 3 },
  { state: 'stump', height: 2.9, d: 0.6, seed: 4 }, { state: 'stump', height: 1.6, d: 0.62, seed: 5 }, { state: 'stump', height: 2.2, d: 0.56, flutes: true, seed: 9 }, { state: 'base', d: 0.6, seed: 6 }, { state: 'base', d: 0.64, seed: 7 },
];
/** A line of columns beside a street. `whole`: share that still stands, `skip`: stretches left free. */
const avenue = (id: string, r: Bend[], from: number, to: number, off: number, gap: number, whole: (s: number) => number, seed: number, skip: [number, number][] = [], statues = 0): ObjectDef[] => {
  const rnd = dice(seed), out: ObjectDef[] = [];
  for (let s = from, i = 0; s < to; s += gap, i++) {
    const q = rnd(), k = rnd(), b = rnd(); if (skip.some(([a, z]) => s > a && s < z) || b < 0.08) continue;
    const { x, z, dx, dz } = along(r, s, off), yaw = facing(-dz * Math.sign(off), dx * Math.sign(off)) + (k - 0.5) * 6;
    if (k > 1 - statues) { out.push(put(`${id}${i}`, 'ephesus_pedestal', [x, z], yaw, { height: 1.5, statue: q < 0.6, head: q < 0.2, seed: 1 + Math.floor(q * 5) }, 0.05)); continue; }
    out.push(put(`${id}${i}`, 'ephesus_column', [x, z], yaw, KINDS[q < whole(s) ? Math.min(3, Math.floor(k * 6)) : 4 + Math.floor(k * 5)], 0.06));
  }
  return out;
};
/** A run of wall that follows the ground. */
const run = (id: string, points: XZ[], params: (i: number, n: number) => PrefabParams | null, piece = 8): ObjectDef[] => {
  const out: ObjectDef[] = [];
  let n = 0;
  for (let s = 0; s + 1 < points.length; s++) {
    const a = points[s]!, b = points[s + 1]!, len = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(len / piece)), yaw = facing(b[1] - a[1], a[0] - b[0]);
    for (let i = 0; i < k; i++, n++) {
      const q = params(n, k); if (!q) continue;
      const p = (t: number): XZ => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], u = p(i / k), v = p((i + 1) / k), c = p((i + 0.5) / k), yu = ground(...u), yv = ground(...v);
      out.push(fix(`${id}${n}`, 'ephesus_wall', [c[0], (yu + yv) / 2 - 0.05, c[1]], yaw, { ...q, length: Math.round((len / k) * 2) / 2 + 0.5, rise: Math.max(-4, Math.min(4, Math.round((yv - yu) * 4) / 4)), seed: 1 + ((n * 3) % 4) }));
    }
  }
  return out;
};
const beside = (r: Bend[], from: number, to: number, off: number, step = 24): XZ[] => { const n = Math.max(1, Math.round((to - from) / step)); return row(n + 1, (i) => { const a = along(r, from + ((to - from) * i) / n, off); return [a.x, a.z]; }); };

const curetes: ObjectDef[] = [
  ...avenue('cn', CURETES, 13, 214, -5.4, 2.9, (s) => (s < 60 ? 0.4 : 0.55), 3, [[74, 98], [138, 162]], 0.34),
  ...avenue('cs', CURETES, 17, 214, 5.5, 2.9, (s) => (s > 28 && s < 88 ? 0.72 : 0.45), 5, [], 0.26),
  // Fronts of the shops: rubble with brick arches, their backs hold the hill
  ...run('shop', beside(CURETES, 24, 246, 10.4, 26), (i) => (i % 9 === 7 ? null : { kind: i % 4 === 1 ? 'brick' : 'rubble', height: i % 3 ? 3.6 : 4.4, thick: 0.9, door: i % 2 ? 2 : 0, ruin: 1 })),
  ...run('shopn', beside(CURETES, 20, 72, -10.5, 26), (i) => ({ kind: i % 2 ? 'rubble' : 'ashlar', height: 2.3, thick: 0.8, ruin: 0.9 })), ...run('shopm', beside(CURETES, 102, 136, -10.2, 34), (i) => ({ kind: 'rubble', height: 3.8, thick: 0.9, door: i % 2 ? 1.8 : 0, ruin: 1 })),
  ...run('shopo', beside(CURETES, 166, 212, -10, 23), () => ({ kind: 'rubble', height: 2.6, thick: 0.8, ruin: 1 })),
  // Baths of Varius behind the Temple of Hadrian
  fix('bath0', 'ephesus_vaults', [104, 16.1, 100], STREET_YAW, { bays: 3, span: 4.4, height: 8.6, thick: 2.2, seed: 2 }), fix('bath1', 'ephesus_vaults', [109, 16.1, 87], STREET_YAW, { bays: 2, span: 5, height: 9.4, thick: 2.4, seed: 4 }), fix('bath2', 'ephesus_vaults', [94, 16.1, 86], 60, { bays: 2, span: 3.6, height: 7, thick: 1.8, seed: 7 }),
  // Hadrian's Gate and the Octagon at the lower end
  put('hgate', 'ephesus_stoa', [31.5, 101.5], 146, { count: 4, spacing: 3.2, height: 6.6, d: 0.7, beam: 1, ruin: 0, seed: 4 }), put('octagon', 'ephesus_floor', [44, 110.5], 34, { width: 7, depth: 7, height: 2.2 }, 0.9), put('octagon2', 'ephesus_floor', [44, 110.5], 34, { width: 5.4, depth: 5.4, height: 1 }, 1.6),
  put('octagon3', 'ephesus_blocks', [44.4, 110.8], 20, { rows: 2, count: 3, kind: 'heap', seed: 4 }, 1.7),
  ...([[104, 126.4, 2, 5, 'mix'], [137, 145.4, 2, 7, 'mix'], [170, 165.6, 2, 6, 'drums'], [60, 97, 3, 7, 'mix'], [198, 184.5, 2, 6, 'mix']] as const).map(([x, z, rows, count, kind], i) => put(`find${i}`, 'ephesus_blocks', [x, z], STREET_YAW + 3, { rows, count, kind, seed: 1 + (i % 4) })),
  put('board0', 'ephesus_board', [102.6, 127.6], STREET_YAW, { seed: 2 }), put('board1', 'ephesus_board', [162.6, 163.4], STREET_YAW, { seed: 3 }), put('board2', 'ephesus_board', [217, 197.6], STREET_YAW, { seed: 1 }),
  ...row(3, (i) => { const a = along(CURETES, 42 + i * 15, 7.2), b = along(CURETES, 49 + i * 15, 7.2); return { ...put(`rope${i}`, 'ephesus_rope', [b.x, b.z], facing(b.dz, -b.dx), { count: 6, spacing: 2.4, rise: Math.round((b.y - a.y) / 7 * 2.4 * 50) / 50, seed: 2 }, 0.04) }; }),
];

const marbleRoad: ObjectDef[] = [
  ...avenue('me', MARBLE, 24, 214, 5, 4, (s) => (s < 90 ? 0.34 : 0.2), 9, [], 0.1),
  // The wall of the hall of Nero carries the terrace beside the agora
  ...run('nero', beside(MARBLE, 26, 172, -5.2, 40), (i) => (i % 8 === 6 ? null : { kind: 'ashlar', height: i % 3 ? 1.9 : 2.4, thick: 0.9, ruin: 0.7 })),
  ...run('hill', [[41, 68], [38, 8], [36, -58], [32, -94]], (i) => (i % 7 === 4 ? null : { kind: 'rubble', height: i % 3 ? 2.4 : 3.2, thick: 0.9, door: i % 5 === 2 ? 1.8 : 0, ruin: 1 })),
  ...([[31.5, 24, 2, 6], [31.5, -22, 2, 7], [30.8, -70, 2, 6]] as const).map(([x, z, rows, count], i) => put(`mfind${i}`, 'ephesus_blocks', [x, z], 90, { rows, count, kind: 'mix', seed: 2 + i })),
  put('board3', 'ephesus_board', [29, 60], -90, { seed: 1 }),
];

const { x0, x1, z0, z1 } = AGORA;
const agora: ObjectDef[] = [
  ...row(3, (i) => put(`sto_s${i}`, 'ephesus_stoa', [x0 + 22 + i * 35, z1 - 9], 0, { count: 12, spacing: 3, height: 4.8, d: 0.58, beam: [0.1, 0.3, 0.6][i]!, ruin: [0.8, 0.6, 0.3][i]!, seed: i + 1 })),
  ...row(3, (i) => put(`sto_n${i}`, 'ephesus_stoa', [[-114, -71.5, -36.5][i]!, z0 + 9], 0, { count: 12, spacing: 3, height: 4.8, d: 0.58, beam: 0.2, ruin: [0.8, 0.7, 0.6][i]!, seed: i + 5 })),
  ...row(3, (i) => put(`sto_e${i}`, 'ephesus_stoa', [x1 - 9, z1 - 28 - i * 35], 90, { count: 12, spacing: 3, height: 4.8, d: 0.58, beam: [0.6, 0.4, 0.2][i]!, ruin: [0.2, 0.4, 0.6][i]!, seed: i + 9 })),
  ...row(3, (i) => put(`sto_w${i}`, 'ephesus_stoa', [x0 + 9, z1 - 30 - i * 35], 90, { count: 12, spacing: 3, height: 4.8, d: 0.58, beam: 0.1, ruin: 0.8, seed: i + 12 })),
  ...run('ashop', [[x0 + 4, z1], [-15, z1]], (i) => (i % 6 === 4 ? null : { kind: i % 3 ? 'rubble' : 'brick', height: i % 2 ? 3.2 : 2.6, thick: 0.9, door: i % 2 ? 1.9 : 0, ruin: 1 })),
  ...run('wshop', [[x0 + 1, z1 - 4], [x0 + 1, z0 + 6]], (i) => (i % 5 === 2 || i === 7 ? null : { kind: 'rubble', height: i % 2 ? 2.8 : 2, thick: 0.9, ruin: 1 })),
  ...run('nshop', [[x0 + 6, z0], [-32, z0]], (i) => (i === 3 || i === 4 || i === 8 ? null : { kind: 'rubble', height: i % 2 ? 1.8 : 2.6, thick: 0.9, ruin: 1 })),
  ...([[-22, 18, 4, 9], [-22, -6, 4, 9], [-20, -34, 3, 10], [-54, 26, 4, 8], [-92, 24, 3, 8], [-108, -34, 3, 8], [-46, -62, 3, 9]] as const).map(([x, z, rows, count], i) => put(`afind${i}`, 'ephesus_blocks', [x, z], [90, 90, 90, 0, 4, 90, 0][i]!, { rows, count, kind: i % 3 === 2 ? 'drums' : 'mix', seed: 1 + i })),
  put('horologion', 'ephesus_floor', [-62, -14], 3, { width: 6, depth: 6, height: 1.6 }, 0.7), put('horo_block', 'ephesus_pedestal', [-62, -14], 3, { height: 2, statue: false, seed: 4 }, 0.72),
  put('serapeion', 'ephesus_vaults', [-168, 62], 0, { bays: 3, span: 4, height: 9, thick: 2.4, seed: 5 }), put('west_gate', 'ephesus_vaults', [x0 - 6, -20], 90, { bays: 1, span: 4.6, height: 6.4, thick: 2.6, seed: 3 }),
  // Walls that hold the slopes around the court
  ...run('court_e', [[4.4, 53], [4.4, 67.6]], (i) => ({ kind: 'ashlar', height: 2.3 - i * 0.2, thick: 0.8, ruin: 0.5 }), 7), ...run('court_s', [[-24, 79.6], [3, 79.6]], (i) => ({ kind: i % 2 ? 'ashlar' : 'rubble', height: i % 2 ? 2.4 : 3.2, thick: 0.8, ruin: 0.9 }), 9),
  put('board4', 'ephesus_board', [2.6, 57.2], -60, { seed: 3 }), put('board5', 'ephesus_board', [6.4, 43.4], 200, { seed: 2 }),
];

const theatreSquare: ObjectDef[] = [
  ...avenue('hn', HARBOUR, 26, 262, 7.4, 3.6, (s) => (s < 90 ? 0.5 : s > 235 ? 0.6 : 0.2), 13), ...avenue('hs', HARBOUR, 40, 262, -7.4, 3.6, (s) => (s < 100 ? 0.42 : s > 235 ? 0.6 : 0.16), 21, [[106, 154]]),
  ...run('hnw', beside(HARBOUR, 30, 250, 12.6, 40), (i) => (i % 5 === 3 || (i > 9 && i % 3 === 0) ? null : { kind: i % 4 ? 'rubble' : 'brick', height: i % 3 ? 1.5 : 2.4, thick: 0.8, ruin: 0.9 })),
  ...run('hsw', beside(HARBOUR, 52, 250, -12.6, 40), (i) => (i % 5 === 1 || (i > 6 && i < 13) ? null : { kind: 'rubble', height: i % 3 ? 1.3 : 2.1, thick: 0.8, ruin: 0.8 })),
  // Harbour Gate, the last thing a guest of the city passed before his ship
  fix('harbour_gate', 'ephesus_stoa', [-250, 2.12, -213], 90, { count: 6, spacing: 3.3, height: 6.2, d: 0.74, beam: 1, ruin: 0, seed: 2 }),
  // Gymnasium of the theatre and the baths at the harbour
  ...([[2, -236, 3, 5, 9.4, 3, 2], [2, -258, 3, 5, 10.6, 2.6, 5], [2, -282, 3, 5, 11.4, 3, 9], [2, -308, 3, 5, 10, 2.6, 11]] as const).map(([x, z, bays, span, height, thick, seed], i) => fix(`gym${i}`, 'ephesus_vaults', [x, 4.8, z], i % 2 ? 180 : 0, { bays, span, height, thick, seed })),
  ...([[-158, -262, 12, 3, 5.4, 11, 3, 6], [-186, -276, 96, 2, 5, 9, 2.6, 8], [-150, -300, 5, 3, 4.6, 8.4, 2.6, 3]] as const).map(([x, z, yaw, bays, span, height, thick, seed], i) => put(`hbath${i}`, 'ephesus_vaults', [x, z], yaw, { bays, span, height, thick, seed })),
  ...([[-6, -188, 90, 4, 9], [-20, -178, 88, 3, 9], [-2, -160, 4, 4, 8], [-26, -196, 0, 2, 8]] as const).map(([x, z, yaw, rows, count], i) => put(`tfind${i}`, 'ephesus_blocks', [x, z], yaw, { rows, count, kind: i === 1 ? 'drums' : 'mix', seed: 3 + i })),
  put('board6', 'ephesus_board', [15.4, -196], 90, { seed: 1 }), put('board7', 'ephesus_board', [30, -181], 90, { seed: 2 }), put('rope6', 'ephesus_rope', [29.5, -150], 90, { count: 9, spacing: 2.4, seed: 1 }),
];

/** The watch tower of the city wall on the western hill, called the Prison of Saint Paul. */
const prison: ObjectDef[] = [...run('prison', [[-300, 162], [-286, 165], [-289, 179], [-303, 176], [-300, 162]], (i) => ({ kind: 'ashlar', height: 8.5 - (i % 2) * 1.4, thick: 1.4, door: i === 0 ? 2 : 0, ruin: 1.6 }), 14), ...run('citywall', [[-289, 179], [-252, 214], [-200, 236], [-150, 240]], (i) => (i % 6 === 4 ? null : { kind: 'ashlar', height: i % 3 ? 2.8 : 3.8, thick: 1.8, ruin: 1.4 }))];

// ───────── people, flowers, the pilots

/** Small parties that look at something: x, z, number, height above the map or null for the ground, where they look (x, z). None stands in the way of a line. */
const PARTIES: [number, number, number, number | null, number, number][] = [
  [-9.4, 74.8, 3, COURT + 0.03, -17, 66], [-7.2, 59.2, 2, COURT + 0.03, -17, 66], [18.6, 73, 4, COURT + 2.17, -17, 66], [15, 82, 2, COURT + 2.17, 20, 80],
  [88, 118.6, 3, null, 93, 121], [48, 98.4, 2, null, 44, 110], [112, 134.8, 4, null, 151, 154], [140, 151.6, 3, null, 151, 154], [84, 131.6, 3, null, 60, 150], [186, 189.6, 3, null, 211, 201], [222, 199.5, 2, null, 211, 201],
  [26, 4, 2, null, 24, -40], [21, -96, 3, null, 57, -168], [18, -190, 5, null, 57, -168], [-60, -205, 3, null, 57, -190], [-128, -214, 2, null, -250, -213],
];
const people: ObjectDef[] = PARTIES.flatMap(([x, z, n, y, lx, lz], i) => { const rnd = dice(i + 50); return row(n, (j): ObjectDef => {
  const a = (j / n) * 6.28 + rnd() * 1.4, q = 0.55 + 0.5 * rnd(), px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q, params = { look: (i * 5 + j * 7) % 32, pose: ['stand', 'phone', 'stand', 'walk'][(i + j) % 4]! }, yaw = facing(lx - px, lz - pz) + (rnd() - 0.5) * 80;
  return y === null ? put(`man${i}_${j}`, 'ephesus_visitor', [px, pz], yaw, params, 0.13) : fix(`man${i}_${j}`, 'ephesus_visitor', [px, y, pz], yaw, params);
}); });
const poppies: ObjectDef[] = [...([[21, 1], [36, -1], [52, -1], [57, -1], [64, -1], [106, -1], [118, 1], [150, 1], [172, -1], [196, 1], [232, -1]] as const).map(([d, e]): XZ => { const a = along(CURETES, d, e * 8.3); return [a.x, a.z]; }), ...([40, 66, 92, 128, 160, 190] as const).map((d, i): XZ => { const a = along(HARBOUR, d, i % 2 ? 9.8 : -9.8); return [a.x, a.z]; }),
  ...([[2, 84], [-2.6, 85], [7, 60], [-9, 38], [-26, 30], [-38, -8], [-67, -9], [-57, -20], [-80, 12], [-30, -30], [14, -178], [-14, -166], [9, -199], [31, 40], [30.6, -40], [-12, 8], [-14, 22], [-78, -40], [-50, -44]] as XZ[])]
  .map((at, i) => put(`poppy${i}`, 'ephesus_poppies', at, i * 47, { radius: i % 3 ? 1.8 : 2.4, count: i % 3 ? 40 : 60, seed: 1 + (i % 4) }));

const down = along(CURETES, 41), slope = (Math.atan2(along(CURETES, 42).y - along(CURETES, 40).y, 2) * 180) / Math.PI, SPAWN_YAW = facing(LIB[0] - SPAWN[0], LIB[1] - SPAWN[1] + 3);
const START: XZ = [-66, -36], pilots: ObjectDef[] = [
  { id: 'pad', prefab: 'pad_launch', pos: [SPAWN[0], down.y + 0.015, SPAWN[1]], rot: [-slope, facing(-down.dx, -down.dz), 0], params: { diameter: 1.1, color: ORANGE, accent: INK } },
  put('g_start', 'finish_arch', START, facing(40, 34), { width: 7, height: 3.8, color: INK, accent: ORANGE }), put('podium', 'start_podium', [START[0] - 9, START[1] - 3.4], facing(40, 34), { count: 6, tilt: 30 }),
  put('g_square', 'gate_champ', [2, -201.4 + 14], facing(-30, -10), { color: BLUE, accent: WHITE, sponsor: 'nordprop', number: 2 }),
  put('g_reeds', 'pylon_air', [-128, -190], facing(-20, 30), { height: 6, color: RED, accent: WHITE, sponsor: 'signal9', side: 'left' }),
  put('g_field', 'gate_7x6', [-104, -132], facing(14, 60), { color: YELLOW, accent: INK, sponsor: 'kestrix', number: 3, raise: 0.8 }),
  put('tent', 'pilot_tent', [-92, -52], 40, { width: 4, depth: 3, color: ORANGE, accent: WHITE, sponsor: 'airmode', walls: 'back' }), put('tent2', 'pilot_tent', [-97.6, -48], 40, { width: 4, depth: 3, color: INK, accent: ORANGE, sponsor: 'kestrix', walls: 'back' }),
  put('race_gear', 'gear_table', [-86, -53], 30, { seed: 6 }), put('power', 'race_generator', [-101, -56], 20), put('sock', 'wind_sock', [-84, -60], 0, { height: 5, size: 1.4 }),
  put('flag0', 'flag_feather', [-48, -30], 150, { height: 4, color: ORANGE, accent: INK, sponsor: 'airmode' }), put('flag1', 'flag_feather', [-88, -150], 90, { height: 4, color: YELLOW, accent: INK, sponsor: 'kestrix' }),
];

// ───────── nature

const clear = [
  ...row(14, (i) => { const a = along(CURETES, 6 + i * 19); return { x: a.x, z: a.z, r: 12.5 }; }), ...row(13, (i) => { const a = along(MARBLE, i * 24); return { x: a.x, z: a.z, r: 11 }; }), ...row(12, (i) => { const a = along(HARBOUR, i * 24); return { x: a.x, z: a.z, r: 13.6 }; }),
  { x: LIB[0] - 6, z: LIB[1], r: 21 }, { x: THEATRE[0], z: THEATRE[1], r: 78 }, { x: GATE[0], z: GATE[1], r: 12 }, { x: HADRIAN[0], z: HADRIAN[1], r: 9 }, { x: 103, z: 92, r: 17 }, { x: FOUNTAIN[0], z: FOUNTAIN[1], r: 11 }, { x: MEMMIUS[0], z: MEMMIUS[1], r: 9 },
  ...row(4, (i) => ({ x: ROOF.at[0] + (i % 2 ? 14 : -14), z: ROOF.at[1] + (i < 2 ? -20 : 20), r: 30 })), { x: ROOF.at[0], z: ROOF.at[1], r: 32 }, ...row(5, (i) => ({ x: 2, z: -228 - i * 20, r: 17 })), { x: RIDGE[0], z: RIDGE[1], r: 9 }, { x: START[0] - 8, z: START[1] - 6, r: 16 }, { x: -96, z: -52, r: 12 }, { x: -168, z: 62, r: 13 }, { x: -160, z: -280, r: 26 }, { x: -106, z: -140, r: 13 }, { x: -101, z: -118, r: 11 }, { x: -96, z: -100, r: 11 }, { x: -128, z: -190, r: 11 },
];
const trees = (prefab: string, n: number, height: number, weight = 1): ScatterDef['items'] => row(n, (i) => ({ prefab, weight, params: { variant: i + 1, height } }));
const boulders = (size: number, n = 3): ScatterDef['items'] => row(n, (i) => ({ prefab: 'rock_cluster', params: { variant: i + 1, kind: 'limestone', size: size * (0.7 + 0.35 * i), count: 3 + i * 2 } }));
const maquis: ScatterDef['items'] = row(6, (i) => ({ prefab: 'ephesus_maquis', params: { seed: i + 1 } }));
const rect = (x: number, z: number, hx: number, hz: number, rot = 0): ScatterDef['area'] => ({ shape: 'rect', x, z, hx, hz, rot });
const scatter: ScatterDef[] = [
  // Pines: the grove north of Harbour Street, both hills
  { items: trees('tree_redpine', 3, 13), count: 74, seed: 3, area: rect(-86, -264, 52, 42), min_distance: 5.5, scale: [0.75, 1.25], cluster: 0.35, sink: 0.15, exclude: clear },
  { items: trees('tree_redpine', 3, 11), count: 230, seed: 4, area: rect(230, -80, 130, 250), slope_max: 34, height: [22, 130], min_distance: 4.2, scale: [0.7, 1.35], cluster: 0.9, sink: 0.2, exclude: clear },
  { items: trees('tree_redpine', 3, 11), count: 270, seed: 5, area: rect(-70, 240, 300, 120), slope_max: 34, height: [14, 170], min_distance: 4.2, scale: [0.7, 1.35], cluster: 0.9, sink: 0.2, exclude: clear },
  // Cypresses beside the old ways and above the houses
  { items: row(3, (i) => ({ prefab: 'tree_cypress', params: { variant: i + 1, height: 13 } })), count: 30, seed: 6, area: { shape: 'path', points: [[-150, 104], [-60, 100], [-36, 98], [12, 108]], width: 20 }, min_distance: 5, scale: [0.6, 1], sink: 0.15, exclude: clear },
  { items: row(3, (i) => ({ prefab: 'tree_cypress', params: { variant: i + 1, height: 13 } })), count: 18, seed: 16, area: { shape: 'path', points: [[90, 82], [58, 66], [48, 20], [44, -40]], width: 14 }, min_distance: 6, scale: [0.6, 1], sink: 0.15, exclude: clear },
  // Olives and figs in the plain
  { items: [...trees('tree_olive', 3, 5.5), ...trees('tree_oak', 2, 7, 0.4)], count: 120, seed: 7, area: rect(-70, -140, 86, 46), min_distance: 6.5, scale: [0.7, 1.15], cluster: 0.5, sink: 0.1, exclude: [...clear, { x: -50, z: -110, r: 14 }, { x: -72, z: -90, r: 12 }, { x: -10, z: -140, r: 13 }, { x: -10, z: -115, r: 12 }] },
  { items: trees('tree_olive', 3, 5.5), count: 150, seed: 8, area: rect(-230, -10, 90, 130), height: [1.6, 30], slope_max: 30, min_distance: 7, scale: [0.7, 1.2], cluster: 0.4, sink: 0.1, exclude: clear },
  { items: [...trees('tree_olive', 3, 5, 1), ...trees('bush_a', 3, 2.2, 1.4), ...trees('tree_oak', 2, 7, 0.4)], count: 120, seed: 9, area: rect(70, 40, 40, 60), min_distance: 4.5, scale: [0.7, 1.2], cluster: 0.6, sink: 0.12, exclude: clear },
  { items: [...trees('tree_olive', 3, 6), ...trees('tree_oak', 3, 8, 0.6), ...trees('tree_redpine', 3, 11, 0.6)], count: 130, seed: 10, area: rect(-150, -350, 220, 50), height: [1.4, 30], slope_max: 30, min_distance: 6, scale: [0.7, 1.2], cluster: 0.5, sink: 0.12, exclude: clear },
  { items: [...trees('tree_olive', 3, 6), ...trees('tree_redpine', 3, 11, 0.6)], count: 70, seed: 17, area: rect(320, 270, 70, 60), slope_max: 30, min_distance: 6, scale: [0.7, 1.2], cluster: 0.5, sink: 0.12, exclude: clear },
  // Maquis on the slopes, most of it in patches, thistles and thorn between the walls
  { items: maquis, count: 430, seed: 31, area: rect(215, -60, 160, 280), slope_max: 44, height: [9, 150], min_distance: 5.5, scale: [0.7, 1.6], cluster: 0.55, align: 1, sink: 0.12, exclude: clear },
  { items: [...trees('bush_dry', 3, 0.9), ...trees('bush_b', 3, 2.6, 1.3), ...trees('bush_a', 3, 2.2, 1.1)], count: 230, seed: 11, area: rect(210, -60, 150, 270), slope_max: 42, height: [9, 140], min_distance: 2.4, scale: [0.6, 1.5], cluster: 0.75, sink: 0.05, exclude: clear },
  { items: maquis, count: 430, seed: 32, area: rect(-20, 225, 340, 140), slope_max: 44, height: [9, 190], min_distance: 5.5, scale: [0.7, 1.6], cluster: 0.55, align: 1, sink: 0.12, exclude: clear },
  { items: [...trees('bush_dry', 3, 0.9), ...trees('bush_b', 3, 2.6, 1.3), ...trees('bush_a', 3, 2.2, 1.1)], count: 230, seed: 12, area: rect(-20, 220, 330, 130), slope_max: 42, height: [9, 180], min_distance: 2.4, scale: [0.6, 1.5], cluster: 0.75, sink: 0.05, exclude: clear },
  { items: [...trees('bush_dry', 3, 0.8), ...trees('bush_a', 3, 1.3, 0.6), ...trees('bush_flower', 2, 1.4, 0.4)], count: 230, seed: 13, area: rect(-60, -120, 200, 170), height: [1.2, 12], min_distance: 2.6, scale: [0.5, 1.3], cluster: 0.8, exclude: clear },
  { items: boulders(1.2), count: 260, seed: 14, area: { shape: 'circle', x: 60, z: 20, r: 360 }, height: [12, 160], slope_max: 48, min_distance: 5, scale: [0.6, 1.9], cluster: 0.7, align: 0.5, sink: 0.35, exclude: clear },
];

// ───────── courses

const point = (pos: Vec3, dx: number, dz: number, w: number, h: number, kind: 'checkpoint' | 'gate' | 'dive' | 'finish' = 'checkpoint') => ({ pos, rot: [0, facing(dx, dz), 0] as Vec3, size: [w, h] as [number, number], kind });
const on = (r: Bend[], s: number, up: number, w: number, h: number, back = false) => { const a = along(r, s); return point([a.x, a.y + up, a.z], back ? -a.dx : a.dx, back ? -a.dz : a.dz, w, h); };

const celsus: CourseDef = {
  id: 'celsus', name: L('Down to the Library', 'Kuretler inişi'), kind: 'sprint', laps: 1, drone: 'vanta-5-freestyle', medals: { bronze: 46.5, silver: 35, gold: 28.9, author: 25.8 },
  gates: [
    { object: 'hercules' }, on(CURETES, 150, 2.6, 7, 5, true), on(CURETES, 82, 2.4, 7, 5, true), on(CURETES, 16, 2.6, 8, 6, true),
    { object: 'library', opening: 1 }, point([-32.5, 19.8, 66.4], -20, -1, 14, 8), point([-58, 12, 22], 6, -30, 16, 12), point([-22, 10, -100], 6, -40, 14, 9),
    point([30, 11, -168], 30, 0, 14, 9), point([90, 24, -168], 30, 13, 16, 12), point([136, 45, -168], 30, 12, 18, 12, 'finish'),
  ],
};
const lap: CourseDef = {
  id: 'agora', name: L('Agora Grand Prix', 'Agora Grand Prix'), kind: 'race', laps: 3, drone: 'race-5', medals: { bronze: 125.5, silver: 94.5, gold: 78.1, author: 69.8 },
  gates: [
    { object: 'g_start' }, { object: 'gate', opening: 0, both: true }, point([22, 13.2, 76], 26, -10, 12, 8), on(MARBLE, 150, 2.8, 8, 6), on(MARBLE, 262, 3, 9, 6),
    { object: 'g_square' }, on(HARBOUR, 100, 2.8, 11, 6), { object: 'g_reeds', kind: 'flag' }, { object: 'g_field' }, point([-93, 9, -82], 8, 40, 9, 7),
  ],
};
const pion: CourseDef = {
  id: 'pion', name: L('Mount Pion dive', 'Panayır Dağı dalışı'), kind: 'freestyle_line', laps: 1, drone: 'vanta-5-freestyle', medals: { bronze: 54.5, silver: 41, gold: 33.7, author: 30.1 },
  gates: [
    point([128, 47, -180], -30, 10, 18, 12), point([92, 27, -168], -30, 0, 14, 10), { object: 'theatre', opening: 2 }, point([10, 9, -200], -30, -10, 14, 9), on(HARBOUR, 130, 2.6, 11, 6), { object: 'harbour_gate', opening: 2, both: true }, point([-276, 9, -262], 10, -30, 18, 12), point([-206, 9, -318], 30, -4, 18, 12), point([-70, 9, -340], 30, 0, 16, 10),
    { object: 'gym3', opening: 1, both: true }, { object: 'gym0', opening: 1, both: true }, { ...on(HARBOUR, 26, 3.4, 11, 7), kind: 'finish' as const },
  ],
};

const map: MapDef = {
  version: 1, id: 'ephesus', name: L('Ephesus', 'Efes'), author: 'Airmode',
  blurb: L('Down polished marble at ankle height, through the doors of the Library of Celsus, up the rows of the Great Theatre. Its harbour street had lamps at night when hardly any other city knew street lighting.', 'Cilalı mermerin üstünde bilek hizasında in, Celsus Kütüphanesi\'nin kapısından geç, Büyük Tiyatro\'nun basamaklarından göğe çık. Liman Caddesi geceleri kandillerle aydınlatılırdı; o çağda sokakları aydınlatılan şehir pek azdı.'),
  category: 'cinematic', scale: 'large', difficulty: 3, tags: ['turkiye', 'ruins', 'dive', 'gaps', 'surf', 'race'], drone: 'vanta-5-freestyle',
  env: {
    // Morning: the front of the Library faces east and has the sun only before noon
    sky: 'clear_morning', sky_rotation: 0, exposure: 0.6, fog: { density: 0.0014, height_falloff: 0.01, base_y: 4 },
    grade: { contrast: 1.06, saturation: 1.06, temperature: 0.06 }, bloom: 0.35, wind: { x: 1.2, z: 0.6, turbulence: 0.25, gust: 0.25 }, temperature_c: 31, ambience: ['meadow', 'wind'],
  },
  terrain: {
    size: SIZE, resolution: 1025, horizon: 'hills', country: 'dry', ops: OPS, sculpt: sculpt(), grass: { density: 0.5, height: 0.2, dry: 0.7 },
    layers: [
      { texture: 'withered_grass', albedo: '#a08a58', grass: 1, cover: 'dry' },
      { texture: 'leafy_grass', mask: 'noise', noise: 0.8, slope: [0, 1, 16, 26], albedo: '#7a7a42', grass: 1, cover: 'meadow' },
      { texture: 'dry_ground_rocks', slope: [16, 26, 90, 91], noise: 0.7, albedo: '#a48d68', material: 'dirt', grass: 0.37, cover: 'dry' },
      { texture: 'gravel_floor', mask: 'path', noise: 0.6, albedo: '#b7a27e', material: 'dirt' },
      { texture: 'rock_face_03', slope: [40, 50, 90, 91], noise: 0.5, scale: 5, albedo: '#a39c8e', material: 'rock' },
      { texture: 'mud_cracked_dry_03', height: [-60, -59, 0.9, 1.6], noise: 0.4, albedo: '#6d6248', material: 'dirt', grass: 1, cover: 'reeds' },
    ],
  },
  water: { y: 0.3, kind: 'lake', wave: 0.06, clarity: 0.7, color: '#39452f', bounds: { x: -372, z: -196, hx: 122, hz: 134 } },
  objects: [...monuments, ...streets, ...curetes, ...marbleRoad, ...agora, ...theatreSquare, ...people, ...poppies, ...pilots, ...prison],
  scatter,
  spawns: [
    { pos: [SPAWN[0], 0.3, SPAWN[1]], yaw: SPAWN_YAW, snap: true },
    { pos: [START[0] - 9, 0.6, START[1] - 3.4], yaw: facing(40, 34), snap: true },
    { pos: [RIDGE[0], 0.15, RIDGE[1]], yaw: facing(-60, 26), snap: true },
    { pos: [along(CURETES, 246).x, 0.3, along(CURETES, 246).z], yaw: facing(HERCULES[0] - along(CURETES, 246).x, HERCULES[1] - along(CURETES, 246).z), snap: true },
  ],
  courses: [celsus, lap, pion],
  spots: [
    { name: L('Library of Celsus', 'Celsus Kütüphanesi'), pos: [16, 14, 74], yaw: facing(-33, -8), pitch: 6 },
    { name: L('Gate of the freed slaves', 'Azatlı kölelerin kapısı'), pos: [-8, 11, 71], yaw: facing(4, -20), pitch: 2 },
    { name: L('Temple of Hadrian', 'Hadrian Tapınağı'), pos: [101, 20, 134], yaw: facing(-8, -14), pitch: 2 },
    { name: L('Great Theatre, 25,000 seats', '25 bin kişilik Büyük Tiyatro'), pos: [30, 15, -168], yaw: facing(1, 0), pitch: 4 },
    { name: L('Harbour Street', 'Liman Caddesi'), pos: [20, 13, -209], yaw: facing(-1, 0), pitch: -5 },
    { name: L('Above the theatre', 'Tiyatronun tepesi'), pos: [138, 50, -160], yaw: facing(-60, -12), pitch: -16 },
    { name: L('The silted harbour', 'Alüvyonla dolan liman'), pos: [-262, 9, -190], yaw: facing(60, -14), pitch: 0 },
  ],
  bounds: { radius: 385, ceiling: 170 },
  probe: { min: [-38, 5, 40], max: [40, 34, 116], cell: 5.5 },
  thumb: { pos: [7, 12.8, 71.5], yaw: facing(-24, -7.5), pitch: 8, fov: 66 },
};
export default map;
