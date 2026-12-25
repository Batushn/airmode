// Models: Poly Haven glTF -> one glb per catalog id with LODs, collision mesh, KTX2 textures and meshopt compression.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join as path } from 'node:path';
import { Document, Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRMaterialsEmissiveStrength, KHRTextureBasisu } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { MODELS } from './catalog.mjs';
import { api, credit, download, encodeBasis, halve, hashOf, kb, OUT, pool, readPixels, readState, SRC, srgb8, toLinear, writeState } from './lib.mjs';
import { bounds, collider, join, mirror, openness, outline, outlineError, rebakeNormals, repairSeams, simplify, slab, thin, translate, tris, weld } from './mesh.mjs';
import { GROUPS, SPECS } from './model-specs.mjs';
import { fetchModel } from './source-model.mjs';

const VERSION = 5;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

export const modelJobs = () => Object.entries(MODELS).flatMap(([group, ids]) => ids.map((id) => {
  const g = GROUPS[group], s = SPECS[id] ?? {};
  return { id, group, spec: { ...g, ...s, tags: [...g.tags, ...(s.tags ?? [])] } };
}));

// ─── Source

/** World space triangles of every root node, grouped by material. */
async function readSource(id, scale) {
  const file = await fetchModel(id), doc = await io.read(file), materials = new Map(), roots = [];
  for (const root of (doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0]).listChildren()) {
    const parts = [];
    root.traverse((node) => {
      const m = node.getWorldMatrix(), mesh = node.getMesh();
      if (!mesh) return;
      const det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
      const inv = Math.sign(det); // rotation and uniform scale: normals turn like positions
      for (const p of mesh.listPrimitives()) {
        const mat = p.getMaterial(), pos = p.getAttribute('POSITION'), nrm = p.getAttribute('NORMAL'), uv = p.getAttribute('TEXCOORD_0'), n = pos.getCount();
        const info = mat.getBaseColorTextureInfo()?.getExtension('KHR_texture_transform'), [ox, oy] = info?.getOffset() ?? [0, 0], [sx, sy] = info?.getScale() ?? [1, 1], r = info?.getRotation() ?? 0;
        const out = { pos: new Float32Array(n * 3), nrm: new Float32Array(n * 3), uv: new Float32Array(n * 2), idx: Uint32Array.from(p.getIndices().getArray()) }, v = [0, 0, 0];
        for (let i = 0; i < n; i++) {
          pos.getElement(i, v);
          for (let k = 0; k < 3; k++) out.pos[i * 3 + k] = (m[k] * v[0] + m[4 + k] * v[1] + m[8 + k] * v[2] + m[12 + k]) * scale;
          nrm.getElement(i, v);
          const x = [0, 1, 2].map((k) => m[k] * v[0] + m[4 + k] * v[1] + m[8 + k] * v[2]), l = inv * inv / Math.max(1e-9, Math.hypot(...x));
          for (let k = 0; k < 3; k++) out.nrm[i * 3 + k] = x[k] * l;
          if (uv) {
            uv.getElement(i, v);
            const a = v[0] * sx, b = v[1] * sy;
            out.uv[i * 2] = Math.cos(r) * a + Math.sin(r) * b + ox; out.uv[i * 2 + 1] = -Math.sin(r) * a + Math.cos(r) * b + oy;
          }
        }
        if (det < 0) for (let i = 0; i < out.idx.length; i += 3) [out.idx[i], out.idx[i + 1]] = [out.idx[i + 1], out.idx[i]];
        // Two materials of one name happen (exported duplicates): they are the same.
        if (!materials.has(mat.getName())) materials.set(mat.getName(), mat);
        parts.push({ material: mat.getName(), mesh: out });
      }
    });
    if (parts.length) roots.push({ name: root.getName(), parts });
  }
  return { dir: dirname(file), roots, materials };
}

// ─── Geometry

/** Origin of a facade module: on the wall plane at the bottom, centred, or at the corner for corner pieces. */
function facadePivot({ row, suffix }, b, wall) {
  const ref = wall ?? b, plane = 2 * Math.round((ref.max[2] - 0.1) / 2), y = b.min[1];
  if (/corner_(\w+_)?02$/.test(suffix)) return [Math.round(ref.max[0] * 10) / 10, y, Math.round(ref.min[2] * 10) / 10];
  if (/corner|angled/.test(suffix)) return [Math.round(ref.min[0]), y, plane];
  if (/end_01$/.test(suffix)) return [b.max[0], y, plane];
  if (/end_02$/.test(suffix)) return [b.min[0], y, plane];
  return [(ref.min[0] + ref.max[0]) / 2, y, row === 'wall' ? 2 * Math.round(ref.max[2] / 2) : plane];
}
function pivot(kind, b) {
  const x = (b.min[0] + b.max[0]) / 2, z = (b.min[2] + b.max[2]) / 2;
  return kind === 'top' ? [x, b.max[1], z] : kind === 'wall' ? [x, b.min[1], b.min[2]] : [x, b.min[1], z];
}

const PIXELS = 460; // focal length of the wide lens in 1080p: an object of 1 m is this many pixels large in 1 m distance

/**
 * Chain of LODs. The error of a level decides from which distance it looks the same (about one pixel), and at that distance the outline must
 * still be there: a level that lost poles, rungs or bars gets more triangles, or is left out.
 */
function buildLods(parts, spec, leafy) {
  const b = bounds(parts.map((p) => p.mesh)), size = Math.hypot(...b.max.map((v, i) => v - b.min[i])), radius = size / 2, meshes = parts.map((p) => p.mesh);
  const total = (l) => l.reduce((n, m) => n + tris(m), 0);
  const wrap = (r) => r.parts.map((m, i) => ({ material: parts[i].material, mesh: m })).filter((p) => p.mesh.idx.length);
  const first = simplify(meshes, spec.tris, { minError: size * 2e-4, permissive: spec.foliage || spec.permissive });
  if (spec.permissive) first.parts = first.parts.map((m, k) => repairSeams(m, meshes[k]));
  const lods = [{ parts: wrap(first), distance: 0, error: first.error }];
  const leaf = parts.map((p) => leafy(p.material));
  const shape = spec.foliage ? null : outline(first.parts, b);
  let last = total(first.parts);
  const steps = spec.lods ?? [0.4, 0.15, 0.05];
  steps.forEach((ratio, i) => {
    const near = ([2.5 * radius + 3, 6 * radius + 9, 14 * radius + 22][i] ?? 0) * (spec.near ?? 1);
    const from = spec.foliage ? first.parts.map((m, k) => (leaf[k] ? thin(m, ratio ** 0.8) : m)) : first.parts;
    for (const more of [1, 1.5, 2.2]) {
      const target = Math.max(12, total(first.parts) * ratio * more);
      if (last <= 60 || target > last * 0.8) return;
      let r = simplify(from, target, { maxError: size * 0.12, permissive: spec.foliage });
      if (total(r.parts) > target * 1.4) {
        r = simplify(from, target, { maxError: size * 0.12, permissive: true, normals: 0.1 });
        if (!spec.foliage) r.parts = r.parts.map((m, k) => (tris(m) ? repairSeams(m, meshes[k]) : m));
      }
      const n = total(r.parts);
      if (n > last * 0.8) return;
      const pixels = spec.foliage ? near * 1.6 : Math.min((first.error + r.error) * PIXELS, near * 2.5);
      let distance = Math.max(near, pixels, (lods.at(-1).distance || 0) * 1.6);
      const lost = !n ? 1 : shape ? outlineError(shape, outline(r.parts, b), distance / PIXELS) : 0;
      if (lost > (more > 2 ? 0.28 : 0.14)) continue;
      if (lost > 0.1) distance = Math.max(distance, ((lost - 0.1) * size * PIXELS) / 3); // what is missing has to be small on the screen
      lods.push({ parts: wrap(r), distance, error: r.error, lost });
      last = n;
      return;
    }
  });
  return { lods, bounds: b, size };
}

// ─── Textures

const NONE = null;

/**
 * Removes brand names and logos: the rectangles [x, y, w, h, dx?, dy?] (pixels of a 1k map) are filled from their border, or with a copy of the
 * same texture dx, dy further on where the surface has too much structure for that.
 */
export function erase(px, n, ch, rects) {
  const out = Float32Array.from(px), s = n / 1024, at = (x, y, k) => px[(Math.min(n - 1, Math.max(0, y)) * n + Math.min(n - 1, Math.max(0, x))) * ch + k];
  for (const r of rects) {
    const [x0, y0, w, h] = r.slice(0, 4).map((v) => Math.round(v * s)), clone = r.length > 4, dx = Math.round((r[4] ?? 0) * s), dy = Math.round((r[5] ?? 0) * s), soft = Math.max(1, 5 * s);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w, v = (y + 0.5) / h, X = x0 + x, Y = y0 + y, edge = Math.min(1, (Math.min(x, w - 1 - x, y, h - 1 - y) + 0.5) / soft);
      for (let k = 0; k < ch; k++) {
        let c;
        if (clone) c = at(X + dx, Y + dy, k);
        else {
          // Coons patch: straight lines between opposite borders, minus the bilinear part of the corners that both count
          const l = at(x0 - 1, Y, k), e = at(x0 + w, Y, k), t = at(X, y0 - 1, k), b = at(X, y0 + h, k), tl = at(x0 - 1, y0 - 1, k), tr = at(x0 + w, y0 - 1, k), bl = at(x0 - 1, y0 + h, k), br = at(x0 + w, y0 + h, k);
          c = l + (e - l) * u + t + (b - t) * v - ((tl * (1 - u) + tr * u) * (1 - v) + (bl * (1 - u) + br * u) * v);
        }
        const i = (Y * n + X) * ch + k;
        out[i] = px[i] + (c - px[i]) * (clone ? edge : 1);
      }
    }
  }
  return Buffer.from(Uint8ClampedArray.from(out).buffer);
}

/** Encodes everything a glb needs, every map once. */
function textureBuilder(id, dir, spec, doc) {
  const cache = new Map(), res = spec.tex, src = spec.src ?? '1k';
  const once = (key, fn) => cache.get(key) ?? cache.set(key, fn()).get(key);
  const file = async (uri) => {
    if (src === '1k') return path(dir, uri);
    const name = uri.replace('_1k.', `_${src}.`), e = (await api('files', id)).gltf?.[src]?.gltf?.include?.[name];
    return e ? download(e, `models/${id}/${src}/${name}`) : path(dir, uri);
  };
  const mapFile = async (key) => {
    const e = (await api('files', id))[key]?.[src]?.jpg;
    if (!e) throw new Error(`${id}: no map "${key}"`);
    return download(e, `models/${id}/${src}/textures/${e.url.split('/').pop()}`);
  };
  // Encoding takes most of the time, so its results are kept: changes of the geometry rebuild in a second.
  const texture = async (name, levels, o) => {
    const hash = createHash('sha1').update(JSON.stringify(o));
    for (const l of levels) hash.update(l.data);
    const f = path(SRC, 'encoded', `${hash.digest('hex')}.ktx2`);
    if (!existsSync(f)) await encodeBasis(levels, { ...o, out: f });
    return doc.createTexture(name).setMimeType('image/ktx2').setImage(new Uint8Array(readFileSync(f)));
  };

  const pixels = async (uri, n) => {
    const px = await readPixels(await file(uri), n, 3), rects = Object.entries(spec.erase ?? {}).filter(([map]) => uri.includes(`${map}_`)).flatMap(([, r]) => r);
    return rects.length ? erase(px, n, 3, rects) : px;
  };

  const albedo = (uri, cut, veil = false, paint = '') => once(`a|${uri}|${cut}`, async () => {
    const n = res[0], ch = cut ? 4 : 3, rgb = paint ? await sharp(Buffer.from(paint)).resize(n, n).removeAlpha().raw().toBuffer() : await pixels(uri, n), alpha = cut ? await readPixels(await mapFile(cut), n, 1) : NONE;
    let img = new Float32Array(n * n * ch);
    for (let i = 0; i < n * n; i++) { for (let k = 0; k < 3; k++) img[i * ch + k] = toLinear[rgb[i * 3 + k]]; if (alpha) img[i * 4 + 3] = alpha[i] / 255; }
    // Alpha tested leaves and wires would dissolve in the distance: every mip level keeps the coverage of the original.
    const coverage = (a, s, k) => { let c = 0; for (let i = 3; i < a.length; i += 4) if (a[i] * k > 0.5) c++; return c / (s * s); };
    const goal = alpha ? coverage(img, n, 1) : 0, levels = [];
    for (let s = n; ; s >>= 1) {
      let k = 1;
      if (alpha && !veil && s < n) { let lo = 0.25, hi = 8; for (let t = 0; t < 14; t++) { k = (lo + hi) / 2; if (coverage(img, s, k) < goal) lo = k; else hi = k; } }
      const o = Buffer.alloc(s * s * ch);
      for (let i = 0; i < o.length; i++) o[i] = ch === 4 && (i & 3) === 3 ? Math.max(0, Math.min(255, Math.round(img[i] * k * 255))) : srgb8(img[i]);
      levels.push({ data: o, size: s });
      if (s === 4) break;
      img = halve(img, s, s, ch, { box: !!alpha });
    }
    return texture('albedo', levels, { channels: ch, srgb: true, etc1s: 220 });
  });

  const normalPixels = pixels;
  /** Returns the texture and the slope variance per level for the roughness. */
  const normal = (key, pixels) => once(`n|${key}`, async () => {
    const n = Math.sqrt(pixels.length / 3), moments = [];
    let img = new Float32Array(n * n * 3), slopes = new Float32Array(n * n * 3);
    for (let i = 0; i < n * n; i++) {
      let x = pixels[i * 3] / 127.5 - 1, y = pixels[i * 3 + 1] / 127.5 - 1, z = Math.max(0.08, pixels[i * 3 + 2] / 127.5 - 1);
      const l = 1 / Math.hypot(x, y, z);
      x *= l; y *= l; z *= l;
      img[i * 3] = x; img[i * 3 + 1] = y; img[i * 3 + 2] = z;
      slopes[i * 3] = x / z; slopes[i * 3 + 1] = y / z; slopes[i * 3 + 2] = (x * x + y * y) / (z * z);
    }
    const levels = [];
    for (let s = n; ; s >>= 1) {
      const o = Buffer.alloc(s * s * 3), variance = new Float32Array(s * s);
      for (let i = 0; i < s * s; i++) {
        const x = img[i * 3], y = img[i * 3 + 1], z = img[i * 3 + 2], l = 127.5 / Math.max(1e-6, Math.hypot(x, y, z));
        o[i * 3] = Math.round(x * l + 127.5); o[i * 3 + 1] = Math.round(y * l + 127.5); o[i * 3 + 2] = Math.round(z * l + 127.5);
        variance[i] = Math.max(0, slopes[i * 3 + 2] - slopes[i * 3] ** 2 - slopes[i * 3 + 1] ** 2);
      }
      if (s <= res[1]) levels.push({ data: o, size: s });
      moments.push({ size: s, variance });
      if (s === 4) break;
      img = halve(img, s, s, 3); slopes = halve(slopes, s, s, 3, { box: true });
    }
    return { texture: await texture('normal', levels, { channels: 3, srgb: false, ...(spec.normal ?? { rdo: 5 }) }), moments };
  });

  const arm = (uri, key, moments) => once(`o|${uri}|${key}`, async () => {
    const n = res[2], px = await pixels(uri, n), levels = [];
    let img = new Float32Array(n * n * 3);
    for (let i = 0; i < n * n; i++) { img[i * 3] = px[i * 3] / 255; img[i * 3 + 1] = (px[i * 3 + 1] / 255) ** 4; img[i * 3 + 2] = px[i * 3 + 2] / 255; }
    for (let s = n; ; s >>= 1) {
      const v = moments?.find((m) => m.size === s)?.variance, o = Buffer.alloc(s * s * 3);
      for (let i = 0; i < s * s; i++) {
        o[i * 3] = Math.round(img[i * 3] * 255);
        o[i * 3 + 1] = Math.round(Math.min(1, img[i * 3 + 1] + Math.min(0.3, v?.[i] ?? 0)) ** 0.25 * 255);
        o[i * 3 + 2] = Math.round(img[i * 3 + 2] * 255);
      }
      levels.push({ data: o, size: s });
      if (s === 4) break;
      img = halve(img, s, s, 3, { box: true });
    }
    return texture('arm', levels, { channels: 3, srgb: false, rdo: 8 });
  });

  const emissive = (uri) => once(`e|${uri}`, async () => {
    const n = Math.min(512, res[0]), px = await readPixels(await file(uri), n, 3), levels = [];
    let img = Float32Array.from(px, (v) => toLinear[v]);
    for (let s = n; ; s >>= 1) {
      levels.push({ data: Buffer.from(Uint8Array.from(img, srgb8)), size: s });
      if (s === 4) break;
      img = halve(img, s, s, 3, { box: true });
    }
    return texture('emissive', levels, { channels: 3, srgb: true, etc1s: 200 });
  });
  return { albedo, normal, normalPixels, arm, emissive, uri: async (key) => (await mapFile(key), `textures/${(await api('files', id))[key][src].jpg.url.split('/').pop()}`) };
}

// ─── One model

async function build({ id, group, spec }, key) {
  const [info, source] = await Promise.all([api('info', id), readSource(id, spec.scale ?? 1)]);
  const names = source.roots.map((r) => r.name.replace(/\.\d+$/, ''));
  source.roots.forEach((r, i) => { r.name = names.indexOf(names[i]) === i ? names[i] : r.name; });
  const all = source.roots.map((r) => r.name), dropped = (n) => spec.drop?.test(n);
  const modules = (spec.modules?.(all.filter((n) => !dropped(n))) ?? [{ id: '', nodes: all.filter((n) => !dropped(n)) }]).filter((m) => m.nodes.length);
  if (!modules.length) throw new Error('no modules');
  const leafy = (material) => !!(spec.cut?.[material] ?? spec.veil?.[material]) || /leaves|leaf/.test(material) || (spec.foliage && source.materials.size === 1);

  const doc = new Document().setLogger(new Logger(Logger.Verbosity.ERROR)), buffer = doc.createBuffer(), scene = doc.createScene();
  doc.createExtension(KHRTextureBasisu).setRequired(true);
  const wallOf = (suffix) => { const r = source.roots.find((q) => q.name === `wall_${suffix}`) ?? source.roots.find((q) => q.name === `wall_standard_${suffix}`); return r && bounds(r.parts.map((p) => p.mesh)); };

  // Geometry of all modules
  for (const m of modules) {
    m.spec = { ...spec, ...m };
    const byMaterial = new Map();
    for (const n of m.nodes) {
      const { node, move, flip } = typeof n === 'string' ? { node: n } : n, r = source.roots.find((q) => q.name === node);
      if (!r) throw new Error(`module ${m.id}: no node ${node}`);
      for (const p of r.parts) {
        if (dropped(p.material)) continue;
        let g = move ? translate(p.mesh, move) : p.mesh;
        if (flip !== undefined) g = mirror(g, flip);
        if (m.slab) g = slab(g, ...m.slab);
        (byMaterial.get(p.material) ?? byMaterial.set(p.material, []).get(p.material)).push(g);
      }
    }
    let parts = [...byMaterial].map(([material, list]) => ({ material, mesh: weld(join(list)) }));
    const box = bounds(parts.map((p) => p.mesh));
    const o = m.pivot ? facadePivot(m.pivot, box, wallOf(m.pivot.suffix)) : m.at ?? (m.spec.origin === 'keep' ? [0, 0, 0] : pivot(m.spec.origin, box));
    parts = parts.map((p) => ({ ...p, mesh: translate(p.mesh, o.map((v) => -v)) }));
    m.high = parts;
    Object.assign(m, buildLods(parts, m.spec, leafy));
    m.sourceTris = parts.reduce((n, p) => n + tris(p.mesh), 0);
    if (m.spec.solid) {
      const hard = m.lods[0].parts.filter((p) => !leafy(p.material) || /wire|sails|fringe|aircon|speakers/.test(p.material)).map((p) => p.mesh);
      if (hard.length) m.solid = collider(hard, m.spec.solid, m.size * 0.05);
    }
  }

  // Materials
  const tex = textureBuilder(id, source.dir, spec, doc), used = [...new Set(modules.flatMap((m) => m.high.map((p) => p.material)))], made = new Map(), notes = [];
  for (const name of used) {
    const from = source.materials.get(name), glass = spec.glass?.[name], cut = spec.cut?.[name], veil = spec.veil?.[name], mat = doc.createMaterial(name);
    const uriOf = (t) => t?.getURI();
    const diffuse = spec.map?.[name] ? await tex.uri(spec.map[name]) : uriOf(from.getBaseColorTexture()), factor = from.getBaseColorFactor();
    if (diffuse) mat.setBaseColorTexture(await tex.albedo(diffuse, cut ?? veil, !!veil, spec.paint?.[name]));
    const pane = glass === 'opaque' ? [0.4, 0.42, 0.44] : Array.isArray(glass) ? glass : null; // in front of a dark room
    if (pane) mat.setBaseColorFactor([...pane.map((v, k) => v * factor[k]), 1]);
    else if (glass) mat.setBaseColorFactor([factor[0], factor[1], factor[2], glass]).setAlphaMode('BLEND');
    else mat.setBaseColorFactor([factor[0], factor[1], factor[2], 1]);
    if (cut) mat.setAlphaMode('MASK').setAlphaCutoff(0.5);
    // Wire mesh is blended: tested it would fall apart into dots a few metres away. The loader gives it an alpha tested shadow.
    if (veil) mat.setAlphaMode('BLEND').setExtras({ shadowAlphaTest: 0.35 });
    let moments;
    const nor = uriOf(from.getNormalTexture());
    if (nor) {
      const big = Math.max(spec.tex[1], spec.tex[2]);
      let pixels = await tex.normalPixels(nor, big), k = nor;
      if (spec.bake) {
        const pick = (list) => join(list.flatMap((l) => l.filter((p) => p.material === name).map((p) => p.mesh)));
        const baked = rebakeNormals(pick(modules.map((m) => m.high)), pick(modules.map((m) => m.lods[0].parts)), pixels, big);
        if (baked) { pixels = baked; k = `baked ${name}`; } else notes.push(`${name}: overlapping unwrap, normal map kept`);
      }
      const n = await tex.normal(k, pixels);
      mat.setNormalTexture(n.texture);
      moments = n.moments;
    }
    const orm = uriOf(from.getMetallicRoughnessTexture());
    if (orm) { const t = await tex.arm(orm, nor, moments); mat.setMetallicRoughnessTexture(t).setOcclusionTexture(t); }
    mat.setMetallicFactor(glass ? 0 : orm ? from.getMetallicFactor() : 0).setRoughnessFactor(glass && !orm ? 0.08 : from.getRoughnessFactor());
    const glow = uriOf(from.getEmissiveTexture());
    if (glow) {
      mat.setEmissiveTexture(await tex.emissive(glow)).setEmissiveFactor([1, 1, 1]);
      const s = from.getExtension('KHR_materials_emissive_strength')?.getEmissiveStrength() ?? 1;
      if (s !== 1) mat.setExtension('KHR_materials_emissive_strength', doc.createExtension(KHRMaterialsEmissiveStrength).createEmissiveStrength().setEmissiveStrength(s));
    }
    const sheets = Math.max(...modules.flatMap((m) => m.high.filter((p) => p.material === name).map((p) => openness(m.lods[0].parts.find((q) => q.material === name)?.mesh ?? p.mesh))));
    mat.setDoubleSided(!!(cut || veil || spec.foliage && leafy(name) || spec.twoSidedMaterials?.test(name)) || (spec.twoSided ?? (!glass && sheets > 0.15)));
    made.set(name, mat);
  }

  // Scene: LOD nodes and collision meshes
  const accessor = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const indices = (idx, count) => accessor('SCALAR', count > 65535 ? idx : Uint16Array.from(idx));
  const entries = [], main = modules.find((m) => m.id === spec.main) ?? modules[0];
  if (spec.main && main.id !== spec.main) throw new Error(`main module ${spec.main} not found in ${modules.map((m) => m.id)}`);
  const round = (v) => Number(v.toFixed(3));
  for (const m of modules) {
    const prefix = m.id ? `${m.id}:` : '';
    m.lods.forEach((lod, i) => {
      const mesh = doc.createMesh(`${prefix}LOD${i}`);
      for (const p of lod.parts) {
        const g = p.mesh;
        // Tiling coordinates may start anywhere; near the origin they survive quantisation.
        const shift = [0, 1].map((k) => { let lo = Infinity; for (let q = k; q < g.uv.length; q += 2) lo = Math.min(lo, g.uv[q]); return Math.floor(lo + 1e-3); });
        const uv = g.uv.map((v, q) => v - shift[q & 1]);
        mesh.addPrimitive(doc.createPrimitive().setMaterial(made.get(p.material)).setIndices(indices(g.idx, g.pos.length / 3))
          .setAttribute('POSITION', accessor('VEC3', g.pos)).setAttribute('NORMAL', accessor('VEC3', g.nrm)).setAttribute('TEXCOORD_0', accessor('VEC2', uv)));
      }
      scene.addChild(doc.createNode(`${prefix}LOD${i}`).setMesh(mesh));
    });
    if (m.solid) scene.addChild(doc.createNode(`${prefix}COLLIDER`).setMesh(doc.createMesh('collider').addPrimitive(doc.createPrimitive().setIndices(indices(m.solid.idx, m.solid.pos.length / 3)).setAttribute('POSITION', accessor('VEC3', m.solid.pos)))));
    const b = bounds(m.lods[0].parts.map((p) => p.mesh)), origin = m.spec.origin;
    const words = [...info.categories, ...info.tags].map((t) => t.toLowerCase());
    m.entry = {
      url: `models/${id}.glb`, lods: m.lods.map((l) => ({ tris: l.parts.reduce((n, p) => n + tris(p.mesh), 0), distance: Math.round(l.distance * 10) / 10 })),
      ...(m.solid ? { collider: `${prefix}COLLIDER` } : {}), bounds: { min: b.min.map(round), max: b.max.map(round) },
      tags: [...new Set([group, ...spec.tags, ...(origin === 'top' ? ['ceiling'] : origin === 'wall' ? ['wall'] : []), ...words])].slice(0, 12),
      ...(spec.foliage ? { foliage: true } : {}), ...(m.id ? { node: m.id } : {}),
    };
  }
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 14, quantizeNormal: spec.bake || spec.foliage ? 8 : 10, quantizeTexcoord: 12, cleanup: false }));
  // Quantisation leaves the float originals behind, which nothing uses any more.
  for (const a of doc.getRoot().listAccessors()) if (a.listParents().every((p) => p.propertyType === 'Root' || p.propertyType === 'Buffer')) a.dispose();
  const glb = await io.writeBinary(doc), out = `models/${id}.glb`;
  writeFileSync(path(OUT, out), glb);
  const textures = doc.getRoot().listTextures().reduce((n, t) => n + t.getImage().byteLength, 0);
  for (const m of modules) { m.entry.bytes = glb.byteLength; if (m.id) entries.push([`${id}/${m.id}`, m.entry]); if (m === main) entries.push([id, m.entry]); }
  writeState('models', id, key, { entries, files: [out], credits: [credit(id, info)], note: notes.join('; ') || undefined });
  return { size: glb.byteLength, textures, modules, main, notes };
}

export async function buildModels(only, { force, jobs = 1 } = {}) {
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
  mkdirSync(path(OUT, 'models'), { recursive: true });
  const list = modelJobs().filter((j) => !only || only.has(j.id) || only.has(j.group));
  let done = 0;
  await pool(list, jobs, async (job) => {
    const key = hashOf([VERSION, JSON.stringify(job.spec, (_, v) => (v instanceof RegExp || typeof v === 'function' ? String(v) : v))]);
    if (!force && readState('models', job.id, key)) { done++; return; }
    const t = Date.now();
    try {
      const r = await build(job, key), m = r.main;
      const shape = m.lods.map((l) => `${l.parts.reduce((n, p) => n + tris(p.mesh), 0)}@${l.distance.toFixed(0)}${l.lost ? ` (${Math.round(l.lost * 100)} %)` : ""}`).join(' ');
      console.log(`[${++done}/${list.length}] ${job.id}${r.modules.length > 1 ? ` (${r.modules.length} modules)` : ''}: ${kb(r.size)} (textures ${kb(r.textures)}), ${m.sourceTris} -> ${shape}, collider ${m.solid ? `${m.solid.idx.length / 3} (${Math.round(m.solid.error * 100)} %)` : "-"}, ${((Date.now() - t) / 1000).toFixed(0)} s${r.notes.length ? ` [${r.notes.join('; ')}]` : ''}`);
    } catch (e) { console.error(`${job.id}: ${e.stack}`); process.exitCode = 1; }
  });
}
