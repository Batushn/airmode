// Recognises controllers and proposes a mapping for the ones that were never calibrated.
import type { AxisBinding, ControllerProfile } from '../core/types';
import { BUTTON_AXIS, type GamepadLike } from './axis';

export interface DeviceInfo {
  /** Stable while connected: the Gamepad.id, with `#2` etc. when the same model is plugged in twice. */
  key: string;
  /** Gamepad.id, the key of stored profiles. */
  id: string;
  index: number;
  name: string;
  type: 'radio' | 'gamepad';
  vendor: string;
  product: string;
  axes: number;
  buttons: number;
  /** The browser knows the layout (Gamepad.mapping is "standard"): buttons and sticks sit where a pad has them. */
  standard: boolean;
  /** A stored profile exists. Otherwise the mapping is a guess and the UI should offer the calibration. */
  calibrated: boolean;
  profile: ControllerProfile;
}

/** Chrome: "Name (STANDARD GAMEPAD Vendor: 045e Product: 02ea)", Firefox and Safari: "045e-02ea-Name". */
export function parseId(id: string): { name: string; vendor: string; product: string } {
  const chrome = /^(.*?)\s*\((?:STANDARD GAMEPAD\s*)?(?:Vendor:\s*([0-9a-f]{4})\s*Product:\s*([0-9a-f]{4}))?\s*\)\s*$/i.exec(id);
  if (chrome) return { name: chrome[1].trim() || 'Controller', vendor: (chrome[2] ?? '').toLowerCase(), product: (chrome[3] ?? '').toLowerCase() };
  const ff = /^([0-9a-f]{1,4})-([0-9a-f]{1,4})-(.*)$/i.exec(id);
  if (ff) return { name: ff[3].trim() || 'Controller', vendor: ff[1].toLowerCase().padStart(4, '0'), product: ff[2].toLowerCase().padStart(4, '0') };
  return { name: id.trim() || 'Controller', vendor: '', product: '' };
}

/** USB ids of radio firmwares and simulator dongles. The strings are what the devices report about themselves. */
const RADIO_IDS = new Set([
  '1209:4f54', // OpenTX and EdgeTX joystick mode
  '0483:5710', // STM32 HID joystick: older OpenTX, many budget radios
  '0483:572b', // receiver dongles
  '1781:0898', '1781:0e56', // simulator controllers
  '1234:bead', // virtual joystick driver used by trainer software
]);
const RADIO_VENDORS = new Set(['2ca3']);
const RADIO_NAMES = /opentx|edgetx|ethos|expresslrs|\belrs\b|crsf|crossfire|taranis|frsky|radiomaster|jumper|t-?lite|t-?pro|\btx-?(12|15|16)s?\b|zorro|boxer|\bpocket\b|tango|mambo|lite ?radio|betafpv|iflight|flysky|\bfs-?(i6|sm)|turnigy|spektrum|interlink|graupner|futaba|jeti|multiplex|\brc\b.*(joystick|sim|receiver|adapter|dongle|transmitter)|simulator|transmitter|vjoy/i;
/** Makers of game pads whose devices sometimes arrive without the standard mapping. */
const PAD_VENDORS = new Set(['045e', '054c', '057e', '2dc8', '046d', '0e6f', '20d6', '24c6', '1532', '0f0d', '28de', '18d1', '0955', '1949', '3537']);
const PAD_NAMES = /x-?box|xinput|dual ?(sense|shock)|wireless controller|game ?pad|joy-?con|pro controller|8bitdo/i;

export function deviceType(gp: GamepadLike): 'radio' | 'gamepad' {
  const { name, vendor, product } = parseId(gp.id);
  if (RADIO_IDS.has(`${vendor}:${product}`) || RADIO_VENDORS.has(vendor) || RADIO_NAMES.test(name)) return 'radio';
  if (gp.mapping === 'standard' || PAD_VENDORS.has(vendor) || PAD_NAMES.test(name)) return 'gamepad';
  // An unknown joystick with four or more proportional axes is far more likely to be a transmitter than anything else a pilot would plug in.
  return gp.axes.length >= 4 ? 'radio' : 'gamepad';
}

const axis = (index: number, invert = false, extra: Partial<AxisBinding> = {}): AxisBinding => ({ index, min: -1, center: 0, max: 1, invert, ...extra });

/** The only one of the first four channels that rests at an end of its travel is the throttle. */
function restingThrottle(gp: GamepadLike): number {
  let found = -1;
  for (let i = 0; i < Math.min(4, gp.axes.length); i++) {
    if (gp.axes[i] > -0.8) { if (Math.abs(gp.axes[i]) > 0.35) return -1; continue; }
    if (found >= 0) return -1;
    found = i;
  }
  return found;
}

/**
 * Best guess for a controller without a stored profile.
 * Radios: AETR unless the throttle clearly rests on another channel (TAER radios are recognised that way), arm switch on channel 5.
 * Pads: mode 2 sticks, the throttle uses the upper half of the self-centering left stick.
 */
export function defaultProfile(gp: GamepadLike, type = deviceType(gp)): ControllerProfile {
  const { name } = parseId(gp.id);
  if (type === 'radio') {
    const seen = restingThrottle(gp);
    const thr = seen >= 0 ? seen : 2;
    const [roll, pitch, yaw] = [0, 1, 2, 3].filter((i) => i !== thr);
    return {
      id: gp.id, name, type,
      axes: { roll: axis(roll, false, { deadband: 0.005 }), pitch: axis(pitch, false, { deadband: 0.005 }), yaw: axis(yaw, false, { deadband: 0.01 }), throttle: { ...axis(thr), mode: 'full' } },
      switches: gp.axes.length > 4 ? { arm: { kind: 'axis', index: 4, range: [0.3, 1.1] } } : {},
    };
  }
  // Without the standard mapping Linux style pads are the common case: LX LY LT RX RY RT, triggers rest at -1.
  const raw = gp.mapping !== 'standard' && gp.axes.length >= 6 && gp.axes[2] < -0.8 && gp.axes[5] < -0.8;
  const [rx, ry] = raw ? [3, 4] : [2, 3];
  const stick = { deadband: 0.07 };
  return {
    id: gp.id, name, type,
    axes: {
      roll: axis(rx, false, { ...stick, expo: 0.35 }), pitch: axis(ry, true, { ...stick, expo: 0.35 }), yaw: axis(0, false, { ...stick, expo: 0.3 }),
      throttle: { ...axis(1, true, { ...stick, expo: 0.2 }), mode: 'center_zero' },
    },
    switches: {
      arm_toggle: { kind: 'button', index: 0 }, reset: { kind: 'button', index: 1 }, turtle: { kind: 'button', index: 2, toggle: true }, camera: { kind: 'button', index: 3 },
      mode: { kind: 'button', index: 4 }, reset_checkpoint: { kind: 'button', index: 5 }, restart_race: { kind: 'button', index: 8 }, pause: { kind: 'button', index: 9 },
      sticks: { kind: 'button', index: 10 }, look_back: { kind: 'button', index: 11 }, osd: { kind: 'button', index: 12 }, launch: { kind: 'button', index: 13, toggle: true },
      rewind: { kind: 'button', index: 14 }, photo: { kind: 'button', index: 15 },
    },
  };
}

export type ThrottleLayout = 'left_stick' | 'right_trigger';
/** Pads: moves the throttle between the left stick and the right trigger. */
export function withThrottleOn(p: ControllerProfile, layout: ThrottleLayout): ControllerProfile {
  const throttle = layout === 'right_trigger'
    ? { ...axis(BUTTON_AXIS + 7), mode: 'full' as const, expo: 0.15 }
    : { ...axis(1, true, { deadband: 0.07, expo: 0.2 }), mode: 'center_zero' as const };
  return { ...p, axes: { ...p.axes, throttle } };
}

export function describe(gp: GamepadLike, key: string, stored: ControllerProfile | undefined): DeviceInfo {
  const { name, vendor, product } = parseId(gp.id);
  const type = stored?.type ?? deviceType(gp);
  return {
    key, id: gp.id, index: gp.index, name: stored?.name ?? name, type, vendor, product,
    axes: gp.axes.length, buttons: gp.buttons.length, standard: gp.mapping === 'standard', calibrated: !!stored, profile: stored ?? defaultProfile(gp, type),
  };
}

/** Radios, flight sticks and pads the browser does not know only work with a guessed layout until they are calibrated once. */
export const needsSetup = (d: Pick<DeviceInfo, 'calibrated' | 'type' | 'standard'>): boolean => !d.calibrated && (d.type === 'radio' || !d.standard);
