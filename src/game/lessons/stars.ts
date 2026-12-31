// Star criteria in words, generated from the numbers so that text and check can never disagree.
import type { L10n } from '../../core/types';
import { decimalComma, L, lang, percentText, X, type Lang } from '../../core/i18n';
import type { Criterion, LessonDef, MetricId } from './types';

/** `k` turns the measured value into the unit. Pilots read their speed in km/h on the OSD, so the lessons say it like that too. */
interface MetricInfo { name: L10n; unit: string; digits: number; k?: number }
export const METRICS: Record<MetricId, MetricInfo> = {
  time: { name: L('Time', 'Süre'), unit: ' s', digits: 0 },
  resets: { name: L('Restarts', 'Yeniden başlama'), unit: '', digits: 0 },
  assist: { name: L('Assist', 'Yardım'), unit: '', digits: 0 },
  smooth: { name: L('Stick smoothness', 'Stick yumuşaklığı'), unit: '', digits: 0 },
  alt_error: { name: L('Average height error', 'Ortalama irtifa hatası'), unit: ' m', digits: 2 },
  box_error: { name: L('Average distance from the centre', 'Merkeze ortalama uzaklık'), unit: ' m', digits: 2 },
  slip: { name: L('Average skid', 'Ortalama kayma'), unit: '°', digits: 0 },
  centring: { name: L('Gate centring', 'Kapının ortasından geçme'), unit: '%', digits: 0 },
  touch: { name: L('Touchdown speed', 'İniş hızı'), unit: ' m/s', digits: 1 },
  pad: { name: L('Distance from the pad centre', 'İniş pedinin ortasına uzaklık'), unit: ' m', digits: 2 },
  drop: { name: L('Height lost', 'Kaybedilen irtifa'), unit: ' m', digits: 1 },
  over_rotation: { name: L('Rotation error', 'Dönüş hatası'), unit: '°', digits: 0 },
  min_speed: { name: L('Lowest speed', 'En düşük hız'), unit: ' km/h', digits: 0, k: 3.6 },
  avg_speed: { name: L('Average speed', 'Ortalama hız'), unit: ' km/h', digits: 0, k: 3.6 },
  path_error: { name: L('Average distance from the line', 'Çizgiye ortalama uzaklık'), unit: ' m', digits: 2 },
  spread: { name: L('Difference between laps', 'Turlar arası fark'), unit: '%', digits: 1 },
  propwash: { name: L('Prop wash', 'Propwash'), unit: '%', digits: 0 },
  frame_error: { name: L('Average aim error', 'Ortalama nişan hatası'), unit: '°', digits: 0 },
  yaw_jerk: { name: L('Yaw jerkiness', 'Yaw sarsıntısı'), unit: '', digits: 0 },
  recovery: { name: L('Recovery time', 'Toparlanma süresi'), unit: ' s', digits: 1 },
  accuracy: { name: L('Time inside the limits', 'Sınırlar içinde geçen süre'), unit: '%', digits: 0 },
  best_split: { name: L('Best lap', 'En iyi tur'), unit: ' s', digits: 1 },
};
export function formatMetric(m: MetricId, v: number, l: Lang = lang.peek()): string {
  const s = (v * (METRICS[m].k ?? 1)).toFixed(METRICS[m].digits), u = METRICS[m].unit;
  if (l === 'en') return s + u;
  const d = decimalComma(l) ? s.replace('.', ',') : s;
  return u === '%' ? percentText(d, l) : d + (u === ' s' && l === 'tr' ? ' sn' : u);
}

export function criterionText(c: Criterion): L10n {
  const i = METRICS[c.m];
  if (c.m === 'resets') return (c.max ?? 0) === 0 ? L('First try, no restarts', 'İlk denemede, yeniden başlamadan') : (c.max === 1 ? L('At most 1 restart', 'En fazla 1 yeniden başlama') : X('At most {n} restarts', { n: c.max ?? 0 }, `At most ${c.max} restarts`, `En fazla ${c.max} yeniden başlama`));
  if (c.m === 'assist') return L('Without wider limits', 'Sınırlar genişletilmeden');
  const x = c.max ?? c.min ?? 0, v = formatMetric(c.m, x, 'en'), w = formatMetric(c.m, x, 'tr');
  return c.max !== undefined ? L(`${i.name.en} ${v} or less`, `${i.name.tr} en fazla ${w}`) : L(`${i.name.en} ${v} or more`, `${i.name.tr} en az ${w}`);
}
export const starTexts = (d: Pick<LessonDef, 'two' | 'three'>): [L10n[], L10n[], L10n[]] => [[L('Finish all steps', 'Bütün adımları tamamla')], d.two.map(criterionText), d.three.map(criterionText)];
