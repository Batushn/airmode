import * as THREE from 'three';
import { registerPrefabs } from '../../world/prefabs/registry';
import { CATHEDRAL_PREFABS } from './cathedral';
import { HOUSE_PREFABS } from './houses';
import { tamed } from './pieces';
import { TOWN_PREFABS } from './town';

/** Shadow of a passer-by from forty metres on: a block instead of a hundred and fifty triangles of coat and legs. */
const block = { stand: new THREE.BoxGeometry(0.44, 1.68, 0.3).translate(0, 0.84, 0), sit: new THREE.BoxGeometry(0.44, 1.25, 0.5).translate(0, 0.62, -0.1) };

registerPrefabs([
  ...CATHEDRAL_PREFABS, ...HOUSE_PREFABS, ...TOWN_PREFABS,
  // The bicycles have no levels of detail: past 70 m the spokes are not seen anyway
  tamed('sx_bikes', 'bike_rack', ['Bicycle rack', 'Bisiklet parkı'], (parts) => parts.map((q) => ({ ...q, range: [q.range?.[0] ?? 0, Math.min(q.range?.[1] ?? Infinity, 70)] as [number, number] })).filter((q) => q.range[0] < q.range[1])),
  // Tables and chairs throw their shadow only into the near cascade: further out they would be a few texels of noise
  tamed('sx_cafe', 'gl_cafe', ['Café terrace', 'Kafe terası'], (parts) => [
    ...parts.map((q) => (q.castShadow !== false && !q.shadowOnly ? { ...q, castShadow: false } : q)),
    ...parts.filter((q) => q.castShadow !== false && !q.shadowOnly && (q.range?.[0] ?? 0) < 20).map((q) => ({ ...q, shadowOnly: true, castShadow: true, range: [q.range?.[0] ?? 0, Math.min(20, q.range?.[1] ?? Infinity)] as [number, number] })),
  ]),
  // People: every finger counts within 10 m (the figure of Konak keeps it to 16), a coat and two legs from there. The full figure throws the shadow
  // close by, the shadow cascades further out get the block.
  tamed('sx_person', 'kk_person', ['Passer-by', 'Yoldan geçen'], (parts, p) => {
    const near = (r: [number, number] | undefined): [number, number] | undefined => (!r ? r : [r[0] === 16 ? 10 : r[0], r[1] === 16 ? 10 : r[1]]);
    const moved = parts.map((q) => ({ ...q, range: near(q.range) })), far = moved.filter((q) => (q.range?.[0] ?? 0) >= 10), first = far[0];
    if (!first) return moved;
    return [...moved.map((q) => ((q.range?.[0] ?? 0) >= 10 ? { ...q, castShadow: false } : q)), { geometry: p.pose === 'sit' ? block.sit : block.stand, material: first.material, shadowOnly: true, castShadow: true, range: [10, 120] }];
  }),
]);
