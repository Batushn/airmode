// Turns a report into tuning steps a pilot can understand and apply. Every step names what was measured and what to change.
import { PARAM_DEFS, type ParamKey } from '../../sim/gen';
import type { DroneConfig, L10n, TuneParams } from '../types';
import { AXES, type Axis } from './log';
import type { Report } from './report';

export interface Change { key: ParamKey; from: number; to: number }
export type AdviceLevel = 'good' | 'info' | 'warn' | 'bad';
export interface Advice { id: string; level: AdviceLevel; axis?: Axis; title: L10n; text: L10n; changes: Change[] }

const DEF = new Map(PARAM_DEFS.map((d) => [d.key as ParamKey, d]));
const NAME: Record<(typeof AXES)[number], { en: string; tr: string; tr_at: string }> = {
  roll: { en: 'roll', tr: 'Roll', tr_at: "roll’da" }, pitch: { en: 'pitch', tr: 'Pitch', tr_at: "pitch’te" }, yaw: { en: 'yaw', tr: 'Yaw', tr_at: "yaw’da" },
};
const cap = (s: string): string => s[0].toUpperCase() + s.slice(1);
const num = (v: number, digits = 0): string => v.toFixed(digits);
/** The same with the Turkish decimal comma. */
const sayi = (v: number, digits = 0): string => num(v, digits).replace('.', ',');

/** Value of a parameter with the tune of a drone, falling back to the defaults. */
export const tuneReader = (d: Pick<DroneConfig, 'tune' | 'overrides'> | null, base?: (k: ParamKey) => number) => (k: ParamKey): number =>
  d?.tune[k] ?? d?.overrides?.[k] ?? base?.(k) ?? DEF.get(k)?.def ?? 0;

/** deg/s with resting stick from which more I is worth it */
const DRIFT = 5;

export function advise(r: Report, value: (k: ParamKey) => number): Advice[] {
  const out: Advice[] = [];
  const scaled = (key: ParamKey, factor: number): Change | null => {
    const d = DEF.get(key);
    const from = value(key);
    if (!d || from <= 0) return null;
    let to = Math.round((from * factor) / d.step) * d.step;
    // Small gains need at least one step to change at all.
    if (to === from) to += factor > 1 ? d.step : -d.step;
    to = Math.max(d.min, Math.min(d.max, Math.round(to * 1000) / 1000));
    return to === from ? null : { key, from, to };
  };
  const set = (key: ParamKey, to: number): Change | null => (value(key) === to ? null : { key, from: value(key), to });
  const list = (...c: (Change | null)[]): Change[] => c.filter((x): x is Change => x !== null);
  const add = (a: Advice): void => { out.push(a); };

  const lag = r.motors?.lagMs ?? 25;
  const slow = Math.max(24, 8 + lag);
  let washCured = false;

  for (const a of [0, 1, 2] as const) {
    const x = r.axes[a];
    const axis = AXES[a];
    const n = NAME[axis];
    const s = x.step?.flick;
    const P: ParamKey = `fc.p_${axis}`;
    const I: ParamKey = `fc.i_${axis}`;
    const D: ParamKey = `fc.d_${axis}`;
    const DMAX: ParamKey = `fc.d_max_${axis}`;
    const F: ParamKey = `fc.f_${axis}`;
    const noisy = x.dNoise > 2.5;
    const sure = s && x.step!.confidence > 0.6 && x.step!.segments >= 4;
    // The P term cannot answer before the motors have changed speed. A quad that is quicker than that is pushed by feedforward.
    const pushed = sure && s.latencyMs < 0.4 * lag && value(F) > 40;
    // Without a brake the quad bounces whatever feedforward does, so this comes before every other reading of an overshoot.
    const pNow = value(P), dNow = value(D), brake = Math.max(dNow, 0.8 * value(DMAX));
    const loose = sure && a < 2 && s.overshoot > 12 && pNow > 0 && brake < 0.45 * pNow;
    if (loose) {
      const os = Math.round(s.overshoot);
      // A P that no frame size needs comes down as well, otherwise D would have to follow it into the noise.
      const p = pNow > 80 ? Math.round(pNow * 0.7) : pNow, d = Math.round(p * 0.7), most = value(DMAX);
      washCured = true;
      add({
        id: `loose-${axis}`, level: 'bad', axis: a,
        title: { en: `${cap(n.en)} D is far too low for this P`, tr: `${n.tr} D bu P için çok düşük` },
        text: {
          en: `P ${num(pNow)} pulls hard and D ${num(dNow)} hardly brakes, so the quad swings ${os}% past the target and back. On most quads D sits at about two thirds of P.`,
          tr: `P ${num(pNow)} sert çekiyor, D ${num(dNow)} neredeyse hiç frenlemiyor: drone hedefi %${os} aşıp geri sallanıyor. Çoğu drone’da D, P’nin yaklaşık üçte ikisidir.`,
        },
        changes: list(set(P, p), set(D, d), most > 0 ? set(DMAX, Math.max(most, Math.round(d * 1.25))) : null),
      });
    } else if (pushed && s.overshoot > 14) {
      const os = Math.round(s.overshoot);
      const pct = os < 25 ? 15 : os < 40 ? 20 : 30;
      add({
        id: `ahead-${axis}`, level: os < 25 ? 'info' : os < 40 ? 'warn' : 'bad', axis: a,
        title: { en: `${cap(n.en)} feedforward down ${pct}%`, tr: `${n.tr} feedforward %${pct} aşağı` },
        text: {
          en: `After a quick stick move the quad shoots ${os}% past the target, and it answers within ${Math.max(0, Math.round(s.latencyMs))} ms. That is quicker than P and D can be, so the extra push comes from feedforward. Racers may like it, for smooth lines it is too much.`,
          tr: `Hızlı bir stick hareketinden sonra drone hedefi %${os} aşıyor ve ${Math.max(0, Math.round(s.latencyMs))} ms içinde cevap veriyor. P ve D bu kadar hızlı olamaz, fazla itiş feedforward’dan geliyor. Yarışta işe yarayabilir, akıcı çizgiler için fazla.`,
        },
        changes: list(scaled(F, 1 - pct / 100)),
      });
    } else if (sure && !pushed && s.overshoot > 12 && s.peakMs < 130) {
      const os = Math.round(s.overshoot);
      const pct = os < 20 ? 10 : os < 28 ? 15 : 20;
      if (a < 2 && !noisy && value(D) > 0) {
        washCured = true;
        add({
          id: `overshoot-${axis}`, level: os > 25 ? 'bad' : 'warn', axis: a,
          title: { en: `${cap(n.en)} D up ${pct}%`, tr: `${n.tr} D %${pct} yukarı` },
          text: {
            en: `Overshoot of ${os}% on ${n.en}: after a flick the quad goes past the target and swings back. More D brakes it. Check motor temperature after the next pack.`,
            tr: `${cap(n.tr_at)} %${os} aşım var: sert bir stick hareketinden sonra drone hedefi geçip geri sallanıyor. Daha fazla D onu frenler. Bir sonraki bataryadan sonra motor sıcaklığına bak.`,
          },
          changes: list(scaled(D, 1 + pct / 100), scaled(DMAX, 1 + pct / 100)),
        });
      } else {
        add({
          id: `overshoot-${axis}`, level: os > 25 ? 'bad' : 'warn', axis: a,
          title: { en: `${cap(n.en)} P down ${pct}%`, tr: `${n.tr} P %${pct} aşağı` },
          text: a < 2
            ? { en: `Overshoot of ${os}% on ${n.en}, and the D term is already noisy (${num(x.dNoise, 1)}% of motor output). Less P is the safer way to calm it.`, tr: `${cap(n.tr_at)} %${os} aşım var ve D terimi zaten gürültülü (motor çıkışının %${sayi(x.dNoise, 1)} kadarı). Sakinleştirmenin güvenli yolu daha az P.` }
            : { en: `Overshoot of ${os}% on yaw. Yaw has no D to brake it, so lower P until the bounce at the end of a spin is gone.`, tr: `Yaw’da %${os} aşım var. Yaw’da frenleyecek D yok, dönüş sonundaki sekme bitene kadar P’yi düşür.` },
          changes: list(scaled(P, 1 - pct / 100)),
        });
      }
    } else if (sure && s.overshoot > 12 && s.peakMs >= 130) {
      add({
        id: `slow-overshoot-${axis}`, level: 'warn', axis: a,
        title: { en: `${cap(n.en)} I down 15%`, tr: `${n.tr} I %15 aşağı` },
        text: {
          en: `The overshoot on ${n.en} (${Math.round(s.overshoot)}%) comes late, ${Math.round(s.peakMs)} ms after the stick. That is stored I term, not missing D.`,
          tr: `${cap(n.tr_at)} aşım (%${Math.round(s.overshoot)}) geç geliyor, stickten ${Math.round(s.peakMs)} ms sonra. Bu eksik D değil, birikmiş I terimi.`,
        },
        changes: list(scaled(I, 0.85)),
      });
    } else if (sure && s.overshoot < 6 && s.latencyMs > slow) {
      const ms = Math.round(s.latencyMs);
      const weakF = value(F) < 80;
      add({
        id: `sluggish-${axis}`, level: 'warn', axis: a,
        title: weakF || a === 2 ? { en: `${cap(n.en)} feedforward up 15%`, tr: `${n.tr} feedforward %15 yukarı` } : { en: `${cap(n.en)} P and D up 10%`, tr: `${n.tr} P ve D %10 yukarı` },
        text: {
          en: `${cap(n.en)} answers ${ms} ms after the stick without any overshoot. There is room for a sharper tune.`,
          tr: `${n.tr} stickten ${ms} ms sonra cevap veriyor ve hiç aşım yok. Daha keskin bir ayara yer var.`,
        },
        changes: weakF || a === 2 ? list(scaled(F, 1.15)) : list(scaled(P, 1.1), scaled(D, 1.1), scaled(DMAX, 1.1)),
      });
    }
    if ((sure && s.steady < 0.93) || x.drift > DRIFT) {
      add({
        id: `weak-i-${axis}`, level: 'warn', axis: a,
        title: { en: `${cap(n.en)} I up 15%`, tr: `${n.tr} I %15 yukarı` },
        text: x.drift > DRIFT
          ? { en: `${cap(n.en)} drifts by ${num(x.drift, 0)} deg/s while the stick rests. More I holds the attitude in wind and in fast forward flight.`, tr: `Stick ortadayken ${n.tr_at} saniyede ${num(x.drift, 0)} derece kayma var. Daha fazla I, rüzgârda ve hızlı uçuşta açıyı tutar.` }
          : { en: `${cap(n.en)} settles at ${Math.round(s!.steady * 100)}% of what you ask for. More I closes the gap.`, tr: `${n.tr} istediğin değerin %${Math.round(s!.steady * 100)} kadarında kalıyor. Aradaki farkı I kapatır.` },
        changes: list(scaled(I, 1.15)),
      });
    }
  }

  // Gains no frame size needs keep the motors busy with themselves: more D or less feedforward would only follow them.
  const pMax = Math.max(value('fc.p_roll'), value('fc.p_pitch')), stiff = !!r.motors && r.motors.high > 0.05 && pMax > 80 && !out.some((x) => /^(loose|overshoot)-/.test(x.id));
  if (stiff) {
    const share = Math.round(r.motors!.high * 100);
    washCured = true;
    add({
      id: 'stiff', level: r.motors!.high > 0.15 ? 'bad' : 'warn',
      title: { en: 'P and D down 25%', tr: 'P ve D %25 aşağı' },
      text: { en: `Motors sit at 100% for ${share}% of the time, and P ${num(pMax)} is why: every small error asks for full power. Most quads fly best with P between 40 and 70.`, tr: `Motorlar sürenin %${share} kadarında tam gazda, sebebi P ${num(pMax)}: her küçük hata tam güç istiyor. Çoğu drone 40 ile 70 arası P ile en iyi uçar.` },
      changes: list(...(['roll', 'pitch'] as const).filter((x) => value(`fc.p_${x}`) > 80).flatMap((x) => [scaled(`fc.p_${x}`, 0.75), scaled(`fc.d_${x}`, 0.75), scaled(`fc.d_max_${x}`, 0.75)])),
    });
  }

  // Shaking and motors at their limit are symptoms of a loop that swings by itself. With the cause on the list they would only blame the pilot.
  const swings = out.some((x) => x.id.startsWith('loose-'));
  if (r.propwash !== null && r.propwash < 45 && !(swings && value('fc.dyn_idle_min_rpm') > 0)) {
    const rms = num(Math.hypot(r.axes[0].propwash.rms, r.axes[1].propwash.rms) / Math.SQRT2, 0);
    const quiet = Math.max(r.axes[0].dNoise, r.axes[1].dNoise) < 2;
    const idleOff = value('fc.dyn_idle_min_rpm') === 0;
    // The slowest speed a prop still answers quickly from scales with its size.
    const idle = Math.max(15, Math.min(150, Math.round(3.8 / Math.max(0.02, value('prop.diameter')) / 5) * 5));
    const changes = [
      ...(idleOff ? list(set('fc.dyn_idle_min_rpm', idle)) : []),
      ...(quiet && !washCured ? list(scaled('fc.d_roll', 1.1), scaled('fc.d_max_roll', 1.1), scaled('fc.d_pitch', 1.1), scaled('fc.d_max_pitch', 1.1)) : []),
    ];
    const what = [idleOff ? ['switch dynamic idle on', 'dinamik rölantiyi aç'] : null, quiet && !washCured ? ['D up 10%', 'D %10 yukarı'] : null].filter((v): v is string[] => v !== null);
    add({
      id: 'propwash', level: r.propwash < 25 ? 'bad' : 'warn',
      title: what.length ? { en: `Propwash: ${what.map((w) => w[0]).join(', ')}`, tr: `Propwash: ${what.map((w) => w[1]).join(', ')}` } : { en: 'Propwash shakes the quad', tr: 'Propwash drone’u sallıyor' },
      text: {
        en: `After a throttle chop the quad shakes with ${rms} deg/s between 10 and 80 Hz (score ${r.propwash} of 100). ${idleOff ? 'Dynamic idle keeps the props fast enough to react.' : 'Fly out of your own wash: chop less, or turn while you descend.'}`,
        tr: `Gazı kestikten sonra drone 10 ile 80 Hz arasında ${rms} derece/sn ile sallanıyor (puan ${r.propwash}/100). ${idleOff ? 'Dinamik rölanti pervaneleri tepki verecek kadar hızlı döndürür.' : 'Kendi türbülansından çık: gazı daha yumuşak kes ya da alçalırken dön.'}`,
      },
      changes,
    });
  }

  const dn = Math.max(r.axes[0].dNoise, r.axes[1].dNoise);
  if (dn > 3) {
    add({
      id: 'd-noise', level: dn > 5 ? 'bad' : 'warn',
      title: { en: 'D term filters down 15%', tr: 'D terimi filtreleri %15 aşağı' },
      text: {
        en: `Noise in the D term moves the motors by ${num(dn, 1)}% of their range. That turns into heat. Filter a little more before you raise D again.`,
        tr: `D terimindeki gürültü motorları aralıklarının %${sayi(dn, 1)} kadarı oynatıyor. Bu ısıya dönüşür. D’yi tekrar yükseltmeden önce biraz daha filtrele.`,
      },
      changes: list(scaled('fc.dterm_lpf1_dyn_min', 0.85), scaled('fc.dterm_lpf1_dyn_max', 0.85), scaled('fc.dterm_lpf2_hz', 0.85)),
    });
  }
  const main = [r.axes[0], r.axes[1]];
  const share = Math.max(...main.map((x) => x.orders?.motorShare ?? 0));
  const left = Math.max(...main.map((x) => x.noiseFiltered));
  if (share > 0.4 && value('fc.rpm_harmonics') === 0 && Math.max(...main.map((x) => x.noiseRaw)) > 2) {
    add({
      id: 'rpm-filter', level: 'warn',
      title: { en: 'Turn the RPM filter on', tr: 'RPM filtresini aç' },
      text: { en: `${Math.round(share * 100)}% of the gyro noise sits on the speed of the motors and its multiples. The RPM filter removes exactly that and costs almost no delay.`, tr: `Gyro gürültüsünün %${Math.round(share * 100)} kadarı motor devrinde ve katlarında. RPM filtresi tam olarak bunu alır ve neredeyse hiç gecikme getirmez.` },
      changes: list(set('fc.rpm_harmonics', 3)),
    });
  }
  const res = main.flatMap((x) => x.resonances).sort((a, b) => b.rms - a.rms)[0];
  if (res && res.rms > 1 && left > 1.5) {
    const lo = value('fc.dyn_notch_min');
    const hi = value('fc.dyn_notch_max');
    const off = value('fc.dyn_notch_count') === 0;
    const outside = res.hz < lo || res.hz > hi;
    if (off || outside) {
      add({
        id: 'resonance', level: 'warn',
        title: off ? { en: 'Turn the dynamic notches on', tr: 'Dinamik notch filtrelerini aç' } : { en: 'Widen the dynamic notch range', tr: 'Dinamik notch aralığını genişlet' },
        text: { en: `A fixed peak at ${Math.round(res.hz)} Hz is the frame ringing. ${off ? 'Nothing filters it right now.' : `The notches only look between ${lo} and ${hi} Hz.`} Loose screws and a cracked arm make the same peak.`, tr: `${Math.round(res.hz)} Hz’deki sabit tepe gövdenin çınlaması. ${off ? 'Şu an onu filtreleyen bir şey yok.' : `Notch filtreleri yalnızca ${lo} ile ${hi} Hz arasına bakıyor.`} Gevşek vida ve çatlak kol da aynı tepeyi yapar.` },
        changes: list(off ? set('fc.dyn_notch_count', 3) : null, res.hz < lo ? set('fc.dyn_notch_min', Math.max(20, Math.round(res.hz * 0.8))) : null, res.hz > hi ? set('fc.dyn_notch_max', Math.min(1000, Math.round(res.hz * 1.2))) : null),
      });
    }
  }
  const delay = Math.max(...main.map((x) => x.filterDelayMs ?? 0));
  // Only where the quad would gain something from it: a clean gyro alone is no reason to touch a good tune.
  if (dn > 0 && dn < 0.8 && left < 1.2 && delay > 1.6 && (r.propwash ?? 100) < 60) {
    add({
      id: 'open-filters', level: 'info',
      title: { en: 'Filters up 20%', tr: 'Filtreler %20 yukarı' },
      text: { en: `The gyro is very clean (${num(left, 1)} deg/s of noise after the filters) while they delay it by ${num(delay, 1)} ms. Higher cutoffs give less delay and less propwash.`, tr: `Gyro çok temiz (filtrelerden sonra ${sayi(left, 1)} derece/sn gürültü), ama filtreler ${sayi(delay, 1)} ms gecikme ekliyor. Daha yüksek kesim frekansı daha az gecikme ve daha az propwash demek.` },
      changes: list(scaled('fc.gyro_lpf2_hz', 1.2), scaled('fc.dterm_lpf1_dyn_min', 1.2), scaled('fc.dterm_lpf1_dyn_max', 1.2), scaled('fc.dterm_lpf2_hz', 1.2)),
    });
  }

  const m = r.motors;
  if (m && m.high > 0.05 && !stiff && !swings) {
    add({
      id: 'saturation', level: m.high > 0.15 ? 'bad' : 'warn',
      title: { en: `Motors at their limit ${Math.round(m.high * 100)}% of the time`, tr: `Motorlar sürenin %${Math.round(m.high * 100)} kadarında sınırda` },
      text: { en: 'A motor at 100% cannot correct any more, so the quad drifts off line in fast corners. Lower feedforward a little, leave some throttle in hand, or build lighter.', tr: 'Sonuna dayanan motor artık düzeltme yapamaz, bu yüzden drone hızlı virajlarda çizgiden çıkar. Feedforward’ı biraz düşür, gazda pay bırak ya da daha hafif kur.' },
      changes: list(scaled('fc.f_roll', 0.9), scaled('fc.f_pitch', 0.9)),
    });
  }
  if (m) {
    const avg = (m.mean[0] + m.mean[1] + m.mean[2] + m.mean[3]) / 4;
    const rear = (m.mean[0] + m.mean[2]) / 2 / avg - 1;
    const right = (m.mean[0] + m.mean[1]) / 2 / avg - 1;
    if (avg > 0.05 && Math.abs(rear) > 0.09) {
      add({
        id: 'balance', level: 'info',
        title: rear > 0 ? { en: 'Move the battery forward', tr: 'Bataryayı öne kaydır' } : { en: 'Move the battery back', tr: 'Bataryayı arkaya kaydır' },
        text: { en: `The ${rear > 0 ? 'rear' : 'front'} motors work ${Math.round(Math.abs(rear) * 200)}% harder than the ${rear > 0 ? 'front' : 'rear'} ones. The centre of gravity is not between the props.`, tr: `${rear > 0 ? 'Arka' : 'Ön'} motorlar ${rear > 0 ? 'öndekilerden' : 'arkadakilerden'} %${Math.round(Math.abs(rear) * 200)} fazla çalışıyor. Ağırlık merkezi pervanelerin ortasında değil.` },
        changes: [],
      });
    } else if (avg > 0.05 && Math.abs(right) > 0.09) {
      add({
        id: 'balance', level: 'info',
        title: right > 0 ? { en: 'The right motors work harder', tr: 'Sağ motorlar daha çok çalışıyor' } : { en: 'The left motors work harder', tr: 'Sol motorlar daha çok çalışıyor' },
        text: { en: `${Math.round(Math.abs(right) * 200)}% more output on one side. Look for a bent prop, a worn motor or weight off centre.`, tr: `Bir tarafta %${Math.round(Math.abs(right) * 200)} fazla çıkış var. Eğri pervane, yorgun motor ya da ortada olmayan ağırlık ara.` },
        changes: [],
      });
    }
  }

  if (!out.some((x) => x.level === 'warn' || x.level === 'bad')) {
    const known = r.axes[0].step ?? r.axes[1].step;
    out.unshift(known && known.confidence > 0.6
      ? { id: 'good', level: 'good', title: { en: 'This tune is good', tr: 'Bu ayar iyi' }, text: { en: 'Quick answer, little overshoot, quiet motors. Leave it and fly.', tr: 'Hızlı cevap, az aşım, sessiz motorlar. Dokunma, uç.' }, changes: [] }
      : { id: 'too-little', level: 'info', title: { en: 'Fly with more stick movement', tr: 'Stickleri daha çok kullanarak uç' }, text: { en: 'There is too little stick movement in this part of the log to judge the tune. Do a few sharp rolls, flips and throttle punches, then look again.', tr: 'Logun bu bölümünde ayarı değerlendirecek kadar stick hareketi yok. Birkaç sert roll, flip ve gaz patlaması yap, sonra tekrar bak.' }, changes: [] });
  }
  const rank: Record<AdviceLevel, number> = { bad: 0, warn: 1, good: 2, info: 3 };
  return out.sort((x, y) => rank[x.level] - rank[y.level]);
}

/** Changes of several steps in one: a parameter that is named twice takes the first, more important, proposal. */
export function mergeChanges(list: Advice[]): Change[] {
  const seen = new Map<ParamKey, Change>();
  for (const a of list) for (const c of a.changes) if (!seen.has(c.key)) seen.set(c.key, c);
  return [...seen.values()];
}

const isTune = (k: ParamKey): boolean => /^(fc|rates|rx)\./.test(k);

/** The drone with the changes applied. Presets are read only, so they come back as a new drone. */
export function applyChanges(d: DroneConfig, changes: Change[], newId: () => string, suffix = 'tuned'): DroneConfig {
  const tune: TuneParams = { ...d.tune };
  const overrides: TuneParams = { ...d.overrides };
  for (const c of changes) (isTune(c.key) ? tune : overrides)[c.key] = c.to;
  const next: DroneConfig = { ...d, tune, overrides: Object.keys(overrides).length ? overrides : d.overrides };
  if (d.preset) { next.id = newId(); next.name = `${d.name} ${suffix}`; delete next.preset; }
  return next;
}

const CLI: Partial<Record<ParamKey, string>> = {
  'fc.gyro_lpf2_hz': 'gyro_lpf2_static_hz', 'fc.dterm_lpf1_dyn_min': 'dterm_lpf1_dyn_min_hz', 'fc.dterm_lpf1_dyn_max': 'dterm_lpf1_dyn_max_hz', 'fc.dterm_lpf2_hz': 'dterm_lpf2_static_hz',
  'fc.dyn_notch_min': 'dyn_notch_min_hz', 'fc.dyn_notch_max': 'dyn_notch_max_hz', 'fc.rpm_harmonics': 'rpm_filter_harmonics',
};
/** The changes as Betaflight CLI lines for a real quad. `oldD`: firmware up to 4.5, where d_roll is the high value and d_min_roll the base. */
export function cliLines(changes: Change[], oldD = false): string {
  const lines = changes.filter((c) => c.key.startsWith('fc.')).map((c) => {
    let name = CLI[c.key] ?? c.key.slice(3);
    if (oldD) name = name.startsWith('d_max_') ? name.replace('d_max_', 'd_') : /^d_(roll|pitch|yaw)$/.test(name) ? name.replace('d_', 'd_min_') : name;
    return `set ${name} = ${c.to}`;
  });
  return lines.length ? [...lines, 'save'].join('\n') : '';
}
