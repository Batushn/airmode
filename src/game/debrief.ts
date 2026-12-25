// Connects the coach with the game: runs it after a race, a lesson, a freestyle run or a longer free flight, adds its advice to the result and keeps the marks.
import { settings } from '../core/store';
import type { Recording, ResolvedGate } from '../core/types';
import { hud, type ResultView } from '../ui/hud-state';
import { coach, rememberSkills, type CoachReport, type Marks, type SkillId } from './coach';
import type { Session } from './session';

/** Everything the coach needs, copied while the session still exists. */
export interface Flown { recording: Recording; gates: ResolvedGate[]; laps?: number[]; blackbox?: Float32Array; ground?: (x: number, z: number) => number; crashes?: number; map: string; mode: Session['req']['mode']; id?: string }
export function flown(s: Session, laps?: number[], ground = true): Flown {
  return { recording: s.capture(), gates: s.gates, laps, blackbox: s.deps.sim.blackbox(20), ground: ground ? (x, z) => s.world.groundHeight(x, z) : undefined, map: s.req.map.id, mode: s.req.mode, id: s.req.lesson ?? s.course?.id };
}
/** In lessons the task decides about lines and turns; only what the hands do can be compared with other flights. */
const IN_LESSONS: SkillId[] = ['sticks', 'throttle', 'turns', 'rotation'];

export function review(x: Flown): CoachReport {
  const r = coach({ recording: x.recording, gates: x.gates, laps: x.laps, blackbox: x.blackbox, ground: x.ground, crashes: x.crashes, imperial: settings.value.osd.units === 'imperial' });
  const marks: Marks = x.mode === 'training' ? Object.fromEntries(Object.entries(r.marks).filter(([k]) => IN_LESSONS.includes(k as SkillId))) : r.marks;
  if (r.facts.seconds >= 12) void rememberSkills({ date: new Date().toISOString(), map: x.map, mode: x.mode, id: x.id, seconds: Math.round(r.facts.seconds), overall: r.overall, marks });
  return r;
}

/** After the finish. Lessons have their own tips, there only the marks are kept. */
export function debrief(s: Session, result: ResultView): void {
  const r = review(flown(s, result.laps));
  if (result.kind === 'lesson' || !r.advice.length) return;
  result.advice = r.advice.map(({ text, lesson }) => ({ text, lesson }));
  // The result screen may be open already
  if (hud.result.peek() === result) hud.result.value = { ...result };
}
