// Generative ambience: nothing is a recording and nothing loops. Beds are filtered noise with wandering levels, on top of them single events
// (birds, gulls, passing cars, drips) are placed at random times, directions and distances and share one small reverb.
//
// makeAmbienceSynth is turned into source code with toString() for the AudioWorklet, so it must not refer to anything outside of its body.
export const AMBIENCES = ['meadow', 'forest', 'wind', 'sea', 'city', 'industrial', 'indoor', 'night', 'rain', 'crowd', 'river'] as const;
export type AmbienceId = (typeof AMBIENCES)[number];

export interface AmbienceSynth {
  /** Target level per entry of AMBIENCES. */
  setLevels(levels: ArrayLike<number>): void;
  /** Overwrites the outputs. Returns false while silent. */
  process(l: Float32Array, r: Float32Array, n: number): boolean;
}

export function makeAmbienceSynth(fs: number, seed = 1): AmbienceSynth {
  const TAU = Math.PI * 2;
  const COUNT = 11;
  const MEADOW = 0, FOREST = 1, WIND = 2, SEA = 3, CITY = 4, INDUSTRIAL = 5, INDOOR = 6, NIGHT = 7, RAIN = 8, CROWD = 9, RIVER = 10;
  const BLOCK = 64;
  let rnd = (seed * 747796405) | 1;
  const white = (): number => { rnd ^= rnd << 13; rnd ^= rnd >>> 17; rnd ^= rnd << 5; return rnd * 4.656612875e-10; };
  const rand = (a = 0, b = 1): number => a + (b - a) * (white() * 0.5 + 0.5);
  const pick = <T>(list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(rand(0, list.length)))];
  const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

  const goal = new Float64Array(COUNT), level = new Float64Array(COUNT);

  // ── Building blocks
  interface Svf { a: number; b: number; g: number; k: number; h: number; low: number; band: number; high: number }
  const svf = (hz: number, q: number): Svf => tune({ a: 0, b: 0, g: 0, k: 0, h: 0, low: 0, band: 0, high: 0 }, hz, q);
  const tune = (s: Svf, hz: number, q: number): Svf => { s.g = Math.tan((Math.PI * Math.min(hz, fs * 0.45)) / fs); s.k = 1 / q; s.h = 1 / (1 + s.g * (s.g + s.k)); return s; };
  const run = (s: Svf, x: number): void => {
    const v3 = x - s.b, v1 = s.h * (s.a + s.g * v3), v2 = s.b + s.g * v1;
    s.a = 2 * v1 - s.a; s.b = 2 * v2 - s.b; s.band = v1; s.low = v2; s.high = x - s.k * v1 - v2;
  };
  /** Level that wanders between 0 and 1 without a period. `rate` is changes per second. */
  interface Wander { v: number; s: number; t: number; left: number; rate: number }
  const wander = (rate: number): Wander => ({ v: rand(), s: 0.5, t: 0.5, left: 0, rate });
  const step = (w: Wander, dt: number): number => {
    w.left -= dt;
    if (w.left <= 0) { w.left = rand(0.4, 1.7) / w.rate; w.t = rand(); }
    const a = 1 - Math.exp(-dt * w.rate * 2.4);
    w.s += (w.t - w.s) * a;
    w.v += (w.s - w.v) * a;
    return w.v;
  };

  // ── Reverb: four delay lines with a Hadamard feedback, dark and short, as from trees or walls far away
  const lens = [1423, 1777, 2137, 2689].map((n) => Math.round((n * fs) / 48000));
  const lines = lens.map((n) => new Float32Array(n));
  const [lineA, lineB, lineC, lineD] = lines;
  let ha = 0, hb = 0, hc = 0, hd = 0, da = 0, db = 0, dc = 0, dd = 0;
  let wetL = 0, wetR = 0;
  const reverb = (x: number, fb: number): void => {
    da += (lineA[ha] - da) * 0.42; db += (lineB[hb] - db) * 0.42; dc += (lineC[hc] - dc) * 0.42; dd += (lineD[hd] - dd) * 0.42;
    const a = da + db, b = da - db, c = dc + dd, d = dc - dd, f = fb * 0.5;
    lineA[ha] = x + (a + c) * f; lineB[hb] = x + (b + d) * f; lineC[hc] = x + (a - c) * f; lineD[hd] = x + (b - d) * f;
    if (++ha === lineA.length) ha = 0; if (++hb === lineB.length) hb = 0; if (++hc === lineC.length) hc = 0; if (++hd === lineD.length) hd = 0;
    wetL = da + dc; wetR = db + dd;
  };

  // ── Tonal events: sweeps with envelope, vibrato and a second harmonic
  interface Note { at: number; dur: number; f0: number; f1: number; bend: number; vib: number; vibHz: number; h2: number; h3: number; noise: number; gain: number; panL: number; panR: number; send: number; attack: number; soft: number }
  interface Voice { n: Note | null; t: number; ph: number; lp: number }
  const voices: Voice[] = Array.from({ length: 14 }, () => ({ n: null, t: 0, ph: 0, lp: 0 }));
  const queue: Note[] = [];
  let now = 0;
  const say = (n: Partial<Note> & { at: number; dur: number; f0: number; gain: number }, pan: number, send: number): void => {
    const a = (clamp(pan, -1, 1) + 1) * (Math.PI / 4);
    queue.push({ f1: n.f0, bend: 1, vib: 0, vibHz: 0, h2: 0, h3: 0, noise: 0, attack: 0.15, soft: 1, ...n, at: now + n.at, panL: Math.cos(a), panR: Math.sin(a), send });
  };
  const timers = new Float64Array(24);
  /** True once per random interval with the given mean. */
  const due = (i: number, dt: number, mean: number): boolean => {
    if (timers[i] <= 0) timers[i] = mean * rand(0.15, 1.1);
    timers[i] -= dt;
    if (timers[i] > 0) return false;
    timers[i] = mean * (0.35 - 0.8 * Math.log(rand(0.05, 1)));
    return true;
  };

  // Songs. Each call writes one phrase into the queue.
  const teacher = (g: number, s: number): void => {
    const p = rand(-0.9, 0.9), hi = rand(3900, 4700), lo = hi * rand(0.72, 0.8), n = Math.floor(rand(3, 7)), beat = rand(0.17, 0.22), near = g * rand(0.35, 1);
    for (let i = 0; i < n; i++) {
      say({ at: i * beat * 2, dur: 0.1, f0: hi, f1: hi * 0.97, gain: near, h2: 0.08 }, p, s);
      say({ at: i * beat * 2 + beat * 0.8, dur: 0.13, f0: lo, f1: lo * 0.96, gain: near * 0.85, h2: 0.08 }, p, s);
    }
  };
  const blackbird = (g: number, s: number): void => {
    const p = rand(-0.9, 0.9), near = g * rand(0.4, 1);
    let t = 0;
    for (let i = 0, n = Math.floor(rand(3, 6)); i < n; i++) {
      const f = pick([1750, 1960, 2200, 2350, 2620]) * rand(0.98, 1.02), d = rand(0.14, 0.34);
      say({ at: t, dur: d, f0: f, f1: f * rand(0.84, 1.22), bend: rand(0.6, 1.8), vib: rand(0.004, 0.02), vibHz: rand(9, 24), gain: near, h2: 0.05, attack: 0.25 }, p, s);
      t += d * rand(0.85, 1.25);
    }
    for (let i = 0, n = Math.floor(rand(2, 5)); i < n; i++) { const f = rand(5200, 7400); say({ at: t, dur: 0.05, f0: f, f1: f * rand(0.75, 1.3), gain: near * 0.3 }, p, s); t += rand(0.05, 0.09); }
  };
  const lark = (g: number, s: number): void => {
    const p = rand(-0.8, 0.8), near = g * rand(0.25, 0.65);
    let t = 0;
    while (t < 2.8) {
      const f = rand(2700, 5400), d = rand(0.035, 0.075), n = Math.floor(rand(3, 9)), to = f * rand(0.7, 1.35);
      for (let i = 0; i < n; i++) { say({ at: t, dur: d, f0: f, f1: to, gain: near * rand(0.75, 1), h2: 0.04 }, p, s); t += d * 1.35; }
      t += rand(0.01, 0.06);
    }
  };
  const sparrow = (g: number, s: number): void => {
    const p = rand(-1, 1), near = g * rand(0.3, 1);
    let t = 0;
    for (let i = 0, n = Math.floor(rand(1, 5)); i < n; i++) { const f = rand(3000, 4100); say({ at: t, dur: rand(0.06, 0.11), f0: f * 1.25, f1: f * 0.85, bend: 0.6, vib: 0.05, vibHz: rand(45, 80), gain: near, h2: 0.25, h3: 0.08 }, p, s); t += rand(0.16, 0.5); }
  };
  const cuckoo = (g: number, s: number): void => {
    const p = rand(-0.8, 0.8), f = rand(620, 680);
    for (let i = 0, n = Math.floor(rand(3, 8)); i < n; i++) {
      say({ at: i * 1.18, dur: 0.16, f0: f, f1: f * 0.98, gain: g, h2: 0.06, attack: 0.3 }, p, s);
      say({ at: i * 1.18 + 0.32, dur: 0.26, f0: f * 0.81, f1: f * 0.79, gain: g * 0.9, h2: 0.06, attack: 0.25 }, p, s);
    }
  };
  const owl = (g: number, s: number): void => {
    const p = rand(-0.9, 0.9), f = rand(360, 430);
    say({ at: 0, dur: 0.55, f0: f * 0.94, f1: f, gain: g * 0.8, h2: 0.08, attack: 0.35 }, p, s);
    say({ at: 1.9, dur: 0.12, f0: f * 0.95, gain: g * 0.4, h2: 0.05 }, p, s);
    say({ at: 2.2, dur: 1.15, f0: f, f1: f * 0.93, vib: 0.02, vibHz: 9, gain: g, h2: 0.1, attack: 0.2 }, p, s);
  };
  const gull = (g: number, s: number): void => {
    const p = rand(-1, 1), near = g * rand(0.3, 1), base = rand(950, 1250), n = Math.floor(rand(2, 7));
    let t = 0;
    for (let i = 0; i < n; i++) { const d = rand(0.22, 0.42) * (i === 0 ? 1.5 : 1); say({ at: t, dur: d, f0: base * rand(1.35, 1.5), f1: base * rand(0.95, 1.05), bend: 1.6, vib: 0.012, vibHz: 28, gain: near * 0.8, h2: 0.75, h3: 0.5, attack: 0.12 }, p, s); t += d * rand(1.1, 1.35); }
  };
  const clang = (g: number, s: number): void => {
    const p = rand(-0.9, 0.9), f = rand(210, 520), near = g * rand(0.2, 1);
    for (const [r, a, d] of [[1, 1, 1.6], [2.76, 0.6, 1.1], [5.4, 0.35, 0.6], [8.9, 0.16, 0.3]]) say({ at: 0, dur: d * rand(0.7, 1.1), f0: f * r, gain: near * a, attack: 0.004, soft: 4 }, p, s);
  };
  const horn = (g: number, s: number): void => {
    const p = rand(-0.9, 0.9), f = rand(330, 440);
    for (let i = 0, n = Math.floor(rand(1, 3)); i < n; i++) for (const r of [1, 1.25]) say({ at: i * 0.42, dur: rand(0.16, 0.34), f0: f * r, gain: g, h2: 0.5, h3: 0.35, attack: 0.08 }, p, s);
  };
  const drip = (g: number, s: number, lo: number, hi: number): void => { const f = rand(lo, hi); say({ at: 0, dur: rand(0.02, 0.06), f0: f, f1: f * rand(1.2, 2.1), gain: g * rand(0.15, 1), attack: 0.06, soft: 2.5 }, rand(-1, 1), s); };

  // ── Beds
  const F = {
    windL: svf(260, 0.7), windR: svf(290, 0.7), howl: svf(520, 9), leafL: svf(3300, 0.6), leafR: svf(3700, 0.6), leaf2L: svf(6800, 0.8), leaf2R: svf(7300, 0.8), grass: svf(5200, 0.7),
    seaLow: svf(120, 0.6), seaL: svf(700, 0.5), seaR: svf(760, 0.5), foamL: svf(4600, 0.6), foamR: svf(5000, 0.6),
    traffic: svf(95, 0.6), traffic2: svf(320, 0.5), carF: svf(700, 0.5), fan: svf(420, 0.8), fan2: svf(1300, 1), steam: svf(6500, 0.7), room: svf(170, 0.5), room2: svf(900, 0.5),
    rainL: svf(5200, 0.5), rainR: svf(5700, 0.5), rainLow: svf(420, 0.5), riverL: svf(620, 0.6), riverR: svf(700, 0.6), river2L: svf(2300, 0.7), river2R: svf(2550, 0.7),
    crowdL: svf(1500, 0.7), crowdR: svf(1700, 0.7),
  };
  const W = {
    gust: wander(0.22), gust2: wander(0.6), left: wander(0.35), right: wander(0.35), leaf: wander(0.9), town: wander(0.12), rain: wander(0.1), river: wander(2.2), river2: wander(3.1), fan: wander(0.2), crowd: wander(0.4), insects: wander(0.3),
  };
  const waves = [0, 1, 2].map((i) => ({ t: i * 3.1, period: 8 + i * 1.7, size: 0.8, pan: 0.5, now: 0, foam: 0 }));
  const car = { t: 0, dur: 0, gain: 0, from: -1 };
  const steam = { t: 0, dur: 0 };
  const drops = Array.from({ length: 10 }, () => ({ a: 0, ph: 0, f: 0, d: 0, l: 0.7, r: 0.7 }));
  const crickets = [0, 1, 2, 3, 4].map((i) => ({ f: 4150 + i * 170 + rand(-40, 40), rate: rand(1.9, 3.1), pulses: 3 + (i % 2), t: rand(), ph: rand(), pan: rand(-1, 1), gain: rand(0.35, 1), on: 1, gate: 0 }));
  const talkers = Array.from({ length: 9 }, (_, i) => ({ f: i % 3 === 0 ? rand(180, 230) : rand(95, 150), ph: rand(), t: 0, dur: 0.2, amp: 0, want: 0, f1: svf(500, 5), f2: svf(1400, 6), pan: rand(-1, 1), pause: 0 }));
  let hum = 0, brownL = 0, brownR = 0, dcL = 0, dcR = 0, k = 0;
  const g = { wind: 0, howl: 0, leafL: 0, leafR: 0, grass: 0, traffic: 0, town: 0, car: 0, carL: 0, carR: 0, hum: 0, fan: 0, steam: 0, room: 0, rain: 0, river: 0, riverHi: 0, crowd: 0, insects: 0, wl: 0, wr: 0 };

  const control = (dt: number): void => {
    now += dt;
    for (let i = 0; i < COUNT; i++) level[i] += (goal[i] - level[i]) * (1 - Math.exp(-dt / 0.6));
    const meadow = level[MEADOW] * 1.35, forest = level[FOREST], wind = level[WIND], sea = level[SEA], city = level[CITY], plant = level[INDUSTRIAL] * 0.8, indoor = level[INDOOR], night = level[NIGHT] * 1.4, rain = level[RAIN], crowd = level[CROWD], river = level[RIVER];
    const gust = step(W.gust, dt), gust2 = step(W.gust2, dt), a = step(W.left, dt), b = step(W.right, dt), leaf = step(W.leaf, dt);
    const blow = 0.25 + 0.75 * gust * (0.6 + 0.8 * gust2);
    g.wind = (0.1 * meadow + 0.12 * forest + 0.62 * wind + 0.16 * sea + 0.05 * night) * blow;
    g.wl = 0.6 + 0.8 * a; g.wr = 0.6 + 0.8 * b;
    tune(F.windL, 170 + 260 * gust, 0.7); tune(F.windR, 190 + 280 * gust, 0.7);
    tune(F.howl, 380 + 330 * gust * gust2 + 60 * a, 10);
    g.howl = 0.55 * wind * Math.max(0, gust - 0.45);
    const rustle = 0.12 + 0.95 * gust * gust * (0.35 + leaf);
    g.leafL = 0.15 * forest * rustle * (0.6 + 0.8 * a); g.leafR = 0.15 * forest * rustle * (0.6 + 0.8 * b);
    g.grass = (0.036 * meadow + 0.03 * wind) * (0.15 + gust * gust2);
    g.insects = 0.004 * meadow * step(W.insects, dt);

    // Sea: every wave rises, breaks and runs out over the sand. Three of them overlap with changing periods.
    for (const w of waves) {
      w.t += dt / w.period;
      if (w.t >= 1) { w.t = 0; w.period = rand(6.5, 12); w.size = rand(0.45, 1); w.pan = rand(0.2, 0.8); }
      const up = clamp(w.t / 0.32, 0, 1), out = clamp((w.t - 0.32) / 0.68, 0, 1);
      w.now = w.size * (up * up * (1 - out) + 0.12);
      w.foam = w.size * Math.pow(clamp((w.t - 0.2) / 0.14, 0, 1), 2) * Math.pow(1 - out, 1.7);
    }
    const town = step(W.town, dt);
    g.traffic = 1.5 * city * (0.55 + 0.45 * town);
    g.town = 0.1 * city * (0.5 + 0.5 * town);
    if (car.dur > 0) {
      car.t += dt / car.dur;
      const x = (car.t - 0.5) * 2 * car.from * -4;
      g.car = city * car.gain / (1 + x * x * 1.4);
      const p = clamp(x / 3, -1, 1), an = (p * 0.8 + 1) * (Math.PI / 4);
      g.carL = Math.cos(an); g.carR = Math.sin(an);
      tune(F.carF, 620 + 480 / (1 + x * x), 0.5);
      if (car.t >= 1) { car.dur = 0; g.car = 0; }
    } else if (city > 0.01 && due(0, dt, 9)) { car.t = 0; car.dur = rand(5, 9); car.gain = rand(0.12, 0.4); car.from = rand() < 0.5 ? -1 : 1; }

    g.hum = 0.02 * plant + 0.0035 * indoor;
    g.fan = (0.16 * plant + 0.01 * indoor) * (0.75 + 0.25 * step(W.fan, dt));
    g.room = 0.3 * indoor + 0.25 * plant;
    if (steam.dur > 0) { steam.t += dt; const e = steam.t / steam.dur; g.steam = plant * 0.05 * Math.min(1, steam.t * 12) * Math.max(0, 1 - e); if (e >= 1) steam.dur = 0; } else if (plant > 0.01 && due(1, dt, 14)) { steam.t = 0; steam.dur = rand(0.4, 1.8); }
    g.rain = rain * (0.7 + 0.3 * step(W.rain, dt));
    g.river = river * (0.75 + 0.5 * step(W.river, dt)); g.riverHi = river * (0.35 + 0.9 * step(W.river2, dt));
    g.crowd = crowd * (0.55 + 0.45 * step(W.crowd, dt));

    // Events
    if (meadow > 0.01) {
      if (due(2, dt, 11)) lark(0.05 * meadow, 0.12);
      if (due(3, dt, 7)) sparrow(0.045 * meadow, 0.15);
      if (due(4, dt, 13)) teacher(0.045 * meadow, 0.25);
      if (due(5, dt, 40)) cuckoo(0.02 * meadow, 0.9);
    }
    if (forest > 0.01) {
      if (due(6, dt, 8)) blackbird(0.06 * forest, 0.55);
      if (due(7, dt, 9)) teacher(0.05 * forest, 0.6);
      if (due(8, dt, 14)) sparrow(0.035 * forest, 0.5);
      if (due(9, dt, 30)) cuckoo(0.03 * forest, 1.2);
      if (due(10, dt, 45)) { const p = rand(-0.8, 0.8), n = Math.floor(rand(9, 16)); for (let i = 0; i < n; i++) say({ at: i * 0.052, dur: 0.03, f0: 1150, f1: 700, gain: 0.05 * forest * Math.sin(((i + 1) / (n + 1)) * Math.PI), attack: 0.02, soft: 3, noise: 0.3 }, p, 1.1); }
    }
    if (sea > 0.01 && due(11, dt, 13)) gull(0.03 * sea, 0.35);
    if (city > 0.01) { if (due(12, dt, 34)) horn(0.006 * city, 1.2); if (due(13, dt, 12)) sparrow(0.02 * city, 0.4); }
    if (plant > 0.01 && due(14, dt, 10)) clang(0.045 * plant, 1.4);
    if (night > 0.01 && due(15, dt, 32)) owl(0.035 * night, 1.1);
    if (river > 0.01) for (let i = 0; i < 2; i++) if (rand() < dt * 16) drip(0.035 * river, 0.1, 380, 1300);
    if (crowd > 0.01 && due(16, dt, 18)) { const p = rand(-0.9, 0.9), f = rand(1500, 2000); say({ at: 0, dur: 0.3, f0: f, f1: f * 1.35, bend: 1.5, gain: 0.012 * crowd, vib: 0.01, vibHz: 30, noise: 0.15 }, p, 0.8); say({ at: 0.33, dur: 0.5, f0: f * 1.4, f1: f * 0.8, gain: 0.012 * crowd, vib: 0.01, vibHz: 30, noise: 0.15 }, p, 0.8); }
    if (rain > 0.01) for (const d of drops) if (d.a < 0.002 && rand() < dt * 24) { d.a = rand(0.1, 1); d.a *= d.a * 0.05 * rain; d.f = rand(1300, 6800) / fs; d.d = Math.exp(-1 / (fs * rand(0.002, 0.011))); const p = rand(0, Math.PI / 2); d.l = Math.cos(p); d.r = Math.sin(p); d.ph = 0; }
    if (night > 0.01) for (const c of crickets) {
      c.t += dt * c.rate;
      if (c.t >= 1) { c.t -= 1; c.on = rand() < 0.93 ? c.on : 1 - c.on; }
      // A chirp is a short train of pulses at about 28 per second.
      const p = (c.t / c.rate) * 28;
      c.gate = c.on && p < c.pulses ? Math.max(0, Math.sin((p % 1) * Math.PI)) * (0.7 + 0.3 * Math.min(1, p)) : 0;
    }
    if (crowd > 0.01) for (const v of talkers) {
      v.t -= dt;
      if (v.t <= 0) {
        v.t = v.dur = rand(0.09, 0.26);
        v.pause -= v.dur;
        if (v.pause <= 0 && rand() < 0.12) v.pause = rand(0.5, 2.5);
        v.want = v.pause > 0 ? 0 : rand(0.4, 1);
        const vowel = pick([[730, 1090], [530, 1840], [390, 1990], [570, 840], [440, 1020], [300, 870], [490, 1350]]);
        tune(v.f1, vowel[0] * rand(0.95, 1.1), 5); tune(v.f2, vowel[1] * rand(0.95, 1.1), 7);
        v.f *= rand(0.94, 1.065); v.f = clamp(v.f, 85, 260);
      }
      v.amp += (v.want * Math.sin(clamp(v.t / v.dur, 0, 1) * Math.PI) - v.amp) * 0.12;
    }
    for (let i = queue.length - 1; i >= 0; i--) {
      if (queue[i].at > now) continue;
      const free = voices.find((v) => !v.n);
      if (free) { free.n = queue[i]; free.t = 0; free.ph = 0; }
      queue[i] = queue[queue.length - 1];
      queue.pop();
    }
  };

  return {
    setLevels(levels): void { for (let i = 0; i < COUNT; i++) goal[i] = levels[i] ?? 0; },
    process(l, r, n): boolean {
      let any = 0;
      for (let i = 0; i < COUNT; i++) any += level[i] + goal[i];
      if (any < 1e-4) { l.fill(0); r.fill(0); return false; }
      const forest = level[FOREST] + level[INDUSTRIAL] + level[NIGHT] * 0.6 + level[CITY] * 0.4;
      const fb = 0.72 + 0.12 * clamp(forest, 0, 1);
      const on = (i: number): boolean => level[i] > 1e-4;
      const sea = on(SEA), town = on(CITY), plant = on(INDUSTRIAL) || on(INDOOR), night = on(NIGHT), rain = on(RAIN), crowd = on(CROWD), river = on(RIVER);
      const air = on(WIND) || on(MEADOW) || on(FOREST) || sea || night;
      for (let s = 0; s < n; s++) {
        if (k === 0) control(BLOCK / fs);
        k = (k + 1) % BLOCK;
        const a = white(), b = white();
        let x = 0, y = 0, send = 0;
        brownL += (a - brownL) * 0.02; brownR += (b - brownR) * 0.02;
        if (air) {
          run(F.windL, a); run(F.windR, b); run(F.howl, a);
          const h = F.howl.band * g.howl * 0.12;
          x += (F.windL.low * 0.5 + brownL * 0.8) * g.wind * g.wl + h; y += (F.windR.low * 0.5 + brownR * 0.8) * g.wind * g.wr + h * 0.8;
          if (g.leafL + g.leafR > 1e-5) {
            run(F.leafL, b); run(F.leafR, a); run(F.leaf2L, a); run(F.leaf2R, b);
            x += (F.leafL.band + 0.5 * F.leaf2L.band) * g.leafL; y += (F.leafR.band + 0.5 * F.leaf2R.band) * g.leafR;
          }
          if (g.grass > 1e-5) { run(F.grass, a); x += F.grass.band * g.grass * g.wl; y += F.grass.band * g.grass * g.wr; }
        }
        if (sea) {
          run(F.seaLow, a); run(F.seaL, a); run(F.seaR, b); run(F.foamL, b); run(F.foamR, a);
          const v = level[SEA] * 0.55;
          for (const w of waves) {
            const body = w.now * v, foam = w.foam * v * 0.2;
            x += (F.seaL.low * 0.26 * body + F.foamL.band * foam + F.seaLow.low * body * 0.5) * (1.3 - w.pan);
            y += (F.seaR.low * 0.26 * body + F.foamR.band * foam + F.seaLow.low * body * 0.5) * (0.3 + w.pan);
          }
        }
        if (town) {
          run(F.traffic, a * 0.6 + b * 0.4); run(F.traffic2, b); run(F.carF, a);
          const t = F.traffic.low * g.traffic * 0.4, m = F.traffic2.low * g.town, c = (F.carF.band + F.traffic2.low * 0.6) * g.car * 0.32;
          x += t + m * 0.9 + brownL * g.town + c * g.carL; y += t * 0.95 + m + brownR * g.town + c * g.carR;
        }
        if (plant) {
          hum += 50 / fs; if (hum >= 1) hum -= 1;
          const p = hum * TAU;
          const e = Math.sin(p * 2) + 0.35 * Math.sin(p * 4 + 1) + 0.22 * Math.sin(p) + 0.12 * Math.sin(p * 6 + 2);
          run(F.fan, a); run(F.fan2, b); run(F.room, a); run(F.room2, b); run(F.steam, b);
          const blade = 1 + 0.3 * Math.sin(p * 0.47 + 0.5);
          const f = (F.fan.band + 0.25 * F.fan2.band) * g.fan * blade;
          x += e * g.hum + f + (F.room.low * 0.35 + F.room2.low * 0.025 + brownL * 0.5) * g.room; y += e * g.hum * 0.9 + f * 0.75 + (F.room.low * 0.35 + F.room2.low * 0.025 + brownR * 0.5) * g.room;
          if (g.steam > 1e-5) { x += F.steam.band * g.steam * 0.5; y += F.steam.band * g.steam; send += F.steam.band * g.steam * 0.4; }
        }
        if (rain) {
          run(F.rainL, a); run(F.rainR, b); run(F.rainLow, a);
          x += (F.rainL.band * 0.09 + F.rainL.high * 0.022 + F.rainLow.low * 0.05) * g.rain; y += (F.rainR.band * 0.09 + F.rainR.high * 0.022 + F.rainLow.low * 0.05) * g.rain;
          for (const d of drops) if (d.a > 0.0005) { d.ph += d.f; const v = Math.sin(d.ph * TAU) * d.a; d.a *= d.d; x += v * d.l; y += v * d.r; }
        }
        if (river) {
          run(F.riverL, a); run(F.riverR, b); run(F.river2L, b); run(F.river2R, a);
          x += (F.riverL.low * 0.1 + F.riverL.band * 0.12) * g.river + F.river2L.band * 0.075 * g.riverHi; y += (F.riverR.low * 0.1 + F.riverR.band * 0.12) * g.river + F.river2R.band * 0.075 * g.riverHi;
        }
        if (night) for (const c of crickets) {
          c.ph += c.f / fs; if (c.ph >= 1) c.ph -= 1;
          if (c.gate <= 0) continue;
          const v = Math.sin(c.ph * TAU) * c.gate * c.gain * 0.015 * level[NIGHT];
          x += v * (1 - c.pan) * 0.7; y += v * (1 + c.pan) * 0.7; send += v * 0.25;
        }
        if (g.insects > 1e-6) { const v = F.grass.band * g.insects; x += v; y -= v; }
        if (crowd) {
          for (const v of talkers) {
            if (v.amp < 0.003) continue;
            v.ph += v.f / fs; if (v.ph >= 1) v.ph -= 1;
            const src = (v.ph < 0.35 ? 1 - v.ph * 4 : -0.2) + a * 0.15;
            run(v.f1, src); run(v.f2, src);
            const o = (v.f1.band + v.f2.band * 0.45) * v.amp * 0.02 * g.crowd;
            x += o * (1 - v.pan * 0.7); y += o * (1 + v.pan * 0.7); send += o * 0.6;
          }
          run(F.crowdL, a); run(F.crowdR, b);
          x += F.crowdL.low * 0.006 * g.crowd; y += F.crowdR.low * 0.006 * g.crowd;
        }
        for (const v of voices) {
          const e = v.n;
          if (!e) continue;
          v.t += 1 / fs;
          const t = v.t / e.dur;
          if (t >= 1) { v.n = null; continue; }
          const sweep = e.bend === 1 ? t : Math.pow(t, e.bend);
          v.ph += ((e.f0 + (e.f1 - e.f0) * sweep) * (1 + e.vib * Math.sin(v.t * e.vibHz * TAU))) / fs;
          if (v.ph >= 1) v.ph -= 1;
          const p = v.ph * TAU;
          const rise = t < e.attack ? t / e.attack : 1, fall = (1 - t) / (1 - Math.min(e.attack, 0.5));
          const env = Math.min(1, rise) * (e.soft === 1 ? Math.min(1, fall * 1.4) : Math.pow(Math.min(1, fall), e.soft));
          let o = Math.sin(p) + (e.h2 ? e.h2 * Math.sin(2 * p) : 0) + (e.h3 ? e.h3 * Math.sin(3 * p) : 0);
          if (e.noise) o += a * e.noise * 3;
          o *= env * e.gain;
          const dry = o / (1 + e.send);
          x += dry * e.panL; y += dry * e.panR; send += (o * e.send) / (1 + e.send);
        }
        reverb(send, fb);
        x += wetL * 0.5; y += wetR * 0.5;
        dcL += (x - dcL) * 0.006; dcR += (y - dcR) * 0.006;
        l[s] = x - dcL; r[s] = y - dcR;
      }
      return true;
    },
  };
}
