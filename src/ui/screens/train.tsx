import { useEffect, useMemo, useState } from 'preact/hooks';
import { app } from '../../core/app';
import { L, lang, t } from '../../core/i18n';
import { progress, route, setSetting, settings } from '../../core/store';
import { knownOf, nextOf, startingPoint, type Experience } from '../../game/lessons/order';
import type { L10n } from '../../core/types';
import type { ChapterId, LessonMeta } from '../../game/lessons/types';
import { chapters, currentDrone, droneById, launch, lessons, mapInfo } from '../content';
import { Button, clickSound, EmptyState, hoverSound, Icon, Stars, Tabs, Toggle } from '../kit';
import { Difficulty, MapPicture } from '../lib/course';
import { DIFFICULTY, mph } from '../lib/format';
import { Screen } from '../shell';
import { Practice } from './practice';
import { Skills } from './skills';

const starsOf = (id: string) => progress.value[id]?.stars ?? 0;
/** Starts a lesson on its own map with the drone it was written for. */
export function startLesson(l: LessonMeta): void {
  const map = mapInfo(l.map), drone = (settings.value.gameplay.lesson_drone !== false ? droneById(l.drone) : undefined) ?? currentDrone.value;
  if (map && drone) void launch({ map, drone, mode: 'training', lesson: l.id });
}

/** For pilots who come with some hours: a jump into the list, asked only while nothing has been flown here. */
const EXPERIENCE: [Experience, L10n][] = [['angle', L('Acro hover', 'Acro hover')], ['acro', L('Turns', 'Virajlar')], ['expert', L('Tricks', 'Hareketler')]];

export function Training() {
  const all = lessons.value, chs = chapters.value;
  const next = nextOf(all, progress.value);
  const asked = all.find((l) => l.id === route.value.arg);
  const [ch, setCh] = useState<ChapterId | 'skills' | 'today'>(asked?.category ?? next?.category ?? chs[0]?.id ?? 'basics');
  const list = useMemo(() => all.filter((l) => l.category === ch), [all, ch]);
  const [id, setId] = useState(asked?.id ?? next?.id ?? list[0]?.id);
  const lesson = list.find((l) => l.id === id) ?? list.find((l) => !starsOf(l.id)) ?? list[0];
  useEffect(() => { app.showroom(currentDrone.peek() ?? null, 'hidden'); }, []);
  const total = all.reduce((n, l) => n + starsOf(l.id), 0), chapter = chs.find((c) => c.id === ch);
  if (!all.length) return <Screen section="train"><EmptyState icon="train" title={t(L('Lessons are loading', 'Dersler yükleniyor'))} /></Screen>;
  return (
    <Screen section="train" class="train" scrim="none" actions={<p class="train-total"><Icon name="star" /><b class="t-num">{total}</b><span class="t-num t-muted">/ {all.length * 3}</span></p>}>
      <div class="maps-photo" key={lesson?.map} aria-hidden="true">{lesson && <MapPicture id={lesson.map} />}</div>
      <Tabs vertical shoulder class="train-chapters" label={t(L('Chapters', 'Bölümler'))} value={ch} onChange={(c) => { setCh(c); }} tabs={[{ id: 'today' as const, label: t(L('Today', 'Bugün')) }, ...chs.map((c) => {
        const ls = all.filter((l) => l.category === c.id), n = ls.filter((l) => starsOf(l.id)).length;
        return { id: c.id, label: t(c.title), badge: n === ls.length ? '✓' : `${n}/${ls.length}` };
      }), { id: 'skills' as const, label: t(L('Your skills', 'Becerilerin')) }]} />
      {ch === 'today' ? <Practice /> : ch === 'skills' ? <Skills /> : <section class="train-lessons" aria-label={chapter ? t(chapter.title) : ''}>
        {chapter && <p class="train-blurb">{t(chapter.blurb)}</p>}
        {total === 0 && <div class="train-level" data-hit><span>{t(L('Flown before? Start with', 'Daha önce uçtun mu? Buradan başla:'))}</span>{EXPERIENCE.map(([e, name]) => { const l = all.find((x) => x.id === startingPoint(e)); return l && <Button key={e} size="s" onClick={() => { setCh(l.category); setId(l.id); }}>{t(name)}</Button>; })}</div>}
        <ol class="route" data-hit>
          {list.map((l, i) => (
            <li key={l.id} class={`${starsOf(l.id) ? 'done' : ''} ${l.id === lesson?.id ? 'on' : ''} ${l.id === next?.id ? 'next' : ''}`}>
              <button type="button" aria-pressed={l.id === lesson?.id} data-autofocus={l.id === lesson?.id || undefined} onPointerEnter={hoverSound} onFocus={() => setId(l.id)} onClick={() => { clickSound(); setId(l.id); }} onDblClick={() => startLesson(l)}>
                <span class="route-n t-num">{i + 1}</span><b>{t(l.title)}</b>{l.id === next?.id && <em>{t(L('Next', 'Sırada'))}</em>}<Stars value={starsOf(l.id)} size={1} />
              </button>
            </li>
          ))}
        </ol>
      </section>}
      {ch !== 'skills' && ch !== 'today' && lesson && <LessonCard lesson={lesson} />}
    </Screen>
  );
}

/** For lists that run on in one sentence. */
const lowerFirst = (s: string) => s.slice(0, 1).toLocaleLowerCase(lang.value) + s.slice(1);

function LessonCard({ lesson: l }: { lesson: LessonMeta }) {
  const have = starsOf(l.id), own = settings.value.gameplay.lesson_drone === false;
  const known = knownOf(lessons.value, progress.value), before = l.after.map((id) => lessons.value.find((x) => x.id === id)).filter((x): x is LessonMeta => !!x && !known.has(x.id));
  const drone = own ? currentDrone.value : (droneById(l.drone) ?? currentDrone.value);
  return (
    <section class="train-card" data-hit aria-label={t(l.title)}>
      <h2 class="t-wide">{t(l.title)}</h2>
      <p class="maps-facts"><span class="maps-diff"><Difficulty value={l.level} label={`${t(L('Difficulty', 'Zorluk'))}: ${t(DIFFICULTY[l.level - 1]!)}`} />{t(DIFFICULTY[l.level - 1]!)}</span><span>{t(L('{n} min', '{n} dk'), { n: l.minutes })}</span><span>{t([L('Acro', 'Acro'), L('Angle', 'Angle'), L('Horizon', 'Horizon')][l.mode] ?? L('Acro', 'Acro'))}</span></p>
      <p>{t(l.blurb)}</p>
      <ol class="star-goals">
        {l.stars.map((goals, i) => <li key={i} class={have > i ? 'done' : ''}><Stars value={i + 1} size={.95} /><span>{goals.map((g, k) => mph(k ? lowerFirst(t(g)) : t(g))).join(', ')}</span></li>)}
      </ol>
      {before.length > 0 && <p class="t-small train-before">{t(L('Easier after: {l}', 'Önce şunu yaparsan kolaylaşır: {l}'), { l: before.map((b) => t(b.title)).join(', ') })}</p>}
      <Toggle label={t(L('Use the lesson’s drone', 'Dersin drone’unu kullan'))} value={!own} onChange={(v) => setSetting('gameplay', { lesson_drone: v })} hint={drone ? t(L('You will fly {d}.', '{d} ile uçacaksın.'), { d: drone.name }) : undefined} />
      {!mapInfo(l.map) && <p class="t-small train-before">{t(L('The map of this lesson is not in this version.', 'Bu dersin haritası bu sürümde yok.'))}</p>}
      <Button variant="primary" size="l" icon="fly" block disabled={!mapInfo(l.map)} onClick={() => startLesson(l)}>{t(have ? L('Fly again', 'Tekrar uç') : L('Start lesson', 'Derse başla'))}</Button>
    </section>
  );
}
