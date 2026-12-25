// Blackbox analyser and replay analysis with synthetic flights, without the game.
//   ?view=traces|step|frequency|tuning|real|replay|laps|empty   &lang=tr   &b=1 second log   &csv=1 the log goes through the CSV import
//   &zoom=12.1,12.6 window of the traces   &axis=0..2
// window.__bb holds the state of the analyser for scripted checks, __bb.show(tab) and __bb.mount('replay' | 'laps' | 'blackbox') change the page.
import { render } from 'preact';
import { installApp, type AppApi } from '../src/core/app';
import { toCsv } from '../src/core/analysis/csv';
import { fromSim } from '../src/core/analysis/log';
import { lang, L } from '../src/core/i18n';
import { bus } from '../src/core/events';
import { booted, loadStore, settings } from '../src/core/store';
import type { MapDef, Recording, Vec3 } from '../src/core/types';
import { PRESETS } from '../src/drone/presets';
import { S } from '../src/sim/gen';
import { KitHost } from '../src/ui/kit';
import { presets } from '../src/ui/content';
import * as state from '../src/ui/blackbox/state';
import { Blackbox } from '../src/ui/blackbox';
import { ReplayAnalysis } from '../src/ui/replays';
import { Screen } from '../src/ui/shell';
import '../src/ui/screens/screens.css';
import '../src/core/analysis/markers';
import { syntheticFlight, type FlightOptions } from './blackbox-fixture';

const q = new URLSearchParams(location.search);
const view = q.get('view') ?? 'traces';
await loadStore().catch(() => undefined);
booted.value = true;
settings.value = { ...settings.value, language: q.get('lang') === 'tr' ? 'tr' : 'en' };
lang.value = settings.value.language;
presets.value = PRESETS;

const soft: FlightOptions = { seconds: 40, seed: 7, loop: [[88, 0.44, 0.004], [80, 0.55, 0.004], [60, 0.85, 0.005]], motorNoise: 9, resonance: { hz: 214, amp: 2.2 }, propwash: 16 };
const sharp: FlightOptions = { ...soft, loop: [[105, 0.72, 0.004], [96, 0.75, 0.004], [66, 0.9, 0.005]], motorNoise: 5, resonance: { hz: 214, amp: 0.8 }, propwash: 6 };

// The simulator of the page: a clock for the markers and a blackbox with a synthetic flight.
const simState = new Float32Array(400);
const log = syntheticFlight(soft);
const applied: unknown[] = [];
installApp({ showroom: () => undefined, applyDrone: (d: unknown) => { applied.push(d); }, sim: { state: simState, blackbox: () => (view === 'empty' ? new Float32Array(0) : log) } } as unknown as AppApi);
const at = (t: number, f: () => void): void => { simState[S.time] = t; f(); };
bus.emit('drone:reset');
at(4.2, () => bus.emit('trick', { name: L('Flip', 'Flip'), points: 100 } as never));
at(11.9, () => bus.emit('race:gate', { index: 0, time: 11.9 }));
at(17.3, () => bus.emit('trick', { name: L('Split S', 'Split S'), points: 200 } as never));
at(24.6, () => bus.emit('race:gate', { index: 1, time: 24.6 }));
at(33.1, () => bus.emit('drone:crash', { pos: [0, 0, 0], impulse: 3, speed: 5 }));
/** Three laps of a course with a slower middle lap: brakes too early before the hairpin and takes the last corner wide. */
export function lapRecording(): { rec: Recording; map: MapDef } {
  const hz = 50;
  const line = (u: number, wide: number): Vec3 => {
    const a = u * 2 * Math.PI;
    const w = wide * Math.max(0, Math.cos(a - 5.2)) ** 6;
    const r = 46 + 13 * Math.sin(2 * a) + 7 * Math.sin(3 * a + 0.6) + w * 6;
    return [r * 1.35 * Math.cos(a), 3 + 2.4 * Math.sin(a * 2 + 1) + 1.2 * Math.sin(a * 5), r * Math.sin(a)];
  };
  const rows: number[][] = [];
  let u = -0.03;
  let t = 0;
  const pace = [1, 0.985, 1.03, 1.012];
  while (u < 3.05) {
    const lap = Math.max(0, Math.floor(u));
    const f = u - Math.floor(u);
    const [p, p2] = [line(f, lap === 1 ? 1 : 0), line(f + 1e-3, lap === 1 ? 1 : 0)];
    const per = Math.hypot(p2[0] - p[0], p2[1] - p[1], p2[2] - p[2]) / 1e-3;
    const early = lap === 1 ? 1 - 0.3 * Math.exp(-(((f - 0.36) / 0.035) ** 2)) : 1;
    const speed = (21 + 6 * Math.sin(2 * Math.PI * f * 2 + 2) + 3 * Math.sin(2 * Math.PI * f * 5)) * pace[lap] * early * Math.min(1, 0.25 + t / 1.5);
    const throttle = Math.max(0, Math.min(1, 0.42 + 0.5 * Math.sin(2 * Math.PI * f * 2 + 2.7) * early));
    rows.push([t, ...p, 0, 0, 0, 1, throttle, 0.6 * Math.sin(2 * Math.PI * f * 3 + lap * 0.1), 0.3 + 0.2 * Math.sin(2 * Math.PI * f * 2), 0.35 * Math.sin(2 * Math.PI * f * 3 + 0.5)]);
    u += (speed / per) / hz;
    t += 1 / hz;
  }
  const gates = [0, 0.13, 0.25, 0.38, 0.5, 0.63, 0.76, 0.88].map((g) => ({ pos: line(g, 0), size: [2.4, 2.4] as [number, number] }));
  const map = { version: 1, id: 'dev-course', name: L('Dev course', 'Deneme parkuru'), objects: [], courses: [{ id: 'main', name: L('Main', 'Ana'), kind: 'race', laps: 3, gates, medals: { bronze: 60, silver: 50, gold: 45, author: 40 } }] } as unknown as MapDef;
  return { rec: { version: 1, hz, stride: 12, data: new Float32Array(rows.flat()), drone: PRESETS[0], map: 'dev-course', course: 'main', time: t, date: '2026-12-24T18:30:00.000Z' }, map };
}

const root = document.getElementById('ui')!;
const replay = view === 'replay' || view === 'laps' ? lapRecording() : null;
/** Draws a page of its own: the analyser, or the analysis of a recorded race. */
const mount = (what: string): void => {
  const r = what === 'replay' || what === 'laps' ? lapRecording() : null;
  render(<div class="am" data-nav="pointer">{r ? <Screen section="replays"><ReplayAnalysis key={what} recording={r.rec} map={r.map} others={[]} start={what === 'laps' ? 'laps' : 'flight'} /></Screen> : <Blackbox />}<KitHost /></div>, root);
};
if (q.get('b')) {
  const other = fromSim(syntheticFlight({ ...sharp, seed: q.get('b') === 'other' ? 21 : 7 }), lang.value === 'tr' ? 'D yükseltildi' : 'D raised');
  const { job } = await import('../src/ui/blackbox/jobs');
  state.addLog(other, await job('put', { log: other }), PRESETS[0]);
  state.bId.value = other.id;
}
mount(view);

const wait = async (ok: () => boolean, what: string): Promise<void> => { const t0 = performance.now(); while (!ok()) { if (performance.now() - t0 > 25000) { console.error(`dev page: timeout, ${what}`); return; } await new Promise((r) => setTimeout(r, 30)); } };
const idle = (): boolean => !document.querySelector('.stale, .bb-wait') && !!document.querySelector('.bb canvas, .bb-real, .bb-intro');
const show = async (tab: state.Tab): Promise<string> => { state.tab.value = tab; await new Promise((r) => setTimeout(r, 60)); await wait(idle, tab); await new Promise((r) => setTimeout(r, 120)); return tab; };
(window as unknown as Record<string, unknown>).__bb = { ...state, applied, lang, presets, show, wait, mount };
if (!replay && view !== 'empty') {
  await wait(() => state.aId.value !== null, 'no log');
  if (q.has('csv')) {
    const real = fromSim(syntheticFlight({ ...soft, seed: 7 }), 'x');
    const head = ['H Firmware revision', 'fieldname,fieldvalue', 'Firmware revision,Betaflight 4.5.1 (77d01ba3b) STM32F7X2', 'Craft name,Backyard Five', 'rollPID,"48,85,38"', 'pitchPID,"50,88,42"', 'yawPID,"45,80,0"', 'd_min,"32,36,0"', 'ff_weight,"120,125,120"', 'rates_type,3', 'rc_rates,"12,12,10"', 'rates,"70,70,60"', 'rc_expo,"40,40,30"', 'motor_poles,14', 'gyro_lpf2_static_hz,800'].join('\n');
    await state.importFiles([new File(toCsv(real), 'LOG00012.01.csv'), new File([head], 'LOG00012.01.headers.csv')]);
  }
  if (q.has('axis')) state.axis.value = Number(q.get('axis')) as 0;
  if (view !== 'traces') state.tab.value = view as 'step';
  const z = q.get('zoom')?.split(',').map(Number);
  if (z) { state.view.value = [z[0], z[1]]; state.cursor.value = z[2] ?? null; }
  await new Promise((r) => setTimeout(r, 60));
  await wait(idle, 'still working');
}
await document.fonts.ready;
await new Promise((r) => setTimeout(r, 400));
(window as unknown as { __ready: boolean }).__ready = true;
