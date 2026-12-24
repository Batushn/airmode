// Raw controller values -> stick values. Pure functions, no state.
import type { AxisBinding, ControllerProfile, SwitchBinding } from '../core/types';

/** The parts of the DOM Gamepad this module uses, so that tests can pass plain objects. */
export interface GamepadLike {
  readonly id: string;
  readonly index: number;
  readonly connected: boolean;
  readonly mapping: string;
  readonly axes: ArrayLike<number>;
  readonly buttons: ArrayLike<{ readonly pressed: boolean; readonly value: number }>;
  readonly timestamp: number;
  readonly vibrationActuator?: unknown;
}

/** Axis indices from here on address analog buttons: 100 + 7 is the right trigger of a standard pad, read as -1..1. */
export const BUTTON_AXIS = 100;
/** Below this the flight controller accepts the throttle as "low" (Betaflight min_check is 5 %). */
export const THROTTLE_LOW = 0.05;
/** Part of the throttle travel that is cut at both ends, so that worn or badly trimmed gimbals still reach 0 and 100 %. */
const END_MARGIN = 0.01;

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export function readAxis(gp: GamepadLike, index: number): number {
  const v = index >= BUTTON_AXIS ? (gp.buttons[index - BUTTON_AXIS]?.value ?? 0) * 2 - 1 : gp.axes[index] ?? 0;
  return Number.isFinite(v) ? v : 0;
}

/** Classic RC expo: keeps the end points, flattens the centre. */
export const expo = (v: number, e: number): number => v * (1 - e) + v * v * v * e;

function deadband(v: number, d: number): number {
  const a = Math.abs(v);
  return a <= d ? 0 : (Math.sign(v) * (a - d)) / (1 - d);
}

/** Position of the stick from its calibrated centre, -1..1, with deadband, before expo. */
export function deflection(raw: number, b: AxisBinding): number {
  const span = raw >= b.center ? b.max - b.center : b.center - b.min;
  const v = span > 0.02 ? (raw - b.center) / span : 0;
  return deadband(clamp(b.invert ? -v : v, -1, 1), clamp(b.deadband ?? 0, 0, 0.5));
}

export function stickValue(raw: number, b: AxisBinding): number {
  return expo(deflection(raw, b), clamp(b.expo ?? 0, 0, 1));
}

/** 0..1. `hover` is the throttle that self-centering sticks rest at in `center_hover`. */
export function throttleValue(raw: number, b: ControllerProfile['axes']['throttle'], hover: number): number {
  const e = clamp(b.expo ?? 0, 0, 1);
  if (b.mode === 'full') {
    const span = b.max - b.min;
    if (span < 0.02) return 0;
    let v = (raw - b.min) / span;
    if (b.invert) v = 1 - v;
    v = clamp((v - END_MARGIN) / (1 - 2 * END_MARGIN), 0, 1);
    return e > 0 ? 0.5 + 0.5 * expo(v * 2 - 1, e) : v;
  }
  const v = expo(deflection(raw, b), e);
  if (b.mode === 'center_zero') return Math.max(0, v);
  return v >= 0 ? hover + (1 - hover) * v : hover * (1 + v);
}

/** Switch position with a little hysteresis: a channel that sits on a threshold must not chatter. */
export function switchOn(gp: GamepadLike, b: SwitchBinding, was: boolean): boolean {
  if (b.kind === 'button') {
    const btn = gp.buttons[b.index];
    return !!btn && (btn.pressed || btn.value > (was ? 0.35 : 0.5));
  }
  const [lo, hi] = b.range ?? [0.3, 1.1];
  const v = readAxis(gp, b.index);
  const h = was ? 0.04 : -0.02;
  return v >= lo - h && v <= hi + h;
}
