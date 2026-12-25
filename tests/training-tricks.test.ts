// Trick recognition: drawn motions, flown programs on the built-in craft and on the real physics, noise, uneven frames, and ordinary flying.
import { describe, expect, it } from 'vitest';
import { S, STATE_COUNT } from '../src/sim/gen';
import type { Quat, Vec3 } from '../src/core/types';
import { BAR, CIRCUIT, WALL } from '../src/game/lessons/field';
import { trickProgram } from '../src/game/lessons/demo';
import { Flight } from '../src/game/lessons/flight';
import type { Craft } from '../src/game/lessons/ghost';
import { attitudeQuat, headingQuat, MiniQuad } from '../src/game/lessons/model';
import { AutoPilot, type AutoPilotOptions } from '../src/game/lessons/pilot';
import type { DemoOp } from '../src/game/lessons/types';
import { lessonById, LESSON_DEFS } from '../src/game/lessons/index';
import { simProbe, TrickDetector, trickPoints, TRICKS, type Probe, type TrickEvent, type TrickId } from '../src/game/tricks';
import { I } from '../src/sim/gen';
import { hasSim, newSim, realCraft, wallRay } from './training.helpers';

const STICKS = { roll: 0, pitch: 0, yaw: 0, throttle: 0.3 };
/** Repeatable noise. */
function random(seed: number): () => number { let a = seed; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const gauss = (r: () => number): number => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

// ───────── drawn motions

interface Leg { axis?: 'roll' | 'pitch' | 'yaw'; deg?: number; rate?: number; wait?: number }
/** Rotations with soft starts and stops on a craft that otherwise coasts. */
function draw(legs: Leg[], o: { q?: Quat; v?: Vec3; frame?: (i: number) => number; noise?: number } = {}): TrickEvent[] {
  const events: TrickEvent[] = [], det = new TrickDetector(), f = new Flight(), s = new Float32Array(STATE_COUNT), r = random(7);
  det.onTrick = (e) => events.push({ ...e });
  const q: Quat = o.q ? [...o.q] : [0, 0, 0, 1], v = o.v ?? [0, 0, -3], p: Vec3 = [0, 20, 0];
  let i = 0;
  const step = (w: Vec3): void => {
    const dt = o.frame?.(i++) ?? 1 / 60, n = 8, h = dt / n;
    for (let k = 0; k < n; k++) {
      const [x, y, z, c] = q, a = w[0] * h * 0.5, b = w[1] * h * 0.5, d = w[2] * h * 0.5;
      q[0] = x + c * a + y * d - z * b; q[1] = y + c * b + z * a - x * d; q[2] = z + c * d + x * b - y * a; q[3] = c - x * a - y * b - z * d;
      const l = Math.hypot(...q); for (let j = 0; j < 4; j++) q[j] /= l;
    }
    for (let k = 0; k < 3; k++) { p[k] += v[k] * dt; s[S.px + k] = p[k]; s[S.vx + k] = v[k]; s[S.wx + k] = w[k] + (o.noise ? (gauss(r) * o.noise * Math.PI) / 180 : 0); }
    for (let k = 0; k < 4; k++) s[S.qx + k] = q[k];
    s[S.armed] = 1; s[S.agl] = p[1];
    f.update(s, STICKS, dt);
    det.update(f);
  };
  for (const leg of legs) {
    if (leg.wait) { for (let t = 0; t < leg.wait; t += 1 / 60) step([0, 0, 0]); continue; }
    const total = Math.abs(leg.deg!), rate = leg.rate ?? 500, sign = -Math.sign(leg.deg!), at = leg.axis === 'pitch' ? 0 : leg.axis === 'yaw' ? 1 : 2;
    // Raised cosine: covers `total` degrees at a peak of `rate`
    const time = (2 * total) / rate, count = Math.max(6, Math.round(time * 60)), w: Vec3 = [0, 0, 0];
    let done = 0;
    for (let k = 0; k < count; k++) { const u = (k + 0.5) / count, x = (total / count) * (1 - Math.cos(2 * Math.PI * u)); done += x; const dt = o.frame?.(i) ?? 1 / 60; w[at] = (sign * x * Math.PI) / 180 / dt; step(w); }
    expect(done).toBeCloseTo(total, 3);
  }
  for (let k = 0; k < 90; k++) step([0, 0, 0]);
  return events;
}
const names = (e: TrickEvent[]): string => e.map((x) => (x.count > 1 ? `${x.id}x${x.count}` : x.id)).join(' ');

describe('drawn rotations', () => {
  it('counts turns, whatever the speed of the rotation', () => {
    for (const rate of [260, 500, 900, 1400]) {
      expect(names(draw([{ axis: 'roll', deg: 360, rate }]))).toBe('roll');
      expect(names(draw([{ axis: 'roll', deg: -720, rate }]))).toBe('rollx2');
      expect(names(draw([{ axis: 'pitch', deg: 1080, rate }]))).toBe('front_flipx3');
      expect(names(draw([{ axis: 'pitch', deg: -360, rate }]))).toBe('back_flip');
      expect(names(draw([{ axis: 'yaw', deg: 720, rate }]))).toBe('yaw_spinx2');
    }
  });
  it('accepts 40 degrees too much or too little and reports it', () => {
    for (const d of [-40, -20, 20, 40]) { const e = draw([{ axis: 'roll', deg: 360 + d }]); expect(names(e)).toBe('roll'); expect(e[0].over).toBeGreaterThan(d - 6); expect(e[0].over).toBeLessThan(d + 6); }
    expect(draw([{ axis: 'roll', deg: 360 }])[0].quality).toBeGreaterThan(draw([{ axis: 'roll', deg: 400 }])[0].quality);
  });
  it('gives nothing for a wobble, a steep bank or half a roll', () => {
    expect(names(draw([{ axis: 'roll', deg: 80 }, { axis: 'roll', deg: -80 }]))).toBe('');
    expect(names(draw([{ axis: 'yaw', deg: 180 }]))).toBe('');
    expect(names(draw([{ axis: 'pitch', deg: 60 }, { wait: 0.3 }, { axis: 'pitch', deg: -60 }]))).toBe('');
    expect(names(draw([{ axis: 'roll', deg: 240 }]))).toBe('');
  });
  it('reads chains: juicy flick, cube, a roll with a pause', () => {
    expect(names(draw([{ axis: 'pitch', deg: -180 }, { wait: 0.4 }, { axis: 'pitch', deg: 180 }]))).toBe('juicy_flick');
    expect(names(draw([{ axis: 'pitch', deg: 180, rate: 1000 }, { axis: 'roll', deg: 360, rate: 1000 }, { axis: 'pitch', deg: 180, rate: 1000 }]))).toBe('rubiks_cube');
    expect(names(draw([{ axis: 'roll', deg: 180 }, { wait: 0.2 }, { axis: 'roll', deg: 180 }]))).toBe('roll');
  });
  it('two rolls with a second between them are two tricks', () => { expect(names(draw([{ axis: 'roll', deg: 360 }, { wait: 1 }, { axis: 'roll', deg: 360 }]))).toBe('roll roll'); });
  it('starts upside down as well', () => {
    const e = draw([{ axis: 'roll', deg: 360 }, { wait: 0.2 }, { axis: 'roll', deg: 180 }], { q: attitudeQuat(0, 0, 180) });
    expect(e.some((x) => x.id === 'roll')).toBe(true);
  });
  it('does not mind uneven frames and a noisy gyro', () => {
    const frame = (i: number): number => 0.004 + random(i * 131 + 3)() * 0.03;
    for (const noise of [0, 15, 30]) {
      expect(names(draw([{ axis: 'roll', deg: 360 }], { frame, noise }))).toBe('roll');
      expect(names(draw([{ axis: 'pitch', deg: -720 }], { frame, noise }))).toBe('back_flipx2');
      expect(names(draw([{ axis: 'pitch', deg: -180 }, { wait: 0.4 }, { axis: 'pitch', deg: 180 }], { frame, noise }))).toBe('juicy_flick');
      expect(names(draw([{ wait: 6 }], { frame, noise }))).toBe('');
    }
  });
});

// ───────── flown motions

interface Start { id: TrickId; y: number; v: number; at?: Vec3; /** also accepted besides the trick itself */ also?: TrickId[]; loops?: boolean }
/** Every trick with a program and the entry it needs. */
const FLOWN: Start[] = [
  { id: 'roll', y: 9, v: 0 }, { id: 'front_flip', y: 9, v: 0 }, { id: 'back_flip', y: 9, v: 0 }, { id: 'yaw_spin', y: 8, v: 0 }, { id: 'inverted', y: 14, v: 4 },
  { id: 'split_s', y: 20, v: 8 }, { id: 'immelmann', y: 6, v: 12 }, { id: 'juicy_flick', y: 12, v: 4 }, { id: 'rubiks_cube', y: 14, v: 3 }, { id: 'trippy_spin', y: 20, v: 0 },
  { id: 'power_loop', y: 2.4, v: 7, at: [BAR.at[0], 0, BAR.at[2] + 16] }, { id: 'matty_flip', y: 6.5, v: 5, at: [BAR.at[0], 0, BAR.at[2] + 14] },
  { id: 'dive', y: 45, v: 2, also: ['freefall'] }, { id: 'stall_turn', y: 8, v: 13 },
];
interface Fly { craft?: Craft; pilot?: Partial<AutoPilotOptions>; probe?: Probe | null; noise?: number; max?: number; dt?: number }
function flown(program: DemoOp[], at: Vec3, v: number, o: Fly = {}): { events: TrickEvent[]; f: Flight } {
  const quad = o.craft ? null : new MiniQuad(), craft: Craft = o.craft ?? quad!, dt = o.dt ?? 0.01, r = random(11);
  const pilot = new AutoPilot({ hover: quad ? quad.hoverThrottle : 0.3, ...o.pilot }), f = new Flight(), seen = new Flight(), noisy = new Float32Array(STATE_COUNT);
  const det = new TrickDetector(o.probe ?? null), events: TrickEvent[] = [];
  det.onTrick = (e) => events.push({ ...e });
  const q = headingQuat(0), vel: Vec3 = [0, 0, -v];
  craft.reset(at, q);
  craft.input[I.mode] = 0;
  // Arm in the air, then start with the wanted speed
  for (let t = 0; t < 0.5; t += dt) { const i = craft.input; i[I.roll] = i[I.pitch] = i[I.yaw] = i[I.throttle] = 0; i[I.arm] = t > 0.05 ? 1 : 0; craft.step(dt); }
  craft.teleport(at, q, vel);
  pilot.out.arm = true;
  f.update(craft.state, pilot.out, 0);
  pilot.run([{ do: 'level', s: 0.3 }, ...program, { do: 'level', s: 1 }]);
  for (let t = 0; t < (o.max ?? 40) && !pilot.done; t += dt) {
    const k = pilot.update(f, dt), i = craft.input;
    i[I.roll] = k.roll; i[I.pitch] = k.pitch; i[I.yaw] = k.yaw; i[I.throttle] = k.throttle; i[I.arm] = 1;
    craft.step(dt);
    f.update(craft.state, k, dt);
    if (o.noise) { noisy.set(craft.state); for (const a of [S.wx, S.wy, S.wz]) noisy[a] += (gauss(r) * o.noise * Math.PI) / 180; seen.update(noisy, k, dt); det.update(seen); } else det.update(f);
  }
  return { events, f };
}
const entry = (s: Start): Vec3 => [s.at?.[0] ?? 0, s.y, s.at?.[2] ?? 0];
function check(s: Start, events: TrickEvent[]): void {
  const mine = events.filter((e) => e.id === s.id), rest = events.filter((e) => e.id !== s.id && !s.also?.includes(e.id));
  expect(names(events)).toContain(s.id);
  expect(mine.length, names(events)).toBe(1);
  expect(names(rest)).toBe('');
  expect(trickPoints(mine[0])).toBeGreaterThan(40);
  expect(Number.isFinite(mine[0].duration + mine[0].floor + mine[0].drop)).toBe(true);
}

describe('flown tricks', () => {
  for (const s of FLOWN) {
    it(s.id, () => check(s, flown(trickProgram(s.id, s.at && BAR.at), entry(s), s.v).events));
    it(`${s.id} with a noisy gyro`, () => check(s, flown(trickProgram(s.id, s.at && BAR.at), entry(s), s.v, { noise: 22 }).events));
  }
  it('ordinary flying is not a trick', () => {
    const quiet: [string, DemoOp[], Vec3][] = [
      ['hover', [{ do: 'hover', at: [0, 3, 0], s: 8 }], [0, 3, 0]],
      ['slalom', [{ do: 'fly', path: { kind: 'points', points: [[0, 3, 0], [8, 3, -14], [-8, 3, -28], [8, 3, -42], [-8, 3, -56], [0, 3, -70]] }, speed: 9, look: 'path' }], [0, 3, 0]],
      ['circuit', [{ do: 'race', gates: CIRCUIT, laps: 2, speed: 17 }], [CIRCUIT[0].at[0], 2, CIRCUIT[0].at[2] + 12]],
      ['climb and sink', [{ do: 'climb', to: 14 }, { do: 'climb', to: 3 }], [0, 3, 0]],
      ['braking', [{ do: 'fly', path: { kind: 'points', points: [[0, 4, 0], [0, 4, -70]] }, speed: 16, look: 'path' }, { do: 'level', s: 2 }], [0, 4, 0]],
    ];
    for (const [name, ops, at] of quiet) for (const noise of [0, 22]) expect(names(flown(ops, at, 0, { noise }).events), name).toBe('');
  });
});

// ───────── surfaces and long manoeuvres

/** Flies along a given path without physics: only what the detector sees counts. */
function glide(path: (t: number) => Vec3, seconds: number, o: { probe?: Probe; att?: (t: number) => Quat; throttle?: number; ground?: number } = {}): TrickEvent[] {
  const det = new TrickDetector(o.probe ?? null), f = new Flight(), s = new Float32Array(STATE_COUNT), events: TrickEvent[] = [], dt = 1 / 90;
  det.onTrick = (e) => events.push({ ...e });
  for (let t = 0; t < seconds; t += dt) {
    const p = path(t), b = path(t + 1e-3), a = path(t - 1e-3);
    for (let k = 0; k < 3; k++) { s[S.px + k] = p[k]; s[S.vx + k] = (b[k] - a[k]) / 2e-3; }
    s.set(o.att?.(t) ?? [0, 0, 0, 1], S.qx);
    s[S.armed] = 1; s[S.agl] = p[1] - (o.ground ?? 0);
    f.update(s, { ...STICKS, throttle: o.throttle ?? 0.3 }, dt);
    det.update(f);
  }
  return events;
}
const wall = simProbe({ raycast: wallRay });
describe('long manoeuvres', () => {
  it('orbit: once around with the nose on the centre, not with the nose ahead', () => {
    const r = 6, w = 1.1, path = (t: number): Vec3 => [Math.sin(w * t) * r, 3, -Math.cos(w * t) * r], deg = (t: number): number => (w * t * 180) / Math.PI;
    const e = glide(path, 6.4, { att: (t) => headingQuat(deg(t) + 180) });
    expect(names(e)).toBe('orbit');
    expect(e[0].value).toBeCloseTo(r, 0);
    expect(names(glide(path, 6.4, { att: (t) => headingQuat(deg(t) + 90) }))).toBe('');
  });
  it('wall ride along the long wall', () => {
    const x = WALL.x - WALL.thick / 2 - 1.2, run = WALL.from - WALL.to;
    const e = glide((t) => [x, 3, WALL.from + 10 - 9 * t], (run + 20) / 9, { probe: wall });
    expect(names(e)).toBe('wall_ride');
    expect(e[0].value).toBeGreaterThan(run * 0.9);
    expect(names(glide((t) => [x - 1.5, 3, WALL.from + 10 - 9 * t], (run + 20) / 9, { probe: wall }))).toBe('');
  });
  it('gap: narrow on both sides for a moment', () => {
    const slot: Probe = { ny: 0, cast: (_x, _y, z, dx, dy) => (Math.abs(dy) > 0.5 || Math.abs(z + 20) > 0.6 || Math.abs(dx) < 0.5 ? -1 : 0.7) };
    const e = glide((t) => [0, 2, -10 * t], 4, { probe: slot });
    expect(names(e)).toBe('gap');
    expect(e[0].value).toBeCloseTo(1.4, 1);
  });
  it('throttle cut: counted from 4 m of free fall', () => {
    const drop = (t: number): Vec3 => [0, 30 - (t < 1.5 ? 4.9 * t * t : 11 + 14.7 * (t - 1.5) * Math.exp(-(t - 1.5))), 0];
    const det = new TrickDetector(), f = new Flight(), s = new Float32Array(STATE_COUNT), events: TrickEvent[] = [];
    det.onTrick = (e) => events.push({ ...e });
    for (let t = 0; t < 3; t += 0.01) { s[S.py] = drop(t)[1]; s[S.vy] = t < 1.5 ? -9.8 * t : -14.7 * Math.exp(-3 * (t - 1.5)); s[S.qw] = 1; s[S.armed] = 1; s[S.agl] = s[S.py]; f.update(s, { ...STICKS, throttle: t < 1.5 ? 0 : 0.6 }, 0.01); det.update(f); }
    expect(names(events)).toContain('freefall');
  });
  it('a crash ends everything that was open', () => {
    const det = new TrickDetector(), f = new Flight(), s = new Float32Array(STATE_COUNT), events: TrickEvent[] = [];
    det.onTrick = (e) => events.push({ ...e });
    s[S.qw] = 1; s[S.armed] = 1; s[S.agl] = 3;
    for (let i = 0; i < 40; i++) { s[S.wz] = -8; f.update(s, STICKS, 0.01); det.update(f); }
    expect(det.busy).toBe(true);
    s[S.crashed] = 1; f.update(s, STICKS, 0.01); det.update(f);
    expect(det.busy).toBe(false);
    expect(events).toEqual([]);
  });
});

describe('points', () => {
  const e: TrickEvent = { id: 'roll', count: 1, value: 0, t: 0, duration: 1, drop: 0, floor: 20, quality: 1, over: 0, x: 0, y: 0, z: 0 };
  it('more turns, cleaner and lower give more', () => {
    expect(trickPoints({ ...e, count: 2 })).toBeGreaterThan(trickPoints(e));
    expect(trickPoints({ ...e, quality: 0.4 })).toBeLessThan(trickPoints(e));
    expect(trickPoints({ ...e, floor: 1 })).toBeGreaterThan(trickPoints(e));
    expect(trickPoints({ ...e, id: 'gap', value: 0.8 })).toBeGreaterThan(trickPoints({ ...e, id: 'gap', value: 3 }));
  });
  it('every trick has a name in both languages and a lesson that exists', () => {
    for (const [id, t] of Object.entries(TRICKS)) { expect(t.name.en && t.name.tr, id).toBeTruthy(); expect(lessonById(t.lesson!), `${id} -> ${t.lesson}`).toBeTruthy(); }
  });
});

describe.skipIf(!hasSim)('flown tricks on the real physics', async () => {
  const sim = await newSim();
  const { options } = realCraft(sim, LESSON_DEFS.find((d) => d.id === 'roll')!);
  for (const s of FLOWN) it(s.id, () => check(s, flown(trickProgram(s.id, s.at && BAR.at), entry(s), s.v, { craft: sim, pilot: options.pilot, dt: 1 / 120 }).events), 30_000);
});
