// Anonymous statistics as they leave the page: every flight ends exactly once, also when the tab closes or the graphics context is lost,
// the input that flew is the one that was used most, and loading a map is reported before it can take the tab down.
import { signal } from '@preact/signals';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { installApp } from '../src/core/app';
import { bus } from '../src/core/events';
import { route } from '../src/core/store';
import type { DroneConfig, MapDef, SessionRequest } from '../src/core/types';

type Sent = { eventName: string; props: Record<string, string | number> };
const sent: Sent[] = [];
const win = new EventTarget(), doc = Object.assign(new EventTarget(), { hidden: false });
const source = signal<{ source: string }>({ source: 'none' });
let stats: typeof import('../src/game/stats');
let content: typeof import('../src/ui/content');

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  vi.stubEnv('VITE_STATS_HOST', 'https://stats.example');
  vi.stubEnv('VITE_STATS_KEY', 'A-TEST');
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('screen', { width: 1920, height: 1080 });
  vi.stubGlobal('devicePixelRatio', 1);
  vi.stubGlobal('fetch', vi.fn(async (_url: string, o: { body: string }) => { sent.push(...(JSON.parse(o.body) as Sent[])); return { ok: true }; }));
  // The module reads the server from the build environment when it loads.
  stats = await import('../src/game/stats');
  content = await import('../src/ui/content');
  const input = { activeDevice: source, connected: signal([]) };
  stats.startStats({ engine: { stats: { fps: 60, gpuMs: 4, scale: 1 } }, input, gpu: 'Test GPU', returning: true, trouble: null } as unknown as Parameters<typeof stats.startStats>[0]);
  route.value = { screen: 'game' };
});
afterAll(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

const req = { map: { id: 'meadow-gp' }, drone: { id: 'vanta-5' }, mode: 'free' } as unknown as SessionRequest;
const ends = () => sent.filter((e) => e.eventName === 'flight_end');
/** A flight of `seconds`, flown with the keyboard after the first second. */
function fly(seconds: number): void {
  source.value = { source: 'none' };
  bus.emit('session:start', req);
  vi.advanceTimersByTime(1000);
  source.value = { source: 'keyboard' };
  vi.advanceTimersByTime((seconds - 1) * 1000);
}

describe('statistics of a flight', () => {
  it('ends a flight once when the tab closes, with the input that flew most', () => {
    fly(5);
    win.dispatchEvent(new Event('pagehide'));
    expect(ends()).toHaveLength(1);
    expect(ends()[0].props).toMatchObject({ ended: 'closed', input: 'keyboard', map: 'meadow-gp' });
    bus.emit('session:end');
    expect(ends()).toHaveLength(1);
  });
  it('ends a flight that lost its graphics context, and sends it at once', () => {
    fly(3);
    stats.cutFlight('lost');
    expect(ends()).toHaveLength(2);
    expect(ends()[1].props).toMatchObject({ ended: 'lost', input: 'keyboard' });
    bus.emit('session:end');
    win.dispatchEvent(new Event('pagehide'));
    expect(ends()).toHaveLength(2);
  });
  it('says menu for the normal way out, and none when nothing was touched', () => {
    source.value = { source: 'none' };
    bus.emit('session:start', req);
    vi.advanceTimersByTime(3000);
    bus.emit('session:end');
    expect(ends()[2].props).toMatchObject({ ended: 'menu', input: 'none' });
  });
  it('picks the input of most of the flight', () => {
    expect(stats.mostUsed({ none: 9, keyboard: 2, radio: 5 })).toBe('radio');
    expect(stats.mostUsed({ none: 3 })).toBe('none');
    expect(stats.mostUsed({})).toBe('none');
  });
});

describe('statistics of errors', () => {
  it('leaves out the empty reports of scripts from other sites', () => {
    win.dispatchEvent(Object.assign(new Event('error'), { error: null, message: 'Script error.' }));
    win.dispatchEvent(Object.assign(new Event('error'), { error: new TypeError('x is undefined'), message: '' }));
    stats.flushStats();
    const errors = sent.filter((e) => e.eventName === 'error').map((e) => e.props.message);
    expect(errors).toEqual(['TypeError: x is undefined']);
  });
});

describe('statistics of loading a map', () => {
  const map = { id: 'meadow-gp', courses: [] } as unknown as MapDef;
  const info = { id: 'meadow-gp', name: { en: 'Meadow', tr: 'Çayır' }, courses: [], load: async () => map } as unknown as Parameters<typeof content.launch>[0]['map'];
  const drone = { id: 'vanta-5' } as DroneConfig, calls = () => (fetch as unknown as { mock: { calls: unknown[] } }).mock.calls.length;
  beforeAll(() => installApp({ start: async () => {} } as never));
  it('says nothing about a demonstration of the bot', async () => {
    expect(await content.launch({ map: info, drone, mode: 'free', autopilot: 0.6 })).toBe(true);
    expect(sent.filter((e) => e.eventName === 'map_open')).toHaveLength(0);
  });
  it('reports the opening before the map has loaded, in a request of its own', async () => {
    const before = calls(), going = content.launch({ map: info, drone, mode: 'free' });
    const open = sent.filter((e) => e.eventName === 'map_open');
    expect(open).toHaveLength(1);
    expect(open[0].props).toMatchObject({ map: 'meadow-gp', quality: expect.any(String) });
    expect(calls()).toBe(before + 1);
    expect(await going).toBe(true);
  });
});
