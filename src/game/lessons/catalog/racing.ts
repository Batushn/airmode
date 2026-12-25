import { L } from '../../../core/i18n';
import { CIRCUIT, GRID, LADDER, ladderGate, MOUNDS, TOWER } from '../field';
import type { DemoOp, GateSpec, LessonDef, MarkerDef, PathSpec } from '../types';
import { ANIM } from './anims';

const mark = (g: GateSpec): MarkerDef => ({ kind: 'ring', at: g.at, heading: g.heading, size: [g.size[0], g.size[1], 0] });
const race = { damage: 1 as const, wind: 0.5, battery: 0 as const };
const grid: LessonDef['start'] = { at: GRID, heading: 0 };
const corner = CIRCUIT.slice(4, 8);
const flying: LessonDef['start'] = { at: [33, 1.7, -28], heading: 0, air: true, speed: 8 };
/** Up and forward in one move, then flat out. */
const jump: DemoOp[] = [{ do: 'arm' }, { do: 'punch', throttle: 0.6, s: 0.13 }, { do: 'race', gates: CIRCUIT.slice(0, 3), speed: 17 }, { do: 'level', s: 1 }];
const [lx, , lz] = LADDER.at;

export const RACING: LessonDef[] = [
  {
    id: 'racing-line', category: 'racing', minutes: 6, level: 3, drone: 'race-5', gameplay: race, after: ['first-gates', 'slalom'],
    title: L('The racing line', 'Yarış çizgisi'),
    blurb: L('One lap of the club circuit on the fastest line.', 'Kulüp pistinde en hızlı çizgiyle bir tur.'),
    brief: L('The shortest way is rarely the fastest. Enter wide, touch the inside of the corner and let the drone run out towards the next gate.', 'En kısa yol nadiren en hızlısıdır. Virajı geniş aç, iç noktaya değ ve drone\'u sonraki kapıya doğru bırak.'),
    start: grid, steps: [
      { id: 'learn', title: L('Learn the track', 'Pisti öğren'), text: L('One slow lap through all eleven gates. Remember what comes next.', 'On bir kapının hepsinden yavaş bir tur. Sırada ne olduğunu aklında tut.'), sticks: ANIM.weave, goal: { type: 'gates', gates: CIRCUIT }, markers: CIRCUIT.map(mark) },
      { id: 'push', title: L('Find the line', 'Çizgiyi bul'), text: L('Another lap from the start block, under forty seconds.', 'Kalkıştan bir tur daha, kırk saniyenin altında.'), start: grid, time_limit: 48, sticks: ANIM.weave, goal: { type: 'gates', gates: CIRCUIT }, markers: CIRCUIT.map(mark) },
    ],
    two: [{ m: 'best_split', max: 40 }, { m: 'resets', max: 4 }], three: [{ m: 'best_split', max: 28 }, { m: 'centring', min: 50 }, { m: 'resets', max: 1 }],
  },
  {
    id: 'holeshot', category: 'racing', minutes: 3, level: 3, drone: 'race-5', gameplay: race, after: ['racing-line'],
    title: L('Holeshot', 'Holeshot'),
    blurb: L('From the start block to the third gate before anybody else.', 'Kalkıştan üçüncü kapıya herkesten önce.'),
    brief: L('Lean before you lift: the first metre decides. Launch control holds the nose down while you wait with the throttle ready.', 'Kalkmadan önce yatır: ilk metre belirler. Launch control, sen gaz hazır beklerken burnu aşağıda tutar.'),
    start: grid, steps: [
      { id: 'one', title: L('Clean start', 'Temiz kalkış'), text: L('Take off, lean forward at once and stay low. Three gates.', 'Kalk, hemen öne yatır ve alçak kal. Üç kapı.'), sticks: ANIM.launch, time_limit: 14, goal: { type: 'gates', gates: CIRCUIT.slice(0, 3) }, markers: CIRCUIT.slice(0, 3).map(mark), demo: jump },
      { id: 'two', title: L('Faster', 'Daha hızlı'), text: L('Again. Full throttle until you are under the top edge of the first gate.', 'Bir daha. İlk kapının üst kenarının altına girene kadar tam gaz.'), start: grid, sticks: ANIM.launch, time_limit: 8, goal: { type: 'gates', gates: CIRCUIT.slice(0, 3) }, markers: CIRCUIT.slice(0, 3).map(mark), demo: jump },
    ],
    two: [{ m: 'time', max: 20 }, { m: 'resets', max: 6 }], three: [{ m: 'time', max: 13 }, { m: 'resets', max: 1 }],
  },
  {
    id: 'gate-stack', category: 'racing', minutes: 5, level: 4, drone: 'race-5', gameplay: race, after: ['ladder', 'split-s'],
    title: L('Gate stacks', 'Üst üste kapılar'),
    blurb: L('Out through the top, back through the bottom, and the other way round.', 'Üstten çık, alttan dön, sonra tersi.'),
    brief: L('High to low is a split-S, low to high is a tight climbing turn. Decide the exit before you enter: the second gate starts in the first one.', 'Üstten alta geçiş split-S, alttan üste geçiş dar bir tırmanış virajıdır. Girmeden çıkışını belirle: ikinci kapı birincisinin içinde başlar.'),
    start: { at: [lx, 5.8, lz + 18], heading: 0, air: true }, steps: [
      { id: 'down', title: L('Top to bottom', 'Üstten alta'), text: L('North through the top opening, turn over and come back through the lowest one.', 'Üst açıklıktan kuzeye geç, dön ve en alttakinden geri gel.'), sticks: ANIM.splitS, goal: { type: 'gates', gates: [ladderGate(2, 0), ladderGate(0, 180)] }, markers: [mark(ladderGate(2, 0)), mark(ladderGate(0, 180))] },
      { id: 'up', title: L('Bottom to top', 'Alttan üste'), text: L('North through the lowest, climb around and back through the top.', 'En alttan kuzeye geç, tırmanarak dön ve üstten geri gel.'), start: { at: [lx, 1.6, lz + 18], heading: 0, air: true }, sticks: ANIM.loop, goal: { type: 'gates', gates: [ladderGate(0, 0), ladderGate(2, 180)] }, markers: [mark(ladderGate(0, 0)), mark(ladderGate(2, 180))] },
    ],
    two: [{ m: 'time', max: 30 }, { m: 'resets', max: 5 }], three: [{ m: 'time', max: 18 }, { m: 'resets', max: 1 }],
  },
  {
    id: 'corner-speed', category: 'racing', minutes: 5, level: 4, drone: 'race-5', gameplay: race, after: ['racing-line', 'tight-180'],
    title: L('Corner speed', 'Viraj hızı'),
    blurb: L('Carry the speed around the north hairpin.', 'Kuzey virajında hızını koru.'),
    brief: L('A race is won with the lowest speed of the lap, not with the highest. Roll earlier, pull harder, and never let the drone go flat in the middle of the corner.', 'Yarış, turun en yüksek değil en düşük hızıyla kazanılır. Daha erken yatır, daha sert çek ve virajın ortasında drone\'un düzleşmesine izin verme.'),
    start: flying, steps: [
      { id: 'look', title: L('Smooth first', 'Önce akıcı'), text: L('Through the four gates around the hairpin. Watch your lowest speed.', 'Virajın etrafındaki dört kapıdan geç. En düşük hızına dikkat et.'), sticks: ANIM.turn, goal: { type: 'gates', gates: corner }, markers: corner.map(mark) },
      { id: 'fast', title: L('Never below eight', 'Sekizin altına düşme'), text: L('Again. At least eight metres per second in every gate.', 'Bir daha. Her kapıda en az saniyede sekiz metre.'), start: flying, sticks: ANIM.turn, goal: { type: 'gates', gates: corner.map((g) => ({ ...g, min_speed: 8 })) }, markers: corner.map(mark), demo: [{ do: 'race', gates: corner, speed: 14 }, { do: 'level', s: 1 }] },
    ],
    two: [{ m: 'time', max: 48 }, { m: 'min_speed', min: 4 }], three: [{ m: 'time', max: 36 }, { m: 'min_speed', min: 7 }, { m: 'resets', max: 1 }],
  },
  {
    id: 'consistency', category: 'racing', minutes: 7, level: 4, drone: 'race-5', gameplay: race, after: ['racing-line'],
    title: L('Consistency', 'İstikrar'),
    blurb: L('Three laps that look the same. Races are won by the pilot who does not crash.', 'Birbirinin aynısı üç tur. Yarışı çarpmayan pilot kazanır.'),
    brief: L('Fly at ninety percent and repeat it exactly. When the laps match, move the limit a little, not before.', 'Yüzde doksanla uç ve birebir tekrarla. Turlar birbirini tutunca sınırı biraz ileri al, daha önce değil.'),
    start: grid, steps: [
      { id: 'laps', title: L('Three laps', 'Üç tur'), text: L('Three laps without a miss. The difference between the laps counts, not the time.', 'Kapı kaçırmadan üç tur. Süre değil, turlar arasındaki fark önemli.'), sticks: ANIM.weave, goal: { type: 'gates', gates: CIRCUIT, laps: 3 }, markers: CIRCUIT.map(mark) },
    ],
    two: [{ m: 'spread', max: 14 }, { m: 'resets', max: 3 }], three: [{ m: 'spread', max: 6 }, { m: 'best_split', max: 30 }, { m: 'resets', max: 0 }],
  },
  {
    id: 'race-day', category: 'racing', minutes: 6, level: 4, map: 'meadow-gp', drone: 'race-5', gameplay: { damage: 1, wind: 1, battery: 1 }, after: ['consistency', 'holeshot'],
    title: L('Race day', 'Yarış günü'),
    blurb: L('A real club track you do not know yet.', 'Henüz bilmediğin gerçek bir kulüp pisti.'),
    brief: L('Every pilot gets a few practice laps. Use the first one to look, the second to find reference points, the third to go.', 'Her pilot birkaç antrenman turu alır. İlkini bakmak, ikincisini referans noktası bulmak, üçüncüsünü basmak için kullan.'),
    start: { at: [0, 0, 0], heading: 0, spawn: 0 }, steps: [
      { id: 'look', title: L('Track walk', 'Pist turu'), text: L('One lap at an easy pace. Find a landmark for every turn.', 'Rahat tempoda bir tur. Her viraj için bir işaret noktası bul.'), sticks: ANIM.weave, goal: { type: 'course', course: '#0' } },
      { id: 'race', title: L('Three laps', 'Üç tur'), text: L('Three laps at race pace. Finishing comes first.', 'Yarış temposunda üç tur. Önce bitirmek.'), sticks: ANIM.weave, goal: { type: 'course', course: '#0', laps: 3 } },
    ],
    two: [{ m: 'spread', max: 18 }, { m: 'resets', max: 4 }], three: [{ m: 'spread', max: 9 }, { m: 'resets', max: 1 }],
  },
];

const orbit: PathSpec = { kind: 'circle', at: [TOWER.at[0], 20, TOWER.at[2]], r: 24, from: 180, turns: 1.05 };
const lapRoad: PathSpec = { kind: 'points', closed: true, points: [[-14, 0.7, 34], [-14, 0.7, -10], [-14, 0.7, -55], [-8, 0.7, -76], [8, 0.7, -80], [18, 0.7, -66], [18, 0.7, -20], [18, 0.7, 30], [9, 0.7, 48], [-7, 0.7, 48]] };
const mounds: [number, number][] = [[MOUNDS[0].x, MOUNDS[0].z + 24], ...MOUNDS.flatMap((m, i): [number, number][] => { const n = MOUNDS[i + 1]; return n ? [[m.x, m.z], [(m.x + n.x) / 2, (m.z + n.z) / 2]] : [[m.x, m.z]]; }), [MOUNDS[4].x, MOUNDS[4].z - 22]];
const calm = { damage: 1 as const, wind: 0.6, battery: 0 as const };

export const CINEMATIC: LessonDef[] = [
  {
    id: 'smooth-orbit', category: 'cinematic', minutes: 5, level: 3, drone: 'cine-35', gameplay: calm, after: ['orbit'],
    title: L('The smooth orbit', 'Akıcı orbit'),
    blurb: L('A wide, slow circle that could go straight into a film.', 'Doğrudan filme girebilecek geniş ve yavaş bir çember.'),
    brief: L('Nobody watching should feel your thumbs. Set the yaw once and trim it with roll, not the other way round.', 'İzleyen kimse parmaklarını hissetmemeli. Yaw\'ı bir kez ayarla, düzeltmeyi roll ile yap, tersini değil.'),
    start: { at: [TOWER.at[0], 20, TOWER.at[2] + 24], heading: 0, air: true }, steps: [
      { id: 'one', title: L('One full circle', 'Tam bir çember'), text: L('Clockwise at a distance of about twenty-four metres, the tower in the middle of the picture.', 'Saat yönünde, yaklaşık yirmi dört metre mesafeden, kule görüntünün ortasında.'), sticks: ANIM.orbit, goal: { type: 'orbit', at: [TOWER.at[0], 20, TOWER.at[2]], radius: [18, 30], alt: [16, 24], degrees: 355, facing: 16, dir: 'right' }, markers: [{ kind: 'path', path: orbit }] },
      { id: 'rise', title: L('Rising', 'Yükselerek'), text: L('The other way round, and climb a little all the time from fifteen to twenty-five metres.', 'Ters yönde ve sürekli hafif yükselerek, on beş metreden yirmi beşe.'), start: { at: [TOWER.at[0], 16, TOWER.at[2] + 24], heading: 0, air: true }, sticks: ANIM.orbit, goal: { type: 'orbit', at: [TOWER.at[0], 20, TOWER.at[2]], radius: [18, 30], alt: [14, 27], degrees: 300, facing: 16, dir: 'left' },
        demo: [{ do: 'fly', path: { kind: 'points', points: Array.from({ length: 20 }, (_, i) => { const a = Math.PI - (i / 18) * Math.PI * 1.9; return [TOWER.at[0] + Math.sin(a) * 24, 16 + (i / 18) * 8, TOWER.at[2] - Math.cos(a) * 24] as [number, number, number]; }) }, speed: 6, look: [TOWER.at[0], 20, TOWER.at[2]] }, { do: 'level', s: 1 }] },
    ],
    two: [{ m: 'frame_error', max: 9 }, { m: 'accuracy', min: 70 }], three: [{ m: 'frame_error', max: 5 }, { m: 'path_error', max: 2.2 }, { m: 'smooth', min: 50 }],
  },
  {
    id: 'tracking', category: 'cinematic', minutes: 5, level: 4, drone: 'cine-35', gameplay: calm, after: ['smooth-orbit', 'figure-eight'],
    title: L('Follow the target', 'Hedefi takip et'),
    blurb: L('A marker drives around the runway. Keep it in the picture.', 'Bir işaret pistin etrafında dolaşıyor. Görüntüde tut.'),
    brief: L('Fly where the target will be, not where it is. In turns take the inside: your way gets shorter and the picture gets better.', 'Hedefin olduğu yere değil, olacağı yere uç. Virajda içeride kal: yolun kısalır, görüntü güzelleşir.'),
    start: { at: [-14, 3.2, 46], heading: 0, air: true }, steps: [
      { id: 'slow', title: L('At a run', 'Koşu temposu'), text: L('Stay between four and fourteen metres behind it for fifteen seconds.', 'On beş saniye boyunca dört ile on dört metre arkasında kal.'), sticks: ANIM.forward, goal: { type: 'track', path: lapRoad, speed: 5.5, dist: [3.5, 15], frame: 26, seconds: 15 } },
      { id: 'fast', title: L('Faster', 'Daha hızlı'), text: L('Now at nine metres per second, for twenty seconds.', 'Şimdi saniyede dokuz metre, yirmi saniye boyunca.'), start: { at: [-14, 3.2, 46], heading: 0, air: true }, sticks: ANIM.forward, goal: { type: 'track', path: lapRoad, speed: 9, dist: [3.5, 16], frame: 26, seconds: 20 } },
    ],
    two: [{ m: 'accuracy', min: 60 }, { m: 'frame_error', max: 14 }], three: [{ m: 'accuracy', min: 82 }, { m: 'frame_error', max: 9 }, { m: 'resets', max: 0 }],
  },
  {
    id: 'terrain-follow', category: 'cinematic', minutes: 5, level: 4, gameplay: calm, after: ['level-turns', 'cruise'],
    title: L('Hug the ground', 'Araziye yapış'),
    blurb: L('Over the five mounds as if the drone were on rails.', 'Beş tepeciğin üstünden, sanki raydaymış gibi.'),
    brief: L('Going up is throttle, going down is the hard part: take it off before the crest, or the drone floats away from the slope.', 'Çıkış gazla olur, zor olan iniştir: gazı tepeye varmadan al, yoksa drone yamaçtan uzaklaşır.'),
    start: { at: [MOUNDS[0].x, 3, MOUNDS[0].z + 32], heading: 0, air: true }, steps: [
      { id: 'loose', title: L('Two to four metres', 'İki ile dört metre arası'), text: L('Follow the ground at about two and a half metres, as slowly as you like.', 'Yeri yaklaşık iki buçuk metreden takip et, istediğin kadar yavaş.'), sticks: ANIM.altitude, goal: { type: 'path', path: { kind: 'terrain', points: mounds, height: 2.5 }, radius: 2.4, alt: [0.8, 4.4] }, markers: [{ kind: 'path', path: { kind: 'terrain', points: mounds, height: 2.5 } }], demo: [{ do: 'fly', path: { kind: 'terrain', points: mounds, height: 2.5 }, speed: 6 }, { do: 'level', s: 1 }] },
      { id: 'tight', title: L('Lower and faster', 'Daha alçak, daha hızlı'), text: L('Again at six metres per second or more, below three metres above the ground.', 'Bir daha, en az saniyede altı metre ve yerden üç metrenin altında.'), start: { at: [MOUNDS[0].x, 3, MOUNDS[0].z + 34], heading: 0, air: true }, sticks: ANIM.altitude, goal: { type: 'path', path: { kind: 'terrain', points: mounds, height: 1.9 }, radius: 1.9, alt: [0.5, 3.4], speed: [5.5, 20] }, markers: [{ kind: 'path', path: { kind: 'terrain', points: mounds, height: 1.9 } }], demo: [{ do: 'fly', path: { kind: 'terrain', points: mounds, height: 1.9 }, speed: 8 }, { do: 'level', s: 1 }] },
    ],
    two: [{ m: 'path_error', max: 1.3 }, { m: 'accuracy', min: 65 }], three: [{ m: 'path_error', max: 0.8 }, { m: 'accuracy', min: 85 }, { m: 'resets', max: 0 }],
  },
  {
    id: 'out-and-back', category: 'cinematic', minutes: 7, level: 3, map: 'red-canyon', drone: 'longrange-7', gameplay: { damage: 1, wind: 1, battery: 2 }, after: ['smooth-orbit'],
    title: L('Out and back', 'Git ve dön'),
    blurb: L('Up a long canyon and home again, with a real battery.', 'Uzun bir kanyonun sonuna kadar git ve eve dön, gerçek bataryayla.'),
    brief: L('Distance costs current, not time: lean a little, keep the throttle calm and let it glide. Turn around at half of the pack, not at half of the way.', 'Mesafeyi akım belirler: az yatır, gazı sakin tut ve bırak süzülsün. Yolun yarısında değil, bataryanın yarısında dön.'),
    start: { at: [0, 0, 0], heading: 0, spawn: 0 }, steps: [
      { id: 'out', title: L('Out', 'Gidiş'), text: L('Past the Needle, the rust trestle and the Rainbow bridge to the Twins. Seven hundred metres, cruise gently.', 'İğne, Pas Köprü ve Gökkuşağı Köprüsü üzerinden İkizler\'e. Yedi yüz metre, sakin seyret.'), sticks: ANIM.forward, goal: { type: 'spots', spots: [0, 1, 5, 6], r: 14 } },
      { id: 'back', title: L('Home', 'Dönüş'), text: L('The same way home to the Fin Arch, with what is left in the pack.', 'Aynı yoldan Yüzgeç Kemeri\'ne dön, bataryada kalanla.'), sticks: ANIM.forward, goal: { type: 'spots', spots: [5, 1, 0, 4], r: 14 } },
    ],
    two: [{ m: 'resets', max: 2 }, { m: 'time', max: 260 }], three: [{ m: 'resets', max: 0 }, { m: 'smooth', min: 50 }],
  },
  {
    id: 'mountain-surf', category: 'cinematic', minutes: 6, level: 5, map: 'alpine-dive', gameplay: { damage: 1, wind: 1, battery: 1 }, after: ['terrain-follow', 'dive-recovery'],
    title: L('Mountain surfing', 'Dağ sörfü'),
    blurb: L('Four hundred metres of snow and rock, close to the slope, down to the frozen lake.', 'Dört yüz metre kar ve kaya, yamaca yakın, buz gölüne kadar.'),
    brief: L('On a slope your horizon lies. Watch how fast the ground comes closer, not how flat the picture looks, and always keep a way out into the valley.', 'Yamaçta ufuk yanıltır. Görüntünün düzlüğüne değil, yerin ne hızla yaklaştığına bak ve vadiye doğru hep bir çıkış yolu bırak.'),
    start: { at: [0, 0, 0], heading: 0, spawn: 0 }, steps: [
      { id: 'down', title: L('Down to the ice', 'Buza kadar'), text: L('From gate to gate down the mountain, past the hut and under the footbridge. Use the slope for speed, not the throttle.', 'Dağdan aşağı kapıdan kapıya, kulübenin yanından ve asma köprünün altından. Hız için gazı değil eğimi kullan.'), sticks: ANIM.dive, goal: { type: 'course', course: 'dive' } },
    ],
    two: [{ m: 'resets', max: 3 }], three: [{ m: 'resets', max: 0 }, { m: 'smooth', min: 45 }],
  },
];
