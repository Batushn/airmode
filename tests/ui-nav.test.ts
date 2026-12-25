// Menus are worked with the same sticks and keys that fly the drone. What was held in flight must not press anything when a menu opens.
import { beforeAll, beforeEach, expect, test, vi } from 'vitest';

type Frame = (now: number) => void;
const frames: Frame[] = [];
const pad = { id: 'Radio', index: 0, mapping: '', connected: true, axes: [0, 0, 0, 0], buttons: [] as { pressed: boolean }[] };
const sticks = { roll: 0, pitch: 0, yaw: 0, throttle: 0 };
let now = 0, nav: typeof import('../src/ui/kit/nav'), backs = 0;
const frame = (n = 1) => { for (let i = 0; i < n; i++) { now += 16; for (const f of frames.splice(0)) f(now); } };
const key = (code: string, repeat = false) => window.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key: code, code, repeat, shiftKey: false, altKey: false }));

beforeAll(async () => {
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('document', { hidden: false, querySelector: () => null, body: null, activeElement: null });
  vi.stubGlobal('navigator', { getGamepads: () => [pad] });
  vi.stubGlobal('requestAnimationFrame', (f: Frame) => frames.push(f));
  const { installApp } = await import('../src/core/app');
  installApp({ input: { connected: { value: [{ index: 0, type: 'radio', key: 'r' }] }, preview: () => sticks } } as never);
  nav = await import('../src/ui/kit/nav');
  nav.onBack(() => { backs++; });
  nav.installNav();
});
beforeEach(() => { backs = 0; sticks.yaw = 0; nav.navEnabled.value = true; frame(3); });

test('a stick that is still held from the flight has to be let go once', () => {
  nav.navEnabled.value = false;
  sticks.yaw = -1; frame(3);
  nav.navEnabled.value = true; frame(60);
  expect(backs).toBe(0);
  sticks.yaw = 0; frame(2);
  sticks.yaw = -1; frame(2);
  expect(backs).toBe(1);
});
test('a key that goes on repeating from the flight does nothing', () => {
  key('Escape', true);
  expect(backs).toBe(0);
  key('Escape'); expect(backs).toBe(1);
  key('Escape', true); expect(backs).toBe(2);
});
