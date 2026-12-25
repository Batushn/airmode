import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { LESSON_DEFS } from '../src/game/lessons/index';
it('x', () => { const L: string[] = []; for (const d of LESSON_DEFS) d.steps.forEach((s, i) => { if (i && !s.start && ['gates', 'path', 'orbit', 'visit', 'track', 'land', 'course', 'spots', 'hold'].includes(s.goal.type)) { let q = d.start; for (let j = i; j >= 0; j--) if (d.steps[j].start) { q = d.steps[j].start!; break; } L.push(`${d.id}/${s.id} ${s.goal.type} retry at ${q.at} h${q.heading} ${q.air ? 'air' : 'ground'} | ${s.text.en}`); } });
  writeFileSync('.cache/polish/training/debug.txt', L.join('\n')); });
