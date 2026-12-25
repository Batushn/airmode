// Training beside the lessons: what to fly today, and an exercise for the thumbs that needs no drone.
import { signal } from '@preact/signals';
import { db } from '../core/db';
import { L } from '../core/i18n';
import type { L10n, Sticks } from '../core/types';
import { hash } from './daily';
import { nextOf } from './lessons/order';
import type { LessonMeta } from './lessons/types';

// ───────── the plan for today

export type PlanKind = 'warm' | 'new' | 'weak';
export interface PlanItem { kind: PlanKind; lesson: string }
export interface Plan { day: string; items: PlanItem[] }
type Flown = Record<string, { stars: number; date: string } | undefined>;
type Entry = Pick<LessonMeta, 'id' | 'after' | 'category' | 'minutes'>;
/** Day of the pilot, not of the calendar in Greenwich. */
export const today = (d = new Date()): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const WARM = ['basics', 'orientation', 'forward', 'acro'];

/** Something easy, something new, something weak. `weakest` is the lesson for the lowest mark of the coach. */
export function makePlan(list: readonly Entry[], flown: Flown, weakest: string | undefined, day: string): Plan {
  const items: PlanItem[] = [], add = (kind: PlanKind, id: string | undefined): void => { if (id && !items.some((x) => x.lesson === id)) items.push({ kind, lesson: id }); };
  const done = list.filter((l) => (flown[l.id]?.stars ?? 0) > 0), warm = done.filter((l) => WARM.includes(l.category) && l.minutes <= 5).slice(-8);
  const next = nextOf(list, flown)?.id, isNew = !!next && !flown[next]?.stars;
  if (warm.length > 1) add('warm', warm[hash(day) % warm.length].id);
  if (isNew) add('new', next);
  // Beginners have nothing weak yet, they get the lesson after the next one
  if (done.length < 3) { if (next) { const then: Flown = { ...flown, [next]: { stars: 1, date: '' } }; add('new', nextOf(list, then, next)?.id); } }
  else add('weak', weakest && !items.some((x) => x.lesson === weakest) ? weakest : done.filter((l) => flown[l.id]!.stars < 3 && !items.some((x) => x.lesson === l.id)).sort((a, b) => flown[a.id]!.stars - flown[b.id]!.stars || (flown[a.id]!.date < flown[b.id]!.date ? -1 : 1))[0]?.id);
  return { day, items };
}
export const plan = signal<Plan | null>(null);
/** The plan stays the same all day, also when its lessons have been flown. */
export async function loadPlan(list: readonly Entry[], flown: Flown, weakest?: string): Promise<void> {
  const day = today();
  if (plan.value?.day === day && plan.value.items.length) return;
  const old = await db.get<Plan>('progress', 'plan').catch(() => undefined);
  plan.value = old?.day === day && old.items.every((x) => list.some((l) => l.id === x.lesson)) && old.items.length ? old : makePlan(list, flown, weakest, day);
  if (plan.value !== old) await db.set('progress', 'plan', plan.value);
}
export const flownToday = (iso: string | undefined, day = today()): boolean => !!iso && today(new Date(iso)) === day;

// ───────── stick exercise

export type DrillId = 'throttle' | 'circle' | 'turn' | 'punch';
export interface Drill { id: DrillId; name: L10n; hint: L10n; axes: (keyof Sticks)[]; at(t: number, out: Sticks): void }
export const DRILL_SECONDS = 30, DRILL_LEAD = 2.5;
const smooth = (x: number): number => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
/** Holds every value and moves to the next one in `ramp` seconds. */
const steps = (v: readonly number[], each: number, ramp: number, t: number): number => { const i = Math.floor(t / each), n = v.length, a = v[(i + n - 1) % n], b = v[i % n]; return i <= 0 ? v[0] : a + (b - a) * smooth((t - i * each) / ramp); };
/** Points of a move, linear in between. */
const keys = (k: readonly (readonly [number, number])[], t: number): number => { let i = 0; while (i + 1 < k.length && k[i + 1][0] <= t) i++; const a = k[i], b = k[Math.min(k.length - 1, i + 1)]; return b[0] > a[0] ? a[1] + ((b[1] - a[1]) * Math.max(0, t - a[0])) / (b[0] - a[0]) : a[1]; };
const FLIP = 4;

export const DRILLS: Drill[] = [
  {
    id: 'throttle', name: L('Throttle steps', 'Gaz basamakları'), axes: ['throttle'],
    hint: L('Go to the mark in one move and hold still there. That is how you hold a height.', 'İşarete tek hareketle git ve orada sabit tut. İrtifa böyle tutulur.'),
    at(t, o) { o.roll = o.pitch = o.yaw = 0; o.throttle = steps([0.3, 0.5, 0.38, 0.65, 0.28, 0.45, 0.33, 0.58], 2.2, 0.55, t); },
  },
  {
    id: 'circle', name: L('Circles', 'Daireler'), axes: ['roll', 'pitch'],
    hint: L('Roll and pitch together, round and even. Orbits and smooth corrections come from here.', 'Roll ve pitch birlikte, yuvarlak ve eşit hızda. Orbit ve yumuşak düzeltmeler buradan gelir.'),
    at(t, o) { const w = Math.PI * 2 / 5, a = t < 15 ? t * w : (30 - t) * w, r = 0.6 * smooth(t / 1.2); o.roll = Math.sin(a) * r; o.pitch = Math.cos(a) * r; o.yaw = 0; o.throttle = 0; },
  },
  {
    id: 'turn', name: L('Turns', 'Virajlar'), axes: ['roll', 'yaw', 'pitch'],
    hint: L('Roll and yaw to the same side, a little back stick. Both thumbs start together.', 'Roll ve yaw aynı yöne, pitch hafif geri. İki parmak aynı anda başlasın.'),
    at(t, o) { const s = steps([0, 1, 0, -1], 2, 0.7, t); o.roll = s * 0.55; o.yaw = s * 0.45; o.pitch = -Math.abs(s) * 0.25; o.throttle = 0; },
  },
  {
    id: 'punch', name: L('Roll rhythm', 'Roll ritmi'), axes: ['throttle', 'roll'],
    hint: L('Punch, close, full roll, let go, catch with throttle. The rhythm of every trick.', 'Gaz ver, kapat, tam roll, bırak, gazla yakala. Her hareketin ritmi budur.'),
    at(t, o) {
      const k = t % FLIP, side = Math.floor(t / FLIP) % 2 ? -1 : 1;
      o.throttle = keys([[0, 0.35], [1, 0.35], [1.15, 0.9], [1.5, 0.9], [1.65, 0.05], [2.3, 0.05], [2.45, 0.55], [2.9, 0.35], [FLIP, 0.35]], k);
      o.roll = side * keys([[0, 0], [1.6, 0], [1.75, 1], [2.25, 1], [2.4, 0], [FLIP, 0]], k); o.pitch = o.yaw = 0;
    },
  },
];

export interface DrillResult { score: number; /** Seconds the thumbs are behind */ lag: number; /** Axis with the largest error */ worst: keyof Sticks }
const LAGS = 9, LAG = 0.05;
/** Compares the sticks with the target now and up to 0.4 s ago: being late by the same time all the way is not a mistake, being uneven is. */
export class DrillRun {
  private readonly err: Float64Array;
  private t = 0;
  private readonly want: Sticks = { roll: 0, pitch: 0, yaw: 0, throttle: 0 };
  constructor(readonly drill: Drill) { this.err = new Float64Array(LAGS * drill.axes.length); }
  add(s: Readonly<Sticks>, t: number, dt: number): void {
    const { axes } = this.drill;
    this.t += dt;
    for (let l = 0; l < LAGS; l++) {
      this.drill.at(Math.max(0, t - l * LAG), this.want);
      // The throttle travels half as far from end to end
      for (let i = 0; i < axes.length; i++) this.err[l * axes.length + i] += Math.abs(s[axes[i]] - this.want[axes[i]]) * (axes[i] === 'throttle' ? 2 : 1) * dt;
    }
  }
  get result(): DrillResult {
    const { axes } = this.drill, n = axes.length, sum = (l: number): number => { let e = 0; for (let i = 0; i < n; i++) e += this.err[l * n + i]; return e; };
    let best = 0;
    for (let l = 1; l < LAGS; l++) if (sum(l) < sum(best)) best = l;
    const mean = this.t ? sum(best) / this.t / n : 1;
    let worst = 0;
    for (let i = 1; i < n; i++) if (this.err[best * n + i] > this.err[best * n + worst]) worst = i;
    return { score: Math.round(100 * Math.max(0, Math.min(1, 1 - (mean - 0.03) / 0.3))), lag: best * LAG, worst: axes[worst] };
  }
}

export type DrillBests = Partial<Record<DrillId, { score: number; date: string }>>;
export const drillBests = signal<DrillBests>({});
let loaded: Promise<void> | undefined;
export const loadDrills = (): Promise<void> => (loaded ??= db.get<DrillBests>('progress', 'drills').catch(() => undefined).then((v) => { if (v) drillBests.value = v; }));
/** Keeps the best score and the day of the last exercise. */
export async function rememberDrill(id: DrillId, score: number): Promise<void> {
  await loadDrills();
  drillBests.value = { ...drillBests.value, [id]: { score: Math.max(score, drillBests.value[id]?.score ?? 0), date: new Date().toISOString() } };
  await db.set('progress', 'drills', drillBests.value);
}
