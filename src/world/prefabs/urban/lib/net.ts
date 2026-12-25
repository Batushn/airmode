// Wire mesh, sports nets and climbing nets: blended textures, because the average opacity of the mip levels keeps a net visible at any
// distance, while an alpha test makes it flicker and vanish.
import * as THREE from 'three';
import type { PrefabContext } from '../../../../core/types';
import type { Build, Surf } from './build';

export type NetKind = 'chain' | 'square' | 'rope' | 'panel';
/** Pattern size in metres, wire width as a share of it, colour. */
const KINDS: Record<NetKind, { size: number; wire: number; color: string; diamond: boolean; rough: number; metal: number }> = {
  chain: { size: 0.11, wire: 0.038, color: '#9aa1a3', diamond: true, rough: 0.45, metal: 0.7 },
  square: { size: 0.12, wire: 0.05, color: '#e6e6e0', diamond: false, rough: 0.8, metal: 0 },
  rope: { size: 0.24, wire: 0.075, color: '#2f5d9e', diamond: false, rough: 0.8, metal: 0 },
  panel: { size: 0.1, wire: 0.06, color: '#3d6b4c', diamond: false, rough: 0.5, metal: 0.2 },
};
const textures = new Map<NetKind, THREE.CanvasTexture>();
function texture(kind: NetKind): THREE.CanvasTexture {
  let t = textures.get(kind);
  if (t) return t;
  const k = KINDS[kind], S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!, w = k.wire * S * (k.diamond ? 0.8 : 1); g.fillStyle = '#ffffff'; g.lineCap = 'butt'; g.strokeStyle = '#ffffff'; g.lineWidth = w;
  const line = (a: number, b: number, x: number, y: number): void => { g.beginPath(); g.moveTo(a, b); g.lineTo(x, y); g.stroke(); };
  if (k.diamond) for (const o of [-S, 0, S]) { line(o - S, -S, o + 2 * S, 2 * S); line(o + 2 * S, -S, o - S, 2 * S); } else { g.fillRect(0, S / 2 - w / 2, S, w); g.fillRect(S / 2 - w / 2, 0, w, S); }
  // white everywhere, the drawing only sets the opacity: no dark seams in the mip levels
  const d = g.getImageData(0, 0, S, S); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; } g.putImageData(d, 0, 0);
  t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.premultiplyAlpha = false;
  t.repeat.setScalar(1 / k.size); textures.set(kind, t);
  return t;
}
const cache = new WeakMap<PrefabContext, Map<NetKind, THREE.MeshStandardMaterial>>();
/** Surface with UVs in metres; use it inside `b.shadow(false, ...)`, the shadow of a net is finer than the shadow map. */
export function netSurf(b: Build, kind: NetKind): Surf {
  let m = cache.get(b.ctx); if (!m) { m = new Map(); cache.set(b.ctx, m); }
  let r = m.get(kind);
  if (!r && !b.dry) {
    const k = KINDS[kind];
    r = new THREE.MeshStandardMaterial({ map: texture(kind), color: k.color, roughness: k.rough, metalness: k.metal, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    r.name = `net-${kind}`; if (b.ctx.patch) r = b.ctx.patch(r, { triplanar: false }); m.set(kind, r);
  }
  return b.custom(`net-${kind}`, r ?? new THREE.MeshStandardMaterial(), 'm');
}
