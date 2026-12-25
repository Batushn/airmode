//! Port of the gyro path: `sensors/gyro.c`, `gyro_filter_impl.c`, `flight/rpm_filter.c` and yaw spin detection.
use crate::dyn_notch::DynNotch;
use crate::filter::{pt1_gain, LpfKind, Lowpass3, Notch3, RpmNotch};
use am_core::{clampf, p, Params};

const MOTORS: usize = 4;
const HARMONICS_MAX: usize = 3;
/// `gyro_lpf1_dyn_expo`, Betaflight's default.
const GYRO_LPF1_DYN_EXPO: f32 = 5.0;
const IMU_LOWPASS_HZ: f32 = 200.0;
/// All motors have to be updated once within this time, however many loops that takes.
const RPM_UPDATE_TIME_S: f32 = 0.001;

/// 95 % of Nyquist, the highest frequency a filter may be set to.
fn nyquist95(dt: f32) -> f32 {
    (0.5 / dt * 0.95).floor()
}

/// Sets up a configurable lowpass, returns whether it is active.
pub fn configure_lowpass(f: &mut Lowpass3, kind: f32, hz: f32, dt: f32) -> bool {
    let kind = LpfKind::from_param(kind);
    let on = hz > 0.0 && (kind != LpfKind::Svf || hz <= nyquist95(dt));
    f.configure(if on { kind } else { LpfKind::Off }, hz, dt);
    on
}

/// Sets up a lowpass whose cutoff moves with the throttle in `range`. The fixed cutoff counts when there is no valid range.
pub fn configure_dynamic_lowpass(f: &mut Lowpass3, kind: f32, fixed_hz: f32, range: [f32; 2], expo: f32, dt: f32) -> DynLpf {
    let [min, max] = range;
    let min = if min > max { 0.0 } else { min };
    configure_lowpass(f, kind, if min > 0.0 { min } else { fixed_hz }, dt);
    DynLpf { min, max, expo: clampf(expo, 0.0, 10.0) }
}

pub fn configure_notch(f: &mut Notch3, hz: f32, cutoff: f32, dt: f32) {
    f.configure(hz, cutoff, nyquist95(dt), dt);
}

/// Cutoff of a throttle dependent lowpass.
#[derive(Clone, Copy, Default)]
pub struct DynLpf {
    min: f32,
    max: f32,
    expo: f32,
}
impl DynLpf {
    /// Does nothing when `min` is 0, the dynamic part is off then.
    pub fn update(&self, f: &mut Lowpass3, throttle: f32, dt: f32) {
        if self.min <= 0.0 {
            return;
        }
        let t = throttle;
        let hz = if self.expo > 0.0 {
            (self.max - self.min) * (t * (1.0 - t) * self.expo / 10.0 + t) + self.min
        } else {
            (t * (1.0 - t * t / 3.0) * 1.5 * self.max).max(self.min)
        };
        f.set_cutoff(hz, dt);
    }
}

/// One notch per motor and harmonic, placed with the motor telemetry.
struct RpmFilter {
    harmonics: usize,
    weights: [f32; HARMONICS_MAX],
    min_hz: f32,
    max_hz: f32,
    fade_hz: f32,
    q: f32,
    dt: f32,
    updates_per_loop: usize,
    notch: [[RpmNotch; MOTORS]; HARMONICS_MAX],
    motor: usize,
    harmonic: usize,
}

impl RpmFilter {
    /// `rate` is what the gyro shows at the moment, new notches start with it.
    fn configure(&mut self, q: &Params, dt: f32, rate: [f32; 3]) {
        let old = self.harmonics;
        let old_weights = self.weights;
        self.harmonics = clampf(q[p::FC_RPM_HARMONICS], 0.0, HARMONICS_MAX as f32) as usize;
        self.max_hz = 0.48 / dt;
        self.min_hz = clampf(q[p::FC_RPM_MIN_HZ], 1.0, self.max_hz);
        self.fade_hz = q[p::FC_RPM_FADE_RANGE].max(0.0);
        self.q = (q[p::FC_RPM_Q] / 100.0).max(0.01);
        self.dt = dt;
        self.weights = [p::FC_RPM_WEIGHT1, p::FC_RPM_WEIGHT2, p::FC_RPM_WEIGHT3].map(|i| clampf(q[i] / 100.0, 0.0, 1.0));
        self.updates_per_loop = ((MOTORS * self.harmonics) as f32 / (RPM_UPDATE_TIME_S / dt)).ceil() as usize;
        for h in 0..self.harmonics {
            if h < old && old_weights[h] > 0.0 {
                continue;
            }
            for n in &mut self.notch[h] {
                // weight 0 until the first telemetry value arrives
                *n = RpmNotch::settled(rate);
                n.set(clampf(self.min_hz * (h + 1) as f32, self.min_hz, self.max_hz), dt, self.q, 0.0);
            }
        }
        if old != self.harmonics {
            self.motor = 0;
            self.harmonic = 0;
        }
    }

    fn update(&mut self, motor_hz: &[f32; MOTORS]) {
        for _ in 0..self.updates_per_loop {
            let h = self.harmonic;
            if self.weights[h] > 0.0 {
                let hz = clampf((h + 1) as f32 * motor_hz[self.motor], self.min_hz, self.max_hz);
                let margin = hz - self.min_hz;
                let mut weight = 1.0;
                if margin < self.fade_hz {
                    weight = margin / self.fade_hz;
                }
                self.notch[h][self.motor].set(hz, self.dt, self.q, weight * self.weights[h]);
            }
            self.harmonic = (h + 1) % self.harmonics;
            if self.harmonic == 0 {
                self.motor = (self.motor + 1) % MOTORS;
            }
        }
    }

    #[inline]
    fn apply(&mut self, x: [f32; 3]) -> [f32; 3] {
        let mut v = [x[0], x[1], x[2], 0.0];
        for h in 0..self.harmonics {
            if self.weights[h] > 0.0 {
                for n in &mut self.notch[h] {
                    n.apply(&mut v);
                }
            }
        }
        [v[0], v[1], v[2]]
    }
}

pub struct Gyro {
    /// Seconds per filter run, which is one PID loop.
    dt: f32,
    // at the gyro rate
    lpf2: Lowpass3,
    sample: [f32; 3],
    sample_count: u32,
    // at the PID rate
    rpm: RpmFilter,
    motor_lpf: [f32; MOTORS],
    motor_k: f32,
    notch1: Notch3,
    notch2: Notch3,
    lpf1: Lowpass3,
    lpf1_dyn: DynLpf,
    dyn_notch: DynNotch,
    imu_lpf: Lowpass3,
    /// Filtered gyro in deg/s, Betaflight's `gyroADCf`.
    pub filtered: [f32; 3],
    /// Lowpassed further for the attitude estimator.
    pub for_imu: [f32; 3],

    yaw_spin_threshold: f32,
    yaw_spin_quiet_s: f32,
    pub yaw_spin: bool,
}

impl Gyro {
    pub fn new(q: &Params, gyro_dt: f32, dt: f32, max_yaw_rate: f32) -> Self {
        let mut g = Gyro {
            dt,
            lpf2: Lowpass3::default(),
            sample: [0.0; 3],
            sample_count: 0,
            rpm: RpmFilter {
                harmonics: 0,
                weights: [0.0; HARMONICS_MAX],
                min_hz: 0.0,
                max_hz: 0.0,
                fade_hz: 0.0,
                q: 1.0,
                dt,
                updates_per_loop: 0,
                notch: [[RpmNotch::default(); MOTORS]; HARMONICS_MAX],
                motor: 0,
                harmonic: 0,
            },
            motor_lpf: [0.0; MOTORS],
            motor_k: 1.0,
            notch1: Notch3::default(),
            notch2: Notch3::default(),
            lpf1: Lowpass3::default(),
            lpf1_dyn: DynLpf::default(),
            dyn_notch: DynNotch::new(),
            imu_lpf: Lowpass3::default(),
            filtered: [0.0; 3],
            for_imu: [0.0; 3],
            yaw_spin_threshold: 1950.0,
            yaw_spin_quiet_s: 0.0,
            yaw_spin: false,
        };
        g.configure(q, gyro_dt, dt, max_yaw_rate);
        g
    }

    pub fn configure(&mut self, q: &Params, gyro_dt: f32, dt: f32, max_yaw_rate: f32) {
        self.dt = dt;
        let was_on = self.lpf2.is_on();
        let on = configure_lowpass(&mut self.lpf2, q[p::FC_GYRO_LPF2_TYPE], q[p::FC_GYRO_LPF2_HZ], gyro_dt);
        if was_on != on {
            // `sample` is a filter output in one mode and a sum in the other
            self.sample = [0.0; 3];
            self.sample_count = 0;
        }
        self.rpm.configure(q, dt, self.filtered);
        self.motor_k = pt1_gain(q[p::FC_RPM_LPF_HZ].max(1.0), dt);
        configure_notch(&mut self.notch1, q[p::FC_GYRO_NOTCH1_HZ], q[p::FC_GYRO_NOTCH1_CUTOFF], dt);
        configure_notch(&mut self.notch2, q[p::FC_GYRO_NOTCH2_HZ], q[p::FC_GYRO_NOTCH2_CUTOFF], dt);
        let range = [q[p::FC_GYRO_LPF1_DYN_MIN], q[p::FC_GYRO_LPF1_DYN_MAX]];
        let (kind, fixed) = (q[p::FC_GYRO_LPF1_TYPE], q[p::FC_GYRO_LPF1_STATIC_HZ]);
        self.lpf1_dyn = configure_dynamic_lowpass(&mut self.lpf1, kind, fixed, range, GYRO_LPF1_DYN_EXPO, dt);
        self.dyn_notch.configure(
            q[p::FC_DYN_NOTCH_COUNT],
            q[p::FC_DYN_NOTCH_Q],
            q[p::FC_DYN_NOTCH_MIN],
            q[p::FC_DYN_NOTCH_MAX],
            (1.0 / dt).round(),
            self.filtered,
        );
        self.imu_lpf.configure(LpfKind::Pt1, IMU_LOWPASS_HZ, dt);
        // automatic yaw spin recovery: 25 % or at least 200 deg/s above what the rates allow
        let max_yaw_rate = max_yaw_rate.floor();
        self.yaw_spin_threshold = clampf(max_yaw_rate + (max_yaw_rate / 4.0).max(200.0), 500.0, 1950.0);
    }

    /// `gyroUpdate()`, on every gyro loop. Lowpass 2 runs here because it is the anti-aliasing filter for the slower PID loop.
    #[inline]
    pub fn push(&mut self, raw: [f32; 3]) {
        if self.lpf2.is_on() {
            self.sample = self.lpf2.apply(raw);
        } else {
            for (s, r) in self.sample.iter_mut().zip(raw) {
                *s += r;
            }
            self.sample_count += 1;
        }
    }

    /// `gyroFiltering()`, once per PID loop. `rpm` is the mechanical speed of the motors.
    pub fn filter(&mut self, rpm: &[f32; MOTORS]) {
        let mut x = self.sample;
        if !self.lpf2.is_on() {
            let n = self.sample_count.max(1) as f32;
            x = x.map(|v| v / n);
            self.sample = [0.0; 3];
            self.sample_count = 0;
        }
        for (f, rpm) in self.motor_lpf.iter_mut().zip(rpm) {
            *f += self.motor_k * (rpm / 60.0 - *f);
        }
        if self.rpm.harmonics > 0 {
            self.rpm.update(&self.motor_lpf);
            x = self.rpm.apply(x);
        }
        x = self.notch1.apply(x);
        x = self.notch2.apply(x);
        x = self.lpf1.apply(x);
        if self.dyn_notch.is_on() {
            x = self.dyn_notch.apply(x);
            self.dyn_notch.update();
        }
        self.filtered = x;
        self.for_imu = self.imu_lpf.apply(x);
        self.check_yaw_spin();
    }

    fn check_yaw_spin(&mut self) {
        let rate = self.filtered[2].abs();
        if self.yaw_spin {
            if rate < self.yaw_spin_threshold - 100.0 {
                self.yaw_spin_quiet_s += self.dt;
                // half a loop of tolerance, because the sum of the loop times is not exact
                if self.yaw_spin_quiet_s > 0.02 + 0.5 * self.dt {
                    self.yaw_spin = false;
                }
            } else {
                self.yaw_spin_quiet_s = 0.0;
            }
        } else if rate.floor() > self.yaw_spin_threshold {
            self.yaw_spin = true;
            self.yaw_spin_quiet_s = 0.0;
        }
    }

    pub fn update_dyn_lpf(&mut self, throttle: f32) {
        self.lpf1_dyn.update(&mut self.lpf1, throttle, self.dt);
    }

    /// Slowest motor in Hz, after the telemetry lowpass.
    pub fn min_motor_hz(&self) -> f32 {
        self.motor_lpf.iter().copied().fold(f32::MAX, f32::min)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use am_core::PARAM_DEFAULTS;

    fn only(set: &[(usize, f32)]) -> Params {
        let mut q = PARAM_DEFAULTS;
        for i in [
            p::FC_GYRO_LPF1_DYN_MIN,
            p::FC_GYRO_LPF1_STATIC_HZ,
            p::FC_GYRO_LPF2_HZ,
            p::FC_RPM_HARMONICS,
            p::FC_DYN_NOTCH_COUNT,
        ] {
            q[i] = 0.0;
        }
        for &(i, v) in set {
            q[i] = v;
        }
        q
    }

    /// Amplitude that is left of a 100 deg/s vibration at `hz` with all motors at `rpm`.
    fn residue(q: &Params, hz: f64, rpm: f32) -> f32 {
        let dt = 1.0 / 8000.0;
        let mut g = Gyro::new(q, dt, dt, 670.0);
        let mut peak = 0.0f32;
        for i in 0..16000 {
            let v = 100.0 * (2.0 * core::f64::consts::PI * hz * i as f64 / 8000.0).sin() as f32;
            g.push([v, v, v]);
            g.filter(&[rpm; 4]);
            if i > 12000 {
                peak = peak.max(g.filtered[1].abs());
            }
        }
        peak
    }

    #[test]
    fn rpm_notches_remove_the_harmonics() {
        let q = only(&[(p::FC_RPM_HARMONICS, 3.0)]);
        let rpm = 18000.0; // 300 Hz
        for h in [300.0, 600.0, 900.0] {
            let left = residue(&q, h, rpm);
            assert!(left < 0.1, "{h} Hz: {left}");
        }
        // four notches of Q 5: narrow enough to leave the rest alone
        assert!(residue(&q, 60.0, rpm) > 99.0, "{}", residue(&q, 60.0, rpm));
        // off weights and the fade below min + range
        let q = only(&[(p::FC_RPM_HARMONICS, 3.0), (p::FC_RPM_WEIGHT2, 0.0)]);
        assert!(residue(&q, 600.0, rpm) > 50.0);
        let q = only(&[(p::FC_RPM_HARMONICS, 1.0)]);
        let half = residue(&q, 125.0, 125.0 * 60.0); // half way through the 100..150 Hz fade: four notches at 50 %
        assert!((half - 100.0 / 16.0).abs() < 0.5, "{half}");
        assert!(residue(&q, 100.0, 100.0 * 60.0) > 99.0, "at min_hz the notch is gone");
    }

    #[test]
    fn default_chain_delay_is_small() {
        // phase lag at 50 Hz of the default chain with the motors at cruise speed
        let dt = 1.0 / 8000.0;
        let mut g = Gyro::new(&PARAM_DEFAULTS, dt, dt, 670.0);
        let (mut re, mut im) = (0.0f64, 0.0f64);
        for i in 0..16000 {
            let ph = 2.0 * core::f64::consts::PI * 50.0 * i as f64 / 8000.0;
            g.push([100.0 * ph.sin() as f32, 0.0, 0.0]);
            g.filter(&[21000.0; 4]);
            if i >= 8000 {
                re += g.filtered[0] as f64 * ph.sin();
                im += g.filtered[0] as f64 * ph.cos();
            }
        }
        let delay_ms = -im.atan2(re) / (2.0 * core::f64::consts::PI * 50.0) * 1e3;
        println!("gyro filter delay at 50 Hz: {delay_ms:.2} ms");
        assert!((0.9..2.6).contains(&delay_ms), "{delay_ms}");
    }

    #[test]
    fn pid_denominator_averages_or_uses_lowpass_2() {
        let (g_dt, dt) = (1.0 / 8000.0, 1.0 / 2000.0);
        let mut g = Gyro::new(&only(&[]), g_dt, dt, 670.0);
        for v in [1.0, 2.0, 3.0, 6.0] {
            g.push([v; 3]);
        }
        g.filter(&[0.0; 4]);
        assert_eq!(g.filtered, [3.0; 3]);
        g.push([8.0; 3]);
        g.filter(&[0.0; 4]);
        assert_eq!(g.filtered, [8.0; 3]);
    }

    #[test]
    fn yaw_spin_is_detected_and_released() {
        let dt = 1.0 / 8000.0;
        let mut g = Gyro::new(&only(&[]), dt, dt, 670.0);
        let mut run = |rate: f32, n: usize| {
            for _ in 0..n {
                g.push([0.0, 0.0, rate]);
                g.filter(&[0.0; 4]);
            }
            g.yaw_spin
        };
        assert!(!run(860.0, 100));
        assert!(run(-880.0, 1));
        assert!(run(-700.0, 150), "20 ms below the release rate are needed");
        assert!(!run(-700.0, 20));
    }

    #[test]
    fn dynamic_lowpass_opens_with_throttle() {
        let d = DynLpf { min: 250.0, max: 500.0, expo: 5.0 };
        let mut f = Lowpass3::default();
        f.configure(LpfKind::Pt1, 250.0, 1.25e-4);
        d.update(&mut f, 0.0, 1.25e-4);
        let lo = f.apply([1.0; 3])[0];
        assert!((lo - pt1_gain(250.0, 1.25e-4)).abs() < 1e-6);
        let mut f = Lowpass3::default();
        f.configure(LpfKind::Pt1, 250.0, 1.25e-4);
        d.update(&mut f, 0.5, 1.25e-4);
        // 0.5 + 0.25 * 0.5 of the way up
        assert!((f.apply([1.0; 3])[0] - pt1_gain(406.25, 1.25e-4)).abs() < 1e-6);
    }
}
