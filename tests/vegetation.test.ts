import { describe, expect, it } from 'vitest';
import type * as THREE from 'three';
import { growHedge, growPlant } from '../src/world/vegetation/growth';
import { Canopy, leafGeometry, woodCollider, woodGeometry } from '../src/world/vegetation/mesh';
import { StoneMesh, addBoulder, addTube, boulderShape } from '../src/world/vegetation/rockform';
import { Rng } from '../src/world/vegetation/rand';
import { SPECIES } from '../src/world/vegetation/species';

const cells = Array.from({ length: 4 }, () => ({ u0: 0, v0: 0, u1: 1, v1: 1, aspect: 1, base: 0 }));
const tris = (g: THREE.BufferGeometry): number => (g.index?.count ?? 0) / 3;
const finite = (g: THREE.BufferGeometry): boolean => (g.getAttribute('position').array as Float32Array).every(Number.isFinite);

describe('trees', () => {
  for (const s of Object.values(SPECIES)) {
    it(`${s.id} grows the same way twice and stays inside its budget`, () => {
      const [def] = s.height, rows: string[] = [];
      for (let v = 1; v <= s.variants; v++) {
        const t = performance.now();
        const make = () => (s.habit === 'hedge' ? growHedge(v * 7919 + 13, def, 3, 0.7) : growPlant(s.habit, v * 7919 + 13, def));
        const plant = make(), again = make();
        expect(again.cards.length).toBe(plant.cards.length);
        expect(again.cards.at(-1)?.pos).toEqual(plant.cards.at(-1)?.pos);
        const canopy = new Canopy(plant.cards, s.leaf.area);
        const wood = woodGeometry(plant, { minRadius: def > 3.5 ? 0.0032 : 0.0024, repeat: s.repeat, sway: s.sway, canopy, flare: s.flare, sides: (r) => (r > 0.16 ? 14 : r > 0.09 ? 10 : r > 0.045 ? 7 : r > 0.02 ? 5 : 3) });
        const leaves = leafGeometry(plant, { cells, canopy, sway: s.sway, keep: 1, grow: 1, segments: s.leaf.segments, droop: s.leaf.droop, fold: s.leaf.fold });
        const mid = leafGeometry(plant, { cells, canopy, sway: s.sway, keep: s.mid, grow: 1, segments: 1, droop: 0 });
        const midWood = woodGeometry(plant, { minRadius: def > 3.5 ? s.midWood ?? 0.013 : 0.007, repeat: s.repeat, sway: s.sway, canopy, skip: 2, sides: (r) => (r > 0.1 ? 7 : r > 0.04 ? 4 : 3) });
        const solid = woodCollider(plant, 0.035, 0.035).reduce((n, c) => n + (c.shape === 'mesh' ? tris(c.geometry) : 0), 0);
        expect(finite(wood) && finite(leaves)).toBe(true);
        expect(Math.abs(plant.height / def - 1)).toBeLessThan(0.35);
        expect(tris(wood) + tris(leaves)).toBeLessThan(16000);
        expect(tris(midWood) + tris(mid)).toBeLessThan(4600);
        rows.push(`${s.id} v${v}: ${plant.height.toFixed(1)} m, near ${tris(wood)} + ${tris(leaves)}, mid ${tris(midWood)} + ${tris(mid)}, solid ${solid}, ${plant.cards.length} cards, ${(performance.now() - t).toFixed(0)} ms`);
      }
      if (process.env.VEG) console.log(rows.join('\n'));
    }, 60_000);
  }
});

describe('stone', () => {
  it('boulders are closed enough, finite and point outwards', () => {
    for (let seed = 1; seed < 9; seed++) {
      const m = new StoneMesh();
      addBoulder(m, boulderShape(new Rng(seed), [1.2, 0.8, 1], [0, 0.4, 0]), 8);
      const g = m.geometry(), p = g.getAttribute('position'), n = g.getAttribute('normal');
      expect(finite(g)).toBe(true);
      expect(m.triangles).toBeGreaterThan(600);
      let out = 0;
      for (let i = 0; i < p.count; i++) if (p.getX(i) * n.getX(i) + (p.getY(i) - 0.4) * n.getY(i) + p.getZ(i) * n.getZ(i) > 0) out++;
      expect(out / p.count).toBeGreaterThan(0.9);
      expect(g.boundingBox!.max.y).toBeLessThan(1.9);
    }
  });
  it('columns point outwards', () => {
    const m = new StoneMesh();
    addTube(m, Array.from({ length: 30 }, (_, i) => [0, (i / 29) * 10, 0]), () => 2, 32, { seed: 3, rough: 1, cell: 1.5, close: true, strata: 1 });
    const g = m.geometry(), p = g.getAttribute('position'), n = g.getAttribute('normal');
    let out = 0;
    for (let i = 0; i < p.count; i++) if (p.getX(i) * n.getX(i) + p.getZ(i) * n.getZ(i) > -0.2) out++;
    expect(out / p.count).toBeGreaterThan(0.9);
  });
});
