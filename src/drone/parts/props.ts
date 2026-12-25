import type { L10n } from '../../core/types';
import type { PropSpec } from './design';
import { IN, L, S } from './util';

type Design = PropSpec['design'];
interface Row { id: string; brand: string; name: string; d: number; p: number; b: number; chord: number; mass: number; price: number; ct?: number; cq?: number; stiff?: number; look?: Partial<Design>; blurb: L10n }
/** Small blades work at low Reynolds numbers where the blade element model is too kind; measured against static thrust tables. */
const lift = (d: number) => 0.93 - 0.21 * Math.min(1, Math.max(0, (2.9 - d) / 1.2));
function prop(r: Row): PropSpec {
  const mm = r.d * IN;
  return {
    id: r.id, kind: 'prop', brand: r.brand, name: r.name, mass_g: r.mass, price_usd: r.price, blurb: r.blurb, diameter_in: r.d, pitch_in: r.p, blades: r.b, chord_mm: r.chord,
    ct_scale: +(lift(r.d) * (r.ct ?? 1)).toFixed(3), cq_scale: r.cq ?? 1, stiffness: r.stiff ?? 1,
    design: { tip: 'round', hub_mm: r.d < 1.9 ? 4.4 : r.d < 2.9 ? 7 : r.d < 3.7 ? 9 : r.d < 5.5 ? 13 : r.d < 8.5 ? 14.5 : 17, ...r.look },
    specs: [[S.size, r.d < 2 ? `${Math.round(mm)} mm` : `${r.d}"`], [S.pitch, `${r.p}"`], [S.blades, `${r.b}`], [S.chord, `${r.chord} mm`]],
  };
}
const M = 1 / IN;

export const PROPS: PropSpec[] = [
  // ── Whoop
  prop({ id: 'fir-31-2', brand: 'Fır', name: '31 Bi', d: 31 * M, p: 1.0, b: 2, chord: 5.0, mass: 0.17, price: 3, stiff: 0.8, look: { tip: 'square' }, blurb: L('Two blades, longest flight time of the 31 mm bunch.', 'İki kanat, 31 mm ailesinin en uzun uçanı.') }),
  prop({ id: 'fir-31-3', brand: 'Fır', name: '31 Tri', d: 31 * M, p: 1.2, b: 3, chord: 5.0, mass: 0.23, price: 3, stiff: 0.85, look: { tip: 'square' }, blurb: L('The whoop race standard: grip in corners, still easy on the pack.', 'Whoop yarış standardı: virajda tutar, bataryayı yormaz.') }),
  prop({ id: 'fir-31-4', brand: 'Fır', name: '31 Quad', d: 31 * M, p: 1.0, b: 4, chord: 4.8, mass: 0.28, price: 3, stiff: 0.9, look: { tip: 'square' }, blurb: L('Four blades for tight indoor tracks and propwash free drops.', 'Dar salon pistleri ve titreşimsiz dalışlar için dört kanat.') }),
  prop({ id: 'fir-35-3', brand: 'Fır', name: '35 Tri', d: 35 * M, p: 1.2, b: 3, chord: 5.4, mass: 0.3, price: 3, stiff: 0.85, look: { tip: 'square' }, blurb: L('In between size for the 75 mm crowd who like it quick.', '75 mm sınıfında çeviklik arayanlar için ara boy.') }),
  prop({ id: 'fir-40-2', brand: 'Fır', name: '40 Bi', d: 40 * M, p: 1.4, b: 2, chord: 6.2, mass: 0.33, price: 3, stiff: 0.8, look: { tip: 'square' }, blurb: L('Efficient 40 mm prop, quiet enough for the living room.', 'Verimli 40 mm pervane, salon için yeterince sessiz.') }),
  prop({ id: 'fir-40-3', brand: 'Fır', name: '40 Tri', d: 40 * M, p: 1.5, b: 3, chord: 6.2, mass: 0.42, price: 3, stiff: 0.85, look: { tip: 'square' }, blurb: L('All-round 40 mm tri blade for 2S whoops.', '2S whoop için her işe yarayan 40 mm üç kanat.') }),
  prop({ id: 'fir-40-4', brand: 'Fır', name: '40 Quad', d: 40 * M, p: 1.2, b: 4, chord: 6.0, mass: 0.52, price: 3, stiff: 0.9, look: { tip: 'square' }, blurb: L('More blade, more bite, more current.', 'Daha çok kanat, daha çok tutuş, daha çok akım.') }),
  // ── 2 to 4 inch
  prop({ id: 'skarn-2023', brand: 'Skarn', name: '2023 Tri', d: 2, p: 2.3, b: 3, chord: 7.6, mass: 0.75, price: 3, blurb: L('Two inch tri blade with a clean mid range.', 'Orta gazı temiz iki inç üç kanat.') }),
  prop({ id: 'skarn-2020-4', brand: 'Skarn', name: '2020 Quad', d: 2, p: 2.0, b: 4, chord: 7.4, mass: 0.92, price: 3, look: { tip: 'square' }, blurb: L('Grippy four blade for ducted two inch builds.', 'Halkalı iki inçler için tutunan dört kanat.') }),
  prop({ id: 'skarn-2520', brand: 'Skarn', name: '2520 Tri', d: 2.5, p: 2.0, b: 3, chord: 8.4, mass: 1.15, price: 3, blurb: L('Low pitch, instant response.', 'Düşük hatve, anında tepki.') }),
  prop({ id: 'skarn-2525-5', brand: 'Skarn', name: 'D63 Five', d: 2.48, p: 2.5, b: 5, chord: 8.6, mass: 1.7, price: 4, stiff: 1.2, look: { tip: 'bullnose' }, blurb: L('Square tipped five blade made for 2.5 inch ducts.', '2.5 inç halka için kesik uçlu beş kanat.') }),
  prop({ id: 'skarn-65-2', brand: 'Skarn', name: '65 Feather', d: 2.56, p: 1.8, b: 2, chord: 7.6, mass: 0.72, price: 3, stiff: 0.8, blurb: L('Two blade feather for sub 60 gram builds.', '60 gram altı yapılar için iki kanatlı tüy.') }),
  prop({ id: 'skarn-3018-2', brand: 'Skarn', name: '3018 Bi', d: 3, p: 1.8, b: 2, chord: 8.6, mass: 0.95, price: 3, stiff: 0.75, blurb: L('Toothpick classic: light, efficient, flexible.', 'Toothpick klasiği: hafif, verimli, esnek.') }),
  prop({ id: 'skarn-3025', brand: 'Skarn', name: '3025 Tri', d: 3, p: 2.5, b: 3, chord: 9.2, mass: 1.45, price: 3, blurb: L('Smooth three inch freestyle prop.', 'Akıcı üç inç freestyle pervanesi.') }),
  prop({ id: 'cutlas-3035', brand: 'Cutlas', name: '3035 Tri', d: 3, p: 3.5, b: 3, chord: 9.6, mass: 1.6, price: 3, stiff: 1.1, look: { tip: 'sickle' }, blurb: L('Steep three inch prop for motors with torque to spare.', 'Torku bol motorlar için dik hatveli üç inç.') }),
  prop({ id: 'skarn-d76-5', brand: 'Skarn', name: 'D76 Five', d: 2.97, p: 3.0, b: 5, chord: 10.2, mass: 2.6, price: 4, stiff: 1.2, look: { tip: 'bullnose' }, blurb: L('The cinewhoop prop: five fat blades, low noise, smooth footage.', 'Cinewhoop pervanesi: beş geniş kanat, az gürültü, akıcı görüntü.') }),
  prop({ id: 'skarn-d76-6', brand: 'Skarn', name: 'D76 Six', d: 2.97, p: 2.6, b: 6, chord: 9.4, mass: 2.9, price: 4, stiff: 1.2, look: { tip: 'bullnose' }, blurb: L('Six blades hum instead of scream. Best choice for indoor shoots.', 'Altı kanat çığlık atmaz, mırıldanır. İç mekân çekimine birebir.') }),
  prop({ id: 'skarn-3528', brand: 'Skarn', name: '3528 Tri', d: 3.5, p: 2.8, b: 3, chord: 10.2, mass: 2.05, price: 3, blurb: L('Balanced 3.5 inch prop for quiet cruising.', 'Sessiz gezinti için dengeli 3.5 inç.') }),
  prop({ id: 'cutlas-3540', brand: 'Cutlas', name: '3540 Tri', d: 3.5, p: 4.0, b: 3, chord: 10.6, mass: 2.3, price: 3, stiff: 1.1, look: { tip: 'sickle' }, blurb: L('Freestyle pitch in a 3.5 inch package.', '3.5 inçlik pakette freestyle hatvesi.') }),
  prop({ id: 'skarn-d90-5', brand: 'Skarn', name: 'D90 Five', d: 3.5, p: 3.0, b: 5, chord: 11.6, mass: 3.7, price: 4, stiff: 1.2, look: { tip: 'bullnose' }, blurb: L('Fills a 3.5 inch duct to the wall.', '3.5 inç halkayı duvarına kadar doldurur.') }),
  prop({ id: 'skarn-4024-2', brand: 'Skarn', name: '4024 Bi', d: 4, p: 2.4, b: 2, chord: 10.4, mass: 1.75, price: 3, stiff: 0.8, blurb: L('Low disk loading, endless glide.', 'Düşük disk yükü, bitmeyen süzülüş.') }),
  prop({ id: 'skarn-4032', brand: 'Skarn', name: '4032 Tri', d: 4, p: 3.2, b: 3, chord: 11, mass: 2.5, price: 3, blurb: L('Four inch tri blade with a calm throttle.', 'Gazı sakin dört inç üç kanat.') }),
  // ── 5 inch
  prop({ id: 'skarn-5136', brand: 'Skarn', name: '5136 Freestyle', d: 5.1, p: 3.6, b: 3, chord: 13.4, mass: 4.3, price: 4, blurb: L('Creamy in propwash, strong on recovery. The prop in most freestyle bags.', 'Propwash\'ta krema gibi, toparlamada güçlü. Çoğu freestyle çantasında bu var.') }),
  prop({ id: 'skarn-5131', brand: 'Skarn', name: '5131 Silk', d: 5.1, p: 3.1, b: 3, chord: 13.2, mass: 4.1, price: 4, blurb: L('Low pitch for silky lines and cool motors.', 'İpek gibi çizgiler ve serin motorlar için düşük hatve.') }),
  prop({ id: 'cutlas-5141', brand: 'Cutlas', name: '5141 Send', d: 5.1, p: 4.1, b: 3, chord: 13.8, mass: 4.6, price: 4, stiff: 1.1, look: { tip: 'sickle' }, blurb: L('A step up in bite for gap hunters.', 'Boşluk avcıları için bir tık daha fazla tutuş.') }),
  prop({ id: 'cutlas-5146', brand: 'Cutlas', name: '5146 Riot', d: 5.1, p: 4.6, b: 3, chord: 14, mass: 4.9, price: 4, stiff: 1.15, look: { tip: 'sickle' }, blurb: L('High pitch monster. Your battery will complain first.', 'Yüksek hatveli canavar. İlk şikâyet bataryadan gelir.') }),
  prop({ id: 'cutlas-5150r', brand: 'Cutlas', name: '5150 Podium', d: 5.1, p: 5.0, b: 3, chord: 12.8, mass: 4.2, price: 4, stiff: 1.25, look: { tip: 'sickle' }, blurb: L('Thin, stiff race blades with speed at the top of the stick.', 'Son çeyrek gazda hız veren ince, sert yarış kanatları.') }),
  prop({ id: 'cutlas-4943', brand: 'Cutlas', name: '4943 Grid', d: 4.9, p: 4.3, b: 3, chord: 12.8, mass: 3.9, price: 4, stiff: 1.2, look: { tip: 'square' }, blurb: L('Slightly short, very quick to spin up. A favourite on tight tracks.', 'Biraz kısa, çok çabuk devirlenir. Dar pistlerin sevgilisi.') }),
  prop({ id: 'fir-5043', brand: 'Fır', name: '5043 Classic', d: 5, p: 4.3, b: 3, chord: 13.4, mass: 4.9, price: 3, stiff: 1.05, blurb: L('Old school workhorse, cheap by the dozen.', 'Eski toprak iş atı, düzinesi ucuza.') }),
  prop({ id: 'fir-5030s', brand: 'Fır', name: '5030 School', d: 5, p: 3.0, b: 3, chord: 13.6, mass: 5.2, price: 2, stiff: 0.75, look: { tip: 'square' }, blurb: L('Soft, thick and nearly unbreakable. Learn on these.', 'Yumuşak, kalın, neredeyse kırılmaz. Bunlarla öğren.') }),
  prop({ id: 'cutlas-5040-4', brand: 'Cutlas', name: '5040 Quad', d: 5, p: 4.0, b: 4, chord: 12.4, mass: 5.6, price: 4, look: { tip: 'square' }, blurb: L('Four blades for locked in cornering, paid for in milliamps.', 'Viraja kilitlenen dört kanat, bedeli miliamper.') }),
  prop({ id: 'skarn-5045-2', brand: 'Skarn', name: '5045 Bi', d: 5, p: 4.5, b: 2, chord: 13, mass: 3.2, price: 3, blurb: L('Two blade five inch: loud, fast and surprisingly efficient.', 'İki kanat beş inç: gürültülü, hızlı ve şaşırtıcı derecede verimli.') }),
  // ── 6 inch and up
  prop({ id: 'skarn-6030', brand: 'Skarn', name: '6030 Tri', d: 6, p: 3.0, b: 3, chord: 14.4, mass: 6.1, price: 4, blurb: L('Flat six inch cruiser prop.', 'Düşük hatveli altı inç gezgin pervanesi.') }),
  prop({ id: 'cutlas-6042', brand: 'Cutlas', name: '6042 Tri', d: 6, p: 4.2, b: 3, chord: 15, mass: 6.8, price: 5, stiff: 1.1, look: { tip: 'sickle' }, blurb: L('Six inch freestyle, big round loops guaranteed.', 'Altı inç freestyle, kocaman yuvarlak looplar garanti.') }),
  prop({ id: 'skarn-7035-2', brand: 'Skarn', name: '7035 Bi', d: 7, p: 3.5, b: 2, chord: 16, mass: 6.6, price: 5, stiff: 0.95, blurb: L('Long range efficiency, a quiet whisper over the ridge.', 'Uzun menzil verimi, sırtın üstünde bir fısıltı.') }),
  prop({ id: 'skarn-7037', brand: 'Skarn', name: '7037 Tri', d: 7, p: 3.7, b: 3, chord: 16, mass: 9.0, price: 5, blurb: L('Stable tri blade for seven inch camera work.', 'Yedi inç çekimleri için dengeli üç kanat.') }),
  prop({ id: 'cutlas-7543', brand: 'Cutlas', name: '7543 Tri', d: 7.5, p: 4.3, b: 3, chord: 17, mass: 10.6, price: 6, stiff: 1.1, look: { tip: 'sickle' }, blurb: L('Extra half inch for thin air above 3000 metres.', '3000 metrenin ince havası için fazladan yarım inç.') }),
  prop({ id: 'cutlas-8045', brand: 'Cutlas', name: '8045 Tri', d: 8, p: 4.5, b: 3, chord: 18.5, mass: 13.4, price: 7, stiff: 1.15, look: { tip: 'sickle' }, blurb: L('Eight inches of bad manners.', 'Sekiz inçlik görgüsüzlük.') }),
  prop({ id: 'skarn-8040-2', brand: 'Skarn', name: '8040 Bi', d: 8, p: 4.0, b: 2, chord: 18, mass: 9.6, price: 6, blurb: L('Eight inch endurance prop.', 'Sekiz inç dayanıklılık pervanesi.') }),
  prop({ id: 'skarn-9045', brand: 'Skarn', name: '9045 Tri', d: 9, p: 4.5, b: 3, chord: 20, mass: 17.5, price: 8, blurb: L('Smooth lifter for nine inch frames.', 'Dokuz inç gövdeler için yumuşak kaldırıcı.') }),
  prop({ id: 'skarn-1050', brand: 'Skarn', name: '1050 Tri', d: 10, p: 5.0, b: 3, chord: 22, mass: 23, price: 10, stiff: 1.1, blurb: L('Glass filled ten inch tri blade for cinema loads.', 'Sinema yükleri için cam elyaflı on inç üç kanat.') }),
  prop({ id: 'skarn-1045-2c', brand: 'Skarn', name: '1045 Carbon', d: 10, p: 4.5, b: 2, chord: 23, mass: 15.5, price: 24, stiff: 1.6, look: { carbon: true }, blurb: L('Real carbon two blade: featherlight, silent, never touch a branch with it.', 'Gerçek karbon iki kanat: tüy gibi, sessiz, sakın dala değdirme.') }),
];
