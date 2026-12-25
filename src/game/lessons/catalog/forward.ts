import { L } from '../../../core/i18n';
import { ACRO_BOX, CIRCLE, EIGHT, slalomPoles } from '../field';
import type { LessonDef, PathSpec } from '../types';
import { ANIM } from './anims';

const strip = (y: number): PathSpec => ({ kind: 'points', points: [[0, y, 34], [0, y, 0], [0, y, -35], [0, y, -72]] });
const [cx, , cz] = CIRCLE.at;
const circle = (y: number, r: number, turns: number): PathSpec => ({ kind: 'circle', at: [cx, y, cz], r, from: 180, turns });
const eight = (y: number, laps: number): PathSpec => ({ kind: 'eight', a: [EIGHT.a[0], y, EIGHT.a[2]], b: [EIGHT.b[0], y, EIGHT.b[2]], r: EIGHT.r, laps });
const slalom = (y: number): PathSpec => ({ kind: 'slalom', poles: slalomPoles(y), side: 3.6, lead: 9 });
const calm = { damage: 1 as const, wind: 0.3, battery: 0 as const };

export const FORWARD: LessonDef[] = [
  {
    id: 'cruise', category: 'forward', minutes: 4, level: 2, gameplay: calm, after: ['hover-acro'],
    title: L('Straight and level', 'Düz ve sabit irtifa'),
    blurb: L('Down the runway at one height, first slowly, then with some speed.', 'Pist boyunca tek irtifada, önce yavaş, sonra hızlı.'),
    brief: L('Leaning forward turns lift into speed, so the same throttle lets you sink. Lean and throttle always move together.', 'Öne yatınca kaldırma kuvvetinin bir kısmı hıza dönüşür, aynı gazla çökersin. Yatış ve gaz hep birlikte hareket eder.'),
    start: { at: [0, 3, 38], heading: 0, air: true },
    steps: [
      { id: 'slow', title: L('At an easy pace', 'Rahat tempoda'), text: L('Fly the hundred metres at five to ten metres per second. Hold three metres of height.', 'Yüz metreyi saniyede beş ila on metre hızla uç. Üç metre irtifayı koru.'), sticks: ANIM.forward, goal: { type: 'path', path: strip(3), radius: 3, speed: [4, 11], alt: [1.8, 4.4] }, markers: [{ kind: 'path', path: strip(3) }] },
      { id: 'fast', title: L('Faster', 'Daha hızlı'), text: L('Again with twelve to twenty metres per second. Lean once, hold it, and trim the height with the throttle.', 'Bir daha, bu kez saniyede on iki ila yirmi metre. Bir kez yatır, öyle tut, irtifayı gazla ayarla.'), start: { at: [0, 3, 44], heading: 0, air: true }, sticks: ANIM.forward, demo: [{ do: 'fly', path: { kind: 'points', points: [[0, 3, 44], [0, 3, 0], [0, 3, -35], [0, 3, -74]] }, speed: 15, accel: 7 }, { do: 'level', s: 1 }], goal: { type: 'path', path: strip(3), radius: 3, speed: [9, 21], alt: [1.8, 4.4] }, markers: [{ kind: 'path', path: strip(3) }] },
    ],
    two: [{ m: 'alt_error', max: 0.9 }, { m: 'accuracy', min: 60 }], three: [{ m: 'alt_error', max: 0.45 }, { m: 'accuracy', min: 82 }, { m: 'resets', max: 0 }],
  },
  {
    id: 'braking', category: 'forward', minutes: 3, level: 2, gameplay: calm, after: ['cruise'],
    title: L('Stop on the spot', 'Nokta fren'),
    blurb: L('Come in fast, brake with the nose and stand still in the box.', 'Hızlı gel, burunla frenle ve kutunun içinde dur.'),
    brief: L('The nose goes up, the throttle comes down, otherwise the brake becomes a climb. Level out just before you stand still.', 'Burun kalkar, gaz iner. Yoksa fren tırmanışa dönüşür. Tam durmadan hemen önce düzelt.'),
    start: { at: [0, 3, 38], heading: 0, air: true },
    steps: [
      { id: 'run', title: L('Run up', 'Hızlan'), text: L('Accelerate down the runway through the first marker with at least eight metres per second.', 'Pist boyunca hızlan, ilk işaretten en az saniyede sekiz metreyle geç.'), sticks: ANIM.forward, goal: { type: 'visit', zones: [{ shape: 'box', at: [0, 3, 0], half: [5, 2.5, 3] }], speed: [8, 40] }, markers: [{ kind: 'box', at: [0, 3, 0], size: [10, 5, 6] }], demo: [{ do: 'fly', path: { kind: 'points', points: [[0, 3, 38], [0, 3, 0], [0, 3, -14]] }, speed: 12, accel: 7 }] },
      { id: 'stop', title: L('Brake', 'Frenle'), text: L('Stop inside the box and stay there for three seconds. Do not climb while you brake.', 'Kutunun içinde dur ve üç saniye kal. Frenlerken tırmanma.'), sticks: ANIM.brake, time_limit: 22, ceiling: 12, goal: { type: 'hold', seconds: 3, zone: { shape: 'box', at: [0, 3, -42], half: [4, 2, 4] }, speed: [0, 2.2] }, markers: [{ kind: 'box', at: [0, 3, -42], size: [8, 4, 8] }] },
      { id: 'short', title: L('Shorter', 'Daha kısa'), text: L('Same start, but the box is closer and smaller.', 'Aynı başlangıç, ama kutu daha yakın ve daha küçük.'), start: { at: [0, 3, 38], heading: 0, air: true }, sticks: ANIM.brake, time_limit: 14, ceiling: 10, demo: [{ do: 'fly', path: { kind: 'points', points: [[0, 3, 38], [0, 3, 10], [0, 3, -13], [0, 3, -15]] }, speed: 13, accel: 6, stop: true }, { do: 'hover', at: [0, 3, -15], heading: 0, s: 3 }], goal: { type: 'hold', seconds: 2, zone: { shape: 'box', at: [0, 3, -15], half: [3, 1.8, 3] }, speed: [0, 2] }, markers: [{ kind: 'box', at: [0, 3, -15], size: [6, 3.6, 6] }] },
    ],
    two: [{ m: 'time', max: 30 }, { m: 'box_error', max: 2.3 }], three: [{ m: 'time', max: 24 }, { m: 'box_error', max: 1.5 }, { m: 'resets', max: 0 }],
  },
  {
    id: 'coordinated-turn', category: 'forward', minutes: 5, level: 2, gameplay: calm, after: ['cruise', 'slow-circle'],
    title: L('Coordinated turns', 'Koordineli viraj'),
    blurb: L('Roll and yaw together so that the nose follows the flight path.', 'Roll ve yaw birlikte, burun uçuş yolunu takip etsin.'),
    brief: L('Roll in first, then add yaw to the same side and a touch of back stick. If the world slides sideways through the picture, the mix is wrong.', 'Önce roll ile yatır, sonra aynı yöne yaw ve hafif geri pitch ekle. Görüntü yana kayıyorsa karışım yanlıştır.'),
    start: { at: [cx, 3, cz + 14], heading: 270, air: true },
    steps: [
      { id: 'right', title: L('Right turn', 'Sağ viraj'), text: L('One and a half laps to the right. Keep the skid gauge in the middle.', 'Sağa bir buçuk tur. Kayma göstergesini ortada tut.'), focus: L('Same side for roll and yaw.', 'Roll ve yaw aynı yöne.'), sticks: ANIM.turn, goal: { type: 'path', path: circle(3, 14, 1.5), radius: 3.5, speed: [5, 13], slip: 22 }, markers: [{ kind: 'path', path: circle(3, 14, 1.5) }] },
      { id: 'left', title: L('Left turn', 'Sol viraj'), text: L('The same to the left.', 'Aynısı sola.'), start: { at: [cx, 3, cz + 14], heading: 90, air: true }, sticks: ANIM.turn, goal: { type: 'path', path: circle(3, 14, -1.5), radius: 3.5, speed: [5, 13], slip: 22 }, markers: [{ kind: 'path', path: circle(3, 14, -1.5) }] },
    ],
    two: [{ m: 'slip', max: 16 }, { m: 'accuracy', min: 60 }], three: [{ m: 'slip', max: 10 }, { m: 'accuracy', min: 82 }, { m: 'resets', max: 0 }],
  },
  {
    id: 'level-turns', category: 'forward', minutes: 5, level: 3, gameplay: calm, after: ['coordinated-turn'],
    title: L('Height in the turn', 'Virajda irtifa'),
    blurb: L('Steeper and faster, but not a metre up or down.', 'Daha dik ve hızlı, ama bir metre bile inip çıkmadan.'),
    brief: L('At 45 degrees of bank you need about 40 percent more lift, at 60 degrees twice as much. Add it as you bank, take it away as you roll out.', '45 derece yatışta yaklaşık yüzde 40, 60 derecede iki kat fazla kaldırma gerekir. Yatırırken ekle, çıkarken geri al.'),
    start: { at: [cx, 4, cz + 13], heading: 270, air: true },
    steps: [
      { id: 'right', title: L('Two laps right', 'Sağa iki tur'), text: L('Stay between three and five metres at eight metres per second or more.', 'Üç ile beş metre arasında kal, hız en az saniyede sekiz metre.'), sticks: ANIM.turn, goal: { type: 'path', path: circle(4, 13, 2), radius: 3.5, speed: [7, 16], alt: [3, 5] }, markers: [{ kind: 'path', path: circle(4, 13, 2) }], demo: [{ do: 'fly', path: circle(4, 13, 2.05), speed: 9.5, accel: 6 }, { do: 'level', s: 1 }] },
      { id: 'left', title: L('Two laps left', 'Sola iki tur'), text: L('And to the left. Ease the throttle before you level the wings.', 'Şimdi sola. Düzeltmeden önce gazı azalt.'), start: { at: [cx, 4, cz + 13], heading: 90, air: true }, sticks: ANIM.turn, goal: { type: 'path', path: circle(4, 13, -2), radius: 3.5, speed: [7, 16], alt: [3, 5] }, markers: [{ kind: 'path', path: circle(4, 13, -2) }], demo: [{ do: 'fly', path: circle(4, 13, -2.05), speed: 9.5, accel: 6 }, { do: 'level', s: 1 }] },
    ],
    two: [{ m: 'alt_error', max: 0.8 }, { m: 'accuracy', min: 55 }], three: [{ m: 'alt_error', max: 0.5 }, { m: 'accuracy', min: 78 }, { m: 'resets', max: 0 }],
  },
  {
    id: 'slalom', category: 'forward', minutes: 4, level: 3, gameplay: calm, after: ['coordinated-turn'],
    title: L('Slalom', 'Slalom'),
    blurb: L('Left and right through the poles with one flowing rhythm.', 'Direklerin arasından tek bir ritimle sağa sola.'),
    brief: L('Start the next turn while you are still in this one. The drone needs a quarter of a second to change sides, your eyes should be there already.', 'Bu virajın içindeyken bir sonrakini başlat. Drone\'un taraf değiştirmesi çeyrek saniye sürer, gözlerin çoktan orada olmalı.'),
    start: { at: [-28, 2.5, 40], heading: 0, air: true },
    steps: [
      { id: 'learn', title: L('Find the rhythm', 'Ritmi bul'), text: L('Follow the line between the poles. Slow is fine, flowing matters.', 'Direklerin arasındaki çizgiyi takip et. Yavaş olabilir, akıcı olması önemli.'), sticks: ANIM.weave, goal: { type: 'path', path: slalom(2.5), radius: 2.8, speed: [2, 14] }, markers: [{ kind: 'path', path: slalom(2.5) }] },
      { id: 'pace', title: L('With pace', 'Tempolu'), text: L('Again, not slower than six metres per second.', 'Bir daha, saniyede altı metrenin altına düşmeden.'), start: { at: [-28, 2.5, 42], heading: 0, air: true }, sticks: ANIM.weave, time_limit: 24, goal: { type: 'path', path: slalom(2.5), radius: 2.8, speed: [5.5, 18] }, markers: [{ kind: 'path', path: slalom(2.5) }], demo: [{ do: 'fly', path: slalom(2.5), speed: 8.5, accel: 6 }, { do: 'level', s: 1 }] },
    ],
    two: [{ m: 'time', max: 42 }, { m: 'path_error', max: 1.8 }], three: [{ m: 'time', max: 32 }, { m: 'path_error', max: 1.2 }, { m: 'resets', max: 0 }],
  },
  {
    id: 'figure-eight', category: 'forward', minutes: 5, level: 3, gameplay: calm, after: ['slalom', 'level-turns'],
    title: L('Figure eight', 'Sekiz çizme'),
    blurb: L('Left turn, right turn and the change of bank in between.', 'Sol viraj, sağ viraj ve aradaki yatış değişimi.'),
    brief: L('The hard part is the crossing: the drone is level for a moment and wants to climb. Dip the throttle there.', 'Zor kısmı kesişme noktasıdır: drone bir an düzleşir ve tırmanmak ister. Tam orada gazı biraz kıs.'),
    start: { at: [(EIGHT.a[0] + EIGHT.b[0]) / 2, 3, EIGHT.a[2] - 1], heading: 225, air: true },
    steps: [
      { id: 'one', title: L('One eight', 'Bir sekiz'), text: L('Around both pylons, once. Follow the line.', 'İki direğin etrafında bir kez. Çizgiyi takip et.'), sticks: ANIM.weave, goal: { type: 'path', path: eight(3, 1), radius: 3.2, speed: [3, 14] }, markers: [{ kind: 'path', path: eight(3, 1) }] },
      { id: 'three', title: L('Three in a row', 'Arka arkaya üç'), text: L('Three without a break, height between two and four metres.', 'Ara vermeden üç tane, irtifa iki ile dört metre arasında.'), sticks: ANIM.weave, goal: { type: 'path', path: eight(3, 3), radius: 3.2, speed: [4.5, 16], alt: [1.9, 4.1] }, markers: [{ kind: 'path', path: eight(3, 3) }] },
    ],
    two: [{ m: 'path_error', max: 2 }, { m: 'alt_error', max: 0.9 }], three: [{ m: 'path_error', max: 1.4 }, { m: 'alt_error', max: 0.55 }, { m: 'accuracy', min: 78 }],
  },
];

const [ax, , az] = ACRO_BOX;
const up = (y: number, z = az): LessonDef['start'] => ({ at: [ax, y, z], heading: 0, air: true });
export const ACRO: LessonDef[] = [
  {
    id: 'yaw-spin', category: 'acro', minutes: 3, level: 2, gameplay: calm, after: ['hover-acro'],
    title: L('Flat spin', 'Düz yaw spin'),
    blurb: L('A full turn about the yaw axis, on the spot and then on the move.', 'Yaw ekseninde tam tur, önce yerinde, sonra hareket halinde.'),
    brief: L('The path does not care where the nose points. Keep the drone level and it glides on while you look around once.', 'Uçuş yolu burnun nereye baktığına aldırmaz. Drone düz kaldıkça sen etrafa bakarken o süzülmeye devam eder.'),
    start: up(8), steps: [
      { id: 'spot', title: L('On the spot', 'Yerinde'), text: L('Full yaw for one turn, stop with the nose to the north again.', 'Tam yaw ile bir tur at, burun tekrar kuzeyde dur.'), sticks: ANIM.spin, goal: { type: 'trick', any: ['yaw_spin'], count: 1 } },
      { id: 'moving', title: L('While moving', 'Hareket halinde'), text: L('Fly forward at a moderate speed, level out, spin once and fly on.', 'Orta hızda ileri uç, düzelt, bir tur dön ve uçmaya devam et.'), sticks: ANIM.spin, start: { at: [0, 8, 40], heading: 0, air: true, speed: 6 }, goal: { type: 'trick', any: ['yaw_spin'], count: 1 } },
    ],
    two: [{ m: 'over_rotation', max: 45 }, { m: 'resets', max: 2 }], three: [{ m: 'over_rotation', max: 25 }, { m: 'drop', max: 1.5 }, { m: 'resets', max: 0 }],
  },
  {
    id: 'roll', category: 'acro', minutes: 4, level: 2, gameplay: calm, after: ['hover-acro'],
    title: L('Rolls', 'Roll'),
    blurb: L('Punch, full stick, catch. Your first aerobatics.', 'Gaz ver, tam stick, yakala. İlk akrobasin.'),
    brief: L('Throttle up for a third of a second, close it, roll all the way, open it when the horizon is back. Never push throttle while upside down.', 'Üçte bir saniye gaz, kapat, sonuna kadar roll, ufuk gelince tekrar aç. Tersken asla gaz verme.'),
    start: up(15), steps: [
      { id: 'right', title: L('Roll right', 'Sağa roll'), text: L('A short punch, then the roll stick fully to the right until the horizon is level again.', "Kısa bir gaz, sonra ufuk tekrar düzelene kadar roll stick'i tam sağa."), sticks: ANIM.roll, floor: 3, goal: { type: 'trick', any: ['roll'], count: 1 } },
      { id: 'left', title: L('And left', 'Şimdi sola'), text: L('Same thing to the left. Climb back first if you need to.', 'Aynısı sola. Gerekirse önce tekrar yüksel.'), sticks: ANIM.roll, floor: 3, goal: { type: 'trick', any: ['roll'], count: 1 }, demo: [{ do: 'punch', throttle: 0.62, s: 0.4 }, { do: 'rotate', axis: 'roll', deg: -360, rate: 600, throttle: 0.12 }, { do: 'level', s: 1.4 }, { do: 'punch', throttle: 0.62, s: 0.4 }, { do: 'rotate', axis: 'roll', deg: -360, rate: 600, throttle: 0.12 }, { do: 'level', s: 1.4 }] },
      { id: 'three', title: L('Three clean ones', 'Üç temiz roll'), text: L('Three rolls that lose less than three metres each.', 'Her birinde üç metreden az irtifa kaybederek üç roll.'), sticks: ANIM.roll, floor: 3, goal: { type: 'trick', any: ['roll'], count: 3, max_drop: 3 } },
    ],
    two: [{ m: 'over_rotation', max: 35 }, { m: 'drop', max: 2.5 }], three: [{ m: 'over_rotation', max: 18 }, { m: 'drop', max: 1.2 }, { m: 'resets', max: 0 }],
  },
  {
    id: 'flip', category: 'acro', minutes: 4, level: 2, gameplay: calm, after: ['roll'],
    title: L('Flips', 'Flip'),
    blurb: L('Over the pitch axis, backwards and forwards.', 'Pitch ekseninde, geriye ve öne.'),
    brief: L('A flip is a roll seen from another side. Backwards you see the sky first, forwards the ground, which feels worse than it is.', 'Flip, roll\'un başka taraftan görünüşüdür. Geriye flip\'te önce gökyüzünü, öne flip\'te yeri görürsün. Göründüğünden kolaydır.'),
    start: up(16), steps: [
      { id: 'back', title: L('Back flip', 'Geriye flip'), text: L('Punch, close the throttle, pull the pitch stick fully back until the horizon returns.', "Gaz ver, kapat, ufuk geri gelene kadar pitch stick'i tam geri çek."), sticks: ANIM.flip, floor: 3, goal: { type: 'trick', any: ['back_flip'], count: 1 } },
      { id: 'front', title: L('Front flip', 'Öne flip'), text: L('Now forwards. The ground fills the picture for a moment, keep the stick where it is.', "Şimdi öne. Görüntü bir an yerle dolacak, stick'i bırakma."), sticks: ANIM.flip, floor: 3, goal: { type: 'trick', any: ['front_flip'], count: 1 } },
      { id: 'both', title: L('Two more', 'İki tane daha'), text: L('Two flips of your choice, each with less than three metres of height loss.', 'İstediğin yönde iki flip daha, her birinde irtifa kaybı üç metreden az.'), sticks: ANIM.flip, floor: 3, goal: { type: 'trick', any: ['back_flip', 'front_flip'], count: 2, max_drop: 3 } },
    ],
    two: [{ m: 'over_rotation', max: 35 }, { m: 'drop', max: 2.5 }], three: [{ m: 'over_rotation', max: 18 }, { m: 'drop', max: 1.2 }, { m: 'resets', max: 0 }],
  },
  {
    id: 'rolling-line', category: 'acro', minutes: 4, level: 3, gameplay: calm, after: ['roll', 'cruise'],
    title: L('Rolls on the move', 'Uçarken roll'),
    blurb: L('Roll in fast forward flight and keep the line.', 'Hızlı ileri uçuşta roll at, hattını bozma.'),
    brief: L('With forward speed a roll bends the path to the side you roll to. Raise the nose a little before you start and the line stays straight.', 'İleri hızda roll, yolu döndüğün tarafa büker. Başlamadan önce burnu biraz kaldırırsan hat düz kalır.'),
    start: { at: [0, 9, 40], heading: 0, air: true, speed: 9 }, steps: [
      { id: 'one', title: L('One roll', 'Tek roll'), text: L('Fly down the runway and roll once above the middle.', 'Pist boyunca uç ve ortada bir roll at.'), sticks: ANIM.roll, floor: 2.5, goal: { type: 'trick', any: ['roll'], count: 1, max_drop: 3.5 } },
      { id: 'double', title: L('Double roll', 'Çift roll'), text: L('From a new start: two turns without a stop in between.', 'Yeni bir başlangıçla: arada durmadan iki tur.'), start: { at: [0, 12, 40], heading: 0, air: true, speed: 9 }, sticks: ANIM.roll, floor: 2.5, goal: { type: 'trick', any: ['roll'], count: 2 }, demo: [{ do: 'punch', throttle: 0.8, s: 0.45 }, { do: 'rotate', axis: 'roll', deg: 720, rate: 640, throttle: 0.05 }, { do: 'level', s: 2 }] },
    ],
    two: [{ m: 'over_rotation', max: 40 }, { m: 'resets', max: 2 }], three: [{ m: 'over_rotation', max: 22 }, { m: 'drop', max: 2 }, { m: 'resets', max: 0 }],
  },
  {
    id: 'inverted', category: 'acro', minutes: 4, level: 3, gameplay: calm, after: ['roll', 'flip'],
    title: L('Inverted', 'Ters uçuş'),
    blurb: L('Hang upside down and look at the world for a second.', 'Baş aşağı asılı kal, dünyaya bir saniye tersten bak.'),
    brief: L('Upside down you are falling, so you need height and upward speed before you turn over. Throttle stays closed until you are upright.', 'Tersken düşüyorsun, bu yüzden dönmeden önce irtifa ve yukarı doğru hız gerekir. Düzelene kadar gaz kapalı.'),
    start: up(22), steps: [
      { id: 'half', title: L('Half roll, wait, half roll', 'Yarım roll, bekle, yarım roll'), text: L('Punch upwards, half roll, hold it for almost a second, half roll back.', 'Yukarı gaz ver, yarım roll, bir saniyeye yakın bekle, yarım roll ile düzel.'), sticks: ANIM.inverted, floor: 4, goal: { type: 'trick', any: ['inverted'], count: 1, min_height: 0.7 } },
      { id: 'long', title: L('Longer', 'Daha uzun'), text: L('Now a full second and more. The harder the punch, the longer the float.', 'Şimdi bir saniyeden uzun. Gaz ne kadar güçlüyse o kadar uzun süzülürsün.'), start: up(26), sticks: ANIM.inverted, floor: 4, goal: { type: 'trick', any: ['inverted'], count: 1, min_height: 1.1 } },
    ],
    two: [{ m: 'drop', max: 14 }, { m: 'resets', max: 2 }], three: [{ m: 'drop', max: 9 }, { m: 'resets', max: 0 }],
  },
  {
    id: 'throttle-cut', category: 'acro', minutes: 4, level: 2, gameplay: calm, after: ['cruise'],
    title: L('Cut and catch', 'Gaz kes ve yakala'),
    blurb: L('Throttle to zero, fall, and catch it softly.', 'Gazı sıfırla, düş ve yumuşakça yakala.'),
    brief: L('A falling drone still steers, that is what airmode is for. Catch early and progressively: a late full punch drops you into your own prop wash.', "Düşen drone yine de dönebilir, airmode bunun içindir. Erken ve kademeli yakala: geç kalıp tam gaz basarsan kendi propwash'ının içine düşersin."),
    start: up(18), steps: [
      { id: 'short', title: L('Half a second', 'Yarım saniye'), text: L('Climb to twenty metres, close the throttle for half a second, catch it.', 'Yirmi metreye çık, gazı yarım saniye kapat, sonra yakala.'), sticks: ANIM.cut, goal: { type: 'freefall', from: 20, seconds: 0.5, catch_above: 6 } },
      { id: 'long', title: L('A full second', 'Tam bir saniye'), text: L('From thirty metres, one second without power. Stay level while you fall.', 'Otuz metreden, bir saniye güçsüz. Düşerken düz kal.'), sticks: ANIM.cut, goal: { type: 'freefall', from: 30, seconds: 1, catch_above: 7 } },
    ],
    two: [{ m: 'drop', max: 17 }, { m: 'resets', max: 2 }], three: [{ m: 'drop', max: 13 }, { m: 'resets', max: 0 }],
  },
  {
    id: 'recovery', category: 'acro', minutes: 5, level: 3, gameplay: calm, after: ['inverted', 'throttle-cut'],
    title: L('Recover from anything', 'Her durumdan toparlan'),
    blurb: L('We throw the drone into the air in a bad attitude. You save it.', "Drone'u kötü bir açıyla havaya atıyoruz. Kurtarmak senin işin."),
    brief: L('Always the same three moves: throttle down, turn the horizon the short way back, throttle up. Speed comes last.', 'Hep aynı üç hamle: gazı kıs, ufku kısa yoldan düzelt, gazı aç. Hızla en son ilgilen.'),
    start: up(30), steps: [
      { id: 'easy', title: L('On the side', 'Yan yatmış'), text: L('Two starts on the side and one with the nose high. Level it and stop the fall.', 'İki kez yan yatmış, bir kez burun havada. Düzelt ve düşüşü durdur.'), sticks: ANIM.nudge, goal: { type: 'recover', at: [ax, 30, az], floor: 5, within: 6, cases: [{ roll: 80, pitch: 0, vel: [0, 0, -4] }, { roll: -95, pitch: 0, vel: [3, -2, 0] }, { roll: 0, pitch: 75, vel: [0, 2, -3] }] } },
      { id: 'hard', title: L('Upside down', 'Baş aşağı'), text: L('Now inverted, diving and tumbling. Look for the horizon first.', 'Şimdi ters, dalışta ve savrulurken. Önce ufku bul.'), sticks: ANIM.roll, goal: { type: 'recover', at: [ax, 34, az], floor: 5, within: 6, cases: [{ roll: 180, pitch: 0, vel: [0, 0, -5] }, { roll: 0, pitch: -80, vel: [0, -6, -4] }, { roll: 150, pitch: 30, vel: [4, -3, 2] }, { roll: -160, pitch: -40, vel: [-3, -4, -3] }] } },
    ],
    two: [{ m: 'recovery', max: 2.6 }, { m: 'resets', max: 2 }], three: [{ m: 'recovery', max: 1.7 }, { m: 'drop', max: 13 }, { m: 'resets', max: 0 }],
  },
];
