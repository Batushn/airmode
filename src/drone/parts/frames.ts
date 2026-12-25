import type { L10n, Vec3 } from '../../core/types';
import type { FrameDesign, FrameSpec } from './design';
import { L, S } from './util';

const LAYOUT: Record<FrameSpec['layout'], L10n> = {
  truex: L('True X', 'True X'), deadcat: L('Deadcat', 'Deadcat'), squashedx: L('Squashed X', 'Basık X'), stretchedx: L('Stretched X', 'Uzatılmış X'),
  hx: L('Hybrid X', 'Hibrit X'), whoop: L('Whoop', 'Whoop'), cinewhoop: L('Cinewhoop', 'Cinewhoop'), boxprop: L('Box', 'Kutu'),
};
interface FrameRow {
  id: string; brand: string; name: string; layout: FrameSpec['layout']; mass: number; price: number;
  /** Half distances between the motors in mm: across, forward, and backward when it differs. */
  half: [x: number, z: number, xRear?: number, zRear?: number];
  prop: number; arm: [t: number, w: number]; stack: number[]; mount: number; body: Vec3; res: number; tough: number; guards?: boolean;
  design: Partial<FrameDesign> & Pick<FrameDesign, 'build'>; blurb: L10n;
}
function frame(r: FrameRow): FrameSpec {
  const [fx, fz, rx = fx, rz = fz] = r.half;
  const motors: [number, number][] = [[rx, rz], [fx, -fz], [-rx, rz], [-fx, -fz]];
  const wheelbase = Math.round((Math.hypot(fx + rx, fz + rz)));
  return {
    id: r.id, kind: 'frame', brand: r.brand, name: r.name, mass_g: r.mass, price_usd: r.price, blurb: r.blurb, layout: r.layout, wheelbase_mm: wheelbase, motors_mm: motors,
    prop_max_in: r.prop, arm_thickness_mm: r.arm[0], arm_width_mm: r.arm[1], stack_mm: r.stack, motor_mount_mm: r.mount,
    body: { width_mm: r.body[0], height_mm: r.body[1], length_mm: r.body[2] }, guards: r.guards ?? false, resonance_hz: r.res, toughness: r.tough,
    design: { arm: 'straight', cut: 'none', bottom: 2, mid: 0, top: 2, topShape: 'coffin', gap: 24, side: 'none', standoffs: 6, cam_mm: 19, ...r.design },
    specs: [
      [S.wheelbase, `${wheelbase} mm`], [S.layout, LAYOUT[r.layout].en], [S.propMax, r.prop < 2 ? `${Math.round(r.prop * 25.4)} mm` : `${r.prop}"`],
      [S.arm, `${r.arm[0]} x ${r.arm[1]} mm`], [S.stack, r.stack.map((s) => `${s}x${s}`).join(' / ')], [S.mount, `${r.mount} mm`],
    ],
  };
}

const MM = 1 / 25.4;
export const FRAMES: FrameSpec[] = [
  // ── Whoops
  frame({ id: 'moth-65', brand: 'Mothwing', name: 'Moth 65', layout: 'whoop', mass: 3.0, price: 6, half: [23, 23], prop: 31.5 * MM, arm: [2, 2.4], stack: [25.5], mount: 6.6, body: [27, 13, 27], res: 330, tough: 2.6, guards: true,
    design: { build: 'whoop', bottom: 0.8, gap: 10, side: 'none', cam_mm: 14, duct: { style: 'moulded', height: 11, wall: 0.7 } },
    blurb: L('The classic living room whoop. Flexible rings shrug off chair legs all day.', 'Klasik salon whoop\'u. Esnek halkaları sandalye bacaklarına bütün gün dayanır.') }),
  frame({ id: 'moth-65-air', brand: 'Mothwing', name: 'Moth 65 Air', layout: 'whoop', mass: 2.3, price: 8, half: [23, 23], prop: 31.5 * MM, arm: [1.6, 2], stack: [25.5], mount: 6.6, body: [27, 11, 27], res: 290, tough: 1.7, guards: true,
    design: { build: 'whoop', bottom: 0.7, gap: 9, cam_mm: 14, duct: { style: 'moulded', height: 8, wall: 0.55 } },
    blurb: L('Thinned out race ring. Every tenth of a gram is gone, so is some of the forgiveness.', 'İnceltilmiş yarış halkası. Gramın onda biri bile atıldı, affediciliğin bir kısmı da onunla gitti.') }),
  frame({ id: 'moth-75', brand: 'Mothwing', name: 'Moth 75', layout: 'whoop', mass: 4.9, price: 8, half: [26.6, 26.6], prop: 40.5 * MM, arm: [2.2, 2.8], stack: [25.5], mount: 9, body: [30, 15, 30], res: 280, tough: 2.4, guards: true,
    design: { build: 'whoop', bottom: 0.9, gap: 12, cam_mm: 14, duct: { style: 'moulded', height: 12, wall: 0.8 } },
    blurb: L('Room for 40 mm props and a bit of wind. Fun in the garden, still fine indoors.', '40 mm pervaneye ve biraz rüzgâra yer var. Bahçede keyifli, evde de sorun çıkarmaz.') }),
  frame({ id: 'moth-85', brand: 'Mothwing', name: 'Moth 85 Pro', layout: 'whoop', mass: 9.8, price: 14, half: [30.2, 30.2], prop: 2.02, arm: [2.6, 3.4], stack: [25.5], mount: 9, body: [34, 18, 36], res: 250, tough: 2.2, guards: true,
    design: { build: 'whoop', bottom: 1.1, gap: 15, cam_mm: 19, duct: { style: 'moulded', height: 14, wall: 1 } },
    blurb: L('A two inch whoop that can lift a real digital camera and still fit through a cat flap.', 'Gerçek bir dijital kamera taşıyıp yine de kedi kapısından geçebilen iki inçlik whoop.') }),
  // ── Ducted
  frame({ id: 'kozalak-25', brand: 'Tulpar', name: 'Kozalak 25', layout: 'cinewhoop', mass: 58, price: 49, half: [38, 38], prop: 2.52, arm: [3, 9], stack: [20, 25.5], mount: 12, body: [38, 27, 92], res: 210, tough: 1.5, guards: true,
    design: { build: 'cine', bottom: 2.5, top: 2, gap: 20, side: 'plates', cam_mm: 19, standoffs: 4, duct: { style: 'pc', height: 17, wall: 1.4 } },
    blurb: L('Pocket size cinewhoop for flying through offices, cars and very narrow doors.', 'Ofislerde, arabaların içinde ve daracık kapılarda uçmak için cep boyu cinewhoop.') }),
  frame({ id: 'kozalak-3', brand: 'Tulpar', name: 'Kozalak 3', layout: 'cinewhoop', mass: 104, price: 69, half: [44.5, 44.5], prop: 3.02, arm: [3, 11], stack: [20, 25.5], mount: 12, body: [44, 30, 112], res: 190, tough: 1.6, guards: true,
    design: { build: 'cine', bottom: 3, top: 2, gap: 23, side: 'plates', cam_mm: 19, standoffs: 6, duct: { style: 'tpu', height: 22, wall: 2.2 } },
    blurb: L('Soft ducts, rubber mounted camera, calm in the hands. The one you take near people.', 'Yumuşak halkalar, lastik montajlı kamera, sakin karakter. İnsan yakınında bunu uçur.') }),
  frame({ id: 'nimbus-3-pro', brand: 'Halden', name: 'Nimbus 3 Pro', layout: 'cinewhoop', mass: 88, price: 95, half: [46, 43], prop: 3.02, arm: [3, 10], stack: [20, 25.5], mount: 12, body: [42, 28, 118], res: 220, tough: 1.2, guards: true,
    design: { build: 'cine', cut: 'slot', bottom: 2.5, top: 2, gap: 21, side: 'cage', cam_mm: 20, standoffs: 6, duct: { style: 'carbon', height: 14, wall: 2 } },
    blurb: L('Carbon guard rails instead of full ducts. Less drag, more speed, the same peace of mind.', 'Tam halka yerine karbon koruma rayı. Daha az sürükleme, daha çok hız, aynı iç rahatlığı.') }),
  frame({ id: 'atolye-35c', brand: 'Tulpar', name: 'Kozalak 35', layout: 'cinewhoop', mass: 146, price: 89, half: [52, 52], prop: 3.55, arm: [3.5, 12], stack: [20, 25.5, 30.5], mount: 12, body: [46, 32, 128], res: 175, tough: 1.5, guards: true,
    design: { build: 'cine', bottom: 3, top: 2.5, gap: 25, side: 'plates', cam_mm: 20, standoffs: 6, duct: { style: 'tpu', height: 24, wall: 2.4 } },
    blurb: L('The heavy hauler of the duct family, happy with a full size action camera on top.', 'Halkalı ailenin hamalı. Üstünde tam boy aksiyon kamerası varken bile hâlinden memnun.') }),
  // ── Light open props
  frame({ id: 'sivri-2', brand: 'Korvex', name: 'Sivri 2', layout: 'truex', mass: 12, price: 19, half: [32, 32], prop: 2.05, arm: [2.5, 6], stack: [16, 25.5], mount: 9, body: [30, 18, 48], res: 300, tough: 0.7,
    design: { build: 'unibody', arm: 'slim', bottom: 2.5, top: 1, topShape: 'none', gap: 14, side: 'pod', cam_mm: 14, standoffs: 4 },
    blurb: L('Tiny open prop ripper for the back garden.', 'Arka bahçe için minicik, açık pervaneli haylaz.') }),
  frame({ id: 'sivri-25', brand: 'Korvex', name: 'Sivri 2.5', layout: 'truex', mass: 15, price: 22, half: [39, 39], prop: 2.6, arm: [2.5, 6.5], stack: [16, 20, 25.5], mount: 9, body: [30, 20, 54], res: 270, tough: 0.7,
    design: { build: 'unibody', arm: 'slim', bottom: 2.5, top: 1, topShape: 'none', gap: 16, side: 'pod', cam_mm: 14, standoffs: 4 },
    blurb: L('Sub 100 gram freestyle for small parks and big ideas.', 'Küçük parklar ve büyük fikirler için 100 gram altı freestyle.') }),
  frame({ id: 'sivri-3', brand: 'Korvex', name: 'Sivri 3 Toothpick', layout: 'truex', mass: 17.5, price: 25, half: [45, 45], prop: 3.1, arm: [2.5, 7], stack: [16, 20, 25.5], mount: 9, body: [30, 21, 58], res: 235, tough: 0.65,
    design: { build: 'unibody', arm: 'slim', cut: 'none', bottom: 2.5, top: 1, topShape: 'none', gap: 17, side: 'pod', cam_mm: 14, standoffs: 4 },
    blurb: L('One sheet of carbon, four screws and a canopy. Floats like a leaf, turns like a wasp.', 'Tek parça karbon, dört vida, bir kanopi. Yaprak gibi süzülür, arı gibi döner.') }),
  frame({ id: 'halden-3-stout', brand: 'Halden', name: 'Stout 3', layout: 'hx', mass: 46, price: 39, half: [48, 42], prop: 3.1, arm: [4, 9], stack: [20, 25.5], mount: 12, body: [34, 26, 96], res: 260, tough: 1.2,
    design: { build: 'plate', arm: 'taper', bottom: 2, mid: 1.5, top: 2, gap: 20, side: 'plates', cam_mm: 19, standoffs: 4 },
    blurb: L('A five inch frame that shrank in the wash. Proper arms, proper screws, three inch props.', 'Yıkamada küçülmüş beş inçlik gövde. Gerçek kollar, gerçek vidalar, üç inç pervane.') }),
  frame({ id: 'zifir-35', brand: 'Zifir', name: 'Gece 3.5', layout: 'deadcat', mass: 62, price: 52, half: [62, 40, 55, 56], prop: 3.6, arm: [4, 10], stack: [20, 25.5, 30.5], mount: 12, body: [38, 28, 118], res: 230, tough: 1.1,
    design: { build: 'plate', arm: 'taper', cut: 'slot', bottom: 2, mid: 1.5, top: 2, gap: 22, side: 'plates', cam_mm: 20, standoffs: 6 },
    blurb: L('Quiet 3.5 inch cruiser with the props out of the shot. Small bag, big footage.', 'Pervaneleri kadraja girmeyen sessiz 3.5 inç. Çantası küçük, görüntüsü büyük.') }),
  frame({ id: 'korvex-4', brand: 'Korvex', name: 'Yelkovan 4', layout: 'truex', mass: 58, price: 42, half: [62, 62], prop: 4.1, arm: [4, 9], stack: [20, 25.5], mount: 12, body: [34, 26, 104], res: 225, tough: 0.95,
    design: { build: 'plate', arm: 'slim', bottom: 1.5, mid: 1.5, top: 2, gap: 21, side: 'plates', cam_mm: 19, standoffs: 4 },
    blurb: L('Four inch long flyer for pilots who hate charging batteries.', 'Batarya şarj etmekten nefret edenler için uzun uçan dört inç.') }),
  // ── Five inch
  frame({ id: 'vanta-5', brand: 'Vanta Works', name: 'Vanta 5', layout: 'truex', mass: 130, price: 79, half: [79.5, 79.5], prop: 5.2, arm: [5, 13.5], stack: [20, 30.5], mount: 16, body: [40, 33, 156], res: 225, tough: 1.15,
    design: { build: 'plate', arm: 'taper', cut: 'none', bottom: 2, mid: 2, top: 2.5, gap: 27, side: 'plates', cam_mm: 20, standoffs: 8 },
    blurb: L('The all-rounder. Stiff arms, a true X stance and nothing on it that you would miss.', 'Her işin adamı. Sert kollar, gerçek X duruşu ve üzerinde fazlalık tek parça yok.') }),
  frame({ id: 'vanta-5-dc', brand: 'Vanta Works', name: 'Vanta 5 DC', layout: 'deadcat', mass: 137, price: 82, half: [95, 60, 80, 80], prop: 5.2, arm: [5, 13], stack: [20, 30.5], mount: 16, body: [40, 33, 168], res: 195, tough: 1.05,
    design: { build: 'plate', arm: 'taper', bottom: 2, mid: 2, top: 2.5, gap: 27, side: 'plates', cam_mm: 20, standoffs: 8 },
    blurb: L('Vanta with swept arms: no props in the picture, a little less snap in pitch.', 'Kolları geriye yatık Vanta: kadrajda pervane yok, pitch biraz daha yumuşak.') }),
  frame({ id: 'halden-apex5', brand: 'Halden', name: 'Fjell 5', layout: 'squashedx', mass: 132, price: 88, half: [86, 73], prop: 5.2, arm: [6, 14], stack: [20, 30.5], mount: 16, body: [42, 34, 160], res: 225, tough: 1.4,
    design: { build: 'plate', arm: 'straight', cut: 'slot', bottom: 2.5, mid: 2, top: 2.5, gap: 28, side: 'cage', cam_mm: 20, standoffs: 8 },
    blurb: L('Six millimetre arms and a caged camera. Bando concrete is only a suggestion.', 'Altı milimetrelik kollar, kafesli kamera. Terk edilmiş bina betonu ona sadece tavsiye verir.') }),
  frame({ id: 'zifir-5', brand: 'Zifir', name: 'Zifir 5', layout: 'hx', mass: 109, price: 65, half: [82, 76], prop: 5.2, arm: [5, 12], stack: [20, 30.5], mount: 16, body: [38, 31, 148], res: 220, tough: 1.0,
    design: { build: 'plate', arm: 'bowed', cut: 'holes', bottom: 2, mid: 1.5, top: 2, topShape: 'bar', gap: 25, side: 'plates', cam_mm: 20, standoffs: 6 },
    blurb: L('Low, dark and quick to repair. One screw per arm, done before the battery is cold.', 'Alçak, karanlık ve tamiri hızlı. Kol başına tek vida, batarya soğumadan biter.') }),
  frame({ id: 'okul-5', brand: 'Tulpar', name: 'Okul 5', layout: 'truex', mass: 138, price: 35, half: [80, 80], prop: 5.1, arm: [5, 16], stack: [30.5], mount: 16, body: [44, 36, 150], res: 185, tough: 1.9,
    design: { build: 'plate', arm: 'straight', bottom: 2.5, mid: 2, top: 2, gap: 30, side: 'plates', cam_mm: 20, standoffs: 6 },
    blurb: L('School frame: wide arms, cheap spares and a body that does not care about your first landings.', 'Okul gövdesi: geniş kollar, ucuz yedek parça, ilk inişlerini hiç umursamayan bir yapı.') }),
  // ── Race
  frame({ id: 'kirlangic-5r', brand: 'Korvex', name: 'Kırlangıç 5R', layout: 'stretchedx', mass: 74, price: 69, half: [73, 86], prop: 5.15, arm: [5.5, 10], stack: [20, 25.5], mount: 16, body: [32, 22, 92], res: 265, tough: 0.8,
    design: { build: 'plate', arm: 'slim', bottom: 2, mid: 1.5, top: 2, topShape: 'bar', gap: 18, side: 'plates', cam_mm: 19, standoffs: 4 },
    blurb: L('Stretched for corner exits. Light, narrow, and honest about your mistakes.', 'Viraj çıkışları için uzatıldı. Hafif, dar ve hatalarını yüzüne vuracak kadar dürüst.') }),
  frame({ id: 'serce-5l', brand: 'Korvex', name: 'Serçe 5 Light', layout: 'truex', mass: 56, price: 59, half: [77, 77], prop: 5.15, arm: [5, 8.5], stack: [20, 25.5], mount: 16, body: [30, 20, 80], res: 240, tough: 0.55,
    design: { build: 'unibody', arm: 'slim', bottom: 5, mid: 0, top: 1.5, topShape: 'bar', gap: 17, side: 'plates', cam_mm: 19, standoffs: 4 },
    blurb: L('A featherweight unibody. Fastest thing on the grid until it meets a gate post.', 'Tüy siklet tek parça gövde. Kapı direğiyle tanışana kadar pistin en hızlısı.') }),
  frame({ id: 'lig-5', brand: 'Halden', name: 'Liga 5 Spec', layout: 'truex', mass: 104, price: 45, half: [78, 78], prop: 5.1, arm: [6, 12], stack: [20, 30.5], mount: 16, body: [38, 28, 126], res: 245, tough: 1.5,
    design: { build: 'plate', arm: 'straight', bottom: 2, mid: 2, top: 2, topShape: 'bar', gap: 23, side: 'plates', cam_mm: 19, standoffs: 6 },
    blurb: L('One frame for a whole league. Nobody can blame the hardware here.', 'Bütün lig için tek gövde. Burada kimse suçu malzemeye atamaz.') }),
  // ── Long range and lifting
  frame({ id: 'poyraz-6', brand: 'Borea', name: 'Poyraz 6', layout: 'hx', mass: 142, price: 85, half: [100, 92], prop: 6.2, arm: [5.5, 14], stack: [20, 30.5], mount: 19, body: [42, 34, 170], res: 175, tough: 1.1,
    design: { build: 'plate', arm: 'taper', cut: 'slot', bottom: 2, mid: 2, top: 2.5, gap: 28, side: 'plates', cam_mm: 20, standoffs: 8 },
    blurb: L('Six inch floaty freestyle with enough range for the next valley.', 'Bir sonraki vadiye yetecek menziliyle süzülen altı inç freestyle.') }),
  frame({ id: 'poyraz-7', brand: 'Borea', name: 'Poyraz 7 LR', layout: 'deadcat', mass: 186, price: 99, half: [131, 78, 108, 112], prop: 7.6, arm: [6, 15], stack: [20, 30.5], mount: 19, body: [44, 36, 196], res: 150, tough: 1.05,
    design: { build: 'plate', arm: 'taper', cut: 'slot', bottom: 2.5, mid: 2, top: 2.5, gap: 30, side: 'plates', cam_mm: 20, standoffs: 8 },
    blurb: L('Mountain tourer. Takes a big Li-ion pack up the ridge and brings it home again.', 'Dağ gezgini. Koca Li-ion paketi sırta çıkarır ve geri getirir.') }),
  frame({ id: 'poyraz-7x', brand: 'Borea', name: 'Poyraz 7X', layout: 'truex', mass: 172, price: 92, half: [111, 111], prop: 7.6, arm: [6, 14], stack: [20, 30.5], mount: 19, body: [42, 34, 180], res: 160, tough: 1.1,
    design: { build: 'plate', arm: 'straight', cut: 'slot', bottom: 2.5, mid: 2, top: 2.5, gap: 28, side: 'cage', cam_mm: 20, standoffs: 8 },
    blurb: L('Seven inch with even arms for those who dive mountains instead of filming them.', 'Dağları çekmek yerine dalmak isteyenler için eşit kollu yedi inç.') }),
  frame({ id: 'firtina-8', brand: 'Borea', name: 'Fırtına 8', layout: 'truex', mass: 236, price: 119, half: [128, 128], prop: 8.6, arm: [7, 17], stack: [30.5], mount: 19, body: [48, 38, 200], res: 150, tough: 1.4,
    design: { build: 'plate', arm: 'taper', cut: 'truss', bottom: 3, mid: 2, top: 3, gap: 31, side: 'cage', cam_mm: 20, standoffs: 8 },
    blurb: L('Built around 8S and bad intentions.', '8S ve kötü niyet üzerine kuruldu.') }),
  frame({ id: 'dev-9', brand: 'Halden', name: 'Troll 9', layout: 'hx', mass: 268, price: 135, half: [148, 132], prop: 9.2, arm: [7, 18], stack: [30.5], mount: 25, body: [50, 40, 214], res: 135, tough: 1.3,
    design: { build: 'plate', arm: 'straight', cut: 'slot', bottom: 3, mid: 2.5, top: 3, gap: 33, side: 'cage', cam_mm: 20, standoffs: 8 },
    blurb: L('Nine inch freighter for heavy batteries and long afternoons.', 'Ağır bataryalar ve uzun öğleden sonraları için dokuz inçlik şilep.') }),
  frame({ id: 'kaldirac-10', brand: 'Halden', name: 'Jarl 10 Lifter', layout: 'hx', mass: 342, price: 169, half: [162, 146], prop: 10.6, arm: [8, 20], stack: [30.5], mount: 25, body: [56, 44, 236], res: 120, tough: 1.5,
    design: { build: 'plate', arm: 'straight', cut: 'truss', bottom: 3, mid: 3, top: 3, gap: 36, side: 'cage', cam_mm: 20, standoffs: 8 },
    blurb: L('Carries a cinema camera the way a five inch carries a sticker.', 'Beş inçlik sticker taşır gibi sinema kamerası taşır.') }),
];
