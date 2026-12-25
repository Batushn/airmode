// Shared helpers of the asset pipeline: Poly Haven downloads, KTX encoding, image filters, per-asset state and the manifest.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { cpus, homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const SRC = join(ROOT, 'assets-src');
export const OUT = join(ROOT, 'public/assets');
const STATE = join(SRC, 'state');
const KTX = process.env.KTX ?? [join(homedir(), '.local/share/dronesim-toolchain/ktx/bin/ktx'), 'ktx'].find((p) => p === 'ktx' || existsSync(p));
const UA = { 'User-Agent': 'open-source-game-asset-pipeline/1.0' };
/** Encoders may use half of the machine, other people work on it. */
export const THREADS = Math.max(2, Math.floor(cpus().length / 2));

sharp.concurrency(2);
sharp.cache(false);
for (const d of [SRC, STATE, OUT]) mkdirSync(d, { recursive: true });

export const kb = (bytes) => `${(bytes / 1024).toFixed(0)} KB`;
export const hashOf = (v) => createHash('sha1').update(typeof v === 'string' ? v : JSON.stringify(v)).digest('hex').slice(0, 12);

/** Runs `worker` over `items` with limited parallelism. */
export async function pool(items, limit, worker) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => { while (next < items.length) await worker(items[next++]); }));
}

// ─── Downloads

let active = 0;
const queue = [];
async function slot(fn) {
  if (active >= 4) await new Promise((r) => queue.push(r));
  active++;
  try { return await fn(); } finally { active--; queue.shift()?.(); }
}
async function get(url) {
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(300e3) });
      if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status} ${url}`), { status: r.status });
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      if (attempt >= 4 || e.status === 404) throw e;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
    }
  }
}
/** Answer of the Poly Haven API, cached on disk. kind: info | files */
export async function api(kind, id) {
  const f = join(SRC, 'api', `${id}.${kind}.json`);
  if (!existsSync(f)) {
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(f, await slot(() => get(`https://api.polyhaven.com/${kind}/${id}`)));
  }
  return JSON.parse(readFileSync(f, 'utf8'));
}
/** Downloads `entry` ({url, size, md5} of the API) once and returns the local path. */
export async function download(entry, path) {
  const f = join(SRC, path);
  if (existsSync(f) && statSync(f).size === entry.size) return f;
  mkdirSync(dirname(f), { recursive: true });
  const data = await slot(() => get(entry.url));
  if (entry.md5 && createHash('md5').update(data).digest('hex') !== entry.md5) throw new Error(`checksum mismatch: ${entry.url}`);
  writeFileSync(f + '.part', data);
  renameSync(f + '.part', f);
  return f;
}
export const credit = (id, info) => ({
  asset: info.name, author: Object.keys(info.authors ?? {}).join(', ') || 'Poly Haven', source: `https://polyhaven.com/a/${id}`, license: 'CC0-1.0',
});

// ─── KTX

export function ktx(args) {
  return new Promise((ok, fail) => {
    const p = spawn('nice', ['-n', '12', KTX, ...args.map(String)], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { out += d; });
    p.on('error', fail);
    p.on('close', (code) => (code === 0 ? ok(out) : fail(new Error(`ktx ${args[0]} failed (${code}): ${out.slice(0, 600)}`))));
  });
}
let tmpCount = 0;
export async function withTemp(fn) {
  const d = join(SRC, 'tmp', `${process.pid}-${tmpCount++}`);
  mkdirSync(d, { recursive: true });
  try { return await fn(d); } finally { rmSync(d, { recursive: true, force: true }); }
}
/**
 * Encodes a mip chain for the GPU.
 * UASTC with rate distortion optimisation and zstd is the default. ETC1S is 2-3 times smaller but keeps one hue per 4x4 block: good for
 * noisy natural ground at 2k, blotchy on concrete and plaster, useless for normals.
 * @param {{data: Uint8Array, size?: number, width?: number, height?: number}[]} levels interleaved 8 bit pixels
 * @param {{channels: 3|4, srgb: boolean, etc1s?: number, rdo?: number, dict?: number, quality?: number, smooth?: [number, number], out: string}} o
 */
export async function encodeBasis(levels, { channels, srgb, etc1s, rdo, dict = 4096, quality = 2, smooth, out }) {
  await withTemp(async (dir) => {
    const files = [];
    for (const [i, l] of levels.entries()) {
      const f = join(dir, `${i}.png`);
      await sharp(l.data, { raw: { width: l.width ?? l.size, height: l.height ?? l.size, channels }, limitInputPixels: false }).png({ compressionLevel: 1 }).toFile(f);
      files.push(f);
    }
    mkdirSync(dirname(out), { recursive: true });
    const codec = etc1s ? ['--encode', 'basis-lz', '--clevel', 3, '--qlevel', etc1s]
      : ['--encode', 'uastc', '--uastc-quality', quality, ...(rdo ? ['--uastc-rdo', '--uastc-rdo-l', rdo, '--uastc-rdo-d', dict, ...(smooth ? ['--uastc-rdo-b', smooth[0], '--uastc-rdo-s', smooth[1]] : [])] : []), '--zstd', 19];
    await ktx(['create', '--format', `${channels === 4 ? 'R8G8B8A8' : 'R8G8B8'}_${srgb ? 'SRGB' : 'UNORM'}`, '--assign-tf', srgb ? 'srgb' : 'linear', '--assign-primaries', 'bt709',
      '--levels', levels.length, ...codec, '--threads', THREADS, ...files, out + '.part']);
  });
  renameSync(out + '.part', out);
  return statSync(out).size;
}
/** Writes linear half floats (rgba interleaved, or one channel) as KTX2 with zstd. */
export const encodeHalf = (data, width, height, out) => rawHalf(data, width, height, 'R16G16B16A16_SFLOAT', out);
export const encodeHalfRed = (data, width, height, out) => rawHalf(data, width, height, 'R16_SFLOAT', out);
async function rawHalf(data, width, height, format, out) {
  const half = new Uint16Array(data.length);
  for (let i = 0; i < data.length; i++) half[i] = toHalf(data[i]);
  await withTemp(async (dir) => {
    const f = join(dir, 'raw.bin');
    writeFileSync(f, new Uint8Array(half.buffer));
    mkdirSync(dirname(out), { recursive: true });
    await ktx(['create', '--format', format, '--raw', '--width', width, '--height', height, '--levels', 1, '--assign-tf', 'linear', '--assign-primaries', 'bt709', '--zstd', 19, f, out + '.part']);
  });
  renameSync(out + '.part', out);
  return statSync(out).size;
}
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
export function toHalf(v) {
  f32[0] = Math.max(-65504, Math.min(65504, v));
  const x = u32[0], sign = (x >>> 16) & 0x8000, e = ((x >>> 23) & 255) - 112;
  if (e <= 0) return e < -10 ? sign : sign | (((x & 0x7fffff) | 0x800000) >> (14 - e));
  return (sign | (e << 10) | ((x & 0x7fffff) >> 13)) + ((x >> 12) & 1);
}

// ─── Pixels

export const toLinear = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
export const toSrgb = (v) => { const c = v <= 0 ? 0 : v >= 1 ? 1 : v; return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055; };
const srgbTable = Uint8Array.from({ length: 4097 }, (_, i) => Math.round(toSrgb(i / 4096) * 255));
/** Fast rounding of a linear value to an 8 bit sRGB code. Dark values take the exact path, the table is too coarse there. */
export const srgb8 = (v) => (v < 0.03 ? Math.round(toSrgb(v) * 255) : srgbTable[v >= 1 ? 4096 : Math.round(v * 4096)]);

/** Reads an image as interleaved bytes with `channels` 1 or 3, resized to size x size. Images are flipped so that v points up. */
export async function readPixels(file, size, channels, { flip = false } = {}) {
  let s = sharp(file, { limitInputPixels: false }).removeAlpha();
  s = channels === 1 ? s.toColourspace('b-w') : s.toColourspace('srgb');
  const m = await sharp(file, { limitInputPixels: false }).metadata();
  if (m.width !== size || m.height !== size) s = s.resize(size, size, { fit: 'fill', kernel: 'lanczos3' });
  if (flip) s = s.flip();
  const { data, info } = await s.raw().toBuffer({ resolveWithObject: true });
  if (info.channels === channels) return data;
  if (channels === 1) { const o = Buffer.alloc(size * size); for (let i = 0; i < o.length; i++) o[i] = data[i * info.channels]; return o; }
  const o = Buffer.alloc(size * size * 3);
  for (let i = 0; i < size * size; i++) for (let k = 0; k < 3; k++) o[i * 3 + k] = data[i * info.channels + Math.min(k, info.channels - 1)];
  return o;
}

// Kaiser windowed sinc for exact halving, crisper than the box filter of glGenerateMipmap and without its shimmer.
const KERNEL = (() => {
  const bessel = (x) => { let s = 1, t = 1; for (let k = 1; k < 20; k++) { t *= (x / 2 / k) ** 2; s += t; } return s; };
  const w = [0.5, 1.5, 2.5, 3.5].map((x) => { const p = (Math.PI * x) / 2; return (Math.sin(p) / p) * (bessel(4 * Math.sqrt(1 - (x / 4) ** 2)) / bessel(4)); });
  const sum = 2 * w.reduce((a, b) => a + b);
  return w.map((v) => v / sum);
})();
/** Halves a tiling float image (interleaved) in both directions. `box` keeps averages exact, needed for moments. */
export function halve(src, w, h, ch, { box = false, wrap = true } = {}) {
  const [a, b, c, d] = box ? [0.5, 0, 0, 0] : KERNEL;
  const nw = Math.max(1, w >> 1), nh = Math.max(1, h >> 1);
  const at = wrap ? (i, n) => ((i % n) + n) % n : (i, n) => Math.min(n - 1, Math.max(0, i));
  const mid = new Float32Array(nw * h * ch);
  for (let x = 0; x < nw; x++) {
    const p = w === 1 ? Array(8).fill(0) : [0, 1, -1, 2, -2, 3, -3, 4].map((o) => at(2 * x + o, w) * ch);
    for (let y = 0; y < h; y++) {
      const row = y * w * ch, o = (y * nw + x) * ch;
      for (let k = 0; k < ch; k++) {
        const r = row + k;
        mid[o + k] = a * (src[r + p[0]] + src[r + p[1]]) + (box ? 0 : b * (src[r + p[2]] + src[r + p[3]]) + c * (src[r + p[4]] + src[r + p[5]]) + d * (src[r + p[6]] + src[r + p[7]]));
      }
    }
  }
  const out = new Float32Array(nw * nh * ch);
  const rowLen = nw * ch;
  for (let y = 0; y < nh; y++) {
    const p = h === 1 ? Array(8).fill(0) : [0, 1, -1, 2, -2, 3, -3, 4].map((o) => at(2 * y + o, h) * rowLen);
    for (let i = 0; i < rowLen; i++) {
      out[y * rowLen + i] = a * (mid[p[0] + i] + mid[p[1] + i]) + (box ? 0 : b * (mid[p[2] + i] + mid[p[3] + i]) + c * (mid[p[4] + i] + mid[p[5] + i]) + d * (mid[p[6] + i] + mid[p[7] + i]));
    }
  }
  return out;
}

// ─── State and manifest

const stateFile = (kind, id) => join(STATE, `${kind}-${id.replace(/\W/g, '_')}.json`);
/** Result of an earlier run if it was made with the same settings and its files still exist. */
export function readState(kind, id, key) {
  try {
    const s = JSON.parse(readFileSync(stateFile(kind, id), 'utf8'));
    return s.key === key && s.files.every((f) => existsSync(join(OUT, f))) ? s : null;
  } catch { return null; }
}
/** Result of the last run, whatever its settings were. */
export function lastState(kind, id) {
  try { return JSON.parse(readFileSync(stateFile(kind, id), 'utf8')); } catch { return null; }
}
/** entries: [[id, manifest entry]], files: paths below public/assets, maps: settings of the single files */
export function writeState(kind, id, key, { entries, files, credits, note, maps }) {
  const f = stateFile(kind, id);
  writeFileSync(f + '.part', JSON.stringify({ kind, id, key, entries, files, credits, note, maps }, null, 1));
  renameSync(f + '.part', f);
  writeManifest();
}
/** Pixels of a KTX2 file and its length without the 1, 2, 3 largest levels: small levels come first, so weak machines load only the beginning. */
function mipsOf(path) {
  const fd = openSync(join(OUT, path), 'r'), b = Buffer.alloc(80 + 24 * 4);
  readSync(fd, b, 0, b.length, 0); closeSync(fd);
  const o = [b.readUInt32LE(20)];
  for (let i = 1; i < Math.min(4, b.readUInt32LE(40)); i++) o.push(Number(b.readBigUInt64LE(80 + i * 24) + b.readBigUInt64LE(88 + i * 24)));
  return o;
}
const byId = (list) => Object.fromEntries(list.sort(([a], [b]) => (a < b ? -1 : 1)));
/** The manifest is a pure function of the state files, so parallel builds cannot lose entries. */
export function writeManifest() {
  const states = readdirSync(STATE).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(STATE, f), 'utf8'))).filter((s) => s.files.every((f) => existsSync(join(OUT, f))));
  const pick = (kind) => byId(states.filter((s) => s.kind === kind).flatMap((s) => s.entries));
  const credits = [...new Map(states.flatMap((s) => s.credits ?? []).map((c) => [c.source + c.asset, c])).values()].sort((a, b) => a.asset.localeCompare(b.asset));
  const manifest = { version: 1, textures: pick('textures'), models: pick('models'), skies: pick('skies'), misc: pick('misc'), credits };
  for (const t of Object.values(manifest.textures)) t.mips = { albedo: mipsOf(t.albedo), normal: mipsOf(t.normal), arm: mipsOf(t.arm) };
  const f = join(OUT, 'manifest.json');
  const part = `${f}.${process.pid}`;
  writeFileSync(part, JSON.stringify(manifest));
  renameSync(part, f);
  return { manifest, states };
}
