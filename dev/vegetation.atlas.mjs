// Cuts photographed leaves, twigs, blades and flowers out of CC0 Poly Haven plant textures and packs them into two sprite atlases:
//   node dev/vegetation.atlas.mjs   ->  src/world/vegetation/atlas/{leaf,ground}{,_n}.webp + sprites.ts + credits.json
//   node dev/vegetation.atlas.mjs credits   ->  only credits.json, in the format of the asset manifest
// Every sprite is turned upright: stem at the bottom, tip at the top. The twigs of all trees and the tufts of the grass are baked from
// these sprites at load time, so one small download covers every species.
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sharp = createRequire(root + '/')('sharp');
const cache = resolve(root, '.cache/vegetation-src');
const outDir = resolve(root, 'src/world/vegetation/atlas');
mkdirSync(cache, { recursive: true });
mkdirSync(outDir, { recursive: true });

// source: asset, [colour, alpha, normal] map names, resolution
const SRC = {
  fir: ['fir_tree_01', ['twig_diff', 'twig_alpha', 'twig_nor_gl'], '2k'],
  pine: ['pine_tree_01', ['twig_diff', 'twig_alpha', 'twig_nor_gl'], '2k'],
  jac: ['jacaranda_tree', ['leaves_diff', 'leaves_alpha', 'leaves_nor_gl'], '2k'],
  island: ['island_tree_01', ['leaves_diff', 'leaves_alpha', 'leaves_nor_gl'], '1k'],
  small: ['tree_small_02', ['leaves_diff', 'leaves_alpha', 'leaves_nor_gl'], '1k'],
  lucida: ['searsia_lucida', ['Diffuse', 'Alpha', 'nor_gl'], '1k'],
  burch: ['searsia_burchellii', ['Diffuse', 'Alpha', 'nor_gl'], '1k'],
  s1: ['shrub_01', ['Diffuse', 'Alpha', 'nor_gl'], '1k'],
  s2: ['shrub_02', ['Diffuse', 'Alpha', 'nor_gl'], '1k'],
  s3: ['shrub_03', ['Diffuse', 'Alpha', 'nor_gl'], '1k'],
  s4: ['shrub_04', ['Diffuse', 'Alpha', 'nor_gl'], '1k'],
  peri: ['periwinkle_plant', ['Diffuse', 'opacity', 'nor_gl'], '1k'],
  fern: ['fern_02', ['Diffuse', 'Alpha', 'nor_gl'], '2k'],
  g1: ['grass_medium_01', ['Diffuse', 'Alpha', 'nor_gl'], '2k'],
  g2: ['grass_medium_02', ['Diffuse', 'Alpha', 'nor_gl'], '2k'],
  berm: ['grass_bermuda_01', ['Diffuse', 'Alpha', 'nor_gl'], '2k'],
  dand: ['dandelion_01', ['Diffuse', 'Alpha', 'nor_gl'], '1k'],
  cel: ['celandine_01', ['Diffuse', 'Alpha', 'nor_gl'], '1k'],
  nettle: ['nettle_plant', ['Diffuse', 'Alpha', 'nor_gl'], '1k'],
  weed: ['weed_plant_02', ['Diffuse', 'Alpha', 'nor_gl'], '1k'],
  gaz: ['flower_gazania', ['Diffuse', 'Alpha', 'nor_gl'], '1k'],
  sorrel: ['shrub_sorrel_01', ['Diffuse', 'Alpha', 'nor_gl'], '1k'],
};

// id: [source, crop rect in 1k pixels, base, tip (1k pixels), length in atlas pixels, opening radius that removes smears next to the sprite,
// cut below this many pixels above the base]
const LEAF = {
  fir_a: ['fir', [313, 409, 347, 385], [496, 789], [512, 413], 520, 0],
  fir_b: ['fir', [668, 41, 292, 337], [829, 374], [850, 43], 420, 0],
  fir_c: ['fir', [650, 463, 330, 387], [811, 845], [830, 470], 460, 0],
  fir_d: ['fir', [194, 48, 245, 271], [314, 315], [296, 53], 330, 0],
  fir_e: ['fir', [505, 266, 141, 143], [557, 403], [580, 272], 190, 0],
  fir_f: ['fir', [552, 101, 51, 133], [576, 232], [578, 104], 220, 0],
  pine_a: ['pine', [36, 45, 189, 408], [139, 448], [140, 50], 520, 0],
  pine_b: ['pine', [667, 350, 292, 180], [685, 474], [944, 400], 360, 0],
  acacia_a: ['jac', [165, 23, 847, 460], [175, 232], [1005, 205], 760, 0],
  acacia_b: ['jac', [250, 604, 774, 415], [1015, 820], [256, 890], 700, 0],
  broad_a: ['island', [169, 22, 176, 379], [283, 397], [283, 24], 230, 2],
  broad_b: ['island', [17, 23, 131, 388], [99, 405], [91, 27], 230, 2],
  broad_c: ['island', [530, 51, 134, 319], [608, 365], [592, 53], 210, 2],
  broad_y: ['island', [222, 597, 141, 427], [323, 1019], [286, 600], 230, 2],
  ell_a: ['small', [716, 174, 132, 122], [722, 270], [846, 180], 150, 3],
  ell_b: ['small', [732, 498, 119, 73], [736, 552], [848, 512], 130, 3],
  ell_c: ['small', [727, 363, 145, 82], [732, 432], [858, 384], 150, 3],
  serrate_a: ['s1', [450, 0, 251, 410], [614, 406], [584, 19], 300, 2],
  serrate_b: ['s1', [207, 422, 276, 402], [374, 819], [342, 424], 290, 2],
  serrate_c: ['s1', [728, 407, 221, 379], [832, 782], [877, 408], 280, 2],
  serrate_d: ['s1', [762, 134, 141, 208], [843, 339], [810, 136], 190, 2],
  serrate_y: ['s1', [62, 82, 141, 207], [144, 285], [106, 85], 190, 2],
  serrate_z: ['s1', [19, 606, 236, 317], [158, 918], [139, 608], 260, 2],
  lance_a: ['s2', [533, 346, 102, 498], [587, 842], [581, 349], 340, 2],
  lance_b: ['s2', [853, 422, 111, 414], [960, 834], [854, 424], 300, 2],
  lance_c: ['s2', [730, 70, 69, 350], [797, 418], [784, 72], 260, 2],
  heart_a: ['s3', [32, 319, 286, 344], [197, 661], [171, 320], 260, 2],
  heart_b: ['s3', [325, 126, 197, 230], [435, 352], [390, 128], 210, 2],
  heart_c: ['s3', [489, 621, 278, 333], [637, 952], [602, 622], 260, 2],
  heart_y: ['s3', [55, 44, 215, 257], [170, 298], [144, 45], 210, 2],
  grey_a: ['s4', [242, 658, 93, 279], [307, 933], [291, 659], 220, 2],
  grey_b: ['s4', [385, 718, 105, 229], [464, 942], [429, 720], 200, 2],
  grey_c: ['s4', [135, 105, 94, 222], [141, 323], [221, 107], 200, 2],
  pale_a: ['lucida', [33, 213, 142, 184], [170, 390], [40, 219], 180, 3],
  pale_b: ['lucida', [186, 239, 144, 165], [325, 400], [189, 243], 180, 3],
  gloss_a: ['peri', [326, 819, 298, 173], [330, 986], [618, 824], 280, 2],
  gloss_b: ['peri', [212, 122, 165, 82], [216, 157], [373, 178], 170, 2],
  gloss_c: ['peri', [564, 676, 198, 100], [568, 736], [758, 696], 190, 2],
  bare_a: ['burch', [22, 387, 236, 617], [28, 390], [215, 1000], 620, 0],
  bare_b: ['burch', [284, 503, 194, 506], [290, 1006], [325, 505], 520, 0],
  bare_c: ['burch', [489, 679, 105, 328], [545, 1005], [552, 680], 340, 0],
  bloom: ['peri', [296, 252, 242, 247], [416, 498], [416, 252], 160, 2],
};
const GROUND = {
  blade_a: ['g2', [33, 17, 144, 970], [44, 984], [150, 40], 680, 0],
  blade_b: ['g2', [880, 24, 123, 999], [976, 1018], [925, 40], 700, 0],
  blade_c: ['g2', [153, 169, 153, 654], [163, 822], [250, 185], 520, 0],
  blade_d: ['g2', [687, 176, 161, 738], [704, 909], [740, 185], 600, 0],
  blade_e: ['g2', [370, 238, 47, 505], [379, 738], [400, 240], 420, 0],
  dry_a: ['g2', [461, 58, 166, 722], [480, 776], [620, 61], 520, 0],
  dry_b: ['g2', [815, 268, 55, 366], [827, 630], [862, 270], 300, 0],
  dry_c: ['g2', [565, 459, 82, 364], [622, 820], [570, 462], 300, 0],
  clump_a: ['g1', [207, 760, 290, 158], [352, 912], [352, 762], 300, 0, 46],
  clump_b: ['g1', [601, 776, 200, 109], [700, 880], [700, 778], 210, 0, 28],
  clump_c: ['g1', [590, 883, 218, 141], [690, 1020], [690, 885], 270, 0, 20],
  clump_d: ['g1', [33, 892, 173, 132], [110, 1020], [110, 894], 250, 0, 50],
  clump_e: ['g1', [255, 911, 254, 113], [385, 1020], [385, 913], 220, 0, 38],
  seed_a: ['g1', [847, 24, 61, 146], [873, 168], [880, 26], 280, 0],
  seed_b: ['g1', [959, 232, 60, 230], [966, 478], [985, 234], 420, 0],
  seed_c: ['g1', [532, 317, 57, 134], [588, 452], [545, 320], 260, 0],
  tuft_a: ['berm', [552, 370, 181, 189], [670, 556], [640, 372], 340, 0],
  tuft_b: ['berm', [287, 415, 183, 136], [380, 548], [370, 417], 250, 0],
  tuft_c: ['berm', [53, 430, 137, 124], [112, 551], [112, 432], 230, 0],
  tuft_d: ['berm', [715, 682, 170, 332], [800, 1012], [770, 684], 480, 0],
  tuft_e: ['berm', [434, 702, 195, 312], [536, 1012], [527, 704], 440, 0],
  tuft_f: ['berm', [797, 330, 161, 231], [910, 559], [915, 332], 320, 0],
  tuft_y: ['berm', [46, 164, 270, 131], [165, 293], [160, 166], 190, 0],
  dandelion: ['dand', [835, 20, 175, 225], [922, 244], [922, 22], 170, 1],
  dandelion_b: ['dand', [602, 30, 199, 226], [700, 254], [700, 32], 170, 1],
  dleaf_a: ['dand', [24, 227, 149, 723], [140, 948], [95, 230], 420, 2],
  dleaf_b: ['dand', [512, 683, 473, 184], [520, 780], [980, 810], 380, 2],
  celandine: ['cel', [291, 759, 126, 133], [354, 890], [354, 760], 110, 1],
  nettle_a: ['nettle', [380, 640, 220, 329], [505, 960], [488, 642], 300, 1],
  nettle_b: ['nettle', [20, 575, 185, 163], [204, 655], [24, 660], 170, 1],
  dock_a: ['weed', [273, 313, 385, 157], [655, 392], [276, 395], 420, 6],
  dock_b: ['weed', [768, 165, 242, 380], [890, 545], [905, 168], 380, 6],
  dock_y: ['weed', [11, 13, 246, 579], [112, 20], [135, 588], 420, 2],
  daisy: ['gaz', [22, 677, 327, 324], [186, 1000], [186, 678], 220, 2],
  clover_a: ['sorrel', [465, 20, 417, 379], [668, 396], [668, 22], 170, 3],
  clover_b: ['sorrel', [19, 438, 417, 378], [220, 814], [220, 440], 170, 3],
  fern_a: ['fern', [321, 25, 145, 757], [440, 780], [378, 27], 760, 0],
  fern_b: ['fern', [91, 114, 150, 857], [171, 968], [187, 117], 780, 0],
};

const UA = { 'user-agent': 'airmode-assets' };
async function fetchSource([asset, maps, res]) {
  const list = resolve(cache, asset + '.json');
  if (!existsSync(list)) writeFileSync(list, Buffer.from(await (await fetch(`https://api.polyhaven.com/files/${asset}`, { headers: UA })).arrayBuffer()));
  const j = JSON.parse(readFileSync(list, 'utf8'));
  return Promise.all(maps.map(async (m) => {
    const e = j[m][res].png ?? j[m][res].jpg;
    const f = resolve(cache, `${asset}__${m}_${res}.${e.url.split('.').pop()}`);
    if (!existsSync(f)) writeFileSync(f, Buffer.from(await (await fetch(e.url, { headers: UA })).arrayBuffer()));
    return f;
  }));
}
const raw = async (f, grey) => {
  let s = sharp(f).removeAlpha();
  s = grey ? s.greyscale().toColourspace('b-w') : s.toColourspace('srgb');
  const { data, info } = await s.raw({ depth: 'uchar' }).toBuffer({ resolveWithObject: true });
  return { d: data, w: info.width, h: info.height, n: info.channels };
};

function erode(M, w, h, r) {
  const t = new Uint8Array(w * h), o = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let k = 1; for (let d = -r; d <= r && k; d++) { const X = x + d; if (X < 0 || X >= w || !M[y * w + X]) k = 0; } t[y * w + x] = k; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let k = 1; for (let d = -r; d <= r && k; d++) { const Y = y + d; if (Y < 0 || Y >= h || !t[Y * w + x]) k = 0; } o[y * w + x] = k; }
  return o;
}
const dilate = (M, w, h, r) => {
  const o = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (M[y * w + x]) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h) o[Y * w + X] = 1; }
  return o;
};
/** Keeps the largest connected piece, plus the others above 4 % of its size when `loose` (fern leaflets, needles). */
function mainPiece(M, w, h, loose) {
  const L = new Int32Array(w * h); const size = [0]; const st = [];
  for (let i = 0; i < w * h; i++) {
    if (!M[i] || L[i]) continue;
    const id = size.length; let a = 0; L[i] = id; st.push(i);
    while (st.length) { const p = st.pop(); a++; const x = p % w, y = (p / w) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = Y * w + X; if (M[q] && !L[q]) { L[q] = id; st.push(q); } } }
    size.push(a);
  }
  const big = Math.max(...size);
  return L.map((v) => (v && (size[v] === big || (loose && size[v] > big * 0.04)) ? 1 : 0));
}

async function cut(id, [src, rect, base, tip, len, open, trim = -1e9], maps) {
  const { c, a, n } = maps[src];
  const s = c.w / 1024;
  const [rx, ry, rw, rh] = rect.map((v) => Math.round(v * s));
  let M = new Uint8Array(rw * rh);
  for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) M[y * rw + x] = a.d[((y + ry) * a.w + x + rx) * a.n] > 90 ? 1 : 0;
  if (open) { const r = Math.round(open * s); const e = mainPiece(erode(M, rw, rh, r), rw, rh, false); const g = dilate(e, rw, rh, r + 2); M = M.map((v, i) => v && g[i]); }
  M = dilate(mainPiece(M, rw, rh, src === 'fern' || id.startsWith('seed')), rw, rh, 1);
  // sprite frame: +v from base to tip
  const dx = (tip[0] - base[0]) * s, dy = (tip[1] - base[1]) * s, L = Math.hypot(dx, dy), k = len / L;
  const vx = dx / L, vy = dy / L, ux = -vy, uy = vx; // image y points down: u = right hand side when v is up
  let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
  for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) if (M[y * rw + x]) { const px = x + rx - base[0] * s, py = y + ry - base[1] * s; const u = (px * ux + py * uy) * k, v = (px * vx + py * vy) * k; if (v < trim) continue; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  u0 = Math.floor(u0) - 1; v0 = Math.floor(v0) - 1; const w = Math.ceil(u1) + 2 - u0, h = Math.ceil(v1) + 2 - v0;
  const rgba = new Float32Array(w * h * 4), nor = new Float32Array(w * h * 3);
  const SS = Math.max(2, Math.ceil(1 / k));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let R = 0, G = 0, B = 0, A = 0, nx = 0, ny = 0, nz = 0;
    for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) {
      const u = (u0 + x + (i + 0.5) / SS) / k, v = (v0 + (h - 1 - y) + (j + 0.5) / SS) / k;
      const X = base[0] * s + ux * u + vx * v - 0.5, Y = base[1] * s + uy * u + vy * v - 0.5;
      const xi = Math.floor(X), yi = Math.floor(Y), fx = X - xi, fy = Y - yi;
      for (let q = 0; q < 4; q++) {
        const qx = xi + (q & 1), qy = yi + (q >> 1), wq = (q & 1 ? fx : 1 - fx) * (q >> 1 ? fy : 1 - fy);
        const mx = qx - rx, my = qy - ry; if (mx < 0 || my < 0 || mx >= rw || my >= rh || !M[my * rw + mx]) continue;
        const al = (a.d[(qy * a.w + qx) * a.n] / 255) * wq; const p = (qy * c.w + qx) * c.n;
        A += al; R += (c.d[p] / 255) ** 2.2 * al; G += (c.d[p + 1] / 255) ** 2.2 * al; B += (c.d[p + 2] / 255) ** 2.2 * al;
        const o = (Math.floor(qy * n.h / c.h) * n.w + Math.floor(qx * n.w / c.w)) * n.n; const ax = n.d[o] / 127.5 - 1, ay = n.d[o + 1] / 127.5 - 1;
        // texture space normal (+y up) into the sprite frame
        nx += (ax * ux + ay * -uy) * al; ny += (ax * vx + ay * -vy) * al; nz += (n.d[o + 2] / 127.5 - 1) * al;
      }
    }
    const p = y * w + x; const inv = A > 0 ? 1 / A : 0;
    rgba[p * 4] = (R * inv) ** (1 / 2.2); rgba[p * 4 + 1] = (G * inv) ** (1 / 2.2); rgba[p * 4 + 2] = (B * inv) ** (1 / 2.2); rgba[p * 4 + 3] = A / (SS * SS);
    const nl = Math.hypot(nx, ny, nz) || 1; nor[p * 3] = nx / nl; nor[p * 3 + 1] = ny / nl; nor[p * 3 + 2] = A > 0 ? nz / nl : 1;
  }
  return { id, w, h, ox: -u0, oy: trim > 0 ? 0 : -v0, len, rgba, nor };
}

/** Shelf packing, tallest first. */
function pack(list, W) {
  const pad = 6; let x = pad, y = pad, row = 0;
  for (const s of [...list].sort((p, q) => q.h - p.h)) { if (x + s.w + pad > W) { x = pad; y += row + pad; row = 0; } s.x = x; s.y = y; x += s.w + pad; row = Math.max(row, s.h); }
  return y + row + pad;
}

async function atlas(name, spec, W, H) {
  const maps = {};
  for (const src of new Set(Object.values(spec).map((s) => s[0]))) { const [c, a, n] = await fetchSource(SRC[src]); maps[src] = { c: await raw(c), a: await raw(a, true), n: await raw(n) }; }
  const list = [];
  for (const [id, s] of Object.entries(spec)) list.push(await cut(id, s, maps));
  const used = pack(list, W);
  console.log(name, `${list.length} sprites, ${used} of ${H} rows used`);
  if (used > H) throw new Error('atlas too small');
  const col = Buffer.alloc(W * H * 3), alp = Buffer.alloc(W * H), nrm = Buffer.alloc(W * H * 3, 128), set = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) nrm[i * 3 + 2] = 255;
  for (const s of list) for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    const p = y * s.w + x, q = (s.y + y) * W + s.x + x; if (s.rgba[p * 4 + 3] <= 0.02) continue;
    set[q] = 1; alp[q] = Math.min(255, Math.round(s.rgba[p * 4 + 3] * 255));
    for (let c = 0; c < 3; c++) { col[q * 3 + c] = Math.round(s.rgba[p * 4 + c] * 255); nrm[q * 3 + c] = Math.round((s.nor[p * 3 + c] * 0.5 + 0.5) * 255); }
  }
  // grow the colours into the transparent border so that filtering never picks up a halo
  let front = set;
  for (let it = 0; it < 24; it++) {
    const next = front.slice();
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const p = y * W + x; if (front[p]) continue;
      let r = 0, g = 0, b = 0, k = 0;
      for (const q of [p - 1, p + 1, p - W, p + W]) if (front[q]) { r += col[q * 3]; g += col[q * 3 + 1]; b += col[q * 3 + 2]; k++; }
      if (k) { col[p * 3] = r / k; col[p * 3 + 1] = g / k; col[p * 3 + 2] = b / k; next[p] = 1; }
    }
    front = next;
  }
  const rgba = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) { rgba[i * 4] = front[i] ? col[i * 3] : 60; rgba[i * 4 + 1] = front[i] ? col[i * 3 + 1] : 70; rgba[i * 4 + 2] = front[i] ? col[i * 3 + 2] : 40; rgba[i * 4 + 3] = alp[i]; }
  await sharp(rgba, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 88, alphaQuality: 90, effort: 6, exact: true }).toFile(resolve(outDir, `${name}.webp`));
  await sharp(nrm, { raw: { width: W, height: H, channels: 3 } }).resize(W / 2, H / 2).webp({ quality: 82, effort: 6 }).toFile(resolve(outDir, `${name}_n.webp`));
  return Object.fromEntries(list.map((s) => [s.id, [s.x, s.y, s.w, s.h, s.ox, s.oy, s.len]]));
}

// Who made the plants, for the credits of the game
{
  const ids = [...new Set([...Object.values(SRC).map(([asset]) => asset), 'palm_tree_bark'])], list = [];
  for (const id of ids) {
    const info = await (await fetch(`https://api.polyhaven.com/info/${id}`, { headers: UA })).json();
    list.push({ asset: info.name, author: Object.keys(info.authors ?? {}).join(', ') || 'Poly Haven', source: `https://polyhaven.com/a/${id}`, license: 'CC0-1.0' });
  }
  list.sort((a, b) => a.asset.localeCompare(b.asset));
  writeFileSync(resolve(outDir, 'credits.json'), `[\n${list.map((c) => `  ${JSON.stringify(c)}`).join(',\n')}\n]\n`);
  if (process.argv[2] === 'credits') process.exit();
}

// Palm bark is the only bark that is not in the shared catalogue.
{
  const [c, n] = await fetchSource(['palm_tree_bark', ['Diffuse', 'nor_gl'], '1k']);
  await sharp(c).removeAlpha().resize(512, 512).webp({ quality: 84, effort: 6 }).toFile(resolve(outDir, 'palm_bark.webp'));
  await sharp(n).removeAlpha().resize(512, 512).webp({ quality: 84, effort: 6 }).toFile(resolve(outDir, 'palm_bark_n.webp'));
}

const leaf = await atlas('leaf', LEAF, 2048, 2048);
const ground = await atlas('ground', GROUND, 2048, 2048);
const row = ([k, v]) => `  ${k}: [${v.join(', ')}],`;
writeFileSync(resolve(outDir, 'sprites.ts'), `// Generated by dev/vegetation.atlas.mjs. Pixels in a 2048 atlas: x, y (from the top), w, h, stem x, stem y (from the bottom left of the sprite), stem to tip length.
export type Sprite = readonly [x: number, y: number, w: number, h: number, ox: number, oy: number, len: number];
export const ATLAS_SIZE = 2048;
export const LEAF_SPRITES = {
${Object.entries(leaf).map(row).join('\n')}
} as const satisfies Record<string, Sprite>;
export const GROUND_SPRITES = {
${Object.entries(ground).map(row).join('\n')}
} as const satisfies Record<string, Sprite>;
export type LeafSprite = keyof typeof LEAF_SPRITES;
export type GroundSprite = keyof typeof GROUND_SPRITES;
`);
