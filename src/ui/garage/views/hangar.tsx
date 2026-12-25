// The hangar: every drone you have, the chosen one on the stand in the middle, and how it compares with the others.
import { useEffect, useState } from 'preact/hooks';
import { app } from '../../../core/app';
import { L, t } from '../../../core/i18n';
import { go, setSetting, settings, userDrones } from '../../../core/store';
import type { DroneConfig } from '../../../core/types';
import { hasPart, part, type FrameSpec, type PropSpec } from '../../../drone';
import { presets } from '../../content';
import { Button, IconButton, Icon, List, Slider } from '../../kit';
import { Screen } from '../../shell';
import { complete, presentable } from '../lib/fix';
import { add, copyOf, draft, issuesOf, open, performanceOf, remove } from '../state';
import { weight } from '../../lib/format';
import { NewDialog } from './new';
import { ImportDialog, RenameDialog, ShareDialog } from './share';
import { FleetScales } from './stats';

/** Top view to scale (small ones a little enlarged): geometry and size at a glance. */
export function TopView({ drone }: { drone: DroneConfig }) {
  if (!hasPart(drone.parts.frame) || !hasPart(drone.parts.prop)) return <svg class="g-top" viewBox="-50 -50 100 100" aria-hidden="true" />;
  const f = part<FrameSpec>(drone.parts.frame), r = part<PropSpec>(drone.parts.prop).diameter_in * 12.7, ext = Math.max(...f.motors_mm.map(([x, z]) => Math.max(Math.abs(x), Math.abs(z)))) + r, k = 47 * (ext / 285) ** 0.55 / ext;
  return (
    <svg class="g-top" viewBox="-50 -50 100 100" aria-hidden="true">
      <g transform={`scale(${k})`}>
        {f.motors_mm.map(([x, z], i) => <path key={i} class="arm" d={`M0 ${z * 0.25}L${x} ${z}`} stroke-width={Math.max(f.arm_width_mm, 2.2 / k)} />)}
        <rect class="arm" x={-f.body.width_mm / 2} y={-f.body.length_mm / 2} width={f.body.width_mm} height={f.body.length_mm} rx={4} stroke="none" />
        {f.motors_mm.map(([x, z], i) => <circle key={i} class={f.guards ? 'duct' : 'disc'} cx={x} cy={z} r={r} stroke-width={(f.guards ? 4 : 2.4) / k} style={{ stroke: drone.appearance.prop_color }} />)}
      </g>
    </svg>
  );
}
const sizeText = (d: DroneConfig) => { if (!hasPart(d.parts.prop)) return ''; const v = part<PropSpec>(d.parts.prop).diameter_in; return v < 2 ? `${Math.round(v * 25.4)} mm` : t(L('{n} inch', '{n} inç'), { n: String(+v.toFixed(1)).replace('.', ',').replace(',', t(L('.', ','))) }); };

function Fleet({ title, drones, value }: { title: string; drones: DroneConfig[]; value?: string }) {
  return (
    <>
      <h2 class="g-group">{title}</h2>
      <List label={title} items={drones} value={value} onChange={(id) => { open(id); setSetting('drone_id', id); }} render={(d) => {
        const p = performanceOf(d), bad = issuesOf(d).some((i) => i.level === 'error');
        return <div class="g-ship"><TopView drone={d} /><span><b>{d.name}</b><small>{sizeText(d)}{p ? `, ${weight(p.auw_g)}` : ''}</small></span>{bad && <Icon name="warning" size={1.1} />}</div>;
      }} />
    </>
  );
}

export function Hangar({ onBuild }: { onBuild: () => void }) {
  const d = draft.value, own = userDrones.value.filter((x) => !presets.value.some((p) => p.id === x.id)), all = [...presets.value, ...own];
  const [explode, setExplode] = useState(0), [dialog, setDialog] = useState<'share' | 'rename' | 'import' | 'new' | null>(null);
  useEffect(() => { if (d) app.showroom(presentable(d), 'garage', explode); }, [d, explode]);
  if (!d) return <Screen section="garage" scrim="soft"><div class="screen-wait" /></Screen>;
  const issues = issuesOf(d), errors = issues.filter((i) => i.level === 'error').length;
  return (
    <Screen section="garage" scrim="none" class="g-hangar" actions={<><Button size="s" variant="plate" icon="plus" onClick={() => setDialog('new')}>{t(L('New drone', 'Yeni drone'))}</Button><Button size="s" icon="upload" onClick={() => setDialog('import')}>{t(L('Import', 'İçe aktar'))}</Button></>}>
      <aside class="g-panel g-list" data-hit>
        <div class="g-scroll">
          {own.length > 0 && <Fleet title={t(L('My builds', 'Benim drone’larım'))} drones={own} value={d.id} />}
          <Fleet title={t(L('Factory drones', 'Fabrika drone’ları'))} drones={presets.value} value={d.id} />
        </div>
      </aside>
      <div class="g-stage" data-showroom><div class="g-explode g-panel" data-hit><Slider label={t(L('Take apart', 'Parçalara ayır'))} hideLabel value={explode} min={0} max={1} step={0.01} format={(v) => `${Math.round(v * 100)}`} onChange={setExplode} ends={[t(L('Assembled', 'Toplu')), t(L('Taken apart', 'Sökülmüş'))]} /></div></div>
      <aside class="g-panel g-sheet" data-hit>
        <div class="g-scroll">
          <h2 class="t-wide g-name">{d.name}</h2>
          <p class="g-blurb">{d.blurb ? t(d.blurb) : t(L('Your own build.', 'Kendi setup’ın.'))}</p>
          {errors > 0 && <button type="button" class="g-alert" onClick={onBuild}><Icon name="warning" />{errors === 1 ? t(L('One part does not fit. Fix it', 'Bir parça uymuyor. Düzelt')) : t(L('{n} parts do not fit. Fix them', '{n} parça uymuyor. Düzelt'), { n: errors })}</button>}
          <FleetScales drone={d} fleet={all.filter((x) => x.id !== d.id)} />
        </div>
        <div class="g-actions">
          <Button variant="primary" size="l" icon="fly" disabled={!complete(d)} onClick={() => go('maps')}>{t(L('Fly', 'Uç'))}</Button>
          <Button variant="plate" size="l" icon="garage" onClick={onBuild}>{t(L('Build', 'Topla'))}</Button>
          <Button size="l" icon="settings" onClick={() => go('tune', d.id)}>{t(L('Tune', 'Tune'))}</Button>
        </div>
        <div class="g-tools">
          <IconButton icon="copy" label={t(L('Duplicate', 'Kopyala'))} onClick={() => { const c = copyOf(d); void add(c).then(() => setSetting('drone_id', c.id)); }} />
          <IconButton icon="link" label={t(L('Share or export', 'Paylaş veya dışa aktar'))} onClick={() => setDialog('share')} />
          <IconButton icon="edit" label={t(L('Rename', 'Yeniden adlandır'))} disabled={d.preset} onClick={() => setDialog('rename')} />
          <IconButton icon="trash" label={t(L('Delete', 'Sil'))} disabled={d.preset} onClick={() => void remove(d)} />
          {settings.value.drone_id === d.id && <span>{t(L('This is the drone you fly.', 'Uçtuğun drone bu.'))}</span>}
        </div>
      </aside>
      <ShareDialog drone={dialog === 'share' ? d : null} onClose={() => setDialog(null)} />
      {dialog === 'rename' && <RenameDialog drone={d} onClose={() => setDialog(null)} />}
      <ImportDialog open={dialog === 'import'} onClose={() => setDialog(null)} />
      <NewDialog open={dialog === 'new'} onClose={() => setDialog(null)} onBuild={onBuild} />
    </Screen>
  );
}
