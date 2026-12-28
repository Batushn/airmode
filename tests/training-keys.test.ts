// The first evening on the keyboard, on the real physics: a key is no stick, and still the first flight has to work.
import { describe, expect, it } from 'vitest';
import { defaultSettings } from '../src/core/defaults';
import { PRESETS, toSimParams } from '../src/drone/index';
import { lessonById, lessonMeta } from '../src/game/lessons/index';
import type { LessonRunner } from '../src/game/lessons/engine';
import { makeGoal, Metrics, type GoalEnv } from '../src/game/lessons/goals';
import { Flight } from '../src/game/lessons/flight';
import { flyLesson } from '../src/game/lessons/ghost';
import { clamp } from '../src/game/lessons/flight';
import { hoverStick } from '../src/game/params';
import { KeySticks } from '../src/input/keyboard';
import { I, P, S } from '../src/sim/gen';
import { demoSites, hasSim, newSim, realCraft, trainingGround } from './training.helpers';
import { human, random, SKILLS } from './training.human';

/** Seconds from the picture to the finger. */
const DELAY = 0.28;
/** `lets go`: holds W until the drone is in the air and then waits, holds S to land. `holds`: keeps W or S pressed until the picture says otherwise. `taps`: a short press, a look, the next press. */
async function fly(id: string, style: 'holds' | 'taps' | 'lets go', seed: number, max = 120) {
  const def = lessonById(id)!, sim = await newSim(), craft = realCraft(sim, def), rnd = random(seed), keys = new KeySticks();
  const hover = hoverStick(sim, toSimParams(PRESETS.find((d) => d.id === lessonMeta(id)!.drone)!, { ...defaultSettings().gameplay, ...def.gameplay }))!;
  const seen: [t: number, h: number, vy: number][] = [];
  let runner: LessonRunner | undefined, now = 0, key = 0, until = 0, look = 0, top = 0, lifted = false;
  const r = flyLesson(def, {
    ground: trainingGround(def), ...demoSites(def), ...craft.options, max, watch: (x) => { runner = x; },
    human: {
      see: (f) => f,
      move(want, f, dt, op) {
        now += dt; seen.push([now, f.agl, f.vy]);
        while (seen.length > 2 && seen[1][0] < now - DELAY) seen.shift();
        if (op?.do === 'sticks') return want;
        if (!f.armed) { keys.reset(); return { ...want, throttle: 0 }; }
        top = Math.max(top, f.agl);
        const [, h, vy] = seen[0], goal = runner?.step.goal, [lo, hi] = goal?.type === 'hold' && goal.alt ? goal.alt : [1, 3], landing = goal?.type === 'land', down = landing && f.contact;
        if (now >= until && now >= look) {
          const off = (lo + hi) / 2 - h, more = (landing ? -0.7 : clamp(off * 0.7, -1, 1.2)) - vy;
          key = down ? -1 : style === 'lets go' ? (landing ? -1 : h < 0.8 && !lifted ? 1 : 0) : !landing && Math.abs(off) < (hi - lo) * 0.2 && Math.abs(vy) < 0.3 ? 0 : more > 0.35 ? 1 : more < -0.35 ? -1 : 0;
          lifted ||= goal?.type === 'hold' && h >= 0.8 && h < 100;
          until = now + 0.08;
          if (key && style === 'taps' && !down) { until = now + 0.06 + rnd() * 0.05; look = until + 0.22 + rnd() * 0.1; }
        } else if (now >= until && style === 'taps') key = 0;
        keys.update(dt, new Set(key > 0 ? ['throttle_up'] : key < 0 ? ['throttle_down'] : []), 1, false, hover, f.landed || f.contact || f.agl < 0.12 ? 'ground' : f.agl < 2.5 ? 'low' : 'air', f.vy);
        // On the ground with the throttle closed: Space
        return { ...want, throttle: keys.throttle, arm: want.arm && !(landing && f.landed && keys.throttle === 0) };
      },
    },
  });
  return { ...r, top };
}

type Axis = 'roll' | 'pitch' | 'yaw';
/** All four axes on the keys: sees late and not quite right, taps to steer, and lets go of W and S to hold a height. */
async function steer(id: string, skill: keyof typeof SKILLS, seed: number, max = 240) {
  const def = lessonById(id)!, sim = await newSim(), craft = realCraft(sim, def), keys = new KeySticks(), person = human({ ...SKILLS[skill], shake: 0, pump: 0 }, seed);
  const hover = hoverStick(sim, toSimParams(PRESETS.find((d) => d.id === lessonMeta(id)!.drone)!, { ...defaultSettings().gameplay, ...def.gameplay }))!;
  const eye = { y: 0, vy: 0 }, sum = { roll: 0, pitch: 0, yaw: 0 }, key = { roll: 0, pitch: 0, yaw: 0, thr: 0 }, next = { roll: 0, pitch: 0, yaw: 0, thr: 0 };
  const name: Record<Axis, [string, string]> = { roll: ['roll_right', 'roll_left'], pitch: ['pitch_forward', 'pitch_back'], yaw: ['yaw_right', 'yaw_left'] };
  let runner: LessonRunner | undefined, now = 0, epoch = -1, height = 2;
  return flyLesson(def, {
    ground: trainingGround(def), ...demoSites(def), ...craft.options, pilot: { ...craft.options.pilot, ...person.pilot }, max, watch: (x) => { runner = x; },
    human: {
      see(f, dt) { const e = person.human!.see(f, dt); eye.y = e.y; eye.vy = e.vy; return e; },
      move(want, f, dt, op) {
        now += dt;
        const w = person.human!.move(want, f, dt, op);
        if (op?.do === 'sticks') return w;
        if (!f.armed) { keys.reset(); return { ...w, throttle: 0 }; }
        // Taken over in the air: at hover, as the game does it
        if (runner && runner.epoch !== epoch) { epoch = runner.epoch; if (f.agl > 0.3) keys.throttle = Math.max(keys.throttle, hover); }
        const set = new Set<string>();
        for (const a of ['roll', 'pitch', 'yaw'] as const) {
          sum[a] = clamp(sum[a] + (w[a] - keys[a]) * dt, -0.05, 0.05);
          if (now >= next[a]) { const d = Math.abs(sum[a]) > 0.012 ? Math.sign(sum[a]) : sum[a] * key[a] > 0 ? key[a] : 0; if (d !== key[a]) { key[a] = d; next[a] = now + 0.07; } }
          if (key[a]) set.add(name[a][key[a] > 0 ? 0 : 1]);
        }
        if (op?.do === 'climb') height = op.to; else if (op?.do === 'hover') height = op.at[1];
        const goal = runner?.step.goal, alt = goal && 'alt' in goal ? goal.alt : undefined, pad = op?.do === 'land' && Math.hypot(op.at[0] - f.x, op.at[2] - f.z) <= 1.5;
        const off = op?.do === 'land' ? 1.6 - f.agl : (alt ? (alt[0] + alt[1]) / 2 - f.agl + f.y : height) - eye.y, dir = pad ? -1 : Math.abs(off) < 0.4 ? 0 : Math.sign(off);
        if (now >= next.thr) { const d = pad && f.contact ? -1 : dir && eye.vy * dir < (pad ? 0.6 : clamp(Math.abs(off) * 0.8, 0.4, 1.2)) ? dir : 0; if (d !== key.thr) { key.thr = d; next.thr = now + 0.08; } }
        if (key.thr) set.add(key.thr > 0 ? 'throttle_up' : 'throttle_down');
        const ground = f.landed || f.contact || f.agl < 0.12;
        keys.update(dt, set, 1, false, ground ? hover : hover * Math.max(0.6, f.uy) ** -0.9, ground ? 'ground' : f.agl < 2.5 ? 'low' : 'air', f.vy);
        return { ...w, roll: keys.roll, pitch: keys.pitch, yaw: keys.yaw, throttle: keys.throttle };
      },
    },
  });
}

describe.skipIf(!hasSim)('keyboard', () => {
  for (const style of ['holds', 'taps'] as const) it(`who ${style} the keys has flown the first lesson within two minutes`, async () => {
    const r = await fly('first-arm', style, 1);
    expect(r.finished, r.fails.join(', ')).toBe(true);
    expect(r.top).toBeLessThan(6);
  }, 120_000);
  it('who lets go of the key after take-off stays at that height, and lands by holding S', async () => {
    const r = await fly('first-arm', 'lets go', 1, 60);
    expect(r.top).toBeLessThan(4);
    expect(r.finished, r.fails.join(', ')).toBe(true);
    expect(r.runner.metrics.get('touch')).toBeLessThan(2.2);
  }, 120_000);
  for (const [id, skill] of [['throttle-control', 'first'], ['hover-angle', 'first'], ['turn-in-place', 'first'], ['landing', 'hours']] as const) it(`steers through ${id}, skill: ${skill}`, async () => {
    const r = await steer(id, skill, 2);
    expect(r.finished, `${r.runner.step?.id}: ${r.fails.join(', ')}`).toBe(true);
  }, 120_000);
  it('a throttle key that stays down climbs faster and faster, but never like a rocket', async () => {
    const sim = await newSim();
    for (const drone of PRESETS) {
      const p = toSimParams(drone, { ...defaultSettings().gameplay, battery: 0 });
      for (const k of ['env.wind_x', 'env.wind_z', 'env.turbulence', 'env.gust'] as const) p[P[k]] = 0;
      sim.setParams(p); sim.reset([0, 60, 0], [0, 0, 0, 1]);
      sim.input.fill(0); sim.input[I.link] = 1; sim.input[I.mode] = 1;
      for (let i = 0; i < 40; i++) { sim.input[I.arm] = i > 20 ? 1 : 0; sim.step(0.01); }
      const hover = hoverStick(sim, p)!, keys = new KeySticks(), up = new Set(['throttle_up' as const]), none = new Set<never>(), climb: number[] = [];
      sim.teleport([0, 60, 0], [0, 0, 0, 1], [0, 0, 0]); keys.throttle = hover;
      for (let i = 0; i < 700; i++) {
        keys.update(0.01, i < 400 ? up : none, 1, false, hover, 'air', sim.state[S.vy]);
        sim.input[I.throttle] = keys.throttle; sim.step(0.01); climb.push(sim.state[S.vy]);
      }
      const said = `${drone.id}: ${climb[100].toFixed(1)} m/s after 1 s, ${climb[210].toFixed(1)} after 2, ${climb[399].toFixed(1)} after 4, ${climb[699].toFixed(1)} three seconds after the key`;
      expect(climb[100], said).toBeGreaterThan(1);
      expect(climb[399], said).toBeGreaterThan(climb[100]);
      expect(Math.max(...climb), said).toBeLessThan(12);
      expect(Math.abs(climb[699]), said).toBeLessThan(0.5);
    }
  }, 120_000);
  it('the hover point is that of the stick, also behind a soft throttle curve', async () => {
    const sim = await newSim();
    for (const drone of PRESETS) for (const battery of [0, 1] as const) {
      const id = `${drone.id}, battery ${battery}`, p = toSimParams(drone, { ...defaultSettings().gameplay, battery });
      for (const k of ['env.wind_x', 'env.wind_z', 'env.turbulence', 'env.gust'] as const) p[P[k]] = 0;
      sim.setParams(p); sim.reset([0, 60, 0], [0, 0, 0, 1]);
      sim.input.fill(0); sim.input[I.link] = 1; sim.input[I.mode] = 1; sim.input[I.arm] = 0;
      for (let i = 0; i < 40; i++) { sim.input[I.arm] = i > 20 ? 1 : 0; sim.step(0.01); }
      const hover = hoverStick(sim, p)!;
      sim.teleport([0, 60, 0], [0, 0, 0, 1], [0, 0, 0]);
      let stick = hover, sum = 0;
      for (let i = 0; i < 700; i++) {
        const e = -sim.state[S.vy] - 0.6 * (sim.state[S.py] - 60);
        stick += e * 0.0005; sim.input[I.throttle] = clamp(stick + e * 0.05, 0, 1); sim.step(0.01);
        if (i >= 400) sum += sim.input[I.throttle] / 300;
      }
      expect(Math.abs(sum - hover), `${id}: ${sum.toFixed(3)} holds the height, ${hover.toFixed(3)} was said`).toBeLessThan(0.012);
    }
  }, 120_000);
});

describe('the stick tour of the first lesson', () => {
  const goal = lessonById('first-arm')!.steps.find((x) => x.id === 'tour')!.goal;
  if (goal.type !== 'sticks') throw new Error('the first step is no longer the stick tour');
  const KEY = { throttle: ['throttle_up', 'throttle_down'], yaw: ['yaw_right', 'yaw_left'], pitch: ['pitch_forward', 'pitch_back'], roll: ['roll_right', 'roll_left'] } as const;
  const env = (keys: boolean): GoalEnv => ({ f: new Flight(), metrics: new Metrics(), ground: () => 0, slack: 1, courses: {}, spots: [], place() {}, tick() {}, keys });
  /** Holds the key of each move until it counts, as the panel says, and returns how long each one took. The drone is held on the pad, the throttle has no help. */
  function tour(rate: number) {
    const e = env(true), g = makeGoal(goal, e), keys = new KeySticks(), dt = 1 / 60, took: number[] = [];
    for (const m of goal.type === 'sticks' ? goal.moves : []) {
      const i = g.index, down = new Set([KEY[m.axis][m.to > 0 ? 0 : 1]]);
      let t = 0;
      for (; g.index === i && t < 5; t += dt) {
        keys.update(dt, down, rate, false, 0.3, 'off');
        Object.assign(e.f, { roll: keys.roll, pitch: keys.pitch, yaw: keys.yaw, throttle: keys.throttle });
        g.update(e, dt);
      }
      took.push(t);
      // Lets go and reads the next line
      for (let r = 0; r < 0.4; r += dt) { keys.update(dt, new Set(), rate, false, 0.3, 'off'); Object.assign(e.f, { roll: keys.roll, pitch: keys.pitch, yaw: keys.yaw, throttle: keys.throttle }); g.update(e, dt); }
    }
    return { done: g.done, took };
  }
  for (const rate of [0.3, 1, 2]) it(`counts every key that is held for a moment, also at a stick speed of ${rate * 100} %`, () => {
    const r = tour(rate);
    expect(r.done, r.took.map((x) => x.toFixed(2)).join(' ')).toBe(true);
    expect(Math.max(...r.took)).toBeLessThan(0.7);
  });
  it('still asks a radio for the end of the travel', () => {
    const e = env(false), g = makeGoal(goal, e);
    e.f.throttle = 0.4;
    for (let t = 0; t < 3; t += 0.02) g.update(e, 0.02);
    expect(g.index).toBe(0);
    e.f.throttle = 0.95;
    for (let t = 0; t < 0.3; t += 0.02) g.update(e, 0.02);
    expect(g.index).toBe(1);
  });
});
