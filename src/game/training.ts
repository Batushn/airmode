// A lesson as part of a session: feeds the lesson runner, shows its marks and its ghost, and turns its state into the panel of the interface.
import { Quaternion, Vector3 } from 'three';
import { decimalComma, L, lang, percentText, X } from '../core/i18n';
import { go, progress, settings } from '../core/store';
import type { GameplaySettings, InputFrame, L10n, ResolvedGate, Sticks, Vec3 } from '../core/types';
import { I } from '../sim/gen';
import { demoSticks, hud, note, type LessonGoalView } from '../ui/hud-state';
import { inUnits, mph, speed } from '../ui/lib/format';
import { keyName } from '../ui/lib/commands';
import { gateAt } from './gate-math';
import { courseGates, courseLine, courseRoute } from './lesson-course';
import { LessonMarkers } from './lesson-markers';
import { LessonCues } from './lessons/cues';
import { crossGate, GatesGoal, type Gauge } from './lessons/goals';
import { flyLesson, GHOST_STRIDE, sampleGhost, type StepGhost } from './lessons/ghost';
import { lessonById, lessonHud, LESSONS, LessonRunner, nextLesson, type LessonHost, type LessonHud } from './lessons/index';
import type { GateSpec, LessonDef } from './lessons/types';
import type { LinePath } from './line';
import type { ExtensionFactory, Guest, Session, SessionExtension } from './session';

const p = new Vector3();
const q = new Quaternion();
const e = new Vector3();

const resolved = (g: GateSpec): ResolvedGate => gateAt(g.at, -g.heading, [g.size[0], g.size[1]], { pitch: g.pitch ?? 0, both: g.both, kind: g.shape === 'flag' ? 'flag' : 'gate' });

function gaugeText(g: Gauge): string {
  // Like on the OSD
  if (g.id === 'speed') return speed(g.value * 3.6);
  const n = Math.abs(g.value) >= 10 || g.unit === '°' || g.unit === '%' ? String(Math.round(g.value)) : g.value.toFixed(1), l = lang.peek(), tr = l === 'tr';
  if (g.unit === '%') return percentText(n, l);
  return (decimalComma(l) ? n.replace('.', ',') : n) + (g.unit === '°' ? '°' : ` ${tr && g.unit === 's' ? 'sn' : g.unit}`);
}

/** A demonstration under way: first from outside, short ones a second time through the goggles. */
interface Show { ghost: StepGhost; t: number; round: 0 | 1; rounds: 1 | 2; speed: number; guest: Guest; /** Gates passed so far */ passed: number; last: Vector3 }
const row = new Float32Array(GHOST_STRIDE), later = new Float32Array(GHOST_STRIDE);
/** Moves that are over in a second are shown at half speed. */
const QUICK = ['trick', 'recover', 'freefall', 'snaps', 'propwash', 'punch'];
/** The key of a move of the stick tour: towards `to`, or back to zero for the throttle. */
const MOVE_KEY: Record<keyof Sticks, [plus: string, minus: string]> = { throttle: ['throttle_up', 'throttle_down'], yaw: ['yaw_right', 'yaw_left'], pitch: ['pitch_forward', 'pitch_back'], roll: ['roll_right', 'roll_left'] };

export class Training implements SessionExtension {
  readonly ownsReset = true;
  readonly gameplay: Partial<GameplaySettings>;
  readonly runner: LessonRunner;
  private readonly markers = new LessonMarkers();
  private readonly cues = new LessonCues();
  private readonly courses: Record<string, GateSpec[]>;
  private gates: ResolvedGate[] = [];
  /** The way through an unknown track as a trail of arrows. Laps after the first are flown without. */
  private line: LinePath | null = null;
  private readonly lines = new Map<number, LinePath>();
  private epoch = -1;
  private ghosts: StepGhost[] | null = null;
  private show: Show | null = null;
  private eased = 0;
  private message = '';
  private low = false;
  private cardT = 0;
  private readonly off: () => void;

  constructor(private readonly s: Session, readonly def: LessonDef) {
    const { sim, engine } = s.deps;
    this.gameplay = { ...def.gameplay };
    this.courses = courseGates(s.req.map, s.world.gates);
    const host: LessonHost = {
      sim: {
        get state() { return sim.state; }, get input() { return sim.input; },
        reset: (at, quat) => s.place(p.set(...at), q.set(...quat)),
        teleport: (at, quat, vel) => { sim.teleport(at, quat, vel); s.moved(); },
        blackbox: (sec) => sim.blackbox(sec),
        raycast: (o, d, m) => sim.raycast(o, d, m),
      },
      ground: this.ground, get hover() { return s.deps.input.hoverThrottle; },
      setMode: (m) => s.setMode(m), setSlowmo: (k) => s.setSlowmo(k), disarm: () => s.deps.input.disarm(), setTune: (t) => s.setTune(t),
      courses: this.courses, spots: this.spots, spawns: this.spawns,
    };
    this.runner = new LessonRunner(def, host);
    engine.scene.add(this.markers.root, this.cues.root);
    if (def.camera === 'los') s.setCamera('los', true);
    s.deps.input.confirm = this.confirm;
    this.off = lessonHud.subscribe((h) => { hud.lesson.value = h && h.phase !== 'done' ? this.view(h) : null; });
  }
  private readonly ground = (x: number, z: number): number => this.s.world.groundHeight(x, z);
  private get spots(): Vec3[] { return (this.s.req.map.spots ?? []).map((x) => x.pos); }
  private get spawns(): { at: Vec3; heading: number }[] {
    return this.s.world.spawns.map((x) => { e.set(0, 0, -1).applyQuaternion(x.quat); return { at: x.pos.toArray() as Vec3, heading: (Math.atan2(e.x, -e.z) * 180) / Math.PI }; });
  }

  private view(h: LessonHud) {
    const { runner } = this;
    const goals: LessonGoalView[] = h.gauges.map((g) => ({ label: g.label, done: g.ok, value: gaugeText(g) }));
    if (h.count > 1) goals.unshift({ label: h.phase === 'fly' && runner.step.goal.type === 'sticks' ? L('Moves', 'Hareketler') : L('Done', 'Tamamlanan'), done: h.index >= h.count, value: `${h.index} / ${h.count}`, progress: h.index / h.count });
    const reading = h.phase === 'card', { show } = this;
    if (show) return {
      id: h.id, title: h.title, step: h.step, steps: h.steps, stepTitle: h.stepTitle, goals: [], progress: h.progress, anim: h.sticks, showing: { slow: show.speed < 1, onboard: show.guest.camera === 'fpv' }, stop: this.stop,
      text: show.guest.camera === 'fpv' ? L('Once more through the goggles. Watch the sticks and the horizon together.', 'Bir kez daha, gözlükten. Stick’leri ve ufku birlikte izle.') : L('This is how the step is flown. Watch which stick moves, and when.', 'Adım böyle uçulur. Hangi stick’in ne zaman oynadığını izle.'),
    };
    const said = h.message && h.message === runner.goal.note ? this.withKey(h.message) : h.message;
    const tip = h.level === 'fail' && said ? (h.tip ? X('{a}. {b}', { a: said, b: h.tip }, `${said.en}. ${h.tip.en}`, `${said.tr}. ${h.tip.tr}`) : said) : said && h.phase !== 'praise' ? said : h.tip;
    return {
      id: h.id, title: h.title, step: h.step, steps: h.steps, stepTitle: h.stepTitle, text: inUnits(h.text), focus: h.focus, goals: reading ? [] : goals, progress: h.progress, anim: h.sticks,
      waiting: h.confirm, angle: runner.mode === 1, tip: tip && inUnits(tip), last: h.last && inUnits(h.last), attempt: h.attempt, eased: h.assist > 0, timeLeft: h.timeLeft, ...(QUICK.includes(runner.step?.goal.type) ? { slow: this.s.pace < 1, slowmo: this.slowmo } : {}),
      next: h.confirm ? this.next : undefined, skip: h.phase === 'fly' || h.phase === 'fail' || h.phase === 'ready' ? this.skip : undefined, demo: this.hasDemo ? this.demo : undefined,
    };
  }
  /** On the keys a move of the stick tour names its key: a pilot without a radio knows the throttle as W, not as the left stick. */
  private withKey(text: L10n): L10n {
    const g = this.runner.step?.goal, source = this.s.deps.input.activeDevice.peek().source, m = g?.type === 'sticks' ? g.moves[this.runner.goal.index] : undefined;
    if (!m || (source !== 'keyboard' && source !== 'mouse')) return text;
    const command = MOVE_KEY[m.axis][m.to > 0 ? 0 : 1], code = Object.entries(settings.peek().controls.keyboard).find(([, c]) => c === command)?.[0];
    if (!code) return text;
    const key = keyName(code);
    return { en: `${text.en}. Hold ${key.en}`, tr: `${text.tr}. ${key.tr} tuşunu basılı tut` };
  }
  private readonly slowmo = (): void => { this.s.deps.input.trigger('slowmo'); };
  private readonly next = (): void => this.runner.next();
  private readonly skip = (): void => this.runner.skip();
  /** The button that says yes everywhere else must not stop the motors while a card is read. */
  private readonly confirm = (): boolean => {
    if (this.show) { this.stop(); return true; }
    if (!lessonHud.peek()?.confirm) return false;
    this.next();
    return true;
  };
  private get hasDemo(): boolean { const t = this.runner.step?.goal.type; return t !== 'ack' && t !== 'sticks' && t !== 'arm' && this.runner.step?.demo !== false; }

  /** The bot has flown the lesson ahead of time. Its flight takes the place of the own drone, with its sticks on the card. */
  private readonly demo = (): void => {
    const { runner, s } = this;
    this.ghosts ??= flyLesson(this.def, { ground: this.ground, courses: this.courses, spots: this.spots, spawns: this.spawns, record: true, ...(this.def.map ? { route: courseRoute(s.req.map, s.world.gates, s.craft, s.clear) } : {}) }).ghosts;
    const ghost = this.ghosts.find((x) => x.step === runner.index);
    if (!ghost) { note(L('No demonstration for this step', 'Bu adımın gösterimi yok')); return; }
    const speed = QUICK.includes(runner.step.goal.type) ? 0.5 : 1, los = this.def.camera === 'los';
    const guest: Guest = { subject: { pos: new Vector3(), quat: new Quaternion(), vel: new Vector3(), vibration: 0, rotorHz: 0, radius: s.subject.radius }, throttle: 0, camera: los ? 'los' : 'chase' };
    this.show = { ghost, t: -0.6, round: 0, rounds: los || ghost.duration / speed > 16 ? 1 : 2, speed, guest, passed: 0, last: new Vector3() };
    s.guide.seek(0);
    this.pose(this.show);
    this.show.last.copy(guest.subject.pos);
    s.setGuest(guest);
    this.refresh();
  };
  /** Back to the own drone. A try that was under way begins again, reading goes on where it was. */
  private readonly stop = (): void => {
    if (!this.show) return;
    this.show = null;
    this.s.setGuest(null);
    this.runner.again();
    this.refresh();
  };
  private refresh(): void { const h = lessonHud.peek(); if (h) hud.lesson.value = this.view(h); }
  private pose(x: Show): void {
    const { subject } = x.guest, { ghost } = x, t = Math.max(0, x.t);
    sampleGhost(ghost, t, row); sampleGhost(ghost, t + 0.05, later);
    subject.pos.set(row[0], row[1], row[2]);
    subject.quat.set(row[3], row[4], row[5], row[6]);
    subject.vel.set(later[0] - row[0], later[1] - row[1], later[2] - row[2]).multiplyScalar(20);
    demoSticks.roll = row[7]; demoSticks.pitch = row[8]; demoSticks.yaw = row[9]; demoSticks.throttle = x.guest.throttle = row[10];
  }
  private play(x: Show, dt: number): void {
    x.t += dt * x.speed;
    if (x.t > x.ghost.duration + 0.4) {
      if (x.round + 1 >= x.rounds) { this.stop(); return; }
      x.round = 1; x.t = -0.6; x.passed = 0;
      this.pose(x);
      x.last.copy(x.guest.subject.pos);
      this.s.guide.seek(0);
      this.s.setCamera('fpv', true);
      this.refresh();
    }
    this.pose(x);
  }

  update(dt: number, input: InputFrame): void {
    const { runner } = this;
    if (runner.phase === 'done') return;
    // The own drone and the lesson wait while something is shown
    if (this.show) { this.s.deps.sim.input[I.frozen] = 1; this.play(this.show, dt); if (this.show) this.follow(this.show); return; }
    if (runner.phase === 'card') {
      // Pilots with a radio in their hands confirm the card by pushing the throttle.
      this.cardT += dt;
      if (input.throttle < 0.04) this.low = true; else if (this.low && this.cardT > 0.8 && input.throttle > 0.12 && this.runner.flight.armed) { this.low = false; runner.next(); }
    } else { this.cardT = 0; this.low = false; }
    if (runner.phase === 'fly' && this.s.pace < 1) runner.slowed = true;
    runner.update(input, dt);
    if (runner.epoch !== this.epoch) this.enter();
    const goal = runner.goal;
    if (goal instanceof GatesGoal && this.gates.length) {
      this.mark(goal, goal.index, runner.phase === 'fail' || !!goal.note);
      // Back to the last gate after a crash or past a missed one: the trail starts there again
      if (goal.note || runner.phase !== 'fly') this.s.guide.seek(goal.index);
    }
    if (runner.phase === 'praise' || runner.phase === 'fail') {
      const h = lessonHud.peek();
      const key = h?.message ? `${runner.phase}${runner.epoch}` : '';
      if (h?.message && h.level === 'good' && key !== this.message) { this.message = key; note(h.message); }
    }
    if ((runner.phase as string) === 'done') this.done();
  }
  private mark(goal: GatesGoal, i: number, missed: boolean): void {
    const n = this.gates.length;
    this.s.guide.setGates(i < goal.count ? this.gates[i % n] : undefined, i + 1 < goal.count ? this.gates[(i + 1) % n] : undefined, missed);
  }
  /** The marks go along with the drone of the demonstration. */
  private follow(x: Show): void {
    const { goal } = this.runner, a = x.last, b = x.guest.subject.pos;
    if (!(goal instanceof GatesGoal) || !this.gates.length) return;
    if (x.passed < goal.count && crossGate(goal.frames[x.passed % this.gates.length], a.x, a.y, a.z, b.x, b.y, b.z)?.hit) x.passed++;
    a.copy(b);
    this.mark(goal, x.passed, false);
  }
  private enter(): void {
    const { runner } = this;
    this.epoch = runner.epoch;
    this.markers.show(runner.markers, this.ground);
    this.gates = runner.goal instanceof GatesGoal ? runner.goal.frames.map((f) => resolved(f.spec)) : [];
    if (!this.gates.length) this.s.guide.setGates(undefined, undefined, false);
    const g = runner.step.goal, i = runner.index;
    if (g.type === 'course' && (g.laps ?? 1) === 1 && this.gates.length) {
      const { s } = this, f = runner.flight;
      if (!this.lines.has(i)) this.lines.set(i, courseLine(s.req.map, s.world.gates, s.craft, g.course, 1, [f.x, f.y, f.z], f.heading, s.clear));
      this.line = this.lines.get(i)!;
    } else this.line = null;
    this.s.guide.setLine(this.line, true);
    if (runner.assist > this.eased) note(L('The limits are a little wider now. Take your time.', 'Sınırlar biraz genişledi. Acele etme.'));
    this.eased = runner.assist;
  }

  draw(dt: number): void {
    const { engine } = this.s.deps;
    this.markers.update(dt, engine.exposure);
    this.s.guide.root.visible = this.gates.length > 0 && !this.s.replay && !this.s.photo;
    this.markers.root.visible = !this.s.replay && !this.s.photo && this.runner.phase !== 'done';
    this.cues.root.visible = this.markers.root.visible && !this.show;
    if (this.cues.root.visible) this.cues.update(dt, this.runner, engine.camera, engine.exposure, this.ground);
    const x = this.show ? this.show.guest.subject : this.s.subject;
    if (this.s.guide.root.visible) this.s.guide.update(dt, x.pos, x.vel.length(), engine.exposure, !!this.line);
  }

  private done(): void {
    const { s, def } = this;
    const r = this.runner.result;
    if (!r) return;
    const next = nextLesson(progress.value, def.id);
    const other = next && next.id !== def.id ? next : undefined;
    const lessonNote: L10n | undefined = r.tips[0] ?? (r.stars === 3 ? undefined : def.brief);
    s.finish({
      kind: 'lesson', map: s.req.map, drone: s.drone.name, stars: r.stars, score: r.score, time: r.time,
      lesson: { id: def.id, title: def.title, note: lessonNote },
      goals: [{ label: L('All steps flown', 'Bütün adımlar uçuldu'), done: !r.skipped, star: 1 }, ...r.criteria.map((c) => ({ label: inUnits(c.text), done: c.ok && !r.skipped, value: mph(c.value), star: c.star }))],
      next: other && { label: { en: `Next: ${other.title.en}`, tr: `Sıradaki: ${other.title.tr}` }, run: () => this.open(other.id) },
    });
  }
  private open(id: string): void {
    void import('../ui/content').then(({ launch, mapInfo, droneById, currentDrone }) => {
      const l = LESSONS.find((x) => x.id === id);
      const map = mapInfo(l?.map);
      const drone = droneById(l?.drone) ?? currentDrone.value;
      if (l && map && drone) void launch({ map, drone, mode: 'training', lesson: id }); else go('train');
    });
  }

  reset(again: boolean): void {
    if (this.show) { this.stop(); return; }
    if (again) this.runner.retry(); else { this.epoch = -1; this.eased = 0; this.runner.start(); }
  }
  dispose(): void {
    // The next lesson may have taken the button already
    if (this.s.deps.input.confirm === this.confirm) this.s.deps.input.confirm = null;
    this.off();
    this.runner.dispose();
    this.markers.dispose();
    this.cues.dispose();
    hud.lesson.value = null;
  }
}

export const training = (id: string): ExtensionFactory => {
  const def = lessonById(id);
  if (!def) throw new Error(`lesson ${id} does not exist`);
  return (s) => new Training(s, def);
};
