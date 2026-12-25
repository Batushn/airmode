// The same lessons on the real physics, flown with the drone and the settings of the lesson.
import { describe, expect, it } from 'vitest';
import { LESSON_DEFS } from '../src/game/lessons/index';
import { flyLesson } from '../src/game/lessons/ghost';
import { demoSites, hasSim, newSim, realCraft, trainingGround } from './training.helpers';

const only = process.env.LESSON?.split(',');
describe.skipIf(!hasSim)('lessons on the real physics', async () => {
  const sim = await newSim();
  for (const def of LESSON_DEFS) if (!only || only.includes(def.id)) it(def.id, () => {
    const { options } = realCraft(sim, def);
    const r = flyLesson(def, { ground: trainingGround(def), ...demoSites(def), ...options, dt: 1 / 120 });
    const c = r.runner.result?.criteria.map((x) => `${x.star}* ${x.text.en} = ${x.value}${x.ok ? '' : ' MISSED'}`) ?? [];
    if (process.env.FLY) console.log(`${def.id.padEnd(18)} ${r.finished ? `${r.runner.result!.stars}*` : `STUCK in ${r.runner.step.id} (${Math.round(r.runner.goal.progress * 100)}%)`} ${r.time.toFixed(0)}s fails[${r.fails.join(' ')}] ${c.join(' | ')}`);
    expect(r.finished, `stuck in step ${r.runner.step.id}, fails ${r.fails.join(', ')}`).toBe(true);
  }, 60_000);
});
