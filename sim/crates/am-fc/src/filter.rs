//! Port of `common/filter.c`: PT1/PT2/PT3 lowpasses, the state variable filters that replaced the biquads in Betaflight
//! 2026.12, notches and the moving average.
use crate::maths::sin_cos_approx;
use am_core::clampf;
use core::f32::consts::PI;

const CUTOFF_CORRECTION_PT2: f32 = 1.553_774;
const CUTOFF_CORRECTION_PT3: f32 = 1.961_459_2;

pub fn pt1_gain(hz: f32, dt: f32) -> f32 {
    let omega = 2.0 * PI * hz * dt;
    omega / (omega + 1.0)
}
pub fn pt2_gain(hz: f32, dt: f32) -> f32 {
    pt1_gain(hz * CUTOFF_CORRECTION_PT2, dt)
}
pub fn pt3_gain(hz: f32, dt: f32) -> f32 {
    pt1_gain(hz * CUTOFF_CORRECTION_PT3, dt)
}
/// Gain from a time constant. No delay means no filtering.
pub fn pt1_gain_from_delay(delay: f32, dt: f32) -> f32 {
    if delay <= 0.0 {
        1.0
    } else {
        dt / (dt + delay)
    }
}

/// Q of a notch from its centre and lower cutoff frequency.
pub fn notch_q(center: f32, cutoff: f32) -> f32 {
    center * cutoff / (center * center - cutoff * cutoff)
}

/// `tan(pi * hz * dt)`. Stays just below Nyquist, where the tangent runs off to infinity and the C code would divide by zero.
#[inline(always)]
fn prewarp(hz: f32, dt: f32) -> f32 {
    let (s, c) = sin_cos_approx(PI * clampf(hz * dt, 0.0, 0.499));
    s / c
}

/// Filter states that fade away end as subnormal numbers, which cost a hundred cycles each on a PC. The flight controller's
/// FPU flushes them to zero, and so do these filters.
#[inline(always)]
fn flush(v: f32) -> f32 {
    if v.abs() < 1e-20 {
        0.0
    } else {
        v
    }
}

#[derive(Clone, Copy, Default)]
pub struct Pt1 {
    pub state: f32,
    pub k: f32,
}
impl Pt1 {
    pub fn apply(&mut self, x: f32) -> f32 {
        self.state = flush(self.state + self.k * (x - self.state));
        self.state
    }
}

#[derive(Clone, Copy, Default)]
pub struct Pt2 {
    s1: f32,
    pub state: f32,
    pub k: f32,
}
impl Pt2 {
    pub fn apply(&mut self, x: f32) -> f32 {
        self.s1 = flush(self.s1 + self.k * (x - self.s1));
        self.state = flush(self.state + self.k * (self.s1 - self.state));
        self.state
    }
    /// Steady state at `x`.
    pub fn seed(&mut self, x: f32) {
        self.s1 = x;
        self.state = x;
    }
}

#[derive(Clone, Copy, Default)]
pub struct Pt3 {
    s1: f32,
    s2: f32,
    pub state: f32,
    pub k: f32,
}
impl Pt3 {
    #[inline]
    pub fn apply(&mut self, x: f32) -> f32 {
        self.s1 = flush(self.s1 + self.k * (x - self.s1));
        self.s2 = flush(self.s2 + self.k * (self.s1 - self.s2));
        self.state = flush(self.state + self.k * (self.s2 - self.state));
        self.state
    }
    /// Steady state at `x`.
    pub fn seed(&mut self, x: f32) {
        self.s1 = x;
        self.s2 = x;
        self.state = x;
    }
}

/// Betaflight's `lowpassFilterType_e`, in schema order, plus "off".
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum LpfKind {
    #[default]
    Off,
    Pt1,
    Svf,
    Pt2,
    Pt3,
}
impl LpfKind {
    pub fn from_param(v: f32) -> Self {
        match v as i32 {
            1 => LpfKind::Svf,
            2 => LpfKind::Pt2,
            3 => LpfKind::Pt3,
            _ => LpfKind::Pt1,
        }
    }
}

/// One of the configurable lowpass filters on all three axes. The state survives a change of cutoff; a change of the filter
/// type starts the new filter in the steady state of the old one, so live tuning never kicks the craft.
#[derive(Clone, Copy, Default)]
pub struct Lowpass3 {
    kind: LpfKind,
    k: f32,
    a1: f32,
    a2: f32,
    f: f32,
    s1: [f32; 3],
    s2: [f32; 3],
    s3: [f32; 3],
    out: [f32; 3],
}
impl Lowpass3 {
    pub fn configure(&mut self, kind: LpfKind, hz: f32, dt: f32) {
        if kind != self.kind {
            // an SVF at rest holds the signal in its second integrator and nothing in the first
            self.s1 = if kind == LpfKind::Svf { [0.0; 3] } else { self.out };
            self.s2 = self.out;
            self.s3 = self.out;
            self.kind = kind;
        }
        self.set_cutoff(hz, dt);
    }
    pub fn set_cutoff(&mut self, hz: f32, dt: f32) {
        match self.kind {
            LpfKind::Off => {}
            LpfKind::Pt1 => self.k = pt1_gain(hz, dt),
            LpfKind::Pt2 => self.k = pt2_gain(hz, dt),
            LpfKind::Pt3 => self.k = pt3_gain(hz, dt),
            LpfKind::Svf => {
                const INV_BUTTERWORTH_Q: f32 = core::f32::consts::SQRT_2;
                let f = prewarp(hz.min(0.475 / dt), dt);
                self.f = f;
                self.a1 = 1.0 / (1.0 + f * (f + INV_BUTTERWORTH_Q));
                self.a2 = f * self.a1;
            }
        }
    }
    pub fn is_on(&self) -> bool {
        self.kind != LpfKind::Off
    }
    #[inline]
    pub fn apply(&mut self, x: [f32; 3]) -> [f32; 3] {
        let k = self.k;
        match self.kind {
            LpfKind::Off => self.out = x,
            LpfKind::Pt1 => {
                for i in 0..3 {
                    self.s1[i] = flush(self.s1[i] + k * (x[i] - self.s1[i]));
                }
                self.out = self.s1;
            }
            LpfKind::Pt2 => {
                for i in 0..3 {
                    self.s1[i] = flush(self.s1[i] + k * (x[i] - self.s1[i]));
                    self.s2[i] = flush(self.s2[i] + k * (self.s1[i] - self.s2[i]));
                }
                self.out = self.s2;
            }
            LpfKind::Pt3 => {
                for i in 0..3 {
                    self.s1[i] = flush(self.s1[i] + k * (x[i] - self.s1[i]));
                    self.s2[i] = flush(self.s2[i] + k * (self.s1[i] - self.s2[i]));
                    self.s3[i] = flush(self.s3[i] + k * (self.s2[i] - self.s3[i]));
                }
                self.out = self.s3;
            }
            LpfKind::Svf => {
                for i in 0..3 {
                    let v3 = x[i] - self.s2[i];
                    let v1 = self.a1 * self.s1[i] + self.a2 * v3;
                    let v2 = self.s2[i] + self.f * v1;
                    self.s1[i] = flush(2.0 * v1 - self.s1[i]);
                    self.s2[i] = flush(2.0 * v2 - self.s2[i]);
                    self.out[i] = v2;
                }
            }
        }
        self.out
    }
}

/// SVF notch for one axis (`svfNotchFilter_t`). The first state is scaled by 1/Q, which saves a division per sample.
#[derive(Clone, Copy, Default)]
pub struct Notch {
    a1: f32,
    a2q: f32,
    fq: f32,
    ic1q: f32,
    ic2: f32,
}
impl Notch {
    /// A notch that has seen `x` for a long time: one that is switched on in flight must not answer with a step.
    pub fn settled(x: f32) -> Self {
        Notch { ic2: x, ..Default::default() }
    }
    pub fn set(&mut self, hz: f32, dt: f32, q: f32) {
        let f = prewarp(hz, dt);
        let inv_q = 1.0 / q;
        self.a1 = 1.0 / (1.0 + f * (f + inv_q));
        self.a2q = f * self.a1 * inv_q;
        self.fq = f * q;
    }
    #[inline(always)]
    pub fn apply(&mut self, x: f32) -> f32 {
        let v3 = x - self.ic2;
        let v1q = self.a1 * self.ic1q + self.a2q * v3;
        let v2 = self.ic2 + self.fq * v1q;
        self.ic1q = flush(2.0 * v1q - self.ic1q);
        self.ic2 = flush(2.0 * v2 - self.ic2);
        x - v1q
    }
}

/// A static notch on all three axes.
#[derive(Clone, Copy, Default)]
pub struct Notch3 {
    on: bool,
    n: [Notch; 3],
    /// Last sample while it is off.
    passed: [f32; 3],
}
impl Notch3 {
    /// `hz` or `cutoff` 0 turns it off. Frequencies above `nyquist` are pulled down like Betaflight does.
    pub fn configure(&mut self, hz: f32, cutoff: f32, nyquist: f32, dt: f32) {
        let hz = if hz <= nyquist {
            hz
        } else if cutoff < nyquist {
            nyquist
        } else {
            0.0
        };
        // a cutoff at or above the centre has no meaning and gives a negative Q
        let on = cutoff >= 1.0 && cutoff < hz;
        if on {
            let q = notch_q(hz, cutoff);
            if !self.on {
                self.n = self.passed.map(Notch::settled);
            }
            for n in &mut self.n {
                n.set(hz, dt, q);
            }
        }
        self.on = on;
    }
    #[inline]
    pub fn apply(&mut self, x: [f32; 3]) -> [f32; 3] {
        if !self.on {
            self.passed = x;
            return x;
        }
        [self.n[0].apply(x[0]), self.n[1].apply(x[1]), self.n[2].apply(x[2])]
    }
}

/// Notch with an adjustable depth, shared coefficients for all axes (`rpmNotch_t`).
#[derive(Clone, Copy, Default)]
pub struct RpmNotch {
    f: f32,
    a1: f32,
    a2: f32,
    wq: f32,
    ic1: [f32; 4],
    ic2: [f32; 4],
}
impl RpmNotch {
    /// See [`Notch::settled`].
    pub fn settled(x: [f32; 3]) -> Self {
        RpmNotch { ic2: [x[0], x[1], x[2], 0.0], ..Default::default() }
    }
    pub fn set(&mut self, hz: f32, dt: f32, q: f32, weight: f32) {
        let f = prewarp(hz, dt);
        let inv_q = 1.0 / q;
        self.f = f;
        self.a1 = 1.0 / (1.0 + f * (f + inv_q));
        self.a2 = f * self.a1;
        self.wq = inv_q * weight;
    }
    /// Four lanes although only three axes exist: the loop then maps onto one SIMD register, twelve times per gyro sample.
    #[inline(always)]
    pub fn apply(&mut self, x: &mut [f32; 4]) {
        let (a1, a2, f, wq) = (self.a1, self.a2, self.f, self.wq);
        for ((x, ic1), ic2) in x.iter_mut().zip(&mut self.ic1).zip(&mut self.ic2) {
            let v3 = *x - *ic2;
            let v1 = a1 * *ic1 + a2 * v3;
            let v2 = *ic2 + f * v1;
            *ic1 = flush(2.0 * v1 - *ic1);
            *ic2 = flush(2.0 * v2 - *ic2);
            *x -= wq * v1;
        }
    }
}

/// `laggedMovingAverage_t`: averages over what it has seen until the window is full.
#[derive(Clone, Copy, Default)]
pub struct MovingAverage {
    buf: [f32; 4],
    idx: usize,
    window: usize,
    primed: bool,
}
impl MovingAverage {
    /// `window` 1 to 4 samples. A new length starts over.
    pub fn configure(&mut self, window: usize) {
        let window = window.clamp(1, 4);
        if window != self.window {
            *self = MovingAverage { window, ..Default::default() };
        }
    }
    pub fn apply(&mut self, x: f32) -> f32 {
        self.buf[self.idx & 3] = x;
        self.idx += 1;
        if self.idx >= self.window {
            self.idx = 0;
            self.primed = true;
        }
        let n = if self.primed { self.window } else { self.idx };
        // summed afresh instead of kept as a running sum: at most four terms and no rounding error that builds up over a flight
        self.buf[..n.clamp(1, 4)].iter().sum::<f32>() / n.max(1) as f32
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const DT: f32 = 1.0 / 8000.0;

    /// Steady state gain of a filter for a sine, by correlation over whole periods after the start transient has died out.
    fn gain(hz: f32, mut f: impl FnMut(f32) -> f32) -> f32 {
        let period = (8000.0 / hz).round() as usize;
        let hz = 8000.0 / period as f32;
        let settle = 8000;
        let n = period * (8000 / period).max(4);
        let (mut re, mut im) = (0.0f64, 0.0f64);
        for i in 0..settle + n {
            let ph = 2.0 * core::f64::consts::PI * hz as f64 * i as f64 / 8000.0;
            let y = f(ph.sin() as f32) as f64;
            if i >= settle {
                re += y * ph.sin();
                im += y * ph.cos();
            }
        }
        ((re * re + im * im).sqrt() * 2.0 / n as f64) as f32
    }

    fn lowpass(kind: LpfKind, hz: f32) -> Lowpass3 {
        let mut f = Lowpass3::default();
        f.configure(kind, hz, DT);
        f
    }

    #[test]
    fn every_lowpass_is_3_db_down_at_its_cutoff_and_rolls_off_with_its_order() {
        for hz in [50.0, 100.0, 250.0] {
            for (kind, order) in [(LpfKind::Pt1, 1), (LpfKind::Svf, 2), (LpfKind::Pt2, 2), (LpfKind::Pt3, 3)] {
                let g = |at: f32| {
                    let mut f = lowpass(kind, hz);
                    gain(at, |x| f.apply([x, 0.0, 0.0])[0])
                };
                let at_cutoff = g(hz);
                // the implicit PT stages lose a little cutoff when it gets close to the loop rate, as they do in Betaflight
                let tol = if kind == LpfKind::Svf { 0.01 } else { 0.02 + hz * 3.0e-4 };
                assert!((at_cutoff - core::f32::consts::FRAC_1_SQRT_2).abs() < tol, "{kind:?} {hz} Hz: {at_cutoff}");
                assert!(g(hz * 0.05) > 0.98, "{kind:?} passes low frequencies");
                let slope_db = 20.0 * (g(hz * 4.0) / g(hz * 8.0)).log10();
                // per octave; the zero at Nyquist and the discrete poles bend it a little at 250 Hz
                assert!((slope_db - 6.02 * order as f32).abs() < 1.0 + order as f32 * hz / 100.0, "{kind:?} {hz}: {slope_db} dB/oct");
            }
        }
    }

    #[test]
    fn step_responses() {
        // PT1: 63.2 % after one time constant
        for hz in [20.0f32, 50.0, 100.0] {
            let mut f = lowpass(LpfKind::Pt1, hz);
            let n = (1.0 / (2.0 * PI * hz) / DT).round() as usize;
            let mut y = 0.0;
            for _ in 0..n {
                y = f.apply([1.0; 3])[1];
            }
            assert!((y - 0.632).abs() < 0.03, "{hz}: {y}");
        }
        // Butterworth: 4.3 % overshoot. Cascaded PT stages: none.
        for (kind, over) in [(LpfKind::Svf, 1.043), (LpfKind::Pt2, 1.0), (LpfKind::Pt3, 1.0), (LpfKind::Pt1, 1.0)] {
            let mut f = lowpass(kind, 80.0);
            let mut peak = 0.0f32;
            let mut y = 0.0;
            for _ in 0..4000 {
                y = f.apply([1.0; 3])[2];
                peak = peak.max(y);
            }
            assert!((y - 1.0).abs() < 1e-3 && (peak - over).abs() < 2e-3, "{kind:?} peak {peak} final {y}");
        }
    }

    #[test]
    fn golden_values_from_the_c_source() {
        // printed by the compiled filter.c for a 125 us loop
        assert!((pt1_gain(100.0, DT) - 0.072_820_51).abs() < 1e-7);
        assert!((pt2_gain(20.0, DT) - 0.023_825_135).abs() < 1e-7);
        assert!((pt3_gain(20.0, DT) - 0.029_889_617).abs() < 1e-7);
        assert_eq!(pt1_gain_from_delay(0.0, 0.004), 1.0);
        // default feedforward smoothing at 250 Hz gives back 1 - 0.65
        assert!((pt1_gain_from_delay(0.004 * 0.65 / 0.35, 0.004) - 0.35).abs() < 1e-6);
        assert!((notch_q(200.0, 150.0) - 1.714_285_7).abs() < 1e-6);
    }

    #[test]
    fn notches() {
        let mut n = Notch3::default();
        n.configure(200.0, 150.0, 3800.0, DT);
        let g = |hz| {
            let mut m = n;
            gain(hz, |x| m.apply([x, 0.0, 0.0])[0])
        };
        assert!(g(200.0) < 1e-3, "centre {}", g(200.0));
        assert!((g(150.0) - core::f32::consts::FRAC_1_SQRT_2).abs() < 0.02, "lower cutoff {}", g(150.0));
        assert!(g(20.0) > 0.99 && g(2000.0) > 0.98);
        // half weight halves the signal at the centre instead of removing it
        let mut r = RpmNotch::default();
        r.set(200.0, DT, 5.0, 0.5);
        assert!((gain(200.0, |x| { let mut v = [x, 0.0, 0.0, 0.0]; r.apply(&mut v); v[0] }) - 0.5).abs() < 1e-3);
        // above Nyquist
        n.configure(3900.0, 3000.0, 3800.0, DT);
        assert!(n.on);
        n.configure(3900.0, 3850.0, 3800.0, DT);
        assert!(!n.on);
    }

    #[test]
    fn a_type_change_in_flight_does_not_step() {
        let mut f = lowpass(LpfKind::Pt1, 100.0);
        for _ in 0..2000 {
            f.apply([300.0, -50.0, 7.0]);
        }
        for kind in [LpfKind::Svf, LpfKind::Pt3, LpfKind::Off, LpfKind::Pt2, LpfKind::Svf, LpfKind::Pt1] {
            f.configure(kind, 60.0, DT);
            let y = f.apply([300.0, -50.0, 7.0]);
            assert!((y[0] - 300.0).abs() < 0.01 && (y[1] + 50.0).abs() < 0.01, "{kind:?} {y:?}");
        }
    }

    #[test]
    fn moving_average_primes_like_betaflight() {
        let mut m = MovingAverage::default();
        m.configure(3);
        assert_eq!([m.apply(3.0), m.apply(6.0), m.apply(9.0), m.apply(12.0)], [3.0, 4.5, 6.0, 9.0]);
    }
}
