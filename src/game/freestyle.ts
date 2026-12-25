// Freestyle run: two minutes, combos of tricks, points for difficulty, cleanness and courage. A crash loses the combo that is not banked yet.
import { bus } from '../core/events';
import { progress, setProgress } from '../core/store';
import type { InputFrame, L10n } from '../core/types';
import { hud, pushTrick } from '../ui/hud-state';
import { Flight } from './lessons/flight';
import { saveRecording } from './recording';
import type { ExtensionFactory, Session, SessionExtension } from './session';
import { simProbe, TrickDetector, trickPoints, TRICKS, type TrickEvent, type TrickId } from './tricks';

const RUN = 120;
/** Time to continue a combo after the last trick. */
const HOLD = 3;
const MAX_MULTIPLIER = 8;

function trickName(e: TrickEvent): L10n {
  const i = TRICKS[e.id];
  if (e.count > 1) return { en: `${e.count}× ${i.name.en}`, tr: `${e.count}× ${i.name.tr}` };
  if (!i.unit || e.value < 1) return i.name;
  const v = Math.round(e.value);
  return { en: `${i.name.en} ${v} ${i.unit.en}`, tr: `${i.name.tr} ${v} ${i.unit.tr}` };
}

class Freestyle implements SessionExtension {
  readonly ownsReset = false;
  score = 0;
  private combo = 0;
  private different = new Set<TrickId>();
  private hold = 0;
  private left = RUN;
  private running = false;
  private over = false;
  private shown = '';
  private readonly flown = new Map<TrickId, { count: number; points: number }>();
  private readonly flight = new Flight();
  private readonly detector: TrickDetector;

  constructor(private readonly s: Session) {
    this.detector = new TrickDetector(simProbe(s.deps.sim));
    this.detector.onTrick = (e) => this.trick(e);
  }
  private get key(): string { return `freestyle/${this.s.req.map.id}`; }
  private get multiplier(): number { return Math.min(MAX_MULTIPLIER, Math.max(1, this.different.size)); }

  private trick(e: TrickEvent): void {
    if (!this.running || this.over) return;
    const f = this.flown.get(e.id) ?? { count: 0, points: 0 };
    // The fifth roll in a row impresses nobody.
    const points = Math.max(10, Math.round((trickPoints(e) * Math.pow(0.75, f.count)) / 5) * 5);
    this.flown.set(e.id, { count: f.count + 1, points: f.points + points });
    this.combo += points;
    this.different.add(e.id);
    this.hold = HOLD;
    const name = trickName(e);
    pushTrick({ name, points, combo: this.multiplier });
    bus.emit('trick', { id: e.id, name, points, combo: this.multiplier });
  }
  private bank(): void {
    this.score += this.combo * this.multiplier;
    this.combo = 0;
    this.different.clear();
    this.hold = 0;
  }
  private drop(): void { this.combo = 0; this.different.clear(); this.hold = 0; }

  update(dt: number, input: InputFrame): void {
    const { flight: f, detector } = this;
    f.update(this.s.deps.sim.state, input, dt);
    if (this.over) return;
    if (!this.running && f.armed && f.agl > 0.6) this.running = true;
    if (this.running) {
      detector.update(f);
      this.left -= dt;
      if (this.s.crashed || f.crashed) this.drop();
      else if (this.combo > 0 && !detector.busy) { this.hold -= dt; if (this.hold <= 0) this.bank(); }
      if (this.left <= 0) { this.end(); return; }
    }
    const key = `${this.score}|${this.combo}|${this.multiplier}|${Math.ceil(this.hold * 10)}|${Math.ceil(this.left * 10)}`;
    if (key === this.shown) return;
    this.shown = key;
    hud.freestyle.value = { score: this.score, combo: this.combo, multiplier: this.multiplier, hold: Math.max(0, this.hold / HOLD), timeLeft: Math.max(0, this.left) };
  }

  private end(): void {
    this.over = true;
    this.bank();
    const { s } = this;
    const previousScore = progress.value[this.key]?.score;
    const best = this.score > (previousScore ?? 0);
    hud.freestyle.value = { score: this.score, combo: 0, multiplier: 1, hold: 0, timeLeft: 0 };
    const recording = s.capture(RUN);
    s.finish({
      kind: 'freestyle', map: s.req.map, drone: s.drone.name, score: this.score, previousScore, best,
      tricks: [...this.flown].map(([id, x]) => ({ name: TRICKS[id].name, count: x.count, points: x.points })).sort((a, b) => b.points - a.points),
      save: async () => { await saveRecording(recording); },
      watch: () => { s.startReplay(recording); hud.result.value = null; },
    });
    if (best && !s.demo) void setProgress(this.key, 0, this.score);
  }

  reset(again: boolean): void {
    this.detector.reset();
    this.flight.reset();
    this.drop();
    if (again) return;
    this.score = 0;
    this.left = RUN;
    this.running = this.over = false;
    this.flown.clear();
    this.shown = '';
  }
  dispose(): void { hud.freestyle.value = null; }
}

export const freestyle = (): ExtensionFactory => (s) => new Freestyle(s);
