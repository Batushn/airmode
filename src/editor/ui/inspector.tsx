// What is selected: place, size and options of the pieces, and commands for them.
import { signal } from '@preact/signals';
import { Fragment } from 'preact';
import { L, t } from '../../core/i18n';
import type { L10n, ObjectDef, Vec3 } from '../../core/types';
import { getPrefab } from '../../world/prefabs/registry';
import { Button, Icon, Select, TextField, Toggle } from '../../ui/kit';
import { flipGate, patchCourse, patchGate } from '../course';
import { patchObjects, withParams } from '../ops';
import { parseRef, wrapDeg, type AlignMode, type Xform } from '../xform';
import { Section, ToolButton, VecField, fmt, useEditor, type AnyIcon } from './context';
import type { EdIconName } from './icons';
import { PieceImage } from './library';
import { nameOf } from './outliner';
import { ParamFields } from './params';

export function Inspector() {
  const ed = useEditor(), sel = ed.history.sel.value, map = ed.history.map.value;
  void ed.worldVersion.value;
  if (!sel.length || ed.tool.value === 'sculpt' || ed.tool.value === 'paint') return null;
  const objects = ed.selectedObjects(), only = sel.length === 1 ? parseRef(sel[0]) : null;
  if (sel.every((r) => { const p = parseRef(r); return p.kind === 'object' && !map.objects.some((o) => o.id === p.id); })) return null;
  return (
    <aside class="ed-right" data-hit aria-label={t(L('Selection', 'Seçim'))}>
      <Head objects={objects} count={sel.length} />
      <Placement />
      {objects.length > 0 && <Options objects={objects} />}
      {only?.kind === 'gate' && <GateBox course={only.course} index={only.index} />}
      {only?.kind === 'spot' && <SpotBox index={only.index} />}
      {objects.length > 0 && <Commands many={sel.length > 1} grouped={objects.some((o) => o.group)} />}
      {objects.length === 1 && <GateUse object={objects[0]} />}
    </aside>
  );
}

const KIND: Record<'object' | 'spawn' | 'gate' | 'spot', L10n> = { object: L('Piece', 'Parça'), spawn: L('Start block', 'Başlangıç noktası'), gate: L('Checkpoint', 'Kontrol noktası'), spot: L('Named spot', 'Adlandırılmış nokta') };
function Head({ objects, count }: { objects: ObjectDef[]; count: number }) {
  const ed = useEditor(), box = ed.selectionBox(), size = box && [box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z];
  const same = objects.length === count && objects.every((o) => o.prefab === objects[0].prefab);
  const title = !objects.length ? t(KIND[parseRef(ed.sel[0]).kind]) : same ? nameOf(objects[0]) : t(L(`${count} pieces`, `${count} parça`));
  return (
    <header class="ed-head">
      {same && <PieceImage key={objects[0].prefab} id={objects[0].prefab} />}
      <div><h2>{title}</h2><p class="t-num">{count === 1 && objects[0] ? objects[0].id : same && count > 1 ? `${count} ×` : ''}{size && objects.length > 0 && <span>{size.map((v) => fmt(v, v < 10 ? 2 : 0)).join(' × ')} m</span>}</p></div>
      <ToolButton icon="close" label={L('Deselect', 'Seçimi kaldır')} keys="Esc" onClick={() => ed.history.select([])} />
    </header>
  );
}

function Placement() {
  const ed = useEditor();
  // Without these the numbers would stay those of the first selection: a component without props is only drawn again for the signals it reads
  void ed.history.map.value; void ed.history.sel.value; void ed.worldVersion.value;
  const list = [...ed.xforms()], pr = ed.prefs.value;
  if (!list.length) return null;
  const first = list[0][1], diff = (k: 'pos' | 'rot' | 'scale'): [boolean, boolean, boolean] => [0, 1, 2].map((i) => list.some(([, x]) => Math.abs(x[k][i] - first[k][i]) > 5e-4)) as [boolean, boolean, boolean];
  const objects = ed.selectedObjects(), kinds = new Set(ed.sel.map((r) => parseRef(r).kind));
  const snapped = objects.length > 0 && objects.every((o) => o.snap);
  // Height is shown above the ground for pieces that stand on the terrain
  const lift = (x: Xform): Vec3 => (snapped ? [x.pos[0], x.pos[1] - ed.ground(x.pos[0], x.pos[2]), x.pos[2]] : x.pos);
  const set = (k: 'pos' | 'rot' | 'scale', axis: 0 | 1 | 2, v: number): void => {
    ed.transform(k === 'pos' ? L('Move', 'Taşı') : k === 'rot' ? L('Rotate', 'Döndür') : L('Scale', 'Ölçekle'), (l) => new Map([...l].map(([r, x]) => {
      const n: Xform = { pos: [...x.pos], rot: [...x.rot], scale: [...x.scale] };
      if (k === 'pos' && snapped) { const y = x.pos[1] - ed.ground(x.pos[0], x.pos[2]); if (axis !== 1) n.pos[axis] = v; n.pos[1] = ed.ground(n.pos[0], n.pos[2]) + (axis === 1 ? v : y); } else n[k][axis] = k === 'rot' ? wrapDeg(v) : k === 'scale' ? Math.max(0.02, v) : v;
      if (k === 'scale' && uniform) n.scale = [n.scale[axis], n.scale[axis], n.scale[axis]];
      return [r, n];
    })), `${k}${axis}`);
  };
  const uniform = list.every(([, x]) => x.scale[0] === x.scale[1] && x.scale[1] === x.scale[2]) && free.value !== ed.sel.join();
  return (
    <Section id="place" title={t(L('Position', 'Konum'))} end={objects.length > 0 && ed.hasTerrain ? <Toggle class="ed-mini" label={t(L('On the ground', 'Zeminde'))} value={snapped} onChange={(on) => setSnap(on)} /> : undefined}>
      <VecField label={t(L('Place', 'Yer'))} value={lift(first)} mixed={diff('pos')} step={pr.gridOn ? pr.grid : 0.1} onChange={(a, v) => set('pos', a, v)} />
      {!kinds.has('spawn') && !kinds.has('spot') ? <VecField label={t(L('Turn', 'Açı'))} value={first.rot} mixed={diff('rot')} step={pr.angle} onChange={(a, v) => set('rot', a, v)} />
        : <VecField label={t(L('Turn', 'Açı'))} value={first.rot} step={pr.angle} onChange={(a, v) => { if (a === 1) set('rot', a, v); }} />}
      {objects.length > 0 && <VecField label={t(L('Size', 'Boyut'))} value={first.scale} mixed={diff('scale')} step={0.05} onChange={(a, v) => set('scale', a, v)} />}
      {objects.length > 0 && <div class="ed-inline"><Toggle class="ed-mini" label={t(L('Keep proportions', 'Orantıyı koru'))} value={uniform} onChange={(on) => { free.value = on ? '' : ed.sel.join(); }} /><Button size="s" variant="ghost" icon="reset" onClick={() => resetTurn()}>{t(L('Straighten', 'Düzelt'))}</Button></div>}
    </Section>
  );
  function setSnap(on: boolean): void {
    ed.edit(on ? L('Follow the ground', 'Zemini izle') : L('Leave the ground', 'Zeminden ayır'), (m) => patchObjects(m, ed.selectedIds(), (o) => {
      if (!!o.snap === on) return o;
      const g = ed.ground(o.pos[0], o.pos[2]), { snap: _, ...rest } = o;
      return on ? { ...rest, snap: true, pos: [o.pos[0], Number((o.pos[1] - g).toFixed(3)), o.pos[2]] } : { ...rest, pos: [o.pos[0], Number((o.pos[1] + g).toFixed(3)), o.pos[2]] };
    }));
  }
  function resetTurn(): void { ed.transform(L('Straighten', 'Düzelt'), (l) => new Map([...l].map(([r, x]) => [r, { ...x, rot: [0, x.rot[1], 0], scale: [1, 1, 1] }]))); }
}
/** The selection whose three sizes are edited one by one. */
const free = signal('');

function Options({ objects }: { objects: ObjectDef[] }) {
  const ed = useEditor(), def = getPrefab(objects[0].prefab);
  if (!def || objects.some((o) => o.prefab !== def.id)) return <p class="ed-note">{t(L('Select pieces of one kind to change their options.', 'Seçeneklerini değiştirmek için aynı türden parçalar seç.'))}</p>;
  if (!def.params?.length) return null;
  const ids = new Set(objects.map((o) => o.id));
  return (
    <Section id="options" title={t(L('Options', 'Seçenekler'))} end={objects.some((o) => o.params) ? <Button size="s" variant="ghost" icon="reset" onClick={() => ed.edit(L('Reset options', 'Seçenekleri sıfırla'), (m) => patchObjects(m, ids, (o) => { const { params: _, ...rest } = o; return rest; }))}>{t(L('Reset', 'Sıfırla'))}</Button> : undefined}>
      <ParamFields def={def} list={objects} onChange={(patch, key) => ed.edit(L('Change options', 'Seçenekleri değiştir'), (m) => patchObjects(m, ids, (o) => withParams(o, def, patch)), { key: `param-${key}` })} />
    </Section>
  );
}

function Commands({ many, grouped }: { many: boolean; grouped: boolean }) {
  const ed = useEditor();
  const b = (icon: AnyIcon, label: L10n, keys: string | undefined, run: () => void) => <ToolButton icon={icon} label={label} keys={keys} onClick={run} />;
  const align = (axis: 0 | 1 | 2, name: L10n) => (
    <div class="ed-align" role="group" aria-label={t(name)}><span>{t(name)}</span>
      {(['min', 'center', 'max'] as AlignMode[]).map((m, i) => <ToolButton key={m} icon={{ ed: (['align_min', 'align_mid', 'align_max'] as EdIconName[])[i] }} label={m === 'min' ? L('Align to the low side', 'Küçük tarafa hizala') : m === 'center' ? L('Align the middles', 'Ortaları hizala') : L('Align to the high side', 'Büyük tarafa hizala')} onClick={() => ed.align(axis, m)} />)}
      <ToolButton icon={{ ed: 'spread' }} label={L('Same gaps', 'Eşit aralık')} onClick={() => ed.distribute(axis)} />
    </div>
  );
  return (
    <>
      <Section id="edit" title={t(L('Edit', 'Düzenle'))}>
        <div class="ed-grid">
          {b('copy', L('Duplicate', 'Çoğalt'), 'Ctrl D', () => ed.duplicateBeside())}
          {b({ ed: 'array' }, L('Array', 'Dizi'), 'B', () => { ed.dialog.value = 'array'; })}
          {b({ ed: 'mirror' }, L('Mirror left and right', 'Sağ-sol aynala'), 'M', () => ed.mirror('x'))}
          {b({ ed: 'flip' }, L('Turn by 180°', '180° çevir'), undefined, () => ed.turn(180))}
          {b({ ed: 'drop_in' }, L('Drop to the ground', 'Zemine indir'), 'V', () => ed.drop())}
          {grouped ? b({ ed: 'group' }, L('Ungroup', 'Grubu çöz'), 'Ctrl Shift G', () => ed.ungroup()) : b({ ed: 'group' }, L('Group', 'Grupla'), 'Ctrl G', () => ed.group())}
          {b('lock', L('Lock', 'Kilitle'), 'L', () => ed.setLocked(ed.selectedIds(), true))}
          {b({ ed: 'hide' }, L('Hide while editing', 'Düzenlerken gizle'), 'H', () => ed.setHidden(ed.selectedIds(), true))}
          {b('search', L('Select all of this kind', 'Bu türden hepsini seç'), undefined, () => ed.selectSame())}
          {b('trash', L('Delete', 'Sil'), 'Del', () => ed.remove())}
        </div>
      </Section>
      {many && <Section id="align" title={t(L('Align', 'Hizala'))}>{align(0, L('Left – right', 'Sol – sağ'))}{align(2, L('Front – back', 'Ön – arka'))}{align(1, L('Height', 'Yükseklik'))}</Section>}
    </>
  );
}

/** Makes a piece with an opening a gate of the course, or shows which number it is. */
function GateUse({ object }: { object: ObjectDef }) {
  const ed = useEditor(), c = ed.course.value, open = ed.stage.info(object.id)?.openings.length ?? 0;
  const at = c ? c.gates.flatMap((g, i) => (g.object === object.id ? [i] : [])) : [];
  if (!open && !at.length) return null;
  const add = (): void => {
    // A tower is flown opening by opening
    const used = new Set(at.map((i) => c!.gates[i].opening ?? 0)), opening = Array.from({ length: open }, (_, i) => i).find((i) => !used.has(i)) ?? 0;
    ed.history.begin(L('Add gate', 'Kapı ekle'));
    const id = ed.ensureCourse();
    ed.history.preview(patchCourse(ed.map, id, (x) => ({ ...x, gates: [...x.gates, { object: object.id, ...(opening ? { opening } : {}) }], line: undefined })));
    ed.history.commit();
  };
  return (
    <Section id="gate" title={t(L('In the course', 'Parkurda'))}>
      {at.length > 0 && c ? at.map((i) => <Fragment key={i}><GateRow course={c.id} index={i} /><GateBox course={c.id} index={i} openings={open} /></Fragment>) : <p class="ed-note">{t(L('This piece can be flown through.', 'Bu parçanın içinden uçulabilir.'))}</p>}
      {(open > 1 || !at.length) && <Button size="s" icon="plus" onClick={add}>{t(L('Add as next gate', 'Sıradaki kapı yap'))}</Button>}
    </Section>
  );
}
function GateRow({ course, index }: { course: string; index: number }) {
  const ed = useEditor();
  return <div class="ed-inline"><span class="ed-num">{index + 1}</span><span class="ed-grow">{t(L('Gate', 'Kapı'))}</span><Button size="s" icon="plus" title={t(L('Put a new gate between this one and the next', 'Bu kapıyla sonraki arasına yeni kapı koy'))} onClick={() => ed.gate.insertAfter(index)}>{t(L('Insert after', 'Ardına ekle'))}</Button><Button size="s" onClick={() => ed.edit(L('Turn gate around', 'Kapıyı çevir'), (m) => flipGate(m, course, index))}>{t(L('Turn around', 'Yönünü çevir'))}</Button></div>;
}
const GATE_KINDS: { value: 'gate' | 'flag' | 'dive' | 'checkpoint' | 'finish'; label: L10n }[] = [
  { value: 'gate', label: L('Gate', 'Kapı') }, { value: 'flag', label: L('Flag, pass on its side', 'Bayrak, yanından geç') }, { value: 'dive', label: L('Dive gate, from above', 'Dalış kapısı, yukarıdan') },
  { value: 'checkpoint', label: L('Checkpoint', 'Kontrol noktası') }, { value: 'finish', label: L('Finish', 'Bitiş') },
];
function GateBox({ course, index, openings = 0 }: { course: string; index: number; openings?: number }) {
  const ed = useEditor(), g = ed.history.map.value.courses.find((c) => c.id === course)?.gates[index];
  if (!g) return null;
  const set = (label: L10n, patch: Partial<typeof g>, key?: string): void => { ed.edit(label, (m) => patchCourse(m, course, (c) => patchGate(c, index, patch)), { key }); };
  return (
    <div class="ed-params">
      <Select label={t(L('Kind', 'Tür'))} value={g.kind ?? 'gate'} options={GATE_KINDS.map((k) => ({ value: k.value, label: t(k.label) }))} onChange={(kind) => set(L('Kind of gate', 'Kapı türü'), { kind: kind === 'gate' ? undefined : kind })} />
      {openings > 1 && <Select label={t(L('Opening', 'Açıklık'))} value={g.opening ?? 0} options={Array.from({ length: openings }, (_, i) => ({ value: i, label: String(i + 1) }))} onChange={(o) => set(L('Opening', 'Açıklık'), { opening: o || undefined })} />}
      <Toggle label={t(L('Both directions count', 'İki yön de geçerli'))} value={g.both ?? false} onChange={(both) => set(L('Direction', 'Yön'), { both: both || undefined })} />
      {!g.object && g.size && <VecSize value={g.size} onChange={(size) => set(L('Size of the checkpoint', 'Kontrol noktasının boyutu'), { size }, 'gate-size')} />}
    </div>
  );
}
function VecSize({ value, onChange }: { value: [number, number]; onChange: (v: [number, number]) => void }) {
  return <VecField label={t(L('Opening', 'Açıklık'))} value={[value[0], value[1], 0]} step={0.1} onChange={(a, v) => { if (a < 2) onChange(a === 0 ? [Math.max(0.2, v), value[1]] : [value[0], Math.max(0.2, v)]); }} />;
}
function SpotBox({ index }: { index: number }) {
  const ed = useEditor(), s = ed.history.map.value.spots?.[index];
  if (!s) return null;
  const name = (k: 'en' | 'tr', v: string): void => { ed.edit(L('Rename spot', 'Noktayı adlandır'), (m) => ({ ...m, spots: m.spots!.map((x, i) => (i === index ? { ...x, name: { ...x.name, [k]: v } } : x)) }), { key: `spot-${index}-${k}` }); };
  return (
    <Section title={t(L('Name', 'Ad'))}>
      <TextField label="English" value={s.name.en} maxLength={60} onChange={(v) => name('en', v)} /><TextField label="Türkçe" value={s.name.tr} maxLength={60} onChange={(v) => name('tr', v)} />
      <p class="ed-note"><Icon name="info" size={1} />{t(L('Spots are used for freestyle challenges and the preview flight.', 'Noktalar freestyle görevlerinde ve tanıtım uçuşunda kullanılır.'))}</p>
    </Section>
  );
}
