import { beforeEach, describe, expect, it } from 'vitest';
import { bus } from '../src/core/events';
import { CONTROLS_DEFAULT } from '../src/core/defaults';
import type { ControllerProfile, ControlSettings, SessionRequest } from '../src/core/types';
import { deflection, expo, switchOn, throttleValue, type GamepadLike } from '../src/input/axis';
import { CalibrationWizard, SwitchWatcher } from '../src/input/calibration';
import { defaultProfile, describe as describeDevice, deviceType, needsSetup, parseId, withThrottleOn } from '../src/input/devices';
import { Input, type InputEnv } from '../src/input/index';
import { KeySticks } from '../src/input/keyboard';

const RADIO = 'EdgeTX Radio Joystick (Vendor: 1209 Product: 4f54)';
const PAD = 'Game Controller (STANDARD GAMEPAD Vendor: 045e Product: 02ea)';

type Btn = { pressed: boolean; value: number };
class FakePad {
  connected = true; timestamp = 1; axes: number[]; buttons: Btn[]; rumbles = 0;
  vibrationActuator = { playEffect: () => { this.rumbles++; return Promise.resolve('complete'); } };
  constructor(readonly id: string, readonly index: number, axes: number[], buttons: number, readonly mapping = '') {
    this.axes = axes;
    this.buttons = Array.from({ length: buttons }, () => ({ pressed: false, value: 0 }));
  }
  press(i: number, on = true): void { this.buttons[i] = { pressed: on, value: on ? 1 : 0 }; }
}
const radio = (axes = [0, 0, -1, 0, -1, -1, 0, 0]): FakePad => new FakePad(RADIO, 0, axes, 24);
const gamepad = (): FakePad => new FakePad(PAD, 0, [0, 0, 0, 0], 17, 'standard');

class Rig {
  t = 1000;
  pads: (FakePad | null)[] = [];
  target = new EventTarget();
  flying = true;
  saved: ControllerProfile[] = [];
  input: Input;
  constructor(pads: FakePad[] = [], controls: Partial<ControlSettings> = {}) {
    this.pads = pads;
    const env: InputEnv = {
      gamepads: () => this.pads as (GamepadLike | null)[], now: () => this.t, target: this.target, frame: null,
      flying: () => this.flying, inGame: () => true, store: (p) => { this.saved = p; },
    };
    this.input = new Input({ ...structuredClone(CONTROLS_DEFAULT), ...controls }, env);
  }
  step(seconds = 0.016, dt = 0.016) {
    let f = this.input.poll(0);
    const actions: string[] = [...f.actions];
    for (let s = 0; s < seconds - 1e-9; s += dt) {
      this.t += dt * 1000;
      for (const p of this.pads) if (p) p.timestamp = this.t - 2;
      f = this.input.poll(dt);
      actions.push(...f.actions);
    }
    return { ...f, actions };
  }
  key(code: string, down: boolean, extra: object = {}): Event {
    const e = Object.assign(new Event(down ? 'keydown' : 'keyup', { cancelable: true }), { code, key: code, repeat: false, ctrlKey: false, metaKey: false, altKey: false, ...extra });
    this.target.dispatchEvent(e);
    return e;
  }
}

describe('axis maths', () => {
  const b = { index: 0, min: -0.8, center: 0.1, max: 0.9, invert: false };
  it('maps calibrated end points and centre, also when they are asymmetric', () => {
    expect(deflection(-0.8, b)).toBeCloseTo(-1);
    expect(deflection(0.1, b)).toBeCloseTo(0);
    expect(deflection(0.9, b)).toBeCloseTo(1);
    expect(deflection(0.5, b)).toBeCloseTo(0.5);
    expect(deflection(2, b)).toBe(1);
    expect(deflection(0.9, { ...b, invert: true })).toBeCloseTo(-1);
  });
  it('removes the deadband without a step and keeps full travel', () => {
    const d = { ...b, min: -1, center: 0, max: 1, deadband: 0.1 };
    expect(deflection(0.09, d)).toBe(0);
    expect(deflection(0.101, d)).toBeLessThan(0.01);
    expect(deflection(1, d)).toBe(1);
  });
  it('expo keeps the ends and is monotonic', () => {
    expect(expo(1, 0.7)).toBeCloseTo(1);
    expect(expo(-1, 0.7)).toBeCloseTo(-1);
    let last = -2;
    for (let v = -1; v <= 1; v += 0.05) { const e = expo(v, 1); expect(e).toBeGreaterThanOrEqual(last); last = e; }
  });
  it('throttle modes', () => {
    const t = { index: 0, min: -1, center: 0, max: 1, invert: false };
    expect(throttleValue(-0.995, { ...t, mode: 'full' }, 0.3)).toBe(0);
    expect(throttleValue(0.995, { ...t, mode: 'full' }, 0.3)).toBe(1);
    expect(throttleValue(0, { ...t, mode: 'full' }, 0.3)).toBeCloseTo(0.5);
    expect(throttleValue(-0.9, { ...t, mode: 'full', invert: true }, 0.3)).toBeGreaterThan(0.9);
    expect(throttleValue(-0.5, { ...t, mode: 'center_zero' }, 0.3)).toBe(0);
    expect(throttleValue(1, { ...t, mode: 'center_zero' }, 0.3)).toBe(1);
    expect(throttleValue(0, { ...t, mode: 'center_hover' }, 0.3)).toBeCloseTo(0.3);
    expect(throttleValue(-1, { ...t, mode: 'center_hover' }, 0.3)).toBe(0);
    expect(throttleValue(1, { ...t, mode: 'center_hover' }, 0.3)).toBe(1);
  });
  it('never returns NaN for missing or broken axes', () => {
    expect(throttleValue(0, { index: 0, min: 0, center: 0, max: 0, invert: false, mode: 'full' }, 0.3)).toBe(0);
    expect(deflection(0.5, { index: 0, min: 0, center: 0, max: 0, invert: false })).toBe(0);
  });
  it('switch thresholds have hysteresis', () => {
    const p = radio();
    const b2 = { kind: 'axis' as const, index: 4, range: [0.3, 1.1] as [number, number] };
    p.axes[4] = 0.31;
    expect(switchOn(p, b2, false)).toBe(false);
    p.axes[4] = 0.33;
    expect(switchOn(p, b2, false)).toBe(true);
    p.axes[4] = 0.28;
    expect(switchOn(p, b2, true)).toBe(true);
    p.axes[4] = 0.2;
    expect(switchOn(p, b2, true)).toBe(false);
  });
});

describe('device detection', () => {
  it('parses the id formats of the browsers', () => {
    expect(parseId(RADIO)).toEqual({ name: 'EdgeTX Radio Joystick', vendor: '1209', product: '4f54' });
    expect(parseId(PAD)).toMatchObject({ name: 'Game Controller', vendor: '045e' });
    expect(parseId('1209-4f54-EdgeTX Radio Joystick')).toEqual({ name: 'EdgeTX Radio Joystick', vendor: '1209', product: '4f54' });
    expect(parseId('45e-2ea-Pad')).toMatchObject({ vendor: '045e', product: '02ea' });
    expect(parseId('xinput')).toMatchObject({ name: 'xinput', vendor: '' });
  });
  it('tells radios from pads', () => {
    expect(deviceType(radio())).toBe('radio');
    expect(deviceType(gamepad())).toBe('gamepad');
    expect(deviceType(new FakePad('Unknown (Vendor: aaaa Product: bbbb)', 0, new Array(8).fill(0), 24))).toBe('radio');
    expect(deviceType(new FakePad('OpenTX radio (STANDARD GAMEPAD Vendor: 0483 Product: 5710)', 0, [0, 0, 0, 0], 4, 'standard'))).toBe('radio');
    expect(deviceType(new FakePad('054c-0ce6-Wireless Controller', 0, new Array(8).fill(0), 13))).toBe('gamepad');
  });
  it('asks for the setup of radios, flight sticks and unknown pads until they are calibrated, never of a standard pad', () => {
    const stick = new FakePad('Thrustmaster SOL-R2 (Vendor: 044f Product: 0422)', 0, [0, 0, 0], 16);
    expect(needsSetup(describeDevice(radio(), RADIO, undefined))).toBe(true);
    expect(needsSetup(describeDevice(stick, stick.id, undefined))).toBe(true);
    expect(needsSetup(describeDevice(new FakePad('054c-0ce6-Wireless Controller', 0, new Array(8).fill(0), 13), 'ds', undefined))).toBe(true);
    expect(needsSetup(describeDevice(gamepad(), PAD, undefined))).toBe(false);
    expect(needsSetup(describeDevice(radio(), RADIO, defaultProfile(radio())))).toBe(false);
  });
  it('guesses AETR and recognises TAER by the resting throttle', () => {
    const aetr = defaultProfile(radio());
    expect([aetr.axes.roll.index, aetr.axes.pitch.index, aetr.axes.throttle.index, aetr.axes.yaw.index]).toEqual([0, 1, 2, 3]);
    const taer = defaultProfile(radio([-1, 0, 0, 0, -1, -1, 0, 0]));
    expect([taer.axes.throttle.index, taer.axes.roll.index, taer.axes.pitch.index, taer.axes.yaw.index]).toEqual([0, 1, 2, 3]);
    // Nothing clear at rest: stay with AETR.
    expect(defaultProfile(radio([0, 0, 0, 0, 0, 0, 0, 0])).axes.throttle.index).toBe(2);
  });
  it('trigger throttle layout reads an analog button', () => {
    const p = gamepad();
    const prof = withThrottleOn(defaultProfile(p), 'right_trigger');
    const rig = new Rig([p], { profiles: [prof] });
    rig.step(0.3);
    p.buttons[7] = { pressed: true, value: 1 };
    expect(rig.step(0.1).throttle).toBe(1);
    p.buttons[7] = { pressed: false, value: 0 };
    expect(rig.step(0.1).throttle).toBe(0);
  });
});

describe('radio', () => {
  let p: FakePad, rig: Rig;
  beforeEach(() => { p = radio(); rig = new Rig([p]); });

  it('delivers calibrated sticks in pilot axes', () => {
    p.axes = [1, 0.5, 1, -1, -1, -1, 0, 0];
    const f = rig.step();
    expect(f.source).toBe('radio');
    expect(f.roll).toBeCloseTo(1);
    expect(f.pitch).toBeCloseTo(0.5, 1);
    expect(f.yaw).toBeCloseTo(-1);
    expect(f.throttle).toBe(1);
  });
  it('arms and disarms with the switch, throttle low required', () => {
    rig.step(0.2);
    p.axes[4] = 1;
    expect(rig.step(0.2).arm).toBe(true);
    p.axes[2] = 1;
    expect(rig.step(0.2)).toMatchObject({ arm: true, throttle: 1 });
    p.axes[4] = -1;
    expect(rig.step(0.1).arm).toBe(false);
    p.axes[4] = 1;
    expect(rig.step(0.2).arm).toBe(false);
    expect(rig.input.armBlock.value).toBe('throttle');
    p.axes[2] = -1;
    rig.step(0.2);
    // Lowering the throttle is not enough, the switch has to be cycled.
    expect(rig.step(0.1).arm).toBe(false);
    expect(rig.input.armBlock.value).toBe('switch');
    p.axes[4] = -1; rig.step(0.1);
    p.axes[4] = 1;
    expect(rig.step(0.1).arm).toBe(true);
    expect(rig.input.armBlock.value).toBe(null);
  });
  it('gives a fresh arm edge after a reset while the switch stays on', () => {
    rig.step(0.2); p.axes[4] = 1; rig.step(0.2);
    bus.emit('drone:reset');
    expect(rig.step(0.05).arm).toBe(false);
    expect(rig.step(0.2).arm).toBe(true);
    // With open throttle after a reset it waits for the throttle, but not for the switch.
    p.axes[2] = 0.5; rig.step(0.1);
    bus.emit('drone:reset');
    expect(rig.step(0.3).arm).toBe(false);
    p.axes[2] = -1;
    expect(rig.step(0.1).arm).toBe(true);
  });
  it('does not arm from a switch that was on when the radio connected and calibrated', () => {
    const profile = defaultProfile(p);
    p.axes[4] = 1;
    const r2 = new Rig([p], { profiles: [profile] });
    // The very first session counts as a reset only through the bus.
    expect(r2.step(0.3).arm).toBe(false);
    expect(r2.input.armBlock.value).toBe('switch');
    p.axes[4] = -1; r2.step(0.1); p.axes[4] = 1;
    expect(r2.step(0.1).arm).toBe(true);
  });
  it('arms automatically when the radio has no working arm switch', () => {
    expect(rig.step(0.3).arm).toBe(true);
    const manual = new Rig([radio()], { auto_arm: false });
    expect(manual.step(0.5).arm).toBe(false);
  });
  it('waits for the hand of the pilot in the lesson about arming, also right after a reset', () => {
    rig.step(0.3);
    bus.emit('drone:reset'); rig.input.disarm();
    expect(rig.step(1).arm).toBe(false);
    rig.input.trigger('arm_toggle');
    expect(rig.step(0.2).arm).toBe(true);
    // A switch that is on already does not count, it has to go off and on
    const q = radio(), r2 = new Rig([q]);
    q.axes[4] = -1; r2.step(0.1); q.axes[4] = 1; expect(r2.step(0.3).arm).toBe(true);
    bus.emit('drone:reset'); r2.input.disarm();
    expect(r2.step(1).arm).toBe(false);
    q.axes[4] = -1; r2.step(0.1); q.axes[4] = 1;
    expect(r2.step(0.3).arm).toBe(true);
  });
  it('stays off after the flight controller disarmed, until the switch is cycled', () => {
    rig.step(0.2); p.axes[4] = 1; rig.step(0.3);
    bus.emit('drone:disarm');
    expect(rig.step(0.3).arm).toBe(false);
    p.axes[4] = -1; rig.step(0.1); p.axes[4] = 1;
    expect(rig.step(0.2).arm).toBe(true);
  });
  it('three position mode switch', () => {
    const profile = defaultProfile(p);
    profile.switches.mode_angle = { kind: 'axis', index: 5, range: [-0.22, 0.22] };
    profile.switches.mode_horizon = { kind: 'axis', index: 5, range: [0.75, 1.1] };
    const r2 = new Rig([p], { profiles: [profile] });
    expect(r2.step(0.1).mode).toBe(0);
    p.axes[5] = 0;
    expect(r2.step(0.1).mode).toBe(1);
    p.axes[5] = 1;
    expect(r2.step(0.1).mode).toBe(2);
    p.axes[5] = -1;
    expect(r2.step(0.1).mode).toBe(0);
  });
  it('turtle switch follows its changes and is cleared by a reset', () => {
    const profile = defaultProfile(p);
    profile.switches.turtle = { kind: 'axis', index: 6, range: [0.3, 1.1] };
    const r2 = new Rig([p], { profiles: [profile] });
    r2.step(0.1); p.axes[6] = 1;
    expect(r2.step(0.1).turtle).toBe(true);
    bus.emit('drone:reset');
    expect(r2.step(0.2).turtle).toBe(false);
    p.axes[6] = -1; r2.step(0.1); p.axes[6] = 1;
    expect(r2.step(0.1).turtle).toBe(true);
  });
  it('finds the profile of the same radio in another browser', () => {
    const profile = { ...defaultProfile(p), id: '1209-4f54-EdgeTX Radio Joystick', name: 'Mine' };
    const r2 = new Rig([p], { profiles: [profile] });
    expect(r2.input.devices()[0]).toMatchObject({ calibrated: true, name: 'Mine' });
  });
});

describe('hot plug', () => {
  it('reports the loss, pauses once and takes the radio back', () => {
    const p = radio();
    const rig = new Rig([p]);
    p.axes[0] = 0.5;
    rig.step(0.1);
    expect(rig.input.activeDevice.value.source).toBe('radio');
    rig.pads = [null];
    const f = rig.step(0.05);
    expect(f.actions).toEqual(['pause']);
    expect(f).toMatchObject({ source: 'none', roll: 0, throttle: 0 });
    expect(rig.input.lost.value?.id).toBe(RADIO);
    expect(rig.input.devices()).toHaveLength(0);
    rig.pads = [p];
    expect(rig.step(0.05).source).toBe('radio');
    expect(rig.input.lost.value).toBe(null);
  });
  it('gives two identical controllers different keys', () => {
    const rig = new Rig([radio(), new FakePad(RADIO, 1, [0, 0, -1, 0, -1], 8)]);
    expect(new Set(rig.input.devices().map((d) => d.key)).size).toBe(2);
  });
  it('the last moved device flies', () => {
    const r = radio(), g = new FakePad(PAD, 1, [0, 0, 0, 0], 17, 'standard');
    const rig = new Rig([r, g]);
    expect(rig.step(0.05).source).toBe('radio');
    g.axes[2] = 0.8;
    expect(rig.step(0.05).source).toBe('gamepad');
    r.axes[0] = -0.7;
    expect(rig.step(0.05).source).toBe('radio');
  });
});

describe('game pad', () => {
  let p: FakePad, rig: Rig;
  beforeEach(() => { p = gamepad(); rig = new Rig([p]); });

  it('does not fly while it steers the pause menu', () => {
    p.axes[2] = 0.5; rig.step(0.3); p.axes[2] = 0;
    expect(rig.step(0.3).arm).toBe(true);
    rig.flying = false; rig.step(0.1);
    // A chooses, B goes back, the shoulder buttons change tabs: none of it may reach the drone.
    for (const i of [0, 1, 2, 4, 13]) { p.press(i); expect(rig.step(0.1).actions).toEqual([]); p.press(i, false); rig.step(0.1); }
    p.press(9); expect(rig.step(0.1).actions).toEqual(['pause']); p.press(9, false); rig.step(0.1);
    // The menu saw the press first and is closed when the flight reads the pad.
    p.press(0); rig.flying = true;
    expect(rig.step(0.2)).toMatchObject({ arm: true, turtle: false, launch: false, mode: 0, actions: [] });
    p.press(0, false); rig.step(0.1);
    p.press(0);
    expect(rig.step(0.1)).toMatchObject({ arm: false, actions: ['arm_toggle'] });
  });

  it('maps mode 2 sticks: up is throttle and nose down', () => {
    rig.step(0.3);
    p.axes = [0, -1, 0, -1];
    expect(rig.step(0.1)).toMatchObject({ throttle: 1, pitch: 1 });
    p.axes = [0, 1, 1, 1];
    expect(rig.step(0.1)).toMatchObject({ throttle: 0, pitch: -1, roll: 1 });
  });
  it('buttons fire once per press and ignore bounce', () => {
    rig.step(0.3);
    p.press(3);
    expect(rig.step(0.016).actions).toEqual(['camera']);
    expect(rig.step(0.2).actions).toEqual([]);
    p.press(3, false); rig.step(0.005, 0.005);
    p.press(3); // bounce 5 ms after the release
    expect(rig.step(0.01, 0.005).actions).toEqual([]);
    p.press(3, false); rig.step(0.2);
    p.press(3);
    expect(rig.step(0.016).actions).toEqual(['camera']);
  });
  it('arms by itself with the stick at rest, holds the throttle closed for the arm edge', () => {
    p.axes[1] = -1;
    // Thrust demanded from the first frame: refused until the stick was released.
    expect(rig.step(0.3).arm).toBe(false);
    p.axes[1] = 0;
    expect(rig.step(0.05).arm).toBe(true);
  });
  it('after a crash it needs a new throttle movement', () => {
    rig.step(0.3); p.axes[1] = -0.8; rig.step(0.3);
    bus.emit('drone:disarm');
    expect(rig.step(0.3).arm).toBe(false);
    p.axes[1] = 0;
    expect(rig.step(0.3).arm).toBe(false);
    p.axes[1] = -0.8;
    const f = rig.step(0.016);
    expect(f).toMatchObject({ arm: true, throttle: 0 });
    expect(rig.step(0.2).throttle).toBeGreaterThan(0.5);
  });
  it('manual disarm wins over auto arm until the reset', () => {
    rig.step(0.3);
    p.press(0);
    expect(rig.step(0.05)).toMatchObject({ arm: false, actions: ['arm_toggle'] });
    p.press(0, false);
    expect(rig.step(0.5).arm).toBe(false);
    bus.emit('drone:reset');
    expect(rig.step(0.5).arm).toBe(true);
  });
  it('hover mode is closed until the stick moves, then rests at hover', () => {
    const prof = defaultProfile(p);
    prof.axes.throttle.mode = 'center_hover';
    const r2 = new Rig([p], { profiles: [prof] });
    r2.input.hoverThrottle = 0.4;
    expect(r2.step(0.3)).toMatchObject({ arm: true, throttle: 0 });
    p.axes[1] = -0.5;
    expect(r2.step(0.1).throttle).toBeGreaterThan(0.45);
    p.axes[1] = 0;
    expect(r2.step(0.1).throttle).toBeCloseTo(0.4);
  });
  it('hover mode: the arm button stops the motors and starts them again with the stick at rest', () => {
    const prof = defaultProfile(p);
    prof.axes.throttle.mode = 'center_hover';
    const r2 = new Rig([p], { profiles: [prof] });
    r2.input.hoverThrottle = 0.4;
    const press = (): boolean => { p.press(0); r2.step(0.1); p.press(0, false); return r2.step(0.3).arm; };
    r2.step(0.3);
    p.axes[1] = -0.5; r2.step(0.1); p.axes[1] = 0; r2.step(0.1);
    expect(press()).toBe(false);
    expect(press()).toBe(true);
    expect(r2.step(0.3).throttle).toBe(0);
    // without motors the stick is still shown, and an open one keeps them off
    expect(press()).toBe(false);
    p.axes[1] = -1;
    expect(r2.step(0.1).throttle).toBeCloseTo(1);
    expect(press()).toBe(false);
  });
  it('a card that waits takes the arm button, the motors go on', () => {
    rig.step(0.3);
    let closed = 0;
    rig.input.confirm = () => { closed++; return true; };
    p.press(0); expect(rig.step(0.1).arm).toBe(true); p.press(0, false); rig.step(0.1);
    expect(closed).toBe(1);
    rig.input.confirm = () => false;
    p.press(0); expect(rig.step(0.1).arm).toBe(false);
  });
  it('turtle button runs the disarm and arm sequence', () => {
    rig.step(0.3);
    p.press(2); const on = rig.step(0.016); p.press(2, false);
    expect(on).toMatchObject({ turtle: true, arm: false });
    expect(rig.step(0.2)).toMatchObject({ turtle: true, arm: true });
    p.press(2); expect(rig.step(0.016)).toMatchObject({ turtle: false, arm: false }); p.press(2, false);
    expect(rig.step(0.2)).toMatchObject({ turtle: false, arm: true });
  });
  it('rumbles on a crash', () => {
    rig.step(0.05);
    bus.emit('drone:crash', { pos: [0, 0, 0], impulse: 1, speed: 12 });
    expect(p.rumbles).toBe(1);
    // the knocks behind it do not cut it short, lying upside down is no hit at all
    bus.emit('drone:contact', { pos: [0, 0, 0], normal: [0, 1, 0], impulse: 0.5, speed: 1.5, material: 0 });
    rig.step(1);
    bus.emit('drone:crash', { pos: [0, 0, 0], impulse: 0, speed: 0 });
    expect(p.rumbles).toBe(1);
  });
});

describe('keyboard', () => {
  it('ramps the sticks and springs back', () => {
    const rig = new Rig();
    rig.key('ArrowRight', true);
    const tap = rig.step(0.05).roll;
    expect(tap).toBeGreaterThan(0.02);
    expect(tap).toBeLessThan(0.25);
    const held = rig.step(0.6).roll;
    expect(held).toBeGreaterThan(0.5);
    expect(held).toBeLessThan(0.8);
    rig.key('ShiftLeft', true, { key: 'Shift' });
    expect(rig.step(0.3).roll).toBeCloseTo(1);
    rig.key('ShiftLeft', false, { key: 'Shift' });
    rig.key('ArrowRight', false);
    expect(rig.step(0.4).roll).toBe(0);
  });
  it('feels the same at every frame rate', () => {
    const run = (dt: number): number => { const k = new KeySticks(); for (let t = 0; t < 0.3 - 1e-9; t += dt) k.update(dt, new Set(['roll_right', 'throttle_up']), 1, false, 0.3); return k.roll + k.throttle; };
    expect(run(1 / 30)).toBeCloseTo(run(1 / 240), 1);
  });
  it('throttle stays where it is released', () => {
    const rig = new Rig();
    rig.step(0.3);
    rig.key('KeyW', true); rig.step(0.5); rig.key('KeyW', false);
    const a = rig.step(0.05).throttle, b = rig.step(0.5).throttle;
    expect(a).toBeGreaterThan(0.2);
    expect(Math.abs(a - b)).toBeLessThan(0.08);
    rig.key('KeyS', true);
    expect(rig.step(0.6).throttle).toBe(0);
  });
  it('in Angle the throttle of the keyboard returns to hover, closes on the ground, and Shift still gives all of it', () => {
    const rig = new Rig();
    rig.input.hoverThrottle = 0.4;
    rig.input.assist = 'ground';
    rig.step(0.3);
    rig.key('KeyW', true);
    expect(rig.step(0.9).throttle).toBeCloseTo(0.496, 2); // lifts off, but not like a rocket
    rig.input.assist = 'air';
    rig.key('KeyW', false);
    expect(rig.step(0.6).throttle).toBeCloseTo(0.4, 2);
    rig.input.climb = 1;
    expect(rig.step(0.6).throttle).toBeCloseTo(0.32, 2); // takes the climb out
    rig.key('KeyS', true);
    expect(rig.step(0.6).throttle).toBeCloseTo(0.3, 2); // sinks with the motors on
    rig.input.assist = 'ground';
    expect(rig.step(0.6).throttle).toBe(0);
    rig.key('KeyS', false);
    expect(rig.step(0.6).throttle).toBe(0);
    rig.key('ShiftLeft', true, { key: 'Shift' }); rig.key('KeyW', true);
    expect(rig.step(0.8).throttle).toBe(1);
  });
  it('in Angle S sinks at a steady speed, a leaning drone gets more, and a drone that hangs in the air is taken over at hover', () => {
    const rig = new Rig();
    rig.input.hoverThrottle = 0.4;
    rig.step(0.3);
    rig.input.assist = 'held';
    expect(rig.step(0.2).throttle).toBe(0);
    rig.key('KeyW', true);
    expect(rig.step(0.05).throttle).toBeCloseTo(0.4, 2);
    rig.key('KeyW', false);
    rig.input.assist = 'air';
    rig.key('KeyS', true);
    expect(rig.step(0.5).throttle).toBeCloseTo(0.3, 2);
    rig.input.climb = -2;
    expect(rig.step(0.3).throttle).toBeGreaterThan(0.38);
    rig.key('KeyS', false);
    rig.input.climb = 0; rig.input.lean = 1.3;
    expect(rig.step(0.6).throttle).toBeCloseTo(0.52, 2);
  });
  it('actions, mode cycling and key repeat', () => {
    const rig = new Rig();
    rig.step(0.3);
    rig.key('KeyC', true); rig.key('KeyC', true, { repeat: true });
    expect(rig.step().actions).toEqual(['camera']);
    rig.key('KeyM', true); rig.key('KeyM', false);
    expect(rig.step()).toMatchObject({ mode: 1, actions: ['mode'] });
    rig.key('KeyM', true); rig.key('KeyM', false); rig.step();
    rig.key('KeyM', true); rig.key('KeyM', false);
    expect(rig.step().mode).toBe(0);
  });
  it('leaves keys alone in menus, only pause works while paused', () => {
    const rig = new Rig();
    rig.flying = false;
    expect(rig.key('Space', true).defaultPrevented).toBe(false);
    rig.key('KeyR', true);
    rig.key('Escape', true);
    expect(rig.step().actions).toEqual(['pause']);
    rig.flying = true;
    rig.key('KeyR', false);
    expect(rig.key('KeyR', true).defaultPrevented).toBe(true);
    expect(rig.key('KeyR', true, { ctrlKey: true }).defaultPrevented).toBe(false);
  });
  it('releases everything when the window loses the focus', () => {
    const rig = new Rig();
    rig.key('ArrowLeft', true); rig.step(0.3);
    rig.target.dispatchEvent(new Event('blur'));
    expect(rig.step(0.5).roll).toBe(0);
  });
  it('learns a key', async () => {
    const rig = new Rig();
    const learn = rig.input.learnKey();
    rig.key('KeyJ', true);
    expect(await learn.result).toBe('KeyJ');
    const no = rig.input.learnKey();
    rig.key('Escape', true);
    expect(await no.result).toBe(null);
  });
  it('keys do not steal the sticks from a radio in use', () => {
    const p = radio();
    const rig = new Rig([p]);
    p.axes[0] = 0.4; rig.step(0.1);
    rig.key('KeyW', true); rig.key('KeyW', false);
    expect(rig.step(0.1).source).toBe('radio');
    rig.step(2.5);
    rig.key('KeyW', true);
    expect(rig.step(0.1).source).toBe('keyboard');
  });
});

/** Moves the axes of a fake controller linearly, like a hand does. */
function mover(p: FakePad, tick: (dt: number) => void) {
  return (target: Partial<Record<number, number>>, seconds: number): void => {
    const n = Math.max(1, Math.round(seconds / 0.01));
    const from = [...p.axes];
    for (let i = 1; i <= n; i++) {
      for (const [k, v] of Object.entries(target)) p.axes[+k] = from[+k] + ((v as number) - from[+k]) * (i / n);
      tick(0.01);
    }
  };
}

describe('calibration', () => {
  // A TAER radio with a reversed pitch channel, trimmed centres and short travel.
  const RAW = { thr: 0, roll: 1, pitch: 2, yaw: 3 };
  function wizard(p: FakePad) {
    const done: ControllerProfile[] = [];
    const w = new CalibrationWizard(p, defaultProfile(p), (x) => done.push(x));
    return { w, done, move: mover(p, (dt) => w.tick(p, dt)), step: () => w.state.value.step };
  }
  it('walks through all steps of a radio', async () => {
    const p = radio([0.02, 0.05, -0.04, 0, -1, -1, -1, 0]);
    const { w, done, move, step } = wizard(p);
    expect(step()).toBe('center');
    move({}, 1.5);
    expect(step()).toBe('range');
    for (let i = 0; i < 3; i++) {
      move({ 0: 0.9, 1: 0.85, 2: 0.9, 3: 0.95 }, 0.4);
      move({ 0: -0.9, 1: -0.95, 2: -0.9, 3: -0.92 }, 0.4);
      if (i === 0) expect(w.state.value.canNext).toBe(true);
    }
    move({ 0: -0.9, 1: 0.05, 2: -0.04, 3: 0 }, 0.3);
    move({}, 0.6);
    expect(step()).toBe('throttle');
    move({}, 0.7);
    move({ 0: 0.9 }, 0.4); move({}, 0.3);
    expect(step()).toBe('yaw');
    expect(w.state.value.profile.axes.throttle).toMatchObject({ index: RAW.thr, invert: false, mode: 'full' });
    move({ 3: 0.95 }, 0.3); move({}, 0.3);
    expect(step()).toBe('pitch');
    move({ 3: 0 }, 0.3);
    move({ 2: -0.9 }, 0.3); move({}, 0.3);
    expect(step()).toBe('roll');
    move({ 2: -0.04 }, 0.3);
    move({ 1: 0.85 }, 0.3); move({}, 0.3);
    expect(step()).toBe('arm');
    move({ 1: 0.05 }, 0.3);
    p.axes[4] = 1; move({}, 0.5);
    expect(step()).toBe('angle');
    move({}, 0.3);
    p.axes[5] = 0; move({}, 0.5);
    expect(step()).toBe('horizon');
    move({}, 0.3); p.axes[5] = 1; move({}, 0.5);
    expect(step()).toBe('turtle');
    w.skip();
    expect(step()).toBe('check');
    move({}, 0.7);
    expect(w.state.value.note?.en).toContain('throttle');
    move({ 0: -0.9 }, 0.3); move({}, 0.2);
    expect(w.state.value.note?.en).toContain('arm');
    expect(w.state.value.canNext).toBe(false);
    p.axes[4] = -1; move({}, 0.7);
    w.next();
    expect(step()).toBe('done');
    const r = (await w.result)!;
    expect(done).toHaveLength(1);
    expect(r.axes.roll).toMatchObject({ index: RAW.roll, invert: false, min: -0.95, max: 0.85, center: 0.05 });
    expect(r.axes.pitch).toMatchObject({ index: RAW.pitch, invert: true });
    expect(r.axes.yaw.index).toBe(RAW.yaw);
    expect(r.switches.arm).toMatchObject({ kind: 'axis', index: 4 });
    expect(r.switches.mode_angle!.range![0]).toBeCloseTo(-0.22);
    expect(r.switches.mode_horizon!.range![1]).toBeGreaterThan(1);
    expect(r.switches.turtle).toBeUndefined();
  });
  it('understands a throttle that starts at the top', () => {
    const p = radio([0, 0, 0, 0, -1, -1]);
    const { w, move, step } = wizard(p);
    move({}, 1.5);
    for (let i = 0; i < 3; i++) { move({ 0: 1, 1: 1, 2: 1, 3: 1 }, 0.3); move({ 0: -1, 1: -1, 2: -1, 3: -1 }, 0.3); }
    move({ 0: 0, 1: 0, 2: 1, 3: 0 }, 0.3); move({}, 0.6);
    expect(step()).toBe('throttle');
    move({}, 0.8);
    move({ 2: -1 }, 0.4); move({}, 0.8);
    expect(step()).toBe('throttle');
    move({ 2: 1 }, 0.4); move({}, 0.3);
    expect(step()).toBe('yaw');
    expect(w.state.value.profile.axes.throttle).toMatchObject({ index: 2, invert: false });
  });
  it('accepts a reversed throttle channel', () => {
    const p = radio([0, 0, 0, 0, -1, -1]);
    const { w, move, step } = wizard(p);
    move({}, 1.5);
    for (let i = 0; i < 3; i++) { move({ 0: 1, 1: 1, 2: 1, 3: 1 }, 0.3); move({ 0: -1, 1: -1, 2: -1, 3: -1 }, 0.3); }
    move({ 0: 0, 1: 0, 2: 1, 3: 0 }, 0.3); move({}, 1.4);
    move({ 2: -1 }, 0.4); move({}, 3);
    expect(step()).toBe('yaw');
    expect(w.state.value.profile.axes.throttle.invert).toBe(true);
  });
  it('refuses an axis that is already taken and diagonal moves', () => {
    const p = radio([0, 0, 0, 0, -1, -1]);
    const { w, move, step } = wizard(p);
    move({}, 1.5);
    for (let i = 0; i < 3; i++) { move({ 0: 1, 1: 1, 2: 1, 3: 1 }, 0.3); move({ 0: -1, 1: -1, 2: -1, 3: -1 }, 0.3); }
    move({ 0: 0, 1: 0, 3: 0 }, 0.3); move({}, 1.4);
    move({ 2: 1 }, 0.3); move({}, 0.3);
    expect(step()).toBe('yaw');
    move({ 3: 1, 0: 0.9 }, 0.3); move({}, 0.5);
    expect(step()).toBe('yaw');
    expect(w.state.value.note).not.toBe(null);
    move({ 0: 0 }, 0.2); move({}, 0.3);
    expect(step()).toBe('pitch');
    move({ 3: 0 }, 0.3); move({ 3: 1 }, 0.3); move({}, 0.4);
    expect(step()).toBe('pitch');
    expect(w.state.value.note?.en).toContain('already');
    w.back();
    expect(step()).toBe('yaw');
    move({ 3: 0 }, 0.3); move({ 3: 1 }, 0.3); move({}, 0.3);
    expect(step()).toBe('pitch');
    w.cancel();
    expect(step()).toBe('cancelled');
  });
  it('calibrates a pad with a momentary arm button', async () => {
    const p = gamepad();
    const { w, move, step } = wizard(p);
    move({}, 1.4);
    for (let i = 0; i < 3; i++) { move({ 0: 1, 1: 1, 2: 1, 3: 1 }, 0.3); move({ 0: -1, 1: -1, 2: -1, 3: -1 }, 0.3); }
    move({ 0: 0, 1: 0, 2: 0, 3: 0 }, 0.2); move({}, 0.6);
    expect(step()).toBe('throttle');
    move({}, 0.4); move({ 1: -1 }, 0.2); move({}, 0.3);
    expect(w.state.value.profile.axes.throttle).toMatchObject({ index: 1, invert: true, mode: 'center_zero' });
    move({ 1: 0 }, 0.2); move({ 0: 1 }, 0.2); move({}, 0.3);
    move({ 0: 0 }, 0.2); move({ 3: -1 }, 0.2); move({}, 0.3);
    move({ 3: 0 }, 0.2); move({ 2: 1 }, 0.2); move({}, 0.3);
    move({ 2: 0 }, 0.2);
    expect(step()).toBe('arm');
    move({}, 0.3);
    p.press(3); move({}, 0.1); p.press(3, false); move({}, 0.1);
    expect(step()).toBe('angle');
    w.skip(); w.skip(); w.skip();
    move({}, 0.6); w.next();
    const r = (await w.result)!;
    expect(r.switches.arm_toggle).toEqual({ kind: 'button', index: 3 });
    // Button 3 was the camera in the default layout.
    expect(r.switches.camera).toBeUndefined();
    expect(r.switches.pause).toBeDefined();
  });
  it('is driven by poll and stores the profile through the settings', () => {
    const p = radio();
    const rig = new Rig([p]);
    const cal = rig.input.startCalibration();
    rig.step(1.5);
    expect(cal.state.value.step).toBe('range');
    const profile = defaultProfile(p);
    rig.input.saveProfile(profile);
    expect(rig.saved).toHaveLength(1);
    expect(rig.input.devices()[0].calibrated).toBe(true);
    rig.input.resetProfile(p.id);
    expect(rig.saved).toHaveLength(0);
    // Unplugging ends the wizard.
    rig.pads = [null];
    rig.step(0.05);
    expect(cal.state.value.step).toBe('cancelled');
  });
  it('previews the new profile while the result is checked, and a second start replaces the first', () => {
    const p = radio();
    const rig = new Rig([p]);
    const first = rig.input.startCalibration();
    const cal = rig.input.startCalibration();
    expect(first.state.value.step).toBe('cancelled');
    // Roll on channel 5 instead of 1, the guess would not know that.
    const profile = cal.state.value.profile;
    p.axes[0] = 0; p.axes[4] = 1;
    rig.step(0.05);
    expect(rig.input.preview()!.roll).toBeCloseTo(0, 1);
    const wizard = cal as CalibrationWizard;
    Object.assign(wizard.state as { value: unknown }, { value: { ...cal.state.value, step: 'check', profile: { ...profile, axes: { ...profile.axes, roll: { ...profile.axes.roll, index: 4 } } } } });
    expect(rig.input.preview()!.roll).toBeCloseTo(1, 1);
  });
  it('throws without a controller', () => { expect(() => new Rig().input.startCalibration()).toThrow(); });
});

describe('switch learning', () => {
  it('tells momentary buttons, latching buttons and channel positions apart', () => {
    const run = (setup: (p: FakePad, tick: (s: number) => unknown) => void) => {
      const p = radio();
      const w = new SwitchWatcher(new Set([0, 1, 2, 3]));
      let found: unknown = null;
      setup(p, (s) => { for (let t = 0; t < s && !found; t += 0.01) found = w.tick(p, 0.01); return found; });
      return found;
    };
    expect(run((p, tick) => { tick(0.3); p.press(5); tick(0.1); p.press(5, false); tick(0.1); })).toEqual({ kind: 'button', index: 5, toggle: true });
    expect(run((p, tick) => { tick(0.3); p.press(6); tick(1); })).toEqual({ kind: 'button', index: 6 });
    expect(run((p, tick) => { tick(0.3); p.axes[5] = 0.02; tick(0.5); })).toEqual({ kind: 'axis', index: 5, range: [-0.2, 0.24] });
    // Sticks are ignored.
    expect(run((p, tick) => { tick(0.3); p.axes[0] = 1; tick(0.5); })).toBe(null);
  });
  it('binds an action and frees the button from its old one', async () => {
    const p = gamepad();
    const rig = new Rig([p]);
    const learn = rig.input.learnSwitch('photo');
    rig.step(0.3);
    p.press(1); rig.step(0.05); p.press(1, false); rig.step(0.05);
    expect(await learn.result).toEqual({ kind: 'button', index: 1 });
    expect(rig.saved[0].switches.reset).toBeUndefined();
    expect(rig.saved[0].switches.photo).toEqual({ kind: 'button', index: 1 });
    rig.step(0.2);
    p.press(1);
    expect(rig.step(0.05).actions).toEqual(['photo']);
  });
});

describe('sessions', () => {
  it('starts every session disarmed with neutral keys', () => {
    const rig = new Rig();
    rig.step(0.3); rig.key('KeyW', true); rig.step(0.4); rig.key('KeyW', false);
    expect(rig.step().throttle).toBeGreaterThan(0.1);
    bus.emit('session:start', {} as SessionRequest);
    expect(rig.step(0.01)).toMatchObject({ arm: false, throttle: 0 });
  });
  it('poll does not allocate a new frame', () => {
    const rig = new Rig();
    expect(rig.input.poll(0.01)).toBe(rig.input.poll(0.01));
  });
});
