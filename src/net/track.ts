// The way of another drone, put together from packets that come unevenly, late, twice or not at all. It is shown a little in the past, where the
// packets before and after the moment are known, and only just as far back as the connection makes necessary.
import { Quaternion, Vector3 } from 'three';
import type { Sample } from './protocol';

const KEEP = 40;
/** Seconds a flight goes on straight when the packets stop. */
const COAST = 0.25;
const JUMP = 12;
const MIN_LAG = 0.045, MAX_LAG = 0.5;

export class Track {
  readonly pos = new Vector3();
  readonly quat = new Quaternion();
  readonly vel = new Vector3();
  throttle = 0;
  armed = false;
  crashed = false;
  /** Seconds since the newest packet, by the clock. */
  silence = Infinity;
  /** The drone was put somewhere else since the last look: nothing may be drawn between the two places. */
  jumped = false;
  private readonly list: Sample[] = [];
  /** How far behind the clock the drone is shown, seconds. */
  private lag = 0.1;
  private span = 0.035;
  private late = 0;
  private lateAge = 0;
  private play = NaN;
  private readonly q = new Quaternion();
  private segment: Sample | undefined;

  get known(): boolean { return this.list.length > 0; }
  get delay(): number { return this.lag; }

  /** @param now clock of the host in ms */
  add(s: Sample, now: number): void {
    const { list } = this, last = list[list.length - 1];
    // A time from tomorrow would freeze the drone until then
    if (s.t > now + 1500 || s.t < now - 5000) return;
    if (last && s.t <= last.t) {
      const i = list.findIndex((x) => x.t >= s.t);
      if (i > 0 && list[i]!.t !== s.t) { list.splice(i, 0, s); if (list.length > KEEP) list.shift(); }
      return;
    }
    if (last) { const gap = (s.t - last.t) / 1000; if (gap < 0.3) this.span += (gap - this.span) * 0.05; }
    list.push(s);
    if (list.length > KEEP) list.shift();
    // The latest of the recent packets decides how far back the picture is
    const late = clamp((now - s.t) / 1000, 0, MAX_LAG);
    if (late >= this.late || (now - this.lateAge) > 4000) { this.late = late; this.lateAge = now; }
  }

  /** Moves on to the present. @param dt time since the last call, seconds */
  update(dt: number, now: number): boolean {
    const { list } = this, last = list[list.length - 1];
    this.jumped = false;
    if (!last) return false;
    this.silence = Math.max(0, (now - last.t) / 1000);
    const want = clamp(this.late + this.span * 1.15 + 0.004, MIN_LAG, MAX_LAG);
    this.lag += (want - this.lag) * Math.min(1, dt * (want > this.lag ? 3 : 0.5));
    // Frames come unevenly by a millisecond or two, the own clock of the picture does not
    const target = now / 1000 - this.lag;
    if (!(Math.abs(target - this.play) < 0.4)) this.play = target;
    else { this.play += dt; this.play += (target - this.play) * Math.min(1, dt * 4); }
    this.at(this.play * 1000);
    return true;
  }

  private at(t: number): void {
    const { list } = this;
    let i = list.length - 1;
    while (i > 0 && list[i]!.t > t) i--;
    const a = list[i]!, b = list[i + 1];
    if (b !== undefined && t >= a.t) {
      const h = (b.t - a.t) / 1000, u = clamp((t - a.t) / (b.t - a.t), 0, 1);
      const far = Math.hypot(b.px - a.px, b.py - a.py, b.pz - a.pz), speed = Math.max(Math.hypot(a.vx, a.vy, a.vz), Math.hypot(b.vx, b.vy, b.vz));
      if (far > 2 + speed * h * 3 || far > JUMP + speed * h * 2) { this.set(u < 0.5 ? a : b); if (this.segment !== b && u >= 0.5) { this.segment = b; this.jumped = true; } return; }
      // Through both places with both speeds
      const u2 = u * u, u3 = u2 * u, h00 = 2 * u3 - 3 * u2 + 1, h10 = (u3 - 2 * u2 + u) * h, h01 = 3 * u2 - 2 * u3, h11 = (u3 - u2) * h;
      this.pos.set(h00 * a.px + h10 * a.vx + h01 * b.px + h11 * b.vx, h00 * a.py + h10 * a.vy + h01 * b.py + h11 * b.vy, h00 * a.pz + h10 * a.vz + h01 * b.pz + h11 * b.vz);
      this.quat.set(a.qx, a.qy, a.qz, a.qw).slerp(this.q.set(b.qx, b.qy, b.qz, b.qw), u);
      this.vel.set(a.vx + (b.vx - a.vx) * u, a.vy + (b.vy - a.vy) * u, a.vz + (b.vz - a.vz) * u);
      this.throttle = a.throttle + (b.throttle - a.throttle) * u;
      this.armed = a.armed; this.crashed = a.crashed;
      return;
    }
    this.set(a);
    if (t > a.t) this.pos.addScaledVector(this.vel, Math.min(COAST, (t - a.t) / 1000));
  }
  private set(s: Sample): void {
    this.pos.set(s.px, s.py, s.pz);
    this.quat.set(s.qx, s.qy, s.qz, s.qw);
    this.vel.set(s.vx, s.vy, s.vz);
    this.throttle = s.throttle; this.armed = s.armed; this.crashed = s.crashed;
  }
}
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

/** The clock of the host as seen from here: the answer that came back fastest says it best. */
export class SharedClock {
  private readonly seen: { rtt: number; offset: number }[] = [];
  private offset = 0;
  rtt = 0;
  get known(): boolean { return this.seen.length > 0; }
  /** @param sent and got on the own clock, `theirs` what the host's clock showed in between */
  add(sent: number, theirs: number, got: number): void {
    const rtt = Math.max(0, got - sent);
    this.seen.push({ rtt, offset: theirs - (sent + rtt / 2) });
    if (this.seen.length > 16) this.seen.shift();
    const best = this.seen.reduce((a, b) => (b.rtt < a.rtt ? b : a));
    // Small corrections come gently, nobody's drone should twitch because of them
    const d = best.offset - this.offset;
    this.offset += this.seen.length < 6 || Math.abs(d) > 60 ? d : d * 0.25;
    this.rtt = this.rtt ? this.rtt + (rtt - this.rtt) * 0.3 : rtt;
  }
  now(local: number): number { return local + this.offset; }
}
