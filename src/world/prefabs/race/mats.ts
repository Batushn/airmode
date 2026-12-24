// Surfaces of the race equipment. Neutral scuff and dirt maps are shared, colours come from the materials.
import * as THREE from 'three';
import type { PrefabContext } from '../../../core/types';
import { canvasTexture, custom, foamNormal, normalTexture, text, tileNoise } from './print';

const rand = (seed: number) => { let a = seed; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; };

/** Used surface: faint blotches, scratches and stains, tiles in both directions. `level` is the clean value. */
function scuffs(key: string, data: boolean, level: number, dark: number, scratch: string): THREE.Texture {
  return canvasTexture(key, 512, 512, 1, 1, (c) => {
    const g = (v: number) => Math.round(v * 255);
    c.fillStyle = `rgb(${g(level)},${g(level)},${g(level)})`;
    c.fillRect(0, 0, 1, 1);
    const r = rand(91);
    const blob = (x: number, y: number, s: number, col: string) => {
      for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) {
        const q = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, s);
        q.addColorStop(0, col); q.addColorStop(1, col.replace(/[\d.]+\)$/, '0)'));
        c.fillStyle = q; c.fillRect(x + dx - s, y + dy - s, 2 * s, 2 * s);
      }
    };
    for (let i = 0; i < 40; i++) blob(r(), r(), 0.05 + r() * 0.2, r() > 0.45 ? `rgba(60,50,40,${dark * (0.3 + r() * 0.7)})` : `rgba(255,255,255,${dark * 0.5 * r()})`);
    c.strokeStyle = scratch;
    for (let i = 0; i < 90; i++) {
      const x = r(), y = r(), l = 0.01 + r() * r() * 0.22, a = r() * 7;
      c.lineWidth = 0.0006 + r() * 0.0016;
      c.globalAlpha = 0.15 + r() * 0.5;
      for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) { c.beginPath(); c.moveTo(x + dx, y + dy); c.lineTo(x + dx + Math.cos(a) * l, y + dy + Math.sin(a) * l); c.stroke(); }
    }
    c.globalAlpha = 1;
    for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(58,48,36,${dark * 2 * r()})`; c.beginPath(); c.arc(r(), r(), 0.0008 + r() * r() * 0.004, 0, 7); c.fill(); }
  }, { data, repeat: true });
}
const wearMap = () => scuffs('scuffs', false, 0.93, 0.16, 'rgba(70,64,58,0.55)');
const wearRough = () => scuffs('scuffs-r', true, 0.72, 0.28, 'rgba(235,235,235,0.9)');

/** Painted or moulded surface with scuffs. UVs are metres on boxes and along pipes. */
export const coat = (ctx: PrefabContext, color: string, o: { rough?: number; metal?: number; repeat?: number; double?: boolean } = {}): THREE.MeshStandardMaterial =>
  custom(ctx, `coat ${color} ${o.rough ?? 0.5} ${o.metal ?? 0} ${o.repeat ?? 1} ${o.double ?? false}`, () => {
    const map = wearMap(), rough = wearRough();
    const f = (t: THREE.Texture) => { if (!o.repeat || o.repeat === 1) return t; const q = t.clone(); q.repeat.setScalar(o.repeat); return q; };
    return new THREE.MeshStandardMaterial({ color, map: f(map), roughnessMap: f(rough), roughness: Math.min(1, (o.rough ?? 0.5) * 1.35), metalness: o.metal ?? 0, side: o.double ? THREE.DoubleSide : THREE.FrontSide });
  });

/** White water pipe with its print line. u = metres along the pipe, v = around. */
export const pvc = (ctx: PrefabContext): THREE.MeshStandardMaterial => custom(ctx, 'pvc', () => new THREE.MeshStandardMaterial({
  map: canvasTexture('pvc', 1024, 128, 1, 0.105, (c) => {
    c.fillStyle = '#e4e2da'; c.fillRect(0, 0, 1, 0.105);
    const r = rand(17);
    for (let i = 0; i < 60; i++) { c.fillStyle = r() > 0.5 ? `rgba(112,98,78,${0.05 + r() * 0.09})` : `rgba(255,255,252,${0.2 * r()})`; const w = 0.02 + r() * 0.2; const x = r(), y = r() * 0.105; c.fillRect(x, y, w, 0.002 + r() * 0.012); c.fillRect(x - 1, y, w, 0.002 + r() * 0.012); }
    c.strokeStyle = 'rgba(74,66,58,0.35)';
    for (let i = 0; i < 40; i++) { c.lineWidth = 0.0004 + r() * 0.0008; const x = r(), y = r() * 0.105; c.beginPath(); c.moveTo(x, y); c.lineTo(x + r() * 0.08, y + (r() - 0.5) * 0.01); c.stroke(); }
    c.fillStyle = c.strokeStyle = 'rgba(54,66,92,0.75)';
    text(c, 'PVC-U 33X3.4 PN12 WATER PIPE  04/26', 0.08, 0.05, 0.0075, { weight: 0.9 });
  }, { repeat: true }), roughness: 0.42, metalness: 0,
}));

export const foam = (ctx: PrefabContext, color: string): THREE.MeshStandardMaterial => custom(ctx, `foam ${color}`, () => {
  const n = foamNormal().clone(); n.repeat.set(9, 3);
  const m = wearMap().clone(); m.repeat.set(1.7, 0.6);
  return new THREE.MeshStandardMaterial({ color, map: m, normalMap: n, normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.94, metalness: 0 });
});

const brushed = () => normalTexture('brushed', 128, (x, y) => tileNoise(x, y, 3, 1) * 0.4 + tileNoise(x, y * 1, 64, 2) * 0.3, 0.004);
/** Mill-finish aluminium, stained by weather and hands. */
export const alu = (ctx: PrefabContext): THREE.MeshStandardMaterial => custom(ctx, 'alu', () => new THREE.MeshStandardMaterial({ color: '#b4b8bc', map: wearMap(), roughnessMap: wearRough(), normalMap: brushed(), roughness: 0.62, metalness: 0.92 }));
export const steel = (ctx: PrefabContext): THREE.MeshStandardMaterial => custom(ctx, 'steel', () => new THREE.MeshStandardMaterial({ color: '#8e9296', map: wearMap(), roughnessMap: wearRough(), normalMap: brushed(), roughness: 0.78, metalness: 0.85 }));
export const rubber = (ctx: PrefabContext): THREE.MeshStandardMaterial => coat(ctx, '#1c1c1d', { rough: 0.78, repeat: 2 });
export const canvasCloth = (ctx: PrefabContext, color: string): THREE.MeshStandardMaterial => custom(ctx, `canvas ${color}`, () => {
  const m = wearMap().clone(); m.repeat.setScalar(1.4);
  const n = normalTexture('weave', 128, (x, y) => Math.max(Math.abs(Math.sin(x * Math.PI * 32)), Math.abs(Math.sin(y * Math.PI * 32))) * 0.5 + tileNoise(x, y, 6, 8), 0.02).clone();
  n.repeat.setScalar(5);
  return new THREE.MeshStandardMaterial({ color, map: m, normalMap: n, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.93, side: THREE.DoubleSide });
}, { wind: true });
