import { describe, expect, it } from 'vitest';
import { Box3, Quaternion, Vector3 } from 'three';
import { CameraRig, TvDirector, diagonalFov, verticalFov, type CameraMode, type Subject } from '../src/game/cameras';
import { FrameClock, FramePace } from '../src/game/clock';
import { Tracker, levelLook } from '../src/game/maths';
import { Playback, REC_STRIDE } from '../src/game/recording';

const deg = (a: Quaternion, b: Quaternion) => (2 * Math.acos(Math.min(1, Math.abs(a.dot(b)))) * 180) / Math.PI;
const upOf = (q: Quaternion) => new Vector3(0, 1, 0).applyQuaternion(q);
const fwd = (q: Quaternion) => new Vector3(0, 0, -1).applyQuaternion(q);
const free = () => null;
const subject = (): Subject => ({ pos: new Vector3(0, 2, 0), quat: new Quaternion(), vel: new Vector3(), vibration: 0, rotorHz: 400, radius: 0.15 });
const dt = 1 / 120;

/** Loop of radius r: straight in, over the top, straight out. */
function loop(t: number, s: Subject, r = 4, v = 14) {
  const a = (v * t) / r;
  if (a < 0) { s.pos.set(0, 2, -v * t); s.vel.set(0, 0, -v); s.quat.identity(); return; }
  if (a > 2 * Math.PI) { s.pos.set(0, 2, -v * (t - (2 * Math.PI * r) / v)); s.vel.set(0, 0, -v); s.quat.identity(); return; }
  s.pos.set(0, 2 + r - r * Math.cos(a), -r * Math.sin(a));
  s.vel.set(0, v * Math.sin(a), -v * Math.cos(a));
  s.quat.setFromAxisAngle(new Vector3(1, 0, 0), a);
}

describe('cameras', () => {
  it('converts lens angles', () => {
    expect(verticalFov(diagonalFov(60, 16 / 9), 16 / 9)).toBeCloseTo(60, 6);
    expect(diagonalFov(60, 16 / 9)).toBeGreaterThan(90);
  });

  it('fpv follows the attitude exactly through a loop and a roll at zenith', () => {
    const rig = new CameraRig(free);
    const s = subject();
    const tilt = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (30 * Math.PI) / 180);
    rig.fpv.mount.copy(tilt);
    for (let t = 0; t < 1.8; t += dt) {
      loop(t, s);
      s.quat.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), t * 11));
      rig.update(dt, s);
      expect(deg(rig.quat, s.quat.clone().multiply(tilt))).toBeLessThan(0.01);
    }
  });

  it('fpv shows the past with video latency switched on', () => {
    const rig = new CameraRig(free);
    rig.fpv.latency = 0.028;
    rig.fpv.offset.set(0, 0, 0);
    const s = subject();
    for (let i = 0; i < 100; i++) { s.pos.x = i * dt * 20; rig.update(dt, s); }
    expect(s.pos.x - rig.pos.x).toBeCloseTo(0.028 * 20, 3);
  });

  it('fpv shakes only with real vibration', () => {
    const rig = new CameraRig(free);
    const s = subject();
    let worst = 0;
    for (const vib of [8, 400]) {
      s.vibration = vib;
      worst = 0;
      for (let i = 0; i < 200; i++) { rig.update(dt, s); worst = Math.max(worst, deg(rig.quat, rig.fpv.mount)); }
      if (vib === 8) expect(worst).toBeLessThan(0.02); else { expect(worst).toBeGreaterThan(0.08); expect(worst).toBeLessThan(0.7); }
    }
  });

  for (const mode of ['chase', 'los', 'orbit'] as CameraMode[]) it(`${mode} never flips in loops, rolls and overhead passes`, () => {
    const rig = new CameraRig(free);
    rig.los.eye.set(0.4, 1.7, -6);
    const s = subject();
    loop(-1.5, s);
    rig.setMode(mode, s);
    const last = new Quaternion();
    let first = true;
    let turn = 0;
    for (let t = -1.5; t < 3.2; t += dt) {
      loop(t, s);
      s.quat.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.max(0, t) * 9));
      rig.update(dt, s);
      if (!first) turn = Math.max(turn, deg(rig.quat, last));
      first = false;
      last.copy(rig.quat);
      expect(rig.pos.distanceTo(s.pos)).toBeGreaterThan(0.2);
    }
    // degrees per frame at 120 Hz; the drone passes the pilot at 14 m/s within a few metres
    expect(turn).toBeLessThan(mode === 'los' ? 10 : 2.5);
    expect(upOf(rig.quat).y).toBeGreaterThan(0.6);
    expect(fwd(rig.quat).dot(s.pos.clone().sub(rig.pos).normalize())).toBeGreaterThan(0.8);
  });

  it('chase stays behind on a straight, comes round in a turn and avoids walls', () => {
    const rig = new CameraRig(free);
    const s = subject();
    rig.setMode('chase', s);
    for (let t = 0; t < 3; t += dt) { s.vel.set(0, 0, -15); s.pos.addScaledVector(s.vel, dt); rig.update(dt, s); }
    expect(rig.pos.z).toBeGreaterThan(s.pos.z + 1.4);
    s.quat.setFromAxisAngle(new Vector3(0, 1, 0), -Math.PI / 2);
    for (let t = 0; t < 3; t += dt) { s.vel.set(15, 0, 0); s.pos.addScaledVector(s.vel, dt); rig.update(dt, s); }
    expect(rig.pos.x).toBeLessThan(s.pos.x - 1.4);
    expect(Math.abs(rig.pos.z - s.pos.z)).toBeLessThan(0.5);
    const near = new CameraRig(((_o: number[], d: number[], max: number) => (d[2] > 0.3 && max > 0.8 ? { t: 0.8, normal: [0, 0, -1], material: 6 } : null)) as never);
    const w = subject();
    near.setMode('chase', w);
    for (let t = 0; t < 1; t += dt) near.update(dt, w);
    expect(near.pos.distanceTo(w.pos)).toBeLessThan(0.75);
  });

  it('tracker levels its horizon after an overhead pass', () => {
    const tr = new Tracker();
    for (let x = -30; x < 30; x += 0.15) tr.aim(new Vector3(x, 8, 0.01), dt);
    for (let i = 0; i < 240; i++) tr.aim(new Vector3(30, 8, 0.01), dt);
    expect(deg(tr.quat, levelLook(new Vector3(30, 8, 0.01), new Quaternion()))).toBeLessThan(1);
  });

  it('free camera starts where the last view was', () => {
    const rig = new CameraRig(free);
    const s = subject();
    s.quat.setFromAxisAngle(new Vector3(0, 1, 0), 1.1);
    rig.update(dt, s);
    const before = fwd(rig.quat);
    rig.setMode('free', s);
    rig.update(dt, s);
    expect(fwd(rig.quat).angleTo(before)).toBeLessThan(1e-3);
    rig.free.turn(0, 1e6);
    rig.update(dt, s);
    expect(upOf(rig.quat).y).toBeGreaterThan(0);
  });

  it('television finds free cameras along a flight', () => {
    const n = 1000;
    const data = new Float32Array(n * REC_STRIDE);
    for (let i = 0; i < n; i++) data.set([i / 50, 30 * Math.cos(i / 90), 3, 30 * Math.sin(i / 90), 0, 0, 0, 1, 0.4, 0, 0, 0], i * REC_STRIDE);
    const tv = new TvDirector(new Playback(data), free, () => 0);
    expect(tv.shots.length).toBeGreaterThan(4);
    expect(tv.shots.filter((x) => x.kind === 'spot').length).toBeGreaterThan(tv.shots.length * 0.7);
    for (const x of tv.shots) if (x.kind === 'spot') expect(x.pos.y).toBeGreaterThan(0.3);
    for (let i = 1; i < tv.shots.length; i++) expect(tv.shots[i].from).toBeCloseTo(tv.shots[i - 1].to, 6);
  });
  it('television stays out of the leaves and looks past them', () => {
    const n = 1000, data = new Float32Array(n * REC_STRIDE);
    for (let i = 0; i < n; i++) data.set([i / 50, i * 0.2 - 100, 2.5, 0, 0, 0, 0, 1, 10, 0, 0, 0], i * REC_STRIDE);
    // An alley of trees with low crowns, 6 m on both sides of the way
    const crowns: Box3[] = [];
    for (let x = -100; x <= 100; x += 9) for (const z of [-6, 6]) crowns.push(new Box3(new Vector3(x - 3.5, 0, z - 3.5), new Vector3(x + 3.5, 11, z + 3.5)));
    const spots = (list: Box3[]): Vector3[] => new TvDirector(new Playback(data), free, () => 0, 0.15, list).shots.filter((s) => s.kind === 'spot').map((s) => s.pos);
    const inside = (p: Vector3): boolean => crowns.some((b) => p.y > 1.2 && Math.hypot(p.x - (b.min.x + b.max.x) / 2, p.z - (b.min.z + b.max.z) / 2) < 3);
    expect(spots([]).some(inside)).toBe(true);
    const clear = spots(crowns);
    expect(clear.length).toBeGreaterThan(2);
    expect(clear.some(inside)).toBe(false);
  });
});

describe('frame clock', () => {
  it('evens out display jitter without drifting', () => {
    const clock = new FrameClock();
    let now = 1000;
    let real = 0;
    let sum = 0;
    let rough = 0;
    let smooth = 0;
    let last = 0;
    let lastRaw = 0;
    clock.tick(now);
    let jitter = 0;
    for (let i = 0; i < 3000; i++) {
      const next = Math.sin(i * 2.4) * 1.6; // +- 1.6 ms around 144 Hz
      const raw = 1000 / 144 + next - jitter;
      jitter = next;
      now += raw;
      real += raw / 1000;
      const d = clock.tick(now);
      sum += d;
      if (i > 200) { smooth += Math.abs(d - last); rough += Math.abs(raw / 1000 - lastRaw); }
      last = d; lastRaw = raw / 1000;
    }
    expect(Math.abs(sum - real)).toBeLessThan(0.01);
    expect(smooth / 2800).toBeLessThan(0.15e-3); // seconds per frame
    expect(smooth).toBeLessThan(rough * 0.1);
  });
  it('follows dropped frames, slow frames and a change of the refresh rate', () => {
    const clock = new FrameClock();
    let now = 0;
    clock.tick(now);
    let real = 0;
    let sum = 0;
    const run = (ms: number, n: number) => { for (let i = 0; i < n; i++) { now += ms; real += ms / 1000; sum += clock.tick(now); } };
    run(16.667, 200); run(33.333, 1); run(16.667, 100); run(8.333, 400); run(41, 50); run(16.667, 300);
    expect(Math.abs(sum - real)).toBeLessThan(0.02);
    now += 5000; // hidden tab
    expect(clock.tick(now)).toBeLessThanOrEqual(0.1);
  });
  it('takes the frames of a variable refresh rate as they are', () => {
    const clock = new FrameClock();
    let now = 0, off = 0, seed = 7;
    clock.tick(now);
    for (let i = 0; i < 2000; i++) {
      seed = (seed * 16807) % 2147483647;
      const raw = 14 + (10 * seed) / 2147483647; // 42 to 71 pictures per second
      now += raw;
      const d = clock.tick(now);
      if (i > 200) off += Math.abs(d * 1000 - raw);
    }
    expect(off / 1800).toBeLessThan(0.8); // ms, forced into steps it was more than 2
  });
});

describe('frame limit', () => {
  /** Pictures per second and the longest gap in refreshes on a display with some jitter. */
  const run = (hz: number, limit: number, jitter = 0): { fps: number; gap: number } => {
    const pace = new FramePace(), n = hz * 10;
    let shown = 0, gap = 0, row = 0;
    for (let i = 0; i < n; i++) {
      if (pace.due(1000 + (i * 1000) / hz + Math.sin(i * 2.4) * jitter, limit)) { shown++; gap = Math.max(gap, row); row = 0; } else row++;
    }
    return { fps: shown / 10, gap };
  };
  it('holds on average on displays that are no multiple of it', () => {
    for (const hz of [75, 90, 120, 144, 165, 240]) {
      const r = run(hz, 60, 0.4);
      expect(r.fps, `${hz} Hz`).toBeGreaterThan(58.5);
      expect(r.fps, `${hz} Hz`).toBeLessThan(61.5);
      expect(r.gap).toBeLessThanOrEqual(Math.ceil(hz / 60));
    }
  });
  it('draws every refresh of a display that is as fast as the limit, and without a limit', () => {
    expect(run(60, 60, 1.2).fps).toBe(60);
    expect(run(59.94, 60, 1).gap).toBe(0);
    expect(run(144, 0, 1).fps).toBe(144);
    expect(run(60, 120, 1).fps).toBe(60);
  });
});
