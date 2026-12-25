// A running application without engine: real input module with an invented radio, silent sound, real simulator for the drone numbers.
import { signal } from '@preact/signals';
import { app, installApp, type AppApi, type ReplayCamera, type ReplayControls } from '../src/core/app';
import { paused, settings } from '../src/core/store';
import type { Recording } from '../src/core/types';
import { Input, type GamepadLike } from '../src/input/index';
import { loadSim } from '../src/sim/sim';

export const PADS: Record<string, { id: string; mapping: string; axes: number[]; buttons: number }> = {
  radio: { id: 'EdgeTX Poyraz TX16 Joystick (Vendor: 1209 Product: 4f54)', mapping: '', axes: [.18, -.22, -.35, .05, -1, 0, -1, -1], buttons: 24 },
  gamepad: { id: 'Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)', mapping: 'standard', axes: [0, .02, .1, -.06], buttons: 17 },
};
export function fakeApp(padKind: string): { replay(rec: Recording, t: number): ReplayControls; pad(kind: string | null): void; stop(): void } {
  let pad: GamepadLike | null = null, stamp = 1;
  const plug = (kind: string | null) => { const p = kind ? PADS[kind] : undefined; pad = p ? { id: p.id, index: 0, connected: true, mapping: p.mapping, axes: p.axes, buttons: Array.from({ length: p.buttons }, () => ({ pressed: false, value: 0 })), get timestamp() { return stamp++; } } : null; window.dispatchEvent(new Event(kind ? 'gamepadconnected' : 'gamepaddisconnected')); };
  const input = new Input(settings.value.controls, { gamepads: () => [pad] });
  plug(padKind);
  const idle = () => undefined;
  const audio = new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : idle) }) as AppApi['audio'];
  let replayer: ReplayControls | null = null;
  const fake: AppApi = {
    start: () => new Promise(() => undefined), resume: idle, restart: idle, quit() { replayer = null; }, applyDrone: idle, showroom: idle, edit: async () => undefined, replay: async (r) => { controls(r, 0); },
    get replayer() { return replayer; }, closeReplay: () => false, photo: idle, screenshot: async () => new Blob(), sim: undefined as unknown as AppApi['sim'], input, audio,
  };
  function controls(recording: Recording, t: number): ReplayControls { const time = signal(t); return (replayer = { recording, duration: 78.42, time, playing: signal(true), speed: signal(1), camera: signal<ReplayCamera>('tv'), seek: (x) => { time.value = x; } }); }
  installApp(fake);
  setInterval(() => { if (!paused.value) input.poll(.1); }, 100);
  return { replay: controls, pad: plug, stop() { replayer = null; } };
}
/** Drone numbers need the simulator, 200 KB of wasm. */
export async function withSim(): Promise<AppApi['sim']> { return ((app as { sim: AppApi['sim'] }).sim = await loadSim()); }
