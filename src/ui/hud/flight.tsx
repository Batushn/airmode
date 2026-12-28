// What the pilot sees while flying. Kept out of the corners, they belong to the OSD.
import type { ComponentChildren } from 'preact';
import { useComputed } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { app } from '../../core/app';
import { L, t } from '../../core/i18n';
import { paused, settings } from '../../core/store';
import type { L10n, Sticks } from '../../core/types';
import { STICK_MODES } from '../../input/index';
import { demoSticks, flying, gatePointer, hud, sticks, touching, type LessonView, type PromptKind } from '../hud-state';
import { Button, decimal, Icon, type IconName } from '../kit';
import { delta, height, int, millions, pct, time } from '../lib/format';
import { keyName } from '../lib/commands';
import { StickView, type StickSource } from '../lib/sticks';
import { ActionHint, KeyList } from './action-hint';
import type { StickAnim } from '../../game/lessons/types';

// ───────────────────────── race

export function RaceClock() {
  const r = hud.race.value;
  const clock = useComputed(() => time(hud.clock.value, 2));
  if (!r || r.phase === 'staging' || r.phase === 'countdown') return null;
  const passed = r.phase === 'finished' ? r.gates : r.laps > 1 && r.gate === 0 && r.lap > 1 ? 0 : r.gate;
  const d = r.delta;
  return (
    <section class="race-hud" aria-label={t(L('Race', 'Yarış'))}>
      <div class="race-hud-main">
        <span class="race-hud-side">{r.laps > 1 ? <><small>{t(L('Lap', 'Tur'))}</small><b class="t-num">{Math.min(r.lap, r.laps)}/{r.laps}</b></> : <><small>{t(L('Gate', 'Kapı'))}</small><b class="t-num">{passed}/{r.gates}</b></>}</span>
        <b class="race-hud-clock t-num">{clock}</b>
        <span class="race-hud-side end">{d !== undefined ? <span class={`delta ${d <= 0 ? 'good' : 'bad'}`} key={r.splits.length}>{delta(d, 2)}</span> : r.best !== undefined ? <><small>{t(L('Best', 'En iyi'))}</small><b class="t-num">{time(r.best, 2)}</b></> : null}</span>
      </div>
      <div class="gates" role="img" aria-label={t(L('{n} of {m} gates', '{m} kapıdan {n}'), { n: passed, m: r.gates })}>{Array.from({ length: r.gates }, (_, i) => <i key={i} class={i < passed ? 'done' : i === passed ? 'next' : ''} />)}</div>
    </section>
  );
}

export function LapToast() {
  const l = hud.lap.value;
  if (!l) return null;
  return (
    <div class={`lap-toast ${l.best ? 'best' : ''}`} key={l.id} role="status">
      <span>{t(L('Lap {n}', 'Tur {n}'), { n: l.lap })}</span><b class="t-num">{time(l.time)}</b>
      {l.best ? <em>{t(L('Best lap', 'En iyi tur'))}</em> : l.delta !== undefined ? <em class="t-num">{delta(l.delta)}</em> : null}
    </div>
  );
}

export function Countdown() {
  const r = hud.race.value;
  if (!r || (r.phase !== 'countdown' && !(r.phase === 'running' && hud.clock.value < .8 && r.splits.length === 0))) return null;
  const n = r.phase === 'running' ? 0 : r.countdown;
  return <div class={`countdown ${n ? '' : 'go'}`} key={n} role="status"><b>{n || t(L('GO', 'UÇ'))}</b></div>;
}

export function RaceHint() {
  const r = hud.race.value;
  if (!r || r.phase !== 'running' || (!r.wrong_way && !r.missed)) return null;
  return <Banner kind="bad" icon="warning" title={t(r.wrong_way ? L('Wrong way', 'Ters yön') : L('Gate missed', 'Kapıyı kaçırdın'))} text={r.wrong_way ? undefined : t(L('Turn back or go to the last gate', 'Geri dön ya da son kapıya git'))} hint={r.wrong_way ? undefined : <ActionHint action="reset_checkpoint" />} />;
}

/** Arrow towards the next gate while it is out of sight. The game writes `gatePointer` every frame, this only moves the element. */
export function GatePointer() {
  const root = useRef<HTMLDivElement>(null), far = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let id = 0, shown = '', label = '';
    const draw = () => {
      id = requestAnimationFrame(draw);
      const e = root.current, p = gatePointer, on = p.on < .02 ? 0 : Math.min(1, p.on);
      if (!e || !far.current) return;
      const key = on ? `${on.toFixed(2)}|${p.angle.toFixed(3)}|${p.missed}` : '';
      if (key !== shown) {
        shown = key;
        e.style.opacity = String(on);
        if (on) { e.style.setProperty('--x', Math.sin(p.angle).toFixed(4)); e.style.setProperty('--y', (-Math.cos(p.angle)).toFixed(4)); e.style.setProperty('--a', `${p.angle.toFixed(4)}rad`); e.classList.toggle('missed', p.missed); }
      }
      if (!on) return;
      const text = height(p.distance);
      if (text !== label) far.current.textContent = label = text;
    };
    draw();
    return () => cancelAnimationFrame(id);
  }, []);
  return <div ref={root} class="gate-pointer" style={{ opacity: 0 }} aria-hidden="true"><svg viewBox="0 0 48 30"><path d="M4 26 24 5 44 26" /></svg><span ref={far} class="t-num" /></div>;
}

// ───────────────────────── messages

function Banner({ kind = 'plain', icon, title, text, hint }: { kind?: 'plain' | 'bad'; icon?: IconName; title: string; text?: string; hint?: ComponentChildren }) {
  return <div class={`banner banner-${kind}`} role="status">{icon && <Icon name={icon} size={1.6} />}<div><b>{title}</b>{text && <span>{text}</span>}</div>{hint}</div>;
}

type Say = { title: L10n; text?: L10n };
const TOUCH_ARM = L('Tap Arm, then push the left thumb up.', 'Arm’a dokun, sonra sol başparmağını yukarı it.');
const LEFT_STICK: Say = { title: L('Armed', 'Arm oldu'), text: L('Push the left stick up to take off.', 'Kalkmak için sol stick’i yukarı it.') };
const PROMPT: Record<PromptKind, Record<'radio' | 'gamepad' | 'keyboard' | 'touch', Say>> = {
  arm: {
    radio: { title: L('Arm to start', 'Başlamak için arm et'), text: L('Throttle down, then flip your arm switch.', 'Gazı kapat, sonra arm anahtarını çevir.') },
    gamepad: { title: L('Arm to start', 'Başlamak için arm et'), text: L('Leave the throttle at rest and press the arm button.', 'Gazı bırak, arm tuşuna bas.') },
    keyboard: { title: L('Arm to start', 'Başlamak için arm et'), text: L('Space arms the drone, W opens the throttle.', 'Boşluk arm eder, W gaz açar.') },
    touch: { title: L('Arm to start', 'Başlamak için arm et'), text: TOUCH_ARM },
  },
  throttle: all({ title: L('Throttle down first', 'Önce gazı kapat'), text: L('The drone only arms with the throttle at zero.', 'Drone ancak gaz sıfırken arm olur.') }),
  switch: all({ title: L('Arm switch off, then on again', 'Arm anahtarını kapat, tekrar aç'), text: L('It was already on when the run began.', 'Uçuş başladığında zaten açıktı.') }),
  tilted: all({ title: L('Too tilted to arm', 'Arm için fazla yatık'), text: L('Go back to the start or use turtle mode.', 'Başa dön ya da turtle modunu kullan.') }),
  turtle: all({ title: L('Upside down', 'Ters döndün'), text: L('Turtle mode flips the drone, reset starts over.', 'Turtle modu drone’u çevirir, reset başa alır.') }),
  battery: all({ title: L('Battery empty', 'Pil bitti'), text: L('Reset gives you a fresh pack.', 'Reset yeni pil takar.') }),
  throttle_up: {
    radio: { title: L('Armed', 'Arm oldu'), text: L('Raise the throttle to take off.', 'Kalkmak için gazı aç.') }, gamepad: { title: L('Armed', 'Arm oldu'), text: L('Raise the throttle to take off.', 'Kalkmak için gazı aç.') },
    keyboard: { title: L('Armed', 'Arm oldu'), text: L('Hold W to take off.', 'Kalkmak için W’ye bas.') }, touch: { title: L('Armed', 'Arm oldu'), text: L('Left thumb up to take off.', 'Kalkmak için sol başparmak yukarı.') },
  },
  no_input: all({ title: L('Move a stick', 'Bir stick oynat'), text: L('Or press W to fly with the keyboard.', 'Ya da klavyeyle uçmak için W’ye bas.') }),
};
function all(s: Say): Record<'radio' | 'gamepad' | 'keyboard' | 'touch', Say> { return { radio: s, gamepad: s, keyboard: s, touch: s }; }

export function Prompt() {
  const p = hud.prompt.value, src = touching.value ? 'touch' : hud.source.value;
  if (!p || hud.crash.value) return null;
  const s = p === 'throttle_up' && src === 'gamepad' && app.input.activeDevice.value.device?.profile.axes.throttle.index === 1 ? LEFT_STICK : PROMPT[p][src === 'radio' || src === 'gamepad' || src === 'touch' ? src : 'keyboard'];
  const hint = src === 'touch' ? undefined : p === 'arm' ? <span class="keys-pair"><ActionHint action="arm_toggle" />{!hud.keys.value && <ActionHint action="help">{t(L('Keys', 'Tuşlar'))}</ActionHint>}</span> : p === 'throttle_up' && src !== 'radio' && !hud.keys.value ? <ActionHint action="help">{t(L('Keys', 'Tuşlar'))}</ActionHint> : p === 'turtle' || p === 'tilted' ? <span class="keys-pair"><ActionHint action="turtle">Turtle</ActionHint><ActionHint action="reset">Reset</ActionHint></span> : p === 'battery' ? <ActionHint action="reset">Reset</ActionHint> : undefined;
  return <Banner title={t(s.title)} text={s.text && t(s.text)} hint={hint} />;
}

export function Crash() {
  const c = hud.crash.value;
  if (!c) return null;
  const title = { crash: L('Crashed', 'Düştün'), stuck: L('Stuck', 'Takıldın'), water: L('In the water', 'Suya düştün'), flipped: L('Upside down', 'Ters döndün') }[c.kind];
  return (
    <div class="crash" role="status">
      <b class="t-wide">{t(title)}</b>
      {c.resetIn !== undefined ? <span class="t-num">{t(c.atGate ? L('Back at the last gate in {s} s', '{s} sn sonra son kapıya dönüyorsun') : L('Back at the start in {s} s', '{s} sn sonra başa dönüyorsun'), { s: decimal(Math.max(0, c.resetIn).toFixed(1)) })}</span> : null}
      {c.resetIn !== undefined ? c.kind === 'flipped' && !touching.value && <span class="crash-keys"><ActionHint action="turtle">{t(L('Turtle mode turns it over', 'Turtle modu düzeltir'))}</ActionHint></span> : <span class="crash-keys">{c.kind === 'flipped' && <ActionHint action="turtle">{t(L('Turtle mode', 'Turtle modu'))}</ActionHint>}<ActionHint action="reset">{t(L('Start over', 'Baştan'))}</ActionHint>{hud.race.value && <ActionHint action="reset_checkpoint">{t(L('Last gate', 'Son kapı'))}</ActionHint>}</span>}
    </div>
  );
}

export function Warnings() {
  const o = hud.bounds.value, f = hud.failsafe.value;
  // The OSD has its own battery warning in the same place: once is enough.
  const b = settings.value.osd.elements.some((e) => e.id === 'warnings' && e.on) && hud.battery.value?.level !== 'critical' ? null : hud.battery.value;
  return (
    <div class="warnings">
      {o && <div class="bounds" role="alert"><b class="t-num t-wide">{Math.ceil(o.seconds)}</b><div><strong>{t(L('Turn back', 'Geri dön'))}</strong><span>{t(L('You are leaving the map.', 'Haritanın dışına çıkıyorsun.'))}</span></div></div>}
      {f && <Banner kind="bad" icon="warning" title={t(L('Radio link lost', 'Kumanda bağlantısı koptu'))} text={f.seconds !== undefined ? t(L('Failsafe in {s} s', 'Failsafe {s} sn sonra'), { s: decimal(f.seconds.toFixed(1)) }) : undefined} />}
      {b && <div class={`batt batt-${b.level}`} role="status"><Icon name="battery" /><b>{t(b.level === 'critical' ? L('Land now', 'Hemen in') : L('Battery low', 'Pil azaldı'))}</b><span class="t-num">{decimal(b.cell.toFixed(2))} V</span></div>}
    </div>
  );
}

export function Tip() {
  const x = hud.tip.value;
  return x && <div key={x.id} class="banner tip" role="status"><Icon name="info" size={1.5} /><div><b>{t(x.title)}</b><span>{t(x.text)}</span></div></div>;
}
export function Keys() {
  return hud.keys.value && !touching.value ? <KeyList class="hud-keys" /> : null;
}

export function Note() {
  const n = hud.note.value, s = hud.speed.value;
  return <div class="hud-notes">{s !== 1 && <span class="speed-tag"><Icon name="timer" size={1} />{pct(s)}</span>}{n && <span key={n.id} class="note" role="status">{t(n.text)}</span>}</div>;
}

// ───────────────────────── lesson

/** Position inside a looping key frame animation. */
export function sampleAnim(a: StickAnim, s: number): StickSource {
  const u = a.loop > 0 ? s % a.loop : 0, out = { roll: 0, pitch: 0, yaw: 0, throttle: 0 };
  for (const k of ['roll', 'pitch', 'yaw', 'throttle'] as const) {
    let p: { t: number; v: number } | undefined, n: { t: number; v: number } | undefined;
    for (const q of a.keys) { const v = q[k]; if (v === undefined) continue; if (q.t <= u) p = { t: q.t, v }; else { n = { t: q.t, v }; break; } }
    if (p && n) { const x = (u - p.t) / (n.t - p.t); out[k] = p.v + (n.v - p.v) * (x * x * (3 - 2 * x)); } else out[k] = (p ?? n)?.v ?? 0;
  }
  return out;
}

const AXES: Record<keyof Sticks, { name: L10n; keys: [string, string]; upright: boolean }> = {
  throttle: { name: L('Throttle', 'Gaz'), keys: ['throttle_up', 'throttle_down'], upright: true }, yaw: { name: L('Yaw', 'Yaw'), keys: ['yaw_left', 'yaw_right'], upright: false },
  pitch: { name: L('Pitch', 'Pitch'), keys: ['pitch_forward', 'pitch_back'], upright: true }, roll: { name: L('Roll', 'Roll'), keys: ['roll_left', 'roll_right'], upright: false },
};
/** A button of the card clicked in flight must not keep the focus: Enter, and in some browsers Space (the arm key), would press it again, and a focused Skip skipped the steps after it too. */
const tap = (run: () => void) => (e: { currentTarget: HTMLButtonElement }): void => { e.currentTarget.blur(); run(); };
const keyOf = (command: string): string | null => { const code = Object.entries(settings.value.controls.keyboard).find(([, c]) => c === command)?.[0]; return code ? t(keyName(code)) : null; };
/** Which hand does what, below the two sticks: with a radio or a pad the axes, on the keyboard the keys. */
function StickLegend({ anim, l }: { anim: StickAnim; l: LessonView }) {
  const src = hud.source.value, keyboard = src !== 'radio' && src !== 'gamepad' && !touching.value, order = STICK_MODES[settings.value.osd.sticks_mode];
  const row = (a: keyof Sticks) => {
    const x = AXES[a], on = !anim.focus || anim.focus.includes(a), keys = keyboard ? x.keys.map(keyOf) : [];
    return <span key={a} class={on ? 'on' : ''}>{keys[0] && keys[1] ? <><kbd>{keys[0]}</kbd><kbd>{keys[1]}</kbd></> : <i>{x.upright ? '↕' : '↔'}</i>}{t(x.name)}</span>;
  };
  // A key is not a stick: what the throttle does when it is released has to be known before the start, not in the air
  const gas = keyboard && (l.angle ? !anim.focus || anim.focus.includes('throttle') : l.waiting) ? AXES.throttle.keys.map(keyOf).filter((k): k is string => !!k) : null;
  const full = keyboard && anim.keys.some((k) => Math.max(Math.abs(k.roll ?? 0), Math.abs(k.pitch ?? 0), Math.abs(k.yaw ?? 0)) >= .8);
  return <div class="lesson-legend">{[[order[1], order[0]], [order[3], order[2]]].map((pair, i) => <div key={i}>{pair.map((a) => row(a as keyof Sticks))}</div>)}{full && <p><kbd>Shift</kbd>{t(L('held down gives full stick', 'basılıyken stick sonuna kadar gider'))}</p>}{gas && <p>{gas.map((k) => <kbd key={k}>{k}</kbd>)}{t(l.angle ? L('let go: the throttle returns to hover', 'bırakınca gaz hover noktasına döner') : L('in short taps: the throttle stays where you let go', 'kısa kısa: gaz bıraktığın yerde kalır'))}</p>}</div>;
}

export function LessonPanel() {
  const l = hud.lesson.value, [open, setOpen] = useState(false), small = touching.value, go = l?.showing ? l.stop : l?.waiting ? l.next : undefined, isFlying = flying.value && !paused.value;
  useEffect(() => setOpen(false), [l?.id, l?.step]);
  // Both hands are on the keys: the card closes with Enter, the mouse is not needed
  useEffect(() => {
    if (!go || !isFlying) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); go(); } };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [go, isFlying]);
  if (!l) return null;
  const { showing } = l, src = hud.source.value, pad = src === 'radio' || src === 'gamepad', enter = src === 'gamepad' ? app.input.activeDevice.value.device?.profile.switches.arm_toggle && <ActionHint action="arm_toggle" /> : !small && !pad && <kbd>{t(L('Enter', 'Enter'))}</kbd>;
  // Between two thumbs there is only room for the goals. The text comes back with a tap.
  const brief = small && !l.waiting && !showing && !open;
  return (
    <section class={`lesson ${small ? 'lesson-touch' : ''}`} data-brief={brief || undefined} data-wait={l.waiting || undefined} data-hit aria-label={t(l.title)} onClick={small ? () => setOpen(!open) : undefined}>
      <div class="lesson-steps" role="img" aria-label={t(L('Step {n} of {m}', 'Adım {n} / {m}'), { n: l.step + 1, m: l.steps })}>{Array.from({ length: l.steps }, (_, i) => <i key={i} class={i < l.step ? 'done' : ''}>{i === l.step && <u style={{ transform: `scaleX(${l.progress ?? 0})` }} />}</i>)}</div>
      <h2>{t(l.stepTitle)}</h2>
      <p>{t(l.text)}</p>
      {l.focus && <p class="lesson-focus"><Icon name="eye" size={1.1} />{t(l.focus)}</p>}
      {l.goals.length > 0 && <ul>{l.goals.map((g, i) => <li key={i} class={g.done ? 'done' : ''}><span class="tick">{g.done ? <Icon name="check" size={.9} /> : g.progress !== undefined && <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" pathLength="1" stroke-dasharray={`${g.progress} 1`} /></svg>}</span><span>{t(g.label)}</span>{g.value && <b class="t-num">{g.value}</b>}</li>)}</ul>}
      {(l.anim || showing) && <>
        {showing
          ? <StickView key="show" class="lesson-sticks lesson-demo" read={() => demoSticks} focus={l.anim?.focus} mode={settings.value.osd.sticks_mode} label={t(L('Sticks of the demonstration', 'Gösterimin stickleri'))} />
          : <StickView key="own" class="lesson-sticks" read={() => sticks} target={() => sampleAnim(l.anim!, performance.now() / 1000)} focus={l.anim!.focus} trail={false} mode={settings.value.osd.sticks_mode} label={t(L('How to move the sticks', 'Stickler nasıl oynatılır'))} />}
        {l.anim && <StickLegend anim={l.anim} l={l} />}
      </>}
      {l.eased && !showing && <p class="lesson-focus"><Icon name="info" size={1.1} />{t(L('The limits of this step are wider now.', 'Bu adımın sınırları şimdi daha geniş.'))}</p>}
      {l.last && <p class="lesson-tip" role="status"><b>{t(L('Last try', 'Son deneme'))}</b>{t(l.last)}</p>}
      {l.tip && <p class="lesson-tip" role="status">{t(l.tip)}</p>}
      {showing && <footer>
        <Button size="s" variant="primary" onClick={tap(() => l.stop?.())}>{t(L('My turn', 'Sıra bende'))}{enter}</Button>
        <span class="lesson-time">{showing.slow ? t(L('Half speed', 'Yarı hızda')) : ''}</span>
      </footer>}
      {!showing && (l.next || l.skip || l.demo || l.timeLeft !== undefined) && <footer>
        {l.waiting && l.next && <Button size="s" variant="primary" onClick={tap(l.next)}>{t(L('Got it', 'Anladım'))}{enter}</Button>}
        {l.demo && <Button size="s" icon="ghost" variant={!l.waiting && (l.attempt ?? 1) > 2 ? 'primary' : undefined} onClick={tap(l.demo)}>{t(L('Show me', 'Göster'))}</Button>}
        {l.slowmo && !l.waiting && <Button size="s" variant="ghost" icon="timer" onClick={tap(l.slowmo)}>{t(l.slow ? L('Full speed', 'Tam hız') : L('Half speed', 'Yarı hız'))}{!small && !pad && keyOf('slowmo') && <kbd>{keyOf('slowmo')}</kbd>}</Button>}
        {l.skip && <Button size="s" variant="ghost" onClick={tap(l.skip)}>{t(L('Skip', 'Atla'))}</Button>}
        {l.timeLeft !== undefined && <span class="t-num lesson-time">{time(l.timeLeft, 1)}</span>}
        {l.waiting && pad && <small>{t(L('or close the throttle and open it again', 'ya da gazı kapatıp yeniden aç'))}</small>}
      </footer>}
    </section>
  );
}

// ───────────────────────── freestyle

export function Freestyle() {
  const f = hud.freestyle.value, list = hud.tricks.value;
  return <>
    {f && <section class="free-hud" aria-label="Freestyle">
      <b class="t-num free-score">{int(f.score)}</b>
      {f.combo > 0 && <div class="free-combo"><span class="t-num">+{int(f.combo)}</span><em class="t-num">×{f.multiplier}</em><i><u style={{ transform: `scaleX(${f.hold})` }} /></i></div>}
      {f.timeLeft !== undefined && <span class="t-num free-time">{time(f.timeLeft, 1)}</span>}
    </section>}
    {list.length > 0 && <ul class="tricks" aria-live="polite">{list.map((x) => <li key={x.id}><b>{t(x.name)}</b><span class="t-num">{int(x.points)}</span></li>)}</ul>}
  </>;
}

/** Three tasks at the left edge, where a lesson has its card. */
export function FreeTasks() {
  const f = hud.freestyle.value;
  if (!f?.tasks?.length) return null;
  return (
    <section class="free-tasks" aria-label={t(L('Challenges', 'Görevler'))}>
      <h3>{f.daily ? t(L('Challenge of the day', 'Günün görevi')) : t(L('Challenges', 'Görevler'))}</h3>
      <ul>{f.tasks.map((x, i) => <li key={i} class={x.done ? 'done' : ''}><Icon name={x.done ? 'check' : 'minus'} size={1} /><span>{t(x.label)}</span>{x.value && <b class="t-num">{x.value}</b>}</li>)}</ul>
    </section>
  );
}

// ───────────────────────── instruments

export function StickOverlay() {
  if (!hud.showSticks.value || touching.value || hud.lesson.value?.anim || hud.lesson.value?.showing) return null;
  // In a hard climb the next gate comes in at the bottom of the picture, right behind the sticks
  return <StickView class="hud-sticks" plate={0.2} read={() => sticks} mode={settings.value.osd.sticks_mode} label={t(L('Stick positions', 'Stick konumları'))} />;
}

export function StatsOverlay() {
  const s = hud.stats.value;
  if (!hud.showStats.value || !s) return null;
  const rows: [string, string][] = [
    ['fps', String(Math.round(s.fps))], [t(L('Frame', 'Kare')), `${s.frameMs.toFixed(1)} ms`], ['GPU', `${s.gpuMs.toFixed(1)} ms`], [t(L('Physics', 'Fizik')), `${s.simMs.toFixed(2)} ms`],
    [t(L('Draw calls', 'Çizim çağrısı')), String(s.calls)], [t(L('Triangles', 'Üçgen')), millions(s.triangles)], [t(L('Resolution', 'Çözünürlük')), pct(s.scale)],
    ...(s.inputHz ? [[t(L('Controller', 'Kumanda')), `${Math.round(s.inputHz)} Hz`] as [string, string]] : []),
  ];
  return <dl class="stats-hud" aria-label={t(L('Performance', 'Performans'))}>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd class="t-num">{v}</dd></div>)}</dl>;
}
