import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { CSSProperties } from 'preact';
import { OSD_DEFAULT } from '../../../core/defaults';
import { L, t } from '../../../core/i18n';
import { setSetting, settings } from '../../../core/store';
import type { OsdElement, OsdSettings } from '../../../core/types';
import { drawPreview, elementRect, OSD_COLS, OSD_ELEMENTS, OSD_ROWS, sampleExtra, type OsdPreview } from '../../../osd/index';
import { allMaps, lastSession } from '../../content';
import { Button, Icon, IconButton, SegmentedControl, Slider, Toggle } from '../../kit';
import { MapPicture } from '../../lib/course';
import { parsePct, pct } from '../../lib/format';
import { Group } from './index';

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const NAME = new Map(OSD_ELEMENTS.map((e) => [e.id, e.name]));

/** Drag, or select and use the arrow keys. The picture is drawn by the OSD module itself, so it looks exactly like in flight. */
export function OsdEditor() {
  const o = settings.value.osd, set = (p: Partial<OsdSettings>) => setSetting('osd', p);
  const [sel, setSel] = useState<string | null>('vbat'), [preview, setPreview] = useState<OsdPreview | null>(null), [size, setSize] = useState('');
  const frame = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), drag = useRef<{ id: string; x: number; y: number; px: number; py: number } | null>(null);
  const known = o.elements.filter((e) => NAME.has(e.id));
  const patch = (id: string, p: Partial<OsdElement>) => set({ elements: o.elements.map((e) => (e.id === id ? { ...e, ...p } : e)) });
  /** Keeps the whole element inside the grid, centred ones included. */
  const place = (e: OsdElement, x: number, y: number) => {
    const r = elementRect(e), ox = e.x - r.x, oy = e.y - r.y;
    patch(e.id, { x: Math.round(clamp(x, ox, OSD_COLS - r.w + ox)), y: Math.round(clamp(y, oy, OSD_ROWS - r.h + oy)) });
  };
  useEffect(() => { const w = new ResizeObserver(([e]) => setSize(`${e!.contentRect.width}`)); w.observe(frame.current!); return () => w.disconnect(); }, []);
  useLayoutEffect(() => { setPreview(drawPreview(canvas.current!, o, { grid: true, extra: sampleExtra(settings.value.pilot_name) })); }, [o, size, settings.value.language, settings.value.pilot_name]);
  const chosen = known.find((e) => e.id === sel), picture = lastSession.value?.map ?? allMaps.value[0]?.id;
  return (
    <div class="osd-page" data-hit>
      <div class="osd-stage">
        <div ref={frame} class="osd-frame" role="group" aria-label={t(L('OSD layout', 'OSD düzeni'))}
          onPointerMove={(ev) => { const d = drag.current, e = d && known.find((x) => x.id === d.id); if (d && e && preview) place(e, d.x + (ev.clientX - d.px) / preview.cell.w, d.y + (ev.clientY - d.py) / preview.cell.h); }}
          onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
          {picture && <MapPicture id={picture} />}
          <canvas ref={canvas} aria-hidden="true" />
          {preview?.boxes.filter((b) => b.on).map((b) => {
            const e = known.find((x) => x.id === b.id);
            return e && (
              <button key={b.id} type="button" class={`osd-el ${b.id === sel ? 'on' : ''}`} aria-label={`${t(NAME.get(b.id)!)}, ${t(L('column', 'sütun'))} ${e.x}, ${t(L('row', 'satır'))} ${e.y}`} aria-pressed={b.id === sel}
                style={{ left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px` } as CSSProperties}
                onPointerDown={(ev) => { setSel(b.id); drag.current = { id: b.id, x: e.x, y: e.y, px: ev.clientX, py: ev.clientY }; frame.current!.setPointerCapture(ev.pointerId); }}
                onFocus={() => setSel(b.id)}
                onKeyDown={(ev) => { const k = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[ev.key]; if (k) { ev.preventDefault(); ev.stopPropagation(); place(e, e.x + k[0], e.y + k[1]); } else if (ev.key === 'Delete') patch(e.id, { on: false }); }} />
            );
          })}
        </div>
        <div class="osd-tools">
          {chosen?.on ? <><b>{t(NAME.get(chosen.id)!)}</b><span class="t-num t-muted">{chosen.x}, {chosen.y}</span>
            <IconButton size="s" icon="back" label={t(L('Move left', 'Sola'))} onClick={() => place(chosen, chosen.x - 1, chosen.y)} /><IconButton size="s" icon="up" label={t(L('Move up', 'Yukarı'))} onClick={() => place(chosen, chosen.x, chosen.y - 1)} /><IconButton size="s" icon="down" label={t(L('Move down', 'Aşağı'))} onClick={() => place(chosen, chosen.x, chosen.y + 1)} /><IconButton size="s" icon="next" label={t(L('Move right', 'Sağa'))} onClick={() => place(chosen, chosen.x + 1, chosen.y)} />
            <Button size="s" variant="ghost" icon="eye" onClick={() => patch(chosen.id, { on: false })}>{t(L('Hide', 'Gizle'))}</Button></>
            : <span class="t-muted">{t(L('Drag an element, or select it and use the arrow keys.', 'Öğeyi sürükle ya da seçip ok tuşlarını kullan.'))}</span>}
          <Button size="s" variant="ghost" icon="reset" class="osd-reset" onClick={() => set({ elements: OSD_DEFAULT.map((e) => ({ ...e })) })}>{t(L('Default layout', 'Varsayılan düzen'))}</Button>
        </div>
      </div>
      <div class="osd-side">
        <Group title={t(L('Look', 'Görünüm'))}>
          <SegmentedControl label={t(L('Font', 'Yazı tipi'))} value={o.font} onChange={(v) => set({ font: v })} options={[{ value: 'betaflight', label: t(L('Classic', 'Klasik')) }, { value: 'bold', label: t(L('Bold', 'Kalın')) }, { value: 'digital', label: t(L('Digital', 'Dijital')) }]} />
          <Slider label={t(L('Size', 'Boyut'))} value={o.scale} default={1} min={.6} max={1.4} step={.05} format={pct} parse={parsePct} onChange={(v) => set({ scale: v })} />
          <Toggle label={t(L('Show the sticks while flying', 'Uçarken stickleri göster'))} value={o.sticks} onChange={(v) => set({ sticks: v })} />
        </Group>
        <Group title={t(L('Elements', 'Öğeler'))}>
          <ul class="osd-list">{known.map((e) => <li key={e.id}><button type="button" aria-pressed={e.on} class={e.on ? 'on' : ''} onClick={() => { patch(e.id, { on: !e.on }); if (!e.on) setSel(e.id); }}><span>{e.on && <Icon name="check" size={.9} />}</span>{t(NAME.get(e.id)!)}</button></li>)}</ul>
        </Group>
      </div>
    </div>
  );
}
