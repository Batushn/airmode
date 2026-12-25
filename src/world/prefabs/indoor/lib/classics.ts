// Scanned furniture from the manifest, placed with the same conventions as the procedural pieces (back at z = 0 and looking to +z, free
// standing pieces centred) and with those pieces as stand-ins as long as a model is missing.
import type { Build, P3 } from '../../urban/lib/build';
import { armchair, chair, coffeeTable, fabric, nightstand, sofa, table } from './furniture';
import { frame, oak, pendant, vase } from './small';

type Names = Record<string, [string, string]>;
export const SOFAS: Names = { modern: ['Modular, fabric', 'Modüler, kumaş'], tufted: ['Tufted leather', 'Kapitone deri'], carved: ['Carved wood', 'Oymalı ahşap'], antique: ['Antique, wide', 'Antika, geniş'] };
export const ARMCHAIRS: Names = { lounge: ['Wooden lounge chair', 'Ahşap dinlenme koltuğu'], leather: ['Black leather', 'Siyah deri'], antique: ['Antique', 'Antika'] };
export const COFFEE: Names = { walnut: ['Walnut with shelf', 'Raflı ceviz'], slim: ['Slim', 'İnce'], turquoise: ['Turquoise antique', 'Turkuaz antika'], plank: ['Long wooden', 'Uzun ahşap'] };
export const CHAIRS: Names = { wood: ['Wooden', 'Ahşap'], shell: ['Moulded shell', 'Kabuk'], leather: ['Brown leather', 'Kahverengi deri'], stool: ['Stool', 'Tabure'], worn: ['Worn stool', 'Eski tabure'], bar: ['Bar stool', 'Bar taburesi'], padded: ['Padded bar stool', 'Döşemeli bar taburesi'] };
/** Scans that turn their back to the wall. */
const wall = (b: Build, id: string, o: Parameters<Build['prop']>[2], stand: () => void, pos: P3 = [0, 0, 0]): void => void b.prop(id, pos, { back: true, c: 'wood', ...o }, stand);

/** Width of the sofa. The models keep their size, so the widest that fits is taken. */
export function sofaOf(b: Build, kind: string, seats: number, cloth: string): number {
  const stand = (): number => sofa(b, Math.min(3, seats), fabric(b, cloth)), scan: Record<string, [string, number]> = { tufted: ['sofa_02', 1.81], carved: ['Sofa_01', 1.57], antique: seats > 2 ? ['sofa_03', 2.73] : ['sofa_02', 1.81] }, s = scan[kind];
  if (!s) return stand();
  wall(b, s[0], { c: 'fabric' }, stand); return s[1];
}
export function armchairOf(b: Build, kind: string, cloth: string): void {
  const id = { leather: 'modern_arm_chair_01', antique: 'ArmChair_01' }[kind]; if (id) wall(b, id, { c: 'fabric' }, () => armchair(b, fabric(b, 'leather'))); else armchair(b, fabric(b, cloth));
}
/** Long side along x; returns the height of the top. */
export function coffeeOf(b: Build, kind: string): number {
  const s = ({ slim: ['modern_coffee_table_01', 90, 0.39], turquoise: ['CoffeeTable_01', 0, 0.523], plank: ['WoodenTable_01', 0, 0.549] } as Record<string, [string, number, number]>)[kind]; if (!s) { coffeeTable(b); return 0.413; }
  let ok = true; b.prop(s[0], [0, 0, 0], { rot: [0, s[1], 0], c: 'wood' }, () => { ok = false; coffeeTable(b); }); b.opening([0, 0.18, 0], [0.8, 0.3]); return ok ? s[2] : 0.413;
}
export function chairOf(b: Build, kind: string, color: string): void {
  const s = ({ leather: ['dining_chair_02', 'wood'], worn: ['wooden_stool_01', 'stool'], padded: ['bar_chair_round_01', 'bar'] } as Record<string, [string, 'wood' | 'stool' | 'bar']>)[kind];
  if (s) b.prop(s[0], [0, 0, 0], { c: 'wood' }, () => chair(b, s[1])); else chair(b, kind as 'wood', color);
}
/** Dining table under a cloth, 2.26 x 1.39 m; returns the height of the top. */
export function clothTable(b: Build): number { let y = 0.877; b.prop('dining_table', [0, 0, 0], { c: 'wood' }, () => { y = 0.74; table(b, 2, 0.95, 0.74, 'oak'); }); return y; }
export const nightstandOf = (b: Build, classic: boolean): number => { let y = 0.54; if (!classic || !b.prop('ClassicNightstand_01', [0, 0, 0], { back: true, c: 'wood', fit: { axis: 1, size: 0.58 } }, () => nightstand(b))) { if (!classic) nightstand(b); } else y = 0.58; return y; };
/** Gilded frame with a painting. */
/** Old picture in a gilded frame. The big one is a print of ours in the same gold. */
export function oldFrame(b: Build, pos: P3, big = false): void {
  if (big) { const gold = b.pal('#8d6a33', 0.38, 0.75); frame(b, 0.92, 0.68, pos, 3, gold); b.at(pos, () => { b.frame(gold, 0.95, 0.71, 0.05, 0.03, [0, 0, 0], { outer: true }); b.frame(gold, 0.86, 0.62, 0.012, 0.034, [0, 0, 0], { outer: true }); }); return; }
  b.prop('fancy_picture_frame_01', [pos[0], pos[1] - 0.23, pos[2] + 0.002], { center: false, cut: 0, cullAt: 25 }, () => frame(b, 0.5, 0.38, pos, 0, oak(b)));
}
export const sideTable = (b: Build): number => { let y = 0.551; b.prop('side_table_01', [0, 0, 0], { c: 'wood' }, () => { y = 0.5; table(b, 0.44, 0.44, 0.5, 'round'); }); return y; };
export const jar = (b: Build, pos: P3, h = 0.4): void => void b.prop('ceramic_vase_01', pos, { fit: { axis: 1, size: h }, cullAt: 25, c: 'concrete' }, () => vase(b, pos, h * 0.7, false));
/** Low sideboard, 2.44 m; top at 0.68 m. */
export function sideboard(b: Build, stand: () => void): boolean { return b.prop('modern_wooden_cabinet', [0, 0.133, 0], { back: true, c: 'wood' }, stand); }
export const oldLamp = (b: Build, h: number, on: number): void => { if (!b.prop('modern_ceiling_lamp_01', [0, h - 0.951, 0], { cullAt: 40 }, () => pendant(b, 'globe', [0, h, 0], 0.34, on, { k: 0.8 }))) return; if (on > 0) b.light({ type: 'point', pos: [0, h - 0.8, 0], color: '#ffdcae', intensity: on * 1.5, range: 8, bake: true }); };
