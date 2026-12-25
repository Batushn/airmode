// Two stick squares with live dots: status on the home screen, calibration preview, in-game overlay and lesson demonstration.
import { useEffect, useRef } from 'preact/hooks';
import { STICK_MODES } from '../../input/index';
import type { Sticks } from '../../core/types';

export interface StickSource { roll: number; pitch: number; yaw: number; throttle: number }
export interface SticksProps {
  /** Called every frame. null = nothing connected. */
  read: () => StickSource | null;
  mode?: 1 | 2 | 3 | 4;
  /** Second dot that shows what to do. */
  target?: () => StickSource | null;
  /** Axes to emphasise. */
  focus?: (keyof Sticks)[];
  label: string;
  trail?: boolean;
  /** Opacity of the dark ground, 0..1. */
  plate?: number;
  class?: string;
}

/** Position of an axis on its gimbal: + is right and up. Throttle rests at the bottom. */
const place = (s: StickSource, axis: keyof Sticks) => (axis === 'throttle' ? s.throttle * 2 - 1 : s[axis]);

export function StickView({ read, mode = 2, target, focus, label, trail = true, plate = .5, class: cls }: SticksProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const props = useRef({ read, mode, target, focus, trail, plate }); props.current = { read, mode, target, focus, trail, plate };
  useEffect(() => {
    const c = ref.current!, g = c.getContext('2d')!;
    const css = getComputedStyle(c), yellow = css.getPropertyValue('--yellow').trim(), blue = css.getPropertyValue('--blue').trim();
    let raf = 0, w = 0, h = 0, dpr = 1;
    const size = () => { dpr = Math.min(3, window.devicePixelRatio || 1); w = c.clientWidth; h = c.clientHeight; c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); };
    const ro = new ResizeObserver(size); ro.observe(c); size();
    const hist = new Float32Array(4 * 24); let head = 0, filled = 0;
    const dot = (x: number, y: number, r: number, colour: string, ring: boolean) => {
      g.beginPath(); g.arc(x, y, r, 0, 7);
      if (ring) { g.lineWidth = 2; g.strokeStyle = colour; g.stroke(); } else { g.fillStyle = 'rgb(17 23 26 / .8)'; g.arc(x, y, r + 1.5, 0, 7); g.fill(); g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = colour; g.fill(); }
    };
    const draw = () => {
      raf = requestAnimationFrame(draw);
      if (!w) return;
      const p = props.current, s = p.read(), want = p.target?.() ?? null, axes = STICK_MODES[p.mode];
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
      const gap = h * .14, side = Math.min(h, (w - gap) / 2) - 2, r = Math.max(2.5, side * .062), half = side / 2 - r - 2;
      const x0 = (w - side * 2 - gap) / 2, y0 = (h - side) / 2;
      const px = 1 / dpr;
      if (s) { for (let i = 0; i < 4; i++) hist[head * 4 + i] = place(s, axes[i]!); head = (head + 1) % 24; filled = Math.min(24, filled + 1); }
      for (const k of [0, 1]) {
        const x = Math.round(x0 + k * (side + gap)) + px / 2, y = Math.round(y0) + px / 2, cx = x + side / 2, cy = y + side / 2;
        g.fillStyle = `rgb(17 23 26 / ${p.plate})`; g.beginPath(); g.roundRect(x, y, side, side, side * .07); g.fill();
        g.strokeStyle = 'rgb(255 255 255 / .38)'; g.lineWidth = Math.max(px, 1); g.stroke();
        // graduation on both axes
        g.strokeStyle = 'rgb(255 255 255 / .34)'; g.lineWidth = px; g.beginPath();
        g.moveTo(cx, y + side * .06); g.lineTo(cx, y + side * .94); g.moveTo(x + side * .06, cy); g.lineTo(x + side * .94, cy);
        for (let i = -4; i <= 4; i++) { if (!i) continue; const d = i / 4 * half, l = i % 4 === 0 ? 3.5 : 2; g.moveTo(cx + d, cy - l); g.lineTo(cx + d, cy + l); g.moveTo(cx - l, cy + d); g.lineTo(cx + l, cy + d); }
        g.stroke();
        const ax = axes[k * 2]!, ay = axes[k * 2 + 1]!;
        if (p.focus?.some((f) => f === ax || f === ay)) { g.strokeStyle = blue; g.lineWidth = 2; g.beginPath(); g.roundRect(x, y, side, side, side * .07); g.stroke(); }
        if (p.trail && filled > 2) {
          g.lineWidth = Math.max(1, r * .55); g.lineCap = 'round'; g.strokeStyle = yellow;
          for (let i = 1; i < filled; i++) {
            const a = (head - filled + i - 1 + 48) % 24, b = (head - filled + i + 48) % 24;
            g.globalAlpha = i / filled * .45; g.beginPath(); g.moveTo(cx + hist[a * 4 + k * 2]! * half, cy - hist[a * 4 + k * 2 + 1]! * half); g.lineTo(cx + hist[b * 4 + k * 2]! * half, cy - hist[b * 4 + k * 2 + 1]! * half); g.stroke();
          }
          g.globalAlpha = 1;
        }
        if (want) dot(cx + place(want, ax) * half, cy - place(want, ay) * half, r * 1.7, blue, true);
        if (s) dot(cx + place(s, ax) * half, cy - place(s, ay) * half, r, yellow, false);
      }
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);
  return <canvas ref={ref} class={`sticks ${cls ?? ''}`} role="img" aria-label={label} />;
}
