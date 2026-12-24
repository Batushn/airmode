import type { Part } from '../../core/types';
import type { PartSpec } from './design';
import { BATTERIES } from './batteries';
import { ANTENNAS, CAMERAS, ESCS, EXTRAS, FCS, RECEIVERS, VTXS } from './electronics';
import { FRAMES } from './frames';
import { MOTORS } from './motors';
import { PROPS } from './props';

export const SPECS: PartSpec[] = [...FRAMES, ...MOTORS, ...PROPS, ...BATTERIES, ...ESCS, ...FCS, ...CAMERAS, ...VTXS, ...ANTENNAS, ...RECEIVERS, ...EXTRAS];
export const PARTS: Part[] = SPECS;
const byId = new Map(SPECS.map((p) => [p.id, p]));

export function part<T extends Part>(id: string): T {
  const p = byId.get(id);
  if (!p) throw new Error(`unknown part "${id}"`);
  return p as unknown as T;
}
export const hasPart = (id: string): boolean => byId.has(id);
export * from './design';
export { motorSize } from './motors';
