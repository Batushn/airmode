// Skies: sun extraction, lighting copy, tone-independent background with gain map, spherical harmonics, calibrated exposure.
//
// Units: every sky is scaled so that a white diffuse card in its light has radiance 1, a grey card 0.18. `exposure` is therefore only the
// photographic intent (a night has to look like night).
import { join } from 'node:path';
import { api, credit, download, encodeBasis, encodeHalf, encodeHalfRed, hashOf, OUT, readState, toSrgb, writeState } from './lib.mjs';
import { ROOMS, SKIES } from './catalog.mjs';
import { renderStudio } from './studio.mjs';
import { direction, lum, pixelOf, readHdr, rowSolidAngle } from './hdr.mjs';

const VERSION = 2;
const LIGHT_W = 512;
const GAIN_W = 256;
/** Radiance of the sun disc in the background picture. Enough for bloom, the renderer may draw its own disc on top. */
const SUN_CLAMP = 64;

const SOIL = [0.15, 0.14, 0.1], SNOW = [0.72, 0.75, 0.8], SAND = [0.36, 0.28, 0.2];
/**
 * kind, ev: exposure intent. lux: rough real illuminance, to scale artificial light. haze: degrees above the horizon that fade into haze.
 * wb: white balance multipliers. ground: albedo of the lower half in the lighting copy.
 * sun.ratio: the photograph hides or clips the sun, so its strength is given as a fraction of the sky irradiance.
 * milk: aerosol near the horizon, [strength, e-folding height in degrees, brightness relative to the mean sky]. The photographs were taken in very clean air and look like dusk there.
 * sun.boost: thin cloud in front of the sun took too much of its light for the crisp shadows this sky is meant for.
 */
const LOOK = {
  noon_clouds: { kind: 'day', ev: 0, lux: 90000, milk: [0.75, 6], sun: { boost: 2.1 } },
  clear_morning: { kind: 'day', ev: 0, lux: 70000, milk: [0.75, 7], sun: { boost: 1.8 } },
  summer_field: { kind: 'day', ev: 0, lux: 80000, milk: [0.6, 5], wb: [1.02, 1, 1.05], sun: { boost: 1.7 } },
  high_clouds: { kind: 'day', ev: 0, lux: 30000 },
  autumn: { kind: 'day', ev: 0, lux: 50000, milk: [0.35, 6] },
  golden_hour: { kind: 'golden', ev: -0.35, lux: 12000, wb: [1.18, 1, 0.92] },
  sunset: { kind: 'golden', ev: -0.7, lux: 2500, wb: [1.12, 1, 0.84], sun: { ratio: 0.9 } },
  red_sunset: { kind: 'golden', ev: -0.9, lux: 900, wb: [1.14, 0.98, 0.84], sun: { ratio: 0.45 } },
  industrial_sunset: { kind: 'golden', ev: -0.7, lux: 2500, wb: [1.12, 1, 0.84], sun: { ratio: 0.7 } },
  overcast: { kind: 'overcast', ev: -0.1, lux: 12000 },
  misty: { kind: 'overcast', ev: -0.1, lux: 9000 },
  dawn: { kind: 'dusk', ev: -1, lux: 300 },
  dusk: { kind: 'dusk', ev: -1.4, lux: 80 },
  night: { kind: 'night', ev: -2.6, lux: 0.5, stars: true },
  cloudy_night: { kind: 'night', ev: -2.3, lux: 2 },
  moonrise: { kind: 'night', ev: -2.4, lux: 0.4, stars: true },
  snow: { kind: 'overcast', ev: 0, lux: 25000, ground: SNOW },
  desert: { kind: 'day', ev: 0, lux: 60000, haze: 9, milk: [0.8, 7, 2.6], ground: SAND },
};
const ROOM_LOOK = {
  indoor_day: { ev: -0.1, lux: 600 },
  indoor_warm: { ev: -0.4, lux: 180 },
  indoor_night: { ev: -1.5, lux: 25, saturation: 0.42, tint: [1.12, 0.97, 0.72] },
  indoor_hall: { ev: -0.3, lux: 500 },
  indoor_parking: { ev: -0.6, lux: 120, saturation: 0.75, tint: [1.04, 0.985, 1.02] },
};

/**
 * Colour of sunlight by elevation, relative to the white balance of a daylight photograph. The photographs cannot tell: their brightest
 * pixels are clipped channel by channel.
 */
const SUNLIGHT = [[0, [1, 0.42, 0.16]], [4, [1, 0.55, 0.27]], [8, [1, 0.67, 0.41]], [15, [1, 0.79, 0.58]], [30, [1, 0.9, 0.77]], [50, [1, 0.955, 0.885]], [90, [1, 0.97, 0.92]]];
const MOONLIGHT = [0.86, 0.93, 1];
function sunlight(el) {
  const i = Math.max(1, SUNLIGHT.findIndex(([e]) => e >= el)), [e0, a] = SUNLIGHT[i - 1], [e1, b] = SUNLIGHT[i];
  return a.map((v, k) => v + (b[k] - v) * Math.min(1, Math.max(0, (el - e0) / (e1 - e0))));
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const DEG = 180 / Math.PI;

/** Averages blocks of n x n pixels. */
function shrink(src, w, h, n) {
  const nw = w / n, nh = h / n, out = new Float32Array(nw * nh * 3), f = 1 / (n * n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (Math.floor(y / n) * nw + Math.floor(x / n)) * 3, i = (y * w + x) * 3;
    out[o] += src[i] * f; out[o + 1] += src[i + 1] * f; out[o + 2] += src[i + 2] * f;
  }
  return out;
}

/** Direction and size of the sun or moon: centroid of the brightest spot. Null when nothing stands out. */
function findSun({ data, w, h }) {
  let best = 0, at = 0, mean = 0;
  for (let y = 0; y < h / 2; y++) {
    const a = rowSolidAngle(y, w, h) / (2 * Math.PI);
    for (let x = 0; x < w; x++) { const i = (y * w + x) * 3, l = lum(data[i], data[i + 1], data[i + 2]); mean += Math.min(l, 1e4) * a; if (l > best) { best = l; at = i / 3; } }
  }
  const d0 = direction(at % w, Math.floor(at / w), w, h);
  const c = [0, 0, 0];
  const cos = Math.cos(4 / DEG);
  forCone(d0, 4, w, h, (i, d) => { if (d[0] * d0[0] + d[1] * d0[1] + d[2] * d0[2] < cos) return; const l = lum(data[i], data[i + 1], data[i + 2]); if (l > best * 0.3) for (let k = 0; k < 3; k++) c[k] += d[k] * l; });
  const n = Math.hypot(...c);
  return { dir: c.map((v) => v / n), contrast: best / mean };
}
/** Visits the pixels in the bounding rectangle of a cone. */
function forCone(dir, deg, w, h, fn) {
  const [cx, cy] = pixelOf(dir, w, h), ry = (deg / 180) * h, el = Math.asin(dir[1]);
  const rx = Math.min(w / 2, ry / Math.max(0.02, Math.cos(Math.min(Math.PI / 2, Math.abs(el) + deg / DEG))));
  for (let y = Math.max(0, Math.floor(cy - ry)); y <= Math.min(h - 1, cy + ry); y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
    const xx = ((x % w) + w) % w;
    fn((y * w + xx) * 3, direction(xx, y, w, h), y);
  }
}
/** Mean colour of the ring around the sun, the level the disc and its glare are painted down to. */
function ring(img, dir, r0, r1) {
  const c0 = Math.cos(r0 / DEG), c1 = Math.cos(r1 / DEG), list = [];
  forCone(dir, r1, img.w, img.h, (i, d) => { const c = d[0] * dir[0] + d[1] * dir[1] + d[2] * dir[2]; if (c <= c0 && c >= c1 && d[1] > 0) list.push([img.data[i], img.data[i + 1], img.data[i + 2]]); });
  return [0, 1, 2].map((k) => list.reduce((s, v) => s + v[k], 0) / Math.max(1, list.length));
}

const SH = (x, y, z) => [0.282095, 0.488603 * y, 0.488603 * z, 0.488603 * x, 1.092548 * x * y, 1.092548 * y * z, 0.315392 * (3 * z * z - 1), 1.092548 * x * z, 0.546274 * (x * x - y * y)];
function projectSH(data, w, h) {
  const sh = Array.from({ length: 9 }, () => [0, 0, 0]);
  for (let y = 0; y < h; y++) {
    const a = rowSolidAngle(y, w, h);
    for (let x = 0; x < w; x++) { const b = SH(...direction(x, y, w, h)), i = (y * w + x) * 3; for (let n = 0; n < 9; n++) for (let k = 0; k < 3; k++) sh[n][k] += data[i + k] * b[n] * a; }
  }
  return sh;
}
function irradiance(data, w, h, n) {
  const e = [0, 0, 0];
  for (let y = 0; y < h; y++) {
    const a = rowSolidAngle(y, w, h);
    for (let x = 0; x < w; x++) { const d = direction(x, y, w, h), c = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; if (c > 0) for (let k = 0; k < 3; k++) e[k] += data[(y * w + x) * 3 + k] * c * a; }
  }
  return e;
}

/** Colour of the haze for every azimuth: a band above the horizon, blurred sideways, without the sun. */
function hazeRing(img, haze, sunDir) {
  const { data, w, h } = img, raw = new Float32Array(w * 3), n = new Float32Array(w);
  const y0 = Math.floor((0.5 - (haze * 1.6) / 180) * h), y1 = Math.floor((0.5 - (haze * 0.7) / 180) * h);
  const cos = Math.cos(5 / DEG);
  for (let y = y0; y <= y1; y++) for (let x = 0; x < w; x++) {
    if (sunDir) { const d = direction(x, y, w, h); if (d[0] * sunDir[0] + d[1] * sunDir[1] + d[2] * sunDir[2] > cos) continue; }
    for (let k = 0; k < 3; k++) raw[x * 3 + k] += data[(y * w + x) * 3 + k];
    n[x]++;
  }
  const sigma = (9 / 360) * w, r = Math.ceil(sigma * 2.5), step = Math.max(1, Math.floor(w / 1024));
  const kernel = []; for (let o = -r; o <= r; o += step) kernel.push([o, Math.exp(-0.5 * (o / sigma) ** 2)]);
  const out = new Float32Array(w * 3);
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (const [o, g] of kernel) { const i = (x + o + w) % w; s += g * n[i]; for (let k = 0; k < 3; k++) out[x * 3 + k] += raw[i * 3 + k] * g; }
    for (let k = 0; k < 3; k++) out[x * 3 + k] /= s;
  }
  return out;
}

const round = (v) => Number(v.toPrecision(5));

/** Rows are stored bottom first: v = 1 is the zenith in three.js and compressed textures cannot be flipped at upload. */
function flipRows(src, w, h, ch) {
  const out = new src.constructor(src.length), n = w * ch;
  for (let y = 0; y < h; y++) out.set(src.subarray(y * n, (y + 1) * n), (h - 1 - y) * n);
  return out;
}

/** Splits HDR into an 8 bit picture and a low resolution gain map whose bilinear interpolation is never below the picture. */
export function splitGain(data, w, h, headroom) {
  const gw = GAIN_W, gh = GAIN_W / 2, n = w / gw;
  const cell = new Float32Array(gw * gh), mean = new Float32Array(gw * gh);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 3, m = Math.max(data[i], data[i + 1], data[i + 2]), c = Math.floor(y / n) * gw + Math.floor(x / n);
    if (m > cell[c]) cell[c] = m;
    mean[c] += m / (n * n);
  }
  const gain = new Float32Array(gw * gh);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    let m = 0, a = 0;
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const c = Math.min(gh - 1, Math.max(0, y + v)) * gw + ((x + u + gw) % gw); m = Math.max(m, cell[c]); a += mean[c] / 9; }
    gain[y * gw + x] = Math.max(1e-4, headroom ? Math.min(m, a * headroom) : m);
  }
  const base = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) {
    const fy = Math.min(gh - 1, Math.max(0, (y + 0.5) / n - 0.5)), y0 = Math.floor(fy), ty = fy - y0, y1 = Math.min(gh - 1, y0 + 1);
    for (let x = 0; x < w; x++) {
      const fx = (x + 0.5) / n - 0.5, xf = Math.floor(fx), tx = fx - xf, x0 = (xf + gw) % gw, x1 = (xf + 1) % gw;
      const g = (gain[y0 * gw + x0] * (1 - tx) + gain[y0 * gw + x1] * tx) * (1 - ty) + (gain[y1 * gw + x0] * (1 - tx) + gain[y1 * gw + x1] * tx) * ty;
      const i = (y * w + x) * 3;
      for (let k = 0; k < 3; k++) base[i + k] = Math.round(255 * toSrgb(data[i + k] / g));
    }
  }
  return { base, gain, gw, gh };
}

/** Keeps 7 bits of mantissa: invisible in a light source, and zstd halves the file. */
function coarse(v) { if (v <= 0) return 0; const s = 2 ** (Math.floor(Math.log2(v)) - 7); return Math.round(v / s) * s; }

/** Writes the three files of an environment. `light` and `background` are equirect float pictures, top row first. */
export async function writeEnvironment(id, { light, background, info, credits, key, headroom, rdo = 1 }) {
  const paths = { light: `skies/${id}/light.ktx2`, background: `skies/${id}/background.ktx2`, gain: `skies/${id}/gain.ktx2` };
  const rgba = new Float32Array(light.w * light.h * 4).fill(1);
  const lf = flipRows(light.data, light.w, light.h, 3);
  for (let i = 0; i < light.w * light.h; i++) for (let k = 0; k < 3; k++) rgba[i * 4 + k] = coarse(lf[i * 3 + k]);
  const { base, gain, gw, gh } = splitGain(flipRows(background.data, background.w, background.h, 3), background.w, background.h, headroom);
  const bytes = await encodeHalf(rgba, light.w, light.h, join(OUT, paths.light))
    + await encodeHalfRed(gain, gw, gh, join(OUT, paths.gain))
    + await encodeBasis([{ data: base, width: background.w, height: background.h }], { channels: 3, srgb: true, rdo, smooth: [30, 24], quality: 2, out: join(OUT, paths.background) });
  const entry = { ...paths, ...info, bytes };
  writeState('skies', id, key, { entries: [[id, entry]], files: Object.values(paths), credits });
  return entry;
}

async function buildSky(id, slug, key) {
  const look = LOOK[id];
  const [facts, files] = await Promise.all([api('info', slug), api('files', slug)]);
  const img = readHdr(await download(files.hdri['4k'].hdr, `skies/${slug}_4k.hdr`));
  const { data, w, h } = img;
  if (look.wb) for (let i = 0; i < data.length; i++) data[i] *= look.wb[i % 3];

  // The sun: everything brighter than the sky around it, inside the glare cone, becomes the directional light.
  const found = findSun(img);
  const visible = found.contrast > 40 || !!look.sun?.ratio;
  const GLARE = 5;
  let sun = null;
  let ringColor;
  if (visible) {
    ringColor = ring(img, found.dir, GLARE, GLARE + 2);
    sun = { dir: found.dir, e: [0, 0, 0] };
  }
  const painted = Float32Array.from(data);
  if (sun) {
    const cos = Math.cos(GLARE / DEG);
    const limit = lum(...ringColor) * 1.6;
    forCone(sun.dir, GLARE, w, h, (i, d, y) => {
      if (d[0] * sun.dir[0] + d[1] * sun.dir[1] + d[2] * sun.dir[2] < cos) return;
      const l = lum(data[i], data[i + 1], data[i + 2]);
      if (l <= limit) return;
      // Soft limit: keeps the cloud structure, removes the energy.
      const target = limit * (1 + 0.15 * Math.log2(Math.min(64, l / limit)));
      const a = rowSolidAngle(y, w, h);
      for (let k = 0; k < 3; k++) { const v = Math.min(data[i + k], ringColor[k] * (target / lum(...ringColor))); if (y < h / 2) sun.e[k] += (data[i + k] - v) * a; painted[i + k] = v; }
    });
  }

  // Haze hides the mirrored seam of the photographs, the lower half becomes a hazy plain (background) or lit ground (lighting copy).
  const haze = look.haze ?? 2.5;
  const hz = hazeRing({ data: painted, w, h }, haze, sun?.dir);
  const horizon = [0, 0, 0];
  for (let i = 0; i < hz.length; i++) horizon[i % 3] += hz[i] / w;
  const skyE = irradiance(shrink(painted, w, h, 16), w / 16, h / 16, [0, 1, 0]);
  if (look.milk) {
    const [strength, height, level = 1.75] = look.milk, up = skyE.map((v) => v / Math.PI), grey = lum(...up);
    // Aerosol scatters white light: brighter than the mean sky, with a trace of its blue. The side of the sun is brighter.
    const milk = (d) => { const c = sun ? Math.max(0, d[0] * sun.dir[0] + d[1] * sun.dir[1] + d[2] * sun.dir[2]) : 0, g = level * (1 + 0.7 * c ** 3); return up.map((v, k) => (v * 0.35 + grey * [0.63, 0.65, 0.69][k]) * g); };
    const rows = Math.ceil(((height * 5) / 180) * h);
    for (let x = 0; x < w; x++) { const m = milk(direction(x, Math.floor(h / 2) - 1, w, h)); for (let k = 0; k < 3; k++) hz[x * 3 + k] += (m[k] - hz[x * 3 + k]) * strength; }
    for (let y = Math.floor(h / 2) - rows; y < h / 2; y++) {
      const t = strength * Math.exp(-((0.5 - (y + 0.5) / h) * 180) / height) * smooth(0, rows * 0.4, y - (Math.floor(h / 2) - rows));
      for (let x = 0; x < w; x++) { const m = milk(direction(x, y, w, h)), i = (y * w + x) * 3; for (let k = 0; k < 3; k++) for (const p of [data, painted]) if (p[i + k] < m[k] * 6) p[i + k] += (m[k] - p[i + k]) * t; }
    }
    for (let k = 0; k < 3; k++) { horizon[k] = 0; for (let x = 0; x < w; x++) horizon[k] += hz[x * 3 + k] / w; }
  }
  if (sun) {
    const color = look.kind === 'night' ? MOONLIGHT : sunlight(Math.asin(sun.dir[1]) * DEG);
    const e = (look.sun?.ratio ? lum(...skyE) * look.sun.ratio : lum(...sun.e) * (look.sun?.boost ?? 1)) / lum(...color);
    sun.e = color.map((c) => c * e);
  }
  const groundE = skyE.map((e, k) => e + (sun ? sun.e[k] * Math.max(0, sun.dir[1]) : 0));
  const ground = (look.ground ?? SOIL).map((a, k) => (a * groundE[k]) / Math.PI);
  const cosSun = Math.cos(3 / DEG), cosClear = Math.cos(9 / DEG);
  for (let y = Math.floor((0.5 - haze / 180) * h); y < h; y++) {
    const el = (0.5 - (y + 0.5) / h) * 180;
    const fog = el > 0 ? 1 - smooth(haze * 0.12, haze, el) : 1;
    const toGround = smooth(0, -7, el), toPlain = smooth(0, -40, el);
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      let f = fog;
      if (sun && el > 0) { const d = direction(x, y, w, h); f *= 1 - smooth(cosClear, cosSun, d[0] * sun.dir[0] + d[1] * sun.dir[1] + d[2] * sun.dir[2]); }
      for (let k = 0; k < 3; k++) {
        const c = hz[x * 3 + k];
        data[i + k] = el > 0 ? data[i + k] + (c - data[i + k]) * f : c + (horizon[k] * 0.55 - c) * toPlain;
        painted[i + k] = el > 0 ? painted[i + k] + (c - painted[i + k]) * f : c + (ground[k] - c) * toGround;
      }
    }
  }

  // Calibration: incident meter reading, half pointing up and half tilted towards the light.
  const light = { w: LIGHT_W, h: LIGHT_W / 2, data: shrink(painted, w, h, w / LIGHT_W) };
  const flat = sun ? Math.hypot(sun.dir[0], sun.dir[2]) : 1;
  const tilt = sun ? [(sun.dir[0] / flat) * Math.SQRT1_2, Math.SQRT1_2, (sun.dir[2] / flat) * Math.SQRT1_2] : [0, 1, 0];
  const reading = (n) => lum(...irradiance(light.data, light.w, light.h, n)) + (sun ? lum(...sun.e) * Math.max(0, n[0] * sun.dir[0] + n[1] * sun.dir[1] + n[2] * sun.dir[2]) : 0);
  const scale = Math.PI / (0.5 * reading([0, 1, 0]) + 0.5 * reading(tilt));
  for (let i = 0; i < light.data.length; i++) light.data[i] *= scale;
  const back = Math.min(SUN_CLAMP, look.kind === 'night' ? 24 : SUN_CLAMP);
  for (let i = 0; i < data.length; i += 3) {
    const m = Math.max(data[i], data[i + 1], data[i + 2]) * scale, f = m > back ? (scale * back) / m : scale;
    data[i] *= f; data[i + 1] *= f; data[i + 2] *= f;
  }
  let sunInfo = null;
  if (sun) {
    const e = sun.e.map((v) => v * scale), top = Math.max(...e);
    if (top > 0.02) sunInfo = { dir: sun.dir.map(round), color: e.map((v) => round(v / top)), intensity: round(top) };
  }
  const info = {
    kind: look.kind, sun: sunInfo, sh: projectSH(light.data, light.w, light.h).map((c) => c.map(round)), horizon: horizon.map((v) => round(v * scale)),
    exposure: round(2 ** look.ev), lux: look.lux, tags: facts.categories.filter((t) => t !== 'pure skies' && t !== 'outdoor'),
  };
  return writeEnvironment(id, { light, background: img, info, credits: [credit(slug, facts)], key, headroom: look.stars ? 14 : undefined });
}

/** Scales an environment without sun to a white card of radiance 1, clamps lamps to something PMREM can filter, and writes it. */
async function writeRoom(id, img, lightW, look, { credits, tags, key }) {
  const small = { w: lightW, h: lightW / 2, data: shrink(img.data, img.w, img.h, img.w / lightW) };
  const e = [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]].map((n) => lum(...irradiance(small.data, small.w, small.h, n)));
  const scale = Math.PI / (0.5 * e[0] + 0.125 * (e[1] + e[2] + e[3] + e[4]));
  // The picture is clamped much lower than the light: dark walls next to a lamp need the 8 bits for themselves.
  for (const [p, top] of [[img, look.top ?? 10], [small, 40]]) for (let i = 0; i < p.data.length; i += 3) {
    const m = Math.max(p.data[i], p.data[i + 1], p.data[i + 2]) * scale, f = m > top ? (scale * top) / m : scale;
    p.data[i] *= f; p.data[i + 1] *= f; p.data[i + 2] *= f;
  }
  const horizon = [0, 0, 0];
  for (let y = Math.floor(small.h * 0.45), n = small.h * 0.1 * small.w; y < small.h * 0.55; y++) for (let x = 0; x < small.w; x++) for (let k = 0; k < 3; k++) horizon[k] += small.data[(y * small.w + x) * 3 + k] / n;
  const info = { kind: 'indoor', sun: null, sh: projectSH(small.data, small.w, small.h).map((c) => c.map(round)), horizon: horizon.map(round), exposure: round(2 ** look.ev), lux: look.lux, tags };
  return writeEnvironment(id, { light: small, background: img, info, credits, key, rdo: 2 });
}

async function buildRoom(id, slug, key) {
  const look = ROOM_LOOK[id];
  const [facts, files] = await Promise.all([api('info', slug), api('files', slug)]);
  const img = readHdr(await download(files.hdri['2k'].hdr, `skies/${slug}_2k.hdr`));
  if (look.saturation) for (let i = 0; i < img.data.length; i += 3) {
    const l = lum(img.data[i], img.data[i + 1], img.data[i + 2]);
    for (let k = 0; k < 3; k++) img.data[i + k] = (l + (img.data[i + k] - l) * look.saturation) * look.tint[k];
  }
  return writeRoom(id, img, LIGHT_W, look, { credits: [credit(slug, facts)], tags: ['indoor', ...facts.categories.filter((t) => t !== 'indoor')], key });
}

export async function buildSkies(only, { force } = {}) {
  const jobs = [
    ...Object.entries(SKIES).map(([id, slug]) => ({ id, settings: [VERSION, slug, LOOK[id]], run: (key) => buildSky(id, slug, key) })),
    ...Object.entries(ROOMS).map(([id, slug]) => ({ id, settings: [VERSION, slug, ROOM_LOOK[id], 2], run: (key) => buildRoom(id, slug, key) })),
    { id: 'studio', settings: [VERSION, 'studio', 3], run: (key) => writeRoom('studio', renderStudio(2048, 1024), 1024, { ev: 0, lux: 1500, top: 2.5 }, { credits: [], tags: ['studio', 'garage'], key }) },
  ];
  for (const j of jobs) {
    if (only && !only.has(j.id)) continue;
    const key = hashOf(j.settings);
    if (!force && readState('skies', j.id, key)) continue;
    const t = Date.now();
    try {
      const e = await j.run(key);
      const el = e.sun ? `sun ${e.sun.intensity.toFixed(2)} at ${(Math.asin(e.sun.dir[1]) * DEG).toFixed(0)} deg [${e.sun.color.map((v) => v.toFixed(2))}]` : 'no sun';
      console.log(`${j.id}: ${(e.bytes / 1048576).toFixed(2)} MB, ${el}, horizon [${e.horizon.map((v) => v.toFixed(2))}], ${((Date.now() - t) / 1000).toFixed(0)} s`);
    } catch (err) { console.error(`${j.id}: ${err.stack}`); process.exitCode = 1; }
  }
}
