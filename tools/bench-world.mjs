// Speed, memory and safety of the collision world and the probe baker inside the real wasm module, no browser needed:
//   node tools/bench-world.mjs [file.wasm]            (default public/airmode_sim.wasm)
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = resolve(process.argv[2] ?? resolve(root, 'public/airmode_sim.wasm'));
const module = new WebAssembly.Module(readFileSync(file));
const schema = readFileSync(resolve(root, 'src/sim/gen.ts'), 'utf8');
/** Index of a state or input value, read from the generated table so that this script never disagrees with the schema. */
const index = (table, key) => {
  const body = new RegExp(`export const ${table} = \\{([\\s\\S]*?)\\}`).exec(schema)?.[1] ?? '';
  const at = new RegExp(`\\b${key}: (\\d+)`).exec(body);
  if (!at) throw new Error(`${table}.${key} not found in src/sim/gen.ts`);
  return Number(at[1]);
};
const MB = (b) => `${(b / 1e6).toFixed(0)} MB`;
let seed = 7;
const rnd = (a = 0, b = 1) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return a + (seed / 2 ** 32) * (b - a); };

class Sim {
  constructor() { this.f = new WebAssembly.Instance(module, {}).exports; this.pState = this.f.am_state_ptr(); }
  get bytes() { return this.f.memory.buffer.byteLength; }
  lend(arrays, fn) {
    const p = arrays.map((a) => { const q = this.f.am_alloc(a.byteLength); new Uint8Array(this.f.memory.buffer, q, a.byteLength).set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)); return q; });
    const r = fn(...p);
    p.forEach((q, i) => this.f.am_free(q, arrays[i].byteLength));
    return r;
  }
  world(meshes, ground) {
    this.f.am_world_clear();
    for (const m of meshes) this.lend([m.p, m.i], (p, i) => this.f.am_world_mesh(p, m.p.length, i, m.i.length, m.material));
    if (ground) this.lend([ground.h], (h) => this.f.am_world_heightfield(h, 0, 0, ground.n, ground.n, -ground.size / 2, -ground.size / 2, ground.size, ground.size));
    this.f.am_world_commit();
  }
  pose(p, v) { this.f.am_reset(...p, 0, 0, 0, 1); this.f.am_teleport(...p, 0, 0, 0, 1, ...v); }
  state(i) { return new Float32Array(this.f.memory.buffer, this.pState, i + 1)[i]; }
}

/** Indexed box, eight corners. */
function box(m, x0, y0, z0, x1, y1, z1) {
  const b = m.p.length / 3;
  for (let i = 0; i < 8; i++) m.p.push(i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0);
  for (const [a, c, d, e] of [[0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]]) m.i.push(b + a, b + c, b + d, b + a, b + d, b + e);
}
const pack = (m, material) => ({ p: new Float32Array(m.p), i: new Uint32Array(m.i), material });
/** Finely cut ground of n x n cells, plus boxes and beams until `target` triangles are reached. */
function town(target) {
  const n = Math.floor(Math.sqrt(target / 5)), ground = { p: new Float32Array((n + 1) ** 2 * 3), i: new Uint32Array(n * n * 6), material: 6 };
  for (let k = 0, z = 0; z <= n; z++) for (let x = 0; x <= n; x++) { ground.p[k++] = (x / n - 0.5) * 300; ground.p[k++] = 0; ground.p[k++] = (z / n - 0.5) * 300; }
  for (let k = 0, z = 0; z < n; z++) for (let x = 0; x < n; x++) { const a = z * (n + 1) + x, b = a + n + 1; for (const v of [a, b, b + 1, a, b + 1, a + 1]) ground.i[k++] = v; }
  const m = { p: [], i: [] };
  while (n * n * 2 + m.i.length / 3 < target) {
    const x = Math.round(rnd(-14, 14)) * 10, z = Math.round(rnd(-14, 14)) * 10, tall = rnd() < 0.4;
    for (let k = 0; k < 40; k++) {
      const y = tall ? (k / 40) * 12 : rnd(0.2, 6), r = tall ? 2.5 : rnd(0.01, 0.1), u = tall ? 0 : rnd(-3, 3);
      box(m, x + u - r, y, z - r - (tall ? 0 : 3), x + u + r, y + (tall ? 0.29 : r * 2), z + r + (tall ? 0 : 3));
    }
  }
  return [ground, pack(m, 5)];
}
/** Best of several runs: the machine is shared. */
const best = (runs, fn) => { let t = Infinity; for (let i = 0; i < runs; i++) { const a = performance.now(); fn(i); t = Math.min(t, performance.now() - a); } return t; };

const [X, Y, Z] = ['px', 'py', 'pz'].map((k) => index('S', k));
console.log(`${file}, ${(readFileSync(file).byteLength / 1024).toFixed(0)} KiB`);

{
  const sim = new Sim(), meshes = town(500_000), empty = sim.bytes;
  const t = best(1, () => sim.world(meshes));
  console.log(`world of ${sim.f.am_world_triangles()} triangles: ${t.toFixed(0)} ms, ${MB(sim.bytes - empty)}`);
  const frame = (p, v) => best(300, (i) => { sim.pose([p[0] + i * 0.05, p[1], p[2]], v); sim.f.am_step(1 / 60); }) - best(300, () => sim.pose(p, v));
  const air = frame([-100, 60, 3], [10, 0, 0]);
  console.log(`one 60 Hz frame of the whole simulation: open air ${air.toFixed(2)} ms, 1 m above the ground ${frame([-100, 1, 3], [10, 0, 0]).toFixed(2)} ms, sliding on it ${frame([-100, 0.02, 3], [10, -0.5, 0]).toFixed(2)} ms`);
  const n = 40_000, rays = Array.from({ length: n }, () => { const y = rnd(-1, 1), a = rnd(0, 6.283), r = Math.sqrt(1 - y * y); return [rnd(-140, 140), rnd(0.5, 15), rnd(-140, 140), r * Math.cos(a), y, r * Math.sin(a)]; });
  let hits = 0;
  const ray = best(5, () => { hits = 0; for (const r of rays) hits += sim.f.am_raycast(...r, 500) ? 1 : 0; });
  console.log(`incoherent ray: ${((ray / n) * 1e6).toFixed(0)} ns (${hits} of ${n} hit)`);

  const lights = new Float32Array(33);
  lights.set([0.4, 0.7, 0.3, 10, 9.5, 9, 3, 3.3, 4]);
  const dims = [40, 12, 40], total = 40 * 12 * 40, part = total / 8;
  for (const [rays, bounces] of [[128, 2], [176, 4]]) {
    const ms = best(2, () => sim.lend([lights], (p) => sim.f.am_bake(p, 33, -39, 0.3, -39, 2, 1.5, 2, ...dims, rays, bounces, total / 2 - part / 2, part))) * 8;
    console.log(`bake ${dims.join('x')}, ${rays} rays, ${bounces} bounces: ${(ms / 1000).toFixed(1)} s on one lane, ${(ms / 4000).toFixed(1)} s on four`);
  }
}
{
  const sim = new Sim(), meshes = town(1_500_000), empty = sim.bytes;
  const t = best(1, () => sim.world(meshes, { h: new Float32Array(1025 * 1025), n: 1025, size: 900 }));
  console.log(`world of ${sim.f.am_world_triangles()} triangles and 1025 x 1025 terrain: ${t.toFixed(0)} ms, module grew by ${MB(sim.bytes - empty)}`);
}
{
  // the whole craft against a wall it could skip: 40 m/s, 4 mm panel, sheet without thickness, a grating narrower than the craft is thick
  const panel = { p: [], i: [] }, bars = { p: [], i: [] };
  box(panel, -10, -10, -0.002, 10, 10, 0.002);
  for (let k = -200; k <= 200; k++) box(bars, k * 0.05 - 0.01, -10, -0.01, k * 0.05 + 0.01, 10, 0.01);
  const sheet = { p: [-10, -10, 0, 10, -10, 0, 10, 10, 0, -10, 10, 0], i: [0, 1, 2, 0, 2, 3] };
  for (const [name, m] of [['4 mm panel', panel], ['sheet', sheet], ['bars 20 mm wide with 30 mm gaps', bars]]) {
    const sim = new Sim();
    sim.world([pack(m, 9)]);
    let through = 0, deep = 0;
    const shots = 1000;
    for (let s = 0; s < shots; s++) {
      const side = rnd() < 0.5 ? 1 : -1, speed = rnd(15, 40), a = rnd(-0.6, 0.6), b = rnd(-0.6, 0.6);
      const v = [Math.sin(a) * speed, Math.sin(b) * speed, -side * Math.cos(a) * Math.cos(b) * speed];
      const q = [rnd(-1, 1), rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)], l = Math.hypot(...q);
      sim.f.am_reset(rnd(-3, 3), rnd(-3, 3), side * 0.6, ...q.map((x) => x / l));
      sim.f.am_teleport(rnd(-3, 3), rnd(-3, 3), side * 0.6, ...q.map((x) => x / l), ...v);
      for (let f = 0; f < 12; f++) { sim.f.am_step(1 / 60); deep = Math.min(deep, sim.state(Z) * side); }
      through += sim.state(Z) * side < 0 && Number.isFinite(sim.state(X) + sim.state(Y)) ? 1 : 0;
    }
    console.log(`${name}: ${through} of ${shots} crafts went through at 15 to 40 m/s, centre at most ${(-deep * 1000).toFixed(0)} mm behind it`);
  }
}
