// The course: which gate to place, the order of the gates, laps, time estimate, autopilot and medals.
import { useRef, useState } from 'preact/hooks';
import { L, t } from '../../core/i18n';
import type { CourseDef, GateDef, L10n } from '../../core/types';
import { Button, clickSound, confirm, Icon, IconButton, NumberField, Progress, SegmentedControl, Select, Specs, TextField, Toggle } from '../../ui/kit';
import { speed } from '../../ui/lib/format';
import { getPrefab } from '../../world/prefabs/registry';
import { flipGate, isCircuit, moveGate, newCourse, patchCourse, reverseCourse } from '../course';
import { withGates } from '../ops';
import { gateChoices } from '../tools/gate';
import { refGate, refObject } from '../xform';
import { SECOND, Section, ToolButton, fmt, seconds, useDesigner, useEditor } from './context';
import { PieceImage } from './library';
import { ProblemList } from './problems';

export function CoursePanel() {
  const ed = useEditor(), map = ed.history.map.value, course = ed.course.value, tool = ed.tool.value;
  void ed.hints.value; // changes with what the tool is doing, like putting a gate in between
  const placing = tool === 'gate';
  return (
    <div class="ed-scroll">
      <div class="ed-lead">
        <Button variant={placing ? 'plate' : 'primary'} block icon={placing ? 'check' : 'plus'} onClick={() => ed.setTool(placing ? 'select' : 'gate')}>{t(placing ? L('Done placing', 'Yerleştirme bitti') : L('Place gates', 'Kapı yerleştir'))}</Button>
        <p>{t(placing ? ed.gate.inserting ? L('Click where the new gate should stand. It goes between the two gates that the dashed line joins.', 'Yeni kapının yerine tıkla. Kesikli çizginin bağladığı iki kapının arasına girer.') : L('Click where the next gate should stand. Click gate 1 again to close the lap.', 'Sıradaki kapının yerine tıkla. Turu kapatmak için 1. kapıya tıkla.') : L('Click by click: every gate turns with the course, the start block comes by itself.', 'Tık tık diz: kapılar parkura göre döner, başlangıç noktası kendiliğinden gelir.'))}</p>
      </div>
      <GatePicker />
      {course && <Gates course={course} />}
      <Section id="c-extra" title={t(L('Start and checkpoints', 'Başlangıç ve kontrol noktaları'))}>
        <div class="ed-inline ed-wrap">
          <ToolButton icon={{ ed: 'start' }} text={t(L('Move the start', 'Başlangıcı taşı'))} label={L('Put the start block somewhere else', 'Başlangıç noktasını başka yere koy')} on={tool === 'point' && ed.point.kind === 'spawn'} onClick={() => ed.point.arm('spawn')} />
          <ToolButton icon="map" text={t(L('Checkpoint', 'Kontrol noktası'))} label={L('Invisible gate, for gaps in buildings', 'Görünmez kapı, bina açıklıkları için')} on={tool === 'point' && ed.point.kind === 'checkpoint'} onClick={() => ed.point.arm('checkpoint')} />
        </div>
      </Section>
      {course && <Clock course={course} />}
      {course && <CourseSettings course={course} />}
      <ProblemList filter={(p) => p.course === course?.id || p.gate !== undefined || p.spawn !== undefined} />
      {map.courses.length > 0 && <CourseTabs />}
    </div>
  );
}

function GatePicker() {
  const ed = useEditor(), whoop = ed.history.map.value.scale === 'whoop', list = gateChoices(whoop), used = ed.prefs.value.gate, cur = getPrefab(used) ? used : ed.gate.prefab;
  return (
    <div class="ed-gates" role="radiogroup" aria-label={t(L('Gate', 'Kapı'))}>
      {list.map((d) => <button key={d.id} type="button" role="radio" aria-checked={d.id === cur} title={t(d.name)} onClick={() => { clickSound(); ed.patchPrefs({ gate: d.id }); ed.setTool('gate'); }}><PieceImage id={d.id} /><span>{t(d.name)}</span></button>)}
    </div>
  );
}

const nameOfGate = (g: GateDef, find: (id: string) => string | undefined): string => { const p = g.object && find(g.object), d = p ? getPrefab(p) : undefined; return d ? t(d.name) : t(L('Checkpoint', 'Kontrol noktası')); };

/** Numbered list. Rows are dragged by their number. */
function Gates({ course }: { course: CourseDef }) {
  const ed = useEditor(), map = ed.history.map.value, sel = ed.history.sel.value;
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const prefab = (id: string): string | undefined => map.objects.find((o) => o.id === id)?.prefab;
  const at = (y: number): number => { const rows = [...(list.current?.children ?? [])] as HTMLElement[]; const i = rows.findIndex((r) => { const b = r.getBoundingClientRect(); return y < b.top + b.height / 2; }); return i < 0 ? rows.length : i; };
  const end = (): void => { if (drag) { const to = drag.to > drag.from ? drag.to - 1 : drag.to; if (to !== drag.from) ed.edit(L('Change the order', 'Sırayı değiştir'), (m) => patchCourse(m, course.id, (c) => moveGate(c, drag.from, to))); } setDrag(null); };
  if (!course.gates.length) return <p class="ed-none">{t(L('No gates yet. Pick one above and click into the scene.', 'Henüz kapı yok. Yukarıdan birini seç ve sahneye tıkla.'))}</p>;
  return (
    <Section id="c-gates" title={t(L('Order of the gates', 'Kapı sırası'))} end={course.gates.length > 1 ? <span class="ed-inline"><ToolButton icon={{ ed: 'route' }} label={L('Turn all gates to the course', 'Tüm kapıları parkura göre döndür')} onClick={() => ed.aimGates()} /><ToolButton icon="reset" label={L('Fly the course the other way round', 'Parkuru ters yöne çevir')} onClick={() => ed.edit(L('Reverse the course', 'Parkuru ters çevir'), (m) => reverseCourse(m, course.id))} /></span> : undefined}>
      <ol class="ed-order" ref={list}>
        {course.gates.map((g, i) => {
          const ref = g.object ? refObject(g.object) : refGate(course.id, i);
          return (
            <li key={`${g.object ?? 'p'}${g.opening ?? 0}${i}`} class={`${sel.includes(ref) ? 'on' : ''} ${drag?.from === i ? 'held' : ''} ${drag && drag.to === i ? 'gap' : ''} ${drag && drag.to === course.gates.length && i === course.gates.length - 1 ? 'gap-end' : ''}`}>
              <span class="ed-num ed-grip" title={t(L('Drag to change the order', 'Sırayı değiştirmek için sürükle'))}
                onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDrag({ from: i, to: i }); }} onPointerMove={(e) => { if (drag) { const to = at(e.clientY); if (to !== drag.to) setDrag({ ...drag, to }); } }} onPointerUp={end} onPointerCancel={() => setDrag(null)}>{i + 1}</span>
              <button type="button" class="ed-order-name" onClick={(e) => { ed.setTool('select'); ed.setSelection([ref], e.shiftKey ? 'toggle' : 'set', false); }} onDblClick={() => ed.focusSelection()}>{nameOfGate(g, prefab)}{(g.opening ?? 0) > 0 && ` · ${g.opening! + 1}`}{i === 0 && isCircuit(course) && <em>{t(L('start', 'başlangıç'))}</em>}</button>
              <ToolButton icon={{ ed: 'flip' }} label={L('Turn around', 'Yönünü çevir')} onClick={() => ed.edit(L('Turn gate around', 'Kapıyı çevir'), (m) => flipGate(m, course.id, i))} />
              <ToolButton icon="close" label={L('Take out of the course', 'Parkurdan çıkar')} onClick={() => ed.edit(L('Take gate out', 'Kapıyı çıkar'), (m) => patchCourse(m, course.id, (c) => withGates(c, c.gates.filter((_, k) => k !== i))))} />
            </li>
          );
        })}
      </ol>
    </Section>
  );
}

function Clock({ course }: { course: CourseDef }) {
  const d = useDesigner(), ed = useEditor(), line = ed.line.value, bot = d.bot.value;
  if (course.gates.length < 2) return null;
  const rows: [string, string][] = line ? [[isCircuit(course) ? t(L('Lap, about', 'Tur, yaklaşık')) : t(L('Run, about', 'Geçiş, yaklaşık')), seconds(line.lap)], [t(L('Length', 'Uzunluk')), `${fmt(line.length)} m`], [t(L('Fastest part', 'En hızlı yer')), speed(line.topSpeed * 3.6)]] : [];
  const m = course.medals;
  const medal = (k: keyof CourseDef['medals'], v: number): void => { ed.edit(L('Medal time', 'Madalya süresi'), (x) => patchCourse(x, course.id, (c) => ({ ...c, medals: { ...c.medals, [k]: v } })), { key: `medal-${k}` }); };
  const NAMES: [keyof CourseDef['medals'], L10n][] = [['author', L('Author', 'Yapımcı')], ['gold', L('Gold', 'Altın')], ['silver', L('Silver', 'Gümüş')], ['bronze', L('Bronze', 'Bronz')]];
  return (
    <Section id="c-time" title={t(L('Time', 'Süre'))}>
      {line ? <Specs rows={rows} /> : <p class="ed-note">{t(L('No racing line through these gates. Look at their directions.', 'Bu kapılardan yarış çizgisi geçmiyor. Yönlerine bak.'))}</p>}
      <Button size="s" block icon="drone" disabled={bot.state === 'busy'} onClick={() => { void d.checkWithBot(); }}>{t(L('Let the autopilot fly it', 'Otopilot uçsun'))}</Button>
      {bot.state === 'busy' && <Progress label={t(L('The autopilot is flying', 'Otopilot uçuyor'))} />}
      {bot.state === 'failed' && <p class="ed-note ed-bad"><Icon name="warning" size={1} />{t(bot.why)}</p>}
      {bot.state === 'done' && <>
        <p class="ed-note ed-good"><Icon name="check" size={1} />{t(L(`Finished in ${seconds(bot.time)}, best lap ${seconds(Math.min(...(bot.laps.length ? bot.laps : [bot.time])))}, up to ${speed(bot.topSpeed * 3.6)}.`, `${seconds(bot.time)} ile bitirdi, en iyi tur ${seconds(Math.min(...(bot.laps.length ? bot.laps : [bot.time])))}, en çok ${speed(bot.topSpeed * 3.6)}.`))}</p>
        {bot.hit && <p class="ed-note ed-bad"><Icon name="warning" size={1} />{t(L('Something stands in the racing line.', 'Yarış çizgisinin üstünde bir şey duruyor.'))}<Button size="s" variant="ghost" onClick={() => { ed.setSelection([refObject(bot.hit!)]); ed.focusSelection(); }}>{t(L('Show it', 'Göster'))}</Button></p>}
        <Button size="s" block icon="medal" variant="plate" onClick={() => d.adoptMedals()}>{t(L('Set the medals from this run', 'Madalyaları bu uçuşa göre ayarla'))}</Button>
      </>}
      <div class="ed-medals">{NAMES.map(([k, n]) => <label key={k}><span class={`ed-medal ed-medal-${k}`}>{t(n)}</span><NumberField size="s" label={t(n)} value={m[k]} min={0} max={3600} step={0.1} unit={t(SECOND)} onChange={(v) => medal(k, v)} /></label>)}</div>
    </Section>
  );
}

const KINDS: { value: CourseDef['kind']; label: L10n }[] = [{ value: 'race', label: L('Laps', 'Turlu yarış') }, { value: 'sprint', label: L('Start to finish', 'Baştan sona') }, { value: 'freestyle_line', label: L('Freestyle line', 'Freestyle çizgisi') }, { value: 'whoop', label: L('Whoop race', 'Whoop yarışı') }];
function CourseSettings({ course }: { course: CourseDef }) {
  const ed = useEditor();
  const set = (label: L10n, patch: Partial<CourseDef>, key?: string): void => { ed.edit(label, (m) => patchCourse(m, course.id, (c) => ({ ...c, ...patch })), { key }); };
  return (
    <Section id="c-set" title={t(L('Rules and name', 'Kurallar ve ad'))}>
      <Select label={t(L('Kind of race', 'Yarış türü'))} value={course.kind} options={KINDS.map((k) => ({ value: k.value, label: t(k.label) }))} onChange={(kind) => set(L('Kind of race', 'Yarış türü'), { kind })} />
      {isCircuit(course) && <div class="ed-inline"><span class="ed-grow">{t(L('Laps', 'Tur sayısı'))}</span><IconButton size="s" variant="solid" icon="minus" label={t(L('One lap less', 'Bir tur az'))} disabled={course.laps <= 1} onClick={() => set(L('Laps', 'Tur sayısı'), { laps: course.laps - 1 }, 'laps')} /><NumberField size="s" label={t(L('Laps', 'Tur sayısı'))} value={course.laps} min={1} max={50} onChange={(laps) => set(L('Laps', 'Tur sayısı'), { laps }, 'laps')} /><IconButton size="s" variant="solid" icon="plus" label={t(L('One more lap', 'Bir tur fazla'))} disabled={course.laps >= 50} onClick={() => set(L('Laps', 'Tur sayısı'), { laps: course.laps + 1 }, 'laps')} /></div>}
      <TextField label={t(L('Name in English', 'İngilizce ad'))} value={course.name.en} maxLength={60} onChange={(en) => set(L('Rename course', 'Parkuru adlandır'), { name: { ...course.name, en } }, 'cname-en')} />
      <TextField label={t(L('Name in Turkish', 'Türkçe ad'))} value={course.name.tr} maxLength={60} onChange={(tr) => set(L('Rename course', 'Parkuru adlandır'), { name: { ...course.name, tr } }, 'cname-tr')} />
      <Toggle label={t(L('Turn new gates with the course', 'Yeni kapıları parkura göre döndür'))} value={ed.prefs.value.autoAim} onChange={(autoAim) => ed.patchPrefs({ autoAim })} />
    </Section>
  );
}
function CourseTabs() {
  const ed = useEditor(), map = ed.history.map.value, cur = ed.course.value;
  const add = (): void => { const c = newCourse(ed.map); ed.edit(L('New course', 'Yeni parkur'), (m) => ({ ...m, courses: [...m.courses, c] })); ed.courseId.value = c.id; ed.refreshCourse(); };
  const drop = async (): Promise<void> => {
    if (!cur) return;
    if (cur.gates.length && !(await confirm({ title: L('Delete this course?', 'Bu parkur silinsin mi?'), text: L('The gates stay on the map, only their order is deleted.', 'Kapılar haritada kalır, yalnızca sıraları silinir.'), yes: L('Delete course', 'Parkuru sil'), danger: true }))) return;
    ed.edit(L('Delete course', 'Parkuru sil'), (m) => ({ ...m, courses: m.courses.filter((c) => c.id !== cur.id) }));
    ed.refreshCourse();
  };
  return (
    <Section id="c-all" title={t(L('Courses on this map', 'Haritadaki parkurlar'))} open={map.courses.length > 1}>
      <SegmentedControl class="ed-courses" size="s" hideLabel label={t(L('Course', 'Parkur'))} options={map.courses.slice(0, 8).map((c) => ({ value: c.id, label: t(c.name) }))} value={cur?.id ?? ''} onChange={(id) => { ed.courseId.value = id; ed.refreshCourse(); }} />
      <div class="ed-inline"><Button size="s" icon="plus" onClick={add}>{t(L('New course', 'Yeni parkur'))}</Button><Button size="s" variant="ghost" icon="trash" onClick={() => { void drop(); }}>{t(L('Delete', 'Sil'))}</Button></div>
    </Section>
  );
}
