// The five rate systems of Betaflight, the units people know them in, and conversion that keeps the feel.
// Formulas as in fc/rc.c, checked against the simulator in tests/garage.test.ts.
import { L } from '../../../core/i18n';
import type { L10n } from '../../../core/types';

export const RATE_SYSTEMS = ['betaflight', 'raceflight', 'kiss', 'actual', 'quick'] as const;
/** Raw integers as the flight controller stores them. */
export interface RawRate { rc: number; super: number; expo: number }

export interface RateField { label: L10n; hint: L10n; /** Shown value = raw * scale */ scale: number; min: number; max: number; digits: number; unit: string }
export const RATE_FIELDS: readonly Record<keyof RawRate, RateField>[] = [
  {
    rc: { label: L('RC rate', 'RC rate'), hint: L('Scales the whole curve.', 'Eğrinin tamamını ölçekler.'), scale: 0.01, min: 1, max: 255, digits: 2, unit: '' },
    super: { label: L('Super rate', 'Super rate'), hint: L('Adds speed towards the end of the stick.', 'Stickin ucuna doğru hız ekler.'), scale: 0.01, min: 0, max: 100, digits: 2, unit: '' },
    expo: { label: L('Expo', 'Expo'), hint: L('Softens the centre.', 'Ortayı yumuşatır.'), scale: 0.01, min: 0, max: 100, digits: 2, unit: '' },
  },
  {
    rc: { label: L('Rate', 'Rate'), hint: L('Base speed.', 'Temel hız.'), scale: 10, min: 1, max: 200, digits: 0, unit: '°/s' },
    super: { label: L('Acro plus', 'Acro plus'), hint: L('Extra speed at the end of the stick, in percent.', 'Stick ucunda eklenen hız, yüzde.'), scale: 1, min: 0, max: 255, digits: 0, unit: '%' },
    expo: { label: L('Expo', 'Expo'), hint: L('Softens the centre.', 'Ortayı yumuşatır.'), scale: 1, min: 0, max: 100, digits: 0, unit: '%' },
  },
  {
    rc: { label: L('RC rate', 'RC rate'), hint: L('Scales the whole curve.', 'Eğrinin tamamını ölçekler.'), scale: 0.01, min: 1, max: 255, digits: 2, unit: '' },
    super: { label: L('Rate', 'Rate'), hint: L('Adds speed towards the end of the stick.', 'Stickin ucuna doğru hız ekler.'), scale: 0.01, min: 0, max: 99, digits: 2, unit: '' },
    expo: { label: L('RC curve', 'RC curve'), hint: L('Softens the centre.', 'Ortayı yumuşatır.'), scale: 0.01, min: 0, max: 100, digits: 2, unit: '' },
  },
  {
    rc: { label: L('Centre sensitivity', 'Orta hassasiyet'), hint: L('Turn speed per stick right around the centre.', 'Tam ortada stick başına dönüş hızı.'), scale: 10, min: 1, max: 200, digits: 0, unit: '°/s' },
    super: { label: L('Max rate', 'En yüksek hız'), hint: L('Turn speed at full stick.', 'Tam stickte dönüş hızı.'), scale: 10, min: 1, max: 200, digits: 0, unit: '°/s' },
    expo: { label: L('Expo', 'Expo'), hint: L('Keeps the centre soft for longer, then climbs harder.', 'Ortayı daha uzun yumuşak tutar, sonra daha dik çıkar.'), scale: 0.01, min: 0, max: 100, digits: 2, unit: '' },
  },
  {
    rc: { label: L('RC rate', 'RC rate'), hint: L('Turn speed around the centre.', 'Ortadaki dönüş hızı.'), scale: 0.01, min: 1, max: 255, digits: 2, unit: '' },
    super: { label: L('Max rate', 'En yüksek hız'), hint: L('Turn speed at full stick.', 'Tam stickte dönüş hızı.'), scale: 10, min: 1, max: 200, digits: 0, unit: '°/s' },
    expo: { label: L('Expo', 'Expo'), hint: L('Softens the centre.', 'Ortayı yumuşatır.'), scale: 0.01, min: 0, max: 100, digits: 2, unit: '' },
  },
];
export const RATE_NOTE: L10n[] = [
  L('The classic. RC rate, super rate and expo all pull on each other.', 'Klasik olan. RC rate, super rate ve expo birbirini etkiler.'),
  L('Base speed plus percent.', 'Temel hız artı yüzde.'),
  L('Three numbers without units, close to Betaflight rates.', 'Birimsiz üç sayı, Betaflight rate’lerine yakın.'),
  L('Centre and end in real degrees per second. The easiest one to read.', 'Orta ve uç, gerçek derece/saniye olarak. Okuması en kolay olan.'),
  L('Max rate in degrees per second, centre as a factor.', 'En yüksek hız derece/saniye, orta ise çarpan olarak.'),
];

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** Nothing turns faster than this, whatever the numbers say. */
const TOP = 1998;
/** deg/s for a stick position of -1..1. */
export const rateAt = (type: number, r: RawRate, stick: number): number => clamp(curve(type, r, stick), -TOP, TOP);
function curve(type: number, r: RawRate, stick: number): number {
  const c = clamp(stick, -1, 1), a = Math.abs(c), e = r.expo / 100, s = r.super / 100;
  if (type === 0) {
    const x = c * a ** 3 * e + c * (1 - e); let rc = r.rc / 100; if (rc > 2) rc += 14.54 * (rc - 2);
    return 200 * rc * x / clamp(1 - a * s, 0.01, 1);
  }
  if (type === 1) { const x = (1 + 0.01 * r.expo * (c * c - 1)) * c; return 10 * r.rc * x * (1 + a * r.super * 0.01); }
  if (type === 2) return (c ** 3 * e + c * (1 - e)) * (r.rc / 1000) * 2000 / clamp(1 - a * s, 0.01, 1);
  if (type === 3) { const f = a * (c ** 5 * e + c * (1 - e)); return c * r.rc * 10 + Math.max(0, r.super * 10 - r.rc * 10) * f; }
  const base = r.rc * 2, ratio = Math.max(r.super * 10, base) / base, sf = (ratio - 1) / ratio, x = a ** 3 * e + a * (1 - e);
  return c * base / clamp(1 - x * sf, 0.01, 1);
}
/** Slope at the centre: deg/s per full stick. */
export const centreOf = (type: number, r: RawRate): number => rateAt(type, r, 0.0005) * 2000;
export const maxOf = (type: number, r: RawRate): number => rateAt(type, r, 1);

const GRID = Array.from({ length: 40 }, (_, i) => (i + 1) / 40);
function misfit(type: number, r: RawRate, want: number[], top: number): number {
  let e = 0;
  for (let i = 0; i < GRID.length; i++) e += ((rateAt(type, r, GRID[i]) - want[i]) / (top * 0.12 + want[i])) ** 2;
  // The end of the stick is what a pilot notices first in a flip.
  return e / GRID.length + 4 * ((maxOf(type, r) - want[want.length - 1]) / top) ** 2;
}
/** The same curve in another system, as close as whole numbers allow. */
export function convertRate(from: number, r: RawRate, to: number): RawRate {
  if (from === to) return { ...r };
  const want = GRID.map((c) => rateAt(from, r, c)), top = want[want.length - 1], mid = Math.max(1, centreOf(from, r)), f = RATE_FIELDS[to];
  const fit = (k: keyof RawRate, v: number) => clamp(Math.round(Number.isFinite(v) ? v : 0), f[k].min, f[k].max);
  let best: RawRate = { rc: f.rc.min, super: f.super.min, expo: 0 }, err = Infinity;
  const tryIt = (c: RawRate) => { const e = misfit(to, c, want, top); if (e < err) { err = e; best = c; } };
  // Centre and end of the curve give two of the numbers for every expo, then a short walk settles the rounding.
  for (let expo = 0; expo <= 95; expo += 5) {
    const soft = to === 3 ? 1 : 1 - expo / 100;
    for (const m of [mid, mid * 1.15, mid * 0.87]) {
      if (to === 0) { let rc = m / 200 / soft; if (rc > 2) rc = (rc + 29.08) / 15.54; const k = rateAt(0, { rc: rc * 100, super: 0, expo: 0 }, 1); tryIt({ rc: fit('rc', rc * 100), super: fit('super', 100 * (1 - k / top)), expo }); }
      else if (to === 1) { const rc = m / 10 / soft; tryIt({ rc: fit('rc', rc), super: fit('super', (top / (rc * 10) - 1) * 100), expo }); }
      else if (to === 2) { const rc = m / 2 / soft; tryIt({ rc: fit('rc', rc), super: fit('super', 100 * (1 - 2 * rc / top)), expo }); }
      else if (to === 3) tryIt({ rc: fit('rc', m / 10), super: fit('super', top / 10), expo });
      else tryIt({ rc: fit('rc', m / 2), super: fit('super', top / 10), expo });
    }
  }
  for (const step of [8, 4, 2, 1, 1]) for (let again = true; again;) {
    const at = best, before = err;
    for (const k of ['rc', 'super', 'expo'] as const) for (const d of [-step, step]) tryIt({ ...at, [k]: fit(k, at[k] + d) });
    for (const d of [-step, step]) tryIt({ rc: fit('rc', at.rc + d), super: at.super, expo: fit('expo', at.expo + d) });
    again = err < before - 1e-12;
  }
  return best;
}
