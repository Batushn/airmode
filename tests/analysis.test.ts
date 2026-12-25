import { existsSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { FFT, plan } from '../src/core/analysis/fft';
import { bandRms, correlationLag, peaks, phaseDelay, throttleMap, welch, orders, drivenPeaks } from '../src/core/analysis/spectrum';
import { FLICK_MS, flickShape, measure, stepResponse } from '../src/core/analysis/step';
import { flyingMask, fromSim, slice, snapRate, type FlightLog } from '../src/core/analysis/log';
import { MinMax } from '../src/core/analysis/minmax';
import { analyse, detectCrashes, packResistance, throttleChops, washScore, type Report } from '../src/core/analysis/report';
import { advise, applyChanges, cliLines, mergeChanges, tuneReader } from '../src/core/analysis/advice';
import { CsvError, parseCsv, parseHeaders, toCsv } from '../src/core/analysis/csv';
import { fingerprint, fitPhysics, suggestPhysics, tuneFromHeaders } from '../src/core/analysis/fit';
import { align, compareReports } from '../src/core/analysis/compare';
import { crossings, findLaps, indexAt, lapDelta, lapsByGate, lapsByTimes, lossZones, stats, track } from '../src/core/analysis/flight';
import { flightBefore, flownSeconds, markersBetween, piecesOf } from '../src/core/analysis/markers';
import { refly } from '../src/core/analysis/refly';
import { installApp, type AppApi } from '../src/core/app';
import { bus } from '../src/core/events';
import type { DroneConfig, Recording, SessionRequest } from '../src/core/types';
import { PRESETS } from '../src/drone/presets';
import { toSimParams } from '../src/drone/physics';
import type { ISim } from '../src/sim/api';
import { LOG_STRIDE, P, PARAM_DEFS, S, type ParamKey } from '../src/sim/gen';
import { instantiate } from '../src/sim/wasm';
import { gaussian, pilotSetpoint, rateLoop, rng, secondOrder, syntheticFlight } from '../dev/blackbox-fixture';

const HZ = 2000;
const sine = (n: number, hz: number, f: number, a: number, phase = 0): Float32Array => Float32Array.from({ length: n }, (_, i) => a * Math.sin((2 * Math.PI * f * i) / hz + phase));
const mix = (...x: Float32Array[]): Float32Array => x[0].map((_, i) => x.reduce((s, v) => s + v[i], 0));

describe('fft', () => {
  it('matches the definition of the transform and inverts itself', () => {
    const n = 64;
    const r = rng(3);
    const a = Float64Array.from({ length: n }, () => r() - 0.5);
    const b = Float64Array.from({ length: n }, () => r() - 0.5);
    const re = a.slice();
    const im = b.slice();
    const f = new FFT(n);
    f.forward(re, im);
    for (const k of [0, 1, 17, 63]) {
      let xr = 0, xi = 0;
      for (let i = 0; i < n; i++) { const w = (-2 * Math.PI * k * i) / n; xr += a[i] * Math.cos(w) - b[i] * Math.sin(w); xi += a[i] * Math.sin(w) + b[i] * Math.cos(w); }
      expect(re[k]).toBeCloseTo(xr, 9);
      expect(im[k]).toBeCloseTo(xi, 9);
    }
    f.inverse(re, im);
    for (let i = 0; i < n; i++) { expect(re[i]).toBeCloseTo(a[i], 12); expect(im[i]).toBeCloseTo(b[i], 12); }
    expect(plan(256)).toBe(plan(256));
    expect(() => new FFT(100)).toThrow();
  });
});

describe('spectrum', () => {
  it('finds frequency and power of sines and keeps the total variance', () => {
    const n = HZ * 20;
    const g = gaussian(rng(5));
    const noise = Float32Array.from({ length: n }, () => 0.5 * g());
    const x = mix(sine(n, HZ, 87.3, 4), sine(n, HZ, 312.7, 1.5, 1), noise);
    const s = welch(x, HZ, 2);
    expect(bandRms(s, 80, 95)).toBeCloseTo(4 / Math.SQRT2, 1);
    expect(bandRms(s, 305, 320)).toBeCloseTo(1.5 / Math.SQRT2, 1);
    expect(bandRms(s, 0, 1000)).toBeCloseTo(Math.sqrt(8 + 1.125 + 0.25), 1);
    // white noise of variance 0.25 over 1000 Hz
    expect(bandRms(s, 500, 700) / Math.sqrt(0.25 * 0.2)).toBeCloseTo(1, 1);
    const p = peaks(s, 20, 900);
    expect(p).toHaveLength(2);
    expect(Math.abs(p[0].hz - 87.3)).toBeLessThan(0.2);
    expect(Math.abs(p[1].hz - 312.7)).toBeLessThan(0.2);
    expect(p[0].rms).toBeCloseTo(4 / Math.SQRT2, 1);
  });
  it('skips segments outside the mask', () => {
    const x = mix(sine(HZ * 8, HZ, 100, 1));
    for (let i = HZ * 4; i < x.length; i++) x[i] = 1000 * Math.sin(i);
    const mask = new Uint8Array(x.length).fill(1, 0, HZ * 4);
    expect(bandRms(welch(x, HZ, 4, mask), 0, 1000)).toBeCloseTo(Math.SQRT1_2, 2);
  });
  it('measures delays', () => {
    const x = pilotSetpoint(HZ, 20, 4);
    const g = gaussian(rng(9));
    const noisy = x.map((v) => v + 20 * g());
    const y = Float32Array.from(noisy, (_, i) => noisy[Math.max(0, i - 7)]);
    expect(phaseDelay(noisy, y, HZ, 5, 80)!.ms).toBeCloseTo(3.5, 1);
    expect(correlationLag(x, Float32Array.from(x, (_, i) => x[Math.max(0, i - 25)]), HZ, 60).ms).toBeCloseTo(12.5, 1);
  });
  it('separates motor noise from a frame resonance and maps it over throttle', () => {
    const log = fromSim(syntheticFlight({ seconds: 30, resonance: { hz: 214, amp: 1.6 } }), 'x');
    const mask = flyingMask(log);
    const o = orders(log, log.ch.gyro_raw_roll!, mask)!;
    const p = peaks(o.residual, 100, 600);
    expect(Math.abs(p[0].hz - 214)).toBeLessThan(3);
    // motors without a frame that answers to them have no such peak
    expect(drivenPeaks([o], 100, 600)).toEqual([]);
    expect(o.motorShare).toBeGreaterThan(0.3);
    expect(o.harmonicRms[0]).toBeGreaterThan(o.harmonicRms[1]);
    // 0.12 deg/s of white noise go into the sensor of the synthetic flight, spread over 1000 Hz
    const plain = fromSim(syntheticFlight({ seconds: 30, motorNoise: 0, resonance: { hz: 214, amp: 0 } }), 'y');
    const floor = Math.sqrt(orders(plain, plain.ch.gyro_raw_roll!, flyingMask(plain))!.floor * 1000);
    expect(Math.abs(floor / 0.12 - 1)).toBeLessThan(0.15);
    const m = throttleMap(log, log.ch.gyro_raw_roll!, mask);
    const used = [...m.count.keys()].filter((b) => m.count[b] > 3);
    expect(used.length).toBeGreaterThan(5);
    // the motors turn faster with more throttle, and the loudest bin follows the fundamental
    expect(m.motorHz[used[used.length - 1]]).toBeGreaterThan(m.motorHz[used[0]] * 1.4);
  });
});

describe('step response', () => {
  const overshoot = (z: number): number => (z < 1 ? 100 * Math.exp((-Math.PI * z) / Math.sqrt(1 - z * z)) : 0);
  /** Exact answer: the same system driven by a real step. */
  const truth = (wn: number, z: number, delay: number) => {
    const x = new Float32Array(HZ).fill(1);
    x[0] = 0;
    const y = secondOrder(x, HZ, wn, z, delay);
    return measure(y.subarray(1, HZ / 2 + 2), HZ);
  };
  for (const [wn, z, delay, noise] of [[120, 0.45, 0.004, 0], [95, 0.6, 0.006, 4], [70, 0.8, 0.003, 4], [150, 0.7, 0.002, 8]] as const) {
    it(`recovers wn ${wn}, damping ${z}, delay ${delay * 1000} ms, noise ${noise} deg/s from flying`, () => {
      const sp = pilotSetpoint(HZ, 60, 21, 600);
      const g = gaussian(rng(2));
      const gyro = secondOrder(sp, HZ, wn, z, delay).map((v) => v + noise * g());
      const r = stepResponse(sp, gyro, HZ)!;
      const e = truth(wn, z, delay);
      expect(e.overshoot).toBeCloseTo(overshoot(z), 0);
      expect(Math.abs(r.overshoot - e.overshoot)).toBeLessThan(2.5);
      expect(Math.abs(r.riseMs - e.riseMs)).toBeLessThan(1.5);
      expect(Math.abs(r.latencyMs - e.latencyMs)).toBeLessThan(2);
      expect(r.steady).toBeCloseTo(1, 1);
      expect(r.confidence).toBeGreaterThan(0.9);
    });
  }
  it('measures a PID loop around motors with lag, with and without feedforward', () => {
    const base = { kp: 45, ki: 150, kd: 0.35, ff: 0, motor: 0.02, filter: 150, dFilter: 90, delay: 0.001 };
    const sp = pilotSetpoint(HZ, 60, 21, 600);
    const step = new Float32Array(HZ).fill(1);
    step[0] = 0;
    for (const c of [base, { ...base, ff: 0.5 }, { ...base, kd: 0.1 }, { ...base, kp: 80, kd: 0.6 }]) {
      const e = measure(rateLoop(step, HZ, c).gyro.subarray(1, HZ / 2 + 2), HZ);
      const g = gaussian(rng(4));
      const r = stepResponse(sp, rateLoop(sp, HZ, c).gyro.map((v) => v + 2 * g()), HZ)!;
      expect(Math.abs(r.overshoot - e.overshoot)).toBeLessThan(1.5);
      expect(Math.abs(r.riseMs - e.riseMs)).toBeLessThan(1.5);
      expect(Math.abs(r.latencyMs - e.latencyMs)).toBeLessThan(1);
      expect(Math.abs(r.steady - e.steady)).toBeLessThan(0.015);
    }
  });
  it('predicts the answer to a quick flick, checked with a flick through the same system', () => {
    const k = flickShape(HZ);
    expect(k.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
    expect(k.length).toBe(Math.round((FLICK_MS / 1000) * HZ) + 1);
    const x = new Float32Array(HZ);
    for (let i = 1, v = 0; i < HZ; i++) { v += k[i - 1] ?? 0; x[i] = v; }
    for (const [wn, z, delay] of [[120, 0.45, 0.004], [95, 0.6, 0.006], [70, 0.8, 0.003]] as const) {
      const e = measure(secondOrder(x, HZ, wn, z, delay).subarray(1, HZ / 2 + 2), HZ);
      const sp = pilotSetpoint(HZ, 60, 21, 600);
      const g = gaussian(rng(2));
      const f = stepResponse(sp, secondOrder(sp, HZ, wn, z, delay).map((v) => v + 4 * g()), HZ)!.flick;
      expect(Math.abs(f.overshoot - e.overshoot)).toBeLessThan(1);
      expect(Math.abs(f.latencyMs - (e.latencyMs - FLICK_MS / 2))).toBeLessThan(0.7);
      expect(Math.abs(f.riseMs - e.riseMs)).toBeLessThan(0.7);
      expect(Math.abs(f.settleMs - (e.settleMs - FLICK_MS / 2))).toBeLessThan(4);
    }
  });
  it('never answers before the stick moves', () => {
    const sp = pilotSetpoint(HZ, 40, 3, 600);
    const r = stepResponse(sp, secondOrder(sp, HZ, 300, 0.7, 0.001), HZ)!;
    expect(r.curve[0]).toBe(0);
    expect(Number.isFinite(r.riseMs) && Number.isFinite(r.latencyMs) && r.latencyMs > 0).toBe(true);
  });
  it('needs stick movement and says so', () => {
    expect(stepResponse(new Float32Array(HZ * 5), new Float32Array(HZ * 5), HZ)).toBeNull();
    expect(stepResponse(new Float32Array(100), new Float32Array(100), HZ)).toBeNull();
  });
});

describe('log', () => {
  it('splits simulator records into columns and finds the rate', () => {
    const rec = syntheticFlight({ seconds: 4 });
    const log = fromSim(rec, 'a', [{ t: 1, kind: 'gate' }, { t: 3, kind: 'crash' }]);
    expect(log.hz).toBe(2000);
    expect(log.n).toBe(8000);
    expect(log.ch.sp_roll![4000]).toBe(rec[4000 * 32 + 1]);
    const part: FlightLog = slice(log, 2, 4);
    expect(part.n).toBe(4000);
    expect(part.markers).toEqual([{ t: 1, kind: 'crash', end: undefined }]);
    expect(snapRate(1998.7)).toBe(2000);
    expect(snapRate(1012)).toBe(1012);
  });
  it('answers range minima and maxima exactly', () => {
    const r = rng(8);
    const data = Float32Array.from({ length: 5003 }, () => r());
    const mm = new MinMax(data);
    for (let k = 0; k < 400; k++) {
      const a = Math.floor(r() * 5003);
      const b = a + 1 + Math.floor(r() * (k % 2 ? 40 : 5000));
      const s = data.subarray(a, Math.min(5003, b));
      expect(mm.query(a, b)).toBe(true);
      expect(mm.min).toBe(Math.min(...s));
      expect(mm.max).toBe(Math.max(...s));
    }
    expect(mm.query(10, 10)).toBe(false);
  });
});

const defaults = (k: ParamKey): number => PARAM_DEFS.find((d) => d.key === k)!.def;

describe('flight memory', () => {
  it('keeps the flight before a respawn with its markers, and no short hops', () => {
    const state = new Float32Array(400);
    let records = syntheticFlight({ seconds: 12 });
    let copies = 0;
    installApp({ sim: { state, blackbox: () => { copies++; return records; } } } as unknown as AppApi);
    const at = (t: number, f: () => void): void => { state[S.time] = t; f(); };
    const respawn = (t: number): void => { at(t, () => bus.emit('drone:before_reset')); at(0, () => bus.emit('drone:reset')); };
    const lent = { id: 'lent' } as DroneConfig;
    bus.emit('session:start', { drone: lent } as SessionRequest);
    respawn(0);
    at(5, () => bus.emit('race:gate', { index: 2, time: 5 }));
    at(11, () => bus.emit('drone:crash', { pos: [0, 0, 0], impulse: 2, speed: 4 }));
    expect(markersBetween(0, 12).map((m) => m.kind)).toEqual(['gate', 'crash']);
    respawn(12);
    const kept = flightBefore()!;
    expect(kept.records).toBe(records);
    expect(kept.drone).toBe(lent);
    expect(kept.markers).toMatchObject([{ t: 5, kind: 'gate', label: { en: 'Gate 3' } }, { t: 11, kind: 'crash' }]);
    expect(markersBetween(0, 100)).toEqual([]);
    // two seconds are not worth a copy, and standing on the pad for a minute is not a flight
    respawn(2);
    expect(copies).toBe(1);
    records = new Float32Array(60 * HZ * LOG_STRIDE);
    respawn(60);
    expect(flightBefore()).toBe(kept);
    expect(flownSeconds(kept.records)).toBeGreaterThan(11);
  });
  it('cuts the log where the drone was retuned in the air', () => {
    const state = new Float32Array(400), records = syntheticFlight({ seconds: 20 });
    installApp({ sim: { state, blackbox: () => records } } as unknown as AppApi);
    const parts = { frame: 'x', extras: [] as string[] }, drone = (tune: object) => ({ id: 'a', parts, tune }) as unknown as DroneConfig;
    const a = drone({ 'fc.p_roll': 105 }), b = drone({ 'fc.p_roll': 60 }), c = drone({ 'fc.p_roll': 48 }), tuned = (t: number, d: DroneConfig): void => { state[S.time] = t; bus.emit('drone:tuned', d); };
    bus.emit('session:start', { drone: a } as SessionRequest);
    // turned to and fro in one pause, and only the rates in another: still one flight
    tuned(5, b); tuned(5, drone({ 'fc.p_roll': 105 }));
    tuned(6, drone({ 'fc.p_roll': 105, 'rates.super_roll': 80 }));
    expect(piecesOf(records)).toHaveLength(1);
    expect(piecesOf(records)[0].records).toBe(records);
    tuned(12, b); tuned(12, c);
    const [before, after, ...more] = piecesOf(records);
    expect(more).toEqual([]);
    expect([before.drone!.tune['fc.p_roll'], after.drone!.tune['fc.p_roll']]).toEqual([105, 48]);
    expect(before.records.length + after.records.length).toBe(records.length);
    expect(before.records.length / LOG_STRIDE / HZ).toBeCloseTo(12, 1);
    // changed in the pause and not flown since: the log is all of the drone as it was
    tuned(20, a);
    expect(piecesOf(records).at(-1)!.drone).toBe(c);
    bus.emit('drone:reset');
    expect(piecesOf(records)).toHaveLength(1);
  });
});

describe('report', () => {
  const log = fromSim(syntheticFlight({ seconds: 40, propwash: 18 }), 'x');
  const r = analyse(log);
  it('finds throttle chops and scores the shaking after them', () => {
    expect(r.chops.length).toBeGreaterThan(4);
    const quiet = analyse(fromSim(syntheticFlight({ seconds: 40, propwash: 0 }), 'x'));
    expect(r.axes[0].propwash.rms).toBeGreaterThan(quiet.axes[0].propwash.rms + 5);
    expect(r.axes[0].propwash.rms).toBeGreaterThan(r.axes[0].propwash.calm);
    expect(washScore(2)).toBe(100);
    expect(washScore(60)).toBe(0);
    const thr = new Float32Array(HZ * 4).fill(0.8);
    for (let i = HZ * 2; i < thr.length; i++) thr[i] = Math.max(0.2, 0.8 - (i - HZ * 2) / (HZ * 0.2));
    const chops = throttleChops({ ...log, n: thr.length, ch: { throttle: thr } });
    expect(chops).toHaveLength(1);
    expect(chops[0]).toBeCloseTo(2.12, 1);
  });
  it('measures noise, filters, motors and battery', () => {
    const x = r.axes[0];
    expect(x.noiseRaw).toBeGreaterThan(x.noiseFiltered * 3);
    expect(x.attenuation).toBeCloseTo(20 * Math.log10(x.noiseRaw / x.noiseFiltered), 6);
    expect(r.motors!.lagMs).toBeGreaterThan(17);
    expect(r.motors!.lagMs).toBeLessThan(25); // built with a time constant of 22 ms
    expect(r.motors!.high).toBeGreaterThanOrEqual(0);
    expect(r.battery!.rMohm!).toBeCloseTo(26, 0); // built with 26 mOhm
    expect(r.battery!.start).toBeGreaterThan(24);
    expect(r.flight).toBeGreaterThan(38);
  });
  it('gets the D noise from a known signal', () => {
    const d = sine(HZ * 10, HZ, 200, 30);
    const flat = new Float32Array(HZ * 10);
    const run = new Float32Array(HZ * 10).fill(0.3);
    const rep = analyse({ ...log, n: d.length, markers: [], ch: { sp_roll: flat, gyro_roll: flat, d_roll: d, throttle: run, m0: run, m1: run, m2: run, m3: run } });
    expect(rep.axes[0].dNoise).toBeCloseTo(30 / Math.SQRT2 / 10, 2);
    expect(rep.motors!.high).toBe(0);
    expect(rep.axes[0].step).toBeNull();
  });
  it('counts saturated motors and spots a crash', () => {
    const n = HZ * 10;
    const m = new Float32Array(n).fill(0.4);
    m.fill(1, HZ * 2, HZ * 3);
    const run = new Float32Array(n).fill(0.4);
    const sp = new Float32Array(n);
    const gyro = new Float32Array(n);
    gyro.fill(1400, HZ * 8, HZ * 8.2);
    const l: FlightLog = { ...log, n, markers: [], ch: { sp_roll: sp, gyro_roll: gyro, throttle: run, m0: m, m1: run, m2: run, m3: run } };
    expect(detectCrashes(l)).toEqual([8]);
    const rep = analyse(l);
    expect(rep.motors!.high).toBeCloseTo(1 / (10 - 1.3), 2);
    expect(rep.axes[0].tracking).toBe(0);
  });
  it('regresses the pack resistance under a falling voltage', () => {
    const a = Float32Array.from({ length: HZ * 30 }, (_, i) => 20 + 60 * (Math.sin(i / 900) > 0.3 ? 1 : 0));
    const v = a.map((x, i) => 25 - 0.031 * x - (i / HZ) * 0.05);
    expect(packResistance(v, a, HZ)!).toBeCloseTo(31, 0);
  });
});

describe('drift', () => {
  it('is the turning that is left while the stick rests, without shaking', () => {
    const log = fromSim(syntheticFlight({ seconds: 16 }), 'x');
    const base = analyse(log).axes[0].drift;
    const gyro = log.ch.gyro_roll!;
    const shaken = gyro.map((v, i) => v + 20 * Math.sin((2 * Math.PI * 6 * i) / HZ));
    const turning = gyro.map((v) => v - 9);
    expect(base).toBeLessThan(1.5);
    expect(analyse({ ...log, ch: { ...log.ch, gyro_roll: shaken } }).axes[0].drift).toBeLessThan(3);
    expect(Math.abs(analyse({ ...log, ch: { ...log.ch, gyro_roll: turning } }).axes[0].drift - 9)).toBeLessThan(1.5);
  }, 30000);
});

describe('advice', () => {
  const numbers = { curve: new Float32Array(1), sigma: new Float32Array(1), peak: 1, peakMs: 40, steady: 1, overshoot: 4, riseMs: 18, latencyMs: 16, settleMs: 40, undershoot: 0 };
  const stepOf = (o: Partial<typeof numbers> = {}) => ({ ...numbers, dt: 0.5, segments: 40, confidence: 0.97, flick: { ...numbers, ...o } });
  const step = stepOf();
  const axis = { step, raw: null, filtered: { df: 1, psd: new Float64Array(1), segments: 1 }, dterm: null, noiseRaw: 5, noiseFiltered: 1.4, attenuation: 12, dNoise: 1.2, filterDelayMs: 1.2, tracking: 6, drift: 1, propwash: { rms: 5, calm: 2, score: 73 }, resonances: [], orders: null };
  const good: Report = { hz: 2000, duration: 60, flight: 58, axes: [axis, axis, { ...axis, dNoise: 0 }], chops: [3, 6], propwash: 73, motors: { high: 0.01, low: 0.02, noise: 1, mean: [0.3, 0.3, 0.3, 0.3], lagMs: 18 }, battery: null };
  const of = (r: Partial<Report>, value = defaults) => advise({ ...good, ...r }, value);
  it('leaves a good tune alone', () => {
    const a = of({});
    expect(a).toHaveLength(1);
    expect(a[0].id).toBe('good');
  });
  it('raises D against overshoot, on both D gains', () => {
    const a = of({ axes: [{ ...axis, step: stepOf({ overshoot: 17.6 }) }, axis, good.axes[2]] });
    expect(a[0].title).toEqual({ en: 'Roll D up 10%', tr: 'Roll D %10 yukarı' });
    expect(a[0].text.en).toContain('18%');
    expect(a[0].changes).toEqual([{ key: 'fc.d_roll', from: 30, to: 33 }, { key: 'fc.d_max_roll', from: 40, to: 44 }]);
  });
  it('takes P instead when D is noisy, and filters more', () => {
    const a = of({ axes: [{ ...axis, dNoise: 3.4, step: stepOf({ overshoot: 22 }) }, axis, good.axes[2]] });
    expect(a.map((x) => x.id)).toEqual(['overshoot-roll', 'd-noise']);
    expect(a[0].changes).toEqual([{ key: 'fc.p_roll', from: 45, to: 38 }]);
    expect(a[1].changes.map((c) => c.to)).toEqual([64, 128, 128]);
  });
  it('knows a slow I overshoot, a sluggish loop and a weak I term', () => {
    expect(of({ axes: [{ ...axis, step: stepOf({ overshoot: 16, peakMs: 190 }) }, axis, good.axes[2]] })[0].changes).toEqual([{ key: 'fc.i_roll', from: 80, to: 68 }]);
    expect(of({ axes: [axis, { ...axis, step: stepOf({ overshoot: 1, latencyMs: 34 }) }, good.axes[2]] })[0].changes.map((c) => c.key)).toEqual(['fc.p_pitch', 'fc.d_pitch', 'fc.d_max_pitch']);
    expect(of({ axes: [axis, axis, { ...good.axes[2], drift: 11 }] })[0].changes).toEqual([{ key: 'fc.i_yaw', from: 80, to: 92 }]);
  });
  it('knows feedforward from a springy loop by its speed', () => {
    const roll = (o: Partial<typeof numbers>, ff: number) => of({ axes: [{ ...axis, step: stepOf(o) }, axis, good.axes[2]] }, (k) => (k === 'fc.f_roll' ? ff : defaults(k)));
    // Behind the motors by less than they need themselves: only a push ahead of the error can do that.
    const a = roll({ overshoot: 30, latencyMs: 4 }, 150);
    expect(a[0].id).toBe('ahead-roll');
    expect(a[0].changes).toEqual([{ key: 'fc.f_roll', from: 150, to: 120 }]);
    expect(roll({ overshoot: 30, latencyMs: 4 }, 0)[0].id).toBe('overshoot-roll');
    expect(roll({ overshoot: 30, latencyMs: 16 }, 150)[0].id).toBe('overshoot-roll');
  });
  it('sees a loop without a brake before it blames feedforward', () => {
    const tune: Partial<Record<ParamKey, number>> = { 'fc.p_roll': 105, 'fc.d_roll': 8, 'fc.d_max_roll': 0, 'fc.f_roll': 85 };
    const a = of({ axes: [{ ...axis, step: stepOf({ overshoot: 57, latencyMs: 4 }) }, axis, good.axes[2]] }, (k) => tune[k] ?? defaults(k));
    expect(a[0].id).toBe('loose-roll');
    expect(a[0].changes).toEqual([{ key: 'fc.p_roll', from: 105, to: 74 }, { key: 'fc.d_roll', from: 8, to: 52 }]);
    // what follows from it is not blamed on the pilot or on feedforward as well
    expect(of({ propwash: 4, motors: { ...good.motors!, high: 0.2 }, axes: [{ ...axis, step: stepOf({ overshoot: 57, latencyMs: 4 }) }, axis, good.axes[2]] }, (k) => ({ ...tune, 'fc.dyn_idle_min_rpm': 30 })[k] ?? defaults(k)).map((x) => x.id)).toEqual(['loose-roll']);
    // a small push of feedforward is neither a missing brake nor stored I
    expect(of({ axes: [{ ...axis, step: stepOf({ overshoot: 13, latencyMs: 4 }) }, axis, good.axes[2]] })[0].id).toBe('good');
  });
  it('lowers P and D when they are what drives the motors to their limit', () => {
    const tune: Partial<Record<ParamKey, number>> = { 'fc.p_roll': 110, 'fc.d_roll': 80, 'fc.d_max_roll': 90 }, motors = { ...good.motors!, high: 0.12 };
    const a = of({ motors, propwash: 40 }, (k) => tune[k] ?? defaults(k));
    expect(a[0]).toMatchObject({ id: 'stiff', changes: [{ key: 'fc.p_roll', from: 110, to: 83 }, { key: 'fc.d_roll', from: 80, to: 60 }, { key: 'fc.d_max_roll', from: 90, to: 68 }] });
    expect(a[1]).toMatchObject({ id: 'propwash', changes: [{ key: 'fc.dyn_idle_min_rpm' }] });
    // with ordinary gains it is the pilot and the weight
    expect(of({ motors })[0]).toMatchObject({ id: 'saturation' });
  });
  it('writes lines for the Betaflight CLI', () => {
    const c = [{ key: 'fc.d_roll' as const, from: 30, to: 33 }, { key: 'fc.d_max_roll' as const, from: 40, to: 44 }, { key: 'motor.kv' as const, from: 1, to: 2 }];
    expect(cliLines(c)).toBe('set d_roll = 33\nset d_max_roll = 44\nsave');
    // up to 4.5 the higher D was called d_ and the lower d_min_
    expect(cliLines(c, true)).toBe('set d_min_roll = 33\nset d_roll = 44\nsave');
    expect(cliLines([c[2]])).toBe('');
  });
  it('switches dynamic idle on against propwash, matched to the prop size', () => {
    const a = of({ propwash: 20 });
    expect(a[0].id).toBe('propwash');
    expect(a[0].changes[0]).toEqual({ key: 'fc.dyn_idle_min_rpm', from: 0, to: 30 });
  });
  it('points at the battery when the rear motors work harder', () => {
    const a = of({ motors: { ...good.motors!, mean: [0.36, 0.28, 0.36, 0.28] } });
    expect(a.find((x) => x.id === 'balance')!.title.en).toBe('Move the battery forward');
  });
  it('asks for a better flight when there is nothing to judge', () => {
    expect(of({ axes: [{ ...axis, step: null }, { ...axis, step: null }, { ...axis, step: null }] })[0].id).toBe('too-little');
  });
  it('applies changes to a copy of a preset and keeps the user drone', () => {
    const preset = { id: 'p', name: 'Vanta 5', preset: true, tune: { 'fc.p_roll': 50 } } as unknown as DroneConfig;
    const changes = mergeChanges([
      { id: 'a', level: 'warn', title: { en: '', tr: '' }, text: { en: '', tr: '' }, changes: [{ key: 'fc.d_roll', from: 30, to: 33 }] },
      { id: 'b', level: 'warn', title: { en: '', tr: '' }, text: { en: '', tr: '' }, changes: [{ key: 'fc.d_roll', from: 30, to: 36 }, { key: 'motor.kv', from: 1950, to: 2050 }] },
    ]);
    const d = applyChanges(preset, changes, () => 'new');
    expect(d).toMatchObject({ id: 'new', name: 'Vanta 5 tuned', tune: { 'fc.p_roll': 50, 'fc.d_roll': 33 }, overrides: { 'motor.kv': 2050 } });
    expect(d.preset).toBeUndefined();
    expect(preset.tune).toEqual({ 'fc.p_roll': 50 });
    expect(applyChanges(d, [{ key: 'fc.d_roll', from: 33, to: 36 }], () => 'x').id).toBe('new');
    expect(tuneReader(d)('fc.d_roll')).toBe(33);
    expect(tuneReader(d)('fc.p_pitch')).toBe(47);
  });
});

describe('csv', () => {
  const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
  it('writes the column names of blackbox_decode and reads its own files back', () => {
    const log = fromSim(syntheticFlight({ seconds: 3 }), 'a');
    const text = toCsv(log).join('');
    const head = text.slice(0, text.indexOf('\n'));
    expect(head.startsWith('loopIteration, time (us), axisP[0], axisP[1], axisP[2], axisI[0], axisI[1], axisI[2], axisD[0], axisD[1], axisF[0], axisF[1], axisF[2], rcCommand[3], setpoint[0], setpoint[1], setpoint[2], setpoint[3], vbatLatest (V), amperageLatest (A), gyroADC[0]')).toBe(true);
    const back = parseCsv(enc(text), 'b');
    expect(back.hz).toBe(2000);
    expect(back.n).toBe(log.n);
    for (const [c, tol] of [['sp_roll', 0.01], ['sp_yaw', 0.01], ['gyro_yaw', 0.01], ['gyro_raw_pitch', 0.01], ['p_yaw', 0.1], ['d_pitch', 0.1], ['m2', 0.0004], ['throttle', 0.0002], ['vbat', 0.001], ['rpm1', 12]] as const) {
      let worst = 0;
      for (let i = 0; i < log.n; i += 7) worst = Math.max(worst, Math.abs(back.ch[c]![i] - log.ch[c]![i]));
      expect(worst, c).toBeLessThanOrEqual(tol);
    }
    // yaw to the right is negative in a real log
    const i = log.ch.sp_yaw!.findIndex((v) => v > 50);
    expect(Number(text.split('\n')[i + 1].split(', ')[head.split(', ').indexOf('setpoint[2]')])).toBeLessThan(-50);
  });
  it('reads a file of blackbox_decode with flags, holes, units and older firmware', () => {
    const rows = ['loopIteration, time (us), axisP[0], axisP[1], axisP[2], axisD[0], rcCommand[0], rcCommand[1], rcCommand[2], rcCommand[3], setpoint[0], setpoint[1], setpoint[2], setpoint[3], vbatLatest (V), amperageLatest (A), rssi, gyroADC[0], gyroADC[1], gyroADC[2], accSmooth[0], accSmooth[1], accSmooth[2], debug[0], debug[1], debug[2], motor[0], motor[1], motor[2], motor[3], eRPM[0], eRPM[1], eRPM[2], eRPM[3], flightModeFlags (flags), stateFlags (flags), failsafePhase (flags)'];
    for (let i = 0; i < 1200; i++) {
      if (i > 500 && i < 520) continue; // dropped frames
      const g = Math.round(200 * Math.sin(i / 40));
      rows.push(`${i * 8}, ${1e6 + i * 1000 + (i % 3)}, 5, -4, 3, 1, 100, 50, -250, 1500, ${g}, 10, ${-g}, 500, 24.50, 12.30, 900, ${g}, 11, ${-g}, 0, 0, 2048, ${g + 3}, 12, ${-g}, 1047, 1047, 158, 0, 1400, 1400, 1400, 1400, ARM|AIRMODE, 0, IDLE`);
    }
    rows.push('9600, 12, garbage');
    const log = parseCsv(enc(`${rows.join('\r\n')}\r\n`), 'real', parseHeaders('motor_poles,14\nmotorOutput,"158,2047"\nrollPID,"45,80,40"'));
    expect(log.hz).toBe(1000);
    expect(log.n).toBe(1200);
    expect(log.ch.sp_yaw![100]).toBeCloseTo(log.ch.sp_roll![100], 3);
    expect(log.ch.rc_yaw![9]).toBeCloseTo(0.5, 6);
    expect(log.ch.rc_throttle![9]).toBeCloseTo(0.5, 6);
    expect(log.ch.throttle![9]).toBeCloseTo(0.5, 6);
    expect(log.ch.m0![9]).toBeCloseTo((1047 - 48) / 1999, 6);
    expect(log.ch.m3![9]).toBe(0);
    expect(log.ch.rpm0![9]).toBeCloseTo(20000, 0);
    expect(log.ch.acc_y![9]).toBeCloseTo(1, 6);
    expect(log.ch.ibat![9]).toBeCloseTo(12.3, 4);
    expect(log.ch.gyro_raw_roll![9]).toBeCloseTo(log.ch.gyro_roll![9] + 3, 3);
    // the hole is bridged by a straight line
    const mid = log.ch.sp_roll![510];
    expect(mid).toBeCloseTo((Math.round(200 * Math.sin(500 / 40)) + Math.round(200 * Math.sin(520 / 40))) / 2, -1);
    expect(log.meta.notes.length).toBeGreaterThan(0);
  });
  it('reads high resolution logs and files of Blackbox Explorer', () => {
    const rows = ['"Firmware revision","Betaflight 2026.12"', '"blackbox_high_resolution","1"', '"ff_weight","120,125,120"', '"loopIteration","time","setpoint[0]","setpoint[1]","setpoint[2]","gyroADC[0]","gyroADC[1]","gyroADC[2]","motor[0]","vbatLatest"'];
    for (let i = 0; i < 400; i++) rows.push(`${i},${i * 500},1234,0,0,1200,0,-50,300,2480`);
    const log = parseCsv(enc(rows.join('\n')), 'x');
    expect(log.meta.firmware).toBe('Betaflight 2026.12');
    expect(log.ch.gyro_roll![5]).toBeCloseTo(120, 4);
    expect(log.ch.gyro_yaw![5]).toBeCloseTo(5, 4);
    expect(log.ch.vbat![5]).toBeCloseTo(24.8, 4);
    expect(tuneFromHeaders(log.meta.headers)).toEqual({ 'fc.f_roll': 120, 'fc.f_pitch': 125, 'fc.f_yaw': 120 });
  });
  it('explains what is wrong with other files', () => {
    expect(() => parseCsv(enc('H Product:Blackbox flight data recorder by Nicholas Sherlock\n'), 'x')).toThrow(CsvError);
    expect(() => parseCsv(enc('a,b\n1,2\n'), 'x')).toThrow(/column names/);
  });
  it('maps header settings of 4.5 and of newer firmware', () => {
    expect(tuneFromHeaders({ rollpid: '45,80,40', d_min: '30,34,0', dterm_lpf1_dyn_hz: '75,150', digitalidleoffset: '550' })).toMatchObject({ 'fc.p_roll': 45, 'fc.d_roll': 30, 'fc.d_max_roll': 40, 'fc.dterm_lpf1_dyn_max': 150, 'fc.motor_idle': 5.5 });
    expect(tuneFromHeaders({ rollpid: '45,80,30', d_max: '40,46,0' })).toMatchObject({ 'fc.d_roll': 30, 'fc.d_max_roll': 40 });
    expect(tuneFromHeaders({ anti_gravity_gain: '3500' })).toEqual({ 'fc.anti_gravity_gain': 80 });
  });
});

describe('physical fit', () => {
  /** Motors and one axis with known constants, flown by the same sticks. */
  const craft = (o: { kv: number; tau: number; accel: number; r: number }): FlightLog => {
    const n = HZ * 40;
    const u = pilotSetpoint(HZ, 40, 77, 260);
    const g = gaussian(rng(6));
    const m = pilotSetpoint(HZ, 40, 5, 0.35).map((v) => 0.45 + v);
    const ch: FlightLog['ch'] = { p_roll: u, i_roll: new Float32Array(n), f_roll: new Float32Array(n), throttle: m, m0: m, m1: m, m2: m, m3: m, sp_roll: u };
    const rpm = new Float32Array(n), vbat = new Float32Array(n), ibat = new Float32Array(n), gyro = new Float32Array(n), acc = new Float32Array(n);
    let w = 0, a = 0, r = m[0] * 25 * o.kv;
    for (let i = 0; i < n; i++) {
      ibat[i] = 90 * m[i] ** 2;
      vbat[i] = 25 - o.r * ibat[i] - i / HZ * 0.03;
      r += ((m[i] * vbat[i] * o.kv * (1 - 0.3 * m[i]) - r) / HZ) / o.tau;
      a += ((u[i] / 1000) * o.accel - a) / HZ / o.tau;
      w += a / HZ - (w * 0.5) / HZ;
      rpm[i] = r; gyro[i] = w + 0.3 * g(); acc[i] = 6 * m[i] ** 2;
    }
    Object.assign(ch, { rpm0: rpm, rpm1: rpm, rpm2: rpm, rpm3: rpm, vbat, ibat, gyro_roll: gyro, gyro_raw_roll: gyro, acc_y: acc });
    return { id: 'c', name: 'c', source: 'sim', hz: HZ, n, ch, markers: [], meta: { motorPoles: 14, headers: {}, notes: [] } };
  };
  it('recovers the differences between two quads', () => {
    const sim = fingerprint(craft({ kv: 1950, tau: 0.02, accel: 60000, r: 0.025 }));
    const real = fingerprint(craft({ kv: 2150, tau: 0.026, accel: 48000, r: 0.037 }));
    expect(real.rpmPerVolt! / sim.rpmPerVolt!).toBeCloseTo(2150 / 1950, 2);
    expect(real.lagMs! / sim.lagMs!).toBeCloseTo(1.3, 1);
    expect(real.authority[0]! / sim.authority[0]!).toBeCloseTo(0.8, 1);
    expect(sim.authority[0]!).toBeGreaterThan(50000);
    expect(sim.packMohm!).toBeCloseTo(25, 0);
    const s = suggestPhysics(real, sim, defaults);
    const to = (k: ParamKey): number => s.find((x) => x.key === k)!.to;
    expect(Math.abs(to('motor.kv') / 1950 - 2150 / 1950)).toBeLessThan(0.02);
    expect(Math.abs(to('batt.r_cell') - (0.0042 + 0.002))).toBeLessThan(0.0002);
    expect(to('motor.j') / 2.6e-6).toBeGreaterThan(1.2);
    expect(to('veh.i_roll') / 0.0031).toBeGreaterThan(1.15);
    expect(suggestPhysics(sim, sim, defaults)).toEqual([]);
  });
});

const WASM = new URL('../public/airmode_sim.wasm', import.meta.url);
describe.skipIf(!existsSync(WASM))('with the simulator', () => {
  let sim: ISim;
  beforeAll(async () => { sim = await instantiate(new WebAssembly.Module(readFileSync(WASM))); });
  const sticks = fromSim(syntheticFlight({ seconds: 24, seed: 7 }), 'sticks');
  const vanta = PRESETS[0];

  it('flies the sticks of a log again, in time with it', () => {
    const log = refly(sim, sticks, toSimParams(vanta), 'again');
    const m = align(sticks, log);
    expect(m.r).toBeGreaterThan(0.999);
    expect(Math.abs(m.offset)).toBeLessThan(0.001);
    expect(log.n / log.hz).toBeGreaterThan(23.9);
    // setpoint for setpoint the same, even where the original is steep
    let worst = 0;
    for (let i = 200; i < Math.min(log.n, sticks.n) - 200; i++) worst = Math.max(worst, Math.abs(log.ch.sp_roll![i] - sticks.ch.sp_roll![i]));
    expect(worst).toBeLessThan(25);
    const frame = analyse(log).axes[0].resonances[0];
    expect(Math.abs(frame.hz / toSimParams(vanta)[P['imu.frame_res_hz']] - 1)).toBeLessThan(0.06);
  }, 60000);
  it('gives advice that tames a rough tune in one go', () => {
    const rough = { ...vanta, tune: { ...vanta.tune, 'fc.p_roll': 105, 'fc.p_pitch': 105, 'fc.d_roll': 8, 'fc.d_pitch': 8, 'fc.d_max_roll': 0, 'fc.d_max_pitch': 0 } };
    const over = (d: DroneConfig) => { const r = analyse(refly(sim, sticks, toSimParams(d), 'x')); return { r, os: Math.max(r.axes[0].step!.flick.overshoot, r.axes[1].step!.flick.overshoot) }; };
    const before = over(rough), after = over(applyChanges(rough, mergeChanges(advise(before.r, tuneReader(rough))), () => 'x'));
    expect(before.os).toBeGreaterThan(40);
    expect(after.os).toBeLessThan(8);
    expect(after.r.propwash!).toBeGreaterThan(before.r.propwash! + 40);
  }, 60000);
  it('finds the physical numbers of another quad from its log', () => {
    const start = toSimParams(vanta);
    const other = start.slice();
    const truth: Partial<Record<ParamKey, number>> = { 'motor.kv': 1.1, 'veh.i_roll': 1.2, 'veh.i_pitch': 1.15, 'veh.i_yaw': 1.1, 'batt.r_cell': 1.5, 'motor.j': 1.3, 'prop.j': 1.3, 'prop.ct_scale': 0.9, 'imu.noise_dps': 2 };
    for (const [k, f] of Object.entries(truth)) other[P[k as ParamKey]] *= f;
    const fit = fitPhysics(fingerprint(refly(sim, sticks, other, 'real')), (p) => fingerprint(refly(sim, sticks, p, 'sim')), start);
    expect(fit.before).toBeGreaterThan(15);
    expect(fit.after).toBeLessThan(5);
    for (const [k, f] of Object.entries(truth)) expect(Math.abs(fit.list.find((s) => s.key === k)!.ratio / f - 1), k).toBeLessThan(k === 'imu.noise_dps' ? 0.15 : 0.07);
  }, 90000);
});

describe('flight', () => {
  /** Laps on an ellipse at a speed given as a function of the angle. */
  const fly = (laps: number, speedAt: (lap: number, angle: number) => number): Recording => {
    const pos = (a: number): [number, number, number] => [40 * Math.cos(a), 6 + 2 * Math.sin(2 * a), 25 * Math.sin(a)];
    const out: number[] = [];
    let a = -0.6;
    const h = 1 / 50 / 20;
    for (let i = 0; a < 2 * Math.PI * laps + 0.4; i++) {
      out.push(i / 50, ...pos(a), 0, 0, 0, 1, 0.4, 0, 0, 0);
      for (let k = 0; k < 20; k++) { const rate = Math.hypot(40 * Math.sin(a), 4 * Math.cos(2 * a), 25 * Math.cos(a)); a += (speedAt(Math.max(0, Math.floor(a / (2 * Math.PI))), a % (2 * Math.PI)) / rate) * h; }
    }
    return { version: 1, hz: 50, stride: 12, data: Float32Array.from(out), drone: {} as DroneConfig, map: 'm', date: '' };
  };
  const gate = { pos: [40, 6, 0] as [number, number, number], dir: [0, 0, 1] as [number, number, number], reach: 3 };

  it('derives speed, load and distance', () => {
    const R = 20, w = 1.5;
    const data: number[] = [];
    for (let i = 0; i < 500; i++) { const t = i / 50; data.push(t, R * Math.cos(w * t), 5, R * Math.sin(w * t), 0, 0, 0, 1, 0.5, 0, 0, 0); }
    const k = track({ data: Float32Array.from(data, (v, i) => (i % 12 === 0 ? v : Math.round(v * 1000) / 1000)), hz: 50, stride: 12 });
    const s = stats(k);
    expect(k.speed[200]).toBeCloseTo(R * w, 1);
    expect(k.g[200]).toBeCloseTo(Math.hypot(1, (R * w * w) / 9.80665), 1);
    expect(s.distance).toBeCloseTo(R * w * s.duration, 0);
    expect(s.meanSpeed).toBeCloseTo(30, 0);
    expect(k.g[0]).toBeGreaterThan(4);
  });
  it('finds laps by gate, by times and on its own', () => {
    const k = track(fly(3, (lap) => 18 + 2 * lap));
    const laps = lapsByGate(k, gate);
    expect(laps).toHaveLength(3);
    const len = k.dist[indexAt(k, laps[0].end)] - k.dist[indexAt(k, laps[0].start)];
    expect(laps[0].time).toBeCloseTo(len / 18, 1);
    expect(laps[2].time).toBeCloseTo(len / 22, 1);
    expect(crossings(k, { ...gate, dir: [0, 0, -1] })).toEqual([]);
    const own = findLaps(k);
    expect(own.length).toBeGreaterThanOrEqual(2);
    expect(own[0].time).toBeGreaterThan(laps[1].time - 0.4);
    expect(own[0].time).toBeLessThan(laps[0].time + 0.1);
    const t = lapsByTimes(k, [4, 5], 12);
    expect(t).toEqual([{ start: 3, end: 7, time: 4 }, { start: 7, end: 12, time: 5 }]);
    expect(findLaps(track({ data: Float32Array.from({ length: 12 * 400 }, (_, i) => (i % 12 === 0 ? i / 600 : i % 12 === 1 ? i / 50 : i % 12 === 7 ? 1 : 0)), hz: 50, stride: 12 }))).toEqual([]);
  });
  it('shows where a lap loses time', () => {
    // lap 1 brakes from 20 to 10 m/s for a tenth of the course, starting half way round
    const slow = (lap: number, a: number): number => (lap === 1 && a > Math.PI && a < Math.PI + 0.6 ? 10 : 20);
    const k = track(fly(2, slow));
    const [ref, lap] = lapsByGate(k, gate);
    const d = lapDelta(k, ref, k, lap);
    const n = d.delta.length - 1;
    expect(d.delta[n]).toBeCloseTo(lap.time - ref.time, 5);
    expect(Math.abs(d.delta[Math.round(n * 0.4)])).toBeLessThan(0.03);
    expect(d.delta[Math.round(n * 0.75)]).toBeCloseTo(lap.time - ref.time, 1);
    expect(d.speed[Math.round(n * 0.53)]).toBeCloseTo(10, 0);
    expect(Math.max(...d.apart)).toBeLessThan(0.3);
    const [z] = lossZones(d);
    const total = d.dist[n];
    expect(z.from / total).toBeGreaterThan(0.42);
    expect(z.to / total).toBeLessThan(0.65);
    expect(z.loss).toBeGreaterThan((lap.time - ref.time) * 0.7);
  });
  it('does not count a respawn as flying', () => {
    const r = fly(1, () => 20);
    for (let i = 100 * 12; i < r.data.length; i += 12) r.data[i + 1] += 500;
    const k = track(r);
    expect(k.cut[100]).toBe(1);
    expect(stats(k).maxSpeed).toBeLessThan(21);
  });
});

describe('comparison', () => {
  it('lays a cut of the same flight over the original', () => {
    const log = fromSim(syntheticFlight({ seconds: 40 }), 'a');
    const part = slice(log, 11.37, 29);
    const m = align(log, part);
    expect(m.offset).toBeCloseTo(11.37, 2);
    expect(m.r).toBeGreaterThan(0.98);
    expect(align(part, log).offset).toBeCloseTo(-11.37, 2);
    expect(align(log, fromSim(syntheticFlight({ seconds: 40, seed: 99 }), 'b')).r).toBeLessThan(0.45);
  });
  it('names the better log per line', () => {
    const a = analyse(fromSim(syntheticFlight({ seconds: 20, loop: [[95, 0.35, 0.004], [80, 0.6, 0.004], [60, 0.8, 0.005]] }), 'a'));
    const b = analyse(fromSim(syntheticFlight({ seconds: 20, loop: [[95, 0.7, 0.004], [80, 0.6, 0.004], [60, 0.8, 0.005]] }), 'b'));
    const rows = compareReports(a, b, 0);
    expect(rows.find((r) => r.id === 'overshoot')!.winner).toBe('b');
    expect(rows.find((r) => r.id === 'dnoise')!.winner).toBeNull();
    expect(compareReports(a, null, 2).find((r) => r.id === 'dnoise')).toBeUndefined();
  });
});
