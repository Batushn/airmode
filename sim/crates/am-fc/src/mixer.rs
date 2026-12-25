//! Port of `flight/mixer.c` and `flight/mixer_init.c`: throttle path, motor mix, airmode, dynamic idle and crash flip.
//! Outputs are duties of 0..1, the range between Betaflight's lowest and highest DShot throttle value.
use crate::filter::{pt1_gain, Pt1};
use crate::gyro::Gyro;
use crate::maths::scale_range;
use crate::pid::Pid;
use crate::rc::Rc;
use am_core::{clampf, p, Params};

const PID_MIXER_SCALING: f32 = 1000.0;
const PIDSUM_LIMIT_MAX: f32 = 1000.0;
/// DShot has this many steps between the lowest and the highest throttle.
const DSHOT_STEPS: f32 = 1999.0;
const CRASHFLIP_STICK_DEADBAND: f32 = 0.15;
const CRASHFLIP_MOTOR_DEADBAND: f32 = 0.02;
const DYN_LPF_THROTTLE_STEPS: f32 = 100.0;
const DYN_LPF_UPDATE_DELAY_S: f32 = 0.005;
/// Cell voltages between which sag compensation works, in 0.01 V: full and the warning level.
const CELL_VOLTAGE_FULL: f32 = 420.0;
const CELL_VOLTAGE_WARNING: f32 = 350.0;
const SAG_FILTER_HZ: f32 = 5.0;
/// Period of the task that measures the battery voltage.
const SAG_PERIOD_S: f32 = 0.005;

/// Betaflight's `mixerQuadX`: roll, pitch and yaw share of each motor.
const QUAD_X: [[f32; 3]; 4] = [[-1.0, 1.0, -1.0], [-1.0, -1.0, 1.0], [1.0, 1.0, 1.0], [1.0, -1.0, -1.0]];

#[derive(Clone, Copy, PartialEq, Eq, Default)]
enum MixerType {
    #[default]
    Legacy,
    Linear,
    Dynamic,
}

#[derive(Clone, Copy, Default)]
pub struct MixInput {
    pub armed: bool,
    pub airmode: bool,
    pub throttle_raised: bool,
    pub crash_flip: bool,
    pub launch: bool,
    /// Throttle of the altitude hold, which bypasses curve, limit and boost.
    pub autopilot_throttle: Option<f32>,
    pub vbat: f32,
}

#[derive(Clone, Copy, Default)]
struct DynIdle {
    min_rps: f32,
    p: f32,
    i: f32,
    d: f32,
    max_increase: f32,
    start_increase: f32,
    delay_k: f32,
}

#[derive(Default)]
pub struct Mixer {
    dt: f32,
    kind: MixerType,
    yaw_reversed: bool,
    pidsum_limit: f32,
    pidsum_limit_yaw: f32,
    low: f32,
    high: f32,
    thrust_linear: f32,
    boost: f32,
    boost_lpf: Pt1,
    idle: DynIdle,
    idle_i: f32,
    idle_prev_rps: f32,
    sag_factor: f32,
    sag_lpf: Pt1,
    /// Time since the last measurement, `None` before the first.
    sag_age: Option<f32>,
    /// Voltage per cell in whole steps of 0.01 V, as the firmware keeps it.
    cell_voltage: f32,
    cells: f32,
    /// Quantised throttle of the last dynamic lowpass update, `None` before the first.
    dyn_lpf_throttle: Option<f32>,
    dyn_lpf_age: f32,

    pub motor: [f32; 4],
    /// Throttle after curve, limit and boost, Betaflight's `mixerThrottle`.
    pub throttle: f32,
    /// What the motors share after airmode and limits, in the units of `MixInput::autopilot_throttle`.
    pub collective: f32,
    pub saturated: bool,
}

impl Mixer {
    pub fn new(q: &Params, dt: f32) -> Self {
        let mut m = Mixer::default();
        m.configure(q, dt);
        m
    }

    pub fn configure(&mut self, q: &Params, dt: f32) {
        self.dt = dt;
        self.kind = match q[p::FC_MIXER_TYPE] as i32 {
            1 => MixerType::Linear,
            2 => MixerType::Dynamic,
            _ => MixerType::Legacy,
        };
        self.yaw_reversed = q[p::VEH_PROPS_OUT] > 0.5;
        self.pidsum_limit = clampf(q[p::FC_PIDSUM_LIMIT], 0.0, PIDSUM_LIMIT_MAX);
        self.pidsum_limit_yaw = clampf(q[p::FC_PIDSUM_LIMIT_YAW], 0.0, PIDSUM_LIMIT_MAX);
        let static_idle = clampf(q[p::FC_MOTOR_IDLE] / 100.0, 0.0, 0.5);
        self.idle = DynIdle {
            min_rps: q[p::FC_DYN_IDLE_MIN_RPM].max(0.0) * 100.0 / 60.0,
            p: q[p::FC_DYN_IDLE_P].max(0.0) * 0.00015,
            i: q[p::FC_DYN_IDLE_I].max(0.0) * 0.01 * dt,
            d: q[p::FC_DYN_IDLE_D].max(0.0) * 0.0000003 / dt,
            max_increase: clampf(q[p::FC_DYN_IDLE_MAX_INCREASE] * 0.001, 0.0, 0.5),
            start_increase: static_idle,
            delay_k: (800.0 * dt / 20.0).min(1.0),
        };
        // dynamic idle does the job of the static value and may go down to zero drive
        self.low = if self.idle.min_rps > 0.0 { 0.0 } else { static_idle };
        self.high = clampf(q[p::FC_MOTOR_OUTPUT_LIMIT] / 100.0, 0.01, 1.0).max(self.low);
        self.thrust_linear = clampf(q[p::FC_THRUST_LINEAR] / 100.0, 0.0, 1.5);
        self.boost = q[p::FC_THROTTLE_BOOST].max(0.0) * 0.1;
        self.boost_lpf.k = pt1_gain(q[p::FC_THROTTLE_BOOST_CUTOFF].max(0.1), dt);
        self.sag_factor = clampf(q[p::FC_VBAT_SAG_COMP] / 100.0, 0.0, 1.5);
        self.sag_lpf.k = pt1_gain(SAG_FILTER_HZ, SAG_PERIOD_S);
        self.cells = q[p::BATT_CELLS].max(1.0);
    }

    /// New settings put the dynamic lowpasses back to their lowest cutoff, this returns them to where they were.
    pub fn restore_dyn_lpf(&self, pid: &mut Pid, gyro: &mut Gyro) {
        if let Some(t) = self.dyn_lpf_throttle {
            gyro.update_dyn_lpf(t / DYN_LPF_THROTTLE_STEPS);
            pid.update_dyn_lpf(t / DYN_LPF_THROTTLE_STEPS);
        }
    }

    fn thrust_linearization(&self, x: f32) -> f32 {
        let (e, inv) = (self.thrust_linear, 1.0 - x);
        x * (1.0 + e * inv * (1.0 + e * (inv - x)))
    }

    /// `calculateThrottleAndCurrentMotorEndpoints()`: lowest output and output range.
    fn endpoints(&mut self, c: &MixInput, gyro: &Gyro) -> (f32, f32) {
        let span = self.high - self.low;
        let mut increase = 0.0;
        if self.idle.min_rps > 0.0 {
            let idle = &self.idle;
            let max = if c.throttle_raised { idle.max_increase } else { idle.start_increase };
            let rps = gyro.min_motor_hz();
            let error = idle.min_rps - rps;
            let smoothed = self.idle_prev_rps + idle.delay_k * (rps - self.idle_prev_rps);
            let d = (self.idle_prev_rps - smoothed) * idle.d;
            self.idle_prev_rps = smoothed;
            // rises fast, falls slowly
            self.idle_i = clampf(self.idle_i + error.max(-0.1) * idle.i, 0.0, max);
            increase = clampf(error * idle.p + self.idle_i + d, 0.0, max);
        }
        self.measure_battery(c.vbat * 100.0);
        let mut high = self.high;
        if self.sag_factor > 0.0 && !c.crash_flip {
            let range = CELL_VOLTAGE_FULL - CELL_VOLTAGE_WARNING;
            let goodness = 1.0 - clampf((CELL_VOLTAGE_FULL - self.cell_voltage) / range, 0.0, 1.0);
            high -= range / CELL_VOLTAGE_FULL * goodness * self.sag_factor * span;
        }
        let min = self.low + increase * span;
        (min, (high - min).max(0.0))
    }

    /// `voltageMeterADCRefresh()` and `getBatterySagCellVoltage()`. `vbat` in 0.01 V.
    fn measure_battery(&mut self, vbat: f32) {
        let vbat = vbat.round_ties_even();
        match self.sag_age {
            // the board was powered long before the first step
            None => self.sag_lpf.state = vbat,
            Some(age) => {
                self.sag_age = Some(age + self.dt);
                if age + self.dt < SAG_PERIOD_S * 0.999 {
                    return;
                }
            }
        }
        self.sag_age = Some(0.0);
        self.cell_voltage = (self.sag_lpf.apply(vbat).trunc() / self.cells).trunc();
    }

    /// `updateDynLpfCutoffs()`: at most every 5 ms and only for a change of a percent, the coefficients are expensive.
    fn update_dyn_lpf(&mut self, throttle: f32, pid: &mut Pid, gyro: &mut Gyro) {
        self.dyn_lpf_age += self.dt;
        // half a loop of tolerance, because the sum of the loop times is not exact
        if self.dyn_lpf_throttle.is_some() && self.dyn_lpf_age < DYN_LPF_UPDATE_DELAY_S - 0.5 * self.dt {
            return;
        }
        let quantized = (throttle * DYN_LPF_THROTTLE_STEPS).round_ties_even();
        if self.dyn_lpf_throttle != Some(quantized) {
            self.dyn_lpf_throttle = Some(quantized);
            self.dyn_lpf_age = 0.0;
            gyro.update_dyn_lpf(quantized / DYN_LPF_THROTTLE_STEPS);
            pid.update_dyn_lpf(quantized / DYN_LPF_THROTTLE_STEPS);
        }
    }

    /// `mixTable()`, once per PID loop after the PID controller.
    pub fn run(&mut self, c: &MixInput, pid: &mut Pid, gyro: &mut Gyro, rc: &Rc) {
        let (min, range) = self.endpoints(c, gyro);
        self.saturated = false;
        if c.crash_flip {
            self.crash_flip(rc, min, range);
            return;
        }
        let airmode = c.airmode || c.launch;
        let limit = self.pidsum_limit;
        let sum = pid.t.sum;
        let roll = clampf(sum[0], -limit, limit) / PID_MIXER_SCALING;
        let pitch = clampf(sum[1], -limit, limit) / PID_MIXER_SCALING;
        let yaw_limit = if gyro.yaw_spin { PIDSUM_LIMIT_MAX } else { self.pidsum_limit_yaw };
        let mut yaw = clampf(sum[2], -yaw_limit, yaw_limit) / PID_MIXER_SCALING;
        if !self.yaw_reversed {
            yaw = -yaw;
        }

        let mut throttle = rc.curve().limit(clampf(rc.throttle(), 0.0, 1.0));
        pid.update_anti_gravity(throttle);
        pid.update_tpa(throttle);
        self.update_dyn_lpf(throttle, pid, gyro);
        if self.boost > 0.0 {
            let high_passed = throttle - self.boost_lpf.apply(throttle);
            throttle = clampf(throttle + self.boost * high_passed, 0.0, 1.0);
        }
        self.throttle = throttle;
        if self.idle.min_rps > 0.0 {
            throttle = throttle.max(0.01);
        }
        // lowers the throttle by what the linearization adds again, so hover stays where it was
        throttle *= 1.0 - self.thrust_linear * (1.0 - throttle);

        let mut mix = [0.0; 4];
        let mut throttle_share = [1.0; 4];
        let (mut max, mut lowest) = (0.0f32, 0.0f32);
        for i in 0..4 {
            let [r, mut pt, y] = QUAD_X[i];
            if c.launch && pt < 0.0 {
                // `launchControlMixer`: only the rear motors work until the start
                pt = 0.0;
                throttle_share[i] = 0.0;
            }
            mix[i] = roll * r + pitch * pt + yaw * y;
            max = max.max(mix[i]);
            lowest = lowest.min(mix[i]);
        }
        if gyro.yaw_spin && !airmode {
            throttle = 0.5;
        }
        if c.launch {
            throttle = 0.0;
        }
        if let Some(t) = c.autopilot_throttle {
            throttle = t;
            self.throttle = t;
        }

        let mix_range = max - lowest;
        self.saturated = c.armed && mix_range >= 1.0;
        // without airmode the authority fades to one half towards zero throttle
        let authority = if !airmode && throttle < 0.5 { throttle + 0.5 } else { 1.0 };
        let norm = if mix_range > 1.0 { authority / mix_range } else { authority };
        if self.kind == MixerType::Legacy {
            for m in &mut mix {
                *m *= norm;
            }
            throttle = clampf(throttle, -lowest * norm, 1.0 - max * norm);
        } else {
            let delta = 0.5 * authority * mix_range;
            let (mut low, mut high) = (f32::MAX, 0.0f32);
            for m in &mut mix {
                let d = if self.kind == MixerType::Linear { delta } else { m.abs() };
                *m = scale_range(throttle, 0.0, 1.0, *m + d, *m - d) * norm;
                low = low.min(*m);
                high = high.max(*m);
            }
            // the dynamic mixer can ask for more than the range has: the lower limit wins, as in the C function
            throttle = if throttle < -low { -low } else { throttle.min(1.0 - high) };
        }

        self.collective = throttle;
        for i in 0..4 {
            let out = self.thrust_linearization(mix[i] + throttle * throttle_share[i]);
            let out = clampf(min + range * out, min, min + range);
            self.motor[i] = if c.armed { dshot(out) } else { 0.0 };
        }
    }

    /// `applyCrashFlipModeToMotors()`: the stick picks the motors on one side, everything else stands still.
    fn crash_flip(&mut self, rc: &Rc, min: f32, range: f32) {
        // the smoothed stick in horizon mode only gives the direction
        let stick = [0, 1, 2].map(|axis| rc.deflection(axis));
        let [roll, pitch, yaw] = [0, 1, 2].map(|axis| rc.command(axis).abs());
        let toward = |s: f32| if s < 0.0 { 1.0 } else { -1.0 };
        let mut sign_roll = toward(stick[0]);
        let mut sign_pitch = toward(stick[1]);
        let mut sign_yaw = toward(stick[2]) * if self.yaw_reversed { 1.0 } else { -1.0 };
        let mut length = (pitch * pitch + roll * roll).sqrt();
        if yaw > pitch.max(roll) {
            length = yaw;
            sign_roll = 0.0;
            sign_pitch = 0.0;
        } else {
            sign_yaw = 0.0;
        }
        let cos_phi = if length > 0.0 { (pitch + roll) / (core::f32::consts::SQRT_2 * length) } else { 0.0 };
        if cos_phi < 0.866_025_4 {
            // more than 30 degrees away from a diagonal: turn over one side only
            if roll > pitch {
                sign_pitch = 0.0;
            } else {
                sign_roll = 0.0;
            }
        }
        let power = if length > CRASHFLIP_STICK_DEADBAND { length } else { 0.0 };
        for (motor, [r, pt, y]) in self.motor.iter_mut().zip(QUAD_X) {
            let share = (power * (sign_pitch * pt + sign_roll * r + sign_yaw * y).max(0.0)).min(1.0);
            *motor = if share < CRASHFLIP_MOTOR_DEADBAND { 0.0 } else { dshot(min + share * range) };
        }
    }

    pub fn stop(&mut self) {
        self.motor = [0.0; 4];
        self.collective = 0.0;
        self.saturated = false;
    }
}

/// The digital protocol only knows 2000 throttle steps, and the lowest one already turns the motor.
fn dshot(duty: f32) -> f32 {
    (duty * DSHOT_STEPS).round_ties_even().max(1.0) / DSHOT_STEPS
}

#[cfg(test)]
mod tests {
    use super::*;
    use am_core::PARAM_DEFAULTS;

    const DT: f32 = 1.25e-4;

    struct Rig {
        rc: Rc,
        gyro: Gyro,
        pid: Pid,
        mixer: Mixer,
    }
    fn rig(set: &[(usize, f32)]) -> Rig {
        let mut q = PARAM_DEFAULTS;
        q[p::FC_THROTTLE_BOOST] = 0.0;
        for &(i, v) in set {
            q[i] = v;
        }
        Rig { rc: Rc::new(&q, DT), gyro: Gyro::new(&q, DT, DT, 670.0), pid: Pid::new(&q, DT), mixer: Mixer::new(&q, DT) }
    }
    const ON: MixInput =
        MixInput { armed: true, airmode: true, throttle_raised: true, crash_flip: false, launch: false, autopilot_throttle: None, vbat: 25.2 };

    /// Runs the mixer for a while at a throttle stick (already without `min_check`) and PID sums.
    fn mix(r: &mut Rig, throttle: f32, sum: [f32; 3], c: MixInput) -> [f32; 4] {
        for i in 0..4000 {
            r.rc.tick(125.0);
            if i % 32 == 0 {
                r.rc.packet([0.0; 3], 0.05 + 0.95 * throttle, true);
            }
            r.rc.update(None, false);
            r.pid.t.sum = sum;
            r.mixer.run(&c, &mut r.pid, &mut r.gyro, &r.rc);
        }
        r.mixer.motor
    }
    fn close(a: [f32; 4], b: [f32; 4]) -> bool {
        a.iter().zip(b).all(|(a, b)| (a - b).abs() < 6e-4)
    }
    const IDLE: f32 = 0.055;
    fn duty(x: f32) -> f32 {
        IDLE + (1.0 - IDLE) * x
    }

    #[test]
    fn throttle_reaches_the_motors_unchanged() {
        for t in [0.0, 0.3, 1.0] {
            let m = mix(&mut rig(&[]), t, [0.0; 3], ON);
            assert!(close(m, [duty(t); 4]), "{t}: {m:?}");
        }
        assert_eq!(mix(&mut rig(&[]), 0.7, [100.0; 3], MixInput { armed: false, ..ON }), [0.0; 4]);
        let m = mix(&mut rig(&[(p::FC_MOTOR_OUTPUT_LIMIT, 80.0)]), 1.0, [0.0; 3], ON);
        assert!(close(m, [0.8; 4]));
        // zero idle still turns the motors once armed
        let m = mix(&mut rig(&[(p::FC_MOTOR_IDLE, 0.0)]), 0.0, [0.0; 3], ON);
        assert!(m[0] > 0.0 && m[0] < 0.001);
    }

    #[test]
    fn roll_pitch_and_yaw_drive_the_right_motors() {
        // rear right, front right, rear left, front left
        let m = mix(&mut rig(&[]), 0.5, [200.0, 0.0, 0.0], ON);
        assert!(close(m, [duty(0.3), duty(0.3), duty(0.7), duty(0.7)]), "roll right lifts the left side: {m:?}");
        let m = mix(&mut rig(&[]), 0.5, [0.0, 200.0, 0.0], ON);
        assert!(close(m, [duty(0.7), duty(0.3), duty(0.7), duty(0.3)]), "nose down lifts the rear: {m:?}");
        // Betaflight's positive yaw turns left. Props in: the rear right and front left motors turn clockwise, their torque goes left.
        let m = mix(&mut rig(&[(p::VEH_PROPS_OUT, 0.0)]), 0.5, [0.0, 0.0, 200.0], ON);
        assert!(close(m, [duty(0.7), duty(0.3), duty(0.3), duty(0.7)]), "props in: {m:?}");
        let m = mix(&mut rig(&[(p::VEH_PROPS_OUT, 1.0)]), 0.5, [0.0, 0.0, 200.0], ON);
        assert!(close(m, [duty(0.3), duty(0.7), duty(0.7), duty(0.3)]), "props out: {m:?}");
    }

    #[test]
    fn airmode_keeps_the_authority_at_both_ends() {
        let m = mix(&mut rig(&[]), 0.0, [200.0, 0.0, 0.0], ON);
        assert!(close(m, [IDLE, IDLE, duty(0.4), duty(0.4)]), "throttle is raised for the correction: {m:?}");
        let m = mix(&mut rig(&[]), 1.0, [200.0, 0.0, 0.0], ON);
        assert!(close(m, [duty(0.6), duty(0.6), 1.0, 1.0]), "throttle is lowered for the correction: {m:?}");
        // without airmode half of the correction is left at zero throttle
        let m = mix(&mut rig(&[]), 0.0, [200.0, 0.0, 0.0], MixInput { airmode: false, ..ON });
        assert!(close(m, [IDLE, IDLE, duty(0.2), duty(0.2)]), "{m:?}");
    }

    #[test]
    fn too_much_demand_is_scaled_down_evenly() {
        let mut r = rig(&[]);
        let m = mix(&mut r, 0.5, [500.0, 500.0, 400.0], ON);
        assert!(r.mixer.saturated);
        // -0.4/-0.6/1.4/-0.4 with props out, a range of 2
        assert!(m.iter().copied().fold(0.0, f32::max) > 0.999 && m.iter().copied().fold(1.0, f32::min) < IDLE + 1e-3, "{m:?}");
        // limits of the PID sums
        let a = mix(&mut rig(&[]), 0.5, [450.0, 0.0, 0.0], ON);
        let b = mix(&mut rig(&[(p::FC_PIDSUM_LIMIT, 450.0)]), 0.5, [9000.0, 0.0, 0.0], ON);
        assert!(close(a, b));
    }

    #[test]
    fn mixer_types_use_the_same_difference() {
        for kind in [1.0, 2.0] {
            for t in [0.0, 0.25, 0.5, 1.0] {
                let mut r = rig(&[(p::FC_MIXER_TYPE, kind)]);
                let m = mix(&mut r, t, [200.0, 0.0, 0.0], ON);
                // full authority everywhere: left minus right is 0.4 of the range, nobody leaves the range
                assert!((m[2] - m[0] - 0.4 * (1.0 - IDLE)).abs() < 2e-3, "type {kind} throttle {t}: {m:?}");
                assert!(m.iter().all(|&x| (IDLE - 1e-3..=1.0).contains(&x)));
            }
        }
        // linear moves the average up at low throttle by the same amount as it moves it down at the top
        let m = mix(&mut rig(&[(p::FC_MIXER_TYPE, 1.0)]), 0.25, [200.0, 0.0, 0.0], ON);
        assert!(close(m, [duty(0.15), duty(0.15), duty(0.55), duty(0.55)]), "{m:?}");
    }

    #[test]
    fn thrust_linearization_and_its_compensation_cancel_at_hover() {
        let m = mix(&mut rig(&[(p::FC_THRUST_LINEAR, 25.0)]), 0.3, [0.0; 3], ON);
        assert!((m[0] - duty(0.3)).abs() < 0.006, "{m:?}");
        // the same correction moves the motors further at low throttle
        let low = |e| {
            let m = mix(&mut rig(&[(p::FC_THRUST_LINEAR, e)]), 0.2, [50.0, 0.0, 0.0], ON);
            m[2] - m[0]
        };
        assert!(low(40.0) > 1.15 * low(0.0));
    }

    #[test]
    fn sag_compensation_leaves_headroom_on_a_full_pack() {
        let max = |vbat: f32| mix(&mut rig(&[(p::FC_VBAT_SAG_COMP, 100.0)]), 1.0, [0.0; 3], MixInput { vbat, ..ON })[0];
        // 0.7 / 4.2 of the range at 4.2 V per cell
        assert!((max(25.2) - (1.0 - (1.0 - IDLE) / 6.0)).abs() < 1e-3, "{}", max(25.2));
        assert!((max(21.0) - 1.0).abs() < 1e-3);
        assert!((max(0.0) - 1.0).abs() < 1e-3, "no reading, no compensation");
    }

    #[test]
    fn dynamic_idle_pushes_until_the_slowest_motor_is_fast_enough() {
        let mut r = rig(&[(p::FC_DYN_IDLE_MIN_RPM, 30.0)]);
        // stopped props: up to the maximum increase
        let stuck = mix(&mut r, 0.0, [0.0; 3], ON)[0];
        assert!((stuck - (0.15 + 0.85 * 0.01)).abs() < 2e-3, "{stuck}");
        // before takeoff the static idle is the limit
        let mut r = rig(&[(p::FC_DYN_IDLE_MIN_RPM, 30.0)]);
        let start = mix(&mut r, 0.0, [0.0; 3], MixInput { throttle_raised: false, ..ON })[0];
        assert!((start - 0.055 - 0.0095).abs() < 2e-3, "{start}");
        // spinning faster than the target needs no help
        let mut r = rig(&[(p::FC_DYN_IDLE_MIN_RPM, 30.0)]);
        for _ in 0..800 {
            r.gyro.filter(&[6000.0; 4]);
        }
        assert!(mix(&mut r, 0.0, [0.0; 3], ON)[0] < 0.011);
    }

    #[test]
    fn crash_flip_spins_the_side_the_stick_points_away_from() {
        let mut r = rig(&[]);
        let c = MixInput { crash_flip: true, ..ON };
        let mut flip = |stick: [f32; 3]| {
            for _ in 0..200 {
                r.rc.tick(125.0);
                r.rc.packet(stick, 0.0, true);
                r.rc.update(None, false);
            }
            r.mixer.run(&c, &mut r.pid, &mut r.gyro, &r.rc);
            r.mixer.motor
        };
        let running = |m: [f32; 4]| m.map(|x| x > 0.0);
        assert_eq!(running(flip([0.0; 3])), [false; 4]);
        // roll right on its back: the reversed right motors push that side up
        assert_eq!(running(flip([1.0, 0.0, 0.0])), [true, true, false, false]);
        assert_eq!(running(flip([0.0, 1.0, 0.0])), [false, true, false, true]);
        assert_eq!(running(flip([0.0, -1.0, 0.0])), [true, false, true, false]);
        // a diagonal uses one motor, yaw a diagonal pair
        assert_eq!(running(flip([0.8, 0.8, 0.0])), [false, true, false, false]);
        assert_eq!(running(flip([0.0, 0.0, 1.0])).iter().filter(|&&m| m).count(), 2);
        let half = flip([0.5, 0.0, 0.0]);
        assert!((half[0] - duty(0.5)).abs() < 1e-3);
    }

    #[test]
    fn launch_control_only_uses_the_rear_motors() {
        let m = mix(&mut rig(&[]), 0.6, [0.0, 200.0, 0.0], MixInput { launch: true, ..ON });
        assert!(close(m, [duty(0.2), IDLE, duty(0.2), IDLE]), "{m:?}");
    }

    #[test]
    fn altitude_hold_owns_the_throttle() {
        let m = mix(&mut rig(&[]), 0.9, [0.0; 3], MixInput { autopilot_throttle: Some(0.33), ..ON });
        assert!(close(m, [duty(0.33); 4]));
    }
}
