// Automatic resolution: how large the picture may be drawn so that the frame rate holds. Reacts within a second, and learns from what a step
// has brought, because a resolution that goes up and down is worse to look at than one that is a little too low.

export const MIN_SCALE = 0.5;
/** Part of the frame time that the graphics card may use, the rest is for the browser. */
const SHARE = 0.9;
/** Below this load there is room for a larger picture. */
const ROOM = 0.7;
/** A display with less than about 75 Hz: more pictures than that would be drawn for nobody. */
const SLOW_BEAT = 12.8, SIXTY = 16.7;

export class Pace {
  scale = 1;
  /** Smallest scale allowed. A preset that already draws fewer pixels than the page has must not go down as far. */
  floor = MIN_SCALE;
  private clock = 0;
  private since = 0;
  private slow = 0;
  private fast = 0;
  /** Shortest frame of the last seconds in ms, which is the rhythm of the display when nothing else is slower. */
  private beat = SIXTY;
  /** Where the current way down began. */
  private from: { scale: number; load: number } | null = null;
  private downAfter = 0;
  private pause = 30;
  private ceiling = 1;
  private ceilingUntil = 0;
  private patience = 20;
  private raised: { scale: number; at: number } | null = null;
  /** The smaller picture that was given up because it seemed not to help. */
  private doubt: { scale: number; load: number } | null = null;
  private sureUntil = 0;

  reset(): void {
    this.scale = this.ceiling = 1;
    this.since = this.slow = this.fast = this.downAfter = this.ceilingUntil = this.sureUntil = 0;
    this.patience = 20; this.pause = 30;
    this.from = this.raised = this.doubt = null;
  }

  /** One frame of `wall` seconds. `gpu`: ms the graphics card needs for a picture, 0 = unknown. `frame`: smoothed frame time in ms. True when `scale` changed. */
  update(wall: number, frame: number, gpu: number, fps: number): boolean {
    this.clock += wall; this.since += wall;
    this.beat = Math.min(wall * 1000, this.beat * (1 + 0.15 * wall));
    const held = this.beat > SLOW_BEAT && (gpu === 0 || gpu < this.beat * 0.8);
    const budget = Math.max(1000 / fps, held ? SIXTY : 0);
    const load = gpu > 0 ? gpu / (budget * SHARE) : frame / (budget * 1.12);
    this.slow = load > 1 ? this.slow + wall : 0;
    // Without a timer a display that waits hides how much room there is: then a step up is an experiment, and a failed one is not repeated soon.
    this.fast = load < ROOM || (gpu === 0 && load < 0.95) ? this.fast + wall : 0;
    if (this.clock > this.ceilingUntil) this.ceiling = 1;

    const { doubt } = this;
    if (doubt && this.since > 0.7) {
      this.doubt = null;
      if (load > 1 && load / doubt.load - 1 > 0.3 * ((this.scale / doubt.scale) ** 2 - 1)) {
        // The large picture does take longer: on the way down the drone had only come to a harder place. Back at once, and no second verdict for a while.
        this.downAfter = 0; this.pause = 30; this.sureUntil = this.clock + 90;
        return this.set(doubt.scale);
      }
    }
    if (this.slow > (load > 1.5 ? 0.25 : 0.5) && this.since > 0.7 && this.clock > this.downAfter) {
      const { from, raised } = this;
      // Without a timer only whole beats of the display can be seen, so the verdict has to wait until many pixels are gone.
      const judge = from && this.clock > this.sureUntil && (gpu > 0 || from.scale - this.scale > 0.34);
      if (judge && from.load / load - 1 < 0.3 * ((from.scale / this.scale) ** 2 - 1)) {
        // Fewer pixels did not help: something else is too slow, and a blurred picture on top of that helps nobody.
        this.downAfter = this.clock + this.pause;
        this.pause = Math.min(600, this.pause * 3);
        this.from = null;
        this.doubt = { scale: this.scale, load };
        return this.set(from.scale);
      }
      if (raised && this.clock - raised.at < 10) {
        this.ceiling = raised.scale; this.ceilingUntil = this.clock + this.patience;
        this.patience = Math.min(300, this.patience * 2);
        this.raised = null;
        return this.set(raised.scale);
      }
      this.from ??= { scale: this.scale, load };
      return this.set(this.scale * Math.min(0.95, Math.max(0.7, 1 / Math.sqrt(load))));
    }
    if (this.slow === 0 && this.since > 3) this.from = null;
    if (this.fast > (gpu > 0 ? 1.5 : 6) && this.since > 2 && this.scale < this.ceiling) {
      this.raised = { scale: this.scale, at: this.clock };
      return this.set(Math.min(this.ceiling, this.scale + (load < 0.5 ? 0.1 : 0.05)));
    }
    return false;
  }

  private set(scale: number): boolean {
    const next = Math.min(1, Math.max(this.floor, Math.round(scale * 20) / 20));
    this.slow = this.fast = 0;
    if (next === this.scale) return false;
    this.scale = next;
    this.since = 0;
    return true;
  }
}
