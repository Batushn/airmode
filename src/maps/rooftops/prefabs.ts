// Pieces only this city has: lines of light on the towers, the glazed bridge between them, screens, neon blades, gates made from billboard frames,
// frames of light on brackets, the pool terrace and traffic that keeps moving.
import type { Matrix4 } from 'three';
import type { PrefabParams } from '../../core/types';
import { registerPrefabs } from '../../world/prefabs/registry';
import { poster } from '../../world/prefabs/urban/lib/art';
import type { AtlasDraw } from '../../world/prefabs/urban/lib/atlas';
import { type Build, flag, num, type P3, pick, str, type Surf, xform } from '../../world/prefabs/urban/lib/build';
import { def, pBool, pColor, pNum, pSeed, pSel } from '../../world/prefabs/urban/lib/def';
import { railing } from '../../world/prefabs/urban/lib/facade';
import { Windows } from '../../world/prefabs/urban/lib/glass';

const CYAN = '#35e0ff', PINK = '#ff2d8a';
const light = (b: Build, color: string, k = 9): Surf => b.pal('#ffffff', 0.4, 0, { color, k });
const steel = (b: Build): Surf => b.pal('#4a5054', 0.5, 0.7);
const dark = (b: Build): Surf => b.pal('#22272b', 0.5, 0.5);

/** Bars along the outline of a rectangle in the XZ plane. */
function outline(b: Build, s: Surf, w: number, d: number, y: number, t: number, h: number, c?: 'metal'): void {
  for (const z of [-1, 1]) b.box(s, [w + t, h, t], [0, y, (z * d) / 2], c ? { c } : {});
  for (const x of [-1, 1]) b.box(s, [t, h, d - t], [(x * w) / 2, y, 0], c ? { c } : {});
}

/** Line of light around a roof edge, with lines down the corners of the walls below it; with a height a lantern of steel stands on it that a drone fits through. */
function crown(b: Build, p: PrefabParams): void {
  const w = num(p, 'width', 27), d = num(p, 'depth', 27), h = num(p, 'height', 0), drop = num(p, 'drop', 0), L = light(b, str(p, 'color', CYAN), num(p, 'power', 9));
  outline(b, L, w + 0.25, d + 0.25, 0, 0.14, 0.34);
  if (drop > 0) for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(L, [0.26, drop, 0.26], [x * (w / 2 + 0.1), -drop / 2, z * (d / 2 + 0.1)], { skip: 'yY' });
  if (h < 1) return;
  const S = b.pal('#6d767c', 0.4, 0.8), t = 0.42, rings = Math.max(1, Math.round(h / 5));
  for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) if ((x || z) && !(x && !z && w < 12)) {
    b.box(S, [t, h, t], [(x * w) / 2, h / 2, (z * d) / 2], { bevel: 0.03, c: 'metal' });
    if (x && z) for (const [ox, oz] of [[x, 0], [0, z]] as const) b.box(L, [ox ? 0.06 : 0.22, h, oz ? 0.06 : 0.22], [(x * w) / 2 + ox * (t / 2 + 0.03), h / 2, (z * d) / 2 + oz * (t / 2 + 0.03)]);
  }
  for (let i = 1; i <= rings; i++) { const y = (h * i) / rings; outline(b, S, w, d, y, 0.5, 0.5, 'metal'); outline(b, L, w + 0.52, d + 0.52, y, 0.08, 0.26); outline(b, L, w - 0.52, d - 0.52, y, 0.08, 0.2); }
  b.cyl(S, [0.5, 0.08], h * 0.9, [0, h * 1.35, 0], { seg: 10, c: 'metal' }); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) b.tube(S, [[(x * w) / 2, h, (z * d) / 2], [0, h * 1.12, 0]], 0.14, { seg: 6, c: 'metal' });
  for (const y of [1.25, 1.52, 1.795]) b.sphere(light(b, '#ff2418', 9), 0.3, [0, h * y, 0], { seg: 8 });
  b.light({ type: 'point', pos: [0, h * 0.5, 0], color: str(p, 'color', CYAN), intensity: 4, range: 30, bake: true, realtime: true });
  b.opening([w / 4, (h / rings) * (rings - 0.5), d / 2], [w / 2 - 1, h / rings - 0.8]);
}

/** Glazed bridge of two storeys along X, walls at its ends. */
function skybridge(b: Build, p: PrefabParams): void {
  const L = num(p, 'length', 23), W = num(p, 'width', 6), fh = 3.9, n = num(p, 'floors', 2), H = n * fh, S = b.pal('#7b858b', 0.35, 0.8), slab = b.pal('#2f363b', 0.5, 0.5), C = light(b, str(p, 'color', CYAN), 9), m = Math.round(L / 3.2), bay = L / m, win = new Windows(b);
  b.box(slab, [L, 0.5, W], [0, -0.25, 0]); b.box(slab, [L, 0.5, W + 0.1], [0, H + 0.25, 0]);
  for (const side of [0, 180]) b.at([0, 0, 0], () => {
    for (let f = 0; f < n; f++) {
      for (let i = 0; i < m; i++) win.add(bay, fh - 0.5, [-L / 2 + (i + 0.5) * bay, f * fh + fh / 2, W / 2 - 0.06], 0, { panes: [2, 1], frame: '#7b858b', kind: 'office', lit: true, f0: 0.12, seed: 0.35 + 0.1 * f, room: { size: [bay * 2, 3.5, W], at: [bay, 1.75] }, wobble: 0.2 });
      b.box(S, [L, 0.5, 0.16], [0, (f + 1) * fh - (f === n - 1 ? 0.1 : 0), W / 2], { skip: 'z' });
    }
    // One truss over both storeys carries it
    for (let i = 0; i < m; i++) { const x = -L / 2 + i * bay, up = i < m / 2; b.tube(S, [[x, up ? H : 0, W / 2 + 0.12], [x + bay, up ? 0 : H, W / 2 + 0.12]], 0.11, { seg: 6 }); }
    for (let i = 0; i <= m; i++) b.box(S, [0.18, H, 0.18], [-L / 2 + i * bay, H / 2, W / 2 + 0.08], { skip: 'yYz' });
    b.box(C, [L, 0.12, 0.08], [0, -0.42, W / 2 + 0.03]); b.box(C, [L, 0.12, 0.08], [0, H + 0.42, W / 2 + 0.08]);
  }, [0, side, 0]);
  win.flush();
  for (let i = 0; i < 4; i++) b.box(light(b, '#ffe2b8', 7), [2.2, 0.03, 0.14], [-L / 2 + ((i + 0.5) * L) / 4, -0.52, 0]);
  railing(b, S, [[-L / 2, H + 0.5, W / 2 - 0.1], [L / 2, H + 0.5, W / 2 - 0.1]], 1.0, { style: 'rails', collide: false }); railing(b, S, [[-L / 2, H + 0.5, -W / 2 + 0.1], [L / 2, H + 0.5, -W / 2 + 0.1]], 1.0, { style: 'rails', collide: false });
  b.cbox('glass', [L, H + 1, W + 0.3], [0, H / 2, 0]);
  b.light({ type: 'point', pos: [0, -1.4, 0], color: '#ffe2b8', intensity: 2.2, range: 26, bake: true });
  b.opening([0, -9, 0], [L - 7, 9]); b.opening([0, H + 4, 0], [L - 7, 5]);
}

/** What the screens show: posters of the town with the pixels of an LED wall. */
const page = (k: number): AtlasDraw => (g, w, h) => {
  if (k === 10) {
    const q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, '#2a0838'); q.addColorStop(0.55, '#8c1450'); q.addColorStop(1, '#ff6a2a'); g.fillStyle = q; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,0.16)'; g.lineWidth = w * 0.02; for (let i = -6; i < 14; i++) { g.beginPath(); g.moveTo(i * w * 0.12, h); g.lineTo(i * w * 0.12 + h * 0.6, 0); g.stroke(); }
    g.fillStyle = '#ffffff'; let px = h * 0.42; const f = (s: number): string => `900 italic ${s}px "Arial Black", Arial, sans-serif`; g.font = f(px); while (g.measureText('AIRMODE').width > w * 0.84) { px *= 0.92; g.font = f(px); }
    g.fillText('AIRMODE', w / 2, h * 0.44); g.font = `700 ${px * 0.3}px Arial, sans-serif`; g.fillText('ROOFTOP GP  ·  LIVE TONIGHT', w / 2, h * 0.44 + px * 0.72, w * 0.84);
  } else poster(k)(g, w, h);
  g.fillStyle = 'rgba(0,0,0,0.2)'; for (let x = 0; x < w; x += 4) g.fillRect(x, 0, 1, h); for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1);
};
const HUE = ['#ffb46a', '#ff7a4a', '#5f9bff', '#ffdca8', '#c8ff9a', '#7dff9c', '#ffb078', '#ff5fd0', '#a8ffd8', '#ffc0b0', '#ff5a78'];
/** LED wall facing +Z, back at z = 0. `raise` puts it on legs, for roofs. */
function screen(b: Build, p: PrefabParams): void {
  const w = num(p, 'width', 12), h = num(p, 'height', 6), up = num(p, 'raise', 0), k = num(p, 'poster', 10), wide = w > h, sc = Math.min(110, 1000 / Math.max(w, h)), D = dark(b), S = steel(b);
  b.box(D, [w + 0.4, h + 0.4, 0.4], [0, up + h / 2, 0.2], { bevel: 0.03, c: 'metal' });
  b.plane(b.art(`rt-screen${k}${wide ? 'w' : 't'}${(w / h).toFixed(1)}`, w * sc, h * sc, page(k), 'glow'), w, h, [0, up + h / 2, 0.41]);
  if (up > 0) {
    const n = Math.max(2, Math.round(w / 3.2));
    for (let i = 0; i < n; i++) { const x = -w / 2 + 0.5 + (i * (w - 1)) / (n - 1); b.box(S, [0.18, up + h * 0.9, 0.18], [x, (up + h * 0.9) / 2, -0.1], { c: 'metal' }); b.tube(S, [[x, up + h * 0.72, -0.15], [x, 0.05, -2.6]], 0.06, { seg: 6, c: 'metal' }); b.box(S, [0.3, 0.1, 3], [x, 0.05, -1.3]); }
    b.box(S, [w, 0.1, 0.1], [0, up * 0.5, -0.1]); b.box(S, [w, 0.05, 0.7], [0, up - 0.25, 0.4], { c: 'metal' });
  } else for (const y of [0.15, 0.85]) b.box(S, [w + 1, 0.16, 0.12], [0, up + h * y, 0.04]);
  b.light({ type: 'point', pos: [0, up + h / 2, 3.2], color: HUE[k % HUE.length]!, intensity: 1.6 + w * h * 0.022, range: 12 + Math.max(w, h) * 1.1, bake: true, realtime: true });
}

/** Neon sign on edge that stands out from a wall at z = 0 towards +Z. */
function blade(b: Build, p: PrefabParams): void {
  const word = str(p, 'word', 'HOTEL'), c = str(p, 'color', PINK), n = word.length, cell = 1.55, h = n * cell + 1.1, w = 1.9, D = dark(b), S = steel(b);
  const draw: AtlasDraw = (g, W, H) => {
    g.fillStyle = '#0c0d12'; g.fillRect(0, 0, W, H); const u = W / 1.9;
    g.lineJoin = 'round'; g.shadowColor = c; g.shadowBlur = u * 0.2; g.strokeStyle = c; g.lineWidth = u * 0.05; g.strokeRect(u * 0.1, u * 0.1, W - u * 0.2, H - u * 0.2);
    g.font = `800 ${u * 1.35}px Arial, sans-serif`;
    for (let i = 0; i < n; i++) { const y = (0.58 + (i + 0.5) * cell) * u; g.shadowBlur = u * 0.3; g.lineWidth = u * 0.17; g.strokeStyle = c; g.strokeText(word[i]!, W / 2, y); g.shadowBlur = 0; g.lineWidth = u * 0.055; g.strokeStyle = '#ffffff'; g.strokeText(word[i]!, W / 2, y); }
  };
  b.box(D, [0.3, h, w], [0, h / 2, w / 2 + 0.5], { bevel: 0.03, c: 'metal' });
  for (const s of [-1, 1]) b.plane(b.art(`rt-blade-${word}-${c}`, w * 90, h * 90, draw, 'glow'), w - 0.06, h - 0.06, [s * 0.155, h / 2, w / 2 + 0.5], [0, s * 90, 0]);
  for (const y of [0.12, 0.5, 0.88]) b.box(S, [0.12, 0.12, 0.7], [0, h * y, 0.25]);
  b.light({ type: 'point', pos: [0, h / 2, w + 1.6], color: c, intensity: 2.4, range: 15, bake: true, realtime: true });
}

/** Steel frame of a billboard without the poster: a gate. The lamps are a line of light around the opening, the plate says which one it is. */
function openFrame(b: Build, p: PrefabParams): void {
  const w = num(p, 'width', 5), h = num(p, 'height', 3.2), up = num(p, 'raise', 3), c = str(p, 'color', PINK), k = num(p, 'number', 0), S = steel(b), L = light(b, c, 10), t = 0.32, x = w / 2 + t / 2;
  for (const s of [-1, 1]) {
    b.box(S, [t, up + h + t, t], [s * x, (up + h + t) / 2, 0], { bevel: 0.02, c: 'metal' }); b.box(S, [0.6, 0.12, 0.6], [s * x, 0.06, 0], { bevel: 0.02 });
    if (up > 1) for (const z of [-1, 1]) { b.tube(S, [[s * x, up * 0.86, 0], [s * x, 0.1, z * Math.min(1.9, 0.6 + up * 0.32)]], 0.055, { seg: 6, c: 'metal' }); b.box(S, [0.35, 0.08, 0.35], [s * x, 0.04, z * Math.min(1.9, 0.6 + up * 0.32)]); }
    for (const z of [-1, 1]) b.box(L, [0.1, h, 0.05], [s * (w / 2 + 0.1), up + h / 2, z * (t / 2 + 0.02)]);
  }
  b.box(S, [w, t, t], [0, up + h + t / 2, 0], { bevel: 0.02, c: 'metal' }); if (up > 0.2) b.box(S, [w, t, t], [0, up - t / 2, 0], { bevel: 0.02, c: 'metal' });
  for (const z of [-1, 1]) for (const y of [up + h + 0.1, ...(up > 0.2 ? [up - 0.1] : [])]) b.box(L, [w + 0.3, 0.1, 0.05], [0, y, z * (t / 2 + 0.02)]);
  if (up > 2.4) { b.tube(S, [[-x, 0.5, 0], [x, up - 0.6, 0]], 0.045, { seg: 6, c: 'metal' }); b.tube(S, [[x, 0.5, 0], [-x, up - 0.6, 0]], 0.045, { seg: 6, c: 'metal' }); }
  if (k > 0) {
    const plate: AtlasDraw = (g, W, H) => { g.fillStyle = '#0b0d10'; g.fillRect(0, 0, W, H); g.fillStyle = c; g.font = `900 ${H * 0.82}px "Arial Black", Arial, sans-serif`; g.fillText(String(k), W * 0.5, H * 0.54); for (const s of [0.13, 0.25, 0.75, 0.87]) { const q = W * s, r = H * 0.26; g.lineWidth = H * 0.12; g.strokeStyle = c; g.beginPath(); g.moveTo(q - r * 0.7, H * 0.5 + r * 0.6); g.lineTo(q, H * 0.5 - r * 0.6); g.lineTo(q + r * 0.7, H * 0.5 + r * 0.6); g.stroke(); } };
    b.box(dark(b), [3.1, 0.95, 0.16], [0, up + h + t + 0.52, 0], { bevel: 0.02, c: 'metal' }); b.plane(b.art(`rt-no${k}-${c}`, 300, 88, plate, 'glow'), 3, 0.88, [0, up + h + t + 0.52, 0.085]);
  }
  b.opening([0, up + h / 2, 0], [w, h]);
  b.light({ type: 'point', pos: [0, up + h / 2, 0.6], color: c, intensity: 1.5, range: 12, bake: true, realtime: true });
}

/** Frame of light held by two arms from a wall on the left, flown along -Z or, lying flat, downwards; or hung on two rods from above. The origin is the middle of the opening. */
function bracket(b: Build, p: PrefabParams): void {
  const w = num(p, 'width', 5), h = num(p, 'height', 5), arm = num(p, 'arm', 6), lie = flag(p, 'flat', false), hang = str(p, 'mount', 'left') === 'hang', c = str(p, 'color', PINK), S = steel(b), L = light(b, c, 10), t = 0.26;
  b.at([0, 0, 0], () => {
    for (const s of [-1, 1]) {
      b.box(S, [t, h + 2 * t, t], [s * (w / 2 + t / 2), 0, 0], { bevel: 0.02, c: 'metal' }); b.box(S, [w, t, t], [0, s * (h / 2 + t / 2), 0], { bevel: 0.02, c: 'metal' });
      for (const z of [-1, 1]) { b.box(L, [0.1, h, 0.05], [s * (w / 2 + 0.1), 0, z * (t / 2 + 0.02)]); b.box(L, [w + 0.3, 0.1, 0.05], [0, s * (h / 2 + 0.1), z * (t / 2 + 0.02)]); }
      if (!hang) { b.box(S, [arm - w / 2 - t, 0.2, 0.2], [-(arm + w / 2 + t) / 2, s * h * 0.36, 0], { c: 'metal' }); b.box(S, [0.12, 0.7, 0.7], [-arm + 0.06, s * h * 0.36, 0], { bevel: 0.02 }); }
      else b.tube(S, [[s * w * 0.4, h / 2 + t, 0], [s * w * 0.4, h / 2 + arm, 0]], 0.05, { seg: 6, c: 'metal' });
    }
  }, lie ? [-90, 0, 0] : undefined);
  if (lie) b.tube(S, [[-arm + 0.1, 3.2, 0], [-w / 2 - 0.2, 0.1, 0]], 0.05, { seg: 6, c: 'metal' });
  b.opening([0, 0, 0], [w, h], lie ? [-90, 0, 0] : [0, 0, 0]);
  b.light({ type: 'point', pos: [0, 0, 0.6], color: c, intensity: 1.6, range: 13, bake: true, realtime: true });
}

/** Terrace with a lit pool, sun beds, a bar and strings of bulbs. */
function pool(b: Build, p: PrefabParams): void {
  const W = num(p, 'width', 16), D = num(p, 'depth', 8), deck = b.tuv('wood_floor_deck'), edge = b.tex('concrete_wall_001'), white = b.pal('#e9e6de', 0.7), S = steel(b), h = 0.62, pw = W * 0.6, pd = D * 0.5, px = -W * 0.12, pz = -D * 0.12;
  const slab = (x0: number, x1: number, z0: number, z1: number): void => b.box(deck, [x1 - x0, 0.12, z1 - z0], [(x0 + x1) / 2, h - 0.06, (z0 + z1) / 2], { skip: 'y' });
  slab(-W / 2, px - pw / 2, -D / 2, D / 2); slab(px + pw / 2, W / 2, -D / 2, D / 2); slab(px - pw / 2, px + pw / 2, -D / 2, pz - pd / 2); slab(px - pw / 2, px + pw / 2, pz + pd / 2, D / 2);
  for (const [w, x, z, r] of [[W, 0, D / 2, 0], [W, 0, -D / 2, 180], [D, W / 2, 0, 90], [D, -W / 2, 0, -90]] as const) b.at([x, 0, z], () => b.box(edge, [w, h - 0.1, 0.1], [0, (h - 0.1) / 2, -0.05]), [0, r, 0]);
  // Lamps under water: tiles, ripples of light, brighter towards the middle
  const water: AtlasDraw = (g, w, hh) => {
    const q = g.createRadialGradient(w / 2, hh / 2, hh * 0.1, w / 2, hh / 2, w * 0.55); q.addColorStop(0, '#2fa9ae'); q.addColorStop(0.6, '#13707c'); q.addColorStop(1, '#083c48'); g.fillStyle = q; g.fillRect(0, 0, w, hh);
    g.strokeStyle = 'rgba(6,40,50,0.35)'; g.lineWidth = 1; for (let x = 0; x < w; x += 9) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, hh); g.stroke(); } for (let y = 0; y < hh; y += 9) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    const r = b.ctx.rng(5); g.lineWidth = 1.6; for (let i = 0; i < 150; i++) { const x = r() * w, y = r() * hh, a = 6 + r() * 16; g.strokeStyle = `rgba(190,255,250,${(0.08 + r() * 0.22).toFixed(2)})`; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + a * (r() - 0.2), y + a * (r() - 0.5), x + a, y + a * (r() - 0.5)); g.quadraticCurveTo(x + a * 1.4, y + a * (r() - 0.2), x + a * 1.2, y + a * 0.8); g.stroke(); }
  };
  b.quad(b.art('rt-water', 900, 280, water, 'glow'), [px - pw / 2, h - 0.2, pz + pd / 2], [px + pw / 2, h - 0.2, pz + pd / 2], [px + pw / 2, h - 0.2, pz - pd / 2], [px - pw / 2, h - 0.2, pz - pd / 2], { uv: [0, 0, 1, 0, 1, 1, 0, 1] });
  b.at([px, h, pz], () => outline(b, white, pw + 0.3, pd + 0.3, -0.05, 0.3, 0.14)); b.cbox('wood', [W, h, D], [0, h / 2 - 0.02, 0]);
  for (let i = 0; i < 5; i++) b.at([px - pw / 2 + 1 + i * (pw / 5), h, D / 2 - 1.1], () => { const c = b.pal(i % 2 ? '#d8d2c2' : '#c86a3a', 0.85); b.box(c, [0.62, 0.1, 1.25], [0, 0.32, 0.2], { bevel: 0.03 }); b.box(c, [0.62, 0.1, 0.7], [0, 0.52, -0.62], { rot: [42, 0, 0], bevel: 0.03 }); for (const x of [-0.24, 0.24]) b.box(S, [0.04, 0.3, 1.6], [x, 0.15, 0]); });
  b.cbox('fabric', [pw, 0.5, 1.8], [px, h + 0.25, D / 2 - 1.1]);
  b.at([W / 2 - 1.5, h, 0], () => { b.box(b.timber('#8a5a34'), [0.6, 1.1, D * 0.6], [0, 0.55, 0], { bevel: 0.02, c: 'wood' }); b.box(b.pal('#1c1f22', 0.2), [0.8, 0.06, D * 0.62], [0, 1.13, 0], { bevel: 0.01 }); b.box(light(b, '#ffb066', 6), [0.03, 0.05, D * 0.58], [-0.32, 1.02, 0]); for (let i = 0; i < 9; i++) b.cyl(b.pal(pick(b.rng, ['#3c6e47', '#7a3b22', '#c9b27a', '#2e4a6b']), 0.15), [0.04, 0.025], 0.3, [0.15, 1.31, -D * 0.26 + i * D * 0.065], { seg: 8 }); });
  const P: P3[] = [[-W / 2 + 0.2, 0, -D / 2 + 0.2], [0, 0, D / 2 - 0.2], [W / 2 - 0.2, 0, -D / 2 + 0.2], [W / 2 - 0.2, 0, D / 2 - 0.2], [-W / 2 + 0.2, 0, D / 2 - 0.2]], y = 3.4;
  for (const q of P) { b.cyl(S, 0.04, y, [q[0], y / 2, q[2]], { seg: 8 }); b.ccyl('metal', 0.04, y, [q[0], y / 2, q[2]]); }
  const bulb = light(b, '#ffc57a', 12);
  for (const [i, j] of [[0, 1], [1, 2], [2, 3], [4, 0], [1, 3], [4, 1]] as const) {
    const a = P[i]!, e = P[j]!, at = (t: number): P3 => [a[0] + (e[0] - a[0]) * t, y - 0.05 - 2.2 * t * (1 - t), a[2] + (e[2] - a[2]) * t], n = Math.round(Math.hypot(e[0] - a[0], e[2] - a[2]) / 0.8);
    b.tube(dark(b), Array.from({ length: 9 }, (_, k) => at(k / 8)), 0.012, { seg: 4 }); for (let k = 1; k < n; k++) { const q = at(k / n); b.box(bulb, [0.07, 0.09, 0.07], [q[0], q[1] - 0.07, q[2]]); }
  }
  b.light({ type: 'point', pos: [px, h + 0.9, pz], color: '#3fd8e8', intensity: 1.8, range: 12, bake: true, realtime: true }); b.light({ type: 'point', pos: [W / 2 - 2.6, 3, 0], color: '#ffc57a', intensity: 1.6, range: 12, bake: true });
}

/** Cooling fans, ducts and a rail on top of the plant room of an office. */
function fans(b: Build, p: PrefabParams): void {
  const w = num(p, 'width', 12), d = num(p, 'depth', 10), G = b.pal('#3d4245', 0.75, 0.3), M = b.pal('#7f868a', 0.5, 0.6), D = dark(b), nx = Math.max(1, Math.floor((w - 1) / 3.1)), nz = Math.max(1, Math.floor((d - 1) / 3.1));
  b.box(G, [w + 0.2, 0.14, d + 0.2], [0, 0.07, 0]);
  b.lod(0, 60, () => {
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = (i - (nx - 1) / 2) * 3.1, z = (j - (nz - 1) / 2) * 3.1; if (b.rng() < 0.18) { b.box(M, [1.5, 0.9, 1.9], [x, 0.55, z], { bevel: 0.03 }); continue; }
      b.box(M, [2.5, 0.5, 2.5], [x, 0.35, z], { bevel: 0.03 }); b.cyl(M, 1.1, 0.4, [x, 0.78, z], { seg: 16, caps: 0 }); b.cyl(D, 1.08, 0.02, [x, 0.72, z], { seg: 16, caps: 2 }); b.cyl(M, 0.24, 0.16, [x, 0.8, z], { seg: 10 });
      const a = b.rng() * 90; for (let k = 0; k < 4; k++) b.at([x, 0.84, z], () => b.box(G, [0.8, 0.02, 0.3], [0.62, 0, 0], { rot: [18, 0, 0] }), [0, a + k * 90, 0]);
    }
    b.tube(M, [[-w / 2 + 0.5, 0.25, -d / 2 + 0.4], [w / 2 - 0.5, 0.25, -d / 2 + 0.4]], 0.12, { seg: 8 }); b.tube(M, [[-w / 2 + 0.5, 0.25, d / 2 - 0.4], [w / 2 - 0.5, 0.25, d / 2 - 0.4]], 0.09, { seg: 8 });
  });
  b.lod(60, 420, () => { for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = (i - (nx - 1) / 2) * 3.1, z = (j - (nz - 1) / 2) * 3.1; b.box(M, [2.5, 0.5, 2.5], [x, 0.35, z], { skip: 'y' }); b.box(D, [1.7, 0.3, 1.7], [x, 0.72, z], { skip: 'y', rot: [0, 45, 0] }); } });
  b.cbox('metal', [w, 1, d], [0, 0.5, 0]);
}

/** Sodium lamp of the big streets, its arm reaches towards +Z. */
function sodium(b: Build, p: PrefabParams): void {
  const h = num(p, 'height', 9.5), S = b.pal('#565c60', 0.5, 0.6), c = '#ffa24a';
  b.cyl(S, [0.14, 0.07], h, [0, h / 2, 0], { seg: 10 }); b.ccyl('metal', 0.1, h, [0, h / 2, 0]); b.box(S, [0.4, 0.5, 0.4], [0, 0.25, 0], { bevel: 0.03 });
  b.tube(S, [[0, h - 0.1, 0], [0, h + 0.35, 1.2], [0, h + 0.42, 2.6]], 0.045, { seg: 6, c: 'metal' }); b.box(S, [0.34, 0.12, 0.9], [0, h + 0.42, 2.8], { bevel: 0.03 }); b.box(light(b, c, 26), [0.28, 0.05, 0.74], [0, h + 0.345, 2.8]);
  b.light({ type: 'spot', pos: [0, h + 0.25, 2.8], dir: [0, -1, 0.04], color: c, intensity: 13, range: 30, angle: 138, bake: true, realtime: true });
}

const PAINT = ['#d8dadb', '#1b1d20', '#8f959a', '#2c3e57', '#7a1f1c', '#e8e6e0', '#3a3f43', '#b9bdc0'];
/** Light car, enough for a street seen from 5 m and more. Front towards -Z. */
function car(b: Build, kind: 'car' | 'taxi' | 'bus', lit: boolean, r: () => number, far = false): void {
  const T = b.pal('#0d0e10', 0.8), G = b.pal('#10161b', 0.08), H = light(b, '#fff0d6', 16), R = light(b, '#ff1c10', 7), off = b.pal('#c9ccc8', 0.2);
  if (kind === 'bus') {
    const B = b.pal('#b32a22', 0.35); b.box(B, [2.5, 0.95, 11.6], [0, 0.85, 0], { bevel: 0.06 }); b.box(b.pal('#e8e6e0', 0.4), [2.5, 0.35, 11.6], [0, 2.85, 0], { bevel: 0.08 }); b.box(b.pal('#20262b', 0.1, 0, { color: '#ffe0b0', k: 1.5 }), [2.42, 1.4, 11.5], [0, 1.98, 0]);
    for (const x of [-1, 1]) for (let i = 0; i < 9; i++) b.box(B, [0.03, 1.4, 0.12], [x * 1.23, 1.98, -5.4 + i * 1.35]);
    for (const x of [-1, 1]) { for (const z of [-3.9, 3.4]) b.cyl(T, 0.48, 0.3, [x * 1.1, 0.48, z], { rot: [0, 0, 90], seg: 12 }); b.box(H, [0.3, 0.16, 0.05], [x * 0.9, 0.75, -5.81]); b.box(R, [0.18, 0.4, 0.05], [x * 1.08, 1.0, 5.81]); }
    b.cbox('metal', [2.5, 2.9, 11.6], [0, 1.55, 0]); return;
  }
  const B = b.pal(kind === 'taxi' ? '#e2a20c' : pick(r, PAINT), 0.28, 0.1), l = 4.1 + r() * 0.5;
  if (far) { b.box(B, [1.76, 0.7, l], [0, 0.5, 0]); b.box(G, [1.4, 0.5, l * 0.5], [0, 1.1, l * 0.06], { skip: 'y' }); b.box(B, [1.42, 0.06, l * 0.4], [0, 1.38, l * 0.07], { skip: 'y' }); return; }
  b.box(B, [1.8, 0.58, l], [0, 0.58, 0], { bevel: 0.13 }); b.extrude(G, [[-l * 0.36, 0.84], [l * 0.24, 0.84], [l * 0.1, 1.38], [-l * 0.27, 1.38]], 1.52, [0, 0, 0], { rot: [0, 90, 0] }); b.box(B, [1.46, 0.07, l * 0.36], [0, 1.4, l * 0.085], { bevel: 0.03 });
  for (const x of [-1, 1]) { for (const z of [-1, 1]) b.cyl(T, 0.32, 0.2, [x * 0.82, 0.32, z * l * 0.31], { rot: [0, 0, 90], seg: 9, caps: x < 0 ? 2 : 1 }); b.box(lit ? H : off, [0.36, 0.13, 0.05], [x * 0.62, 0.64, -l / 2 - 0.005]); b.box(lit ? R : b.pal('#5a0c08', 0.2), [0.4, 0.11, 0.05], [x * 0.62, 0.7, l / 2 + 0.005]); }
  if (kind === 'taxi') b.box(light(b, '#ffe2a0', 6), [0.5, 0.16, 0.2], [0, 1.52, l * 0.05], { bevel: 0.02 });
  b.cbox('metal', [1.8, 1.4, l], [0, 0.72, 0]);
}
/** Cars in a lane that begins at the origin along -Z and may turn once by 90 degrees. Moving ones start again when they reach the end; speed 0 = parked. */
function traffic(b: Build, p: PrefabParams): void {
  const L = num(p, 'length', 240), n = num(p, 'count', 8), v = num(p, 'speed', 11), turn = num(p, 'turn', 0), at = num(p, 'turn_at', 200), R = 6, buses = num(p, 'buses', 0.1), r = b.rng, arc = turn ? (Math.PI / 2) * R : 0, sg = Math.sign(turn);
  const pose = (s: number, out?: Matrix4): Matrix4 => {
    let x = 0, z = -s, yaw = 0;
    if (turn && s > at) { const a = Math.min(1, (s - at) / arc) * (Math.PI / 2), rest = Math.max(0, s - at - arc); x = sg * (R - R * Math.cos(a) + rest); z = -at - R * Math.sin(a); yaw = (-sg * a * 180) / Math.PI; }
    const m = xform([x, 0, z], [0, yaw, 0]); return out ? out.copy(m) : m;
  };
  const make = (): void => { const k = r(); car(b, k < buses ? 'bus' : k < buses + 0.18 ? 'taxi' : 'car', v > 0, r); }, solid = flag(p, 'solid', false);
  for (let i = 0; i < n; i++) {
    const s0 = ((i + 0.2 + r() * 0.6) / n) * L;
    if (v <= 0) {
      if (r() >= 0.8) continue;
      // Both levels of detail draw the same car: they read the same numbers
      const k = [r(), r(), r()]; const one = (far: boolean): void => { let q = 0; b.push(pose(s0)); car(b, k[0]! < 0.1 ? 'taxi' : 'car', false, () => k[(q++ % 2) + 1]!, far); b.pop(); };
      b.lod(0, 45, () => one(false)); b.ghost(() => b.lod(45, 1e9, () => one(true))); continue;
    }
    b.node((t, out) => { pose((s0 + t * v) % L, out); }, () => (solid ? make() : b.ghost(make)));
  }
}

export const PREFABS = [
  def('rt_crown', ['Light crown', 'Işıklı taç'], 'light', [pNum('width', ['Width', 'Genişlik'], 27, 4, 60, 0.5), pNum('depth', ['Depth', 'Derinlik'], 27, 4, 60, 0.5), pNum('height', ['Height', 'Yükseklik'], 0, 0, 24, 0.5), pNum('drop', ['Lines down the corners', 'Köşe çizgisi'], 0, 0, 200, 0.1), pNum('power', ['Brightness', 'Parlaklık'], 9, 1, 20), pColor('color', ['Colour', 'Renk'], CYAN)], crown, ['rooftop']),
  def('rt_skybridge', ['Sky bridge', 'Gök köprüsü'], 'structure', [pNum('length', ['Length', 'Uzunluk'], 23, 8, 60, 0.1), pNum('width', ['Width', 'Genişlik'], 6, 3, 12, 0.5), pNum('floors', ['Floors', 'Kat'], 2, 1, 4), pColor('color', ['Colour', 'Renk'], CYAN)], skybridge, ['bridge', 'gap']),
  def('rt_screen', ['LED screen', 'LED ekran'], 'light', [pNum('width', ['Width', 'Genişlik'], 12, 2, 30, 0.5), pNum('height', ['Height', 'Yükseklik'], 6, 2, 30, 0.5), pNum('raise', ['Raised by', 'Alt boşluk'], 0, 0, 12, 0.1), pNum('poster', ['Picture', 'Görüntü'], 10, 0, 10)], screen, ['rooftop']),
  def('rt_blade', ['Neon blade sign', 'Neon tabela'], 'light', [pSel('word', ['Word', 'Yazı'], 'HOTEL', Object.fromEntries(['HOTEL', 'CINEMA', 'JAZZ', 'NOODLES', 'PARK', 'BAR', 'RADIO', 'DELI'].map((w) => [w, [w, w]]))), pColor('color', ['Colour', 'Renk'], PINK)], blade, ['city']),
  def('rt_frame', ['Empty billboard frame', 'Boş reklam çerçevesi'], 'gate', [pNum('width', ['Width', 'Genişlik'], 5, 1.5, 12, 0.1), pNum('height', ['Height', 'Yükseklik'], 3.2, 1.5, 8, 0.1), pNum('raise', ['Raised by', 'Alt boşluk'], 3, 0, 9, 0.1), pNum('number', ['Number', 'Numara'], 0, 0, 30), pColor('color', ['Colour', 'Renk'], PINK)], openFrame, ['rooftop', 'gate', 'led']),
  def('rt_bracket', ['Light frame on a bracket', 'Konsollu ışık çerçevesi'], 'gate', [pNum('width', ['Width', 'Genişlik'], 5, 1.5, 12, 0.1), pNum('height', ['Height', 'Yükseklik'], 5, 1.5, 12, 0.1), pNum('arm', ['Arm', 'Kol'], 6, 1, 14, 0.1), pBool('flat', ['Lying flat', 'Yatık'], false), pSel('mount', ['Mount', 'Montaj'], 'left', { left: ['Wall on the left', 'Solda duvar'], hang: ['Hung from above', 'Yukarıdan asılı'] }), pColor('color', ['Colour', 'Renk'], PINK)], bracket, ['gate', 'led', 'dive']),
  def('rt_pool', ['Roof terrace with a pool', 'Havuzlu teras'], 'urban', [pNum('width', ['Width', 'Genişlik'], 16, 10, 30), pNum('depth', ['Depth', 'Derinlik'], 8, 6, 16, 0.5), pSeed()], pool, ['rooftop']),
  def('rt_fans', ['Cooling fans', 'Soğutma fanları'], 'urban', [pNum('width', ['Width', 'Genişlik'], 12, 3, 40, 0.1), pNum('depth', ['Depth', 'Derinlik'], 10, 3, 40, 0.1), pSeed()], fans, ['rooftop']),
  def('rt_lamp', ['Sodium street lamp', 'Sodyum sokak lambası'], 'light', [pNum('height', ['Height', 'Yükseklik'], 9.5, 4, 14, 0.5)], sodium, ['city']),
  def('rt_traffic', ['Traffic', 'Trafik'], 'vehicle', [pNum('length', ['Length', 'Uzunluk'], 240, 20, 800), pNum('count', ['Cars', 'Araba'], 8, 1, 30), pNum('speed', ['Speed (m/s)', 'Hız (m/s)'], 11, 0, 30, 0.5), pNum('turn', ['Turn', 'Dönüş'], 0, -90, 90, 90), pNum('turn_at', ['Turn after', 'Dönüş yeri'], 200, 0, 600, 0.1), pNum('buses', ['Buses', 'Otobüs'], 0.1, 0, 1, 0.05), pBool('solid', ['Solid', 'Katı'], false), pSeed()], traffic, ['city']),
];
registerPrefabs(PREFABS);
