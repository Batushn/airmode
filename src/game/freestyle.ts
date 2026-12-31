// Freestyle run: two minutes, combos of tricks, points for difficulty, cleanness and courage. A crash loses the combo that is not banked yet and a part
// of the score. Three tasks come from the map; on the map of the day they are the same for everybody.
import { X } from '../core/i18n';
import { bus } from '../core/events';
import { progress, setProgress } from '../core/store';
import type { InputFrame, L10n } from '../core/types';
import { builtinMaps } from '../ui/content';
import { hud, note, pushTrick, type FreestyleView } from '../ui/hud-state';
import { challengesFor, dailyFor, dailyTasks, dayKey, openTasks, TaskList, type RunFacts, type TaskState } from './challenges';
import { Flight } from './lessons/flight';
import { saveRecording } from './recording';
import type { ExtensionFactory, Session, SessionExtension } from './session';
import { Combo, simProbe, TrickDetector, TRICKS, type TrickEvent } from './tricks';

const RUN = 120;

function trickName(e: TrickEvent): L10n {
  const i = TRICKS[e.id];
  if (e.count > 1) return X('{n}× {trick}', { n: e.count, trick: i.name }, `${e.count}× ${i.name.en}`, `${e.count}× ${i.name.tr}`);
  if (!i.unit || e.value < 1) return i.name;
  const v = Math.round(e.value);
  return X('{trick} {v} {unit}', { trick: i.name, v, unit: i.unit }, `${i.name.en} ${v} ${i.unit.en}`, `${i.name.tr} ${v} ${i.unit.tr}`);
}

class Freestyle implements SessionExtension {
  readonly ownsReset = false;
  readonly combo = new Combo();
  readonly daily: boolean;
  tasks: TaskList;
  private crashed = false;
  private left = RUN;
  private running = false;
  private over = false;
  private shown = '';
  private readonly flight = new Flight();
  private readonly detector: TrickDetector;

  constructor(private readonly s: Session) {
    this.detector = new TrickDetector(simProbe(s.deps.sim));
    this.detector.onTrick = (e) => this.trick(e);
    this.daily = !s.req.world && dailyFor(builtinMaps.value)?.map === s.req.map.id;
    this.tasks = this.makeTasks();
  }
  get score(): number { return this.combo.score; }
  /** Tasks that were done before stay done; the daily ones are open again every day. */
  private makeTasks(): TaskList {
    const { map } = this.s.req;
    return new TaskList(this.daily ? dailyTasks(map) : openTasks(challengesFor(map), (id) => !!progress.value[`challenge/${map.id}/${id}`]?.stars), (map.spots ?? []).map((x) => x.pos));
  }
  private get facts(): RunFacts { return { score: this.combo.score, multiplier: this.combo.multiplier, different: this.combo.flown.size }; }
  private get key(): string { return `freestyle/${this.s.req.map.id}`; }

  private trick(e: TrickEvent): void {
    if (!this.running || this.over) return;
    const { combo } = this, points = combo.add(e), name = trickName(e);
    pushTrick({ name, points, combo: combo.multiplier });
    bus.emit('trick', { id: e.id, name, points, combo: combo.multiplier });
    this.reward(this.tasks.trick(e, this.facts));
  }
  private reward(done: TaskState[]): void {
    for (const { c } of done) {
      this.combo.score += c.reward;
      const n = c.reward;
      note({ en: `${c.text.en}: done, +${n}`, tr: `${c.text.tr}: tamam, +${n}` });
      if (!this.s.demo && !this.daily) void setProgress(`challenge/${this.s.req.map.id}/${c.id}`, 1, c.reward);
    }
  }
  private banked(): void { this.reward(this.tasks.banked(this.facts)); }
  private get view(): NonNullable<FreestyleView['tasks']> {
    return this.tasks.tasks.map(({ c, value, done }) => ({ label: c.text, done, value: c.need > 1 && !done ? `${Math.min(c.need, Math.floor(value))} / ${c.need}` : undefined }));
  }

  update(dt: number, input: InputFrame): void {
    const { flight: f, detector } = this;
    f.update(this.s.deps.sim.state, input, dt);
    if (this.over) return;
    if (!this.running && f.armed && f.agl > 0.6) this.running = true;
    if (this.running) {
      detector.update(f);
      this.left -= dt;
      const crashed = !!this.s.crashed || f.crashed;
      if (crashed && !this.crashed) {
        const lost = this.combo.crash();
        this.tasks.crash(this.combo.score);
        if (lost > 0) note({ en: `Crash: ${lost} points lost`, tr: `Çarpma: ${lost} puan gitti` });
      }
      this.crashed = crashed;
      if (!crashed && this.combo.update(dt, detector.busy) > 0) this.banked();
      if (this.left <= 0) { this.end(); return; }
    }
    const { combo } = this, key = `${combo.score}|${combo.open}|${combo.multiplier}|${Math.ceil(combo.hold * 30)}|${Math.ceil(this.left * 10)}|${this.tasks.left}`;
    if (key === this.shown) return;
    this.shown = key;
    hud.freestyle.value = { score: combo.score, combo: combo.open, multiplier: combo.multiplier, hold: combo.hold, timeLeft: Math.max(0, this.left), tasks: this.view, daily: this.daily };
  }

  private end(): void {
    this.over = true;
    this.combo.bank();
    this.banked();
    const { s } = this;
    const previousScore = progress.value[this.key]?.score;
    const best = this.score > (previousScore ?? 0);
    hud.freestyle.value = { score: this.score, combo: 0, multiplier: 1, hold: 0, timeLeft: 0 };
    const recording = s.capture(RUN);
    s.finish({
      kind: 'freestyle', map: s.req.map, drone: s.drone.name, score: this.score, previousScore, best,
      goals: this.tasks.tasks.map(({ c, value, done }) => ({ label: c.text, done, value: c.need > 1 ? `${Math.floor(value)} / ${c.need}` : undefined })),
      tricks: [...this.combo.flown].map(([id, x]) => ({ name: TRICKS[id].name, count: x.count, points: x.points })).sort((a, b) => b.points - a.points),
      save: async () => { await saveRecording(recording); },
      watch: () => s.review(recording),
    });
    if (best && !s.demo) void setProgress(this.key, 0, this.score);
    if (this.daily && !s.demo) void setProgress(`daily/${dayKey()}`, this.tasks.tasks.length - this.tasks.left, this.score);
  }

  reset(again: boolean): void {
    this.detector.reset();
    this.flight.reset();
    this.combo.drop();
    this.crashed = false;
    if (again) return;
    this.combo.reset();
    this.tasks = this.makeTasks();
    this.left = RUN;
    this.running = this.over = false;
    this.shown = '';
  }
  dispose(): void { hud.freestyle.value = null; }
}

export const freestyle = (): ExtensionFactory => (s) => new Freestyle(s);
