// The curriculum as data: order, languages, criteria, suggestions, marks in the world, and the building blocks of the runner.
import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../src/core/types';
import { FIELD_RADIUS, fieldHeight } from '../src/game/lessons/field';
import { smoothScore, StickMeter, wrap180 } from '../src/game/lessons/flight';
import { crossGate, FAILS, gateFrame, inZone, VIOLATIONS } from '../src/game/lessons/goals';
import { CHAPTERS, knownLessons, LESSON_DEFS, lessonById, LESSONS, lessonStates, LessonRunner, nextLesson, startingPoint } from '../src/game/lessons/index';
import { measureSnap } from '../src/game/lessons/lab';
import { stepMarkers } from '../src/game/lessons/marks';
import { headingQuat, MiniQuad } from '../src/game/lessons/model';
import { criterionText } from '../src/game/lessons/stars';
import { FAIL_TIPS, TIPS } from '../src/game/lessons/tips';
import { gateLine, Track } from '../src/game/lessons/track';
import type { GateSpec, LessonDef } from '../src/game/lessons/types';
import { PRESETS } from '../src/drone/index';
import { I } from '../src/sim/gen';

const texts = (x: unknown, out: { en: string; tr: string }[] = []): { en: string; tr: string }[] => {
  if (x && typeof x === 'object') { const o = x as Record<string, unknown>; if (typeof o.en === 'string' && typeof o.tr === 'string') out.push(o as never); else for (const v of Object.values(o)) texts(v, out); }
  return out;
};

describe('curriculum', () => {
  it('has at least 36 lessons in at least 8 chapters, in order and without duplicates', () => {
    expect(LESSONS.length).toBeGreaterThanOrEqual(36);
    expect(CHAPTERS.length).toBeGreaterThanOrEqual(8);
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
    LESSONS.forEach((l, i) => expect(l.order).toBe(i));
    const order = LESSONS.map((l) => CHAPTERS.findIndex((c) => c.id === l.category));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    for (const c of CHAPTERS) expect(LESSONS.filter((l) => l.category === c.id).length, c.id).toBeGreaterThanOrEqual(4);
  });
  it('recommends only earlier lessons and existing drones', () => {
    for (const l of LESSONS) {
      for (const a of l.after) { const x = LESSONS.find((y) => y.id === a); expect(x, `${l.id} after ${a}`).toBeTruthy(); expect(x!.order).toBeLessThan(l.order); }
      expect(PRESETS.some((d) => d.id === l.drone), `${l.id}: ${l.drone}`).toBe(true);
      expect(l.minutes).toBeGreaterThan(0); expect(l.minutes).toBeLessThanOrEqual(15);
    }
  });
  it('speaks both languages everywhere', () => {
    const all = [...texts(LESSON_DEFS), ...texts(CHAPTERS), ...texts(TIPS), ...texts(FAILS), ...texts(VIOLATIONS), ...texts(FAIL_TIPS)];
    expect(all.length).toBeGreaterThan(500);
    for (const t of all) { expect(t.en.trim().length, t.tr).toBeGreaterThan(0); expect(t.tr.trim().length, t.en).toBeGreaterThan(0); expect(`${t.en}${t.tr}`).not.toMatch(/undefined|NaN|TODO|\s{2}/); }
    // Sentences that were forgotten in translation
    const same = all.filter((t) => t.en === t.tr && t.en.split(' ').length > 3).map((t) => t.en);
    expect(same).toEqual([]);
  });
  it('three stars are never easier than two', () => {
    for (const d of LESSON_DEFS) for (const b of d.three) for (const a of d.two) if (a.m === b.m) { if (a.max !== undefined && b.max !== undefined) expect(b.max, `${d.id} ${a.m}`).toBeLessThanOrEqual(a.max); if (a.min !== undefined && b.min !== undefined) expect(b.min, `${d.id} ${a.m}`).toBeGreaterThanOrEqual(a.min); }
  });
  it('criteria read like sentences', () => {
    expect(criterionText({ m: 'resets', max: 0 }).en).toBe('First try, no restarts');
    expect(criterionText({ m: 'time', max: 20 }).en).toBe('Time 20 s or less');
    expect(criterionText({ m: 'time', max: 20 }).tr).toBe('Süre en fazla 20 sn');
  });
  it('shows where to fly: every step with a place has a mark, inside the field', () => {
    for (const d of LESSON_DEFS) for (const s of d.steps) {
      const m = stepMarkers(s, d.map ? [[0, 5, 0], [9, 5, 9], [20, 6, 4], [30, 7, 0], [40, 5, 4]] : []);
      if (['visit', 'path', 'land', 'orbit', 'track'].includes(s.goal.type)) expect(m.length, `${d.id}/${s.id}`).toBeGreaterThan(0);
      if (!d.map) for (const x of m) if (x.at) { expect(Math.hypot(x.at[0], x.at[2])).toBeLessThan(FIELD_RADIUS); expect(x.at[1]).toBeGreaterThan(fieldHeight(x.at[0], x.at[2]) - 0.3); }
    }
  });
});

describe('what to fly next', () => {
  it('starts at the first lesson, goes on in order, follows the pilot who jumps ahead', () => {
    expect(nextLesson({})!.id).toBe('first-arm');
    expect(nextLesson({ 'first-arm': { stars: 1 } })!.order).toBe(1);
    const p = { 'power-loop': { stars: 3 } }, known = knownLessons(p);
    for (const a of lessonById('power-loop')!.after!) expect(known.has(a)).toBe(true);
    expect(lessonStates(p)['power-loop']).toBe('done');
    expect(known.has(nextLesson(p)!.id)).toBe(false);
  });
  it('one star proves the lesson, not what it builds on', () => { expect(knownLessons({ 'power-loop': { stars: 1 } })).toEqual(new Set(['power-loop'])); });
  it('never locks anything and comes back for missing stars', () => {
    expect(new Set(Object.values(lessonStates({})))).toEqual(new Set(['next', 'early']));
    expect(new Set(Object.values(lessonStates({ 'hover-acro': { stars: 2 } })))).toEqual(new Set(['done', 'next', 'open', 'early']));
    const all = Object.fromEntries(LESSONS.map((l) => [l.id, { stars: l.id === 'slalom' ? 1 : l.id === 'roll' ? 2 : 3 }]));
    expect(nextLesson(all)!.id).toBe('slalom');
    expect(nextLesson(Object.fromEntries(LESSONS.map((l) => [l.id, { stars: 3 }])))).toBeUndefined();
  });
  it('offers a start for pilots with experience', () => { for (const e of ['new', 'angle', 'acro', 'expert'] as const) expect(lessonById(startingPoint(e)), e).toBeTruthy(); });
});

describe('building blocks', () => {
  it('gates: direction, frame, and a pass between two frames', () => {
    const g = gateFrame({ at: [0, 2, 0], heading: 0, size: [2, 2] }), pass = crossGate(g, 0.4, 2.2, 5, 0.4, 2.2, -5)!;
    expect(pass.hit).toBe(true); expect(pass.dir).toBe(1); expect(pass.u).toBeCloseTo(0.4); expect(pass.v).toBeCloseTo(0.2);
    expect(crossGate(g, 0, 2, -5, 0, 2, 5)!.dir).toBe(-1);
    expect(crossGate(g, 1.6, 2, 1, 1.6, 2, -1)?.hit ?? false).toBe(false);
    expect(crossGate(g, 0, 2, 5, 0, 2, 3)).toBeNull();
    const down = gateFrame({ at: [0, 5, 0], heading: 0, pitch: -90, size: [2, 2] });
    expect(crossGate(down, 0, 8, 0, 0, 3, 0)!.dir).toBe(1);
  });
  it('zones', () => {
    expect(inZone({ shape: 'box', at: [0, 2, 0], half: [2, 1, 1], heading: 90 }, 0, 2, 1.8, 1)).toBe(true);
    expect(inZone({ shape: 'box', at: [0, 2, 0], half: [2, 1, 1], heading: 90 }, 1.8, 2, 0, 1)).toBe(false);
    expect(inZone({ shape: 'sphere', at: [0, 2, 0], r: 1 }, 0, 3.1, 0, 1)).toBe(false);
    expect(inZone({ shape: 'sphere', at: [0, 2, 0], r: 1 }, 0, 3.1, 0, 1.25)).toBe(true);
    expect(inZone({ shape: 'cylinder', at: [0, 0, 0], r: 2, h: [1, 3] }, 1, 2, 1, 1)).toBe(true);
  });
  it('stick smoothness counts corrections, not movement', () => {
    const run = (fn: (t: number) => number): number => { const m = new StickMeter(); for (let t = 0; t < 10; t += 0.01) m.update({ roll: fn(t), pitch: 0, yaw: 0, throttle: 0.3 }, 0.01); return m.score; };
    expect(run((t) => Math.sin(t))).toBeGreaterThan(95);
    expect(run((t) => 0.1 * Math.sin(t * 30))).toBeLessThan(40);
    expect(run((t) => 0.01 * Math.sin(t * 30))).toBe(100);
    expect(smoothScore(2)).toBeGreaterThan(smoothScore(5));
  });
  it('the line through gates is straight in the opening and bends steadily between them', () => {
    const gates: GateSpec[] = [{ at: [0, 2, 0], heading: 0, size: [2, 2] }, { at: [14, 2, -14], heading: 90, size: [2, 2] }, { at: [28, 3, 0], heading: 180, size: [2, 2] }];
    const t = new Track(gateLine(gates, 1, [0, 2, 12])), p: Vec3 = [0, 0, 0], q: Vec3 = [0, 0, 0];
    for (const g of gates) { const s = t.closest(...g.at, 0, 0, 1e4); expect(t.distance(...g.at, s)).toBeLessThan(0.12); t.tangent(s, p); expect(Math.abs(wrap180((Math.atan2(p[0], -p[2]) * 180) / Math.PI - g.heading))).toBeLessThan(4); }
    let sharp = 0;
    for (let s = 2; s < t.length - 2; s += 0.5) { t.tangent(s - 1, p); t.tangent(s + 1, q); sharp = Math.max(sharp, Math.acos(Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])) / 2); }
    // Quarter circles with a radius of 14 m would give 0.071
    expect(1 / sharp).toBeGreaterThan(8);
  });
  it('tuning lab measures delay and overshoot', () => {
    const n = 2000, t = new Float32Array(n), sp = new Float32Array(n), gyro = new Float32Array(n), move = (x: number): number => (x > 0.1 && x < 0.4 ? 500 * Math.min(1, (x - 0.1) / 0.02, (0.4 - x) / 0.02) : 0);
    for (let i = 0; i < n; i++) { t[i] = i / 2000; sp[i] = move(t[i]); gyro[i] = move(t[i] - 0.012) * 1.15; }
    const r = measureSnap({ n, t, sp, gyro }, 300)!;
    expect(r.delay).toBeGreaterThan(9); expect(r.delay).toBeLessThan(15); expect(r.overshoot).toBeCloseTo(15, 0);
    expect(measureSnap({ n, t, sp: sp.map((x) => x * 0.2), gyro }, 300)).toBeNull();
  });
});

describe('the runner', () => {
  const one: LessonDef = { id: 'test', category: 'basics', title: { en: 'T', tr: 'T' }, blurb: { en: 'T', tr: 'T' }, brief: { en: 'T', tr: 'T' }, minutes: 1, level: 1, start: { at: [0, 3, 0], heading: 0, air: true }, two: [{ m: 'resets', max: 2 }], three: [{ m: 'resets', max: 0 }], steps: [{ id: 'low', title: { en: 'T', tr: 'T' }, text: { en: 'T', tr: 'T' }, floor: 1, goal: { type: 'hold', seconds: 1, alt: [2, 4] } }] };
  const make = (def: LessonDef = one) => { const quad = new MiniQuad(); quad.reset([0, 3, 0], headingQuat(0)); const r = new LessonRunner(def, { sim: { state: quad.state, input: quad.input, reset: (p, q) => quad.reset(p, q), teleport: (p, q, v) => quad.teleport(p, q, v) }, setMode: () => {} }, { silent: true }); r.start(); return { quad, r }; };
  const fly = ({ quad, r }: ReturnType<typeof make>, seconds: number, throttle: number): void => { for (let t = 0; t < seconds && r.phase !== 'done'; t += 0.01) { const k = { roll: 0, pitch: 0, yaw: 0, throttle, arm: true }; quad.input[I.throttle] = throttle; quad.input[I.arm] = 1; quad.step(0.01); if (quad.input[I.frozen] > 0.5) quad.teleport([0, 3, 0], headingQuat(0), [0, 0, 0]); r.update(k, 0.01); } };
  it('waits for the pilot, holds the craft, then hands it over', () => {
    const x = make();
    expect(x.r.phase).toBe('card');
    fly(x, 1, 0); expect(x.r.phase).toBe('card');
    x.r.next(); expect(x.r.phase).toBe('ready'); expect(x.quad.input[I.frozen]).toBe(1);
    fly(x, 0.3, 0); expect(x.r.phase).toBe('ready');
    fly(x, 0.1, 0.27); expect(x.r.phase).toBe('fly'); expect(x.quad.input[I.frozen]).toBe(0);
  });
  it('a failed try starts over by itself and costs the third star', () => {
    const x = make();
    x.r.next(); fly(x, 0.3, 0); fly(x, 0.1, 0.27); expect(x.r.phase).toBe('fly');
    fly(x, 1.2, 0); expect(x.r.phase).toBe('fail'); expect(x.r.fail).toBe('floor');
    fly(x, 2.2, 0); expect(x.r.phase).toBe('ready'); expect(x.r.attempt).toBe(2);
    fly(x, 6, x.quad.hoverThrottle);
    expect(x.r.phase).toBe('done'); expect(x.r.result!.stars).toBe(2); expect(x.r.result!.resets).toBe(1);
  });
  it('nothing is won by skipping: one star for a part of the lesson, none for nothing', () => {
    const x = make(); x.r.next(); x.r.skip();
    expect(x.r.phase).toBe('done'); expect(x.r.result!.stars).toBe(0);
    const y = make({ ...one, steps: [one.steps[0], { ...one.steps[0], id: 'again' }] });
    y.r.skip(); y.r.next(); fly(y, 0.4, 0); fly(y, 6, y.quad.hoverThrottle);
    expect(y.r.phase).toBe('done'); expect(y.r.result!.stars).toBe(1); expect(y.r.result!.skipped).toBe(1);
  });
});
