// The real game with two maps of its own, for scripted checks. Takes the addresses of the game: ?map=dev-field&mode=race&course=gp&autopilot=1&t=8
//   window.__app      the application (session, engine, sim)
//   window.__check    race(seconds), crash(), reset(), switches(n), cost(seconds), calibrate(map), key(code), wait(seconds)
import { boot, frames } from '../src/game/boot';
import { launch, mapInfo } from '../src/ui/content';
import { PRESETS } from '../src/drone/index';
import { S } from '../src/sim/gen';
import { BufferGeometry, Texture } from 'three';
import { FIELD, YARD } from './flight.map';

// The renderer listens to `dispose` of everything it has uploaded, which makes a list of what lives in the memory of the graphics card.
const live = new Map<object, string>();
const describe = (o: BufferGeometry | Texture): string => (o instanceof BufferGeometry
  ? `geometry ${o.type} ${o.name} ${Object.entries(o.attributes).map(([k, v]) => `${k}:${v.count}`).join(' ')}`
  : `texture ${o.constructor.name} ${o.name} ${(o.image as { width?: number } | undefined)?.width ?? '?'} ${((o.source.data as { src?: string } | null)?.src ?? '').slice(-60)}`);
type Listen = (this: object, name: string, ...a: unknown[]) => void;
for (const { prototype: p } of [BufferGeometry, Texture] as unknown as { prototype: { addEventListener: Listen; removeEventListener: Listen } }[]) {
  const { addEventListener: add, removeEventListener: remove } = p;
  p.addEventListener = function (name, ...a) { if (name === 'dispose') live.set(this, describe(this as Texture)); add.call(this, name, ...a); };
  p.removeEventListener = function (name, ...a) { if (name === 'dispose') live.delete(this); remove.call(this, name, ...a); };
}
// three.js only says that some geometry has broken positions, here it says which one and who made it.
for (const name of ['computeBoundingSphere', 'computeBoundingBox'] as const) {
  const make = BufferGeometry.prototype[name];
  BufferGeometry.prototype[name] = function (this: BufferGeometry) {
    make.call(this);
    if (Number.isNaN(name === 'computeBoundingBox' ? this.boundingBox?.min.x : this.boundingSphere?.radius)) console.warn(`broken ${describe(this)}`, new Error().stack?.split('\n').slice(2, 7).join(' < '));
  };
}

const app = await boot({ maps: [FIELD, YARD] });
if (app) {
  const { engine, sim } = app;
  const wait = (s: number): Promise<void> => new Promise((r) => { setTimeout(r, s * 1000); });
  const key = (code: string, hold = 40): Promise<void> => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true }));
    return new Promise((r) => { setTimeout(() => { window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true })); r(); }, hold); });
  };
  const gpu = () => ({ geometries: engine.renderer.info.memory.geometries, textures: engine.renderer.info.memory.textures, programs: engine.renderer.info.programs?.length ?? 0, heap: Math.round(((performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0) / 1e6) });
  const drone = () => { const s = sim.state; return { pos: [s[S.px], s[S.py], s[S.pz]].map((x) => +x.toFixed(2)), speed: +Math.hypot(s[S.vx], s[S.vy], s[S.vz]).toFixed(2), crashed: s[S.crashed], landed: s[S.landed], armed: s[S.armed] }; };
  const race = () => { const r = app.session?.race?.state; return r ? { phase: r.phase, time: +r.time.toFixed(2), lap: r.lap, gate: r.gate, laps: r.lapTimes.map((x) => +x.toFixed(2)), missed: r.missed } : null; };
  Object.assign(window, { __check: {
    wait, key, gpu, drone, race,
    /** Opens and closes maps in turn and reports what is left behind. */
    async switches(n: number) {
      const out: unknown[] = [];
      let known = new Set<object>();
      for (let i = 0; i < n; i++) {
        if (i === 2) known = new Set(live.keys()); // both maps have been here once, from now on nothing may stay
        const info = mapInfo(i % 2 ? 'dev-yard' : 'dev-field');
        if (!info) break;
        const t0 = performance.now();
        await launch({ map: info, drone: PRESETS[0], mode: 'free' });
        const load = performance.now() - t0;
        await frames(app, 20);
        const flying = gpu();
        app.quit();
        await wait(0.3);
        out.push({ map: info.id, load: Math.round(load), flying, after: gpu() });
      }
      const left: Record<string, number> = {};
      for (const [k, what] of live) if (!known.has(k)) left[what] = (left[what] ?? 0) + 1;
      return [...out, { left }];
    },
    /** Author times and medals of every course of a map, flown by the bot with the drone of the course. */
    async calibrate(id: string) {
      const info = mapInfo(id);
      if (!info) return `no map ${id}`;
      const out: Record<string, unknown> = {};
      for (const c of info.courses) {
        const drone = PRESETS.find((d) => d.id === (c.drone ?? info.drone)) ?? PRESETS[0];
        await launch({ map: info, drone, mode: 'race', course: c.id });
        out[c.id] = await app.session?.calibrate().then((r) => ({ drone: drone.id, ...r }), (e: Error) => e.message);
        app.quit();
        await wait(0.2);
      }
      return out;
    },
    /** Mean and worst milliseconds of the parts of a frame. */
    async cost(seconds: number) {
      const sum = { sim: 0, logic: 0, render: 0 }; let worst = 0, n = 0; const from = performance.now(); let last = from, longest = 0;
      while (performance.now() - from < seconds * 1000 && app.session) {
        await frames(app, 1);
        const c = app.session.cost; sum.sim += c.sim; sum.logic += c.logic; sum.render += c.render; worst = Math.max(worst, c.sim); n++;
        const now = performance.now(); longest = Math.max(longest, now - last); last = now;
      }
      const f = (x: number): number => +(x / Math.max(1, n)).toFixed(2);
      return { frames: n, fps: Math.round(n / seconds), sim: f(sum.sim), logic: f(sum.logic), render: f(sum.render), worstSim: +worst.toFixed(2), longestFrame: +longest.toFixed(1), engine: engine.stats };
    },
  } });
}
