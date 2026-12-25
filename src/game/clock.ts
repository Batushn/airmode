/** Longest stretch of time one frame may simulate. Slower frames turn into slow motion instead of a growing backlog. */
export const MAX_FRAME = 0.1;
/** The simulator interpolates the sticks over one step, so long frames are cut into slices of at most this length. */
export const MAX_SLICE = 1 / 60;

/**
 * Frame time for the simulation. requestAnimationFrame timestamps jitter by a millisecond or more although the display runs evenly, which would
 * show as judder of everything that moves. The clock hands out multiples of the measured refresh interval and works off the difference
 * to the real time slowly, so it never drifts.
 */
export class FrameClock {
  private last = -1;
  private interval = 0;
  /** Real time that has not been handed out yet, seconds. */
  private debt = 0;
  /** Place of the last frame between two beats of the display, -0.5..0.5 refreshes, and its average size: 0.25 when there is no beat. */
  private phase = 0;
  private uneven = 0;
  private readonly recent = new Float64Array(15);
  private readonly sorted = new Float64Array(15);
  private seen = 0;

  reset(): void { this.last = -1; this.debt = 0; }

  /** @param now timestamp of the frame in milliseconds */
  tick(now: number): number {
    if (this.last < 0) { this.last = now; return this.interval || 1 / 60; }
    const raw = Math.max(0, (now - this.last) / 1000);
    this.last = now;
    if (raw > MAX_FRAME) { this.debt = 0; return MAX_FRAME; }
    if (raw < 1e-4) { this.debt += raw; return 0; }
    // Refresh interval: a slow average, checked against the last frames. Their median has to be a small multiple of it, and when some
    // of them are much shorter those are the single refreshes, the others missed one.
    this.recent[this.seen++ % 15] = raw;
    if (this.seen < 15) return raw;
    this.sorted.set(this.recent);
    this.sorted.sort();
    const short = this.sorted[3], median = this.sorted[7], whole = Math.round(median / this.interval);
    if (!(whole >= 1 && whole <= 3 && Math.abs(median - whole * this.interval) < this.interval * 0.42)) this.interval = median;
    if (short < this.interval * 0.56) this.interval = short;

    const steps = Math.round(raw / this.interval);
    const even = steps * this.interval;
    const off = (raw - even) / this.interval, near = steps > 0 && steps <= 4 && Math.abs(off) < 0.47;
    if (near) this.interval += (raw / steps - this.interval) * 0.008;
    // Late timestamps stay close to the beat of the display. With a variable refresh rate there is no beat and the frames are taken as they are.
    this.phase = (this.phase + off) * 0.95;
    this.phase -= Math.round(this.phase);
    this.uneven += (Math.abs(this.phase) - this.uneven) * 0.02;
    let dt = near && this.uneven < 0.2 ? even : raw;
    this.debt += raw - dt;
    const pay = Math.max(-0.1 * dt, Math.min(0.1 * dt, this.debt * 0.06));
    dt += pay;
    this.debt -= pay;
    return dt;
  }
}

/** A picture may come this many milliseconds before its time, the next one waits longer for it. */
const EARLY = 2;
/** Frame limit. It holds on average: 60 frames on a 75 Hz display are four of every five pictures, not every second one. */
export class FramePace {
  private next = 0;
  private seen = 0;
  /** @param now timestamp of the refresh in milliseconds, @param limit frames per second, 0 = every refresh */
  due(now: number, limit: number): boolean {
    const gap = now - this.seen;
    this.seen = now;
    if (limit <= 0) return true;
    const period = 1000 / limit;
    // A display about as fast as the limit draws every refresh, or its jitter would drop a frame now and then.
    if (now < this.next - EARLY && gap < period * 0.93) return false;
    this.next = Math.min(Math.max(this.next + period, now), now + period + EARLY);
    return true;
  }
}
