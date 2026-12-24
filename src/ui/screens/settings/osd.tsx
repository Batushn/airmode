import { useRef, useState } from 'preact/hooks';
import type { CSSProperties } from 'preact';
import { OSD_DEFAULT } from '../../../core/defaults';
import { L, t } from '../../../core/i18n';
import { setSetting, settings } from '../../../core/store';
import type { OsdElement, OsdSettings } from '../../../core/types';
import { allMaps, lastSession } from '../../content';
import { Button, Icon, IconButton, SegmentedControl, Slider, Toggle } from '../../kit';
import { MapPicture } from '../../lib/course';
import { parsePct, pct } from '../../lib/format';
import { COLS, footprint, OSD_ITEMS, ROWS } from './osd-items';
import { Group } from './index';

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Drag, or select and use the arrow keys. The grid is the 53 x 20 character grid of the goggles. */
export function OsdEditor() {
  const o = settings.value.osd, set = (p: Partial<OsdSettings>) => setSetting('osd', p);
  const [sel, setSel] = useState<string | null>('vbat');
  const frame = useRef<HTMLDivElement>(null), drag = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const known = o.elements.filter((e) => OSD_ITEMS[e.id]);
  const patch = (id: string, p: Partial<OsdElement>) => set({ elements: o.elements.map((e) => (e.id === id ? { ...e, ...p } : e)) });
  const place = (id: string, x: number, y: number) => { const f = footprint(id); patch(id, { x: clamp(Math.round(x), f.ox, COLS - f.w + f.ox), y: clamp(Math.round(y), f.oy, ROWS - f.h + f.oy) }); };
  const cell = () => { const r = frame.current!.getBoundingClientRect(); return { r, w: r.width / COLS, h: r.height / ROWS }; };
  const chosen = known.find((e) => e.id === sel);
  const picture = lastSession.value?.map ?? allMaps.value[0]?.id;
  return (
    <div class="osd-page" data-hit>
      <div class="osd-stage">
        <div ref={frame} class="osd-frame" role="group" aria-label={t(L('OSD layout', 'OSD düzeni'))}
          onPointerMove={(e) => { const d = drag.current; if (!d) return; const c = cell(); place(d.id, (e.clientX - c.r.left) / c.w - d.dx, (e.clientY - c.r.top) / c.h - d.dy); }}
          onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
          {picture && <MapPicture id={picture} />}
          <div class="osd-grid" aria-hidden="true" />
          {known.filter((e) => e.on).map((e) => {
            const f = footprint(e.id), it = OSD_ITEMS[e.id]!;
            return (
              <button key={e.id} type="button" class={`osd-el ${e.id === sel ? 'on' : ''} ${it.centred ? 'mid' : ''}`} aria-label={`${t(it.name)}, ${t(L('column', 'sütun'))} ${e.x}, ${t(L('row', 'satır'))} ${e.y}`} aria-pressed={e.id === sel}
                style={{ left: `${(e.x - f.ox) / COLS * 100}%`, top: `${(e.y - f.oy) / ROWS * 100}%`, width: `${f.w / COLS * 100}%`, height: `${f.h / ROWS * 100}%` } as CSSProperties}
                onPointerDown={(ev) => { const c = cell(); setSel(e.id); drag.current = { id: e.id, dx: (ev.clientX - c.r.left) / c.w - e.x, dy: (ev.clientY - c.r.top) / c.h - e.y }; frame.current!.setPointerCapture(ev.pointerId); }}
                onFocus={() => setSel(e.id)}
                onKeyDown={(ev) => { const k = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[ev.key]; if (k) { ev.preventDefault(); ev.stopPropagation(); place(e.id, e.x + k[0], e.y + k[1]); } else if (ev.key === 'Delete') patch(e.id, { on: false }); }}>
                {it.sample.map((s, i) => <span key={i}>{e.id === 'craft_name' ? settings.value.pilot_name.toUpperCase() : s}</span>)}
              </button>
            );
          })}
        </div>
        <div class="osd-tools">
          {chosen?.on ? <><b>{t(OSD_ITEMS[chosen.id]!.name)}</b><span class="t-num t-muted">{chosen.x}, {chosen.y}</span>
            <IconButton size="s" icon="back" label={t(L('Move left', 'Sola'))} onClick={() => place(chosen.id, chosen.x - 1, chosen.y)} /><IconButton size="s" icon="up" label={t(L('Move up', 'Yukarı'))} onClick={() => place(chosen.id, chosen.x, chosen.y - 1)} /><IconButton size="s" icon="down" label={t(L('Move down', 'Aşağı'))} onClick={() => place(chosen.id, chosen.x, chosen.y + 1)} /><IconButton size="s" icon="next" label={t(L('Move right', 'Sağa'))} onClick={() => place(chosen.id, chosen.x + 1, chosen.y)} />
            <Button size="s" variant="ghost" icon="eye" onClick={() => patch(chosen.id, { on: false })}>{t(L('Hide', 'Gizle'))}</Button></>
            : <span class="t-muted">{t(L('Drag an element, or select it and use the arrow keys.', 'Öğeyi sürükle ya da seçip ok tuşlarını kullan.'))}</span>}
          <Button size="s" variant="ghost" icon="reset" class="osd-reset" onClick={() => set({ elements: OSD_DEFAULT.map((e) => ({ ...e })) })}>{t(L('Default layout', 'Varsayılan düzen'))}</Button>
        </div>
      </div>
      <div class="osd-side">
        <Group title={t(L('Elements', 'Öğeler'))}>
          <ul class="osd-list">{known.map((e) => <li key={e.id}><button type="button" aria-pressed={e.on} class={e.on ? 'on' : ''} onClick={() => { patch(e.id, { on: !e.on }); if (!e.on) setSel(e.id); }}><span>{e.on && <Icon name="check" size={.9} />}</span>{t(OSD_ITEMS[e.id]!.name)}</button></li>)}</ul>
        </Group>
        <Group title={t(L('Look', 'Görünüm'))}>
          <SegmentedControl label={t(L('Font', 'Yazı tipi'))} value={o.font} onChange={(v) => set({ font: v })} options={[{ value: 'betaflight', label: t(L('Classic', 'Klasik')) }, { value: 'bold', label: t(L('Bold', 'Kalın')) }, { value: 'digital', label: t(L('Digital', 'Dijital')) }]} />
          <Slider label={t(L('Size', 'Boyut'))} value={o.scale} default={1} min={.6} max={1.4} step={.05} format={pct} parse={parsePct} onChange={(v) => set({ scale: v })} />
          <Toggle label={t(L('Show the sticks while flying', 'Uçarken stickleri göster'))} value={o.sticks} onChange={(v) => set({ sticks: v })} />
        </Group>
      </div>
    </div>
  );
}
