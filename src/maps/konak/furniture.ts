// What the square is furnished with besides benches and lamps, set out in groups by what people do there: a kiosk with papers and drinks, a rack of
// bicycles, a shaded place to wait, a seller of seed for the pigeons. Words name the trade, never a firm.
import type { Build, P3 } from '../../world/prefabs/urban/lib/build';
import { circle } from '../../world/prefabs/urban/lib/facade';

/** Kiosk of painted sheet metal, counter to +z, 2.6 x 1.9 m. */
export function kiosk(b: Build, word: string, color: string): void {
  const body = b.pal(color, 0.45, 0.25), white = b.pal('#ecebe4', 0.5), dark = b.pal('#1f2326', 0.5, 0.4), glass = b.pal('#3b4a50', 0.08, 0.3), w = 2.6, d = 1.9, h = 2.45;
  b.box(body, [w, 0.95, d], [0, 0.475, 0], { bevel: 0.02 }); b.box(body, [w, 0.5, d], [0, h - 0.25, 0], { bevel: 0.02 });
  for (const x of [-1, 1]) b.box(body, [0.12, h - 1.45, d], [x * (w / 2 - 0.06), 1.7, 0]);
  b.box(body, [w - 0.24, h - 1.45, 0.08], [0, 1.7, -d / 2 + 0.04]); b.box(glass, [0.04, h - 1.5, d - 0.3], [-w / 2 + 0.02, 1.7, 0.05]); b.box(glass, [0.04, h - 1.5, d - 0.3], [w / 2 - 0.02, 1.7, 0.05]);
  b.box(white, [w + 0.3, 0.08, d + 0.5], [0, h + 0.04, 0.1], { bevel: 0.02 }); b.box(white, [w + 0.1, 0.06, 0.42], [0, 0.98, d / 2 + 0.12], { bevel: 0.01 });
  // Inside: shelves full of colour, a fridge, the seller's dark corner
  b.box(dark, [w - 0.3, h - 1.5, 0.02], [0, 1.7, -d / 2 + 0.1]);
  b.lod(0, 45, () => {
    const goods = b.art('kk_goods', 256, 128, (g, W, H) => { const c = ['#d23a2c', '#f0c419', '#2b6cb0', '#f4f1ea', '#3a9a5b', '#e07a2e', '#7b4ea3', '#1b1b1b']; for (let y = 0; y < 4; y++) for (let x = 0; x < 10; x++) { g.fillStyle = c[(x * 3 + y * 5) % 8]!; g.fillRect(x * W / 10 + 2, y * H / 4 + 4 + ((x + y) % 3), W / 10 - 4, H / 4 - 8); } });
    for (let i = 0; i < 3; i++) { b.box(white, [w - 0.4, 0.03, 0.3], [0, 1.25 + i * 0.36, -d / 2 + 0.28]); b.plane(goods, w - 0.4, 0.3, [0, 1.42 + i * 0.36, -d / 2 + 0.15]); }
    // Papers hung on the front and racks of magazines below the counter
    const papers = b.art('kk_papers', 256, 64, (g, W, H) => { for (let i = 0; i < 8; i++) { g.fillStyle = '#f2efe6'; g.fillRect(i * W / 8 + 2, 2, W / 8 - 4, H - 4); g.fillStyle = ['#c0392b', '#1f4e8c', '#222'][i % 3]!; g.fillRect(i * W / 8 + 5, 5, W / 8 - 10, H * 0.18); g.fillStyle = '#9a968c'; for (let l = 0; l < 5; l++) g.fillRect(i * W / 8 + 5, H * 0.32 + l * H * 0.11, W / 8 - 10, 2); } });
    b.plane(papers, w - 0.2, 0.62, [0, 0.52, d / 2 + 0.012]);
    b.tube(dark, [[-w / 2 + 0.1, 2.12, d / 2 + 0.25], [w / 2 - 0.1, 2.12, d / 2 + 0.25]], 0.012, { seg: 4 });
    for (let i = 0; i < 5; i++) b.plane(papers, 0.34, 0.46, [-w / 2 + 0.35 + i * 0.47, 1.86, d / 2 + 0.26]);
    // Fridge of drinks beside the kiosk
    b.box(b.pal('#c9302c', 0.4), [0.7, 1.7, 0.6], [w / 2 + 0.42, 0.85, -0.3], { bevel: 0.02 }); b.box(glass, [0.56, 1.3, 0.02], [w / 2 + 0.42, 0.95, 0.01]);
    b.plane(goods, 0.5, 1.2, [w / 2 + 0.42, 0.95, 0.025]);
  });
  // The trade on all four sides of the roof board
  const sign = b.art(`kk_kiosk_${word}`, 512, 96, (g, W, H) => { g.fillStyle = '#f5f2ea'; g.fillRect(0, 0, W, H); g.fillStyle = color; g.fillRect(0, H * 0.86, W, H * 0.14); g.fillStyle = '#1c2a30'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${H * 0.6}px Arial, sans-serif`; g.fillText(word, W / 2, H * 0.47); });
  b.plane(sign, w, 0.4, [0, h - 0.25, d / 2 + 0.012]); b.plane(sign, w, 0.4, [0, h - 0.25, -d / 2 - 0.012], [0, 180, 0]);
  b.cbox('metal', [w + 0.8, h, d], [0.35, h / 2, 0]);
}

/** A rail with `n` bicycles leaning on it, along x. */
export function bikes(b: Build, n: number): void {
  const steel = b.pal('#8e9497', 0.35, 0.8), tyre = b.pal('#151617', 0.85), L = n * 0.75;
  b.tube(steel, [[-L / 2, 0, 0], [-L / 2, 0.75, 0], [L / 2, 0.75, 0], [L / 2, 0, 0]], 0.03, { seg: 6 });
  for (let i = 0; i < n; i++) if (i !== 3 || n < 5) {
    const x = -L / 2 + 0.37 + i * 0.75, paint = b.pal(['#2f5d8a', '#a1261f', '#e8e6df', '#2c2f31', '#5d7a3a', '#c7a43a'][i % 6]!, 0.4, 0.3), s = (i % 2 ? 1 : -1) * 0.08;
    b.at([x, 0, s], () => {
      b.lod(0, 36, () => {
        for (const z of [-0.52, 0.52]) b.tube(tyre, circle([0, 0.34, z], 0.33, 18, 'x'), 0.022, { seg: 5, closed: true });
        const B: P3 = [0, 0.34, -0.52], C: P3 = [0, 0.38, 0.02], S: P3 = [0, 0.86, -0.12], Hd: P3 = [0, 0.9, 0.42], F: P3 = [0, 0.34, 0.52];
        b.tube(paint, [B, C, S], 0.02, { seg: 5 }); b.tube(paint, [C, [0, 0.82, 0.38], Hd], 0.022, { seg: 5 }); b.tube(paint, [S, [0, 0.82, 0.38]], 0.018, { seg: 5 }); b.tube(paint, [Hd, F], 0.018, { seg: 5 }); b.tube(paint, [B, S], 0.014, { seg: 4 });
        b.tube(tyre, [[-0.26, 1.0, 0.4], [0.26, 1.0, 0.4]], 0.018, { seg: 5 }); b.box(tyre, [0.12, 0.05, 0.26], [0, 0.93, -0.14]);
        b.box(b.pal('#3a3d40', 0.6, 0.4), [0.3, 0.2, 0.24], [0, 0.88, 0.62]);
      });
      b.ghost(() => b.lod(36, 160, () => { b.box(tyre, [0.04, 0.66, 1.3], [0, 0.34, 0], { skip: 'yY' }); b.box(paint, [0.05, 0.5, 0.9], [0, 0.72, 0]); }));
    }, [0, i % 3 === 1 ? 8 : -5, 0]);
  }
  b.cbox('metal', [L + 0.4, 1.05, 1.4], [0, 0.52, 0]);
}

/** A shelter of steel and slats over two benches back to back, `L` long along x. */
export function canopy(b: Build, L: number): void {
  const steel = b.pal('#2c3134', 0.45, 0.6), wood = b.pal('#8a6a48', 0.75), sail = b.pal('#e4ded0', 0.85), H = 2.9, D = 3;
  for (const x of [-L / 2 + 0.3, 0, L / 2 - 0.3]) { b.box(steel, [0.14, H, 0.14], [x, H / 2, 0], { bevel: 0.02 }); b.box(steel, [0.12, 0.12, D], [x, H, 0], { bevel: 0.02, rot: [-4, 0, 0] }); b.ccyl('metal', 0.1, H, [x, H / 2, 0]); }
  b.box(steel, [L, 0.14, 0.14], [0, H + 0.04, 0]);
  // Slats close together: shade, and a strip of light between them on the paving
  b.shadow(true, () => { for (let i = 0; i < 14; i++) b.box(wood, [L + 0.3, 0.05, 0.11], [0, H + 0.12 + (i - 6.5) * -0.016, (i - 6.5) * 0.21], { skip: 'xX' }); });
  b.quad(sail, [-L / 2, H + 0.3, -D / 2], [L / 2, H + 0.3, -D / 2], [L / 2, H + 0.08, D / 2], [-L / 2, H + 0.08, D / 2]); b.quad(sail, [-L / 2, H + 0.08, D / 2], [L / 2, H + 0.08, D / 2], [L / 2, H + 0.3, -D / 2], [-L / 2, H + 0.3, -D / 2]);
  b.cbox('wood', [L, 0.4, D], [0, H + 0.15, 0]);
  for (const s of [-1, 1]) for (const x of [-L / 4, L / 4]) b.at([x, 0, s * 0.55], () => {
    b.box(wood, [L / 2 - 0.5, 0.05, 0.42], [0, 0.45, 0]); b.box(wood, [L / 2 - 0.5, 0.3, 0.04], [0, 0.72, -0.21], { rot: [-10, 0, 0] });
    for (const u of [-1, 1]) b.box(steel, [0.05, 0.45, 0.4], [u * (L / 4 - 0.4), 0.22, 0]);
    b.cbox('wood', [L / 2 - 0.5, 0.9, 0.5], [0, 0.45, 0]);
  }, [0, s > 0 ? 0 : 180, 0]);
}

/** Folding table of the seed seller: little bags, a tin plate, the price on a card; grain spilled around. */
export function feed(b: Build): void {
  const leg = b.pal('#5c5f61', 0.5, 0.6), top = b.pal('#d7d2c4', 0.6), bag = b.pal('#e9e1c6', 0.8), grain = b.pal('#c8a25a', 0.95), tin = b.pal('#a9adb0', 0.3, 0.8);
  b.box(top, [0.9, 0.04, 0.55], [0, 0.72, 0], { bevel: 0.01 }); for (const x of [-0.4, 0.4]) for (const z of [-0.23, 0.23]) b.box(leg, [0.025, 0.72, 0.025], [x, 0.36, z]);
  b.lod(0, 30, () => {
    for (let i = 0; i < 12; i++) b.box(bag, [0.1, 0.13, 0.07], [-0.3 + (i % 6) * 0.11, 0.8, -0.1 + Math.floor(i / 6) * 0.12], { rot: [0, (i * 37) % 20 - 10, 0] });
    b.cyl(tin, 0.14, 0.03, [0.3, 0.755, 0.1], { seg: 14 }); b.cyl(grain, 0.12, 0.012, [0.3, 0.77, 0.1], { seg: 12 });
    b.plane(b.art('kk_feed_card', 128, 64, (g, W, H) => { g.fillStyle = '#f6f3ea'; g.fillRect(0, 0, W, H); g.fillStyle = '#1f2326'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${H * 0.5}px Arial, sans-serif`; g.fillText('YEM', W / 2, H * 0.52); }), 0.3, 0.15, [0, 0.82, 0.28], [-20, 0, 0]);
    // A stool, and grain thrown on the stones
    b.cyl(leg, 0.17, 0.03, [0, 0.45, -0.75], { seg: 12 }); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; b.tube(leg, [[Math.cos(a) * 0.15, 0, -0.75 + Math.sin(a) * 0.15], [Math.cos(a) * 0.06, 0.44, -0.75 + Math.sin(a) * 0.06]], 0.012, { seg: 4 }); }
    b.shadow(false, () => { for (let i = 0; i < 40; i++) { const a = i * 2.4, r = 0.9 + (i % 7) * 0.32; b.quad(grain, [Math.cos(a) * r, 0.006, 1.2 + Math.sin(a) * r], [Math.cos(a) * r + 0.05, 0.006, 1.2 + Math.sin(a) * r], [Math.cos(a) * r + 0.05, 0.006, 1.2 + Math.sin(a) * r - 0.05], [Math.cos(a) * r, 0.006, 1.2 + Math.sin(a) * r - 0.05]); } });
  });
  b.cbox('metal', [0.9, 0.76, 0.55], [0, 0.38, 0]);
}
