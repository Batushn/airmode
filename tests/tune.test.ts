// How the fourteen presets fly, closed loop on the real wasm: flight controller, link, battery and airframe together. The ranges are what such builds do
// (sources in docs/PHYSICS.md, section 13), wide enough for small changes of the physics. Exact numbers: node tools/tune-check.mjs
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { DroneConfig } from '../src/core/types';
import { SPECS, part, type FcSpec, type PropSpec } from '../src/drone/parts/index';
import { toSimParams } from '../src/drone/physics';
import { PRESETS } from '../src/drone/presets';
import { P, PARAM_DEFS, type ParamKey } from '../src/sim/gen';
import { instantiate } from '../src/sim/wasm';
import { AXES, Pilot, chop, flip, hard, seeds, step, type Flip, type Step } from './tune.helpers';

const preset = (id: string): DroneConfig => PRESETS.find((p) => p.id === id)!;
const def = (k: ParamKey): number => PARAM_DEFS[P[k]].def;
type Range = [lo: number, hi: number];
const within = (v: number, [lo, hi]: Range, what: string): void => { expect(v, what).toBeGreaterThanOrEqual(lo); expect(v, what).toBeLessThanOrEqual(hi); };

describe('defaults of the flight controller', () => {
  it('are those of Betaflight 2026.12', () => {
    const bf: Partial<Record<ParamKey, number>> = {
      'fc.p_roll': 45, 'fc.i_roll': 80, 'fc.d_roll': 30, 'fc.d_max_roll': 40, 'fc.f_roll': 120, 'fc.p_pitch': 47, 'fc.i_pitch': 84, 'fc.d_pitch': 34, 'fc.d_max_pitch': 46, 'fc.f_pitch': 125,
      'fc.p_yaw': 45, 'fc.i_yaw': 80, 'fc.d_yaw': 0, 'fc.f_yaw': 120, 'fc.d_max_gain': 0, 'fc.d_max_advance': 35, 'fc.pidsum_limit': 500, 'fc.pidsum_limit_yaw': 400, 'fc.iterm_relax': 1, 'fc.iterm_relax_type': 1, 'fc.iterm_relax_cutoff': 15,
      'fc.anti_gravity_gain': 80, 'fc.tpa_mode': 1, 'fc.tpa_rate': 65, 'fc.tpa_breakpoint': 1350, 'fc.ff_boost': 15, 'fc.ff_max_rate_limit': 90, 'fc.throttle_boost': 5, 'fc.motor_idle': 5.5, 'fc.dyn_idle_min_rpm': 0, 'fc.yaw_lowpass_hz': 100,
      'fc.gyro_lpf1_dyn_min': 250, 'fc.gyro_lpf1_dyn_max': 500, 'fc.gyro_lpf2_hz': 500, 'fc.dterm_lpf1_dyn_min': 75, 'fc.dterm_lpf1_dyn_max': 150, 'fc.dterm_lpf2_hz': 150, 'fc.dterm_lpf1_dyn_expo': 5,
      'fc.rpm_harmonics': 3, 'fc.rpm_min_hz': 100, 'fc.rpm_q': 500, 'fc.dyn_notch_count': 3, 'fc.dyn_notch_q': 300, 'fc.dyn_notch_min': 100, 'fc.dyn_notch_max': 600, 'fc.angle_limit': 60,
      'rates.type': 3, 'rates.rc_roll': 7, 'rates.super_roll': 67, 'rates.expo_roll': 0, 'rates.thr_mid': 50, 'rates.thr_limit_type': 0,
    };
    for (const [k, v] of Object.entries(bf)) expect(def(k as ParamKey), k).toBe(v);
  });
  it('run the loops a board of that kind can keep up with', () => {
    // 8 kHz gyro and PID loop only on an H7, 3.2 kHz with the slow gyro of cheap boards. The default is the usual F7: 8 / 4 kHz.
    expect([def('fc.looptime_khz'), def('fc.pid_denom')]).toEqual([8, 2]);
    for (const f of SPECS.filter((s) => s.kind === 'fc') as unknown as FcSpec[]) {
      const pid = f.looptime_khz / f.pid_denom;
      expect(pid, f.id).toBeLessThanOrEqual(/H7/.test(f.name) ? 8 : 4); expect(pid, f.id).toBeGreaterThanOrEqual(3);
      expect(f.looptime_khz, f.id).toBe(f.gyro.includes('I-270') ? 3.2 : f.gyro.includes('I-453') ? 6.4 : 8);
    }
    const q = toSimParams(preset('spec-race')), f = part<FcSpec>(preset('spec-race').parts.fc);
    expect(q[P['fc.pid_denom']]).toBe(f.pid_denom); expect(q[P['fc.looptime_khz']]).toBeCloseTo(f.looptime_khz, 5);
  });
});

describe('propellers', () => {
  const props = SPECS.filter((s) => s.kind === 'prop') as unknown as PropSpec[];
  it('show the width of a calliper and give the physics the fitted mean chord', () => {
    const q = toSimParams(preset('vanta-5-freestyle')), p = part<PropSpec>(preset('vanta-5-freestyle').parts.prop);
    expect(p.chord_mm).toBeGreaterThan(14); expect(q[P['prop.chord']]).toBeCloseTo(p.aero.chord_mm * 1e-3, 6); expect(q[P['prop.pitch']]).toBeCloseTo(p.aero.pitch_in * 0.0254, 6);
    for (const r of props) {
      // Width over diameter: slim two blades of big props up to the bullnoses of ducted craft
      within(r.chord_mm / (r.diameter_in * 25.4), [0.08, 0.2], `${r.id} width`); within(r.aero.chord_mm / r.chord_mm, [0.5, 1], `${r.id} mean chord`); within(r.aero.pitch_in / r.pitch_in, [0.7, 1.25], `${r.id} pitch`);
      expect(r.ct_scale, r.id).toBe(1);
    }
  });
  it('stay near the chords fitted to thrust stands', () => {
    // Diameter, blades and mean chord in mm of the fits in docs/PHYSICS.md
    for (const [d, b, want] of [[31 / 25.4, 3, 3.3], [40 / 25.4, 4, 5.5], [3, 3, 8.8], [5, 3, 8.8], [5.1, 3, 9.2], [7, 3, 18.5], [10, 3, 28]]) {
      const same = props.filter((r) => Math.abs(r.diameter_in - d) < 0.06 && r.blades === b);
      expect(same.length, `${d} inch`).toBeGreaterThan(0);
      for (const r of same) within(r.aero.chord_mm / want, [0.85, 1.15], r.id);
    }
  });
  it('weigh what a scale shows', () => {
    // Volume grows with the cube of the diameter, thin blades of large props a little slower.
    for (const r of props) within(r.mass_g / (r.blades * (r.diameter_in * 25.4) ** 2.6), [2.6e-6, 1.15e-5], r.id);
  });
});

describe('tunes', () => {
  it('are numbers somebody would type into the Configurator', () => {
    for (const d of PRESETS) {
      const v = (k: ParamKey): number => d.tune[k] ?? def(k);
      for (const a of ['roll', 'pitch'] as const) {
        within(v(`fc.p_${a}`), [30, 80], `${d.id} P ${a}`); within(v(`fc.i_${a}`), [40, 100], `${d.id} I ${a}`); within(v(`fc.d_${a}`), [20, 95], `${d.id} D ${a}`); within(v(`fc.f_${a}`), [30, 130], `${d.id} F ${a}`);
        within(v(`fc.d_max_${a}`) / v(`fc.d_${a}`), [1.1, 1.45], `${d.id} D max ${a}`);
      }
      // Pitch turns the longer lever: never softer than roll
      expect(v('fc.p_pitch'), d.id).toBeGreaterThanOrEqual(v('fc.p_roll')); expect(v('fc.d_pitch'), d.id).toBeGreaterThanOrEqual(v('fc.d_roll'));
      within(v('fc.p_yaw'), [40, 80], `${d.id} P yaw`); within(v('fc.f_yaw'), [15, 90], `${d.id} F yaw`);
    }
  });
});

interface Want { /** thrust to weight, full pack */ tw: Range; /** hover throttle, % */ hover: Range; amps: Range; kmh: Range; /** a full stick roll, s */ roll: Range; /** full rate, deg/s */ rate: Range; /** gyro behind the sticks, ms */ lag: number }
const WANT: Record<string, Want> = {
  'vanta-5-freestyle': { tw: [9, 12.5], hover: [20, 30], amps: [4.8, 7.4], kmh: [160, 205], roll: [0.42, 0.6], rate: [700, 900], lag: 13 },
  'bando-4s': { tw: [6.3, 9], hover: [26, 39], amps: [6.3, 9.8], kmh: [125, 165], roll: [0.4, 0.58], rate: [700, 900], lag: 15 },
  'race-5': { tw: [13, 18], hover: [16, 25], amps: [3.8, 6], kmh: [205, 260], roll: [0.54, 0.72], rate: [550, 700], lag: 6 },
  'spec-race': { tw: [9.8, 13.8], hover: [20, 30], amps: [4, 6.3], kmh: [175, 225], roll: [0.55, 0.75], rate: [550, 700], lag: 12 },
  'cinewhoop-3': { tw: [5.4, 7.8], hover: [25, 37], amps: [3.6, 5.8], kmh: [110, 150], roll: [0.85, 1.15], rate: [350, 450], lag: 17 },
  'whoop-65': { tw: [3.7, 5.7], hover: [28, 43], amps: [2.3, 4], kmh: [60, 92], roll: [0.4, 0.58], rate: [750, 950], lag: 13 },
  'whoop-75': { tw: [4.7, 7], hover: [19, 32], amps: [1.6, 2.9], kmh: [78, 112], roll: [0.4, 0.6], rate: [750, 950], lag: 13 },
  'toothpick-3': { tw: [7.8, 11.5], hover: [19, 30], amps: [1.4, 2.6], kmh: [120, 165], roll: [0.4, 0.6], rate: [750, 950], lag: 14 },
  'cine-35': { tw: [6.2, 8.9], hover: [23, 35], amps: [3.7, 5.8], kmh: [130, 175], roll: [0.55, 0.78], rate: [500, 700], lag: 17 },
  'poyraz-6': { tw: [9.7, 13.6], hover: [18, 28], amps: [5.6, 8.7], kmh: [165, 215], roll: [0.48, 0.68], rate: [600, 800], lag: 16 },
  'longrange-7': { tw: [4.7, 7.2], hover: [25, 38], amps: [7.2, 11.3], kmh: [118, 160], roll: [0.68, 0.92], rate: [420, 580], lag: 24 },
  'punch-8s': { tw: [12, 17], hover: [14, 24], amps: [4.7, 7.5], kmh: [155, 212], roll: [0.52, 0.74], rate: [550, 750], lag: 16 },
  'lifter-10': { tw: [7, 10.4], hover: [21, 33], amps: [10, 15.8], kmh: [125, 178], roll: [1.05, 1.45], rate: [250, 350], lag: 30 },
  'trainer-5': { tw: [5, 7.4], hover: [29, 43], amps: [5.9, 9.4], kmh: [95, 130], roll: [1.05, 1.45], rate: [250, 350], lag: 23 },
};

const WASM = new URL('../public/airmode_sim.wasm', import.meta.url);
describe.skipIf(!existsSync(WASM))('presets in the air', async () => {
  const sim = await instantiate(await WebAssembly.compile(readFileSync(WASM)));
  const flown = new Map<string, { half: Step[]; full: Step; flip: Flip; tw: number; kmh: number }>();
  it.each(PRESETS.map((p) => [p.id, p] as const))('%s has the power, the rates and the grip of its class', (id, d) => {
    const w = WANT[id], q = toSimParams(d), f = sim.performance(q);
    within(f.thrust_to_weight, w.tw, 'thrust to weight'); within(f.hover_throttle * 100, w.hover, 'hover throttle'); within(f.hover_current_a, w.amps, 'hover current'); within(f.max_speed_ms * 3.6, w.kmh, 'top speed');

    const p = new Pilot(sim, q), half: Step[] = [];
    for (const a of [0, 1, 2] as const) { half.push(step(p, a, 0.5)); p.calm(1); }
    const full = step(p, 0, 1); p.calm(1);
    const roll = flip(p, 0);
    flown.set(id, { half, full, flip: roll, tw: f.thrust_to_weight, kmh: f.max_speed_ms * 3.6 });
    // A flick within 40 ms is the fastest a hand moves: close behind the stick, hardly above it, then steady.
    half.forEach((s, a) => {
      expect(s.over, `overshoot of ${AXES[a]}, %`).toBeLessThan(a === 2 ? 15 : 9); expect(s.over, `reaches the rate in ${AXES[a]}`).toBeGreaterThan(-3);
      expect(s.settle, `${AXES[a]} settles, ms`).toBeLessThan(a === 2 ? 200 : 135);
    });
    expect(half[0].delay, 'gyro behind the stick, ms').toBeLessThan(w.lag); expect(half[1].delay, 'pitch behind the stick, ms').toBeLessThan(w.lag + 4);
    within(full.target, w.rate, 'full rate'); expect(full.over, 'overshoot at full stick, %').toBeLessThan(8);
    within(roll.time, w.roll, 'time of a roll'); expect(roll.bounce, 'bounce back, %').toBeLessThan(14);
  }, 60_000);

  it('feel different from each other', () => {
    const lag = (id: string): number => flown.get(id)!.half[0].delay, time = (id: string): number => flown.get(id)!.flip.time, tw = (id: string): number => flown.get(id)!.tw, kmh = (id: string): number => flown.get(id)!.kmh;
    expect(flown.size).toBe(PRESETS.length);
    for (const [a, b] of [['race-5', 'vanta-5-freestyle'], ['vanta-5-freestyle', 'longrange-7'], ['longrange-7', 'lifter-10']]) expect(lag(b) - lag(a), `${b} follows later than ${a}`).toBeGreaterThan(3);
    expect(time('lifter-10')).toBeGreaterThan(2 * time('vanta-5-freestyle')); expect(time('cinewhoop-3')).toBeGreaterThan(1.6 * time('whoop-75'));
    expect(tw('race-5')).toBeGreaterThan(1.25 * tw('vanta-5-freestyle')); expect(tw('vanta-5-freestyle')).toBeGreaterThan(1.25 * tw('bando-4s')); expect(tw('vanta-5-freestyle')).toBeGreaterThan(1.6 * tw('longrange-7'));
    expect(kmh('race-5')).toBeGreaterThan(1.15 * kmh('vanta-5-freestyle')); expect(kmh('vanta-5-freestyle')).toBeGreaterThan(2 * kmh('whoop-65'));
  });

  // 2.3 seconds of falling into the own wake is the worst case. Good tunes shiver there, bad ones shake and hit the motor limits.
  it.each([['vanta-5-freestyle', [4, 24], 1], ['race-5', [3, 18], 1], ['whoop-65', [3, 20], 1], ['toothpick-3', [8, 42], 10], ['longrange-7', [5, 30], 2]] as [string, Range, number][])('%s comes out of its own propwash', (id, rms, limit) => {
    const w = seeds(sim, toSimParams(preset(id)), 3, chop);
    within(w.rms, rms, 'error from 10 to 60 Hz, deg/s RMS'); expect(w.peak).toBeLessThan(rms[1] * 5); expect(w.limit, 'time at the motor limit, %').toBeLessThanOrEqual(limit);
  }, 60_000);

  it.each([['vanta-5-freestyle', [2, 4.5], 130], ['cinewhoop-3', [1.6, 3.5], 155]] as [string, Range, number][])('%s survives a minute of hard flying', (id, minutes, temp) => {
    const h = hard(sim, toSimParams(preset(id)));
    within(h.hardMin, minutes, 'minutes of a pack'); within(h.temp, [55, temp], 'hottest winding'); expect(h.hardLimit, 'time at the motor limit, %').toBeLessThan(25);
  }, 60_000);
});
