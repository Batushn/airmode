//! Port of `fc/rc.c`: packet rate detection, stick commands, rate setpoints, feedforward and RC smoothing.
//! Works in Betaflight's signs, where a positive yaw turns to the left.
use crate::filter::{pt1_gain_from_delay, pt3_gain, MovingAverage, Pt1, Pt3};
use crate::maths::{apply_deadband, median7};
use crate::rates::{AxisRates, ThrottleCurve};
use am_core::{clampf, p, Params};

pub const YAW: usize = 2;

const RX_INTERVAL_MIN_US: f32 = 800.0;
const RX_INTERVAL_MAX_US: f32 = 65500.0;
const RX_INTERVAL_MEDIAN_COUNT: usize = 7;
const MIN_SMOOTHING_CUTOFF_HZ: f32 = 15.0;
/// Yaw feedforward hold: Betaflight's defaults, not exposed as parameters.
const FF_YAW_HOLD_GAIN: f32 = 15.0;
const FF_YAW_HOLD_TIME_S: f32 = 0.1;
/// `min_check` 1050 us as a stick position of 0..1.
pub const MIN_CHECK: f32 = 0.05;

/// Microseconds of stick travel in the normalised range of -1..1.
fn us_span(us: f32) -> f32 {
    us / 500.0
}

#[derive(Clone, Copy, Default)]
struct FeedforwardAxis {
    prev_command: f32,
    prev_setpoint: f32,
    prev_speed: f32,
    prev_delta_abs: f32,
    speed: Pt1,
    delta: Pt1,
    average: MovingAverage,
    raw: f32,
    smoothed: f32,
    lpf: Pt3,
}

#[derive(Clone, Copy, Default)]
struct FeedforwardConfig {
    transition: f32,
    /// Smoothing time constant, normalised to a 250 Hz link so that the setting feels the same at any packet rate.
    tau: f32,
    jitter_inv: f32,
    boost: f32,
    max_rate_limit: f32,
    average_window: usize,
}

pub struct Rc {
    rates: [AxisRates; 3],
    max_rate: [f32; 3],
    curve: ThrottleCurve,
    deadband: [f32; 3],
    smoothing: bool,
    auto_factor: f32,
    manual_cutoff: f32,
    dt: f32,
    ff_cfg: FeedforwardConfig,

    // packet rate
    since_packet_us: f32,
    had_packet: bool,
    interval_us: f32,
    interval_valid: bool,
    intervals: [f32; RX_INTERVAL_MEDIAN_COUNT],
    interval_idx: usize,
    rate_hz: f32,
    valid_count: u32,
    outlier_count: u32,
    outlier_sign: f32,
    cutoffs_pending: bool,

    // sticks
    data_new: bool,
    command: [f32; 3],
    throttle_command: f32,
    throttle: f32,
    raw_setpoint: [f32; 3],
    setpoint: [f32; 3],
    setpoint_lpf: [Pt3; 3],
    throttle_lpf: Pt3,
    deflection: [f32; 3],
    deflection_smoothed: [f32; 2],
    deflection_lpf: [Pt3; 2],
    ff: [FeedforwardAxis; 3],
    yaw_hold_lpf: Pt1,
}

impl Rc {
    pub fn new(q: &Params, dt: f32) -> Self {
        let mut rc = Rc {
            rates: core::array::from_fn(|a| AxisRates::from_params(q, a)),
            max_rate: [1.0; 3],
            curve: ThrottleCurve::from_params(q),
            deadband: [0.0; 3],
            smoothing: true,
            auto_factor: 0.0,
            manual_cutoff: 0.0,
            dt,
            ff_cfg: FeedforwardConfig::default(),
            since_packet_us: 0.0,
            had_packet: false,
            interval_us: RX_INTERVAL_MAX_US,
            interval_valid: false,
            intervals: [0.0; RX_INTERVAL_MEDIAN_COUNT],
            interval_idx: 0,
            rate_hz: 100.0,
            valid_count: 0,
            outlier_count: 0,
            outlier_sign: 1.0,
            cutoffs_pending: true,
            data_new: false,
            command: [0.0; 3],
            throttle_command: 0.0,
            throttle: 0.0,
            raw_setpoint: [0.0; 3],
            setpoint: [0.0; 3],
            setpoint_lpf: [Pt3::default(); 3],
            throttle_lpf: Pt3::default(),
            deflection: [0.0; 3],
            deflection_smoothed: [0.0; 2],
            deflection_lpf: [Pt3::default(); 2],
            ff: [FeedforwardAxis::default(); 3],
            yaw_hold_lpf: Pt1::default(),
        };
        rc.configure(q, dt);
        rc
    }

    pub fn configure(&mut self, q: &Params, dt: f32) {
        self.rates = core::array::from_fn(|a| AxisRates::from_params(q, a));
        self.max_rate = self.rates.map(|r| r.max_rate());
        self.curve = ThrottleCurve::from_params(q);
        let rp = us_span(clampf(q[p::RX_DEADBAND], 0.0, 100.0));
        self.deadband = [rp, rp, us_span(clampf(q[p::RX_YAW_DEADBAND], 0.0, 100.0))];
        self.smoothing = q[p::RX_SMOOTHING] > 0.5;
        self.auto_factor = 1.5 / (1.0 + q[p::RX_SMOOTHING_AUTO].max(0.0) / 10.0);
        self.manual_cutoff = q[p::RX_SMOOTHING_CUTOFF].max(0.0);
        self.dt = dt;
        let smooth = clampf(q[p::FC_FF_SMOOTH_FACTOR], 0.0, 95.0) * 0.01;
        self.ff_cfg = FeedforwardConfig {
            transition: clampf(q[p::FC_FF_TRANSITION], 0.0, 100.0) / 100.0,
            tau: (1.0 / 250.0) * smooth / (1.0 - smooth),
            jitter_inv: 1.0 / us_span(1.0 + q[p::FC_FF_JITTER_FACTOR].max(0.0)),
            boost: 0.001 * q[p::FC_FF_BOOST],
            max_rate_limit: q[p::FC_FF_MAX_RATE_LIMIT].max(0.0),
            average_window: clampf(q[p::FC_FF_AVERAGING], 0.0, 3.0) as usize + 1,
        };
        for f in &mut self.ff {
            f.average.configure(self.ff_cfg.average_window);
        }
        if !self.cutoffs_pending {
            self.update_cutoffs();
        }
    }

    /// Time passes on every gyro loop, packets arrive in between.
    pub fn tick(&mut self, dt_us: f32) {
        self.since_packet_us = (self.since_packet_us + dt_us).min(10.0 * RX_INTERVAL_MAX_US);
    }

    /// `updateRcRefreshRate()` and `updateRcCommands()`. `sticks` in pilot signs, `received` is false for substituted failsafe values.
    pub fn packet(&mut self, sticks: [f32; 3], throttle: f32, received: bool) {
        let delta = if self.had_packet { self.since_packet_us } else { 0.0 };
        self.interval_us = clampf(delta, RX_INTERVAL_MIN_US, RX_INTERVAL_MAX_US);
        self.interval_valid = received && delta == self.interval_us;
        if received {
            self.since_packet_us = 0.0;
            self.had_packet = true;
        }
        self.data_new = true;
        for axis in 0..3 {
            let v = if axis == YAW { -sticks[axis] } else { sticks[axis] };
            self.command[axis] = apply_deadband(clampf(v, -1.0, 1.0), self.deadband[axis]) / (1.0 - self.deadband[axis]);
        }
        self.throttle_command = self.curve.lookup((clampf(throttle, MIN_CHECK, 1.0) - MIN_CHECK) / (1.0 - MIN_CHECK));
        if !self.smoothing {
            self.throttle = self.throttle_command;
        }
    }

    /// Takes the median of the last intervals: links that skip a slot for telemetry would otherwise never settle.
    fn median_rate_hz(&mut self) -> f32 {
        if self.intervals[self.interval_idx] == 0.0 {
            self.intervals = [self.interval_us; RX_INTERVAL_MEDIAN_COUNT];
        }
        self.intervals[self.interval_idx] = self.interval_us;
        self.interval_idx = (self.interval_idx + 1) % RX_INTERVAL_MEDIAN_COUNT;
        1e6 / median7(&self.intervals)
    }

    /// `shouldUpdateSmoothing()`: follows the packet rate and reports when the cutoffs should follow it.
    fn track_packet_rate(&mut self) -> bool {
        if !self.interval_valid {
            self.valid_count = 0;
            self.outlier_count = 0;
            return false;
        }
        let rate = self.median_rate_hz();
        let delta = rate - self.rate_hz;
        if delta.abs() > self.rate_hz * 0.2 {
            let sign = if delta < 0.0 { -1.0 } else { 1.0 };
            if self.outlier_count == 0 {
                self.outlier_sign = sign;
                self.outlier_count = 1;
            } else if sign != self.outlier_sign {
                self.outlier_sign = sign;
                self.outlier_count = 0;
            } else {
                self.outlier_count += 1;
            }
            self.valid_count = 0;
        } else {
            self.rate_hz += 0.1 * delta;
            self.valid_count += 1;
            self.outlier_count = 0;
        }
        if self.valid_count >= 3 {
            self.valid_count = 0;
            return true;
        }
        if self.outlier_count >= 3 {
            self.rate_hz = rate;
            self.outlier_count = 0;
        }
        false
    }

    fn update_cutoffs(&mut self) {
        let k = pt1_gain_from_delay(self.ff_cfg.tau, 1.0 / self.rate_hz);
        for f in &mut self.ff {
            f.speed.k = k;
            f.delta.k = k;
        }
        // whole numbers, because the C code keeps cutoffs in integers
        let auto = (self.rate_hz * self.auto_factor).max(MIN_SMOOTHING_CUTOFF_HZ).trunc();
        let k_setpoint = pt3_gain(if self.manual_cutoff > 0.0 { self.manual_cutoff } else { auto }, self.dt);
        for axis in 0..3 {
            self.setpoint_lpf[axis].k = k_setpoint;
            self.ff[axis].lpf.k = k_setpoint;
        }
        for f in &mut self.deflection_lpf {
            f.k = k_setpoint;
        }
        self.throttle_lpf.k = pt3_gain(auto, self.dt);
    }

    /// `processRcCommand()`, once per PID loop. `yaw_rate` replaces the yaw stick while the autopilot holds the heading.
    pub fn update(&mut self, yaw_rate: Option<f32>, horizon: bool) {
        if self.data_new {
            self.data_new = false;
            if self.track_packet_rate() || self.cutoffs_pending {
                self.cutoffs_pending = false;
                self.update_cutoffs();
            }
            for axis in 0..3 {
                let rate = match yaw_rate {
                    Some(rate) if axis == YAW => {
                        self.deflection[axis] = 0.0;
                        rate
                    }
                    _ => {
                        self.deflection[axis] = self.command[axis];
                        self.rates[axis].raw(self.command[axis])
                    }
                };
                let limit = self.rates[axis].limit;
                self.raw_setpoint[axis] = clampf(rate, -limit, limit);
                self.feedforward(axis);
            }
        }
        if !self.smoothing {
            return;
        }
        self.throttle = self.throttle_lpf.apply(self.throttle_command);
        for axis in 0..3 {
            self.setpoint[axis] = self.setpoint_lpf[axis].apply(self.raw_setpoint[axis]);
            let f = &mut self.ff[axis];
            f.smoothed = f.lpf.apply(f.raw);
        }
        for axis in 0..2 {
            // Horizon fades with the deflection, so only there it has to be smooth
            self.deflection_smoothed[axis] =
                if horizon { self.deflection_lpf[axis].apply(self.deflection[axis]) } else { self.deflection[axis] };
        }
    }

    /// `calculateFeedforward()` for links without duplicate packets (CRSF).
    fn feedforward(&mut self, axis: usize) {
        let cfg = self.ff_cfg;
        let setpoint = self.raw_setpoint[axis];
        let rx_rate = 1e6 / self.interval_us;
        let f = &mut self.ff[axis];
        let command_delta = (self.command[axis] - f.prev_command).abs();
        let speed = (setpoint - f.prev_setpoint) * rx_rate;
        f.prev_command = self.command[axis];
        f.prev_setpoint = setpoint;

        let jitter = (((command_delta + f.prev_delta_abs) * 0.5 + us_span(1.0)) * cfg.jitter_inv).min(1.0);
        f.prev_delta_abs = command_delta;

        let speed = f.speed.apply(speed);
        let accel = f.delta.apply(speed - f.prev_speed);
        f.prev_speed = speed;

        let mut ff = speed;
        if axis != YAW {
            ff += accel * rx_rate * cfg.boost;
            ff *= jitter;
            if cfg.max_rate_limit > 0.0 && ff * setpoint > 0.0 {
                let limit = (self.max_rate[axis] - setpoint.abs()) * cfg.max_rate_limit;
                ff = if limit > 0.0 { clampf(ff, -limit, limit) } else { 0.0 };
            }
        } else {
            ff *= jitter;
            self.yaw_hold_lpf.k = pt1_gain_from_delay(FF_YAW_HOLD_TIME_S, self.interval_us * 1e-6);
            ff += FF_YAW_HOLD_GAIN * (setpoint - self.yaw_hold_lpf.apply(setpoint));
        }
        let deflection = self.deflection[axis].abs();
        if deflection < cfg.transition {
            ff *= deflection / cfg.transition;
        }
        f.raw = if cfg.average_window > 1 { f.average.apply(ff) } else { ff };
    }

    /// Smoothed setpoint, deg/s.
    pub fn setpoint(&self, axis: usize) -> f32 {
        if self.smoothing {
            self.setpoint[axis]
        } else {
            self.raw_setpoint[axis]
        }
    }
    /// Smoothed feedforward, deg/s per second.
    pub fn feedforward_rate(&self, axis: usize) -> f32 {
        if self.smoothing {
            self.ff[axis].smoothed
        } else {
            self.ff[axis].raw
        }
    }
    /// Stick position after the deadband, -1..1.
    pub fn deflection(&self, axis: usize) -> f32 {
        if self.smoothing && axis < YAW {
            self.deflection_smoothed[axis]
        } else {
            self.deflection[axis]
        }
    }
    /// The same without any smoothing, as of the last packet.
    pub fn command(&self, axis: usize) -> f32 {
        self.command[axis]
    }
    /// Throttle after the curve and the smoothing, 0..1.
    pub fn throttle(&self) -> f32 {
        self.throttle
    }
    pub fn max_rate(&self, axis: usize) -> f32 {
        self.max_rate[axis]
    }
    pub fn curve(&self) -> &ThrottleCurve {
        &self.curve
    }
    /// Smoothed packet rate estimate.
    #[cfg(test)]
    pub fn packet_rate(&self) -> f32 {
        self.rate_hz
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use am_core::PARAM_DEFAULTS;

    const DT: f32 = 1.0 / 8000.0;

    /// Runs `n` loops with a packet every `every` loops; `stick` gives the roll and yaw position at a time.
    fn fly(rc: &mut Rc, n: usize, every: usize, mut stick: impl FnMut(f32) -> f32, mut each: impl FnMut(f32, &Rc)) {
        for i in 0..n {
            let t = i as f32 * DT;
            rc.tick(125.0);
            if i % every == 0 {
                rc.packet([stick(t), 0.0, stick(t)], 0.5, true);
            }
            rc.update(None, false);
            each(t, rc);
        }
    }

    #[test]
    fn finds_the_packet_rate_and_its_smoothing_cutoff() {
        for (every, hz) in [(160, 50.0), (32, 250.0), (16, 500.0), (8, 1000.0)] {
            let mut rc = Rc::new(&PARAM_DEFAULTS, DT);
            fly(&mut rc, 8000, every, |_| 0.0, |_, _| {});
            assert!((rc.packet_rate() - hz).abs() < 0.01 * hz, "{hz}: {}", rc.packet_rate());
            // 1.5 / (1 + 30 / 10) of the packet rate in whole Hz, at least 15 Hz
            let want = pt3_gain((hz * 0.375).max(15.0).trunc(), DT);
            assert!((rc.setpoint_lpf[0].k - want).abs() < 0.02 * want);
        }
        // one dropped packet in ten changes nothing
        let mut rc = Rc::new(&PARAM_DEFAULTS, DT);
        for i in 0..16000 {
            rc.tick(125.0);
            if i % 32 == 0 && i % 320 != 0 {
                rc.packet([0.0; 3], 0.0, true);
            }
            rc.update(None, false);
        }
        assert!((rc.packet_rate() - 250.0).abs() < 2.0, "{}", rc.packet_rate());
    }

    #[test]
    fn setpoint_follows_the_stick_with_the_right_signs() {
        let mut rc = Rc::new(&PARAM_DEFAULTS, DT);
        fly(&mut rc, 8000, 32, |_| 0.5, |_, _| {});
        assert!((rc.setpoint(0) - 185.0).abs() < 0.1);
        // internally yaw is positive to the left
        assert!((rc.setpoint(YAW) + 185.0).abs() < 0.1);
        assert!((rc.throttle() - (0.5 - 0.05) / 0.95).abs() < 1e-4);
        assert_eq!(rc.max_rate(0), 670.0);
    }

    #[test]
    fn feedforward_is_the_setpoint_speed() {
        let mut q = PARAM_DEFAULTS;
        q[p::RATES_SUPER_ROLL] = 7.0; // linear 70 deg/s
        q[p::RATES_SUPER_YAW] = 7.0;
        q[p::FC_FF_MAX_RATE_LIMIT] = 0.0;
        let mut rc = Rc::new(&q, DT);
        let mut mid = 0.0;
        // 0.4 of the stick per second for a second
        fly(&mut rc, 8000, 32, |t| t * 0.4, |t, rc| {
            if t < 0.9 {
                mid = rc.feedforward_rate(0);
            }
        });
        // 28 deg/s/s, attenuated by the jitter reduction: (0.0016 + 0.002) / 0.016
        assert!((mid - 28.0 * 0.225).abs() < 0.3, "{mid}");
        q[p::FC_FF_JITTER_FACTOR] = 0.0;
        let mut rc = Rc::new(&q, DT);
        fly(&mut rc, 8000, 32, |t| t * 0.4, |_, _| {});
        assert!((rc.feedforward_rate(0) - 28.0).abs() < 0.1, "{}", rc.feedforward_rate(0));
        // yaw adds the hold term: 15 * (setpoint - its lowpass) = 15 * 28 * 0.1 s
        assert!((rc.feedforward_rate(YAW) + 28.0 + 42.0).abs() < 1.0, "{}", rc.feedforward_rate(YAW));
    }

    #[test]
    fn feedforward_options() {
        let peak = |set: &[(usize, f32)]| {
            let mut q = PARAM_DEFAULTS;
            for &(i, v) in set {
                q[i] = v;
            }
            let mut rc = Rc::new(&q, DT);
            let mut peak = 0.0f32;
            // a flick to full stick within 60 ms
            fly(&mut rc, 4000, 32, |t| ((t - 0.2) / 0.06).clamp(0.0, 1.0), |_, rc| peak = peak.max(rc.feedforward_rate(0)));
            peak
        };
        let base = peak(&[]);
        assert!(peak(&[(p::FC_FF_BOOST, 0.0)]) < base);
        assert!(peak(&[(p::FC_FF_SMOOTH_FACTOR, 0.0)]) > base);
        assert!(peak(&[(p::FC_FF_AVERAGING, 3.0)]) < base);
        assert!(peak(&[(p::FC_FF_MAX_RATE_LIMIT, 5.0)]) < 0.5 * base);
        // the transition weakens feedforward around the centre only
        let near = |tr: f32| {
            let mut q = PARAM_DEFAULTS;
            q[p::FC_FF_TRANSITION] = tr;
            let mut rc = Rc::new(&q, DT);
            fly(&mut rc, 1600, 32, |t| t * 0.5, |_, _| {});
            rc.feedforward_rate(0)
        };
        assert!(near(50.0) < 0.3 * near(0.0) && near(50.0) > 0.0);
    }

    #[test]
    fn deadband_and_unsmoothed_mode() {
        let mut q = PARAM_DEFAULTS;
        q[p::RX_DEADBAND] = 10.0;
        q[p::RX_SMOOTHING] = 0.0;
        let mut rc = Rc::new(&q, DT);
        rc.packet([0.019, 1.0, 0.0], 0.0, true);
        rc.update(None, false);
        assert_eq!((rc.setpoint(0), rc.setpoint(1), rc.throttle()), (0.0, 670.0, 0.0));
    }
}
