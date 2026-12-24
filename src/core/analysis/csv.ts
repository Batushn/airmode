// Reads and writes the CSV files of blackbox_decode (betaflight/blackbox-tools). Files exported by Blackbox Explorer work as well.
//
// Conventions of a real log that differ from ours: Betaflight counts yaw to the left as positive, motors are DShot values 48..2047,
// eRPM is electrical rpm / 100, setpoint[3] is throttle * 1000. The accelerometer is x forward, y left, z up.
import type { L10n } from '../types';
import { AXES, logId, snapRate, type Channel, type FlightLog } from './log';

const COMMA = 44, LF = 10, CR = 13, SPACE = 32, QUOTE = 34;

export class CsvError extends Error { constructor(readonly text: L10n) { super(text.en); } }

function splitLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (const c of line) {
    if (c === '"') quoted = !quoted;
    else if (c === ',' && !quoted) { out.push(cur.trim()); cur = ''; } else cur += c;
  }
  out.push(cur.trim());
  return out;
}

const field = (raw: string): { name: string; unit: string } => {
  const m = /^(.*?)\s*(?:\(([^)]*)\))?$/.exec(raw.trim())!;
  return { name: m[1], unit: (m[2] ?? '').toLowerCase() };
};

/** `key,value` lines: written by Blackbox Explorer above the table and by `blackbox_decode --save-headers` into a second file. */
export function parseHeaders(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const f = splitLine(line);
    if (f.length < 2) continue;
    // Unquoted lists such as rollPID,45,80,40 stay together.
    out[f[0].toLowerCase()] = f.slice(1).join(',');
  }
  return out;
}

const CHANNELS: Record<string, Channel> = { 'vbatLatest': 'vbat', 'amperageLatest': 'ibat', 'setpoint[3]': 'throttle', 'accSmooth[0]': 'acc_z', 'accSmooth[1]': 'acc_x', 'accSmooth[2]': 'acc_y' };
AXES.forEach((a, i) => {
  CHANNELS[`axisP[${i}]`] = `p_${a}` as Channel;
  CHANNELS[`axisI[${i}]`] = `i_${a}` as Channel;
  CHANNELS[`axisD[${i}]`] = `d_${a}` as Channel;
  CHANNELS[`axisF[${i}]`] = `f_${a}` as Channel;
  CHANNELS[`setpoint[${i}]`] = `sp_${a}` as Channel;
  CHANNELS[`gyroADC[${i}]`] = `gyro_${a}` as Channel;
  CHANNELS[`gyroUnfilt[${i}]`] = `gyro_raw_${a}` as Channel;
  CHANNELS[`rcCommand[${i}]`] = `rc_${a}` as Channel;
});
CHANNELS['rcCommand[3]'] = 'rc_throttle';
for (let m = 0; m < 4; m++) { CHANNELS[`motor[${m}]`] = `m${m}` as Channel; CHANNELS[`eRPM[${m}]`] = `rpm${m}` as Channel; }

const median = (x: ArrayLike<number>, step = 1): number => {
  const s: number[] = [];
  for (let i = 0; i < x.length; i += step) if (Number.isFinite(x[i])) s.push(x[i]);
  s.sort((a, b) => a - b);
  return s.length ? s[s.length >> 1] : NaN;
};
const range = (x: ArrayLike<number>): [number, number] => { let a = Infinity; let b = -Infinity; for (let i = 0; i < x.length; i++) { const v = x[i]; if (v < a) a = v; if (v > b) b = v; } return [a, b]; };

function correlation(a: Float32Array, b: Float32Array): number {
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i += 3) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i]; }
  return aa > 0 && bb > 0 ? ab / Math.sqrt(aa * bb) : 0;
}

export function parseCsv(bytes: Uint8Array, name: string, extra: Record<string, string> = {}): FlightLog {
  if (bytes[0] === 0x48 && bytes[1] === 0x20 && bytes[2] === 0x50) {
    // "H Product:Blackbox flight data recorder": the raw binary
    throw new CsvError({ en: 'This is a raw blackbox file. Run "blackbox_decode file.bbl" first and open the CSV it writes.', tr: 'Bu ham bir blackbox dosyası. Önce "blackbox_decode dosya.bbl" çalıştır, sonra yazdığı CSV dosyasını aç.' });
  }
  const dec = new TextDecoder();
  const headers: Record<string, string> = {};
  let pos = bytes[0] === 0xef ? 3 : 0;
  let cols: { name: string; unit: string }[] | null = null;
  for (let line = 0; line < 2000 && pos < bytes.length && !cols; line++) {
    let end = bytes.indexOf(LF, pos);
    if (end < 0) end = bytes.length;
    const text = dec.decode(bytes.subarray(pos, end)).replace(/\r$/, '');
    pos = end + 1;
    const f = splitLine(text);
    const found = f.map(field);
    if (found.some((c) => c.name === 'time') && found.some((c) => c.name === 'gyroADC[0]')) cols = found;
    else if (f.length > 1) headers[f[0].toLowerCase()] = f.slice(1).join(',');
  }
  if (!cols) throw new CsvError({ en: 'No blackbox table found. The file needs a line with the column names "time" and "gyroADC[0]", as written by blackbox_decode.', tr: 'Blackbox tablosu bulunamadı. Dosyada blackbox_decode çıktısındaki gibi "time" ve "gyroADC[0]" sütun adlarını içeren bir satır olmalı.' });
  Object.assign(headers, extra);

  let rows = 1;
  for (let i = bytes.indexOf(LF, pos); i >= 0; i = bytes.indexOf(LF, i + 1)) rows++;
  const time = new Float64Array(rows);
  const timeCol = cols.findIndex((c) => c.name === 'time');
  const data: (Float32Array | null)[] = cols.map((c) => (CHANNELS[c.name] || /^debug\[[0-2]\]$/.test(c.name) ? new Float32Array(rows) : null));
  const n = readRows(bytes, pos, time, timeCol, data);
  if (n < 200) throw new CsvError({ en: 'The file has too few samples to analyse.', tr: 'Dosyada analiz için yeterli örnek yok.' });

  // Gaps come from dropped frames, the rate is the usual distance between two of them.
  const unit = cols[timeCol].unit === 's' ? 1 : cols[timeCol].unit === 'ms' ? 1e-3 : 1e-6;
  const gaps = new Float64Array(Math.min(n - 1, 20001));
  for (let i = 0; i < gaps.length; i++) gaps[i] = time[i + 1] - time[i];
  const mid = median(gaps) * unit;
  let near = 0;
  let sum = 0;
  for (let i = 0; i < gaps.length; i++) { const d = gaps[i] * unit; if (Math.abs(d / mid - 1) < 0.35) { sum += d; near++; } }
  const hz = snapRate(near / sum);
  const span = (time[n - 1] - time[0]) * unit;
  const count = Math.floor(span * hz) + 1;
  let lost = 0;
  for (let i = 1; i < n; i++) { const d = (time[i] - time[i - 1]) * unit * hz; if (d > 1.7) lost += d - 1; }

  const notes: L10n[] = [];
  const raw: Record<string, Float32Array> = {};
  const units: Record<string, string> = {};
  cols.forEach((c, k) => {
    const x = data[k];
    if (!x) return;
    const out = new Float32Array(count);
    for (let i = 0, j = 0; i < count; i++) {
      const t = time[0] + i / hz / unit;
      while (j < n - 2 && time[j + 1] <= t) j++;
      const w = Math.max(0, Math.min(1, (t - time[j]) / (time[j + 1] - time[j])));
      out[i] = x[j] + (x[j + 1] - x[j]) * w;
    }
    raw[c.name] = out;
    units[c.name] = c.unit;
  });
  if (lost / count > 0.002) {
    const p = ((lost / count) * 100).toFixed(1);
    notes.push({ en: `${p} % of the frames are missing in this log and were filled in. Noise above a few hundred Hz is less exact.`, tr: `Bu logda karelerin %${p.replace('.', ',')} kadarı eksik, aradaki boşluklar dolduruldu. Birkaç yüz Hz üstündeki gürültü daha az kesin.` });
  }
  const ch: FlightLog['ch'] = {};
  const poles = parseInt(headers.motor_poles ?? '', 10) || 14;
  const scale = (key: string, k: number, offset = 0): void => { const x = raw[key]; if (x) { for (let i = 0; i < x.length; i++) x[i] = (x[i] + offset) * k; ch[CHANNELS[key]] = x; } };

  // blackbox_high_resolution stores ten times finer values
  const fine = headers.blackbox_high_resolution === '1' || (raw['rcCommand[3]'] ? range(raw['rcCommand[3]'])[1] > 2600 : false) ? 0.1 : 1;
  for (let a = 0; a < 3; a++) {
    const s = a === 2 ? -1 : 1;
    scale(`gyroADC[${a}]`, s * fine);
    scale(`gyroUnfilt[${a}]`, s * fine);
    scale(`setpoint[${a}]`, s * fine);
    scale(`rcCommand[${a}]`, (s * fine) / 500);
    for (const p of 'PIDF') scale(`axis${p}[${a}]`, s);
  }
  scale('rcCommand[3]', fine / 1000, -1000 / fine);
  scale('setpoint[3]', 1e-3);
  if (!ch.throttle && ch.rc_throttle) ch.throttle = ch.rc_throttle;

  if (raw['motor[0]']) {
    const top = Math.max(...[0, 1, 2, 3].map((m) => (raw[`motor[${m}]`] ? range(raw[`motor[${m}]`])[1] : 0)));
    const out = headers.motoroutput?.split(',').map(Number);
    const dshot = (out?.[1] ?? 0) > 2000 || top > 2000 || median(raw['motor[0]'], 7) < 900;
    for (let m = 0; m < 4; m++) {
      const x = raw[`motor[${m}]`];
      if (!x) continue;
      for (let i = 0; i < x.length; i++) x[i] = dshot ? (x[i] < 48 ? 0 : (x[i] - 48) / 1999) : Math.max(0, (x[i] - 1000) / 1000);
      ch[`m${m}` as Channel] = x;
    }
  }
  for (let m = 0; m < 4; m++) scale(`eRPM[${m}]`, units[`eRPM[${m}]`] === 'rpm' ? 1 : 200 / poles);
  if (raw.vbatLatest) scale('vbatLatest', units.vbatLatest === 'v' ? 1 : units.vbatLatest === 'mv' ? 1e-3 : median(raw.vbatLatest, 7) > 100 ? 0.01 : 1);
  if (raw.amperageLatest) scale('amperageLatest', units.amperageLatest === 'a' ? 1 : units.amperageLatest === 'ma' ? 1e-3 : 0.01);
  if (raw['accSmooth[2]'] && raw['accSmooth[0]'] && raw['accSmooth[1]']) {
    const u = units['accSmooth[2]'];
    let g = u === 'g' ? 1 : u.startsWith('m/s') ? 9.80665 : parseFloat(headers.acc_1g ?? '');
    if (!(g > 0)) {
      // The usual sensor ranges are 2048 and 4096 counts per g. In flight the average is close to 1 g.
      const x = raw['accSmooth[0]'], y = raw['accSmooth[1]'], z = raw['accSmooth[2]'];
      const m = median(z.map((v, i) => Math.hypot(v, x[i], y[i])), 7);
      g = m > 2900 ? 4096 : m > 1100 ? 2048 : 512;
    }
    scale('accSmooth[0]', -1 / g);
    scale('accSmooth[1]', -1 / g);
    scale('accSmooth[2]', 1 / g);
  }

  if (!ch.gyro_raw_roll) {
    // Before gyroUnfilt existed the raw gyro was logged through debug_mode GYRO_SCALED.
    const d = [0, 1, 2].map((a) => raw[`debug[${a}]`]);
    if (d.every((x, a) => { const g = ch[`gyro_${AXES[a]}` as Channel]; return x && g && Math.abs(correlation(a === 2 ? x.map((v) => -v) : x, g)) > 0.6; })) {
      d.forEach((x, a) => { const s = a === 2 ? -fine : fine; for (let i = 0; i < x.length; i++) x[i] *= s; ch[`gyro_raw_${AXES[a]}` as Channel] = x; });
      notes.push({ en: 'The unfiltered gyro was read from the debug columns.', tr: 'Filtresiz gyro debug sütunlarından okundu.' });
    } else notes.push({ en: 'No unfiltered gyro in this log: filter delay and raw noise are not shown.', tr: 'Bu logda filtresiz gyro yok: filtre gecikmesi ve ham gürültü gösterilmiyor.' });
  }
  if (!ch.rpm0) notes.push({ en: 'No motor rpm in this log (bidirectional DShot was off): the rpm overlay is hidden.', tr: 'Bu logda motor devri yok (bidirectional DShot kapalıymış): devir çizgileri gizli.' });
  if (!ch.sp_roll) {
    if (!ch.rc_roll) throw new CsvError({ en: 'The log has neither setpoint nor rcCommand columns.', tr: 'Logda setpoint ve rcCommand sütunları yok.' });
    notes.push({ en: 'No setpoint in this log: step response and tuning advice need it.', tr: 'Bu logda setpoint yok: adım tepkisi ve ayar önerileri için gerekli.' });
  }
  return {
    id: logId(), name, source: 'csv', hz, n: count, ch, markers: [],
    meta: { firmware: headers['firmware revision'], craft: headers['craft name'], date: headers['log start datetime'], motorPoles: poles, headers, notes },
  };
}

/** Parses numeric rows into the wanted columns. Words such as flight mode flags are skipped. Returns the number of good rows. */
function readRows(b: Uint8Array, start: number, time: Float64Array, timeCol: number, data: (Float32Array | null)[]): number {
  let i = start;
  let row = 0;
  const cols = data.length;
  const N = b.length;
  while (i < N) {
    let ok = true;
    let t = NaN;
    let c = 0;
    for (; ; c++) {
      while (b[i] === SPACE || b[i] === QUOTE) i++;
      let v = 0;
      let neg = false;
      let digits = 0;
      const want = c === timeCol || (c < cols && data[c] !== null);
      if (want) {
        if (b[i] === 45) { neg = true; i++; }
        for (let d = b[i] - 48; d >= 0 && d <= 9; d = b[++i] - 48) { v = v * 10 + d; digits++; }
        if (b[i] === 46) { let k = 0.1; i++; for (let d = b[i] - 48; d >= 0 && d <= 9; d = b[++i] - 48) { v += d * k; k *= 0.1; digits++; } }
        if (digits && (b[i] === 101 || b[i] === 69)) { let e = 0; let en = false; i++; if (b[i] === 45) { en = true; i++; } else if (b[i] === 43) i++; for (let d = b[i] - 48; d >= 0 && d <= 9; d = b[++i] - 48) e = e * 10 + d; v *= 10 ** (en ? -e : e); }
        if (neg) v = -v;
        if (c === timeCol) { if (digits) t = v; }
        else data[c]![row] = digits ? v : row ? data[c]![row - 1] : 0;
      }
      while (i < N && b[i] !== COMMA && b[i] !== LF && b[i] !== CR) i++;
      if (i >= N || b[i] !== COMMA) break;
      i++;
    }
    while (i < N && (b[i] === CR || b[i] === LF)) i++;
    // A damaged frame shows as a time that jumps back or far ahead.
    if (!Number.isFinite(t) || (row > 0 && (t <= time[row - 1] || t - time[row - 1] > 3e7))) ok = false;
    if (c < timeCol) ok = false;
    if (ok) time[row++] = t;
  }
  return row;
}

const EXPORT: [column: string, channel: Channel, scale: number, offset: number, digits: number][] = [
  ...[0, 1, 2].flatMap((a) => (['P', 'I', 'D', 'F'] as const).map((p) => [`axis${p}[${a}]`, `${p.toLowerCase()}_${AXES[a]}`, a === 2 ? -1 : 1, 0, 1] as [string, Channel, number, number, number])).sort((x, y) => 'PIDF'.indexOf(x[0][4]) - 'PIDF'.indexOf(y[0][4]) || x[0].localeCompare(y[0])),
  ['rcCommand[0]', 'rc_roll', 500, 0, 0], ['rcCommand[1]', 'rc_pitch', 500, 0, 0], ['rcCommand[2]', 'rc_yaw', -500, 0, 0], ['rcCommand[3]', 'throttle', 1000, 1000, 0],
  ['setpoint[0]', 'sp_roll', 1, 0, 2], ['setpoint[1]', 'sp_pitch', 1, 0, 2], ['setpoint[2]', 'sp_yaw', -1, 0, 2], ['setpoint[3]', 'throttle', 1000, 0, 1],
  ['vbatLatest (V)', 'vbat', 1, 0, 3], ['amperageLatest (A)', 'ibat', 1, 0, 2],
  ['gyroADC[0]', 'gyro_roll', 1, 0, 2], ['gyroADC[1]', 'gyro_pitch', 1, 0, 2], ['gyroADC[2]', 'gyro_yaw', -1, 0, 2],
  ['gyroUnfilt[0]', 'gyro_raw_roll', 1, 0, 2], ['gyroUnfilt[1]', 'gyro_raw_pitch', 1, 0, 2], ['gyroUnfilt[2]', 'gyro_raw_yaw', -1, 0, 2],
  ['motor[0]', 'm0', 0, 0, 0], ['motor[1]', 'm1', 0, 0, 0], ['motor[2]', 'm2', 0, 0, 0], ['motor[3]', 'm3', 0, 0, 0],
  ['eRPM[0]', 'rpm0', 1, 0, 0], ['eRPM[1]', 'rpm1', 1, 0, 0], ['eRPM[2]', 'rpm2', 1, 0, 0], ['eRPM[3]', 'rpm3', 1, 0, 0],
];

/** Text of a log in pieces, ready for `new Blob(parts)`. Columns, names and units follow blackbox_decode. */
export function toCsv(log: FlightLog): string[] {
  const cols = EXPORT.filter(([, c]) => log.ch[c]);
  const parts = [`loopIteration, time (us), ${cols.map(([name]) => name).join(', ')}\n`];
  const denominator = Math.max(1, Math.round(8000 / log.hz));
  const erpm = log.meta.motorPoles / 200;
  const write = cols.map(([name, c, k, off, digits]) => {
    const x = log.ch[c]!;
    if (name.startsWith('motor')) return (i: number) => (x[i] <= 0 ? '0' : String(Math.round(48 + Math.min(1, x[i]) * 1999)));
    if (name.startsWith('eRPM')) return (i: number) => String(Math.round(x[i] * erpm));
    const p = 10 ** digits;
    return (i: number) => String(Math.round((x[i] * k + off) * p) / p + 0);
  });
  const lines: string[] = [];
  for (let i = 0; i < log.n; i++) {
    let s = `${i * denominator}, ${Math.round((i / log.hz) * 1e6)}`;
    for (const w of write) s += `, ${w(i)}`;
    lines.push(s);
    if (lines.length === 4000 || i === log.n - 1) { parts.push(`${lines.join('\n')}\n`); lines.length = 0; }
  }
  return parts;
}
