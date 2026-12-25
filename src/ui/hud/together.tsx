// What a flight with others adds to the picture: names over the drones, the order of the race, the wait at the start, and the table at the end.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { L, t } from '../../core/i18n';
import { MAX_PILOTS, ranking } from '../../net/protocol';
import { HostRoom } from '../../net/room';
import { hud, pilotTags, type ResultView } from '../hud-state';
import { Button, confirm, Icon, pushLayer, toast } from '../kit';
import { MedalMark } from '../lib/course';
import { delta, height, MEDAL, time } from '../lib/format';
import { begin, hostName, leaveRoom, me, room, toRoom } from '../online';
import { ResultRows, Seat } from '../screens/online';

/** The game writes `pilotTags` every frame, this only moves the elements. */
export function PilotTags() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let id = 0;
    const shown = Array.from({ length: MAX_PILOTS }, () => ({ name: '', far: '', color: '' }));
    const draw = () => {
      id = requestAnimationFrame(draw);
      const box = root.current;
      if (!box) return;
      const w = box.clientWidth, h = box.clientHeight;
      for (let i = 0; i < shown.length; i++) {
        const e = box.children[i] as HTMLElement | undefined, p = pilotTags[i], s = shown[i]!;
        if (!e) continue;
        const on = p ? p.on : 0;
        if (on < 0.03) { if (e.style.opacity !== '0') e.style.opacity = '0'; continue; }
        e.style.opacity = on.toFixed(2);
        e.style.transform = `translate(${(p!.x * w).toFixed(1)}px, ${(p!.y * h).toFixed(1)}px) translate(-50%, -100%)`;
        if (s.name !== p!.name) e.firstElementChild!.textContent = s.name = p!.name;
        if (s.color !== p!.color) e.style.setProperty('--c', (s.color = p!.color));
        const far = p!.distance > 12 ? height(p!.distance) : '';
        if (s.far !== far) e.lastElementChild!.textContent = s.far = far;
      }
    };
    draw();
    return () => cancelAnimationFrame(id);
  }, []);
  return <div ref={root} class="pilot-tags" aria-hidden="true">{Array.from({ length: MAX_PILOTS }, (_, i) => <div key={i} style={{ opacity: 0 }}><b /><small class="t-num" /></div>)}</div>;
}

/** Seconds of the room clock until `at`, counted down in whole seconds. */
function useLeft(at: number | undefined): number | undefined {
  const [, tick] = useState(0), r = room.value;
  useEffect(() => { if (at === undefined) return; const id = setInterval(() => tick((n) => n + 1), 250); return () => clearInterval(id); }, [at]);
  return at === undefined || !r ? undefined : Math.max(0, Math.ceil((at - r.now()) / 1000));
}

export function Standings() {
  const r = room.value, s = r?.state.value;
  if (!r || !s || (s.phase !== 'race' && s.phase !== 'free')) return null;
  if (s.phase === 'free') {
    const up = s.pilots.filter((p) => p.state === 'flying');
    return up.length > 1 ? <ul class="standings" aria-label={t(L('Pilots', 'Pilotlar'))}>{up.map((p) => <li key={p.slot} class={p.slot === r.me ? 'me' : ''}><Seat slot={p.slot} /><b>{p.name}</b></li>)}</ul> : null;
  }
  const list = ranking(s.pilots), first = list[0];
  return (
    <ol class="standings" aria-label={t(L('Order', 'Sıralama'))}>
      {list.map((p, i) => (
        <li key={p.slot} class={`${p.slot === r.me ? 'me' : ''} ${p.state === 'out' ? 'out' : ''}`}>
          <em class="t-num">{p.state === 'out' ? '·' : i + 1}</em><Seat slot={p.slot} /><b>{p.name}</b>
          <span class="t-num">{p.time !== undefined ? time(p.time, 2) : p.state === 'out' || p.state === 'loading' ? '' : i === 0 || !first ? '' : p.passed === first.passed && p.passed > 0 ? `+${(p.at - first.at).toFixed(1)}` : first.passed > p.passed ? t(first.passed - p.passed === 1 ? L('−1 gate', '−1 kapı') : L('−{n} gates', '−{n} kapı'), { n: first.passed - p.passed }) : ''}</span>
        </li>
      ))}
    </ol>
  );
}

/** Between the loaded map and GO, and the last call once somebody is through. */
export function TogetherBanner() {
  const r = room.value, s = r?.state.value, go = useLeft(s?.phase === 'race' ? s.go : undefined), end = useLeft(s?.phase === 'race' ? s.end : undefined), my = me.value;
  if (!r || !s) return null;
  if (s.phase === 'loading' && my?.state !== 'loading') {
    const wait = s.pilots.filter((p) => p.state === 'loading').map((p) => p.name);
    return <div class="banner" role="status"><Icon name="timer" size={1.6} /><div><b>{t(L('Waiting for the others', 'Diğerleri bekleniyor'))}</b><span>{wait.length ? t(L('Still loading: {n}', 'Yüklüyor: {n}'), { n: wait.join(', ') }) : t(L('The start comes in a moment', 'Start birazdan'))}</span></div></div>;
  }
  if (s.phase === 'race' && go !== undefined && go > 3) return <div class="banner" role="status"><Icon name="race" size={1.6} /><div><b aria-hidden="true">{t(L('Start in {n} seconds', '{n} saniye sonra start'), { n: go })}</b><span>{t(hud.armed.value ? L('You are armed. The drone is held until GO.', 'Arm oldun. Drone, UÇ yazısına kadar tutuluyor.') : L('Arm now, the drone is held until GO.', 'Şimdi arm et, drone UÇ yazısına kadar tutuluyor.'))}</span></div></div>;
  if (s.phase === 'race' && end !== undefined && my?.state === 'flying' && !hud.result.value) return <div class={`last-call ${end <= 15 ? 'soon' : ''}`}><Icon name="timer" size={1.1} /><span aria-hidden="true">{t(L('The race closes in {n} s', 'Yarış {n} sn sonra kapanıyor'), { n: end })}</span><span class="sr" role="status">{t(L('The race closes in {n} s', 'Yarış {n} sn sonra kapanıyor'), { n: end > 30 ? 90 : end > 10 ? 30 : 10 })}</span></div>;
  return null;
}

/** The result page of a race against others. The camera behind it follows whoever is still flying. */
export function RoomResult({ r: v }: { r: ResultView }) {
  const r = room.value!, s = r.state.value, root = useRef<HTMLElement>(null), left = useLeft(s.phase === 'race' ? s.end : undefined);
  const [saved, setSaved] = useState<'no' | 'busy' | 'yes'>('no'), host = r instanceof HostRoom ? r : null;
  useLayoutEffect(() => pushLayer(root.current!, toRoom), []);
  const list = ranking(s.pilots), place = list.findIndex((p) => p.slot === r.me) + 1, running = s.phase === 'race', won = place === 1 && v.time !== undefined && list.length > 1;
  const save = async () => { setSaved('busy'); try { await v.save!(); setSaved('yes'); toast(L('Saved to your replays', 'Tekrarlarına kaydedildi'), { kind: 'ok' }); } catch { setSaved('no'); toast(L('There is no space left to save it.', 'Kaydedecek yer kalmadı.'), { kind: 'error' }); } };
  return (
    <section ref={root} class="over result room-result" data-hit role="dialog" aria-modal="true" aria-label={t(L('Result', 'Sonuç'))}>
      <div class="result-in">
        <header>
          <h2 class="t-title">{v.time === undefined ? t(L('Not through the finish', 'Bitişe varamadın')) : won ? t(L('You won', 'Kazandın')) : t(L('Place {n}', '{n}. oldun'), { n: place })}</h2>
          <p class="pause-sub">{[t(v.map.name), v.course && t(v.course.name), running ? (left !== undefined ? t(L('still flying, {n} s left', 'hâlâ uçanlar var, {n} sn kaldı'), { n: left }) : '') : ''].filter(Boolean).join(', ')}</p>
        </header>
        <ResultRows pilots={list} me={r.me} live={running} />
        {v.time !== undefined && <p class="board-sub">{v.medal && <><MedalMark medal={v.medal} size={1.6} /><b>{t(MEDAL[v.medal])}</b></>}{v.previous !== undefined ? <span class={`delta ${v.time <= v.previous ? 'good' : 'bad'}`}>{delta(v.time - v.previous)}</span> : null}{v.previous !== undefined && <span class="t-small t-muted">{t(L('to your best', 'en iyi sürene göre'))}</span>}</p>}
        <footer class="row">
          {host ? <Button variant="primary" size="l" icon="race" autoFocus={!running} disabled={running} onClick={() => void begin()}>{t(L('Race again', 'Yeniden yarış'))}</Button>
            : !running && <Button variant={me.value?.ready ? 'plate' : 'primary'} size="l" icon={me.value?.ready ? 'check' : undefined} aria-pressed={me.value?.ready} autoFocus onClick={() => r.act({ t: 'ready', on: !me.value?.ready })}>{t(me.value?.ready ? L('Ready', 'Hazırım') : L('Again', 'Bir daha'))}</Button>}
          {host && running && <Button size="l" onClick={() => host.finish()}>{t(L('End the race', 'Yarışı bitir'))}</Button>}
          <Button size="l" icon="map" sound="back" autoFocus={running} onClick={toRoom}>{t(host ? L('Another map', 'Başka harita') : L('Back to the room', 'Odaya dön'))}</Button>
          {v.watch && !running && <Button size="l" icon="replay" onClick={v.watch}>{t(L('Watch', 'İzle'))}</Button>}
          {v.save && <Button size="l" icon={saved === 'yes' ? 'check' : 'data'} disabled={saved !== 'no'} onClick={() => void save()}>{t(saved === 'yes' ? L('Saved', 'Kaydedildi') : L('Save replay', 'Tekrarı kaydet'))}</Button>}
        </footer>
        {!host && !running && <p class="t-small t-muted">{t(L('{n} starts the next race.', 'Sıradaki yarışı {n} başlatır.'), { n: hostName.value })}</p>}
      </div>
    </section>
  );
}
/** Out of the flight and out of the room. */
export async function quitRoom(): Promise<void> {
  const r = room.peek();
  if (r?.host && r.state.peek().pilots.length > 1 && !(await confirm({ title: L('Close the room?', 'Oda kapatılsın mı?'), text: L('Everybody in it is sent out.', 'İçerideki herkes çıkarılır.'), yes: L('Close it', 'Kapat'), danger: true }))) return;
  toRoom();
  leaveRoom();
}
