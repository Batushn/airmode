import { L } from '../../../core/i18n';
import type { LessonDef, StepDef } from '../types';
import type { TuneParams } from '../../../core/types';
import { ANIM } from './anims';

const start: LessonDef['start'] = { at: [0, 14, -10], heading: 0, air: true };
const lab = { damage: 0 as const, wind: 0, battery: 0 as const };
/** The same manoeuvre with another value: that is the whole idea of the lab. */
const snap = (id: string, tag: [string, string], text: [string, string], tune: TuneParams, axis: 'roll' | 'pitch' = 'roll'): StepDef => ({
  id, title: L(tag[0], tag[1]), tag: L(tag[0], tag[1]), text: L(text[0], text[1]), tune, sticks: axis === 'roll' ? ANIM.snap : ANIM.snapPitch, goal: { type: 'snaps', axis, count: 3, rate: 260 }, start, floor: 2,
});
const done = { two: [{ m: 'resets' as const, max: 3 }], three: [{ m: 'resets' as const, max: 0 }] };
const how = L('Flick the stick hard to one side, let it go, and look at the picture and the graph.', "Stick'i sertçe yana vurup bırak, sonra görüntüye ve grafiğe bak.");

export const TUNING: LessonDef[] = [
  {
    id: 'feel-p', category: 'tuning', minutes: 5, level: 3, gameplay: lab, after: ['roll'],
    title: L('Feel P', "P'yi hisset"),
    blurb: L('How hard the drone fights for the angle you asked for.', 'Drone istediğin açı için ne kadar sert mücadele ediyor.'),
    brief: L('P answers the error of this very moment. Too little feels like steering a boat, too much overshoots and vibrates. Fly the same flick with three values.', 'P o anki hataya cevap verir. Azı tekne kullanmak gibidir, fazlası hedefi aşar ve titrer. Aynı hareketi üç değerle yap.'),
    start, ...done, steps: [
      { ...snap('low', ['Low P', 'Düşük P'], ['P at half. Three sharp flicks on roll. The drone arrives late and soft.', 'P yarıda. Roll ekseninde üç sert vuruş. Drone geç ve yumuşak gelir.'], { 'fc.p_roll': 20, 'fc.p_pitch': 22 }), focus: how },
      snap('high', ['High P', 'Yüksek P'], ['P far too high. Look for the bounce when you let go.', 'P fazla yüksek. Bıraktığın andaki sekmeye dikkat et.'], { 'fc.p_roll': 125, 'fc.p_pitch': 130 }),
      snap('good', ['Your drone', "Senin drone'un"], ['And the tune of your drone. Compare the three curves.', "Şimdi de drone'unun kendi ayarı. Üç eğriyi karşılaştır."], {}),
    ],
  },
  {
    id: 'feel-d', category: 'tuning', minutes: 5, level: 4, gameplay: lab, after: ['feel-p'],
    title: L('Feel D', "D'yi hisset"),
    blurb: L('The shock absorber: it brakes the move before it overshoots.', 'Amortisör: hareketi hedefi aşmadan frenler.'),
    brief: L('D pushes against fast changes. It cleans up the end of a flip and calms prop wash, but it also amplifies noise and heats the motors.', "D hızlı değişime karşı koyar. Flip'in sonunu toparlar ve propwash'ı sakinleştirir ama gürültüyü de büyütür ve motorları ısıtır."),
    start, ...done, steps: [
      { ...snap('none', ['Without D', 'D yok'], ['D is off. The drone swings back after every flick.', 'D kapalı. Drone her vuruştan sonra geri sallanır.'], { 'fc.d_roll': 0, 'fc.d_pitch': 0, 'fc.d_max_roll': 0, 'fc.d_max_pitch': 0 }), focus: how },
      snap('much', ['A lot of D', 'Çok D'], ['Now a lot. The stop is dead, but listen to the motors.', 'Şimdi çok yüksek. Duruş kusursuz, ama motorları dinle.'], { 'fc.d_roll': 90, 'fc.d_pitch': 95, 'fc.d_max_roll': 100, 'fc.d_max_pitch': 105 }),
      snap('good', ['Your drone', "Senin drone'un"], ['And your own tune again.', 'Şimdi tekrar kendi ayarın.'], {}),
      { id: 'wash', title: L('D against prop wash', "Propwash'a karşı D"), tag: L('Drop without D', "D'siz düşüş"), text: L('D off once more: climb above twenty metres, cut the throttle, fall flat and catch it.', 'D bir kez daha kapalı: yirmi metrenin üstüne çık, gazı kes, düz düş ve yakala.'), tune: { 'fc.d_roll': 0, 'fc.d_pitch': 0, 'fc.d_max_roll': 0, 'fc.d_max_pitch': 0 }, sticks: ANIM.cut, goal: { type: 'propwash', drops: 2, from: 20 }, floor: 2 },
      { id: 'wash2', title: L('With D', 'D ile'), tag: L('Drop with D', "D'li düşüş"), text: L('The same drop with your own D.', "Aynı düşüş, kendi D değerinle."), tune: {}, sticks: ANIM.cut, goal: { type: 'propwash', drops: 2, from: 20 }, floor: 2 },
    ],
  },
  {
    id: 'feel-i', category: 'tuning', minutes: 4, level: 4, gameplay: lab, after: ['feel-p'],
    title: L('Feel I', "I'yı hisset"),
    blurb: L('Holds the angle when throttle and wind pull at it.', 'Gaz ve rüzgâr çekiştirirken açıyı korur.'),
    brief: L('I collects small errors until they are gone. Without it the nose moves when you punch the throttle. Anti gravity helps for the moment of the punch.', 'I küçük hataları birikene kadar toplar ve yok eder. O olmazsa gaza basınca burun oynar. Anti gravity tam o anda yardım eder.'),
    start: { at: [0, 6, -10], heading: 0, air: true }, ...done, steps: [
      { id: 'none', title: L('Almost no I', 'Neredeyse I yok'), tag: L('Low I', 'Düşük I'), text: L('Three full punches for about one second. Hold the sticks still and watch the horizon.', "Yaklaşık birer saniyelik üç tam gaz. Stick'leri oynatma, ufku izle."), tune: { 'fc.i_roll': 5, 'fc.i_pitch': 5, 'fc.i_yaw': 5, 'fc.anti_gravity_gain': 0, 'fc.anti_gravity_p_gain': 0 }, sticks: ANIM.punch, start: { at: [0, 6, -10], heading: 0, air: true }, goal: { type: 'punch', count: 3 } },
      { id: 'good', title: L('With I and anti gravity', 'I ve anti gravity ile'), tag: L('Your drone', "Senin drone'un"), text: L('The same three punches with your own values.', 'Aynı üç gaz, kendi değerlerinle.'), tune: {}, sticks: ANIM.punch, start: { at: [0, 6, -10], heading: 0, air: true }, goal: { type: 'punch', count: 3 } },
    ],
  },
  {
    id: 'feel-ff', category: 'tuning', minutes: 5, level: 4, gameplay: lab, after: ['feel-p'],
    title: L('Feel feedforward', "Feedforward'ı hisset"),
    blurb: L('Reacts to your thumbs before there is an error.', 'Daha hata oluşmadan parmaklarına tepki verir.'),
    brief: L('P has to wait for a mistake, feedforward does not: it pushes as soon as the stick moves. Racers use a lot of it, cinematic pilots very little.', 'P hatayı bekler, feedforward beklemez: stick oynadığı anda iter. Yarışçılar çok, sinema pilotları çok az kullanır.'),
    start, ...done, steps: [
      { ...snap('none', ['No feedforward', 'Feedforward yok'], ['Feedforward off. Feel the small delay at the start of each flick.', 'Feedforward kapalı. Her vuruşun başındaki küçük gecikmeyi hisset.'], { 'fc.f_roll': 0, 'fc.f_pitch': 0, 'fc.f_yaw': 0 }), focus: how },
      snap('much', ['A lot', 'Çok'], ['Three times the usual amount. It jumps before you think, and it copies every tremble of your thumb.', 'Alışılmışın üç katı. Daha sen düşünmeden fırlar ve parmağının her titremesini kopyalar.'], { 'fc.f_roll': 360, 'fc.f_pitch': 375, 'fc.f_yaw': 360 }),
      snap('good', ['Your drone', "Senin drone'un"], ['And your own value. Look at the delay in the comparison.', 'Şimdi kendi değerin. Karşılaştırmada gecikmeye bak.'], {}),
    ],
  },
  {
    id: 'feel-rates', category: 'tuning', minutes: 6, level: 3, gameplay: lab, after: ['roll'],
    title: L('Rates and expo', "Rate'ler ve expo"),
    blurb: L('The same roll at 360, 670 and 1000 degrees per second.', 'Aynı roll: saniyede 360, 670 ve 1000 derece.'),
    brief: L('Max rate decides how fast a full stick turns you, centre sensitivity how precise you are around the middle. There is no right number, only one you stop thinking about.', 'Max rate tam stick\'teki dönüş hızını, center sensitivity orta bölgedeki hassasiyeti belirler. Doğru sayı yoktur, artık düşünmediğin sayı vardır.'),
    start, ...done, steps: [
      { id: 'slow', title: L('360 degrees per second', 'Saniyede 360 derece'), tag: L('360 °/s', '360 °/sn'), text: L('Roll to the right with a full stick. It takes a whole second.', 'Tam stick ile sağa roll at. Tam bir saniye sürer.'), tune: { 'rates.type': 3, 'rates.super_roll': 36, 'rates.super_pitch': 36, 'rates.rc_roll': 7, 'rates.expo_roll': 0 }, start: { at: [0, 22, -10], heading: 0, air: true }, floor: 2, sticks: ANIM.roll, goal: { type: 'trick', any: ['roll'], count: 1 }, demo: [{ do: 'punch', throttle: 0.85, s: 0.5 }, { do: 'rates', roll: 360, throttle: 0.05, s: 0.98 }, { do: 'level', s: 2 }] },
      { id: 'mid', title: L('670 degrees per second', 'Saniyede 670 derece'), tag: L('670 °/s', '670 °/sn'), text: L('The usual freestyle value. The same roll.', 'Alışılmış freestyle değeri. Aynı roll.'), tune: { 'rates.type': 3, 'rates.super_roll': 67, 'rates.super_pitch': 67, 'rates.rc_roll': 7, 'rates.expo_roll': 0 }, start: { at: [0, 20, -10], heading: 0, air: true }, floor: 2, sticks: ANIM.roll, goal: { type: 'trick', any: ['roll'], count: 1 } },
      { id: 'fast', title: L('1000 degrees per second', 'Saniyede 1000 derece'), tag: L('1000 °/s', '1000 °/sn'), text: L('Now very fast, with expo so that the middle stays calm. Stopping on time is the hard part.', 'Şimdi çok hızlı, orta bölge sakin kalsın diye expo ile. Zor olan zamanında durmak.'), tune: { 'rates.type': 3, 'rates.super_roll': 100, 'rates.super_pitch': 100, 'rates.rc_roll': 7, 'rates.expo_roll': 40 }, start: { at: [0, 20, -10], heading: 0, air: true }, floor: 2, sticks: ANIM.roll, goal: { type: 'trick', any: ['roll'], count: 1 } },
      { id: 'hover', title: L('Small movements', 'Küçük hareketler'), tag: L('Centre feel', 'Orta bölge'), text: L('Still the fast rates. Hold a hover for eight seconds and feel what expo does around the centre.', "Rate'ler hâlâ hızlı. Sekiz saniye hover yap ve expo'nun orta bölgedeki etkisini hisset."), tune: { 'rates.type': 3, 'rates.super_roll': 100, 'rates.super_pitch': 100, 'rates.expo_roll': 40, 'rates.expo_pitch': 40 }, start: { at: [0, 4, -10], heading: 0, air: true }, sticks: ANIM.hover, goal: { type: 'hold', seconds: 8, zone: { shape: 'box', at: [0, 4, -10], half: [3.5, 2.2, 3.5] } }, markers: [{ kind: 'box', at: [0, 4, -10], size: [7, 4.4, 7] }] },
    ],
  },
  {
    id: 'feel-filters', category: 'tuning', minutes: 5, level: 5, gameplay: lab, after: ['feel-d'],
    title: L('Filters', 'Filtreler'),
    blurb: L('Quiet motors against quick answers.', 'Sakin motorlar mı, hızlı tepki mi.'),
    brief: L('Every filter costs time. Too little filtering lets the vibration of the props into the motors, too much makes the drone late and lets prop wash through.', 'Her filtre zaman kaybettirir. Azı pervane titreşimini motorlara taşır, fazlası drone\'u geciktirir ve propwash\'ı hissettirir.'),
    start, ...done, steps: [
      { ...snap('none', ['Almost unfiltered', 'Neredeyse filtresiz'], ['RPM filter and notches off. The answer is quick, the motors are not happy.', 'RPM filtresi ve notch\'lar kapalı. Tepki hızlı ama motorlar mutsuz.'], { 'fc.rpm_harmonics': 0, 'fc.dyn_notch_count': 0, 'fc.gyro_lpf1_dyn_min': 0, 'fc.gyro_lpf1_static_hz': 0, 'fc.gyro_lpf2_hz': 1000, 'fc.dterm_lpf1_dyn_min': 200, 'fc.dterm_lpf1_dyn_max': 400, 'fc.dterm_lpf2_hz': 400 }), focus: how },
      snap('heavy', ['Heavy filters', 'Ağır filtre'], ['Now everything as low as it goes. Smooth motors, late drone.', 'Şimdi her şey en düşükte. Motorlar sakin, drone geç.'], { 'fc.gyro_lpf1_dyn_min': 60, 'fc.gyro_lpf1_dyn_max': 100, 'fc.gyro_lpf2_hz': 100, 'fc.dterm_lpf1_dyn_min': 35, 'fc.dterm_lpf1_dyn_max': 60, 'fc.dterm_lpf2_hz': 60 }),
      snap('good', ['Your drone', "Senin drone'un"], ['And your own filters. Compare delay and noise.', 'Şimdi kendi filtrelerin. Gecikme ve gürültüyü karşılaştır.'], {}),
    ],
  },
];
