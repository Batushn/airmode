// Lesson workbench: every lesson from above and from the side, flown by the bot on the light flight model. Shows the line, the gates and zones the
// engine checks, the sticks, what the trick detector recognised and which stars the flight would earn. Needs neither WebGL nor the simulator.
//   ?lesson=power-loop   &step=1   &t=3.5 stands still at that second   &lang=tr   &all=1 flies the whole curriculum and marks weak lessons in the list
// window.__training holds the current flight for scripted checks.
import { L, lang, t } from '../src/core/i18n';
import type { L10n, Vec3 } from '../src/core/types';
import { BAR, BOXES, CIRCUIT, fieldHeight, LADDER, laneGates, MOUNDS, PADS, ringGates, RUNWAY, slalomPoles, SLOT, TOWER, WALL } from '../src/game/lessons/field';
import { flyLesson, GHOST_HZ, GHOST_STRIDE, sampleGhost, type DemoFlight, type StepGhost } from '../src/game/lessons/ghost';
import { CHAPTERS, LESSON_DEFS, lessonById } from '../src/game/lessons/index';
import { stepMarkers } from '../src/game/lessons/marks';
import { makeTrack } from '../src/game/lessons/track';
import type { GateSpec, LessonDef, StepDef } from '../src/game/lessons/types';
import { simProbe, TrickDetector, trickPoints, TRICKS, type TrickEvent } from '../src/game/tricks';

const q = new URLSearchParams(location.search), $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
lang.value = q.get('lang') === 'tr' ? 'tr' : 'en';
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', cls = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
const YELLOW = '#ffc629', INK = '#eef2ee', MUTED = '#8f9c9b', FAINT = '#2a3338', INFO = '#7cc4d8', RED = '#ff7a63';

// ───────── flights

/** Lessons on other maps are shown on a stand-in with the same kind of content. */
const hoops: GateSpec[] = Array.from({ length: 6 }, (_, i) => ({ at: [Math.sin((i * Math.PI) / 3) * 5, 1.2, -Math.cos((i * Math.PI) / 3) * 5] as Vec3, heading: i * 60 + 90, size: [0.9, 0.9] as const }));
const SPOTS: Vec3[] = [[0, 8, -60], [40, 14, -120], [90, 20, -160], [140, 16, -90], [60, 9, 0]];
const onBoxes = (x: number, z: number): number => BOXES.find((b) => Math.abs(x - b.at[0]) < b.side / 2 && Math.abs(z - b.at[2]) < b.side / 2)?.at[1] ?? fieldHeight(x, z);
const groundOf = (d: LessonDef) => (d.map ? () => 0 : d.id === 'box-landing' ? onBoxes : fieldHeight);
/** The long wall is the only obstacle: wall rides need something to feel. */
const wall = (o: Vec3, d: Vec3, max: number): { t: number; normal: Vec3 } | null => {
  const face = WALL.x - WALL.thick / 2, s = (face - o[0]) / d[0], y = o[1] + d[1] * s, z = o[2] + d[2] * s;
  return d[0] > 1e-6 && o[0] < face && s <= max && y >= 0 && y <= WALL.h && z <= WALL.from && z >= WALL.to ? { t: s, normal: [-1, 0, 0] } : null;
};
interface Seen extends TrickEvent { step: number; at: number }
interface Fall { step: number; x: number; y: number; z: number; why: string }
interface Run { flight: DemoFlight; tricks: Seen[]; falls: Fall[]; ms: number }
const runs = new Map<string, Run>();

function fly(d: LessonDef): Run {
  const known = runs.get(d.id);
  if (known) return known;
  const tricks: Seen[] = [], falls: Fall[] = [], whoop = d.map === 'whoop-house', det = new TrickDetector(d.map ? null : simProbe({ raycast: wall })), t0 = performance.now();
  let epoch = -1, epochStep = 0, clock = 0, failed = false, praised = false;
  det.onTrick = (e) => { tricks.push({ ...e, step: epochStep, at: clock }); };
  const flight = flyLesson(d, {
    ground: groundOf(d), record: true,
    ...(d.map ? { courses: { '#0': whoop ? hoops : CIRCUIT }, spots: SPOTS, spawns: [whoop ? { at: [-5, 0, 3] as Vec3, heading: 0 } : { at: [32, 0, 58] as Vec3, heading: 0 }] } : { raycast: wall }),
    watch: (r) => {
      if (r.epoch !== epoch) { epoch = r.epoch; epochStep = r.index; clock = 0; det.reset(); for (let i = tricks.length - 1; i >= 0; i--) if (tricks[i].step === r.index) tricks.splice(i, 1); }
      if (r.phase === 'fly' || (r.phase === 'praise' && !praised)) { clock += r.flight.dt; det.update(r.flight); }
      praised = r.phase === 'praise';
      if (r.phase === 'fail' && !failed) falls.push({ step: r.index, x: r.flight.x, y: r.flight.y, z: r.flight.z, why: r.fail ?? '' });
      failed = r.phase === 'fail';
    },
  });
  const run: Run = { flight, tricks, falls, ms: performance.now() - t0 };
  runs.set(d.id, run);
  return run;
}

let def = lessonById(q.get('lesson') ?? '') ?? LESSON_DEFS[0], run = fly(def), step = 0, time = Number(q.get('t') ?? 0), play = !q.has('t');
const row = new Float32Array(GHOST_STRIDE), ghost = (): StepGhost | undefined => run.flight.ghosts.find((g) => g.step === step);
const withGhost = (): number => run.flight.ghosts.reduce((a, g) => Math.min(a, g.step), def.steps.length - 1);
step = q.has('step') ? Math.min(def.steps.length - 1, Number(q.get('step'))) : withGhost();

// ───────── drawing

const map = $<HTMLCanvasElement>('map'), plot = $<HTMLCanvasElement>('plot');
function surface(c: HTMLCanvasElement): [g: CanvasRenderingContext2D, w: number, h: number] {
  const k = devicePixelRatio, w = c.clientWidth, h = c.clientHeight;
  if (c.width !== Math.round(w * k) || c.height !== Math.round(h * k)) { c.width = Math.round(w * k); c.height = Math.round(h * k); }
  const g = c.getContext('2d')!;
  g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h); g.font = '12px system-ui, sans-serif'; g.lineJoin = 'round';
  return [g, w, h];
}
type Project = (x: number, y: number, z: number) => [number, number];
interface View { to: Project; scale: number; top: boolean }

/** Everything the step wants to show, as points in the world, to find the frame of the picture. */
function extent(s: StepDef, g: StepGhost | undefined): Vec3[] {
  const out: Vec3[] = [];
  if (g) for (let i = 0; i < g.n; i += 4) out.push([g.data[i * GHOST_STRIDE], g.data[i * GHOST_STRIDE + 1], g.data[i * GHOST_STRIDE + 2]]);
  for (const x of gatesOf(s)) out.push(x.at);
  const at = (s.start ?? def.start).at;
  if (!out.length) out.push([at[0], at[1], at[2]], [at[0], 3, at[2] - 8]);
  return out;
}
const gatesOf = (s: StepDef): GateSpec[] => (s.goal.type === 'gates' ? s.goal.gates : s.goal.type === 'course' ? (def.map === 'whoop-house' ? hoops : CIRCUIT) : []);

function line(g: CanvasRenderingContext2D, v: View, pts: ArrayLike<number>, n: number, stride: number, color: string, width: number, dash: number[] = []): void {
  g.beginPath();
  for (let i = 0; i < n; i++) { const [x, y] = v.to(pts[i * stride], pts[i * stride + 1], pts[i * stride + 2]); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
  g.strokeStyle = color; g.lineWidth = width; g.setLineDash(dash); g.stroke(); g.setLineDash([]);
}
function seg(g: CanvasRenderingContext2D, v: View, a: Vec3, b: Vec3, color: string, width: number): void {
  const [x0, y0] = v.to(...a), [x1, y1] = v.to(...b);
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.strokeStyle = color; g.lineWidth = width; g.stroke();
}
function gate(g: CanvasRenderingContext2D, v: View, s: GateSpec, color: string, width: number): void {
  const a = (s.heading * Math.PI) / 180, w = s.size[0] / 2, h = s.size[1] / 2, rx = Math.cos(a), rz = Math.sin(a), flat = Math.abs(s.pitch ?? 0) > 45;
  if (v.top || flat) seg(g, v, [s.at[0] - rx * w, s.at[1], s.at[2] - rz * w], [s.at[0] + rx * w, s.at[1], s.at[2] + rz * w], color, width);
  if (!v.top && !flat) for (const k of [-1, 1]) seg(g, v, [s.at[0] + rx * w * k, s.at[1] - h, s.at[2] + rz * w * k], [s.at[0] + rx * w * k, s.at[1] + h, s.at[2] + rz * w * k], color, width);
}
/** The field itself, faint, so that places are recognised. */
function field(g: CanvasRenderingContext2D, v: View): void {
  if (def.map) return;
  const dot = (p: Vec3, r: number): void => { const [x, y] = v.to(...p); g.beginPath(); g.arc(x, y, Math.max(1.5, r * v.scale), 0, 7); g.strokeStyle = '#3a474d'; g.lineWidth = 1; g.stroke(); };
  if (v.top) {
    for (const x of [-1, 1]) seg(g, v, [RUNWAY.x + (x * RUNWAY.width) / 2, 0, RUNWAY.south], [RUNWAY.x + (x * RUNWAY.width) / 2, 0, RUNWAY.north], '#3a474d', 1);
    for (const m of MOUNDS) dot([m.x, 0, m.z], m.r);
    for (const p of Object.values(PADS)) dot(p, 1.5);
    for (const p of slalomPoles(0)) dot(p, 0.3);
    for (const b of BOXES) dot(b.at, b.side / 2);
    dot(TOWER.at, TOWER.half); dot(SLOT.at, SLOT.width / 2); dot(LADDER.at, LADDER.size / 2);
  }
  for (const y of v.top ? [0] : [0, WALL.h]) seg(g, v, [WALL.x, y, WALL.from], [WALL.x, y, WALL.to], '#4a5a61', v.top ? 3 : 1);
  if (!v.top) for (const z of [WALL.from, WALL.to]) seg(g, v, [WALL.x, 0, z], [WALL.x, WALL.h, z], '#4a5a61', 1);
  seg(g, v, [BAR.at[0] - BAR.width / 2, BAR.at[1], BAR.at[2]], [BAR.at[0] + BAR.width / 2, BAR.at[1], BAR.at[2]], '#4a5a61', 3);
  for (const x of [...laneGates(), ...ringGates()]) gate(g, v, x, '#3a474d', 2);
}

function drawMap(): void {
  const [g, w, h] = surface(map), s = def.steps[step], gh = ghost(), pts = extent(s, gh), split = Math.round(w * 0.56);
  // The side view looks across the direction in which the flight is longest
  let mx = 0, mz = 0, xx = 0, zz = 0, xz = 0;
  for (const p of pts) { mx += p[0] / pts.length; mz += p[2] / pts.length; }
  for (const p of pts) { xx += (p[0] - mx) ** 2; zz += (p[2] - mz) ** 2; xz += (p[0] - mx) * (p[2] - mz); }
  const a = Math.atan2(2 * xz, xx - zz) / 2, ax = Math.cos(a), az = Math.sin(a), flip = az > 0 ? -1 : 1;
  const view = (x0: number, width: number, top: boolean): View => {
    const u = (p: ArrayLike<number>): number => (top ? p[0] : (p[0] * ax + p[2] * az) * flip), y = (p: ArrayLike<number>): number => (top ? p[2] : -p[1]);
    let ul = 1e9, uh = -1e9, vl = top ? 1e9 : -4, vh = top ? -1e9 : 0;
    for (const p of pts) { ul = Math.min(ul, u(p)); uh = Math.max(uh, u(p)); vl = Math.min(vl, y(p)); vh = Math.max(vh, y(p)); }
    const m = 46, scale = Math.min(70, (width - 2 * m) / Math.max(4, uh - ul), (h - 2 * m) / Math.max(4, vh - vl)), cx = x0 + width / 2, cy = top ? h / 2 : Math.min(h - m - 12, h * 0.5 + (vh - vl) * scale * 0.5), uo = (ul + uh) / 2, vo = top ? (vl + vh) / 2 : 0;
    return { scale, top, to: (px, py, pz) => [cx + ((top ? px : (px * ax + pz * az) * flip) - uo) * scale, cy + ((top ? pz : -py) - vo) * scale] };
  };
  for (const top of [true, false]) {
    const v = top ? view(0, split, true) : view(split, w - split, false);
    g.save(); g.beginPath(); g.rect(top ? 0 : split, 0, top ? split : w - split, h); g.clip();
    // Ruler
    const unit = [1, 2, 5, 10, 20, 50].find((m) => m * v.scale > 40) ?? 100, oy = v.to(0, 0, 0)[1];
    if (!top) for (let y = 0; oy - y * v.scale > 40; y += unit) { const yy = oy - y * v.scale; g.fillStyle = MUTED; g.fillText(`${y} m`, split + 10, yy - 4); g.fillStyle = FAINT; g.fillRect(split, yy, w - split, 1); }
    else { g.fillStyle = MUTED; g.fillRect(16, h - 18, unit * v.scale, 2); g.fillText(`${unit} m`, 16, h - 26); }
    field(g, v);
    for (const m of stepMarkers(s, SPOTS)) {
      const c = m.color === 'warn' ? RED : INFO;
      if (m.path) { const tr = makeTrack(m.path, groundOf(def)); line(g, v, tr.p, tr.n, 3, c, 1.5, [5, 5]); }
      else if (m.at && m.size) {
        const b = ((m.heading ?? 0) * Math.PI) / 180, hx = m.size[0] / 2, hy = m.size[1] / 2, hz = m.size[2] / 2, corner = (i: number, j: number): Vec3 => (top ? [m.at![0] + Math.cos(b) * hx * i - Math.sin(b) * hz * j, 0, m.at![2] + Math.sin(b) * hx * i + Math.cos(b) * hz * j] : [m.at![0] + ax * Math.max(hx, 0.05) * i, m.at![1] + hy * j, m.at![2] + az * hz * i]);
        const k = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)]; for (let i = 0; i < 4; i++) seg(g, v, k[i], k[(i + 1) % 4], c, 1.5);
      }
    }
    gatesOf(s).forEach((x, i) => { gate(g, v, x, INK, 3); const [px, py] = v.to(...x.at); g.fillStyle = MUTED; if (gatesOf(s).length < 14 && top) g.fillText(String(i + 1), px + 8, py - 6); });
    if (gh) {
      const at = Math.min(gh.n, Math.floor(time * GHOST_HZ) + 1);
      line(g, v, gh.data, gh.n, GHOST_STRIDE, '#7a6a35', 1.5); line(g, v, gh.data, at, GHOST_STRIDE, YELLOW, 2);
      sampleGhost(gh, time, row);
      const [x, y, z, qx, qy, qz, qw] = row, f: Vec3 = [-2 * (qx * qz + qw * qy), -2 * (qy * qz - qw * qx), -(1 - 2 * (qx * qx + qy * qy))], up: Vec3 = [2 * (qx * qy - qw * qz), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz + qw * qx)], r = 20 / v.scale;
      seg(g, v, [x, y, z], [x + f[0] * r, y + f[1] * r, z + f[2] * r], INK, 3);
      if (!top) seg(g, v, [x, y, z], [x + up[0] * r * 0.7, y + up[1] * r * 0.7, z + up[2] * r * 0.7], INFO, 2);
      const [px, py] = v.to(x, y, z); g.beginPath(); g.arc(px, py, 5, 0, 7); g.fillStyle = YELLOW; g.fill();
    }
    for (const x of run.tricks) if (x.step === step) { const [px, py] = v.to(x.x, x.y, x.z); g.beginPath(); g.arc(px, py, 4, 0, 7); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke(); }
    for (const x of run.falls) if (x.step === step) { const [px, py] = v.to(x.x, x.y, x.z); g.fillStyle = RED; g.fillRect(px - 4, py - 4, 8, 8); g.fillText(x.why, px + 8, py + 4); }
    g.fillStyle = MUTED; g.fillText(top ? t(L('From above, north is up', 'Yukarıdan, kuzey yukarıda')) : t(L('From the side', 'Yandan')), (top ? 0 : split) + 16, 22);
    g.restore();
  }
  g.fillStyle = FAINT; g.fillRect(split, 0, 1, h);
}

/** One strip per channel, all over the same time. */
const STRIPS: { name: L10n; i: number; range: () => [number, number] }[] = [
  { name: L('Roll', 'Roll'), i: 7, range: () => [-1, 1] }, { name: L('Pitch', 'Pitch'), i: 8, range: () => [-1, 1] }, { name: L('Yaw', 'Yaw'), i: 9, range: () => [-1, 1] },
  { name: L('Throttle', 'Gaz'), i: 10, range: () => [0, 1] },
  { name: L('Height', 'Yükseklik'), i: 1, range: () => { const g = ghost(); let hi = 2; if (g) for (let k = 0; k < g.n; k++) hi = Math.max(hi, g.data[k * GHOST_STRIDE + 1]); return [0, hi * 1.05]; } },
];
const LEFT = 84;
function drawPlot(): void {
  const [g, w, h] = surface(plot), gh = ghost(), each = (h - 26) / STRIPS.length, wide = w - LEFT - 16, dur = gh?.duration ?? 1;
  g.fillStyle = FAINT; g.fillRect(0, 0, w, 1);
  STRIPS.forEach((s, k) => {
    const y0 = 20 + k * each, [lo, hi] = s.range(), y = (v: number): number => y0 + each - 3 - ((v - lo) / (hi - lo)) * (each - 6);
    g.fillStyle = MUTED; g.fillText(t(s.name), 16, y0 + each / 2 + 4); g.fillStyle = FAINT; g.fillRect(LEFT, y(Math.max(0, lo)), wide, 1);
    if (!gh) return;
    g.beginPath();
    for (let i = 0; i < gh.n; i++) { const x = LEFT + (i / gh.n) * wide, v = y(gh.data[i * GHOST_STRIDE + s.i]); if (i) g.lineTo(x, v); else g.moveTo(x, v); }
    g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke();
  });
  for (const x of run.tricks) if (x.step === step) { const px = LEFT + (x.at / dur) * wide, label = t(TRICKS[x.id].name); g.fillStyle = '#4a5a61'; g.fillRect(px, 18, 1, h - 24); g.fillStyle = INK; g.fillText(label, Math.min(px - g.measureText(label).width / 2, w - 8 - g.measureText(label).width), 13); }
  g.fillStyle = YELLOW; g.fillRect(LEFT + (Math.min(time, dur) / dur) * wide, 18, 2, h - 24);
}

// ───────── page

const bar = $('bar'), playButton = el('button'), slider = el('input'), clock = el('output');
slider.type = 'range'; slider.step = '0.01'; slider.min = '0';
playButton.onclick = () => { play = !play; if (play && time >= (ghost()?.duration ?? 0)) time = 0; controls(); };
slider.oninput = () => { play = false; time = Number(slider.value); controls(); draw(); };
bar.append(playButton, slider, clock);
addEventListener('keydown', (e) => {
  if (e.key === ' ') { e.preventDefault(); playButton.click(); }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const i = LESSON_DEFS.indexOf(def) + (e.key === 'ArrowDown' ? 1 : -1); if (LESSON_DEFS[i]) open(LESSON_DEFS[i]); }
});
function controls(): void {
  const d = ghost()?.duration ?? 0;
  playButton.textContent = play ? t(L('Pause', 'Durdur')) : t(L('Play', 'Oynat')); slider.max = String(d); slider.value = String(time); clock.textContent = `${time.toFixed(1)} / ${d.toFixed(1)} s`;
}
const draw = (): void => { drawMap(); drawPlot(); };

const buttons = new Map<string, HTMLButtonElement>();
function list(): void {
  const nav = $('list');
  for (const c of CHAPTERS) {
    nav.append(el('h2', t(c.title)));
    for (const d of LESSON_DEFS) if (d.category === c.id) { const b = el('button', t(d.title)); b.append(el('span')); b.onclick = () => open(d); buttons.set(d.id, b); nav.append(b); }
  }
}
function badge(d: LessonDef): void {
  const r = runs.get(d.id), s = buttons.get(d.id)?.lastElementChild;
  if (!r || !s) return;
  const weak = !r.flight.finished || r.falls.length > 0;
  s.textContent = r.flight.finished ? `${r.flight.runner.result!.stars}★` : '✕'; s.className = weak ? 'bad' : '';
}
function info(): void {
  const box = $('info'), r = run.flight.runner.result, steps = el('ol');
  def.steps.forEach((s, i) => {
    const li = el('li'); li.setAttribute('aria-current', String(i === step)); li.append(el('b', `${i + 1}. ${t(s.title)}`), el('p', t(s.text)));
    if (s.focus) li.append(el('p', t(s.focus), 'ok'));
    li.onclick = () => { step = i; time = 0; play = true; info(); controls(); };
    steps.append(li);
  });
  const table = el('table'), line = (a: string, b: string, cls = ''): void => { const tr = el('tr'); tr.append(el('td', a), el('td', b, cls)); table.append(tr); };
  if (r) for (const c of r.criteria) line(`${'★'.repeat(c.star)} ${t(c.text)}`, c.value, c.ok ? 'ok' : 'bad');
  else line(t(L('Not completed', 'Tamamlanmadı')), def.steps[run.flight.runner.index].id, 'bad');
  for (const x of run.tricks) line(`${t(TRICKS[x.id].name)}${x.count > 1 ? ` ×${x.count}` : ''}, ${t(L('step', 'adım'))} ${x.step + 1}`, `${trickPoints(x)}, ${Math.round(x.quality * 100)} %`);
  for (const x of run.falls) line(`${t(L('Failed try, step', 'Başarısız deneme, adım'))} ${x.step + 1}`, x.why, 'bad');
  line(t(L('Flown in', 'Uçuş süresi')), `${run.flight.time.toFixed(1)} s`);
  box.replaceChildren(el('h1', t(def.title)), el('p', t(def.blurb)), el('p', t(def.brief)), table, steps);
}
function open(d: LessonDef): void {
  buttons.get(def.id)?.removeAttribute('aria-current');
  if (d !== def) { def = d; run = fly(d); step = withGhost(); time = 0; play = true; }
  const b = buttons.get(d.id); b?.setAttribute('aria-current', 'true'); b?.scrollIntoView({ block: 'nearest' });
  badge(d); info(); controls(); draw();
  Object.assign(window, { __training: { def, run, step } });
}
list(); open(def);
new ResizeObserver(draw).observe(map);

let last = performance.now();
const tick = (now: number): void => {
  const dt = Math.min(0.1, (now - last) / 1000), g = ghost();
  last = now;
  if (play && g) { time += dt; if (time >= g.duration) { time = g.duration; play = false; } controls(); draw(); }
  requestAnimationFrame(tick);
};
requestAnimationFrame(tick);
if (q.has('all')) for (const d of LESSON_DEFS) { fly(d); badge(d); await new Promise((r) => { setTimeout(r); }); }
Object.assign(window, { __ready: true });
