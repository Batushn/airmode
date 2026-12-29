// Office blocks north of the square, of two decades so that they never read as the same window grid twice: a slab of the sixties with ribbon windows
// between light concrete bands, and a tower of the eighties with stone piers and windows in pairs. Glass, blinds and the dirt under the sills change from
// window to window, as forty years of repairs leave them; shops behind dark stone on the ground floor; water tanks, plant and aerials on the roof.
// The shop boards name trades, never a firm.
import * as THREE from 'three';
import type { Build, P3, Surf } from '../../world/prefabs/urban/lib/build';
import { flatRoof } from '../../world/prefabs/urban/buildings';
import { acUnit, antenna, dish, type Hole, vent, wall, type WinStyle, windowUnit } from '../../world/prefabs/urban/lib/facade';
import { Windows } from '../../world/prefabs/urban/lib/glass';

export type SlabStyle = 'ribbon' | 'piers';
const FACES = (W: number, D: number): { w: number; at: P3; rot: number }[] => [{ w: W, at: [0, 0, D / 2], rot: 0 }, { w: D, at: [W / 2, 0, 0], rot: 90 }, { w: W, at: [0, 0, -D / 2], rot: 180 }, { w: D, at: [-W / 2, 0, 0], rot: -90 }];
const TRADES = ['ECZANE', 'BÜFE', 'KIRTASİYE', 'OPTİK', 'DÖVİZ', 'TERZİ', 'KUAFÖR', 'FIRIN', 'SAATÇİ', 'LOKANTA', 'NOTER', 'KUYUMCU'];
const BOARDS = ['#1f5f4a', '#8c1d22', '#1d3f6e', '#2b2b2b', '#a86a1c', '#5a2a5e'];
const AWNINGS = ['#8c1d22', '#1f5f4a', '#d8cfb8', '#1d3f6e'];
/** Clear, green, bronze and mirrored panes side by side, with the reflectance each kind of glass has. */
const GLASS: [tint: string, f0: number][] = [['#c9d6d4', 0.1], ['#b9cfc6', 0.15], ['#cdbfa6', 0.22], ['#a9bccb', 0.32], ['#d4d8d8', 0.08], ['#c4cfd2', 0.18]];
/** Every block throws its shadow as one box: the shadow map does not show reveals, frames and roof plant, and the town has many such blocks. */
const CASTER = new THREE.MeshBasicMaterial();
const hash = (a: number, b: number, c: number): number => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v); };

/** `n` floors, `bx` bays of 3 m along the front, `bz` along the sides: the same footprint as the office block of the library. */
export function slab(b: Build, n: number, bx: number, bz: number, style: SlabStyle, color: string, seed: number): void {
  b.noScans = true;
  const bay = 3, fh = 3.6, g = 4.6, W = bx * bay + 0.6, D = bz * bay + 0.6, H = g + (n - 1) * fh, rib = style === 'ribbon', sill = rib ? 1.05 : 0.95;
  // Ribbon: light bands, a grey-brown wall between the windows. Piers: warm stone, dark panels under the windows.
  const clad = b.tex(rib ? 'concrete_wall_001' : 'beige_wall_001', { tint: rib ? '#aaa59b' : color }), band = b.tex('concrete_wall_001', { tint: rib ? color : '#a39888' });
  const reveal = b.tex(rib ? 'concrete_wall_001' : 'beige_wall_001', { tint: rib ? '#7d7970' : '#9d9282' }), granite = b.pal('#3a3531', 0.3, 0.05), fascia = b.pal('#2c2a28', 0.5, 0.1);
  const dark = b.pal('#2a2e30', 0.45, 0.4), metal = b.pal('#8f9598', 0.4, 0.8), r = b.rng;
  // Dirt runs down from every sill, unevenly from bay to bay; splashes at the foot, soot under the parapet
  b.wear = (x, y, z) => {
    const t = (((y - g) % fh) + fh) % fh, k = hash(Math.round(x / bay), Math.round(z / bay), Math.floor((y - g) / fh) + seed);
    const under = y > g + 0.5 ? Math.max(0, 1 - Math.abs(t - sill) / 1.15) * (0.25 + 0.75 * k) : 0;
    return [0.85 * Math.exp(-Math.max(0, y) / 0.55) + 0.55 * Math.exp(-Math.max(0, H - y) / 0.9) + 0.9 * under, 0];
  };
  // Near: frames, sills, blinds, plant and shop signs. Middle: the same deep reveals with bare glass. Far: flat walls.
  const build = (lod: 0 | 1 | 2): void => {
    const flat = lod === 2, win = new Windows(b), ws: WinStyle = { frame: rib ? '#2f3335' : '#5b4f44', frameSurf: dark, sill: lod ? undefined : metal, depth: rib ? 0.16 : 0.3, panes: rib ? [1, 2] : [2, 1], kind: 'office' };
    FACES(W, D).forEach((f, side) => b.at(f.at, () => {
      const cols = side % 2 ? bz : bx, holes: Hole[] = [], low: Hole[] = [];
      for (let c = 0; c < cols; c++) {
        const x = (c - (cols - 1) / 2) * bay;
        low.push({ x, y: 0.15, w: 2.5, h: 3.2 });
        for (let fl = 1; fl < n; fl++) {
          const y = g + (fl - 1) * fh + sill;
          if (rib) for (const u of [-0.75, 0.75]) holes.push({ x: x + u, y, w: 1.38, h: 2.1 });
          else for (const u of [-0.66, 0.66]) holes.push({ x: x + u, y, w: 0.98, h: fl === n - 1 ? 2.3 : 1.75 });
        }
      }
      wall(b, clad, f.w, H + 1 - g, holes, { depth: flat ? 0 : ws.depth, reveal, y0: g, cuts: [H] });
      wall(b, granite, f.w, g, low, { depth: flat ? 0 : 0.42, cuts: [3.6] });
      // Windows: glass, blinds and an odd air conditioner differ from one to the next
      for (const q of holes) {
        const k = hash(q.x + side * 61, q.y, seed), [tint, f0] = GLASS[Math.floor(k * GLASS.length)]!, kb = hash(q.x, q.y + side, seed + 7);
        const look = { tint, f0, blind: kb > 0.7 ? 0.25 + (kb - 0.7) * 2.4 : 0, curtain: kb < 0.12 ? 0.6 : 0, seed: k, wobble: 0.6 };
        if (lod === 1) win.add(q.w, q.h, [q.x, q.y + q.h / 2, -ws.depth + 0.03], 0, { frame: ws.frame, panes: ws.panes, kind: ws.kind, ...look }); else windowUnit(b, win, q, ws, flat ? 1 : 0, look);
        if (!lod && hash(q.x - side, q.y * 3, seed + 3) < (rib ? 0.1 : 0.14)) acUnit(b, [q.x + (k > 0.5 ? 0.25 : -0.25), q.y - (rib ? 0.95 : 0.9), 0.02], [0, 0, 0], 1);
      }
      if (rib) for (let fl = 1; fl < n; fl++) for (let c = 0; c < cols; c++) { const y = g + (fl - 1) * fh; b.box(band, [bay + (c === 0 || c === cols - 1 ? 0.3 : 0), sill, 0.1], [(c - (cols - 1) / 2) * bay + (c === 0 ? -0.15 : c === cols - 1 ? 0.15 : 0), y + sill / 2, 0.05], { skip: c === 0 ? 'zX' : c === cols - 1 ? 'zx' : 'zxX' }); }
      else {
        for (let c = 0; c <= cols; c++) b.box(clad, [0.46, H - g + 0.7, 0.3], [(c - cols / 2) * bay, g + (H - g + 0.7) / 2, 0.15], { skip: 'z', bevel: lod ? 0 : 0.02 });
        for (let fl = 1; fl < n; fl++) for (let c = 0; c < cols; c++) { const x = (c - (cols - 1) / 2) * bay, y = g + (fl - 1) * fh; b.quad(band, [x - 1.27, y + 0.1, 0.004], [x + 1.27, y + 0.1, 0.004], [x + 1.27, y + sill - 0.05, 0.004], [x - 1.27, y + sill - 0.05, 0.004]); }
        b.box(band, [f.w + 0.6, 0.7, 0.5], [0, H + 0.75, 0.2], { skip: 'z', bevel: lod ? 0 : 0.03 });
      }
      // Ground floor: shop windows, the board above each, a door every fourth bay
      b.box(fascia, [f.w + 0.2, 0.18, 0.5], [0, 3.62, 0.22], { skip: 'z' }); b.box(band, [f.w + 0.3, 0.5, 0.36], [0, g - 0.05, 0.14], { skip: 'z', bevel: lod ? 0 : 0.02 });
      low.forEach((q, c) => {
        const k = hash(q.x + side * 13, seed, 5), door = (c + side) % 4 === 1;
        win.add(q.w, q.h - 0.2, [q.x, q.y + (q.h - 0.2) / 2, flat ? -0.01 : -0.38], 0, { panes: door ? [2, 1] : [3, 1], frame: '#1e2224', kind: door ? 'office' : 'shop', tint: '#cfd8d6', f0: 0.12, seed: k, room: { size: [q.w + 1, 3.4, 6], at: [(q.w + 1) / 2, 1.7] }, wobble: 0.2, blind: !door && k > 0.86 ? 0.55 : 0 });
      });
      low.forEach((q, c) => {
        const k = hash(q.x + side * 13, seed, 5); if (k >= 0.75) return;
        const word = TRADES[Math.floor(k * 97) % TRADES.length]!, board = BOARDS[Math.floor(k * 8) % BOARDS.length]!;
        if (lod) b.quad(b.pal(board, 0.6), [q.x - q.w / 2, 3.78, 0.01], [q.x + q.w / 2, 3.78, 0.01], [q.x + q.w / 2, 4.3, 0.01], [q.x - q.w / 2, 4.3, 0.01]);
        else b.plane(b.art(`kk_trade_${word}_${board}`, 512, 96, (c2, w, h) => { c2.fillStyle = board; c2.fillRect(0, 0, w, h); c2.fillStyle = '#f3eee2'; c2.textAlign = 'center'; c2.textBaseline = 'middle'; c2.font = `600 ${h * 0.56}px Arial, sans-serif`; c2.fillText(word, w / 2, h * 0.54); }), q.w, q.w * 0.19, [q.x, 4.04, 0.02]);
        // Awnings on the sunny side, some rolled in
        if (!flat && (c + seed) % 3 === 0) { const a = b.pal(AWNINGS[(c + side) % 4]!, 0.85), out = k < 0.3 ? 0.35 : 1.3; b.shadow(out > 1, () => { b.quad(a, [q.x - q.w / 2, 3.52, 0.05], [q.x + q.w / 2, 3.52, 0.05], [q.x + q.w / 2, 3.52 - out * 0.45, out], [q.x - q.w / 2, 3.52 - out * 0.45, out]); b.quad(a, [q.x + q.w / 2, 3.52 - out * 0.45, out], [q.x - q.w / 2, 3.52 - out * 0.45, out], [q.x - q.w / 2, 3.3 - out * 0.45, out], [q.x + q.w / 2, 3.3 - out * 0.45, out]); }); }
      });
    }, [0, f.rot, 0]));
    win.flush(); flatRoof(b, W, D, H, clad, { parapet: rib ? 1.0 : 1.4, lod: lod ? 1 : 0 });
  };
  b.shadow(false, () => { b.lod(0, 30, () => build(0)); b.ghost(() => { b.lod(30, 95, () => build(1)); b.lod(95, 1e9, () => build(2)); }); });
  b.wear = undefined;
  b.shadow(false, () => roof(b, W, D, H + 0.02, clad, seed, r));
  const top = H + (rib ? 1.0 : 1.4);
  b.part({ geometry: new THREE.BoxGeometry(W, top, D).translate(0, top / 2, 0), material: CASTER, shadowOnly: true, castShadow: true });
  b.cbox('concrete', [W, H, D], [0, H / 2, 0]);
}

/** What stands on a roof in İzmir: the lift room, a row of water tanks, solar heaters, aerials, dishes, the cooling of the offices. */
function roof(b: Build, W: number, D: number, y: number, s: Surf, seed: number, r: () => number): void {
  const tank = b.pal(seed % 2 ? '#d9d6cd' : '#3f6f99', 0.55), white = b.pal('#e4e2dc', 0.4), panel = b.pal('#1d2a3a', 0.15, 0.3), steel = b.pal('#7d8285', 0.45, 0.7), lift = W * 0.16;
  b.box(s, [lift, 3, D * 0.5], [-W * 0.2, y + 1.5, 0], { skip: 'y', c: 'concrete' }); b.box(steel, [lift + 0.3, 0.12, D * 0.5 + 0.3], [-W * 0.2, y + 3.06, 0]);
  b.box(b.pal('#8d9294', 0.5, 0.5), [W * 0.14, 2.2, D * 0.36], [W * 0.18, y + 1.1, -D * 0.12], { c: 'metal' });
  b.lod(0, 260, () => {
    for (let i = 0; i < 5; i++) { const x = -W * 0.38 + i * 1.7, z = D * 0.26; b.cyl(tank, 0.62, 1.5, [x, y + 0.95, z], { seg: 12 }); b.box(steel, [1.3, 0.2, 1.3], [x, y + 0.1, z]); }
    for (let i = 0; i < 4; i++) { const x = W * 0.05 + i * 2.3, z = D * 0.28; b.box(panel, [2, 0.06, 1.1], [x, y + 0.75, z], { rot: [-38, 0, 0] }); b.cyl(white, 0.24, 2, [x, y + 1.28, z - 0.55], { rot: [0, 0, 90], seg: 10 }); b.box(steel, [0.06, 0.9, 0.06], [x - 0.9, y + 0.45, z - 0.4]); b.box(steel, [0.06, 0.9, 0.06], [x + 0.9, y + 0.45, z - 0.4]); }
    for (let i = 0; i < 6; i++) acUnit(b, [W * 0.3 - i * 0.95, y, -D * 0.36], [0, 180, 0], 1);
    vent(b, [W * 0.4, y, D * 0.05], 'box', 1); vent(b, [-W * 0.05, y, -D * 0.2], 'mushroom', 1);
    antenna(b, [-W * 0.2, y + 3.1, D * 0.1], 2.6); antenna(b, [W * 0.34, y, D * 0.3], 2.2 + r()); dish(b, [W * 0.42, y, -D * 0.05], 200, 0.45); dish(b, [-W * 0.42, y, -D * 0.25], 160, 0.4);
  });
  b.cbox('concrete', [lift, 3, D * 0.5], [-W * 0.2, y + 1.5, 0]);
}
