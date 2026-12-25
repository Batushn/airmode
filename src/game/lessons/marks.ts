// Marks for goals whose step does not bring its own: whoever writes a lesson only has to say what has to be reached.
import type { Vec3 } from '../../core/types';
import { headingDir } from './flight';
import type { MarkerDef, StepDef, Zone } from './types';

const zone = (z: Zone): MarkerDef[] => {
  if (z.shape === 'box') return [{ kind: 'box', at: z.at, size: [z.half[0] * 2, z.half[1] * 2, z.half[2] * 2], heading: z.heading, color: 'info' }];
  if (z.shape === 'sphere') return [{ kind: 'box', at: z.at, size: [z.r * 1.7, z.r * 1.7, z.r * 1.7], color: 'info' }];
  const h = z.h[1] - z.h[0];
  return [{ kind: 'box', at: [z.at[0], z.at[1] + (z.h[0] + z.h[1]) / 2, z.at[2]], size: [z.r * 1.8, h, z.r * 1.8], color: 'info' }];
};

/** Marks of a step: its own, or what follows from the goal. `spots` are the named places of the map. */
export function stepMarkers(s: StepDef, spots: readonly Vec3[] = []): MarkerDef[] {
  if (s.markers) return s.markers;
  const g = s.goal;
  switch (g.type) {
    case 'hold': return g.zone ? zone(g.zone) : [];
    case 'visit': return g.zones.flatMap(zone);
    case 'spots': return g.spots.flatMap((i): MarkerDef[] => (spots[i] ? [{ kind: 'box', at: spots[i], size: [g.r * 1.4, g.r * 1.4, g.r * 1.4], color: 'info' }, { kind: 'beam', at: [spots[i][0], 0, spots[i][2]], size: [0.5, Math.max(6, spots[i][1] - g.r), 0.5], color: 'info' }] : []));
    case 'land': return [{ kind: 'pad', at: g.at, size: [g.r * 2, 0, g.r * 2] }];
    case 'path': return [{ kind: 'path', path: g.path }];
    case 'track': return [{ kind: 'line', path: g.path, color: 'info' }];
    case 'orbit': {
      const r = (g.radius[0] + g.radius[1]) / 2, y = g.alt ? (g.alt[0] + g.alt[1]) / 2 : g.at[1], turn = g.dir === 'left' ? -1 : 1, from = 180, [x, z] = headingDir(from);
      return [{ kind: 'line', path: { kind: 'circle', at: [g.at[0], y, g.at[2]], r, from, turns: turn }, color: 'info' }, { kind: 'arrow', at: [g.at[0] + x * r, y, g.at[2] + z * r], heading: from + 90 * turn }];
    }
    default: return [];
  }
}
