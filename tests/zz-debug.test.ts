import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
const L: string[] = [];
import { lessonById } from '../src/game/lessons/index';
import { flyLesson } from '../src/game/lessons/ghost';
import { trainingGround, demoSites } from './training.helpers';
import { human, SKILLS } from './training.human';
it('x', () => {
  const def = lessonById(process.env.LESSON ?? 'roll')!; let last = '', n = 0, tp = 0;
  flyLesson(def, { ground: trainingGround(def), ...demoSites(def), ...human(SKILLS[(process.env.SKILL ?? 'weeks') as 'weeks'], 11), max: Number(process.env.MAX ?? 20), watch: (r, p) => { const f = r.flight; tp += 0.01; const k = `${p.op?.do}`; if (k !== last || (n++ % Number(process.env.EVERY ?? 20)) === 0) { last = k; L.push([tp.toFixed(2), r.phase, r.step.id, k, 'agl', f.agl.toFixed(1), 'v', f.hspeed.toFixed(1), f.vy.toFixed(1), 'bank', f.bank.toFixed(0), 'nose', f.nose.toFixed(0), 'wr', f.wr.toFixed(0), 'st', p.out.roll.toFixed(2), p.out.pitch.toFixed(2), p.out.yaw.toFixed(2), p.out.throttle.toFixed(2), r.tricks.near ? JSON.stringify(r.tricks.near) : '', r.fail ?? ''].join(' ')); } } });
  writeFileSync('.cache/polish/training/debug.txt', L.join('\n'));
}, 100000);
