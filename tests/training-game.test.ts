// Scoring, tasks and the daily challenge.
import { describe, expect, it } from 'vitest';
import type { MapDef, Vec3 } from '../src/core/types';
import { challengesFor, dailyFor, dailyStreak, dailyTasks, dayKey, openTasks, TaskList } from '../src/game/challenges';
import { lessonById } from '../src/game/lessons/index';
import { Combo, MAX_MULTIPLIER, TRICKS, trickPoints, type TrickEvent, type TrickId } from '../src/game/tricks';
import field from '../src/maps/proving-ground';

const ev = (id: TrickId, o: Partial<TrickEvent> = {}): TrickEvent => ({ id, count: 1, value: 0, t: 0, duration: 1, drop: 0, floor: 20, quality: 1, over: 0, x: 0, y: 5, z: 0, ...o });

describe('combo', () => {
  it('multiplies by different tricks and banks after a break', () => {
    const c = new Combo();
    const a = c.add(ev('roll')), b = c.add(ev('back_flip'));
    expect(c.multiplier).toBe(2);
    expect(c.update(1, false)).toBe(0);
    expect(c.hold).toBeGreaterThan(0);
    let got = 0;
    for (let i = 0; i < 400 && !got; i++) got = c.update(0.01, false);
    expect(got).toBe((a + b) * 2);
    expect(c.score).toBe(got);
    expect(c.multiplier).toBe(1);
  });
  it('waits while a rotation is going on, and gives less time in long combos', () => {
    const c = new Combo();
    c.add(ev('roll'));
    for (let i = 0; i < 1000; i++) expect(c.update(0.01, true)).toBe(0);
    const time = (): number => { let t = 0; while (!c.update(0.01, false)) t += 0.01; return t; };
    const short = time();
    for (const id of ['roll', 'back_flip', 'split_s', 'orbit', 'gap', 'dive'] as TrickId[]) c.add(ev(id));
    expect(time()).toBeLessThan(short - 0.7);
  });
  it('repetition pays less and recovers', () => {
    const c = new Combo(), first = c.add(ev('roll')), second = c.add(ev('roll')), third = c.add(ev('roll'));
    expect(second).toBeLessThan(first); expect(third).toBeLessThan(second);
    for (let i = 0; i < 1500; i++) c.update(0.1, true);
    expect(c.add(ev('roll'))).toBeGreaterThan(first * 0.85);
  });
  it('a crash costs the open combo and a part of the score, never more than there is', () => {
    const c = new Combo();
    c.add(ev('roll')); expect(c.crash()).toBe(0); expect(c.score).toBe(0); expect(c.open).toBe(0);
    c.score = 100; expect(c.crash()).toBe(100);
    c.score = 10000; expect(c.crash()).toBe(800); expect(c.score).toBe(9200); expect(c.crashes).toBe(3);
  });
  it('the multiplier has a limit', () => { const c = new Combo(); for (const id of Object.keys(TRICKS) as TrickId[]) c.add(ev(id, { value: 10 })); expect(c.multiplier).toBe(MAX_MULTIPLIER); });
});

describe('challenges', () => {
  const list = challengesFor(field);
  it('are the same every time, have both languages, unique ids and existing lessons', () => {
    expect(challengesFor(field)).toEqual(list);
    expect(list.length).toBeGreaterThanOrEqual((field.spots?.length ?? 0) + 8);
    expect(new Set(list.map((c) => c.id)).size).toBe(list.length);
    for (const c of list) { expect(c.text.en.length && c.text.tr.length).toBeGreaterThan(5); expect(c.text.en + c.text.tr).not.toMatch(/\{|undefined|NaN/); expect(c.reward).toBeGreaterThan(0); if (c.lesson) expect(lessonById(c.lesson), c.lesson).toBeTruthy(); }
    if (process.env.FLY) for (const c of list) console.log(c.id.padEnd(12), c.reward, c.text.en, '|', c.text.tr);
  });
  it('a map without spots and a whoop map work as well', () => {
    const bare = { ...field, id: 'x', spots: undefined } as MapDef, whoop = { ...field, id: 'whoop-house', scale: 'whoop', spots: [{ name: { en: 'Stairs', tr: 'Merdiven' }, pos: [1, 1.4, 1] as Vec3, yaw: 0 }] } as MapDef;
    expect(challengesFor(bare).length).toBeGreaterThan(5);
    for (const c of challengesFor(whoop)) expect(['dive', 'split_s', 'power_loop', 'stall_turn', 'wall_ride']).not.toContain(c.trick);
  });
  it('open tasks skip what is done', () => {
    expect(openTasks(list, () => false).map((c) => c.id)).toEqual(list.slice(0, 3).map((c) => c.id));
    expect(openTasks(list, (id) => id === list[0].id)[0].id).toBe(list[1].id);
    expect(openTasks(list, () => true)).toHaveLength(3);
  });
  it('are recognised during a run', () => {
    const spots = (field.spots ?? []).map((s) => s.pos), run = { score: 0, multiplier: 1, different: 1 };
    for (const c of list) {
      const t = new TaskList([c], spots), trick = ev(c.trick ?? 'roll', { value: 99, x: c.at?.[0] ?? 0, z: c.at?.[2] ?? 0, floor: 0.4 });
      if (c.kind === 'spot') { expect(t.trick({ ...trick, x: trick.x + c.r! + 5 }, run)).toEqual([]); expect(t.trick(trick, run)).toHaveLength(1); }
      if (c.kind === 'low') { expect(t.trick({ ...trick, floor: 9 }, run)).toEqual([]); expect(t.trick(trick, run)).toHaveLength(1); }
      if (c.kind === 'combo') { expect(t.trick(trick, { ...run, multiplier: c.need - 1 })).toEqual([]); expect(t.trick(trick, { ...run, multiplier: c.need })).toHaveLength(1); }
      if (c.kind === 'score') { expect(t.banked({ ...run, score: c.need - 1 })).toEqual([]); expect(t.banked({ ...run, score: c.need })).toHaveLength(1); expect(t.left).toBe(0); }
      if (c.kind === 'clean') { t.banked({ ...run, score: c.need - 1 }); t.crash(c.need - 1); expect(t.banked({ ...run, score: c.need + 10 })).toEqual([]); expect(t.banked({ ...run, score: 2 * c.need })).toHaveLength(1); }
      if (c.kind === 'tour') { let done = 0; for (const p of spots) done += t.trick({ ...trick, x: p[0], z: p[2] }, run).length; expect(done).toBe(1); }
    }
  });
});

describe('daily challenge', () => {
  const maps = ['proving-ground', 'bando-9', 'whoop-house', 'quarry', 'rooftops'].map((id) => ({ id, category: 'freestyle' as const, scale: 'normal' as const, drone: 'freestyle-5' }));
  const day = (n: number): Date => new Date(Date.UTC(2026, 2, 1 + n, 13));
  it('is the same for everybody on one day and visits every map in a round', () => {
    expect(dailyFor(maps, new Date('2026-03-04T00:01:00Z'))).toEqual(dailyFor([...maps].reverse(), new Date('2026-03-04T23:59:00Z')));
    const n = Math.floor(day(0).getTime() / 864e5), off = (5 - (n % 5)) % 5;
    expect(new Set(Array.from({ length: 5 }, (_, i) => dailyFor(maps, day(off + i))!.map)).size).toBe(5);
    expect(dailyFor([], day(0))).toBeNull();
    expect(dailyFor(maps.map((m) => ({ ...m, user: true })), day(0))).toBeNull();
    expect(dailyFor(maps.map((m) => ({ ...m, category: 'training' as const })), day(0))).toBeNull();
  });
  it('gives three different tasks that change from day to day', () => {
    const texts = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const t = dailyTasks(field, dayKey(day(i)));
      expect(t).toHaveLength(3);
      expect(new Set(t.map((x) => x.id)).size).toBe(3);
      for (const c of t) { expect(c.text.en + c.text.tr).not.toMatch(/\{|undefined|NaN/); if (c.trick) expect(trickPoints(ev(c.trick, { value: 10 }))).toBeGreaterThan(0); }
      texts.add(t.map((x) => x.text.en + x.text.tr).join());
    }
    expect(texts.size).toBeGreaterThan(40);
    // Names of people keep their capital, in Turkish too, where the small I has no dot
    for (const x of texts) expect(x).not.toMatch(/immelmann|ımmelmann|rubik/);
    if (process.env.FLY) for (let i = 0; i < 5; i++) console.log(dailyTasks(field, dayKey(day(i))).map((x) => `${x.text.en} | ${x.text.tr}`));
  });
  it('counts days in a row', () => {
    const done = new Set([0, 1, 2, 4, 5].map((i) => dayKey(day(i))));
    expect(dailyStreak((d) => done.has(d), day(5))).toBe(2);
    expect(dailyStreak((d) => done.has(d), day(6))).toBe(2);
    expect(dailyStreak((d) => done.has(d), day(8))).toBe(0);
  });
});
