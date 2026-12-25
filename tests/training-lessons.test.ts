// The autopilot takes every lesson of the curriculum. A lesson that cannot be completed here cannot be completed by a pilot either.
import { describe, expect, it } from 'vitest';
import { LESSON_DEFS } from '../src/game/lessons/index';
import { flyLesson } from '../src/game/lessons/ghost';
import { trainingGround, demoSites } from './training.helpers';

describe('every lesson can be flown', () => {
  for (const def of LESSON_DEFS) it(def.id, () => {
    const r = flyLesson(def, { ground: trainingGround(def), ...demoSites(def) });
    const c = r.runner.result?.criteria.map((x) => `${x.star}* ${x.text.en} = ${x.value}${x.ok ? '' : ' MISSED'}`) ?? [];
    if (process.env.FLY) console.log(`${def.id.padEnd(18)} ${r.finished ? `${r.runner.result!.stars}*` : `STUCK in ${r.runner.step.id} (${Math.round(r.runner.goal.progress * 100)}%)`} ${r.time.toFixed(0)}s fails[${r.fails.join(' ')}] ${c.join(' | ')}`);
    expect(r.finished, `stuck in step ${r.runner.step.id}, fails ${r.fails.join(', ')}`).toBe(true);
    expect(r.fails.length).toBeLessThanOrEqual(1);
    expect(r.runner.result!.stars, c.join('\n')).toBeGreaterThanOrEqual(2);
  });
});
