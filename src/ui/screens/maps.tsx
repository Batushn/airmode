import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { app } from '../../core/app';
import { L, t } from '../../core/i18n';
import { bestFor, bestTimes, deleteMap, go, progress, route, setSetting } from '../../core/store';
import type { MapDef } from '../../core/types';
import { allDrones, allMaps, currentDrone, launch, type MapInfo } from '../content';
import { Button, clickSound, confirm, EmptyState, hoverSound, IconButton, Select, Tabs, Tag } from '../kit';
import { CoursePlan, Difficulty, MapPicture, MedalMark } from '../lib/course';
import { CATEGORY, DIFFICULTY, int, medalFor, SCALE, size, time } from '../lib/format';
import { Screen } from '../shell';

type Cat = 'all' | MapDef['category'] | 'turkiye' | 'world' | 'mine';
/** Real places carry the tag. */
const inCat = (m: MapInfo, c: Cat): boolean => c === 'all' || (c === 'mine' ? !!m.user : c === 'turkiye' || c === 'world' ? m.tags.includes(c) : m.category === c);
/** Stands for a freestyle run in place of a course id, '' for free flight. */
export const FREESTYLE = '~';
/** What to fly when the screen opens: set by Fly on the home screen to the last choice, then used once. */
export const preselect = signal<string | null>(null);
/** Filters survive a flight. */
const cat = signal<Cat>('all'), scale = signal<'any' | MapDef['scale']>('any'), level = signal(0);

/** Loaded definition of a map, for drawing its courses. */
export function useMapDef(info: MapInfo | undefined): MapDef | null {
  const [def, setDef] = useState<MapDef | null>(null);
  useEffect(() => {
    let live = true;
    setDef(null);
    info?.load().then((d) => { if (live) setDef(d); }, () => {});
    return () => { live = false; };
  }, [info]);
  return def;
}

export function Maps() {
  const all = allMaps.value;
  const list = useMemo(() => all.filter((m) => inCat(m, cat.value) && (scale.value === 'any' || m.scale === scale.value) && (!level.value || m.difficulty === level.value)), [all, cat.value, scale.value, level.value]);
  const [id, setId] = useState(route.value.arg ?? all[0]?.id);
  const map = list.find((m) => m.id === id) ?? list[0];
  const first = (m: MapInfo | undefined) => (m?.category === 'race' ? m.courses[0]?.id ?? '' : m?.category === 'freestyle' ? FREESTYLE : '');
  const [course, setCourse] = useState<string>(() => first(map));
  useEffect(() => {
    const p = preselect.peek();
    preselect.value = null;
    setCourse(p !== null && (p === '' || p === FREESTYLE || map?.courses.some((c) => c.id === p)) ? p : first(map));
  }, [map?.id]);
  useEffect(() => { app.showroom(null, 'hidden'); }, []);
  const def = useMapDef(map);
  const drawn = def?.courses.find((c) => c.id === course) ?? def?.courses[0];
  const filtered = cat.value !== 'all' || scale.value !== 'any' || level.value > 0;
  const cats: Cat[] = ['all', 'training', 'race', 'freestyle', 'cinematic', 'indoor', ...(['turkiye', 'world', 'mine'] as const).filter((c) => all.some((m) => inCat(m, c)))];
  return (
    <Screen section="maps" scrim="none" class="maps">
      <div class="maps-photo" key={map?.id} aria-hidden="true">{map && <MapPicture id={map.id} />}</div>
      {map ? <Detail map={map} course={course} setCourse={setCourse} spots={def?.spots?.length ?? 0} /> : (
        <EmptyState icon="map" title={t(L('No map matches these filters', 'Bu filtrelere uyan harita yok'))} action={<Button variant="plate" onClick={() => { cat.value = 'all'; scale.value = 'any'; level.value = 0; }}>{t(L('Show all maps', 'Bütün haritaları göster'))}</Button>} />
      )}
      {def && drawn && <div class="maps-plan"><CoursePlan map={def} course={drawn} /><span>{t(drawn.name)}</span></div>}
      <div class="maps-strip">
        <div class="maps-filters">
          <Tabs shoulder label={t(L('Category', 'Kategori'))} value={cat.value} onChange={(v) => { cat.value = v; }} size="s"
            tabs={cats.map((c) => ({ id: c, label: c === 'all' ? t(L('All', 'Hepsi')) : c === 'mine' ? t(L('My maps', 'Haritalarım')) : c === 'turkiye' ? 'Türkiye' : c === 'world' ? t(L('World', 'Dünya')) : t(CATEGORY[c]) }))} />
          <Select hideLabel label={t(L('Size', 'Boyut'))} value={scale.value} onChange={(v) => { scale.value = v; }}
            options={[{ value: 'any', label: t(L('Any size', 'Her boyut')) }, ...(['whoop', 'normal', 'large'] as const).map((s) => ({ value: s, label: t(SCALE[s]) }))]} />
          <Select hideLabel label={t(L('Difficulty', 'Zorluk'))} value={level.value} onChange={(v) => { level.value = v; }}
            options={[{ value: 0, label: t(L('Any difficulty', 'Her zorluk')) }, ...DIFFICULTY.map((d, i) => ({ value: i + 1, label: t(d) }))]} />
          {filtered && <span class="t-small maps-count">{t(L('{n} of {m}', '{m} içinden {n}'), { n: list.length, m: all.length })}</span>}
        </div>
        <Strip list={list} value={map?.id} onChange={setId} />
      </div>
    </Screen>
  );
}

function Strip({ list, value, onChange }: { list: MapInfo[]; value?: string; onChange: (id: string) => void }) {
  const ref = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const box = ref.current, el = box?.querySelector<HTMLElement>('[aria-selected=true]');
    if (box && el) box.scrollTo({ left: el.offsetLeft - box.clientWidth / 2 + el.offsetWidth / 2, behavior: 'smooth' });
  }, [value]);
  return (
    <ul ref={ref} class="strip" role="listbox" aria-label={t(L('Maps', 'Haritalar'))} aria-orientation="horizontal" data-hit
      onWheel={(e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) ref.current!.scrollBy({ left: e.deltaY }); }}>
      {list.map((m) => (
        <li key={m.id} role="option" data-nav aria-selected={m.id === value} tabIndex={m.id === value ? 0 : -1} data-autofocus={m.id === value || undefined}
          onPointerEnter={hoverSound} onClick={() => { clickSound(); onChange(m.id); }} onFocus={() => { if (m.id !== value) onChange(m.id); }}>
          <MapPicture id={m.id} small lazy />
          <span><i style={{ background: `var(--cat-${m.category})` }} />{t(m.name)}</span>
        </li>
      ))}
    </ul>
  );
}

function Detail({ map, course, setCourse, spots }: { map: MapInfo; course: string; setCourse: (id: string) => void; /** Named places, they become the tasks of a freestyle run. */ spots: number }) {
  void bestTimes.value;
  const drones = allDrones.value;
  const c = map.courses.find((x) => x.id === course);
  const wanted = c?.drone ?? map.drone;
  const drone = currentDrone.value;
  const suggestion = wanted && wanted !== drone?.id ? drones.find((d) => d.id === wanted) : undefined;
  const start = () => { if (drone) void launch({ map, drone, mode: c ? 'race' : course === FREESTYLE ? 'freestyle' : 'free', course: c?.id }); };
  const freestyle = progress.value[`freestyle/${map.id}`]?.score;
  return (
    <section class="maps-detail" aria-label={t(map.name)}>
      <h2 class="t-wide maps-name" style={{ '--word': Math.max(8, ...t(map.name).split(/\s+/).map((w) => w.length)) }}>{t(map.name)}</h2>
      <p class="maps-facts"><Tag color={`--cat-${map.category}`}>{t(CATEGORY[map.category])}</Tag><span>{t(SCALE[map.scale])}</span>{map.size_m && <span>{size(map.size_m)}</span>}<span class="maps-diff"><Difficulty value={map.difficulty} label={`${t(L('Difficulty', 'Zorluk'))}: ${t(DIFFICULTY[map.difficulty - 1]!)}`} />{t(DIFFICULTY[map.difficulty - 1]!)}</span></p>
      <p class="maps-blurb">{t(map.blurb)}</p>
      <div class="maps-courses" role="radiogroup" aria-label={t(L('What to fly', 'Ne uçacaksın'))}>
        <CourseRow on={!c && course !== FREESTYLE} onClick={() => setCourse('')} name={t(L('Free flight', 'Serbest uçuş'))} note={t(L('No clock, no gates', 'Süre yok, kapı yok'))} />
        {(spots > 0 || map.category === 'freestyle') && <CourseRow on={course === FREESTYLE} onClick={() => setCourse(FREESTYLE)} name={t(L('Freestyle', 'Freestyle'))} note={freestyle ? t(L('Best {n} points', 'En iyi {n} puan'), { n: int(freestyle) }) : t(L('Two minutes, points for tricks', 'İki dakika, hareketlere puan'))} />}
        {map.courses.map((x) => { const b = bestFor(map.id, x.id)?.time; return <CourseRow key={x.id} on={x.id === course} onClick={() => setCourse(x.id)} name={t(x.name)} medal={medalFor(b, x.medals)} timed note={b !== undefined ? time(b) : x.laps > 1 ? t(L('{n} laps', '{n} tur'), { n: x.laps }) : t(L('One run', 'Tek geçiş'))} />; })}
      </div>
      <div class="maps-go">
        <Button variant="primary" size="l" icon="fly" onClick={start} disabled={!drone}>{t(c ? L('Start race', 'Yarışı başlat') : course === FREESTYLE ? L('Start freestyle', 'Freestyle başlat') : L('Fly here', 'Burada uç'))}</Button>
        <Select hideLabel label={t(L('Drone', 'Drone'))} value={drone?.id ?? ''} onChange={(v) => setSetting('drone_id', v)} options={drones.map((d) => ({ value: d.id, label: d.name }))} />
        {map.user && <>
          <IconButton icon="edit" variant="solid" label={t(L('Edit in the designer', 'Tasarımda düzenle'))} onClick={() => go('designer', map.id)} />
          <IconButton icon="trash" variant="solid" label={t(L('Delete map', 'Haritayı sil'))} onClick={async () => { if (await confirm({ title: L('Delete this map?', 'Bu harita silinsin mi?'), text: t(L('{n} will be gone for good.', '{n} kalıcı olarak silinir.'), { n: t(map.name) }), yes: L('Delete map', 'Haritayı sil'), danger: true })) await Promise.all([deleteMap(map.id), import('../../editor/storage').then((s) => s.forgetMap(map.id))]); }} />
        </>}
      </div>
      {suggestion && <button type="button" class="maps-suggest" onClick={() => { clickSound(); setSetting('drone_id', suggestion.id); }}>{t(L('Made for {d}. Switch to it', '{d} için yapıldı. Ona geç'), { d: suggestion.name })}</button>}
    </section>
  );
}

function CourseRow({ on, onClick, name, note, medal, timed }: { on: boolean; onClick: () => void; name: string; note: string; medal?: ReturnType<typeof medalFor>; timed?: boolean }) {
  return (
    <button type="button" role="radio" aria-checked={on} class="course" onPointerEnter={hoverSound} onClick={() => { clickSound(); onClick(); }}>
      {timed ? <MedalMark medal={medal} size={1.4} /> : <span class="course-free" />}<b>{name}</b><span class="t-num">{note}</span>
    </button>
  );
}
