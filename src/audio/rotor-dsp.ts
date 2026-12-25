// Synthesis of four motors with propellers, and of the wind on the microphone.
//
// What a multirotor sounds like, and how it is built here:
// - Blade pass tone at rpm/60 * blades with a harmonic series. The steepness of the series depends on tip speed and blade loading: a floating
//   quad hums, a punch growls. Real blades differ a little, so the multiples of the shaft frequency between the blade pass harmonics are there
//   too, weak on a new prop and dominant on a broken one.
// - Rotational speed is never constant (the PID loop works all the time). Jitter on the phase widens the high harmonics more than the low ones,
//   just as in measured rotor spectra, and lets the four motors beat against each other.
// - Broadband noise from the turbulent flow over the blades, centred by tip speed over chord and chopped at the blade pass frequency.
// - Magnetic whine of the motor at poles * shaft frequency and the six-step commutation at three times that, following the torque. Hard
//   acceleration and active braking make it sing.
// - "Onboard" is a camera microphone screwed to the frame: structure-borne hum, an arm resonance, automatic gain and wind that grows with the
//   square of the airspeed. "Outside" is a point source with distance, doppler, air absorption and the comb filter of the ground reflection.
//
// makeRotorSynth is turned into source code with toString() for the AudioWorklet, so it must not refer to anything outside of its body.

export interface RotorSpec {
  /** m */
  diameter: number;
  chord: number;
  blades: number;
  /** Magnet count */
  poles: number;
  /** 0 open prop, 1 ducted */
  duct: number;
  hoverRpm: number;
  /** Arm resonance, Hz */
  resonance: number;
  /** Loudness relative to a 5 inch quad */
  size: number;
}
export const DEFAULT_ROTOR: RotorSpec = { diameter: 0.1295, chord: 0.0135, blades: 3, poles: 14, duct: 0, hoverRpm: 10500, resonance: 210, size: 1 };

/** Order of the control values, also the names of the AudioParams. */
export const ROTOR_PARAMS = [
  'rpm0', 'rpm1', 'rpm2', 'rpm3',
  'load0', 'load1', 'load2', 'load3', // thrust coefficient relative to static thrust: 1 hover, > 1 descending, < 1 fast forward flight
  'health0', 'health1', 'health2', 'health3',
  'airspeed', 'propwash',
  'onboard', // 1 camera microphone .. 0 outside listener
  'doppler', 'gain', 'panL', 'panR',
  'absorb', // cutoff of the air absorption, Hz
  'echoDelay', 'echoGain', // ground reflection: seconds behind the direct sound, amplitude
  'axial', // |cos| of the angle between the rotor axis and the listener
  'beat', // counts up with every update; the synth fades out when it stops
] as const;
export const ROTOR_DEFAULTS: Record<(typeof ROTOR_PARAMS)[number], number> = {
  rpm0: 0, rpm1: 0, rpm2: 0, rpm3: 0, load0: 1, load1: 1, load2: 1, load3: 1, health0: 1, health1: 1, health2: 1, health3: 1,
  airspeed: 0, propwash: 0, onboard: 1, doppler: 1, gain: 1, panL: 0.7, panR: 0.7, absorb: 16000, echoDelay: 0, echoGain: 0, axial: 0.5, beat: 0,
};

export interface RotorSynth {
  /** Values in the order of ROTOR_PARAMS. */
  readonly target: Float32Array;
  setSpec(s: RotorSpec): void;
  /** Adds nothing, overwrites the four outputs. Returns false while silent. */
  process(motorL: Float32Array, motorR: Float32Array, windL: Float32Array, windR: Float32Array, n: number): boolean;
}

export function makeRotorSynth(fs: number, seed = 1): RotorSynth {
  const TAU = Math.PI * 2;
  const SUB = 32; // samples between control updates
  const KMAX = 33; // shaft harmonics, eleven blade pass harmonics of a three blade prop; above them the noise takes over
  const RPM = 0, LOAD = 4, HEALTH = 8, AIR = 12, WASH = 13, ON = 14, DOPPLER = 15, GAIN = 16, PANL = 17, PANR = 18, ABSORB = 19, ECHO_T = 20, ECHO_G = 21, AXIAL = 22, BEAT = 23;
  const COUNT = 24;
  const target = new Float32Array(COUNT);
  target.fill(1, LOAD, AIR);
  target[ON] = target[DOPPLER] = target[GAIN] = 1;
  target[PANL] = target[PANR] = 0.7;
  target[ABSORB] = 16000;
  const cur = new Float64Array(COUNT);
  const slope = new Float64Array(COUNT);
  cur.set(target);

  let rnd = (seed * 2654435761) | 1;
  const white = (): number => { rnd ^= rnd << 13; rnd ^= rnd >>> 17; rnd ^= rnd << 5; return rnd * 4.656612875e-10; };
  // Sine table with linear interpolation: five lookups per motor and sample, Math.sin would be half of the total cost.
  const SIN = 2048;
  const table = Float64Array.from({ length: SIN + 2 }, (_, i) => Math.sin((TAU * i) / SIN));
  /** Argument in turns, >= 0. */
  const sin = (t: number): number => { const x = (t - Math.floor(t)) * SIN, i = x | 0; return table[i] + (table[i + 1] - table[i]) * (x - i); };
  const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
  /** tanh without the function call, exact enough below 3 and flat above. */
  const soft = (x: number): number => { if (x > 3) return 1; if (x < -3) return -1; const q = x * x; return (x * (27 + q)) / (27 + 9 * q); };
  const pole = (hz: number): number => 1 - Math.exp((-TAU * hz) / fs);

  let diameter = 0.1295, chord = 0.0135, blades = 3, poles = 14, duct = 0, hover = 10500, resonance = 210, size = 1;

  const motors = [0, 1, 2, 3].map((i) => ({
    turn: (i * 0.27) % 1, step: 0, rpm: 0, last: 0, accel: 0, slow: 0, fast: 0, wash: 0, washV: 0,
    gain: 0, gainStep: 0, whine: 0, whine3: 0, rattle: 0, k: 0, amp: new Float64Array(KMAX + 2),
    // Camera sits in front and in the middle. Order: rear right, front right, rear left, front left.
    left: [0.42, 0.45, 0.78, 0.9][i], right: [0.78, 0.9, 0.42, 0.45][i],
  }));
  // Fixed signs keep the crest factor of the harmonic sum low, otherwise it sounds like an electric razor.
  const sign = Float64Array.from({ length: KMAX + 2 }, (_, k) => ((k * k * 3 + k) % 7 < 3 ? -1 : 1));

  const fall = Float64Array.from({ length: KMAX + 2 }, (_, k) => Math.pow(Math.max(k, 1), -0.55) * (k > 14 ? 14 / k : 1));
  let tick = 0;

  // State-variable filters: [ic1, ic2]
  const svf = (): { a: number; b: number; g: number; k: number; h: number; low: number; band: number; run(x: number): void; set(hz: number, q: number): void } => {
    const s = {
      a: 0, b: 0, g: 0, k: 1, h: 1, low: 0, band: 0,
      set(hz: number, q: number): void { s.g = Math.tan(Math.PI * Math.min(hz, fs * 0.45) / fs); s.k = 1 / q; s.h = 1 / (1 + s.g * (s.g + s.k)); },
      run(x: number): void {
        const v3 = x - s.b, v1 = s.h * (s.a + s.g * v3), v2 = s.b + s.g * v1;
        s.a = 2 * v1 - s.a; s.b = 2 * v2 - s.b; s.band = v1; s.low = v2;
      },
    };
    return s;
  };
  const noiseL = svf(), noiseR = svf(), airL = svf(), airR = svf(), rattleF = svf(), thud = svf();
  const armL = svf(), armR = svf(), bodyL = svf(), bodyR = svf();
  const roarL = svf(), roarR = svf(), whistle = svf(), presence = svf();
  let lpL = 0, lpR = 0, hpL = 0, hpR = 0, hpxL = 0, hpxR = 0;
  let windLowL = 0, windLowR = 0, windMid = 0, windHpL = 0, windHpR = 0, buffet = 0, buffet2 = 0, gust = 0, gust2 = 0, whistleWander = 0;
  let ext1 = 0, ext2 = 0, echoLp = 0, scint = 0, scint2 = 0;
  let gulp = 0, gulpV = 0;
  let noiseAmp = 0, noiseStep = 0, chop = 0, thudAmp = 0, extNoise = 0, extNoiseStep = 0;
  let windLow = 0, windRoar = 0, windHiss = 0, windWhistle = 0;
  let env = 0, open = 0, lastBeat = -1, sinceBeat = 1e9, interval = fs / 60;
  let sub = 0;
  // Ground reflection, up to 40 ms
  const line = new Float32Array(4096);
  let head = 0;
  let agc = 1;

  const configure = (): void => {
    armL.set(resonance, 3.2); armR.set(resonance * 1.03, 3.2);
    // Plates and standoffs answer a few octaves higher.
    bodyL.set(clamp(resonance * 5.2, 500, 3200), 1.4); bodyR.set(clamp(resonance * 5.7, 500, 3400), 1.4);
    rattleF.set(3400, 1.2);
    thud.set(110, 0.8);
    presence.set(2600, 0.7);
  };
  configure();

  const control = (): void => {
    const dt = SUB / fs;
    tick = (tick + 1) & 3;
    // The game sends one set of values per frame: walk towards it over one frame instead of jumping.
    if (target[BEAT] !== lastBeat) {
      if (sinceBeat < fs * 0.1) interval += (clamp(sinceBeat, fs * 0.003, fs * 0.05) - interval) * 0.15;
      lastBeat = target[BEAT];
      const fresh = sinceBeat > fs * 0.4;
      sinceBeat = 0;
      const steps = Math.max(1, (interval * 1.1) / SUB);
      for (let i = 0; i < BEAT; i++) { if (fresh) cur[i] = target[i]; slope[i] = (target[i] - cur[i]) / steps; }
    }
    sinceBeat += SUB;
    for (let i = 0; i < BEAT; i++) {
      if (slope[i] === 0) continue;
      const next = cur[i] + slope[i];
      if ((target[i] - next) * slope[i] <= 0) { cur[i] = target[i]; slope[i] = 0; } else cur[i] = next;
    }
    // No updates for 150 ms: paused, loading or back in the menu.
    open += ((sinceBeat < fs * 0.15 ? 1 : 0) - open) * (1 - Math.exp(-dt / 0.04));

    const wash = clamp(cur[WASH], 0, 1), air = Math.max(0, cur[AIR]), on = clamp(cur[ON], 0, 1);
    const dop = clamp(cur[DOPPLER], 0.5, 2);
    // Dirty air arrives in lumps that hit all four rotors together; without this shared part the flutter of the single motors
    // drowns in the ordinary beating between them.
    const gf = TAU * (11 + 5 * wash);
    gulpV = clamp(gulpV + (-gulp * gf * gf - 2 * 0.3 * gf * gulpV) * dt + white() * gf * Math.sqrt(dt) * 17, -600, 600);
    gulp = clamp(gulp + gulpV * dt, -2, 2);
    let tip = 0, spinSum = 0, noiseSum = 0;
    for (let i = 0; i < 4; i++) {
      const m = motors[i];
      const rpm = Math.max(0, cur[RPM + i]);
      m.rpm += (rpm - m.rpm) * (1 - Math.exp(-dt / 0.004));
      const r = m.rpm / hover;
      const acc = (m.rpm - m.last) / (dt * hover * 9); // 1: reaches hover speed from standstill in 0.11 s
      m.last = m.rpm;
      m.accel += (clamp(acc, -1.5, 1.5) - m.accel) * (1 - Math.exp(-dt / 0.012));
      const up = Math.max(0, m.accel), down = Math.max(0, -m.accel);
      const load = clamp(cur[LOAD + i], 0, 1.8), damage = clamp(1 - cur[HEALTH + i], 0, 1);

      // Speed jitter: slow wander, the work of the PID loop, and the much larger kicks while the prop flies through its own wake.
      m.slow += (white() - m.slow) * (1 - Math.exp(-dt / 0.12));
      m.fast += (white() - m.fast) * (1 - Math.exp(-dt / 0.006));
      const wf = TAU * (19 + 5 * i) * (0.8 + 0.4 * wash);
      m.washV += (-m.wash * wf * wf - 2 * 0.22 * wf * m.washV) * dt + white() * wf * Math.sqrt(dt) * 16;
      m.wash += m.washV * dt;
      const flutter = clamp(m.wash, -1.6, 1.6);
      const jitter = 0.09 * m.slow + (0.05 + 0.08 * damage + 0.0012 * Math.min(air, 40)) * m.fast + wash * (0.05 * flutter + 0.045 * gulp);

      const f = (m.rpm / 60) * dop * (1 + jitter);
      m.k = f > 1 ? Math.min(KMAX, Math.floor((fs * 0.44) / f)) : 0;
      m.washV = clamp(m.washV, -900, 900);
      m.step = f / fs;

      const spin = clamp(r * 7 - 0.35, 0, 1);
      const bright = clamp(0.2 + 0.3 * (r - 1) + 0.22 * (load - 1) + 0.3 * up + 0.14 * duct - 0.14 * down, 0, 1);
      const p = 2.15 - 1.3 * bright;
      const level = spin * Math.pow(r, 1.35) * (0.45 + 0.55 * load) * (1 + 0.35 * up) * Math.max(0.12, 1 + wash * (0.45 * flutter + 0.75 * gulp));
      // Neighbour multiples of the shaft frequency: blade differences, torque ripple under acceleration, damage.
      const uneven = 0.05 + 0.08 * up + 0.04 * wash + 0.55 * Math.sqrt(damage);
      const whole = 1 - 0.45 * damage;
      // The timbre follows more slowly than the pitch: one motor per control step is enough.
      if (tick === i) for (let k = 1; k <= KMAX; k++) {
        let a = k % blades === 0 ? whole * Math.pow(k / blades, -p) : uneven * fall[k];
        // Structure-borne unbalance reaches the camera, not the listener on the field.
        if (k === 1) a += 0.1 * on + 0.35 * damage;
        // Fade the last octave before the band limit instead of cutting it.
        const hz = k * f, edge = fs * 0.3;
        if (hz > edge) a *= Math.max(0, 1 - (hz - edge) / (fs * 0.14));
        m.amp[k] += (a * sign[k] - m.amp[k]) * 0.55;
      }
      const g = 0.105 * level * size;
      m.gainStep = (g - m.gain) / SUB;
      // Small motors run faster and whine more; the torque decides how loud.
      const torque = 0.35 * load * Math.min(r, 2.6) + 1.1 * up + 0.8 * down;
      const shrill = Math.sqrt(clamp(hover / 10500, 0.4, 3.2));
      const hz1 = f * poles, hz3 = hz1 * 3;
      const w = 0.0085 * spin * torque * shrill * size;
      m.whine += ((hz1 < fs * 0.42 ? w * (hz1 > 9000 ? 9000 / hz1 : 1) : 0) - m.whine) * 0.2;
      m.whine3 += ((hz3 < fs * 0.42 ? w * 0.45 * (hz3 > 7000 ? 7000 / hz3 : 1) : 0) - m.whine3) * 0.2;
      m.rattle += (damage * 0.14 * spin * Math.min(r, 2) - m.rattle) * 0.2;

      const v = (m.rpm / 60) * Math.PI * diameter;
      tip += v * 0.25;
      spinSum += spin * 0.25;
      noiseSum += spin * Math.pow(r, 2) * (0.62 + 0.38 * load) * (1 + wash * (0.5 * Math.abs(flutter) + 1.5 * Math.max(0, gulp))) * 0.25;
    }
    const center = clamp(1900 * Math.pow(Math.max(tip, 4) / 72, 0.95) * Math.pow(0.0135 / chord, 0.7) * dop, 350, 9500);
    noiseL.set(center, 0.62); noiseR.set(center * 1.07, 0.62);
    airL.set(Math.min(center * 2.7, 13000), 0.8); airR.set(Math.min(center * 2.85, 13500), 0.8);
    const na = 0.095 * noiseSum * size * (1 + 0.3 * duct);
    noiseStep = (na - noiseAmp) / SUB;
    extNoiseStep = (na * (0.55 + 0.7 * clamp(cur[AXIAL], 0, 1)) - extNoise) / SUB;
    chop = 0.42 * spinSum;
    thudAmp += (0.9 * wash * wash * spinSum * size * Math.max(0, 0.4 + gulp) - thudAmp) * 0.12;

    // Wind on the microphone. Pressure follows the square of the speed; the foam and the preamp tame the extremes.
    const u = air / (1 + air / 95);
    const q = (u * u) / 900;
    buffet += (white() - buffet) * (1 - Math.exp(-dt * TAU * 5));
    buffet2 += (buffet - buffet2) * (1 - Math.exp(-dt * TAU * 7));
    gust += (white() - gust) * (1 - Math.exp(-dt * TAU * 0.7));
    gust2 += (gust - gust2) * (1 - Math.exp(-dt * TAU * 0.9));
    const push = clamp(1 + 6.5 * buffet2 + 12 * gust2 + 0.5 * wash, 0.2, 2.4);
    const mic = q * push * on;
    windLow += ((2.6 * mic) / (1 + 0.4 * mic) - windLow) * 0.12;
    windRoar += (0.62 * mic - windRoar) * 0.12;
    windHiss += (0.085 * q * on * (0.7 + 0.3 * push) - windHiss) * 0.12;
    windWhistle += (clamp((air - 13) / 25, 0, 1) * 0.05 * on * clamp(push - 0.4, 0, 1.2) - windWhistle) * 0.05;
    roarL.set(150 + 14 * u, 0.6); roarR.set(165 + 14 * u, 0.6);
    whistleWander += (white() - whistleWander) * (1 - Math.exp(-dt * TAU * 1.5));
    whistle.set(clamp(47 * u * (1 + 1.2 * whistleWander), 200, 6000), 14);

    // Sound from far away flickers: the air between is never still.
    scint += (white() - scint) * (1 - Math.exp(-dt * TAU * 1.3));
    scint2 += (scint - scint2) * (1 - Math.exp(-dt * TAU * 2));
  };

  return {
    target,
    setSpec(s: RotorSpec): void {
      diameter = s.diameter; chord = s.chord; blades = Math.max(1, Math.round(s.blades)); poles = s.poles; duct = s.duct; hover = Math.max(500, s.hoverRpm); resonance = s.resonance; size = s.size;
      configure();
    },
    process(motorL, motorR, windL, windR, n): boolean {
      if (target[BEAT] === lastBeat && sinceBeat > fs * 0.6 && open < 1e-4) {
        motorL.fill(0); motorR.fill(0); windL.fill(0); windR.fill(0);
        sinceBeat = Math.min(sinceBeat + n, 1e9);
        return false;
      }
      const hpA = pole(70), micLp = pole(11500), low1 = pole(38), low2 = pole(150), envUp = pole(9), envDown = pole(1.1), dc = pole(18);
      for (let s = 0; s < n; s++) {
        if (sub === 0) control();
        sub = (sub + 1) % SUB;
        const on = cur[ON];
        let l = 0, r = 0, mono = 0, chopSum = 0, rattle = 0;
        for (let i = 0; i < 4; i++) {
          const m = motors[i];
          m.gain += m.gainStep;
          if (m.k === 0) continue;
          let th = m.turn + m.step;
          if (th >= 1) th -= 1;
          m.turn = th;
          // Clenshaw: sum of amp[k] * sin(k * theta) with one multiplication per harmonic.
          const cos = sin(th + 0.25), c2 = 2 * cos, amp = m.amp;
          let b1 = 0, b2 = 0;
          for (let k = m.k; k > 0; k--) { const b = amp[k] + c2 * b1 - b2; b2 = b1; b1 = b; }
          const bladePhase = sin(blades * th + 0.25);
          const pt = poles * th;
          const v = b1 * sin(th) * m.gain + (m.whine * sin(pt) + m.whine3 * sin(3 * pt + 0.16)) * (1 + 0.35 * bladePhase);
          l += v * m.left; r += v * m.right; mono += v;
          chopSum += bladePhase;
          if (m.rattle > 1e-5) { const c = 0.5 + 0.5 * cos, c4 = c * c * c * c; rattle += m.rattle * c4 * c4; }
        }
        noiseAmp += noiseStep; extNoise += extNoiseStep;
        const wl = white(), wr = white();
        noiseL.run(wl); noiseR.run(wr); airL.run(wl); airR.run(wr);
        const mod = 1 + chop * chopSum * 0.5;
        const nl = (noiseL.band + 0.42 * airL.band) * mod, nr = (noiseR.band + 0.42 * airR.band) * mod;
        rattleF.run(wl * rattle);
        thud.run(wr);
        const extra = rattleF.band * 1.6 + thud.band * thudAmp * (0.6 + 0.4 * chopSum);

        // ── Onboard: everything arrives through the frame and the small microphone.
        let xl = l + nl * noiseAmp + extra, xr = r + nr * noiseAmp + extra * 0.9;
        armL.run(xl); armR.run(xr); bodyL.run(xl); bodyR.run(xr);
        xl += armL.band * 0.42 + bodyL.band * 0.28; xr += armR.band * 0.42 + bodyR.band * 0.28;
        hpL += (xl - hpL) * hpA; hpR += (xr - hpR) * hpA;
        xl -= hpL; xr -= hpR;
        lpL += (xl - lpL) * micLp; lpR += (xr - lpR) * micLp;
        const a = Math.max(Math.abs(lpL), Math.abs(lpR));
        env += (a - env) * (a > env ? envUp : envDown);
        // Automatic gain of an action camera: slow, and only on the loud side.
        agc = 1 / (1 + Math.max(0, env - 0.14) * 1.15);
        const ol = soft(lpL * agc * 1.5) * 0.8, or = soft(lpR * agc * 1.5) * 0.8;

        // ── Outside: a point source in the air.
        let el = 0, er = 0;
        if (on < 0.999) {
          const src = (mono * 0.62 + (nl + nr) * 0.5 * extNoise + extra * 0.8) * (1 + 3.2 * scint2 * clamp(1 - cur[GAIN], 0, 1));
          const ab = pole(cur[ABSORB]);
          ext1 += (src - ext1) * ab; ext2 += (ext1 - ext2) * ab;
          line[head] = ext2;
          const d = clamp(cur[ECHO_T] * fs, 0, 4000), di = Math.floor(d), df = d - di;
          const e = line[(head - di) & 4095] * (1 - df) + line[(head - di - 1) & 4095] * df;
          head = (head + 1) & 4095;
          echoLp += (e - echoLp) * 0.35;
          const y = soft((ext2 + echoLp * cur[ECHO_G]) * cur[GAIN] * 2.1) * 0.75;
          el = y * cur[PANL]; er = y * cur[PANR];
        }
        motorL[s] = (ol * on + el * (1 - on)) * open;
        motorR[s] = (or * on + er * (1 - on)) * open;

        if (windLow + windRoar + windHiss < 1e-5) { windL[s] = windR[s] = 0; continue; }
        const n1 = white(), n2 = white(), nc = (n1 + n2) * 0.5;
        windLowL += ((0.75 * nc + 0.25 * n1) - windLowL) * low1; windLowR += ((0.75 * nc + 0.25 * n2) - windLowR) * low1;
        windMid += (nc - windMid) * low2;
        roarL.run(n1); roarR.run(n2); whistle.run(nc); presence.run(nc);
        const lowL = windLowL * 5.2 + windMid * 0.9, lowR = windLowR * 5.2 + windMid * 0.9;
        const ww = whistle.band * windWhistle;
        let vl = lowL * windLow + roarL.band * windRoar + presence.band * windHiss + ww;
        let vr = lowR * windLow + roarR.band * windRoar + presence.band * windHiss + ww * 0.8;
        windHpL += (vl - windHpL) * dc; windHpR += (vr - windHpR) * dc;
        vl = soft((vl - windHpL) * 1.6) * 0.62; vr = soft((vr - windHpR) * 1.6) * 0.62;
        windL[s] = vl * open; windR[s] = vr * open;
      }
      return true;
    },
  };
}
