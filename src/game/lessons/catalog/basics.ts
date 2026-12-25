import { L } from '../../../core/i18n';
import { CIRCLE, HOVER, LAUNCH, PADS } from '../field';
import type { LessonDef, Zone } from '../types';
import { ANIM } from './anims';

const box = (x: number, y: number, z: number, hx: number, hy: number, hz = hx): Zone => ({ shape: 'box', at: [x, y, z], half: [hx, hy, hz] });
const [hx, , hz] = HOVER;
const easy = { damage: 0 as const, wind: 0, propwash: 0.5, battery: 0 as const };

export const BASICS: LessonDef[] = [
  {
    id: 'first-arm', category: 'basics', minutes: 3, level: 1, mode: 1, gameplay: easy,
    title: L('Sticks and arming', "Stick'ler ve arm"),
    blurb: L('What the two sticks do, how to arm, and the first hop.', "İki stick ne yapar, nasıl arm edilir ve ilk zıplama."),
    brief: L('Always the same order: throttle down, arm, fly, land, disarm. On a real quad the props are live the moment you arm, so keep hands and people away.', 'Sıra hep aynıdır: gaz sıfır, arm, uçuş, iniş, disarm. Gerçek drone arm edildiği anda pervaneler döner, eller ve insanlar uzakta olsun.'),
    start: { at: LAUNCH, heading: 0 },
    steps: [
      { id: 'tour', title: L('Get to know the sticks', "Stick'leri tanı"), text: L('The drone is held on the pad. Move one axis at a time, all the way.', 'Drone pistte sabit duruyor. Eksenleri tek tek, sonuna kadar oynat.'), sticks: ANIM.tour,
        goal: { type: 'sticks', moves: [
          { axis: 'throttle', to: 1, text: L('Throttle: all the way up', 'Gaz: sonuna kadar aç') }, { axis: 'throttle', to: 0, text: L('Throttle: back to zero', 'Gaz: sıfıra indir') },
          { axis: 'yaw', to: 1, text: L('Yaw right: the nose turns right', 'Yaw sağa: burun sağa döner') }, { axis: 'yaw', to: -1, text: L('Yaw left', 'Yaw sola') },
          { axis: 'pitch', to: 1, text: L('Pitch forward: the nose drops, you fly forward', 'Pitch ileri: burun iner, ileri uçarsın') }, { axis: 'pitch', to: -1, text: L('Pitch back: the nose rises, you brake', 'Pitch geri: burun kalkar, frenlersin') },
          { axis: 'roll', to: 1, text: L('Roll right', 'Roll sağa') }, { axis: 'roll', to: -1, text: L('Roll left', 'Roll sola') },
        ] } },
      { id: 'arm', title: L('Arm', 'Arm et'), text: L('Throttle fully down, then flip the arm switch. The motors start to idle.', 'Gazı tamamen kıs, sonra arm switch\'ini çevir. Motorlar rölantide dönmeye başlar.'), focus: L('Arming is blocked while the throttle is up.', 'Gaz açıkken arm edilemez.'), goal: { type: 'arm', armed: true } },
      { id: 'hop', title: L('First hop', 'İlk zıplama'), text: L('Open the throttle slowly until the drone lifts, then hold it between half a metre and three metres.', "Gazı yavaşça aç. Drone kalkınca yarım metre ile üç metre arasında tut."), sticks: ANIM.takeoff, ceiling: 14,
        goal: { type: 'hold', seconds: 3, alt: [0.4, 3] }, markers: [{ kind: 'pad', at: LAUNCH, size: [4, 0, 4] }] },
      { id: 'down', title: L('Back down', 'Geri in'), text: L('Reduce the throttle a little and let it sink. On the ground: throttle to zero, then disarm.', 'Gazı biraz kıs, bırak insin. Yere değince gazı sıfırla ve disarm et.'), sticks: ANIM.land,
        goal: { type: 'land', at: LAUNCH, r: 9, max_touch: 2.4, disarm: true }, markers: [{ kind: 'pad', at: LAUNCH, size: [18, 0, 18] }] },
    ],
    two: [{ m: 'touch', max: 2.2 }], three: [{ m: 'touch', max: 1.4 }, { m: 'resets', max: 0 }],
  },
  {
    id: 'throttle-control', category: 'basics', minutes: 4, level: 1, mode: 1, gameplay: easy, after: ['first-arm'],
    title: L('Throttle control', 'Gaz kontrolü'),
    blurb: L('Find the hover point and move between heights without overshooting.', 'Hover noktasını bul, irtifalar arasında taşmadan geçiş yap.'),
    brief: L('Throttle sets the climb rate, not the height. To stop at a new height you have to come back to the hover point before you get there.', 'Gaz irtifayı değil tırmanma hızını belirler. Yeni irtifada durmak için oraya varmadan hover noktasına dönmen gerekir.'),
    start: { at: HOVER, heading: 0 },
    steps: [
      { id: 'low', title: L('Two metres', 'İki metre'), text: L('Take off and hold about two metres. Angle mode keeps the drone level, you only work the throttle.', 'Kalk ve iki metre civarında tut. Angle modu drone\'u düz tutar, sen yalnız gazla uğraş.'), sticks: ANIM.takeoff, ceiling: 16, goal: { type: 'hold', seconds: 6, alt: [1.2, 2.8] }, markers: [{ kind: 'box', at: [hx, 2, hz], size: [5, 1.6, 5] }] },
      { id: 'high', title: L('Up to six', 'Altı metreye çık'), text: L('Climb to six metres. Take the throttle back one metre early.', 'Altı metreye tırman. Gazı bir metre erken geri al.'), sticks: ANIM.altitude, ceiling: 20, goal: { type: 'hold', seconds: 6, alt: [5.1, 6.9] }, markers: [{ kind: 'box', at: [hx, 6, hz], size: [5, 1.8, 5] }] },
      { id: 'mid', title: L('Down to three', 'Üç metreye in'), text: L('Sink to three metres and catch it. Descend with a little throttle, never with the throttle closed.', 'Üç metreye in ve yakala. Alçalırken gazı tamamen kapatma, biraz açık kalsın.'), sticks: ANIM.altitude, ceiling: 16, goal: { type: 'hold', seconds: 6, alt: [2.3, 3.7] }, markers: [{ kind: 'box', at: [hx, 3, hz], size: [5, 1.4, 5] }] },
      { id: 'fine', title: L('Half a metre of room', 'Yarım metre pay'), text: L('Now stay between 1.5 and 2.5 metres for ten seconds. Tiny movements.', 'Şimdi on saniye boyunca 1,5 ile 2,5 metre arasında kal. Çok küçük hareketler.'), sticks: ANIM.altitude, ceiling: 14, goal: { type: 'hold', seconds: 10, alt: [1.5, 2.5] }, markers: [{ kind: 'box', at: [hx, 2, hz], size: [5, 1, 5] }] },
    ],
    two: [{ m: 'alt_error', max: 0.5 }], three: [{ m: 'alt_error', max: 0.34 }, { m: 'smooth', min: 45 }, { m: 'resets', max: 0 }],
  },
  {
    id: 'hover-angle', category: 'basics', minutes: 4, level: 1, mode: 1, gameplay: easy, after: ['throttle-control'],
    title: L('Hover in Angle', "Angle'da hover"),
    blurb: L('Stay in the box with all four axes working together.', 'Dört ekseni birlikte kullanarak kutunun içinde kal.'),
    brief: L('In Angle mode a centred stick means level, not standing still. The drone keeps sliding until you lean the other way for a moment.', "Angle modunda ortadaki stick düz demektir, durmak demek değildir. Ters yöne kısa süre yatırana kadar drone kaymaya devam eder."),
    start: { at: HOVER, heading: 0 },
    steps: [
      { id: 'big', title: L('The big box', 'Büyük kutu'), text: L('Take off and stay inside the box for eight seconds.', 'Kalk ve sekiz saniye kutunun içinde kal.'), focus: L('Look at the horizon, not at the ground.', 'Yere değil ufka bak.'), sticks: ANIM.hover, goal: { type: 'hold', seconds: 8, zone: box(hx, 2.5, hz, 4, 1.8) }, markers: [{ kind: 'box', at: [hx, 2.5, hz], size: [8, 3.6, 8] }] },
      { id: 'small', title: L('Smaller', 'Daha küçük'), text: L('Same thing in a smaller box. Correct early and small.', 'Aynısı, daha küçük kutuda. Erken ve küçük düzelt.'), sticks: ANIM.hover, goal: { type: 'hold', seconds: 10, zone: box(hx, 2.3, hz, 2.5, 1.4) }, markers: [{ kind: 'box', at: [hx, 2.3, hz], size: [5, 2.8, 5] }] },
      { id: 'nose', title: L('Nose to the runway', 'Burun piste'), text: L('Keep the nose on the runway as well. Yaw does that.', 'Burnu da pistin üzerinde tut. Bunu yaw yapar.'), sticks: ANIM.hover, goal: { type: 'hold', seconds: 12, zone: box(hx, 2.3, hz, 2, 1.2), heading: { deg: 0, tol: 14 } }, markers: [{ kind: 'box', at: [hx, 2.3, hz], size: [4, 2.4, 4] }, { kind: 'arrow', at: [hx, 0.1, hz - 5], heading: 0 }] },
    ],
    two: [{ m: 'box_error', max: 1.5 }, { m: 'resets', max: 2 }], three: [{ m: 'box_error', max: 0.95 }, { m: 'smooth', min: 45 }, { m: 'resets', max: 0 }],
  },
  {
    id: 'first-moves', category: 'basics', minutes: 4, level: 1, mode: 1, gameplay: easy, after: ['hover-angle'],
    title: L('From pad to pad', 'Pistten piste'),
    blurb: L('Fly to the painted pads and stop above each one.', 'Boyalı pistlere uç ve her birinin üstünde dur.'),
    brief: L('Moving is easy, stopping is the skill. Lean, let go, glide, and lean back before you arrive.', 'Hareket etmek kolay, beceri durmaktır. Yatır, bırak, süzül ve varmadan önce ters yöne yatır.'),
    start: { at: HOVER, heading: 0 },
    steps: [
      { id: 'sides', title: L('Left, right, back to the middle', 'Sol, sağ, tekrar orta'), text: L('Keep the nose to the north and use roll. Stay one second above each pad.', 'Burnu kuzeyde tut, roll kullan. Her pistin üstünde bir saniye kal.'), sticks: ANIM.strafe,
        goal: { type: 'visit', dwell: 1, heading: { deg: 0, tol: 35 }, zones: [PADS.west, PADS.east, HOVER].map((p): Zone => ({ shape: 'cylinder', at: p, r: 2.6, h: [0.7, 5] })) } },
      { id: 'along', title: L('Forward and back', 'İleri ve geri'), text: L('Now with pitch: north pad, south pad, middle.', 'Şimdi pitch ile: kuzey pisti, güney pisti, orta.'), sticks: ANIM.strafe,
        goal: { type: 'visit', dwell: 1, heading: { deg: 0, tol: 35 }, zones: [PADS.north, PADS.south, HOVER].map((p): Zone => ({ shape: 'cylinder', at: p, r: 2.4, h: [0.7, 5] })) } },
      { id: 'round', title: L('Once around', 'Bir tur'), text: L('West, north, east, south. The same height all the way.', 'Batı, kuzey, doğu, güney. İrtifa hep aynı kalsın.'), sticks: ANIM.strafe,
        goal: { type: 'visit', dwell: 0.8, alt: [1, 3.6], zones: [PADS.west, PADS.north, PADS.east, PADS.south].map((p): Zone => ({ shape: 'cylinder', at: p, r: 2.2, h: [0.7, 4.2] })) } },
    ],
    two: [{ m: 'time', max: 180 }, { m: 'box_error', max: 2.2 }], three: [{ m: 'time', max: 115 }, { m: 'box_error', max: 1.8 }, { m: 'resets', max: 0 }],
  },
  {
    id: 'landing', category: 'basics', minutes: 3, level: 1, mode: 1, gameplay: easy, after: ['first-moves'],
    title: L('Soft landings', 'Yumuşak iniş'),
    blurb: L('Touch down slower than one metre per second, on the spot.', 'Saniyede bir metreden yavaş, tam noktaya in.'),
    brief: L('Three phases: stop above the pad, sink steadily, slow down again in the last metre. Close to the ground the drone floats on its own air cushion.', 'Üç aşama: pistin üstünde dur, sabit hızla alçal, son metrede tekrar yavaşla. Yere yakın drone kendi hava yastığında yüzer.'),
    start: { at: [hx, 4, hz], heading: 0, air: true },
    steps: [
      { id: 'middle', title: L('The middle pad', 'Orta pist'), text: L('Sink from four metres and touch down inside the painted square.', 'Dört metreden alçal ve boyalı karenin içine in.'), sticks: ANIM.land, goal: { type: 'land', at: HOVER, r: 2, max_touch: 1.6 }, markers: [{ kind: 'pad', at: HOVER, size: [4, 0, 4] }] },
      { id: 'east', title: L('The east pad', 'Doğu pisti'), text: L('Take off again, fly to the east pad and land there.', 'Tekrar kalk, doğu pistine uç ve oraya in.'), sticks: ANIM.land, goal: { type: 'land', at: PADS.east, r: 1.6, max_touch: 1.4 }, markers: [{ kind: 'pad', at: PADS.east, size: [3.2, 0, 3.2] }] },
      { id: 'home', title: L('Home', 'Eve dönüş'), text: L('And back to the launch pad. Land and disarm.', 'Şimdi kalkış pistine geri dön. İn ve disarm et.'), sticks: ANIM.land, goal: { type: 'land', at: LAUNCH, r: 1.6, max_touch: 1.2, disarm: true }, markers: [{ kind: 'pad', at: LAUNCH, size: [3.2, 0, 3.2] }] },
    ],
    two: [{ m: 'touch', max: 1.5 }, { m: 'pad', max: 1.3 }], three: [{ m: 'touch', max: 1 }, { m: 'pad', max: 0.8 }, { m: 'resets', max: 0 }],
  },
  {
    id: 'hover-acro', category: 'basics', minutes: 6, level: 2, mode: 0, gameplay: easy, after: ['hover-angle'],
    title: L('Hover in Acro', "Acro'da hover"),
    blurb: L('No self-levelling any more: the drone stays the way you leave it.', 'Artık kendi kendine düzelmek yok: drone nasıl bırakırsan öyle kalır.'),
    brief: L('In Acro the stick sets a rotation speed. A nudge leans the drone, a nudge back levels it. This one skill opens everything else.', "Acro'da stick dönüş hızını belirler. Bir dokunuş yatırır, ters dokunuş düzeltir. Bu beceri geri kalan her şeyin kapısını açar."),
    start: { at: [hx, 4, hz], heading: 0, air: true },
    steps: [
      { id: 'feel', title: L('Nudge and level', 'Dokun ve düzelt'), text: L('Lean with a short nudge, then level with the opposite nudge. Stay in the big box.', 'Kısa bir dokunuşla yatır, sonra ters dokunuşla düzelt. Büyük kutuda kal.'), sticks: ANIM.nudge, goal: { type: 'hold', seconds: 7, zone: box(hx, 4, hz, 6, 3) }, markers: [{ kind: 'box', at: [hx, 4, hz], size: [12, 6, 12] }] },
      { id: 'mid', title: L('Five metre box', 'Beş metrelik kutu'), text: L('Correct the lean as soon as you see it, long before the drone moves.', 'Yatışı gördüğün anda düzelt, drone daha hareket etmeden.'), focus: L('Eyes on the horizon.', 'Gözler ufukta.'), sticks: ANIM.nudge, goal: { type: 'hold', seconds: 10, zone: box(hx, 3.5, hz, 3.2, 2) }, markers: [{ kind: 'box', at: [hx, 3.5, hz], size: [6.4, 4, 6.4] }] },
      { id: 'tight', title: L('Three metre box', 'Üç metrelik kutu'), text: L('Twelve seconds in the small box with the nose to the runway.', 'Burun pistte, küçük kutuda on iki saniye.'), sticks: ANIM.nudge, goal: { type: 'hold', seconds: 12, zone: box(hx, 3, hz, 1.8, 1.4), heading: { deg: 0, tol: 20 } }, markers: [{ kind: 'box', at: [hx, 3, hz], size: [3.6, 2.8, 3.6] }] },
    ],
    two: [{ m: 'box_error', max: 1.7 }, { m: 'resets', max: 3 }], three: [{ m: 'box_error', max: 1 }, { m: 'smooth', min: 42 }, { m: 'resets', max: 0 }],
  },
];

const los = (h: number, hy = 1.6): Zone => box(hx, 2.6, hz, h, hy);
export const ORIENTATION: LessonDef[] = [
  {
    id: 'turn-in-place', category: 'orientation', minutes: 4, level: 1, mode: 1, gameplay: easy, after: ['hover-angle'],
    title: L('Turning on the spot', 'Yerinde dönüş'),
    blurb: L('Yaw through all four directions while the drone stays put.', 'Drone yerinde dururken dört yöne de dön.'),
    brief: L('While the nose turns, the sideways drift stays where it was. What was forward a second ago is now to the side.', 'Burun dönerken kayma yönü değişmez. Bir saniye önce ileri olan yön şimdi yan taraftır.'),
    start: { at: [hx, 2.5, hz], heading: 0, air: true },
    steps: [
      { id: 'east', title: L('Face east', 'Doğuya bak'), text: L('Turn the nose right towards the gates and hold it there.', 'Burnu sağa, kapılara doğru çevir ve orada tut.'), sticks: ANIM.yaw, goal: { type: 'hold', seconds: 4, zone: box(hx, 2.5, hz, 4, 1.8), heading: { deg: 90, tol: 18 } }, markers: [{ kind: 'arrow', at: [hx + 6, 0.1, hz], heading: 90 }, { kind: 'box', at: [hx, 2.5, hz], size: [8, 3.6, 8], color: 'info' }] },
      { id: 'south', title: L('Face the pits', 'Pilot alanına bak'), text: L('Another quarter turn. Now you look back at the tents.', 'Çeyrek tur daha. Şimdi çadırlara bakıyorsun.'), sticks: ANIM.yaw, goal: { type: 'hold', seconds: 4, zone: box(hx, 2.5, hz, 4, 1.8), heading: { deg: 180, tol: 18 } }, markers: [{ kind: 'arrow', at: [hx, 0.1, hz + 6], heading: 180 }, { kind: 'box', at: [hx, 2.5, hz], size: [8, 3.6, 8], color: 'info' }] },
      { id: 'west', title: L('Face west', 'Batıya bak'), text: L('And on to the cone circle.', 'Şimdi koni çemberine doğru.'), sticks: ANIM.yaw, goal: { type: 'hold', seconds: 4, zone: box(hx, 2.5, hz, 4, 1.8), heading: { deg: 270, tol: 18 } }, markers: [{ kind: 'arrow', at: [hx - 6, 0.1, hz], heading: 270 }, { kind: 'box', at: [hx, 2.5, hz], size: [8, 3.6, 8], color: 'info' }] },
      { id: 'spin', title: L('Steady turn', 'Sabit dönüş'), text: L('Keep turning slowly at an even speed and stay in the box.', 'Sabit hızla yavaşça dönmeye devam et ve kutuda kal.'), sticks: ANIM.yaw, goal: { type: 'hold', seconds: 9, zone: box(hx, 2.5, hz, 5, 2), yaw_rate: [20, 80] }, markers: [{ kind: 'box', at: [hx, 2.5, hz], size: [10, 4, 10] }] },
    ],
    two: [{ m: 'box_error', max: 2.4 }, { m: 'resets', max: 2 }], three: [{ m: 'box_error', max: 1.5 }, { m: 'smooth', min: 45 }, { m: 'resets', max: 0 }],
  },
  {
    id: 'side-in', category: 'orientation', minutes: 4, level: 2, mode: 1, camera: 'los', gameplay: easy, after: ['turn-in-place'],
    title: L('Line of sight: side-in', 'Gözle uçuş: yan duruş'),
    blurb: L('Goggles off. Hover while you see the drone from the side.', 'Gözlük yok. Drone\'u yandan görürken hover yap.'),
    brief: L('Every real flight starts and ends without a camera view you can trust. Put yourself into the cockpit: right is always the right of the drone.', 'Her gerçek uçuş, güvenebileceğin bir kamera görüntüsü olmadan başlar ve biter. Kendini kokpite koy: sağ, her zaman drone\'un sağıdır.'),
    start: { at: HOVER, heading: 0 },
    steps: [
      { id: 'tail', title: L('Tail-in', 'Kuyruk sana dönük'), text: L('Take off and hover with the tail towards you. Left is left, as you are used to.', 'Kalk, kuyruk sana dönük hover yap. Sol soldur, alıştığın gibi.'), sticks: ANIM.hover, goal: { type: 'hold', seconds: 6, zone: los(3.5), heading: { deg: 0, tol: 30 } }, markers: [{ kind: 'box', at: [hx, 2.6, hz], size: [7, 3.2, 7] }] },
      { id: 'right', title: L('Nose to the right', 'Burun sağda'), text: L('Quarter turn to the right. Pitch now moves the drone sideways for you.', 'Sağa çeyrek tur. Pitch artık senin için yana hareket demek.'), sticks: ANIM.yaw, goal: { type: 'hold', seconds: 7, zone: los(3.5), heading: { deg: 90, tol: 25 } }, markers: [{ kind: 'box', at: [hx, 2.6, hz], size: [7, 3.2, 7] }, { kind: 'arrow', at: [hx + 5, 0.1, hz], heading: 90 }] },
      { id: 'left', title: L('Nose to the left', 'Burun solda'), text: L('Now half a turn, nose to the left. Hold it.', 'Şimdi yarım tur, burun sola. Tut.'), sticks: ANIM.yaw, goal: { type: 'hold', seconds: 7, zone: los(3.5), heading: { deg: 270, tol: 25 } }, markers: [{ kind: 'box', at: [hx, 2.6, hz], size: [7, 3.2, 7] }, { kind: 'arrow', at: [hx - 5, 0.1, hz], heading: 270 }] },
      { id: 'land', title: L('Land by eye', 'Gözle in'), text: L('Turn the tail towards you and land on the painted square.', 'Kuyruğu kendine çevir ve boyalı kareye in.'), sticks: ANIM.land, goal: { type: 'land', at: HOVER, r: 2.4, max_touch: 1.6 }, markers: [{ kind: 'pad', at: HOVER, size: [4.8, 0, 4.8] }] },
    ],
    two: [{ m: 'box_error', max: 2 }, { m: 'resets', max: 3 }], three: [{ m: 'box_error', max: 1.3 }, { m: 'touch', max: 1.3 }, { m: 'resets', max: 0 }],
  },
  {
    id: 'nose-in', category: 'orientation', minutes: 5, level: 2, mode: 1, camera: 'los', gameplay: easy, after: ['side-in'],
    title: L('Line of sight: nose-in', 'Gözle uçuş: burun sana dönük'),
    blurb: L('The drone looks at you and left becomes right.', 'Drone sana bakar, sol ile sağ yer değiştirir.'),
    brief: L('A trick that helps: push the roll stick towards the side the drone is falling to, as if you wanted to prop it up.', 'İşe yarayan bir numara: drone hangi tarafa düşüyorsa roll stick\'ini o tarafa it, altına destek koyar gibi.'),
    start: { at: HOVER, heading: 0 },
    steps: [
      { id: 'turn', title: L('Turn it around', 'Çevir'), text: L('Take off, then half a turn until the camera looks at you.', 'Kalk, sonra kamera sana bakana kadar yarım tur dön.'), sticks: ANIM.yaw, goal: { type: 'hold', seconds: 7, zone: los(4, 1.9), heading: { deg: 180, tol: 30 } }, markers: [{ kind: 'box', at: [hx, 2.6, hz], size: [8, 3.8, 8] }, { kind: 'arrow', at: [hx, 0.1, hz + 5], heading: 180 }] },
      { id: 'pads', title: L('Pad to pad, nose-in', 'Burun sana dönük, pistten piste'), text: L('Visit the west pad and the east pad while the drone keeps looking at you.', 'Drone sana bakmaya devam ederken batı ve doğu pistlerine git.'), sticks: ANIM.strafe, goal: { type: 'visit', dwell: 1, heading: { deg: 180, tol: 40 }, zones: [PADS.west, PADS.east, HOVER].map((p): Zone => ({ shape: 'cylinder', at: p, r: 3, h: [0.6, 6] })) } },
      { id: 'land', title: L('Land nose-in', 'Burun sana dönük in'), text: L('Stay nose-in and land in the middle.', 'Drone sana bakarken ortaya in.'), sticks: ANIM.land, goal: { type: 'land', at: HOVER, r: 2.6, max_touch: 1.6 }, markers: [{ kind: 'pad', at: HOVER, size: [5.2, 0, 5.2] }] },
    ],
    two: [{ m: 'time', max: 95 }, { m: 'resets', max: 3 }], three: [{ m: 'time', max: 65 }, { m: 'touch', max: 1.3 }, { m: 'resets', max: 0 }],
  },
  {
    id: 'square', category: 'orientation', minutes: 4, level: 2, mode: 0, gameplay: easy, after: ['hover-acro'],
    title: L('Square without yaw', 'Yaw\'sız kare'),
    blurb: L('Fly the four pads in Acro, the nose always to the north.', "Acro'da dört pisti dolaş, burun hep kuzeyde."),
    brief: L('Roll and pitch move you, yaw only points the camera. Keeping them apart in your head makes every orbit and every gap easier later.', 'Seni roll ve pitch taşır, yaw yalnız kamerayı çevirir. Bunları kafanda ayırırsan ileride her orbit ve gap kolaylaşır.'),
    start: { at: [hx, 3, hz], heading: 0, air: true },
    steps: [
      { id: 'cw', title: L('Clockwise', 'Saat yönünde'), text: L('West, north, east, south. Stop for a moment above each pad.', 'Batı, kuzey, doğu, güney. Her pistin üstünde kısa süre dur.'), sticks: ANIM.strafe, goal: { type: 'visit', dwell: 0.6, heading: { deg: 0, tol: 25 }, zones: [PADS.west, PADS.north, PADS.east, PADS.south].map((p): Zone => ({ shape: 'cylinder', at: p, r: 2.6, h: [1, 5.5] })) } },
      { id: 'ccw', title: L('And back', 'Şimdi tersi'), text: L('The other way round, without stopping this time. Same height.', 'Şimdi ters yönde ve durmadan. İrtifa aynı kalsın.'), sticks: ANIM.strafe, goal: { type: 'visit', heading: { deg: 0, tol: 25 }, alt: [1.5, 4.8], zones: [PADS.east, PADS.north, PADS.west, PADS.south].map((p): Zone => ({ shape: 'cylinder', at: p, r: 2.6, h: [1, 5.5] })) } },
    ],
    two: [{ m: 'time', max: 80 }, { m: 'resets', max: 3 }], three: [{ m: 'time', max: 50 }, { m: 'smooth', min: 42 }, { m: 'resets', max: 0 }],
  },
  {
    id: 'slow-circle', category: 'orientation', minutes: 5, level: 2, mode: 0, gameplay: easy, after: ['square'],
    title: L('Slow circles', 'Yavaş daireler'),
    blurb: L('Around the cones at walking pace, nose along the line.', 'Konilerin etrafında yürüme hızında, burun çizgi yönünde.'),
    brief: L('A slow circle needs all four axes at once. Yaw turns the nose, roll keeps you from sliding out, pitch sets the pace, throttle holds the height.', 'Yavaş bir daire dört ekseni aynı anda ister. Yaw burnu çevirir, roll dışarı kaymayı önler, pitch tempoyu, gaz irtifayı ayarlar.'),
    start: { at: [CIRCLE.at[0], 2.5, CIRCLE.at[2] + CIRCLE.r], heading: 270, air: true },
    steps: [
      { id: 'right', title: L('Clockwise', 'Saat yönünde'), text: L('One lap to the right along the cones, not faster than you could jog.', 'Koniler boyunca sağa bir tur, hafif koşu temposunu geçme.'), sticks: ANIM.turn, goal: { type: 'path', path: { kind: 'circle', at: [CIRCLE.at[0], 2.5, CIRCLE.at[2]], r: CIRCLE.r, from: 180, turns: 1 }, radius: 3, speed: [1, 7] }, markers: [{ kind: 'path', path: { kind: 'circle', at: [CIRCLE.at[0], 2.5, CIRCLE.at[2]], r: CIRCLE.r, from: 180, turns: 1 } }] },
      { id: 'left', title: L('Counter clockwise', 'Saat yönünün tersine'), text: L('And one lap to the left. Most pilots have a weak side, find yours.', 'Şimdi sola bir tur. Çoğu pilotun zayıf bir tarafı vardır, seninkini bul.'), start: { at: [CIRCLE.at[0], 2.5, CIRCLE.at[2] + CIRCLE.r], heading: 90, air: true }, sticks: ANIM.turn, goal: { type: 'path', path: { kind: 'circle', at: [CIRCLE.at[0], 2.5, CIRCLE.at[2]], r: CIRCLE.r, from: 180, turns: -1 }, radius: 3, speed: [1, 7] }, markers: [{ kind: 'path', path: { kind: 'circle', at: [CIRCLE.at[0], 2.5, CIRCLE.at[2]], r: CIRCLE.r, from: 180, turns: -1 } }] },
    ],
    two: [{ m: 'path_error', max: 2.1 }, { m: 'accuracy', min: 65 }], three: [{ m: 'path_error', max: 1.1 }, { m: 'accuracy', min: 90 }, { m: 'resets', max: 0 }],
  },
];
