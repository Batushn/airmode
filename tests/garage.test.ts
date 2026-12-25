import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, test } from 'vitest';
import { checkCompatibility, PRESETS, toSimParams } from '../src/drone';
import type { DroneConfig } from '../src/core/types';
import { instantiate, type Wasm } from '../src/sim/wasm';
import { PARAM_DEFS, P, type ParamKey } from '../src/sim/gen';
import { convertRate, maxOf, rateAt, type RawRate } from '../src/ui/garage/lib/rates';
import { applySliders, handOf, inferSliders, NEUTRAL, pidsOf } from '../src/ui/garage/lib/sliders';
import { parseCli, printCli } from '../src/ui/garage/lib/cli';
import { readShared, sanitize, shareCode } from '../src/ui/garage/lib/share';
import { findFix, issueKey, presentable } from '../src/ui/garage/lib/fix';
import { chain, delayOf, response } from '../src/ui/garage/lib/filters';
import { PARAMS } from '../src/ui/garage/lib/params';
import { applyStyle, STYLES } from '../src/ui/garage/lib/styles';
import { programme, runBench } from '../src/ui/garage/bench/run';

let sim: Wasm;
beforeAll(async () => { sim = await instantiate(await WebAssembly.compile(readFileSync(new URL('../public/airmode_sim.wasm', import.meta.url)))); });
const vanta = PRESETS[0];
const getter = (d: DroneConfig) => (k: ParamKey) => d.tune[k] ?? PARAM_DEFS[P[k]].def;

test('every flight controller, rate and receiver parameter has a text in both languages', () => {
  const missing = PARAM_DEFS.filter((d) => /^(fc|rates|rx)\./.test(d.key) && !PARAMS.has(d.key)).map((d) => d.key);
  expect(missing).toEqual([]);
  for (const p of PARAMS.values()) { expect(p.label.tr && p.label.en && p.help.tr && p.help.en).toBeTruthy(); if (p.options) expect(p.options.length).toBe(p.max - p.min + 1); }
});

describe('rates', () => {
  const samples: [number, RawRate][] = [[0, { rc: 100, super: 70, expo: 0 }], [0, { rc: 160, super: 62, expo: 30 }], [1, { rc: 37, super: 80, expo: 50 }], [2, { rc: 100, super: 70, expo: 20 }], [3, { rc: 7, super: 67, expo: 0 }], [3, { rc: 10, super: 90, expo: 54 }], [4, { rc: 100, super: 67, expo: 0 }], [4, { rc: 120, super: 85, expo: 30 }]];
  test('match the simulator', () => {
    const p = toSimParams(vanta);
    for (const [type, r] of samples) {
      p[P['rates.type']] = type; p[P['rates.rc_roll']] = r.rc; p[P['rates.super_roll']] = r.super; p[P['rates.expo_roll']] = r.expo;
      for (const c of [-1, -0.6, -0.2, 0, 0.1, 0.35, 0.5, 0.8, 1]) expect(rateAt(type, r, c), `type ${type} stick ${c}`).toBeCloseTo(sim.rateCurve(p, 0, c), 0);
    }
  });
  test('conversion keeps the feel', () => {
    for (const [type, r] of samples) for (let to = 0; to < 5; to++) {
      const c = convertRate(type, r, to), top = maxOf(type, r);
      expect(Math.abs(maxOf(to, c) - top) / top, `${type}->${to} end`).toBeLessThan(0.025);
      let worst = 0; for (let x = 0.05; x < 1; x += 0.05) worst = Math.max(worst, Math.abs(rateAt(to, c, x) - rateAt(type, r, x)) / top);
      expect(worst, `${type}->${to} ${JSON.stringify(r)} ${JSON.stringify(c)}`).toBeLessThan(0.11);
    }
  });
});

describe('sliders', () => {
  test('neutral sliders are the Betaflight defaults', () => {
    for (const [k, v] of Object.entries(pidsOf(NEUTRAL))) expect(v, k).toBe(PARAM_DEFS[P[k as ParamKey]].def);
  });
  test('positions can be read back', () => {
    const want = { ...NEUTRAL, pi: 120, d: 80, ff: 60, i: 90, pitch_pi: 110, pitch_d: 105, d_max: 50 }, t = pidsOf(want), got = inferSliders((k) => t[k] ?? PARAM_DEFS[P[k]].def);
    for (const k of ['pi', 'd', 'ff', 'i', 'pitch_pi', 'pitch_d'] as const) expect(Math.abs(got[k] - want[k]), k).toBeLessThanOrEqual(4);
  });
  test('gains set by hand keep their ratio', () => {
    const d = PRESETS.find((p) => p.id === 'cinewhoop-3')!, get = getter(d), s = inferSliders(get), hand = handOf(get, s);
    const same = applySliders(get, s, hand, 'pid'); for (const k of ['fc.p_yaw', 'fc.i_yaw', 'fc.p_roll', 'fc.d_max_roll'] as const) expect(Math.abs(same[k]! - get(k)), k).toBeLessThanOrEqual(1);
    const up = applySliders(get, { ...s, master: s.master * 1.2 }, hand, 'pid'); expect(up['fc.p_yaw']! / get('fc.p_yaw')).toBeCloseTo(1.2, 1);
  });
});

describe('command line', () => {
  const dump = `# diff all\n# Betaflight / STM32F7X2 (S7X2) 4.5.1\nbatch start\ndefaults nosave\nboard_name TEST\nfeature -AIRMODE\nserial 0 64 115200 57600 0 115200\nset motor_idle = 600\nset gyro_lpf1_static_hz = 0\nset rpm_filter_weights = 100,0,80\nprofile 0\nset p_roll = 45\nset p_pitch = 999\nset iterm_relax = RPY\nprofile 1\nset p_roll = 61\nset feedforward_averaging = 3_POINT\nset simplified_d_gain = 120\nprofile 1\nrateprofile 0\nset rates_type = ACTUAL\nset roll_srate = 80\nset osd_vbat_pos = 2401\nsave`;
  test('reads a dump with several profiles', () => {
    const r = parseCli(dump);
    expect(r.complete).toBe(true); expect(r.profile).toBe(2);
    expect(r.tune['fc.p_roll']).toBe(61); expect(r.tune['fc.iterm_relax']).toBeUndefined(); expect(r.tune['fc.ff_averaging']).toBe(2); expect(r.tune['fc.motor_idle']).toBe(6); expect(r.tune['fc.airmode']).toBe(0);
    expect(r.tune['fc.rpm_weight2']).toBe(0); expect(r.tune['rates.super_roll']).toBe(80); expect(r.sliders?.d).toBe(120);
    expect(r.ignored).toEqual(['serial 0 64 115200 57600 0 115200', 'set osd_vbat_pos = 2401']);
  });
  test('writes what it reads', () => {
    for (const d of PRESETS) {
      const r = parseCli(printCli(getter(d), d.name, NEUTRAL)); expect(r.ignored).toEqual([]);
      for (const k of PARAMS.keys()) if (!['rx.rate_hz', 'rx.latency_ms', 'rx.jitter_ms', 'fc.looptime_khz', 'fc.iterm_limit'].includes(k)) expect(r.tune[k] ?? PARAM_DEFS[P[k]].def, `${d.id} ${k}`).toBeCloseTo(k.startsWith('rates.') ? Math.round(getter(d)(k)) : getter(d)(k), 2);
    }
  });
});

describe('sharing', () => {
  test('a build survives the share code', () => {
    for (const d of PRESETS) { const code = shareCode(d), back = readShared(`look at this ${code} !`); expect(back.missing).toEqual([]); expect(back.drone.parts).toEqual(d.parts); expect(back.drone.tune).toEqual(d.tune); expect(back.drone.appearance).toEqual(d.appearance); expect(code.length).toBeLessThan(700); }
  });
  test('nonsense is refused, strangers are cleaned', () => {
    expect(() => readShared('AM1-abc')).toThrow(); expect(() => readShared('{}')).toThrow(); expect(() => readShared('hello')).toThrow();
    const { drone, missing } = sanitize({ name: 'x'.repeat(200), parts: { frame: 'vanta-5', motor: 'nope', prop: 'vanta-5', extras: ['gps-m10', 'gps-m10', 5] }, tune: { 'fc.p_roll': 1e9, 'veh.mass': 5, __proto__: 1 }, appearance: { frame_color: 'url(x)' }, overrides: { 'fc.p_roll': 1, 'veh.mass': 0.5 } });
    expect(drone.name.length).toBe(32); expect(missing).toContain('nope'); expect(drone.parts.extras).toEqual(['gps-m10']); expect(drone.tune).toEqual({ 'fc.p_roll': 250 }); expect(drone.overrides).toEqual({ 'veh.mass': 0.5 }); expect(drone.appearance.frame_color).toMatch(/^#/);
    expect(checkCompatibility(drone)).toBeDefined();
  });
});

test('compatibility problems get a fix that works', () => {
  const swaps: Partial<DroneConfig['parts']>[] = [{ battery: 'kor-4s-1500', motor: 'vanta-2207-1950' }, { prop: 'cutlas-8045' }, { esc: 'nodewerk-aio-12a' }, { fc: 'mote-g4-air' }, { camera: 'kivilcim-micro' }, { motor: 'pirpir-0802-25000' }, { battery: 'volkan-8s-2200' }, { prop: 'fir-31-3' }];
  for (const s of swaps) {
    const d = { ...vanta, parts: { ...vanta.parts, ...s } };
    for (const i of checkCompatibility(d)) { const f = findFix(d, i); expect(f, `${JSON.stringify(s)} ${i.text.en}`).not.toBeNull(); expect(checkCompatibility(f!.config).map(issueKey)).not.toContain(issueKey(i)); }
  }
});

test('a part that is gone gets a relative from the same kind of drone', () => {
  const d = { ...vanta, parts: { ...vanta.parts, motor: 'retired-2207' } }, issue = checkCompatibility(d).find((i) => /Unknown part/.test(i.text.en))!;
  expect(findFix(d, issue)!.config.parts.motor).toBe(vanta.parts.motor); expect(presentable(d).parts).toEqual(vanta.parts); expect(presentable(vanta)).toBe(vanta);
});

describe('filters', () => {
  test('cutoffs and delay are where the names say', () => {
    const base = getter(vanta), only = (o: Partial<Record<ParamKey, number>>) => (k: ParamKey) => o[k] ?? (/lpf|notch|rpm_harm|count/.test(k) ? 0 : base(k));
    const one = chain(only({ 'fc.gyro_lpf2_hz': 200, 'fc.gyro_lpf2_type': 1 }), 0.5, 300).gyro; expect(one.length).toBe(1); expect(response(one, 200).db).toBeCloseTo(-3, 1);
    const pt = chain(only({ 'fc.gyro_lpf2_hz': 100 }), 0.5, 300).gyro; expect(response(pt, 100).db).toBeCloseTo(-3, 0); expect(delayOf(pt)).toBeGreaterThan(1.2); expect(delayOf(pt)).toBeLessThan(1.7);
    const rpm = chain(only({ 'fc.rpm_harmonics': 3 }), 0.5, 300).gyro; expect(response(rpm, 300).db).toBeLessThan(-30); expect(delayOf(rpm)).toBeLessThan(1);
  });
});

describe('test bench', () => {
  const p = (d: DroneConfig) => toSimParams(d);
  test('shows what a pilot would feel', { timeout: 60_000 }, () => {
    const a = p(vanta), prog = programme(a, (x) => sim.rateCurve(a, x, 1)), ref = runBench(sim, a, prog);
    expect(ref.steps.roll.overshoot).toBeLessThan(15); expect(ref.steps.roll.delay).toBeGreaterThan(5); expect(ref.steps.roll.delay).toBeLessThan(60); expect(ref.wash.score).toBeGreaterThan(50);
    expect(runBench(sim, a, prog).steps.roll.overshoot).toBe(ref.steps.roll.overshoot);
    const loose = a.slice(); for (const k of ['fc.d_roll', 'fc.d_pitch', 'fc.d_max_roll', 'fc.d_max_pitch'] as const) loose[P[k]] *= 0.4;
    expect(runBench(sim, loose, prog).steps.roll.overshoot).toBeGreaterThan(ref.steps.roll.overshoot + 5);
    const ringing = a.slice(); for (const x of ['roll', 'pitch'] as const) { ringing[P[`fc.p_${x}`]] = 90; ringing[P[`fc.d_${x}`]] = 12; }
    expect(ref.steps.roll.swings).toBeLessThan(3); expect(runBench(sim, ringing, prog).steps.roll.swings).toBeGreaterThan(3);
  });
  test('no style makes a factory drone shake', { timeout: 240_000 }, () => {
    for (const [i, d] of PRESETS.entries()) for (const s of [STYLES[i % STYLES.length], STYLES[(i + 2) % STYLES.length]]) {
      const a = p({ ...d, tune: applyStyle(d, s, false) }), r = runBench(sim, a, programme(a, (x) => sim.rateCurve(a, x, 1)));
      expect(r.steps.roll.wobble, `${d.id} ${s.id} roll`).toBeLessThan(6); expect(r.steps.pitch.wobble, `${d.id} ${s.id} pitch`).toBeLessThan(6); expect(r.noise.motor, `${d.id} ${s.id} noise`).toBeLessThan(3);
    }
  });
});
