// Race rules: staging, countdown, gate order, laps, splits, medals. No rendering and no clock of its own, so it runs in tests and in the bot worker.
import { Vector3 } from 'three';
import type { BestTime, CourseDef, GameEvents, RaceState, ResolvedGate } from '../core/types';
import { crossing } from './gate-math';

export type Emit = <K extends keyof GameEvents>(type: K, ...payload: GameEvents[K] extends void ? [] : [GameEvents[K]]) => void;
export type Medal = 'bronze' | 'silver' | 'gold' | 'author';
export const START_COUNT = 3;

export function medalFor(time: number, m: CourseDef['medals']): Medal | undefined {
  return time <= m.author ? 'author' : time <= m.gold ? 'gold' : time <= m.silver ? 'silver' : time <= m.bronze ? 'bronze' : undefined;
}

/** Circuits end where they start: at gate 0. Everything else ends at the last gate. */
export function isCircuit(c: CourseDef): boolean {
  return (c.kind === 'race' || c.kind === 'whoop') && c.gates.length > 1 && c.gates[c.gates.length - 1].kind !== 'finish';
}
/** Number of gate passes from GO to the finish. */
export function passCount(c: CourseDef): number { return isCircuit(c) ? Math.max(1, c.laps) * c.gates.length + 1 : c.gates.length; }

export interface RaceOptions {
  /** Best run so far, for the delta and the `best` flag. */
  best?: Pick<BestTime, 'time' | 'splits' | 'laps'>;
  /** How far outside the opening a pass still counts, metres. The gate assist raises it. */
  tolerance?: number;
  /** Seconds from "3" to GO. */
  countdown?: number;
  /** False when it cannot be compared with other runs: no medal, no best. */
  records?: boolean;
}

export interface RaceInput { armed: boolean; /** Launch control holds the craft, so it is free to move and may jump the start. */ launch?: boolean }

const local0 = new Vector3();
const local1 = new Vector3();
const from = new Vector3();

export class Race {
  readonly state: RaceState;
  readonly circuit: boolean;
  /** Gate passes so far and in total, all laps. */
  passed = 0;
  readonly total: number;
  /** Time when the current lap began. */
  private lapStart = 0;
  private lapSplits: number[] = [];
  readonly lapResults: { time: number; splits: number[]; valid: boolean }[] = [];
  private bestLap = Infinity;
  private countLeft = 0;
  private countLength: number;
  private shown = -1;
  private flownPast = false;
  private away = 0;
  private lastDistance = Infinity;
  best?: RaceOptions['best'];

  constructor(readonly course: CourseDef, readonly gates: ResolvedGate[], private readonly emit: Emit, private readonly opts: RaceOptions = {}) {
    this.circuit = isCircuit(course);
    this.total = gates.length ? passCount(course) : 0;
    this.best = opts.best;
    this.countLength = opts.countdown ?? START_COUNT;
    this.state = { phase: 'staging', time: 0, lap: 1, laps: this.circuit ? Math.max(1, course.laps) : 1, gate: 0, gates: gates.length, splits: [], lapTimes: [], countdown: START_COUNT, best: opts.best?.time };
    if (opts.best?.laps.length) this.bestLap = Math.min(...opts.best.laps);
  }

  /** Back to the start block. `quick` shortens the countdown for the next attempt. */
  restart(quick = false): void {
    const s = this.state;
    s.phase = 'staging'; s.time = 0; s.lap = 1; s.gate = 0; s.splits = []; s.lapTimes = []; s.countdown = START_COUNT;
    s.delta = s.holeshot = s.medal = undefined;
    s.missed = s.wrong_way = false;
    s.best = this.best?.time;
    this.passed = 0;
    this.lapStart = 0;
    this.lapSplits = [];
    this.lapResults.length = 0;
    this.countLength = (this.opts.countdown ?? START_COUNT) * (quick ? 0.6 : 1);
    this.shown = -1;
    this.clearHints();
  }

  /** The craft is held on the start block. */
  get frozen(): boolean { return this.state.phase === 'staging' || this.state.phase === 'countdown'; }
  get next(): ResolvedGate | undefined { return this.state.phase === 'finished' ? undefined : this.gates[this.state.gate]; }
  get afterNext(): ResolvedGate | undefined {
    return this.state.phase === 'finished' || this.passed + 1 >= this.total ? undefined : this.gates[(this.state.gate + 1) % this.gates.length];
  }
  get lastGate(): ResolvedGate | undefined { return this.passed ? this.gates[(this.passed - 1) % this.gates.length] : undefined; }
  /** 0..1 over the whole race. */
  get progress(): number { return this.total ? this.passed / this.total : 0; }

  private clearHints(): void { this.flownPast = false; this.away = 0; this.lastDistance = Infinity; }
  /** Call after a teleport: the jump is not a flight path, and what was missed before it lies ahead again. */
  moved(): void { this.clearHints(); this.state.missed = this.state.wrong_way = false; }

  /** Against others everybody follows one clock. @param at seconds since GO, negative before it, null while nobody knows when it is. Undefined gives the clock back to this race. */
  follow(at: number | null | undefined): void {
    this.shared = at;
    if (at === null || at === undefined) return;
    const s = this.state;
    if (s.phase === 'countdown') this.countLeft = Math.max(1e-6, -at);
    // The simulated time falls behind on a slow computer or in a pause, the race does not wait
    else if (s.phase === 'running') { const d = at - s.time; s.time = Math.max(s.splits.at(-1) ?? 0, Math.abs(d) > 0.3 ? at : s.time + d * 0.08); }
  }
  private shared: number | null | undefined;

  /** Time until the craft may leave. Splitting a frame at GO keeps the clock exact. */
  get untilGo(): number { return this.state.phase === 'countdown' ? this.countLeft : Infinity; }

  /** Advances by one simulated frame that moved the craft from `a` to `b`. */
  update(dt: number, a: Vector3, b: Vector3, input: RaceInput): void {
    const s = this.state;
    if (s.phase === 'finished' || !this.gates.length) return;
    if (s.phase === 'staging') {
      if (this.shared === undefined) {
        if (!input.armed) return;
        this.countLeft = this.countLength;
      } else {
        if (this.shared === null || this.shared < -START_COUNT) return;
        this.countLeft = Math.max(1e-6, -this.shared);
        this.countLength = START_COUNT;
      }
      s.phase = 'countdown';
    }
    if (s.phase === 'countdown') {
      this.countLeft -= dt;
      const n = Math.max(0, Math.ceil((this.countLeft / this.countLength) * START_COUNT - 1e-6));
      if (n !== this.shown) { this.shown = n; s.countdown = n; this.emit('race:countdown', { n }); }
      if (this.countLeft > 1e-6) return;
      s.phase = 'running';
      s.time = Math.max(0, -this.countLeft);
      return;
    }
    const t0 = s.time;
    s.time += dt;
    from.copy(a);
    let done = 0;
    // Two gates can be closer together than one frame of flight.
    for (let guard = 0; guard < 4; guard++) {
      const gate = this.gates[s.gate];
      const hit = crossing(gate, from, b, this.opts.tolerance);
      if (!hit) break;
      const at = done + (1 - done) * hit.t;
      if (hit.wrong) {
        if (!s.wrong_way) { s.wrong_way = true; this.emit('race:wrong_way', { index: s.gate }); }
        this.away = 1.5; // keeps the hint up until the pilot has turned round
        break;
      }
      this.pass(t0 + dt * at);
      if ((s.phase as RaceState['phase']) === 'finished') return;
      from.lerp(b, Math.min(1, hit.t + 1e-6));
      done = at;
    }
    this.hints(a, b, dt);
  }

  private pass(time: number): void {
    const s = this.state;
    const index = s.gate;
    s.splits.push(time);
    this.passed++;
    s.missed = s.wrong_way = false;
    this.clearHints();
    if (this.passed === 1) s.holeshot = time;
    const ref = this.best?.splits?.[this.passed - 1];
    s.delta = ref === undefined ? undefined : time - ref;
    this.emit('race:gate', { index, time, delta: s.delta });
    this.lapSplits.push(time - this.lapStart);

    if (this.circuit) {
      if (index === 0) {
        if (this.passed === 1) this.beginLap(time); // the clock runs from GO, laps from the start gate
        else this.endLap(time);
      }
    } else if (this.passed === this.total) {
      this.lapStart = 0;
      this.endLap(time);
    }
    if (this.passed >= this.total) { this.finish(time); return; }
    s.gate = (index + 1) % this.gates.length;
  }
  private beginLap(time: number): void { this.lapStart = time; this.lapSplits = []; }
  private endLap(time: number): void {
    const lap = time - this.lapStart;
    const s = this.state;
    s.lapTimes.push(lap);
    this.lapResults.push({ time: lap, splits: this.lapSplits, valid: true });
    const best = lap < this.bestLap;
    const delta = this.bestLap < Infinity ? lap - this.bestLap : undefined;
    if (best) this.bestLap = lap;
    this.emit('race:lap', { lap: s.lapTimes.length, time: lap, best, delta });
    if (this.passed < this.total) s.lap++;
    this.beginLap(time);
  }
  private finish(time: number): void {
    const s = this.state;
    s.phase = 'finished';
    s.time = time;
    const counts = this.opts.records !== false;
    s.medal = counts ? medalFor(time, this.course.medals) : undefined;
    const best = counts && (!this.best || time < this.best.time);
    s.delta = this.best ? time - this.best.time : undefined;
    this.emit('race:finish', { time, laps: s.lapTimes.slice(), medal: s.medal, best });
    if (best) this.best = { time, laps: s.lapTimes.slice(), splits: s.splits.slice() };
  }

  /** Missed gate and wrong way are only hints, the gate still has to be flown. */
  private hints(a: Vector3, b: Vector3, dt: number): void {
    const s = this.state;
    const gate = this.gates[s.gate];
    local0.copy(a).applyMatrix4(gate.inverse);
    local1.copy(b).applyMatrix4(gate.inverse);
    const reach = Math.max(6, Math.max(gate.size[0], gate.size[1]) * 2.5);
    if (local0.z > 0 && local1.z <= 0 && Math.hypot(local1.x, local1.y) < reach) this.flownPast = true;
    if (local1.z > 1) this.flownPast = false;
    const gone = this.flownPast && local1.z < -Math.max(4, gate.size[0] * 1.5);
    if (!s.missed && (gone || this.crossedLater(a, b))) { s.missed = true; this.emit('race:miss', { index: s.gate }); }
    // Flying away from the gate for a while
    const d = local1.length();
    if (d > this.lastDistance + 0.5 * dt) this.away += dt; else this.away = Math.max(0, this.away - 2 * dt);
    this.lastDistance = d;
    if (this.away > 3.5 && d > 40 && !s.wrong_way) { s.wrong_way = true; this.emit('race:wrong_way', { index: s.gate }); }
    else if (s.wrong_way && this.away === 0) s.wrong_way = false;
  }
  private crossedLater(a: Vector3, b: Vector3): boolean {
    if (this.passed + 1 >= this.total) return false;
    const later = this.gates[(this.state.gate + 1) % this.gates.length];
    if (later === this.gates[this.state.gate] || later === this.lastGate) return false;
    const hit = crossing(later, a, b);
    return !!hit && !hit.wrong;
  }
}
