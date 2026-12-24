import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import type { DroneConfig, Recording } from '../src/core/types';
import { S, STATE_COUNT } from '../src/sim/gen';
import { Playback, Recorder, REC_STRIDE, decodeRecording, encodeRecording, makePose } from '../src/game/recording';

const drone = { id: 'd', name: 'd', parts: {} } as unknown as DroneConfig;
const R = 12;
const w = 2.4; // rad/s, a fast corner with 7 g
const roll = 9; // rad/s
const pos = (t: number) => new Vector3(R * Math.cos(w * t), 3 + Math.sin(t), R * Math.sin(w * t));
const vel = (t: number) => new Vector3(-R * w * Math.sin(w * t), Math.cos(t), R * w * Math.cos(w * t));
const att = (t: number) => new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -w * t).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), roll * t));

function record(seconds: number, dts: () => number): Recording {
  const rec = new Recorder(1);
  const s = new Float32Array(STATE_COUNT);
  const put = (t: number) => {
    s.set(pos(t).toArray(), S.px); s.set(att(t).toArray(), S.qx); s.set(vel(t).toArray(), S.vx);
  };
  put(0);
  rec.add(0, s, [0, 0, 0, 0.3]);
  let t = 0;
  while (t < seconds) { const dt = dts(); t += dt; put(t); rec.add(dt, s, [Math.sin(t), 0, 0, 0.3]); }
  return rec.finish({ drone, map: 'm', course: 'c', time: 12.34 });
}
const angle = (a: Quaternion, b: Quaternion) => (2 * Math.acos(Math.min(1, Math.abs(a.dot(b)))) * 180) / Math.PI;

describe('recording', () => {
  it('samples at 50 Hz from irregular frames and interpolates back to millimetres', () => {
    let k = 0;
    const r = record(6, () => [1 / 60, 1 / 58, 1 / 25, 1 / 144][k++ % 4]);
    const p = new Playback(r.data);
    expect(p.end).toBeGreaterThan(5.9);
    for (let i = 0; i < p.count - 1; i++) expect(r.data[(i + 1) * REC_STRIDE] - r.data[i * REC_STRIDE]).toBeCloseTo(0.02, 5);
    const pose = makePose();
    let worst = 0;
    let turn = 0;
    let speed = 0;
    for (let t = 0.1; t < 5.8; t += 0.0037) {
      p.sample(t, pose);
      worst = Math.max(worst, pose.pos.distanceTo(pos(t)));
      turn = Math.max(turn, angle(pose.quat, att(t)));
      speed = Math.max(speed, pose.vel.distanceTo(vel(t)));
    }
    expect(worst).toBeLessThan(0.004);
    expect(turn).toBeLessThan(0.7);
    expect(speed).toBeLessThan(0.6);
    p.sample(3, pose);
    expect(pose.omega.length()).toBeGreaterThan(8);
    expect(pose.throttle).toBeCloseTo(0.3, 5);
  });

  it('does not smear a reset', () => {
    const rec = new Recorder(2);
    const s = new Float32Array(STATE_COUNT);
    s[S.qw] = 1;
    for (let i = 0; i < 30; i++) { s[S.px] = 100 + i * 0.2; s[S.vx] = 12; rec.add(1 / 60, s, [0, 0, 0, 0]); }
    rec.cut();
    for (let i = 0; i < 30; i++) { s[S.px] = 0; s[S.vx] = 0; rec.add(1 / 60, s, [0, 0, 0, 0]); }
    const p = new Playback(rec.view());
    const pose = makePose();
    for (let t = 0; t < p.end; t += 0.001) { p.sample(t, pose); expect(pose.pos.x < 0.01 || pose.pos.x >= 99.9).toBe(true); }
  });

  it('rewinds and goes on', () => {
    const rec = new Recorder(2);
    const s = new Float32Array(STATE_COUNT);
    s[S.qw] = 1;
    for (let i = 0; i <= 240; i++) { s[S.px] = i / 60; s[S.vx] = 1; rec.add(1 / 60, s, [0, 0, 0, 0]); }
    const back = rec.now - 2;
    rec.truncate(back);
    expect(rec.now).toBeCloseTo(back, 6);
    for (let i = 0; i <= 60; i++) { s[S.px] = 2 + i / 60; rec.add(1 / 60, s, [0, 0, 0, 0]); }
    const v = rec.view();
    for (let i = REC_STRIDE; i < v.length; i += REC_STRIDE) expect(v[i]).toBeGreaterThan(v[i - REC_STRIDE]);
  });

  it('keeps the latest part of very long flights and never stops', () => {
    const rec = new Recorder(1, 50);
    const s = new Float32Array(STATE_COUNT);
    s[S.qw] = 1;
    for (let i = 0; i < 50 * 60 * 21; i++) rec.add(0.02, s, [0, 0, 0, 0]);
    expect(rec.duration).toBeGreaterThan(14 * 60);
    expect(rec.now).toBeGreaterThan(20.9 * 60);
  });

  it('survives the file format and is small', () => {
    const r = record(30, () => 1 / 60);
    const file = encodeRecording(r);
    const back = decodeRecording(file);
    expect(back.map).toBe('m');
    expect(back.time).toBe(12.34);
    expect(back.data.length).toBe(r.data.length);
    const a = new Playback(r.data);
    const b = new Playback(back.data);
    const pa = makePose();
    const pb = makePose();
    for (let t = 0; t < 29; t += 0.13) {
      a.sample(t, pa); b.sample(t, pb);
      expect(pa.pos.distanceTo(pb.pos)).toBeLessThan(0.002);
      expect(angle(pa.quat, pb.quat)).toBeLessThan(0.05);
    }
    expect(file.length / 30).toBeLessThan(1500);
    console.log('bytes per second', Math.round(file.length / 30));
  });

  it('refuses foreign and damaged files', () => {
    expect(() => decodeRecording(new Uint8Array([1, 2, 3]))).toThrow();
    const f = encodeRecording(record(2, () => 1 / 60));
    expect(() => decodeRecording(f.slice(0, f.length - 60))).toThrow();
  });
});
