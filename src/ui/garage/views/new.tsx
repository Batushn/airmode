// A drone from zero: the frame is the only question, everything else starts with parts that fit it.
import { useState } from 'preact/hooks';
import { L, t } from '../../../core/i18n';
import { setSetting } from '../../../core/store';
import type { DroneConfig } from '../../../core/types';
import { PRESETS, SPECS, type FrameSpec } from '../../../drone';
import { Button, Dialog, List, SegmentedControl, TextField } from '../../kit';
import { weight } from '../../lib/format';
import { buildOn } from '../lib/fix';
import { add, copyOf } from '../state';
import { row } from './builder';
import { TopView } from './hangar';
import { FACET, facts } from './parts';

const SIZES = [
  { value: 'whoop', hint: L('As big as a hand and made for the living room. It bounces off the walls.', 'El kadar, evin içi için. Duvara çarpınca seker.') },
  { value: '3', hint: L('Small and light: parks, tight gaps, smooth filming close to people.', 'Küçük ve hafif: park, dar boşluk, insanların yakınında akıcı çekim.') },
  { value: '5', hint: L('Freestyle and racing. The size most pilots fly.', 'Freestyle ve yarış. Çoğu pilotun uçurduğu boy.') },
  { value: '7', hint: L('Long flights and heavy cameras. It turns slower.', 'Uzun uçuş ve ağır kamera. Daha yavaş döner.') },
];
const FRAMES = SPECS.filter((p) => p.kind === 'frame') as FrameSpec[], sizeOf = (f: FrameSpec) => FACET.frame!.of(f);

export function NewDialog({ open, onClose, onBuild }: { open: boolean; onClose: () => void; onBuild: () => void }) {
  const [size, setSize] = useState('5'), [frame, setFrame] = useState('vanta-5'), [name, setName] = useState('');
  if (!open) return null;
  const list = FRAMES.filter((f) => sizeOf(f) === size), fallback = t(L('My {n}', 'Benim {n}'), { n: FRAMES.find((f) => f.id === frame)!.name });
  const start = () => { const d = copyOf(buildOn(frame), name.trim() || fallback); void add(d).then(() => { setSetting('drone_id', d.id); row.value = 'motor'; onClose(); onBuild(); }); };
  const picture = (f: FrameSpec): DroneConfig => { const like = PRESETS.find((d) => d.parts.frame === f.id) ?? PRESETS[0]!, prop = SPECS.filter((p) => p.kind === 'prop' && p.diameter_in <= f.prop_max_in).reduce((a, b) => (a.kind === 'prop' && b.kind === 'prop' && b.diameter_in > a.diameter_in ? b : a)).id; return { ...like, parts: { ...like.parts, frame: f.id, prop } }; };
  return (
    <Dialog open onClose={onClose} title={t(L('New drone', 'Yeni drone'))} size="m" class="g-new" actions={<Button variant="primary" icon="garage" onClick={start}>{t(L('Start building', 'Toplamaya başla'))}</Button>}>
      <p>{t(L('Pick the frame first, it decides the size and the character. The rest starts with parts that fit, and you swap them one by one.', 'Önce gövdeyi seç, boyu ve karakteri o belirler. Geri kalanı ona uyan parçalarla başlar, tek tek değiştirirsin.'))}</p>
      <SegmentedControl hideLabel label={t(FACET.frame!.label)} value={size} onChange={(v) => { setSize(v); setFrame(FRAMES.find((f) => sizeOf(f) === v)!.id); }} options={SIZES.map((s) => ({ value: s.value, label: FACET.frame!.name!(s.value), hint: t(s.hint) }))} />
      <List label={t(L('Frame', 'Gövde'))} items={list} value={frame} onChange={setFrame} onActivate={start} render={(f) => <div class="g-ship"><TopView drone={picture(f)} /><span><b>{f.name}</b><small>{[...facts(f), weight(f.mass_g)].join(', ')}</small></span></div>} />
      <TextField label={t(L('Name', 'Ad'))} value={name} onChange={setName} maxLength={32} placeholder={fallback} onEnter={start} />
    </Dialog>
  );
}
