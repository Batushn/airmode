// The proving ground is built from the same survey as the lessons. Here both are compared with what the prefabs really look like.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { MAPS } from '../src/maps/index';
import map from '../src/maps/proving-ground';
import { CIRCUIT, DIVE, ladderGate, RINGS, SLOT } from '../src/game/lessons/field';
import type { GateSpec } from '../src/game/lessons/types';
import { getPrefab } from '../src/world/prefabs/registry';
import { validateMap } from '../src/world/validate';
import { mapGates, mapSource } from './training.map';

const { object } = mapSource(map);
const close = (g: { matrix: THREE.Matrix4; size: [number, number] }, spec: GateSpec, at = 0.12): void => {
  const p = new THREE.Vector3().setFromMatrixPosition(g.matrix), e = g.matrix.elements;
  expect(p.distanceTo(new THREE.Vector3(...spec.at)), `centre ${p.toArray().map((v) => v.toFixed(2))} instead of ${spec.at}`).toBeLessThan(at);
  const heading = (Math.atan2(-e[8], e[10]) * 180) / Math.PI;
  if (!spec.pitch) expect(Math.abs((((heading - spec.heading) % 360) + 540) % 360 - 180)).toBeLessThan(1.5);
  expect(Math.abs(g.size[0] - spec.size[0])).toBeLessThan(0.25);
  expect(Math.abs(g.size[1] - spec.size[1])).toBeLessThan(0.25);
};

describe('proving ground', () => {
  it('uses known prefabs with known parameters', () => {
    for (const o of map.objects) {
      const d = getPrefab(o.prefab);
      expect(d, `${o.id}: ${o.prefab}`).toBeDefined();
      for (const [k, v] of Object.entries(o.params ?? {})) {
        const spec = d!.params?.find((p) => p.key === k);
        expect(spec, `${o.id}: ${o.prefab} has no parameter ${k}`).toBeDefined();
        if (spec!.type === 'number') { expect(Number(v), `${o.id} ${k}`).toBeGreaterThanOrEqual(spec!.min ?? -1e9); expect(Number(v), `${o.id} ${k}`).toBeLessThanOrEqual(spec!.max ?? 1e9); }
        if (spec!.type === 'select') expect(spec!.options!.map((x) => x.value), `${o.id} ${k}`).toContain(String(v));
      }
    }
    for (const s of map.scatter) for (const i of s.items) expect(getPrefab(i.prefab), i.prefab).toBeDefined();
  });
  it('has no problems', () => {
    expect(validateMap(map, { groundHeight: () => 0, gates: mapGates(map) }).map((p) => p.text.en)).toEqual([]);
  });
  it('puts the gates where the lessons expect them', () => {
    const [club, tour] = mapGates(map);
    CIRCUIT.forEach((g, i) => close(club[i], g));
    close(tour[2], { at: [SLOT.at[0], 1.35, SLOT.at[2]], heading: 0, size: [SLOT.width, SLOT.height] });
    close(tour[3], ladderGate(1, 0));
    close(tour[4], { at: DIVE.at, heading: 0, pitch: -90, size: [DIVE.size, DIVE.size] });
    RINGS.forEach((r, i) => { const o = object(`ring${i + 1}`)!; const p = new THREE.Vector3(...o.openings[0].pos).applyMatrix4(o.matrix); expect(p.distanceTo(new THREE.Vector3(...r.at))).toBeLessThan(0.05); });
  });
  it('keeps solid things out of the clear openings', () => {
    // The slot is as wide as the survey says: the containers beside it end there
    const w = object('slot_w')!.world, e = object('slot_e')!.world;
    expect(e.min.x - w.max.x).toBeGreaterThan(SLOT.width - 0.08);
    expect(e.min.x - w.max.x).toBeLessThan(SLOT.width + 0.08);
    expect(object('tower')!.world.max.y).toBeGreaterThan(33);
    expect(object('high_box')!.world.max.y).toBeGreaterThan(2.55);
    expect(object('high_box')!.world.max.y).toBeLessThan(2.65);
  });
  it('is listed with the same data', () => {
    const entry = MAPS.find((m) => m.id === map.id)!;
    for (const k of ['name', 'blurb', 'category', 'scale', 'difficulty', 'tags', 'drone'] as const) expect(entry[k]).toEqual(map[k]);
    expect(entry.courses).toEqual(map.courses.map(({ id, name, kind, laps, medals, drone }) => ({ id, name, kind, laps, medals, ...(drone ? { drone } : {}) })));
  });
});
