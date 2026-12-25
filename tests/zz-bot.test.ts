import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { LESSON_DEFS } from '../src/game/lessons/index';
import { flyLesson } from '../src/game/lessons/ghost';
import { trainingGround, demoSites } from './training.helpers';
it('x', () => {
  const L: string[] = [];
  for (const def of LESSON_DEFS) { const r = flyLesson(def, { ground: trainingGround(def), ...demoSites(def) }), m = r.runner.metrics; const row = (cs: typeof def.two) => cs.map((c) => `${c.m} ${c.max ?? `>${c.min}`} (${m.get(c.m)?.toFixed(2)})`).join(', '); L.push(`${def.id.padEnd(17)} 2: ${row(def.two)}  | 3: ${row(def.three)}`); }
  writeFileSync('.cache/polish/training/bot.txt', L.join('\n'));
}, 100000);
