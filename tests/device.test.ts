import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { detectDevice } from '../src/core/device';
import { GRAPHICS_PRESETS, presetFor, safeGraphics, stepDown } from '../src/core/defaults';
import type { GraphicsSettings } from '../src/core/types';
import { afterTrouble, crashedDuring, lastTrouble, loadingDone, loadingStarts, loadingStep, noteLost } from '../src/game/trouble';

describe('kind of device', () => {
  it.each([
    ['Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36', {}, true, false, true],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1', {}, true, true, false],
    // iPadOS asks for the desktop page and says Macintosh: only the touch points give it away.
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15', { touchPoints: 5 }, true, true, false],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15', { touchPoints: 0 }, false, false, false],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36', { uaMobile: false }, false, false, false],
    // Android tablets in desktop mode hide in the user agent, not in the pointer.
    ['Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36', { coarse: true }, true, false, false],
  ] as const)('%s', (ua, extra, mobile, ios, android) => {
    const d = detectDevice({ ua, ...extra });
    expect([d.mobile, d.ios, d.android]).toEqual([mobile, ios, android]);
  });
  it('follows the address when told', () => {
    expect(detectDevice({ ua: 'Windows', force: 'mobile' }).mobile).toBe(true);
    expect(detectDevice({ ua: 'Android Mobile', force: 'desktop' }).mobile).toBe(false);
  });
});

describe('graphics for the device', () => {
  it('draws phones smaller and caps them at 60 frames', () => {
    for (const q of ['low', 'medium', 'high', 'ultra'] as const) {
      const m = presetFor(q, true), d = presetFor(q, false);
      expect(d).toEqual(GRAPHICS_PRESETS[q]);
      expect(m.quality).toBe(q);
      expect(m.resolution_scale).toBeLessThanOrEqual(d.resolution_scale);
      expect(m.fps_limit).toBe(60);
      expect(m.antialias).not.toBe('msaa');
      expect(m.upscaler).toBe('fsr');
    }
  });
  it('steps down one preset at a time and keeps the frame rate wishes', () => {
    const g: GraphicsSettings = { ...presetFor('ultra', false), target_fps: 144, fps_limit: 144 };
    const order = [];
    for (let c: GraphicsSettings | null = g; c; c = stepDown(c, false)) order.push(c.quality);
    expect(order.slice(0, 4)).toEqual(['ultra', 'high', 'medium', 'low']);
    expect(stepDown(g, false)!.target_fps).toBe(144);
    expect(stepDown(g, false)!.fps_limit).toBe(144);
  });
  it('ends at the safe settings and stops there', () => {
    let g = presetFor('low', false), n = 0;
    for (let next = stepDown(g, false); next && n < 20; next = stepDown(g, false), n++) g = next;
    expect(n).toBeLessThan(20);
    const safe = safeGraphics(false);
    expect(g.resolution_scale).toBe(safe.resolution_scale);
    expect([g.shadows, g.ao, g.bloom, g.motion_blur]).toEqual([0, 0, 0, 0]);
  });
});

describe('trouble of the last visit', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) };
  });
  afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage; });

  it('knows a lost graphics context, once', () => {
    noteLost(1000);
    expect(lastTrouble(false, 2000)).toBe('lost');
    expect(lastTrouble(false, 3000)).toBe(null);
  });
  it('takes an unfinished map on a phone for a crash, not on a desktop or much later', () => {
    loadingStarts('red-canyon', 0);
    expect(lastTrouble(true, 60_000)).toBe('crashed');
    loadingStarts('red-canyon', 0);
    expect(lastTrouble(false, 60_000)).toBe(null);
    loadingStarts('red-canyon', 0);
    expect(lastTrouble(true, 3_600_000)).toBe(null);
  });
  it('remembers the step a crash interrupted', () => {
    loadingStarts('konak', 0); loadingStep('68% Building shaders'); loadingStep('95% Preparing the picture');
    expect(lastTrouble(true, 1000)).toBe('crashed');
    expect(crashedDuring()).toBe('95% Preparing the picture');
  });
  it('forgets a map that was shown', () => {
    loadingStarts('konak', 0); loadingDone();
    expect(lastTrouble(true, 1000)).toBe(null);
  });
  it('asks less after a crash', () => {
    expect(afterTrouble(presetFor('high', false), false).quality).toBe('medium');
    expect(afterTrouble(safeGraphics(true), true)).toEqual(safeGraphics(true));
  });
});
