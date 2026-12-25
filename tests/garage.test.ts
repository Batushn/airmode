import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, test } from 'vitest';
import { checkCompatibility, part, PRESETS, SPECS, toSimParams, type FrameSpec, type PropSpec } from '../src/drone';
import type { DroneConfig } from '../src/core/types';
import { instantiate, type Wasm } from '../src/sim/wasm';
import { PARAM_DEFS, P, type ParamKey } from '../src/sim/gen';
import { convertRate, maxOf, rateAt, type RawRate } from '../src/ui/garage/lib/rates';
import { applySliders, handOf, inferSliders, NEUTRAL, pidsOf } from '../src/ui/garage/lib/sliders';
import { applyCli, parseCli, printCli } from '../src/ui/garage/lib/cli';
import { readShared, sanitize, shareCode } from '../src/ui/garage/lib/share';
import { buildOn, findFix, issueKey, presentable } from '../src/ui/garage/lib/fix';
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
  test('writes for 4.5 and reads that back, short and long', () => {
    for (const d of PRESETS) for (const all of [false, true]) {
      const text = printCli(getter(d), d.name, NEUTRAL, all, '4.5'); expect(text).not.toMatch(/d_max_(roll|pitch|yaw)|motor_idle|thr_hover/);
      const r = parseCli(text), t = applyCli(r, getter(d), d, r.complete).tune; expect(r.ignored).toEqual([]); expect(r.complete).toBe(true);
      for (const k of PARAMS.keys()) if (!['rx.rate_hz', 'rx.latency_ms', 'rx.jitter_ms', 'fc.looptime_khz', 'fc.iterm_limit', 'rates.thr_hover'].includes(k)) {
        const g = getter(d), axis = /^fc\.d_max_(roll|pitch|yaw)$/.exec(k)?.[1], want = axis ? Math.max(g(k), g(`fc.d_${axis}` as ParamKey)) : g(k);
        expect(t[k] ?? PARAM_DEFS[P[k]].def, `${d.id} ${k} ${all}`).toBeCloseTo(k.startsWith('rates.') ? Math.round(want) : want, 2);
      }
    }
  });

  const file = (v: string) => readFileSync(new URL(`./fixtures/cli/diff-${v}.txt`, import.meta.url), 'utf8');
  /** The tune a pilot ends up with who pastes the text over a drone that was tuned before. */
  const after = (text: string) => { const r = parseCli(text), t = applyCli(r, getter(vanta), vanta, r.complete); return { r, sliders: t.sliders, v: (k: ParamKey) => t.tune[k] ?? PARAM_DEFS[P[k]].def }; };
  const has = (v: (k: ParamKey) => number, want: Partial<Record<ParamKey, number>>) => expect(Object.fromEntries(Object.keys(want).map((k) => [k, +v(k as ParamKey).toFixed(2)]))).toEqual(want);
  test('diff all of a 5 inch with 4.3', () => {
    const { r, v, sliders } = after(file('4.3'));
    expect(r).toMatchObject({ complete: true, firmware: '4.3', version: '4.3.1', craft: 'Kestrel5', profile: 1, rateprofile: 1, noRpm: false, clamped: [] });
    // D and d_min swapped names, anti gravity has a new scale, the TPA comes from the rate profile in use.
    has(v, { 'fc.d_roll': 38, 'fc.d_max_roll': 52, 'fc.d_pitch': 44, 'fc.d_max_pitch': 60, 'fc.d_yaw': 0, 'fc.p_roll': 54, 'fc.i_yaw': 80, 'fc.anti_gravity_gain': 114, 'fc.tpa_rate': 75, 'fc.tpa_breakpoint': 1300, 'fc.motor_idle': 6, 'fc.dyn_idle_min_rpm': 35, 'fc.rpm_harmonics': 3, 'fc.rpm_q': 700 });
    // Not in the text, so where 4.3 had them.
    has(v, { 'fc.dyn_notch_min': 150, 'fc.d_max_gain': 37, 'fc.d_max_advance': 0, 'fc.iterm_windup': 85, 'fc.ff_smooth_factor': 25, 'fc.ff_averaging': 1, 'fc.tpa_low_rate': 0, 'fc.angle_limit': 55 });
    has(v, { 'rates.type': 3, 'rates.rc_roll': 12, 'rates.super_roll': 95, 'rates.expo_yaw': 38, 'rates.thr_mid': 35, 'rx.deadband': 2, 'fc.gyro_lpf1_type': 1, 'fc.gyro_lpf1_dyn_max': 600, 'fc.dterm_lpf2_hz': 180 });
    expect(sliders).toMatchObject({ master: 110, dterm_filter: 120, gyro_filter: 120 });
    expect(r.ignored).toContain('map TAER1234'); expect(r.ignored).toContain('set osd_vbat_pos = 2433'); expect(r.ignored.some((l) => /^set (p|i|d|f)_|_srate|_expo|lpf|notch/.test(l))).toBe(false);
  });
  test('diff all with 4.2', () => {
    const { r, v } = after(file('4.2'));
    expect(r).toMatchObject({ firmware: '4.2', version: '4.2.9', noRpm: true, clamped: [] });
    has(v, { 'fc.p_roll': 42, 'fc.d_roll': 23, 'fc.d_max_roll': 35, 'fc.d_pitch': 40, 'fc.d_max_pitch': 40, 'fc.d_max_gain': 30, 'fc.f_yaw': 90, 'fc.anti_gravity_gain': 0, 'fc.ff_averaging': 2, 'fc.ff_boost': 0, 'fc.ff_smooth_factor': 60, 'fc.iterm_relax_type': 0, 'fc.angle_limit': 45 });
    has(v, { 'fc.gyro_lpf1_dyn_min': 0, 'fc.gyro_lpf1_static_hz': 150, 'fc.gyro_lpf1_type': 1, 'fc.gyro_lpf2_hz': 0, 'fc.dterm_lpf1_dyn_min': 0, 'fc.dterm_lpf1_static_hz': 100, 'fc.dterm_lpf2_hz': 0, 'fc.dyn_notch_count': 1, 'fc.dyn_notch_min': 90, 'fc.dyn_notch_max': 350, 'fc.rpm_harmonics': 0, 'fc.dyn_idle_min_rpm': 0, 'fc.motor_idle': 4.5 });
    has(v, { 'rates.type': 0, 'rates.rc_roll': 118, 'rates.super_roll': 74, 'rates.expo_roll': 12, 'rates.rc_yaw': 100, 'fc.tpa_breakpoint': 1500, 'rates.thr_limit_type': 1, 'rates.thr_limit_pct': 80 });
  });
  test('diff all with 2025.12', () => {
    const { r, v } = after(file('2025.12'));
    expect(r).toMatchObject({ firmware: '2025.12', version: '2025.12.1', craft: 'seven', profile: undefined, clamped: [] });
    has(v, { 'fc.p_roll': 62, 'fc.d_roll': 41, 'fc.d_max_roll': 55, 'fc.d_pitch': 34, 'fc.d_max_pitch': 0, 'fc.d_max_gain': 37, 'fc.d_max_advance': 20, 'fc.motor_idle': 4, 'fc.rpm_weight2': 0, 'fc.rpm_weight3': 60, 'fc.tpa_mode': 0, 'fc.tpa_low_rate': 10, 'fc.mixer_type': 1, 'fc.gyro_lpf1_dyn_min': 0, 'rates.type': 4, 'rates.super_roll': 85, 'rates.thr_hover': 28 });
  });
  test('a few lines change only what they name', () => {
    const now = (k: ParamKey) => getter(vanta)(k), d = after('set d_roll = 50\nset d_min_roll = 35'); expect(d.r.complete).toBe(false);
    has(d.v, { 'fc.d_roll': 35, 'fc.d_max_roll': 50, 'fc.p_roll': now('fc.p_roll'), 'fc.d_pitch': now('fc.d_pitch') });
    for (const [i, n] of ['BETAFLIGHT', 'raceflight', 'KISS', 'ACTUAL', 'QUICK'].entries()) expect(after(`set rates_type = ${n}`).v('rates.type')).toBe(i);
  });
  test('slider lines move what they belong to', () => {
    const now = getter(vanta), f = after('set simplified_gyro_filter_multiplier = 60'); expect(f.r.used).toBe(1);
    for (const k of ['fc.p_roll', 'fc.d_max_pitch', 'fc.f_yaw', 'fc.dterm_lpf1_dyn_min'] as const) expect(f.v(k), k).toBe(now(k));
    expect(f.v('fc.gyro_lpf2_hz')).toBe(now('fc.gyro_lpf2_hz') > 0 ? 300 : 0);
    const p = after('set simplified_master_multiplier = 50'); expect(p.v('fc.p_roll')).toBeLessThan(now('fc.p_roll') * 0.75); expect(p.v('fc.gyro_lpf2_hz')).toBe(now('fc.gyro_lpf2_hz'));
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

test('every frame starts with parts that fit', () => {
  for (const f of SPECS) if (f.kind === 'frame') { const d = buildOn(f.id); expect(d.parts.frame).toBe(f.id); expect(checkCompatibility(d).map((i) => i.text.en), f.id).toEqual([]); }
});
test('props that are too big are replaced by props that fill the frame', () => {
  for (const f of ['halden-3-stout', 'moth-65', 'zifir-35']) {
    const b = buildOn(f), d = { ...b, parts: { ...b.parts, prop: 'skarn-5136' } }, fix = findFix(d, checkCompatibility(d).find((i) => /do not fit/.test(i.text.en))!)!;
    expect(part<PropSpec>(fix.config.parts.prop).diameter_in / part<FrameSpec>(f).prop_max_in, f).toBeGreaterThan(0.95);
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
    const ringing = a.slice(); for (const x of ['roll', 'pitch'] as const) { ringing[P[`fc.p_${x}`]] = 110; ringing[P[`fc.d_${x}`]] = 10; }
    expect(ref.steps.roll.swings).toBeLessThan(3); expect(runBench(sim, ringing, prog).steps.roll.swings).toBeGreaterThan(3);
  });
  test('no style makes a factory drone shake', { timeout: 240_000 }, () => {
    for (const [i, d] of PRESETS.entries()) for (const s of [STYLES[i % STYLES.length], STYLES[(i + 2) % STYLES.length]]) {
      const a = p({ ...d, tune: applyStyle(d, s, false) }), r = runBench(sim, a, programme(a, (x) => sim.rateCurve(a, x, 1)));
      expect(r.steps.roll.wobble, `${d.id} ${s.id} roll`).toBeLessThan(6); expect(r.steps.pitch.wobble, `${d.id} ${s.id} pitch`).toBeLessThan(6); expect(r.noise.motor, `${d.id} ${s.id} noise`).toBeLessThan(3);
    }
  });
});
