import { L } from '../../../core/i18n';
import { ACRO_BOX, BAR, TOWER, WALL } from '../field';
import type { LessonDef, MarkerDef, PathSpec } from '../types';
import { ANIM } from './anims';

const [ax, , az] = ACRO_BOX;
const up = (y: number, speed = 0): LessonDef['start'] => ({ at: [ax, y, az], heading: 0, air: true, ...(speed ? { speed } : {}) });
const wind = { damage: 1 as const, wind: 0.5, battery: 0 as const };
const ride: PathSpec = { kind: 'points', points: [[WALL.x - WALL.thick / 2 - 1.05, 3.4, WALL.from + 14], [WALL.x - WALL.thick / 2 - 0.95, 3.6, WALL.from], [WALL.x - WALL.thick / 2 - 0.95, 4, (WALL.from + WALL.to) / 2], [WALL.x - WALL.thick / 2 - 0.95, 4, WALL.to], [WALL.x - WALL.thick / 2 - 2, 4, WALL.to - 12]] };
const barMarks: MarkerDef[] = [{ kind: 'arrow', at: [BAR.at[0], 2.2, BAR.at[2] + 3], heading: 0 }, { kind: 'arrow', at: [BAR.at[0], BAR.at[1] + 3.6, BAR.at[2]], heading: 180 }];

export const FREESTYLE: LessonDef[] = [
  {
    id: 'split-s', category: 'freestyle', minutes: 4, level: 3, gameplay: wind, after: ['inverted'],
    title: L('Split-S and Immelmann', 'Split-S ve Immelmann'),
    blurb: L('Turn around by going down, and turn around by going up.', 'Alçalarak yön değiştir, yükselerek yön değiştir.'),
    brief: L('Split-S: half roll, then pull through. You trade height for speed. The Immelmann is the same thing backwards and pays you the height back.', "Split-S: yarım roll, sonra stick'i çekerek dal. İrtifayı hıza çevirirsin. Immelmann aynısının tersidir ve irtifayı geri verir."),
    start: up(24, 8), steps: [
      { id: 'split', title: L('Split-S', 'Split-S'), text: L('Half roll onto your back, then pull the pitch stick back smoothly until you are level and flying south.', "Yarım roll ile ters dön, sonra pitch stick'ini yumuşakça çek, düzelene ve güneye uçana kadar."), sticks: ANIM.splitS, floor: 3, goal: { type: 'trick', any: ['split_s'], count: 1 } },
      { id: 'immel', title: L('Immelmann', 'Immelmann'), text: L('Now upwards: pull a half loop with throttle, then roll upright at the top.', 'Şimdi yukarı: gazla yarım loop çek, tepede roll ile düzel.'), sticks: ANIM.loop, start: up(10, 11), floor: 2, goal: { type: 'trick', any: ['immelmann'], count: 1 } },
      { id: 'low', title: L('Again, tighter', 'Bir daha, daha dar'), text: L('One more split-S that loses less than fourteen metres.', 'On dört metreden az irtifa kaybeden bir split-S daha.'), sticks: ANIM.splitS, start: up(22, 8), floor: 3, goal: { type: 'trick', any: ['split_s'], count: 1, max_drop: 14 } },
    ],
    two: [{ m: 'resets', max: 3 }, { m: 'drop', max: 10 }], three: [{ m: 'resets', max: 0 }, { m: 'drop', max: 7.5 }],
  },
  {
    id: 'power-loop', category: 'freestyle', minutes: 5, level: 3, gameplay: wind, after: ['split-s', 'flip'],
    title: L('Power loop', 'Power loop'),
    blurb: L('Under the bar, over the bar, and out where you came in.', 'Barın altından gir, üstünden aş, girdiğin yerden çık.'),
    brief: L('Punch first and let it climb, then bring the nose back little by little. Off the throttle over the top, back on when you see the ground.', 'Önce gaza bas ve tırman, sonra burnu azar azar geri getir. Tepede gazı al, yeri görünce tekrar ver.'),
    start: { at: [BAR.at[0], 2.2, BAR.at[2] + 24], heading: 0, air: true, speed: 7 }, steps: [
      { id: 'air', title: L('In open air', 'Boşlukta'), text: L('Without an obstacle first: a round loop that climbs at least four metres.', 'Önce engelsiz: en az dört metre yükselen yuvarlak bir loop.'), start: { at: [0, 9, 10], heading: 0, air: true, speed: 9 }, sticks: ANIM.loop, floor: 2, goal: { type: 'trick', any: ['power_loop'], count: 1, min_height: 4 }, demo: [{ do: 'loop', at: [0, 12.4, -4], r: 3.4, heading: 0, speed: 9, dir: 'power' }, { do: 'level', s: 1.4 }] },
      { id: 'bar', title: L('Around the bar', 'Barın etrafında'), text: L('Fly under the bar and loop back over it.', 'Barın altından geç ve üstünden geri dolan.'), start: { at: [BAR.at[0], 2.2, BAR.at[2] + 24], heading: 0, air: true, speed: 7 }, sticks: ANIM.loop, goal: { type: 'trick', any: ['power_loop'], count: 1, near: { at: BAR.at, r: 9 } }, markers: barMarks },
      { id: 'two', title: L('Two in a row', 'Arka arkaya iki'), text: L('Two loops around the bar. The exit of the first is the entry of the second.', 'Barın etrafında iki loop. İlkinin çıkışı ikincinin girişidir.'), start: { at: [BAR.at[0], 2.2, BAR.at[2] + 24], heading: 0, air: true, speed: 7 }, sticks: ANIM.loop, goal: { type: 'trick', any: ['power_loop'], count: 2, near: { at: BAR.at, r: 10 } }, markers: barMarks,
        demo: [{ do: 'loop', at: [BAR.at[0], BAR.at[1] + 0.35, BAR.at[2]], r: 3.4, heading: 0, speed: 9, dir: 'power' }, { do: 'level', s: 1.2 }, { do: 'hover', at: [BAR.at[0], 2.2, BAR.at[2] + 12], heading: 0, s: 0.5 }, { do: 'loop', at: [BAR.at[0], BAR.at[1] + 0.35, BAR.at[2]], r: 3.4, heading: 0, speed: 9, dir: 'power' }, { do: 'level', s: 1.4 }] },
    ],
    two: [{ m: 'resets', max: 4 }, { m: 'time', max: 60 }], three: [{ m: 'resets', max: 1 }, { m: 'time', max: 36 }],
  },
  {
    id: 'orbit', category: 'freestyle', minutes: 5, level: 3, gameplay: wind, after: ['square', 'slow-circle'],
    title: L('Orbit', 'Orbit'),
    blurb: L('Fly sideways around the tower and never take the camera off it.', 'Kulenin etrafında yan yan uç, kamerayı üzerinden hiç ayırma.'),
    brief: L('Start by sliding sideways, then add yaw until the tower stays in the middle. Roll sets the speed, pitch the distance.', 'Önce yana kay, sonra kule ortada kalana kadar yaw ekle. Hızı roll, mesafeyi pitch ayarlar.'),
    start: { at: [TOWER.at[0], 10, TOWER.at[2] + 15], heading: 0, air: true }, steps: [
      { id: 'right', title: L('Counter clockwise', 'Saat yönünün tersine'), text: L('Slide to the right around the tower with the nose on it. One lap.', 'Burun kulede, sağa kayarak kulenin etrafında bir tur at.'), sticks: ANIM.orbit, goal: { type: 'orbit', at: [TOWER.at[0], 10, TOWER.at[2]], radius: [9, 22], alt: [5, 16], degrees: 350, facing: 28, dir: 'left' }, markers: [{ kind: 'path', path: { kind: 'circle', at: [TOWER.at[0], 10, TOWER.at[2]], r: 15.5, from: 180, turns: -1 } }] },
      { id: 'left', title: L('Clockwise', 'Saat yönünde'), text: L('And the other way round.', 'Şimdi ters yönde.'), sticks: ANIM.orbit, start: { at: [TOWER.at[0], 10, TOWER.at[2] + 15], heading: 0, air: true }, goal: { type: 'orbit', at: [TOWER.at[0], 10, TOWER.at[2]], radius: [9, 22], alt: [5, 16], degrees: 350, facing: 28, dir: 'right' }, markers: [{ kind: 'path', path: { kind: 'circle', at: [TOWER.at[0], 10, TOWER.at[2]], r: 15.5, from: 180, turns: 1 } }] },
    ],
    two: [{ m: 'frame_error', max: 14 }, { m: 'accuracy', min: 60 }], three: [{ m: 'frame_error', max: 8 }, { m: 'path_error', max: 2.5 }, { m: 'accuracy', min: 80 }],
  },
  {
    id: 'matty-flip', category: 'freestyle', minutes: 6, level: 5, gameplay: wind, after: ['power-loop'],
    title: L('Matty flip', 'Matty flip'),
    blurb: L('Over the bar, flip forwards and thrust back under it.', 'Barın üstünden aş, öne flip at ve altından geri geri geç.'),
    brief: L('Pass the bar first, then flip. As soon as you are inverted the throttle pulls you down, and through the second half of the flip it pushes you backwards under the bar.', 'Önce barı geç, sonra flip at. Ters döndüğün anda gaz seni aşağı çeker, flip\'in ikinci yarısında da barın altından geriye iter.'),
    start: { at: [BAR.at[0], BAR.at[1] + 3.2, BAR.at[2] + 20], heading: 0, air: true, speed: 5 }, steps: [
      { id: 'air', title: L('High up first', 'Önce yüksekte'), text: L('Practise the move at height: forward, front flip, throttle while inverted, come out flying backwards.', 'Hareketi önce yüksekte çalış: ileri, öne flip, tersken gaz, geri geri uçarak çık.'), start: { at: [0, 22, 0], heading: 0, air: true, speed: 6 }, sticks: ANIM.matty, floor: 4, goal: { type: 'trick', any: ['matty_flip'], count: 1 }, demo: [{ do: 'loop', at: [0, 19.3, -10], r: 2.7, heading: 0, speed: 6.5, dir: 'matty' }, { do: 'level', s: 1.6 }] },
      { id: 'bar', title: L('Around the bar', 'Barın etrafında'), text: L('Over the bar to the north, flip, and back under it.', 'Kuzeye doğru barın üstünden, flip ve altından geri.'), start: { at: [BAR.at[0], BAR.at[1] + 3.2, BAR.at[2] + 20], heading: 0, air: true, speed: 5 }, sticks: ANIM.matty, goal: { type: 'trick', any: ['matty_flip'], count: 1, near: { at: BAR.at, r: 9 } }, markers: [{ kind: 'arrow', at: [BAR.at[0], BAR.at[1] + 2.8, BAR.at[2] + 2], heading: 0 }, { kind: 'arrow', at: [BAR.at[0], 2.4, BAR.at[2]], heading: 180 }] },
    ],
    two: [{ m: 'resets', max: 6 }, { m: 'time', max: 60 }], three: [{ m: 'resets', max: 2 }, { m: 'time', max: 35 }],
  },
  {
    id: 'juicy-flick', category: 'freestyle', minutes: 4, level: 4, gameplay: wind, after: ['inverted', 'flip'],
    title: L('Juicy flick', 'Juicy flick'),
    blurb: L('Snap onto your back, look behind you, snap back.', 'Bir anda ters dön, arkana bak, aynı yoldan geri dön.'),
    brief: L('Keep the forward speed: the drone glides on while the camera looks back upside down. Both halves have to be equally fast.', 'İleri hızını koru: kamera tersten arkaya bakarken drone süzülmeye devam eder. İki yarı da aynı hızda olmalı.'),
    start: up(18, 8), steps: [
      { id: 'one', title: L('There and back', 'Git gel'), text: L('Punch, half back flip, hold it for a moment, then half a front flip back to level.', 'Gaz ver, yarım geriye flip, kısa bekle, yarım öne flip ile düzel.'), sticks: ANIM.flick, floor: 3, goal: { type: 'trick', any: ['juicy_flick'], count: 1 } },
      { id: 'three', title: L('Three of them', 'Üç tane'), text: L('Three clean ones, each with less than eight metres of height loss.', 'Üç temiz tekrar, her birinde irtifa kaybı sekiz metreden az.'), sticks: ANIM.flick, start: up(24, 8), floor: 3, goal: { type: 'trick', any: ['juicy_flick'], count: 3, max_drop: 8 } },
    ],
    two: [{ m: 'drop', max: 6 }, { m: 'resets', max: 3 }], three: [{ m: 'drop', max: 4 }, { m: 'resets', max: 0 }],
  },
  {
    id: 'rubiks-cube', category: 'freestyle', minutes: 5, level: 4, gameplay: wind, after: ['juicy-flick', 'rolling-line'],
    title: L("Rubik's cube", 'Rubik küpü'),
    blurb: L('Half flip, roll, half flip: all of it in one breath.', 'Yarım flip, roll, yarım flip: hepsi tek nefeste.'),
    brief: L('Centre the first axis completely before you start the next one. Mixed inputs give you a corkscrew instead of a cube.', 'Sonrakine başlamadan önceki ekseni tam ortala. Karışan komutlar küp yerine burgu yapar.'),
    start: up(24, 5), steps: [
      { id: 'slow', title: L('The sequence', 'Sıralama'), text: L('Punch hard, half front flip, one full roll, half front flip.', 'Güçlü gaz, yarım öne flip, bir tam roll, yarım öne flip.'), slowmo: 0.6, sticks: ANIM.cube, floor: 3, goal: { type: 'trick', any: ['rubiks_cube'], count: 1 } },
      { id: 'real', title: L('Full speed', 'Gerçek hızda'), text: L('The same without slow motion.', 'Aynısı, ağır çekim olmadan.'), start: up(26, 5), sticks: ANIM.cube, floor: 3, goal: { type: 'trick', any: ['rubiks_cube'], count: 1 } },
    ],
    two: [{ m: 'resets', max: 5 }, { m: 'drop', max: 12 }], three: [{ m: 'resets', max: 1 }, { m: 'drop', max: 8 }],
  },
  {
    id: 'trippy-spin', category: 'freestyle', minutes: 6, level: 5, gameplay: wind, after: ['orbit', 'juicy-flick'],
    title: L('Trippy spin', 'Trippy spin'),
    blurb: L('An orbit upside down, with the world turning around you.', 'Baş aşağı bir orbit, dünya senin etrafında döner.'),
    brief: L('Throw the drone up first, you will fall through the whole trick. Roll past ninety degrees, then hold yaw and back pitch and let it draw its circle.', "Önce drone'u yukarı fırlat, hareket boyunca düşeceksin. Doksan dereceden fazla yatır, sonra yaw ve geri pitch'i sabit tut, bırak çemberini çizsin."),
    start: up(30), steps: [
      { id: 'yaw', title: L('Inverted yaw', 'Ters yaw'), text: L('Warm up: turn upside down, half a turn of yaw, and back upright.', 'Isınma: ters dön, yaw ile yarım tur dön ve düzel.'), sticks: ANIM.trippy, floor: 4, goal: { type: 'trick', any: ['inverted_yaw', 'trippy_spin'], count: 1 },
        demo: [{ do: 'punch', throttle: 0.95, s: 0.55 }, { do: 'rotate', axis: 'roll', deg: 180, rate: 600, throttle: 0.03 }, { do: 'rotate', axis: 'yaw', deg: 180, rate: 420, throttle: 0.05 }, { do: 'rotate', axis: 'roll', deg: 180, rate: 600, throttle: 0.03 }, { do: 'level', s: 2 }] },
      { id: 'full', title: L('Trippy spin', 'Trippy spin'), text: L('Big punch, roll to about 120 degrees, hold yaw and back pitch for one circle, roll upright.', 'Güçlü gaz, yaklaşık 120 dereceye yat, bir çember boyunca yaw ve geri pitch\'i tut, sonra düzel.'), start: up(34), sticks: ANIM.trippy, floor: 4, goal: { type: 'trick', any: ['trippy_spin'], count: 1 } },
    ],
    two: [{ m: 'resets', max: 6 }, { m: 'time', max: 60 }], three: [{ m: 'resets', max: 2 }, { m: 'time', max: 30 }],
  },
  {
    id: 'wall-ride', category: 'freestyle', minutes: 5, level: 4, gameplay: { ...wind, wind: 0.2 }, after: ['gap', 'level-turns'],
    title: L('Wall ride', 'Wall ride'),
    blurb: L('Along the wall, a metre away, for its whole length.', 'Duvar boyunca, bir metre mesafeden, sonuna kadar.'),
    brief: L('Look along the wall, not at it. Close to it the air between the props and the wall pulls you in, so keep correcting away from it.', "Duvara değil, duvar boyunca ileri bak. Yaklaştıkça pervanelerle duvar arasındaki hava seni içeri çeker, dışarı doğru küçük düzeltmeler yap."),
    start: { at: [WALL.x - WALL.thick / 2 - 3, 3.4, WALL.from + 22], heading: 0, air: true }, steps: [
      { id: 'far', title: L('Two metres away', 'İki metre uzaktan'), text: L('Fly along the wall at a distance of about two metres.', 'Duvar boyunca yaklaşık iki metre mesafeden uç.'), sticks: ANIM.forward, goal: { type: 'path', path: { kind: 'points', points: [[WALL.x - WALL.thick / 2 - 2, 3.4, WALL.from + 12], [WALL.x - WALL.thick / 2 - 2, 3.6, WALL.from], [WALL.x - WALL.thick / 2 - 2, 3.8, WALL.to], [WALL.x - WALL.thick / 2 - 2, 3.8, WALL.to - 8]] }, radius: 1.4, speed: [3, 16] }, markers: [{ kind: 'path', path: { kind: 'points', points: [[WALL.x - WALL.thick / 2 - 2, 3.4, WALL.from + 12], [WALL.x - WALL.thick / 2 - 2, 3.8, WALL.to - 8]] } }] },
      { id: 'near', title: L('Wall ride', 'Wall ride'), text: L('Again, at least twenty metres along the wall within one and a half metres.', 'Bir daha, duvarın en az yirmi metresini bir buçuk metreden yakın geç.'), start: { at: [WALL.x - WALL.thick / 2 - 2.4, 3.4, WALL.from + 22], heading: 0, air: true }, sticks: ANIM.forward, goal: { type: 'trick', any: ['wall_ride'], count: 1, min_height: 20 }, demo: [{ do: 'fly', path: ride, speed: 9 }, { do: 'level', s: 1.5 }] },
    ],
    two: [{ m: 'path_error', max: 0.8 }, { m: 'resets', max: 3 }], three: [{ m: 'path_error', max: 0.45 }, { m: 'resets', max: 0 }],
  },
  {
    id: 'dive-recovery', category: 'freestyle', minutes: 5, level: 4, gameplay: { ...wind, propwash: 1.2 }, after: ['throttle-cut', 'split-s'],
    title: L('Dive without prop wash', "Propwash'sız dalış"),
    blurb: L('Fall down the tower and pull out without a shake.', 'Kule boyunca dal ve titremeden çık.'),
    brief: L('Prop wash is your own dirty air. Straight down and then full throttle puts you right into it. Keep the nose down, keep moving forward, and start the pull early.', 'Propwash kendi kirlettiğin havadır. Düz düşüp birden tam gaz verirsen tam içine girersin. Burnu aşağıda tut, ileri hareketi koru ve çıkışa erken başla.'),
    start: { at: [TOWER.at[0], 38, TOWER.at[2] + 9], heading: 0, air: true }, steps: [
      { id: 'dirty', title: L('How it should not be', 'Nasıl olmamalı'), text: L('Feel it once: climb above 25 metres, cut the throttle, fall flat and catch it hard. Two times.', 'Bir kez hisset: 25 metrenin üstüne çık, gazı kes, düz düş ve sertçe yakala. İki kez.'), sticks: ANIM.cut, floor: 3, goal: { type: 'propwash', drops: 2, from: 25 }, tag: L('Flat drop', 'Düz düşüş') },
      { id: 'dive', title: L('Nose down', 'Burun aşağı'), text: L('Now push the nose down at the edge, dive at least fifteen metres and pull out forwards.', 'Şimdi kenarda burnu bas, en az on beş metre dal ve ileri doğru çık.'), sticks: ANIM.dive, start: { at: [TOWER.at[0], 38, TOWER.at[2] + 9], heading: 180, air: true }, floor: 2.5, goal: { type: 'trick', any: ['dive'], count: 1, min_height: 15 } },
      { id: 'twice', title: L('Two more', 'İki tane daha'), text: L('Two dives of twenty metres. Smooth throttle, no shake.', 'Yirmi metrelik iki dalış. Yumuşak gaz, titreme yok.'), sticks: ANIM.dive, start: { at: [TOWER.at[0], 38, TOWER.at[2] + 9], heading: 180, air: true }, floor: 2.5, goal: { type: 'trick', any: ['dive'], count: 2, min_height: 18 },
        demo: [{ do: 'rotate', axis: 'pitch', deg: 82, rate: 320, throttle: 0.05 }, { do: 'rates', throttle: 0.02, s: 1.5 }, { do: 'rotate', axis: 'pitch', deg: -70, rate: 260, throttle: 0.35 }, { do: 'level', s: 1.5 }, { do: 'climb', to: 38 }, { do: 'rotate', axis: 'pitch', deg: 82, rate: 320, throttle: 0.05 }, { do: 'rates', throttle: 0.02, s: 1.5 }, { do: 'rotate', axis: 'pitch', deg: -70, rate: 260, throttle: 0.35 }, { do: 'level', s: 2 }] },
    ],
    two: [{ m: 'resets', max: 3 }, { m: 'time', max: 80 }], three: [{ m: 'resets', max: 0 }, { m: 'time', max: 55 }],
  },
];
