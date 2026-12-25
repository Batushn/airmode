import type { L10n } from '../../core/types';
import type { MotorSpec } from './design';
import { L, S } from './util';

/** Outer sizes in mm of a motor from its stator code, measured on common products: 0802 -> 10.5 x 8, 2207 -> 27.5 x 19, 3115 -> 37.5 x 31. */
export function motorSize(stator: string): { d: number; h: number; od: number; height: number; shaft: number } {
  const d = parseInt(stator.slice(0, 2), 10), h = parseFloat(stator.slice(2));
  return { d, h, od: d + 2.4 + 0.135 * d, height: h * 1.05 + 2.5 + 0.42 * d, shaft: d < 10 ? 1 : d < 13 ? 1.5 : d < 18 ? 2 : 5 };
}

// R * KV^2 is a constant of the stator (copper volume and fill). Points come from published data: 2207 1950KV 55 mOhm, 1404 3800KV 195 mOhm, 2806.5 1300KV 65 mOhm, 3115 900KV 42 mOhm, 1002 22000KV 120 mOhm.
// The few thick turns of 4S windings fill the slots worse: 2207 2550KV 43 mOhm, 2306 2400KV 45 mOhm (factor q).
const RK: Record<string, number> = {
  '0702': 1.12e8, '0802': 7.0e7, '1002': 5.0e7, '1102': 2.35e7, '1103': 1.3e7, '1104': 9.6e6, '1106': 6.1e6, '1202.5': 1.15e7, '1204': 5.0e6, '1303.5': 4.5e6, '1404': 2.82e6, '1408': 1.45e6, '1505': 1.75e6, '1507': 1.2e6,
  '1804': 1.15e6, '2004': 7.9e5, '2203.5': 4.3e5, '2205': 3.05e5, '2207': 2.09e5, '2207.5': 1.95e5, '2208': 1.86e5, '2306': 2.12e5, '2306.5': 1.98e5, '2405': 2.2e5, '2407': 1.75e5, '2506': 1.65e5, '2507': 1.42e5, '2806.5': 1.1e5, '2807': 1.0e5, '2809': 7.6e4, '2812': 5.4e4, '3110': 4.6e4, '3115': 3.4e4,
};

type Design = MotorSpec['design'];
interface Row { brand: string; name: string; stator: string; kv: number; mass: number; i0: number; i0v?: number; imax: number; cells: [number, number]; price: number; q?: number; mount?: number; look: Partial<Design>; blurb: L10n }
function motor(r: Row): MotorSpec {
  const { d, od } = motorSize(r.stator);
  const small = d < 14;
  const mount = r.mount ?? (d <= 9 ? 6.6 : d < 14 ? 9 : d < 20 ? 12 : d < 25 ? 16 : d < 30 ? 19 : 25);
  const r_ohm = +(RK[r.stator] / (r.kv * r.kv) * (r.q ?? 1)).toPrecision(3);
  // Bell with magnets close to the outer radius. A dissected 2208 of 36.5 g had 1.92e-6 kg m2 (arXiv 2610.08177).
  const rotor_inertia = +(0.38 * r.mass * 1e-3 * (od * 0.43e-3) ** 2).toPrecision(3);
  const i0_v = r.i0v ?? 10;
  return {
    id: `${r.brand.toLowerCase()}-${r.stator}-${r.kv}`.replace(/[^a-z0-9.-]+/g, '-').replace('.', '_'),
    kind: 'motor', brand: r.brand, name: r.name, mass_g: r.mass, price_usd: r.price, blurb: r.blurb, stator: r.stator, kv: r.kv, r_ohm, i0_a: r.i0, i0_v, i_max_a: r.imax,
    poles: d < 20 ? 12 : 14, rotor_inertia, cells: r.cells, mount_mm: mount,
    design: { bell: small ? 'unibell' : 'spoke', spokes: small ? 3 : 6, bell_color: '#1b1c20', base_color: '#22242a', copper: '#b4622d', mount: d < 13 ? 'press' : d < 20 ? 'tmount' : 'nut', ...r.look },
    specs: [
      [S.stator, r.stator], [S.kv, `${r.kv}`], [S.cells, r.cells[0] === r.cells[1] ? `${r.cells[0]}S` : `${r.cells[0]}-${r.cells[1]}S`], [S.res, `${Math.round(r_ohm * 1000)} mΩ`],
      [S.peak, `${r.imax} A`], [S.idle, `${r.i0} A @ ${i0_v} V`], [S.mount, `${mount} mm`],
    ],
  };
}

// No-load currents of the whoop motors: iron and bearings eat a third of the power in a hover, thrust per ampere of maker's tables asks for it (0802 25000KV: 0.45 A at 2 V).
export const MOTORS: MotorSpec[] = [
  // ── Whoop and micro
  motor({ brand: 'Pirpir', name: '0702 Race', stator: '0702', kv: 27000, mass: 1.45, i0: 0.9, i0v: 4, imax: 4.5, cells: [1, 1], price: 11, look: { bell_color: '#6b4fa8' }, blurb: L('The lightest way to turn a 31 mm prop. Runs hot, runs fast.', '31 mm pervane çevirmenin en hafif yolu. Isınır ama uçar.') }),
  motor({ brand: 'Pirpir', name: '0702 Cruise', stator: '0702', kv: 23000, mass: 1.5, i0: 0.72, i0v: 4, imax: 3.8, cells: [1, 1], price: 10, look: { bell_color: '#2f6f8f' }, blurb: L('Calmer winding for longer packs in small rooms.', 'Küçük odalarda daha uzun batarya için sakin sargı.') }),
  motor({ brand: 'Pirpir', name: '0802 Sparrow', stator: '0802', kv: 19000, mass: 1.75, i0: 0.66, i0v: 4, imax: 4.6, cells: [1, 1], price: 10, look: { bell_color: '#1c1d20' }, blurb: L('The benchmark whoop motor. If you do not know what to buy, buy this one.', 'Whoop motorlarının ölçütü. Ne alacağını bilmiyorsan bunu al.') }),
  motor({ brand: 'Pirpir', name: '0802 Hornet', stator: '0802', kv: 25000, mass: 1.75, i0: 0.95, i0v: 4, imax: 6.5, cells: [1, 1], price: 11, look: { bell_color: '#b02a30' }, blurb: L('Race winding that empties a 300 mAh pack in under three minutes.', '300 mAh bataryayı üç dakikadan önce bitiren yarış sargısı.') }),
  motor({ brand: 'Pirpir', name: '0802 Twin', stator: '0802', kv: 12500, mass: 1.9, i0: 0.48, i0v: 8, imax: 4.4, cells: [2, 2], price: 11, look: { bell_color: '#355d3a' }, blurb: L('Two cell version for 65 mm frames that want more top end.', '65 mm gövdeden daha çok son hız isteyenler için 2S sürümü.') }),
  motor({ brand: 'Ferrox', name: 'Mini 1002', stator: '1002', kv: 14300, mass: 2.6, i0: 0.85, i0v: 8, imax: 6, cells: [2, 2], price: 12, look: { bell_color: '#c0762b' }, blurb: L('Smooth 2S motor for 75 mm rings and 40 mm props.', '75 mm halka ve 40 mm pervane için yumuşak 2S motor.') }),
  motor({ brand: 'Ferrox', name: 'Mini 1102', stator: '1102', kv: 22000, mass: 2.75, i0: 1.3, i0v: 4, imax: 9, cells: [1, 1], price: 12, look: { bell_color: '#c0762b' }, blurb: L('Big torque on a single cell. Give it a pack with a good plug.', 'Tek hücrede yüksek tork. İyi fişli bir batarya ister.') }),
  motor({ brand: 'Ferrox', name: 'Mini 1103', stator: '1103', kv: 11000, mass: 3.8, i0: 0.85, i0v: 8, imax: 8.5, cells: [2, 2], price: 12, look: { bell_color: '#c0762b' }, blurb: L('The usual pick for 2S two inch builds.', '2S iki inç kurulumların bilinen tercihi.') }),
  motor({ brand: 'Ferrox', name: 'Mini 1103', stator: '1103', kv: 8000, mass: 3.8, i0: 0.7, i0v: 10, imax: 8, cells: [2, 3], price: 12, look: { bell_color: '#8c8f96' }, blurb: L('Three cell winding, happiest on light two inch props.', '3S sargısı, hafif iki inç pervaneyi sever.') }),
  motor({ brand: 'Halcyon', name: 'Bee 1104', stator: '1104', kv: 7500, mass: 5.3, i0: 0.55, imax: 10, cells: [2, 3], price: 13, look: { bell_color: '#d3a21a' }, blurb: L('Light but willing motor for 2.5 inch toothpicks.', '2.5 inç toothpick için hafif ama istekli motor.') }),
  motor({ brand: 'Halcyon', name: 'Bee 1106', stator: '1106', kv: 4500, mass: 6.9, i0: 0.45, imax: 11.5, cells: [3, 4], price: 14, look: { bell_color: '#d3a21a' }, blurb: L('Tall stator for heavier 2 inch builds with a digital camera.', 'Dijital kameralı, biraz ağır 2 inçler için uzun stator.') }),
  motor({ brand: 'Halcyon', name: 'Bee 1202.5', stator: '1202.5', kv: 6400, mass: 5.0, i0: 0.55, imax: 11, cells: [3, 4], price: 14, look: { bell_color: '#1d2f57' }, blurb: L('Flat and quick. A three inch build under 100 grams starts here.', 'Yassı ve hızlı. 100 gram altı üç inç burada başlar.') }),
  motor({ brand: 'Halcyon', name: 'Bee 1204', stator: '1204', kv: 5000, mass: 6.0, i0: 0.5, imax: 13, cells: [3, 4], price: 15, look: { bell_color: '#1d2f57' }, blurb: L('More grip than the 1202 with only a gram to pay for it.', '1202\'den daha tok, bedeli sadece bir gram.') }),
  motor({ brand: 'Halcyon', name: 'Bee 1303.5', stator: '1303.5', kv: 5500, mass: 6.8, i0: 0.65, imax: 16, cells: [3, 4], price: 16, look: { bell_color: '#7a1f3a' }, blurb: L('Punchy 4S option for three inch toothpicks.', 'Üç inç toothpick için 4S\'lik yumruk.') }),
  // ── 3 to 4 inch
  motor({ brand: 'Ferrox', name: 'Lite 1404', stator: '1404', kv: 4600, mass: 9.0, i0: 0.6, imax: 20, cells: [3, 4], price: 16, look: { bell: 'spoke', spokes: 4, bell_color: '#23262d' }, blurb: L('Efficient 4S three inch motor with ball bearings that last.', 'Dayanıklı rulmanları olan verimli 4S üç inç motoru.') }),
  motor({ brand: 'Ferrox', name: 'Lite 1404', stator: '1404', kv: 3800, mass: 9.3, i0: 0.5, imax: 19, cells: [3, 4], price: 16, look: { bell: 'spoke', spokes: 4, bell_color: '#23262d' }, blurb: L('The long range winding: 3.5 to 4 inch, slow throttle, long flights.', 'Uzun uçuş sargısı: 3.5 - 4 inç, sakin gaz, uzun hava süresi.') }),
  motor({ brand: 'Ferrox', name: 'Lite 1404', stator: '1404', kv: 2900, mass: 9.3, i0: 0.4, i0v: 16, imax: 15, cells: [5, 6], price: 17, look: { bell: 'spoke', spokes: 4, bell_color: '#6d717a' }, blurb: L('Six cell version, sips current on sub 250 gram cruisers.', '250 gram altı gezginlerde akımı yudum yudum içen 6S sürümü.') }),
  motor({ brand: 'Tulpar', name: 'Cine 1408', stator: '1408', kv: 2800, mass: 13.6, i0: 0.65, i0v: 16, imax: 21, cells: [5, 6], price: 18, look: { bell: 'solid', spokes: 5, bell_color: '#494d55' }, blurb: L('Built for ducts: plenty of torque at walking speed.', 'Halkalı gövdeler için: yürüme hızında bol tork.') }),
  motor({ brand: 'Tulpar', name: 'Cine 1505', stator: '1505', kv: 4300, mass: 13.8, i0: 0.85, imax: 27, cells: [3, 4], price: 17, look: { bell: 'spoke', spokes: 5, bell_color: '#b8402a' }, blurb: L('4S muscle for three inch props, ducted or open.', 'Halkalı ya da açık üç inç pervane için 4S kas gücü.') }),
  motor({ brand: 'Tulpar', name: 'Cine 1507', stator: '1507', kv: 2700, mass: 16.4, i0: 0.75, i0v: 16, imax: 25, cells: [5, 6], price: 19, look: { bell: 'solid', spokes: 5, bell_color: '#494d55' }, blurb: L('Lifts a full size action camera on 3 inch ducts and stays cool.', '3 inç halkada tam boy aksiyon kamerasını kaldırır, ısınmaz.') }),
  motor({ brand: 'Tulpar', name: 'Cine 1507', stator: '1507', kv: 3600, mass: 16.2, i0: 0.95, imax: 29, cells: [4, 4], price: 19, look: { bell: 'solid', spokes: 5, bell_color: '#b8402a' }, blurb: L('Same can, 4S winding.', 'Aynı çan, 4S sargı.') }),
  motor({ brand: 'Zifir', name: 'Gece 1804', stator: '1804', kv: 3500, mass: 16.8, i0: 0.8, imax: 26, cells: [4, 4], price: 18, look: { bell: 'turbine', spokes: 7, bell_color: '#101114' }, blurb: L('Flat and responsive, made for 3.5 inch freestyle.', 'Yassı ve çevik, 3.5 inç freestyle için.') }),
  motor({ brand: 'Zifir', name: 'Gece 2004', stator: '2004', kv: 1750, mass: 17.4, i0: 0.5, i0v: 16, imax: 21, cells: [5, 6], price: 19, mount: 12, look: { bell: 'turbine', spokes: 7, bell_color: '#101114', mount: 'nut' }, blurb: L('A pancake that makes ultralight five inch long range possible.', 'Ultra hafif beş inç uzun menzili mümkün kılan yassı motor.') }),
  motor({ brand: 'Zifir', name: 'Gece 2004', stator: '2004', kv: 2900, mass: 17.2, i0: 0.85, imax: 26, cells: [3, 4], price: 19, mount: 12, look: { bell: 'turbine', spokes: 7, bell_color: '#5a1620', mount: 'nut' }, blurb: L('4S winding for 3.5 to 4 inch cruisers.', '3.5 - 4 inç gezginler için 4S sargısı.') }),
  // ── 5 inch
  motor({ brand: 'Halcyon', name: 'Race 2203.5', stator: '2203.5', kv: 2100, mass: 21.5, i0: 0.95, imax: 33, cells: [5, 6], price: 22, look: { bell: 'spoke', spokes: 5, bell_color: '#c8ccd2' }, blurb: L('Weight weenie race motor. Four of these save half a battery strap.', 'Gram hastaları için yarış motoru. Dördü birden bir hayli hafifletir.') }),
  motor({ brand: 'Tulpar', name: 'Okul 2205', stator: '2205', kv: 2300, mass: 28, i0: 1.1, imax: 32, cells: [3, 4], price: 12, look: { bell: 'spoke', spokes: 6, bell_color: '#2c4f9e' }, blurb: L('Cheap, tough and gentle. Millions of first flips were made on motors like this.', 'Ucuz, sağlam ve uysal. Milyonlarca ilk flip bunun gibi motorlarla atıldı.') }),
  motor({ brand: 'Vanta', name: 'V 2207', stator: '2207', kv: 1950, mass: 33.6, i0: 1.15, imax: 45, cells: [5, 6], price: 24, look: { bell: 'spoke', spokes: 6, bell_color: '#17181b', base_color: '#17181b' }, blurb: L('The reference 6S freestyle motor: strong all over, no surprises.', '6S freestyle motorlarının referansı: her devirde güçlü, sürprizsiz.') }),
  motor({ brand: 'Vanta', name: 'V 2207', stator: '2207', kv: 1750, mass: 33.6, i0: 0.95, imax: 40, cells: [5, 6], price: 24, look: { bell: 'spoke', spokes: 6, bell_color: '#17181b', base_color: '#3a3f47' }, blurb: L('Lower KV, cooler packs, smoother cruise.', 'Düşük KV, serin batarya, pürüzsüz seyir.') }),
  motor({ brand: 'Vanta', name: 'V 2207', stator: '2207', kv: 2550, mass: 32.8, i0: 1.6, imax: 45, cells: [3, 4], price: 24, q: 1.25, look: { bell: 'spoke', spokes: 6, bell_color: '#17181b', base_color: '#7a2a24' }, blurb: L('The 4S winding for pilots with a drawer full of 4S packs.', 'Çekmecesi 4S batarya dolu olanların sargısı.') }),
  motor({ brand: 'Halcyon', name: 'Race 2207 Pro', stator: '2207', kv: 2150, mass: 31.2, i0: 1.35, imax: 50, cells: [5, 6], price: 29, q: 0.92, look: { bell: 'cage', spokes: 6, bell_color: '#c8ccd2', base_color: '#101114' }, blurb: L('Race winding with an open cage bell. Full send or stay home.', 'Kafes çanlı yarış sargısı. Ya tam gaz ya da evde kal.') }),
  motor({ brand: 'Halcyon', name: 'Race 2207.5', stator: '2207.5', kv: 1850, mass: 33.4, i0: 1.2, imax: 46, cells: [6, 6], price: 27, look: { bell: 'cage', spokes: 6, bell_color: '#c8ccd2', base_color: '#7b1118' }, blurb: L('Wide power band for technical race tracks.', 'Teknik yarış pistleri için geniş güç bandı.') }),
  motor({ brand: 'Ferrox', name: 'Bando 2306', stator: '2306', kv: 1950, mass: 33.2, i0: 1.1, imax: 43, cells: [5, 6], price: 21, look: { bell: 'solid', spokes: 6, bell_color: '#30343b', base_color: '#30343b' }, blurb: L('Wide stator, quick response, thick bell that survives brick.', 'Geniş stator, hızlı tepki, tuğladan sağ çıkan kalın çan.') }),
  motor({ brand: 'Ferrox', name: 'Bando 2306', stator: '2306', kv: 2450, mass: 33.2, i0: 1.45, imax: 43, cells: [3, 4], price: 21, q: 1.2, look: { bell: 'solid', spokes: 6, bell_color: '#30343b', base_color: '#a34714' }, blurb: L('4S freestyle classic with that smooth bottom end.', 'Alt devirleri kadife gibi 4S freestyle klasiği.') }),
  motor({ brand: 'Ferrox', name: 'Bando 2306.5', stator: '2306.5', kv: 1750, mass: 34.8, i0: 1.0, imax: 42, cells: [6, 6], price: 23, look: { bell: 'solid', spokes: 6, bell_color: '#5b3a86', base_color: '#22242a' }, blurb: L('For heavy freestyle rigs with a full size camera on board.', 'Üstünde tam boy kamera taşıyan ağır freestyle setleri için.') }),
  motor({ brand: 'Vanta', name: 'V 2208 Torque', stator: '2208', kv: 1700, mass: 36.5, i0: 1.05, imax: 47, cells: [6, 6], price: 26, look: { bell: 'spoke', spokes: 7, bell_color: '#17181b', base_color: '#a78434' }, blurb: L('Extra tall magnets for steep props.', 'Dik hatveli pervaneler için ekstra uzun mıknatıs.') }),
  motor({ brand: 'Zifir', name: 'Gece 2407', stator: '2407', kv: 1850, mass: 36.0, i0: 1.35, imax: 50, cells: [6, 6], price: 26, look: { bell: 'turbine', spokes: 8, bell_color: '#101114', base_color: '#5a1620' }, blurb: L('Brutal torque that wants strong packs.', 'Güçlü batarya isteyen acımasız tork.') }),
  // ── 6 inch and up
  motor({ brand: 'Borea', name: 'LR 2506', stator: '2506', kv: 1500, mass: 39.5, i0: 0.95, i0v: 16, imax: 40, cells: [5, 6], price: 25, mount: 16, look: { bell: 'spoke', spokes: 6, bell_color: '#2b3d33', base_color: '#22242a' }, blurb: L('Six inch cruiser motor, quiet and frugal.', 'Altı inç gezgin motoru, sessiz ve tutumlu.') }),
  motor({ brand: 'Borea', name: 'LR 2507', stator: '2507', kv: 1800, mass: 42, i0: 1.45, imax: 52, cells: [5, 6], price: 27, mount: 19, look: { bell: 'spoke', spokes: 6, bell_color: '#8b1c22', base_color: '#22242a' }, blurb: L('Six inch freestyle with real bite.', 'Isıran cinsten altı inç freestyle.') }),
  motor({ brand: 'Borea', name: 'LR 2806.5', stator: '2806.5', kv: 1300, mass: 46.6, i0: 0.95, imax: 45, cells: [5, 6], price: 28, look: { bell: 'spoke', spokes: 6, bell_color: '#2b3d33', base_color: '#22242a' }, blurb: L('The seven inch standard. Mountains know its sound.', 'Yedi inçin standardı. Dağlar bu sesi tanır.') }),
  motor({ brand: 'Borea', name: 'LR 2807', stator: '2807', kv: 1700, mass: 50, i0: 1.7, imax: 58, cells: [4, 5], price: 29, look: { bell: 'spoke', spokes: 6, bell_color: '#8b1c22', base_color: '#22242a' }, blurb: L('For 4S and 5S seven inch builds that still want to loop.', 'Hâlâ takla atmak isteyen 4S - 5S yedi inçler için.') }),
  motor({ brand: 'Borea', name: 'LR 2809', stator: '2809', kv: 1250, mass: 58, i0: 1.2, imax: 58, cells: [6, 6], price: 33, look: { bell: 'cage', spokes: 6, bell_color: '#2b3d33', base_color: '#a78434' }, blurb: L('Between seven and eight inch, between sensible and silly.', 'Yedi ile sekiz inç arasında, mantıklı ile çılgın arasında.') }),
  motor({ brand: 'Borea', name: 'XL 2812', stator: '2812', kv: 1100, mass: 73, i0: 1.5, i0v: 16, imax: 68, cells: [6, 8], price: 38, look: { bell: 'cage', spokes: 7, bell_color: '#17181b', base_color: '#8b1c22' }, blurb: L('The punch motor. 8S, eight inch props, hold on to your goggles.', 'Yumruk motoru. 8S, sekiz inç pervane, gözlüğünü sıkı tut.') }),
  motor({ brand: 'Halden', name: 'Lift 3110', stator: '3110', kv: 900, mass: 86, i0: 1.4, i0v: 16, imax: 66, cells: [6, 6], price: 45, look: { bell: 'spoke', spokes: 8, bell_color: '#23262d', base_color: '#23262d' }, blurb: L('Nine to ten inch workhorse.', 'Dokuz - on inçin iş atı.') }),
  motor({ brand: 'Halden', name: 'Lift 3115', stator: '3115', kv: 900, mass: 112, i0: 2.1, i0v: 16, imax: 90, cells: [5, 6], price: 55, look: { bell: 'spoke', spokes: 8, bell_color: '#23262d', base_color: '#a78434' }, blurb: L('Five kilos of thrust per corner for cinema rigs.', 'Sinema setleri için köşe başına beş kilo itki.') }),
  motor({ brand: 'Halden', name: 'Lift 3115 HV', stator: '3115', kv: 640, mass: 114, i0: 1.6, i0v: 24, imax: 72, cells: [8, 8], price: 58, look: { bell: 'spoke', spokes: 8, bell_color: '#5d6068', base_color: '#a78434' }, blurb: L('8S winding: same lift, thinner cables, cooler everything.', '8S sargısı: aynı itki, daha ince kablo, daha serin her şey.') }),
];
