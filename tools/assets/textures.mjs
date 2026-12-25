// Texture sets: albedo + height in alpha, OpenGL normal map, occlusion/roughness/metalness.
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { api, credit, download, encodeBasis, halve, hashOf, ktx, lastState, OUT, pool, readPixels, readState, srgb8, toLinear, withTemp, writeState } from './lib.mjs';
import { TEXTURES } from './catalog.mjs';

const VERSION = 1;
// Rate distortion lambdas (higher is smaller): the highest ones without a visible difference at 1:1.
// ETC1S albedo has a quarter of the size of UASTC. On busy surfaces (grass, gravel, leaves) it is just as close to the original, on calm
// ones (concrete, plaster) it leaves blotches of colour. `auto` measures both. The 2k grounds are all busy.
// Normal maps always need UASTC: ETC1S turns every crack into 4x4 blocks in raking light. They cost most of the transfer, so none is larger
// than 1k (2-4 mm per texel on the grounds). Layers of a texture array share the smallest size anyway.
const PROFILE = {
  512: { albedo: { auto: 2.5, rdo: 2 }, normal: { rdo: 2 }, arm: { rdo: 4 }, normalRes: 512, armRes: 256 },
  1024: { albedo: { auto: 2.5, rdo: 4 }, normal: { rdo: 6 }, arm: { rdo: 6 }, armRes: 512 },
  2048: { albedo: { etc1s: 255 }, normal: { rdo: 5 }, arm: { rdo: 6 }, normalRes: 1024, armRes: 512 },
};
/** Fabrics and leather repeat every 10-40 cm: 512 texels are still finer than a millimetre. */
const FINE_M = 0.5;

export const textureJobs = () => Object.entries(TEXTURES).flatMap(([group, ids]) => ids.map((id) => ({ id, group, res: group.endsWith('2k') ? 2048 : 1024 })));

const bytes = (a, f = 255) => { const o = Buffer.alloc(a.length); for (let i = 0; i < a.length; i++) o[i] = Math.max(0, Math.min(255, Math.round(a[i] * f))); return o; };

/** Quality of the colours of an encoded texture in dB, against the pixels it was made from (rgba). */
async function psnr(file, original) {
  return withTemp(async (dir) => {
    const png = join(dir, 'x.png');
    await ktx(['extract', '--transcode', 'rgba8', file, png]);
    const d = await sharp(png).ensureAlpha().raw().toBuffer();
    let e = 0;
    for (let i = 0; i < d.length; i += 4) e += (d[i] - original[i]) ** 2 + (d[i + 1] - original[i + 1]) ** 2 + (d[i + 2] - original[i + 2]) ** 2;
    return 10 * Math.log10(65025 / (e / (d.length * 0.75)));
  });
}

async function build({ id, group }, res, key, force) {
  const [info, files] = await Promise.all([api('info', id), api('files', id)]);
  const [w, h] = info.dimensions;
  const size_m = Math.sqrt(w * h) / 1000;
  const profile = PROFILE[res], norRes = profile.normalRes ?? res;
  const label = res === 2048 ? '2k' : '1k';
  const map = (name) => { const e = files[name]?.[label]?.jpg; if (!e) throw new Error(`${id}: no ${name} map`); return download(e, `textures/${id}/${name}_${label}.jpg`); };
  const [fDiff, fNor, fArm, fDisp] = await Promise.all(['Diffuse', 'nor_gl', 'arm', 'Displacement'].map(map));
  const n = res * res;

  // Albedo in linear light for correct mip levels, height stretched to the full range.
  const diff = await readPixels(fDiff, res, 3, { flip: true });
  const disp = await readPixels(fDisp, res, 1, { flip: true });
  const hist = new Uint32Array(256);
  for (let i = 0; i < n; i++) hist[disp[i]]++;
  const percentile = (q) => { let c = 0; for (let i = 0; i < 256; i++) { c += hist[i]; if (c >= q * n) return i; } return 255; };
  const lo = percentile(0.003), span = Math.max(1, percentile(0.997) - lo);
  let albedo = new Float32Array(n * 4);
  const avg = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) { const v = toLinear[diff[i * 3 + k]]; albedo[i * 4 + k] = v; avg[k] += v / n; }
    albedo[i * 4 + 3] = Math.min(1, Math.max(0, (disp[i] - lo) / span));
  }
  const albedoLevels = [];
  for (let s = res; ; s >>= 1) {
    const o = Buffer.alloc(s * s * 4);
    for (let i = 0; i < o.length; i++) o[i] = (i & 3) === 3 ? Math.max(0, Math.min(255, Math.round(albedo[i] * 255))) : srgb8(albedo[i]);
    albedoLevels.push({ data: o, size: s });
    if (s === 1) break;
    albedo = halve(albedo, s, s, 4);
  }
  albedo = null;

  // Normals, and the moments of the slopes that the mip levels of the normal map lose.
  const nor = await readPixels(fNor, res, 3, { flip: true });
  let normal = new Float32Array(n * 3);
  let slopes = new Float32Array(n * 3); // mean x, mean y, mean of squares
  for (let i = 0; i < n; i++) {
    let x = nor[i * 3] / 127.5 - 1, y = nor[i * 3 + 1] / 127.5 - 1, z = Math.max(0.05, nor[i * 3 + 2] / 127.5 - 1);
    const l = 1 / Math.hypot(x, y, z);
    x *= l; y *= l; z *= l;
    normal.set([x, y, z], i * 3);
    slopes[i * 3] = x / z; slopes[i * 3 + 1] = y / z; slopes[i * 3 + 2] = (x * x + y * y) / (z * z);
  }
  const normalLevels = [];
  for (let s = res; ; s >>= 1) {
    const o = Buffer.alloc(s <= norRes ? s * s * 3 : 0);
    for (let i = 0; i < o.length / 3; i++) {
      const x = normal[i * 3], y = normal[i * 3 + 1], z = normal[i * 3 + 2], l = 127.5 / Math.max(1e-6, Math.hypot(x, y, z));
      o[i * 3] = Math.round(x * l + 127.5); o[i * 3 + 1] = Math.round(y * l + 127.5); o[i * 3 + 2] = Math.round(z * l + 127.5);
    }
    if (o.length) normalLevels.push({ data: o, size: s });
    if (s === 1) break;
    normal = halve(normal, s, s, 3);
  }
  normal = null;

  // Occlusion, roughness and metalness, coarser than the albedo. Roughness grows by the slope variance hidden inside a texel (Toksvig), which
  // keeps distant surfaces from sparkling and glossing over.
  const half = profile.armRes;
  const armPx = await readPixels(fArm, half, 3, { flip: true });
  let rough = 0;
  let arm = new Float32Array(half * half * 3);
  for (let i = 0; i < half * half; i++) {
    const r = armPx[i * 3 + 1] / 255;
    rough += r / (half * half);
    arm[i * 3] = armPx[i * 3] / 255; arm[i * 3 + 1] = r ** 4; arm[i * 3 + 2] = armPx[i * 3 + 2] / 255;
  }
  for (let s = res; s > half; s >>= 1) slopes = halve(slopes, s, s, 3, { box: true });
  const armLevels = [];
  for (let s = half; ; s >>= 1) {
    const o = new Float32Array(s * s * 3);
    for (let i = 0; i < s * s; i++) {
      const variance = Math.max(0, slopes[i * 3 + 2] - slopes[i * 3] ** 2 - slopes[i * 3 + 1] ** 2);
      o[i * 3] = arm[i * 3]; o[i * 3 + 1] = Math.min(1, arm[i * 3 + 1] + Math.min(0.3, variance)) ** 0.25; o[i * 3 + 2] = arm[i * 3 + 2];
    }
    armLevels.push({ data: bytes(o), size: s });
    if (s === 1) break;
    arm = halve(arm, s, s, 3, { box: true });
    slopes = halve(slopes, s, s, 3, { box: true });
  }

  const paths = { albedo: `textures/${id}/albedo.ktx2`, normal: `textures/${id}/normal.ktx2`, arm: `textures/${id}/arm.ktx2` };
  const albedoOut = join(OUT, paths.albedo), encodeAlbedo = (o) => encodeBasis(albedoLevels, { channels: 4, srgb: true, ...o, out: albedoOut });
  const { auto, ...codec } = profile.albedo;
  // Maps whose settings did not change stay as they are.
  const maps = Object.fromEntries(Object.keys(paths).map((m) => [m, hashOf([VERSION, res, profile[m], profile[`${m}Res`] ?? res])])), old = force ? {} : lastState('textures', id)?.maps ?? {};
  const kept = (m) => (old[m] === maps[m] && existsSync(join(OUT, paths[m])) ? statSync(join(OUT, paths[m])).size : 0);
  let albedoSize = kept('albedo'), kind = albedoSize ? 'kept' : codec.etc1s ? 'etc1s' : 'uastc';
  if (!albedoSize) albedoSize = await encodeAlbedo(codec);
  if (auto && kind !== 'kept') {
    const good = await psnr(albedoOut, albedoLevels[0].data), uastc = readFileSync(albedoOut);
    const small = await encodeAlbedo({ etc1s: 255 });
    const close = await psnr(albedoOut, albedoLevels[0].data);
    if (close > good - auto || (good < 33 && close > 26)) { albedoSize = small; kind = `etc1s ${close.toFixed(0)}/${good.toFixed(0)} dB`; } else { writeFileSync(albedoOut, uastc); kind = `uastc ${close.toFixed(0)}/${good.toFixed(0)} dB`; }
  }
  const sizes = [
    albedoSize,
    kept('normal') || await encodeBasis(normalLevels, { channels: 3, srgb: false, ...profile.normal, out: join(OUT, paths.normal) }),
    kept('arm') || await encodeBasis(armLevels, { channels: 3, srgb: false, ...profile.arm, out: join(OUT, paths.arm) }),
  ];
  const round = (v, d = 4) => Number(v.toFixed(d));
  const entry = {
    ...paths, heightInAlpha: true, size_m: round(size_m, 3), avg: avg.map((v) => round(v)), rough: round(rough, 3),
    tags: [group.replace(/\d+k$/, ''), ...new Set([...info.categories, ...info.tags].map((t) => t.toLowerCase()))].slice(0, 12),
    res, bytes: sizes.reduce((a, b) => a + b),
  };
  writeState('textures', id, key, { entries: [[id, entry]], files: Object.values(paths), credits: [credit(id, info)], maps });
  return { s: sizes, kind };
}

export async function buildTextures(only, { force, jobs = 1 } = {}) {
  const list = textureJobs().filter((j) => !only || only.has(j.id));
  let done = 0;
  await pool(list, jobs, async (job) => {
    const [w, h] = (await api('info', job.id)).dimensions, res = Math.sqrt(w * h) < FINE_M * 1000 ? 512 : job.res;
    const key = hashOf([VERSION, PROFILE[res], res, false]);
    if (!force && readState('textures', job.id, key)) { done++; return; }
    const t = Date.now();
    try {
      const { s, kind } = await build(job, res, key, force);
      console.log(`[${++done}/${list.length}] ${job.id} ${res}: albedo ${s[0] >> 10} ${kind} + normal ${s[1] >> 10} + arm ${s[2] >> 10} = ${(s.reduce((a, b) => a + b) / 1048576).toFixed(2)} MB, ${((Date.now() - t) / 1000).toFixed(0)} s`);
    } catch (e) { console.error(`${job.id}: ${e.message}`); process.exitCode = 1; }
  });
}
