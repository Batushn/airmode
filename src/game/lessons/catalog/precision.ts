import { L } from '../../../core/i18n';
import { BOXES, DIVE, GATE_SILL, LADDER, ladderGate, LANE, laneGates, ringGates, SLOT } from '../field';
import type { GateSpec, LessonDef, MarkerDef } from '../types';
import { ANIM } from './anims';

const mark = (g: GateSpec): MarkerDef => ({ kind: 'ring', at: g.at, heading: g.heading, ...(g.pitch ? { pitch: g.pitch } : {}), size: [g.size[0], g.size[1], 0] });
const lane = laneGates(), rings = ringGates();
const calm = { damage: 1 as const, wind: 0.3, battery: 0 as const };
const turnGate = LANE[4], turnAt: GateSpec = { at: [turnGate.x, GATE_SILL + turnGate.size / 2, turnGate.z], heading: 0, size: [turnGate.size, turnGate.size] };
const back = (g: GateSpec): GateSpec => ({ ...g, heading: (g.heading + 180) % 360 });
/** A frame of light over the runway in any width. */
const narrow = (w: number): GateSpec => ({ at: [0, 2.2, 8], heading: 0, size: [w, Math.min(w, 2.2)] });
const narrowStart = { at: [0, 2.2, 26] as [number, number, number], heading: 0, air: true };
const slot: GateSpec = { at: [SLOT.at[0], 1.3, SLOT.at[2]], heading: 0, size: [SLOT.width, SLOT.height] };
const slotHigh: GateSpec = { at: [SLOT.at[0], SLOT.height + 0.5 + 1.1, SLOT.at[2]], heading: 180, size: [5, 2.6] };
const ladder = [ladderGate(0, 0), ladderGate(1, 180), ladderGate(2, 0)];
const dive: GateSpec = { at: DIVE.at, heading: 0, pitch: -90, size: [DIVE.size, DIVE.size] };

export const PRECISION: LessonDef[] = [
  {
    id: 'first-gates', category: 'precision', minutes: 4, level: 2, gameplay: calm, after: ['cruise', 'coordinated-turn'],
    title: L('First gates', 'İlk kapılar'),
    blurb: L('Five gates in a row, each one a little smaller.', 'Arka arkaya beş kapı, her biri biraz daha küçük.'),
    brief: L('You go where you look. Aim at the centre of the next gate from far away and only fine tune when you are close.', 'Nereye bakarsan oraya gidersin. Sonraki kapının ortasına uzaktan nişan al, yaklaşınca yalnız ince ayar yap.'),
    start: { at: [32, 1.8, 52], heading: 0, air: true },
    steps: [
      { id: 'walk', title: L('One after the other', 'Sırayla'), text: L('Through all five gates at your own pace.', 'Beş kapıdan da kendi temponla geç.'), sticks: ANIM.forward, goal: { type: 'gates', gates: lane }, markers: lane.map(mark) },
      { id: 'flow', title: L('Without slowing down', 'Yavaşlamadan'), text: L('Again, at least five metres per second in every gate.', 'Bir daha, her kapıda en az saniyede beş metre.'), start: { at: [32, 1.8, 52], heading: 0, air: true }, sticks: ANIM.forward, goal: { type: 'gates', gates: lane.map((g) => ({ ...g, min_speed: 5 })) }, markers: lane.map(mark) },
    ],
    two: [{ m: 'time', max: 45 }, { m: 'centring', min: 45 }], three: [{ m: 'time', max: 28 }, { m: 'centring', min: 62 }, { m: 'resets', max: 0 }],
  },
  {
    id: 'shrinking-gate', category: 'precision', minutes: 4, level: 3, gameplay: calm, after: ['first-gates'],
    title: L('The shrinking gate', 'Daralan kapı'),
    blurb: L('The same gate again and again, a little smaller every time.', 'Hep aynı kapı, her seferinde biraz daha dar.'),
    brief: L('The gate is made of light, so nothing can break. Fly the same calm line every time: only the room for mistakes gets smaller. The last one is as wide as a door.', 'Kapı ışıktan, yani çarpıp kıracağın bir şey yok. Her seferinde aynı sakin çizgiyi uç: değişen yalnız hata payı. Sonuncusu bir oda kapısı kadar dar.'),
    start: narrowStart, steps: ([
      ['w30', 3, L('Three metres', 'Üç metre'), L('North through the gate of light, turn around and come back through it.', 'Işıktan kapıdan kuzeye geç, dön ve aynı kapıdan geri gel.')],
      ['w22', 2.2, L('Two metres twenty', 'İki yirmi'), L('Again, there and back. Fly the last metres straight, whatever happens.', 'Bir daha, git gel. Ne olursa olsun son metreleri düz uç.')],
      ['w16', 1.6, L('One metre sixty', 'Bir altmış'), L('Smaller. Take more distance for the turn, then there is time to line up.', 'Daha dar. Dönüşü daha uzakta yap, hizalanmaya zamanın kalsın.')],
      ['w12', 1.2, L('One metre twenty', 'Bir yirmi'), L('Look at the middle of the gate, not at its edge. You fly where you look.', 'Kapının kenarına değil ortasına bak. Nereye bakarsan oraya uçarsın.')],
      ['w09', 0.9, L('Ninety centimetres', 'Doksan santim'), L('As wide as a door, once in one direction only. Slow is fine.', 'Bir oda kapısı kadar, tek yönde ve bir kez. Yavaş olabilir.')],
    ] as const).map(([id, w, title, text]) => ({ id, title, text, retry: narrowStart, sticks: ANIM.forward, goal: { type: 'gates' as const, gates: w > 1 ? [narrow(w), back(narrow(w))] : [narrow(w)] }, markers: [mark(narrow(w))] })),
    two: [{ m: 'resets', max: 10 }], three: [{ m: 'resets', max: 3 }, { m: 'time', max: 110 }],
  },
  {
    id: 'ring-garden', category: 'precision', minutes: 5, level: 3, gameplay: calm, after: ['first-gates', 'level-turns'],
    title: L('Ring garden', 'Halka bahçesi'),
    blurb: L('Six hoops in a circle, all at different heights.', 'Daire şeklinde altı halka, hepsi farklı yükseklikte.'),
    brief: L('Plan the height between the rings. If you still climb while you pass, you will hit the top edge of the hoop.', 'İrtifayı halkaların arasında ayarla. Geçerken hâlâ tırmanıyorsan halkanın üst kenarına çarparsın.'),
    start: { at: [70, 2.6, 34], heading: 45, air: true },
    steps: [
      { id: 'lap', title: L('One lap', 'Bir tur'), text: L('Clockwise through all six. Use throttle for the height, not pitch.', 'Altısından da saat yönünde geç. İrtifayı pitch ile değil gazla ayarla.'), sticks: ANIM.turn, goal: { type: 'gates', gates: rings }, markers: rings.map(mark) },
      { id: 'two', title: L('Two laps without a stop', 'Durmadan iki tur'), text: L('Now two laps in one go.', 'Şimdi tek seferde iki tur.'), sticks: ANIM.turn, goal: { type: 'gates', gates: rings, laps: 2 }, markers: rings.map(mark), start: { at: [70, 2.6, 34], heading: 45, air: true } },
    ],
    two: [{ m: 'time', max: 75 }, { m: 'centring', min: 42 }], three: [{ m: 'time', max: 50 }, { m: 'centring', min: 58 }, { m: 'resets', max: 1 }],
  },
  {
    id: 'gap', category: 'precision', minutes: 4, level: 3, gameplay: calm, after: ['first-gates'],
    title: L('The gap', 'Gap'),
    blurb: L('A 1.6 metre slot between two containers.', 'İki konteyner arasında 1,6 metrelik boşluk.'),
    brief: L('Line up early, fly the last ten metres straight and do not touch the throttle inside. Air pushed off the walls comes back at you.', 'Erken hizalan, son on metreyi düz uç ve içeride gaza dokunma. Duvarlardan dönen hava seni iter.'),
    start: { at: [64, 1.6, 22], heading: 0, air: true },
    steps: [
      { id: 'slow', title: L('Straight through', 'Düz geç'), text: L('Through the slot towards the north.', 'Kuzeye doğru boşluktan geç.'), sticks: ANIM.forward, goal: { type: 'gates', gates: [slot] }, markers: [mark(slot)] },
      { id: 'over', retry: { at: [SLOT.at[0], 2.5, SLOT.at[2] - 16], heading: 0, air: true }, title: L('Back over the top', 'Üstünden dön'), text: L('Turn around, pass back over the containers, turn again and go through once more.', 'Dön, konteynerlerin üzerinden geri geç, tekrar dön ve bir kez daha aralarından geç.'), sticks: ANIM.turn, goal: { type: 'gates', gates: [slotHigh, slot] }, markers: [mark(slotHigh), mark(slot)],
        demo: [{ do: 'fly', path: { kind: 'points', points: [[64, 1.4, -8], [61, 2.6, -16], [64, 4, -20], [66.5, 4.4, -14], [64, 4.2, 0], [64, 4, 9], [60, 3, 18], [57, 2, 25], [61, 1.5, 28], [64, 1.35, 20], [64, 1.3, 6], [64, 1.3, 0], [64, 1.3, -8]] }, speed: 6.5 }, { do: 'level', s: 1 }] },
      { id: 'fast', title: L('With speed', 'Hızla'), text: L('Fresh start, at least nine metres per second in the slot.', 'Baştan, boşlukta en az saniyede dokuz metre.'), start: { at: [64, 1.6, 26], heading: 0, air: true }, sticks: ANIM.forward, goal: { type: 'gates', gates: [{ ...slot, min_speed: 9 }] }, markers: [mark(slot)] },
    ],
    two: [{ m: 'centring', min: 50 }, { m: 'resets', max: 2 }], three: [{ m: 'centring', min: 65 }, { m: 'resets', max: 0 }],
  },
  {
    id: 'tight-180', category: 'precision', minutes: 4, level: 3, gameplay: calm, after: ['first-gates'],
    title: L('Tight 180', 'Dar 180'),
    blurb: L('Through the gate, turn around at once and back through it.', 'Kapıdan geç, hemen dön, aynı kapıdan geri geç.'),
    brief: L('Brake while you turn: nose high, hard yaw, then lean into the new direction. The turn is over when you are moving the other way, not when the nose points there.', 'Dönerken frenle: burun yukarı, sert yaw, sonra yeni yöne yatır. Viraj, burun döndüğünde değil sen öbür yöne gitmeye başladığında biter.'),
    start: { at: [turnGate.x, 1.6, turnGate.z + 14], heading: 0, air: true },
    steps: [
      { id: 'once', title: L('There and back', 'Git gel'), text: L('North through the gate, tight turn, south through the same gate.', 'Kapıdan kuzeye geç, dar dön, aynı kapıdan güneye geç.'), sticks: ANIM.brake, goal: { type: 'gates', gates: [turnAt, back(turnAt)] }, markers: [mark(turnAt)] },
      { id: 'four', title: L('Four passes', 'Dört geçiş'), text: L('Back and forth, four passes. Eighteen seconds.', 'Gidip gelerek dört geçiş. On sekiz saniyen var.'), start: { at: [turnGate.x, 1.6, turnGate.z + 14], heading: 0, air: true }, time_limit: 22, sticks: ANIM.brake, goal: { type: 'gates', gates: [turnAt, back(turnAt), turnAt, back(turnAt)] }, markers: [mark(turnAt)] },
    ],
    two: [{ m: 'time', max: 36 }, { m: 'resets', max: 5 }], three: [{ m: 'time', max: 25 }, { m: 'centring', min: 48 }, { m: 'resets', max: 1 }],
  },
  {
    id: 'ladder', category: 'precision', minutes: 4, level: 4, gameplay: calm, after: ['tight-180', 'ring-garden'],
    title: L('The ladder', 'Merdiven'),
    blurb: L('Three openings above each other, one pass on every floor.', 'Üst üste üç açıklık, her katta bir geçiş.'),
    brief: L('Turn and climb at the same time. Start the climb while you brake: the raised nose already gives you lift.', 'Aynı anda hem dön hem tırman. Tırmanışa frenlerken başla, kalkık burun zaten kaldırma verir.'),
    start: { at: [LADDER.at[0], 1.6, LADDER.at[2] + 14], heading: 0, air: true },
    steps: [
      { id: 'up', title: L('Climb it', 'Yukarı'), text: L('Low opening to the north, middle one to the south, top one to the north.', 'Alt açıklıktan kuzeye, ortadakinden güneye, üsttekinden kuzeye.'), sticks: ANIM.brake, goal: { type: 'gates', gates: ladder }, markers: ladder.map(mark) },
      { id: 'down', retry: { at: [LADDER.at[0], LADDER.size / 2 + 2 * LADDER.pitch, LADDER.at[2] - 14], heading: 180, air: true }, title: L('And down', 'Aşağı'), text: L('Now from the top: south, north, south. Careful with the prop wash when you drop.', "Şimdi yukarıdan: güney, kuzey, güney. Alçalırken propwash'a dikkat."), sticks: ANIM.brake, goal: { type: 'gates', gates: [ladderGate(2, 180), ladderGate(1, 0), ladderGate(0, 180)] }, markers: ladder.map(mark) },
    ],
    two: [{ m: 'time', max: 45 }, { m: 'resets', max: 6 }], three: [{ m: 'time', max: 28 }, { m: 'centring', min: 45 }, { m: 'resets', max: 1 }],
  },
  {
    id: 'dive-gate', category: 'precision', minutes: 4, level: 4, gameplay: calm, after: ['ladder', 'throttle-cut'],
    title: L('Dive gate', 'Dive kapısı'),
    blurb: L('From above through a horizontal opening.', 'Yatay açıklığın içinden yukarıdan aşağı.'),
    brief: L('Fly past the edge, not to it: the drone turns nose down about its centre and needs room. Off the throttle until you see the ground through the gate.', 'Kenara değil, kenarı biraz geçerek uç: drone merkezi etrafında burnunu indirir ve yer ister. Kapının içinden yeri görene kadar gazı kapat.'),
    start: { at: [DIVE.at[0], 9.5, DIVE.at[2] + 16], heading: 0, air: true },
    steps: [
      { id: 'drop', title: L('Hover and drop', 'Dur ve bırak'), text: L('Stop above the opening, then sink straight through it.', 'Açıklığın üstünde dur, sonra düz aşağı içinden geç.'), sticks: ANIM.cut, goal: { type: 'gates', gates: [dive] }, markers: [mark(dive)],
        demo: [{ do: 'hover', at: [DIVE.at[0], 9, DIVE.at[2]], heading: 0, s: 0.8 }, { do: 'hover', at: [DIVE.at[0], 3.2, DIVE.at[2]], heading: 0, s: 0.5 }] },
      { id: 'dive', title: L('Nose first', 'Burun önde'), text: L('Come from the south, push the nose down over the opening and dive through it at six metres per second or more.', 'Güneyden gel, açıklığın üstünde burnu bas ve en az saniyede altı metreyle içinden dal.'), start: { at: [DIVE.at[0], 13, DIVE.at[2] + 18], heading: 0, air: true }, sticks: ANIM.dive, goal: { type: 'gates', gates: [{ ...dive, min_speed: 6 }] }, markers: [mark(dive)],
        demo: [{ do: 'hover', at: [DIVE.at[0], 10.8, DIVE.at[2] + 0.3], heading: 0, s: 0.3 }, { do: 'rotate', axis: 'pitch', deg: 82, rate: 380, throttle: 0.05 }, { do: 'rates', throttle: 0, s: 0.42 }, { do: 'rotate', axis: 'pitch', deg: -80, rate: 330, throttle: 0.03 }, { do: 'recover', s: 1.6 }] },
    ],
    two: [{ m: 'resets', max: 3 }, { m: 'centring', min: 45 }], three: [{ m: 'resets', max: 0 }, { m: 'centring', min: 60 }],
  },
  {
    id: 'box-landing', category: 'precision', minutes: 4, level: 3, gameplay: calm, after: ['landing', 'hover-acro'],
    title: L('Landing on a box', 'Kutuya iniş'),
    blurb: L('Two platforms, the second one barely wider than the drone needs.', 'İki platform. İkincisi drone\'a ancak yetiyor.'),
    brief: L('At the edge the ground effect stops and the drone wants to slide off. Arrive from above, not from the side.', 'Kenarda yer etkisi kesilir ve drone kayıp düşmek ister. Yandan değil, yukarıdan gel.'),
    start: { at: [BOXES[0].at[0], 4.5, BOXES[0].at[2] + 9], heading: 0, air: true },
    steps: [
      { id: 'big', title: L('The big platform', 'Büyük platform'), text: L('Land on the first platform and wait half a second.', 'İlk platforma in ve yarım saniye bekle.'), sticks: ANIM.land, goal: { type: 'land', at: BOXES[0].at, r: BOXES[0].side / 2, max_touch: 1.6 }, markers: [{ kind: 'pad', at: BOXES[0].at, size: [BOXES[0].side, 0, BOXES[0].side] }] },
      { id: 'small', title: L('The high one', 'Yüksek olan'), text: L('Take off and land on the second, smaller and higher platform.', 'Kalk ve ikinci, daha küçük ve yüksek platforma in.'), sticks: ANIM.land, goal: { type: 'land', at: BOXES[1].at, r: BOXES[1].side / 2, max_touch: 1.4 }, markers: [{ kind: 'pad', at: BOXES[1].at, size: [BOXES[1].side, 0, BOXES[1].side] }] },
    ],
    two: [{ m: 'touch', max: 1.5 }, { m: 'resets', max: 3 }], three: [{ m: 'touch', max: 1.1 }, { m: 'pad', max: 0.6 }, { m: 'resets', max: 0 }],
  },
  {
    id: 'whoop-tour', category: 'precision', minutes: 5, level: 3, map: 'whoop-house', drone: 'whoop-65', gameplay: { damage: 0, battery: 0 }, after: ['first-gates', 'hover-acro'],
    title: L('Indoors with a whoop', 'Whoop ile ev içi'),
    blurb: L('A tiny drone in a real house: through doors and a serving hatch, out over the terrace and up the stairs.', 'Gerçek bir evde minik drone: kapılardan ve servis penceresinden geç, terasa çık, merdivenden yukarı uç.'),
    brief: L('A whoop has little thrust and no weight. Every turn needs throttle, and every wall is close enough to touch, so touch it gently.', 'Whoop\'un itişi az, ağırlığı yok denecek kadar. Her viraj gaz ister ve her duvar dokunacak kadar yakın, o yüzden yumuşak dokun.'),
    start: { at: [0, 0, 0], heading: 0, spawn: 0 },
    steps: [
      { id: 'lap', title: L('One lap of the house', 'Evde bir tur'), text: L('Take off and follow the gates once around the ground floor. Contact is allowed.', 'Kalk ve kapıları takip ederek zemin katı bir kez dolaş. Çarpmak serbest.'), sticks: ANIM.weave, goal: { type: 'course', course: '#0' } },
      { id: 'up', title: L('Up the stairs', 'Merdivenden yukarı'), text: L('Through the arch, up the stairwell, through the bedroom and out of the window. Climb with throttle, not with speed.', 'Kemerden geç, merdiven boşluğundan yüksel, yatak odasından geçip pencereden çık. Hızla değil, gazla tırman.'), sticks: ANIM.altitude, goal: { type: 'course', course: '#1' } },
      { id: 'two', title: L('Two more', 'İki tur daha'), text: L('Two laps in a row. Look through the next gate while you are still in this one.', 'Arka arkaya iki tur. Daha bu kapıdayken sonrakinin içinden bak.'), sticks: ANIM.weave, goal: { type: 'course', course: '#0', laps: 2 } },
    ],
    two: [{ m: 'resets', max: 6 }, { m: 'time', max: 170 }], three: [{ m: 'resets', max: 2 }, { m: 'time', max: 100 }],
  },
];
