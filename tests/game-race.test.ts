import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import type { CourseDef, GameEvents, ResolvedGate } from '../src/core/types';
import { gateAt } from '../src/game/gate-math';
import { Race, isCircuit, medalFor, type RaceOptions } from '../src/game/race';

const course = (o: Partial<CourseDef>, n: number): CourseDef => ({
  id: 'c', name: { en: 'c', tr: 'c' }, kind: 'race', laps: 2, gates: Array.from({ length: n }, () => ({})), medals: { bronze: 40, silver: 30, gold: 20, author: 10 }, ...o,
});
type Log = { type: keyof GameEvents; data: unknown }[];
function make(c: CourseDef, gates: ResolvedGate[], o?: RaceOptions) {
  const log: Log = [];
  const race = new Race(c, gates, ((type: keyof GameEvents, data: unknown) => { log.push({ type, data }); }) as never, o);
  const at = new Vector3();
  const prev = new Vector3();
  return {
    race, log, at,
    put: (x: number, y: number, z: number) => at.set(x, y, z),
    /** straight flight in frames of dt */
    fly(x: number, y: number, z: number, speed = 20, dt = 1 / 60) {
      const target = new Vector3(x, y, z);
      while (at.distanceTo(target) > 1e-6) {
        prev.copy(at);
        const step = Math.min(speed * dt, at.distanceTo(target));
        at.add(target.clone().sub(at).setLength(step));
        race.update(step / speed, prev, at, { armed: true });
      }
    },
    wait(s: number, armed = true) { for (let i = 0; i < Math.round(s * 100); i++) race.update(0.01, at, at, { armed }); },
  };
}
// Square circuit, flown clockwise seen from above
const square = () => [gateAt([0, 2, -20], 0), gateAt([20, 2, -40], -90), gateAt([40, 2, -20], 180), gateAt([20, 2, 0], 90)];
const lap = (h: ReturnType<typeof make>) => { h.fly(0, 2, -40); h.fly(40, 2, -40); h.fly(40, 2, 0); h.fly(0, 2, 0); };

describe('race', () => {
  it('waits for arming, counts down and starts the clock at GO', () => {
    const h = make(course({}, 4), square());
    h.wait(1, false);
    expect(h.race.state.phase).toBe('staging');
    expect(h.race.frozen).toBe(true);
    h.wait(1.5);
    expect(h.race.state.phase).toBe('countdown');
    expect(h.race.state.countdown).toBe(2);
    h.wait(2.5);
    expect(h.log.filter((e) => e.type === 'race:countdown').map((e) => (e.data as { n: number }).n)).toEqual([3, 2, 1, 0]);
    expect(h.race.state.phase).toBe('running');
    expect(h.race.state.time).toBeCloseTo(1, 1);
    expect(h.race.frozen).toBe(false);
  });

  it('times laps from the start gate and the race from GO', () => {
    const h = make(course({ laps: 2 }, 4), square());
    h.put(0, 2, 0);
    h.wait(3.0);
    expect(h.race.state.time).toBeCloseTo(0, 5);
    lap(h); lap(h); h.fly(0, 2, -40);
    const s = h.race.state;
    expect(s.phase).toBe('finished');
    // 20 m to the first gate, 160 m per lap, 20 m/s
    expect(s.holeshot).toBeCloseTo(1, 3);
    expect(s.lapTimes).toHaveLength(2);
    for (const t of s.lapTimes) expect(t).toBeCloseTo(8, 3);
    expect(s.time).toBeCloseTo(17, 3);
    expect(s.splits).toHaveLength(9);
    expect(s.medal).toBe('gold');
    const fin = h.log.find((e) => e.type === 'race:finish')!.data as GameEvents['race:finish'];
    expect(fin.best).toBe(true);
    expect(fin.medal).toBe('gold');
    expect(h.log.filter((e) => e.type === 'race:gate')).toHaveLength(9);
    expect(h.log.filter((e) => e.type === 'race:miss' || e.type === 'race:wrong_way')).toHaveLength(0);
  });

  it('says how much a lap gained or lost against the best one', () => {
    const h = make(course({ laps: 3 }, 4), square());
    h.put(0, 2, 0);
    h.wait(3.0);
    const at = (v: number): void => { h.fly(0, 2, -40, v); h.fly(40, 2, -40, v); h.fly(40, 2, 0, v); h.fly(0, 2, 0, v); h.fly(0, 2, -20, v); };
    h.fly(0, 2, -20);
    at(20); at(16); at(25);
    const laps = h.log.filter((e) => e.type === 'race:lap').map((e) => e.data as GameEvents['race:lap']);
    expect(laps.map((l) => l.best)).toEqual([true, false, true]);
    expect(laps[0].delta).toBeUndefined();
    expect(laps[1].delta).toBeCloseTo(2, 2);
    expect(laps[2].delta).toBeCloseTo(-1.6, 2);
  });

  it('interpolates the crossing inside a frame, independent of the frame rate', () => {
    const times = [1 / 240, 1 / 60, 1 / 23, 1 / 10].map((dt) => {
      const h = make(course({ kind: 'sprint' }, 2), [gateAt([0, 2, -13.37], 0), gateAt([0, 2, -33.3], 0)]);
      h.put(0, 2, 0); h.wait(3); h.fly(0, 2, -50, 30, dt);
      return h.race.state.time;
    });
    for (const t of times) expect(t).toBeCloseTo(33.3 / 30, 4);
  });

  it('passes two gates in one slow frame', () => {
    const h = make(course({ kind: 'sprint' }, 3), [gateAt([0, 2, -1], 0), gateAt([0, 2, -2], 0), gateAt([0, 2, -30], 0)]);
    h.put(0, 2, 0); h.wait(3); h.fly(0, 2, -10, 40, 0.1);
    expect(h.race.passed).toBe(2);
  });

  it('demands the gate order and reports a missed gate once', () => {
    const h = make(course({}, 4), square());
    h.put(0, 2, 0); h.wait(3);
    h.fly(5, 2, -10); h.fly(5, 2, -40); // around gate 0
    expect(h.race.state.gate).toBe(0);
    expect(h.race.state.missed).toBe(true);
    h.fly(30, 2, -40); // through gate 1, does not count
    expect(h.race.passed).toBe(0);
    expect(h.log.filter((e) => e.type === 'race:miss')).toHaveLength(1);
    h.fly(30, 6, -10); h.fly(0, 2, -10); h.fly(0, 2, -30);
    expect(h.race.state.gate).toBe(1);
    expect(h.race.state.missed).toBe(false);
  });

  it('forgets a missed gate when the drone is put back in front of it', () => {
    const h = make(course({}, 4), square());
    h.put(0, 2, 0); h.wait(3); h.fly(0, 2, -30);
    h.fly(20, 2, -30); h.fly(20, 6, -40); h.fly(30, 6, -40); h.fly(40, 2, -30); h.fly(40, 2, -10); // over gate 1, through gate 2
    expect(h.race.state.missed).toBe(true);
    h.put(0, 2, -20); h.race.moved(); h.wait(0.5);
    expect(h.race.state.missed).toBe(false);
    h.fly(0, 2, -40); h.fly(30, 2, -40);
    expect(h.race.state.gate).toBe(2);
  });

  it('does not accept a gate from behind unless it is open both ways', () => {
    for (const both of [false, true]) {
      const h = make(course({ kind: 'sprint' }, 2), [gateAt([0, 2, -10], 180, [2, 2], { both }), gateAt([0, 2, -30], 0)]);
      h.put(0, 2, 0); h.wait(3); h.fly(0, 2, -14);
      expect(h.race.passed).toBe(both ? 1 : 0);
      expect(!!h.race.state.wrong_way).toBe(!both);
      expect(h.log.some((e) => e.type === 'race:wrong_way')).toBe(!both);
    }
  });

  it('ignores the frame and passes outside of it', () => {
    const h = make(course({ kind: 'sprint' }, 1), [gateAt([0, 2, -10], 0, [1.5, 1.5])]);
    h.put(0.9, 2, 0); h.wait(3); h.fly(0.9, 2, -12);
    expect(h.race.passed).toBe(0);
    const a = make(course({ kind: 'sprint' }, 1), [gateAt([0, 2, -10], 0, [1.5, 1.5])], { tolerance: 0.4 });
    a.put(0.9, 2, 0); a.wait(3); a.fly(0.9, 2, -12);
    expect(a.race.passed).toBe(1);
  });

  it('finishes a sprint at the last gate and compares with the best run', () => {
    const gates = [gateAt([0, 2, -10], 0), gateAt([0, 2, -20], 0), gateAt([0, 2, -30], 0)];
    const h = make(course({ kind: 'sprint', laps: 5 }, 3), gates, { best: { time: 2, splits: [0.6, 1.2, 2], laps: [2] } });
    h.put(0, 2, 0); h.wait(3); h.fly(0, 2, -40);
    const deltas = h.log.filter((e) => e.type === 'race:gate').map((e) => (e.data as { delta?: number }).delta!);
    expect(deltas[0]).toBeCloseTo(-0.1, 3);
    expect(deltas[2]).toBeCloseTo(-0.5, 3);
    expect(h.race.state.lapTimes).toHaveLength(1);
    expect(h.race.best!.time).toBeCloseTo(1.5, 3);
    // the second attempt runs against the first
    h.race.restart(true);
    expect(h.race.state.best).toBeCloseTo(1.5, 3);
    h.put(0, 2, 0); h.wait(1.8); h.fly(0, 2, -40, 10);
    expect((h.log.filter((e) => e.type === 'race:finish').pop()!.data as GameEvents['race:finish']).best).toBe(false);
  });

  it('flies a dive gate downwards', () => {
    const h = make(course({ kind: 'sprint' }, 1), [gateAt([0, 10, 0], 0, [3, 3], { pitch: -90, kind: 'dive' })]);
    h.put(0, 5, 0); h.wait(3); h.fly(0, 15, 0);
    expect(h.race.passed).toBe(0);
    h.fly(0, 5, 0);
    expect(h.race.passed).toBe(1);
  });

  it('tells circuits and sprints apart', () => {
    expect(isCircuit(course({}, 4))).toBe(true);
    expect(isCircuit(course({ kind: 'sprint' }, 4))).toBe(false);
    expect(isCircuit(course({ gates: [{}, {}, { kind: 'finish' }] }, 3))).toBe(false);
    expect(isCircuit(course({ gates: [{ kind: 'finish' }, {}, {}] }, 3))).toBe(true);
    expect(medalFor(10, course({}, 1).medals)).toBe('author');
    expect(medalFor(41, course({}, 1).medals)).toBeUndefined();
  });
});
