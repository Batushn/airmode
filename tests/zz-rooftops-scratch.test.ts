import { writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { it, vi } from 'vitest';
const surface = (): unknown => new Proxy({ measureText: (s: string) => ({ width: String(s).length * 10 }) } as Record<string | symbol, unknown>, {
  get: (t, k) => (k in t ? t[k] : () => (String(k).startsWith('create') || k === 'getImageData' ? { addColorStop: () => undefined, data: new Uint8ClampedArray(4) } : undefined)),
  set: (t, k, v) => { t[k] = v; return true; },
});
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, style: {}, getContext: surface }) });
// Pictures of leaves are not wanted here
vi.stubGlobal('fetch', () => new Promise(() => undefined));
const { mapMeshes, mapSource } = await import('./training.map');
await import('../src/world/prefabs/indoor/index');
const map = (await import('../src/maps/rooftops')).default;
it('cost', () => {
  const src = mapSource(map, () => 0), out: string[] = [], f = new THREE.Frustum(), cams: [string, number[], number[], number][] = [['start', [-22, 94, 31], [-18, 77, -9], 95], ['bridge', [-8, 58, -85], [0, 54, -108], 95], ['round', [57, 70, -127], [40, 84, -76], 95], ['north', [27, 90, -57], [15, 74, 14], 95], ['uturn', [-24, 95, 68], [-21, 94, 31], 95], ['street', [0, 4, -90], [0, 4, 20], 95]];
  for (const [n, p, t, fov] of cams) {
    const c = new THREE.PerspectiveCamera(fov, 16 / 9, 0.1, 3000); c.position.fromArray(p); c.lookAt(new THREE.Vector3().fromArray(t)); c.updateMatrixWorld(); c.updateProjectionMatrix(); f.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    const by = new Map<string, number>(); let sum = 0;
    for (const o of map.objects) { const b = src.object(o.id)!; if (!f.intersectsBox(b.world)) continue; const sp = b.world.getBoundingSphere(new THREE.Sphere()), d = Math.max(0, sp.center.distanceTo(c.position) - sp.radius);
      for (const q of b.result.parts) { if (q.range && !(d >= q.range[0] && d < q.range[1])) continue; const k = (q.geometry.index?.count ?? q.geometry.getAttribute('position').count) / 3; sum += k; by.set(o.prefab, (by.get(o.prefab) ?? 0) + k); } }
    out.push(`${n}: ${(sum / 1e6).toFixed(2)} M  ${[...by].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([a, b]) => `${a} ${(b / 1e3).toFixed(0)}k`).join(', ')}`);
  }
  writeFileSync('.cache/rooftops-cost.txt', out.join('\n'));
}, 120000);
