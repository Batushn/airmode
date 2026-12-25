import { useEffect, useRef, useState } from 'preact/hooks';
import { app } from '../../core/app';
import { L, t } from '../../core/i18n';
import { back, go, route } from '../../core/store';
import { deleteRecording, encodeRecording, importRecording, listRecordings, recordingFileName, saveRecording, type StoredRecording } from '../../game/recording';
import { currentDrone, mapInfo, pendingMap } from '../content';
import { hud, resetHud } from '../hud-state';
import { Button, confirm, EmptyState, IconButton, List, Progress, toast } from '../kit';
import { download } from '../lib/backup';
import { MapPicture, MedalMark } from '../lib/course';
import { ReplayAnalysis } from '../lib/modules';
import { bytes, date, medalFor, time } from '../lib/format';
import { Screen } from '../shell';

const seconds = (r: StoredRecording['recording']) => { const n = r.data.length / r.stride; return n > 1 ? r.data[(n - 1) * r.stride]! - r.data[0]! : 0; };

/** Route argument of the analysis: this and the key of the recording. */
const LOOK = 'analyse/';
function Analysis({ r }: { r: StoredRecording }) {
  const m = mapInfo(r.recording.map), c = m?.courses.find((x) => x.id === r.recording.course);
  return <Screen title={[m ? t(m.name) : r.recording.map, c && t(c.name)].filter(Boolean).join(', ')} class="replay-look"><ReplayAnalysis recording={r.recording} /></Screen>;
}

export function Replays() {
  const [list, setList] = useState<StoredRecording[] | null>(null);
  const [id, setId] = useState<string>();
  const file = useRef<HTMLInputElement>(null);
  const load = () => listRecordings().then((l) => setList(l.sort((a, b) => (a.recording.date < b.recording.date ? 1 : -1))), () => setList([]));
  useEffect(() => { app.showroom(currentDrone.peek() ?? null, 'hidden'); void load(); }, []);
  const items = (list ?? []).map((r) => ({ id: r.key, ...r })), sel = items.find((r) => r.id === id) ?? items[0];
  const play = async (r: StoredRecording | undefined) => { if (r) { resetHud(); pendingMap.value = mapInfo(r.recording.map) ?? null; hud.loading.value = { req: null, map: null, progress: 0, label: L('Opening the replay', 'Tekrar açılıyor') }; go('game', r.recording.map); try { await app.replay(r.recording); } catch (e) { console.error('replay failed', e); hud.loading.value = null; back(); toast(L('This recording could not be opened.', 'Bu kayıt açılamadı.'), { kind: 'error' }); } } };
  const bring = async (f?: File) => { if (!f) return; try { const key = await saveRecording(await importRecording(f)); await load(); setId(key); toast(L('Replay added', 'Tekrar eklendi'), { kind: 'ok' }); } catch { toast(L('This is not an AIRMODE recording.', 'Bu bir AIRMODE kaydı değil.'), { kind: 'error' }); } };
  const map = mapInfo(sel?.recording.map), course = map?.courses.find((c) => c.id === sel?.recording.course);
  const looked = route.value.arg?.startsWith(LOOK) ? items.find((r) => r.id === route.value.arg!.slice(LOOK.length)) : undefined;
  if (looked) return <Analysis r={looked} />;
  return (
    <Screen section="replays" class="replays" actions={<><Button size="s" icon="graph" onClick={() => go('blackbox')}>Blackbox</Button><Button size="s" icon="upload" onClick={() => file.current?.click()}>{t(L('Add a file', 'Dosya ekle'))}</Button><input ref={file} type="file" accept=".airmode-run" hidden onChange={(e) => { void bring(e.currentTarget.files?.[0]); e.currentTarget.value = ''; }} /></>}>
      {!list ? <Progress label={t(L('Loading', 'Yükleniyor'))} /> : !sel ? (
        <EmptyState icon="replay" title={t(L('No replays yet', 'Henüz tekrar yok'))} text={t(L('Your best run on every course is kept by itself. Other runs you save from the result screen.', 'Her parkurdaki en iyi uçuşun kendiliğinden saklanır. Diğerlerini sonuç ekranından kaydedersin.'))} action={<Button variant="plate" icon="race" onClick={() => go('race')}>{t(L('Fly a race', 'Yarış uç'))}</Button>} />
      ) : <>
        <div class="races-list" data-hit>
          <List label={t(L('Replays', 'Tekrarlar'))} items={items} value={sel.id} onChange={setId} onActivate={(_, r) => void play(r)} render={(r) => {
            const m = mapInfo(r.recording.map), c = m?.courses.find((x) => x.id === r.recording.course);
            return <span class="race-row"><MedalMark medal={c && medalFor(r.recording.time, c.medals)} size={1.5} /><span><b>{m ? t(m.name) : r.recording.map}</b><small>{c ? t(c.name) : t(L('Free flight', 'Serbest uçuş'))}</small></span><span class="t-num race-best">{time(r.recording.time ?? seconds(r.recording))}</span><span class="race-gap">{date(r.recording.date)}</span></span>;
          }} />
        </div>
        <section class="races-detail" data-hit>
          <div class="races-photo">{map && <MapPicture id={map.id} />}<div class="races-title"><h2 class="t-wide">{map ? t(map.name) : sel.recording.map}</h2><p><b>{course ? t(course.name) : t(L('Free flight', 'Serbest uçuş'))}</b><span>{sel.recording.drone.name}</span></p></div></div>
          <div class="replay-info">
            <div class="races-best"><span class="t-muted t-small">{sel.id.startsWith('best/') ? t(L('Your best run', 'En iyi uçuşun')) : date(sel.recording.date)}</span><b class="t-wide t-num">{time(sel.recording.time ?? seconds(sel.recording))}</b><span class="t-small t-muted">{t(L('{s} s recorded, {b}', '{s} s kayıt, {b}'), { s: Math.round(seconds(sel.recording)), b: bytes(sel.recording.data.byteLength) })}</span></div>
            <div class="row"><Button variant="primary" size="l" icon="fly" onClick={() => void play(sel)}>{t(L('Watch', 'İzle'))}</Button>
              <Button size="l" icon="graph" onClick={() => go('replays', LOOK + sel.id)}>{t(L('Analyse', 'İncele'))}</Button>
              <Button size="l" icon="data" onClick={() => download(recordingFileName(sel.recording), new Blob([encodeRecording(sel.recording)]))}>{t(L('Save file', 'Dosyaya kaydet'))}</Button>
              <IconButton size="l" variant="solid" icon="trash" label={t(L('Delete', 'Sil'))} onClick={async () => { if (await confirm({ title: L('Delete this replay?', 'Bu tekrar silinsin mi?'), text: sel.id.startsWith('best/') ? L('Your best time stays, but its ghost is gone.', 'En iyi süren kalır ama hayaleti gider.') : undefined, yes: L('Delete replay', 'Tekrarı sil'), danger: true })) { await deleteRecording(sel.id); await load(); } }} /></div>
          </div>
        </section>
      </>}
    </Screen>
  );
}
