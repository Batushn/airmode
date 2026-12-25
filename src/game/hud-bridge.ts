// Turns the flight into what the interface shows. Signals are only written when something visible changes.
import type { Engine } from '../render/engine';
import type { Input } from '../input/index';
import type { InputFrame, L10n, RaceState } from '../core/types';
import { bus } from '../core/events';
import { L } from '../core/i18n';
import { settings } from '../core/store';
import { S } from '../sim/gen';
import { hud, note, resetHud, showLap, showSplit, sticks, type CrashView, type PromptKind } from '../ui/hud-state';
import type { CameraMode } from './cameras';
import type { Race } from './race';

export const CAMERA_NAMES: Record<CameraMode, L10n> = {
  fpv: L('Goggles', 'Gözlük'), chase: L('Chase camera', 'Takip kamerası'), los: L('Line of sight', 'Pilot gözünden'), orbit: L('Orbit camera', 'Yörünge kamerası'), free: L('Free camera', 'Serbest kamera'), tv: L('TV cameras', 'TV kameraları'),
};
export const MODE_NAMES: L10n[] = [
  L('Acro mode', 'Acro mod'), L('Angle mode', 'Angle mod'), L('Horizon mode', 'Horizon mod'), L('Altitude hold', 'İrtifa sabitleme'), L('Position hold', 'Konum sabitleme'), L('Acro trainer', 'Acro trainer'),
];

export interface HudFrame {
  dt: number;
  state: Float32Array;
  input: InputFrame;
  /** Holding on the start block, waiting for the throttle and so on. */
  prompt: PromptKind | null;
  crash: CrashView['kind'] | null;
  resetIn?: number;
  /** The automatic reset leads to the last gate, not to the start. */
  resetAtGate?: boolean;
  boundsLeft: number | null;
  failsafe: number | null;
  speed: number;
  cells: number;
  realBattery: boolean;
  simMs: number;
}

/** Prompts that would only flash for a moment are held back. */
const PROMPT_DELAY = 0.55;

export class HudBridge {
  private off: (() => void)[] = [];
  private raceKey = '';
  private wait = 0;
  private wanted: PromptKind | null = null;
  private batteryKey = '';
  private crashKey = '';
  private boundsKey = -1;
  private statsAge = 0;
  private lowTime = 0;
  private race: Race | null = null;

  constructor(private readonly engine: Pick<Engine, 'stats'>, private readonly input: Input) {}

  begin(race: Race | null): void {
    resetHud();
    this.end();
    this.race = race;
    this.raceKey = '';
    this.batteryKey = this.crashKey = '';
    this.boundsKey = -1;
    this.wait = this.lowTime = 0;
    this.wanted = null;
    hud.showSticks.value = settings.value.osd.sticks;
    if (race) {
      hud.course.value = race.course;
      this.off.push(
        bus.on('race:gate', (e) => { if (this.race && this.race.state.phase !== 'finished') showSplit({ gate: e.index, time: e.time, delta: e.delta }); }),
        bus.on('race:lap', (e) => { const r = this.race; if (r?.circuit) showLap({ lap: e.lap, laps: r.state.laps, time: e.time, best: e.best, delta: e.delta }); }),
      );
    }
    // A controller that was gone before this flight began is no news.
    const before = this.input.lost.peek();
    this.off.push(this.input.lost.subscribe((d) => { hud.lostController.value = d && d !== before ? { name: d.name } : null; }));
  }
  end(): void { for (const f of this.off) f(); this.off = []; this.race = null; }

  mode(index: number): void { note(MODE_NAMES[index] ?? MODE_NAMES[0]); }
  camera(mode: CameraMode): void { note(CAMERA_NAMES[mode]); }

  update(f: HudFrame): void {
    const { state, input } = f;
    sticks.roll = input.roll; sticks.pitch = input.pitch; sticks.yaw = input.yaw; sticks.throttle = input.throttle;
    if (hud.source.peek() !== input.source) hud.source.value = input.source;
    if (hud.speed.peek() !== f.speed) hud.speed.value = f.speed;
    const armed = state[S.armed] > 0.5;
    if (hud.armed.peek() !== armed) hud.armed.value = armed;

    const r = this.race;
    if (r) {
      hud.clock.value = r.state.time;
      const s: RaceState = r.state;
      const key = `${s.phase}|${s.countdown}|${s.lap}|${r.passed}|${s.missed ? 1 : 0}${s.wrong_way ? 1 : 0}`;
      if (key !== this.raceKey) { this.raceKey = key; hud.race.value = { ...s, splits: s.splits.slice(), lapTimes: s.lapTimes.slice() }; }
    }

    if (f.prompt !== this.wanted) { this.wanted = f.prompt; this.wait = f.prompt === 'throttle_up' ? 0 : PROMPT_DELAY; if (!f.prompt) hud.prompt.value = null; } else if (f.prompt && hud.prompt.peek() !== f.prompt) {
      this.wait -= f.dt;
      if (this.wait <= 0) hud.prompt.value = f.prompt;
    }

    // tenths of a second are enough for the countdown to the reset
    const ck = f.crash ? `${f.crash}${f.resetIn === undefined ? '' : Math.ceil(f.resetIn * 10)}` : '';
    if (ck !== this.crashKey) { this.crashKey = ck; hud.crash.value = f.crash ? { kind: f.crash, resetIn: f.resetIn, atGate: f.resetAtGate } : null; }
    const bk = f.boundsLeft === null ? -1 : Math.ceil(f.boundsLeft);
    if (bk !== this.boundsKey) { this.boundsKey = bk; hud.bounds.value = f.boundsLeft === null ? null : { seconds: Math.max(0, bk) }; }
    const lost = f.failsafe;
    if ((lost === null) !== (hud.failsafe.peek() === null)) hud.failsafe.value = lost === null ? null : { seconds: lost > 0 ? lost : undefined };

    // Voltage sags with every punch: only a pack that stays low is reported.
    const cell = f.cells > 0 ? state[S.vbat] / f.cells : 4;
    const low = f.realBattery && (cell < 3.45 || state[S.soc] < 0.18);
    this.lowTime = low ? this.lowTime + f.dt : Math.max(0, this.lowTime - 3 * f.dt);
    let battery = '';
    if (this.lowTime > 1.5) battery = `${cell < 3.25 || state[S.soc] < 0.07 ? 'critical' : 'low'}|${cell.toFixed(1)}|${Math.round(state[S.soc] * 100)}`;
    if (battery !== this.batteryKey) {
      this.batteryKey = battery;
      hud.battery.value = battery ? { level: battery.startsWith('critical') ? 'critical' : 'low', cell, percent: Math.round(state[S.soc] * 100) } : null;
    }

    this.statsAge += f.dt;
    if (hud.showStats.peek() && this.statsAge > 0.25) {
      this.statsAge = 0;
      const s = this.engine.stats;
      hud.stats.value = { fps: s.fps, frameMs: s.frameMs, gpuMs: s.gpuMs, simMs: f.simMs, calls: s.calls, triangles: s.triangles, scale: s.scale, inputMs: this.input.stats.ageMs, inputHz: this.input.stats.deviceHz };
    }
  }
}

