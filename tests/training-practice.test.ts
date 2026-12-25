// The plan for the day and the stick exercise, and what the panel says around a failed try.
import { describe, expect, it } from 'vitest';
import { Flight } from '../src/game/lessons/flight';
import { Rolling, TIPS } from '../src/game/lessons/tips';
import { S, STATE_COUNT } from '../src/sim/gen';
import type { Sticks } from '../src/core/types';
import { LESSONS, lessonById, LessonRunner } from '../src/game/lessons/index';
import { MiniQuad } from '../src/game/lessons/model';
import type { LessonDef } from '../src/game/lessons/types';
import { DRILL_SECONDS, DrillRun, DRILLS, flownToday, makePlan, today } from '../src/game/practice';
import { I } from '../src/sim/gen';
import { formatMetric } from '../src/game/lessons/stars';
import { setSetting, settings } from '../src/core/store';
import { inUnits } from '../src/ui/lib/format';

type Flown = Parameters<typeof makePlan>[1];
const flown = (o: Record<string, number>): Flown => Object.fromEntries(Object.entries(o).map(([id, stars]) => [id, { stars, date: '2026-05-01T10:00:00Z' }]));

describe('plan for the day', () => {
  it('a first visit begins with the first two lessons and calls nothing weak', () => {
    const p = makePlan(LESSONS, {}, 'yaw-control', '2026-05-02');
    expect(p.items.map((x) => x.kind)).toEqual(['new', 'new']);
    expect(p.items[0].lesson).toBe(LESSONS[0].id);
    expect(p.items[1].lesson).not.toBe(p.items[0].lesson);
  });
  it('later it is something known, something new and the weak spot of the coach', () => {
    const known = flown(Object.fromEntries(LESSONS.slice(0, 9).map((l, i) => [l.id, 1 + (i % 3)])));
    const p = makePlan(LESSONS, known, 'slow-circle', '2026-05-02');
    expect(p.items.map((x) => x.kind)).toEqual(['warm', 'new', 'weak']);
    expect(known[p.items[0].lesson]).toBeDefined();
    expect(known[p.items[1].lesson]).toBeUndefined();
    expect(p.items[2].lesson).toBe('slow-circle');
    expect(new Set(p.items.map((x) => x.lesson)).size).toBe(3);
    // Without marks of the coach: a lesson with stars left to win
    const own = makePlan(LESSONS, known, undefined, '2026-05-02').items.at(-1)!;
    expect(own.kind).toBe('weak'); expect(known[own.lesson]!.stars).toBeLessThan(3);
  });
  it('the warm-up changes from day to day and never asks for a lesson twice', () => {
    const known = flown(Object.fromEntries(LESSONS.slice(0, 20).map((l) => [l.id, 2]))), warm = new Set<string>();
    for (let d = 1; d < 25; d++) { const p = makePlan(LESSONS, known, undefined, `2026-05-${d}`); warm.add(p.items[0].lesson); expect(new Set(p.items.map((x) => x.lesson)).size).toBe(p.items.length); }
    expect(warm.size).toBeGreaterThan(2);
  });
  it('a pilot who has flown everything still gets something to do', () => {
    const p = makePlan(LESSONS, flown(Object.fromEntries(LESSONS.map((l) => [l.id, 3]))), 'propwash', '2026-05-02');
    expect(p.items.length).toBeGreaterThan(1);
    expect(p.items.some((x) => x.kind === 'new')).toBe(false);
  });
  it('days are those of the pilot', () => {
    const d = new Date(2026, 4, 2, 0, 30);
    expect(today(d)).toBe('2026-05-02');
    expect(flownToday(d.toISOString(), '2026-05-02')).toBe(true);
    expect(flownToday(new Date(2026, 4, 1, 23, 50).toISOString(), '2026-05-02')).toBe(false);
    expect(flownToday(undefined)).toBe(false);
  });
});

describe('stick exercise', () => {
  const fly = (i: number, thumbs: (t: number, want: (t: number) => Sticks) => Sticks): ReturnType<() => DrillRun['result']> => {
    const drill = DRILLS[i], run = new DrillRun(drill), want = (t: number): Sticks => { const o = { roll: 0, pitch: 0, yaw: 0, throttle: 0 }; drill.at(Math.max(0, t), o); return o; };
    for (let t = 0; t < DRILL_SECONDS; t += 1 / 60) run.add(thumbs(t, want), t, 1 / 60);
    return run.result;
  };
  DRILLS.forEach((d, i) => it(`${d.id}: even thumbs win, late ones are fine, idle ones are not`, () => {
    expect(fly(i, (t, w) => w(t)).score).toBe(100);
    const late = fly(i, (t, w) => w(t - 0.2));
    expect(late.score).toBeGreaterThan(94); expect(late.lag).toBeCloseTo(0.2, 2);
    // Thumbs that tremble and overshoot around the ring
    const rough = fly(i, (t, w) => { const o = w(t - 0.2); for (const a of d.axes) o[a] += Math.sin(t * 7 + a.length) * (a === 'throttle' ? 0.08 : 0.16); return o; }), idle = fly(i, () => ({ roll: 0, pitch: 0, yaw: 0, throttle: 0 }));
    expect(rough.score).toBeLessThan(late.score - 10); expect(rough.score).toBeGreaterThan(50);
    expect(idle.score).toBeLessThan(rough.score);
  }));
  it('names the axis that is behind', () => {
    const turn = DRILLS.findIndex((d) => d.id === 'turn');
    expect(fly(turn, (t, w) => ({ ...w(t), yaw: 0 })).worst).toBe('yaw');
    expect(fly(turn, (t, w) => ({ ...w(t), roll: 0 })).worst).toBe('roll');
  });
  it('the targets stay inside the sticks', () => {
    const o = { roll: 0, pitch: 0, yaw: 0, throttle: 0 };
    for (const d of DRILLS) for (let t = 0; t <= DRILL_SECONDS; t += 0.05) { d.at(t, o); for (const a of ['roll', 'pitch', 'yaw'] as const) expect(Math.abs(o[a])).toBeLessThanOrEqual(1); expect(o.throttle).toBeGreaterThanOrEqual(0); expect(o.throttle).toBeLessThanOrEqual(1); }
  });
});

describe('around a failed try', () => {
  const def: LessonDef = { ...lessonById('throttle-control')!, start: { at: [0, 0, 0], heading: 0 }, steps: [{ ...lessonById('throttle-control')!.steps[0], ceiling: 6 }], two: [], three: [] };
  const game = () => {
    const quad = new MiniQuad(), r = new LessonRunner(def, { sim: quad, setMode: (m) => { quad.input[I.mode] = m; } }, { silent: true });
    r.start();
    return { r, run: (sec: number, throttle: number) => { for (let t = 0; t < sec; t += 0.01) { quad.input[I.arm] = 1; quad.input[I.throttle] = throttle; quad.step(0.01); r.update({ roll: 0, pitch: 0, yaw: 0, throttle }, 0.01); } } };
  };
  it('the advice about the last try stays apart from what is said in flight', () => {
    const { r, run } = game();
    r.next(); run(0.5, 0);
    // Not one word about the height while the drone stands on the ground
    expect(r.hud().message).toBeNull(); expect(r.hud().last).toBeNull();
    for (let i = 0; i < 80 && r.phase === 'fly'; i++) run(0.1, 0.9);
    expect(r.phase).toBe('fail');
    const h = r.hud();
    expect(h.message?.en).toBe('Too high'); expect(h.tip).not.toBeNull(); expect(h.last).toBeNull();
    run(2.2, 0);
    expect(r.phase).toBe('fly');
    expect(r.hud()).toMatchObject({ last: h.tip, tip: null, message: null, attempt: 2 });
  });
  it('half speed is fine for learning, the third star is for full speed', () => {
    for (const slow of [false, true]) {
      const easy: LessonDef = { ...def, steps: [{ ...def.steps[0], ceiling: undefined, goal: { type: 'hold', seconds: 0.2, alt: [0.3, 60] } }] };
      const quad = new MiniQuad(), r = new LessonRunner(easy, { sim: quad, setMode: () => undefined }, { silent: true });
      r.start(); r.next(); r.slowed = slow;
      for (let i = 0; i < 900 && !r.result; i++) { const throttle = i < 50 ? 0 : 0.6; quad.input[I.arm] = 1; quad.input[I.throttle] = throttle; quad.step(0.01); r.update({ roll: 0, pitch: 0, yaw: 0, throttle }, 0.01); }
      expect(r.result?.stars).toBe(slow ? 2 : 3);
      expect(r.result!.criteria.some((c) => /full speed/.test(c.text.en))).toBe(slow);
    }
  });
});

describe('speeds are said like the OSD shows them', () => {
  it('no lesson speaks of metres per second in flight, and its number fits its limit', () => {
    for (const l of LESSONS) for (const s of lessonById(l.id)!.steps) {
      for (const x of [s.text.en, s.text.tr, s.title.en]) expect(x, `${l.id}/${s.id}`).not.toMatch(/metres per second|saniyede [a-zçğıöşü ]+ metre/);
      const said = s.text.en.match(/(\d+)(?: to (\d+))? km\/h/), g = s.goal;
      const low = 'speed' in g && Array.isArray(g.speed) ? g.speed[0] : g.type === 'gates' ? g.gates[0].min_speed : undefined;
      // The check is as strict as the sentence or a little kinder
      if (said && low) { expect(low * 3.6).toBeLessThanOrEqual(+said[1] + 0.6); expect(low * 3.6).toBeGreaterThan(+said[1] * 0.85); expect(s.text.tr).toContain(said[1]); }
      if (said?.[2] && 'speed' in g && Array.isArray(g.speed)) expect(g.speed[1] * 3.6).toBeGreaterThanOrEqual(+said[2] - 0.6);
    }
    expect(formatMetric('min_speed', 25 / 3.6, 'en')).toBe('25 km/h');
  });
  it('and in miles for an imperial OSD', () => {
    const x = { en: 'Again at 35 to 75 km/h, never below 20 km/h.', tr: 'Bir daha, 35 ila 75 km/h.' }, osd = settings.value.osd;
    expect(inUnits(x)).toEqual(x);
    setSetting('osd', { units: 'imperial' });
    expect(inUnits(x)).toEqual({ en: 'Again at 22 to 47 mph, never below 12 mph.', tr: 'Bir daha, 22 ila 47 mph.' });
    setSetting('osd', { units: osd.units });
  });
});

describe('throttle pumping', () => {
  const tip = TIPS.find((x) => x.id === 'thr_pump')!;
  /** Seconds during which the tip would show. */
  const shown = (thr: (t: number) => number): number => {
    const r = new Rolling(), f = new Flight(), st = new Float32Array(STATE_COUNT);
    st[S.qw] = 1; st[S.armed] = 1;
    let n = 0;
    for (let t = 0; t < 10; t += 0.01) { f.update(st, { roll: 0, pitch: 0, yaw: 0, throttle: thr(t) }, 0.01); r.update(f, 0.01); if (tip.when({ f, r, type: 'hold' } as never)) n += 0.01; }
    return n;
  };
  it('is not what a take-off looks like, neither with a key nor with a thumb', () => {
    expect(shown((t) => (t < 0.8 ? t * 0.75 : t < 1.2 ? 0.6 - (t - 0.8) * 0.5 : t < 2.5 ? 0.4 + (t - 1.2) * 0.06 : 0.48))).toBe(0);
    expect(shown((t) => Math.min(0.5, t * 0.3))).toBe(0);
  });
  it('is seen when the throttle goes up and down all the time', () => { expect(shown((t) => 0.4 + 0.18 * Math.sin(t * 7))).toBeGreaterThan(4); });
});
