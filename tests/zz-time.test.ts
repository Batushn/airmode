import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { LESSON_DEFS } from '../src/game/lessons/index';
import { flyLesson } from '../src/game/lessons/ghost';
import { trainingGround, demoSites } from './training.helpers';
it('x', () => {
  const L: [number, string][] = [];
  for (const def of LESSON_DEFS) { const t = process.cpuUsage().user; const r = flyLesson(def, { ground: trainingGround(def), ...demoSites(def), record: true }); const ms = (process.cpuUsage().user - t) / 1000; L.push([ms, `${def.id} ${ms.toFixed(0)} ms cpu, ${r.time.toFixed(0)} s flown, steps ${r.ghosts.map((g) => `${g.step}:${g.duration.toFixed(0)}s`).join(' ')} ${r.finished ? r.runner.result!.stars : 'STUCK'}`]); }
  writeFileSync('.cache/polish/training/time.txt', L.sort((a, b) => b[0] - a[0]).map((x) => x[1]).join('\n'));
}, 100000);
