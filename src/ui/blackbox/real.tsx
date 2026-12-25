// A log of a real quad next to the simulator: take over its settings, fly the same sticks in the simulator, and read from the
// difference which physical numbers of the simulated quad are off.
import { signal } from '@preact/signals';
import { useMemo, useState } from 'preact/hooks';
import type { Change } from '../../core/analysis/advice';
import { tuneFromHeaders, type PhysicalFit } from '../../core/analysis/fit';
import { duration } from '../../core/analysis/log';
import { REFLY_MAX_S } from '../../core/analysis/refly';
import { L, t } from '../../core/i18n';
import type { DroneConfig, TuneParams } from '../../core/types';
import { toSimParams } from '../../drone/physics';
import type { ParamKey } from '../../sim/gen';
import { simModule } from '../../sim/sim';
import { allDrones } from '../content';
import { Button, EmptyState, Icon, Progress, Select, Specs } from '../kit';
import { job } from './jobs';
import { number } from './plot';
import { addLog, applyToDrone, bId, busy, entries, entry, fail, part, select, tab, targetDrone, type Entry } from './state';
import { Chip, droneReader } from './tuning';
import { percent } from './words';

/** Results of flying a log again, by the id of the real log. */
const flown = signal<Readonly<Record<string, PhysicalFit & { log: string }>>>({});

async function fly(e: Entry, d: DroneConfig, tune: TuneParams): Promise<void> {
  const show = (label: string) => (progress: number): void => { busy.value = { label, progress }; };
  const flying = show(t(L('Flying your sticks in the simulator', 'Sticklerin simülatörde uçuyor')));
  const fitting = show(t(L('Looking for the physical numbers that fit', 'Uyan fiziksel değerler aranıyor')));
  flying(0);
  try {
    // The controller of the real quad with the parts of the simulated one: what is left between the two logs is physics.
    const params = toSimParams({ ...d, tune: { ...d.tune, ...tune } });
    const [t0, t1] = part.peek();
    const module = await simModule();
    const { log, markers } = await job('refly', { id: e.log.id, t0, t1, params, module, name: t(L('Simulator, {name}', 'Simülatör, {name}'), { name: d.name }) }, { progress: flying });
    addLog(log, markers, { ...d, tune: { ...d.tune, ...tune } });
    bId.value = log.id;
    fitting(0);
    const fit = await job('physics', { id: e.log.id, t0, t1, params, module }, { progress: fitting });
    flown.value = { ...flown.peek(), [e.log.id]: { ...fit, log: log.id } };
  } catch (x) { fail(x); }
  busy.value = null;
}

export function Real({ a, onImport }: { a: Entry | null; onImport: () => void }) {
  if (!a || a.log.source !== 'csv') {
    const other = entries.value.find((e) => e.log.source === 'csv');
    return (
      <section class="k-card bb-intro" data-hit>
        <EmptyState icon="drone" title={t(L('Compare with your real quad', 'Gerçek drone’unla karşılaştır'))}
          text={t(L('Record a blackbox log on your quad, turn it into CSV with blackbox_decode and open it here. The simulator then flies the same sticks and shows where it differs.', 'Drone’unda blackbox kaydı al, blackbox_decode ile CSV’ye çevir ve burada aç. Simülatör aynı stickleri uçurur ve nerede farklı olduğunu gösterir.'))}
          action={<div class="bb-tools"><Button variant="primary" icon="upload" onClick={onImport}>{t(L('Open a CSV file', 'CSV dosyası aç'))}</Button>{other && <Button onClick={() => select(other.log.id)}>{t(L('Show {name}', '{name} göster'), { name: other.log.name })}</Button>}</div>} />
        <ol class="bb-howto">
          <li><b>{t(L('Log rate 1/2 or 1 kHz', 'Kayıt hızı 1/2 ya da 1 kHz'))}</b><span>{t(L('Betaflight, Blackbox tab. Include gyro, setpoint, PID, motor, battery and rpm.', 'Betaflight, Blackbox sekmesi. Gyro, setpoint, PID, motor, batarya ve devir açık olsun.'))}</span></li>
          <li><b>{t(L('Fly one minute', 'Bir dakika uç'))}</b><span>{t(L('Rolls, flips, a few full throttle punches and chops. No crash.', 'Roll, flip, birkaç tam gaz çıkış ve gaz kesme. Çarpma olmasın.'))}</span></li>
          <li><b><code>blackbox_decode --save-headers LOG00001.BBL</code></b><span>{t(L('Select the CSV and the headers file together, then the settings of your quad come along.', 'CSV ile headers dosyasını birlikte seç, drone’unun ayarları da gelir.'))}</span></li>
        </ol>
      </section>
    );
  }
  return <RealLog a={a} />;
}

function RealLog({ a }: { a: Entry }) {
  const meta = a.log.meta;
  const tune = useMemo(() => tuneFromHeaders(meta.headers), [a]);
  const count = Object.keys(tune).length;
  const [chosen, setChosen] = useState<string | null>(null);
  const drones = allDrones.value;
  const target = drones.find((d) => d.id === chosen) ?? targetDrone(a);
  const result = flown.value[a.log.id];
  const sim = result && entry(result.log);
  const now = useMemo(() => droneReader(target), [target]);
  const copyList: Change[] = Object.entries(tune).map(([k, to]) => ({ key: k as ParamKey, from: now(k as ParamKey), to: to as number })).filter((c) => Math.abs(c.from - c.to) > 1e-6);
  const seconds = Math.min(REFLY_MAX_S, part.value[1] - part.value[0]);
  const applied = (c: Change): boolean => Math.abs(now(c.key) - c.to) < 1e-4 * Math.max(1e-9, Math.abs(c.to));
  const rest = result?.list.filter((c) => !applied(c)) ?? [];
  const use = async (changes: Change[], what: string): Promise<void> => { if (!target) return; const next = await applyToDrone(a, target, changes, what); if (next) setChosen(next.id); };
  return (
    <div class="bb-real">
      <section class="k-card k-card-pad" data-hit>
        <h2 class="t-head">{a.log.name}</h2>
        <Specs rows={[
          [t(L('Length', 'Uzunluk')), `${number(duration(a.log), 1)} s`], [t(L('Rate', 'Hız')), `${number(a.log.hz, 0)} Hz`],
          ...(meta.craft ? [[t(L('Craft', 'Drone')), meta.craft] as [string, string]] : []), ...(meta.firmware ? [[t(L('Firmware', 'Yazılım')), meta.firmware.split(/\s*\(/)[0]] as [string, string]] : []),
        ]} />
        {meta.notes.length > 0 && <ul class="bb-notes">{meta.notes.map((n) => <li key={n.en}><Icon name="info" size={1} />{t(n)}</li>)}</ul>}
      </section>
      <section class="k-card k-card-pad" data-hit>
        <h2 class="t-head">{t(L('1. Which simulated quad is it?', '1. Simülatörde hangi drone?'))}</h2>
        <div class="bb-tools">
          <Select hideLabel label={t(L('Simulated quad', 'Simülatördeki drone'))} value={target?.id ?? ''} onChange={setChosen} options={drones.map((d) => ({ value: d.id, label: d.name }))} />
          {count > 0 && copyList.length > 0 && target && <Button icon="copy" onClick={() => void use(copyList, t(L('Settings of the real quad', 'Gerçek drone’un ayarları')))}>{t(L('Take over {n} settings', '{n} ayarı aktar'), { n: copyList.length })}</Button>}
          {count > 0 && !copyList.length && <span class="bb-done"><Icon name="check" size={1} />{t(L('Same PIDs, rates and filters', 'PID, rate ve filtreler aynı'))}</span>}
        </div>
        <p class="t-small t-muted">{count > 0
          ? t(L('The log carries the PIDs, rates and filters of your quad.', 'Logda drone’unun PID, rate ve filtre ayarları var.'))
          : t(L('This file has no header, so the settings are unknown. Select the headers file of blackbox_decode together with the CSV.', 'Bu dosyada başlık yok, ayarlar bilinmiyor. blackbox_decode’un headers dosyasını CSV ile birlikte seç.'))}</p>
      </section>
      <section class="k-card k-card-pad" data-hit>
        <h2 class="t-head">{t(L('2. Fly the same sticks', '2. Aynı stickleri uçur'))}</h2>
        <div class="bb-tools">
          <Button variant={result ? 'solid' : 'primary'} icon="fly" disabled={!target || busy.value !== null || !a.log.ch.sp_roll || !a.log.ch.throttle} onClick={() => target && void fly(a, target, tune)}>{result ? t(L('Fly again', 'Tekrar uçur')) : t(L('Fly {s} s in the simulator', 'Simülatörde {s} s uçur'), { s: Math.round(seconds) })}</Button>
          {sim && <Button variant="ghost" iconEnd="next" onClick={() => { bId.value = sim.log.id; tab.value = 'traces'; }}>{t(L('Both over each other', 'İkisini üst üste göster'))}</Button>}
        </div>
        <p class="t-small t-muted">{t(L('Stick and throttle of the log drive the simulated quad. No wind, same battery charge.', 'Logdaki stick ve gaz simülatördeki drone’u uçurur. Rüzgâr yok, batarya doluluğu aynı.'))}</p>
      </section>
      <section class="k-card k-card-pad bb-physics" data-hit>
        <header class="bb-tools"><h2 class="t-head">{t(L('3. Make the simulated quad match', '3. Simülatördeki drone’u eşle'))}</h2><span class="bb-grow" />
          {rest.length > 1 && <Button size="s" variant="primary" icon="check" onClick={() => void use(rest, t(L('Physical numbers', 'Fiziksel değerler')))}>{t(L('Apply all', 'Hepsini uygula'))}</Button>}</header>
        {!result ? <p class="t-muted">{t(L('After the flight the measured differences stand here: motor speed per volt, thrust, inertia, battery sag, noise.', 'Uçuştan sonra ölçülen farklar burada durur: volt başına devir, itki, atalet, batarya çökmesi, gürültü.'))}</p>
          : !result.measured ? <p class="t-muted">{t(L('This log has neither motor nor battery values, so nothing physical can be measured. Switch them on in the Blackbox tab of Betaflight.', 'Bu logda motor ve batarya verisi yok, fiziksel bir şey ölçülemiyor. Betaflight’ın Blackbox sekmesinde bunları aç.'))}</p>
          : !result.list.length ? <p><span class="bb-done"><Icon name="check" size={1} />{t(L('Nothing differs by more than 5 percent.', 'Yüzde 5’ten fazla fark yok.'))}</span></p>
            : <><p class="t-muted">{t(L('The measured numbers differ by {a} on average. With all of these changes {b} would be left.', 'Ölçülen değerler ortalama {a} farklı. Bütün bu değişikliklerle {b} kalır.'), { a: percent(result.before), b: percent(result.after, 1) })}</p><ul>{result.list.map((c) => (
              <li key={c.key}>
                <span class="bb-change"><span>{t(c.label)}</span><Chip c={c} bare /></span>
                <p class="t-small t-muted">{t(c.reason)}</p>
                {applied(c) ? <span class="bb-done"><Icon name="check" size={1} />{t(L('Applied', 'Uygulandı'))}</span> : <Button size="s" onClick={() => void use([c], t(c.label))}>{t(L('Apply', 'Uygula'))}</Button>}
              </li>))}</ul></>}
        {result && rest.length < result.list.length && <p class="t-small t-muted">{t(L('Fly again to see what is left.', 'Ne kaldığını görmek için tekrar uçur.'))}</p>}
      </section>
      {busy.value?.progress !== undefined && <div class="bb-wait"><Progress label={busy.value.label} value={busy.value.progress} /></div>}
    </div>
  );
}
