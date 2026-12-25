// The course in the hands of people instead of the bot: beginners with slow and trembling thumbs get through the first chapters,
// and typical mistakes are called by their name.
import { describe, expect, it } from 'vitest';
import { lessonById } from '../src/game/lessons/index';
import { LessonRunner } from '../src/game/lessons/engine';
import { flyLesson } from '../src/game/lessons/ghost';
import type { GatesGoal } from '../src/game/lessons/goals';
import { headingQuat, MiniQuad } from '../src/game/lessons/model';
import type { LessonDef } from '../src/game/lessons/types';
import { I, S } from '../src/sim/gen';
import { demoSites, trainingGround } from './training.helpers';
import { human, SKILLS, type Habit } from './training.human';

/** What a person says about the length of an evening: whole lessons are flown here on a busy machine. */
const LONG = 120_000;
const fly = (id: string, skill: keyof typeof SKILLS, seed: number, habit?: Habit, max = 300) => {
  const def = lessonById(id)!, why: string[] = [];
  let last = -1;
  const r = flyLesson(def, { ground: trainingGround(def), ...demoSites(def), ...human(SKILLS[skill], seed, habit), max, watch: (x) => { if (x.phase === 'fail' && x.epoch !== last) { last = x.epoch; why.push(x.why?.en ?? String(x.fail)); } } });
  return { ...r, why, stars: r.finished ? r.runner.result!.stars : 0 };
};

describe('people can pass', () => {
  for (const id of ['first-arm', 'throttle-control', 'hover-angle', 'first-moves', 'landing', 'hover-acro', 'turn-in-place', 'square', 'slow-circle', 'cruise', 'braking', 'coordinated-turn', 'roll', 'flip'])
    it(`${id}: on the first evening, and well after a few hours`, () => {
      expect([11, 18, 25].map((s) => fly(id, 'first', s).stars).filter(Boolean).length, 'first evening').toBeGreaterThanOrEqual(2);
      expect(Math.max(...[11, 18, 25].map((s) => fly(id, 'hours', s).stars)), 'after a few hours').toBeGreaterThanOrEqual(2);
    }, LONG);
  it('the first flight is over in two minutes', () => { const r = fly('first-arm', 'first', 4); expect(r.finished).toBe(true); expect(r.time).toBeLessThan(120); }, LONG);
  it('three stars are for those who practise', () => { for (const id of ['landing', 'square', 'cruise']) expect(fly(id, 'first', 11).stars, id).toBeLessThan(3); }, LONG);
});

/** Something that is done wrong for some time after every rotation. */
const after = (s: number, wrong: (o: Parameters<Habit>[0]) => void): Habit => { let end = -9, was = false; return (o, _f, op, t) => { if (op?.do === 'rotate') was = true; else if (was) { was = false; end = t; } if (t - end < s) wrong(o); }; };
const early = (): Habit => { let a = 0; return (o, f, op) => { a = op?.do === 'rotate' ? a + Math.abs(f.wr) * f.dt : Math.max(0, a - 400 * f.dt); if (a > 180) o.roll = o.pitch = 0; }; };
const HABITS: [string, string, RegExp, Habit][] = [
  ['chops the throttle after a roll', 'roll', /throttle stayed closed for another \d/, after(1.6, (o) => { o.throttle = 0; })],
  ['chops the throttle after a flip', 'flip', /throttle stayed closed for another \d/, after(2, (o) => { o.throttle = 0; })],
  ['throttle open while upside down', 'roll', /open while you were upside down/, (o, f, op) => { if (f.uy < 0.3 && op?.do === 'rotate') { o.throttle = 0.9; o.roll *= 0.35; } }],
  ['lets go of the stick half way', 'roll', /let go of the stick before/, early()],
  ['no punch before the turn', 'roll', /without a punch/, (o, _f, op) => { if (op?.do === 'punch') o.throttle = 0.2; if (op?.do === 'rotate') o.throttle = 0; }],
  ['does not level in Acro', 'hover-acro', /still leaning \d+ degrees/, (o, _f, _op, t) => { if (t % 6 > 2) { o.roll = t % 6 < 2.2 ? 0.5 : 0; if (t % 6 >= 2.2) o.pitch = 0; } }],
  ['turns with yaw alone in Acro', 'coordinated-turn', /with yaw alone/, (o) => { o.roll = 0; }],
  ['turns with yaw alone in Angle', 'slow-circle', /with yaw alone/, (o) => { o.roll = 0; }],
  ['too much throttle', 'throttle-control', /stayed above the hover point\. Here that is about \d+ percent/, (o, f) => { if (f.armed) o.throttle = Math.max(o.throttle, 0.36); }],
  ['leans forward without throttle', 'cruise', /nose was down and the throttle did not follow/, (o, f) => { if (f.nose < -5) o.throttle = Math.min(o.throttle, 0.24); }],
  ['cuts the throttle before the ground', 'landing', /closed the throttle while still in the air/, (o, f) => { if (f.agl < 1.2) o.throttle = 0; }],
  ['comes down too fast', 'landing', /came down with \d\.\d m\/s/, (o, f) => { if (f.agl > 0.3 && f.agl < 4) o.throttle = Math.min(o.throttle, 0.2); }],
  ['drifts right before the gate', 'first-gates', /on the right, \d\.\d m beside the gate/, (o, _f, _op, t) => { if (t % 5 > 3.6) o.roll += 0.25; }],
];
describe('names the mistake', () => {
  for (const [name, id, text, habit] of HABITS) it(name, () => {
    const { why } = fly(id, 'weeks', 5, habit, 60), hits = why.filter((w) => text.test(w)).length;
    expect(why.length).toBeGreaterThan(0);
    expect(hits / why.length, why.join('\n')).toBeGreaterThanOrEqual(0.5);
  }, LONG);
});

/** The runner as in the game: cards wait, nothing is flown by itself. */
function game(def: LessonDef) {
  const quad = new MiniQuad(), k = { roll: 0, pitch: 0, yaw: 0, throttle: 0 }, off = { disarm: 0 };
  const r = new LessonRunner(def, { sim: { state: quad.state, input: quad.input, reset: (p, q) => quad.reset(p, q), teleport: (p, q, v) => quad.teleport(p, q, v) }, setMode: () => undefined, disarm: () => { off.disarm++; quad.input[I.arm] = 0; } }, { silent: true });
  r.start();
  const run = (s: number, change: Partial<typeof k> & { arm?: boolean } = {}): void => {
    if (change.arm !== undefined) quad.input[I.arm] = change.arm ? 1 : 0;
    Object.assign(k, { roll: change.roll ?? k.roll, pitch: change.pitch ?? k.pitch, yaw: change.yaw ?? k.yaw, throttle: change.throttle ?? k.throttle });
    for (let t = 0; t < s; t += 0.01) { quad.input[I.roll] = k.roll; quad.input[I.pitch] = k.pitch; quad.input[I.yaw] = k.yaw; quad.input[I.throttle] = k.throttle; if (!quad.input[I.frozen]) quad.step(0.01); r.update(k, 0.01); }
  };
  return { quad, r, run, off };
}
describe('the course waits for the pilot', () => {
  const tour = lessonById('first-arm')!;
  it('the stick tour can be done on a keyboard, and the arm step starts with a disarmed drone on its feet', () => {
    const { r, run, off, quad } = game(tour);
    r.next();
    const goal = tour.steps[0].goal;
    if (goal.type !== 'sticks') throw new Error('the first step is the stick tour');
    // Without Shift a key reaches about 0.6
    for (const m of goal.moves) { run(0.8, { [m.axis]: m.axis === 'throttle' ? m.to : Math.sign(m.to) * 0.6 }); run(0.3, { roll: 0, pitch: 0, yaw: 0, throttle: 0 }); }
    run(1.5);
    expect(r.step.goal.type).toBe('arm');
    expect(off.disarm).toBe(1);
    expect(r.flight.tilt).toBeLessThan(5);
    expect(r.phase).toBe('fly');
    run(0.6, { arm: true });
    expect(r.phase).toBe('praise');
    expect(quad.input[I.frozen]).toBe(0);
  });
  const hold = (id: string): LessonDef['steps'][number] => ({ id, title: { en: id, tr: id }, text: { en: 'x', tr: 'x' }, goal: { type: 'hold', seconds: 0.3, alt: [1, 9] } });
  const def = (o: Partial<LessonDef>): LessonDef => ({ ...lessonById('hover-angle')!, start: { at: [0, 3, 0], heading: 0, air: true }, steps: [hold('a'), hold('b')], ...o });
  const hover = new MiniQuad().hoverThrottle;
  it('lessons for beginners rest between the steps, later ones fly on', () => {
    for (const level of [1, 3] as const) {
      const { r, run } = game(def({ level }));
      r.next(); run(0.5, { arm: true }); run(2.2, { throttle: hover });
      expect(r.index).toBe(1);
      expect(r.phase).toBe(level === 1 ? 'card' : 'praise');
      if (level > 1) continue;
      const y = r.flight.y; run(3); expect(r.flight.y).toBeCloseTo(y, 1);
      r.next(); expect(r.phase).toBe('ready');
    }
  });
  it('watching the demonstration is not a failed try', () => {
    const { r, run } = game(def({ steps: [{ ...hold('a'), goal: { type: 'hold', seconds: 60 } }] }));
    r.next(); run(0.5, { arm: true }); run(1, { throttle: hover });
    expect(r.phase).toBe('fly');
    r.again();
    expect(r.phase).toBe('ready'); expect(r.resets).toBe(0); expect(r.attempt).toBe(1);
    run(0.3, { throttle: 0 }); run(0.5, { throttle: hover }); r.retry();
    expect(r.resets).toBe(1);
  });
  it('a whole track: a missed gate can be flown again, a crash goes on behind the last gate', () => {
    const gates = Array.from({ length: 8 }, (_, i) => ({ at: [0, 3, -10 - i * 10] as [number, number, number], heading: 0, size: [2, 2] as const }));
    const { r, quad } = game(def({ level: 3, steps: [{ ...hold('a'), goal: { type: 'gates', gates } }] })), goal = (): GatesGoal => r.goal as GatesGoal;
    r.next();
    const k = { roll: 0, pitch: 0, yaw: 0, throttle: 0.3 }, to = (x: number, z: number): void => { quad.teleport([x, 3, z], headingQuat(0), [0, 0, 0]); r.update(k, 0.01); };
    quad.input[I.arm] = 1; quad.step(0.01); for (let i = 0; i < 40; i++) r.update({ ...k, throttle: 0 }, 0.01);
    quad.input[I.throttle] = 0; quad.step(0.01); r.update(k, 0.01);
    expect(r.phase).toBe('fly');
    to(0, -9); to(0, -11); expect(goal().index).toBe(1);
    to(1.6, -19); to(1.6, -21); expect(goal().index).toBe(1); expect(goal().missed).toBe(1); expect(r.phase).toBe('fly'); expect(goal().note?.en).toMatch(/Gate missed/);
    to(0, -19); to(0, -21); expect(goal().index).toBe(2); expect(goal().note).toBeNull();
    r.retry();
    expect(goal().index).toBe(2); expect(r.phase).toBe('ready'); expect(r.resets).toBe(1);
    expect(quad.state[S.pz]).toBeCloseTo(-20, 1);
  });
});
