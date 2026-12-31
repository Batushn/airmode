// On-screen display in the style of Betaflight on a digital system: 53 x 20 characters over the video.
// draw() may be called every frame. It builds a list of drawing commands at most 30 times per second and touches the canvas only when the
// list differs from the last one, so a hovering quad costs nothing.
import { bus } from '../core/events';
import { lang, L, tOsd } from '../core/i18n';
import type { L10n, OsdElement, OsdSettings, Sticks } from '../core/types';
import { S, STATE_COUNT } from '../sim/gen';
import { Font, GLYPH, type FontName } from './font';

export type { FontName } from './font';
export const OSD_COLS = 53, OSD_ROWS = 20;

export interface OsdExtra {
  /** Video link 0..1 */
  signal: number;
  /** Radio link 0..100, 0 is failsafe */
  linkQuality: number;
  rssiDbm?: number;
  /** Seconds since arming */
  flightTime: number;
  craftName: string;
  /** m */
  homeDistance: number;
  /** Direction to home relative to the nose, degrees, + is right. */
  homeBearing: number;
  /** Draws the stick overlay when settings.osd.sticks is on. Leave it out when something else shows the sticks. */
  sticks?: Sticks | null;
  /** Overrides settings.osd.units. */
  units?: OsdSettings['units'];
  /** Extra line above the warnings, e.g. "CHECKPOINT MISSED". */
  message?: string | null;
  /** Cells of the pack. Without it they are detected from the voltage at power-up, as Betaflight does. */
  cells?: number;
  /** Why arming was refused by the radio side (Input.armBlock); the reasons of the flight controller come from the state. */
  armBlock?: string | null;
  /** Launch control is waiting for the throttle. */
  launch?: boolean;
}

export interface OsdElementInfo { id: string; name: L10n; /** Size in characters */ w: number; h: number; /** Position is the centre instead of the top left corner */ centered?: boolean }
export const OSD_ELEMENTS: OsdElementInfo[] = [
  { id: 'rssi', name: L('Signal strength', 'Sinyal gücü'), w: 5, h: 1 }, { id: 'link_quality', name: L('Link quality', 'Bağlantı kalitesi'), w: 4, h: 1 },
  { id: 'timer', name: L('Flight timer', 'Uçuş süresi'), w: 6, h: 1 }, { id: 'flight_mode', name: L('Flight mode', 'Uçuş modu'), w: 5, h: 1 },
  { id: 'vbat', name: L('Battery voltage', 'Batarya voltajı'), w: 6, h: 1 }, { id: 'cell_voltage', name: L('Cell voltage', 'Hücre voltajı'), w: 6, h: 1 },
  { id: 'current', name: L('Current', 'Akım'), w: 6, h: 1 }, { id: 'mah', name: L('Used capacity', 'Harcanan kapasite'), w: 6, h: 1 },
  { id: 'throttle', name: L('Throttle', 'Gaz'), w: 5, h: 1 }, { id: 'speed', name: L('Speed', 'Hız'), w: 5, h: 1 }, { id: 'altitude', name: L('Altitude', 'İrtifa'), w: 7, h: 1 },
  { id: 'crosshair', name: L('Crosshair', 'Nişangâh'), w: 3, h: 1, centered: true }, { id: 'horizon', name: L('Artificial horizon', 'Yapay ufuk'), w: 17, h: 9, centered: true },
  { id: 'warnings', name: L('Warnings', 'Uyarılar'), w: 11, h: 1 }, { id: 'craft_name', name: L('Craft name', 'Drone adı'), w: 9, h: 1 },
  { id: 'gforce', name: L('G force', 'G kuvveti'), w: 5, h: 1 }, { id: 'motor_rpm', name: L('Motor RPM', 'Motor devri'), w: 8, h: 2 }, { id: 'esc_temp', name: L('ESC temperature', 'ESC sıcaklığı'), w: 5, h: 1 },
  { id: 'heading', name: L('Compass', 'Pusula'), w: 5, h: 2 }, { id: 'home_arrow', name: L('Home arrow', 'Eve dönüş oku'), w: 1, h: 2 }, { id: 'power', name: L('Power', 'Güç'), w: 6, h: 1 },
  { id: 'pid_debug', name: L('PID terms', 'PID terimleri'), w: 20, h: 4 },
];
const INFO = new Map(OSD_ELEMENTS.map((e) => [e.id, e]));

const WARN = {
  rxLoss: L('RX LOSS', 'KUMANDA SİNYALİ YOK'), noVideo: L('NO VIDEO', 'GÖRÜNTÜ YOK'), turtle: L('CRASH FLIP', 'TURTLE MODU'), land: L('LAND NOW', 'HEMEN İN'), low: L('LOW BATTERY', 'PİL ZAYIF'),
  armed: L('ARMED', 'ARM EDİLDİ'), disarmed: L('DISARMED', 'DISARM'), launch: L('LAUNCH', 'LAUNCH'), over: L('OVERHEATED MOTOR', 'MOTOR AŞIRI ISINDI'), prop: L('PROP DAMAGE', 'PERVANE HASARLI'),
  block: [null, L('THROTTLE NOT LOW', 'GAZI KAPAT'), L('TOO TILTED TO ARM', 'ARM İÇİN ÇOK EĞİK'), L('TURTLE SWITCH ON', 'TURTLE ANAHTARI AÇIK'), L('BATTERY EMPTY', 'PİL BOŞ'), L('SWITCH ARM OFF FIRST', 'ÖNCE ARM KAPAT'), L('NO RADIO LINK', 'KUMANDA BAĞLANTISI YOK')] as (L10n | null)[],
};
const MODES = ['ACRO', 'ANGL', 'HOR', 'ALTH', 'POSH', 'TRNR', '3D'];
const FPS = 30;

const GLYPH_OP = 1, LINE_OP = 2, BOX_OP = 3;
/** Command list of one picture. Reused, so drawing does not allocate. */
class List {
  readonly a = new Float32Array(6144);
  n = 0;
  glyph(i: number, x: number, y: number, tint: number): void { const { a } = this; a[this.n++] = GLYPH_OP; a[this.n++] = i; a[this.n++] = x; a[this.n++] = y; a[this.n++] = tint; }
  line(x0: number, y0: number, x1: number, y1: number, weight: number): void { const { a } = this; a[this.n++] = LINE_OP; a[this.n++] = x0; a[this.n++] = y0; a[this.n++] = x1; a[this.n++] = y1; a[this.n++] = weight; }
  box(cx: number, cy: number, r: number, vx: number, vy: number): void { const { a } = this; a[this.n++] = BOX_OP; a[this.n++] = cx; a[this.n++] = cy; a[this.n++] = r; a[this.n++] = vx; a[this.n++] = vy; }
  same(o: List): boolean {
    if (o.n !== this.n) return false;
    for (let i = 0; i < this.n; i++) if (o.a[i] !== this.a[i]) return false;
    return true;
  }
}

/** Where the character grid lies on the canvas, device pixels. The cell grows with settings.osd.scale. */
interface Grid { cw: number; ch: number; x0: number; y0: number; w: number; h: number; /** Cell width without settings.osd.scale */ unit: number }
function gridFor(width: number, height: number, scale: number): Grid {
  // Cells keep the 2:3 shape of the digital grid. On very wide screens the display stays in the middle where the pilot looks.
  const w = Math.min(width, height * 2.05);
  const unit = Math.min(w / OSD_COLS, (height / OSD_ROWS) / 1.5);
  // Snap to whole font pixels (cell width a multiple of 12) when that changes the size by less than 7 %.
  let cw = unit * scale;
  const snap = Math.round(cw / 12) * 12;
  if (snap > 0 && Math.abs(snap / cw - 1) < 0.07) cw = snap;
  cw = Math.max(5, Math.round(cw));
  return { cw, ch: Math.round(cw * 1.5), x0: (width - w) / 2, y0: 0, w, h: height, unit };
}
/** Thirds of the picture grow from their own border, so nothing leaves the screen when the text is scaled up. */
function place(g: Grid, col: number, row: number, wide: number, tall: number): [number, number] {
  const mx = col + wide / 2, my = row + tall / 2;
  const x = mx < 18 ? g.x0 + col * g.cw : mx > 35 ? g.x0 + g.w - (OSD_COLS - col) * g.cw : g.x0 + g.w / 2 + (col - OSD_COLS / 2) * g.cw;
  const y = my < 5.5 ? g.y0 + row * g.ch : my > 13 ? g.y0 + g.h - (OSD_ROWS - row) * g.ch : g.y0 + g.h / 2 + (row - OSD_ROWS / 2) * g.ch;
  return [Math.round(x), Math.round(y)];
}

/** Top left corner of an element. The grid has no middle row, but a crosshair in the middle has to mark the exact centre of the camera picture. */
function locate(g: Grid, e: OsdElement, i: OsdElementInfo): [number, number] {
  if (!i.centered) return place(g, e.x, e.y, i.w, i.h);
  const middle = e.x === 26 && (e.y === 9 || e.y === 10);
  return middle ? [Math.round(g.x0 + (g.w - i.w * g.cw) / 2), Math.round(g.y0 + (g.h - i.h * g.ch) / 2)] : place(g, e.x - (i.w - 1) / 2, e.y - (i.h - 1) / 2, i.w, i.h);
}

const fonts = new Map<string, Font>();
function fontFor(name: FontName, cw: number, ch: number): Font {
  const key = `${name}/${cw}/${ch}`;
  let f = fonts.get(key);
  if (!f) {
    // Resizing a window passes through many sizes: keep the last few only.
    if (fonts.size > 5) fonts.delete(fonts.keys().next().value!);
    fonts.set(key, (f = new Font(name, cw, ch)));
  }
  return f;
}

/** Memory between two pictures: filters, warning timers, detected cells. */
interface Memory { cells: number; cellAvg: number; armed: boolean; since: number; last: number; warned: string; warnedAt: number }
const fresh = (): Memory => ({ cells: 0, cellAvg: 0, armed: false, since: -1e9, last: -1, warned: '', warnedAt: -1e9 });

class Painter {
  private x = 0;
  private y = 0;
  constructor(readonly list: List, readonly grid: Grid, readonly color: boolean) {}
  moveTo(x: number, y: number): void { this.x = x; this.y = y; }
  put(name: string, col: number, row = 0, tint = 0): void { const g = GLYPH[name]; if (g) this.list.glyph(g, this.x + col * this.grid.cw, this.y + row * this.grid.ch, this.color ? tint : 0); }
  text(s: string, col: number, row = 0, tint = 0): number { let i = col; for (const c of s) this.put(c, i++, row, tint); return i; }
  /** Right-aligned number in `width` characters. Returns the next column. */
  num(v: number, col: number, width: number, decimals = 0, row = 0, tint = 0, pad = ' '): number {
    const neg = v < 0;
    let n = Math.round(Math.abs(Number.isFinite(v) ? v : 0) * 10 ** decimals), i = col + width - 1, digits = 0;
    while (i >= col && (n > 0 || digits <= decimals)) {
      if (digits === decimals && decimals > 0 && digits > 0) { this.put('.', i--, row, tint); if (i < col) break; }
      this.put(String(n % 10), i--, row, tint);
      n = Math.floor(n / 10);
      digits++;
    }
    if (neg && i >= col && v * 10 ** decimals <= -0.5) this.put('-', i--, row, tint);
    if (pad !== ' ') while (i >= col) this.put(pad, i--, row, tint);
    return col + width;
  }
}

/** Fills the list for one moment. `time` drives the blinking. */
function compose(p: Painter, s: OsdSettings, st: Float32Array, ex: OsdExtra, m: Memory, time: number, all: boolean): void {
  const g = p.grid, { cw, ch } = g;
  const slow = time % 0.8 < 0.55, fast = time % 0.4 < 0.25;
  const imperial = (ex.units ?? s.units) === 'imperial';
  const armed = st[S.armed] > 0.5;
  const dt = m.last < 0 ? 0 : Math.max(0, Math.min(0.5, time - m.last));
  m.last = time;
  const vbat = st[S.vbat];
  if (ex.cells) m.cells = ex.cells; else if (!armed && vbat > 2.5 && (m.cells === 0 || vbat / m.cells > 4.45)) m.cells = Math.floor(vbat / 4.4) + 1;
  const cells = m.cells || 1, cell = vbat / cells;
  m.cellAvg = m.cellAvg === 0 ? cell : m.cellAvg + (cell - m.cellAvg) * Math.min(1, dt / 1.5);
  if (armed !== m.armed) { m.armed = armed; m.since = time; }
  const level = m.cellAvg < 3.3 ? 2 : m.cellAvg < 3.5 ? 1 : 0;
  const lq = Math.round(ex.linkQuality);
  const blinkBat = level === 0 || (level === 1 ? slow : fast);

  for (const e of s.elements) {
    if (!e.on && !all) continue;
    const info = INFO.get(e.id);
    if (!info) continue;
    const [x, y] = locate(g, e, info);
    p.moveTo(x, y);
    switch (e.id) {
      case 'rssi': {
        const weak = ex.rssiDbm !== undefined ? ex.rssiDbm < -98 : ex.signal < 0.25;
        if (weak && !slow) break;
        p.put('s_rssi', 0, 0, weak ? 2 : 0);
        if (ex.rssiDbm !== undefined) { p.num(ex.rssiDbm, 1, 4, 0, 0, weak ? 2 : 0); p.put('u_dbm', 5); } else p.num(Math.min(99, ex.signal * 100), 1, 3, 0, 0, weak ? 2 : 0);
        break;
      }
      case 'link_quality': if (lq < 50 && !slow) break; p.put('s_lq', 0, 0, lq < 50 ? 2 : 0); p.num(lq, 1, 3, 0, 0, lq < 50 ? 2 : lq < 70 ? 1 : 0); break;
      case 'timer': { const sec = Math.floor(ex.flightTime); p.put('s_clock', 0); p.num(Math.min(99, Math.floor(sec / 60)), 1, 2, 0, 0, 0, '0'); p.put(':', 3); p.num(sec % 60, 4, 2, 0, 0, 0, '0'); break; }
      case 'flight_mode': {
        const name = lq <= 0 ? '!FS!' : st[S.turtle] > 0.5 ? 'TURT' : ex.launch ? 'LNCH' : MODES[Math.round(st[S.mode])] ?? 'ACRO';
        const next = p.text(name, 0, 0, lq <= 0 ? 2 : 0);
        // The asterisk of Betaflight: arming is not possible right now.
        if (!armed && st[S.arm_block] > 0) p.put('*', next);
        break;
      }
      case 'vbat': case 'cell_voltage': {
        if (!blinkBat) break;
        const fill = Math.max(0, Math.min(6, Math.round(((m.cellAvg - 3.25) / 0.92) * 6)));
        p.put(`s_bat${fill}`, 0, 0, level);
        const n = e.id === 'vbat' ? p.num(vbat, 1, 4, 1, 0, level) : p.num(cell, 1, 4, 2, 0, level);
        p.put('u_v', n, 0, level);
        break;
      }
      case 'current': p.put('u_a', p.num(st[S.ibat], 0, 5, 1)); break;
      case 'mah': p.put('u_mah', p.num(st[S.mah], 0, 5)); break;
      case 'power': p.put('u_w', p.num(vbat * st[S.ibat], 0, 5)); break;
      case 'throttle': p.put('s_thr', 0); p.put('u_pct', p.num((ex.sticks ? ex.sticks.throttle : st[S.fc_throttle]) * 100, 1, 3)); break;
      case 'speed': p.put(imperial ? 'u_mph' : 'u_kmh', p.num(Math.hypot(st[S.vx], st[S.vy], st[S.vz]) * (imperial ? 2.23694 : 3.6), 0, 4)); break;
      case 'altitude': { const v = st[S.agl] * (imperial ? 3.28084 : 1); p.put('s_alt', 0); p.put(imperial ? 'u_ft' : 'u_m', p.num(v, 1, 5, Math.abs(v) < 1000 ? 1 : 0)); break; }
      case 'gforce': p.put('u_g', p.num(st[S.gforce], 0, 4, 1)); break;
      case 'esc_temp': { let c = -99; for (let i = 0; i < 4; i++) c = Math.max(c, st[S.mtemp0 + i]); const hot = c > 110; if (hot && !slow) break; p.put('s_temp', 0, 0, hot ? 2 : 0); p.put(imperial ? 'u_f' : 'u_c', p.num(imperial ? c * 1.8 + 32 : c, 1, 3, 0, 0, hot ? 2 : 0)); break; }
      case 'motor_rpm':
        // Laid out like the quad seen from above, in hundreds of rpm.
        for (const [i, col, row] of [[3, 0, 0], [1, 4, 0], [2, 0, 1], [0, 4, 1]]) p.num(Math.min(999, Math.abs(st[S.rpm0 + i]) / 100), col, 3, 0, row);
        p.put('u_x100', 7, 1);
        break;
      case 'craft_name': p.text(upper(ex.craftName).slice(0, 16), 0); break;
      case 'crosshair': p.put('s_x0', 0); p.put('s_x1', 1); p.put('s_x2', 2); break;
      case 'horizon': horizon(p, st, x, y, info.w * cw, info.h * ch); break;
      case 'heading': compass(p, st, x + (info.w * cw) / 2, y); break;
      case 'home_arrow': {
        const a = ((Math.round(ex.homeBearing / 22.5) % 16) + 16) % 16;
        p.put(ex.homeDistance < 3 ? 's_home' : `s_arrow${a}`, 0);
        const v = Math.round(ex.homeDistance * (imperial ? 3.28084 : 1)), w = Math.max(1, String(v).length);
        p.moveTo(Math.round(x + cw / 2 - ((w + 1) * cw) / 2), y);
        p.put(imperial ? 'u_ft' : 'u_m', p.num(v, 0, w, 0, 1), 1);
        break;
      }
      case 'warnings': warnings(p, st, ex, m, time, x + (info.w * cw) / 2, y, level, all); break;
      case 'pid_debug':
        ['P', 'I', 'D', 'F'].forEach((c, i) => p.put(c, 7 + i * 4, 0));
        ['ROL', 'PIT', 'YAW'].forEach((c, r) => { p.text(c, 0, r + 1); for (let i = 0; i < 4; i++) p.num(Math.max(-999, Math.min(999, st[S.pid_p_roll + i * 3 + r])), 4 + i * 4, 4, 0, r + 1); });
        break;
    }
  }
  if (s.sticks && ex.sticks) sticks(p, s.sticks_mode, ex.sticks);
}

const upper = (s: string): string => s.toLocaleUpperCase(lang.value === 'tr' ? 'tr' : 'en');

function warnings(p: Painter, st: Float32Array, ex: OsdExtra, m: Memory, time: number, cx: number, y: number, level: number, preview: boolean): void {
  const armed = st[S.armed] > 0.5, since = time - m.since;
  let text: string | null = null, tint = 0, blink = false;
  const block = Math.round(st[S.arm_block]);
  if (preview) text = tOsd(WARN.low); else if (ex.linkQuality <= 0) { text = tOsd(WARN.rxLoss); tint = 2; blink = true; } else if (st[S.turtle] > 0.5) { text = tOsd(WARN.turtle); tint = 1; blink = true; } else if (armed && since < 1.2) text = tOsd(WARN.armed);
  else if (!armed && ex.armBlock) { text = upper(ex.armBlock); tint = 1; blink = true; } else if (!armed && WARN.block[block]) { text = tOsd(WARN.block[block]!); tint = 1; blink = true; } else if (!armed && since < 2 && m.since > 0) text = tOsd(WARN.disarmed);
  else if (armed && level === 2) { text = tOsd(WARN.land); tint = 2; blink = true; } else if (armed && level === 1) { text = tOsd(WARN.low); tint = 1; blink = true; } else if (armed && Math.max(st[S.mtemp0], st[S.mtemp1], st[S.mtemp2], st[S.mtemp3]) > 140) { text = tOsd(WARN.over); tint = 2; blink = true; } else if (ex.signal <= 0) { text = tOsd(WARN.noVideo); tint = 2; } else if (ex.launch) text = `${tOsd(WARN.launch)} ${Math.round((ex.sticks?.throttle ?? st[S.fc_throttle]) * 100)}`;
  else if (armed && since < 6 && Math.min(st[S.phealth0], st[S.phealth1], st[S.phealth2], st[S.phealth3]) < 0.7) { text = tOsd(WARN.prop); tint = 1; }
  // A new warning starts in its visible phase, otherwise a short one could be missed.
  if (text !== m.warned) { m.warned = text ?? ''; m.warnedAt = time; }
  const line = (s: string, row: number, c: number): void => { const chars = [...s]; p.moveTo(Math.round(cx - (chars.length * p.grid.cw) / 2), y); p.text(s, 0, row, c); };
  if (ex.message) line(upper(ex.message), -1, 0);
  if (text && (!blink || (time - m.warnedAt) % 0.5 < 0.33)) line(text, 0, tint);
}

/** Smooth horizon line with a gap for the crosshair and pitch marks every 10 degrees. */
function horizon(p: Painter, st: Float32Array, x: number, y: number, w: number, h: number): void {
  const { cw } = p.grid, l = p.list;
  // Quantised, so that sensor noise in hover does not redraw the canvas.
  const roll = (Math.round(st[S.att_roll] * 2) / 2) * (Math.PI / 180), pitch = Math.round(st[S.att_pitch] * 4) / 4;
  const cx = x + w / 2, cy = y + h / 2, perDeg = h / 44, cos = Math.cos(roll), sin = Math.sin(roll);
  // Nose down (+) moves the horizon up, a roll to the right turns it to the left.
  for (let mark = Math.ceil((-22 - pitch) / 10) * 10; mark <= 22 - pitch; mark += 10) {
    const off = -(mark + pitch) * perDeg, main = mark === 0;
    const from = cw * (main ? 2.2 : 3.2), to = main ? w / 2 : cw * 4.4;
    for (const side of [-1, 1]) l.line(cx + side * from * cos + off * sin, cy - side * from * sin + off * cos, cx + side * to * cos + off * sin, cy - side * to * sin + off * cos, main ? 1 : 0.6);
  }
  l.line(x - cw * 0.9, cy, x - cw * 0.1, cy, 1);
  l.line(x + w + cw * 0.1, cy, x + w + cw * 0.9, cy, 1);
}

/** Compass tape: letters and ticks slide past a marker above the heading. */
function compass(p: Painter, st: Float32Array, cx: number, y: number): void {
  const { cw, ch } = p.grid, wide = 5.5 * cw, perDeg = (cw * 3) / 45;
  const yaw = Math.round((((st[S.att_yaw] % 360) + 360) % 360) * 2) / 2;
  for (let a = -90; a < 450; a += 15) {
    const dx = (a - yaw) * perDeg;
    if (Math.abs(dx) > wide) continue;
    const d = (a + 360) % 360;
    if (d % 45 === 0) {
      const name = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][d / 45];
      p.moveTo(Math.round(cx + dx - (name.length * cw) / 2), Math.round(y));
      p.text(name, 0);
    } else p.list.line(Math.round(cx + dx), y + ch * 0.42, Math.round(cx + dx), y + ch * 0.64, 0.7);
  }
  p.list.line(Math.round(cx), y + ch * 0.95, Math.round(cx), y + ch * 1.12, 1);
  p.moveTo(Math.round(cx - cw * 1.5), Math.round(y + ch));
  p.num(Math.round(yaw) % 360, 0, 3, 0, 0, 0, '0');
}

const MODE_AXES = { 1: ['yaw', 'pitch', 'roll', 'throttle'], 2: ['yaw', 'throttle', 'roll', 'pitch'], 3: ['roll', 'pitch', 'yaw', 'throttle'], 4: ['roll', 'throttle', 'yaw', 'pitch'] } as const;
function sticks(p: Painter, mode: 1 | 2 | 3 | 4, v: Sticks): void {
  // Not scaled with the text, else they would meet the numbers in the corners.
  const { unit, x0, w, h } = p.grid, size = unit * 5.4;
  MODE_AXES[mode].forEach((_, i, axes) => {
    if (i % 2) return;
    const val = (a: (typeof axes)[number]): number => (a === 'throttle' ? v.throttle * 2 - 1 : v[a]);
    const cx = Math.round(x0 + w / 2 + (i === 0 ? -8.5 : 8.5) * unit), cy = Math.round(h - 4.05 * unit);
    p.list.box(cx, cy, size / 2, Math.round(val(axes[i]) * 40) / 40, Math.round(val(axes[i + 1]) * 40) / 40);
  });
}

function render(g: CanvasRenderingContext2D, list: List, font: Font): void {
  const { a } = list, w = Math.max(1, font.cw / 12);
  const stroke = (width: number, color: string): void => { g.lineWidth = width; g.strokeStyle = color; };
  let i = 0;
  g.lineCap = font.name === 'digital' ? 'round' : 'butt';
  while (i < list.n) {
    const op = a[i++];
    if (op === GLYPH_OP) { font.draw(g, a[i], a[i + 1], a[i + 2], a[i + 3]); i += 4; } else if (op === LINE_OP) {
      const heavy = a[i + 4];
      for (const [d, c] of [[w * 4 * heavy + w * 0.2, 'rgba(0,0,0,0.75)'], [w * 2 * heavy, '#fff']] as const) { stroke(d, c); g.beginPath(); g.moveTo(a[i], a[i + 1]); g.lineTo(a[i + 2], a[i + 3]); g.stroke(); }
      i += 5;
    } else if (op === BOX_OP) {
      const cx = a[i], cy = a[i + 1], r = a[i + 2], x = cx + a[i + 3] * r * 0.86, y = cy - a[i + 4] * r * 0.86;
      for (const [d, c] of [[w * 3.4, 'rgba(0,0,0,0.6)'], [w * 1.2, 'rgba(255,255,255,0.75)']] as const) {
        stroke(d, c);
        g.beginPath(); g.rect(cx - r, cy - r, r * 2, r * 2);
        g.moveTo(cx - r * 0.86, cy); g.lineTo(cx + r * 0.86, cy); g.moveTo(cx, cy - r * 0.86); g.lineTo(cx, cy + r * 0.86);
        g.stroke();
      }
      g.beginPath(); g.arc(x, y, r * 0.17 + w, 0, Math.PI * 2); g.fillStyle = 'rgba(0,0,0,0.85)'; g.fill();
      g.beginPath(); g.arc(x, y, r * 0.17, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill();
      i += 5;
    }
  }
}

export class Osd {
  private readonly g: CanvasRenderingContext2D;
  private s: OsdSettings;
  private front = new List();
  private back = new List();
  private memory = fresh();
  private next = 0;
  private dirty = true;
  private grid!: Grid;
  private readonly off: () => void;

  /** The canvas should lie over the picture and may be sized by CSS; its pixels follow in resize(). */
  constructor(private readonly canvas: HTMLCanvasElement, s: OsdSettings) {
    this.g = canvas.getContext('2d')!;
    this.s = s;
    this.resize();
    this.off = bus.on('settings', (all) => this.applySettings(all.osd));
  }
  applySettings(s: OsdSettings): void {
    if (s === this.s) return;
    this.s = s;
    this.resize();
  }
  /** After a change of the canvas size in CSS pixels or of the device pixel ratio. */
  resize(): void {
    const c = this.canvas, dpr = Math.min(3, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round((c.clientWidth || c.width) * dpr)), h = Math.max(1, Math.round((c.clientHeight || c.height) * dpr));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    this.grid = gridFor(w, h, this.s.scale);
    this.dirty = true;
  }
  /** New flight: timers and the detected number of cells start over. */
  reset(): void { this.memory = fresh(); this.dirty = true; }

  /** Call every frame. `now` in seconds is only for tests and recordings. */
  draw(state: Float32Array, extra: OsdExtra, now = performance.now() / 1000): void {
    if (now < this.next && now > this.next - 1 && !this.dirty) return;
    this.next = now + 1 / FPS - 0.004;
    const list = this.back;
    list.n = 0;
    compose(new Painter(list, this.grid, this.s.font === 'digital'), this.s, state, extra, this.memory, now, false);
    if (!this.dirty && list.same(this.front)) return;
    this.dirty = false;
    this.back = this.front;
    this.front = list;
    this.g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    render(this.g, list, fontFor(this.s.font, this.grid.cw, this.grid.ch));
  }
  clear(): void { this.g.clearRect(0, 0, this.canvas.width, this.canvas.height); this.dirty = true; }
  dispose(): void { this.off(); this.clear(); }
}

// ───────────────────────── Preview for the layout editor

export interface OsdBox { id: string; on: boolean; /** CSS pixels inside the canvas */ x: number; y: number; w: number; h: number }
export interface OsdPreview {
  /** One per element, also for the ones that are off when `all` is set. */
  boxes: OsdBox[];
  /** One character in CSS pixels: a drag of dx pixels moves an element by dx / cell.w columns. */
  cell: { w: number; h: number };
}

/** Plausible flight values for previews. */
export function sampleState(): Float32Array {
  const s = new Float32Array(STATE_COUNT);
  s[S.vbat] = 23.1; s[S.ibat] = 34.6; s[S.mah] = 412; s[S.soc] = 0.68; s[S.armed] = 1; s[S.vx] = 14; s[S.vz] = -19.4; s[S.agl] = 12.4; s[S.gforce] = 1.8; s[S.fc_throttle] = 0.46; s[S.qw] = 1;
  s[S.att_roll] = -14; s[S.att_pitch] = 6; s[S.att_yaw] = 38;
  s.set([17400, 18100, 17250, 18350], S.rpm0); s.set([48, 52, 47, 50], S.mtemp0); s.fill(1, S.phealth0, S.phealth0 + 4);
  s.set([24, -31, 8, 12, 46, -19, -18, 22, 0, 35, -28, 6], S.pid_p_roll);
  return s;
}
/** What stands for the craft name: the pilot, once there is a real name, otherwise the drone. */
export const osdName = (pilot: string, drone: string): string => (pilot.trim() && pilot !== 'Pilot' ? pilot.trim() : drone);
export const sampleExtra = (craftName = 'AIRMODE'): OsdExtra => ({ signal: 0.92, linkQuality: 99, rssiDbm: -61, flightTime: 83, craftName, homeDistance: 86, homeBearing: -120, cells: 6, sticks: { roll: 0.35, pitch: 0.5, yaw: -0.15, throttle: 0.46 } });

/** Cells an element covers, top left corner included. */
export function elementRect(e: OsdElement): { x: number; y: number; w: number; h: number } {
  const i = INFO.get(e.id) ?? { w: 1, h: 1, centered: false };
  return { x: i.centered ? e.x - (i.w - 1) / 2 : e.x, y: i.centered ? e.y - (i.h - 1) / 2 : e.y, w: i.w, h: i.h };
}

/**
 * Draws the layout with sample values and returns the boxes for picking and dragging.
 * `all` also shows the elements that are off, faded. `grid` draws the character grid.
 */
export function drawPreview(canvas: HTMLCanvasElement, s: OsdSettings, o: { all?: boolean; grid?: boolean; selected?: string | null; state?: Float32Array; extra?: OsdExtra } = {}): OsdPreview {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round((canvas.clientWidth || canvas.width) * dpr)), h = Math.max(1, Math.round((canvas.clientHeight || canvas.height) * dpr));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const g = canvas.getContext('2d')!, grid = gridFor(w, h, s.scale), font = fontFor(s.font, grid.cw, grid.ch);
  const state = o.state ?? sampleState(), extra = o.extra ?? sampleExtra();
  g.clearRect(0, 0, w, h);
  if (o.grid) {
    g.strokeStyle = 'rgba(255,255,255,0.09)';
    g.lineWidth = 1;
    g.beginPath();
    for (let c = 0; c <= OSD_COLS; c++) { const x = Math.round(grid.x0 + (c / OSD_COLS) * grid.w) + 0.5; g.moveTo(x, 0); g.lineTo(x, h); }
    for (let r = 0; r <= OSD_ROWS; r++) { const y = Math.round((r / OSD_ROWS) * h) + 0.5; g.moveTo(grid.x0, y); g.lineTo(grid.x0 + grid.w, y); }
    g.stroke();
  }
  const boxes: OsdBox[] = [];
  for (const e of s.elements) {
    const r = INFO.get(e.id);
    if (!r) continue;
    const [x, y] = locate(grid, e, r);
    if (e.on || o.all) {
      const list = new List();
      compose(new Painter(list, grid, s.font === 'digital'), { ...s, sticks: false, elements: [e] }, state, extra, fresh(), 0, true);
      g.globalAlpha = e.on ? 1 : 0.3;
      render(g, list, font);
      g.globalAlpha = 1;
      if (o.selected === e.id) { g.strokeStyle = '#ffb02e'; g.lineWidth = Math.max(1, dpr * 1.5); g.strokeRect(x - 3, y - 1, r.w * grid.cw + 6, r.h * grid.ch + 2); }
    }
    boxes.push({ id: e.id, on: e.on, x: x / dpr, y: y / dpr, w: (r.w * grid.cw) / dpr, h: (r.h * grid.ch) / dpr });
  }
  if (s.sticks && extra.sticks) { const list = new List(); sticks(new Painter(list, grid, false), s.sticks_mode, extra.sticks); render(g, list, font); }
  return { boxes, cell: { w: grid.cw / dpr, h: grid.ch / dpr } };
}
