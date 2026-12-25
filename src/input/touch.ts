// Two virtual gimbals for touch screens, drawn on a canvas overlay. The state is public so that the UI can draw its own.
import { signal } from '@preact/signals';
import { clamp, expo } from './axis';

export interface GimbalState {
  /** Centre in CSS pixels of the overlay. */
  cx: number; cy: number;
  /** Travel from the centre in CSS pixels. */
  r: number;
  /** -1..1, + right and + up. */
  x: number; y: number;
  active: boolean;
}

type Axis = 'roll' | 'pitch' | 'yaw' | 'throttle';
/** Stick layout per transmitter mode: [left x, left y, right x, right y]. */
export const STICK_MODES: Record<1 | 2 | 3 | 4, readonly [Axis, Axis, Axis, Axis]> = {
  1: ['yaw', 'pitch', 'roll', 'throttle'],
  2: ['yaw', 'throttle', 'roll', 'pitch'],
  3: ['roll', 'pitch', 'yaw', 'throttle'],
  4: ['roll', 'throttle', 'yaw', 'pitch'],
};

const EXPO = 0.35;

export class TouchSticks {
  readonly left: GimbalState = { cx: 0, cy: 0, r: 70, x: 0, y: 0, active: false };
  readonly right: GimbalState = { cx: 0, cy: 0, r: 70, x: 0, y: 0, active: false };
  /** True after the first touch on the overlay. */
  readonly used = signal(false);
  roll = 0; pitch = 0; yaw = 0; throttle = 0;
  mode: 1 | 2 | 3 | 4 = 2;

  private canvas: HTMLCanvasElement | null = null;
  private g: CanvasRenderingContext2D | null = null;
  private host: HTMLElement | null = null;
  private readonly pointers = new Map<number, GimbalState>();
  private abort: AbortController | null = null;
  private dirty = true;
  private w = 0;
  private h = 0;

  /** Puts the overlay into `host` (the element over the 3D view). Buttons of the UI must sit above it in z-order. */
  attach(host: HTMLElement): void {
    this.detach();
    const c = document.createElement('canvas');
    c.className = 'touch-sticks';
    c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;user-select:none;-webkit-user-select:none';
    c.setAttribute('aria-hidden', 'true');
    host.appendChild(c);
    this.canvas = c;
    this.g = c.getContext('2d');
    this.host = host;
    const abort = (this.abort = new AbortController());
    const o = { signal: abort.signal, passive: false } as const;
    c.addEventListener('pointerdown', (e) => this.down(e), o);
    // Raw updates are delivered as they arrive instead of once per frame, that saves up to a frame of latency.
    c.addEventListener('onpointerrawupdate' in window ? ('pointerrawupdate' as 'pointermove') : 'pointermove', (e) => this.move(e), o);
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) c.addEventListener(t, (e) => this.up(e), o);
    c.addEventListener('contextmenu', (e) => e.preventDefault(), o);
    const ro = new ResizeObserver(() => this.layout());
    ro.observe(host);
    abort.signal.addEventListener('abort', () => ro.disconnect());
    this.layout();
  }

  detach(): void {
    this.abort?.abort();
    this.abort = null;
    this.canvas?.remove();
    this.canvas = this.g = this.host = null;
    this.pointers.clear();
    this.center();
  }

  /** Lets go of both sticks, throttle down. */
  center(): void {
    for (const s of [this.left, this.right]) { s.x = s.y = 0; s.active = false; }
    this.throttleGimbal().y = -1;
    this.pointers.clear();
    this.dirty = true;
    this.resolve();
  }

  setMode(mode: 1 | 2 | 3 | 4): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.center();
  }

  private throttleGimbal(): GimbalState { return STICK_MODES[this.mode][1] === 'throttle' ? this.left : this.right; }

  private layout(): void {
    const { host, canvas } = this;
    if (!host || !canvas) return;
    this.w = host.clientWidth;
    this.h = host.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(this.w * dpr);
    canvas.height = Math.round(this.h * dpr);
    // Thumb reach on a phone held with two hands: the radius follows the short side but never grows beyond a real gimbal.
    const r = clamp(Math.min(this.w * 0.16, this.h * 0.24), 44, 110);
    for (const s of [this.left, this.right]) { s.r = r; if (!s.active) this.home(s); }
    this.dirty = true;
  }

  private home(s: GimbalState): void {
    const inset = Math.max(s.r * 1.45, this.w * 0.11);
    s.cx = s === this.left ? inset : this.w - inset;
    s.cy = this.h - Math.max(s.r * 1.4, this.h * 0.2);
  }

  private down(e: PointerEvent): void {
    e.preventDefault();
    const rect = this.canvas!.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    const s = x < this.w / 2 ? this.left : this.right;
    if (s.active) return;
    s.active = true;
    this.pointers.set(e.pointerId, s);
    // Throws when the finger has already left again while the page was busy. The pointerup that follows ends the touch.
    try { this.canvas!.setPointerCapture(e.pointerId); } catch { /* not captured, still usable */ }
    // The gimbal floats to the thumb. For the throttle it is placed so that the current position is under the thumb: no jump.
    s.cx = clamp(x, s.r * 0.6, this.w - s.r * 0.6);
    s.cy = y + (s === this.throttleGimbal() ? s.y * s.r : 0);
    this.used.value = true;
    this.set(s, x, y);
  }
  private move(e: PointerEvent): void {
    const s = this.pointers.get(e.pointerId);
    if (!s) return;
    const rect = this.canvas!.getBoundingClientRect();
    this.set(s, e.clientX - rect.left, e.clientY - rect.top);
  }
  private up(e: PointerEvent): void {
    const s = this.pointers.get(e.pointerId);
    if (!s) return;
    this.pointers.delete(e.pointerId);
    s.active = false;
    s.x = 0;
    if (s !== this.throttleGimbal()) s.y = 0;
    this.home(s);
    this.dirty = true;
    this.resolve();
  }
  private set(s: GimbalState, x: number, y: number): void {
    s.x = clamp((x - s.cx) / s.r, -1, 1);
    s.y = clamp((s.cy - y) / s.r, -1, 1);
    this.dirty = true;
    this.resolve();
  }

  private resolve(): void {
    const v = [this.left.x, this.left.y, this.right.x, this.right.y];
    STICK_MODES[this.mode].forEach((a, i) => {
      if (a === 'throttle') this.throttle = clamp((v[i] + 1) / 2, 0, 1);
      else this[a] = expo(v[i], EXPO);
    });
  }

  /** Redraws the overlay when something changed. */
  draw(): void {
    const { g, canvas } = this;
    if (!g || !canvas || !this.dirty) return;
    this.dirty = false;
    const k = canvas.width / Math.max(1, this.w);
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, this.w, this.h);
    for (const s of [this.left, this.right]) this.drawGimbal(g, s, s === this.throttleGimbal());
  }

  private drawGimbal(g: CanvasRenderingContext2D, s: GimbalState, throttle: boolean): void {
    const { cx, cy, r } = s;
    const a = s.active ? 1 : 0.55;
    const box = r * 1.12, c = r * 0.34;
    g.lineWidth = 1.5;
    g.beginPath();
    g.roundRect(cx - box, cy - box, box * 2, box * 2, c);
    g.fillStyle = `rgba(8,12,16,${0.28 * a})`;
    g.fill();
    g.strokeStyle = `rgba(255,255,255,${0.32 * a})`;
    g.stroke();
    g.strokeStyle = `rgba(255,255,255,${0.16 * a})`;
    g.beginPath();
    g.moveTo(cx - r, cy); g.lineTo(cx + r, cy);
    g.moveTo(cx, cy - r); g.lineTo(cx, cy + r);
    for (let i = -4; i <= 4; i++) {
      const t = (i * r) / 4, l = i % 2 === 0 ? 5 : 3;
      g.moveTo(cx + t, cy - l); g.lineTo(cx + t, cy + l);
      g.moveTo(cx - l, cy + t); g.lineTo(cx + l, cy + t);
    }
    g.stroke();
    const x = cx + s.x * r, y = cy - s.y * r;
    if (throttle) {
      g.fillStyle = `rgba(255,255,255,${0.1 * a})`;
      g.fillRect(cx - box + 5, y, 4, cy + r - y);
    }
    const kr = r * 0.3;
    g.beginPath();
    g.arc(x, y, kr, 0, Math.PI * 2);
    g.fillStyle = `rgba(255,255,255,${s.active ? 0.34 : 0.18})`;
    g.fill();
    g.strokeStyle = `rgba(255,255,255,${0.85 * a})`;
    g.lineWidth = 2;
    g.stroke();
    g.beginPath();
    g.arc(x, y, kr * 0.38, 0, Math.PI * 2);
    g.strokeStyle = `rgba(255,255,255,${0.4 * a})`;
    g.lineWidth = 1.5;
    g.stroke();
  }
}
