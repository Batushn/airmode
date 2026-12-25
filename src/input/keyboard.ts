// Keys and mouse -> virtual sticks that move like a thumb on a gimbal, not like a switch.
import { clamp, expo } from './axis';

export type StickCommand = 'throttle_up' | 'throttle_down' | 'yaw_left' | 'yaw_right' | 'pitch_forward' | 'pitch_back' | 'roll_left' | 'roll_right';
export const STICK_COMMANDS: ReadonlySet<string> = new Set<StickCommand>(['throttle_up', 'throttle_down', 'yaw_left', 'yaw_right', 'pitch_forward', 'pitch_back', 'roll_left', 'roll_right']);

/** Integration step. Fixed, so that the sticks feel the same at 30 and at 240 fps. */
const STEP = 0.002;
/** Stick travel per second: a tap gives a small correction, holding the key speeds the stick up. */
const RATE_START = 2.6;
const RATE_HOLD = 6.5;
const RATE_TIME = 0.22;
/** The spring back to the centre and a change of direction are faster than the way out, as on a real gimbal. */
const RATE_BACK = 9;
/** Deflection reached without the full-stick modifier. */
const REACH = 0.72;

class SpringAxis {
  pos = 0;
  private held = 0;
  step(dir: number, reach: number, speed: number, dt: number): void {
    if (dir === 0) {
      this.held = 0;
      const d = RATE_BACK * speed * (0.35 + Math.abs(this.pos)) * dt;
      this.pos = Math.abs(this.pos) <= d ? 0 : this.pos - Math.sign(this.pos) * d;
      return;
    }
    this.held = this.pos * dir < 0 ? 0 : this.held + dt;
    const rate = this.pos * dir < 0 ? RATE_BACK * 1.4 : RATE_START + (RATE_HOLD - RATE_START) * Math.min(1, this.held / RATE_TIME);
    const next = this.pos + dir * rate * speed * dt;
    // Leaving the modifier key must let the stick glide back to its normal reach instead of jumping there.
    this.pos = next * dir > reach ? (this.pos * dir > reach ? this.pos - dir * RATE_BACK * speed * dt * 0.5 : dir * reach) : next;
  }
}

/** Throttle around the hover point in Angle, as shares of it: how far a key pushes at first without the full-stick modifier. */
const HOVER_UP = 1.24;
const HOVER_DOWN = 0.75;
/** Seconds a key is held before it goes further, and how fast it does then. */
const HOVER_HOLD = 1.2;
const HOVER_MORE = 0.5;
/** A released key takes the climb out as a thumb would: this share of the hover throttle per m/s, and never more than HOVER_CATCH_MAX. */
const HOVER_CATCH = 0.2;
const HOVER_CATCH_MAX = 0.3;
/** The keys ask for a speed up or down in m/s, not for thrust all the time: that would end as a rocket or as a fall. It is lower close to the ground, and beyond it this share of the hover throttle per m/s is taken back. */
const CLIMB = 1.8;
const CLIMB_LOW = 1;
const SINK = 1.1;
const SINK_LOW = 0.6;
/** How much more it is when the key stays down. */
const SPEED_MORE = 4;
const SPEED_BRAKE = 0.3;
/** m/s over that speed at which the extra throttle of a key that stays down is gone. */
const MORE_FADE = 4;
/**
 * Help for the keyboard throttle: none, or that of Angle mode on the ground, in the air and `low`, where the key for down is a landing. `held`: the drone hangs in the air until the pilot takes over. A key has
 * no position to start from, so it takes over at hover, in every mode.
 */
export type ThrottleAssist = 'off' | 'ground' | 'low' | 'air' | 'held';

/**
 * Keyboard pilot. Roll, pitch and yaw spring back. The throttle stays where it was left, as on a radio. In Angle mode, which is for the first
 * flights, it springs back to the hover point instead and catches the drone: a key has no feeling for the few millimetres that a hover takes.
 */
export class KeySticks {
  roll = 0; pitch = 0; yaw = 0; throttle = 0;
  private readonly r = new SpringAxis();
  private readonly p = new SpringAxis();
  private readonly y = new SpringAxis();
  private thrHeld = 0;
  private thrDir = 0;
  private rest = 0;

  /**
   * @param rate settings.controls.keyboard_rate: scales both how far and how fast the sticks go
   * @param full modifier key for full deflection (flips and rolls)
   * @param hover throttle that keeps the drone in the air; the throttle eases towards it when it was released close by
   * @param climb climb speed in m/s, for the assist in the air
   */
  update(dt: number, down: ReadonlySet<string>, rate: number, full: boolean, hover: number, assist: ThrottleAssist = 'off', climb = 0): void {
    const reach = full ? 1 : clamp(REACH * rate, 0.2, 1);
    const speed = clamp(rate, 0.3, 2);
    const dir = (plus: StickCommand, minus: StickCommand): number => (down.has(plus) ? 1 : 0) - (down.has(minus) ? 1 : 0);
    const roll = dir('roll_right', 'roll_left'), pitch = dir('pitch_forward', 'pitch_back'), yaw = dir('yaw_right', 'yaw_left'), thr = dir('throttle_up', 'throttle_down');
    this.rest += Math.min(dt, 0.1);
    while (this.rest >= STEP) {
      this.rest -= STEP;
      this.r.step(roll, reach, speed, STEP);
      this.p.step(pitch, reach, speed, STEP);
      this.y.step(yaw, reach, speed, STEP);
      if (assist === 'held' && thr > 0) this.throttle = Math.max(this.throttle, hover);
      else if (assist === 'off' || assist === 'held' || full) this.stepThrottle(thr, speed, hover); else this.hoverThrottle(thr, speed, hover, assist, climb);
    }
    this.roll = expo(this.r.pos, 0.3);
    this.pitch = expo(this.p.pos, 0.3);
    this.yaw = expo(this.y.pos, 0.2);
  }

  private stepThrottle(dir: number, speed: number, hover: number): void {
    if (dir !== this.thrDir) { this.thrDir = dir; this.thrHeld = 0; }
    this.thrHeld += STEP;
    if (dir > 0) this.throttle += (0.45 + 1.5 * Math.min(1, this.thrHeld / 0.35)) * speed * STEP;
    else if (dir < 0) this.throttle -= (0.7 + 2.6 * Math.min(1, this.thrHeld / 0.3)) * speed * STEP;
    else if (Math.abs(this.throttle - hover) < 0.05) this.throttle += clamp(hover - this.throttle, -0.12 * STEP, 0.12 * STEP);
    this.throttle = clamp(this.throttle, 0, 1);
  }

  private hoverThrottle(dir: number, speed: number, hover: number, assist: ThrottleAssist, climb: number): void {
    if (dir !== this.thrDir) { this.thrDir = dir; this.thrHeld = 0; }
    this.thrHeld += STEP;
    const t = this.throttle, air = assist !== 'ground', low = assist === 'low', more = low && dir < 0 ? 0 : Math.max(0, this.thrHeld - HOVER_HOLD) * HOVER_MORE;
    if (dir > 0) {
      const over = Math.max(0, climb - (low ? CLIMB_LOW : CLIMB) - more * SPEED_MORE);
      const want = Math.min(1, hover * (HOVER_UP - Math.min(HOVER_UP - 1, over * SPEED_BRAKE)) + Math.min(1, more) * Math.max(0, 1 - over / MORE_FADE));
      this.throttle += clamp(want - t, -1.2 * speed * STEP, 1.2 * speed * STEP);
    }
    // In the air the motors keep pulling, on the ground the throttle closes
    else if (dir < 0 && air) {
      const want = hover * Math.min(1.15, Math.max(0.55, HOVER_DOWN - more) + Math.max(0, -climb - (low ? SINK_LOW : SINK) - more * SPEED_MORE) * SPEED_BRAKE);
      this.throttle += clamp(want - t, -(t < hover ? 1.2 : 2.4) * speed * STEP, 1.2 * speed * STEP);
    } else if (dir < 0) this.throttle = Math.max(0, t - 2.4 * speed * STEP);
    else if (air) {
      const rate = (Math.abs(climb) > 1 ? 1.2 : 0.6) * STEP;
      this.throttle += clamp(hover * (1 - clamp(climb * HOVER_CATCH, -HOVER_CATCH_MAX, HOVER_CATCH_MAX)) - t, -rate, rate);
    }
  }

  reset(): void {
    this.r.pos = this.p.pos = this.y.pos = 0;
    this.roll = this.pitch = this.yaw = this.throttle = 0;
    this.thrHeld = 0;
  }
}

/** Mouse as the right stick: movement pushes it, a soft spring brings it back. The wheel trims the throttle. */
export class MouseStick {
  roll = 0; pitch = 0; wheel = 0;
  private x = 0;
  private y = 0;

  move(dx: number, dy: number, sensitivity: number): void {
    const k = sensitivity / 260;
    this.x = clamp(this.x + dx * k, -1, 1);
    this.y = clamp(this.y - dy * k, -1, 1);
  }
  update(dt: number): void {
    const decay = Math.exp(-dt / 0.16);
    this.roll = expo(this.x, 0.25);
    this.pitch = expo(this.y, 0.25);
    this.x *= decay;
    this.y *= decay;
  }
  reset(): void { this.x = this.y = this.roll = this.pitch = this.wheel = 0; }
}
