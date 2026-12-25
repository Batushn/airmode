import { useEffect, useRef } from 'preact/hooks';
import { app } from '../../core/app';
import { device } from '../../core/device';
import { L, t } from '../../core/i18n';
import { paused, settings } from '../../core/store';
import { flying, hud, touching } from '../hud-state';
import { Icon, IconButton, navEnabled } from '../kit';
import { Countdown, Crash, Freestyle, FreeTasks, GatePointer, Keys, LapToast, LessonPanel, Note, Prompt, RaceClock, RaceHint, StatsOverlay, StickOverlay, Tip, Warnings } from './flight';
import { PilotTags, RoomResult, Standings, TogetherBanner } from './together';
import { room } from '../online';
import { Loading } from './loading';
import { LostController, PauseMenu, PhotoBar, ReplayBar, Result, TouchButtons } from './menus';

/** The in-game interface. The engine canvas is behind it. */
export function GameLayer() {
  const touch = useRef<HTMLDivElement>(null);
  const isFlying = flying.value && !paused.value, loading = !!hud.loading.value, replay = loading || !hud.replaying.value ? null : app.replayer, shared = room.value && hud.together.value;
  useEffect(() => { navEnabled.value = !isFlying || !!replay; return () => { navEnabled.value = true; }; }, [isFlying, replay]);
  // Menus and the photo camera need the whole screen for themselves.
  const wantsTouch = !replay && isFlying && matchMedia('(any-pointer: coarse)').matches;
  useEffect(() => { if (!wantsTouch || !touch.current) return; app.input.touch.attach(touch.current); return () => app.input.touch.detach(); }, [wantsTouch]);
  if (loading) return <Loading />;
  if (replay) return <ReplayBar r={replay} />;
  const show = hud.visible.value && settings.value.interface.hud && !hud.result.value && !hud.photo.value;
  return (
    <div class="hud" data-paused={paused.value || !!hud.result.value || undefined}>
      {wantsTouch && <div ref={touch} class="hud-touch" />}
      {show && <>
        <GatePointer />
        {shared && <><PilotTags /><Standings /></>}
        <div class="hud-top"><RaceClock /><LapToast /><Freestyle /><RaceHint />{shared && <TogetherBanner />}</div>
        <LessonPanel />
        <FreeTasks />
        <Countdown />
        <Keys />
        <div class="hud-low"><Tip /><Crash /><Prompt /><Note /><StickOverlay /></div>
      </>}
      {device.mobile && isFlying && <p class="turn-hint" role="status"><Icon name="rotate" size={1.75} />{t(L('Turn the phone sideways: the sticks need both thumbs.', 'Telefonu yan çevir: stickler iki başparmak ister.'))}</p>}
      {hud.visible.value && <Warnings />}
      <StatsOverlay />
      {touching.value && isFlying && <TouchButtons />}
      {hud.source.value === 'mouse' && isFlying && <IconButton class="hud-pause" icon="pause" label={t(L('Pause', 'Duraklat'))} onClick={() => app.input.trigger('pause')} />}
      {paused.value && !hud.result.value && !hud.lostController.value && <PauseMenu />}
      {hud.result.value && (hud.result.value.online && room.value ? <RoomResult r={hud.result.value} /> : <Result />)}
      {hud.photo.value && <PhotoBar />}
      <LostController />
    </div>
  );
}
