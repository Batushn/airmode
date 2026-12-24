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
    // Refresh interval: a slow average, checked against the median of the last frames so that it cannot settle on a fraction or a multiple.
    this.recent[this.seen++ % 15] = raw;
    if (this.seen < 15) return raw;
    this.sorted.set(this.recent);
    this.sorted.sort();
    const median = this.sorted[7];
    if (Math.abs(this.interval - median) > median * 0.25) this.interval = median;
    else if (Math.abs(raw - median) < median * 0.45) this.interval += (raw - this.interval) * 0.008;

    const steps = Math.round(raw / this.interval);
    const even = steps * this.interval;
    // Irregular frames (variable refresh, heavy load) are taken as they are.
    let dt = steps > 0 && steps <= 4 && Math.abs(raw - even) < this.interval * 0.47 ? even : raw;
    this.debt += raw - dt;
    const pay = Math.max(-0.1 * dt, Math.min(0.1 * dt, this.debt * 0.06));
    dt += pay;
    this.debt -= pay;
    return dt;
  }
}
