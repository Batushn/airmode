// A lesson as part of a session: feeds the lesson runner, shows its marks and its ghost, and turns its state into the panel of the interface.
import { Quaternion, Vector3 } from 'three';
import { L, lang } from '../core/i18n';
import { go, progress } from '../core/store';
import type { GameplaySettings, InputFrame, L10n, Recording, ResolvedGate, Vec3 } from '../core/types';
import { buildDroneModel, toSimParams } from '../drone/index';
import { hud, note, type LessonGoalView } from '../ui/hud-state';
import { gateAt } from './gate-math';
import { Ghost } from './ghost';
import { LessonMarkers } from './lesson-markers';
import { LessonCues } from './lessons/cues';
import { GatesGoal, type Gauge } from './lessons/goals';
import { flyLesson, GHOST_HZ, GHOST_STRIDE, type StepGhost } from './lessons/ghost';
import { lessonById, lessonHud, LESSONS, LessonRunner, nextLesson, type LessonHost, type LessonHud } from './lessons/index';
import type { GateSpec, LessonDef } from './lessons/types';
import type { ExtensionFactory, Session, SessionExtension } from './session';

const p = new Vector3();
const q = new Quaternion();
const e = new Vector3();

/** Opening of a map gate in the words of the lessons. */
function specOf(g: ResolvedGate): GateSpec {
  p.setFromMatrixPosition(g.matrix);
  e.set(-g.matrix.elements[8], -g.matrix.elements[9], -g.matrix.elements[10]).normalize();
  return { at: [p.x, p.y, p.z], heading: (Math.atan2(e.x, -e.z) * 180) / Math.PI, pitch: (Math.asin(Math.max(-1, Math.min(1, e.y))) * 180) / Math.PI, size: g.size, both: g.both, shape: g.kind === 'flag' ? 'flag' : 'rect' };
}
const resolved = (g: GateSpec): ResolvedGate => gateAt(g.at, -g.heading, [g.size[0], g.size[1]], { pitch: g.pitch ?? 0, both: g.both, kind: g.shape === 'flag' ? 'flag' : 'gate' });

function gaugeText(g: Gauge): string { const v = `${Math.abs(g.value) >= 10 || g.unit === '°' || g.unit === '%' ? Math.round(g.value) : g.value.toFixed(1)}${g.unit === '°' || g.unit === '%' ? '' : ' '}${g.unit}`; return lang.peek() === 'tr' ? v.replace('.', ',') : v; }

export class Training implements SessionExtension {
  readonly ownsReset = true;
  readonly gameplay: Partial<GameplaySettings>;
  readonly runner: LessonRunner;
  private readonly markers = new LessonMarkers();
  private readonly cues = new LessonCues();
  private readonly courses: Record<string, GateSpec[]> = {};
  private gates: ResolvedGate[] = [];
  private epoch = -1;
  private ghosts: StepGhost[] | null = null;
  private ghost: Ghost | null = null;
  private ghostT = 0;
  private ghostStep = -1;
  private message = '';
  private low = false;
  private cardT = 0;
  private readonly off: () => void;

  constructor(private readonly s: Session, readonly def: LessonDef) {
    const { sim, engine } = s.deps;
    this.gameplay = { ...def.gameplay };
    s.req.map.courses.forEach((c, i) => { this.courses[c.id] = this.courses[`#${i}`] = (s.world.gates[i] ?? []).map(specOf); });
    const host: LessonHost = {
      sim: {
        get state() { return sim.state; }, get input() { return sim.input; },
        reset: (at, quat) => s.place(p.set(...at), q.set(...quat)),
        teleport: (at, quat, vel) => { sim.teleport(at, quat, vel); s.moved(); },
        blackbox: (sec) => sim.blackbox(sec),
        raycast: (o, d, m) => sim.raycast(o, d, m),
      },
      ground: this.ground,
      setMode: (m) => s.setMode(m), setSlowmo: (k) => s.setSlowmo(k), setTune: (t) => s.setTune(t),
      courses: this.courses, spots: this.spots, spawns: this.spawns,
    };
    this.runner = new LessonRunner(def, host);
    engine.scene.add(this.markers.root, this.cues.root);
    if (def.camera === 'los') s.setCamera('los', true);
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
    const reading = h.phase === 'card';
    const tip = h.level === 'fail' && h.message ? (h.tip ? { en: `${h.message.en} ${h.tip.en}`, tr: `${h.message.tr} ${h.tip.tr}` } : h.message) : h.message && h.phase !== 'praise' ? h.message : h.tip;
    return {
      id: h.id, title: h.title, step: h.step, steps: h.steps, stepTitle: h.stepTitle, text: h.text, focus: h.focus, goals: reading ? [] : goals, progress: h.progress, anim: h.sticks,
      waiting: h.confirm, tip, timeLeft: h.timeLeft,
      next: h.confirm ? this.next : undefined, skip: h.phase === 'fly' || h.phase === 'fail' || h.phase === 'ready' ? this.skip : undefined, demo: this.hasDemo ? this.demo : undefined,
    };
  }
  private readonly next = (): void => this.runner.next();
  private readonly skip = (): void => { this.hideGhost(); this.runner.skip(); };
  private get hasDemo(): boolean { const t = this.runner.step?.goal.type; return t !== 'ack' && t !== 'sticks' && t !== 'arm' && this.runner.step?.demo !== false; }

  /** The bot has flown the lesson ahead of time, its drone shows the step now. */
  private readonly demo = (): void => {
    this.ghosts ??= flyLesson(this.def, { ground: this.ground, courses: this.courses, spots: this.spots, spawns: this.spawns, record: true }).ghosts;
    const step = this.runner.index;
    const g = this.ghosts.find((x) => x.step === step);
    if (!g) { note(L('No demonstration for this step', 'Bu adımın gösterimi yok')); return; }
    this.hideGhost();
    const data = new Float32Array(g.n * 12);
    for (let i = 0; i < g.n; i++) { data[i * 12] = i / GHOST_HZ; data.set(g.data.subarray(i * GHOST_STRIDE, (i + 1) * GHOST_STRIDE), i * 12 + 1); }
    const rec: Recording = { version: 1, hz: GHOST_HZ, stride: 12, data, drone: this.s.drone, map: this.s.req.map.id, date: '' };
    const { engine } = this.s.deps;
    this.ghostStep = step;
    void Ghost.create(rec, 'author', { model: (d) => buildDroneModel(d, engine), params: (d) => toSimParams(d), patch: (m) => engine.materials.patch(m) }).then((x) => {
      if (this.s.disposed || this.ghostStep !== this.runner.index) { x.dispose(); return; }
      this.ghost = x;
      this.ghostT = 0;
      engine.scene.add(x.root);
    });
  };
  private hideGhost(): void { this.ghost?.dispose(); this.ghost = null; this.ghostStep = -1; }

  update(dt: number, input: InputFrame): void {
    const { runner } = this;
    if (runner.phase === 'done') return;
    if (runner.phase === 'card') {
      // Pilots with a radio in their hands confirm the card by pushing the throttle.
      this.cardT += dt;
      if (input.throttle < 0.04) this.low = true; else if (this.low && this.cardT > 0.8 && input.throttle > 0.12 && this.runner.flight.armed) { this.low = false; runner.next(); }
    } else { this.cardT = 0; this.low = false; }
    runner.update(input, dt);
    if (runner.epoch !== this.epoch) this.enter();
    const goal = runner.goal;
    if (goal instanceof GatesGoal && this.gates.length) {
      const n = this.gates.length, i = goal.index;
      this.s.guide.setGates(i < goal.count ? this.gates[i % n] : undefined, i + 1 < goal.count ? this.gates[(i + 1) % n] : undefined, runner.phase === 'fail');
    }
    if (runner.phase === 'praise' || runner.phase === 'fail') {
      const h = lessonHud.peek();
      const key = h?.message ? `${runner.phase}${runner.epoch}` : '';
      if (h?.message && h.level === 'good' && key !== this.message) { this.message = key; note(h.message); }
    }
    if ((runner.phase as string) === 'done') this.done();
  }
  private enter(): void {
    const { runner } = this;
    this.epoch = runner.epoch;
    this.markers.show(runner.markers, this.ground);
    this.gates = runner.goal instanceof GatesGoal ? runner.goal.frames.map((f) => resolved(f.spec)) : [];
    if (!this.gates.length) this.s.guide.setGates(undefined, undefined, false);
    if (this.ghostStep >= 0 && this.ghostStep !== runner.index) this.hideGhost();
    this.ghostT = 0;
  }

  draw(dt: number, camera: Vector3): void {
    const { engine } = this.s.deps;
    this.markers.update(dt, engine.exposure);
    this.s.guide.root.visible = this.gates.length > 0 && !this.s.replay && !this.s.photo;
    this.markers.root.visible = !this.s.replay && !this.s.photo && this.runner.phase !== 'done';
    this.cues.root.visible = this.markers.root.visible;
    if (this.cues.root.visible) this.cues.update(dt, this.runner, engine.camera, engine.exposure, this.ground);
    if (this.s.guide.root.visible) this.s.guide.update(dt, this.s.subject.pos, this.s.subject.vel.length(), engine.exposure, false);
    if (this.ghost) {
      const d = this.ghost.recording.data, end = d[d.length - 12];
      this.ghostT += dt;
      if (this.ghostT > end + 1) this.ghostT = 0;
      this.ghost.update(Math.min(this.ghostT, end - 0.01), camera, !this.s.replay);
    }
  }

  private done(): void {
    const { s, def } = this;
    const r = this.runner.result;
    if (!r) return;
    this.hideGhost();
    const next = nextLesson(progress.value, def.id);
    const other = next && next.id !== def.id ? next : undefined;
    const lessonNote: L10n | undefined = r.tips[0] ?? (r.stars === 3 ? undefined : def.brief);
    s.finish({
      kind: 'lesson', map: s.req.map, drone: s.drone.name, stars: r.stars, score: r.score, time: r.time,
      lesson: { id: def.id, title: def.title, note: lessonNote },
      goals: [{ label: L('All steps flown', 'Bütün adımlar uçuldu'), done: !r.skipped, star: 1 }, ...r.criteria.map((c) => ({ label: c.text, done: c.ok && !r.skipped, value: c.value, star: c.star }))],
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

  reset(again: boolean): void { if (again) this.runner.retry(); else { this.epoch = -1; this.runner.start(); } }
  dispose(): void {
    this.off();
    this.runner.dispose();
    this.hideGhost();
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
