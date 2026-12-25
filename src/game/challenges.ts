// Tasks for a freestyle run: made from the named spots of a map, and three that everybody gets on the same day. No rendering, no storage.
import { L } from '../core/i18n';
import type { L10n, MapDef, Vec3 } from '../core/types';
import { dayKey, hash, randomFrom } from './daily';
import { TRICKS, type TrickEvent, type TrickId } from './tricks';

export { dailyFor, dailyStreak, dayKey, hash, randomFrom, type Daily } from './daily';

export type ChallengeKind = 'spot' | 'trick' | 'score' | 'combo' | 'variety' | 'tour' | 'low' | 'clean';
export interface Challenge {
  /** Unique on its map, used for the progress. */
  id: string;
  kind: ChallengeKind;
  text: L10n;
  /** Score, multiplier, number of different tricks or places, or how often. */
  need: number;
  trick?: TrickId;
  /** Smallest metres or seconds of the trick, see TrickEvent.value. */
  min?: number;
  /** The place and how far around it counts, m. */
  at?: Vec3; r?: number;
  /** Points for the run when it is done. */
  reward: number;
  /** Lesson that teaches what is needed. */
  lesson?: string;
}


type Fit = [words: RegExp, tricks: TrickId[]];
/** What a place asks for, by its English name. */
const FITS: Fit[] = [
  [/tower|crane|chimney|mast|silo|lighthouse|turbine|roof|helipad|summit|ridge|cliff|mesa|shaft|well|tank|pylon/i, ['dive', 'split_s', 'orbit', 'stall_turn']],
  [/bar\b|pipe|beam|bridge|gantry|arch|gate|frame|trestle|rail|cable|conveyor|truss|branch|slab/i, ['power_loop', 'matty_flip', 'power_loop', 'juicy_flick']],
  [/wall|container|facade|fence|hoarding|billboard|scaffold|stack|quay|canyon|slot|street/i, ['wall_ride', 'knife_edge', 'gap', 'split_s']],
  [/gap|hole|window|tunnel|door|hall|hangar|aisle|corridor|deck|ring|stairs|shelf|table/i, ['gap', 'proximity', 'gap', 'roll']],
  [/tree|garden|pylons|statue|fountain|cabin|hut|house|field|pool|pond|lake|mound|bowl|plaza|yard/i, ['orbit', 'juicy_flick', 'yaw_spin', 'back_flip']],
];
const ANY: TrickId[] = ['split_s', 'power_loop', 'orbit', 'juicy_flick', 'back_flip', 'immelmann'];
/** Small quads between furniture have no room for the big moves. */
const INDOOR: TrickId[] = ['back_flip', 'roll', 'yaw_spin', 'front_flip', 'gap', 'orbit'];

const ACTION: Partial<Record<TrickId, L10n>> = {
  gap: L('fly through a gap', 'bir gap’ten geç'), proximity: L('stay within a metre of something at speed', 'hızlıyken bir yüzeye bir metreden yakın kal'),
  dive: L('dive {v} m', '{v} m dalış yap'), wall_ride: L('ride along a wall for {v} m', '{v} m wall ride yap'), knife_edge: L('fly {v} s on knife edge', '{v} sn knife edge uç'),
  orbit: L('fly a full orbit', 'tam bir orbit at'), yaw_spin: L('do a flat spin', 'düz bir yaw spin at'), inverted: L('hang inverted for {v} s', '{v} sn ters asılı kal'),
};
/** Names of people keep their capital inside a sentence. The Turkish lower case of the I in Immelmann is a dotless one. */
function action(id: TrickId, v = 0): L10n {
  const a = ACTION[id], n = TRICKS[id].name;
  if (!a) return { en: `${/^[aeiou]/i.test(n.en) ? 'an' : 'a'} ${n.en.toLowerCase().replace('rubik', 'Rubik').replace('split-s', 'split-S').replace('immelmann', 'Immelmann')}`, tr: `${n.tr.toLocaleLowerCase('tr').replace('ımmelmann', 'Immelmann').replace('rubik', 'Rubik').replace('split-s', 'split-S')} yap` };
  return { en: a.en.replace('{v}', String(v)), tr: a.tr.replace('{v}', String(v).replace('.', ',')) };
}
const capital = (s: string, l: 'en' | 'tr'): string => s.slice(0, 1).toLocaleUpperCase(l) + s.slice(1);

type Source = Pick<MapDef, 'id' | 'scale' | 'difficulty' | 'spots' | 'bounds'>;
const whoop = (m: Pick<MapDef, 'scale'>): boolean => m.scale === 'whoop';

/** One task for one place. */
function atSpot(m: Source, i: number, r: () => number): Challenge {
  const s = m.spots![i], small = whoop(m), fit = FITS.find((f) => f[0].test(s.name.en));
  const list = small ? (fit?.[1].filter((t) => INDOOR.includes(t)) ?? []) : fit?.[1] ?? ANY, from = list.length ? list : INDOOR;
  let trick = from[Math.floor(r() * from.length)];
  // A dive needs the height
  if (trick === 'dive' && s.pos[1] < 14 && m.bounds.ceiling < 40) trick = 'split_s';
  const min = trick === 'dive' ? Math.max(15, Math.min(60, Math.round((s.pos[1] * 0.7) / 5) * 5)) : trick === 'wall_ride' ? 10 : trick === 'knife_edge' ? 1 : undefined;
  const a = action(trick, min), info = TRICKS[trick];
  return { id: `spot-${i}`, kind: 'spot', trick, min, need: 1, at: s.pos, r: small ? 4 : m.bounds.radius > 300 ? 45 : 28, reward: Math.round((info.points * 2.5) / 50) * 50, lesson: info.lesson, text: { en: `${s.name.en}: ${a.en}`, tr: `${s.name.tr}: ${a.tr}` } };
}
const general = (m: Source): Challenge[] => {
  const k = whoop(m) ? 0.4 : 1, low = whoop(m) ? 0.5 : 2, score = (n: number): number => Math.round((n * k * (0.85 + 0.1 * m.difficulty)) / 500) * 500;
  const pts = (n: number, id: string): Challenge => ({ id, kind: 'score', need: score(n), reward: Math.round(score(n) / 10), text: { en: `Score ${score(n).toLocaleString('en')} points`, tr: `${score(n).toLocaleString('tr')} puan topla` } });
  const places = Math.min(4, m.spots?.length ?? 0);
  return [
    pts(3000, 'score-1'),
    { id: 'variety', kind: 'variety', need: whoop(m) ? 4 : 6, reward: 500, text: whoop(m) ? L('Fly 4 different tricks', '4 farklı hareket yap') : L('Fly 6 different tricks', '6 farklı hareket yap') },
    { id: 'combo-3', kind: 'combo', need: 3, reward: 400, text: L('Combo of 3 different tricks', '3 farklı hareketlik combo yap') },
    { id: 'low', kind: 'low', need: 1, min: low, reward: 400, text: { en: `A trick below ${low} m`, tr: `${String(low).replace('.', ',')} m’nin altında bir hareket yap` } },
    ...(places >= 3 ? [{ id: 'tour', kind: 'tour', need: places, r: whoop(m) ? 4 : m.bounds.radius > 300 ? 45 : 28, reward: 800, text: { en: `A trick at ${places} different spots`, tr: `${places} farklı noktada hareket yap` } } as Challenge] : []),
    pts(8000, 'score-2'),
    { id: 'clean', kind: 'clean', need: score(5000), reward: 700, text: { en: `${score(5000).toLocaleString('en')} points without a crash`, tr: `Hiç çarpmadan ${score(5000).toLocaleString('tr')} puan topla` } },
    { id: 'combo-5', kind: 'combo', need: whoop(m) ? 4 : 5, reward: 900, text: whoop(m) ? L('Combo of 4 different tricks', '4 farklı hareketlik combo yap') : L('Combo of 5 different tricks', '5 farklı hareketlik combo yap') },
    pts(20000, 'score-3'),
  ];
};

/** All tasks of a map, easier ones first. The same map always gives the same list. */
export function challengesFor(m: Source): Challenge[] {
  const r = randomFrom(hash(m.id)), spots = (m.spots ?? []).map((_, i) => atSpot(m, i, r)).sort((a, b) => a.reward - b.reward), rest = general(m), out: Challenge[] = [];
  while (spots.length || rest.length) { const g = rest.shift(), s = spots.shift(); if (g) out.push(g); if (s) out.push(s); }
  return out;
}
/** The next open tasks; when all are done the hardest ones stay. */
export function openTasks(all: Challenge[], done: (id: string) => boolean, n = 3): Challenge[] {
  const open = all.filter((c) => !done(c.id)).slice(0, n);
  return open.length ? open : all.slice(-n);
}

// ───────── daily challenge

/** Three tasks of growing difficulty: a place, a trick of the day, and a number. */
export function dailyTasks(m: Source, day = dayKey()): Challenge[] {
  const r = randomFrom(hash(`daily ${day} ${m.id}`)), out: Challenge[] = [], small = whoop(m), pick = <T>(a: readonly T[]): T => a[Math.floor(r() * a.length)];
  if (m.spots?.length) { const c = atSpot(m, Math.floor(r() * m.spots.length), r); out.push({ ...c, id: `daily-${c.id}` }); }
  const used = out[0]?.trick, t = pick((small ? INDOOR : [...ANY, 'matty_flip', 'rubiks_cube', 'inverted', 'stall_turn'] as TrickId[]).filter((x) => x !== used)), twice = TRICKS[t].points < 300, min = t === 'inverted' ? 1.5 : undefined, a = action(t, min), n = twice ? 2 : 1;
  out.push({ id: `daily-${t}`, kind: 'trick', trick: t, min, need: n, reward: TRICKS[t].points * 2 * n, lesson: TRICKS[t].lesson, text: twice ? { en: `Twice: ${a.en}`, tr: `İki kez: ${a.tr}` } : { en: capital(a.en, 'en'), tr: capital(a.tr, 'tr') } });
  const c = pick(general(m).filter((x) => ['combo', 'variety', 'clean', 'tour'].includes(x.kind)));
  out.push({ ...c, id: `daily-${c.id}` });
  while (out.length < 3) out.push({ ...general(m)[out.length], id: `daily-extra-${out.length}` });
  return out;
}

// ───────── during a run

export interface TaskState { readonly c: Challenge; value: number; done: boolean }
/** What the run looks like when something happened. */
export interface RunFacts { score: number; multiplier: number; different: number }

/** Watches the tasks of one run. */
export class TaskList {
  readonly tasks: TaskState[];
  private readonly places = new Set<number>();
  /** Score at the last crash. */
  private since = 0;
  constructor(list: Challenge[], private readonly spots: readonly Vec3[] = []) { this.tasks = list.map((c) => ({ c, value: 0, done: false })); }
  get left(): number { let n = 0; for (const t of this.tasks) if (!t.done) n++; return n; }

  /** @returns tasks that were completed by this trick */
  trick(e: TrickEvent, run: RunFacts): TaskState[] {
    const out: TaskState[] = [];
    for (const t of this.tasks) {
      if (t.done) continue;
      const { c } = t;
      switch (c.kind) {
        case 'spot': if (e.id === c.trick && e.value >= (c.min ?? 0) && near(e, c.at!, c.r!)) t.value++; break;
        case 'trick': if (e.id === c.trick && e.value >= (c.min ?? 0)) t.value += Math.max(1, e.count); break;
        case 'low': if (e.floor <= c.min!) t.value++; break;
        case 'tour': this.spots.forEach((s, i) => { if (near(e, s, c.r!)) this.places.add(i); }); t.value = this.places.size; break;
        case 'combo': t.value = Math.max(t.value, run.multiplier); break;
        case 'variety': t.value = run.different; break;
        default: break;
      }
      this.check(t, out);
    }
    return out;
  }
  /** Call when points were banked. */
  banked(run: RunFacts): TaskState[] {
    const out: TaskState[] = [];
    for (const t of this.tasks) if (!t.done && (t.c.kind === 'score' || t.c.kind === 'clean')) { t.value = Math.max(0, run.score - (t.c.kind === 'clean' ? this.since : 0)); this.check(t, out); }
    return out;
  }
  crash(score: number): void { this.since = score; for (const t of this.tasks) if (!t.done && t.c.kind === 'clean') t.value = 0; }
  private check(t: TaskState, out: TaskState[]): void { if (t.value >= t.c.need) { t.value = t.c.need; t.done = true; out.push(t); } }
}
const near = (e: TrickEvent, p: Vec3, r: number): boolean => Math.hypot(e.x - p[0], e.z - p[2]) <= r;
