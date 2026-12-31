// What to train today: a plan of a few lessons, and the stick exercise for a radio or a gamepad on the bench.
import { useEffect, useRef, useState } from 'preact/hooks';
import { app } from '../../core/app';
import { decimalComma, L, lang, t } from '../../core/i18n';
import { progress, settings } from '../../core/store';
import type { L10n, Sticks } from '../../core/types';
import { loadSkills, skillLevels } from '../../game/coach';
import { DRILL_LEAD, DRILL_SECONDS, drillBests, DrillRun, DRILLS, flownToday, loadDrills, loadPlan, plan, rememberDrill, type DrillId, type DrillResult, type PlanKind } from '../../game/practice';
import { lessons } from '../content';
import { Button, clickSound, Icon, navEnabled, SegmentedControl, Stars } from '../kit';
import { StickView } from '../lib/sticks';
import { startLesson } from './train';

const KIND: Record<PlanKind, L10n> = { warm: L('Warm-up: something you can do', 'Isınma: bildiğin bir şey'), new: L('New today', 'Bugünün yenisi'), weak: L('Weak spot', 'Zayıf nokta') };
const AXIS: Record<keyof Sticks, L10n> = { roll: L('roll', 'roll'), pitch: L('pitch', 'pitch'), yaw: L('yaw', 'yaw'), throttle: L('throttle', 'gaz') };

export function Practice() {
  const list = lessons.value;
  useEffect(() => {
    void loadDrills();
    if (list.length) void loadSkills().then((h) => loadPlan(list, progress.peek(), skillLevels(h)[0]?.info.lesson));
  }, [list]);
  const items = (plan.value?.items ?? []).map((x) => ({ ...x, l: list.find((l) => l.id === x.lesson) })).filter((x) => x.l), drilled = Object.values(drillBests.value).some((b) => flownToday(b?.date));
  const minutes = items.reduce((n, x) => n + x.l!.minutes, 0) + 2;
  return (
    <div class="practice" data-hit>
      <section aria-label={t(L('Plan for today', 'Bugünün planı'))}>
        <h2 class="t-wide">{t(L('Plan for today', 'Bugünün planı'))}</h2>
        <p class="train-blurb">{t(L('About {n} minutes. A short session every day teaches more than a long one at the weekend.', 'Yaklaşık {n} dakika. Her gün kısa bir antrenman, hafta sonu yapılan uzun bir antrenmandan daha çok öğretir.'), { n: minutes })}</p>
        <ol class="day-plan">
          <li class={drilled ? 'done' : ''}><Tick on={drilled} /><div><small>{t(L('Thumbs', 'Parmaklar'))}</small><b>{t(L('Stick exercise', 'Stick egzersizi'))}</b></div></li>
          {items.map(({ kind, l }) => { const done = flownToday(progress.value[l!.id]?.date); return (
            <li key={l!.id} class={done ? 'done' : ''}><Tick on={done} /><div><small>{t(KIND[kind])}</small><b>{t(l!.title)}</b></div><Stars value={progress.value[l!.id]?.stars ?? 0} size={1} /><Button size="s" icon="fly" onClick={() => startLesson(l!)}>{t(L('Fly', 'Uç'))}</Button></li>
          ); })}
        </ol>
      </section>
      <StickExercise />
    </div>
  );
}
const Tick = ({ on }: { on: boolean }) => <span class="day-tick" role="img" aria-label={t(on ? L('Done today', 'Bugün yapıldı') : L('Open', 'Yapılmadı'))}>{on && <Icon name="check" size={1.1} />}</span>;

function StickExercise() {
  const pad = app.input.connected.value[0], [id, setId] = useState<DrillId>('throttle'), [state, setState] = useState<'idle' | 'run' | 'done'>('idle'), [result, setResult] = useState<DrillResult | null>(null);
  const drill = DRILLS.find((d) => d.id === id)!, best = drillBests.value[id], clock = useRef(0), bar = useRef<HTMLElement>(null), target = useRef<Sticks>({ roll: 0, pitch: 0, yaw: 0, throttle: 0 });
  useEffect(() => {
    if (state !== 'run' || !pad) return;
    // The sticks steer the menus as well, but not now
    navEnabled.value = false;
    const run = new DrillRun(drill);
    let last = performance.now(), frame = 0;
    clock.current = -DRILL_LEAD;
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000), s = app.input.preview(pad.key);
      last = now; clock.current += dt;
      if (!s) { setState('idle'); return; }
      if (clock.current > 0) run.add(s, clock.current, dt);
      if (bar.current) bar.current.style.transform = `scaleX(${Math.max(0, clock.current / DRILL_SECONDS)})`;
      if (clock.current >= DRILL_SECONDS) { const r = run.result; setResult(r); void rememberDrill(id, r.score); clickSound('confirm'); setState('done'); return; }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    const stop = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); setState('idle'); } };
    window.addEventListener('keydown', stop);
    // A stick that is still held must not press the next button
    return () => { cancelAnimationFrame(frame); window.removeEventListener('keydown', stop); setTimeout(() => { navEnabled.value = true; }, 700); };
  }, [state, pad?.key]);
  const running = state === 'run', num = (v: number) => (decimalComma() ? v.toFixed(2).replace('.', ',') : v.toFixed(2));
  return (
    <section class="train-card drill" aria-label={t(L('Stick exercise', 'Stick egzersizi'))}>
      <h2 class="t-wide">{t(L('Stick exercise', 'Stick egzersizi'))}</h2>
      <SegmentedControl hideLabel size="s" label={t(L('Exercise', 'Egzersiz'))} disabled={running} value={id} onChange={(v) => { setId(v); setState('idle'); setResult(null); }} options={DRILLS.map((d) => ({ value: d.id, label: t(d.name) }))} />
      <p>{t(drill.hint)}</p>
      <StickView class="drill-sticks" trail={false} focus={drill.axes} mode={settings.value.osd.sticks_mode} read={() => (pad ? app.input.preview(pad.key) : null)}
        target={() => { drill.at(running ? Math.max(0, clock.current) : (performance.now() / 1000) % DRILL_SECONDS, target.current); return target.current; }} label={t(L('Follow the ring with the dot', 'Noktayla halkayı takip et'))} />
      <div class="drill-bar" aria-hidden="true"><i ref={bar} /></div>
      {!pad ? <p class="t-small train-before">{t(L('Connect a radio or a gamepad and move a stick. Here you only see how the exercise goes.', 'Bir kumanda ya da gamepad bağla ve bir sticki oynat. Şimdilik egzersizin nasıl yapıldığını görürsün.'))}</p>
        : state === 'done' && result ? <p class="drill-result" role="status"><b class="t-num">{result.score}</b><span>{t(result.score >= 85 ? L('Clean. Your thumbs are {n} s behind the ring, which is normal.', 'Temiz. Parmakların halkanın {n} sn gerisinde, bu normal.') : L('Most of the error is on {a}. Move it in one smooth stroke, not in small pushes.', 'Hatanın çoğu {a} ekseninde. Küçük itişlerle değil, tek ve yumuşak bir hareketle oynat.'), { n: num(result.lag), a: t(AXIS[result.worst]) })}</span></p>
          : <p class="t-small train-before">{t(L('Follow the ring with the dot for {n} seconds. Being a little late is fine, being even is what counts.', '{n} saniye boyunca noktayla halkayı takip et. Biraz geriden gelmek sorun değil, önemli olan akıcı olmak.'), { n: DRILL_SECONDS })}</p>}
      <div class="drill-foot">
        {running ? <Button size="l" onClick={() => setState('idle')}>{t(L('Stop', 'Durdur'))}</Button> : <Button variant="primary" size="l" disabled={!pad} onClick={() => { setResult(null); setState('run'); }}>{t(state === 'done' ? L('Again', 'Bir daha') : L('Start', 'Başla'))}</Button>}
        {best && <span>{t(L('Best', 'En iyi'))} <b class="t-num">{best.score}</b></span>}
      </div>
    </section>
  );
}
