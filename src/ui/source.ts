// Where the menus get their content from: maps, drones and lessons of the other modules, each in its own chunk.
import { app } from '../core/app';
import type { DroneConfig, DroneStats, MapEntry } from '../core/types';
import type { ContentSource } from './content';

// A glob instead of an import: the interface also starts while a module is missing or being worked on.
const maps = import.meta.glob<{ MAPS: MapEntry[] }>('../maps/index.ts');

export const source: ContentSource = {
  async maps() { const load = Object.values(maps)[0]; return load ? (await load()).MAPS : []; },
  async drones() {
    const [{ PRESETS }, { droneStats }, { toSimParams }] = await Promise.all([import('../drone/presets'), import('../drone/compat'), import('../drone/physics')]);
    // Drones are immutable values, so the object itself is the key.
    const known = new WeakMap<DroneConfig, DroneStats>();
    return {
      presets: PRESETS,
      stats(d) {
        const old = known.get(d);
        if (old) return old;
        try { const s = droneStats(d, app.sim.performance(toSimParams(d))); known.set(d, s); return s; } catch (e) { console.error(`no numbers for ${d.id}`, e); return null; }
      },
    };
  },
  async lessons() { const { LESSONS, CHAPTERS } = await import('../game/lessons'); return { lessons: LESSONS, chapters: CHAPTERS }; },
};
