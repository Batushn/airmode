// The first evening on the keyboard, on the real physics: a key is no stick, and still the first flight has to work.
import { describe, expect, it } from 'vitest';
import { defaultSettings } from '../src/core/defaults';
import { PRESETS, toSimParams } from '../src/drone/index';
import { lessonById, lessonMeta } from '../src/game/lessons/index';
import type { LessonRunner } from '../src/game/lessons/engine';
import { flyLesson } from '../src/game/lessons/ghost';
import { clamp } from '../src/game/lessons/flight';
import { hoverStick } from '../src/game/params';
import { KeySticks } from '../src/input/keyboard';
import { I, P, S } from '../src/sim/gen';
import { demoSites, hasSim, newSim, realCraft, trainingGround } from './training.helpers';
import { random } from './training.human';

/** Seconds from the picture to the finger. */
const DELAY = 0.28;
/** `lets go`: holds W until the drone is in the air and then waits. `holds`: keeps W or S pressed until the picture says otherwise. `taps`: a short press, a look, the next press. */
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
          key = down ? -1 : style === 'lets go' && !landing ? (h < 0.8 && !lifted ? 1 : 0) : !landing && Math.abs(off) < (hi - lo) * 0.2 && Math.abs(vy) < 0.3 ? 0 : more > 0.35 ? 1 : more < -0.35 ? -1 : 0;
          lifted ||= goal?.type === 'hold' && h >= 0.8 && h < 100;
          until = now + 0.08;
          if (key && style === 'taps' && !down) { until = now + 0.06 + rnd() * 0.05; look = until + 0.22 + rnd() * 0.1; }
        } else if (now >= until && style === 'taps') key = 0;
        keys.update(dt, new Set(key > 0 ? ['throttle_up'] : key < 0 ? ['throttle_down'] : []), 1, false, hover, f.landed || f.contact || f.agl < 0.12 ? 'ground' : 'air', f.vy);
        // On the ground with the throttle closed: Space
        return { ...want, throttle: keys.throttle, arm: want.arm && !(landing && f.landed && keys.throttle === 0) };
      },
    },
  });
  return { ...r, top };
}

describe.skipIf(!hasSim)('keyboard', () => {
  for (const style of ['holds', 'taps'] as const) it(`who ${style} the keys has flown the first lesson within two minutes`, async () => {
    const r = await fly('first-arm', style, 1);
    expect(r.finished, r.fails.join(', ')).toBe(true);
    expect(r.top).toBeLessThan(6);
  }, 120_000);
  it('who lets go of the key after take-off stays at that height', async () => {
    const r = await fly('first-arm', 'lets go', 1, 60);
    expect(r.top).toBeLessThan(6);
    expect(r.finished, r.fails.join(', ')).toBe(true);
  }, 120_000);
  it('the hover point is that of the stick, also behind a soft throttle curve', async () => {
    const sim = await newSim();
    for (const id of ['trainer-5', 'race-5', 'whoop-65']) {
      const p = toSimParams(PRESETS.find((d) => d.id === id)!, defaultSettings().gameplay);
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
      expect(Math.abs(sum - hover), `${id}: ${sum.toFixed(3)} holds the height, ${hover.toFixed(3)} was said`).toBeLessThan(0.035);
    }
  }, 60_000);
});
