// Test bench of input, audio and OSD: dev/io.html?tab=input|audio|osd
//   input: &real=1 uses the connected controllers instead of the fake radio
//   audio: live synth with sliders, spectrograms rendered through the real worklet in an OfflineAudioContext
//   osd:   &font=betaflight|bold|digital &case=cruise|warn|editor|all &lang=tr &bg=<picture url>
import { GameAudio, AMBIENCES, SOUNDS, type AmbienceId } from '../src/audio/index';
import { createNodes } from '../src/audio/nodes';
import { DEFAULT_ROTOR, ROTOR_DEFAULTS, ROTOR_PARAMS, type RotorSpec } from '../src/audio/rotor-dsp';
import { makeOutside, outside } from '../src/audio/spatial';
import { CONTROLS_DEFAULT, OSD_DEFAULT } from '../src/core/defaults';
import { bus } from '../src/core/events';
import { lang, t } from '../src/core/i18n';
import type { OsdSettings } from '../src/core/types';
import { Input, type GamepadLike } from '../src/input/index';
import { drawPreview, Osd, sampleExtra, sampleState } from '../src/osd/index';
import { S } from '../src/sim/gen';

const q = new URLSearchParams(location.search), tab = q.get('tab') ?? 'input';
const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const el = (html: string): HTMLElement => { const d = document.createElement('div'); d.innerHTML = html; return d.firstElementChild as HTMLElement; };
const w = window as unknown as { __ready: boolean; __app: unknown };
if (q.get('lang') === 'tr') lang.value = 'tr';
$('nav').innerHTML = ['input', 'audio', 'osd'].map((x) => `<a href="?tab=${x}" class="${x === tab ? 'on' : ''}">${x}</a>`).join('');

// ───────────────────────── Input

function inputTab(): void {
  const fake = {
    id: 'EdgeTX Radio Joystick (Vendor: 1209 Product: 4f54)', index: 0, connected: true, mapping: '', timestamp: 0,
    axes: [0.02, -0.01, -1, 0.01, -1, -1, 0, 0], buttons: Array.from({ length: 24 }, () => ({ pressed: false, value: 0 })),
  };
  const hand = { auto: true };
  const input = new Input(structuredClone(CONTROLS_DEFAULT), {
    ...(q.has('real') ? {} : { gamepads: (): GamepadLike[] => [fake] }), flying: () => true, inGame: () => true, store: () => undefined,
  });
  $('main').innerHTML = `<div class="cols"><section><h2>Channel monitor</h2><pre id="dev"></pre><div id="axes"></div><div id="btns" class="btns"></div></section>
    <section><h2>Frame</h2><pre id="frame"></pre><h2 style="margin-top:12px">Calibration</h2><div class="row"><button id="start">Start</button><button id="next">Next</button><button id="skip">Skip</button><button id="back">Back</button><button id="cancel">Cancel</button></div><pre id="cal" style="margin-top:8px"></pre><progress id="prog" max="1" value="0"></progress></section></div>
    <section><h2>Touch sticks (mode 2)</h2><div id="pad" class="pad"></div></section>`;
  input.touch.attach($('pad'));
  let cal: ReturnType<Input['startCalibration']> | null = null;
  const start = (): void => { cal = input.startCalibration(); };
  $('start').onclick = start;
  $('next').onclick = () => cal?.next(); $('skip').onclick = () => cal?.skip(); $('back').onclick = () => cal?.back(); $('cancel').onclick = () => cal?.cancel();
  let last = performance.now();
  const loop = (): void => {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000), s = now / 1000;
    last = now;
    if (hand.auto) { fake.axes[0] = Math.sin(s * 1.7) * 0.7; fake.axes[1] = Math.cos(s * 1.3) * 0.55; fake.axes[2] = -0.2 + Math.sin(s * 0.9) * 0.6; fake.axes[3] = Math.sin(s * 0.7) * 0.4; }
    fake.timestamp = now - 1;
    const f = input.poll(dt), raw = input.raw(), d = input.activeDevice.value;
    $('dev').textContent = `${d.name.en}  (${d.source}${d.device ? `, ${d.device.vendor}:${d.device.product}, ${d.device.calibrated ? 'calibrated' : 'guessed mapping'}` : ''})`;
    $('axes').innerHTML = (raw?.axes ?? []).map((v, i) => { const a = d.device?.profile.axes, role = a ? (Object.entries(a).find(([, b]) => b.index === i)?.[0] ?? '') : ''; return `<div class="ch"><span>${i + 1} ${role}</span><div class="bar"><i style="left:${50 + Math.min(0, v) * 50}%;width:${Math.abs(v) * 50}%"></i></div><span>${v.toFixed(2)}</span></div>`; }).join('');
    $('btns').innerHTML = (raw?.buttons ?? []).map((v, i) => `<b class="${v > 0.5 ? 'on' : ''}">${i}</b>`).join('');
    const n = (v: number): string => v.toFixed(3).padStart(7);
    $('frame').textContent = `roll ${n(f.roll)}  pitch ${n(f.pitch)}  yaw ${n(f.yaw)}  throttle ${n(f.throttle)}\narm ${f.arm}  mode ${f.mode}  turtle ${f.turtle}  block ${input.armBlock.value ?? '-'}\npoll ${(input.stats.pollMs * 1000).toFixed(0)} us, sample age ${input.stats.ageMs.toFixed(1)} ms, device ${input.stats.deviceHz.toFixed(0)} Hz`;
    if (cal) { const c = cal.state.value; $('cal').textContent = `${c.index + 1}/${c.count}  ${t(c.title)}  [${c.phase}]\n${t(c.text)}${c.note ? `\n! ${t(c.note)}` : ''}`; $<HTMLProgressElement>('prog').value = c.progress; }
    requestAnimationFrame(loop);
  };
  loop();
  w.__app = { input, fake, hand, start };
  w.__ready = true;
}

// ───────────────────────── Audio

type Ctl = Partial<Record<(typeof ROTOR_PARAMS)[number], number>> & { rpm: number; load?: number };
const o = makeOutside(), ears = { x: 0, y: 1.6, z: 0, vx: 0, vy: 0, vz: 0, rx: 1, ry: 0, rz: 0, height: 1.6 };
const far = (x: number, y: number, z: number, vx: number, vy: number, vz: number): Partial<Ctl> => { const { distance: _d, ...r } = outside(o, ears, x, y, z, vx, vy, vz, 0, 1, 0, y); return { onboard: 0, ...r }; };
const WHOOP: RotorSpec = { diameter: 0.031, chord: 0.0045, blades: 4, poles: 12, duct: 0.7, hoverRpm: 27000, resonance: 380, size: 0.75 };
const TEN: RotorSpec = { diameter: 0.254, chord: 0.024, blades: 3, poles: 14, duct: 0, hoverRpm: 5200, resonance: 120, size: 1.15 };
const SCENARIOS: Record<string, { spec?: RotorSpec; dur?: number; at: (s: number) => Ctl }> = {
  hover: { at: () => ({ rpm: 10500 }) },
  punch: { at: (s) => (s < 0.6 ? { rpm: 10500 } : s < 1.8 ? { rpm: 28500, airspeed: (s - 0.6) * 16 } : { rpm: 9000, airspeed: 18, load: 0.8 }) },
  cruise: { at: () => ({ rpm: 15500, load: 0.7, airspeed: 20 }) },
  dive: { at: (s) => ({ rpm: 6500 + 600 * Math.sin(s * 5), load: 0.35, airspeed: 15 + s * 9 }) },
  chop: { at: (s) => (s % 1.2 < 0.5 ? { rpm: 25000, airspeed: 12 } : { rpm: 4500, airspeed: 12, load: 0.5 }) },
  propwash: { at: (s) => ({ rpm: 12500, propwash: s < 0.7 ? 0 : 0.9, load: 1.15, airspeed: 6 }) },
  'bent prop': { at: (s) => ({ rpm: 11500, health0: s < 0.8 ? 1 : 0.45 }) },
  'fly-by (pilot)': { dur: 4, at: (s) => ({ rpm: 19000, load: 0.7, airspeed: 28, ...far(-56 + 28 * s, 4, -4, 28, 0, 0) }) },
  'whoop punch': { spec: WHOOP, at: (s) => (s > 1 && s < 1.8 ? { rpm: 58000, airspeed: 8 } : { rpm: 27000 }) },
  '10 inch punch': { spec: TEN, at: (s) => (s > 1 && s < 1.8 ? { rpm: 12500, airspeed: 10 } : { rpm: 5200 }) },
};
const SPREAD = [1.015, 0.985, 1, 0.975];

/** Renders a scenario through the worklet, updated 60 times per second like in the game. */
async function offline(name: string): Promise<{ data: Float32Array; fs: number; peak: number }> {
  const sc = SCENARIOS[name], dur = sc.dur ?? 2.5, fs = 48000, ctx = new OfflineAudioContext(2, dur * fs, fs);
  const n = await createNodes(ctx);
  n.setSpec(sc.spec ?? DEFAULT_ROTOR);
  const wind = ctx.createGain();
  wind.gain.value = 0.8;
  n.motors.connect(n.limiter); n.wind.connect(wind).connect(n.limiter); n.limiter.connect(ctx.destination);
  const v = Float32Array.from(ROTOR_PARAMS, (k) => ROTOR_DEFAULTS[k]), rpm = [0, 0, 0, 0].map(() => sc.at(0).rpm);
  const set = (s: number): void => {
    const c = sc.at(s);
    ROTOR_PARAMS.forEach((k, i) => { const x = c[k]; if (x !== undefined) v[i] = x; });
    for (let m = 0; m < 4; m++) { const want = c.rpm * SPREAD[m] * (1 + (Math.random() - 0.5) * 0.01); rpm[m] += (want - rpm[m]) * (want > rpm[m] ? 0.42 : 0.3); v[m] = rpm[m]; v[4 + m] = c.load ?? 1; }
    v[ROTOR_PARAMS.length - 1]++;
    n.setRotor(v);
  };
  set(0);
  for (let i = 1; i < dur * 60; i++) void ctx.suspend(i / 60).then(() => { set(i / 60); void ctx.resume(); });
  const b = await ctx.startRendering(), data = b.getChannelData(0);
  let peak = 0;
  for (const x of data) peak = Math.max(peak, Math.abs(x));
  return { data, fs, peak };
}

function fftMag(x: Float32Array, at: number, n: number, win: Float32Array): Float32Array {
  const re = new Float32Array(n), im = new Float32Array(n);
  for (let i = 0; i < n; i++) re[i] = (x[at + i] ?? 0) * win[i];
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { const a = re[i]; re[i] = re[j]; re[j] = a; } }
  for (let len = 2; len <= n; len <<= 1) for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) {
    const a = (-2 * Math.PI * k) / len, c = Math.cos(a), s = Math.sin(a), u = i + k, p = u + len / 2, tr = re[p] * c - im[p] * s, ti = re[p] * s + im[p] * c;
    re[p] = re[u] - tr; im[p] = im[u] - ti; re[u] += tr; im[u] += ti;
  }
  const m = new Float32Array(n / 2);
  for (let i = 0; i < n / 2; i++) m[i] = (Math.hypot(re[i], im[i]) * 4) / n;
  return m;
}
const HEAT: [number, number, number][] = [[0, 0, 4], [40, 10, 80], [130, 25, 110], [215, 60, 70], [250, 160, 30], [255, 250, 160]];
const heat = (v: number): [number, number, number] => { const x = Math.min(0.9999, Math.max(0, v)) * 5, i = Math.floor(x), f = x - i; return HEAT[i].map((c, k) => c + (HEAT[i + 1][k] - c) * f) as [number, number, number]; };
const LOW = 60, HIGH = 18000;
function spectrogram(c: HTMLCanvasElement, x: Float32Array, fs: number): void {
  const W = (c.width = 560), H = (c.height = 200), g = c.getContext('2d')!, img = g.createImageData(W, H), n = 2048, win = Float32Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
  for (let px = 0; px < W; px++) {
    const m = fftMag(x, Math.floor((px / W) * x.length) - n / 2, n, win);
    for (let y = 0; y < H; y++) {
      const a = (LOW * (HIGH / LOW) ** ((H - y - 1) / H) * n) / fs, b = (LOW * (HIGH / LOW) ** ((H - y) / H) * n) / fs;
      let v = 0;
      if (b - a < 1) { const i = Math.floor(a); v = m[i] + (m[i + 1] - m[i]) * (a - i); } else for (let i = Math.floor(a); i < b; i++) v = Math.max(v, m[i]);
      const [r, gg, bb] = heat((20 * Math.log10(v + 1e-9) + 95) / 75);
      img.data.set([r, gg, bb, 255], (y * W + px) * 4);
    }
  }
  g.putImageData(img, 0, 0);
  g.font = '10px sans-serif';
  g.fillStyle = 'rgba(255,255,255,.75)';
  for (const f of [100, 200, 500, 1000, 2000, 5000, 10000]) g.fillText(f >= 1000 ? `${f / 1000}k` : String(f), 3, H - (H * Math.log(f / LOW)) / Math.log(HIGH / LOW) + 3);
}

async function audioTab(): Promise<void> {
  const audio = new GameAudio({ master: 0.8, motors: 0.8, wind: 0.7, ambience: 0.8, ui: 0.6, crash: 0.8, mode: 'onboard', voice_laps: true });
  $('main').innerHTML = `<section><h2>Worklet renders (OfflineAudioContext, log frequency 60 Hz to 18 kHz)</h2><div id="specs" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:10px"></div></section>
    <div class="cols"><section><h2>Live drone</h2><div class="row" style="margin-bottom:8px"><button id="run">Start motors</button><button id="mode">Mix: onboard</button><span id="info"></span></div><div id="sliders"></div></section>
    <section><h2>Sounds</h2><div class="row" id="sfx"></div><h2 style="margin-top:12px">Ambience</h2><div class="row" id="amb"></div></section></div>`;
  const st = sampleState(), vals: Record<string, number> = { throttle: 0.4, load: 1, airspeed: 0, propwash: 0, health: 1, distance: 0 };
  const range: Record<string, [number, number, number]> = { throttle: [0, 1, 0.01], load: [0, 1.8, 0.05], airspeed: [0, 50, 1], propwash: [0, 1, 0.05], health: [0, 1, 0.05], distance: [0, 150, 1] };
  for (const [k, [a, b, s]] of Object.entries(range)) {
    const l = el(`<label class="s"><span>${k}</span><input type="range" min="${a}" max="${b}" step="${s}" value="${vals[k]}"><output>${vals[k]}</output></label>`), i = l.querySelector('input')!;
    i.oninput = () => { vals[k] = Number(i.value); l.querySelector('output')!.textContent = i.value; };
    $('sliders').append(l);
  }
  let running = false, onboard = true;
  $('run').onclick = () => { running = !running; $('run').textContent = running ? 'Stop motors' : 'Start motors'; };
  $('mode').onclick = () => { onboard = !onboard; $('mode').textContent = `Mix: ${onboard ? 'onboard' : 'pilot'}`; audio.applySettings({ master: 0.8, motors: 0.8, wind: 0.7, ambience: 0.8, ui: 0.6, crash: 0.8, mode: onboard ? 'onboard' : 'pilot', voice_laps: true }); };
  const names = [...SOUNDS, ...['soil', 'sand', 'snow', 'stone', 'metal', 'wood', 'glass', 'plastic', 'cloth', 'foliage'].map((k) => `hit_${k}_0`), 'body_light_0', 'body_heavy_0'];
  for (const n of names) { const b = el(`<button>${n}</button>`); b.onclick = () => audio.play(n); $('sfx').append(b); }
  const on = new Set<AmbienceId>();
  for (const a of AMBIENCES) { const b = el(`<button>${a}</button>`); b.onclick = () => { if (on.has(a)) on.delete(a); else on.add(a); b.style.background = on.has(a) ? '#a8660c' : ''; audio.setAmbience([...on]); }; $('amb').append(b); }
  const m = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1.6, 0, 1]);
  let last = performance.now(), rpm = 0;
  const loop = (): void => {
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (running) {
      const want = 3500 + vals.throttle * 25500;
      rpm += (want - rpm) * (1 - Math.exp(-dt / 0.03));
      for (let i = 0; i < 4; i++) { const r = rpm * SPREAD[i]; st[S.rpm0 + i] = r; st[S.thrust0 + i] = vals.load * (0.68 * 9.81) / 4 * (r / 10500) ** 2; st[S.phealth0 + i] = i === 0 ? vals.health : 1; }
      st[S.airspeed] = vals.airspeed; st[S.propwash] = vals.propwash; st[S.vx] = st[S.vz] = 0; st[S.agl] = st[S.py] = vals.distance > 0 ? 6 : 1.6; st[S.pz] = -vals.distance;
      audio.update(st, { matrixWorld: { elements: m } }, dt);
      $('info').textContent = `${Math.round(rpm)} rpm, output latency ${audio.latencyMs.toFixed(0)} ms`;
    }
    requestAnimationFrame(loop);
  };
  loop();
  const report: Record<string, { peak: number; ms: number }> = {};
  const show = async (name: string): Promise<void> => {
    const t0 = performance.now(), r = await offline(name);
    report[name] = { peak: Number(r.peak.toFixed(3)), ms: Math.round(performance.now() - t0) };
    const d = el(`<figure style="margin:0"><figcaption>${name} <small style="color:#8b979e">peak ${r.peak.toFixed(2)}</small></figcaption><canvas class="spec"></canvas></figure>`);
    $('specs').append(d);
    spectrogram(d.querySelector('canvas')!, r.data, r.fs);
  };
  for (const name of Object.keys(SCENARIOS)) await show(name);
  /** Renders the real output of the running engine for a moment: proves that the graph, the buffers and the events work together. */
  const probe = async (fn: () => void, ms: number): Promise<{ rms: number; peak: number }> => {
    await audio.ready();
    const ctx = audio.context!, an = ctx.createAnalyser(), buf = new Float32Array((an.fftSize = 2048));
    (audio as unknown as { nodes: { limiter: AudioNode } }).nodes.limiter.connect(an);
    fn();
    let peak = 0, sum = 0, n = 0;
    const t0 = performance.now();
    while (performance.now() - t0 < ms) { await new Promise((r) => setTimeout(r, 20)); an.getFloatTimeDomainData(buf); for (const x of buf) { peak = Math.max(peak, Math.abs(x)); sum += x * x; n++; } }
    return { rms: Number((10 * Math.log10(sum / n + 1e-12)).toFixed(1)), peak: Number(peak.toFixed(3)) };
  };
  w.__app = { audio, report, probe, bus, run: () => $('run').click(), vals };
  w.__ready = true;
}

// ───────────────────────── OSD

function osdTab(): void {
  document.body.append(el('<div id="osd-stage"><canvas></canvas></div>'));
  $('nav').remove();
  const stage = $('osd-stage'), c = stage.querySelector('canvas')!;
  const bg = q.get('bg');
  stage.style.background = bg ? `#333 url(${bg}) center / cover` : 'linear-gradient(#3f6d9c 0%, #9dbdd2 40%, #dfe6e2 47%, #6f7f57 48%, #4c5a34 70%, #333f22 100%)';
  const settings = (font: OsdSettings['font'], over: Partial<OsdSettings> = {}): OsdSettings => ({ font, scale: 1, elements: OSD_DEFAULT.map((e) => ({ ...e })), units: 'metric', sticks: true, sticks_mode: 2, ...over });
  let osd: Osd | null = null;
  const show = (font: OsdSettings['font'], what: string, scale = 1): string => {
    osd?.dispose();
    osd = null;
    const s = settings(font, { scale }), st = sampleState(), ex = sampleExtra();
    if (what === 'editor') { const r = drawPreview(c, s, { all: true, grid: true, selected: 'vbat' }); return `${r.boxes.length} boxes`; }
    if (what === 'all') { for (const e of s.elements) e.on = true; }
    if (what === 'warn') { st[S.vbat] = 20.4; ex.rssiDbm = -101; ex.linkQuality = 62; ex.message = lang.value === 'tr' ? 'Kapıyı kaçırdın' : 'Checkpoint missed'; ex.units = 'imperial'; }
    if (what === 'disarmed') { st[S.armed] = 0; st[S.arm_block] = 1; }
    osd = new Osd(c, s);
    // Run the clock a little so that the voltage filter settles; blinking elements are shown in their visible phase.
    for (let i = 0; i < 90; i++) osd.draw(st, ex, i / 30);
    osd.draw(st, ex, 3.25);
    return `${font} ${what}`;
  };
  /** Cost of one picture with changing values, and of a frame without changes. */
  const cost = (): { redrawMs: number; idleUs: number } => {
    const s = settings('betaflight'), st = sampleState(), ex = sampleExtra(), d = new Osd(c, s);
    let t0 = performance.now();
    for (let i = 0; i < 300; i++) { st[S.ibat] = i; d.draw(st, ex, 10 + i / 20); }
    c.getContext('2d')!.getImageData(0, 0, 1, 1);
    const redrawMs = (performance.now() - t0) / 300;
    t0 = performance.now();
    for (let i = 0; i < 3000; i++) d.draw(st, ex, 100 + i / 2000);
    const idleUs = ((performance.now() - t0) / 3000) * 1000;
    d.dispose();
    return { redrawMs: Number(redrawMs.toFixed(3)), idleUs: Number(idleUs.toFixed(2)) };
  };
  show((q.get('font') ?? 'betaflight') as OsdSettings['font'], q.get('case') ?? 'cruise');
  addEventListener('resize', () => osd?.resize());
  w.__app = { show, cost };
  w.__ready = true;
}

if (tab === 'audio') void audioTab(); else if (tab === 'osd') osdTab(); else inputTab();
