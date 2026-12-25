// Turn markers and advertising: feather flags, corner flags, pylons, inflatables, banners, wind sock.
import type { PrefabDef, Vec3 } from '../../../core/types';
import * as THREE from 'three';
import { bool, color, N, num, S, B, select, sponsor, sandbag } from './gates';
import { Kit, lerp, smooth, type P2 } from './kit';
import { alu, canvasCloth, coat, foam, rubber, steel } from './mats';
import { brand, BRANDS, canvasTexture, checker, clothMaterial, hazard, hem, inkOn, logo, shade, text, weather } from './print';

const SIDE = select('side', 'Fly past on the', 'Geçiş yönü', 'left', [['left', 'Left of the flag', 'Bayrağın solu'], ['right', 'Right of the flag', 'Bayrağın sağı']]);

/** Cross base of a flag pole with a water ring. */
function flagBase(k: Kit): void {
  const m = coat(k.ctx, '#26282b', { rough: 0.5, metal: 0.4 });
  for (const a of [45, 135]) k.box(m, [0.82, 0.022, 0.035], [0, 0.013, 0], 0.004, [0, a, 0]);
  k.lathe(m, [[0.016, 0.01], [0.03, 0.015], [0.03, 0.03], [0.02, 0.035], [0.019, 0.2], [0.016, 0.205]], 14);
  if (k.detail < 2) {
    k.at([0, 0.045, 0], [90, 0, 0], () => k.torus(coat(k.ctx, '#202327', { rough: 0.62 }), 0.25, 0.062, 30, 12));
    k.lathe(coat(k.ctx, '#d8d9d6', { rough: 0.4 }), [[0, 0.1], [0.018, 0.1], [0.018, 0.118], [0, 0.118]], 10);
  }
  if (k.detail === 0) { k.solidRod('plastic', [0, 0, 0], [0, 0.1, 0], 0.31); }
}

/** Virtual gate beside a flag: 5 m wide, starts next to the pole. */
function flagOpening(k: Kit, side: string, height: number, x = 0): void {
  const s = side === 'left' ? -1 : 1;
  k.opening([x + s * 2.7, Math.max(2.5, height * 0.5) + 0.1, 0], [5, Math.max(5, height)]);
}

function verticalPrint(w: number, h: number, c1: string, c2: string, sponsorId: string, design: string) {
  return (c: CanvasRenderingContext2D) => {
    const b = brand(sponsorId);
    c.fillStyle = c1; c.fillRect(0, 0, w, h);
    c.fillStyle = c2;
    if (design === 'wave') {
      c.beginPath(); c.moveTo(0, h); c.lineTo(w, h); c.lineTo(w, h * 0.74);
      c.bezierCurveTo(w * 0.6, h * 0.7, w * 0.45, h * 0.86, 0, h * 0.8); c.fill();
      c.fillStyle = shade(c1, 1.3);
      c.beginPath(); c.moveTo(w, h * 0.735); c.bezierCurveTo(w * 0.6, h * 0.695, w * 0.45, h * 0.855, 0, h * 0.795); c.lineTo(0, h * 0.78); c.bezierCurveTo(w * 0.45, h * 0.835, w * 0.6, h * 0.675, w, h * 0.715); c.fill();
      c.fillStyle = c2; c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0); c.lineTo(w, h * 0.05); c.bezierCurveTo(w * 0.5, h * 0.05, w * 0.4, h * 0.1, 0, h * 0.09); c.fill();
    } else if (design === 'checker') checker(c, 0, h * 0.8, w, h * 0.2, w / 5, c2, c1);
    else if (design === 'stripes') hazard(c, 0, h * 0.7, w, h * 0.3, w * 0.3, c2, c1);
    c.save();
    c.translate(w * 0.56, h * 0.44);
    c.rotate(-Math.PI / 2);
    logo(c, b, 0, 0, w * 0.42, inkOn(c1), { maxWidth: h * 0.52, tag: true });
    c.restore();
    weather(c, w, h, 0.45, false);
    hem(c, 0, 0, w, h, 0.02);
    // pole sleeve
    c.fillStyle = 'rgba(0,0,0,0.13)'; c.fillRect(0, 0, 0.055, h);
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(0.054, 0, 0.002, h);
  };
}
const FLAG_DESIGN = select('design', 'Design', 'Tasarım', 'wave', [['wave', 'Wave', 'Dalga'], ['stripes', 'Stripes', 'Şerit'], ['checker', 'Checkers', 'Damalı'], ['plain', 'Plain', 'Sade']]);

export const FLAGS: PrefabDef[] = [
  {
    id: 'flag_feather', name: { en: 'Feather flag', tr: 'Yelken bayrak' }, category: 'race', tags: ['flag', 'turn', 'gate'],
    params: [num('height', 'Height (m)', 'Yükseklik (m)', 3.4, 2, 6, 0.1), color('color', 'Colour', 'Renk', '#f26a1b'), color('accent', 'Second colour', 'İkinci renk', '#14181d'), sponsor('airmode'), FLAG_DESIGN, SIDE],
    build(ctx, p) {
      const k = new Kit(ctx);
      const H = N(p, 'height'), W = Math.min(0.82, H * 0.21), y0 = 0.5;
      const bow = 0.24 * H; // height of the bent part of the pole
      const pole = (t: number): P2 => { const s = Math.max(0, (t - 0.76) / 0.24); const a = s * Math.PI * 0.5; return [t < 0.76 ? 0.008 * t * t : 0.005 + W * (1 - Math.cos(a)), t < 0.76 ? 0.1 + ((H - bow - 0.1) * t) / 0.76 : H - bow + Math.sin(a) * bow]; };
      const poleX = (y: number): number => (y < H - bow ? 0.004 : W * (1 - Math.sqrt(Math.max(0, 1 - ((y - H + bow) / bow) ** 2))));
      const key = `feather ${H} ${S(p, 'color')} ${S(p, 'accent')} ${S(p, 'sponsor')} ${S(p, 'design')}`;
      const h = H - y0;
      const mat = clothMaterial(ctx, key, canvasTexture(key, 256, 1024, W, h, verticalPrint(W, h, S(p, 'color'), S(p, 'accent'), S(p, 'sponsor'), S(p, 'design'))), [W, h], { roughness: 0.66 });
      k.lods(() => {
        flagBase(k);
        const n = k.seg(26, 7);
        k.tube(coat(ctx, '#15171a', { rough: 0.32 }), Array.from({ length: n + 1 }, (_, i): Vec3 => { const q = pole(i / n); return [q[0], q[1], 0]; }), 0.0145, { r1: 0.005, radial: 10 });
        for (const s of [1, -1]) k.cloth(mat, 8, 30, (u, v) => {
          // slanted lower edge, straight outer edge
          const lowY = y0 + W * 0.32 * (1 - u);
          const y = lerp(lowY, H - 0.004, v);
          const px = poleX(y);
          const x = lerp(px, W, u);
          const free = smooth(0, 0.7, u) * (1 - 0.7 * smooth(0.75, 1, v));
          const z = free * (0.05 * Math.sin(y * 3.1 + x * 2) + 0.026 * Math.sin(y * 7.7 - x * 5) + 0.012 * Math.sin(x * 19 + y * 4)) + s * 0.0035 + s * 0.013 * (1 - smooth(0, 0.06, u));
          return [x, y, z];
        }, { flip: s < 0, uv: s > 0 ? [0, 0, 1, 1] : [1, 0, 0, 1], wind: (u, v) => [0.05 * v, u * (1 - 0.6 * v)], phase: 0.2 });
      }, 22, 80);
      k.solidRod('plastic', [0, 0, 0], [0, H - bow, 0], 0.018);
      k.solidRod('plastic', [0, H - bow, 0], [W * 0.35, H - bow * 0.2, 0], 0.014);
      k.solidBox('fabric', [W * 0.92, h * 0.86, 0.03], [W * 0.52, y0 + h * 0.46, 0]);
      flagOpening(k, S(p, 'side'), H, S(p, 'side') === 'right' ? W : 0);
      return k.finish();
    },
  },
  {
    id: 'flag_corner', name: { en: 'Corner flag', tr: 'Köşe bayrağı' }, category: 'race', tags: ['flag', 'turn', 'gate'],
    params: [num('height', 'Height (m)', 'Yükseklik (m)', 2.6, 1.2, 5, 0.1), color('color', 'Colour', 'Renk', '#ffd21f'), color('accent', 'Second colour', 'İkinci renk', '#14181d'), select('shape', 'Shape', 'Şekil', 'panel', [['panel', 'Turn arrow', 'Dönüş oku'], ['pennant', 'Pennant', 'Flama']]), SIDE],
    build(ctx, p) {
      const k = new Kit(ctx);
      const H = N(p, 'height'), side = S(p, 'side'), arrow = S(p, 'shape') === 'panel';
      const W = arrow ? 0.62 : 0.6, h = arrow ? Math.min(1.1, H * 0.5) : 0.42;
      const [c1, c2] = [S(p, 'color'), S(p, 'accent')];
      const key = `corner ${W} ${h} ${c1} ${c2} ${arrow}`;
      const mat = clothMaterial(ctx, key, canvasTexture(key, 256, Math.round((256 * h) / W / 4) * 4, W, h, (c) => {
        c.fillStyle = c1; c.fillRect(0, 0, W, h);
        c.fillStyle = c2;
        if (arrow) for (let y = 0.05; y < h - 0.1; y += 0.34) { c.beginPath(); c.moveTo(W * 0.24, y); c.lineTo(W * 0.52, y); c.lineTo(W * 0.86, y + 0.13); c.lineTo(W * 0.52, y + 0.26); c.lineTo(W * 0.24, y + 0.26); c.lineTo(W * 0.56, y + 0.13); c.fill(); }
        weather(c, W, h, 0.5, false);
        hem(c, 0, 0, W, h, 0.02);
      }), [W, h]);
      const dir = side === 'left' ? 1 : -1;
      k.lods(() => {
        flagBase(k);
        k.rod(coat(ctx, '#e8e6df', { rough: 0.35 }), [0, 0.1, 0], [0, H, 0], 0.0125, 12);
        if (k.detail < 2) {
          k.lathe(coat(ctx, '#c8202f', { rough: 0.4 }), [[0, H], [0.018, H + 0.002], [0.02, H + 0.015], [0.012, H + 0.03], [0, H + 0.034]], 12);
          for (let y = 0.4; y < H - h; y += 0.4) k.rod(coat(ctx, c1, { rough: 0.4 }), [0, y, 0], [0, y + 0.2, 0], 0.0131, 12, { caps: false });
          if (arrow) k.rod(coat(ctx, '#15171a', { rough: 0.35 }), [0, H - 0.03, 0], [dir * W, H - 0.03, 0], 0.006, 8);
        }
        for (const s of [1, -1]) k.cloth(mat, 7, 10, (u, v) => {
          const taper = arrow ? 1 : 1 - u * 0.88;
          const y = arrow ? H - 0.03 - h * (1 - v) : H - 0.06 - h / 2 + (v - 0.5) * h * taper;
          const f = arrow ? 1 - v : u;
          return [dir * u * W, y - (arrow ? 0 : u * u * 0.09), f * (0.035 * Math.sin(u * 5 + v * 3) + 0.014 * Math.sin(u * 13 + v * 6)) + s * 0.003];
        }, { flip: s * dir < 0, uv: s > 0 || arrow ? [0, 0, 1, 1] : [0, 0, 1, 1], wind: (u, v) => [0, (arrow ? 1 - v * 0.8 : 1) * u] });
      }, 18, 60);
      k.solidRod('plastic', [0, 0, 0], [0, H, 0], 0.0125);
      if (arrow) k.solidBox('fabric', [W, h, 0.02], [(dir * W) / 2, H - h / 2 - 0.03, 0]);
      flagOpening(k, side, H);
      return k.finish();
    },
  },
  {
    id: 'pylon', name: { en: 'Turn pylon', tr: 'Dönüş direği' }, category: 'race', tags: ['pylon', 'turn', 'gate'],
    params: [num('height', 'Height (m)', 'Yükseklik (m)', 3, 1, 8, 0.1), color('color', 'Colour', 'Renk', '#d92b20'), color('accent', 'Second colour', 'İkinci renk', '#f2f0e8'), SIDE],
    build(ctx, p) {
      const k = new Kit(ctx);
      const H = N(p, 'height'), r0 = 0.07 + H * 0.022;
      k.lods(() => {
        const a = foam(ctx, S(p, 'color')), b = foam(ctx, S(p, 'accent'));
        const n = Math.max(3, Math.round(H / 0.42));
        const r = (y: number) => lerp(r0, 0.035, y / H);
        for (let i = 0; i < n; i++) {
          const y0 = 0.09 + ((H - 0.09) * i) / n, y1 = 0.09 + ((H - 0.09) * (i + 1)) / n - 0.004;
          const top = i === n - 1;
          k.lathe(i % 2 ? b : a, [[r(y0) - 0.006, y0], [r(y0), y0 + 0.008], [r(y1), y1 - 0.008], ...(top ? [[r(y1) * 0.8, y1 + 0.012], [r(y1) * 0.4, y1 + 0.022], [0, y1 + 0.025]] as P2[] : [[r(y1) - 0.006, y1]] as P2[])], 22, { uv: 0.4, dirt: (y) => 1 - smooth(0.1, 0.7, y) });
        }
        k.lathe(rubber(ctx), [[0, 0], [r0 + 0.2, 0], [r0 + 0.21, 0.012], [r0 + 0.19, 0.05], [r0 + 0.06, 0.085], [r0 + 0.03, 0.1], [0, 0.1]], 26, { uv: 0.5 });
      }, 18, 70);
      k.solidRod('foam', [0, 0, 0], [0, H * 0.55, 0], r0 * 0.85);
      k.solidRod('foam', [0, H * 0.55, 0], [0, H, 0], r0 * 0.5);
      k.solidRod('rubber', [0, 0, 0], [0, 0.08, 0], r0 + 0.19);
      flagOpening(k, S(p, 'side'), H);
      return k.finish();
    },
  },
  {
    id: 'pylon_air', name: { en: 'Air race pylon', tr: 'Şişme hava yarışı pilonu' }, category: 'race', tags: ['pylon', 'turn', 'gate', 'large', 'inflatable'],
    params: [num('height', 'Height (m)', 'Yükseklik (m)', 8, 3, 25, 0.5), color('color', 'Colour', 'Renk', '#e2571c'), color('accent', 'Second colour', 'İkinci renk', '#f4f2ec'), sponsor('airmode'), SIDE],
    build(ctx, p) {
      const k = new Kit(ctx);
      const H = N(p, 'height'), R = 0.32 + H * 0.085;
      const [c1, c2] = [S(p, 'color'), S(p, 'accent')];
      const circ = Math.PI * 2 * R * 0.62;
      const key = `airpylon ${H} ${c1} ${c2} ${S(p, 'sponsor')}`;
      const bands = Math.max(4, Math.round(H / 1.4));
      const mat = clothMaterial(ctx, key, canvasTexture(key, 1024, 1024, circ, H, (c) => {
        for (let i = 0; i < bands; i++) { c.fillStyle = i % 2 ? c2 : c1; c.fillRect(0, (i * H) / bands, circ, H / bands + 0.01); }
        // three times around, letters grow wide where the cone is thick
        for (let i = 0; i < 3; i++) { const row = Math.floor(bands * 0.55); logo(c, brand(S(p, 'sponsor')), (circ * (i + 0.5)) / 3, ((row + 0.5) * H) / bands, (H / bands) * 0.42, inkOn(row % 2 ? c2 : c1), { maxWidth: circ * 0.27 }); }
        c.strokeStyle = 'rgba(0,0,0,0.2)'; c.lineWidth = 0.012;
        for (let i = 0; i < 12; i++) { c.beginPath(); c.moveTo((circ * i) / 12, 0); c.lineTo((circ * i) / 12, H); c.stroke(); }
        for (let i = 1; i < bands; i++) { c.beginPath(); c.moveTo(0, (i * H) / bands); c.lineTo(circ, (i * H) / bands); c.stroke(); }
        weather(c, circ, H, 0.5);
      }), [circ, H], { roughness: 0.55, normal: 0.55 });
      const r = (y: number): number => { const t = y / H; return R * (1 - t * 0.86) * (1 - 0.35 * Math.pow(Math.max(0, 1 - y / (R * 0.5)), 2)); };
      k.lods(() => {
        const rows = k.detail === 0 ? bands * 4 : k.detail === 1 ? bands * 2 : 5;
        const prof: P2[] = [];
        // gently pinched at the seams between the bands
        for (let i = 0; i <= rows; i++) { const y = ((H - R * 0.1) * i) / rows; const s = Math.abs(Math.sin((y / H) * bands * Math.PI)); prof.push([r(y) * (0.985 + 0.02 * Math.pow(s, 0.5)), y + 0.02]); }
        const tip = prof[prof.length - 1]!;
        prof.push([tip[0] * 0.72, tip[1] + tip[0] * 0.55], [tip[0] * 0.3, tip[1] + tip[0] * 0.8], [0, tip[1] + tip[0] * 0.86]);
        cone(k, mat, prof, k.seg(48, 10), H, k.detail < 2 ? 0.018 : 0);
        // ballast ring and tethers
        k.at([0, 0.09, 0], [90, 0, 0], () => k.torus(canvasCloth(ctx, '#2d3034'), R * 0.78, 0.1, 40, 10));
        if (k.detail < 2) for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + 0.4, c = Math.cos(a), s = Math.sin(a);
          const y = H * 0.42, d = r(y);
          k.noShadow(() => k.rod(coat(ctx, '#d9d44b', { rough: 0.85 }), [c * d, y, s * d], [c * (R + H * 0.16), 0.02, s * (R + H * 0.16)], 0.006, 5, { caps: false }));
          k.box(steel(ctx), [0.02, 0.16, 0.02], [c * (R + H * 0.16), 0.03, s * (R + H * 0.16)], 0.002, [s * 20, 0, -c * 20]);
          sandbag(k, [c * (R * 0.95 + 0.1), 0, s * (R * 0.95 + 0.1)], (-a * 180) / Math.PI + 90, 1.1);
        }
      }, 40, 130);
      for (let i = 0; i < 4; i++) k.solidRod('fabric', [0, (H * i) / 4, 0], [0, (H * (i + 1)) / 4, 0], r((H * (i + 0.45)) / 4));
      flagOpening(k, S(p, 'side'), H, (S(p, 'side') === 'left' ? -1 : 1) * R * 0.6);
      return k.finish();
    },
  },
  {
    id: 'gate_inflatable', name: { en: 'Inflatable arch', tr: 'Şişme kemer' }, category: 'gate', tags: ['gate', 'race', 'large', 'finish', 'inflatable'],
    params: [num('width', 'Opening width (m)', 'Açıklık genişliği (m)', 5, 2.5, 14, 0.1), num('height', 'Opening height (m)', 'Açıklık yüksekliği (m)', 3.4, 2, 9, 0.1), color('color', 'Colour', 'Renk', '#c8202f'), color('accent', 'Second colour', 'İkinci renk', '#f4f2ec'), sponsor('volterra'), bool('finish', 'Start / finish print', 'Başlangıç / bitiş baskısı', false)],
    build(ctx, p) {
      const k = new Kit(ctx);
      const w = N(p, 'width'), h = N(p, 'height'), T = Math.min(0.55, 0.28 + w * 0.03);
      const [c1, c2] = [S(p, 'color'), S(p, 'accent')];
      // Octagonal arch: legs, 45 degree shoulders, top beam. Centre line of the tube:
      const cut = Math.min(w * 0.24, h * 0.34);
      const X = w / 2 + T, Y = h + T;
      const line: Vec3[] = [[-X, 0, 0], [-X, Y - cut, 0], [-X + cut, Y, 0], [X - cut, Y, 0], [X, Y - cut, 0], [X, 0, 0]];
      const len = [0];
      for (let i = 1; i < line.length; i++) len.push(len[i - 1]! + Math.hypot(line[i]![0] - line[i - 1]![0], line[i]![1] - line[i - 1]![1]));
      const L = len[5]!, circ = Math.PI * 2 * T;
      const key = `arch ${w} ${h} ${c1} ${c2} ${S(p, 'sponsor')} ${B(p, 'finish')}`;
      const mat = clothMaterial(ctx, key, canvasTexture(key, 2048, 512, L, circ, (c) => {
        c.fillStyle = c1; c.fillRect(0, 0, L, circ);
        c.fillStyle = c2;
        for (const i of [1, 2, 3, 4]) c.fillRect(len[i]! - 0.09, 0, 0.18, circ);
        // The tube starts its turn on top and runs over the back to the front
        for (const [v, turn] of [[0.75, 1], [0.25, -1]] as const) {
          c.save(); c.translate((len[2]! + len[3]!) / 2, circ * (1 - v)); c.scale(turn, turn);
          const span = (len[3]! - len[2]!) * 0.9;
          if (B(p, 'finish')) { checker(c, -span / 2, -T * 0.62, span, T * 0.3, T * 0.15); checker(c, -span / 2, T * 0.36, span, T * 0.3, T * 0.15); c.strokeStyle = inkOn(c1); text(c, 'START / FINISH', 0, 0.03, T * 0.52, { align: 'center', slant: 0.16, maxWidth: span }); }
          else logo(c, brand(S(p, 'sponsor')), 0, 0, T * 0.62, inkOn(c1), { maxWidth: span });
          c.restore();
          for (const [a, b2] of [[0, 1], [4, 5]] as const) { c.save(); c.translate((len[a]! + len[b2]!) / 2, circ * (1 - v)); c.scale(turn, turn); logo(c, BRANDS[(a + 3) % BRANDS.length]!, 0, 0, T * 0.42, inkOn(c1), { maxWidth: (len[b2]! - len[a]!) * 0.7 }); c.restore(); }
        }
        c.strokeStyle = 'rgba(0,0,0,0.22)'; c.lineWidth = 0.01;
        for (let x = 0.4; x < L; x += 0.8) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, circ); c.stroke(); }
        for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(0, (circ * i) / 6); c.lineTo(L, (circ * i) / 6); c.stroke(); }
        weather(c, L, circ, 0.5, false);
        for (const s of [0, 1]) { const g = c.createLinearGradient(s ? L : 0, 0, s ? L - 0.9 : 0.9, 0); g.addColorStop(0, 'rgba(90,72,48,0.4)'); g.addColorStop(1, 'rgba(90,72,48,0)'); c.fillStyle = g; c.fillRect(0, 0, L, circ); }
      }), [L, circ], { roughness: 0.5, normal: 0.6 });
      k.lods(() => {
        archTube(k, mat, line, len, T);
        if (k.detail < 2) for (const s of [-1, 1]) {
          for (const z of [-1, 1]) {
            sandbag(k, [s * (X + 0.05), 0, z * (T + 0.14)], 90 + z * 8, 1.15);
            const e: Vec3 = [s * (X + h * 0.18), 0.02, z * h * 0.62];
            k.noShadow(() => k.rod(coat(ctx, '#d9d44b', { rough: 0.85 }), [s * (X - cut * 0.4), Y - cut * 0.2, z * T * 0.8], e, 0.005, 5, { caps: false }));
          }
        }
        // blower
        if (k.detail < 2) { k.at([X + T + 0.55, 0, 0.1], 0, () => { k.box(coat(ctx, '#1f5fae', { rough: 0.5 }), [0.4, 0.42, 0.34], [0, 0.22, 0], 0.03); k.at([0, 0.24, 0.17], null, () => k.torus(rubber(ctx), 0.12, 0.012, 24, 8)); k.rod(canvasCloth(ctx, c1), [-0.2, 0.2, 0], [-0.62, 0.2, -0.05], 0.09, 12); }); }
      }, 30, 100);
      for (let i = 0; i + 1 < line.length; i++) k.solidRod('fabric', line[i]!, line[i + 1]!, T * 0.98);
      k.solidBox('plastic', [0.4, 0.42, 0.34], [X + T + 0.55, 0.22, 0.1]);
      k.opening([0, h / 2, 0], [w * 0.98, h]);
      return k.finish();
    },
  },
  {
    id: 'banner', name: { en: 'Advertising banner', tr: 'Reklam pankartı' }, category: 'race', tags: ['banner', 'fence'],
    params: [num('width', 'Width (m)', 'Genişlik (m)', 3, 1, 12, 0.1), num('height', 'Height (m)', 'Yükseklik (m)', 0.9, 0.5, 3, 0.05), color('color', 'Colour', 'Renk', '#12459c'), sponsor('nordprop'), bool('tag', 'With slogan', 'Slogan ile', true)],
    build(ctx, p) {
      const k = new Kit(ctx);
      const w = N(p, 'width'), h = N(p, 'height'), c1 = S(p, 'color');
      const key = `banner ${w} ${h} ${c1} ${S(p, 'sponsor')} ${B(p, 'tag')}`;
      const mat = clothMaterial(ctx, key, canvasTexture(key, 1024, Math.max(128, Math.round((1024 * h) / w / 4) * 4), w, h, (c) => {
        const b = brand(S(p, 'sponsor'));
        c.fillStyle = c1; c.fillRect(0, 0, w, h);
        c.fillStyle = shade(c1, 0.62); c.beginPath(); c.moveTo(w, 0); c.lineTo(w, h); c.lineTo(w * 0.72, h); c.lineTo(w * 0.82, 0); c.fill();
        c.fillStyle = shade(c1, 1.45); c.beginPath(); c.moveTo(w * 0.8, 0); c.lineTo(w * 0.815, 0); c.lineTo(w * 0.715, h); c.lineTo(w * 0.7, h); c.fill();
        logo(c, b, w * 0.4, h * 0.5, Math.min(h * 0.46, w * 0.12), inkOn(c1), { tag: B(p, 'tag'), maxWidth: w * 0.62 });
        c.save(); c.translate(w * 0.885, h * 0.5); c.scale(h * 0.42, h * 0.42); c.fillStyle = c.strokeStyle = inkOn(shade(c1, 0.62)); c.globalAlpha = 0.9; b.mark(c, 1); c.restore();
        weather(c, w, h, 0.7);
        hem(c, 0, 0, w, h, 0.03);
        for (let x = 0.04; x < w; x += (w - 0.08) / Math.round(w / 0.5)) for (const y of [0.04, h - 0.04]) { c.fillStyle = '#b9bcbf'; c.beginPath(); c.arc(x, y, 0.012, 0, 7); c.fill(); c.fillStyle = '#1a1a1a'; c.beginPath(); c.arc(x, y, 0.006, 0, 7); c.fill(); }
      }), [w, h]);
      k.lods(() => {
        const m = steel(ctx);
        const y0 = 0.12;
        for (const s of [1, -1]) k.cloth(mat, Math.max(4, Math.round(w * 5)), 6, (u, v) => {
          const e = Math.sin(u * Math.PI) * (0.5 + 0.5 * Math.sin(v * Math.PI));
          return [(u - 0.5) * w, y0 + v * h - 0.012 * Math.sin(u * Math.PI * Math.round(w / 0.5)) ** 2 * (v - 0.5) * 2, e * 0.02 * Math.sin(u * w * 4 + v * 2) + s * 0.002];
        }, { flip: s < 0, uv: s > 0 ? [0, 0, 1, 1] : [1, 0, 0, 1], wind: (u, v) => [0, 0.5 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI)] });
        const n = Math.max(1, Math.round(w / 2));
        for (let i = 0; i <= n; i++) {
          const x = -w / 2 - 0.05 + ((w + 0.1) * i) / n;
          k.rod(m, [x, 0.01, -0.025], [x, y0 + h + 0.05, -0.025], 0.016, 10);
          if (k.detail < 2) { k.rod(m, [x, y0 + h * 0.8, -0.025], [x, 0.015, -0.55], 0.011, 8); k.box(m, [0.08, 0.008, 0.62], [x, 0.004, -0.28], 0.002); sandbag(k, [x, 0.008, -0.45], 90, 0.8); }
        }
        k.rod(m, [-w / 2 - 0.05, y0 + h + 0.03, -0.025], [w / 2 + 0.05, y0 + h + 0.03, -0.025], 0.013, 8);
        k.rod(m, [-w / 2 - 0.05, y0 - 0.03, -0.025], [w / 2 + 0.05, y0 - 0.03, -0.025], 0.013, 8);
      }, 22, 80);
      k.solidBox('fabric', [w, h, 0.03], [0, 0.12 + h / 2, 0]);
      const posts = Math.max(1, Math.round(w / 2));
      for (let i = 0; i <= posts; i++) { const x = -w / 2 - 0.05 + ((w + 0.1) * i) / posts; k.solidRod('metal', [x, 0, -0.025], [x, h + 0.17, -0.025], 0.016); k.solidRod('metal', [x, 0.12 + h * 0.8, -0.025], [x, 0.015, -0.55], 0.011); }
      for (const y of [0.09, 0.15 + h]) k.solidRod('metal', [-w / 2 - 0.05, y, -0.025], [w / 2 + 0.05, y, -0.025], 0.013);
      return k.finish();
    },
  },
  {
    id: 'wind_sock', name: { en: 'Wind sock', tr: 'Rüzgâr tulumu' }, category: 'race', tags: ['wind', 'airfield'],
    params: [num('height', 'Mast height (m)', 'Direk yüksekliği (m)', 4.5, 2, 10, 0.1), num('size', 'Length of the sock (m)', 'Tulum uzunluğu (m)', 1.5, 0.6, 4, 0.1)],
    build(ctx, p) {
      const k = new Kit(ctx);
      const H = N(p, 'height'), L = N(p, 'size'), R = L * 0.13;
      const key = 'windsock';
      const mat = clothMaterial(ctx, key, canvasTexture(key, 512, 256, 1, 0.5, (c) => {
        for (let i = 0; i < 5; i++) { c.fillStyle = i % 2 ? '#f3f1ea' : '#e2571c'; c.fillRect(i / 5, 0, 0.201, 0.5); }
        c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 0.003;
        for (let i = 1; i < 5; i++) { c.beginPath(); c.moveTo(i / 5, 0); c.lineTo(i / 5, 0.5); c.stroke(); }
        weather(c, 1, 0.5, 0.5, false);
      }), [1.5, 0.8], { doubleSide: true, roughness: 0.7 });
      // swings around the mast and lifts with the gusts
      const swing = k.node((t, out) => {
        const yaw = 0.22 * Math.sin(t * 0.31) + 0.12 * Math.sin(t * 0.83 + 1) + 0.04 * Math.sin(t * 2.9);
        const lift = -0.26 + 0.11 * Math.sin(t * 0.47 + 2) + 0.04 * Math.sin(t * 1.9);
        out.makeRotationFromEuler(E.set(0, yaw, lift, 'YXZ')).setPosition(0, H, 0);
      });
      k.lods(() => {
        const m = coat(ctx, '#e8e6df', { rough: 0.42, metal: 0.1 });
        k.rod(m, [0, 0, 0], [0, H + 0.12, 0], 0.03, 12, { r1: 0.018 });
        if (k.detail < 2) {
          for (let y = 0.6; y < H - 0.5; y += 1.2) k.rod(coat(ctx, '#c8202f', { rough: 0.42 }), [0, y, 0], [0, y + 0.6, 0], 0.0315 - y * 0.0015, 12, { caps: false });
          k.box(coat(ctx, '#8d8f8e', { rough: 0.95 }), [0.4, 0.08, 0.4], [0, 0.03, 0], 0.01);
        }
        k.inNode(swing, () => {
          k.at([0.08, 0, 0], [0, 90, 0], () => k.torus(steel(ctx), R, 0.006, 24, 6));
          for (const a of [0, 1, 2, 3]) k.rod(steel(ctx), [0, 0, 0], [0.08, Math.sin(a * 1.571) * R, Math.cos(a * 1.571) * R], 0.003, 5);
          k.cloth(mat, 20, 18, (u, v) => {
            const a = v * Math.PI * 2;
            const r = R * (1 - 0.48 * u) * (1 + 0.03 * Math.sin(a * 5 + u * 9) * u) * (1 - 0.13 * u * (0.5 + 0.5 * Math.sin(a)));
            return [0.08 + u * L, -0.16 * L * u * u + Math.sin(a) * r, Math.cos(a) * r + 0.03 * L * u * Math.sin(u * 5)];
          }, { uv: [0, 0, 1, 2], wind: (u) => [0, u * 0.7] });
        });
      }, 30, 110);
      k.solidRod('metal', [0, 0, 0], [0, H, 0], 0.028);
      k.solidBox('concrete', [0.4, 0.08, 0.4], [0, 0.03, 0]);
      k.inNode(swing, () => { for (const [a, b] of [[0, 0.5], [0.5, 1]] as const) k.solidRod('fabric', [0.08 + a * L, -0.16 * L * a * a, 0], [0.08 + b * L, -0.16 * L * b * b, 0], R * (1 - 0.48 * (a + 0.25))); });
      return k.finish();
    },
  },
];
const E = new THREE.Euler();

/** Inflated cone: twelve gores bulge between their seams. */
function cone(k: Kit, m: THREE.Material, prof: P2[], n: number, H: number, bulge: number): void {
  k.cloth(m, n * [1, 1.8, 3.6][k.detail]!, (prof.length - 1) * [1, 1.8, 3.6][k.detail]!, (u, v) => {
    const f = v * (prof.length - 1), i = Math.min(prof.length - 2, Math.floor(f)), t = f - i;
    const r = lerp(prof[i]![0], prof[i + 1]![0], t), y = lerp(prof[i]![1], prof[i + 1]![1], t);
    const a = u * Math.PI * 2;
    const b = r * (1 + bulge * (Math.pow(Math.abs(Math.sin(a * 6)), 0.6) - 0.6));
    return [Math.cos(a) * b, y, -Math.sin(a) * b];
  }, { uv: [0, 0, 1, 1], wind: (_u, v) => [0.12 * v * v * Math.min(1, H / 10), 0.1] });
}
/** Inflated tube along the arch line with pinched seams every 80 cm. v runs around, starting on the outer side. */
function archTube(k: Kit, m: THREE.Material, line: Vec3[], len: number[], T: number): void {
  const L = len[len.length - 1]!;
  const at = (s: number): { p: Vec3; tx: number; ty: number } => {
    let i = 0;
    while (i < len.length - 2 && s > len[i + 1]!) i++;
    const a = line[i]!, b = line[i + 1]!, l = len[i + 1]! - len[i]!, t = Math.min(1, Math.max(0, (s - len[i]!) / l));
    let tx = (b[0] - a[0]) / l, ty = (b[1] - a[1]) / l;
    // direction blends over the joints: soft elbows
    const near = 0.35;
    const mix = (q: number, w: number) => { const c = line[q]!, d = line[q + 1]!, ll = len[q + 1]! - len[q]!; tx = tx * (1 - w) + ((d[0] - c[0]) / ll) * w; ty = ty * (1 - w) + ((d[1] - c[1]) / ll) * w; };
    if (i > 0 && s - len[i]! < near) mix(i - 1, 0.5 * (1 - (s - len[i]!) / near));
    else if (i < len.length - 2 && len[i + 1]! - s < near) mix(i + 1, 0.5 * (1 - (len[i + 1]! - s) / near));
    const n = Math.hypot(tx, ty);
    return { p: [lerp(a[0], b[0], t), lerp(a[1], b[1], t), 0], tx: tx / n, ty: ty / n };
  };
  const rows = Math.round(L / 0.2);
  k.cloth(m, rows, 26, (u, v) => {
    const s = u * L;
    const { p, tx, ty } = at(s);
    const a = v * Math.PI * 2;
    const seam = Math.pow(Math.abs(Math.sin((s / 0.8) * Math.PI)), 0.45);
    const end = Math.min(1, Math.min(s, L - s) / 0.12);
    const r = T * (0.955 + 0.045 * seam) * (0.8 + 0.2 * Math.sqrt(end));
    // outward normal of the line is (-ty, tx)
    const o = Math.cos(a) * r, z = -Math.sin(a) * r;
    return [p[0] - ty * o, p[1] + tx * o, z];
  }, { uv: [0, 0, 1, 1], wind: () => [0.02, 0.12] });
}
export { alu, flagBase };
