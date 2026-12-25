// The curriculum. LESSONS is the ordered list for menus, lessonById() brings the full definition for the runner.
import { L } from '../../core/i18n';
import { BASICS, ORIENTATION } from './catalog/basics';
import { ACRO, FORWARD } from './catalog/forward';
import { FREESTYLE } from './catalog/freestyle';
import { PRECISION } from './catalog/precision';
import { CINEMATIC, RACING } from './catalog/racing';
import { TUNING } from './catalog/tuning';
import { knownOf, nextOf, statesOf, type LessonState, type Progress } from './order';
import { starTexts } from './stars';
import type { Chapter, ChapterId, LessonDef, LessonMeta } from './types';

export const CHAPTERS: Chapter[] = ([
  ['basics', L('Basics', 'Temeller'), L('Arming, throttle, hover and landing. Start here if you have never flown.', 'Arm, gaz, hover ve iniş. Hiç uçmadıysan buradan başla.'), 'arm'],
  ['orientation', L('Orientation', 'Yön duygusu'), L('Know where left is, whichever way the drone looks.', 'Drone nereye bakarsa baksın solun neresi olduğunu bil.'), 'compass'],
  ['forward', L('Forward flight', 'İleri uçuş'), L('Turns that hold their height, slalom and figure eights.', 'İrtifayı koruyan virajlar, slalom ve sekiz.'), 'fly'],
  ['acro', L('Acro basics', 'Acro temelleri'), L('Rolls, flips, inverted flight and the way out of every bad attitude.', 'Roll, flip, ters uçuş ve her kötü durumdan çıkış yolu.'), 'roll'],
  ['precision', L('Precision', 'Hassasiyet'), L('Gates, gaps, ladders and small places to land on.', "Kapılar, gap'ler, merdivenler ve inilecek küçük yerler."), 'gate'],
  ['freestyle', L('Freestyle', 'Freestyle'), L('The classic tricks, one by one, from the split-S to the trippy spin.', "Split-S'ten trippy spin'e klasik hareketler, tek tek."), 'loop'],
  ['racing', L('Racing', 'Yarış'), L('Line, start, corner speed and laps you can repeat.', 'Çizgi, kalkış, viraj hızı ve tekrarlanabilir turlar.'), 'flag'],
  ['cinematic', L('Cinematic and long range', 'Sinematik ve uzun menzil'), L('Smooth orbits, tracking shots and flying with the terrain.', 'Akıcı orbitler, takip çekimleri ve araziyle birlikte uçmak.'), 'camera'],
  ['tuning', L('Tuning lab', 'Ayar laboratuvarı'), L('Change one value, fly the same move and see what it does.', 'Tek bir değeri değiştir, aynı hareketi yap ve ne değiştiğini gör.'), 'tune'],
] as const).map(([id, title, blurb, icon], order) => ({ id: id as ChapterId, order, title, blurb, icon }));

export const LESSON_DEFS: LessonDef[] = [...BASICS, ...ORIENTATION, ...FORWARD, ...ACRO, ...PRECISION, ...FREESTYLE, ...RACING, ...CINEMATIC, ...TUNING];

export const PROVING_GROUND = 'proving-ground';
/** School quad for the first chapters, the all-round five inch for the rest. */
const defaultDrone = (d: LessonDef): string => d.drone ?? (d.category === 'basics' || d.category === 'orientation' ? 'trainer-5' : 'vanta-5-freestyle');

export const LESSONS: LessonMeta[] = LESSON_DEFS.map((d, order) => ({
  id: d.id, title: d.title, blurb: d.blurb, category: d.category, order, minutes: d.minutes, level: d.level, map: d.map ?? PROVING_GROUND, drone: defaultDrone(d), mode: d.mode ?? 0, after: d.after ?? [], steps: d.steps.length,
  stars: starTexts(d),
}));

const byId = new Map(LESSON_DEFS.map((d) => [d.id, d]));
export const lessonById = (id: string): LessonDef | undefined => byId.get(id);
export const lessonMeta = (id: string): LessonMeta | undefined => LESSONS.find((l) => l.id === id);

export const knownLessons = (p: Progress): Set<string> => knownOf(LESSONS, p);
export const lessonStates = (p: Progress): Record<string, LessonState> => statesOf(LESSONS, p);
export const nextLesson = (p: Progress, after?: string): LessonMeta | undefined => nextOf(LESSONS, p, after);
export type { Chapter, ChapterId, LessonDef, LessonMeta } from './types';
export { startingPoint, type Experience, type LessonState } from './order';
export { lessonHud, LessonRunner, type LessonHost, type LessonHud, type LessonPhase, type LessonResult } from './engine';
