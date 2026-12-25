// Take a build with you, give it to somebody, bring one in.
import { useRef, useState } from 'preact/hooks';
import { L, t } from '../../../core/i18n';
import type { DroneConfig, L10n } from '../../../core/types';
import { Button, Dialog, Icon, TextField, toast } from '../../kit';
import { download } from '../../lib/backup';
import { fileName, fileOf, ImportError, readShared, shareCode } from '../lib/share';
import { add, copyOf, edit } from '../state';
import { TopView } from './hangar';

export async function copyText(text: string, done: L10n): Promise<void> {
  try { await navigator.clipboard.writeText(text); toast(done, { kind: 'ok' }); }
  catch { toast(L('The browser did not allow copying. Select the text and copy it by hand.', 'Tarayıcı kopyalamaya izin vermedi. Metni seçip elle kopyala.'), { kind: 'warn' }); }
}

export function ShareDialog({ drone, onClose }: { drone: DroneConfig | null; onClose: () => void }) {
  if (!drone) return null;
  const code = shareCode(drone);
  return (
    <Dialog open onClose={onClose} title={t(L('Share {n}', '{n} paylaş'), { n: drone.name })} size="m" actions={<>
      <Button variant="primary" icon="copy" onClick={() => void copyText(code, L('Code copied', 'Kod kopyalandı'))}>{t(L('Copy code', 'Kodu kopyala'))}</Button>
      <Button icon="data" onClick={() => { download(fileName(drone), fileOf(drone)); toast(L('File saved', 'Dosya kaydedildi'), { kind: 'ok' }); }}>{t(L('Save as file', 'Dosya olarak kaydet'))}</Button></>}>
      <p>{t(L('Parts, setup, tune and colours are all in this code. Whoever pastes it into their garage gets the same drone.', 'Parçalar, ayarlar, tune ve renkler bu kodun içinde. Garajına yapıştıran herkes aynı drone\'a sahip olur.'))}</p>
      <textarea class="g-code" readOnly rows={5} value={code} aria-label={t(L('Share code', 'Paylaşım kodu'))} onFocus={(e) => e.currentTarget.select()} />
    </Dialog>
  );
}

export function ImportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [text, setText] = useState(''), [over, setOver] = useState(false), file = useRef<HTMLInputElement>(null);
  if (!open) return null;
  let found: ReturnType<typeof readShared> | null = null, error: L10n | null = null;
  if (text.trim()) try { found = readShared(text); } catch (e) { error = e instanceof ImportError ? e.text : L('This text could not be read.', 'Bu metin okunamadı.'); }
  const close = () => { setText(''); onClose(); };
  const read = async (f: File | undefined) => { if (!f) return; if (f.size > 300_000) { toast(L('That file is too big for a drone.', 'Bu dosya bir drone için fazla büyük.'), { kind: 'warn' }); return; } setText(await f.text()); };
  return (
    <Dialog open onClose={close} title={t(L('Bring in a drone', 'Drone ekle'))} size="m" actions={<>
      <Button variant="primary" disabled={!found} onClick={() => { if (!found) return; const d = copyOf(found.drone, found.drone.name); void add(d); toast(L(`${d.name} is in your garage`, `${d.name} garajında`), { kind: 'ok' }); close(); }}>{t(L('Add to my garage', 'Garajıma ekle'))}</Button>
      <Button icon="upload" onClick={() => file.current?.click()}>{t(L('Pick a file', 'Dosya seç'))}</Button>
      <input ref={file} type="file" accept=".json,application/json,text/plain" hidden onChange={(e) => { void read(e.currentTarget.files?.[0]); e.currentTarget.value = ''; }} /></>}>
      <div class={`g-drop ${over ? 'on' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void read(e.dataTransfer?.files[0]); }}>
        <textarea class="g-code" rows={5} value={text} onInput={(e) => setText(e.currentTarget.value)} spellcheck={false} placeholder={t(L('Paste a share code here, or drop an exported file.', 'Paylaşım kodunu buraya yapıştır veya dışa aktarılmış dosyayı bırak.'))} aria-label={t(L('Share code or file content', 'Paylaşım kodu veya dosya içeriği'))} data-autofocus />
      </div>
      {found && <div class="g-found"><TopView drone={found.drone} /><div><b class="t-wide">{found.drone.name}</b>{found.missing.length > 0 && <p class="g-why"><Icon name="warning" size={0.95} />{t(L('Unknown here and replaced: {x}', 'Burada bilinmiyor, değiştirildi: {x}'), { x: found.missing.join(', ') })}</p>}</div></div>}
      {error && <p class="g-why"><Icon name="warning" size={0.95} />{t(error)}</p>}
    </Dialog>
  );
}

export function RenameDialog({ drone, onClose }: { drone: DroneConfig | null; onClose: () => void }) {
  const [name, setName] = useState(drone?.name ?? '');
  if (!drone) return null;
  const ok = () => { const n = name.trim(); if (!n) return; edit((d) => (d.name === n ? d : { ...d, name: n })); onClose(); };
  return (
    <Dialog open onClose={onClose} title={t(L('Rename', 'Yeniden adlandır'))} actions={<><Button variant="primary" disabled={!name.trim()} onClick={ok}>{t(L('Save name', 'Adı kaydet'))}</Button><Button sound="back" onClick={onClose}>{t(L('Cancel', 'Vazgeç'))}</Button></>}>
      <TextField label={t(L('Name', 'Ad'))} value={name} onChange={setName} maxLength={32} onEnter={ok} />
    </Dialog>
  );
}
