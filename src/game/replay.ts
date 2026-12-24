// Plays a recording back: timeline, speed, cameras. It writes a state block like the simulator does, so rotors, sound and OSD work unchanged.
import { signal, type Signal } from '@preact/signals';
import { Quaternion } from 'three';
import type { ReplayCamera, ReplayControls } from '../core/app';
import type { Recording } from '../core/types';
import type { ISim } from '../sim/api';
import { INPUT_COUNT, I, P, S, STATE_COUNT } from '../sim/gen';
import { DEG, clamp, ease } from './maths';
import { Playback, makePose, type Pose } from './recording';

const G = 9.80665;
const inv = new Quaternion();

/** Rotor speed and thrust for a throttle position, sampled once from the thrust stand. */
export class RotorTable {
  private readonly rpm = new Float32Array(17);
  private readonly thrust = new Float32Array(17);
  readonly weight: number;
  constructor(sim: Pick<ISim, 'bench' | 'throttleCurve'>, params: Float32Array) {
    this.weight = params[P['veh.mass']] * G;
    const idle = params[P['fc.motor_idle']] / 100;
    for (let i = 0; i <= 16; i++) {
      const b = sim.bench(params, idle + (1 - idle) * clamp(sim.throttleCurve(params, i / 16), 0, 1), true);
      this.rpm[i] = b.rpm;
      this.thrust[i] = b.thrust_g * 1e-3 * G;
    }
  }
  private at(t: Float32Array, u: number): number { const x = clamp(u, 0, 1) * 16; const i = Math.min(15, Math.floor(x)); return t[i] + (t[i + 1] - t[i]) * (x - i); }
  rpmAt(throttle: number): number { return this.at(this.rpm, throttle); }
  thrustAt(throttle: number): number { return this.at(this.thrust, throttle); }
}

export class ReplayPlayer implements ReplayControls {
  readonly playback: Playback;
  readonly duration: number;
  readonly time: Signal<number> = signal(0);
  readonly playing: Signal<boolean> = signal(true);
  readonly speed: Signal<number> = signal(1);
  readonly camera: Signal<ReplayCamera> = signal<ReplayCamera>('tv');
  readonly pose: Pose = makePose();
  readonly state = new Float32Array(STATE_COUNT);
  readonly input = new Float32Array(INPUT_COUNT);
  /** Seconds of flight that passed in the last update. */
  dt = 0;
  /** Set by jumps on the timeline, the cameras must not travel. */
  jumped = true;
  private last = 0;
  private readonly rpm = new Float32Array(4);

  constructor(readonly recording: Recording, private readonly rotors: RotorTable) {
    this.playback = new Playback(recording.data);
    this.duration = Math.max(0.01, this.playback.end - this.playback.start);
    this.state[S.vbat] = 22; this.state[S.soc] = 1; this.state[S.armed] = 1;
    for (let m = 0; m < 4; m++) this.state[S.phealth0 + m] = 1;
    this.write(0);
  }
  seek(t: number): void { this.time.value = clamp(t, 0, this.duration); this.jumped = true; }

  update(dt: number): void {
    let t = this.time.peek();
    if (Math.abs(t - this.last) > 0.5) this.jumped = true; // the timeline was dragged through the signal
    this.dt = 0;
    if (this.playing.peek()) {
      this.dt = Math.min(dt * clamp(this.speed.peek(), 0.05, 4), this.duration - t);
      t += this.dt;
      this.time.value = t;
      if (t >= this.duration - 1e-4) this.playing.value = false;
    }
    this.last = t;
    this.write(this.dt);
  }
  private write(dt: number): void {
    const p = this.playback.sample(this.playback.start + this.time.peek(), this.pose);
    const s = this.state;
    const speed = p.vel.length();
    s[S.acc_y] = 1;
    s[S.px] = p.pos.x; s[S.py] = p.pos.y; s[S.pz] = p.pos.z;
    s[S.qx] = p.quat.x; s[S.qy] = p.quat.y; s[S.qz] = p.quat.z; s[S.qw] = p.quat.w;
    s[S.vx] = p.vel.x; s[S.vy] = p.vel.y; s[S.vz] = p.vel.z;
    p.omega.applyQuaternion(inv.copy(p.quat).conjugate());
    s[S.wx] = p.omega.x; s[S.wy] = p.omega.y; s[S.wz] = p.omega.z;
    s[S.gyro_roll] = -p.omega.z / DEG; s[S.gyro_pitch] = -p.omega.x / DEG; s[S.gyro_yaw] = -p.omega.y / DEG;
    s[S.airspeed] = speed;
    s[S.fc_throttle] = p.throttle;
    s[S.time] = this.time.peek();
    // Rear right, front right, rear left, front left: rolling right needs the left side, nose down the rear.
    const roll = p.roll * 0.07;
    const pitch = p.pitch * 0.07;
    let total = 0;
    for (let m = 0; m < 4; m++) {
      const u = clamp(p.throttle + (m < 2 ? -roll : roll) + (m % 2 === 0 ? pitch : -pitch), 0, 1);
      this.rpm[m] += (this.rotors.rpmAt(u) - this.rpm[m]) * (dt > 0 ? ease(dt, 0.03) : 1);
      s[S.rpm0 + m] = this.rpm[m];
      s[S.cmd0 + m] = u;
      total += s[S.thrust0 + m] = this.rotors.thrustAt(u);
    }
    s[S.gforce] = total / this.rotors.weight;
    const i = this.input;
    i[I.roll] = p.roll; i[I.pitch] = p.pitch; i[I.yaw] = p.yaw; i[I.throttle] = p.throttle; i[I.arm] = 1;
  }
}
