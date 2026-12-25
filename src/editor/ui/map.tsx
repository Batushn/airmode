// Everything about the map as a whole: name, description, limits, picture, budget and the full list of problems.
import { L, t } from '../../core/i18n';
import type { MapDef } from '../../core/types';
import { allDrones } from '../../ui/content';
import { Button, clickSound, Meter, SegmentedControl, Select, Slider, TextField } from '../../ui/kit';
import { bytes, CATEGORY, DIFFICULTY, SCALE } from '../../ui/lib/format';
import { formatMap } from '../codec';
import { mapWeight } from '../ops';
import { refSpot } from '../xform';
import { Section, fmt, useDesigner, useEditor } from './context';
import { ProblemList } from './problems';

/** What a medium computer draws at 60 fps, see docs/ARCHITECTURE.md. */
export const BUDGET = { triangles: 900_000, triangles_max: 1_800_000, calls: 450, calls_max: 700, lights: 8, lights_max: 24, file: 400_000, file_max: 2_000_000 };

export function MapPanel() {
  const ed = useEditor(), d = useDesigner(), map = ed.history.map.value;
  const set = <K extends keyof MapDef>(k: K, v: MapDef[K] | undefined, key?: string): void => {
    ed.edit(L('Map details', 'Harita bilgileri'), (m) => { const n = { ...m, [k]: v }; if (v === undefined) delete n[k]; return n; }, { key: `map-${key ?? k}` });
  };
  const here = (): void => { const c = ed.memory().camera; if (c.top) { ed.notify(L('Leave the view from above first (T).', 'Önce yukarıdan görünümden çık (T).'), 'warn'); return; } set('thumb', { pos: c.pos.map((v) => Math.round(v * 100) / 100) as [number, number, number], yaw: Math.round((c.yaw * 1800) / Math.PI) / 10, pitch: Math.round((c.pitch * 1800) / Math.PI) / 10 }); void d.takePicture(true).then(() => ed.notify(L('Picture taken.', 'Fotoğraf çekildi.'), 'ok')); };
  return (
    <div class="ed-scroll">
      <Budget />
      <ProblemList all />
      <Section id="m-name" title={t(L('Name', 'Ad'))}>
        <TextField label={t(L('In English', 'İngilizce'))} value={map.name.en} maxLength={60} onChange={(en) => set('name', { ...map.name, en }, 'name-en')} />
        <TextField label={t(L('In Turkish', 'Türkçe'))} value={map.name.tr} maxLength={60} onChange={(tr) => set('name', { ...map.name, tr }, 'name-tr')} />
        <LongText label={t(L('One sentence about it, English', 'Bir cümlelik tanıtım, İngilizce'))} value={map.blurb.en} onChange={(en) => set('blurb', { ...map.blurb, en }, 'blurb-en')} />
        <LongText label={t(L('One sentence about it, Turkish', 'Bir cümlelik tanıtım, Türkçe'))} value={map.blurb.tr} onChange={(tr) => set('blurb', { ...map.blurb, tr }, 'blurb-tr')} />
        <TextField label={t(L('Made by', 'Yapan'))} value={map.author} maxLength={40} onChange={(v) => set('author', v)} />
      </Section>
      <Section id="m-kind" title={t(L('Where it is listed', 'Listelendiği yer'))}>
        <Select label={t(L('Category', 'Kategori'))} value={map.category} options={(Object.keys(CATEGORY) as MapDef['category'][]).map((c) => ({ value: c, label: t(CATEGORY[c]) }))} onChange={(v) => set('category', v)} />
        <Select label={t(L('Difficulty', 'Zorluk'))} value={map.difficulty} options={DIFFICULTY.map((x, i) => ({ value: (i + 1) as MapDef['difficulty'], label: t(x) }))} onChange={(v) => set('difficulty', v)} />
        <SegmentedControl size="s" label={t(L('Made for', 'Kimin için'))} value={map.scale} options={(Object.keys(SCALE) as MapDef['scale'][]).map((s) => ({ value: s, label: t(SCALE[s]) }))} onChange={(v) => set('scale', v)} />
        <Select label={t(L('Drone that fits', 'Uygun drone'))} value={map.drone ?? ''} options={[{ value: '', label: t(L('Whatever the pilot flies', 'Pilotun kendi drone’u')) }, ...allDrones.value.filter((x) => x.id === map.drone || !x.id.startsWith('user')).map((x) => ({ value: x.id, label: x.name }))]} onChange={(v) => set('drone', v || undefined)} />
        <TextField label={t(L('Tags, separated by commas', 'Etiketler, virgülle ayır'))} value={map.tags.join(', ')} maxLength={160} onChange={(v) => { const tags = v.split(',').map((x) => x.trimStart()); set('tags', v.endsWith(',') ? tags : tags.filter(Boolean)); }} />
      </Section>
      <Section id="m-area" title={t(L('Flying area', 'Uçuş alanı'))}>
        <Slider compact label={t(L('Radius', 'Yarıçap'))} unit="m" min={5} max={1000} step={map.scale === 'whoop' ? 1 : 5} value={map.bounds.radius} onChange={(radius) => set('bounds', { ...map.bounds, radius }, 'radius')} />
        <Slider compact label={t(L('Ceiling', 'Tavan'))} unit="m" min={3} max={600} step={map.scale === 'whoop' ? 1 : 5} value={map.bounds.ceiling} onChange={(ceiling) => set('bounds', { ...map.bounds, ceiling }, 'ceiling')} />
        <p class="ed-note">{t(L('A pilot who leaves this area is warned and then put back.', 'Bu alandan çıkan pilot önce uyarılır, sonra geri alınır.'))}</p>
      </Section>
      <Section id="m-spots" title={t(L('Named spots', 'Adlandırılmış noktalar'))} open={false}>
        <p class="ed-note">{t(L('For freestyle challenges and the fly-through in the menu.', 'Freestyle görevleri ve menüdeki tanıtım uçuşu için.'))}</p>
        {(map.spots ?? []).map((s, i) => <button key={i} type="button" class="ed-row" onClick={() => { clickSound(); ed.setSelection([refSpot(i)]); ed.focusSelection(); }}><span class="ed-num">{i + 1}</span>{t(s.name)}</button>)}
        <Button size="s" icon="plus" onClick={() => ed.point.arm('spot')}>{t(L('Add a spot', 'Nokta ekle'))}</Button>
      </Section>
      <Section id="m-pic" title={t(L('Picture and versions', 'Fotoğraf ve sürümler'))}>
        <Button block size="s" icon="camera" onClick={here}>{t(L('Use this view as the picture', 'Bu görüntüyü fotoğraf yap'))}</Button>
        <Button block size="s" icon="replay" onClick={() => { ed.dialog.value = 'versions'; }}>{t(L('Older versions', 'Eski sürümler'))}</Button>
        <Button block size="s" icon="upload" onClick={() => { ed.dialog.value = 'publish'; }}>{t(L('Put it into the game', 'Oyuna eklet'))}</Button>
      </Section>
    </div>
  );
}

function LongText({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return <label class="ed-long"><span>{label}</span><textarea rows={2} maxLength={240} value={value} onInput={(e) => onChange(e.currentTarget.value)} /></label>;
}

function Budget() {
  const ed = useEditor(), s = ed.stats.value, map = ed.history.map.value, w = mapWeight(map), B = BUDGET;
  // Only lamps that light the scene live cost time in every frame, the others are part of the calculated light
  const lights = ed.stage.world.lights.filter((l) => l.def.realtime).length, file = formatMapSize(map);
  void ed.worldVersion.value;
  const heavy = s.triangles > B.triangles_max || s.calls > B.calls_max;
  return (
    <Section id="m-budget" title={t(L('Weight of the map', 'Haritanın ağırlığı'))}>
      <Meter label={t(L('Triangles in view', 'Görünen üçgenler'))} value={s.triangles} max={B.triangles_max * 1.25} warn={B.triangles} bad={B.triangles_max} marks={[{ at: B.triangles }]} format={(v) => `${(v / 1e6).toFixed(2)} M`} />
      <Meter label={t(L('Draw calls', 'Çizim çağrıları'))} value={s.calls} max={B.calls_max * 1.25} warn={B.calls} bad={B.calls_max} marks={[{ at: B.calls }]} format={(v) => fmt(v)} />
      <Meter label={t(L('Live lamps', 'Canlı lambalar'))} value={lights} max={B.lights_max * 1.25} warn={B.lights} bad={B.lights_max} marks={[{ at: B.lights }]} format={(v) => fmt(v)} />
      <Meter label={t(L('Size of the file', 'Dosya boyutu'))} value={file} max={B.file_max * 1.1} warn={B.file} bad={B.file_max} marks={[{ at: B.file }]} format={bytes} />
      <p class="ed-note t-num">{t(L(`${fmt(w.objects)} pieces, ${fmt(w.scatter)} plants`, `${fmt(w.objects)} parça, ${fmt(w.scatter)} bitki`))}</p>
      <p class="ed-note">{heavy ? t(L('Slow computers will struggle here. Fewer different pieces and fewer plants help most.', 'Yavaş bilgisayarlar burada zorlanır. En çok parça çeşidini ve bitki sayısını azaltmak işe yarar.')) : t(L('Values are for the view you have right now. The mark is what a medium computer handles.', 'Değerler şu anki görüntü için. İşaret, orta seviye bir bilgisayarın sınırı.'))}</p>
    </Section>
  );
}
const sizes = new WeakMap<MapDef, number>();
const formatMapSize = (m: MapDef): number => { let n = sizes.get(m); if (n === undefined) sizes.set(m, (n = formatMap(m).length)); return n; };
