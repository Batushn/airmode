// Calibration wizard for transmitters and pads: an observable state machine without any UI.
// The UI shows `state.value.text`, a progress bar and Next / Skip / Back buttons; everything else is detected from the sticks.
import { signal, type ReadonlySignal, type Signal } from '@preact/signals';
import { L } from '../core/i18n';
import type { AxisBinding, ControllerProfile, InputAction, L10n, SwitchBinding } from '../core/types';
import { clamp, type GamepadLike } from './axis';

export type CalibrationStep = 'center' | 'range' | 'throttle' | 'yaw' | 'pitch' | 'roll' | 'arm' | 'angle' | 'horizon' | 'turtle' | 'check' | 'done' | 'cancelled';
export type StickAxis = 'roll' | 'pitch' | 'yaw' | 'throttle';
export const CALIBRATION_STEPS: readonly CalibrationStep[] = ['center', 'range', 'throttle', 'yaw', 'pitch', 'roll', 'arm', 'angle', 'horizon', 'turtle', 'check', 'done'];

export interface CalibrationAxis { value: number; min: number; max: number; /** Moves proportionally, so it can be a stick */ analog: boolean; role?: StickAxis }
export interface CalibrationState {
  step: CalibrationStep;
  index: number;
  count: number;
  /** wait: nothing happened yet, hold: keep it there, return: let the stick go back */
  phase: 'wait' | 'hold' | 'return';
  /** 0..1 inside the step */
  progress: number;
  title: L10n;
  text: L10n;
  /** What is wrong right now, shown as a warning. */
  note: L10n | null;
  canNext: boolean;
  canSkip: boolean;
  canBack: boolean;
  axes: CalibrationAxis[];
  buttons: boolean[];
  /** Filled in as the wizard advances. */
  profile: ControllerProfile;
}
export interface Calibration {
  readonly state: ReadonlySignal<CalibrationState>;
  /** Resolves with the saved profile, or null when cancelled. */
  readonly result: Promise<ControllerProfile | null>;
  next(): void;
  skip(): void;
  back(): void;
  cancel(): void;
}

const TEXT: Record<CalibrationStep, { title: L10n; text: L10n; pad?: L10n }> = {
  center: {
    title: L('Centre the sticks', 'Stickleri ortala'),
    text: L('Put both sticks in the centre, throttle included, and do not touch them.', 'Gaz dahil iki sticki de ortaya getir ve dokunma.'),
    pad: L('Let go of both sticks.', 'İki sticki de bırak.'),
  },
  range: {
    title: L('Full range', 'Tam hareket'),
    text: L('Move both sticks slowly along all edges and into every corner, two or three times.', 'İki sticki de kenarlardan ve köşelerden geçirerek iki üç tur yavaşça çevir.'),
  },
  throttle: {
    title: L('Throttle', 'Gaz'),
    text: L('Pull the throttle all the way down, wait a moment, then push it all the way up.', 'Gazı sonuna kadar kıs, kısa bir an bekle, sonra sonuna kadar aç.'),
    pad: L('Push the stick you want as throttle all the way up.', 'Gaz olarak kullanacağın sticki sonuna kadar yukarı it.'),
  },
  yaw: { title: L('Yaw', 'Yaw'), text: L('Push the yaw stick all the way to the right.', 'Yaw stickini sonuna kadar sağa it.') },
  pitch: { title: L('Pitch', 'Pitch'), text: L('Push the pitch stick all the way forward (up), as if you wanted to fly ahead.', 'Pitch stickini ileri uçacakmış gibi sonuna kadar yukarı it.') },
  roll: { title: L('Roll', 'Roll'), text: L('Push the roll stick all the way to the right.', 'Roll stickini sonuna kadar sağa it.') },
  arm: {
    title: L('Arm switch', 'Arm anahtarı'),
    text: L('Flip your arm switch to the ARMED position. Skip this if you have none.', 'Arm anahtarını ARM konumuna getir. Anahtarın yoksa atla.'),
    pad: L('Press the button that should arm the drone.', 'Drone’u arm edecek tuşa bas.'),
  },
  angle: {
    title: L('Angle mode', 'Angle modu'),
    text: L('Flip the mode switch to the position for ANGLE (self-levelling). Skip this if you only fly acro.', 'Mod anahtarını ANGLE (kendini düzelten) konumuna getir. Sadece acro uçuyorsan atla.'),
  },
  horizon: { title: L('Horizon mode', 'Horizon modu'), text: L('Flip the mode switch to the position for HORIZON, or skip.', 'Mod anahtarını HORIZON konumuna getir ya da atla.') },
  turtle: { title: L('Turtle mode', 'Turtle modu'), text: L('Flip the switch for turtle mode (flip over after crash), or skip.', 'Turtle modu (ters düşünce çevirme) anahtarını çevir ya da atla.') },
  check: {
    title: L('Last check', 'Son kontrol'),
    text: L('Throttle all the way down, arm switch off. Then move the sticks and watch the preview.', 'Gazı sonuna kadar kıs, arm anahtarını kapat. Sonra stickleri oynatıp önizlemeye bak.'),
  },
  done: { title: L('Ready to fly', 'Uçuşa hazır'), text: L('The controller is calibrated and saved.', 'Kumanda kalibre edildi ve kaydedildi.') },
  cancelled: { title: L('Cancelled', 'İptal edildi'), text: L('Nothing was changed.', 'Hiçbir şey değişmedi.') },
};
const NOTE = {
  moving: L('Something is still moving. Keep the sticks still.', 'Hâlâ hareket var. Sticklere dokunma.'),
  offCenter: L('At least three stick axes must be near the centre.', 'En az üç stick ekseni ortada olmalı.'),
  fourAxes: L('Four proportional axes are needed. Keep circling both sticks. On a radio, check that the USB mode is "Joystick".', 'Dört oransal eksen gerekli. İki sticki de çevirmeye devam et. Radyo kullanıyorsan USB modu "Joystick" olmalı.'),
  used: L('This axis is already used for something else.', 'Bu eksen zaten başka bir şey için kullanılıyor.'),
  oneStick: L('Two axes move at once. Move only the requested stick, straight.', 'Aynı anda iki eksen oynuyor. Sadece istenen sticki düz hareket ettir.'),
  armUsed: L('This switch is already the arm switch.', 'Bu anahtar zaten arm anahtarı.'),
  throttleHigh: L('The throttle is not at zero.', 'Gaz sıfırda değil.'),
  armOn: L('The arm switch is still on.', 'Arm anahtarı hâlâ açık.'),
};

interface Track { min: number; max: number; value: number; center: number; mids: number; laps: number; end: -1 | 0 | 1; quietMin: number; quietMax: number; edgeMin: number; edgeMax: number }
/** Seconds the sticks must rest, or be held, before a step believes them. */
const HOLD_REST = 0.7;
const HOLD_MOVE = 0.18;
const HOLD_SWITCH = 0.25;

/** Watches a controller for one switch or button. Shared by the wizard and by `learnSwitch`. */
export class SwitchWatcher {
  private base: number[] | null = null;
  private baseButtons: boolean[] = [];
  private settle = 0;
  private held = 0;
  private candidate = -1;
  private pressed = -1;
  private pressTime = 0;

  /** @param ignore stick axes, they must not be mistaken for switches */
  constructor(private readonly ignore: ReadonlySet<number>) {}

  /** Returns the binding once a control was moved and its new position is stable. */
  tick(gp: GamepadLike, dt: number): SwitchBinding | null {
    if (!this.base) {
      // Wait for a quiet moment: the finger may still be on the previous switch.
      this.settle += dt;
      if (this.settle < 0.25) return null;
      this.base = Array.from(gp.axes);
      this.baseButtons = Array.from(gp.buttons, (b) => b.pressed);
      return null;
    }
    if (this.pressed >= 0) {
      this.pressTime += dt;
      const still = gp.buttons[this.pressed]?.pressed !== this.baseButtons[this.pressed];
      // Released quickly: a momentary button, it has to toggle. Still down: a latching switch of a transmitter.
      if (!still) return { kind: 'button', index: this.pressed, toggle: true };
      return this.pressTime > 0.8 ? { kind: 'button', index: this.pressed } : null;
    }
    for (let i = 0; i < gp.buttons.length; i++) {
      if (gp.buttons[i].pressed && !this.baseButtons[i]) { this.pressed = i; this.pressTime = 0; return null; }
      if (!gp.buttons[i].pressed) this.baseButtons[i] = false;
    }
    let best = -1, move = 0.35;
    for (let i = 0; i < gp.axes.length; i++) {
      if (this.ignore.has(i)) continue;
      const d = Math.abs(gp.axes[i] - this.base[i]);
      if (d > move) { move = d; best = i; }
    }
    if (best !== this.candidate) { this.candidate = best; this.held = 0; }
    if (best < 0) return null;
    this.held += dt;
    if (this.held < HOLD_SWITCH) return null;
    const v = gp.axes[best];
    // Positions of a 3 or 6 position switch are at least 0.4 apart: stay within half of that, open towards the end of the travel.
    return { kind: 'axis', index: best, range: [v < -0.75 ? -1.1 : round(v - 0.22), v > 0.75 ? 1.1 : round(v + 0.22)] };
  }
}

const round = (v: number): number => Math.round(v * 1000) / 1000;

export class CalibrationWizard implements Calibration {
  readonly state: Signal<CalibrationState>;
  readonly result: Promise<ControllerProfile | null>;
  private resolve!: (p: ControllerProfile | null) => void;
  private tracks: Track[] = [];
  private step: CalibrationStep = 'center';
  private phase: CalibrationState['phase'] = 'wait';
  private progress = 0;
  private note: L10n | null = null;
  private held = 0;
  private time = 0;
  private quiet = 0;
  private lowSeen = -1;
  private base: number[] = [];
  private watcher: SwitchWatcher | null = null;
  private buttons: boolean[] = [];
  private profile: ControllerProfile;
  private readonly assigned: Partial<Record<StickAxis, number>> = {};
  private published = 0;

  /** @param onDone stores the finished profile */
  constructor(gp: GamepadLike, private readonly start: ControllerProfile, private readonly onDone: (p: ControllerProfile) => void) {
    this.profile = structuredClone(start);
    this.profile.switches = start.type === 'gamepad' ? { ...start.switches } : {};
    this.result = new Promise((r) => { this.resolve = r; });
    this.read(gp);
    this.state = signal(this.snapshot());
  }

  get finished(): boolean { return this.step === 'done' || this.step === 'cancelled'; }

  next(): void { if (this.canNext()) this.advance(); }
  skip(): void {
    if (!this.canSkip()) return;
    if (this.step === 'arm') { delete this.profile.switches.arm; if (this.profile.type === 'gamepad') delete this.profile.switches.arm_toggle; }
    if (this.step === 'angle') delete this.profile.switches.mode_angle;
    if (this.step === 'horizon') delete this.profile.switches.mode_horizon;
    if (this.step === 'turtle') delete this.profile.switches.turtle;
    this.advance();
  }
  back(): void {
    const i = CALIBRATION_STEPS.indexOf(this.step);
    if (i > 0 && !this.finished) this.enter(CALIBRATION_STEPS[i - 1]);
  }
  cancel(): void {
    if (this.finished) return;
    this.enter('cancelled');
    this.resolve(null);
  }

  /** Called with fresh controller data, at least 30 times per second. */
  tick(gp: GamepadLike, dt: number): void {
    if (this.finished) return;
    this.read(gp);
    this.time += dt;
    const before = this.step;
    switch (this.step) {
      case 'center': this.tickCenter(dt); break;
      case 'range': this.tickRange(dt); break;
      case 'throttle': this.tickThrottle(dt); break;
      case 'yaw': case 'pitch': case 'roll': this.tickStick(this.step, dt); break;
      case 'arm': case 'angle': case 'horizon': case 'turtle': this.tickSwitch(this.step, gp, dt); break;
      case 'check': this.tickCheck(gp, dt); break;
    }
    // 30 updates per second are plenty for a wizard, every update re-renders the UI.
    if (this.step !== before || this.time - this.published > 1 / 30) this.publish();
  }

  private read(gp: GamepadLike): void {
    for (let i = 0; i < gp.axes.length; i++) {
      const v = Number.isFinite(gp.axes[i]) ? gp.axes[i] : 0;
      const t = (this.tracks[i] ??= { min: v, max: v, value: v, center: v, mids: 0, laps: 0, end: 0, quietMin: v, quietMax: v, edgeMin: v, edgeMax: v });
      const span = t.max - t.min;
      // A stick passes through the middle of its travel, a switch jumps over it.
      if (v !== t.value && span > 0.5 && v > t.min + span * 0.15 && v < t.max - span * 0.15) t.mids++;
      t.value = v;
      t.min = Math.min(t.min, v);
      t.max = Math.max(t.max, v);
      t.quietMin = Math.min(t.quietMin, v);
      t.quietMax = Math.max(t.quietMax, v);
    }
    this.buttons = Array.from(gp.buttons, (b) => b.pressed);
  }

  private resetQuiet(): void { for (const t of this.tracks) t.quietMin = t.quietMax = t.value; this.quiet = 0; }
  /** Seconds since any axis moved by more than `tol`. */
  private stillFor(dt: number, tol = 0.05): number {
    if (this.tracks.some((t) => t.quietMax - t.quietMin > tol)) this.resetQuiet(); else this.quiet += dt;
    return this.quiet;
  }
  private analog(): number[] {
    const list = this.tracks.map((t, i) => [t.max - t.min, i, t.mids] as const).filter(([span, , mids]) => span > 0.8 && mids >= 6);
    return list.sort((a, b) => b[0] - a[0]).map(([, i]) => i);
  }

  private tickCenter(dt: number): void {
    const near = this.tracks.filter((t) => Math.abs(t.value) < 0.3).length;
    const still = this.stillFor(dt);
    this.note = near < 3 ? NOTE.offCenter : still === 0 && this.time > 1.5 ? NOTE.moving : null;
    if (near < 3) this.resetQuiet();
    this.phase = this.quiet > 0.1 ? 'hold' : 'wait';
    this.progress = clamp(this.quiet / HOLD_REST, 0, 1);
    if (this.quiet >= HOLD_REST && this.time > 1) {
      // The middle of the noise band, and nothing from the time before the sticks were at rest.
      for (const t of this.tracks) { t.center = Math.abs(t.value) < 0.3 ? (t.quietMin + t.quietMax) / 2 : 0; t.min = t.max = t.value; t.mids = t.laps = t.end = 0; }
      this.advance();
    }
  }

  private tickRange(dt: number): void {
    for (const t of this.tracks) {
      const span = t.max - t.min;
      if (span < 0.8) continue;
      const end = t.value > t.max - span * 0.08 ? 1 : t.value < t.min + span * 0.08 ? -1 : 0;
      if (end !== 0 && end !== t.end) { t.end = end; t.laps++; }
      if (t.min < t.edgeMin - 0.01 || t.max > t.edgeMax + 0.01) { t.edgeMin = t.min; t.edgeMax = t.max; this.quiet = 0; }
    }
    this.quiet += dt;
    const sticks = this.analog().slice(0, 4);
    this.progress = sticks.reduce((sum, i) => sum + 0.25 * Math.min(1, (this.tracks[i].max - this.tracks[i].min) / 1.3) * Math.min(1, this.tracks[i].laps / 4), 0);
    this.note = this.time > 8 && sticks.length < 4 ? NOTE.fourAxes : null;
    this.phase = sticks.length ? 'hold' : 'wait';
    // Done when all four axes touched both ends twice and the end points did not grow any more.
    if (sticks.length === 4 && this.progress > 0.99 && this.quiet > 0.5) this.advance();
  }

  private sticks(): number[] { return this.analog().slice(0, 6); }

  private tickThrottle(dt: number): void {
    const pad = this.profile.type === 'gamepad';
    const free = this.sticks();
    if (this.phase === 'wait') {
      const still = this.stillFor(dt, 0.08);
      // Transmitters: remember where everything rests once the throttle sits at one end. Pads: the centre is known already.
      const low = pad || free.some((i) => this.toEnd(i) > 0.9);
      this.progress = low ? clamp(still / HOLD_REST, 0, 1) * 0.4 : 0;
      this.note = null;
      if (low && still >= HOLD_REST * (pad ? 0.3 : 0.8)) { this.base = this.tracks.map((t) => t.value); this.phase = 'hold'; this.held = 0; }
      return;
    }
    const need = pad ? 0.38 : 0.85;
    const best = this.farthest(free, this.base, need);
    this.progress = 0.4 + 0.6 * clamp(best.move / need, 0, 1);
    this.note = best.tie ? NOTE.oneStick : null;
    // The throttle was up when the step began: the pilot pulled it down first and now it is up again.
    const lowered = !best.tie && this.lowSeen >= 0 && this.offset(this.lowSeen) > 0.85;
    const index = lowered ? this.lowSeen : best.index;
    if (index < 0 || best.tie) { this.held = 0; return; }
    this.held += dt;
    if (this.held < HOLD_MOVE) return;
    const down = !lowered && this.tracks[index].value < this.base[index];
    if (down && !pad) {
      // Either a reversed channel, or the first half of "down, then up". Reversed channels are rare: believe it only when the stick stays there.
      this.lowSeen = index;
      if (this.held < 2.5) return;
    }
    this.assigned.throttle = index;
    this.profile.axes.throttle = {
      ...this.binding(index, down), expo: this.start.axes.throttle.expo ?? 0,
      deadband: pad ? 0.05 : 0, mode: pad ? 'center_zero' : 'full',
    };
    this.advance();
  }

  private tickStick(role: 'yaw' | 'pitch' | 'roll', dt: number): void {
    const taken = Object.entries(this.assigned).filter(([k]) => k !== role).map(([, i]) => i);
    const all = this.sticks();
    const center = this.tracks.map((t) => t.center);
    if (this.phase === 'wait') {
      // First let the stick of the previous step come back to the middle.
      const free = all.filter((i) => !taken.includes(i));
      if (free.every((i) => Math.abs(this.offset(i)) < 0.3)) { this.phase = 'hold'; this.held = 0; }
      return;
    }
    const free = all.filter((i) => i !== this.assigned.throttle);
    const best = this.farthest(free, center, 0.36);
    this.progress = clamp(best.move / 0.4, 0, 1);
    this.note = best.tie ? NOTE.oneStick : best.index >= 0 && taken.includes(best.index) ? NOTE.used : null;
    if (best.index < 0 || best.tie || taken.includes(best.index)) { this.held = 0; return; }
    this.held += dt;
    if (this.held < HOLD_MOVE) return;
    this.assigned[role] = best.index;
    const old = this.start.axes[role];
    this.profile.axes[role] = { ...this.binding(best.index, this.tracks[best.index].value < this.tracks[best.index].center), deadband: old.deadband ?? 0, expo: old.expo ?? 0 };
    this.advance();
  }

  private tickSwitch(step: 'arm' | 'angle' | 'horizon' | 'turtle', gp: GamepadLike, dt: number): void {
    this.watcher ??= new SwitchWatcher(new Set(Object.values(this.assigned)));
    const found = this.watcher.tick(gp, dt);
    if (!found) return;
    const sw = this.profile.switches;
    const arm = sw.arm ?? sw.arm_toggle;
    if (step !== 'arm' && arm && arm.kind === found.kind && arm.index === found.index) { this.note = NOTE.armUsed; this.watcher = null; return; }
    if (step === 'arm') {
      delete sw.arm; delete sw.arm_toggle;
      if (found.toggle) sw.arm_toggle = { kind: 'button', index: found.index }; else sw.arm = found;
    } else sw[step === 'angle' ? 'mode_angle' : step === 'horizon' ? 'mode_horizon' : 'turtle'] = found;
    // A pad button can do one thing only: the new meaning wins over the default layout.
    const mine = step === 'arm' ? ['arm', 'arm_toggle'] : [step === 'angle' ? 'mode_angle' : step === 'horizon' ? 'mode_horizon' : 'turtle'];
    for (const [k, b] of Object.entries(sw) as [InputAction, SwitchBinding][]) if (!mine.includes(k) && b.kind === 'button' && found.kind === 'button' && b.index === found.index) delete sw[k];
    this.advance();
  }

  private tickCheck(gp: GamepadLike, dt: number): void {
    const b = this.profile.axes.throttle, arm = this.profile.switches.arm;
    const raw = this.tracks[b.index]?.value ?? 0;
    const pos = b.mode === 'full' ? (raw - b.min) / (b.max - b.min || 1) : 0.5 + (raw - b.center) / (b.max - b.min || 1);
    const thr = b.invert ? 1 - pos : pos;
    const low = b.mode === 'full' ? thr < 0.05 : thr < 0.6;
    let armed = false;
    if (arm) {
      if (arm.kind === 'button') armed = !!gp.buttons[arm.index]?.pressed;
      else { const v = gp.axes[arm.index] ?? 0; armed = v >= arm.range![0] && v <= arm.range![1]; }
    }
    this.note = !low ? NOTE.throttleHigh : armed ? NOTE.armOn : null;
    this.held = low && !armed ? this.held + dt : 0;
    this.phase = this.held > 0 ? 'hold' : 'wait';
    this.progress = clamp(this.held / 0.5, 0, 1);
  }

  /** Offset from the centre in units of the half travel. */
  private offset(i: number): number { const t = this.tracks[i]; return (t.value - t.center) / Math.max(0.2, (t.max - t.min) / 2); }
  /** 1 when the axis sits at one end of its travel. */
  private toEnd(i: number): number { const t = this.tracks[i]; const p = (t.value - t.min) / Math.max(0.2, t.max - t.min); return Math.max(p, 1 - p); }
  /** Axis with the largest move from `base` in units of its full travel. */
  private farthest(list: number[], base: number[], need: number): { index: number; move: number; tie: boolean } {
    let index = -1, move = 0, second = 0;
    for (const i of list) {
      const t = this.tracks[i];
      const d = Math.abs(t.value - base[i]) / Math.max(0.2, t.max - t.min);
      if (d > move) { second = move; move = d; index = i; } else if (d > second) second = d;
    }
    return { index: move >= need ? index : -1, move, tie: move >= need && second > move * 0.6 };
  }
  private binding(index: number, invert: boolean): AxisBinding {
    const t = this.tracks[index];
    return { index, min: round(t.min), center: round(clamp(t.center, t.min + 0.1, t.max - 0.1)), max: round(t.max), invert };
  }

  private canNext(): boolean {
    if (this.step === 'range') return this.analog().length >= 4;
    return this.step === 'check' && this.progress >= 1;
  }
  private canSkip(): boolean { return this.step === 'arm' || this.step === 'angle' || this.step === 'horizon' || this.step === 'turtle'; }

  private advance(): void { this.enter(CALIBRATION_STEPS[CALIBRATION_STEPS.indexOf(this.step) + 1]); }
  private enter(step: CalibrationStep): void {
    this.step = step;
    this.phase = 'wait';
    this.progress = this.held = this.time = this.published = 0;
    this.lowSeen = -1;
    this.note = null;
    this.watcher = null;
    this.resetQuiet();
    // Going back must not leave later answers behind, they would block their axes.
    const order: StickAxis[] = ['throttle', 'yaw', 'pitch', 'roll'];
    const from = order.indexOf(step as StickAxis);
    if (from >= 0) for (const k of order.slice(from)) delete this.assigned[k];
    if (step === 'range') for (const t of this.tracks) { t.edgeMin = t.min; t.edgeMax = t.max; }
    if (step === 'done') { this.progress = 1; this.onDone(this.profile); this.resolve(this.profile); }
    this.publish();
  }

  private snapshot(): CalibrationState {
    const analog = new Set(this.analog());
    const role = (i: number): StickAxis | undefined => (Object.keys(this.assigned) as StickAxis[]).find((k) => this.assigned[k] === i);
    const text = TEXT[this.step];
    return {
      step: this.step, index: Math.max(0, CALIBRATION_STEPS.indexOf(this.step)), count: CALIBRATION_STEPS.length - 1, phase: this.phase, progress: this.progress,
      title: text.title, text: this.start.type === 'gamepad' && text.pad ? text.pad : text.text, note: this.note,
      canNext: this.canNext(), canSkip: this.canSkip(), canBack: this.step !== 'center' && !this.finished,
      axes: this.tracks.map((t, i) => ({ value: t.value, min: t.min, max: t.max, analog: analog.has(i), role: role(i) })), buttons: this.buttons,
      profile: this.profile,
    };
  }
  private publish(): void {
    this.published = this.time;
    // The constructor publishes through the initial value of the signal.
    if (this.state) this.state.value = this.snapshot();
  }
}
