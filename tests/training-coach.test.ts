// The coach on flights with a known fault: the fault has to be the first thing it says.
import { describe, expect, it } from 'vitest';
import type { Recording, ResolvedGate, Vec3 } from '../src/core/types';
import { PRESETS } from '../src/drone/index';
import { coach, skillCurve, skillLevels, SKILLS, type CoachInput, type SkillPoint } from '../src/game/coach';
import { gateAt } from '../src/game/gate-math';
import { CIRCUIT } from '../src/game/lessons/field';
import { Flight } from '../src/game/lessons/flight';
import { lessonById } from '../src/game/lessons/index';
import { headingQuat, MiniQuad } from '../src/game/lessons/model';
import { AutoPilot } from '../src/game/lessons/pilot';
import type { DemoOp } from '../src/game/lessons/types';
import { Recorder } from '../src/game/recording';
import { I, L as LOG, LOG_HZ, LOG_STRIDE } from '../src/sim/gen';

/** Flies a program and returns the recording the game would make. */
function fly(program: DemoOp[], at: Vec3, heading = 0, max = 120): Recording {
  const quad = new MiniQuad(), pilot = new AutoPilot({ hover: quad.hoverThrottle }), f = new Flight(), rec = new Recorder(60), q = headingQuat(heading);
  quad.reset(at, q); quad.input[I.arm] = 1; quad.input[I.throttle] = 0; quad.step(0.01);
  quad.teleport(at, q, [0, 0, 0]);
  pilot.out.arm = true; f.update(quad.state, pilot.out, 0); pilot.run(program);
  for (let t = 0; t < max && !pilot.done; t += 0.01) {
    const k = pilot.update(f, 0.01);
    quad.input[I.roll] = k.roll; quad.input[I.pitch] = k.pitch; quad.input[I.yaw] = k.yaw; quad.input[I.throttle] = k.throttle; quad.input[I.arm] = 1;
    quad.step(0.01); f.update(quad.state, k, 0.01);
    rec.add(0.01, quad.state, quad.input);
  }
  return rec.finish({ drone: PRESETS[0], map: 'test' });
}
const change = (r: Recording, col: number, fn: (v: number, t: number, row: Float32Array) => number): Recording => { const data = r.data.slice(); for (let i = 0; i < data.length; i += 12) data[i + col] = fn(data[i + col], data[i], data.subarray(i, i + 12)); return { ...r, data }; };
const gates = (dy = 0): ResolvedGate[] => CIRCUIT.map((g) => gateAt([g.at[0], g.at[1] + dy, g.at[2]], -g.heading, [g.size[0], g.size[1]], { pitch: g.pitch ?? 0, both: g.both }));
const start: Vec3 = [CIRCUIT[0].at[0], 2, CIRCUIT[0].at[2] + 12];
const race = fly([{ do: 'race', gates: CIRCUIT, laps: 4, speed: 14 }], start, CIRCUIT[0].heading);
const cruise = fly([{ do: 'fly', path: { kind: 'eight', a: [-17, 4, 0], b: [17, 4, 0], r: 10, laps: 3 }, speed: 8, look: 'path' }], [0, 4, 0]);
const look = (i: Omit<CoachInput, 'recording'>, r = race) => coach({ recording: r, ...i });

describe('coach', () => {
  it('a clean race run gets good marks and mild advice', () => {
    const r = look({ gates: gates() });
    if (process.env.FLY) console.log(r.marks, r.facts, r.advice.map((a) => a.text.en));
    expect(r.facts.passes).toBeGreaterThanOrEqual(CIRCUIT.length * 4);
    expect(r.facts.laps.length).toBeGreaterThanOrEqual(3);
    expect(r.marks.sticks).toBeGreaterThan(75);
    expect(r.marks.gates).toBeGreaterThan(70);
    expect(r.marks.laps).toBeGreaterThan(80);
    expect(r.overall).toBeGreaterThan(65);
    expect(r.advice.length).toBeGreaterThanOrEqual(1);
    expect(r.advice.length).toBeLessThanOrEqual(3);
  });
  it('gates passed too low', () => {
    const r = look({ gates: gates(0.5) });
    expect(r.facts.high).toBeCloseTo(look({ gates: gates() }).facts.high! - 0.5, 1);
    expect(r.advice[0].id).toBe('gate_height');
    expect(r.advice[0].text.en).toContain('too low');
    expect(r.advice[0].text.tr).toContain('alçak');
  });
  it('nervous sticks', () => {
    const r = look({}, change(cruise, 9, (v, t) => v + 0.15 * Math.sin(t * 55) + 0.1 * Math.sin(t * 38)));
    expect(r.marks.sticks).toBeLessThan(45);
    expect(r.advice[0].id).toBe('sticks');
    expect(look({}, cruise).marks.sticks).toBeGreaterThan(r.marks.sticks! + 30);
  });
  it('throttle in bursts and throttle pumping', () => {
    const burst = look({}, change(cruise, 8, (_v, t) => (t % 1.2 < 0.7 ? 0 : 0.7)));
    expect(burst.advice.map((a) => a.id)).toContain('throttle_closed');
    const pump = look({}, change(cruise, 8, (v, t) => v + 0.2 + 0.2 * Math.sin(t * 9)));
    expect(pump.advice.map((a) => a.id)).toContain('throttle_pump');
    expect(pump.marks.throttle).toBeLessThan(look({}, cruise).marks.throttle! - 25);
  });
  it('laps that differ, and where', () => {
    const r = look({ gates: gates(), laps: [20, 15, 17.5, 14.4, 16.9] });
    expect(r.advice.map((a) => a.id)).toContain('laps');
    expect(r.marks.laps).toBeLessThan(50);
    expect(look({ gates: gates(), laps: [18, 15, 15.1, 14.95, 15.05] }).marks.laps).toBeGreaterThan(90);
  });
  it('rotations that go too far', () => {
    const roll = (deg: number): DemoOp[] => [{ do: 'punch', throttle: 0.62, s: 0.5 }, { do: 'rotate', axis: 'roll', deg, rate: 600, throttle: 0.12 }, { do: 'rates', throttle: 0.3, s: 0.25 }, { do: 'level', s: 1.6 }], of = (deg: number) => look({}, fly([...roll(deg), ...roll(deg), ...roll(deg), ...roll(deg)], [0, 14, 0]));
    const clean = of(360), far = of(400);
    if (process.env.FLY) console.log(clean.facts, far.facts);
    expect(clean.facts.tricks).toBe(4);
    expect(far.facts.over!).toBeGreaterThan(clean.facts.over! + 20);
    expect(far.advice.map((a) => a.id)).toContain('over_turn');
    expect(clean.advice.map((a) => a.id)).not.toContain('over_turn');
    expect(far.marks.rotation!).toBeLessThan(clean.marks.rotation!);
  });
  it('turning late: past the gate first, then around', () => {
    // A square of gates 30 m apart, flown with a run-out behind every gate
    const at = (i: number): Vec3 => [[0, 2, 0], [30, 2, -20], [50, 2, 20], [20, 2, 40]][i % 4] as Vec3, head = [0, 90, 180, 270];
    const square = [0, 1, 2, 3].map((i) => gateAt(at(i), -head[i], [2, 2])), dir = (i: number): [number, number] => [Math.sin((head[i % 4] * Math.PI) / 180), -Math.cos((head[i % 4] * Math.PI) / 180)];
    const line = (out: number): Vec3[] => Array.from({ length: 9 }, (_, i): Vec3[] => { const p = at(i), d = dir(i); return [[p[0] - d[0] * 4, 2, p[2] - d[1] * 4], p, ...(out ? [[p[0] + d[0] * out, 2, p[2] + d[1] * out] as Vec3] : [])]; }).flat();
    const run = (out: number) => look({ gates: square }, fly([{ do: 'fly', path: { kind: 'points', points: line(out) }, speed: 9, look: 'path' }], [0, 2, 8]));
    const early = run(0), late = run(11);
    if (process.env.FLY) console.log(early.facts, late.facts);
    expect(late.facts.reaction!).toBeGreaterThan(early.facts.reaction! + 0.25);
    expect(late.advice.map((a) => a.id)).toContain('late_turn');
    expect(late.marks.look!).toBeLessThan(early.marks.look!);
  });
  it('reads shaking and lag out of the blackbox', () => {
    const n = LOG_HZ * 8, make = (shake: number, delay: number): Float32Array => { const d = new Float32Array(n * LOG_STRIDE), sp = (i: number): number => { const t = i / LOG_HZ; return t % 2 < 0.4 ? 400 * Math.sin((t % 2) * Math.PI * 5) : 0; }; for (let i = 0; i < n; i++) { const o = i * LOG_STRIDE; d[o + LOG.time] = i / LOG_HZ; d[o + LOG.sp_roll] = sp(i); d[o + LOG.gyro_roll] = sp(i - delay) + shake * Math.SQRT2 * Math.sin((i / LOG_HZ) * 2 * Math.PI * 32); } return d; };
    const calm = look({ blackbox: make(1, 6) }, cruise), rough = look({ blackbox: make(30, 6) }, cruise), slow = look({ blackbox: make(1, 70) }, cruise);
    expect(rough.facts.shake! / Math.SQRT1_2).toBeGreaterThan(24);
    expect(calm.facts.shake!).toBeLessThan(4);
    expect(rough.advice.map((a) => a.id)).toContain('shake');
    expect(slow.advice.map((a) => a.id)).toContain('lag');
    expect(calm.advice.map((a) => a.id)).not.toContain('lag');
  });
  it('a flight of a few seconds gets no lecture, an empty one no crash', () => {
    expect(coach({ recording: { ...race, data: race.data.slice(0, 12 * 100) } }).advice).toEqual([]);
    expect(coach({ recording: { ...race, data: new Float32Array(0) } }).advice).toEqual([]);
  });
  it('every lesson it can name exists', () => {
    for (const s of SKILLS) expect(lessonById(s.lesson), s.id).toBeTruthy();
    for (const id of ['hover-acro', 'square', 'throttle-control', 'coordinated-turn', 'level-turns', 'first-gates', 'gap', 'racing-line', 'corner-speed', 'consistency', 'roll', 'flip', 'power-loop', 'split-s', 'recovery', 'dive-recovery', 'braking', 'feel-d', 'feel-ff']) expect(lessonById(id), id).toBeTruthy();
  });
});

describe('skill history', () => {
  const list: SkillPoint[] = Array.from({ length: 14 }, (_, i) => ({ date: `2026-01-${String(i + 1).padStart(2, '0')}`, map: 'm', mode: 'race', seconds: 60, overall: 50 + i * 2, marks: { sticks: 40 + i * 3, ...(i % 2 ? { gates: 80 } : {}) } }));
  it('curve is smoothed and skips flights without the skill', () => { const c = skillCurve(list, 'gates'); expect(c.length).toBe(7); expect(c.at(-1)!.smooth).toBeCloseTo(80); expect(skillCurve(list, 'sticks')[13].smooth).toBeLessThan(79); });
  it('levels: weakest first, with the change', () => { const l = skillLevels(list); expect(l.map((x) => x.info.id)).toEqual(['sticks', 'gates']); expect(l[0].change).toBeGreaterThan(15); expect(l[1].change).toBe(0); });
});
