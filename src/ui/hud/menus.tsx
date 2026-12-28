// Everything that opens over a flight: pause, result, lost controller, photo mode, replay player.
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { app, type ReplayCamera, type ReplayControls } from '../../core/app';
import { L, t } from '../../core/i18n';
import { back, paused, route, settings } from '../../core/store';
import type { L10n } from '../../core/types';
import { allMaps, currentDrone, launch, lessons, pendingMap } from '../content';
import { hud, resetHud, touchScreen, type ResultView } from '../hud-state';
import { Button, clickSound, decimal, Dialog, hoverSound, Icon, IconButton, pushLayer, SegmentedControl, Stars, toast } from '../kit';
import { download } from '../lib/backup';
import { canFill, filled, toggleFull } from '../lib/fullscreen';
import { CoursePlan, MedalMark, MedalScale } from '../lib/course';
import { BlackboxActions, BlackboxView, moduleExport } from '../lib/modules';
import { delta, int, medalFor, MEDAL, time } from '../lib/format';
import { SettingsPanel } from '../screens/settings/index';
import { room, toRoom } from '../online';
import { startLesson } from '../screens/train';
import { quitRoom } from './together';
import { KeyList } from './action-hint';
import { openFeedback } from '../feedback';

export function leave(): void { if (hud.together.peek() && room.peek()) { toRoom(); return; } paused.value = false; app.quit(); resetHud(); back(); }
/** Out of a replay: to the result it was opened from, or to the menu. */
function closeReplay(): void { if (!app.closeReplay()) leave(); }
export function again(): void { paused.value = false; hud.result.value = null; app.restart(); }

interface MenuItem { id: string; label: L10n; run: () => void; sound?: 'back' | 'confirm' }
/** Vertical menu in the voice of the home screen. */
function BigMenu({ items, label }: { items: MenuItem[]; label: string }) {
  const [sel, setSel] = useState(0);
  return <nav class="home-menu small" aria-label={label}>{items.map((it, i) => <button key={it.id} type="button" class={i === sel ? 'on' : ''} data-autofocus={i === 0 || undefined} onPointerEnter={() => { setSel(i); hoverSound(); }} onFocus={() => setSel(i)} onClick={() => { clickSound(it.sound); it.run(); }}><span class="home-label">{t(it.label)}</span></button>)}</nav>;
}

// ───────────────────────── pause

export function PauseMenu() {
  const [view, setView] = useState<'menu' | 'settings' | 'tune' | 'blackbox'>('menu'), [tab, setTab] = useState('controls');
  // The garage may bring a panel that tunes the drone in the air, and the camera angle, which pilots look for first.
  const [tune, setTune] = useState<(() => ComponentChildren) | null>(null), [camera, setCamera] = useState<(() => ComponentChildren) | null>(null);
  useEffect(() => {
    moduleExport('garage', 'TunePanel').then((P) => { if (P) setTune(() => () => <P />); }, (e) => console.error('tune panel failed to load', e));
    moduleExport('garage', 'CameraAngle').then((P) => { if (P) setCamera(() => () => <P />); }, (e) => console.error('camera angle failed to load', e));
  }, []);
  const root = useRef<HTMLElement>(null), state = useRef(view); state.current = view;
  const resume = () => { paused.value = false; app.resume(); };
  useLayoutEffect(() => pushLayer(root.current!, () => { if (state.current === 'menu') resume(); else setView('menu'); }), []);
  const map = pendingMap.value, course = hud.course.value, r = hud.race.value, l = hud.source.value === 'touch' ? null : hud.lesson.value;
  const shared = hud.together.value ? room.value : null;
  const items: MenuItem[] = [
    { id: 'resume', label: L('Keep flying', 'Uçmaya devam'), run: resume, sound: 'confirm' },
    // A finger reaches the buttons on the lesson card, a pad and a radio find them here
    ...(l?.demo ? [{ id: 'demo', label: L('Show me this step', 'Bu adımı göster'), run: () => { resume(); l.demo!(); } }] : []),
    ...(l?.skip ? [{ id: 'skip', label: L('Skip this step', 'Bu adımı atla'), run: () => { resume(); l.skip!(); } }] : []),
    ...(shared ? [] : [{ id: 'restart', label: r ? L('Restart race', 'Yarışı baştan başlat') : hud.lesson.value ? L('Restart lesson', 'Dersi baştan başlat') : L('Back to the start', 'Başa dön'), run: () => { again(); app.resume(); } }]),
    ...(tune ? [{ id: 'tune', label: L('Tune the drone', 'Drone’u ayarla'), run: () => setView('tune') }] : []),
    { id: 'blackbox', label: L('Blackbox', 'Blackbox'), run: () => setView('blackbox') },
    { id: 'settings', label: L('Settings', 'Ayarlar'), run: () => setView('settings') },
    { id: 'feedback', label: L('Report a problem or idea', 'Sorun ya da fikir bildir'), run: () => openFeedback() },
    { id: 'photo', label: L('Photo mode', 'Fotoğraf modu'), run: () => { paused.value = false; hud.photo.value = true; app.photo(true); } },
    ...(shared ? [{ id: 'room', label: L('Back to the room', 'Odaya dön'), run: toRoom, sound: 'back' as const }] : []),
    { id: 'quit', label: shared ? (shared.host ? L('Close the room', 'Odayı kapat') : L('Leave the room', 'Odadan çık')) : route.value.mode === 'editor_test' ? L('Back to the designer', 'Tasarıma dön') : L('Leave', 'Çık'), run: shared ? () => void quitRoom() : leave, sound: 'back' },
  ];
  return (
    <section ref={root} class={`over pause ${view === 'menu' ? '' : 'pause-wide'}`} data-hit role="dialog" aria-modal="true" aria-label={t(L('Paused', 'Duraklatıldı'))}>
      {view === 'menu' ? <>
        <div class="pause-main">
          <h2 class="t-title">{map ? t(map.name) : t(L('Paused', 'Duraklatıldı'))}</h2>
          <p class="pause-sub">{hud.lesson.value ? t(hud.lesson.value.title) : course ? t(course.name) : t(L('Free flight', 'Serbest uçuş'))}</p>
          <BigMenu items={items} label={t(L('Pause menu', 'Duraklatma menüsü'))} />
          {camera && <div class="pause-camera">{camera()}</div>}
        </div>
        {hud.source.value !== 'touch' && <KeyList class="pause-keys">{canFill && <Button size="s" icon="fullscreen" onClick={toggleFull}>{t(filled.value ? L('Leave full screen', 'Tam ekrandan çık') : L('Full screen', 'Tam ekran'))}</Button>}</KeyList>}
      </> : <>
        <header class="screen-head"><IconButton icon="back" variant="solid" label={t(L('Back', 'Geri'))} sound="back" onClick={() => setView('menu')} /><h2 class="t-title">{t(view === 'tune' ? L('Tune the drone', 'Drone’u ayarla') : view === 'blackbox' ? L('Blackbox', 'Blackbox') : L('Settings', 'Ayarlar'))}</h2>{view === 'blackbox' && <div class="screen-actions"><BlackboxActions /></div>}</header>
        {view === 'tune' && tune ? <div class="pause-tune">{tune()}</div> : view === 'blackbox' ? <div class="pause-tune"><BlackboxView /></div> : <SettingsPanel tab={tab} onTab={setTab} />}
      </>}
    </section>
  );
}

// ───────────────────────── result

/** The course after this one, for a run that earned a medal. Built-in courses only, own maps have no order. */
function nextCourse(r: ResultView): ResultView['next'] {
  if (r.kind !== 'race' || !r.medal || !r.course) return undefined;
  const rows = allMaps.value.filter((m) => !m.user).flatMap((map) => map.courses.map((course) => ({ map, course })));
  const i = rows.findIndex((x) => x.map.id === r.map.id && x.course.id === r.course!.id), n = i >= 0 ? rows[i + 1] : undefined, drone = currentDrone.value;
  return n && drone && { label: L('Next course', 'Sıradaki parkur'), run: () => void launch({ map: n.map, drone, mode: 'race', course: n.course.id }) };
}

export function Result() {
  const r = hud.result.value!, next = r.next ?? nextCourse(r);
  const root = useRef<HTMLElement>(null), [saved, setSaved] = useState<'no' | 'busy' | 'yes'>(r.saved ? 'yes' : 'no');
  useLayoutEffect(() => pushLayer(root.current!, leave), []);
  // The keys that start a run over do it here too, so that the next try is one press away.
  useEffect(() => {
    const key = (e: KeyboardEvent) => { const c = settings.value.controls.keyboard[e.code]; if (!e.repeat && !e.ctrlKey && !e.metaKey && !hud.lostController.value && (c === 'reset' || c === 'restart_race')) { e.preventDefault(); again(); } };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  const save = async () => { setSaved('busy'); try { await r.save!(); r.saved = true; setSaved('yes'); toast(L('Saved to your replays', 'Tekrarlarına kaydedildi'), { kind: 'ok' }); } catch { setSaved('no'); toast(L('There is no space left to save it.', 'Kaydedecek yer kalmadı.'), { kind: 'error' }); } };
  return (
    <section ref={root} class="over result" data-hit role="dialog" aria-modal="true" aria-label={t(L('Result', 'Sonuç'))}>
      <div class="result-in">
        <header><h2 class="t-title">{t(headline(r))}</h2><p class="pause-sub">{[t(r.map.name), r.lesson ? t(r.lesson.title) : r.course && t(r.course.name), r.drone].filter(Boolean).join(', ')}</p></header>
        {r.kind === 'race' ? <RaceResult r={r} /> : r.kind === 'lesson' ? <LessonResult r={r} /> : <FreestyleResult r={r} />}
        {r.advice && r.advice.length > 0 && <CoachAdvice list={r.advice} />}
        <footer class="row">
          {next && <Button variant="primary" size="l" iconEnd="next" onClick={next.run} autoFocus>{t(next.label)}</Button>}
          <Button variant={next ? 'plate' : 'primary'} size="l" icon="reset" onClick={again} autoFocus={!next}>{t(L('Fly again', 'Tekrar uç'))}</Button>
          {r.watch && <Button size="l" icon="replay" onClick={r.watch}>{t(L('Watch', 'İzle'))}</Button>}
          {r.save && <Button size="l" icon={saved === 'yes' ? 'check' : 'data'} disabled={saved !== 'no'} onClick={() => void save()}>{t(saved === 'yes' ? L('Saved', 'Kaydedildi') : L('Save replay', 'Tekrarı kaydet'))}</Button>}
          <Button size="l" variant="ghost" sound="back" onClick={leave}>{t(L('Leave', 'Çık'))}</Button>
        </footer>
      </div>
    </section>
  );
}
function headline(r: ResultView): L10n {
  if (r.kind === 'lesson') return r.stars === 3 ? L('Three stars', 'Üç yıldız') : r.stars ? L('Lesson passed', 'Ders tamam') : L('Not yet', 'Henüz olmadı');
  if (r.best) return r.kind === 'freestyle' ? L('New best score', 'Yeni en iyi puan') : L('New best time', 'Yeni en iyi süre');
  if (r.kind === 'freestyle') return L('Run finished', 'Uçuş bitti');
  return r.medal ? L('Race finished', 'Yarış bitti') : L('Finished, no medal', 'Bitti, madalya yok');
}

function RaceResult({ r }: { r: ResultView }) {
  const bestLap = r.laps?.length ? Math.min(...r.laps) : undefined;
  return (
    <div class="result-cols">
      <div>
        <div class="board"><span class="t-num">{time(r.time)}</span></div>
        <p class="board-sub">{r.medal && <><MedalMark medal={r.medal} size={2} /><b>{t(MEDAL[r.medal])}</b></>}{r.previous !== undefined && r.time !== undefined && <span class={`delta ${r.time <= r.previous ? 'good' : 'bad'}`}>{delta(r.time - r.previous)}</span>}{r.previous !== undefined && <span class="t-small t-muted">{t(L('to your best {b}', 'en iyi süren {b}'), { b: time(r.previous) })}</span>}</p>
        {r.laps && r.laps.length > 1 && <ol class="laps">{r.laps.map((l, i) => <li key={i} class={l === bestLap ? 'best' : ''}><span>{t(L('Lap {n}', 'Tur {n}'), { n: i + 1 })}</span><b class="t-num">{time(l)}</b><em class="t-num">{l === bestLap ? t(L('fastest', 'en hızlı')) : delta(l - bestLap!, 2)}</em></li>)}</ol>}
      </div>
      {r.course && <div><MedalScale medals={r.course.medals} now={r.time} best={r.previous} /><CoursePlan map={r.map} course={r.course} /></div>}
    </div>
  );
}
/** What the coach saw in the flight, each with the lesson that trains it. */
function CoachAdvice({ list }: { list: NonNullable<ResultView['advice']> }) {
  return (
    <section class="coach" aria-label={t(L('Coach', 'Eğitmen'))}>
      <h3>{t(L('Coach', 'Eğitmen'))}</h3>
      <ul>{list.map((a, i) => { const l = lessons.value.find((x) => x.id === a.lesson); return <li key={i}><p>{t(a.text)}</p>{l && <Button size="s" icon="train" onClick={() => { hud.result.value = null; startLesson(l); }}>{t(l.title)}</Button>}</li>; })}</ul>
    </section>
  );
}
function LessonResult({ r }: { r: ResultView }) {
  return (
    <div class="result-cols">
      <div><div class="board board-stars"><Stars value={r.stars ?? 0} size={4.5} /></div>{r.lesson?.note && <p class="result-note">{t(r.lesson.note)}</p>}</div>
      {r.goals && <ul class="result-goals">{r.goals.map((g, i) => <li key={i} class={g.done ? 'done' : ''}><Icon name={g.done ? 'check' : 'minus'} size={1.1} /><span>{t(g.label)}</span>{g.value && <b class="t-num">{g.value}</b>}{g.star && <Stars value={g.star} size={.8} />}</li>)}</ul>}
    </div>
  );
}
function FreestyleResult({ r }: { r: ResultView }) {
  return (
    <div class="result-cols">
      <div><div class="board"><span class="t-num">{int(r.score ?? 0)}</span></div>{r.previousScore !== undefined && <p class="board-sub"><span class="t-small t-muted">{t(L('Your best: {n}', 'En iyin: {n}'), { n: int(r.previousScore) })}</span></p>}
        {r.goals && <ul class="result-goals">{r.goals.map((g, i) => <li key={i} class={g.done ? 'done' : ''}><Icon name={g.done ? 'check' : 'minus'} size={1.1} /><span>{t(g.label)}</span>{g.value && <b class="t-num">{g.value}</b>}</li>)}</ul>}</div>
      {r.tricks && <ul class="result-goals">{r.tricks.map((x, i) => <li key={i} class="done"><b class="t-num">{x.count}×</b><span>{t(x.name)}</span><b class="t-num">{int(x.points)}</b></li>)}</ul>}
    </div>
  );
}

// ───────────────────────── controller gone

export function LostController() {
  const l = hud.lostController.value;
  if (!l) return null;
  return (
    <Dialog open title={t(L('Controller disconnected', 'Kumanda bağlantısı kesildi'))} icon="controller" onClose={() => { hud.lostController.value = null; }}
      actions={<><Button variant="primary" onClick={() => { hud.lostController.value = null; app.resume(); }} autoFocus>{touchScreen.value ? t(L('Fly with touch sticks', 'Dokunmatikle uç')) : t(L('Fly with the keyboard', 'Klavyeyle uç'))}</Button><Button onClick={leave}>{t(L('Leave', 'Çık'))}</Button></>}>
      <p>{t(L('{n} is gone. Plug it back in and move a stick, the flight waits for you.', '{n} yok oldu. Tekrar tak ve bir stick oynat, uçuş seni bekliyor.'), { n: l.name })}</p>
    </Dialog>
  );
}

// ───────────────────────── photo mode

export function PhotoBar() {
  const root = useRef<HTMLDivElement>(null), [busy, setBusy] = useState(false);
  const close = () => { app.photo(false); hud.photo.value = false; paused.value = true; };
  useLayoutEffect(() => pushLayer(root.current!, close), []);
  const shoot = async (k: number) => {
    setBusy(true);
    try { download(`airmode-${route.peek().arg ?? 'photo'}-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.png`, await app.screenshot(Math.round(innerWidth * k), Math.round(innerHeight * k))); toast(L('Picture saved to your downloads', 'Fotoğraf indirilenlere kaydedildi'), { kind: 'ok' }); }
    catch (e) { console.error('photo failed', e); toast(L('The picture could not be saved.', 'Fotoğraf kaydedilemedi.'), { kind: 'error' }); }
    setBusy(false);
  };
  return (
    <div ref={root} class="over-bar photo-bar" data-hit role="dialog" aria-label={t(L('Photo mode', 'Fotoğraf modu'))}>
      <span class="t-small">{t(L('Drag to look, WASD to move, Q and E for height, wheel to zoom', 'Bakmak için sürükle, WASD ile gez, Q ve E yükseklik, tekerlek zoom'))}</span>
      <Button variant="primary" icon="camera" disabled={busy} onClick={() => void shoot(devicePixelRatio || 1)} autoFocus>{t(L('Take picture', 'Fotoğraf çek'))}</Button>
      <Button disabled={busy} onClick={() => void shoot(Math.min(4, 3840 / innerWidth))}>4K</Button>
      <Button variant="ghost" sound="back" onClick={close}>{t(L('Close', 'Kapat'))}</Button>
    </div>
  );
}

// ───────────────────────── replay player

const CAMERAS: [ReplayCamera, L10n][] = [['tv', L('TV', 'TV')], ['chase', L('Chase', 'Takip')], ['orbit', L('Orbit', 'Yörünge')], ['fpv', L('FPV', 'FPV')], ['free', L('Free', 'Serbest')]];
export function ReplayBar({ r }: { r: ReplayControls }) {
  const root = useRef<HTMLDivElement>(null), playing = r.playing.value;
  useLayoutEffect(() => pushLayer(root.current!, closeReplay), []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.code === 'Space') { e.preventDefault(); r.playing.value = !r.playing.value; } else if (e.code === 'KeyC') { const i = CAMERAS.findIndex(([c]) => c === r.camera.value); r.camera.value = CAMERAS[(i + 1) % CAMERAS.length]![0]; } else if (e.code === 'KeyH') hud.visible.value = !hud.visible.value; };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [r]);
  const map = pendingMap.value, course = map?.courses.find((c) => c.id === r.recording.course);
  return (
    <div ref={root} class={`over-bar replay-bar ${hud.visible.value ? '' : 'gone'}`} data-hit role="group" aria-label={t(L('Replay', 'Tekrar'))}>
      <IconButton icon={playing ? 'pause' : 'fly'} variant="plate" size="l" label={t(playing ? L('Pause', 'Duraklat') : L('Play', 'Oynat'))} sound="none" onClick={() => { r.playing.value = !playing; }} />
      <div class="replay-scrub"><Clock r={r} /><input type="range" min={0} max={r.duration} step={.02} value={r.time.value} aria-label={t(L('Position', 'Konum'))} aria-valuetext={time(r.time.value, 1)} style={{ '--p': r.time.value / (r.duration || 1) }} onInput={(e) => r.seek(e.currentTarget.valueAsNumber)} /></div>
      <SegmentedControl hideLabel size="s" label={t(L('Speed', 'Hız'))} value={r.speed.value} onChange={(v) => { r.speed.value = v; }} options={[.25, .5, 1, 2].map((v) => ({ value: v, label: `${decimal(String(v))}×` }))} />
      <SegmentedControl hideLabel size="s" label={t(L('Camera', 'Kamera'))} value={r.camera.value} onChange={(v) => { r.camera.value = v; }} options={CAMERAS.map(([value, l]) => ({ value, label: t(l) }))} />
      <Button variant="ghost" icon="exit" sound="back" onClick={closeReplay}>{t(L('Close', 'Kapat'))}</Button>
      {course && r.recording.time && <span class="sr">{t(course.name)}, {t(MEDAL[medalFor(r.recording.time, course.medals) ?? 'bronze'])}</span>}
    </div>
  );
}
function Clock({ r }: { r: ReplayControls }) { return <span class="t-num">{time(r.time.value, 1)}<span class="t-muted"> / {time(r.duration, 1)}</span></span>; }

/** Buttons for thumbs, above the virtual sticks. */
export function TouchButtons() {
  const armed = hud.armed.value, over = hud.crash.value?.kind === 'flipped' || hud.prompt.value === 'turtle';
  return (
    <div class="touch-buttons">
      <IconButton icon="pause" variant="solid" size="l" label={t(L('Pause', 'Duraklat'))} onClick={() => app.input.trigger('pause')} />
      <Button size="l" variant={armed ? 'plate' : 'primary'} aria-pressed={armed} onClick={() => app.input.trigger('arm_toggle')}>{armed ? 'Disarm' : 'Arm'}</Button>
      {over && <Button size="l" variant="plate" onClick={() => app.input.trigger('turtle')}>Turtle</Button>}
      <IconButton icon="reset" variant="solid" size="l" label={t(L('Start over', 'Baştan başla'))} onClick={() => app.input.trigger('reset')} />
      <IconButton icon="camera" variant="solid" size="l" label={t(L('Change camera', 'Kamera değiştir'))} onClick={() => app.input.trigger('camera')} />
    </div>
  );
}
