import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { lessonById } from '../src/game/lessons/index';
import { flyLesson } from '../src/game/lessons/ghost';
import { trainingGround, demoSites } from './training.helpers';
import { human, SKILLS, type Habit } from './training.human';
const L: string[] = [];
const cases: [string, string, Habit][] = [
  ['chop', 'roll', (() => { let end = -9, was = false; return (o, _f, op, t) => { if (op?.do === 'rotate') was = true; else if (was) { was = false; end = t; } if (t - end < 1.6) o.throttle = 0; }; })()],
  ['chop flip', 'flip', (() => { let end = -9, was = false; return (o, _f, op, t) => { if (op?.do === 'rotate') was = true; else if (was) { was = false; end = t; } if (t - end < 2) o.throttle = 0; }; })()],
  ['thr inverted', 'roll', (o, f, op) => { if (f.uy < 0.3 && op?.do === 'rotate') { o.throttle = 0.9; o.roll *= 0.35; } }],
  ['release early', 'roll', (() => { let a = 0; return (o, f, op) => { if (op?.do === 'rotate') a += Math.abs(f.wr) * f.dt; else a = Math.max(0, a - 400 * f.dt); if (a > 180) { o.roll = 0; o.pitch = 0; } }; })()],
  ['not levelling', 'hover-acro', (o, f, _op, t) => { if (t % 6 > 2) { if (t % 6 < 2.2) o.roll = 0.5; else { o.roll = 0; o.pitch = 0; } } }],
  ['yaw only', 'coordinated-turn', (o) => { o.roll = 0; }],
  ['yaw only angle', 'slow-circle', (o) => { o.roll = 0; }],
  ['no yaw', 'coordinated-turn', (o) => { o.yaw = 0; }],
  ['too much throttle', 'throttle-control', (o, f) => { if (f.armed) o.throttle = Math.max(o.throttle, 0.36); }],
  ['throttle closed', 'throttle-control', (o, f) => { if (f.agl > 5) (o as { cut?: boolean }).cut = true; if (f.agl > 0.3 && f.vy < 0.2 && f.agl > 1) o.throttle = 0; }],
  ['no thr in turn', 'level-turns', (o, f) => { if (Math.abs(f.bank) > 15) o.throttle = Math.min(o.throttle, 0.27); }],
  ['no thr forward', 'cruise', (o, f) => { if (f.nose < -5) o.throttle = Math.min(o.throttle, 0.24); }],
  ['land cut', 'landing', (o, f) => { if (f.agl < 1.2) o.throttle = 0; }],
  ['land fast', 'landing', (o, f) => { if (f.agl > 0.3 && f.agl < 4) o.throttle = Math.min(o.throttle, 0.2); }],
  ['gate offset', 'first-gates', (o, _f, _op, t) => { if (t % 5 > 3.6) o.roll += 0.25; }],
  ['no punch', 'roll', (o, _f, op) => { if (op?.do === 'punch') o.throttle = 0.2; if (op?.do === 'rotate') o.throttle = 0; }],
];
it('x', () => {
  for (const [name, id, habit] of cases) {
    const def = lessonById(id)!, whys: Record<string, number> = {}, tips: Record<string, number> = {}; let last = -1, lt = '';
    const r = flyLesson(def, { ground: trainingGround(def), ...demoSites(def), ...human(SKILLS.weeks, 5, habit), max: 60, watch: (r) => { if (r.phase === 'fail' && r.epoch !== last) { last = r.epoch; const w = `${r.step.id}:${r.fail}: ${r.why?.tr}`; whys[w] = (whys[w] ?? 0) + 1; } const tip = (r as unknown as { tips: { id: string | null } }).tips.id ?? ''; if (tip && tip !== lt) tips[tip] = (tips[tip] ?? 0) + 1; lt = tip; } });
    L.push(`## ${name} (${id}) ${r.finished ? r.runner.result!.stars + '*' : 'x' + r.runner.step.id} tips ${JSON.stringify(tips)}`, ...Object.entries(whys).map(([a, b]) => `    ${b}x ${a}`));
  }
  writeFileSync('.cache/polish/training/habit.txt', L.join('\n'));
}, 100000);
