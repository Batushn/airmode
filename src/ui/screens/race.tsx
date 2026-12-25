import { useEffect, useMemo, useState } from 'preact/hooks';
import { app } from '../../core/app';
import { L, t } from '../../core/i18n';
import { bestFor, bestTimes, route, setSetting, settings } from '../../core/store';
import { allDrones, allMaps, currentDrone, launch, type MapInfo } from '../content';
import { Button, EmptyState, List, SegmentedControl, Select, Tag, Toggle } from '../kit';
import { CoursePlan, hasMedals, MapPicture, MedalMark, MedalScale } from '../lib/course';
import { CATEGORY, date, delta, medalFor, MEDAL, MEDALS, time } from '../lib/format';
import { Screen } from '../shell';
import { useMapDef } from './maps';

type Row = { id: string; map: MapInfo; course: MapInfo['courses'][number] };
export function Races() {
  const rows = useMemo<Row[]>(() => allMaps.value.flatMap((map) => map.courses.map((course) => ({ id: `${map.id}/${course.id}`, map, course }))), [allMaps.value]);
  const [id, setId] = useState(route.value.arg && rows.some((r) => r.id === route.value.arg) ? route.value.arg : rows[0]?.id);
  const row = rows.find((r) => r.id === id) ?? rows[0];
  useEffect(() => { app.showroom(null, 'hidden'); }, []);
  void bestTimes.value;
  const medals = MEDALS.map((k) => ({ k, n: rows.filter((r) => medalFor(bestFor(r.map.id, r.course.id)?.time, r.course.medals) === k).length }));
  const start = (r = row) => { const drone = currentDrone.value; if (r && drone) void launch({ map: r.map, drone, mode: 'race', course: r.course.id }); };
  return (
    <Screen section="race" class="races" actions={<ul class="medal-count" aria-label={t(L('Your medals', 'Madalyaların'))}>{medals.map((m) => <li key={m.k}><MedalMark medal={m.k} size={1.5} /><b class="t-num">{m.n}</b></li>)}</ul>}>
      {row ? <>
        <div class="races-list" data-hit>
          <List label={t(L('Courses', 'Parkurlar'))} items={rows} value={row.id} onChange={setId} onActivate={(_, r) => start(r)} render={(r) => {
            const b = bestFor(r.map.id, r.course.id)?.time, medal = medalFor(b, r.course.medals), next = hasMedals(r.course.medals) ? [...MEDALS].reverse().find((k) => b === undefined || b > r.course.medals[k]) : undefined;
            return <span class="race-row"><MedalMark medal={medal} size={1.5} /><span><b>{t(r.map.name)}</b><small>{t(r.course.name)}</small></span><span class="t-num race-best">{b === undefined ? '' : time(b)}</span><span class="race-gap" title={next && t(L('To {m}', '{m} için'), { m: t(MEDAL[next]).toLowerCase() })}>{b !== undefined && next && <><span class="t-num">{delta(r.course.medals[next] - b, 2)}</span><MedalMark medal={next} size={.9} /></>}</span></span>;
          }} />
        </div>
        <Detail key={row.id} row={row} start={() => start()} />
      </> : <EmptyState icon="race" title={t(L('No courses yet', 'Henüz parkur yok'))} />}
    </Screen>
  );
}

function Detail({ row: { map, course }, start }: { row: Row; start: () => void }) {
  const def = useMapDef(map), full = def?.courses.find((c) => c.id === course.id);
  const best = bestFor(map.id, course.id), g = settings.value.gameplay;
  const drone = currentDrone.value, wanted = allDrones.value.find((d) => d.id === (course.drone ?? map.drone));
  return (
    <section class="races-detail" data-hit aria-label={`${t(map.name)}, ${t(course.name)}`}>
      <div class="races-photo"><MapPicture id={map.id} />{def && full && <CoursePlan map={def} course={full} />}
        <div class="races-title"><h2 class="t-wide">{t(map.name)}</h2><p><Tag color={`--cat-${map.category}`}>{t(CATEGORY[map.category])}</Tag><b>{t(course.name)}</b><span>{course.laps > 1 ? t(L('{n} laps', '{n} tur'), { n: course.laps }) : t(L('One run', 'Tek geçiş'))}</span>{full && <span>{t(L('{n} gates', '{n} kapı'), { n: full.gates.length })}</span>}</p></div>
      </div>
      <div class="races-info">
        <div>
          <div class="races-best"><span class="t-muted t-small">{t(L('Your best', 'En iyi süren'))}</span><b class="t-wide t-num">{time(best?.time)}</b>{best && <span class="t-small t-muted">{date(best.date)}, {allDrones.value.find((d) => d.id === best.drone)?.name ?? best.drone}</span>}</div>
          {best && best.laps.length > 1 && <ol class="laps">{best.laps.map((l, i) => <li key={i} class={l === Math.min(...best.laps) ? 'best' : ''}><span>{t(L('Lap {n}', 'Tur {n}'), { n: i + 1 })}</span><b class="t-num">{time(l)}</b></li>)}</ol>}
          <MedalScale medals={course.medals} best={best?.time} />
        </div>
        <div class="races-options">
          <SegmentedControl label={t(L('Ghost', 'Hayalet'))} value={g.ghost} onChange={(v) => setSetting('gameplay', { ghost: v })} options={[{ value: 'off', label: t(L('Off', 'Kapalı')) }, { value: 'best', label: t(L('My best', 'En iyim')), hint: t(L('Fly against your own record.', 'Kendi rekoruna karşı uç.')) }, { value: 'author', label: t(L('Author', 'Yapımcı')), hint: t(L('Follow the pilot who set the author time.', 'Yapımcı süresini koyan pilotu takip et.')) }]} />
          <Toggle label={t(L('Racing line', 'Yarış çizgisi'))} value={g.guide_line} onChange={(v) => setSetting('gameplay', { guide_line: v })} />
          <Select label={t(L('Drone', 'Drone'))} value={drone?.id ?? ''} onChange={(v) => setSetting('drone_id', v)} options={allDrones.value.map((d) => ({ value: d.id, label: d.name }))}
            hint={wanted && wanted.id !== drone?.id ? t(L('Medal times were set with {d}.', 'Madalya süreleri {d} ile kondu.'), { d: wanted.name }) : undefined} />
          <Button variant="primary" size="l" icon="race" block onClick={start} disabled={!drone}>{t(L('Start race', 'Yarışı başlat'))}</Button>
        </div>
      </div>
    </section>
  );
}
