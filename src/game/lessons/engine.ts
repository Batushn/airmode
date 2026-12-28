// Runs one lesson: cards, goals, retries, tips, stars. The session loop owns the simulator and calls update() once per frame after stepping it.
import { signal } from '@preact/signals';
import type { InputFrame, L10n, Quat, Sticks, TuneParams, Vec3 } from '../../core/types';
import { bus } from '../../core/events';
import { L } from '../../core/i18n';
import { setProgress } from '../../core/store';
import { I, S } from '../../sim/gen';
import { simProbe, TrickDetector, type TrickEvent } from '../tricks';
import { clamp, Flight, StickMeter } from './flight';
import { diagnose, Diary } from './diagnose';
import { FAILS, GatesGoal, makeGoal, Metrics, VIOLATIONS, type FailId, type GoalEnv, type GoalState } from './goals';
import type { LabResult } from './lab';
import { attitudeQuat, headingQuat } from './model';
import { stepMarkers } from './marks';
import { criterionText, formatMetric } from './stars';
import { FAIL_TIPS, Rolling, Tipster, tipText, type TipContext } from './tips';
import type { Criterion, GateSpec, LessonDef, MarkerDef, MetricId, StartPose, StepDef, StickAnim } from './types';
import type { Gauge } from './goals';

/** What the lesson needs from the game. ISim fits `sim`. */
export interface LessonHost {
  sim: {
    readonly state: Float32Array; readonly input: Float32Array;
    reset(p: Vec3, q: Quat): void; teleport(p: Vec3, q: Quat, v: Vec3): void;
    blackbox?(seconds: number): Float32Array;
    raycast?(o: Vec3, d: Vec3, max: number): { t: number; normal: Vec3 } | null;
  };
  ground?(x: number, z: number): number;
  /** Flight mode for the coming step (INPUT.mode). */
  setMode(mode: number): void;
  setSlowmo?(k: number): void;
  /** Throttle stick that holds the height, when the game knows it. */
  readonly hover?: number;
  /** Motors off, so that the pilot arms by hand. */
  disarm?(): void;
  /** Values on top of the tune of the drone, null restores it. */
  setTune?(t: TuneParams | null): void;
  /** Gates of the courses of the map, for goals of type `course`. */
  courses?: Record<string, GateSpec[]>;
  /** Named spots and spawns of the map. */
  spots?: Vec3[];
  spawns?: { at: Vec3; heading: number }[];
  /** The drone was put somewhere else: cut recordings and camera smoothing. */
  onPlace?(): void;
}

export type LessonPhase = 'card' | 'ready' | 'fly' | 'praise' | 'fail' | 'done';
export interface CriterionResult { star: 2 | 3; text: L10n; value: string; ok: boolean }
/** No star when every step was skipped, one when some were. */
export interface LessonResult { id: string; stars: 0 | 1 | 2 | 3; skipped: number; score: number; time: number; resets: number; criteria: CriterionResult[]; tips: L10n[]; metrics: Partial<Record<MetricId, number>> }
export interface LabEntry { step: string; tag: L10n; tune: TuneParams; result: LabResult }

/** Snapshot for the overlay, replaced about ten times per second. */
export interface LessonHud {
  id: string; title: L10n;
  phase: LessonPhase;
  step: number; steps: number;
  stepTitle: L10n; text: L10n; focus?: L10n;
  sticks?: StickAnim;
  /** The card waits for next(). */
  confirm: boolean;
  progress: number;
  gauges: Gauge[];
  count: number; index: number;
  /** One line below the card, most important first: failure, note, violation. */
  message: L10n | null;
  level: 'info' | 'warn' | 'fail' | 'good';
  tip: L10n | null;
  /** Advice about the last try, stays while the next one begins. */
  last: L10n | null;
  attempt: number; assist: 0 | 1 | 2;
  time: number; timeLeft?: number;
  lab: LabEntry[];
  result?: LessonResult;
}
export const lessonHud = signal<LessonHud | null>(null);

export interface LessonOptions {
  /** Demo flights and tests: no bus events, no progress, no HUD. */
  silent?: boolean;
  /** Cards close by themselves. */
  autoNext?: boolean;
}
const READY_THR = 0.08, FAIL_TIME = 1.7, PRAISE = 1.1;
const PRAISES: L10n[] = [L('Good', 'Güzel'), L('That is it', 'İşte bu'), L('Clean', 'Temiz'), L('Nice control', 'Güzel kontrol'), L('Well flown', 'İyi uçtun')];

export class LessonRunner {
  readonly flight = new Flight();
  readonly metrics = new Metrics();
  readonly tricks: TrickDetector;
  readonly lab: LabEntry[] = [];
  phase: LessonPhase = 'card';
  index = 0;
  goal!: GoalState;
  attempt = 1;
  assist: 0 | 1 | 2 = 0;
  /** Seconds flown in successful tries. */
  time = 0;
  resets = 0;
  result: LessonResult | null = null;
  /** Counts up whenever a sub target is reached, for sounds and markers. */
  ticks = 0;
  /** Counts up with every new step or try: markers and ghost start over. */
  epoch = 0;
  fail: FailId | null = null;
  private readonly env: GoalEnv;
  private readonly rolling = new Rolling();
  /** Whole lesson, unlike the rolling one it survives a restart. */
  private readonly meter = new StickMeter();
  private readonly tips = new Tipster();
  private readonly tipCtx: TipContext;
  private readonly diary = new Diary();
  /** What went wrong in the last try, in the words of an instructor. */
  why: L10n | null = null;
  private airHere = 0;
  private saved = '';
  private stepT = 0; private phaseT = 0; private violated = 0; private hudT = 0;
  private failsHere = 0;
  private airT = 0;
  private placed = false;
  private offMotor = 0;
  constructor(readonly def: LessonDef, private readonly host: LessonHost, private readonly opts: LessonOptions = {}) {
    this.tricks = new TrickDetector(host.sim.raycast ? simProbe(host.sim as { raycast(o: Vec3, d: Vec3, m: number): { t: number; normal: Vec3 } | null }) : null);
    this.env = {
      f: this.flight, metrics: this.metrics, ground: host.ground ?? (() => 0), slack: 1, courses: host.courses ?? {}, spots: host.spots ?? [],
      place: (at, heading, nose, bank, vel) => { host.sim.teleport(at, attitudeQuat(heading, nose, bank), vel); host.onPlace?.(); this.tricks.reset(); },
      tick: () => { this.ticks++; if (!this.opts.silent) bus.emit('lesson:step', { index: this.index, done: false }); },
      ...(host.sim.blackbox ? { blackbox: (s: number) => host.sim.blackbox!(s) } : {}),
    };
    this.tricks.onTrick = (t: TrickEvent) => { if (this.phase === 'fly') this.goal.onTrick?.(t, this.env); };
    this.tipCtx = { f: this.flight, r: this.rolling, goal: null as unknown as GoalState, type: 'hold', mode: 0, violated: 0, gateU: 0, gateV: 0, passes: 0, near: null };
  }
  get step(): StepDef { return this.def.steps[this.index]; }
  get markers(): MarkerDef[] { return this.step ? stepMarkers(this.step, this.host.spots) : []; }
  get mode(): number { return this.step?.mode ?? this.def.mode ?? 0; }

  start(): void {
    this.index = 0; this.time = 0; this.resets = 0; this.assist = 0; this.skipped = 0; this.slowed = false; this.result = null; this.lab.length = 0; this.airT = 0;
    this.meter.reset(); this.metrics.reset(); this.tips.reset(true); this.rolling.reset(); this.flight.reset();
    this.place(this.step.start ?? this.def.start);
    this.enter();
  }
  /** Confirms the card. */
  next(): void { if (this.phase === 'card') this.setPhase((this.placed && this.airStart) || this.rest ? 'ready' : 'fly'); else if (this.phase === 'fly' && this.step.goal.type === 'ack') this.complete(); }
  /** The pilot wants to try again (reset button). */
  retry(): void {
    if (this.phase === 'done') return;
    if (this.phase === 'fly') { this.resets++; this.failsHere++; this.attempt++; if (this.rejoin()) return; }
    this.restart();
  }
  /** Leaves the step behind. Nobody gets stuck, but the second and third star are for lessons that were flown completely. */
  skip(): void { if (this.phase === 'done') return; if (this.step.goal.type !== 'ack') this.skipped++; this.advance(); }
  private skipped = 0;
  /** The pilot slowed the time down on the way. Good for learning, but the third star is for full speed. */
  slowed = false;

  private get airStart(): boolean { return (this.step.start ?? this.def.start).air ?? false; }

  private enter(): void {
    const s = this.step;
    this.failsHere = 0; this.attempt = 1; this.why = null;
    this.host.setMode(this.mode);
    this.host.setSlowmo?.(s.slowmo ?? this.def.slowmo ?? 1);
    if (this.host.setTune) this.host.setTune(s.tune ?? null);
    this.saved = this.metrics.snapshot();
    if (this.host.hover) this.diary.hover = this.host.hover;
    this.fresh();
    // Beginners cannot read and fly at the same time. Later lessons flow on without a pause, except on maps nobody knows yet.
    const f = this.flight;
    this.rest = !this.opts.autoNext && (this.def.level <= 2 || !!this.def.map) && this.index > 0 && !this.placed && !s.tune && f.armed && !f.contact && f.agl > 0.5;
    if (this.rest) { this.host.sim.teleport([f.x, f.y, f.z], headingQuat(f.heading), [0, 0, 0]); this.host.onPlace?.(); }
    // A new try begins where the step began, unless the drone came in at speed: then it needs its run-up again
    const upright = !this.placed && this.index > 0 && !f.crashed && f.tilt < 60, hanging = !f.contact && f.agl > 0.5;
    // A landing that begins on its own pad is tried again from above it
    const g = s.goal, onPad = g.type === 'land' && !hanging && Math.hypot(f.x - g.at[0], f.z - g.at[2]) < g.r;
    this.entry = s.retry ?? (upright && (!hanging || this.rest || f.hspeed < 3 || this.def.map) ? { at: [f.x, f.y + (onPad ? 2.5 : 0), f.z], heading: f.heading, air: hanging || onPad } : null);
    // The first card and cards that move the drone wait for the pilot, also when the step before was skipped without flying; the others fly on
    this.setPhase(this.opts.autoNext ? (this.airStart && this.placed ? 'ready' : 'fly') : this.placed || this.rest || s.start || s.tune ? 'card' : 'fly');
    if (!this.opts.silent) bus.emit('lesson:step', { index: this.index, done: false });
  }
  private fresh(): void {
    this.env.slack = [1, 1.3, 1.6][this.assist];
    this.goal = makeGoal(this.step.goal, this.env);
    this.stepT = 0; this.violated = 0; this.fail = null; this.offMotor = 0; this.airHere = 0; this.diary.reset();
    this.tricks.reset(); this.tips.reset();
    this.tipCtx.goal = this.goal; this.tipCtx.type = this.step.goal.type; this.tipCtx.mode = this.mode; this.tipCtx.near = null; this.tipCtx.passes = 0;
    this.epoch++;
    // The lesson about arming: after a reset the drone would arm by itself
    const g = this.step.goal;
    if (g.type === 'arm' && g.armed && !this.opts.autoNext) this.host.disarm?.();
  }
  private setPhase(p: LessonPhase): void { this.phase = p; this.phaseT = 0; this.hudT = 0; }
  private place(q: StartPose): void {
    this.rest = false;
    const sp = q.spawn !== undefined ? this.host.spawns?.[q.spawn] ?? this.host.spawns?.[0] : undefined;
    const p: StartPose = sp ? { ...q, at: [sp.at[0], sp.at[1] + (q.air ? 3 : 0), sp.at[2]], heading: sp.heading } : q;
    const g = this.host.ground ? this.host.ground(p.at[0], p.at[2]) : 0;
    const at: Vec3 = p.air ? [p.at[0], Math.max(p.at[1], g + 1), p.at[2]] : [p.at[0], Math.max(p.at[1], g) + 0.06, p.at[2]];
    this.host.sim.reset(at, headingQuat(p.heading));
    this.host.onPlace?.();
    this.tricks.reset(); this.rolling.reset();
    this.placed = true;
  }
  /** The same step from its beginning without counting a try, e.g. after a demonstration. */
  again(): void { if (this.phase === 'fly' || this.phase === 'fail') this.restart(); }
  /** On a whole track a crash or a reset costs time, not the gates already flown. */
  private rejoin(): boolean {
    const at = (!this.fail || this.fail === 'crash') && this.goal instanceof GatesGoal ? this.goal.checkpoint() : null;
    if (!at) return false;
    this.place(at);
    this.retryPose = at; this.fail = null; this.airHere = 0; this.diary.reset();
    this.setPhase('ready');
    return true;
  }
  private restart(): void {
    this.metrics.restore(this.saved);
    if (this.failsHere >= 3 && this.assist < 1) { this.assist = 1; } else if (this.failsHere >= 6) this.assist = 2;
    if (this.assist) this.metrics.set('assist', this.assist);
    this.saved = this.metrics.snapshot();
    let s: StartPose | null | undefined = this.step.start ?? this.entry;
    for (let i = this.index; i >= 0 && !s; i--) s = this.def.steps[i].start;
    s ??= this.def.start;
    this.retryPose = s;
    this.place(s);
    this.fresh();
    this.setPhase(s.air ? 'ready' : 'fly');
  }
  private retryPose: StartPose | null = null;
  private entry: StartPose | null = null;
  /** The drone hangs in the air where the last step ended, so that the next task can be read in peace. */
  private rest = false;

  /** Call after the simulator has stepped. Returns the phase. `source` comes with the sticks of the game, the autopilot of the tests flies without. */
  update(k: Sticks & { source?: InputFrame['source'] }, dt: number): LessonPhase {
    const f = this.flight, inp = this.host.sim.input;
    f.update(this.host.sim.state, k, dt);
    this.env.keys = k.source === 'keyboard' || k.source === 'mouse';
    this.phaseT += dt;
    const hold = this.phase === 'card' || this.phase === 'ready';
    const air = this.rest || ((this.retryPose ?? this.step?.start ?? this.def.start).air ?? false);
    // The stick tour holds the drone down: somebody will push the throttle while it is armed
    inp[I.frozen] = (hold && air) || this.step?.goal.type === 'sticks' ? 1 : 0;
    switch (this.phase) {
      case 'card': if (this.opts.autoNext) this.next(); break;
      case 'ready':
        // In the air the drone waits until the pilot takes the throttle. With less than it needs it would drop out of the hands of a careful beginner.
        if (f.armed && k.throttle > Math.max(READY_THR, (this.host.hover ?? 0) * 0.8) && this.phaseT > 0.25) { inp[I.frozen] = 0; this.launch(); this.setPhase('fly'); }
        break;
      case 'fly': this.fly(k, dt); break;
      case 'praise': if (this.phaseT > PRAISE) this.advance(); break;
      case 'fail': if (this.phaseT > FAIL_TIME) { this.attempt++; if (!this.rejoin()) this.restart(); } break;
      case 'done': break;
    }
    this.hudT -= dt;
    if (this.hudT <= 0) { this.hudT = 0.1; if (!this.opts.silent) lessonHud.value = this.hud(); }
    return this.phase;
  }
  private launch(): void {
    if (this.rest) { this.rest = false; return; }
    const p = this.retryPose ?? this.step.start ?? this.def.start;
    this.retryPose = null;
    if (p.speed) { const a = (p.heading * Math.PI) / 180; this.host.sim.teleport(p.at, headingQuat(p.heading), [Math.sin(a) * p.speed, 0, -Math.cos(a) * p.speed]); }
  }

  private fly(k: Sticks, dt: number): void {
    const f = this.flight, s = this.step, g = this.goal, type = s.goal.type;
    this.placed = false;
    this.stepT += dt;
    const flying = f.armed && f.agl > 0.2;
    if (flying) { this.rolling.update(f, dt); this.meter.update(k, dt); this.airT += dt; this.airHere += dt; this.diary.add(f, this.goal.violation, dt); }
    this.tricks.update(f);
    if (this.tricks.near && this.tricks.near.t > f.t - 0.05) this.tipCtx.near = this.tricks.near; else if (this.tipCtx.near && f.t - this.tipCtx.near.t > 2) this.tipCtx.near = null;
    g.update(this.env, dt);
    if (g.done) { this.complete(); return; }
    let fail = g.fail;
    if (f.crashed || this.host.sim.state[S.in_water] > 0.5) fail = 'crash';
    else if (s.time_limit && this.stepT > s.time_limit * this.env.slack) fail = 'time';
    else if (s.ceiling && f.agl > s.ceiling * this.env.slack) fail = 'ceiling';
    else if (s.floor && this.stepT > 0.5 && f.agl < s.floor / this.env.slack) fail = 'floor';
    // Other maps bring limits of their own
    else if (!this.def.map && (Math.hypot(f.x, f.z) > 420 || f.y > 420)) fail = 'bounds';
    // Lying disarmed on the grass away from the goal is a dead end
    this.offMotor = !f.armed && f.contact && this.stepT > 2 && type !== 'arm' && type !== 'land' && type !== 'sticks' && type !== 'ack' && this.airT > 0.5 && f.tilt > 50 ? this.offMotor + dt : 0;
    if (this.offMotor > 1.2) fail ??= 'disarmed';
    if (fail) { this.failed(fail); return; }
    this.violated = g.violation ? this.violated + dt : 0;
    const c = this.tipCtx;
    c.violated = this.violated;
    if (g instanceof GatesGoal && g.offsets.length !== c.passes) {
      c.passes = g.offsets.length;
      const last = g.offsets.slice(-3);
      c.gateU = last.reduce((a, o) => a + o.u, 0) / last.length; c.gateV = last.reduce((a, o) => a + o.v, 0) / last.length;
    }
    if (flying) this.tips.update(c, dt);
  }
  private failed(id: FailId): void {
    this.fail = id; this.resets++; this.failsHere++;
    this.why = diagnose(id, this.step.goal.type, this.mode, this.diary, this.goal) ?? FAIL_TIPS[id] ?? null;
    this.setPhase('fail');
  }
  private complete(): void {
    this.time += this.stepT;
    const lab = this.goal.lab;
    if (lab) this.lab.push({ step: this.step.id, tag: this.step.tag ?? this.step.title, tune: this.step.tune ?? {}, result: lab });
    if (!this.opts.silent) bus.emit('lesson:step', { index: this.index, done: true });
    this.setPhase('praise');
    if (this.opts.autoNext && this.step.goal.type === 'ack') this.advance();
  }
  private advance(): void {
    if (this.index + 1 >= this.def.steps.length) { this.finish(); return; }
    const toured = this.step.goal.type === 'sticks';
    this.index++;
    const s = this.step;
    this.retryPose = null;
    if (s.start) this.place(s.start);
    // The motors ran with full sticks while the drone was held down: let go like this, it would jump and roll over
    else if (toured) { this.place(this.def.start); this.placed = false; }
    this.enter();
  }
  private finish(): void {
    const m = this.metrics;
    m.set('time', this.time); m.set('resets', this.resets); m.set('assist', this.assist); m.set('smooth', this.meter.score);
    const { stars: earned, criteria } = judge(this.def, m), tasks = this.def.steps.filter((s) => s.goal.type !== 'ack').length, { skipped } = this;
    if (this.slowed) criteria.push({ star: 3, text: L('Flown at full speed', 'Tam hızda uçulan ders'), value: '', ok: false });
    const stars = skipped >= tasks ? 0 : skipped ? 1 : this.slowed ? Math.min(earned, 2) as 0 | 1 | 2 : earned;
    const worst = Object.entries(this.tips.counts).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([id]) => tipText(id)).filter((x): x is L10n => !!x);
    const metrics: LessonResult['metrics'] = {};
    for (const c of [...this.def.two, ...this.def.three]) metrics[c.m] = m.get(c.m);
    this.result = { id: this.def.id, stars, skipped, score: stars ? scoreOf(this.def, m, stars) : 0, time: this.time, resets: this.resets, criteria, tips: worst, metrics };
    this.host.setTune?.(null);
    this.host.setSlowmo?.(1);
    this.setPhase('done');
    if (this.opts.silent) return;
    lessonHud.value = this.hud();
    bus.emit('lesson:done', { stars });
    if (stars) void setProgress(this.def.id, stars, this.result.score);
  }
  /** Call when the session ends. */
  dispose(): void { this.host.setTune?.(null); this.host.setSlowmo?.(1); this.host.sim.input[I.frozen] = 0; if (!this.opts.silent) lessonHud.value = null; }

  hud(): LessonHud {
    const s = this.step, g = this.goal, f = this.flight;
    let message: L10n | null = null, level: LessonHud['level'] = 'info';
    // Nobody can read while things go wrong: the reason stays on the card until the next try is under way
    const keep = !!this.why && (this.phase === 'ready' || (this.phase === 'fly' && this.airHere < 2.5));
    if (this.phase === 'fail' && this.fail) { message = FAILS[this.fail]; level = 'fail'; }
    else if (this.phase === 'praise') { message = PRAISES[(this.index + this.resets) % PRAISES.length]; level = 'good'; }
    // Arming is explained by the prompt of the game, in the words of the controller that is used
    else if (this.phase === 'ready') message = f.armed ? L('Give some throttle to take over', 'Devralmak için biraz gaz ver') : null;
    else if (g.note) message = g.note;
    else if (!f.armed && !['arm', 'sticks', 'ack', 'land'].includes(s.goal.type)) message = null;
    // Standing on the ground or just off it is no mistake yet
    else if (!keep && this.airHere > 1.5 && g.violation && this.violated > 0.35) { message = VIOLATIONS[g.violation]; level = 'warn'; }
    return {
      id: this.def.id, title: this.def.title, phase: this.phase, step: this.index, steps: this.def.steps.length, stepTitle: s.title, text: s.text, focus: s.focus, sticks: s.sticks,
      confirm: this.phase === 'card' || s.goal.type === 'ack', progress: g.progress, gauges: g.gauges.map((x) => ({ ...x })), count: g.count, index: g.index, message, level,
      tip: this.phase === 'fail' ? this.why : keep ? null : this.tips.current, last: keep ? this.why : null, attempt: this.attempt, assist: this.assist, time: this.time + this.stepT,
      ...(s.time_limit ? { timeLeft: Math.max(0, s.time_limit * this.env.slack - this.stepT) } : {}), lab: this.lab.slice(), ...(this.result ? { result: this.result } : {}),
    };
  }
}

const meets = (c: Criterion, v: number | undefined): boolean => v !== undefined && (c.max === undefined || v <= c.max) && (c.min === undefined || v >= c.min);
export function judge(def: LessonDef, m: Metrics): { stars: 1 | 2 | 3; criteria: CriterionResult[] } {
  const row = (star: 2 | 3) => (c: Criterion): CriterionResult => { const v = m.get(c.m); return { star, text: criterionText(c), value: v === undefined ? '-' : formatMetric(c.m, v), ok: meets(c, v) }; };
  const criteria = [...def.two.map(row(2)), ...def.three.map(row(3))];
  const two = criteria.every((c) => c.star !== 2 || c.ok), three = two && criteria.every((c) => c.ok);
  return { stars: three ? 3 : two ? 2 : 1, criteria };
}
/** 400 for finishing, up to 1000 when every three star value is met; keeps growing smoothly between the stars. */
export function scoreOf(def: LessonDef, m: Metrics, stars: number): number {
  let q = 0;
  for (const c of def.three) {
    const v = m.get(c.m);
    if (v === undefined) continue;
    if (c.max !== undefined) q += c.max <= 0 ? 1 / (1 + Math.max(0, v)) : clamp(1 - (v - c.max) / (c.max * 1.5), 0, 1);
    else if (c.min !== undefined) q += clamp(v / Math.max(1e-6, c.min), 0, 1);
  }
  const x = 400 + (def.three.length ? (q / def.three.length) * 400 : 400) + (stars - 1) * 100;
  return Math.round(clamp(x, 400, 1000));
}
