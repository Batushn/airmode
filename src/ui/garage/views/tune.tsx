// The tuning bench: what you turn on the left, what it does to the flight on the right.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { app } from '../../../core/app';
import { L, t } from '../../../core/i18n';
import { route, setSetting, settings } from '../../../core/store';
import type { DroneConfig, L10n, TuneParams } from '../../../core/types';
import type { ParamKey } from '../../../sim/gen';
import { allDrones, contentReady } from '../../content';
import { Button, clickSound, hoverSound, Icon, SegmentedControl, Select, Slider, Tabs, TextField, toast, Toggle } from '../../kit';
import { Screen } from '../../shell';
import { PARAMS, TABS, type TabId } from '../lib/params';
import { rateAt } from '../lib/rates';
import { applySliders, handOf, NEUTRAL, pidsOf, slidersFor, type Hand, type SliderId } from '../lib/sliders';
import { applyStyle, STYLES, type Style } from '../lib/styles';
import { presentable } from '../lib/fix';
import { changedKeys, draft, edit, flush, live, open, setTune, undo, valueIn } from '../state';
import { CliDialog, ProfilesDialog, sameTune } from './cli';
import { ChangedList, SearchResults, TabEditor } from './editor';
import { FilterView, LaunchView, LevelView, LinkView, SpectrumView, TestFlight, TpaView } from './evidence';
import { RatesEditor, RatesView } from './rates';
import { UndoButtons, useUndoKeys } from './undo';

type Mode = 'simple' | 'expert';
type Simple = 'style' | 'sliders' | 'rates';
type Expert = TabId | 'changed';
const KEY = 'airmode.tune-mode', stored = (): Mode => { try { return localStorage.getItem(KEY) === 'expert' ? 'expert' : 'simple'; } catch { return 'simple'; } };
const mode = signal<Mode>(stored()), simpleTab = signal<Simple>('style'), expertTab = signal<Expert>('pid'), query = signal('');
const setMode = (m: Mode) => { mode.value = m; try { localStorage.setItem(KEY, m); } catch { /* private window */ } };
const SIMPLE: readonly string[] = ['style', 'sliders', 'rates'];
/** For links from other screens and for tests: `showTune('expert', 'filters')`. A tab that does not exist is left out. */
export function showTune(m: Mode, tab?: string, search = ''): void {
  setMode(m); query.value = search;
  if (m === 'simple') { if (tab && SIMPLE.includes(tab)) simpleTab.value = tab as Simple; } else if (tab === 'changed' || TABS.some((x) => x.id === tab)) expertTab.value = tab as Expert;
}

// ───────────────────────── styles

const Curve = ({ s }: { s: Style }) => {
  const [rc, max, expo] = s.rates, y = (x: number) => 30 - 28 * rateAt(3, { rc, super: max, expo }, x) / 800, pts = Array.from({ length: 21 }, (_, i) => `${(2 + 44 * i / 20).toFixed(1)} ${y(i / 20).toFixed(1)}`);
  return <svg class="g-curve" viewBox="0 0 48 32" aria-hidden="true"><path d={`M2 2V30H46`} /><path class="line" d={`M${pts.join('L')}`} /></svg>;
};
function Styles({ drone }: { drone: DroneConfig }) {
  const [rates, setRates] = useState(true);
  return (
    <div class="g-styles">
      <p class="g-intro">{t(L('Pick how you want to fly. The gains fit the size and weight of this drone.', 'Nasıl uçmak istediğini seç. Kazançlar bu drone’un boyuna ve ağırlığına uyar.'))}</p>
      <div role="radiogroup" aria-label={t(L('Flying style', 'Uçuş stili'))}>
        {STYLES.map((s) => { const tune = applyStyle(drone, s, rates), on = sameTune(drone, tune, drone.tune); return (
          <button key={s.id} type="button" role="radio" aria-checked={on} class="g-style" onPointerEnter={hoverSound} onClick={() => { clickSound(); if (!on) { edit((d) => ({ ...d, tune, sliders: undefined })); toast(L(`${s.name.en} tune is on ${draft.peek()?.name}`, `${draft.peek()?.name} artık ${s.name.tr} tune’unda`), { action: { label: L('Undo', 'Geri al'), run: undo } }); } }}>
            <Curve s={s} /><span><b>{t(s.name)}</b><small>{t(s.text)}</small></span></button>); })}
      </div>
      <Toggle label={t(L('Also set the rates of this style', 'Bu stilin rate’lerini de ayarla'))} hint={t(L('Off keeps the stick feel you are used to.', 'Kapalıyken alıştığın stick hissi kalır.'))} value={rates} onChange={setRates} />
    </div>
  );
}

// ───────────────────────── sliders

const SLIDERS: { title: L10n; items: { id: SliderId; label: L10n; help: L10n; min?: number }[] }[] = [
  { title: L('Main sliders', 'Ana kaydırıcılar'), items: [
    { id: 'master', label: L('Master', 'Master'), help: L('All gains together. Try this first when the drone feels loose or nervous.', 'Bütün kazançlar birlikte. Drone gevşek ya da gergin hissettiriyorsa önce bunu dene.'), min: 20 },
    { id: 'pi', label: L('Tracking', 'Takip'), help: L('P and I. More follows the stick tighter, too much shakes.', 'P ve I. Fazlası sticki daha sıkı takip eder, çok fazlası titretir.'), min: 20 },
    { id: 'd', label: L('Damping', 'Sönümleme'), help: L('D. The brake against bounce and propwash. Too much heats the motors.', 'D. Sekmeye ve propwash’a karşı fren. Çok fazlası motorları ısıtır.') },
    { id: 'ff', label: L('Stick response', 'Stick tepkisi'), help: L('Feedforward. More feels direct, less feels smooth.', 'Feedforward. Fazlası doğrudan, azı yumuşak hissettirir.') },
  ] },
  { title: L('Fine balance', 'İnce denge'), items: [
    { id: 'i', label: L('Drift and wobble', 'Kayma ve salınım'), help: L('I alone. More holds the angle in wind, too much wobbles after a flip.', 'Sadece I. Fazlası rüzgârda açıyı tutar, çok fazlası flip sonunda salınır.') },
    { id: 'd_max', label: L('Extra damping in fast moves', 'Hızlı harekette ek fren'), help: L('How far D rises while the drone moves fast. 0 keeps D constant.', 'Drone hızlı hareket ederken D’nin ne kadar yükseldiği. 0’da D sabit kalır.') },
    { id: 'pitch_pi', label: L('Pitch tracking', 'Pitch takibi'), help: L('Long frames with the battery along them are heavier on pitch and like more.', 'Bataryası boyuna duran uzun gövdeler pitch’te ağırdır, daha fazlasını sever.') },
    { id: 'pitch_d', label: L('Pitch damping', 'Pitch sönümlemesi'), help: L('Raise it when only the end of a flip bounces.', 'Sadece flip sonu sekiyorsa yükselt.') },
  ] },
  { title: L('Filters', 'Filtreler'), items: [
    { id: 'gyro_filter', label: L('Gyro filters', 'Gyro filtreleri'), help: L('To the right: less filtering, less delay, more motor noise.', 'Sağa doğru: daha az filtre, daha az gecikme, daha çok motor gürültüsü.'), min: 10 },
    { id: 'dterm_filter', label: L('D filters', 'D filtreleri'), help: L('To the right: a sharper D, but warmer motors.', 'Sağa doğru: daha keskin D, ama daha sıcak motorlar.'), min: 10 },
  ] },
];
function Sliders({ drone }: { drone: DroneConfig }) {
  const get = (k: ParamKey) => valueIn(drone, k), s = slidersFor(get, drone.sliders), mine = useRef<{ tune: TuneParams | null; hand: Hand }>({ tune: null, hand: {} });
  // Ratios of gains set by hand are taken once, not from rounded values after every step of a drag.
  if (mine.current.tune !== drone.tune) mine.current = { tune: drone.tune, hand: handOf(get, s) };
  const hand = mine.current.hand, n = Object.keys(hand).length;
  const set = (id: SliderId, v: number) => {
    const next = { ...s, [id]: v };
    setTune(applySliders(get, next, hand, id === 'gyro_filter' ? 'gyro' : id === 'dterm_filter' ? 'dterm' : 'pid'), { key: `slider-${id}`, sliders: next });
    mine.current = { tune: draft.peek()!.tune, hand };
  };
  return (
    <div class="g-sliders">
      <p class="g-intro">{t(L('The sliders of Betaflight with the same steps behind them. 100 is the default of a 5 inch quad.', 'Betaflight kaydırıcıları, arkasında aynı hesap var. 100, 5 inç bir drone’un varsayılanıdır.'))}</p>
      {n > 0 && <div class="g-hand"><p>{t(n === 1 ? L('One gain was set by hand. It keeps its ratio when you move a slider.', 'Bir kazanç elle ayarlanmış. Kaydırıcıyı oynatınca oranını korur.') : L('{n} gains were set by hand. They keep their ratio when you move a slider.', '{n} kazanç elle ayarlanmış. Kaydırıcıyı oynatınca oranlarını korurlar.'), { n })}</p><Button size="s" onClick={() => setTune(pidsOf(s), { sliders: s })}>{t(L('Use slider values', 'Kaydırıcı değerlerini kullan'))}</Button></div>}
      {SLIDERS.map((g) => <section key={g.title.en}><h3>{t(g.title)}</h3>{g.items.map((i) => <Slider key={i.id} label={t(i.label)} hint={t(i.help)} value={s[i.id]} min={i.min ?? 0} max={200} step={5} default={NEUTRAL[i.id]} unit="%" onChange={(v) => set(i.id, v)} />)}</section>)}
    </div>
  );
}

// ───────────────────────── frame of both modes

function Evidence({ drone, tab }: { drone: DroneConfig; tab: Simple | Expert }) {
  switch (tab) {
    case 'filters': case 'notch': return <><FilterView drone={drone} /><SpectrumView drone={drone} /></>;
    case 'tpa': return <TpaView drone={drone} />;
    case 'angle': return <LevelView drone={drone} />;
    case 'launch': return <LaunchView drone={drone} />;
    case 'radio': return <LinkView drone={drone} />;
    case 'rates': return <RatesView drone={drone} />;
    default: return <TestFlight drone={drone} />;
  }
}
function Bench({ drone }: { drone: DroneConfig }) {
  const simple = mode.value === 'simple', q = simple ? '' : query.value.trim(), tab: Simple | Expert = simple ? simpleTab.value : expertTab.value, scroll = useRef<HTMLDivElement>(null);
  const counts = useMemo(() => { const m = new Map<TabId, number>(); for (const k of changedKeys.value) { const p = PARAMS.get(k); if (p) m.set(p.tab, (m.get(p.tab) ?? 0) + 1); } return m; }, [changedKeys.value]);
  useEffect(() => { scroll.current?.scrollTo(0, 0); }, [tab, q === '']);
  // While searching the picture follows the first hit, so the graph still means something.
  const shown: Simple | Expert = q ? 'pid' : tab;
  let left: ComponentChildren;
  if (q) left = <SearchResults drone={drone} query={q} />;
  else if (tab === 'style') left = <Styles drone={drone} />;
  else if (tab === 'sliders') left = <Sliders drone={drone} />;
  else if (tab === 'rates') left = <RatesEditor drone={drone} />;
  else if (tab === 'changed') left = <ChangedList drone={drone} />;
  else left = <TabEditor drone={drone} tab={tab as TabId} />;
  return (
    <div class={`g-tune ${simple ? 'simple' : 'expert'}`}>
      <section class="g-panel g-tune-edit" data-hit>
        {simple
          ? <Tabs shoulder class="g-tune-tabs" label={t(L('What to tune', 'Ne ayarlanacak'))} value={simpleTab.value} onChange={(v) => { simpleTab.value = v; }} tabs={[{ id: 'style', label: t(L('Style', 'Stil')) }, { id: 'sliders', label: t(L('Sliders', 'Kaydırıcılar')) }, { id: 'rates', label: t(L('Rates', 'Rate’ler')) }]} />
          : <div class="g-tune-nav">
              <TextField hideLabel icon="search" label={t(L('Find a setting', 'Ayar bul'))} placeholder={t(L('Find a setting', 'Ayar bul'))} value={query.value} onChange={(v) => { query.value = v; }} maxLength={40} />
              <Tabs shoulder vertical size="s" label={t(L('Groups', 'Gruplar'))} value={q ? ('' as Expert) : expertTab.value} onChange={(v) => { query.value = ''; expertTab.value = v; }} tabs={[...TABS.map((x) => ({ id: x.id as Expert, label: t(x.label), ...(counts.get(x.id) ? { badge: counts.get(x.id) } : {}) })), { id: 'changed' as Expert, label: t(L('Changed values', 'Değişen değerler')), ...(changedKeys.value.size ? { badge: changedKeys.value.size } : {}) }]} />
            </div>}
        <div class="g-scroll" ref={scroll}>{left}</div>
      </section>
      <aside class="g-panel g-evidence" data-hit><div class="g-scroll"><Evidence drone={drone} tab={shown} /></div></aside>
      {simple && <div data-showroom />}
    </div>
  );
}

function Tools({ drone }: { drone: DroneConfig }) {
  const [dialog, setDialog] = useState<'cli' | 'profiles' | null>(null);
  return <>
    <SegmentedControl hideLabel size="s" class="g-mode" label={t(L('Depth', 'Derinlik'))} value={mode.value} onChange={setMode} options={[{ value: 'simple', label: t(L('Simple', 'Basit')) }, { value: 'expert', label: t(L('Expert', 'Uzman')) }]} />
    <UndoButtons />
    <Button size="s" onClick={() => setDialog('profiles')}>{t(L('Profiles', 'Profiller'))}</Button>
    <Button size="s" onClick={() => setDialog('cli')}>CLI</Button>
    {dialog === 'cli' && <CliDialog drone={drone} onClose={() => setDialog(null)} />}
    {dialog === 'profiles' && <ProfilesDialog drone={drone} onClose={() => setDialog(null)} />}
  </>;
}

/** `go('tune', id)` tunes that drone, without an id the one you fly. */
export function Tune() {
  const ready = contentReady.value, arg = route.value.arg, d = draft.value;
  useEffect(() => { if (ready) open(arg ?? settings.peek().drone_id); return flush; }, [ready, arg]);
  useEffect(() => { if (d) app.showroom(presentable(d), 'tune'); }, [d]);
  const id = d?.id;
  useEffect(() => { if (id && settings.peek().drone_id !== id) setSetting('drone_id', id); }, [id]);
  useUndoKeys();
  if (!d) return <Screen title={L('Tune', 'Tune')} scrim="soft"><div class="screen-wait" /></Screen>;
  return (
    <Screen title={L('Tune', 'Tune')} scrim="none" class={`g-tuning ${mode.value}`} actions={<>
      <Select hideLabel class="g-which" label={t(L('Drone', 'Drone'))} value={d.id} onChange={(v) => { open(v); }} options={allDrones.value.map((x) => ({ value: x.id, label: x.name }))} />
      <Tools drone={d} /></>}>
      <Bench drone={d} />
    </Screen>
  );
}

/** Puts the drone in the air on the bench while a panel of the pause menu is open: it gets every change at once, and it is saved when the panel goes. */
function useFlyingDrone(ready: boolean): void {
  // A lesson may lend a drone, so ask the flight first which one is in the air.
  useEffect(() => { if (ready) { const id = (app as { session?: { drone?: DroneConfig } | null }).session?.drone?.id; open(allDrones.peek().some((x) => x.id === id) ? id : settings.peek().drone_id); } live.value = true; return () => { live.value = false; flush(); }; }, [ready]);
}

/** The same bench inside the pause menu. The drone in the air gets every change at once. */
export function TunePanel() {
  const ready = contentReady.value, d = draft.value;
  useFlyingDrone(ready);
  useUndoKeys();
  if (!d) return null;
  return <div class="g-tuning g-inflight"><div class="g-inflight-bar"><p><Icon name="drone" size={1.2} /><b>{d.name}</b><span>{t(L('Changes are on the drone as soon as you make them.', 'Değişiklikler yaptığın anda drone’da.'))}</span></p><Tools drone={d} /></div><Bench drone={d} /></div>;
}

/**
 * The camera angle alone, on the first page of the pause menu: pilots look for it before anything else and did not find it in the garage.
 * A factory drone becomes the pilot's own copy on the first change, as everywhere in the garage.
 */
export function CameraAngle() {
  const ready = contentReady.value, d = draft.value;
  useFlyingDrone(ready);
  if (!d) return null;
  const tilt = d.camera_tilt_deg;
  return <Slider label={t(L('Camera angle', 'Kamera açısı'))} hint={tilt < 20 ? t(L('Slow flying, filming and learning.', 'Yavaş uçuş, çekim ve öğrenme için.')) : tilt < 36 ? t(L('Freestyle. Comfortable at medium speed.', 'Freestyle. Orta hızda rahat.')) : t(L('Race. Below this speed you look into the sky.', 'Yarış. Bu hızın altında gökyüzüne bakarsın.'))}
    value={tilt} min={0} max={65} step={1} unit="°" onChange={(x) => edit((c) => ({ ...c, camera_tilt_deg: x }), 'tilt')} />;
}
