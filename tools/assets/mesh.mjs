// Geometry side of the model pipeline on plain arrays: { pos, nrm, uv: Float32Array, idx: Uint32Array }.
import { MeshoptSimplifier } from 'meshoptimizer';

await MeshoptSimplifier.ready;
MeshoptSimplifier.useExperimentalFeatures = true;

export const tris = (m) => m.idx.length / 3;
export const vertices = (m) => m.pos.length / 3;

export function join(list) {
  const nv = list.reduce((n, m) => n + m.pos.length, 0), ni = list.reduce((n, m) => n + m.idx.length, 0);
  const out = { pos: new Float32Array(nv), nrm: new Float32Array(nv), uv: new Float32Array((nv / 3) * 2), idx: new Uint32Array(ni) };
  let v = 0, i = 0;
  for (const m of list) {
    out.pos.set(m.pos, v * 3); out.nrm.set(m.nrm, v * 3); out.uv.set(m.uv, v * 2);
    for (let k = 0; k < m.idx.length; k++) out.idx[i + k] = m.idx[k] + v;
    v += m.pos.length / 3; i += m.idx.length;
  }
  return out;
}

/** Remap table that merges vertices whose rounded attributes are equal. */
function remap(m, keys) {
  const n = vertices(m), size = 2 ** Math.ceil(Math.log2(n * 2 + 1)), table = new Int32Array(size).fill(-1), map = new Uint32Array(n);
  const q = keys.map(([array, stride, scale]) => ({ stride, data: Int32Array.from(array, (x) => Math.round(x * scale)) }));
  const same = (a, b) => q.every(({ stride, data }) => { for (let k = 0; k < stride; k++) if (data[a * stride + k] !== data[b * stride + k]) return false; return true; });
  for (let i = 0; i < n; i++) {
    let h = 2166136261;
    for (const { stride, data } of q) for (let k = 0; k < stride; k++) h = Math.imul(h ^ data[i * stride + k], 16777619) ^ (h >>> 15);
    let s = h & (size - 1);
    while (table[s] >= 0 && !same(table[s], i)) s = (s + 1) & (size - 1);
    if (table[s] < 0) table[s] = i;
    map[i] = table[s];
  }
  return map;
}

/** Drops unused vertices and degenerate triangles. */
export function compact(m, idx = m.idx) {
  const used = new Int32Array(vertices(m)).fill(-1), list = [], out = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    if (a === b || b === c || a === c) continue;
    for (const v of [a, b, c]) { if (used[v] < 0) { used[v] = list.length; list.push(v); } out.push(used[v]); }
  }
  const pick = (src, n) => { const o = new Float32Array(list.length * n); list.forEach((v, i) => { for (let k = 0; k < n; k++) o[i * n + k] = src[v * n + k]; }); return o; };
  return { pos: pick(m.pos, 3), nrm: pick(m.nrm, 3), uv: pick(m.uv, 2), idx: Uint32Array.from(out) };
}

export function weld(m) {
  const map = remap(m, [[m.pos, 3, 2e4], [m.nrm, 3, 200], [m.uv, 2, 16384]]);
  return compact(m, m.idx.map((i) => map[i]));
}

export function bounds(list) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const m of list) for (let i = 0; i < m.pos.length; i++) { const k = i % 3, v = m.pos[i]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; }
  return { min, max };
}
export const translate = (m, [x, y, z]) => { const pos = m.pos.slice(); for (let i = 0; i < pos.length; i += 3) { pos[i] += x; pos[i + 1] += y; pos[i + 2] += z; } return { ...m, pos }; };
/** Mirrors the mesh at the plane x = c. */
export function mirror(m, c) {
  const pos = m.pos.slice(), nrm = m.nrm.slice(), idx = m.idx.slice();
  for (let i = 0; i < pos.length; i += 3) { pos[i] = 2 * c - pos[i]; nrm[i] = -nrm[i]; }
  for (let i = 0; i < idx.length; i += 3) { idx[i] = m.idx[i + 1]; idx[i + 1] = m.idx[i]; }
  return { ...m, pos, nrm, idx };
}
/** Only the connected pieces whose centre lies between two planes of constant x: separates plants that stand in one mesh. */
export function slab(m, lo, hi) {
  const map = remap(m, [[m.pos, 3, 1e4]]), root = pieces(m, map), box = new Map();
  for (const v of m.idx) { const r = root(v), x = m.pos[v * 3], b = box.get(r) ?? box.set(r, [Infinity, -Infinity]).get(r); b[0] = Math.min(b[0], x); b[1] = Math.max(b[1], x); }
  const idx = [];
  for (let t = 0; t < m.idx.length; t += 3) { const b = box.get(root(m.idx[t])), c = (b[0] + b[1]) / 2; if (c >= lo && c < hi) idx.push(m.idx[t], m.idx[t + 1], m.idx[t + 2]); }
  return compact(m, Uint32Array.from(idx));
}
/** Function vertex -> representative of its connected piece. */
function pieces(m, map) {
  const parent = Uint32Array.from(map), root = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  for (let t = 0; t < m.idx.length; t += 3) { const a = root(m.idx[t]); parent[root(m.idx[t + 1])] = a; parent[root(m.idx[t + 2])] = a; }
  return root;
}

/** Fraction of the triangle edges that belong to only one triangle: near 0 for solids, high for leaves, cloth and sheets. */
export function openness(m) {
  const map = remap(m, [[m.pos, 3, 1e4]]), seen = new Map(), n = vertices(m);
  for (let t = 0; t < m.idx.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = map[m.idx[t + k]], b = map[m.idx[t + ((k + 1) % 3)]], key = Math.min(a, b) * n + Math.max(a, b);
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  let open = 0;
  for (const c of seen.values()) if (c === 1) open++;
  return seen.size ? open / seen.size : 0;
}

/** Vertex attributes for the simplifier: normals and texture coordinates converted to metres, so that all errors compare. */
function attributes(m) {
  const n = vertices(m), a = new Float32Array(n * 5);
  let area3 = 0, areaUv = 0;
  for (let t = 0; t < m.idx.length; t += 3) {
    const [i, j, k] = [m.idx[t], m.idx[t + 1], m.idx[t + 2]], p = m.pos, u = m.uv;
    const ax = p[j * 3] - p[i * 3], ay = p[j * 3 + 1] - p[i * 3 + 1], az = p[j * 3 + 2] - p[i * 3 + 2], bx = p[k * 3] - p[i * 3], by = p[k * 3 + 1] - p[i * 3 + 1], bz = p[k * 3 + 2] - p[i * 3 + 2];
    area3 += Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx);
    areaUv += Math.abs((u[j * 2] - u[i * 2]) * (u[k * 2 + 1] - u[i * 2 + 1]) - (u[k * 2] - u[i * 2]) * (u[j * 2 + 1] - u[i * 2 + 1]));
  }
  const s = areaUv > 0 ? Math.sqrt(area3 / areaUv) : 0;
  for (let i = 0; i < n; i++) { a.set([m.nrm[i * 3], m.nrm[i * 3 + 1], m.nrm[i * 3 + 2], m.uv[i * 2] * s, m.uv[i * 2 + 1] * s], i * 5); }
  return a;
}

/**
 * Simplifies the primitives of one module together: the same tolerance everywhere, the smallest one that reaches `target` triangles.
 * Never goes above `maxError`. Returns { parts, error } with the geometric error in metres.
 */
export function simplify(parts, target, { minError = 0, maxError = Infinity, normals = 0.5, permissive = false } = {}) {
  const b = bounds(parts), size = Math.hypot(...b.max.map((v, i) => v - b.min[i]));
  const attrs = parts.map(attributes);
  // The simplifier works in units of each mesh's extent. A normal that is off by one unit counts like a displacement of 1 % of the size of
  // the module, a texture shift like a third of a real one.
  const weights = parts.map((m) => { const p = bounds([m]), e = Math.max(1e-6, ...p.max.map((v, i) => v - p.min[i])), w = (normals * size * 0.024) / e, t = 0.3 / e; return [w, w, w, t, t]; });
  const run = (e) => parts.map((m, i) => MeshoptSimplifier.simplifyWithAttributes(m.idx, m.pos, 3, attrs[i], 5, weights[i], null, 0, e, ['ErrorAbsolute', 'Prune', ...(permissive ? ['Permissive'] : [])]));
  const count = (r) => r.reduce((n, [i]) => n + i.length / 3, 0);
  let lo = Math.max(minError, size * 1e-5), hi = Math.min(maxError, size * 0.5), best = run(lo);
  if (count(best) > target) {
    let reached = false;
    for (let k = 0; k < 11; k++) {
      const mid = Math.sqrt(lo * hi), r = run(mid);
      if (count(r) > target) lo = mid;
      else { hi = mid; best = r; reached = true; }
    }
    if (!reached) best = run(hi);
  }
  return { parts: parts.map((m, i) => compact(m, best[i][0])), error: Math.max(...best.map((r) => r[1])) };
}

/**
 * Permissive simplification merges vertices across the seams of the unwrap, and a triangle between two charts would show everything that
 * lies between them in the atlas. Such triangles continue the chart of one of their corners instead.
 */
export function repairSeams(low, source) {
  const key = (m, i) => `${Math.round(m.pos[i * 3] * 1e4)},${Math.round(m.pos[i * 3 + 1] * 1e4)},${Math.round(m.pos[i * 3 + 2] * 1e4)},${Math.round(m.uv[i * 2] * 4096)},${Math.round(m.uv[i * 2 + 1] * 4096)}`;
  const map = remap(source, [[source.pos, 3, 1e4], [source.uv, 2, 4096]]), n = vertices(source), parent = Uint32Array.from(map), size = new Uint32Array(n), widest = new Float32Array(n), grad = new Float32Array(n * 6);
  const root = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const { pos: p, uv: u, idx } = source;
  for (let t = 0; t < idx.length; t += 3) {
    const a = map[idx[t]], b = map[idx[t + 1]], c = map[idx[t + 2]], r = root(a);
    parent[root(b)] = r; parent[root(c)] = r;
    // Gradient of u and v over the surface of this triangle
    const e = [0, 1, 2].map((k) => p[b * 3 + k] - p[a * 3 + k]), f = [0, 1, 2].map((k) => p[c * 3 + k] - p[a * 3 + k]);
    const ee = e[0] * e[0] + e[1] * e[1] + e[2] * e[2], ff = f[0] * f[0] + f[1] * f[1] + f[2] * f[2], ef = e[0] * f[0] + e[1] * f[1] + e[2] * f[2], det = ee * ff - ef * ef;
    if (det < 1e-18) continue;
    for (const v of [a, b, c]) if (det > widest[v]) {
      widest[v] = det;
      for (let q = 0; q < 2; q++) {
        const d1 = u[b * 2 + q] - u[a * 2 + q], d2 = u[c * 2 + q] - u[a * 2 + q], x = (d1 * ff - d2 * ef) / det, y = (d2 * ee - d1 * ef) / det;
        for (let k = 0; k < 3; k++) grad[v * 6 + q * 3 + k] = e[k] * x + f[k] * y;
      }
    }
  }
  for (let i = 0; i < n; i++) size[root(map[i])]++;
  const at = new Map();
  for (let i = 0; i < n; i++) if (map[i] === i) at.set(key(source, i), i);
  const origin = Int32Array.from({ length: vertices(low) }, (_, i) => at.get(key(low, i)) ?? -1), chart = origin.map((i) => (i < 0 ? -1 : root(i)));
  const pos = Array.from(low.pos), nrm = Array.from(low.nrm), uv = Array.from(low.uv), out = Uint32Array.from(low.idx);
  for (let t = 0; t < out.length; t += 3) {
    const tri = [out[t], out[t + 1], out[t + 2]], c = tri.map((v) => chart[v]);
    if (c.includes(-1) || (c[0] === c[1] && c[1] === c[2])) continue;
    const lead = c[0] === c[1] || c[0] === c[2] ? 0 : c[1] === c[2] ? 1 : [0, 1, 2].sort((x, y) => size[c[y]] - size[c[x]])[0];
    const v = tri[lead], g = origin[v] * 6;
    tri.forEach((w, k) => {
      if (c[k] === c[lead]) return;
      const d = [0, 1, 2].map((q) => low.pos[w * 3 + q] - low.pos[v * 3 + q]);
      out[t + k] = pos.length / 3;
      for (let q = 0; q < 3; q++) { pos.push(low.pos[w * 3 + q]); nrm.push(low.nrm[w * 3 + q]); }
      for (let q = 0; q < 2; q++) uv.push(low.uv[v * 2 + q] + grad[g + q * 3] * d[0] + grad[g + q * 3 + 1] * d[1] + grad[g + q * 3 + 2] * d[2]);
    });
  }
  return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), uv: Float32Array.from(uv), idx: out };
}

const GRID = 384, VIEWS = [[1, 0], [0, 1], [Math.SQRT1_2, Math.SQRT1_2]]; // horizontal directions of the picture plane

/** Pictures of the outline from three sides, as filled cells of a grid over the box `b`. */
export function outline(parts, b) {
  const size = Math.hypot(...b.max.map((v, i) => v - b.min[i])), s = (GRID - 2) / size, c = b.min.map((v, i) => (v + b.max[i]) / 2);
  return { cell: 1 / s, views: VIEWS.map(([ux, uz]) => {
    const grid = new Uint8Array(GRID * GRID), h = GRID / 2;
    for (const { pos, idx } of parts) for (let t = 0; t < idx.length; t += 3) {
      const [ax, ay, bx, by, cx, cy] = [0, 1, 2].flatMap((k) => { const v = idx[t + k] * 3; return [((pos[v] - c[0]) * ux + (pos[v + 2] - c[2]) * uz) * s + h, (pos[v + 1] - c[1]) * s + h]; });
      // The edges on their own keep everything that is thinner than a cell
      for (const [x0, y0, x1, y1] of [[ax, ay, bx, by], [bx, by, cx, cy], [cx, cy, ax, ay]]) {
        const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) || 1;
        for (let k = 0; k <= n; k++) grid[(Math.min(GRID - 1, Math.max(0, y0 + ((y1 - y0) * k) / n)) | 0) * GRID + (Math.min(GRID - 1, Math.max(0, x0 + ((x1 - x0) * k) / n)) | 0)] = 1;
      }
      const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
      if (Math.abs(area) < 0.5) continue;
      const Y1 = Math.min(GRID - 1, Math.floor(Math.max(ay, by, cy))), X1 = Math.min(GRID - 1, Math.floor(Math.max(ax, bx, cx))), X0 = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
      for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy))); y <= Y1; y++) for (let x = X0; x <= X1; x++) {
        const px = x + 0.5, py = y + 0.5, w1 = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / area, w2 = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / area;
        if (w1 >= 0 && w2 >= 0 && w1 + w2 <= 1) grid[y * GRID + x] = 1;
      }
    }
    return grid;
  }) };
}

/** How much of the outline changes when it is seen with pixels of `pixel` metres: 0 for the same picture, 1 when everything is gone. Worst side. */
export function outlineError(a, b, pixel) {
  const n = Math.max(1, Math.round(pixel / a.cell));
  return Math.max(...a.views.map((va, k) => {
    const vb = b.views[k];
    let sum = 0, diff = 0;
    for (let y = 0; y < GRID; y += n) for (let x = 0; x < GRID; x += n) {
      let p = 0, q = 0;
      for (let j = y; j < Math.min(GRID, y + n); j++) for (let i = x; i < Math.min(GRID, x + n); i++) { p += va[j * GRID + i]; q += vb[j * GRID + i]; }
      sum += p; diff += Math.abs(p - q);
    }
    return sum ? diff / sum : 0;
  }));
}

/** Low poly mesh of positions only for the physics, or null when nothing useful is left. */
export function collider(parts, target, maxError) {
  const all = join(parts), map = remap(all, [[all.pos, 3, 2e3]]);
  const m = compact(all, all.idx.map((i) => map[i])), box = bounds([m]), shape = outline([m], box);
  let best = null, score = Infinity;
  // Thin bars collapse long before the allowed error is reached: go on with a finer one until the shape is there.
  for (const e of [1, 0.5, 0.25, 0.12, 0.06]) for (const more of [1, 1.6, 2.5]) {
    const idx = MeshoptSimplifier.simplify(m.idx, m.pos, 3, Math.min(m.idx.length, Math.round(target * more) * 3), maxError * e, ['ErrorAbsolute', 'Prune'])[0];
    if (idx.length < 12 || idx.length > target * 3 * 2.7) continue;
    const c = compact(m, idx), s = outlineError(shape, outline([c], box), 0.06);
    if (s < score - 0.02) { best = c; score = s; }
    if (score < 0.12) return { pos: best.pos, idx: best.idx, error: score };
  }
  if (score > 0.5) {
    const c = compact(m, MeshoptSimplifier.simplifySloppy(m.idx, m.pos, 3, null, Math.min(m.idx.length, target * 3), 1)[0]), s = c.idx.length < 12 ? 1 : outlineError(shape, outline([c], box), 0.06);
    if (s < score) { best = c; score = s; }
  }
  return best && score < 0.6 ? { pos: best.pos, idx: best.idx, error: score } : null; // many small separate parts vanish completely: the box has to do
}

/** Leaves of the far LODs: whole leaves disappear and the others grow, so that the silhouette keeps its density. */
export function thin(m, keep, grow = 0.75) {
  const root = pieces(m, remap(m, [[m.pos, 3, 1e4]]));
  const leaves = new Map();
  for (let t = 0; t < m.idx.length; t += 3) { const r = root(m.idx[t]); (leaves.get(r) ?? leaves.set(r, []).get(r)).push(m.idx[t], m.idx[t + 1], m.idx[t + 2]); }
  const list = [...leaves.values()];
  if (list.length < 6) return m;
  const scale = Math.min(1.8, keep ** (-0.5 * grow)), pos = m.pos.slice(), idx = [];
  const sets = list.map((leaf) => {
    const own = [...new Set(leaf)], c = [0, 0, 0], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const v of own) for (let k = 0; k < 3; k++) { const x = m.pos[v * 3 + k]; c[k] += x / own.length; lo[k] = Math.min(lo[k], x); hi[k] = Math.max(hi[k], x); }
    return { leaf, own, c, size: Math.hypot(...hi.map((v, k) => v - lo[k])) };
  });
  // Stems are much longer than leaves. They carry the shape: all of them stay as they are.
  const middle = sets.map((q) => q.size).sort((a, b) => a - b)[sets.length >> 1];
  // Bit reversed order spreads the survivors evenly over the plant.
  const bits = Math.ceil(Math.log2(list.length)), rank = (i) => { let r = 0; for (let k = 0; k < bits; k++) r |= ((i >> k) & 1) << (bits - 1 - k); return r; };
  sets.forEach(({ leaf, own, c, size }, i) => {
    const stem = size > middle * 2.6;
    if (!stem && rank(i) >= keep * 2 ** bits) return;
    if (!stem) for (const v of own) for (let k = 0; k < 3; k++) pos[v * 3 + k] = c[k] + (m.pos[v * 3 + k] - c[k]) * scale;
    for (const v of leaf) idx.push(v);
  });
  return compact({ ...m, pos }, Uint32Array.from(idx));
}

// ─── Normal map of a simplified mesh

/** Calls back for every texel centre inside the triangles in texture space (repeating). */
function rasterise(m, res, cb) {
  const { uv, idx } = m;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const ax = uv[a * 2] * res, ay = uv[a * 2 + 1] * res, bx = uv[b * 2] * res, by = uv[b * 2 + 1] * res, cx = uv[c * 2] * res, cy = uv[c * 2 + 1] * res;
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(area) < 1e-9) continue;
    const x0 = Math.ceil(Math.min(ax, bx, cx) - 0.5), x1 = Math.floor(Math.max(ax, bx, cx) - 0.5), y0 = Math.ceil(Math.min(ay, by, cy) - 0.5), y1 = Math.floor(Math.max(ay, by, cy) - 0.5);
    if (x1 - x0 > res * 2 || y1 - y0 > res * 2) continue;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5;
      const w1 = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / area, w2 = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / area, w0 = 1 - w1 - w2;
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      cb((((y % res) + res) % res) * res + (((x % res) + res) % res), a, b, c, w0, w1, w2);
    }
  }
}

/** The tangent frame that three.js derives from screen space derivatives, plus the interpolated normal. */
function frame(m, a, b, c, w0, w1, w2, out) {
  const { pos: p, nrm: q, uv: u } = m;
  let nx = q[a * 3] * w0 + q[b * 3] * w1 + q[c * 3] * w2, ny = q[a * 3 + 1] * w0 + q[b * 3 + 1] * w1 + q[c * 3 + 1] * w2, nz = q[a * 3 + 2] * w0 + q[b * 3 + 2] * w1 + q[c * 3 + 2] * w2;
  const l = 1 / Math.max(1e-9, Math.hypot(nx, ny, nz)); nx *= l; ny *= l; nz *= l;
  const e0x = p[b * 3] - p[a * 3], e0y = p[b * 3 + 1] - p[a * 3 + 1], e0z = p[b * 3 + 2] - p[a * 3 + 2], e1x = p[c * 3] - p[a * 3], e1y = p[c * 3 + 1] - p[a * 3 + 1], e1z = p[c * 3 + 2] - p[a * 3 + 2];
  const s0 = u[b * 2] - u[a * 2], t0 = u[b * 2 + 1] - u[a * 2 + 1], s1 = u[c * 2] - u[a * 2], t1 = u[c * 2 + 1] - u[a * 2 + 1];
  const ax = e1y * nz - e1z * ny, ay = e1z * nx - e1x * nz, az = e1x * ny - e1y * nx; // cross(q1, N)
  const bx = ny * e0z - nz * e0y, by = nz * e0x - nx * e0z, bz = nx * e0y - ny * e0x; // cross(N, q0)
  const T = [ax * s0 + bx * s1, ay * s0 + by * s1, az * s0 + bz * s1], B = [ax * t0 + bx * t1, ay * t0 + by * t1, az * t0 + bz * t1];
  const k = 1 / Math.sqrt(Math.max(1e-30, T[0] ** 2 + T[1] ** 2 + T[2] ** 2, B[0] ** 2 + B[1] ** 2 + B[2] ** 2));
  out[0] = T[0] * k; out[1] = T[1] * k; out[2] = T[2] * k; out[3] = B[0] * k; out[4] = B[1] * k; out[5] = B[2] * k; out[6] = nx; out[7] = ny; out[8] = nz;
}

/** Grows covered texels into the gaps between the charts. */
function dilate(data, mask, res, steps) {
  let edge = [];
  for (let i = 0; i < mask.length; i++) if (!mask[i]) edge.push(i);
  for (let s = 0; s < steps && edge.length; s++) {
    const rest = [], fresh = [];
    for (const i of edge) {
      const x = i % res, y = (i / res) | 0;
      let n = 0, a = 0, b = 0, c = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const j = ((y + dy + res) % res) * res + ((x + dx + res) % res);
        if (mask[j]) { n++; a += data[j * 3]; b += data[j * 3 + 1]; c += data[j * 3 + 2]; }
      }
      if (n) fresh.push(i, a / n, b / n, c / n); else rest.push(i);
    }
    for (let k = 0; k < fresh.length; k += 4) { const i = fresh[k]; data[i * 3] = fresh[k + 1]; data[i * 3 + 1] = fresh[k + 2]; data[i * 3 + 2] = fresh[k + 3]; mask[i] = 1; }
    edge = rest;
  }
}

/**
 * Normal map (bytes, OpenGL green, rows top down) that makes the mesh `low` look like `high` with its own normal map `source`.
 * Both share the same unwrap. Returns null when the unwrap has overlaps, because one texel would have to serve several places.
 */
export function rebakeNormals(high, low, source, res) {
  const n = res * res, world = new Float32Array(n * 3), hits = new Uint8Array(n), f = new Float64Array(9);
  let covered = 0, twice = 0;
  rasterise(high, res, (i, a, b, c, w0, w1, w2) => {
    if (hits[i]++) { if (hits[i] === 2) twice++; hits[i] = 2; return; }
    covered++;
    frame(high, a, b, c, w0, w1, w2, f);
    const x = source[i * 3] / 127.5 - 1, y = -(source[i * 3 + 1] / 127.5 - 1), z = source[i * 3 + 2] / 127.5 - 1;
    const wx = f[0] * x + f[3] * y + f[6] * z, wy = f[1] * x + f[4] * y + f[7] * z, wz = f[2] * x + f[5] * y + f[8] * z, l = 1 / Math.max(1e-9, Math.hypot(wx, wy, wz));
    world[i * 3] = wx * l; world[i * 3 + 1] = wy * l; world[i * 3 + 2] = wz * l;
  });
  if (!covered || twice / covered > 0.04) return null;
  dilate(world, hits, res, 6);
  const map = new Float32Array(n * 3), mask = new Uint8Array(n);
  rasterise(low, res, (i, a, b, c, w0, w1, w2) => {
    if (mask[i] || !hits[i]) return;
    frame(low, a, b, c, w0, w1, w2, f);
    const hx = world[i * 3], hy = world[i * 3 + 1], hz = world[i * 3 + 2];
    const tt = f[0] ** 2 + f[1] ** 2 + f[2] ** 2, bb = f[3] ** 2 + f[4] ** 2 + f[5] ** 2, tb = f[0] * f[3] + f[1] * f[4] + f[2] * f[5], det = tt * bb - tb * tb;
    if (det < 1e-9) return;
    const ht = hx * f[0] + hy * f[1] + hz * f[2], hb = hx * f[3] + hy * f[4] + hz * f[5];
    let x = (ht * bb - hb * tb) / det, y = -(hb * tt - ht * tb) / det, z = Math.max(0.12, hx * f[6] + hy * f[7] + hz * f[8]);
    const l = 1 / Math.hypot(x, y, z);
    x *= l; y *= l; z *= l;
    map[i * 3] = x; map[i * 3 + 1] = y; map[i * 3 + 2] = z; mask[i] = 1;
  });
  dilate(map, mask, res, 12);
  const out = Buffer.alloc(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) out[i * 3 + k] = mask[i] ? Math.round(map[i * 3 + k] * 127.5 + 127.5) : k === 2 ? 255 : 128;
  return out;
}
