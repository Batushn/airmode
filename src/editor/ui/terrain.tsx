// Ground: shape it, sculpt it, paint it, plant on it, flood it.
import { signal } from '@preact/signals';
import { useState } from 'preact/hooks';
import { L, t } from '../../core/i18n';
import type { L10n, MapDef, ScatterDef, TerrainDef, TerrainLayer, TerrainOp } from '../../core/types';
import { Button, clickSound, ColorField, IconButton, SegmentedControl, Select, Slider, Toggle } from '../../ui/kit';
import { getPrefab } from '../../world/prefabs/registry';
import { decodePaint, decodeSculpt, encodePaint, encodeSculpt, resamplePaint, resampleSculpt, type SculptTool } from '../brush';
import { GROUND, groundName, HORIZONS, mixes, PALETTES, SHAPES, withRoad } from '../presets';
import { templateById } from '../templates';
import { areaSize, patchRule, type ScatterMode } from '../tools/scatter';
import { round } from '../xform';
import { Glyph, Section, fmt, useDesigner, useEditor } from './context';
import type { EdIconName } from './icons';
import { PieceImage } from './library';

type Part = 'shape' | 'sculpt' | 'paint' | 'plants' | 'water';
const part = signal<Part>('shape');
const PARTS: { value: Part; label: L10n; icon: EdIconName | 'wind' }[] = [
  { value: 'shape', label: L('Shape', 'Biçim'), icon: 'terrain' }, { value: 'sculpt', label: L('Sculpt', 'Yontma'), icon: 'raise' }, { value: 'paint', label: L('Ground', 'Zemin'), icon: 'brush' },
  { value: 'plants', label: L('Plants', 'Bitkiler'), icon: 'tree' }, { value: 'water', label: L('Water', 'Su'), icon: 'smooth' },
];

export function TerrainPanel() {
  const ed = useEditor(), terrain = ed.history.map.value.terrain, p = part.value;
  const go = (v: Part): void => { clickSound(); part.value = v; ed.setTool(v === 'sculpt' ? 'sculpt' : v === 'paint' ? 'paint' : 'select'); };
  if (!terrain) {
    return (
      <div class="ed-scroll"><div class="ed-lead">
        <p>{t(L('This map has no terrain. That is right for rooms and halls. For an outdoor map add one:', 'Bu haritada arazi yok. Odalar ve salonlar için doğrusu bu. Açık hava haritası için ekle:'))}</p>
        <Button variant="primary" block icon="plus" onClick={() => ed.edit(L('Add terrain', 'Arazi ekle'), (m) => ({ ...m, terrain: templateById('field')!.make('').terrain }))}>{t(L('Add terrain', 'Arazi ekle'))}</Button>
      </div></div>
    );
  }
  return (
    <>
      <div class="ed-parts" role="tablist" aria-label={t(L('Terrain tools', 'Arazi araçları'))}>
        {PARTS.map((x) => <button key={x.value} type="button" role="tab" aria-selected={p === x.value} onClick={() => go(x.value)}><Glyph icon={x.icon === 'wind' ? 'wind' : { ed: x.icon }} size={1.4} /><span>{t(x.label)}</span></button>)}
      </div>
      <div class="ed-scroll">
        {p === 'shape' && <ShapePart terrain={terrain} />}{p === 'sculpt' && <SculptPart terrain={terrain} />}{p === 'paint' && <GroundPart terrain={terrain} />}{p === 'plants' && <Plants />}{p === 'water' && <WaterPart />}
      </div>
    </>
  );
}

const useTerrain = () => {
  const ed = useEditor();
  return (label: L10n, fn: (x: TerrainDef) => TerrainDef, key?: string): void => { ed.edit(label, (m) => (m.terrain ? { ...m, terrain: fn(m.terrain) } : m), { key }); };
};
const tidy = <T extends object>(o: T): T => { for (const k of Object.keys(o) as (keyof T)[]) if (o[k] === undefined) delete o[k]; return o; };

// ───────────────────────── shape

const SIZES = [64, 100, 150, 200, 300, 400, 600, 900, 1200, 1600], RESOLUTIONS = [129, 257, 513, 1025] as const;
const height = signal(1), seedNo = signal(1);
/** The shape that was chosen last, as long as the map still has exactly its steps: with another map, after an undo or a step of one's own nothing is chosen. */
const lastShape = signal<{ id: string; ops: TerrainOp[] } | null>(null);

function ShapePart({ terrain: d }: { terrain: TerrainDef }) {
  const ed = useEditor(), edit = useTerrain();
  const chosen = lastShape.value?.ops === d.ops ? lastShape.value.id : '';
  const apply = (id: string, k = height.peek(), seed = seedNo.peek()): void => { const ops = SHAPES.find((s) => s.id === id)!.ops(d.size, k, seed); lastShape.value = { id, ops }; edit(L('Shape the terrain', 'Araziyi biçimlendir'), (x) => ({ ...x, ops }), 'shape'); };
  // Sculpting and paint stay at the same place on the ground when size or detail change
  const resize = (size: number, resolution: TerrainDef['resolution'], bounds?: MapDef['bounds']): void => { ed.edit(L('Size of the terrain', 'Arazi boyutu'), (m) => {
    const x = m.terrain!, sculpt = x.sculpt ? encodeSculpt(resampleSculpt(decodeSculpt(x.sculpt, x.resolution), { n: x.resolution, size: x.size }, { n: resolution, size })) : undefined;
    const paint = x.paint && size !== x.size ? encodePaint(resamplePaint(decodePaint(x.paint), x.size, size)) : x.paint;
    return { ...m, terrain: tidy({ ...x, size, resolution, sculpt, paint }), ...(bounds ? { bounds } : {}) };
  }); };
  const setSize = (size: number): void => {
    const resolution = size > 900 ? 1025 : size > 400 ? 513 : size > 120 ? 257 : 129;
    resize(size, resolution, { ...ed.map.bounds, radius: Math.round(size * 0.48) });
  };
  return (
    <>
      <Section title={t(L('Landscape', 'Yer şekli'))}>
        <div class="ed-shapes">{SHAPES.map((s) => <button key={s.id} type="button" aria-pressed={chosen === s.id} onClick={() => { clickSound(); apply(s.id); }}><Profile ops={s.id} /><span>{t(s.name)}</span></button>)}</div>
        {chosen && chosen !== 'flat' && <>
          <Slider compact label={t(L('Height', 'Yükseklik'))} min={0.1} max={2} step={0.05} default={1} value={height.value} onChange={(v) => { height.value = v; }} onCommit={(v) => apply(chosen, v)} />
          <Button size="s" icon="reset" onClick={() => { seedNo.value = 1 + Math.floor(Math.random() * 9999); apply(chosen); }}>{t(L('Another one', 'Başka bir tane'))}</Button>
        </>}
      </Section>
      <Section id="t-size" title={t(L('Size and view', 'Boyut ve ufuk'))}>
        <Select label={t(L('Side of the square', 'Karenin kenarı'))} value={SIZES.includes(d.size) ? d.size : 0} options={[...(SIZES.includes(d.size) ? [] : [{ value: 0, label: `${fmt(d.size)} m` }]), ...SIZES.map((s) => ({ value: s, label: `${s} m` }))]} onChange={(s) => { if (s) setSize(s); }} />
        <Select label={t(L('Detail', 'Ayrıntı'))} hint={t(L(`One point every ${(d.size / (d.resolution - 1)).toFixed(2)} m`, `Her ${(d.size / (d.resolution - 1)).toFixed(2)} metrede bir nokta`))} value={d.resolution} options={RESOLUTIONS.map((r) => ({ value: r, label: `${r} × ${r}` }))} onChange={(r) => resize(d.size, r)} />
        <Select label={t(L('Around the map', 'Haritanın çevresi'))} value={d.horizon ?? 'none'} options={(Object.keys(HORIZONS) as (keyof typeof HORIZONS)[]).map((h) => ({ value: h, label: t(HORIZONS[h]) }))} onChange={(horizon) => edit(L('Horizon', 'Ufuk'), (x) => ({ ...x, horizon }))} />
      </Section>
      <Section id="t-ops" title={t(L('Steps of the generator', 'Üreticinin adımları'))} open={false}><Ops ops={d.ops} /></Section>
    </>
  );
}
/** Little cross-section, so that the names do not have to be read. */
function Profile({ ops }: { ops: string }) {
  const d: Record<string, string> = {
    flat: 'M0 22H60', rolling: 'M0 20c10-5 16-5 24-1s18 3 36-3', hills: 'M0 24c8-2 10-14 18-14s9 9 16 8 10-10 16-9 6 6 10 8', mountains: 'M0 27 12 14l6 5L31 3l9 13 6-5 14 15', canyon: 'M0 8h17l3 15h18l3-14h19',
    terraces: 'M0 6h9v6h9v6h9v6h9v-6h9v-6h9V6h6', dunes: 'M0 22c10-1 14-10 20-10 2 5 3 8 8 8 8 0 12-9 18-9 2 6 4 9 14 10', coast: 'M0 8h26l3 9c10 2 14 6 31 7', crater: 'M0 23c8 0 12-13 17-13 5 0 5 12 13 12s8-12 13-12 9 13 17 13',
  };
  return <svg viewBox="0 0 60 30" aria-hidden="true"><path d={`${d[ops] ?? d.flat}V30H0z`} /></svg>;
}

type Field = [key: string, label: L10n, min: number, max: number, step: number];
const F = {
  height: (a = -200, b = 400): Field => ['height', L('Height', 'Yükseklik'), a, b, 0.5], amp: (): Field => ['amp', L('Height', 'Yükseklik'), 0, 200, 0.5], freq: (): Field => ['freq', L('Frequency', 'Sıklık'), 0.001, 0.1, 0.001], octaves: (): Field => ['octaves', L('Detail', 'Ayrıntı'), 1, 9, 1],
  seed: (): Field => ['seed', L('Variation', 'Varyasyon'), 0, 999, 1], warp: (): Field => ['warp', L('Bend', 'Bükülme'), 0, 1.5, 0.05], x: (): Field => ['x', L('Place X', 'Yer X'), -800, 800, 1], z: (): Field => ['z', L('Place Z', 'Yer Z'), -800, 800, 1],
  noise: (): Field => ['noise', L('Rough edge', 'Kaba kenar'), 0, 1, 0.05], strength: (): Field => ['strength', L('Strength', 'Güç'), 0, 1, 0.05],
};
const OPS: Record<TerrainOp['op'], { name: L10n; fields: Field[]; make: (size: number) => TerrainOp }> = {
  flat: { name: L('Level', 'Düzlük'), fields: [F.height()], make: () => ({ op: 'flat', height: 0 }) },
  fbm: { name: L('Hills', 'Tepeler'), fields: [F.amp(), F.freq(), F.octaves(), F.warp(), F.seed()], make: (s) => ({ op: 'fbm', amp: round(s * 0.03, 0.5), freq: round(3 / s, 0.001), octaves: 5, seed: 1 }) },
  ridged: { name: L('Ridges', 'Sırtlar'), fields: [F.amp(), F.freq(), F.octaves(), F.warp(), F.seed()], make: (s) => ({ op: 'ridged', amp: round(s * 0.12, 0.5), freq: round(2 / s, 0.001), octaves: 6, seed: 1 }) },
  billow: { name: L('Dunes', 'Kumullar'), fields: [F.amp(), F.freq(), F.octaves(), F.warp(), F.seed()], make: (s) => ({ op: 'billow', amp: round(s * 0.03, 0.5), freq: round(4 / s, 0.001), octaves: 3, seed: 1 }) },
  terrace: { name: L('Terraces', 'Teraslar'), fields: [['steps', L('Steps', 'Basamak'), 2, 24, 1], ['sharpness', L('Sharp edges', 'Keskin kenar'), 0, 1, 0.05], F.strength()], make: () => ({ op: 'terrace', steps: 6, sharpness: 0.7, strength: 0.8 }) },
  canyon: { name: L('Canyon', 'Kanyon'), fields: [['width', L('Width', 'Genişlik'), 5, 300, 1], ['depth', L('Depth', 'Derinlik'), 0, 200, 1], ['wall', L('Steep walls', 'Dik duvar'), 0, 1, 0.05], F.noise()], make: (s) => ({ op: 'canyon', path: [[-s / 2, 0], [-s / 6, s / 10], [s / 6, -s / 10], [s / 2, 0]], width: round(s * 0.12, 1), depth: round(s * 0.05, 1), wall: 0.6, noise: 0.3 }) },
  mound: { name: L('Single hill or pit', 'Tek tepe ya da çukur'), fields: [F.x(), F.z(), ['radius', L('Radius', 'Yarıçap'), 1, 500, 1], F.height(), F.noise()], make: (s) => ({ op: 'mound', x: 0, z: 0, radius: round(s * 0.12, 1), height: round(s * 0.03, 0.5), shape: 'smooth' }) },
  mask_radial: { name: L('Level a circle', 'Daireyi düzle'), fields: [F.x(), F.z(), ['inner', L('Flat radius', 'Düz yarıçap'), 0, 500, 1], ['outer', L('Outer radius', 'Dış yarıçap'), 1, 800, 1], ['target', L('Height', 'Yükseklik'), -100, 300, 0.5]], make: (s) => ({ op: 'mask_radial', x: 0, z: 0, inner: round(s * 0.08, 1), outer: round(s * 0.16, 1), target: 0 }) },
  mask_rect: { name: L('Level a rectangle', 'Dikdörtgeni düzle'), fields: [F.x(), F.z(), ['hx', L('Half width', 'Yarı genişlik'), 1, 500, 1], ['hz', L('Half length', 'Yarı uzunluk'), 1, 500, 1], ['rot', L('Turn', 'Açı'), -180, 180, 1], ['falloff', L('Soft edge', 'Yumuşak kenar'), 0, 100, 1], ['target', L('Height', 'Yükseklik'), -100, 300, 0.5]], make: (s) => ({ op: 'mask_rect', x: 0, z: 0, hx: round(s * 0.12, 1), hz: round(s * 0.08, 1), falloff: 8, target: 0 }) },
  coast: { name: L('Coast', 'Kıyı'), fields: [['angle', L('Direction of the sea', 'Denizin yönü'), 0, 360, 5], ['offset', L('Distance', 'Uzaklık'), -500, 500, 1], ['width', L('Beach width', 'Kumsal genişliği'), 1, 200, 1], ['depth', L('Sea depth', 'Deniz derinliği'), 0, 80, 1], ['cliff', L('Cliff', 'Falez'), 0, 120, 1], F.noise()], make: (s) => ({ op: 'coast', angle: 90, offset: round(s * 0.15, 1), width: round(s * 0.08, 1), depth: round(s * 0.03, 1), cliff: 0, noise: 0.4 }) },
  path: { name: L('Road', 'Yol'), fields: [['width', L('Width', 'Genişlik'), 0.5, 40, 0.5], ['falloff', L('Soft edge', 'Yumuşak kenar'), 0, 30, 0.5], ['smooth', L('Even', 'Düzgünlük'), 0, 60, 1], ['lower', L('Sunk by', 'Gömülme'), 0, 3, 0.05]], make: (s) => ({ op: 'path', points: [[-s / 2, s / 8], [-s / 6, 0], [s / 6, s / 12], [s / 2, -s / 8]], width: 4, falloff: 3, smooth: 12, lower: 0.1 }) },
  erode: { name: L('Rivers and gullies', 'Akarsu aşınması'), fields: [['iterations', L('Time', 'Süre'), 0, 200, 5], F.strength(), F.seed()], make: () => ({ op: 'erode', iterations: 50, strength: 0.6, seed: 1 }) },
  thermal: { name: L('Loose slopes', 'Yamaç döküntüsü'), fields: [['iterations', L('Time', 'Süre'), 0, 60, 1], ['angle', L('Steepest slope', 'En dik yamaç'), 10, 70, 1]], make: () => ({ op: 'thermal', iterations: 12, angle: 38 }) },
};
function Ops({ ops }: { ops: TerrainOp[] }) {
  const ed = useEditor(), edit = useTerrain(), [open, setOpen] = useState(-1), size = ed.map.terrain!.size;
  const set = (i: number, o: TerrainOp | null, key?: string): void => edit(L('Change terrain step', 'Arazi adımını değiştir'), (x) => ({ ...x, ops: x.ops.flatMap((v, k) => (k === i ? (o ? [o] : []) : [v])) }), key);
  const move = (i: number, d: number): void => { edit(L('Change terrain step', 'Arazi adımını değiştir'), (x) => { const l = [...x.ops]; const [o] = l.splice(i, 1); l.splice(i + d, 0, o); return { ...x, ops: l }; }); setOpen(i + d); };
  // The step follows the clicked points only when the curve is finished: every change shapes the whole terrain anew
  const draw = (i: number, key: 'path' | 'points'): void => ed.path.ask(null, (_, pts) => set(i, { ...ed.map.terrain!.ops[i], [key]: pts.map((p) => [round(p[0], 0.1), round(p[2], 0.1)]) } as TerrainOp));
  return (
    <>
      <ol class="ed-ops">{ops.map((o, i) => (
        <li key={i}>
          <div class="ed-inline"><button type="button" class="ed-grow ed-link" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}><span class="ed-num">{i + 1}</span>{t(OPS[o.op].name)}</button>
            <IconButton size="s" icon="up" label={t(L('Earlier', 'Öne al'))} disabled={!i} onClick={() => move(i, -1)} /><IconButton size="s" icon="down" label={t(L('Later', 'Sona al'))} disabled={i === ops.length - 1} onClick={() => move(i, 1)} /><IconButton size="s" icon="trash" label={t(L('Delete', 'Sil'))} onClick={() => set(i, null)} /></div>
          {open === i && <div class="ed-params">
            {OPS[o.op].fields.map(([k, label, a, b, s]) => { const v = Number((o as unknown as Record<string, number | undefined>)[k] ?? 0); return <LazySlider key={k} label={t(label)} min={Math.min(a, v)} max={Math.max(b, v)} step={s} value={v} onCommit={(n) => set(i, { ...o, [k]: n } as TerrainOp, `op${i}${k}`)} />; })}
            {o.op === 'mound' && <Select label={t(L('Form', 'Biçim'))} value={o.shape ?? 'smooth'} options={[{ value: 'smooth' as const, label: t(L('Round', 'Yuvarlak')) }, { value: 'cone' as const, label: t(L('Cone', 'Koni')) }, { value: 'plateau' as const, label: t(L('Plateau', 'Plato')) }, { value: 'crater' as const, label: t(L('Crater', 'Krater')) }]} onChange={(shape) => set(i, { ...o, shape })} />}
            {(o.op === 'canyon' || o.op === 'path') && <Button size="s" icon="edit" onClick={() => draw(i, o.op === 'canyon' ? 'path' : 'points')}>{t(L('Draw the curve', 'Eğriyi çiz'))}</Button>}
            {'x' in o && 'z' in o && <Button size="s" icon="map" onClick={() => ed.point.arm('center', (p) => set(i, { ...ed.map.terrain!.ops[i], x: round(p[0], 0.5), z: round(p[2], 0.5) } as TerrainOp))}>{t(L('Pick the place', 'Yerini göster'))}</Button>}
          </div>}
        </li>
      ))}</ol>
      <Select label={t(L('Add a step', 'Adım ekle'))} value="" options={[{ value: '' as TerrainOp['op'] | '', label: t(L('Choose', 'Seç')) }, ...(Object.keys(OPS) as TerrainOp['op'][]).map((k) => ({ value: k as TerrainOp['op'] | '', label: t(OPS[k].name) }))]}
        onChange={(k) => { if (k) { edit(L('Add terrain step', 'Arazi adımı ekle'), (x) => { const n = { ...x, ops: [...x.ops, OPS[k].make(size)] }; return k === 'path' ? withRoad(n) : n; }); setOpen(ops.length); } }} />
    </>
  );
}
/** Slider for work that is too slow to follow the hand: the number moves at once, the terrain when the hand lets go. */
function LazySlider({ value, onCommit, ...rest }: { label: string; min: number; max: number; step: number; value: number; onCommit: (v: number) => void }) {
  const [v, set] = useState<number | null>(null);
  return <Slider compact {...rest} value={v ?? value} onChange={set} onCommit={(n) => { set(null); onCommit(n); }} />;
}

// ───────────────────────── sculpt

const BRUSHES: { id: SculptTool; label: L10n }[] = [
  { id: 'raise', label: L('Raise', 'Yükselt') }, { id: 'lower', label: L('Lower', 'Alçalt') }, { id: 'smooth', label: L('Smooth', 'Yumuşat') }, { id: 'flatten', label: L('Flatten', 'Düzle') }, { id: 'ramp', label: L('Ramp', 'Rampa') }, { id: 'noise', label: L('Roughen', 'Pürüzle') }, { id: 'erode', label: L('Erode', 'Aşındır') },
];
function BrushSliders({ which }: { which: 'sculpt' | 'paint' }) {
  const ed = useEditor(), tool = ed[which], b = tool.brush.value, ramp = which === 'sculpt' && ed.sculpt.mode.value === 'ramp';
  return (
    <>
      <Slider compact label={t(L('Size', 'Boyut'))} unit="m" min={0.5} max={Math.round(ed.stage.size / 3)} step={0.5} value={b.radius} onChange={(radius) => tool.patch({ radius })} />
      {!ramp && <Slider compact label={t(L('Strength', 'Güç'))} min={0.05} max={1} step={0.05} default={0.5} value={b.strength} onChange={(strength) => tool.patch({ strength })} />}
      <Slider compact label={t(L('Hard edge', 'Sert kenar'))} min={0} max={1} step={0.05} default={0.2} value={b.hardness} onChange={(hardness) => tool.patch({ hardness })} />
    </>
  );
}
function SculptPart({ terrain }: { terrain: TerrainDef }) {
  const ed = useEditor(), edit = useTerrain(), mode = ed.sculpt.mode.value, on = ed.tool.value === 'sculpt';
  return (
    <>
      <Section title={t(L('Brush', 'Fırça'))}>
        <div class="ed-brushes">{BRUSHES.map((b) => <button key={b.id} type="button" aria-pressed={on && mode === b.id} onClick={() => { clickSound(); ed.sculpt.mode.value = b.id; ed.setTool('sculpt'); ed.refreshHints(); }}><Glyph icon={{ ed: b.id }} size={1.6} /><span>{t(b.label)}</span></button>)}</div>
        <BrushSliders which="sculpt" />
        <p class="ed-note">{t(mode === 'ramp' ? L('Drag from the foot of the ramp to its top. Both ends keep the height they have now.', 'Rampanın dibinden tepesine sürükle. İki uç şimdiki yüksekliğinde kalır.') : L('Hold Shift to smooth, Alt to turn the brush around.', 'Shift basılıyken yumuşatır, Alt fırçayı tersine çevirir.'))}</p>
      </Section>
      {terrain.sculpt && <Button size="s" variant="ghost" icon="reset" onClick={() => edit(L('Remove all sculpting', 'Tüm yontmayı kaldır'), (x) => tidy({ ...x, sculpt: undefined }))}>{t(L('Remove all sculpting', 'Tüm yontmayı kaldır'))}</Button>}
    </>
  );
}

// ───────────────────────── ground materials

function TextureTile({ id, on, onClick, label }: { id: string; on?: boolean; onClick: () => void; label: string }) {
  const url = useDesigner().thumbs?.texture(id).value;
  return <button type="button" class="ed-tex" aria-pressed={on} title={label} onClick={() => { clickSound(); onClick(); }}><span class="ed-pic">{url && <img src={url} alt="" />}</span><span>{label}</span></button>;
}
function GroundPart({ terrain: d }: { terrain: TerrainDef }) {
  const ed = useEditor(), edit = useTerrain(), channel = ed.paint.channel.value, on = ed.tool.value === 'paint', [open, setOpen] = useState(-1);
  const painted = d.layers.flatMap((l, i) => (l.mask?.startsWith('paint') ? [{ l, i, ch: Number(l.mask.slice(5)) }] : []));
  const setLayer = (i: number, patch: Partial<TerrainLayer>, key?: string): void => edit(L('Ground material', 'Zemin malzemesi'), (x) => ({ ...x, layers: x.layers.map((l, k) => (k === i ? tidy({ ...l, ...patch }) : l)) }), key);
  const freeCh = [0, 1, 2, 3].find((c) => !painted.some((p) => p.ch === c));
  const known = Object.keys(GROUND).filter((id) => ed.host.engine.assets.has('texture', id));
  return (
    <>
      <Section title={t(L('Paint', 'Boya'))}>
        <div class="ed-texs">
          {painted.map(({ l, ch }) => <TextureTile key={ch} id={l.texture} label={t(groundName(l.texture))} on={on && channel === ch} onClick={() => { ed.paint.channel.value = ch; ed.setTool('paint'); }} />)}
          <button type="button" class="ed-tex" aria-pressed={on && channel === -1} onClick={() => { clickSound(); ed.paint.channel.value = -1; ed.setTool('paint'); }}><span class="ed-pic ed-pic-icon"><Glyph icon="reset" size={1.6} /></span><span>{t(L('Remove paint', 'Boyayı sil'))}</span></button>
        </div>
        <BrushSliders which="paint" />
      </Section>
      <Section title={t(L('Look', 'Görünüm'))}><div class="ed-chips">{PALETTES.map((p) => <button key={p.id} type="button" class="ed-chip" onClick={() => { clickSound(); edit(L('Look of the ground', 'Zemin görünümü'), (x) => tidy(withRoad({ ...x, layers: structuredClone(p.layers), grass: p.grass && { ...p.grass } }))); }}>{t(p.name)}</button>)}</div></Section>
      <Section id="t-layers" title={t(L('Materials', 'Malzemeler'))} end={d.layers.length < 6 && freeCh !== undefined ? <IconButton size="s" icon="plus" label={t(L('Add a material to paint with', 'Boyamak için malzeme ekle'))} onClick={() => { edit(L('Add material', 'Malzeme ekle'), (x) => ({ ...x, layers: [...x.layers, { texture: 'gravel_ground_01', mask: `paint${freeCh}` as TerrainLayer['mask'], material: 'dirt' as const, noise: 0.3 }] })); setOpen(d.layers.length); }} /> : undefined}>
        <ol class="ed-ops">{d.layers.map((l, i) => (
          <li key={i}>
            <div class="ed-inline"><button type="button" class="ed-grow ed-link" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}><TexDot id={l.texture} />{t(groundName(l.texture))}<em>{t(where(l, i))}</em></button>{i > 0 && <IconButton size="s" icon="trash" label={t(L('Delete', 'Sil'))} onClick={() => edit(L('Remove material', 'Malzemeyi kaldır'), (x) => ({ ...x, layers: x.layers.filter((_, k) => k !== i) }))} />}</div>
            {open === i && <div class="ed-params">
              <div class="ed-texs ed-texs-s">{known.map((id) => <TextureTile key={id} id={id} label={t(groundName(id))} on={id === l.texture} onClick={() => setLayer(i, { texture: id, material: undefined })} />)}</div>
              {i > 0 && !l.mask?.startsWith('paint') && <Select label={t(L('Shows on', 'Göründüğü yer'))} value={l.slope ? 'slope' : l.mask ?? 'noise'} options={[{ value: 'slope', label: t(L('Steep slopes', 'Dik yamaçlar')) }, { value: 'noise', label: t(L('Patches', 'Lekeler')) }, { value: 'flow', label: t(L('Where water runs', 'Su yolları')) }, { value: 'sediment', label: t(L('Deposits', 'Birikintiler')) }, { value: 'rock', label: t(L('Bare rock', 'Çıplak kaya')) }, { value: 'path', label: t(L('Roads', 'Yollar')) }]} onChange={(v) => setLayer(i, v === 'slope' ? { slope: [30, 42, 90, 91], mask: undefined } : { slope: undefined, mask: v as TerrainLayer['mask'] })} />}
              {l.slope && <LazySlider label={t(L('Steeper than', 'Şundan dik'))} min={5} max={80} step={1} value={l.slope[0]} onCommit={(v) => setLayer(i, { slope: [v, Math.min(90, v + 12), 90, 91] }, `slope${i}`)} />}
              <LazySlider label={t(L('Repeat (m)', 'Tekrar (m)'))} min={0.5} max={40} step={0.5} value={l.scale ?? ed.host.engine.assets.textureInfo(l.texture).size_m} onCommit={(scale) => setLayer(i, { scale }, `scale${i}`)} />
              <LazySlider label={t(L('Grass on it', 'Üstündeki çimen'))} min={0} max={1} step={0.05} value={l.grass ?? 0} onCommit={(grass) => setLayer(i, { grass: grass || undefined }, `lgrass${i}`)} />
              <ColorField label={t(L('Tint', 'Renk tonu'))} value={l.tint ?? '#ffffff'} swatches={['#ffffff', '#d8d2c0', '#c8b8a0', '#b0c090', '#e0c8a8', '#a8b0b8']} onChange={(tint) => setLayer(i, { tint: tint.toLowerCase() === '#ffffff' ? undefined : tint }, `tint${i}`)} />
            </div>}
          </li>
        ))}</ol>
      </Section>
      <Grass d={d} />
    </>
  );
}
function TexDot({ id }: { id: string }) {
  const a = useEditor().host.engine.assets.textureInfo(id).avg, c = a.map((v) => Math.round(255 * Math.pow(Math.min(1, v * 1.6), 1 / 2.2)));
  return <i class="ed-dot" style={{ background: `rgb(${c.join(' ')})` }} />;
}
const where = (l: TerrainLayer, i: number): L10n => (i === 0 ? L('everywhere', 'her yerde') : l.mask?.startsWith('paint') ? L('painted', 'boyanan') : l.slope ? L('slopes', 'yamaçlar') : l.mask === 'path' ? L('roads', 'yollar') : l.height ? L('by height', 'yüksekliğe göre') : L('patches', 'lekeler'));
function Grass({ d }: { d: TerrainDef }) {
  const edit = useTerrain(), g = d.grass;
  const set = (p: Partial<NonNullable<TerrainDef['grass']>>, key: string): void => edit(L('Grass', 'Çimen'), (x) => ({ ...x, grass: { density: 0.8, height: 0.12, ...x.grass, ...p } }), key);
  return (
    <Section id="t-grass" title={t(L('Grass', 'Çimen'))}>
      <Toggle label={t(L('Blades of grass', 'Çimen yaprakları'))} value={!!g && g.density > 0} onChange={(on) => edit(L('Grass', 'Çimen'), (x) => tidy({ ...x, grass: on ? { density: 0.8, height: 0.12 } : undefined }))} />
      {g && g.density > 0 && <>
        <LazySlider label={t(L('Density', 'Sıklık'))} min={0.05} max={1.5} step={0.05} value={g.density} onCommit={(density) => set({ density }, 'gd')} />
        <LazySlider label={t(L('Height (m)', 'Boy (m)'))} min={0.03} max={1} step={0.01} value={g.height} onCommit={(h) => set({ height: h }, 'gh')} />
        <LazySlider label={t(L('Dry', 'Kuruluk'))} min={0} max={1} step={0.05} value={g.dry ?? 0} onCommit={(dry) => set({ dry }, 'gr')} />
      </>}
    </Section>
  );
}

// ───────────────────────── plants

const MODES: { value: ScatterMode; label: L10n }[] = [{ value: 'stroke', label: L('Along', 'Boyunca') }, { value: 'circle', label: L('Circle', 'Daire') }, { value: 'clear', label: L('Clear', 'Temizle') }, { value: 'edit', label: L('Edit', 'Düzenle') }];
const mix = signal('');
function Plants() {
  const ed = useEditor(), map = ed.history.map.value, tool = ed.scatter, on = ed.tool.value === 'scatter', all = mixes(), rule = tool.rule.value;
  const pick = (id: string): void => { mix.value = id; tool.recipe = all.find((m) => m.id === id)!.recipe; if (tool.mode.peek() === 'edit' || tool.mode.peek() === 'clear') tool.mode.value = 'stroke'; ed.setTool('scatter'); ed.refreshHints(); };
  const total = map.scatter.reduce((n, s) => n + s.count, 0);
  return (
    <>
      <Section title={t(L('Plant', 'Dik'))}>
        <div class="ed-texs">{all.map((m) => <button key={m.id} type="button" class="ed-tex" aria-pressed={on && mix.value === m.id && tool.mode.value !== 'clear'} onClick={() => { clickSound(); pick(m.id); }}><PieceImage id={m.icon} /><span>{t(m.name)}</span></button>)}</div>
        {!all.length && <p class="ed-note">{t(L('No plants are loaded.', 'Yüklü bitki yok.'))}</p>}
        <SegmentedControl size="s" hideLabel label={t(L('Brush', 'Fırça'))} value={tool.mode.value} options={MODES.map((m) => ({ value: m.value, label: t(m.label) }))} onChange={(m) => { tool.mode.value = m; if (!tool.recipe && all[0]) { mix.value = all[0].id; tool.recipe = all[0].recipe; } ed.setTool('scatter'); ed.refreshHints(); }} />
        <Slider compact label={t(L('Width', 'Genişlik'))} unit="m" min={1} max={200} step={1} value={tool.width.value} onChange={(w) => { tool.width.value = w; }} />
      </Section>
      <Section id="t-rules" title={t(L(`Planted: ${fmt(total)}`, `Dikilen: ${fmt(total)}`))}>
        {!map.scatter.length && <p class="ed-note">{t(L('Choose a mix and draw into the scene.', 'Bir karışım seç ve sahneye çiz.'))}</p>}
        <ol class="ed-ops">{map.scatter.map((s, i) => (
          <li key={`${s.seed}-${i}`}>
            <div class="ed-inline"><button type="button" class="ed-grow ed-link" aria-expanded={rule === i} onClick={() => { tool.rule.value = rule === i ? -1 : i; tool.mode.value = 'edit'; ed.setTool('scatter'); ed.refreshHints(); }}><span class="ed-num">{s.count}</span>{s.items.slice(0, 2).map((x) => { const d = getPrefab(x.prefab); return d ? t(d.name) : x.prefab; }).join(', ')}{s.items.length > 2 && ' …'}</button><IconButton size="s" icon="trash" label={t(L('Delete', 'Sil'))} onClick={() => { tool.rule.value = -1; ed.edit(L('Delete plants', 'Bitkileri sil'), (m) => ({ ...m, scatter: m.scatter.filter((_, k) => k !== i) })); }} /></div>
            {rule === i && <Rule s={s} i={i} />}
          </li>
        ))}</ol>
      </Section>
    </>
  );
}
function Rule({ s, i }: { s: ScatterDef; i: number }) {
  const ed = useEditor();
  const set = (patch: Partial<ScatterDef>, key?: string): void => { ed.edit(L('Change plants', 'Bitkileri değiştir'), (m) => patchRule(m, i, (r) => tidy({ ...r, ...patch })), { key: key && `rule${i}${key}` }); };
  const area = areaSize(s.area, ed.stage.size), most = Math.min(8000, Math.max(20, Math.round(area / 8), s.count));
  const sum = s.items.reduce((n, x) => n + (x.weight ?? 1), 0) || 1;
  return (
    <div class="ed-params">
      <LazySlider label={t(L('How many', 'Kaç tane'))} min={1} max={most} step={1} value={s.count} onCommit={(count) => set({ count }, 'count')} />
      <LazySlider label={t(L('Spacing (m)', 'Aralık (m)'))} min={0} max={30} step={0.5} value={s.min_distance ?? 0} onCommit={(v) => set({ min_distance: v || undefined }, 'min')} />
      <LazySlider label={t(L('In groups', 'Kümelenme'))} min={0} max={1} step={0.05} value={s.cluster ?? 0} onCommit={(cluster) => set({ cluster }, 'cluster')} />
      <LazySlider label={t(L('Smallest', 'En küçük'))} min={0.2} max={2} step={0.05} value={s.scale?.[0] ?? 1} onCommit={(v) => set({ scale: [v, Math.max(v, s.scale?.[1] ?? 1)] }, 's0')} />
      <LazySlider label={t(L('Largest', 'En büyük'))} min={0.2} max={3} step={0.05} value={s.scale?.[1] ?? 1} onCommit={(v) => set({ scale: [Math.min(v, s.scale?.[0] ?? 1), v] }, 's1')} />
      <LazySlider label={t(L('Steepest ground (°)', 'En dik zemin (°)'))} min={2} max={80} step={1} value={s.slope_max ?? 80} onCommit={(slope_max) => set({ slope_max }, 'slope')} />
      <LazySlider label={t(L('Lean with the slope', 'Yamaca yatma'))} min={0} max={1} step={0.05} value={s.align ?? 0} onCommit={(align) => set({ align: align || undefined }, 'align')} />
      <Toggle label={t(L('The drone can hit them', 'Drone çarpabilir'))} value={s.collide !== false} onChange={(on) => set({ collide: on ? undefined : false })} />
      {s.items.map((x, k) => { const d = getPrefab(x.prefab); return <div key={k} class="ed-inline"><LazySlider label={d ? t(d.name) : x.prefab} min={0} max={10} step={0.5} value={x.weight ?? 1} onCommit={(weight) => set({ items: s.items.map((y, q) => (q === k ? { ...y, weight } : y)) }, `w${k}`)} /><IconButton size="s" icon="close" label={t(L('Take out', 'Çıkar'))} disabled={s.items.length < 2} onClick={() => set({ items: s.items.filter((_, q) => q !== k) })} /></div>; })}
      <p class="ed-note t-num">{t(L(`${fmt((s.count / area) * 1e4)} per hectare. Shares: ${s.items.map((x) => `${Math.round(((x.weight ?? 1) / sum) * 100)}%`).join(', ')}`, `Hektar başına ${fmt((s.count / area) * 1e4)}. Paylar: ${s.items.map((x) => `%${Math.round(((x.weight ?? 1) / sum) * 100)}`).join(', ')}`))}</p>
      <div class="ed-inline ed-wrap">
        <Button size="s" icon="reset" onClick={() => set({ seed: Math.floor(Math.random() * 1e6) })}>{t(L('Shuffle', 'Karıştır'))}</Button>
        {ed.armed.value && getPrefab(ed.armed.value) && !s.items.some((x) => x.prefab === ed.armed.value) && <Button size="s" icon="plus" onClick={() => set({ items: [...s.items, { prefab: ed.armed.peek(), weight: 1 }] })}>{t(getPrefab(ed.armed.value)!.name)}</Button>}
        {s.exclude && <Button size="s" variant="ghost" onClick={() => set({ exclude: undefined })}>{t(L('Fill the cleared spots', 'Temizlenen yerleri doldur'))}</Button>}
      </div>
    </div>
  );
}

// ───────────────────────── water

const WATER: { value: NonNullable<NonNullable<MapDef['water']>['kind']>; label: L10n }[] = [{ value: 'lake', label: L('Lake', 'Göl') }, { value: 'sea', label: L('Sea', 'Deniz') }, { value: 'river', label: L('River', 'Nehir') }, { value: 'pool', label: L('Pool', 'Havuz') }];
function WaterPart() {
  const ed = useEditor(), w = ed.history.map.value.water;
  const set = (p: Partial<NonNullable<MapDef['water']>>, key?: string): void => { ed.edit(L('Water', 'Su'), (m) => ({ ...m, water: tidy({ y: 0, wave: 0.2, ...m.water, ...p }) }), { key: key && `water-${key}` }); };
  return (
    <Section title={t(L('Water', 'Su'))}>
      <Toggle label={t(L('Water on this map', 'Haritada su olsun'))} value={!!w} onChange={(on) => ed.edit(L('Water', 'Su'), (m) => { if (on) return { ...m, water: { y: round((ed.stage.grid ? low(ed.stage.grid.heights) : 0) + 1.5, 0.1), wave: 0.2, kind: 'lake' } }; const { water: _, ...rest } = m; return rest; })} />
      {w && <>
        <Select label={t(L('Kind', 'Tür'))} value={w.kind ?? 'lake'} options={WATER.map((x) => ({ value: x.value, label: t(x.label) }))} onChange={(kind) => set({ kind, ...(kind === 'river' ? { flow: [1, 0] } : { flow: undefined }) })} />
        <LazySlider label={t(L('Level (m)', 'Seviye (m)'))} min={Math.min(-20, w.y)} max={Math.max(40, w.y)} step={0.1} value={w.y} onCommit={(y) => set({ y }, 'y')} />
        <LazySlider label={t(L('Waves', 'Dalga'))} min={0} max={3} step={0.05} value={w.wave} onCommit={(wave) => set({ wave }, 'wave')} />
        <LazySlider label={t(L('Clear to (m)', 'Görünen derinlik (m)'))} min={0.3} max={25} step={0.1} value={w.clarity ?? 3.5} onCommit={(clarity) => set({ clarity }, 'clarity')} />
        <ColorField label={t(L('Colour', 'Renk'))} value={w.color ?? '#12383a'} swatches={['#12383a', '#0a4250', '#2a9fb8', '#2a3f33', '#3a3323']} onChange={(color) => set({ color }, 'color')} />
        {w.kind === 'river' && <><LazySlider label={t(L('Flow X', 'Akış X'))} min={-6} max={6} step={0.2} value={w.flow?.[0] ?? 0} onCommit={(v) => set({ flow: [v, w.flow?.[1] ?? 0] }, 'fx')} /><LazySlider label={t(L('Flow Z', 'Akış Z'))} min={-6} max={6} step={0.2} value={w.flow?.[1] ?? 0} onCommit={(v) => set({ flow: [w.flow?.[0] ?? 0, v] }, 'fz')} /></>}
        <Toggle label={t(L('Only a rectangle', 'Yalnızca bir dikdörtgen'))} value={!!w.bounds} onChange={(on) => set({ bounds: on ? { x: 0, z: 0, hx: 12, hz: 6 } : undefined })} />
        {w.bounds && <>
          <Button size="s" icon="map" onClick={() => ed.point.arm('center', (p) => { const b = ed.map.water?.bounds; if (b) set({ bounds: { ...b, x: round(p[0], 0.1), z: round(p[2], 0.1) } }); })}>{t(L('Pick the centre', 'Merkezini göster'))}</Button>
          <LazySlider label={t(L('Width (m)', 'Genişlik (m)'))} min={1} max={400} step={1} value={w.bounds.hx * 2} onCommit={(v) => set({ bounds: { ...w.bounds!, hx: v / 2 } }, 'hx')} />
          <LazySlider label={t(L('Length (m)', 'Uzunluk (m)'))} min={1} max={400} step={1} value={w.bounds.hz * 2} onCommit={(v) => set({ bounds: { ...w.bounds!, hz: v / 2 } }, 'hz')} />
        </>}
      </>}
    </Section>
  );
}
const low = (h: Float32Array): number => { let m = Infinity; for (const v of h) if (v < m) m = v; return m; };
