// Sticks, switches and keys -> one InputFrame per simulation frame.
//
// Latency. The browser gives a snapshot of the controller, so the only thing under our control is when it is read: poll() reads it on the
// spot and must be called directly before the simulation step (not at the start of the frame, not in a gamepad event). What remains is
// the USB report interval of the radio (1-8 ms), the sampling thread of the browser and half a frame on average. `stats` shows the
// measured part: the age of the newest sample at the moment it was used, and the real update rate of the device.
// Pointer input uses pointerrawupdate, which arrives before the frame-aligned pointermove.
import { signal, type ReadonlySignal } from '@preact/signals';
import { bus } from '../core/events';
import { L } from '../core/i18n';
import { paused, route, setSetting } from '../core/store';
import type { ControllerProfile, ControlSettings, InputAction, InputFrame, L10n, SwitchBinding } from '../core/types';
import { clamp, readAxis, stickValue, switchOn, throttleValue, THROTTLE_LOW, type GamepadLike } from './axis';
import { CalibrationWizard, SwitchWatcher, type Calibration } from './calibration';
import { defaultProfile, describe, parseId, type DeviceInfo } from './devices';
import { KeySticks, MouseStick, STICK_COMMANDS, type ThrottleAssist } from './keyboard';
import { TouchSticks } from './touch';

export { BUTTON_AXIS, deflection, expo, stickValue, throttleValue, type GamepadLike } from './axis';
export { CALIBRATION_STEPS, type Calibration, type CalibrationState, type CalibrationStep, type CalibrationAxis, type StickAxis } from './calibration';
export { defaultProfile, deviceType, needsSetup, parseId, withThrottleOn, type DeviceInfo, type ThrottleLayout } from './devices';
export { STICK_COMMANDS, type StickCommand } from './keyboard';
export { STICK_MODES, TouchSticks, type GimbalState } from './touch';

export type SwitchCommand = keyof ControllerProfile['switches'];
export type InputSource = InputFrame['source'];
/** Why the drone did not arm. */
export type ArmBlock = 'throttle' | 'switch' | null;
export const ARM_BLOCK_TEXT: Record<Exclude<ArmBlock, null>, L10n> = {
  throttle: L('THROTTLE NOT LOW', 'GAZI KAPAT'),
  switch: L('FLIP ARM SWITCH OFF', 'ARM ANAHTARINI KAPAT'),
};

export interface ActiveDevice { source: InputSource; device: DeviceInfo | null; name: L10n }
export interface RawState { axes: number[]; buttons: number[]; timestamp: number }
export interface InputStats {
  /** Age of the sample when it was used, ms, running average. */
  ageMs: number;
  /** New samples per second delivered by the browser. */
  deviceHz: number;
  /** Duration of poll(), ms, running average. */
  pollMs: number;
}

/** What the module needs from the browser. Tests pass fakes. */
export interface InputEnv {
  gamepads(): ArrayLike<GamepadLike | null>;
  now(): number;
  target: EventTarget | null;
  /** Runs calibration and switch learning while the game loop is not polling. */
  frame: ((cb: () => void) => void) | null;
  /** Whether keys and pointer belong to the flight right now. */
  flying(): boolean;
  /** Whether the game screen is open at all (pause has to work while paused). */
  inGame(): boolean;
  store(profiles: ControllerProfile[]): void;
}
const browserEnv = (): InputEnv => ({
  gamepads: () => (typeof navigator !== 'undefined' && navigator.getGamepads ? (navigator.getGamepads() as ArrayLike<GamepadLike | null>) : []),
  now: () => performance.now(),
  target: typeof window !== 'undefined' ? window : null,
  frame: typeof requestAnimationFrame === 'function' ? (cb) => { requestAnimationFrame(cb); } : null,
  flying: () => route.value.screen === 'game' && !paused.value,
  inGame: () => route.value.screen === 'game',
  store: (profiles) => setSetting('controls', { profiles }),
});

/** Phones and tablets: before the first touch nobody should read about keys. */
const COARSE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const MODES = 3; // acro, angle, horizon: what the mode key cycles through
const DEBOUNCE_MS = 40;
/** A stick has to move this far before its device takes over. Noise and drift stay below. */
const TAKEOVER = 0.12;
/** The arm output pauses this long after a reset, so that the flight controller sees a fresh arm edge. */
const REARM_S = 0.12;
/** Throttle is held at zero this long after an automatic arm: the stick may already be on its way up. */
const ARM_HOLD_S = 0.06;

const NAMES: Record<Exclude<InputSource, 'radio' | 'gamepad'>, L10n> = {
  keyboard: L('Keyboard', 'Klavye'), touch: L('Touch sticks', 'Dokunmatik stickler'), mouse: L('Mouse and keyboard', 'Fare ve klavye'), none: L('No controller', 'Kumanda yok'),
};

interface Pad {
  info: DeviceInfo;
  gp: GamepadLike;
  /** Axis values at the last activity, reference for the takeover threshold. */
  mark: number[];
  active: number;
  stamp: number;
  switches: Map<SwitchCommand, { on: boolean; toggled: boolean; since: number }>;
  /** The guess depends on the rest position of the throttle, which some browsers only report after the first movement. */
  guess: boolean;
  /** An arm switch was seen moving, so it exists and rules. */
  armSeen: boolean;
  wizard: CalibrationWizard | null;
}

export class Input {
  readonly touch = new TouchSticks();
  /** Connected controllers, updated on hot plug. */
  readonly connected: ReadonlySignal<DeviceInfo[]>;
  /** What flies the drone at the moment. */
  readonly activeDevice: ReadonlySignal<ActiveDevice>;
  /** Set while the controller that was flying is gone. */
  readonly lost: ReadonlySignal<DeviceInfo | null>;
  readonly armBlock: ReadonlySignal<ArmBlock>;
  readonly stats: InputStats = { ageMs: 0, deviceHz: 0, pollMs: 0 };
  /** Rest position of self-centering throttles and target of the keyboard throttle. The game sets it from DroneStats. */
  hoverThrottle = 0.28;
  /** Angle mode helps the throttle of the keyboard. The game sets it with every step. */
  assist: ThrottleAssist = 'off';
  /** Climb speed in m/s for it, and how much more throttle than level the drone needs because it leans. */
  climb = 0;
  lean = 1;
  /** A card on the screen waits to be closed: the arm button of a pad and the arm key do that instead of stopping the motors. Returns false when nothing waits. */
  confirm: (() => boolean) | null = null;
  /** Overrides the automatic decision whether keys belong to the game (test pages, editor test flights). */
  capture: boolean | null = null;

  private readonly env: InputEnv;
  private c: ControlSettings;
  private readonly _connected = signal<DeviceInfo[]>([]);
  private readonly _active = signal<ActiveDevice>({ source: 'none', device: null, name: NAMES.none });
  private readonly _lost = signal<DeviceInfo | null>(null);
  private readonly _armBlock = signal<ArmBlock>(null);
  private readonly pads = new Map<number, Pad>();
  private current: Pad | null = null;
  private source: InputSource = 'none';
  private readonly keys = new KeySticks();
  private readonly mouse = new MouseStick();
  private readonly down = new Set<string>();
  private readonly commands = new Set<string>();
  private fullStick = false;
  private keyTime = -1e9;
  private touchTime = -1e9;
  private readonly frame: InputFrame = { roll: 0, pitch: 0, yaw: 0, throttle: 0, arm: false, mode: 0, turtle: false, launch: false, actions: [], source: 'none' };
  private readonly queue: InputAction[] = [];
  private readonly off: (() => void)[] = [];
  private rumble = 0;
  private rumbleEnd = 0;
  private readonly wizards = new Set<{ tick(dt: number): boolean }>();
  private ticking = false;
  private lastTick = 0;
  private learnKeyCb: ((code: string | null) => void) | null = null;

  // Arming
  private armed = false;
  private switchReady = false;
  private lenient = true;
  private userOff = false;
  /** After a crash: wait until the throttle was closed, then until it opens again. */
  private intent: 'none' | 'wait' | 'ready' = 'none';
  private rearm = REARM_S;
  private armHold = 0;
  private hoverLatch = true;
  private mode: number;
  private turtle = false;
  private launch = false;
  /** Seconds the arm output is forced off while turtle mode is entered or left. */
  private flip = 0;
  /** Whether the last poll belonged to a flight, not to a menu over it. */
  private flew = false;
  /** The picture that holds the mouse while it flies. A menu gives it back, the flight after it takes it again. */
  private grip: HTMLCanvasElement | null = null;

  constructor(c: ControlSettings, env: Partial<InputEnv> = {}) {
    this.env = { ...browserEnv(), ...env };
    this.c = c;
    this.mode = c.default_mode;
    this.touch.setMode(c.touch_mode);
    this.connected = this._connected;
    this.activeDevice = this._active;
    this.lost = this._lost;
    this.armBlock = this._armBlock;
    this.listen();
    this.scan();
  }

  // ───────────────────────── Devices

  devices(): DeviceInfo[] { return this._connected.value; }

  /** Current raw values of a controller for the channel monitor. Without a key: the active or the first one. */
  raw(key?: string): RawState | null {
    this.scan();
    const p = this.find(key);
    if (!p) return null;
    return { axes: Array.from(p.gp.axes), buttons: Array.from(p.gp.buttons, (b) => b.value || (b.pressed ? 1 : 0)), timestamp: p.gp.timestamp };
  }

  /** Counts how many new samples per second the browser really delivers. Move a stick meanwhile: idle radios send nothing new. */
  measureRate(key?: string, ms = 1000): Promise<number> {
    const p = this.require(key);
    return new Promise((resolve) => {
      const start = this.env.now();
      let stamp = p.gp.timestamp, n = 0;
      // A message channel is not throttled to 4 ms like nested timers.
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = () => {
        const gp = this.env.gamepads()[p.gp.index];
        if (gp && gp.timestamp !== stamp) { stamp = gp.timestamp; n++; }
        const t = this.env.now() - start;
        if (t < ms) port2.postMessage(0); else { port1.close(); resolve((n * 1000) / t); }
      };
      port2.postMessage(0);
    });
  }

  /** Values after calibration, deadband and expo, for the stick preview. While the wizard asks to check the result it is the new profile. */
  preview(key?: string): { roll: number; pitch: number; yaw: number; throttle: number } | null {
    const p = this.find(key);
    if (!p) return null;
    const trial = p.wizard?.state.value;
    const a = (trial?.step === 'check' ? trial.profile : p.info.profile).axes;
    return {
      roll: stickValue(readAxis(p.gp, a.roll.index), a.roll), pitch: stickValue(readAxis(p.gp, a.pitch.index), a.pitch),
      yaw: stickValue(readAxis(p.gp, a.yaw.index), a.yaw), throttle: throttleValue(readAxis(p.gp, a.throttle.index), a.throttle, this.hoverThrottle),
    };
  }

  /** Stores a profile (from the calibration or edited in the settings) and uses it at once. */
  saveProfile(p: ControllerProfile): void {
    const profiles = [...this.c.profiles.filter((x) => x.id !== p.id), structuredClone(p)];
    this.c = { ...this.c, profiles };
    this.env.store(profiles);
    this.refresh();
  }
  /** Forgets the stored profile and returns to the guessed mapping. */
  resetProfile(id: string): void {
    const profiles = this.c.profiles.filter((x) => x.id !== id);
    this.c = { ...this.c, profiles };
    this.env.store(profiles);
    this.refresh();
  }

  /** Starts the wizard for a controller (default: the active or the first one). Throws when none is connected. */
  startCalibration(key?: string): Calibration {
    const p = this.require(key);
    // Only one wizard at a time: a second start (screen opened again) replaces the first.
    p.wizard?.cancel();
    const wizard = (p.wizard = new CalibrationWizard(p.gp, p.info.profile, (profile) => this.saveProfile(profile)));
    this.run((dt) => {
      if (this.pads.get(p.gp.index) !== p) wizard.cancel(); else wizard.tick(p.gp, dt);
      if (wizard.finished && p.wizard === wizard) p.wizard = null;
      return !wizard.finished;
    });
    return wizard;
  }

  /** Waits for a switch or button and binds it to a command. `null` when cancelled. */
  learnSwitch(command: SwitchCommand, key?: string): { result: Promise<SwitchBinding | null>; cancel(): void } {
    const p = this.require(key);
    const a = p.info.profile.axes;
    const watcher = new SwitchWatcher(new Set([a.roll.index, a.pitch.index, a.yaw.index, a.throttle.index]));
    let done = false;
    let finish!: (b: SwitchBinding | null) => void;
    const result = new Promise<SwitchBinding | null>((r) => { finish = (b) => { if (!done) { done = true; r(b); } }; });
    this.run((dt) => {
      if (done) return false;
      if (this.pads.get(p.gp.index) !== p) { finish(null); return false; }
      const found = watcher.tick(p.gp, dt);
      if (!found) return true;
      // States (arm, turtle, launch, modes) follow a latching switch; a momentary button toggles them. Actions fire on the press.
      const state = command === 'arm' || command === 'turtle' || command === 'launch' || command.startsWith('mode_');
      const binding: SwitchBinding = state ? found : { kind: found.kind, index: found.index, ...(found.range ? { range: found.range } : {}) };
      const switches = { ...p.info.profile.switches };
      for (const [k, b] of Object.entries(switches) as [SwitchCommand, SwitchBinding][]) if (b.kind === 'button' && binding.kind === 'button' && b.index === binding.index) delete switches[k];
      switches[command] = binding;
      this.saveProfile({ ...p.info.profile, switches });
      finish(binding);
      return false;
    });
    return { result, cancel: () => finish(null) };
  }

  /** Waits for a key for the keyboard settings. Escape cancels. */
  learnKey(): { result: Promise<string | null>; cancel(): void } {
    this.learnKeyCb?.(null);
    const result = new Promise<string | null>((r) => { this.learnKeyCb = (code) => { this.learnKeyCb = null; r(code); }; });
    return { result, cancel: () => this.learnKeyCb?.(null) };
  }

  /** Rumble. Silently ignored by devices without motors. */
  vibrate(strength: number, ms: number): void {
    const act = this.current?.gp.vibrationActuator as { playEffect?(type: string, p: object): Promise<unknown> } | undefined;
    if (!act?.playEffect) return;
    const s = clamp(strength, 0, 1), now = this.env.now();
    // A new effect replaces the running one: the small knocks behind a crash must not cut it short.
    if (now < this.rumbleEnd && s < this.rumble) return;
    this.rumble = s; this.rumbleEnd = now + ms;
    act.playEffect('dual-rumble', { duration: ms, startDelay: 0, strongMagnitude: s, weakMagnitude: s * 0.6 }).catch(() => undefined);
  }

  /** Injects an action from an on-screen button. */
  trigger(a: InputAction | 'turtle' | 'launch'): void { this.act(a); }
  /** Motors off until the pilot arms by hand, also with automatic arming. A switch that is still on has to go off first. */
  disarm(): void { this.armed = this.turtle = this.switchReady = this.lenient = false; this.userOff = this.hoverLatch = true; }

  /** Settings from outside. Changes made in the store arrive on their own. */
  applySettings(c: ControlSettings): void {
    if (c === this.c) return;
    if (c.default_mode !== this.c.default_mode) this.mode = c.default_mode;
    this.c = c;
    this.touch.setMode(c.touch_mode);
    this.refresh();
  }

  dispose(): void {
    for (const f of this.off.splice(0)) f();
    this.touch.detach();
    this.wizards.clear();
    this.learnKeyCb?.(null);
    this.pads.clear();
    this.current = null;
  }

  // ───────────────────────── Per frame

  /**
   * Reads all devices and returns the sticks. Call it right before Sim.step(). The returned object and its `actions` array are reused by the
   * next call: copy what has to live longer.
   */
  poll(dt: number): InputFrame {
    const t0 = this.env.now();
    const f = this.frame;
    f.actions.length = 0;
    this.scan(t0);
    this.touch.draw();
    if (!this.ticking && this.wizards.size) this.tickWizards(dt);
    const flying = this.isFlying();
    // A pad steers the menus with the same buttons. The press that closes the pause menu may arrive here when the menu is gone already.
    const live = flying && this.flew;
    if (this.grip && flying !== this.flew) {
      if (!flying) document.exitPointerLock(); else if (this.c.mouse_enabled && !document.pointerLockElement) this.grab(this.grip);
    }
    this.flew = flying;
    if (!flying && this.down.size) this.releaseKeys();
    this.pickSource(t0);
    this.rearm = Math.max(0, this.rearm - dt);
    this.armHold = Math.max(0, this.armHold - dt);
    this.flip = Math.max(0, this.flip - dt);

    this.keys.update(dt, this.commands, this.c.keyboard_rate, this.fullStick, this.hoverThrottle * (this.assist === 'air' || this.assist === 'low' ? this.lean : 1), this.assist, this.climb);
    this.mouse.update(dt);
    let hoverMode = false;
    let armSwitch: boolean | null = null;
    const p = this.current;
    if (p) {
      const a = p.info.profile.axes;
      f.roll = stickValue(readAxis(p.gp, a.roll.index), a.roll);
      f.pitch = stickValue(readAxis(p.gp, a.pitch.index), a.pitch);
      f.yaw = stickValue(readAxis(p.gp, a.yaw.index), a.yaw);
      f.throttle = throttleValue(readAxis(p.gp, a.throttle.index), a.throttle, this.hoverThrottle);
      hoverMode = a.throttle.mode === 'center_hover';
    } else if (this.source === 'touch') {
      f.roll = this.touch.roll; f.pitch = this.touch.pitch; f.yaw = this.touch.yaw; f.throttle = this.touch.throttle;
    } else {
      const m = this.source === 'mouse';
      f.roll = clamp(this.keys.roll + (m ? this.mouse.roll : 0), -1, 1);
      f.pitch = clamp(this.keys.pitch + (m ? this.mouse.pitch : 0), -1, 1);
      f.yaw = this.keys.yaw;
      if (m && this.mouse.wheel) { this.keys.throttle = clamp(this.keys.throttle + this.mouse.wheel, 0, 1); this.mouse.wheel = 0; }
      f.throttle = this.keys.throttle;
    }
    let asked = f.throttle > THROTTLE_LOW;
    if (hoverMode) {
      // A stick that rests at hover would refuse to arm: it counts as closed until it is moved once.
      asked = Math.abs(f.throttle - this.hoverThrottle) > 0.03;
      if (asked && this.armed && this.armHold <= 0) this.hoverLatch = false;
      // Without motors the stick is shown as it is: the stick tour asks for it, and it blocks arming like any open throttle.
      if (this.hoverLatch && !(asked && !this.armed)) f.throttle = 0;
    }
    // Switches of every connected controller work, so a radio can fly while a pad (or a USB button box) triggers actions.
    for (const pad of this.pads.values()) {
      const sw = this.readSwitches(pad, t0, live);
      if (pad === p) armSwitch = sw;
    }
    this.updateArming(armSwitch, f.throttle, asked, flying);
    if (this.armHold > 0) f.throttle = 0;

    for (const a of this.queue) if (!f.actions.includes(a)) f.actions.push(a);
    this.queue.length = 0;
    f.arm = this.armed && this.rearm <= 0 && this.flip <= 0;
    f.mode = this.mode;
    f.turtle = this.turtle;
    f.launch = this.launch;
    f.source = this.source;
    this.stats.pollMs += (this.env.now() - t0 - this.stats.pollMs) * 0.02;
    return f;
  }

  /** @param live false while a menu is open: buttons do nothing then besides closing it, only switches that stay in place are followed */
  private readSwitches(pad: Pad, now: number, live: boolean): boolean | null {
    const { profile, calibrated } = pad.info;
    let modeSwitch = -1;
    let armSwitch: boolean | null = null;
    for (const k in profile.switches) {
      const name = k as SwitchCommand;
      const b = profile.switches[name]!;
      let s = pad.switches.get(name);
      // The first look only learns the position: a switch that is already on when the radio connects must not fire.
      if (!s) { const on = switchOn(pad.gp, b, false); pad.switches.set(name, (s = { on, toggled: false, since: now })); }
      const on = switchOn(pad.gp, b, s.on);
      let edge = false, changed = false;
      // The press counts at once, only the bounce after it is ignored.
      if (on !== s.on && now - s.since > DEBOUNCE_MS) { s.on = on; s.since = now; edge = on; changed = true; if (name === 'arm') pad.armSeen = true; if (b.toggle && on && live) s.toggled = !s.toggled; }
      const level = b.toggle ? s.toggled : s.on;
      switch (name) {
        case 'arm':
          // A guessed channel 5 only becomes the arm switch once it moved. Until then arming works as on a pad.
          if (b.toggle) { if (edge && live) this.act('arm_toggle'); } else if (calibrated || pad.armSeen) armSwitch = level;
          break;
        case 'mode_acro': case 'mode_angle': case 'mode_horizon':
          if (modeSwitch < 0) modeSwitch = 0;
          if (level && name !== 'mode_acro') modeSwitch = name === 'mode_angle' ? 1 : 2;
          break;
        case 'turtle':
          // Follows changes only: after a reset the flag is off although the switch may still be on.
          if (b.toggle) { if (edge && live) this.act('turtle'); } else if (changed && pad === this.current) this.setTurtle(level, false);
          break;
        case 'launch':
          if (b.toggle) { if (edge && live) this.act('launch'); } else if (changed && pad === this.current) this.launch = level;
          break;
        default:
          if (edge && (live || name === 'pause')) this.act(name);
      }
    }
    if (modeSwitch >= 0 && pad === this.current) this.mode = modeSwitch;
    return armSwitch;
  }

  /** @param asked the pilot moved the throttle away from its rest position */
  private updateArming(sw: boolean | null, throttle: number, asked: boolean, flying: boolean): void {
    const low = throttle <= THROTTLE_LOW;
    let block: ArmBlock = null;
    if (sw !== null) {
      if (!sw) { this.armed = false; this.switchReady = true; this.lenient = false; } else if (!this.armed) {
        if (!this.switchReady) block = 'switch';
        // As in Betaflight: arming with open throttle is refused until the switch was off again. After a reset it only waits for the throttle.
        else if (!low) { block = 'throttle'; if (!this.lenient) this.switchReady = false; } else if (this.rearm <= 0) { this.armed = true; this.lenient = false; }
        if (!this.switchReady && !low) block = 'throttle';
      }
    } else if (!this.armed && this.c.auto_arm && flying && this.rearm <= 0 && !this.userOff && this.source !== 'none') {
      // After a crash the motors stay off until the pilot asks for thrust again, starting from a closed throttle.
      if (this.intent === 'none') { if (low) this.arm(); else block = 'throttle'; } else if (!asked) this.intent = 'ready';
      else if (this.intent === 'ready') this.arm();
      else block = 'throttle';
    }
    if (this._armBlock.value !== block) this._armBlock.value = block;
  }
  private arm(): void { this.armed = true; this.userOff = false; this.intent = 'none'; this.armHold = ARM_HOLD_S; this.hoverLatch = true; }

  private toggleArm(): void {
    if (this.armed) { this.armed = false; this.userOff = true; this.turtle = false; this.hoverLatch = true; return; }
    if (this.frame.throttle > THROTTLE_LOW) { this._armBlock.value = 'throttle'; return; }
    this.arm();
  }

  /** Turtle mode needs a disarm and a new arm edge. Pilots do that with two switches, keys and buttons get it for free. */
  private setTurtle(on: boolean, sequence: boolean): void {
    if (on === this.turtle) return;
    this.turtle = on;
    if (!sequence) return;
    this.flip = REARM_S;
    this.armHold = REARM_S + ARM_HOLD_S;
    this.keys.throttle = 0;
    if (on) { this.armed = true; this.userOff = false; this.intent = 'none'; }
  }

  private act(a: InputAction | 'turtle' | 'launch'): void {
    switch (a) {
      case 'turtle': this.setTurtle(!this.turtle, true); return;
      case 'launch': this.launch = !this.launch; return;
      case 'arm_toggle': if (this.armed && this.source !== 'touch' && this.confirm?.()) return; this.toggleArm(); break;
      case 'mode': this.mode = (this.mode + 1) % MODES; break;
    }
    if (!this.queue.includes(a)) this.queue.push(a);
  }

  /** New start: sticks neutral, turtle and launch off, and the arm switch may stay where it is. */
  private onReset(): void {
    this.keys.reset();
    this.mouse.reset();
    if (!this.touch.left.active && !this.touch.right.active) this.touch.center();
    this.armed = false;
    this.userOff = false;
    this.intent = 'none';
    this.lenient = true;
    this.switchReady = true;
    this.turtle = false;
    // A launch control switch stays valid for the next start, a button has to be pressed again.
    const p = this.current;
    this.launch = !!p && !!p.info.profile.switches.launch && !p.info.profile.switches.launch.toggle && !!p.switches.get('launch')?.on;
    this.rearm = REARM_S;
    this.armHold = 0;
    this.hoverLatch = true;
  }
  /** The flight controller switched the motors off by itself (crash, failsafe). */
  private onDisarm(): void {
    if (!this.armed || this.flip > 0 || this.rearm > 0) return;
    this.armed = false;
    this.intent = 'wait';
    this.switchReady = false;
    this.lenient = false;
    this.keys.throttle = 0;
    this.hoverLatch = true;
  }

  // ───────────────────────── Sources

  private pickSource(now: number): void {
    if (this.touch.left.active || this.touch.right.active) this.touchTime = now;
    let best: Pad | null = null;
    for (const p of this.pads.values()) if (!best || p.active > best.active || (p.active === best.active && rank(p) > rank(best))) best = p;
    let source: InputSource;
    let pad: Pad | null = null;
    const other = Math.max(this.keyTime, this.touchTime);
    // Keys take the sticks from a controller only when it has been lying still for a while.
    if (best && (other <= 0 || best.active > other || now - best.active < 2000)) { pad = best; source = best.info.type; } else if (this.touchTime > this.keyTime || (COARSE && other < 0)) source = 'touch';
    else source = this.c.mouse_enabled ? 'mouse' : 'keyboard';
    if (this._lost.value && !pad && other < this.lostTime) source = 'none';
    if (source === this.source && pad === this.current && (!pad || this._active.value.device === pad.info)) return;
    this.current = pad;
    this.source = source;
    // Somebody flies on with something else: the loss is settled.
    if (source !== 'none' && this._lost.value) this._lost.value = null;
    this._active.value = { source, device: pad?.info ?? null, name: pad ? { en: pad.info.name, tr: pad.info.name } : NAMES[source as keyof typeof NAMES] };
  }
  private lostTime = 0;

  private find(key?: string): Pad | null {
    if (key !== undefined) { for (const p of this.pads.values()) if (p.info.key === key || p.info.id === key) return p; return null; }
    return this.current ?? this.pads.values().next().value ?? null;
  }
  private require(key?: string): Pad {
    this.scan();
    const p = this.find(key);
    if (!p) throw new Error('no controller connected');
    return p;
  }

  /** Fresh snapshots, hot plug and activity. */
  private scan(now = this.env.now()): void {
    const list = this.env.gamepads();
    let changed = false;
    for (let i = 0; i < list.length; i++) {
      const gp = list[i];
      if (!gp || !gp.connected || gp.axes.length + gp.buttons.length === 0) continue;
      let p = this.pads.get(gp.index);
      if (!p || p.info.id !== gp.id) {
        const mark = Array.from(gp.axes);
        p = { info: describe(gp, gp.id, this.stored(gp.id)), gp, mark, active: 0, stamp: gp.timestamp, switches: new Map(), guess: true, armSeen: false, wizard: null };
        this.pads.set(gp.index, p);
        changed = true;
        if (this._lost.value?.id === gp.id) { this._lost.value = null; p.active = now; }
      }
      p.gp = gp;
      if (gp.timestamp !== p.stamp) {
        const dt = gp.timestamp - p.stamp;
        if (p === this.current && dt > 0 && dt < 500) {
          this.stats.ageMs += (clamp(now - gp.timestamp, 0, 200) - this.stats.ageMs) * 0.05;
          this.stats.deviceHz += (1000 / dt - this.stats.deviceHz) * 0.05;
        }
        p.stamp = gp.timestamp;
      }
      let moved = false;
      for (let a = 0; a < gp.axes.length; a++) if (Math.abs(gp.axes[a] - (p.mark[a] ?? 0)) > TAKEOVER) { moved = true; break; }
      if (!moved) for (let b = 0; b < gp.buttons.length; b++) if (gp.buttons[b].pressed) { moved = p.info.type === 'gamepad'; break; }
      if (moved) {
        for (let a = 0; a < gp.axes.length; a++) p.mark[a] = gp.axes[a];
        p.active = now;
        // The first movement brings the real rest position of all channels: look again which one is the throttle.
        if (p.guess && !p.info.calibrated && !this.armed) { p.guess = false; p.info = describe(gp, p.info.key, undefined); p.switches.clear(); changed = true; }
      }
    }
    for (const [i, p] of this.pads) {
      const gp = list[i];
      if (gp?.connected && gp.id === p.info.id) continue;
      this.pads.delete(i);
      changed = true;
      if (this.current !== p) continue;
      this.current = null;
      this._lost.value = p.info;
      this.lostTime = now;
      this.act('pause');
    }
    if (changed) this.publish();
  }
  private stored(id: string): ControllerProfile | undefined {
    const exact = this.c.profiles.find((x) => x.id === id);
    if (exact) return exact;
    // Browsers format the id differently, vendor and product stay the same.
    const { vendor, product } = parseId(id);
    if (!vendor) return undefined;
    const same = this.c.profiles.find((x) => { const o = parseId(x.id); return o.vendor === vendor && o.product === product; });
    return same && { ...same, id };
  }
  private refresh(): void {
    for (const p of this.pads.values()) { p.info = describe(p.gp, p.info.key, this.stored(p.info.id)); p.switches.clear(); }
    this.publish();
  }
  private publish(): void {
    const used = new Map<string, number>();
    const list = [...this.pads.values()].map((p) => {
      const n = (used.get(p.info.id) ?? 0) + 1;
      used.set(p.info.id, n);
      p.info.key = n > 1 ? `${p.info.id}#${n}` : p.info.id;
      return p.info;
    });
    this._connected.value = list;
  }

  // ───────────────────────── Wizards

  private run(tick: (dt: number) => boolean): void {
    this.wizards.add({ tick });
    if (this.ticking || !this.env.frame) return;
    this.ticking = true;
    this.lastTick = this.env.now();
    const loop = (): void => {
      if (!this.wizards.size) { this.ticking = false; return; }
      const now = this.env.now();
      this.scan(now);
      this.tickWizards(Math.min(0.1, (now - this.lastTick) / 1000));
      this.lastTick = now;
      this.env.frame!(loop);
    };
    this.env.frame(loop);
  }
  private tickWizards(dt: number): void { for (const w of [...this.wizards]) if (!w.tick(dt)) this.wizards.delete(w); }

  // ───────────────────────── Events

  private isFlying(): boolean { return this.capture ?? this.env.flying(); }
  private listen(): void {
    const { target } = this.env;
    const on = <E extends Event>(type: string, fn: (e: E) => void, o?: AddEventListenerOptions): void => {
      if (!target) return;
      target.addEventListener(type, fn as EventListener, o);
      this.off.push(() => target.removeEventListener(type, fn as EventListener, o));
    };
    on('gamepadconnected', () => this.scan());
    on('gamepaddisconnected', () => this.scan());
    on<KeyboardEvent>('keydown', (e) => this.onKey(e, true));
    on<KeyboardEvent>('keyup', (e) => this.onKey(e, false));
    on('blur', () => this.releaseKeys());
    const move = (e: PointerEvent): void => {
      if (!this.c.mouse_enabled || !this.isFlying() || typeof document === 'undefined' || !document.pointerLockElement) return;
      this.mouse.move(e.movementX, e.movementY, this.c.mouse_sensitivity);
      this.keyTime = this.env.now();
    };
    on<PointerEvent>(target && 'onpointerrawupdate' in target ? 'pointerrawupdate' : 'pointermove', move);
    on<PointerEvent>('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && this.c.mouse_enabled && this.isFlying() && e.target instanceof HTMLCanvasElement && !document.pointerLockElement) this.grab(e.target);
    });
    // Escape frees the mouse and the browser keeps that key for itself: without the mouse nobody steers, so it means pause.
    if (target && typeof document !== 'undefined') {
      const freed = (): void => { if (!document.pointerLockElement && this.grip && this.c.mouse_enabled && this.isFlying()) this.act('pause'); };
      document.addEventListener('pointerlockchange', freed);
      this.off.push(() => document.removeEventListener('pointerlockchange', freed));
    }
    on<WheelEvent>('wheel', (e) => { if (this.c.mouse_enabled && this.isFlying()) this.mouse.wheel -= Math.sign(e.deltaY) * 0.03; }, { passive: true });
    this.off.push(bus.on('settings', (s) => this.applySettings(s.controls)));
    this.off.push(bus.on('session:start', () => this.onReset()));
    this.off.push(bus.on('drone:reset', () => this.onReset()));
    this.off.push(bus.on('drone:disarm', () => this.onDisarm()));
    this.off.push(bus.on('drone:crash', (e) => { if (e.speed > 0) this.vibrate(0.3 + e.speed / 20, 140 + Math.min(260, e.speed * 16)); }));
    this.off.push(bus.on('drone:contact', (e) => { if (e.speed > 0.6) this.vibrate(0.08 + e.speed / 14, 70); }));
    this.off.push(bus.on('drone:prop_strike', () => this.vibrate(0.35, 60)));
  }

  private grab(el: HTMLCanvasElement): void { this.grip = el; void Promise.resolve(el.requestPointerLock()).catch(() => undefined); }
  private onKey(e: KeyboardEvent, press: boolean): void {
    if (this.learnKeyCb && press) {
      e.preventDefault();
      e.stopImmediatePropagation();
      this.learnKeyCb(e.code === 'Escape' ? null : e.code);
      return;
    }
    const cmd = this.c.keyboard[e.code];
    if (!press) {
      this.down.delete(e.code);
      if (e.key === 'Shift') this.fullStick = false;
      if (cmd && ![...this.down].some((code) => this.c.keyboard[code] === cmd)) this.commands.delete(cmd);
      return;
    }
    const flying = this.isFlying();
    if (!flying && !(this.env.inGame() && cmd === 'pause')) return;
    if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
    if (e.key === 'Shift') this.fullStick = true;
    if (!cmd) return;
    e.preventDefault();
    if (e.repeat || this.down.has(e.code)) return;
    this.down.add(e.code);
    if (STICK_COMMANDS.has(cmd)) { this.commands.add(cmd); this.keyTime = this.env.now(); } else this.act(cmd as InputAction);
  }
  private releaseKeys(): void { this.down.clear(); this.commands.clear(); this.fullStick = false; }
}

const rank = (p: Pad): number => (p.info.type === 'radio' ? 2 : 1);
function isTyping(t: EventTarget | null): boolean {
  return typeof HTMLElement !== 'undefined' && t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
}
