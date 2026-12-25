import { it } from 'vitest';
import { appendFileSync, writeFileSync } from 'node:fs';
import { LESSON_DEFS } from '../src/game/lessons/index';
import { flyLesson } from '../src/game/lessons/ghost';
import { trainingGround, demoSites } from './training.helpers';
import { human, SKILLS } from './training.human';
const only = process.env.LESSON?.split(','), N = Number(process.env.N ?? 4), out = process.env.OUT ?? '.cache/polish/training/human.txt';
it('table', () => {
  writeFileSync(out, '');
  for (const def of LESSON_DEFS) {
    if (only && !only.includes(def.id)) continue;
    let line = def.id.padEnd(18);
    for (const [name, k] of Object.entries(SKILLS)) {
      const stars: string[] = [], fails: Record<string, number> = {}, miss: Record<string, number> = {}; let time = 0;
      for (let i = 0; i < N; i++) {
        const h = human(k, 11 + i * 7), r = flyLesson(def, { ground: trainingGround(def), ...demoSites(def), ...h, max: 300 });
        stars.push(r.finished ? String(r.runner.result!.stars) : `x${r.runner.step.id}`); time += r.time / N;
        for (const x of r.fails) fails[x] = (fails[x] ?? 0) + 1;
        for (const c of r.runner.result?.criteria ?? []) if (!c.ok) { const key = `${c.star}${c.text.en.slice(0, 22)}=${c.value}`; miss[key] = (miss[key] ?? 0) + 1; }
      }
      line += `\n   ${name.padEnd(6)} ${stars.join(' ').padEnd(12)} ${time.toFixed(0).padStart(4)}s  ${Object.entries(fails).map(([a, b]) => `${a}×${b}`).join(' ')}  | ${Object.entries(miss).slice(0, 5).map(([a]) => a).join('; ')}`;
    }
    appendFileSync(out, line + '\n');
  }
}, 3_000_000);
