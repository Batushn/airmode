// A person instead of the bot: sees the flight late and not quite right, corrects softly, moves fingers that have inertia and tremble, and has habits.
import type { Quat } from '../src/core/types';
import { clamp, Flight } from '../src/game/lessons/flight';
import type { DemoOptions } from '../src/game/lessons/ghost';
import type { PilotOut } from '../src/game/lessons/pilot';
import type { DemoOp } from '../src/game/lessons/types';
import { S, STATE_COUNT } from '../src/sim/gen';

export interface Skill {
  /** Seconds between the picture and the hand, and the share of it that is made up by thinking ahead. */ delay: number; ahead: number;
  /** Firmness of the corrections, and speed through gates, 1 = bot. */ firm: number; pace: number;
  /** Tremble of the sticks (share of full travel) and of the throttle. */ shake: number; pump: number;
  /** Misjudged distance in metres, slowly wandering. */ eye: number;
  /** Time constant of the fingers. */ hand: number;
  /** Rotations stop this many degrees early or late (standard deviation). */ stop: number;
}
/** First evening, after a few hours, after some weeks. */
export const SKILLS = {
  first: { delay: 0.3, ahead: 0.7, firm: 0.32, pace: 0.4, shake: 0.03, pump: 0.022, eye: 0.35, hand: 0.075, stop: 32 },
  hours: { delay: 0.22, ahead: 0.8, firm: 0.45, pace: 0.55, shake: 0.018, pump: 0.013, eye: 0.22, hand: 0.055, stop: 20 },
  weeks: { delay: 0.17, ahead: 0.88, firm: 0.62, pace: 0.75, shake: 0.01, pump: 0.007, eye: 0.12, hand: 0.04, stop: 11 },
} satisfies Record<string, Skill>;
/** Changes what the fingers do, for typical mistakes. */
export type Habit = (o: PilotOut, f: Flight, op: DemoOp | undefined, t: number) => void;

export function random(seed: number): () => number { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function human(k: Skill, seed = 1, habit?: Habit): Pick<DemoOptions, 'human' | 'pilot'> {
  const rnd = random(seed), gauss = (): number => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const HZ = 400, ring = Array.from({ length: HZ }, () => new Float32Array(STATE_COUNT)), at = new Float64Array(HZ), eyes = new Flight(), s = new Float32Array(STATE_COUNT);
  let n = 0, now = 0;
  // Slow wandering error with standard deviation 1
  const drift = (tau: number) => { let x = gauss(); return (dt: number): number => { x += -x * (dt / tau) + gauss() * Math.sqrt((2 * dt) / tau); return x; }; };
  // Fingers have mass: the same, but without the corners
  const finger = (tau: number) => { const d = drift(tau); let x = 0; return (dt: number): number => { x += (d(dt) - x) * Math.min(1, dt / tau); return x * 1.41; }; };
  const ex = drift(1.6), ey = drift(1.6), ez = drift(1.6), tremble = [finger(0.1), finger(0.1), finger(0.12), finger(0.25)], out: PilotOut = { roll: 0, pitch: 0, yaw: 0, throttle: 0, arm: false };
  const RAD = Math.PI / 180, zero = { roll: 0, pitch: 0, yaw: 0, throttle: 0 };
  let turning: DemoOp | undefined, extra = 0, turned = 0, miss = 0, angle = 0, blind = 0;
  return {
    pilot: { firm: k.firm, pace: k.pace },
    human: {
      see(f, dt) {
        const w = ring[n % HZ];
        now += dt; at[n % HZ] = now; n++;
        w[S.px] = f.x; w[S.py] = f.y; w[S.pz] = f.z; w[S.vx] = f.vx; w[S.vy] = f.vy; w[S.vz] = f.vz; w[S.qx] = f.qx; w[S.qy] = f.qy; w[S.qz] = f.qz; w[S.qw] = f.qw;
        w[S.wx] = -f.wp * RAD; w[S.wy] = -f.wy * RAD; w[S.wz] = -f.wr * RAD; w[S.agl] = f.agl; w[S.gforce] = f.g;
        let i = n - 1;
        while (i > Math.max(0, n - HZ + 1) && at[i % HZ] > now - k.delay) i--;
        s.set(ring[i % HZ]);
        // The head runs ahead of the picture, as far as it has learned to
        const lead = k.delay * k.ahead, gone = Math.abs(f.x - s[S.px]) + Math.abs(f.y - s[S.py]) + Math.abs(f.z - s[S.pz]) > 12;
        if (gone) s.set(w); // the drone was put somewhere else
        const eye = k.eye * clamp(f.agl / 3, 0.1, 1); // close to the ground everybody sees well
        s[S.px] += s[S.vx] * lead + ex(dt) * eye; s[S.py] += s[S.vy] * lead + ey(dt) * eye * 0.5; s[S.pz] += s[S.vz] * lead + ez(dt) * eye;
        const [x, y, z, qw] = [s[S.qx], s[S.qy], s[S.qz], s[S.qw]], hx = s[S.wx] * lead * 0.5, hy = s[S.wy] * lead * 0.5, hz = s[S.wz] * lead * 0.5, q: Quat = [x + qw * hx + y * hz - z * hy, y + qw * hy + z * hx - x * hz, z + qw * hz + x * hy - y * hx, qw - x * hx - y * hy - z * hz], l = Math.hypot(...q);
        for (let j = 0; j < 4; j++) s[S.qx + j] = q[j] / l;
        if (turning?.do === 'rotate') { s[S.wx] = w[S.wx]; s[S.wy] = w[S.wy]; s[S.wz] = w[S.wz]; }
        s[S.armed] = f.armed ? 1 : 0; s[S.in_contact] = f.contact ? 1 : 0; s[S.landed] = f.landed ? 1 : 0; s[S.crashed] = f.crashed ? 1 : 0;
        eyes.update(s, zero, dt);
        return eyes;
      },
      move(want, f, dt, op) {
        const q = Math.min(1, dt / k.hand), flying = f.armed && !f.landed;
        // A full rotation is flown by rhythm: let go a little too early or too late, and corrected once the horizon has been seen again
        if (op !== turning) { extra = turning?.do === 'rotate' && miss > 0 ? miss / Math.max(200, turning.rate) : 0; miss = op?.do === 'rotate' ? gauss() * k.stop : 0; turning = op; turned = 0; angle = 0; blind = 0; }
        turned += dt;
        if (op?.do === 'rotate') {
          angle += (op.axis === 'roll' ? f.wr : op.axis === 'pitch' ? f.wp : f.wy) * Math.sign(op.deg) * dt;
          if (miss < 0 && blind === 0 && angle > Math.abs(op.deg) + miss - op.rate * 0.05) blind = k.delay + 0.05;
        }
        blind = blind > 0 ? Math.max(-1, blind - dt) || -1 : blind;
        const late = extra > 0 && turned < extra, gone = blind > 0;
        if (gone) want = { ...want, roll: 0, pitch: 0, yaw: 0 };
        out.roll += ((late ? out.roll : want.roll) - out.roll) * q; out.pitch += ((late ? out.pitch : want.pitch) - out.pitch) * q; out.yaw += ((late ? out.yaw : want.yaw) - out.yaw) * q; out.throttle += (want.throttle - out.throttle) * q; out.arm = want.arm;
        const o = { ...out };
        if (flying && op?.do !== 'sticks') {
          o.roll = clamp(o.roll + tremble[0](dt) * k.shake, -1, 1); o.pitch = clamp(o.pitch + tremble[1](dt) * k.shake, -1, 1); o.yaw = clamp(o.yaw + tremble[2](dt) * k.shake, -1, 1);
          if (o.throttle > 0.03) o.throttle = clamp(o.throttle + tremble[3](dt) * k.pump, 0, 1);
        }
        if (op?.do === 'land' && want.throttle === 0) o.throttle = 0;
        habit?.(o, f, op, now);
        return o;
      },
    },
  };
}
