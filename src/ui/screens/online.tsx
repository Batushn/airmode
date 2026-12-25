// Flying together: the list of open rooms, a room of one's own, and the room itself with its pilots.
import type { CSSProperties } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { app } from '../../core/app';
import { L, t } from '../../core/i18n';
import { setSetting, settings } from '../../core/store';
import type { L10n } from '../../core/types';
import { relays } from '../../net/exchange';
import { Browser, type Listing } from '../../net/meet';
import { COLORS, MAX_PILOTS, PROTOCOL, ranking, type Pilot } from '../../net/protocol';
import { HostRoom, type Room } from '../../net/room';
import { readCode } from '../../net/secret';
import { allDrones, allMaps, currentDrone, mapInfo } from '../content';
import { Button, clickSound, confirm, EmptyState, Icon, IconButton, List, SegmentedControl, Select, Tag, TextField, toast, Toggle } from '../kit';
import { CoursePlan, MapPicture } from '../lib/course';
import { time } from '../lib/format';
import { begin, cancelEnter, choice, choose, entering, enterRoom, failed, hostName, inviteLink, leaveRoom, me, openRoom, possible, room, setName, settle, WHY } from '../online';
import { Screen } from '../shell';
import { useMapDef } from './maps';

async function invite(code: string): Promise<void> {
  const url = inviteLink(code);
  try { await navigator.clipboard.writeText(url); toast(L('Link copied, send it to your friends', 'Link kopyalandı, arkadaşlarına gönder'), { kind: 'ok' }); }
  catch { toast({ en: `The browser did not allow copying. The address is ${url}`, tr: `Tarayıcı kopyalamaya izin vermedi. Adres: ${url}` }, { kind: 'warn', time: 15_000 }); }
}

export function Online() {
  useEffect(() => { app.showroom(null, 'hidden'); }, []);
  const r = room.value;
  return r ? <RoomView key={r.code} r={r} /> : <Lobby />;
}

// ───────────────────────── outside

function Lobby() {
  const [rooms, setRooms] = useState<Listing[]>([]), [up, setUp] = useState(0), [slow, setSlow] = useState(false), [sel, setSel] = useState<string>();
  useEffect(() => {
    if (!possible) return;
    const x = relays(), let_go = x.hold(), b = new Browser(x), a = b.rooms.subscribe(setRooms), c = x.open.subscribe(setUp), timer = setTimeout(() => setSlow(true), 6000);
    return () => { clearTimeout(timer); a(); c(); b.stop(); let_go(); };
  }, []);
  const e = entering.value, f = failed.value;
  return (
    <Screen section="online" class="online">
      <section class="online-rooms" data-hit aria-label={t(L('Open rooms', 'Açık odalar'))}>
        <header><h2 class="t-head">{t(L('Open rooms', 'Açık odalar'))}</h2><span class="t-small t-muted" role="status">{up ? t(L('Live', 'Canlı')) : slow ? t(L('No connection', 'Bağlantı yok')) : t(L('Connecting', 'Bağlanıyor'))}<i class={`online-dot ${up ? 'on' : ''}`} /></span></header>
        {e && <Entering />}
        {!e && f && <div class="online-failed" role="alert"><Icon name="warning" size={1.4} /><div><b>{t(WHY[f.why as keyof typeof WHY].title)}</b><p>{t(WHY[f.why as keyof typeof WHY].text)}</p></div>
          <Button size="s" onClick={() => void enterRoom(f.code)}>{t(L('Try again', 'Tekrar dene'))}</Button><IconButton size="s" icon="close" label={t(L('Close', 'Kapat'))} onClick={() => { failed.value = null; }} /></div>}
        {rooms.length ? <List label={t(L('Open rooms', 'Açık odalar'))} items={rooms} value={sel} onChange={setSel} onActivate={(id) => { const x = rooms.find((y) => y.id === id); if (x) void enterRoom(x.code); }} render={(x, on) => <RoomRow x={x} on={on} />} />
          : <EmptyState icon="user" title={!possible ? t(L('This browser cannot do it', 'Bu tarayıcı desteklemiyor')) : !up && slow ? t(L('The list does not load', 'Liste gelmiyor')) : t(L('Nobody has a room open right now', 'Şu an açık oda yok'))}
            text={!possible ? t(L('Flying together needs WebRTC and a page opened over https.', 'Birlikte uçuş WebRTC ve https ile açılmış bir sayfa ister.')) : !up && slow ? t(L('The relays that carry it cannot be reached from this network.', 'Listeyi taşıyan aracılara bu ağdan ulaşılamıyor.')) : t(L('Open one: it appears here for everybody, or only for the friends you send the link to.', 'Sen bir oda aç: ister burada herkes görsün, ister yalnız linki gönderdiğin arkadaşların.'))} />}
        <JoinPanel />
        <p class="online-note t-small t-muted"><Icon name="info" size={1} />{t(L('Rooms connect browsers directly, no server in between. The host and the pilots in a room can therefore see each other’s IP address.', 'Odalar tarayıcıları doğrudan bağlar, arada sunucu yoktur. Bu yüzden oda sahibi ve odadaki pilotlar birbirinin IP adresini görebilir.'))}</p>
      </section>
      <OpenPanel />
    </Screen>
  );
}
const modeName = (m: 'race' | 'free'): L10n => (m === 'race' ? L('Race', 'Yarış') : L('Free flight', 'Serbest uçuş'));

function RoomRow({ x, on }: { x: Listing; on: boolean }) {
  const map = mapInfo(x.map), full = x.pilots >= x.max, other = x.version !== PROTOCOL;
  return (
    <div class="room-row">
      <MapPicture id={x.map} small lazy />
      <span><b>{x.name}</b><small>{t(map?.name ?? x.title)}{x.courseTitle ? `, ${t(x.courseTitle)}` : ''}</small></span>
      <Tag color={x.mode === 'race' ? '--cat-race' : '--cat-freestyle'}>{t(modeName(x.mode))}</Tag>
      <span class="room-row-n"><b class="t-num">{x.pilots}/{x.max}</b><small>{other ? t(L('Other version', 'Başka sürüm')) : full ? t(L('Full', 'Dolu')) : x.busy ? t(L('Racing', 'Yarışta')) : t(L('Open', 'Açık'))}</small></span>
      {on ? <Button size="s" variant="primary" disabled={full || !!entering.value} onClick={(e) => { e.stopPropagation(); void enterRoom(x.code); }}>{t(L('Join', 'Katıl'))}</Button> : <Icon name="next" size={1.1} />}
    </div>
  );
}

function Entering() {
  const e = entering.value!;
  const text = { relays: L('Looking for the room', 'Oda aranıyor'), asking: L('Knocking at the door', 'Kapı çalınıyor'), connecting: L('Connecting the two browsers', 'İki tarayıcı bağlanıyor'), seat: L('Taking a seat', 'Yerine geçiyorsun') }[e.step];
  return <div class="online-entering" role="status"><span class="online-spin" /><div><b class="t-num">{e.code}</b><span>{t(text)}</span></div><Button size="s" sound="back" onClick={cancelEnter} autoFocus>{t(L('Cancel', 'Vazgeç'))}</Button></div>;
}

function OpenPanel() {
  const [max, setMax] = useState(4), [listed, setListed] = useState(true), [busy, setBusy] = useState(false), c = settle(choice.value);
  const open = async () => { setBusy(true); try { await openRoom({ max, listed }); } finally { setBusy(false); } };
  return (
    <section class="online-open" data-hit aria-label={t(L('Open a room', 'Oda aç'))}>
      <h2 class="t-head">{t(L('Open a room', 'Oda aç'))}</h2>
      <TextField label={t(L('Your name', 'Adın'))} icon="user" value={settings.value.pilot_name} maxLength={18} onChange={setName} />
      <Picker />
      <SegmentedControl label={t(L('Pilots', 'Pilot sayısı'))} value={max} onChange={setMax} options={[2, 4, 6, MAX_PILOTS].map((n) => ({ value: n, label: String(n) }))} />
      <Toggle label={t(L('Show in the list', 'Listede göster'))} value={listed} onChange={setListed} hint={listed ? t(L('Everybody can see the room and join.', 'Herkes odayı görüp katılabilir.')) : t(L('Only who has the link or the code gets in.', 'Yalnız linki ya da kodu olan girebilir.'))} />
      <Button variant="primary" size="l" icon="user" block disabled={!possible || busy || !!entering.value || !c.map || !currentDrone.value} onClick={() => void open()}>{t(L('Open the room', 'Odayı aç'))}</Button>
    </section>
  );
}
function JoinPanel() {
  const [text, setText] = useState(''), code = readCode(text);
  const join = () => { if (code) void enterRoom(code); };
  return (
    <div class="online-join">
      <TextField label={t(L('Got a code or a link?', 'Kodun ya da linkin var mı?'))} icon="link" value={text} onChange={setText} onEnter={join} placeholder="K7M2QX" />
      <Button disabled={!code || !!entering.value || !possible} onClick={join}>{t(L('Join', 'Katıl'))}</Button>
    </div>
  );
}

/** Mode, map, course and laps. */
function Picker({ disabled }: { disabled?: boolean }) {
  const c = settle(choice.value), map = mapInfo(c.map), course = map?.courses.find((x) => x.id === c.course);
  const set = (p: Partial<typeof c>) => void choose({ ...c, ...p });
  const laps = course && course.laps > 1 ? [...new Set([1, 2, 3, 5, 8, course.laps])].sort((a, b) => a - b) : [];
  return (
    <div class={`online-pick ${laps.length && c.mode === 'race' ? 'with-laps' : ''}`}>
      <SegmentedControl label={t(L('Mode', 'Mod'))} hideLabel disabled={disabled} value={c.mode} onChange={(mode) => set({ mode, course: undefined, laps: undefined })} options={(['race', 'free'] as const).map((m) => ({ value: m, label: t(modeName(m)), disabled: m === 'race' && !map?.courses.length }))} />
      <Select label={t(L('Map', 'Harita'))} disabled={disabled} value={c.map} onChange={(id) => set({ map: id, course: undefined, laps: undefined })} options={allMaps.value.map((m) => ({ value: m.id, label: t(m.name) }))} />
      {c.mode === 'race' && map && <Select label={t(L('Course', 'Parkur'))} disabled={disabled} value={c.course ?? ''} onChange={(id) => set({ course: id, laps: undefined })} options={map.courses.map((x) => ({ value: x.id, label: t(x.name) }))} />}
      {c.mode === 'race' && course && laps.length > 0 && <Select label={t(L('Laps', 'Tur'))} disabled={disabled} value={c.laps ?? course.laps} onChange={(n) => set({ laps: n })} options={laps.map((n) => ({ value: n, label: String(n) }))} />}
    </div>
  );
}

// ───────────────────────── inside

const STATE: Record<Pilot['state'], L10n> = { lobby: L('In the room', 'Odada'), loading: L('Loading the map', 'Harita yükleniyor'), ready: L('At the start', 'Startta'), flying: L('Flying', 'Uçuyor'), done: L('Finished', 'Bitirdi'), out: L('Back in the room', 'Odaya döndü') };

export const Seat = ({ slot }: { slot: number }) => <i class="seat" style={{ '--c': COLORS[slot] } as CSSProperties} aria-hidden="true" />;

function RoomView({ r }: { r: Room }) {
  const s = r.state.value, my = me.value, host = r instanceof HostRoom ? r : null, map = s.setup.own && !r.host ? undefined : mapInfo(s.setup.map), def = useMapDef(map), course = def?.courses.find((c) => c.id === s.setup.course);
  const between = s.phase === 'lobby' || s.phase === 'results', others = s.pilots.filter((p) => p.slot !== 0), ready = others.filter((p) => p.ready).length;
  const drone = currentDrone.value, wanted = allDrones.value.find((d) => d.id === (map?.courses.find((c) => c.id === s.setup.course)?.drone ?? map?.drone));
  const leave = async () => {
    if (host && s.pilots.length > 1 && !(await confirm({ title: L('Close the room?', 'Oda kapatılsın mı?'), text: L('Everybody in it is sent out.', 'İçerideki herkes çıkarılır.'), yes: L('Close it', 'Kapat'), danger: true }))) return;
    leaveRoom();
  };
  const last = s.phase === 'race' || s.phase === 'results' ? ranking(s.pilots) : [];
  return (
    <Screen section="online" class="online room" title={r.host ? L('Your room', 'Odan') : { en: `Room of ${hostName.value}`, tr: `Oda sahibi: ${hostName.value}` }} onBack={() => void leave()}
      actions={<Button icon="exit" variant="ghost" sound="back" onClick={() => void leave()}>{t(r.host ? L('Close the room', 'Odayı kapat') : L('Leave the room', 'Odadan çık'))}</Button>}>
      <section class="room-pilots" data-hit aria-label={t(L('Pilots', 'Pilotlar'))}>
        <div class="room-invite">
          <div><span class="t-small t-muted">{t(L('Code of the room', 'Oda kodu'))}</span><b class="t-wide room-code">{r.code}</b></div>
          <Button variant="plate" icon="link" onClick={() => void invite(r.code)}>{t(L('Copy the invitation', 'Davet linkini kopyala'))}</Button>
        </div>
        <ul class="room-list">
          {[...s.pilots].sort((a, b) => a.slot - b.slot).map((p) => (
            <li key={p.slot} class={p.slot === r.me ? 'me' : ''}>
              <Seat slot={p.slot} />
              <span class="room-name"><b>{p.name}</b><small>{p.drone}</small></span>
              {p.points > 0 && <span class="t-num room-points">{t(L('{n} pts', '{n} puan'), { n: p.points })}</span>}
              <span class={`room-state ${p.ready ? 'ok' : ''}`}>{p.slot === 0 ? t(L('Host', 'Oda sahibi')) : p.ready ? t(L('Ready', 'Hazır')) : t(STATE[p.state])}{p.ping > 0 && <small class="t-num">{p.ping} ms</small>}</span>
              {host && p.slot !== 0 ? <IconButton size="s" icon="close" label={t(L('Remove {n}', 'Odadan çıkar: {n}'), { n: p.name })} onClick={() => host.kick(p.slot)} /> : <span />}
            </li>
          ))}
          {Array.from({ length: Math.max(0, s.max - s.pilots.length) }, (_, i) => <li key={`f${i}`} class="free"><i class="seat" /><span>{t(L('Free seat', 'Boş yer'))}</span></li>)}
        </ul>
        {host && <div class="room-door">
          <SegmentedControl size="s" label={t(L('Pilots', 'Pilot sayısı'))} value={s.max} onChange={(max) => host.open({ max })} options={[2, 4, 6, 8].map((n) => ({ value: n, label: String(n), disabled: n < s.pilots.length }))} />
          <Toggle label={t(L('Show in the list', 'Listede göster'))} value={s.listed} onChange={(listed) => host.open({ listed })} />
        </div>}
      </section>
      <section class="races-detail room-flight" data-hit aria-label={t(L('What is flown', 'Ne uçuluyor'))}>
        <div class="races-photo"><MapPicture id={s.setup.map} />{def && course && s.setup.mode === 'race' && <CoursePlan map={def} course={course} />}
          <div class="races-title"><h2 class="t-wide">{t(map?.name ?? s.setup.title)}</h2><p><Tag color={s.setup.mode === 'race' ? '--cat-race' : '--cat-freestyle'}>{t(modeName(s.setup.mode))}</Tag>{s.setup.courseTitle && <b>{t(s.setup.courseTitle)}</b>}{s.setup.mode === 'race' && (s.setup.laps ?? course?.laps ?? 1) > 1 && <span>{t(L('{n} laps', '{n} tur'), { n: s.setup.laps ?? course!.laps })}</span>}{s.setup.own && <span>{t(L('Map of the host', 'Oda sahibinin haritası'))}</span>}</p></div>
        </div>
        <div class="races-info">
          <div>
            {last.length > 0 && <ResultRows pilots={last} me={r.me} live={s.phase === 'race'} />}
            {host ? <Picker disabled={!between} /> : last.length === 0 && <p class="t-muted">{t(L('The host picks the map and starts. Choose your drone and say that you are ready.', 'Haritayı oda sahibi seçer ve başlatır. Drone’unu seç, hazır olduğunu söyle.'))}</p>}
          </div>
          <div class="races-options">
            <TextField label={t(L('Your name', 'Adın'))} icon="user" value={settings.value.pilot_name} maxLength={18} onChange={setName} />
            <Select label={t(L('Your drone', 'Drone’un'))} value={drone?.id ?? ''} onChange={(v) => setSetting('drone_id', v)} options={allDrones.value.map((d) => ({ value: d.id, label: d.name }))}
              hint={wanted && wanted.id !== drone?.id ? t(L('Made for {d}.', '{d} için yapıldı.'), { d: wanted.name }) : undefined} />
            {host ? between
              ? <Button variant="primary" size="l" icon={s.setup.mode === 'race' ? 'race' : 'fly'} block autoFocus onClick={() => void begin()}>{t(s.setup.mode === 'race' ? L('Start the race', 'Yarışı başlat') : L('Start flying', 'Uçuşu başlat'))}</Button>
              : <><Entry r={r} my={my} /><Button size="l" icon="exit" block onClick={() => { if (s.phase === 'race') host.finish(); else host.recall(); }}>{t(s.phase === 'race' ? L('End the race', 'Yarışı bitir') : L('Call everybody back', 'Herkesi geri çağır'))}</Button></>
              : between ? <Button variant={my?.ready ? 'plate' : 'primary'} size="l" icon={my?.ready ? 'check' : undefined} block autoFocus aria-pressed={my?.ready} onClick={() => { clickSound(); r.act({ t: 'ready', on: !my?.ready }); }}>{t(my?.ready ? L('Ready', 'Hazırım') : L('I am ready', 'Hazırım de'))}</Button> : <Entry r={r} my={my} />}
            {between && others.length > 0 && <p class="t-small t-muted room-ready">{ready === others.length ? t(L('Everybody is ready.', 'Herkes hazır.')) : t(L('{n} of {m} ready', '{m} pilottan {n} hazır'), { n: ready, m: others.length })}</p>}
            {host && between && others.length === 0 && <p class="t-small t-muted room-ready">{t(L('Nobody else is here yet. You can already start, whoever comes later joins the next race.', 'Henüz kimse yok. Yine de başlayabilirsin, sonra gelen bir sonraki yarışa katılır.'))}</p>}
          </div>
        </div>
      </section>
    </Screen>
  );
}
/** Way into a flight that is under way. */
function Entry({ r, my }: { r: Room; my: Pilot | undefined }) {
  const { phase } = r.state.value;
  if (my?.state === 'lobby' && phase === 'free') return <Button variant="primary" size="l" icon="fly" block autoFocus onClick={() => r.act({ t: 'enter' })}>{t(L('Join the flight', 'Uçuşa katıl'))}</Button>;
  return <p class="t-muted room-ready">{t(my?.state === 'loading' ? L('The map is loading.', 'Harita yükleniyor.') : L('A race is under way. You fly in the next one.', 'Yarış sürüyor. Bir sonrakinde uçacaksın.'))}</p>;
}

/** Table of a race: place, pilot, time or gates, gap. */
export function ResultRows({ pilots, me: own, live }: { pilots: Pilot[]; me: number; live: boolean }) {
  const first = pilots[0]?.time;
  return (
    <ol class="places">
      {pilots.map((p, i) => {
        const lap = p.laps && p.laps.length > 1 ? Math.min(...p.laps) : undefined;
        return (
          <li key={p.slot} class={p.slot === own ? 'me' : ''}>
            <b class="t-num places-n">{p.state === 'out' ? '·' : i + 1}</b><Seat slot={p.slot} />
            <span class="places-name"><b>{p.name}</b><small>{p.drone}{lap !== undefined ? t(L(', best lap {t}', ', en iyi tur {t}'), { t: time(lap) }) : ''}</small></span>
            <span class="t-num places-time">{p.time !== undefined ? <><b>{time(p.time)}</b>{i > 0 && first !== undefined && <small>+{(p.time - first).toFixed(3)}</small>}</> : p.state === 'out' ? t(L('Did not finish', 'Bitiremedi')) : live ? t(L('Gate {n}', '{n}. kapı'), { n: p.passed }) : ''}</span>
          </li>
        );
      })}
    </ol>
  );
}
