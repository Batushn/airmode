import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { deflateSync } from 'fflate';
import type { CourseDef, MapDef, ObjectDef, ResolvedGate, Vec3 } from '../src/core/types';
import { resolveGate } from '../src/world/gates';
import { L } from '../src/core/i18n';
import { History } from '../src/editor/history';
import { diffMaps, nothingChanged } from '../src/editor/diff';
import * as X from '../src/editor/xform';
import * as ops from '../src/editor/ops';
import * as C from '../src/editor/course';
import * as B from '../src/editor/brush';
import { fold, searchPrefabs } from '../src/editor/search';
import { MOODS, PALETTES, SHAPES, mixes, withRoad } from '../src/editor/presets';
import { duplicateMap, TEMPLATES } from '../src/editor/templates';
import { Autosave, loadVersions, openVersion, pushVersion, slugOf, VERSIONS } from '../src/editor/storage';
import { userMaps } from '../src/core/store';
import { allPrefabs, getPrefab, loadPrefabModules } from '../src/world/prefabs/registry';
import { validateMap } from '../src/world/validate';
import { MapFormatError, clipText, formatMap, inflateCapped, packMap, parseClip, parseMapText, parseShareHash, sanitizeMap, shareUrl, toBase64Url } from '../src/editor/codec';

const flat = (): number => 0;
const slope = (x: number): number => x * 0.5;
const obj = (id: string, pos: Vec3, more: Partial<ObjectDef> = {}): ObjectDef => ({ id, prefab: 'box', pos, ...more });
const map = (objects: ObjectDef[] = [], more: Partial<MapDef> = {}): MapDef => ({
  version: 1, id: 'user-test', name: L('Test', 'Deneme'), author: 'Pilot', blurb: L('', ''), category: 'race', scale: 'normal', difficulty: 2, tags: [], env: { sky: 'noon_clouds' },
  objects, scatter: [], spawns: [{ pos: [0, 0.1, 0], yaw: 0, snap: true }], courses: [], bounds: { radius: 200, ceiling: 100 }, ...more,
});
const near = (a: readonly number[], b: readonly number[], eps = 1e-3): void => { a.forEach((v, i) => expect(Math.abs(v - b[i]), `${a} vs ${b}`).toBeLessThan(eps)); };

describe('history', () => {
  it('undoes and redoes every edit including the selection', () => {
    const h = new History(map([obj('o1', [0, 0, 0])]));
    const first = h.map.value;
    h.select(['o:o1']);
    h.edit(L('Move', 'Taşı'), (m) => X.setXforms(m, new Map([['o:o1', { pos: [5, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1] }]]), flat));
    h.edit(L('Delete', 'Sil'), (m) => ops.removeRefs(m, ['o:o1']), { sel: [] });
    expect(h.map.value.objects).toHaveLength(0);
    h.undo();
    expect(h.sel.value).toEqual(['o:o1']);
    expect(h.map.value.objects[0].pos[0]).toBe(5);
    h.undo();
    expect(h.map.value).toBe(first);
    h.redo(); h.redo();
    expect(h.map.value.objects).toHaveLength(0);
    expect(h.redo()).toBeNull();
  });
  it('coalesces a slider drag and separates later edits', () => {
    let now = 0;
    const h = new History(map(), () => now);
    for (let i = 1; i <= 10; i++) { now += 50; h.edit(L('Exposure', 'Pozlama'), (m) => ({ ...m, env: { ...m.env, exposure: i / 10 } }), { key: 'exposure' }); }
    expect(h.past.value).toHaveLength(1);
    now += 5000;
    h.edit(L('Exposure', 'Pozlama'), (m) => ({ ...m, env: { ...m.env, exposure: 2 } }), { key: 'exposure' });
    expect(h.past.value).toHaveLength(2);
    h.undo(); expect(h.map.value.env.exposure).toBe(1);
    h.undo(); expect(h.map.value.env.exposure).toBeUndefined();
  });
  it('turns a drag into one step and can cancel it', () => {
    const h = new History(map([obj('o1', [0, 0, 0])]));
    const base = h.map.value;
    h.begin(L('Move', 'Taşı'));
    for (let i = 0; i < 5; i++) h.preview(X.setXforms(h.base, new Map([['o:o1', { pos: [i, 0, 0] as Vec3, rot: [0, 0, 0], scale: [1, 1, 1] }]]), flat));
    h.cancel();
    expect(h.map.value).toBe(base);
    expect(h.past.value).toHaveLength(0);
    h.begin(L('Move', 'Taşı'));
    h.preview(X.setXforms(h.base, new Map([['o:o1', { pos: [3, 0, 0] as Vec3, rot: [0, 0, 0], scale: [1, 1, 1] }]]), flat));
    expect(h.commit()).toBe(true);
    expect(h.past.value).toHaveLength(1);
  });
});

describe('diff', () => {
  it('reports only what changed', () => {
    const a = map([obj('o1', [0, 0, 0]), obj('o2', [1, 0, 0])], { terrain: { size: 100, resolution: 129, ops: [], layers: [] } });
    const b = { ...a, objects: [a.objects[0], { ...a.objects[1], pos: [2, 0, 0] as Vec3 }, obj('o3', [3, 0, 0])] };
    const d = diffMaps(a, b);
    expect([d.added.map((o) => o.id), d.updated.map((o) => o.id), d.removed, d.terrain]).toEqual([['o3'], ['o2'], [], null]);
    expect(diffMaps(b, a).removed).toEqual(['o3']);
    expect(diffMaps(a, { ...a, terrain: { ...a.terrain!, sculpt: 'x' } }).terrain).toMatchObject({ sculpt: true, full: false });
    expect(diffMaps(a, { ...a, terrain: { ...a.terrain!, size: 200, sculpt: 'x' } }).terrain).toMatchObject({ sculpt: true, full: true });
    expect(nothingChanged(diffMaps(a, { ...a }))).toBe(true);
  });
});

describe('placement math', () => {
  it('keeps the offset of snapped objects when they move over terrain', () => {
    const o = obj('o1', [10, 0.5, 0], { snap: true });
    const x = X.objectXform(o, slope);
    near(x.pos, [10, 5.5, 0]);
    const m = X.setXforms(map([o]), new Map([['o:o1', { ...x, pos: [20, 10.5, 0] }]]), slope);
    near(m.objects[0].pos, [20, 0.5, 0]);
  });
  it('rotates euler angles through quaternions without drift', () => {
    for (const r of [[10, 20, 30], [-40, 170, 5], [0, -90, 0]] as Vec3[]) near(X.fromQuat(X.toQuat(r)), r, 0.02);
  });
  it('rotates a group around its pivot', () => {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
    const r = X.rotatedAround({ pos: [2, 1, 0], rot: [0, 0, 0], scale: [1, 1, 1] }, [0, 0, 0], q);
    near(r.pos, [0, 1, -2]); near(r.rot, [0, 90, 0], 0.02);
  });
  it('mirrors the direction of flight', () => {
    for (const yaw of [0, 35, 90, -130]) {
      const [dx, dz] = X.dirOf(yaw);
      const at: X.Xform = { pos: [3, 0, 4], rot: [0, yaw, 0], scale: [1, 1, 1] };
      const mx = X.mirrored(at, [0, 0, 0], 'x'), mz = X.mirrored(at, [0, 0, 0], 'z');
      near(mx.pos, [-3, 0, 4]); near(X.dirOf(mx.rot[1]), [-dx, dz]);
      near(mz.pos, [3, 0, -4]); near(X.dirOf(mz.rot[1]), [dx, -dz]);
    }
  });
  it('makes linear, full circle and arc arrays', () => {
    const one: X.Xform[] = [{ pos: [5, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1] }];
    const lin = X.linearArray(one, 4, [2, 0, 1]);
    expect(lin).toHaveLength(3); near(lin[2][0].pos, [11, 0, 3]);
    const ring = X.radialArray(one, 4, [0, 0, 0], 360, true);
    near(ring[1][0].pos, [-5, 0, 0]); near([Math.abs(ring[1][0].rot[1])], [180], 0.02);
    const arc = X.radialArray(one, 3, [0, 0, 0], 180, false);
    near(arc[1][0].pos, [-5, 0, 0]); near(arc[1][0].rot, [0, 0, 0]);
  });
  it('makes a row along a curve that keeps distance and angle to it', () => {
    // A barrier 3 m beside a straight line, turned 90 degrees to it
    const line: Vec3[] = [[0, 2, 0], [0, 2, -40]], x: X.Xform = { pos: [3, 0, -10], rot: [0, 90, 0], scale: [1, 1, 1] };
    const row = X.pathArray([x], 4, x.pos, line, false, () => true);
    expect(row).toHaveLength(3);
    row.forEach(([c], i) => { near(c.pos, [3, 0, -20 - i * 10]); near(c.rot, [0, 90, 0]); });
    // Round a square lap: always outside, evenly spaced, back at the start after `count` steps
    const lap: Vec3[] = [[0, 1, 0], [20, 1, 0], [20, 1, 20], [0, 1, 20]], y: X.Xform = { pos: [10, 0, -2], rot: [0, -90, 0], scale: [1, 1, 1] };
    const round = X.pathArray([y], 4, y.pos, lap, true, () => true).map(([c]) => c);
    near(round[0].pos, [22, 0, 10]); near(round[1].pos, [10, 0, 22]); near(round[2].pos, [-2, 0, 10]);
    near(round.map((c) => X.wrapDeg(c.rot[1] - round[0].rot[1])), [0, -90, 180]);
    // On a drawn curve the row climbs with it
    expect(X.pathArray([x], 3, [0, 0, 0], [[0, 0, 0], [0, 6, -10]], false, () => false)[1][0].pos[1]).toBeCloseTo(6);
    expect(X.smoothCurve([[0, 0, 0], [10, 0, 0], [10, 0, 10]], 1).length).toBeGreaterThan(15);
    // but a piece that follows the terrain gets its height from there alone, not a second time from the curve
    const hill = (px: number, pz: number): number => px * 0.1 - pz * 0.5, o = obj('o1', [0, 0, 0], { snap: true }), at = X.objectXform(o, hill);
    const [[up]] = X.pathArray([at], 2, at.pos, [[0, 0, 0], [0, 10, -20]], false, () => true);
    expect(X.withXform(o, X.followGround(at, up, hill), hill).pos).toEqual([0, 0, -20]);
  });
  it('aligns and distributes by bounds', () => {
    const xs = [0, 1, 10].map((x): X.Xform => ({ pos: [x, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1] }));
    const halves = [1, 0.5, 1];
    const boxes = xs.map((x, i) => new THREE.Box3(new THREE.Vector3(x.pos[0] - halves[i], 0, -1), new THREE.Vector3(x.pos[0] + halves[i], 1, 1)));
    const d = X.distributed(xs, boxes, 0);
    near(d.map((x) => x.pos[0]), [0, 5, 10]);
    near(X.aligned(xs, boxes, 0, 'min').map((x) => x.pos[0]), [0, -0.5, 0]);
  });
  it('snaps walls face to face, flush and in the turned frame of the neighbour', () => {
    const b = new THREE.Box3(new THREE.Vector3(-2, 0, -0.1), new THREE.Vector3(2, 3, 0.1));
    const wall = X.obbOf({ pos: [0, 0, 0], rot: [0, 30, 0], scale: [1, 1, 1] }, b);
    const [dx, dz] = X.dirOf(30 - 90); // local +X of a wall with yaw 30
    const moving = X.obbOf({ pos: [dx * 4.2 + 0.05, 0.1, dz * 4.2 + 0.03], rot: [0, 33, 0], scale: [1, 1, 1] }, b);
    const hit = X.snapToNeighbours(moving, [wall], 0.5)!;
    expect(hit).not.toBeNull();
    expect(hit.yaw).toBeCloseTo(30);
    near([moving.center[0] + hit.delta[0], moving.center[1] + hit.delta[1], moving.center[2] + hit.delta[2]], [dx * 4, 1.5, dz * 4]);
    expect(X.snapToNeighbours(X.obbOf({ pos: [30, 0, 0], rot: [0, 30, 0], scale: [1, 1, 1] }, b), [wall], 0.5)).toBeNull();
  });
  it('puts a piece upright on a slope', () => {
    const r = X.alignToNormal(40, [0.3, 0.9, 0]);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(X.toQuat(r));
    near(up.toArray(), new THREE.Vector3(0.3, 0.9, 0).normalize().toArray(), 1e-3);
  });
});

describe('map operations', () => {
  const withCourse = map([obj('o1', [0, 0, 0]), obj('o2', [0, 0, -20]), obj('o7', [5, 0, 0], { group: 'g1' })], {
    courses: [{ id: 'c', name: L('c', 'c'), kind: 'race', laps: 3, gates: [{ object: 'o1' }, { object: 'o2' }, { pos: [0, 2, -40] }], medals: { bronze: 0, silver: 0, gold: 0, author: 0 }, line: [[0, 0, 0]] }],
  });
  it('removes gates together with their object and keeps one start block', () => {
    const m = ops.removeRefs(withCourse, ['o:o1', 's:0']);
    expect(m.courses[0].gates).toEqual([{ object: 'o2' }, { pos: [0, 2, -40] }]);
    expect(m.courses[0].line).toBeUndefined();
    expect(m.spawns).toHaveLength(1);
    expect(withCourse.courses[0].gates).toHaveLength(3);
  });
  it('gives copies fresh ids and groups', () => {
    const { objects } = ops.cloneObjects(withCourse, [withCourse.objects[2], withCourse.objects[0]]);
    expect(objects.map((o) => o.id)).toEqual(['o8', 'o9']);
    expect(objects[0].group).toBe('g2');
  });
  it('expands groups', () => {
    const m = ops.setGroup(withCourse, new Set(['o1']), 'g1');
    expect(ops.expandGroups(m, ['o:o7']).sort()).toEqual(['o:o1', 'o:o7']);
  });
  it('pastes objects and gates from another map', () => {
    const clip = parseClip(clipText([withCourse.objects[0]], [{ object: 'o1', opening: 1 }], [0, 0, 0]))!;
    const target = map([], { courses: [{ ...withCourse.courses[0], gates: [] }] });
    const r = ops.pasteClip(target, clip, [10, 0, 10], 'c');
    near(r.map.objects[0].pos, [10, 0, 10]);
    expect(r.map.courses[0].gates).toEqual([{ object: r.map.objects[0].id, opening: 1 }]);
    expect(parseClip('hello')).toBeNull();
  });
});

describe('course', () => {
  const ring = (n: number, r: number): Vec3[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [Math.cos(a) * r, 2, Math.sin(a) * r] as Vec3; });
  const gatesOf = (pts: Vec3[], size: [number, number] = [2, 2]): ResolvedGate[] => { const yaws = C.flowYaws(pts, true); return pts.map((p, i) => resolveGate({ pos: p, rot: [0, yaws[i], 0], size }, { object: () => undefined })); };
  const course = (n: number, laps = 3): CourseDef => ({ ...C.newCourse(map()), laps, gates: Array.from({ length: n }, () => ({ pos: [0, 0, 0] as Vec3 })) });
  it('turns gates along the flow of the course', () => {
    const y = C.flowYaws([[0, 0, 0], [0, 0, -10], [10, 0, -10]], false);
    near([y[0], y[1], y[2]], [0, -45, -90], 0.01);
    ring(8, 20).forEach((p, i, all) => { const [x, z] = X.dirOf(C.flowYaws(all, true)[i]); expect(Math.abs(x * p[0] + z * p[2])).toBeLessThan(1e-6); });
  });
  it('finds a line through all openings and a believable time', () => {
    const pts: Vec3[] = [[0, 2, 0], [0, 2, -40], [35, 3, -55], [60, 2, -20], [40, 6, 10], [20, 2, 25]];
    const r = C.estimateCourse(course(6), gatesOf(pts), 'normal')!;
    for (const g of pts) expect(Math.min(...r.points.map((p) => Math.hypot(p[0] - g[0], p[1] - g[1], p[2] - g[2])))).toBeLessThan(1.1);
    expect(r.length).toBeGreaterThan(200);
    expect(r.lap).toBeGreaterThan(8); expect(r.lap).toBeLessThan(25);
    expect(r.total).toBeGreaterThan(r.lap * 2.9);
    expect(r.points.length).toBeLessThan(1900);
  });
  it('is slower for a whoop and needs two gates', () => {
    const g = gatesOf(ring(6, 6), [0.7, 0.7]);
    expect(C.estimateCourse(course(6), g, 'whoop')!.lap).toBeGreaterThan(2);
    expect(C.estimateCourse(course(1), g.slice(0, 1), 'whoop')).toBeNull();
  });
  it('turns all gates to the course, also those that are flown from behind, and leaves the rest alone', () => {
    const at: Vec3[] = [[0, 0, 0], [0, 0, -20], [20, 0, -20], [20, 0, 0]];
    const m = map(at.map((p, i) => obj(`o${i + 1}`, p, { rot: [0, 33, 0] })), { courses: [{ id: 'c', name: L('C', 'C'), kind: 'race', laps: 3, gates: [{ object: 'o1' }, { object: 'o2', rot: [0, 180, 0] }, { object: 'o3' }, { pos: [20, 1, 0], rot: [0, 5, 0], size: [2, 2] }], medals: { bronze: 4, silver: 3, gold: 2, author: 1 } }] });
    const out = C.aimCourse(m, 'c', flat, (g) => (g.object === 'o3' ? null : g.rot?.[1] ?? 0));
    const yaw = (id: string): number => out.objects.find((o) => o.id === id)!.rot?.[1] ?? 0;
    expect(yaw('o1')).toBeCloseTo(45, 1);
    expect(X.wrapDeg(yaw('o2') + 180)).toBeCloseTo(-45, 1);
    expect(yaw('o3')).toBe(33);
    expect(out.courses[0].gates[3].rot![1]).toBeCloseTo(135, 1);
    expect(C.aimCourse(out, 'c', flat, (g) => (g.object === 'o3' ? null : g.rot?.[1] ?? 0))).toBe(out);
  });
  it('reverses a circuit but keeps gate 1, and never turns a building around', async () => {
    await loadPrefabModules();
    const m = map([obj('o1', [0, 0, 0], { prefab: 'gate_5ft' }), obj('o2', [0, 0, -20]), obj('o3', [20, 0, -20])], { courses: [{ ...C.newCourse(map()), id: 'c', gates: [{ object: 'o1' }, { object: 'o2' }, { object: 'o3' }] }] });
    const r = C.reverseCourse(m, 'c');
    expect(r.courses[0].gates.map((g) => g.object)).toEqual(['o1', 'o3', 'o2']);
    expect(Math.abs(r.objects[0].rot![1])).toBe(180);
    expect(r.courses[0].gates[0].rot).toBeUndefined();
    expect(r.objects[1].rot).toBeUndefined();
    expect(Math.abs(r.courses[0].gates[2].rot![1])).toBe(180);
    expect(C.moveGate(m.courses[0], 0, 2).gates.map((g) => g.object)).toEqual(['o2', 'o3', 'o1']);
  }, 60_000);
});

describe('files and links', () => {
  const full = map([obj('o1', [1, 0, 2], { snap: true, rot: [0, 90, 0], params: { color: '#ff0000', height: 2 } })], { terrain: { size: 400, resolution: 257, ops: [{ op: 'flat', height: 0 }], layers: [{ texture: 'leafy_grass' }] } });
  it('gives every map a file name that the community folder accepts', () => {
    const slug = (en: string): string => slugOf({ id: 'user-1', name: L(en, en) });
    expect(slug('Çöl_Işığı  GP #2')).toBe('col-isigi-gp-2');
    expect(slug('İSTANBUL')).toBe('istanbul');
    expect(slug('空の道')).toBe('map');
    expect(slug('--'.padEnd(200, 'a-'))).toMatch(/^[a-z0-9][a-z0-9-]*[a-z0-9]$/);
  });
  it('survives link, file and hash', () => {
    expect(parseShareHash(shareUrl(full, 'https://x.org/airmode/?a=1#old'))).toEqual(full);
    expect(parseMapText(formatMap(full))).toEqual(full);
    expect(parseMapText(packMap(full))).toEqual(full);
    expect(parseShareHash('#settings')).toBeNull();
    expect(packMap(full).length).toBeLessThan(260);
  });
  it('refuses damaged, newer and hostile input', () => {
    expect(() => parseShareHash('#map=1.abc$')).toThrow(MapFormatError);
    expect(() => parseShareHash('#map=9.abcd')).toThrow(MapFormatError);
    expect(() => parseShareHash(`#map=${packMap(full).slice(0, -20)}`)).toThrow(MapFormatError);
    expect(() => parseMapText('{"version":1')).toThrow(MapFormatError);
    expect(() => sanitizeMap({ version: 2, objects: [] })).toThrow(MapFormatError);
    expect(() => sanitizeMap([])).toThrow(MapFormatError);
    const bomb = deflateSync(new Uint8Array(30_000_000));
    expect(() => inflateCapped(bomb, 1_000_000)).toThrow(MapFormatError);
    expect(() => parseMapText(`1.${toBase64Url(bomb)}`)).toThrow(MapFormatError);
  });
  it('repairs what it can', () => {
    const m = sanitizeMap(JSON.parse(`{"version":1,"id":"<img>","name":"Hi","objects":[{"prefab":"a","id":"x","pos":[1,null,1e99]},{"prefab":"b","id":"x","params":{"c":"#123","n":{"deep":1}}},7],
      "env":{"sky":"../../etc"},"courses":[{"gates":[{"object":"x"}],"laps":1000}]}`));
    expect(m.objects).toHaveLength(2);
    expect(new Set(m.objects.map((o) => o.id)).size).toBe(2);
    expect(m.objects.flatMap((o) => o.pos).every((v) => Number.isFinite(v) && Math.abs(v) < 1e4)).toBe(true);
    expect(m.env.sky).toBe('noon_clouds');
    expect(m.spawns.length).toBeGreaterThan(0);
  });
});

describe('terrain brushes', () => {
  const grid = (n = 129, size = 128, f: (x: number, z: number) => number = () => 0): B.HeightGrid => {
    const heights = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) heights[j * n + i] = f(i - 64, j - 64);
    return { n, size, heights };
  };
  const brush = (x: number, z: number, more: Partial<B.Brush> = {}): B.Brush => ({ x, z, radius: 8, strength: 0.5, hardness: 0.3, ...more });
  it('raises inside the brush only', () => {
    const g = grid(); const s = new B.Sculptor(g);
    const r = s.dab('raise', brush(10, -5), 0.1)!;
    expect(r).toEqual({ x0: 66, x1: 82, z0: 51, z1: 67 });
    expect(B.sampleHeight(g, 10, -5)).toBeGreaterThan(0.1);
    expect(B.sampleHeight(g, 20, -5)).toBe(0);
    s.dab('lower', brush(10, -5), 0.1);
    expect(Math.abs(B.sampleHeight(g, 10, -5))).toBeLessThan(1e-5);
    expect(s.dab('raise', brush(500, 0), 0.1)).toBeNull();
  });
  it('gives the same result at 30 and 120 fps', () => {
    const a = grid(), b = grid();
    const sa = new B.Sculptor(a), sb = new B.Sculptor(b);
    for (let i = 0; i < 30; i++) { sa.dab('raise', brush(0, 0), 1 / 30); sa.dab('flatten', brush(0, 0), 1 / 30, 3); }
    for (let i = 0; i < 120; i++) { sb.dab('raise', brush(0, 0), 1 / 120); sb.dab('flatten', brush(0, 0), 1 / 120, 3); }
    expect(Math.abs(B.sampleHeight(a, 0, 0) - B.sampleHeight(b, 0, 0))).toBeLessThan(0.15);
  });
  it('smooths, flattens and builds ramps', () => {
    const g = grid(129, 128, (x) => (x % 2 ? 1 : 0)); const s = new B.Sculptor(g);
    for (let i = 0; i < 60; i++) s.dab('smooth', brush(0, 0, { strength: 1 }), 1 / 60);
    expect(Math.abs(B.sampleHeight(g, 0, 0) - B.sampleHeight(g, 1, 0))).toBeLessThan(0.1);
    const f = grid(); const base = f.heights.slice();
    new B.Sculptor(f).ramp({ x: -20, z: 0, y: 0 }, { x: 20, z: 0, y: 10 }, 5, 0.5, base);
    expect(B.sampleHeight(f, 0, 0)).toBeCloseTo(5, 1);
    expect(B.sampleHeight(f, 10, 1)).toBeCloseTo(7.5, 1);
    expect(B.sampleHeight(f, 0, 12)).toBe(0);
  });
  it('erodes without creating or losing much soil', () => {
    const g = grid(129, 128, (x, z) => 12 - Math.hypot(x, z) * 0.3 + Math.sin(x) * 0.4);
    const sum = (h: Float32Array): number => h.reduce((a, b) => a + b, 0);
    const before = sum(g.heights), first = g.heights.slice();
    const s = new B.Sculptor(g);
    for (let i = 0; i < 60; i++) s.dab('erode', brush(0, 0, { radius: 20, strength: 1 }), 1 / 60);
    const moved = g.heights.reduce((a, h, i) => a + Math.abs(h - first[i]), 0);
    expect(moved).toBeGreaterThan(50);
    expect(Math.abs(sum(g.heights) - before)).toBeLessThan(moved * 0.25);
    expect(g.heights.every(Number.isFinite)).toBe(true);
    expect(Math.max(...g.heights)).toBeLessThan(14);
  });
  it('keeps paint in its place when the terrain grows', () => {
    const d = new Uint8Array(B.PAINT_N * B.PAINT_N * 4), px = (size: number, x: number): number => (Math.round((x / size + 0.5) * (B.PAINT_N - 1)) + (B.PAINT_N >> 1) * B.PAINT_N) * 4;
    for (let i = 0; i < 40; i++) B.paintDab(d, 200, 0, { x: 50, z: 0, radius: 10, strength: 1, hardness: 1 }, 0.05);
    const big = B.resamplePaint(d, 200, 400);
    expect(d[px(200, 50)]).toBeGreaterThan(240);
    expect(big[px(400, 50)]).toBeGreaterThan(240);
    expect(big[px(400, 100)]).toBe(0);
    expect(big[px(400, -190)]).toBe(0);
  });
  it('paints one layer over another and stores everything', () => {
    const d = new Uint8Array(B.PAINT_N ** 2 * 4);
    const at = (x: number, z: number): number[] => { const k = (Math.round(((z + 100) / 200) * 511) * 512 + Math.round(((x + 100) / 200) * 511)) * 4; return [...d.subarray(k, k + 4)]; };
    for (let i = 0; i < 90; i++) B.paintDab(d, 200, 1, brush(20, 30, { strength: 1 }), 1 / 60);
    expect(at(20, 30)).toEqual([0, 255, 0, 0]); expect(at(40, 30)).toEqual([0, 0, 0, 0]);
    for (let i = 0; i < 90; i++) B.paintDab(d, 200, 0, brush(20, 30, { strength: 1 }), 1 / 60);
    expect(at(20, 30)).toEqual([255, 0, 0, 0]);
    expect(B.decodePaint(B.encodePaint(d))).toEqual(d);
    const g = grid(); new B.Sculptor(g).dab('raise', brush(0, 0), 0.5);
    const back = B.decodeSculpt(B.encodeSculpt(g.heights), 129);
    expect(back.every((v, i) => Math.abs(v - g.heights[i]) <= 0.0051)).toBe(true);
    expect(B.encodeSculpt(new Float32Array(9))).toBeUndefined();
    expect(B.decodeSculpt('garbage!', 129).every((v) => v === 0)).toBe(true);
    const big = B.resampleSculpt(g.heights, g, { n: 257, size: 256 });
    expect(Math.abs(big[128 * 257 + 128] - B.sampleHeight(g, 0, 0))).toBeLessThan(1e-4);
    expect(big[0]).toBe(0);
  });
});

describe('templates and presets', () => {
  beforeAll(loadPrefabModules, 60_000);
  it('every template is a sound map that survives a link', () => {
    for (const t of TEMPLATES) {
      const m = t.make('Pilot');
      expect(validateMap(m).filter((p) => p.level === 'error'), t.id).toEqual([]);
      expect(sanitizeMap(JSON.parse(formatMap(m))), t.id).toEqual(m);
      expect(shareUrl(m, 'https://x.example/').length, t.id).toBeLessThan(8000);
      expect(m.objects.length + (m.terrain ? 1 : 0), t.id).toBeGreaterThan(0);
      for (const o of m.objects) expect(getPrefab(o.prefab)!.params?.map((p) => p.key) ?? [], `${t.id} ${o.prefab}`).toEqual(expect.arrayContaining(Object.keys(o.params ?? {})));
    }
  });
  it('terrain shapes and moods stay inside the limits of the format', () => {
    const base = TEMPLATES[0].make('Pilot');
    for (const s of SHAPES) for (const size of [64, 300, 1600]) { const m = { ...base, terrain: { ...base.terrain!, size, ops: s.ops(size, 2, 7) } }; expect(sanitizeMap(JSON.parse(JSON.stringify(m))).terrain, `${s.id} ${size}`).toEqual(m.terrain); }
    for (const x of MOODS) expect(sanitizeMap(JSON.parse(JSON.stringify({ ...base, env: x.env }))).env, x.id).toEqual(x.env);
  });
  it('a road gets a surface, below the paint, and stays inside of six materials', () => {
    const t = TEMPLATES[0].make('Pilot').terrain!, road = { ...t, ops: [...t.ops, { op: 'path' as const, points: [[0, 0], [9, 9]] as [number, number][], width: 4, falloff: 2, smooth: 4 }] };
    expect(withRoad(t)).toBe(t);
    const r = withRoad(road), at = r.layers.findIndex((l) => l.mask === 'path');
    expect(r.layers.length).toBeLessThanOrEqual(6);
    expect(at).toBeGreaterThan(0);
    expect(r.layers.findIndex((l) => l.mask?.startsWith('paint'))).toBeGreaterThan(at);
    expect(withRoad(r)).toBe(r);
    const full = { ...road, layers: PALETTES[0].layers };
    expect(withRoad(full).layers).toHaveLength(6);
    expect(withRoad({ ...full, paint: 'x' }).layers).toBe(full.layers);
  });
  it('planting mixes only use pieces that exist', () => {
    expect(mixes().length).toBeGreaterThan(3);
    for (const m of mixes()) for (const i of m.recipe.items) expect(getPrefab(i.prefab), i.prefab).toBeDefined();
  });
  it('a container may be a gate when it can be flown through', () => {
    const m = map([obj('o1', [0, 0, 0], { prefab: 'container_stack' }), obj('o2', [0, 0, -30], { prefab: 'gate_5ft' })], { courses: [{ ...C.newCourse(map()), gates: [{ object: 'o1' }, { object: 'o2' }], medals: { author: 10, gold: 11, silver: 13, bronze: 16 } }] });
    const about = (openings: number): string[] => validateMap(m, { groundHeight: flat, openings: () => openings }).filter((p) => p.gate === 0).map((p) => p.text.en);
    expect(about(1)).toEqual([]);
    expect(about(0).join()).toContain('no opening');
  });
  it('a copy never shares data with the original', () => {
    const a = TEMPLATES[0].make('Pilot'), b = duplicateMap(a, 'Copycat');
    b.env.sky = 'night'; b.terrain!.ops.length = 0;
    expect([a.env.sky, a.terrain!.ops.length > 0, a.id === b.id, b.author]).toEqual(['noon_clouds', true, false, 'Copycat']);
  });
});

describe('library', () => {
  beforeAll(loadPrefabModules, 60_000);
  it('finds pieces in both languages, with and without accents', () => {
    expect(fold('AĞAÇ Işık')).toBe('agac isik');
    const all = allPrefabs();
    expect(searchPrefabs('agac', all).every((d) => d.category === 'tree' || fold(`${d.name.tr} ${d.tags}`).includes('agac'))).toBe(true);
    expect(searchPrefabs('agac', all).length).toBeGreaterThan(3);
    expect(searchPrefabs('dive gate', all).map((d) => d.id)).toContain('gate_dive');
    expect(searchPrefabs('zzzz', all)).toEqual([]);
    expect(searchPrefabs('  ', all)).toHaveLength(all.length);
  });
  it('keeps every cleared spot of the plants, however many strokes there are', () => {
    const rule = { items: [{ prefab: 'x', weight: 1 }], count: 1, seed: 1 };
    let all: MapDef['scatter'][number] = rule;
    const spots = Array.from({ length: 700 }, (_, i) => ({ x: (i % 70) * 1.2, z: Math.floor(i / 70) * 9, r: 2 }));
    for (let i = 0; i < spots.length; i += 50) all = ops.clearSpots(all, spots.slice(i, i + 50));
    expect(all.exclude!.length).toBeLessThanOrEqual(250);
    for (const h of spots) expect(all.exclude!.some((e) => Math.hypot(e.x - h.x, e.z - h.z) < e.r)).toBe(true);
    expect(Math.max(...all.exclude!.map((e) => e.r))).toBeLessThan(6);
    const far = { ...rule, area: { shape: 'circle' as const, x: 500, z: 0, r: 20 } };
    expect(ops.clearSpots(far, spots)).toBe(far);
    expect(ops.clearSpots(ops.clearSpots(rule, [spots[0]]), [spots[0]]).exclude).toHaveLength(1);
  });
  it('stores only options that differ from the defaults', () => {
    const d = getPrefab('hangar')!, k = d.params!.find((s) => s.type === 'number')!;
    const o = ops.withParams({ id: 'o1', prefab: 'hangar', pos: [0, 0, 0] }, d, { [k.key]: k.max! });
    expect(o.params).toEqual({ [k.key]: k.max });
    expect(ops.withParams(o, d, { [k.key]: k.default }).params).toBeUndefined();
  });
});

describe('saving', () => {
  it('keeps the last 20 versions, newest first, without repeats', async () => {
    const m = map([], { id: 'user-v' });
    for (let i = 0; i < VERSIONS + 5; i++) await pushVersion({ ...m, difficulty: ((i % 5) + 1) as 1, tags: [String(i)] }, 'auto');
    const list = await loadVersions('user-v');
    expect(list).toHaveLength(VERSIONS);
    expect(openVersion(list[0]).tags).toEqual([String(VERSIONS + 4)]);
    expect(await pushVersion(openVersion(list[0]), 'save')).toHaveLength(VERSIONS);
    expect((await loadVersions('user-v'))[1].at <= list[0].at).toBe(true);
  });
  it('saves the newest document once and reports its state', async () => {
    const states: string[] = [], save = new Autosave((s) => states.push(s));
    save.touch(map([], { id: 'user-a', tags: ['1'] })); save.touch(map([], { id: 'user-a', tags: ['2'] }));
    await save.flush();
    expect(userMaps.value.find((m) => m.id === 'user-a')?.tags).toEqual(['2']);
    expect(states[0]).toBe('dirty');
    expect(states.at(-1)).toBe('saved');
  });
});
