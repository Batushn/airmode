// What changed between two versions of a map, found by identity because edits share untouched branches.
import type { MapDef, ObjectDef } from '../core/types';

export interface MapDiff {
  added: ObjectDef[]; updated: ObjectDef[]; removed: string[];
  /** Null: untouched. `full`: has to be generated again. */
  terrain: { sculpt: boolean; paint: boolean; layers: boolean; grass: boolean; full: boolean } | null;
  water: boolean; scatter: boolean; env: boolean; courses: boolean; spawns: boolean; spots: boolean; probe: boolean;
}
const NOTHING: MapDiff = { added: [], updated: [], removed: [], terrain: null, water: false, scatter: false, env: false, courses: false, spawns: false, spots: false, probe: false };

export function diffMaps(a: MapDef, b: MapDef): MapDiff {
  if (a === b) return NOTHING;
  const d: MapDiff = { ...NOTHING, added: [], updated: [], removed: [] };
  if (a.objects !== b.objects) {
    const old = new Map(a.objects.map((o) => [o.id, o]));
    for (const o of b.objects) {
      const prev = old.get(o.id);
      if (!prev) d.added.push(o); else if (prev !== o) d.updated.push(o);
      old.delete(o.id);
    }
    d.removed = [...old.keys()];
  }
  const ta = a.terrain, tb = b.terrain;
  if (ta !== tb) {
    const keys = new Set([...Object.keys(ta ?? {}), ...Object.keys(tb ?? {})] as (keyof NonNullable<typeof ta>)[]);
    for (const k of keys) {
      if (ta && tb && ta[k] === tb[k]) continue;
      d.terrain ??= { sculpt: false, paint: false, layers: false, grass: false, full: false };
      d.terrain[ta && tb && (k === 'sculpt' || k === 'paint' || k === 'layers' || k === 'grass') ? k : 'full'] = true;
    }
  }
  d.water = a.water !== b.water;
  d.scatter = a.scatter !== b.scatter;
  d.env = a.env !== b.env;
  d.courses = a.courses !== b.courses;
  d.spawns = a.spawns !== b.spawns;
  d.spots = a.spots !== b.spots;
  d.probe = a.probe !== b.probe;
  return d;
}
export const nothingChanged = (d: MapDiff): boolean =>
  !d.added.length && !d.updated.length && !d.removed.length && !d.terrain && !d.water && !d.scatter && !d.env && !d.courses && !d.spawns && !d.spots && !d.probe;
