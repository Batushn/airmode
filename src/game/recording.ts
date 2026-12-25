// Flight recordings: 50 Hz samples, smooth interpolation, compact files, storage.
import { Quaternion, Vector3 } from 'three';
import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';
import type { DroneConfig, Recording } from '../core/types';
import { db } from '../core/db';
import { S } from '../sim/gen';
import { clamp } from './maths';

export const REC_HZ = 50;
export const REC_STRIDE = 12;
/** Longer flights keep the most recent part. */
const MAX_SECONDS = 20 * 60;

export interface Pose { pos: Vector3; quat: Quaternion; vel: Vector3; /** rad/s, world frame */ omega: Vector3; throttle: number; roll: number; pitch: number; yaw: number }
export const makePose = (): Pose => ({ pos: new Vector3(), quat: new Quaternion(), vel: new Vector3(), omega: new Vector3(), throttle: 0, roll: 0, pitch: 0, yaw: 0 });

const qa = new Quaternion();
const qb = new Quaternion();

/** Records at a fixed rate although the frames are irregular: the samples are interpolated between two frames, using the velocities. */
export class Recorder {
  private data: Float32Array;
  private n = 0;
  private due = 0;
  /** Time of the last frame. */
  private t = 0;
  private started = false;
  private readonly prev = new Float32Array(16);
  private readonly cur = new Float32Array(16);

  constructor(seconds = 120, readonly hz = REC_HZ) { this.data = new Float32Array(Math.ceil(seconds * hz) * REC_STRIDE); }

  get length(): number { return this.n; }
  get duration(): number { return this.n > 1 ? this.data[(this.n - 1) * REC_STRIDE] - this.data[0] : 0; }
  get now(): number { return this.t; }

  clear(): void { this.n = 0; this.due = 0; this.t = 0; this.started = false; }
  /** The craft was moved: the next frame starts a new piece, nothing is interpolated across. */
  cut(): void { this.started = false; }

  /** Time went on without a flight. */
  skip(dt: number): void { this.t += dt; this.started = false; }

  /** @param state simulator state after a step of `dt`, @param input input block of that step (roll, pitch, yaw, throttle first) */
  add(dt: number, state: Float32Array, input: ArrayLike<number>): void {
    const c = this.cur;
    for (let i = 0; i < 10; i++) c[i] = state[S.px + i]; // position, quaternion, velocity lie next to each other
    c[10] = input[3]; c[11] = input[0]; c[12] = input[1]; c[13] = input[2];
    const step = 1 / this.hz;
    if (!this.started) {
      this.started = true;
      this.push(this.t, c, c, 1, 0);
      this.due = this.t + step;
      this.prev.set(c);
      return;
    }
    const t0 = this.t;
    this.t += dt;
    while (this.due <= this.t + 1e-9) {
      this.push(this.due, this.prev, c, dt > 0 ? clamp((this.due - t0) / dt, 0, 1) : 1, dt);
      this.due += step;
    }
    this.prev.set(c);
  }

  private push(t: number, a: Float32Array, b: Float32Array, f: number, dt: number): void {
    if ((this.n + 1) * REC_STRIDE > this.data.length) this.grow();
    const d = this.data;
    const o = this.n++ * REC_STRIDE;
    const f2 = f * f;
    const f3 = f2 * f;
    const h1 = 3 * f2 - 2 * f3;
    const h0 = 1 - h1;
    const m0 = (f3 - 2 * f2 + f) * dt;
    const m1 = (f3 - f2) * dt;
    d[o] = t;
    for (let i = 0; i < 3; i++) d[o + 1 + i] = h0 * a[i] + h1 * b[i] + m0 * a[7 + i] + m1 * b[7 + i];
    qa.set(a[3], a[4], a[5], a[6]);
    qb.set(b[3], b[4], b[5], b[6]);
    qa.slerp(qb, f);
    d[o + 4] = qa.x; d[o + 5] = qa.y; d[o + 6] = qa.z; d[o + 7] = qa.w;
    for (let i = 0; i < 4; i++) d[o + 8 + i] = a[10 + i] + (b[10 + i] - a[10 + i]) * f;
  }
  private grow(): void {
    const max = MAX_SECONDS * this.hz * REC_STRIDE;
    if (this.data.length < max) {
      const next = new Float32Array(Math.min(max, this.data.length * 2));
      next.set(this.data);
      this.data = next;
      return;
    }
    const drop = Math.floor(this.n / 4);
    this.data.copyWithin(0, drop * REC_STRIDE, this.n * REC_STRIDE);
    this.n -= drop;
  }

  /** Forgets everything after `t`, used by the rewind. */
  truncate(t: number): void {
    while (this.n > 0 && this.data[(this.n - 1) * REC_STRIDE] > t) this.n--;
    this.t = t;
    this.started = false;
  }
  /** Live view of the samples, valid until the next `add`. */
  view(): Float32Array { return this.data.subarray(0, this.n * REC_STRIDE); }
  /** Copy that starts at time 0. */
  finish(meta: { drone: DroneConfig; map: string; course?: string; time?: number }, from = -Infinity): Recording {
    let first = 0;
    while (first < this.n && this.data[first * REC_STRIDE] < from) first++;
    const data = this.data.slice(first * REC_STRIDE, this.n * REC_STRIDE);
    const t0 = Number.isFinite(from) ? from : (data[0] ?? 0);
    for (let i = 0; i < data.length; i += REC_STRIDE) data[i] -= t0;
    return { version: 1, hz: this.hz, stride: 12, data, drone: structuredClone(meta.drone), map: meta.map, course: meta.course, time: meta.time, date: new Date().toISOString() };
  }
}

/** Smooth playback of samples: cubic Hermite for the position, cubic blend of aligned quaternions for the attitude. */
export class Playback {
  private hint = 0;
  readonly count: number;
  readonly start: number;
  readonly end: number;
  constructor(readonly data: Float32Array) {
    this.count = Math.floor(data.length / REC_STRIDE);
    this.start = this.count ? data[0] : 0;
    this.end = this.count ? data[(this.count - 1) * REC_STRIDE] : 0;
  }
  private find(t: number): number {
    const d = this.data;
    let i = clamp(this.hint, 0, Math.max(0, this.count - 2));
    if (d[i * REC_STRIDE] > t || (i + 2 < this.count && d[(i + 2) * REC_STRIDE] < t)) {
      let lo = 0;
      let hi = this.count - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (d[m * REC_STRIDE] <= t) lo = m; else hi = m; }
      i = lo;
    } else if (i + 2 < this.count && d[(i + 1) * REC_STRIDE] <= t) i++;
    this.hint = i;
    return i;
  }
  /** A reset or respawn lies between sample i and i + 1. */
  private jump(i: number): boolean {
    const d = this.data;
    const a = i * REC_STRIDE;
    const b = a + REC_STRIDE;
    const dt = d[b] - d[a];
    return dt > 0.5 || dt <= 0 || Math.hypot(d[b + 1] - d[a + 1], d[b + 2] - d[a + 2], d[b + 3] - d[a + 3]) > 1 + 120 * dt;
  }

  sample(t: number, out: Pose): Pose {
    const d = this.data;
    if (this.count < 2) {
      if (this.count) { out.pos.set(d[1], d[2], d[3]); out.quat.set(d[4], d[5], d[6], d[7]); }
      out.vel.set(0, 0, 0); out.omega.set(0, 0, 0);
      return out;
    }
    t = clamp(t, this.start, this.end);
    const i = this.find(t);
    const o1 = i * REC_STRIDE;
    const o2 = o1 + REC_STRIDE;
    if (this.jump(i)) {
      const o = t < d[o2] ? o1 : o2;
      out.pos.set(d[o + 1], d[o + 2], d[o + 3]); out.quat.set(d[o + 4], d[o + 5], d[o + 6], d[o + 7]);
      out.vel.set(0, 0, 0); out.omega.set(0, 0, 0);
      out.throttle = d[o + 8]; out.roll = d[o + 9]; out.pitch = d[o + 10]; out.yaw = d[o + 11];
      return out;
    }
    const o0 = i > 0 && !this.jump(i - 1) ? o1 - REC_STRIDE : o1;
    const o3 = i + 2 < this.count && !this.jump(i + 1) ? o2 + REC_STRIDE : o2;
    const h = d[o2] - d[o1];
    const f = (t - d[o1]) / h;
    const f2 = f * f;
    const f3 = f2 * f;
    const h01 = 3 * f2 - 2 * f3;
    const h00 = 1 - h01;
    const h10 = f3 - 2 * f2 + f;
    const h11 = f3 - f2;
    const s1 = h / Math.max(1e-6, d[o2] - d[o0]);
    const s2 = h / Math.max(1e-6, d[o3] - d[o1]);
    const mix = (c: number): number => h00 * d[o1 + c] + h01 * d[o2 + c] + h10 * s1 * (d[o2 + c] - d[o0 + c]) + h11 * s2 * (d[o3 + c] - d[o1 + c]);
    const g01 = (6 * f - 6 * f2) / h;
    const g10 = (3 * f2 - 4 * f + 1) / h;
    const g11 = (3 * f2 - 2 * f) / h;
    const rate = (c: number): number => g01 * (d[o2 + c] - d[o1 + c]) + g10 * s1 * (d[o2 + c] - d[o0 + c]) + g11 * s2 * (d[o3 + c] - d[o1 + c]);
    out.pos.set(mix(1), mix(2), mix(3));
    out.vel.set(rate(1), rate(2), rate(3));

    // q and -q are the same attitude, all four samples have to lie on one side before they are mixed
    const dot = (a: number, b: number): number => d[a + 4] * d[b + 4] + d[a + 5] * d[b + 5] + d[a + 6] * d[b + 6] + d[a + 7] * d[b + 7];
    const g2 = dot(o1, o2) < 0 ? -1 : 1;
    const g0 = dot(o1, o0) < 0 ? -1 : 1;
    const g3 = dot(o2, o3) * g2 < 0 ? -1 : 1;
    const q = (c: number): number => {
      const a = g0 * d[o0 + c];
      const b = d[o1 + c];
      const e = g2 * d[o2 + c];
      return h00 * b + h01 * e + h10 * s1 * (e - a) + h11 * s2 * (g3 * d[o3 + c] - b);
    };
    out.quat.set(q(4), q(5), q(6), q(7)).normalize();
    // turn rate over the interval
    qa.set(d[o1 + 4], d[o1 + 5], d[o1 + 6], d[o1 + 7]);
    qb.set(g2 * d[o2 + 4], g2 * d[o2 + 5], g2 * d[o2 + 6], g2 * d[o2 + 7]).multiply(qa.conjugate());
    const s = Math.hypot(qb.x, qb.y, qb.z);
    const k = s > 1e-9 ? (2 * Math.atan2(s, qb.w)) / (s * h) : 2 / h;
    out.omega.set(qb.x * k, qb.y * k, qb.z * k);
    const lin = (c: number): number => d[o1 + c] + (d[o2 + c] - d[o1 + c]) * f;
    out.throttle = lin(8); out.roll = lin(9); out.pitch = lin(10); out.yaw = lin(11);
    return out;
  }
  /** Copies only the path, for lines on a map: every `step` seconds x, y, z. */
  path(step = 0.1): Float32Array {
    const n = Math.max(2, Math.floor((this.end - this.start) / step) + 1);
    const out = new Float32Array(n * 3);
    const pose = makePose();
    for (let i = 0; i < n; i++) { this.sample(this.start + i * step, pose); out.set([pose.pos.x, pose.pos.y, pose.pos.z], i * 3); }
    return out;
  }
}

// ───────────────────────────── Files

const MAGIC = 'AMRC1\n';
/** Fixed point steps of the columns: time 0.1 ms, position 1 mm, quaternion and sticks 15 bit. */
const SCALE = [1e4, 1e3, 1e3, 1e3, 32767, 32767, 32767, 32767, 16384, 16384, 16384, 16384];

/** `.airmode-run` file. Columns are delta coded, then deflated: about 1 kB per second of flight. */
export function encodeRecording(r: Recording): Uint8Array<ArrayBuffer> {
  const n = Math.floor(r.data.length / REC_STRIDE);
  const data = r.data.slice();
  for (let i = 1; i < n; i++) alignQuat(data, i * REC_STRIDE + 4);
  const bytes: number[] = [];
  for (let c = 0; c < REC_STRIDE; c++) {
    let last = 0;
    let slope = 0;
    for (let i = 0; i < n; i++) {
      const x = Math.round(data[i * REC_STRIDE + c] * SCALE[c]);
      const d = x - last - slope; // second order prediction: flight is smooth
      slope = clamp(x - last, -1e6, 1e6);
      last = x;
      let z = d >= 0 ? d * 2 : -d * 2 - 1;
      while (z > 127) { bytes.push((z % 128) | 128); z = Math.floor(z / 128); }
      bytes.push(z);
    }
  }
  const { data: _data, ...meta } = r;
  const head = strToU8(JSON.stringify({ ...meta, n }));
  const body = new Uint8Array(4 + head.length + bytes.length);
  new DataView(body.buffer).setUint32(0, head.length, true);
  body.set(head, 4);
  body.set(bytes, 4 + head.length);
  const packed = deflateSync(body, { level: 9 });
  const out = new Uint8Array(MAGIC.length + packed.length);
  out.set(strToU8(MAGIC));
  out.set(packed, MAGIC.length);
  return out;
}
/** q and -q are the same attitude: picks the one next to the previous sample, so the columns stay continuous. */
function alignQuat(d: Float32Array, o: number): void {
  const p = o - REC_STRIDE;
  if (d[o] * d[p] + d[o + 1] * d[p + 1] + d[o + 2] * d[p + 2] + d[o + 3] * d[p + 3] < 0) for (let k = 0; k < 4; k++) d[o + k] = -d[o + k];
}

/** Reads a file made by `encodeRecording`. Throws on anything else. */
export function decodeRecording(file: Uint8Array): Recording {
  if (strFromU8(file.subarray(0, MAGIC.length)) !== MAGIC) throw new Error('not an AIRMODE recording');
  const body = inflateSync(file.subarray(MAGIC.length));
  const len = new DataView(body.buffer, body.byteOffset).getUint32(0, true);
  if (len > body.length - 4) throw new Error('damaged recording');
  const head = JSON.parse(strFromU8(body.subarray(4, 4 + len))) as Omit<Recording, 'data'> & { n: number };
  const { n, ...meta } = head;
  if (head.version !== 1 || head.stride !== REC_STRIDE || !(n >= 0) || n * REC_STRIDE > body.length - 4 - len || typeof head.map !== 'string' || !head.drone?.parts) throw new Error('damaged recording');
  const data = new Float32Array(n * REC_STRIDE);
  let at = 4 + len;
  for (let c = 0; c < REC_STRIDE; c++) {
    let last = 0;
    let slope = 0;
    for (let i = 0; i < n; i++) {
      let z = 0;
      let mul = 1;
      for (;;) {
        if (at >= body.length) throw new Error('damaged recording');
        const b = body[at++];
        z += (b & 127) * mul;
        if (b < 128) break;
        mul *= 128;
      }
      const d = z % 2 ? -(z + 1) / 2 : z / 2;
      const x = last + slope + d;
      slope = clamp(x - last, -1e6, 1e6);
      last = x;
      data[i * REC_STRIDE + c] = x / SCALE[c];
    }
  }
  return { ...meta, data };
}

// ───────────────────────────── Storage

export interface StoredRecording { key: string; recording: Recording }
/** Key of the best run on a course. There is one per map and course, whatever the drone. */
export const bestKey = (map: string, course: string): string => `best/${map}/${course}`;
export async function saveRecording(r: Recording, key = `run/${r.date}`): Promise<string> { await db.set('recordings', key, r); return key; }
export const loadRecording = (key: string): Promise<Recording | undefined> => db.get<Recording>('recordings', key);
export const deleteRecording = (key: string): Promise<unknown> => db.delete('recordings', key);
/** Newest first. */
export async function listRecordings(): Promise<StoredRecording[]> {
  const [keys, all] = await Promise.all([db.keys('recordings'), db.all<Recording>('recordings')]);
  return keys.map((k, i) => ({ key: String(k), recording: all[i] })).filter((e) => e.recording?.data?.length).sort((a, b) => (a.recording.date < b.recording.date ? 1 : -1));
}
export const recordingFileName = (r: Recording): string => `${r.map}${r.course ? `-${r.course}` : ''}${r.time ? `-${r.time.toFixed(2)}s` : ''}.airmode-run`;
export async function importRecording(file: Blob): Promise<Recording> { return decodeRecording(new Uint8Array(await file.arrayBuffer())); }
