import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { app } from '../../core/app';
import { L, t } from '../../core/i18n';
import { bestTimes, go, progress, setSetting, settings } from '../../core/store';
import type { L10n } from '../../core/types';
import { dailyFor, dailyStreak } from '../../game/daily';
import { nextOf } from '../../game/lessons/order';
import { allDrones, allMaps, builtinMaps, currentDrone, droneStats, lastSession, launch, lessons, mapInfo } from '../content';
import { touchScreen } from '../hud-state';
import { hostName, room } from '../online';
import { Button, clickSound, decimal, Icon, IconButton, Specs } from '../kit';
import { int, speed, weight } from '../lib/format';
import { StickView } from '../lib/sticks';
import { Wordmark } from '../logo';
import { Hints } from '../shell';
import { FREESTYLE, preselect } from './maps';
import { openFeedback } from '../feedback';
import { deviceIcon } from '../lib/device';
import { filled, offerFull, toggleFull } from '../lib/fullscreen';

interface Item { id: string; label: L10n; note: () => string; run: () => void }

function useItems(): Item[] {
  const last = lastSession.value, map = mapInfo(last?.map) ?? allMaps.value[0], drone = currentDrone.value;
  const course = map?.courses.find((c) => c.id === last?.course);
  const nextLesson = nextOf(lessons.value, progress.value);
  const stars = lessons.value.reduce((n, l) => n + (progress.value[l.id]?.stars ?? 0), 0);
  const courses = allMaps.value.reduce((n, m) => n + m.courses.length, 0);
  const daily = dailyFor(builtinMaps.value), today = mapInfo(daily?.map), done = (day: string) => progress.value[`daily/${day}`]?.stars ?? 0;
  return [
    { id: 'fly', label: L('Fly', 'Uç'), note: () => {
      const was = last && last.mode !== 'training' && map ? `${t(map.name)}${course ? `, ${t(course.name)}` : last.mode === 'freestyle' ? ', freestyle' : ''}` : '';
      return was ? t(L('Pick a map and what to fly. Last time: {w}', 'Harita ve ne uçacağını seç. Son seferki: {w}'), { w: was }) : t(L('Pick a map and what to fly', 'Harita ve ne uçacağını seç'));
    }, run: () => { preselect.value = last && last.mode !== 'training' ? (course ? course.id : last.mode === 'freestyle' ? FREESTYLE : '') : null; go('maps', map?.id); } },
    { id: 'train', label: L('Training', 'Eğitim'), note: () => (lessons.value.length ? (nextLesson ? t(L('Next: {l}. {s} of {m} stars', 'Sırada: {l}. {m} yıldızdan {s}'), { l: t(nextLesson.title), s: stars, m: lessons.value.length * 3 }) : t(L('All lessons done, {s} of {m} stars', 'Bütün dersler bitti, {m} yıldızdan {s}'), { s: stars, m: lessons.value.length * 3 })) : t(L('From first hover to freestyle', 'İlk hover’dan freestyle’a'))), run: () => go('train') },
    ...(daily && today && drone ? [{ id: 'daily', label: L('Daily challenge', 'Günün görevi'), note: () => {
      const n = done(daily.day), row = dailyStreak((x) => done(x) > 0);
      return `${t(today.name)}, ${n ? t(L('{n} of 3 tasks done', '3 görevden {n} tamam'), { n }) : t(L('three tasks, the same for everybody', 'üç görev, herkes için aynı'))}${row > 1 ? t(L('. {n} days in a row', '. {n} gündür üst üste'), { n: row }) : ''}`;
    }, run: () => { void launch({ map: today, drone, mode: 'freestyle' }); } }] : []),
    { id: 'race', label: L('Races', 'Yarışlar'), note: () => (bestTimes.value.length ? t(L('{n} of {m} courses have your time', '{m} parkurun {n} tanesinde süren var'), { n: new Set(bestTimes.value.map((b) => `${b.map}/${b.course}`)).size, m: courses }) : t(L('{m} courses, no times yet', '{m} parkur, henüz süren yok'), { m: courses })), run: () => go('race') },
    { id: 'online', label: L('Online', 'Çevrimiçi'), note: () => (room.value ? t(L('You are in the room of {n}', 'Bir odadasın, oda sahibi {n}'), { n: hostName.value }) : t(L('Race your friends, or whoever is there', 'Arkadaşlarınla ya da kim varsa onunla yarış'))), run: () => go('online') },
    { id: 'maps', label: L('Maps', 'Haritalar'), note: () => t(L('{n} places, from a living room to a mountain', 'Oturma odasından dağa {n} yer'), { n: allMaps.value.length }), run: () => go('maps') },
    { id: 'garage', label: L('Garage', 'Garaj'), note: () => t(L('Build, tune and paint your drones', 'Drone’larını topla, ayarla, boya')), run: () => go('garage') },
    { id: 'designer', label: L('Map designer', 'Harita tasarımı'), note: () => t(L('Make a track and race it', 'Kendi pistini kur, yarış')), run: () => go('designer') },
  ];
}

export function Home() {
  const items = useItems();
  const [sel, setSel] = useState(0);
  const d = currentDrone.value;
  useEffect(() => { app.showroom(d ?? null, 'home'); }, [d]);
  return (
    <main class="screen home scrim-left">
      <h1 class="home-logo"><Wordmark /></h1>
      <nav class="home-menu" aria-label={t(L('Main menu', 'Ana menü'))}>
        {items.map((it, i) => (
          <button key={it.id} type="button" class={`${i === sel ? 'on' : ''} home-${it.id}`} data-autofocus={i === sel || undefined} onPointerEnter={() => setSel(i)} onFocus={() => setSel(i)} onClick={() => { clickSound(it.id === 'fly' || it.id === 'daily' ? 'confirm' : 'click'); it.run(); }}>
            <span class="home-label">{t(it.label)}</span>
            {i === sel && <span class="home-note">{it.note()}</span>}
          </button>
        ))}
      </nav>
      <div class="home-top">
        <DeviceStatus />
        <Button icon="chat" onClick={() => openFeedback()}>{t(L('Feedback', 'Geri bildirim'))}</Button>
        <Button icon="replay" onClick={() => go('replays')}>{t(L('Replays', 'Tekrarlar'))}</Button>
        <Button icon="settings" onClick={() => go('settings')}>{t(L('Settings', 'Ayarlar'))}</Button>
        {offerFull && <IconButton icon="fullscreen" label={t(filled.value ? L('Leave full screen', 'Tam ekrandan çık') : L('Full screen', 'Tam ekran'))} variant="solid" onClick={toggleFull} />}
        <IconButton icon="info" label={t(L('Credits and licences', 'Emeği geçenler ve lisanslar'))} variant="solid" onClick={() => go('credits')} />
      </div>
      <DronePlate />
      <Hints />
    </main>
  );
}

/** Live proof that the controller works. Leads to the controller settings. */
function DeviceStatus() {
  const a = app.input.activeDevice.value, pads = app.input.connected.value;
  const pad = a.device ?? pads[0];
  const name = pad ? pad.name : a.source === 'touch' || touchScreen.value ? t(L('Touch sticks', 'Dokunmatik stickler')) : t(L('Keyboard', 'Klavye'));
  const note = pad ? (pad.calibrated || pad.type === 'gamepad' ? t(L('Ready', 'Hazır')) : t(L('Not calibrated yet', 'Henüz kalibre edilmedi'))) : t(L('Plug in a radio or gamepad', 'Kumanda ya da gamepad bağla'));
  return (
    <button type="button" class="device" onClick={() => { clickSound(); go('settings', 'controls'); }}>
      {pad ? <StickView read={() => app.input.preview(pad.key)} mode={settings.value.osd.sticks_mode} label={t(L('Stick positions', 'Stick konumları'))} /> : <Icon name={touchScreen.value ? 'touch' : deviceIcon(a.source)} size={1.6} />}
      <span><b>{name}</b><small>{note}</small></span>
    </button>
  );
}

function DronePlate() {
  const list = allDrones.value, d = currentDrone.value;
  if (!d) return null;
  const st = droneStats.value?.(d) ?? null, i = list.indexOf(d);
  const step = (n: number) => setSetting('drone_id', list[(i + n + list.length) % list.length]!.id);
  const rows: [string, ComponentChildren][] = st ? [
    [t(L('Weight', 'Ağırlık')), weight(st.auw_g)],
    [t(L('Thrust to weight', 'İtki / ağırlık')), decimal(st.thrust_to_weight.toFixed(1))],
    [t(L('Top speed', 'Son hız')), speed(st.max_speed_kmh)],
    [t(L('Roll response', 'Roll tepkisi')), `${int(st.roll_accel_dps2 / 1000)}k °/s²`],
  ] : [];
  return (
    <section class="drone-plate" data-hit aria-label={t(L('Your drone', 'Drone’un'))}>
      <div class="drone-plate-top">
        <h2 class="t-wide">{d.name}</h2>
        {list.length > 1 && <span class="pager"><IconButton icon="back" size="s" label={t(L('Previous drone', 'Önceki drone'))} onClick={() => step(-1)} /><IconButton icon="next" size="s" label={t(L('Next drone', 'Sonraki drone'))} onClick={() => step(1)} /></span>}
      </div>
      {d.blurb && <p class="t-small t-muted">{t(d.blurb)}</p>}
      {rows.length > 0 && <Specs rows={rows} />}
      <Button size="s" icon="garage" onClick={() => go('garage')}>{t(L('Change parts', 'Parçaları değiştir'))}</Button>
    </section>
  );
}
