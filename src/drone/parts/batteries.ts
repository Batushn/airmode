import type { L10n, Vec3 } from '../../core/types';
import type { BatterySpec } from './design';
import { L, S } from './util';

type Art = Pick<BatterySpec['design'], 'art' | 'base' | 'accent' | 'ink'>;
const KOR: Art = { art: 'bolt', base: '#141416', accent: '#ff5a1f', ink: '#f4f1ea' };
const KOR_PRO: Art = { art: 'bolt', base: '#e9e6df', accent: '#d92b1c', ink: '#17171a' };
const GRID: Art = { art: 'grid', base: '#0f2a3f', accent: '#35d0c0', ink: '#e8f6f5' };
const VOLKAN: Art = { art: 'topo', base: '#3a0f14', accent: '#ffb02e', ink: '#fff4dc' };
const DALGA: Art = { art: 'wave', base: '#1d1b3a', accent: '#e34fa0', ink: '#f7f2ff' };
const BASIC: Art = { art: 'stripe', base: '#20457c', accent: '#f2c230', ink: '#ffffff' };
const ION: Art = { art: 'plain', base: '#24502f', accent: '#b9e34a', ink: '#eef7e4' };

interface Row { id: string; brand: string; name: string; s: number; mah: number; c: number; mass: number; size: Vec3; price: number; chem?: 'lipo' | 'lihv' | 'liion'; q?: number; art: Art; plug?: BatterySpec['design']['plug']; parallel?: number; cell?: '18650' | '21700'; ir?: number; blurb: L10n }
const NOMINAL = { lipo: 3.7, lihv: 3.8, liion: 3.6 };
function pack(r: Row): BatterySpec {
  const chem = r.chem ?? 'lipo';
  // DC resistance falls with capacity and with the honest part of the C rating. 1300 mAh 120C packs measure around 4 mOhm per cell warm, connector share included.
  const r_cell_ohm = +(r.ir ?? 0.62 / (r.mah * Math.sqrt(r.c)) * (r.q ?? 1) * 100).toPrecision(3);
  return {
    id: r.id, kind: 'battery', brand: r.brand, name: r.name, mass_g: r.mass, price_usd: r.price, blurb: r.blurb, cells: r.s, capacity_mah: r.mah, c_rating: r.c, r_cell_ohm, chem, size_mm: r.size,
    design: { ...r.art, plug: r.plug ?? (r.s === 1 ? 'ph2' : r.mah * r.s < 3400 ? 'xt30' : 'xt60'), parallel: r.parallel ?? 1, cell: r.cell },
    specs: [
      [S.cells, `${r.s}S ${(NOMINAL[chem] * r.s).toFixed(1)} V`], [S.capacity, `${r.mah} mAh`], [S.rating, `${r.c}C`], [S.energy, `${(NOMINAL[chem] * r.s * r.mah / 1000).toFixed(1)} Wh`],
      [S.chem, chem === 'lipo' ? 'LiPo' : chem === 'lihv' ? 'LiHV' : 'Li-ion'], [S.ir, `${(r_cell_ohm * 1000).toFixed(1)} mΩ`], [S.size, `${r.size[2]} x ${r.size[0]} x ${r.size[1]} mm`],
    ],
  };
}

export const BATTERIES: BatterySpec[] = [
  // ── 1S / 2S whoops
  pack({ id: 'kor-1s-300', brand: 'Kor', name: 'Mini 300', s: 1, mah: 300, c: 75, mass: 7.8, size: [11.5, 7, 60], price: 5, chem: 'lihv', art: KOR, blurb: L('The standard pack for 65 mm whoops. Buy ten.', '65 mm whoop\'un standart bataryası. On tane al.') }),
  pack({ id: 'gridcell-1s-300', brand: 'Gridcell', name: 'Folded 300', s: 1, mah: 300, c: 100, mass: 7.6, size: [12, 6.5, 62], price: 7, chem: 'lihv', q: 0.85, art: GRID, blurb: L('Tabless cell with less sag at the end of the pack.', 'Son dakikalarda daha az çöken katlamasız hücre.') }),
  pack({ id: 'kor-1s-450', brand: 'Kor', name: 'Mini 450', s: 1, mah: 450, c: 80, mass: 11.6, size: [17, 7, 60], price: 6, chem: 'lihv', art: KOR, blurb: L('Big single cell for 75 mm frames.', '75 mm gövdeler için büyük tek hücre.') }),
  pack({ id: 'kor-1s-550', brand: 'Kor', name: 'Mini 550', s: 1, mah: 550, c: 75, mass: 14.2, size: [18, 8, 62], price: 7, chem: 'lihv', art: KOR, blurb: L('Seven quiet minutes around the flat.', 'Evin içinde yedi sakin dakika.') }),
  pack({ id: 'kor-2s-300', brand: 'Kor', name: 'Mini 2S 300', s: 2, mah: 300, c: 75, mass: 17.5, size: [17, 12, 46], price: 10, chem: 'lihv', art: KOR, blurb: L('Light 2S pack for lively 75 mm whoops.', 'Hareketli 75 mm whoop için hafif 2S.') }),
  pack({ id: 'gridcell-2s-450', brand: 'Gridcell', name: 'Micro 2S 450', s: 2, mah: 450, c: 95, mass: 26, size: [18, 13.5, 58], price: 12, chem: 'lihv', art: GRID, blurb: L('For two inch whoops with a digital camera.', 'Dijital kameralı iki inç whoop için.') }),
  pack({ id: 'gridcell-2s-650', brand: 'Gridcell', name: 'Micro 2S 650', s: 2, mah: 650, c: 95, mass: 37, size: [30, 13, 58], price: 14, chem: 'lihv', art: GRID, blurb: L('Endurance option for small open prop builds.', 'Küçük açık pervaneliler için dayanıklılık seçeneği.') }),
  // ── 3S
  pack({ id: 'gridcell-3s-450', brand: 'Gridcell', name: 'Micro 3S 450', s: 3, mah: 450, c: 95, mass: 42, size: [30, 20, 55], price: 15, art: GRID, blurb: L('Toothpick fuel.', 'Toothpick yakıtı.') }),
  pack({ id: 'gridcell-3s-650', brand: 'Gridcell', name: 'Micro 3S 650', s: 3, mah: 650, c: 95, mass: 56, size: [30, 22, 60], price: 17, art: GRID, blurb: L('Longer flights for 2.5 and 3 inch toothpicks.', '2.5 ve 3 inç toothpick için daha uzun uçuş.') }),
  // ── 4S
  pack({ id: 'gridcell-4s-450', brand: 'Gridcell', name: 'Micro 4S 450', s: 4, mah: 450, c: 95, mass: 55, size: [30, 27, 56], price: 18, art: GRID, blurb: L('Four cells in a matchbox.', 'Kibrit kutusunda dört hücre.') }),
  pack({ id: 'gridcell-4s-650', brand: 'Gridcell', name: 'Micro 4S 650', s: 4, mah: 650, c: 95, mass: 74, size: [30, 29, 65], price: 20, art: GRID, blurb: L('Right between agile and enduring on three inch.', 'Üç inçte çeviklikle süre arasında tam denge.') }),
  pack({ id: 'gridcell-4s-850', brand: 'Gridcell', name: '4S 850', s: 4, mah: 850, c: 95, mass: 99, size: [31, 31, 70], price: 22, plug: 'xt60', art: GRID, blurb: L('The cinewhoop and 3.5 inch all-rounder.', 'Cinewhoop ve 3.5 inçin her işe yarayanı.') }),
  pack({ id: 'kor-4s-1300', brand: 'Kor', name: 'Ember 4S 1300', s: 4, mah: 1300, c: 100, mass: 155, size: [34, 31, 75], price: 27, art: KOR, blurb: L('Honest 4S pack for classic five inch builds.', 'Klasik beş inçler için dürüst 4S.') }),
  pack({ id: 'kor-4s-1500', brand: 'Kor', name: 'Ember 4S 1500', s: 4, mah: 1500, c: 100, mass: 178, size: [35, 34, 75], price: 30, art: KOR, blurb: L('Everyday 4S freestyle, five minutes of flow.', 'Her günlük 4S freestyle, beş dakika akış.') }),
  pack({ id: 'volkan-4s-1550', brand: 'Volkan', name: 'Lav 4S 1550', s: 4, mah: 1550, c: 150, mass: 186, size: [38, 33, 76], price: 38, q: 0.9, art: VOLKAN, blurb: L('For 4S pilots who refuse to call it old.', '4S\'e eski demeyi reddedenlere.') }),
  pack({ id: 'okul-4s-1500', brand: 'Tulpar', name: 'Okul 4S 1500', s: 4, mah: 1500, c: 60, mass: 172, size: [35, 32, 76], price: 19, q: 1.25, art: BASIC, blurb: L('Budget school pack. Nobody cries when it gets a dent.', 'Hesaplı okul bataryası. Ezilince kimse ağlamaz.') }),
  pack({ id: 'okul-4s-2200', brand: 'Tulpar', name: 'Okul 4S 2200', s: 4, mah: 2200, c: 50, mass: 232, size: [34, 37, 106], price: 24, q: 1.2, art: BASIC, blurb: L('Heavy, slow, patient. Twelve minutes of hovering practice.', 'Ağır, yavaş, sabırlı. On iki dakika hover çalışması.') }),
  // ── 5S
  pack({ id: 'kor-5s-1300', brand: 'Kor', name: 'Ember 5S 1300', s: 5, mah: 1300, c: 100, mass: 190, size: [35, 36, 75], price: 33, art: KOR, blurb: L('The forgotten middle child with great manners.', 'Unutulan ortanca kardeş, huyu çok iyi.') }),
  // ── 6S
  pack({ id: 'gridcell-6s-450', brand: 'Gridcell', name: 'Micro 6S 450', s: 6, mah: 450, c: 95, mass: 80, size: [30, 39, 56], price: 25, art: GRID, blurb: L('Ultralight 6S for 3.5 inch.', '3.5 inç için ultra hafif 6S.') }),
  pack({ id: 'gridcell-6s-850', brand: 'Gridcell', name: '6S 850', s: 6, mah: 850, c: 95, mass: 142, size: [31, 46, 70], price: 32, plug: 'xt60', art: GRID, blurb: L('Cinewhoop favourite, also nice on light race quads.', 'Cinewhoop\'ların favorisi, hafif yarışçılara da yakışır.') }),
  pack({ id: 'dalga-6s-1000', brand: 'Dalga', name: 'Sprint 6S 1000', s: 6, mah: 1000, c: 130, mass: 163, size: [33, 41, 72], price: 38, art: DALGA, blurb: L('Two minutes of racing need exactly this much.', 'İki dakikalık yarışa tam bu kadar lazım.') }),
  pack({ id: 'dalga-6s-1100', brand: 'Dalga', name: 'Sprint 6S 1100', s: 6, mah: 1100, c: 150, mass: 180, size: [34, 42, 74], price: 44, q: 0.9, art: DALGA, blurb: L('Race day pack with minimal sag in the last lap.', 'Son turda neredeyse hiç çökmeyen yarış günü bataryası.') }),
  pack({ id: 'dalga-6s-1100-hv', brand: 'Dalga', name: 'Sprint HV 1100', s: 6, mah: 1100, c: 150, mass: 178, size: [34, 41, 74], price: 49, chem: 'lihv', q: 0.9, art: DALGA, blurb: L('4.35 V per cell. The first thirty seconds are unfair.', 'Hücre başına 4.35 V. İlk otuz saniyesi haksız rekabet.') }),
  pack({ id: 'kor-6s-1050', brand: 'Kor', name: 'Ember 6S 1050', s: 6, mah: 1050, c: 100, mass: 172, size: [33, 40, 74], price: 34, art: KOR, blurb: L('Light freestyle pack, quick flips, short sessions.', 'Hafif freestyle bataryası, çabuk flip, kısa seans.') }),
  pack({ id: 'kor-6s-1300', brand: 'Kor', name: 'Ember 6S 1300', s: 6, mah: 1300, c: 120, mass: 208, size: [37, 39, 76], price: 39, art: KOR, blurb: L('The five inch default. Strong, fair priced, easy to find.', 'Beş inçin varsayılanı. Güçlü, fiyatı makul, her yerde var.') }),
  pack({ id: 'kor-6s-1300-pro', brand: 'Kor', name: 'Ember Pro 6S 1300', s: 6, mah: 1300, c: 150, mass: 212, size: [38, 39, 76], price: 48, q: 0.85, art: KOR_PRO, blurb: L('Matched cells for people who watch voltage graphs.', 'Voltaj grafiğine bakanlar için eşlenmiş hücreler.') }),
  pack({ id: 'volkan-6s-1400', brand: 'Volkan', name: 'Lav 6S 1400', s: 6, mah: 1400, c: 150, mass: 224, size: [39, 41, 76], price: 52, q: 0.85, art: VOLKAN, blurb: L('Holds its voltage through the longest punch out.', 'En uzun full gazda bile voltajını tutar.') }),
  pack({ id: 'volkan-6s-1550', brand: 'Volkan', name: 'Lav 6S 1550', s: 6, mah: 1550, c: 130, mass: 248, size: [40, 44, 77], price: 54, art: VOLKAN, blurb: L('More minutes for heavy freestyle rigs.', 'Ağır freestyle setlerine birkaç dakika daha.') }),
  pack({ id: 'kor-6s-1800', brand: 'Kor', name: 'Ember 6S 1800', s: 6, mah: 1800, c: 100, mass: 288, size: [40, 46, 88], price: 56, art: KOR, blurb: L('Six inch freestyle and small lifters.', 'Altı inç freestyle ve küçük taşıyıcılar için.') }),
  pack({ id: 'kor-6s-2200', brand: 'Kor', name: 'Ember 6S 2200', s: 6, mah: 2200, c: 90, mass: 345, size: [42, 48, 106], price: 64, art: KOR, blurb: L('Seven inch mountain surfing pack.', 'Yedi inçle dağ sörfü bataryası.') }),
  pack({ id: 'kor-6s-3300', brand: 'Kor', name: 'Ember 6S 3300', s: 6, mah: 3300, c: 60, mass: 485, size: [44, 48, 136], price: 82, art: KOR, blurb: L('Range with punch left for the climb out.', 'Tırmanış için gücünü saklayan menzil.') }),
  pack({ id: 'volkan-6s-4000', brand: 'Volkan', name: 'Lav 6S 4000', s: 6, mah: 4000, c: 95, mass: 610, size: [46, 58, 135], price: 105, art: VOLKAN, blurb: L('Lifter pack with high burst current.', 'Yüksek anlık akım veren taşıyıcı bataryası.') }),
  pack({ id: 'volkan-6s-5000', brand: 'Volkan', name: 'Lav 6S 5000', s: 6, mah: 5000, c: 95, mass: 745, size: [50, 60, 146], price: 128, plug: 'xt90', art: VOLKAN, blurb: L('For ten inch rigs that have to hold a shot.', 'Kadrajı tutması gereken on inçler için.') }),
  pack({ id: 'kor-6s-8000', brand: 'Kor', name: 'Ember 6S 8000', s: 6, mah: 8000, c: 45, mass: 1090, size: [64, 58, 168], price: 165, plug: 'xt90', art: KOR, blurb: L('A brick. A very useful brick.', 'Tuğla. Ama çok işe yarayan bir tuğla.') }),
  // ── 8S
  pack({ id: 'volkan-8s-1300', brand: 'Volkan', name: 'Lav 8S 1300', s: 8, mah: 1300, c: 150, mass: 278, size: [39, 52, 77], price: 69, art: VOLKAN, blurb: L('Eight cells for people who found 6S boring.', '6S\'ten sıkılanlar için sekiz hücre.') }),
  pack({ id: 'volkan-8s-2200', brand: 'Volkan', name: 'Lav 8S 2200', s: 8, mah: 2200, c: 120, mass: 462, size: [42, 62, 106], price: 98, plug: 'xt90', art: VOLKAN, blurb: L('Punch pack for eight inch monsters.', 'Sekiz inç canavarların yumruk bataryası.') }),
  pack({ id: 'volkan-8s-5000', brand: 'Volkan', name: 'Lav 8S 5000', s: 8, mah: 5000, c: 95, mass: 985, size: [52, 78, 148], price: 172, plug: 'xt90', art: VOLKAN, blurb: L('Heavy lift on thin cables.', 'İnce kabloyla ağır yük.') }),
  // ── Li-ion
  pack({ id: 'uzak-4s1p-3000', brand: 'Uzak', name: 'Ion 4S1P 3000', s: 4, mah: 3000, c: 10, mass: 208, size: [37, 37, 71], price: 34, chem: 'liion', cell: '18650', ir: 0.021, art: ION, plug: 'xt60', blurb: L('Forty minutes on a four inch if you are gentle.', 'Nazik uçarsan dört inçte kırk dakika.') }),
  pack({ id: 'uzak-6s1p-3000', brand: 'Uzak', name: 'Ion 6S1P 3000', s: 6, mah: 3000, c: 10, mass: 306, size: [56, 37, 71], price: 46, chem: 'liion', cell: '18650', ir: 0.021, art: ION, blurb: L('18650 pack for light seven inch explorers.', 'Hafif yedi inç kâşifler için 18650 paketi.') }),
  pack({ id: 'uzak-6s1p-4200', brand: 'Uzak', name: 'Ion 6S1P 4200', s: 6, mah: 4200, c: 10.7, mass: 448, size: [65, 43, 76], price: 62, chem: 'liion', cell: '21700', ir: 0.0125, art: ION, blurb: L('21700 cells, 45 A continuous, the honest long range answer.', '21700 hücreler, 45 A sürekli, uzun menzilin dürüst cevabı.') }),
  pack({ id: 'uzak-6s2p-6000', brand: 'Uzak', name: 'Ion 6S2P 6000', s: 6, mah: 6000, c: 10, mass: 604, size: [56, 37, 139], price: 84, chem: 'liion', cell: '18650', parallel: 2, ir: 0.0102, art: ION, blurb: L('Twelve cells, half an hour of ridge line, still willing to roll.', 'On iki hücre, yarım saat sırt uçuşu, hâlâ roll atmaya istekli.') }),
  pack({ id: 'uzak-6s2p-8400', brand: 'Uzak', name: 'Ion 6S2P 8400', s: 6, mah: 8400, c: 10.7, mass: 890, size: [65, 43, 148], price: 118, chem: 'liion', cell: '21700', parallel: 2, ir: 0.0063, art: ION, blurb: L('Goes out for lunch and is back for dinner.', 'Öğle yemeğine çıkar, akşam yemeğine döner.') }),
];
