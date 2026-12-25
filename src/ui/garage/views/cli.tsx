// The Betaflight CLI in both directions, and the three tuning profiles of a drone.
import type { ComponentChildren } from 'preact';
import { useMemo, useRef, useState } from 'preact/hooks';
import { L, t } from '../../../core/i18n';
import type { DroneConfig, TuneParams } from '../../../core/types';
import type { ParamKey } from '../../../sim/gen';
import { Button, Dialog, Icon, IconButton, SegmentedControl, TextField, toast, Toggle } from '../../kit';
import { download } from '../../lib/backup';
import { applyCli, parseCli, printCli, type CliTarget } from '../lib/cli';
import { isTuneKey } from '../lib/params';
import { slidersFor } from '../lib/sliders';
import { edit, hardwareDefault, undo, valueIn } from '../state';
import { pinned } from './evidence';
import { copyText } from './share';

export const sameTune = (d: DroneConfig, a: TuneParams, b: TuneParams): boolean => ([...new Set([...Object.keys(a), ...Object.keys(b)])] as ParamKey[]).every((k) => Math.abs((a[k] ?? hardwareDefault(d, k)) - (b[k] ?? hardwareDefault(d, k))) < 1e-6);

const LINK = new Set<string>(['rx.rate_hz', 'rx.latency_ms', 'rx.jitter_ms']);

function usePaste(drone: DroneConfig, onDone: () => void): { body: ComponentChildren; run: (() => void) | null; setText: (s: string) => void } {
  const [text, setText] = useState(''), [rest, setRest] = useState<boolean | null>(null), r = useMemo(() => (text.trim() ? parseCli(text) : null), [text]), wipe = rest ?? r?.complete ?? false;
  const next = useMemo(() => {
    if (!r?.used) return null;
    const { tune: said, sliders } = applyCli(r, (k) => valueIn(drone, k), drone, wipe);
    // The link belongs to the fitted receiver, a diff says nothing about it.
    const tune: TuneParams = { ...Object.fromEntries(Object.entries(drone.tune).filter(([k]) => !isTuneKey(k) || LINK.has(k))), ...said };
    for (const k of Object.keys(tune) as ParamKey[]) if (Math.abs(tune[k]! - hardwareDefault(drone, k)) < 1e-9) delete tune[k];
    const changes = new Set([...Object.keys(tune), ...Object.keys(drone.tune)] as ParamKey[]); let n = 0;
    for (const k of changes) if (Math.abs((tune[k] ?? hardwareDefault(drone, k)) - valueIn(drone, k)) > 1e-6) n++;
    return { tune, sliders, n };
  }, [r, wipe, drone]);
  const run = next && (() => { edit((d) => ({ ...d, tune: next.tune, sliders: next.sliders })); toast(L(`${next.n} values changed`, `${next.n} değer değişti`), { kind: 'ok', action: { label: L('Undo', 'Geri al'), run: undo } }); onDone(); });
  return { run, setText, body: (
    <>
      <p>{t(L('Copy what your flight controller prints for “diff all” or “dump”, and paste it here. Single lines like set p_roll = 45 work too.', 'Uçuş kontrolcünün “diff all” veya “dump” çıktısını kopyalayıp buraya yapıştır. set p_roll = 45 gibi tek satırlar da olur.'))}</p>
      <textarea class="g-code" rows={8} value={text} onInput={(e) => setText(e.currentTarget.value)} spellcheck={false} placeholder="set p_roll = 45" aria-label={t(L('CLI text', 'CLI metni'))} data-autofocus />
      {r && (next ? <>
        <p class="g-read"><b>{t(r.used === 1 ? L('1 setting understood.', '1 ayar anlaşıldı.') : L('{n} settings understood.', '{n} ayar anlaşıldı.'), { n: r.used })}</b> {next.n ? t(next.n === 1 ? L('One of your values changes.', 'Bir değerin değişecek.') : L('{n} of your values change.', '{n} değerin değişecek.'), { n: next.n }) : t(L('Your tune already looks like this.', 'Tune’un zaten böyle.'))}</p>
        {(r.craft || r.version || r.profile || r.rateprofile) && <p class="t-small t-muted">{[r.craft, r.version && `Betaflight ${r.version}`, r.profile && t(L('PID profile {a}', '{a}. PID profili'), { a: r.profile }), r.rateprofile && t(L('rate profile {a}', '{a}. rate profili'), { a: r.rateprofile })].filter(Boolean).join(', ')}</p>}
        {r.noRpm && <p class="t-small t-muted">{t(L('Bidirectional DShot is off on that drone. Its RPM filter and dynamic idle do not run, so they are off here too.', 'O drone’da çift yönlü DShot kapalı. RPM filtresi ve dinamik rölanti çalışmıyor, burada da kapalı olacaklar.'))}</p>}
        <Toggle label={r.firmware === 'now' ? t(L('Set everything it does not mention to the Betaflight default', 'Metinde geçmeyen her şeyi Betaflight varsayılanına döndür')) : t(L('Set everything it does not mention to the default of Betaflight {v}', 'Metinde geçmeyen her şeyi Betaflight {v} varsayılanına döndür'), { v: r.firmware })} hint={t(L('Right for a whole diff or dump, wrong for a few lines.', 'Tam bir diff veya dump için doğru, birkaç satır için yanlış.'))} value={wipe} onChange={setRest} />
      </> : <p class="g-why"><Icon name="warning" size={0.95} />{t(L('The simulator knows none of these settings.', 'Simülatör bu ayarların hiçbirini tanımıyor.'))}</p>)}
      {r && r.clamped.length > 0 && <div class="g-lines"><b>{t(L('Moved into the allowed range', 'İzin verilen aralığa çekilen'))}</b><pre>{r.clamped.join('\n')}</pre></div>}
      {r && r.ignored.length > 0 && <details class="g-lines"><summary>{t(r.ignored.length === 1 ? L('1 line left out', '1 satır atlandı') : L('{n} lines left out', '{n} satır atlandı'), { n: r.ignored.length })}</summary><p class="t-small t-muted">{t(L('Ports, OSD, LEDs and the like have no meaning in the simulator.', 'Portlar, OSD, LED ve benzerlerinin simülatörde karşılığı yok.'))}</p><pre>{r.ignored.join('\n')}</pre></details>}
    </>
  ) };
}

export function CliDialog({ drone, onClose, start = 'paste' }: { drone: DroneConfig; onClose: () => void; start?: 'paste' | 'copy' }) {
  const [way, setWay] = useState(start), [all, setAll] = useState(false), [target, setTarget] = useState<CliTarget>('now'), paste = usePaste(drone, onClose), file = useRef<HTMLInputElement>(null);
  const text = useMemo(() => printCli((k) => valueIn(drone, k), drone.name, slidersFor((k) => valueIn(drone, k), drone.sliders), all, target), [drone, all, target]);
  return (
    <Dialog open onClose={onClose} size="m" title={t(L('Betaflight CLI', 'Betaflight CLI'))} actions={way === 'paste'
      ? <><Button variant="primary" disabled={!paste.run} onClick={() => paste.run?.()}>{t(L('Use this tune', 'Bu tune’u kullan'))}</Button>
        <Button icon="upload" onClick={() => file.current?.click()}>{t(L('Pick a file', 'Dosya seç'))}</Button>
        <input ref={file} type="file" accept=".txt,.cli,text/plain" hidden onChange={(e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (!f) return; if (f.size > 1_000_000) toast(L('That file is too big for a diff or a dump.', 'Bu dosya bir diff veya dump için fazla büyük.'), { kind: 'warn' }); else void f.text().then(paste.setText); }} /></>
      : <><Button variant="primary" icon="copy" onClick={() => void copyText(text, L('CLI text copied', 'CLI metni kopyalandı'))}>{t(L('Copy text', 'Metni kopyala'))}</Button><Button icon="data" onClick={() => { download(`${drone.name.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}-tune.txt`, text); toast(L('File saved', 'Dosya kaydedildi'), { kind: 'ok' }); }}>{t(L('Save as file', 'Dosya olarak kaydet'))}</Button></>}>
      <SegmentedControl hideLabel label={t(L('Direction', 'Yön'))} value={way} onChange={setWay} options={[{ value: 'paste', label: t(L('From your drone', 'Drone’undan al')) }, { value: 'copy', label: t(L('To your drone', 'Drone’una ver')) }]} />
      {way === 'paste' ? paste.body : <>
        <p>{t(L('Paste this into the CLI of Betaflight, then type save. A real drone needs a careful first hover: the simulator does not know your loose screw.', 'Bunu Betaflight CLI’ına yapıştır, sonra save yaz. Gerçek drone’da ilk hover’ı dikkatli yap: simülatör gevşek vidanı bilmez.'))}</p>
        <SegmentedControl hideLabel size="s" label={t(L('Betaflight version of your drone', 'Drone’unun Betaflight sürümü'))} value={target} onChange={setTarget} options={[{ value: 'now', label: t(L('Betaflight 2025.12 or newer', 'Betaflight 2025.12 ve sonrası')) }, { value: '4.5', label: t(L('Betaflight 4.5 or 4.4', 'Betaflight 4.5 veya 4.4')) }]} />
        <SegmentedControl hideLabel size="s" label={t(L('Content', 'İçerik'))} value={all ? 1 : 0} onChange={(v) => setAll(v === 1)} options={[{ value: 0, label: t(L('Only what differs from the defaults', 'Sadece varsayılandan farklı olanlar')) }, { value: 1, label: t(L('Everything', 'Hepsi')) }]} />
        <textarea class="g-code" rows={11} readOnly value={text} aria-label={t(L('CLI text', 'CLI metni'))} onFocus={(e) => e.currentTarget.select()} />
      </>}
    </Dialog>
  );
}

export function ProfilesDialog({ drone, onClose }: { drone: DroneConfig; onClose: () => void }) {
  const list = drone.profiles ?? [], put = (i: number, p: NonNullable<DroneConfig['profiles']>[number] | null) => edit((d) => { const l = [...(d.profiles ?? [])]; if (p) l[i] = p; else l.splice(i, 1); return { ...d, profiles: l }; }, p ? `profile-${i}` : undefined);
  const here = () => ({ tune: { ...drone.tune }, ...(drone.sliders ? { sliders: drone.sliders } : {}) });
  return (
    <Dialog open onClose={onClose} size="m" title={t(L('Tuning profiles', 'Tune profilleri'))}>
      <p>{t(L('Up to three tunes travel with this drone, like the profiles of a flight controller. Save one before you experiment.', 'Bu drone üç tune taşıyabilir, uçuş kontrolcüsündeki profiller gibi. Denemeye başlamadan önce birini kaydet.'))}</p>
      <ul class="g-profiles">
        {list.map((p, i) => { const on = sameTune(drone, p.tune, drone.tune); return (
          <li key={i} class={on ? 'on' : ''}>
            <TextField hideLabel label={t(L('Name of profile {n}', '{n}. profilin adı'), { n: i + 1 })} value={p.name} maxLength={24} onChange={(name) => put(i, { ...p, name })} />
            {on ? <span class="g-profile-on"><Icon name="check" size={1.05} />{t(L('In use', 'Kullanımda'))}</span> : <>
              <Button size="s" variant="plate" onClick={() => { edit((d) => ({ ...d, tune: { ...p.tune }, sliders: p.sliders })); toast(L(`${p.name} is loaded`, `${p.name} yüklendi`), { action: { label: L('Undo', 'Geri al'), run: undo } }); }}>{t(L('Load', 'Yükle'))}</Button>
              <Button size="s" onClick={() => { put(i, { name: p.name, ...here() }); toast(L(`Saved in ${p.name}`, `${p.name} içine kaydedildi`), { action: { label: L('Undo', 'Geri al'), run: undo } }); }}>{t(L('Overwrite', 'Üzerine yaz'))}</Button>
              <Button size="s" onClick={() => { pinned.value = { ...drone, tune: p.tune }; onClose(); }}>{t(L('Compare', 'Karşılaştır'))}</Button></>}
            <IconButton icon="trash" size="s" label={t(L('Delete {n}', '{n} profilini sil'), { n: p.name })} onClick={() => put(i, null)} />
          </li>); })}
        {list.length < 3 && <li class="new"><Button icon="plus" block autoFocus onClick={() => put(list.length, { name: t(L('Tune {n}', 'Tune {n}'), { n: list.length + 1 }), ...here() })}>{t(L('Save the current tune as a profile', 'Şu anki tune’u profil olarak kaydet'))}</Button></li>}
      </ul>
    </Dialog>
  );
}
