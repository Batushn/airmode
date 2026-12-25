// Canvas artwork (signs, screens, posters, book spines, plates) packed into shared 2048 px pages.
import * as THREE from 'three';
import type { PrefabContext } from '../../../../core/types';

export type Ctx2D = CanvasRenderingContext2D;
export type AtlasDraw = (g: Ctx2D, w: number, h: number) => void;
const SIZE = 2048, PAD = 6;
interface Page { canvas: HTMLCanvasElement; g: Ctx2D; tex: THREE.CanvasTexture; shelves: { y: number; h: number; x: number }[]; bottom: number }
interface Slot { page: number; rect: [number, number, number, number] }
const pages: Page[] = [];
const slots = new Map<string, Slot>();

function newPage(): Page {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = SIZE;
  const g = canvas.getContext('2d')!; g.fillStyle = '#808080'; g.fillRect(0, 0, SIZE, SIZE);
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  const p: Page = { canvas, g, tex, shelves: [], bottom: 0 };
  pages.push(p); return p;
}

export function atlasSlot(key: string, w: number, h: number, draw: AtlasDraw): Slot {
  const hit = slots.get(key); if (hit) return hit;
  w = Math.min(SIZE - 2 * PAD, Math.round(w)); h = Math.min(SIZE - 2 * PAD, Math.round(h));
  const W = w + 2 * PAD, H = h + 2 * PAD;
  let page = -1, x = 0, y = 0;
  for (let i = 0; i < pages.length && page < 0; i++) {
    const p = pages[i], s = p.shelves.filter((q) => q.h >= H && q.h <= H * 1.4 + 8 && q.x + W <= SIZE).sort((a, b) => a.h - b.h)[0];
    if (s) { page = i; x = s.x; y = s.y; s.x += W; } else if (p.bottom + H <= SIZE) { page = i; x = 0; y = p.bottom; p.shelves.push({ y, h: H, x: W }); p.bottom += H; }
  }
  if (page < 0) { const p = newPage(); page = pages.length - 1; p.shelves.push({ y: 0, h: H, x: W }); p.bottom = H; }
  const p = pages[page], g = p.g, X = x + PAD, Y = y + PAD;
  g.save(); g.beginPath(); g.rect(X, Y, w, h); g.clip(); g.translate(X, Y); g.textBaseline = 'middle'; g.textAlign = 'center'; draw(g, w, h); g.restore();
  // Repeat the border outwards so that mip levels do not mix neighbours.
  g.drawImage(p.canvas, X, Y, w, 1, X, y, w, PAD); g.drawImage(p.canvas, X, Y + h - 1, w, 1, X, Y + h, w, PAD);
  g.drawImage(p.canvas, X, y, 1, H, x, y, PAD, H); g.drawImage(p.canvas, X + w - 1, y, 1, H, X + w, y, PAD, H);
  p.tex.needsUpdate = true;
  const slot: Slot = { page, rect: [(X + 0.5) / SIZE, 1 - (Y + h - 0.5) / SIZE, (X + w - 0.5) / SIZE, 1 - (Y + 0.5) / SIZE] };
  slots.set(key, slot);
  return slot;
}

const mats = new WeakMap<PrefabContext, Map<string, THREE.MeshStandardMaterial>>();
export function atlasMaterial(ctx: PrefabContext, page: number, kind: 'print' | 'glow' | 'gloss' | 'lens'): THREE.MeshStandardMaterial {
  let m = mats.get(ctx); if (!m) { m = new Map(); mats.set(ctx, m); }
  const key = `${page}:${kind}`; let r = m.get(key);
  if (r) return r;
  const t = pages[page].tex;
  r = kind === 'glow' ? new THREE.MeshStandardMaterial({ color: 0x050505, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 2.2, roughness: 0.12 })
    : new THREE.MeshStandardMaterial({ map: t, roughness: kind === 'lens' ? 0.05 : kind === 'gloss' ? 0.18 : 0.62 });
  r.name = `print-${key}`;
  if (ctx.patch) r = ctx.patch(r, { triplanar: false });
  m.set(key, r); return r;
}
export function atlasStats(): { pages: number; slots: number } { return { pages: pages.length, slots: slots.size }; }
/** For the dev page. */
export function atlasCanvas(i: number): HTMLCanvasElement | undefined { return pages[i]?.canvas; }
