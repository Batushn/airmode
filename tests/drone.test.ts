import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { DroneConfig, PartKind, Vec3 } from '../src/core/types';
import { checkCompatibility, droneStats, estimateThrust, priceOf } from '../src/drone/compat';
import { computeLayout, type MassItem } from '../src/drone/layout';
import { inertia, toSimParams } from '../src/drone/physics';
import { PARTS, SPECS, hasPart, part, type BatterySpec, type EscSpec, type FrameSpec, type MotorSpec, type PropSpec } from '../src/drone/parts/index';
import { PRESETS } from '../src/drone/presets';
import { bellColor } from '../src/drone/model/power';
import { cut, circle, fill, outline, rbox, union } from '../src/drone/model/sdf';
import { P, PARAM_COUNT, PARAM_DEFS, S, I } from '../src/sim/gen';
import { instantiate } from '../src/sim/wasm';

const of = <T>(kind: PartKind): T[] => SPECS.filter((p) => p.kind === kind) as unknown as T[];
const preset = (id: string): DroneConfig => structuredClone(PRESETS.find((p) => p.id === id)!);
const swap = (id: string, parts: Partial<DroneConfig['parts']>, rest: Partial<DroneConfig> = {}): DroneConfig => { const c = preset(id); return { ...c, ...rest, parts: { ...c.parts, ...parts } }; };
const texts = (c: DroneConfig, level: 'error' | 'warn') => checkCompatibility(c).filter((i) => i.level === level).map((i) => i.text.en).join(' | ');

describe('parts', () => {
  it('has the promised variety', () => {
    const want: Record<PartKind, number> = { frame: 26, motor: 45, prop: 40, battery: 40, esc: 14, fc: 12, camera: 14, vtx: 12, antenna: 8, receiver: 10, extra: 12 };
    for (const [k, n] of Object.entries(want)) expect(of(k as PartKind).length, k).toBeGreaterThanOrEqual(n);
    expect(new Set(PARTS.map((p) => p.id)).size).toBe(PARTS.length);
    expect(hasPart('vanta-5')).toBe(true);
    expect(() => part('nope')).toThrow(/nope/);
  });
  it('is described in both languages with plausible numbers', () => {
    for (const p of PARTS) {
      expect(p.blurb.en.length, p.id).toBeGreaterThan(10); expect(p.blurb.tr.length, p.id).toBeGreaterThan(10); expect(p.blurb.en, p.id).not.toBe(p.blurb.tr);
      expect(p.mass_g, p.id).toBeGreaterThanOrEqual(0); expect(p.price_usd, p.id).toBeGreaterThan(0); expect(p.price_usd, p.id).toBeLessThan(700);
      expect(p.specs.length, p.id).toBeGreaterThan(0);
      for (const [label, value] of p.specs) { expect(label.en && label.tr && value, p.id).toBeTruthy(); }
    }
  });
  it('keeps the physics of motors consistent', () => {
    for (const m of of<MotorSpec>('motor')) {
      const kt = 60 / (2 * Math.PI * m.kv), km = kt / Math.sqrt(m.r_ohm);
      // Motor constant grows with the copper: about 3e-4 for a 0802, 4e-2 for a 3115.
      expect(km, m.id).toBeGreaterThan(1e-4); expect(km, m.id).toBeLessThan(0.08);
      // Friction and iron losses weigh more the smaller the motor is: a 0702 idles at a fifth of its rating.
      expect(m.i0_a, m.id).toBeLessThan(m.i_max_a * (m.mass_g < 4 ? 0.22 : 0.12));
      // Full pack at no load stays below what bearings and ESC firmware take.
      expect(m.kv * m.cells[1] * 4.2, m.id).toBeLessThan(130_000);
    }
  });
  it('sizes batteries like real packs', () => {
    for (const b of of<BatterySpec>('battery')) {
      const wh = b.cells * b.capacity_mah * 1e-3 * 3.7, density = wh / (b.mass_g * 1e-3), volume = b.size_mm[0] * b.size_mm[1] * b.size_mm[2] * 1e-3;
      expect(density, b.id).toBeGreaterThan(b.chem === 'liion' ? 170 : 85); expect(density, b.id).toBeLessThan(b.chem === 'liion' ? 280 : 200);
      expect(b.mass_g / volume, b.id).toBeGreaterThan(1.1); expect(b.mass_g / volume, b.id).toBeLessThan(3.2);
    }
  });
});

describe('presets', () => {
  const mass: Record<string, [number, number]> = {
    'vanta-5-freestyle': [620, 780], 'bando-4s': [560, 780], 'race-5': [430, 560], 'spec-race': [460, 620], 'cinewhoop-3': [300, 480], 'whoop-65': [25, 30], 'whoop-75': [38, 55], 'toothpick-3': [100, 170],
    'cine-35': [260, 400], 'poyraz-6': [700, 950], 'longrange-7': [1100, 1500], 'punch-8s': [1000, 1500], 'lifter-10': [1800, 2900], 'trainer-5': [520, 760],
  };
  it('are the documented fourteen and weigh what such builds weigh', () => {
    expect(PRESETS.map((p) => p.id).sort()).toEqual(Object.keys(mass).sort());
    expect(PRESETS[0].id).toBe('vanta-5-freestyle');
    for (const p of PRESETS) { const g = computeLayout(p).mass, [lo, hi] = mass[p.id]; expect(g, p.id).toBeGreaterThanOrEqual(lo); expect(g, p.id).toBeLessThanOrEqual(hi); }
  });
  it('fit together without a single complaint', () => {
    for (const p of PRESETS) expect(checkCompatibility(p).map((i) => `${i.level}: ${i.text.en}`), p.id).toEqual([]);
  });
  it('only tune parameters that exist, inside their range', () => {
    for (const p of PRESETS) for (const [k, v] of Object.entries(p.tune)) {
      expect(k in P, `${p.id} ${k}`).toBe(true);
      const d = PARAM_DEFS[P[k as keyof typeof P]];
      expect(v, `${p.id} ${k}`).toBeGreaterThanOrEqual(d.min); expect(v, `${p.id} ${k}`).toBeLessThanOrEqual(d.max);
    }
  });
});

describe('physics parameters', () => {
  const lump = (mass: number, pos: Vec3, size: Vec3): MassItem => ({ kind: 'extra', name: 'lump', mass, pos, size, shape: 'box' });
  it('computes the inertia of simple bodies', () => {
    const [ix, iy, iz] = inertia([lump(12, [0, 0, 0], [10, 20, 30])], [0, 0, 0]);
    expect(ix).toBeCloseTo((400 + 900) * 1e-9, 12); expect(iy).toBeCloseTo((100 + 900) * 1e-9, 12); expect(iz).toBeCloseTo((100 + 400) * 1e-9, 12);
    const far = inertia([lump(5, [100, 0, 0], [0, 0, 0])], [0, 0, 0]);
    expect(far[0]).toBe(0); expect(far[1]).toBeCloseTo(5e-5, 10); expect(far[2]).toBeCloseTo(5e-5, 10);
  });
  it('fills the whole block with finite values in range for every preset', () => {
    for (const p of PRESETS) {
      const q = toSimParams(p);
      expect(q.length).toBe(PARAM_COUNT);
      for (const d of PARAM_DEFS) { expect(Number.isFinite(q[d.index]), `${p.id} ${d.key}`).toBe(true); expect(q[d.index]).toBeGreaterThanOrEqual(Math.fround(d.min)); expect(q[d.index]).toBeLessThanOrEqual(Math.fround(d.max)); }
      const [pitch, yaw, roll] = [q[P['veh.i_pitch']], q[P['veh.i_yaw']], q[P['veh.i_roll']]];
      // A flat cross: yaw is the largest, and never more than the sum of the other two.
      expect(yaw, p.id).toBeGreaterThan(Math.max(pitch, roll)); expect(yaw, p.id).toBeLessThan(pitch + roll);
      // Radius of gyration in units of the motor distance
      const arm = Math.hypot(q[P['veh.m1_x']], q[P['veh.m1_z']]), k = Math.sqrt(yaw / q[P['veh.mass']]) / arm;
      expect(k, p.id).toBeGreaterThan(0.4); expect(k, p.id).toBeLessThan(0.95);
    }
  });
  it('puts the motors in Betaflight order', () => {
    const q = toSimParams(preset('vanta-5-freestyle')), at = (i: 0 | 1 | 2 | 3) => [Math.sign(q[P[`veh.m${i}_x`]]), Math.sign(q[P[`veh.m${i}_z`]])];
    expect([at(0), at(1), at(2), at(3)]).toEqual([[1, 1], [1, -1], [-1, 1], [-1, -1]]);
  });
  it('moves the centre of gravity with the battery and applies overrides last', () => {
    const a = preset('vanta-5-freestyle'), b = { ...a, battery_offset_mm: [20, 0] as [number, number] };
    expect(computeLayout(b).cg[2]).toBeGreaterThan(computeLayout(a).cg[2] + 3);
    expect(toSimParams({ ...a, overrides: { 'veh.mass': 0.9 } })[P['veh.mass']]).toBeCloseTo(0.9);
    expect(toSimParams({ ...a, tune: { ...a.tune, 'fc.p_roll': 77 } })[P['fc.p_roll']]).toBe(77);
  });
  it('makes ducts and blades matter', () => {
    const whoop = toSimParams(preset('whoop-65')), five = toSimParams(preset('vanta-5-freestyle'));
    expect(whoop[P['prop.duct']]).toBeGreaterThan(0.2); expect(whoop[P['prop.duct']]).toBeLessThan(0.5); expect(whoop[P['col.guards']]).toBe(1); expect(five[P['prop.duct']]).toBe(0);
    expect(toSimParams(swap('vanta-5-freestyle', { prop: 'cutlas-5040-4' }))[P['prop.j']]).toBeGreaterThan(five[P['prop.j']]);
  });
});

describe('compatibility', () => {
  const heavy = of<PropSpec>('prop').find((p) => p.diameter_in === 7)!.id;
  it.each([
    ['prop too big', swap('vanta-5-freestyle', { prop: heavy }), 'error', /prop|7/i],
    ['voltage', swap('bando-4s', { battery: 'volkan-8s-2200' }), 'error', /8S|cell|volt/i],
    ['ESC current', swap('lifter-10', { esc: 'nodewerk-4in1-45' }), 'error', /ESC/],
    ['thrust', swap('whoop-65', { battery: 'okul-4s-1500' }), 'error', /./],
    ['motor mount', swap('vanta-5-freestyle', { motor: 'pirpir-0802-25000' }), 'error', /mount|bolt|hole/i],
    ['stack', swap('whoop-65', { fc: 'kuvars-f7-pro' }), 'error', /mm|stack|board/i],
    ['video system', swap('vanta-5-freestyle', { camera: 'kivilcim-micro' }), 'error', /video|system/i],
    ['balance', swap('vanta-5-freestyle', {}, { battery_offset_mm: [45, 0] }), 'warn', /tail heavy|hangs/i],
    ['unknown part', swap('vanta-5-freestyle', { motor: 'gone' }), 'error', /gone/],
  ] as const)('reports %s', (_n, c, level, re) => { expect(texts(c, level)).toMatch(re); });
  it('speaks Turkish too', () => { for (const i of checkCompatibility(swap('vanta-5-freestyle', { prop: heavy }))) { expect(i.text.tr.length).toBeGreaterThan(10); expect(i.text.tr).not.toBe(i.text.en); } });
  it('never throws, whatever the garage puts together', () => {
    const pick = <T,>(a: T[], i: number): T => a[i % a.length];
    const [frames, motors, props, packs, escs] = [of<FrameSpec>('frame'), of<MotorSpec>('motor'), of<PropSpec>('prop'), of<BatterySpec>('battery'), of<EscSpec>('esc')];
    for (let i = 0; i < 400; i++) {
      const c = swap('vanta-5-freestyle', { frame: pick(frames, i).id, motor: pick(motors, i * 7).id, prop: pick(props, i * 11).id, battery: pick(packs, i * 13).id, esc: pick(escs, i * 5).id }), t = estimateThrust(computeLayout(c)), q = toSimParams(c);
      expect(Number.isFinite(t.thrust_g) && t.thrust_g > 0 && t.current_a > 0).toBe(true);
      expect(q.every(Number.isFinite)).toBe(true);
      checkCompatibility(c);
    }
  });
  it('adds up the price', () => { expect(priceOf(preset('vanta-5-freestyle'))).toBeGreaterThan(350); expect(priceOf(preset('whoop-65'))).toBeLessThan(260); });
});

describe('appearance', () => {
  it('keeps the bell of the maker with the default black and anodises it otherwise', () => {
    const c = structuredClone(PRESETS.find((p) => p.id === 'race-5')!), stock = part<MotorSpec>(c.parts.motor).design.bell_color;
    c.appearance.motor_color = '#17181b'; expect(bellColor(computeLayout(c))).toBe(stock);
    c.appearance.motor_color = '#B02A30'; expect(bellColor(computeLayout(c))).toBe('#b02a30');
  });
});

describe('outlines', () => {
  it('traces an area with holes', () => {
    const f = cut(union(2, rbox(0, 0, 30, 10, 3), circle(30, 0, 14)), circle(-10, 0, 4), circle(30, 0, 5)), s = fill(f, outline(f, [-32, -16, 46, 16], 0.34), 0.02);
    expect(s.loops.length).toBe(3);
    const pts = s.loops.flatMap((l) => Array.from({ length: l.n }, (_, i) => [l.pts[i * 2], l.pts[i * 2 + 1]]));
    for (const [x, z] of pts) expect(Math.abs(f(x, z))).toBeLessThan(0.02);
    let area = 0;
    for (let i = 0; i < s.tris.length; i += 3) { const [a, b, c] = [pts[s.tris[i]], pts[s.tris[i + 1]], pts[s.tris[i + 2]]]; area += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2; }
    let want = 0; for (let x = -32; x < 46; x += 0.1) for (let z = -16; z < 16; z += 0.1) if (f(x, z) < 0) want += 0.01;
    expect(area).toBeGreaterThan(want * 0.99); expect(area).toBeLessThan(want * 1.01);
  });
});

const WASM = new URL('../public/airmode_sim.wasm', import.meta.url);
describe.skipIf(!existsSync(WASM))('in the simulator', async () => {
  const sim = await instantiate(await WebAssembly.compile(readFileSync(WASM)));
  it('estimates thrust and current close to the real model', () => {
    for (const p of PRESETS) {
      const e = estimateThrust(computeLayout(p)), b = sim.bench(toSimParams(p), 1, true);
      expect(e.thrust_g / b.thrust_g, p.id).toBeGreaterThan(0.82); expect(e.thrust_g / b.thrust_g, p.id).toBeLessThan(1.2);
      expect(e.current_a / b.current_a, p.id).toBeGreaterThan(0.8); expect(e.current_a / b.current_a, p.id).toBeLessThan(1.25);
    }
  });
  it('gives garage numbers a pilot would believe', () => {
    const s = droneStats(preset('vanta-5-freestyle'), sim.performance(toSimParams(preset('vanta-5-freestyle'))));
    expect(s.thrust_to_weight).toBeGreaterThan(8); expect(s.thrust_to_weight).toBeLessThan(13); expect(s.hover_time_s / 60).toBeGreaterThan(7); expect(s.hover_time_s / 60).toBeLessThan(16); expect(s.issues).toEqual([]);
  });
  // Craft whose top speed a maker or a reviewer names, rebuilt from the nearest parts: base preset, parts, all up weight, kv, [prop inch, pitch, blades, fitted chord mm].
  // Sources in docs/PHYSICS.md, section 10. Each build differs a little from the real one, so the average is the sharp test.
  type Prop = [number, number, number, number];
  const published: [string, number, string, Partial<DroneConfig['parts']>, number, number, Prop | null][] = [
    ['5 inch, 698 g', 165, 'vanta-5-freestyle', { extras: ['gps-m10'], battery: 'kor-6s-1050' }, 698, 1960, null],
    ['5 inch, 697 g', 150, 'vanta-5-freestyle', { motor: 'ferrox-2306_5-1750', extras: ['gps-m10'], battery: 'kor-6s-1050' }, 697, 1880, [5.1, 4, 3, 8.9]],
    ['3.5 inch, 473 g', 170, 'cine-35', { motor: 'zifir-2004-2900', battery: 'kor-6s-1050', prop: 'skarn-3528', esc: 'kuvars-aio-45a', extras: ['gps-m10'] }, 473, 2550, [3.6, 3, 3, 11]],
    ['3 inch, 273 g', 150, 'cine-35', { frame: 'halden-3-stout', motor: 'tulpar-1505-4300', battery: 'gridcell-4s-850', prop: 'skarn-3025', vtx: 'telgraf-air-lite-u', extras: [] }, 273, 4000, [3, 3, 3, 8.8]],
    ['3 inch cinewhoop, 426 g', 105, 'cinewhoop-3', { motor: 'tulpar-1507-2700', battery: 'kor-6s-1050', extras: [] }, 426, 2450, [2.95, 3, 3, 10.4]],
    ['3.5 inch cinewhoop, 583 g', 145, 'cinewhoop-3', { frame: 'atolye-35c', motor: 'zifir-2004-1750', battery: 'kor-6s-1050', prop: 'skarn-d90-5', esc: 'kuvars-aio-45a', extras: ['gps-m10'] }, 583, 2450, [3.54, 3, 3, 14.1]],
    ['75 mm whoop, 41 g', 85, 'whoop-75', { motor: 'ferrox-1102-22000', battery: 'kor-1s-450' }, 40.9, 22000, [1.8, 1.9, 3, 5.2]],
    ['65 mm whoop, 25 g', 60, 'whoop-65', { frame: 'moth-65-air', motor: 'pirpir-0702-23000', battery: 'kor-1s-300' }, 25.3, 23000, null],
    ['7 inch, 1450 g', 150, 'longrange-7', { motor: 'borea-2809-1250', battery: 'volkan-6s-4000', prop: 'skarn-7037', extras: ['gps-m10'] }, 1450, 900, [7, 4.5, 3, 18.5]],
    ['7.5 inch, 1621 g', 140, 'longrange-7', { motor: 'borea-2809-1250', battery: 'volkan-6s-4000', extras: ['gps-m10'] }, 1621, 1250, [7.5, 3.7, 3, 19]],
  ];
  it('is as fast as craft whose top speed is known', () => {
    let sum = 0;
    for (const [name, kmh, base, parts, g, kv, prop] of published) {
      const c = swap(base, parts), m = part<MotorSpec>(c.parts.motor), q = toSimParams(c), k = g * 1e-3 / q[P['veh.mass']];
      // The same motor with another winding keeps its copper and its iron
      const over: Partial<Record<keyof typeof P, number>> = { 'motor.kv': kv, 'motor.r': q[P['motor.r']] * (m.kv / kv) ** 2, 'motor.i0': q[P['motor.i0']] * kv / m.kv };
      for (const a of ['veh.mass', 'veh.i_pitch', 'veh.i_yaw', 'veh.i_roll'] as const) over[a] = q[P[a]] * k;
      if (prop) Object.assign(over, { 'prop.diameter': prop[0] * 0.0254, 'prop.pitch': prop[1] * 0.0254, 'prop.blades': prop[2], 'prop.chord': prop[3] * 1e-3 });
      const r = sim.performance(toSimParams({ ...c, overrides: over })).max_speed_ms * 3.6 / kmh;
      expect(r, name).toBeGreaterThan(0.84); expect(r, name).toBeLessThan(1.17); sum += r / published.length;
    }
    expect(sum).toBeGreaterThan(0.96); expect(sum).toBeLessThan(1.05);
  });
  // Speed says how much a craft leans: logs of 5 inch craft show 26 m/s at 53 degrees, a 410 g cinewhoop is held to 25 degrees for 8 m/s.
  it.each([['vanta-5-freestyle', 45, 24, 28], ['vanta-5-freestyle', 25, 16.5, 20], ['cinewhoop-3', 25, 7.4, 9.6], ['whoop-65', 25, 5, 6.8]] as const)('%s leaned over by %d degrees flies at a real speed', (id, tilt, lo, hi) => {
    const q = toSimParams(preset(id)), DT = 1 / 1000, half = tilt * Math.PI / 360;
    for (const k of ['env.wind_x', 'env.wind_z', 'env.turbulence', 'env.gust', 'opt.battery'] as const) q[P[k]] = 0;
    sim.setWorld(null); sim.setParams(q); sim.reset([0, 1000, 0], [0, 0, 0, 1]);
    const s = () => sim.state, i = () => sim.input; i().fill(0); i()[I.link] = 1; i()[I.frozen] = 1;
    let int = sim.performance(q).hover_throttle;
    const wait = (sec: number) => { for (let t = 0; t < sec; t += DT) sim.step(DT); };
    wait(0.3); i()[I.arm] = 1; wait(0.8); expect(s()[S.armed]).toBeGreaterThan(0.5); i()[I.frozen] = 0;
    sim.teleport([0, 1000, 0], [-Math.sin(half), 0, 0, Math.cos(half)], [0, 0, -(lo + hi) / 2]);
    for (let t = 0; t < 7; t += DT) {
      const [x, y, z, w] = [s()[S.qx], s()[S.qy], s()[S.qz], s()[S.qw]], nose = Math.asin(Math.max(-1, Math.min(1, 2 * (y * z - w * x)))) * 180 / Math.PI;
      i()[I.pitch] = Math.max(-0.4, Math.min(0.4, (tilt - nose) * 0.05));
      const a = Math.max(-3, Math.min(3, 1000 - s()[S.py])) - s()[S.vy]; int = Math.max(0, Math.min(1, int + a * 0.3 * DT)); i()[I.throttle] = Math.max(0, Math.min(1, int + a * 0.08)); sim.step(DT);
    }
    expect(Math.abs(s()[S.vy])).toBeLessThan(0.3);
    const v = Math.hypot(s()[S.vx], s()[S.vz]); expect(v).toBeGreaterThan(lo); expect(v).toBeLessThan(hi);
  });
  it.each(PRESETS.map((p) => [p.id, p] as const))('%s hovers calmly, follows the stick and survives a throttle chop', (_id, p) => {
    const q = toSimParams(p), DT = 1 / 2000;
    for (const k of ['env.wind_x', 'env.wind_z', 'env.turbulence', 'env.gust'] as const) q[P[k]] = 0;
    sim.setWorld(null); sim.setParams(q); sim.reset([0, 200, 0], [0, 0, 0, 1]); sim.step(DT); sim.reset([0, 200, 0], [0, 0, 0, 1]);
    const s = sim.state, i = sim.input; i.fill(0); i[I.link] = 1; i[I.frozen] = 1;
    let int = 0.3;
    const run = (sec: number, throttle?: number, each?: (t: number) => void) => {
      for (let t = 0; t < sec; t += DT) {
        const a = Math.max(-3, Math.min(3, (200 - s[S.py]) * 1.5)) - s[S.vy]; int = Math.max(0, Math.min(1, int + a * 0.35 * DT));
        i[I.throttle] = throttle ?? Math.max(0, Math.min(1, int + a * 0.09)); each?.(t); sim.step(DT);
      }
    };
    run(0.3, 0); i[I.arm] = 1; run(0.8, 0); expect(s[S.armed]).toBeGreaterThan(0.5);
    i[I.frozen] = 0; i[I.mode] = 1; run(4); i[I.mode] = 0;
    let n = 0, g = 0; run(0.6, undefined, () => { n++; g += s[S.gyro_roll] ** 2 + s[S.gyro_pitch] ** 2; });
    expect(Math.sqrt(g / 2 / n)).toBeLessThan(1.5); expect(Math.abs(s[S.py] - 200)).toBeLessThan(3);
    // Half stick within 90 ms, the way a hand moves
    const target = sim.rateCurve(q, 0, 0.5); let peak = 0, err = 0, m = 0;
    run(0.4, undefined, (t) => { const u = Math.min(1, t / 0.09); i[I.roll] = 0.5 * u * u * (3 - 2 * u); peak = Math.max(peak, Math.abs(s[S.gyro_roll])); if (t > 0.25) { err += (s[S.gyro_roll] - s[S.sp_roll]) ** 2; m++; } });
    i[I.roll] = 0;
    expect(peak / Math.abs(target)).toBeGreaterThan(0.95); expect(peak / Math.abs(target)).toBeLessThan(1.15); expect(Math.sqrt(err / m) / Math.abs(target)).toBeLessThan(0.05);
    i[I.mode] = 1; run(1.5); i[I.mode] = 0; run(0.5, 1);
    let worst = 0; run(0.8, 0, () => { worst = Math.max(worst, Math.abs(s[S.gyro_roll]), Math.abs(s[S.gyro_pitch])); });
    expect(worst).toBeLessThan(120); expect(Math.max(s[S.mtemp0], s[S.mtemp1], s[S.mtemp2], s[S.mtemp3])).toBeLessThan(110);
  });
});
