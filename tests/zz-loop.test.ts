import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { lessonById } from '../src/game/lessons/index';
import { flyLesson } from '../src/game/lessons/ghost';
import type { DemoOp, LessonDef } from '../src/game/lessons/types';
import { trainingGround, demoSites } from './training.helpers';
import { human, SKILLS } from './training.human';
const rot = (deg: number, rate: number, throttle: number): DemoOp => ({ do: 'rotate', axis: 'pitch', deg, rate, throttle });
it('x', () => {
  const L: string[] = [];
  for (const [name, loop] of Object.entries({
    good: [{ do: 'punch', throttle: 0.75, s: 0.3 }, rot(-130, 230, 0.8), rot(-120, 280, 0.2), rot(-110, 230, 0.5), { do: 'level', s: 1.5 }],
    fast: [{ do: 'punch', throttle: 0.8, s: 0.3 }, rot(-360, 400, 0.6), { do: 'level', s: 1.5 }],
    flip: [{ do: 'punch', throttle: 0.6, s: 0.3 }, rot(-360, 650, 0.1), { do: 'level', s: 1.5 }],
    slow: [{ do: 'punch', throttle: 0.5, s: 0.2 }, rot(-130, 170, 0.5), rot(-120, 170, 0.2), rot(-110, 170, 0.5), { do: 'level', s: 1.5 }],
  } as Record<string, DemoOp[]>)) {
    const base = lessonById('power-loop')!, def = { ...base, steps: base.steps.slice(0, 2).map((s) => ({ ...s, demo: loop })) } as LessonDef;
    for (const [k, sk] of Object.entries(SKILLS)) {
      let whys: Record<string, number> = {}, near = '', last = 0;
      const r = flyLesson(def, { ground: trainingGround(def), ...demoSites(def), ...human(sk, 5), max: 60, watch: (r) => { if (r.phase === 'fail' && r.epoch !== last) { last = r.epoch; const w = `${r.step.id}:${r.fail}: ${r.why?.tr}`; whys[w] = (whys[w] ?? 0) + 1; } if (r.tricks.near) near = JSON.stringify(r.tricks.near); } });
      L.push(`${name} ${k} ${r.finished ? r.runner.result!.stars : 'x' + r.runner.step.id} ${r.time.toFixed(0)}s ${near}`, ...Object.entries(whys).map(([a, b]) => `    ${b}x ${a}`));
    }
  }
  writeFileSync('.cache/polish/training/loop.txt', L.join('\n'));
}, 100000);
