// Every tuning parameter in words: what it is called, what it does for the pilot, and where it lives in the expert view.
import { L } from '../../../core/i18n';
import type { L10n } from '../../../core/types';
import { PARAM_DEFS, P, type ParamDef, type ParamKey } from '../../../sim/gen';

export type TabId = 'pid' | 'dmax' | 'iterm' | 'ff' | 'tpa' | 'filters' | 'notch' | 'idle' | 'motor' | 'angle' | 'launch' | 'radio' | 'rates';
export interface TabDef { id: TabId; label: L10n; /** What the group is about, one or two sentences. */ intro: L10n }
export const TABS: TabDef[] = [
  { id: 'pid', label: L('PID', 'PID'), intro: L('Three forces hold the drone on the rate you ask for: P reacts to the error, I remembers it, D brakes. Feedforward adds your stick movement directly.', 'Drone\'u istediğin dönüş hızında üç kuvvet tutar: P hataya tepki verir, I hatayı hatırlar, D frenler. Feedforward ise stik hareketini doğrudan ekler.') },
  { id: 'dmax', label: L('D max', 'D max'), intro: L('D rises from its base value to D max only while the drone moves fast. Cool motors in straight flight, strong brakes in flips.', 'D, sadece drone hızlı hareket ederken temel değerinden D max değerine çıkar. Düz uçuşta serin motor, fliplerde güçlü fren.') },
  { id: 'iterm', label: L('I term', 'I terimi'), intro: L('Keeps the angle against wind and a crooked battery, and keeps it from winding up in flips and rolls.', 'Rüzgâra ve kaymış bataryaya karşı açıyı korur, flip ve roll sırasında da gereksiz birikmesini engeller.') },
  { id: 'ff', label: L('Feedforward', 'Feedforward'), intro: L('Moves the motors with the stick instead of waiting for an error. More of it feels connected, too much of it feels nervous.', 'Hatayı beklemez, motorları stikle birlikte hareket ettirir. Fazlası bağlı hissettirir, çok fazlası sinirli.') },
  { id: 'tpa', label: L('TPA and throttle', 'TPA ve gaz'), intro: L('At high throttle the props bite harder, so the same gains become too much. TPA turns them down again.', 'Yüksek gazda pervaneler daha sert ısırır, aynı kazançlar fazla gelir. TPA onları geri çeker.') },
  { id: 'filters', label: L('Filters', 'Filtreler'), intro: L('Filters remove motor noise from the gyro. Every filter costs time, and time costs propwash handling: use as little as the noise allows.', 'Filtreler motor gürültüsünü jirodan siler. Her filtre gecikme demek, gecikme de propwash demek: gürültünün izin verdiği kadar az kullan.') },
  { id: 'notch', label: L('RPM and dynamic notch', 'RPM ve dinamik notch'), intro: L('Narrow cuts that follow the noise. The RPM filter knows the speed of every motor, the dynamic notches look for what is left.', 'Gürültüyü takip eden dar kesikler. RPM filtresi her motorun devrini bilir, dinamik notch geri kalanı arar.') },
  { id: 'idle', label: L('Idle', 'Rölanti'), intro: L('What the motors do when the throttle is at zero. Too slow and they stall in a dive or a fast flip, too fast and the drone does not want to fall.', 'Gaz sıfırdayken motorların ne yaptığı. Çok yavaşsa dalışta veya hızlı flipte durur, çok hızlıysa drone düşmek istemez.') },
  { id: 'motor', label: L('Motors and mixer', 'Motorlar ve mikser'), intro: L('How the wish of the controller becomes four motor signals.', 'Kontrolcünün isteği dört motor sinyaline nasıl dönüşür.') },
  { id: 'angle', label: L('Angle and Horizon', 'Angle ve Horizon'), intro: L('Self-levelling modes: Angle always comes back to level, Horizon levels in the middle and flips at the ends of the stick.', 'Kendini düzelten modlar: Angle hep düze döner, Horizon ortada düzeltir, stikin ucunda takla atar.') },
  { id: 'launch', label: L('Launch', 'Start'), intro: L('Holds the drone tilted on the start block until you punch the throttle.', 'Sen gaza basana kadar drone\'u start bloğunda eğik tutar.') },
  { id: 'radio', label: L('Radio link', 'Kumanda bağlantısı'), intro: L('How often stick data arrives, how old it is, and how the steps between two packets are smoothed. Rate and latency follow the fitted receiver until you change them here.', 'Stik verisi ne sıklıkta gelir, ne kadar eskidir ve iki paket arasındaki basamak nasıl yumuşatılır. Burada değiştirene kadar hız ve gecikme takılı alıcıdan gelir.') },
  { id: 'rates', label: L('Rates', 'Rate\'ler'), intro: L('How fast the drone turns for how much stick. This is personal: change it for comfort, not for performance.', 'Ne kadar stike ne kadar dönüş. Bu tamamen kişisel: performans için değil, rahatlık için değiştir.') },
];

export interface ParamInfo extends ParamDef { key: ParamKey; tab: TabId; group: L10n; label: L10n; help: L10n; options?: L10n[]; toggle?: boolean; /** Shown instead of the number at this value, usually 0. */ off?: L10n; axis?: 'roll' | 'pitch' | 'yaw' }

const OFF = L('off', 'kapalı');
const AXIS = { roll: L('Roll', 'Roll'), pitch: L('Pitch', 'Pitch'), yaw: L('Yaw', 'Yaw') };
const FILTER_TYPES = [L('PT1', 'PT1'), L('Biquad', 'Biquad'), L('PT2', 'PT2'), L('PT3', 'PT3')];
type Row = [key: ParamKey, label: L10n, help: L10n, extra?: { options?: L10n[]; toggle?: boolean; off?: L10n; unit?: string }];
const out = new Map<ParamKey, ParamInfo>();
const add = (tab: TabId, group: L10n, rows: Row[]) => { for (const [key, label, help, x] of rows) { const axis = /_(roll|pitch|yaw)$/.exec(key)?.[1] as ParamInfo['axis']; out.set(key, { ...PARAM_DEFS[P[key]], key, tab, group, label, help, axis, ...x }); } };
const three = (stem: string, help: L10n): Row[] => (['roll', 'pitch', 'yaw'] as const).map((a) => [`${stem}_${a}` as ParamKey, AXIS[a], help]);

add('pid', L('P, reaction', 'P, tepki'), three('fc.p', L('Pushes back in proportion to the error. Low feels loose and drifts off in propwash, high answers sharply until it shakes at a high pitch.', 'Hata ne kadar büyükse o kadar iter. Azı gevşek hissettirir ve propwash\'ta savrulur, çoğu keskin tepki verir ve sonunda ince ince titretir.')));
add('pid', L('I, hold', 'I, tutuş'), three('fc.i', L('Collects error over time and holds the angle in wind and long dives. Low lets the nose wander, high bounces back slowly after a flip.', 'Hatayı zamanla biriktirir, rüzgârda ve uzun dalışta açıyı tutar. Azında burun gezer, çoğunda flip sonrası yavaş yavaş geri seker.')));
add('pid', L('D, brake', 'D, fren'), three('fc.d', L('Brakes the rotation before it overshoots. Low bounces at the end of a flip, high makes motors hot and noisy.', 'Dönüşü hedefi aşmadan frenler. Azı flip sonunda sektirir, çoğu motoru ısıtır ve gürültü yapar.')));
add('pid', L('Feedforward, stick push', 'Feedforward, stik itişi'), three('fc.f', L('Pushes as fast as the stick moves. High follows a quick finger closer, zero gives a soft and delayed feel for filming.', 'Stik ne kadar hızlı hareket ederse o kadar iter. Yükseği hızlı parmağı yakından izler, sıfırı çekim için yumuşak ve gecikmeli his verir.')));
add('pid', L('Limits', 'Sınırlar'), [
  ['fc.pidsum_limit', L('Roll and pitch limit', 'Roll ve pitch sınırı'), L('The most the three forces may ask from the motors together. 500 is half of the motor range.', 'Üç kuvvetin motorlardan toplam isteyebileceği en yüksek değer. 500, motor aralığının yarısıdır.')],
  ['fc.pidsum_limit_yaw', L('Yaw limit', 'Yaw sınırı'), L('The same for yaw. Lower it if hard yaw inputs steal the authority of roll and pitch.', 'Aynısının yaw için olanı. Sert yaw, roll ve pitch\'in gücünü çalıyorsa düşür.')],
]);
add('dmax', L('D during fast moves', 'Hızlı harekette D'), three('fc.d_max', L('D rises up to this value in flips, hard corners and propwash. At or below the base D it is switched off.', 'Flip, sert viraj ve propwash sırasında D bu değere kadar çıkar. Temel D\'nin altında veya ona eşitse devre dışıdır.')));
add('dmax', L('How it rises', 'Nasıl yükselir'), [
  ['fc.d_max_gain', L('Gain', 'Kazanç'), L('How little movement is enough to raise D. High keeps D up most of the time.', 'D\'yi yükseltmek için ne kadar hareketin yettiği. Yükseği D\'yi çoğu zaman yukarıda tutar.')],
  ['fc.d_max_advance', L('Advance', 'Öne alma'), L('Raises D already when the stick moves instead of waiting for the gyro.', 'Jiroyu beklemeden, stik hareket ettiği anda D\'yi yükseltir.')],
]);
add('iterm', L('Relax', 'Gevşetme'), [
  ['fc.iterm_relax', L('Active on', 'Etkin eksenler'), L('Stops I from growing while the stick moves fast, so the drone does not bounce back at the end of a flip.', 'Stik hızlı hareket ederken I\'nın büyümesini durdurur, flip sonunda drone geri sekmez.'), { options: [OFF, L('Roll and pitch', 'Roll ve pitch'), L('All axes', 'Tüm eksenler'), L('Roll and pitch, grow only', 'Roll ve pitch, sadece artış'), L('All axes, grow only', 'Tüm eksenler, sadece artış')] }],
  ['fc.iterm_relax_type', L('Looks at', 'Neye bakar'), L('Setpoint watches the stick and suits most quads, gyro watches the drone itself.', 'Setpoint stike bakar ve çoğu drone\'a uyar, gyro ise drone\'un kendisine bakar.'), { options: [L('Gyro', 'Gyro'), L('Setpoint', 'Setpoint')] }],
  ['fc.iterm_relax_cutoff', L('Cutoff', 'Eşik'), L('Low relaxes more: 10 for heavy and freestyle quads that bounce back, 30 and more for race.', 'Düşük değer daha çok gevşetir: geri seken ağır ve freestyle drone\'lar için 10, yarış için 30 ve üstü.')],
]);
add('iterm', L('Anti gravity', 'Anti gravity'), [
  ['fc.anti_gravity_gain', L('I boost', 'I takviyesi'), L('Extra I while the throttle moves quickly. Raise it if the nose dips when you punch.', 'Gaz hızlı değişirken ek I. Gaza bastığında burun düşüyorsa yükselt.')],
  ['fc.anti_gravity_p_gain', L('P boost', 'P takviyesi'), L('Extra P in the same moment. High values can shake light quads.', 'Aynı anda ek P. Yüksek değerler hafif drone\'u titretebilir.')],
  ['fc.anti_gravity_cutoff', L('Throttle filter', 'Gaz filtresi'), L('How sudden a throttle change has to be. Higher reacts to shorter blips only.', 'Gaz değişiminin ne kadar ani olması gerektiği. Yükseği sadece kısa darbelere tepki verir.')],
]);
add('iterm', L('Limits', 'Sınırlar'), [
  ['fc.iterm_limit', L('Limit', 'Sınır'), L('The most I may add. Rarely worth touching.', 'I\'nın ekleyebileceği en fazla değer. Dokunmaya nadiren değer.')],
  ['fc.iterm_windup', L('Stop at saturation', 'Doygunlukta dur'), L('I stops growing when the motors have less than this share of their range left to correct.', 'Motorların düzeltme payı bu orana yaklaşınca I büyümeyi bırakır.')],
  ['fc.iterm_rotation', L('Rotate with the drone', 'Drone ile döndür'), L('Carries stored wind correction from roll to pitch while you yaw.', 'Yaw yaparken roll\'da birikmiş rüzgâr düzeltmesini pitch\'e taşır.'), { toggle: true }],
]);
add('ff', L('Shape', 'Biçim'), [
  ['fc.ff_boost', L('Boost', 'Boost'), L('An extra kick when the stick starts or stops. Fixes the last bit of delay, too much overshoots.', 'Stik hareketi başlarken ve biterken ek darbe. Son gecikmeyi de siler, fazlası hedefi aşar.')],
  ['fc.ff_transition', L('Transition', 'Geçiş'), L('Fades feedforward out around centre stick, for smooth filming with quick flips at the ends.', 'Stik ortasında feedforward\'u söndürür: ortada akıcı çekim, uçta hızlı flip.')],
  ['fc.ff_max_rate_limit', L('Limit near full stick', 'Tam stike yakın sınır'), L('Cuts the push shortly before full stick, where it could only overshoot.', 'Tam stike yaklaşınca itişi keser, orada zaten sadece hedefi aşırır.')],
]);
add('ff', L('Smoothing', 'Yumuşatma'), [
  ['fc.ff_smooth_factor', L('Smoothness', 'Yumuşaklık'), L('Filters the push. 0 to 40 for race radios, 65 and more for slow links and filming.', 'İtişi filtreler. Yarış kumandalarında 0-40, yavaş bağlantıda ve çekimde 65 ve üstü.')],
  ['fc.ff_averaging', L('Averaging', 'Ortalama'), L('Averages the last packets of the radio. More points are smoother and one packet later.', 'Son paketlerin ortalamasını alır. Daha çok nokta daha yumuşak ama bir paket daha geç.'), { options: [OFF, L('2 packets', '2 paket'), L('3 packets', '3 paket'), L('4 packets', '4 paket')] }],
  ['fc.ff_jitter_factor', L('Jitter reduction', 'Titreme azaltma'), L('Ignores trembling fingers in slow moves and leaves fast ones alone.', 'Yavaş harekette parmak titremesini yok sayar, hızlı harekete dokunmaz.')],
]);
add('tpa', L('High throttle', 'Yüksek gaz'), [
  ['fc.tpa_mode', L('Turns down', 'Neyi azaltır'), L('D is what gets noisy first. Choose P and D if the quad shakes at full throttle.', 'İlk gürültü yapan D\'dir. Tam gazda titriyorsa P ve D\'yi seç.'), { options: [L('P and D', 'P ve D'), L('D only', 'Sadece D')] }],
  ['fc.tpa_rate', L('Reduction at full throttle', 'Tam gazda azaltma'), L('How much gain is gone at full throttle. Raise it if punches buzz, lower it if fast corners feel loose.', 'Tam gazda kazancın ne kadarı düşer. Punch sırasında vızıldıyorsa yükselt, hızlı virajda gevşekse düşür.')],
  ['fc.tpa_breakpoint', L('Starts at', 'Başlangıç'), L('Throttle where the reduction begins. 1000 is zero, 2000 is full.', 'Azaltmanın başladığı gaz. 1000 sıfır, 2000 tam gaz.')],
]);
add('tpa', L('Low throttle', 'Düşük gaz'), [
  ['fc.tpa_low_rate', L('Reduction at zero throttle', 'Sıfır gazda azaltma'), L('Calms D on the ground and in dives. Negative values raise it instead.', 'Yerde ve dalışta D\'yi sakinleştirir. Negatif değer tersine artırır.')],
  ['fc.tpa_low_breakpoint', L('Ends at', 'Bitiş'), L('Throttle where full gain is back.', 'Kazancın tamamen geri geldiği gaz.')],
  ['fc.tpa_low_always', L('Also in flight', 'Uçuşta da'), L('Off: only until the first throttle up after arming.', 'Kapalı: sadece arm sonrası ilk gaza kadar.'), { toggle: true }],
]);
add('tpa', L('Throttle response', 'Gaz tepkisi'), [
  ['fc.throttle_boost', L('Throttle boost', 'Gaz takviyesi'), L('Overdrives the motors for an instant when the throttle moves, for quicker punches and catches.', 'Gaz hareket edince motorlara kısa bir fazla verir, daha çabuk punch ve yakalama.')],
  ['fc.throttle_boost_cutoff', L('Boost cutoff', 'Takviye eşiği'), L('Low boosts slow throttle moves too, high only quick ones.', 'Düşük değer yavaş gazı da destekler, yüksek değer sadece hızlısını.')],
]);
add('filters', L('Gyro lowpass 1', 'Jiro alçak geçiren 1'), [
  ['fc.gyro_lpf1_type', L('Type', 'Tür'), L('PT1 is the lightest. Each step up cuts harder and costs more delay.', 'PT1 en hafifi. Her adım daha sert keser ve daha çok geciktirir.'), { options: FILTER_TYPES }],
  ['fc.gyro_lpf1_dyn_min', L('Dynamic, from', 'Dinamik, alt'), L('Cutoff at low throttle. It rises with the throttle, because the motor noise rises too. 0 uses the fixed cutoff.', 'Düşük gazda kesim frekansı. Gazla birlikte yükselir, çünkü motor gürültüsü de yükselir. 0 ise sabit kesim kullanılır.'), { off: L('fixed', 'sabit') }],
  ['fc.gyro_lpf1_dyn_max', L('Dynamic, to', 'Dinamik, üst'), L('Cutoff at full throttle.', 'Tam gazda kesim frekansı.')],
  ['fc.gyro_lpf1_static_hz', L('Fixed cutoff', 'Sabit kesim'), L('Used only when the dynamic range is off.', 'Sadece dinamik aralık kapalıyken kullanılır.'), { off: OFF }],
]);
add('filters', L('Gyro lowpass 2', 'Jiro alçak geçiren 2'), [
  ['fc.gyro_lpf2_type', L('Type', 'Tür'), L('Works before everything else, mainly against noise that would fold back into the control loop.', 'Her şeyden önce çalışır, asıl işi kontrol döngüsüne geri katlanacak gürültüyü kesmektir.'), { options: FILTER_TYPES }],
  ['fc.gyro_lpf2_hz', L('Cutoff', 'Kesim'), L('500 Hz is safe. Off saves about 0.3 ms.', '500 Hz güvenlidir. Kapatmak yaklaşık 0,3 ms kazandırır.'), { off: OFF }],
]);
add('filters', L('D term lowpass 1', 'D terimi alçak geçiren 1'), [
  ['fc.dterm_lpf1_type', L('Type', 'Tür'), L('D amplifies noise, so it needs its own, stronger filters.', 'D gürültüyü büyütür, bu yüzden kendine ait daha güçlü filtreler ister.'), { options: FILTER_TYPES }],
  ['fc.dterm_lpf1_dyn_min', L('Dynamic, from', 'Dinamik, alt'), L('Cutoff at low throttle, where propwash happens. Raising it helps propwash and heats the motors.', 'Propwash\'ın yaşandığı düşük gazda kesim. Yükseltmek propwash\'a iyi gelir, motoru ısıtır.'), { off: L('fixed', 'sabit') }],
  ['fc.dterm_lpf1_dyn_max', L('Dynamic, to', 'Dinamik, üst'), L('Cutoff at full throttle.', 'Tam gazda kesim frekansı.')],
  ['fc.dterm_lpf1_dyn_expo', L('Dynamic expo', 'Dinamik expo'), L('Higher raises the cutoff earlier in the throttle range.', 'Yüksek değer kesimi gaz aralığında daha erken yükseltir.')],
  ['fc.dterm_lpf1_static_hz', L('Fixed cutoff', 'Sabit kesim'), L('Used only when the dynamic range is off.', 'Sadece dinamik aralık kapalıyken kullanılır.'), { off: OFF }],
]);
add('filters', L('D term lowpass 2', 'D terimi alçak geçiren 2'), [
  ['fc.dterm_lpf2_type', L('Type', 'Tür'), L('Second stage for D.', 'D için ikinci kademe.'), { options: FILTER_TYPES }],
  ['fc.dterm_lpf2_hz', L('Cutoff', 'Kesim'), L('Switch it off only on a quiet, well built quad with cool motors.', 'Sadece sessiz, sağlam kurulmuş ve motorları serin bir drone\'da kapat.'), { off: OFF }],
]);
add('filters', L('Yaw', 'Yaw'), [
  ['fc.yaw_lowpass_hz', L('Yaw P lowpass', 'Yaw P alçak geçiren'), L('Quiets yaw P. Yaw reacts slowly anyway, so the delay does not hurt.', 'Yaw P\'yi susturur. Yaw zaten yavaş tepki verir, gecikmesi can yakmaz.'), { off: OFF }],
]);
add('filters', L('Fixed notches', 'Sabit notch\'lar'), [
  ['fc.gyro_notch1_hz', L('Gyro notch 1', 'Jiro notch 1'), L('A cut at one frequency, for a frame resonance that never moves.', 'Tek frekansta kesik, yeri hiç değişmeyen gövde rezonansı için.'), { off: OFF }],
  ['fc.gyro_notch1_cutoff', L('Notch 1, lower edge', 'Notch 1, alt kenar'), L('Where the cut begins. The further below the centre, the wider the notch.', 'Kesiğin başladığı yer. Merkezin ne kadar altındaysa notch o kadar geniş.'), { off: OFF }],
  ['fc.gyro_notch2_hz', L('Gyro notch 2', 'Jiro notch 2'), L('A second fixed cut.', 'İkinci sabit kesik.'), { off: OFF }],
  ['fc.gyro_notch2_cutoff', L('Notch 2, lower edge', 'Notch 2, alt kenar'), L('Where the second cut begins.', 'İkinci kesiğin başladığı yer.'), { off: OFF }],
  ['fc.dterm_notch_hz', L('D term notch', 'D terimi notch'), L('The same for D only.', 'Aynısı, sadece D için.'), { off: OFF }],
  ['fc.dterm_notch_cutoff', L('D notch, lower edge', 'D notch, alt kenar'), L('Where the D notch begins.', 'D notch\'un başladığı yer.'), { off: OFF }],
]);
add('notch', L('RPM filter', 'RPM filtresi'), [
  ['fc.rpm_harmonics', L('Harmonics', 'Harmonik'), L('One notch per motor at its speed, and at twice and three times that. The best filter there is: almost no delay for a lot of silence.', 'Her motorun devrine, onun iki ve üç katına birer notch. En iyi filtre budur: neredeyse sıfır gecikmeyle büyük sessizlik.'), { off: OFF }],
  ['fc.rpm_q', L('Width, Q', 'Genişlik, Q'), L('High is narrow with less delay, low is wide and catches more.', 'Yükseği dar ve az gecikmeli, düşüğü geniş ve daha çok yakalar.')],
  ['fc.rpm_weight1', L('Weight, motor speed', 'Ağırlık, motor devri'), L('Strength of the notch on the motor speed itself. Bent props live here.', 'Doğrudan motor devrindeki notch\'un gücü. Eğik pervane burada görünür.')],
  ['fc.rpm_weight2', L('Weight, 2nd harmonic', 'Ağırlık, 2. harmonik'), L('Strong with two-blade props, often dispensable with three blades.', 'İki kanatlı pervanede güçlüdür, üç kanatlıda çoğu zaman gerekmez.')],
  ['fc.rpm_weight3', L('Weight, 3rd harmonic', 'Ağırlık, 3. harmonik'), L('The blade pass of three-blade props.', 'Üç kanatlı pervanenin kanat geçiş frekansı.')],
  ['fc.rpm_min_hz', L('Lowest frequency', 'En düşük frekans'), L('Below this the notches stay put, so they never eat into control.', 'Bunun altında notch\'lar ilerlemez, böylece kontrol bandını yemez.')],
  ['fc.rpm_fade_range', L('Fade range', 'Sönme aralığı'), L('The notches fade in over this range above the lowest frequency.', 'Notch\'lar en düşük frekansın üstünde bu aralıkta kademeli açılır.')],
  ['fc.rpm_lpf_hz', L('Telemetry lowpass', 'Telemetri filtresi'), L('Smooths the measured motor speed.', 'Ölçülen motor devrini yumuşatır.')],
]);
add('notch', L('Dynamic notch', 'Dinamik notch'), [
  ['fc.dyn_notch_count', L('Count', 'Adet'), L('Notches per axis that search the loudest remaining noise. With the RPM filter 1 to 3 are enough.', 'Eksen başına, kalan en yüksek gürültüyü arayan notch sayısı. RPM filtresi varsa 1-3 yeter.'), { off: OFF }],
  ['fc.dyn_notch_q', L('Width, Q', 'Genişlik, Q'), L('High is narrow with less delay.', 'Yükseği dar ve az gecikmelidir.')],
  ['fc.dyn_notch_min', L('Search from', 'Arama alt sınırı'), L('Do not go below 80 Hz on small quads, that is where control lives.', 'Küçük drone\'da 80 Hz altına inme, orası kontrol bandıdır.')],
  ['fc.dyn_notch_max', L('Search to', 'Arama üst sınırı'), L('Highest frequency to look at.', 'Bakılacak en yüksek frekans.')],
]);
add('idle', L('Dynamic idle', 'Dinamik rölanti'), [
  ['fc.dyn_idle_min_rpm', L('Lowest motor speed', 'En düşük motor devri'), L('Holds every motor above this speed, in hundreds of rpm. Good against propwash and stalls: about 35 for five inch, 45 for three inch.', 'Her motoru bu devrin üstünde tutar, birimi yüz rpm. Propwash ve motor durmasına iyi gelir: beş inçte yaklaşık 35, üç inçte 45.'), { off: OFF }],
  ['fc.dyn_idle_p', L('P', 'P'), L('How hard it fights a slowing motor.', 'Yavaşlayan motora ne kadar sert karşı koyar.')],
  ['fc.dyn_idle_i', L('I', 'I'), L('How fast it learns the throttle the idle needs.', 'Rölantinin ihtiyacı olan gazı ne kadar hızlı öğrenir.')],
  ['fc.dyn_idle_d', L('D', 'D'), L('Catches a sudden drop of the motor speed early.', 'Motor devrindeki ani düşüşü erken yakalar.')],
  ['fc.dyn_idle_max_increase', L('Highest boost', 'En yüksek takviye'), L('The most the idle may be raised, in thousandths of the motor range.', 'Rölantinin en fazla ne kadar yükseltilebileceği, motor aralığının binde biri olarak.')],
]);
add('idle', L('Static idle', 'Sabit rölanti'), [
  ['fc.motor_idle', L('Motor idle', 'Motor rölantisi'), L('Lowest motor signal while armed. Light props need more: 5.5 % for five inch, 7 % and more for whoops.', 'Arm\'lıyken en düşük motor sinyali. Hafif pervane daha çok ister: beş inçte %5,5, whoop\'ta %7 ve üstü.')],
]);
add('motor', L('Mixer', 'Mikser'), [
  ['fc.airmode', L('Airmode', 'Airmode'), L('Keeps full control at zero throttle. Without it the drone goes limp in dives and hang time.', 'Sıfır gazda da tam kontrol verir. Kapalıyken dalışta ve havada asılıyken drone gevşer.'), { toggle: true }],
  ['fc.mixer_type', L('Mixer', 'Mikser türü'), L('What happens when a motor would need more than full or less than idle. Legacy raises the throttle, linear is smoother and quieter near the limits.', 'Bir motorun tam gazdan fazlası veya rölantiden azı gerektiğinde ne olacağı. Legacy gazı yükseltir, linear sınırlarda daha yumuşak ve sessizdir.'), { options: [L('Legacy', 'Legacy'), L('Linear', 'Linear'), L('Dynamic', 'Dynamic')] }],
]);
add('motor', L('Output', 'Çıkış'), [
  ['fc.motor_output_limit', L('Output limit', 'Çıkış sınırı'), L('Caps the motor signal. Lets a six cell pack drive a motor made for four.', 'Motor sinyalini sınırlar. Dört hücrelik motoru altı hücreyle uçurmayı sağlar.')],
  ['fc.thrust_linear', L('Thrust linearization', 'İtki doğrusallaştırma'), L('Makes low throttle answer as strongly as high throttle. Useful on whoops and high KV.', 'Düşük gazın yüksek gaz kadar güçlü cevap vermesini sağlar. Whoop ve yüksek KV\'de işe yarar.')],
  ['fc.vbat_sag_comp', L('Sag compensation', 'Voltaj telafisi'), L('Keeps the feel of a full pack until the end. The first half of the flight gives up a little top end for it.', 'Dolu batarya hissini sona kadar korur. Karşılığında uçuşun ilk yarısında tepe gücünden biraz verir.')],
  ['fc.pid_denom', L('PID loop divider', 'PID döngü böleni'), L('The PID loop runs at the gyro rate divided by this. 1 is fastest, a slow processor needs 2.', 'PID döngüsü, jiro hızının bu sayıya bölümüyle çalışır. 1 en hızlısıdır, yavaş işlemci 2 ister.')],
  ['fc.looptime_khz', L('Gyro rate', 'Jiro hızı'), L('Set by the flight controller. Change it only to try out another board.', 'Uçuş kontrolcüsü belirler. Sadece başka bir kartı denemek için değiştir.')],
]);
add('angle', L('Levelling', 'Düzeltme'), [
  ['fc.angle_p', L('Strength', 'Güç'), L('How firmly it returns to the angle you ask for. Low floats back, high snaps.', 'İstediğin açıya ne kadar sıkı döndüğü. Azı süzülerek, çoğu şak diye döner.')],
  ['fc.angle_limit', L('Max angle', 'En büyük açı'), L('Tilt at full stick in Angle.', 'Angle modunda tam stikteki eğim.')],
  ['fc.angle_ff', L('Feedforward', 'Feedforward'), L('Makes the angle follow a moving stick without lag.', 'Açının hareket eden stiki gecikmeden izlemesini sağlar.')],
  ['fc.angle_ff_smoothing', L('Feedforward smoothing', 'Feedforward yumuşatma'), L('Longer is smoother and later.', 'Uzunu daha yumuşak ve daha geç.')],
  ['fc.angle_earth_ref', L('Earth reference', 'Yer referansı'), L('Coordinates yaw with bank, so a turn in Angle keeps its horizon.', 'Yaw\'ı yatışla eşgüdümler, Angle modunda dönüş ufku korur.')],
]);
add('angle', L('Horizon', 'Horizon'), [
  ['fc.horizon_strength', L('Strength', 'Güç'), L('How firmly Horizon levels near centre stick.', 'Horizon\'un stik ortasında ne kadar sıkı düzelttiği.')],
  ['fc.horizon_limit_sticks', L('Stick range', 'Stik aralığı'), L('Levelling is gone beyond this stick deflection.', 'Stik bu açıklığı geçince düzeltme biter.')],
  ['fc.horizon_limit_degrees', L('Angle range', 'Açı aralığı'), L('Levelling is gone beyond this tilt.', 'Eğim bu açıyı geçince düzeltme biter.')],
  ['fc.horizon_delay_ms', L('Return delay', 'Dönüş gecikmesi'), L('Time until levelling comes back after a flip.', 'Flip sonrası düzeltmenin geri gelme süresi.')],
]);
add('angle', L('Acro trainer', 'Acro eğitmeni'), [
  ['fc.acro_trainer_limit', L('Max angle', 'En büyük açı'), L('The trainer is acro that stops at this tilt.', 'Eğitmen, bu eğimde duran bir acro modudur.')],
  ['fc.acro_trainer_gain', L('Strength', 'Güç'), L('How hard the edge feels.', 'Sınırın ne kadar sert hissedildiği.')],
  ['fc.acro_trainer_lookahead', L('Lookahead', 'İleri bakış'), L('Brakes this long before the limit.', 'Sınırdan bu kadar önce frenler.')],
]);
add('launch', L('Launch control', 'Start kontrolü'), [
  ['fc.launch_throttle', L('Trigger throttle', 'Tetik gazı'), L('The drone jumps when the throttle passes this point. Rest just below it.', 'Gaz bu noktayı geçince drone fırlar. Hemen altında bekle.')],
  ['fc.launch_gain', L('Strength', 'Güç'), L('How firmly the angle is held on the block.', 'Açının blokta ne kadar sıkı tutulduğu.')],
  ['fc.launch_angle_limit', L('Angle limit', 'Açı sınırı'), L('Highest tilt while waiting. 0 leaves it to you.', 'Beklerken en yüksek eğim. 0 kararı sana bırakır.'), { off: L('free', 'serbest') }],
]);
add('radio', L('Link', 'Bağlantı'), [
  ['rx.rate_hz', L('Packet rate', 'Paket hızı'), L('Stick updates per second. 250 feels direct, 500 and more saves the last milliseconds.', 'Saniyedeki stik güncellemesi. 250 doğrudan hissettirir, 500 ve üstü son milisaniyeleri kazandırır.')],
  ['rx.latency_ms', L('Latency', 'Gecikme'), L('Age of the stick position when it reaches the flight controller. Add your own radio here to feel the difference.', 'Stik konumunun uçuş kontrolcüsüne ulaştığındaki yaşı. Farkı hissetmek için kendi kumandanı buraya ekle.')],
  ['rx.jitter_ms', L('Jitter', 'Zamanlama oynaması'), L('How unevenly the packets arrive.', 'Paketlerin ne kadar düzensiz geldiği.')],
]);
add('radio', L('RC smoothing', 'RC yumuşatma'), [
  ['rx.smoothing', L('Smoothing', 'Yumuşatma'), L('Turns the steps between packets into a smooth line. Off gives rough motors.', 'Paketler arasındaki basamakları düz bir çizgiye çevirir. Kapalıyken motorlar hırlar.'), { toggle: true }],
  ['rx.smoothing_auto', L('Auto factor', 'Otomatik çarpan'), L('Higher is smoother and later. 30 for race and freestyle, 60 and more for filming.', 'Yükseği daha yumuşak ve daha geç. Yarış ve freestyle için 30, çekim için 60 ve üstü.')],
  ['rx.smoothing_cutoff', L('Fixed cutoff', 'Sabit kesim'), L('0 finds the cutoff from the packet rate.', '0 iken kesim, paket hızından hesaplanır.'), { off: L('auto', 'otomatik') }],
]);
add('radio', L('Deadband', 'Ölü bölge'), [
  ['rx.deadband', L('Roll and pitch', 'Roll ve pitch'), L('Ignores this much around centre, for worn gimbals that do not come to rest.', 'Ortada bu kadar hareketi yok sayar, merkeze oturmayan yıpranmış gimbal için.'), { off: OFF }],
  ['rx.yaw_deadband', L('Yaw', 'Yaw'), L('The same for yaw.', 'Aynısı yaw için.'), { off: OFF }],
]);
add('rates', L('System', 'Sistem'), [['rates.type', L('Rate system', 'Rate sistemi'), L('Five ways to describe the same curve. Switching converts your numbers, the feel stays.', 'Aynı eğriyi anlatmanın beş yolu. Geçiş yapınca sayıların dönüştürülür, his aynı kalır.'), { options: [L('Betaflight', 'Betaflight'), L('RaceFlight', 'RaceFlight'), L('KISS', 'KISS'), L('Actual', 'Actual'), L('Quick', 'Quick')] }]]);
add('rates', L('Curve', 'Eğri'), [
  ...three('rates.rc', L('Sensitivity around centre stick.', 'Stik ortasındaki hassasiyet.')), ...three('rates.super', L('Speed at the end of the stick.', 'Stik ucundaki hız.')), ...three('rates.expo', L('Bends the curve: softer centre, steeper end.', 'Eğriyi büker: ortası yumuşar, ucu dikleşir.')),
]);
add('rates', L('Highest rate', 'En yüksek hız'), three('rates.limit', L('Hard limit of the turn speed, whatever the curve says.', 'Eğri ne derse desin dönüş hızının üst sınırı.')));
add('rates', L('Throttle curve', 'Gaz eğrisi'), [
  ['rates.thr_mid', L('Mid point', 'Orta nokta'), L('Stick position around which the curve is flat, usually where you hover.', 'Eğrinin düzleştiği stik konumu, genelde hover ettiğin yer.')],
  ['rates.thr_expo', L('Expo', 'Expo'), L('Flattens the curve around the mid point: finer altitude control.', 'Orta noktanın çevresini düzleştirir: daha hassas irtifa kontrolü.')],
  ['rates.thr_hover', L('Output at mid point', 'Orta noktadaki çıkış'), L('Motor output at the mid point. Set it to your hover throttle and the middle of the stick hovers.', 'Orta noktadaki motor çıkışı. Hover gazına eşitlersen stikin ortası hover olur.')],
  ['rates.thr_limit_type', L('Limit', 'Sınır'), L('Scale keeps the whole stick usable, clip cuts off the top.', 'Scale stikin tamamını kullandırır, clip üstünü keser.'), { options: [OFF, L('Scale', 'Scale'), L('Clip', 'Clip')] }],
  ['rates.thr_limit_pct', L('Highest throttle', 'En yüksek gaz'), L('Used by the limit above.', 'Üstteki sınır bunu kullanır.')],
]);

export const PARAMS: ReadonlyMap<ParamKey, ParamInfo> = out;
export const paramsOf = (tab: TabId): ParamInfo[] => [...out.values()].filter((p) => p.tab === tab);
/** Groups of a tab in display order. */
export function groupsOf(tab: TabId): { title: L10n; items: ParamInfo[] }[] {
  const g = new Map<string, { title: L10n; items: ParamInfo[] }>();
  for (const p of paramsOf(tab)) { const e = g.get(p.group.en) ?? { title: p.group, items: [] }; e.items.push(p); g.set(p.group.en, e); }
  return [...g.values()];
}
/** The parameters a tune may hold: everything the flight controller and the receiver know, nothing physical. */
export const isTuneKey = (k: string): k is ParamKey => PARAMS.has(k as ParamKey);
export const defOf = (k: ParamKey): ParamDef => PARAM_DEFS[P[k]];
