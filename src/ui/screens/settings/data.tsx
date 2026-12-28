import { useEffect, useRef, useState } from 'preact/hooks';
import { app } from '../../../core/app';
import { L, t } from '../../../core/i18n';
import { bestTimes, go, progress, setSetting, settings, userDrones, userMaps } from '../../../core/store';
import { statsBuilt, statsRefused } from '../../../game/stats';
import { Button, confirm, Specs, toast, Toggle } from '../../kit';
import { bytes } from '../../lib/format';
import { exportAll, importAll, resetAll, resetSettings, storageUse } from '../../lib/backup';
import { Group, Page } from './index';
import { openFeedback } from '../../feedback';

export function Data() {
  const file = useRef<HTMLInputElement>(null);
  const [use, setUse] = useState<Awaited<ReturnType<typeof storageUse>> | null>(null);
  useEffect(() => { void storageUse().then(setUse); }, []);
  const load = async (f: File | undefined) => {
    if (!f) return;
    try { const n = await importAll(await f.text()); toast(t(L('Loaded {d} drones, {m} maps, {b} times', '{d} drone, {m} harita, {b} süre yüklendi'), { d: n.drones, m: n.maps, b: n.times }), { kind: 'ok' }); }
    catch (e) { console.warn('import failed', e); toast(L('This is not an AIRMODE backup file.', 'Bu bir AIRMODE yedek dosyası değil.'), { kind: 'error' }); }
  };
  return (
    <Page>
      <Group title={t(L('Saved in this browser', 'Bu tarayıcıda kayıtlı'))} note={t(L('There is no account and no server. Clearing the browser data removes everything, so make a backup now and then. It also carries your settings and the calibration of your radio to another computer, only replays stay here.', 'Hesap da sunucu da yok. Tarayıcı verileri silinirse her şey gider, arada bir yedek al. Yedek, ayarlarını ve kumanda kalibrasyonunu da başka bilgisayara taşır, sadece tekrarlar burada kalır.'))}>
        <Specs class="data-use" rows={[[t(L('Drones', 'Drone')), userDrones.value.length], [t(L('Maps', 'Harita')), userMaps.value.length], [t(L('Best times', 'En iyi süre')), bestTimes.value.length], [t(L('Lessons', 'Ders')), Object.entries(progress.value).filter(([id, p]) => p.stars && !id.includes('/')).length], [t(L('Replays', 'Tekrar')), use?.replays ?? '–'], [t(L('Space used', 'Kullanılan yer')), use?.bytes ? bytes(use.bytes) : '–']]} />
        <div class="row">
          <Button variant="plate" icon="data" onClick={() => void exportAll().then(() => toast(L('Backup saved to your downloads', 'Yedek indirilenlere kaydedildi'), { kind: 'ok' }))}>{t(L('Save backup', 'Yedek al'))}</Button>
          <Button icon="upload" onClick={() => file.current?.click()}>{t(L('Load backup', 'Yedek yükle'))}</Button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { void load(e.currentTarget.files?.[0]); e.currentTarget.value = ''; }} />
        </div>
      </Group>
      {statsBuilt && <Group title={t(L('Anonymous statistics', 'Anonim istatistikler'))} note={t(L('To make the game better it counts which maps and modes are flown, how long, how smoothly it runs on which graphics chip, which controllers are used and which errors happen. Never your name, your rooms, your own maps or drones, and nothing that is kept in the browser to recognise you.', 'Oyunu iyileştirmek için hangi harita ve modların uçulduğunu, ne kadar sürdüğünü, hangi ekran kartında ne kadar akıcı çalıştığını, hangi kumandaların kullanıldığını ve hangi hataların çıktığını sayar. Adın, odaların, kendi haritaların ve drone’ların asla gönderilmez, seni tanımak için tarayıcıda hiçbir şey saklanmaz.'))}>
        {statsRefused
          ? <p class="t-small t-muted">{t(L('Your browser asks sites not to track, so nothing is sent.', 'Tarayıcın sitelerden izleme yapmamalarını istiyor, bu yüzden hiçbir şey gönderilmiyor.'))}</p>
          : <Toggle label={t(L('Send anonymous statistics', 'Anonim istatistik gönder'))} value={settings.value.interface.stats} onChange={(v) => setSetting('interface', { stats: v })} />}
      </Group>}
      <Group title={t(L('Start over', 'Baştan başla'))}>
        <div class="row">
          <Button icon="reset" onClick={async () => { if (await confirm({ title: L('Reset all settings?', 'Bütün ayarlar sıfırlansın mı?'), text: L('Controls, graphics, sound and OSD go back to default. Drones, maps and times stay.', 'Kontroller, grafik, ses ve OSD varsayılana döner. Drone’lar, haritalar ve süreler kalır.'), yes: L('Reset settings', 'Ayarları sıfırla') })) { resetSettings(); toast(L('Settings are back to default', 'Ayarlar varsayılana döndü'), { kind: 'ok' }); } }}>{t(L('Reset settings', 'Ayarları sıfırla'))}</Button>
          <Button variant="danger" icon="trash" onClick={async () => { if (await confirm({ title: L('Delete everything?', 'Her şey silinsin mi?'), text: L('Your drones, maps, best times, stars and replays are deleted. Without a backup they cannot come back.', 'Drone’ların, haritaların, en iyi sürelerin, yıldızların ve tekrarların silinir. Yedeğin yoksa geri gelmez.'), yes: L('Delete everything', 'Her şeyi sil'), danger: true })) { await resetAll(); app.quit(); go('home'); } }}>{t(L('Delete everything', 'Her şeyi sil'))}</Button>
        </div>
      </Group>
      <Group title={t(L('About', 'Hakkında'))}><div class="row"><Button icon="chat" onClick={() => openFeedback()}>{t(L('Report a problem or idea', 'Sorun ya da fikir bildir'))}</Button><Button icon="info" onClick={() => go('credits')}>{t(L('Credits and licences', 'Emeği geçenler ve lisanslar'))}</Button></div></Group>
    </Page>
  );
}
