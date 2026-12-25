//! Port of `flight/pid.c` and `flight/pid_init.c`: the PID controller with everything that shapes its terms, self levelling,
//! acro trainer and launch control. Works in Betaflight's signs, where a positive yaw turns to the left.
use crate::filter::{pt1_gain, pt2_gain, pt3_gain, Lowpass3, Notch3, Pt1, Pt2, Pt3};
use crate::gyro::{configure_dynamic_lowpass, configure_lowpass, configure_notch, DynLpf, Gyro};
use crate::maths::{apply_deadband, cos_approx, scale_range, sin_approx, DEG_TO_RAD};
use crate::rc::{Rc, YAW};
use am_core::{clampf, p, Params, PARAM_DEFAULTS};

const PTERM_SCALE: f32 = 0.032029;
const ITERM_SCALE: f32 = 0.244381;
const DTERM_SCALE: f32 = 0.000529;
const FEEDFORWARD_SCALE: f32 = 0.013754;
const ANTIGRAVITY_KI: f32 = 0.34;
const ANTIGRAVITY_KP: f32 = 0.0034;
const ITERM_RELAX_SETPOINT_THRESHOLD: f32 = 40.0;
const D_MAX_RANGE_HZ: f32 = 85.0;
const D_MAX_LOWPASS_HZ: f32 = 35.0;
const D_MAX_GAIN_FACTOR: f32 = 0.00008;
const ATTITUDE_CUTOFF_HZ: f32 = 50.0;
const ACRO_TRAINER_LOOKAHEAD_RATE_LIMIT: f32 = 500.0;
const ACRO_TRAINER_SETPOINT_LIMIT: f32 = 1000.0;
const LAUNCH_CONTROL_MAX_RATE: f32 = 100.0;
const LAUNCH_CONTROL_MIN_RATE: f32 = 5.0;
const LAUNCH_CONTROL_ANGLE_WINDOW: f32 = 10.0;
/// The autopilot may lean as far as it needs to, up to this and its own limit of 50 degrees.
const AUTOPILOT_ANGLE_LIMIT: f32 = 50.0;

const ROLL: usize = 0;
const PITCH: usize = 1;

#[derive(Clone, Copy, PartialEq, Eq, Default, Debug)]
pub enum Level {
    #[default]
    Off,
    Angle,
    Horizon,
}

/// The flight mode flags that `pidController()` looks at.
#[derive(Clone, Copy, Default)]
pub struct Mode {
    pub level: Level,
    pub alt_hold: bool,
    /// Roll and pitch angles from the position hold, degrees.
    pub autopilot_angle: Option<[f32; 2]>,
    pub trainer: bool,
    pub launch: bool,
    pub anti_gravity: bool,
    /// Keep the I term at zero: disarmed, or low throttle before airmode is active.
    pub reset_iterm: bool,
}

#[derive(Clone, Copy, Default)]
pub struct Terms {
    pub setpoint: [f32; 3],
    pub p: [f32; 3],
    pub i: [f32; 3],
    pub d: [f32; 3],
    pub f: [f32; 3],
    pub sum: [f32; 3],
}

/// Values derived from the parameters.
#[derive(Clone, Copy, Default)]
struct Gains {
    kp: [f32; 3],
    ki: [f32; 3],
    kd: [f32; 3],
    kf: [f32; 3],
    iterm_limit: [f32; 3],
    iterm_rotation: bool,
    relax: i32,
    relax_setpoint: bool,
    d_max_percent: [f32; 3],
    d_max_gyro: f32,
    d_max_setpoint: f32,
    anti_gravity: f32,
    anti_gravity_p: f32,
    tpa_on_p: bool,
    tpa_mult: f32,
    tpa_bp: f32,
    tpa_low_mult: f32,
    tpa_low_bp: f32,
    tpa_low_always: bool,
    yaw_lowpass: bool,
    angle: f32,
    angle_ff: f32,
    angle_limit: f32,
    earth_ref: f32,
    horizon: f32,
    horizon_sticks: f32,
    horizon_degrees: f32,
    trainer_limit: f32,
    trainer_gain: f32,
    trainer_lookahead: f32,
    launch_ki: f32,
    launch_angle: f32,
}

pub struct Pid {
    dt: f32,
    freq: f32,
    g: Gains,
    pub t: Terms,

    dterm_notch: Notch3,
    dterm_lpf1: Lowpass3,
    dterm_lpf1_dyn: DynLpf,
    dterm_lpf2: Lowpass3,
    prev_dterm: [f32; 3],
    d_max_range: [Pt2; 3],
    d_max_lpf: [Pt2; 3],
    yaw_p_lpf: Pt1,
    windup_lpf: [Pt1; 3],

    anti_gravity_lpf: Pt2,
    anti_gravity_d: f32,
    prev_throttle: f32,
    tpa_factor: f32,
    tpa_low_faded: bool,

    angle_ff_lpf: [Pt3; 2],
    attitude_lpf: [Pt3; 2],
    angle_target: [f32; 2],
    angle_yaw_setpoint: f32,
    horizon_lpf: Pt1,
    trainer_state: [i8; 2],
}

fn sign(x: f32) -> i8 {
    if x > 0.0 {
        1
    } else {
        -1
    }
}

impl Pid {
    pub fn new(q: &Params, dt: f32) -> Self {
        let mut pid = Pid {
            dt,
            freq: 1.0 / dt,
            g: Gains::default(),
            t: Terms::default(),
            dterm_notch: Notch3::default(),
            dterm_lpf1: Lowpass3::default(),
            dterm_lpf1_dyn: DynLpf::default(),
            dterm_lpf2: Lowpass3::default(),
            prev_dterm: [0.0; 3],
            d_max_range: [Pt2::default(); 3],
            d_max_lpf: [Pt2::default(); 3],
            yaw_p_lpf: Pt1::default(),
            windup_lpf: [Pt1::default(); 3],
            anti_gravity_lpf: Pt2::default(),
            anti_gravity_d: 0.0,
            prev_throttle: 0.0,
            tpa_factor: 1.0,
            tpa_low_faded: false,
            angle_ff_lpf: [Pt3::default(); 2],
            attitude_lpf: [Pt3::default(); 2],
            angle_target: [0.0; 2],
            angle_yaw_setpoint: 0.0,
            horizon_lpf: Pt1::default(),
            trainer_state: [0; 2],
        };
        pid.configure(q, dt);
        pid
    }

    pub fn configure(&mut self, q: &Params, dt: f32) {
        self.dt = dt;
        self.freq = 1.0 / dt;
        let gain = |i: usize, scale: f32| scale * q[i].max(0.0);
        let mut g = Gains {
            kp: [p::FC_P_ROLL, p::FC_P_PITCH, p::FC_P_YAW].map(|i| gain(i, PTERM_SCALE)),
            ki: [p::FC_I_ROLL, p::FC_I_PITCH, p::FC_I_YAW].map(|i| gain(i, ITERM_SCALE)),
            kd: [p::FC_D_ROLL, p::FC_D_PITCH, p::FC_D_YAW].map(|i| gain(i, DTERM_SCALE)),
            kf: [p::FC_F_ROLL, p::FC_F_PITCH, p::FC_F_YAW].map(|i| gain(i, FEEDFORWARD_SCALE * 0.01)),
            ..Default::default()
        };
        g.ki[YAW] *= 2.5;
        // The firmware only knows the windup percentage. The absolute limit of older versions still works for those who lower it,
        // its default stands for none.
        let absolute = q[p::FC_ITERM_LIMIT].max(0.0);
        let absolute = if absolute < PARAM_DEFAULTS[p::FC_ITERM_LIMIT] { absolute } else { f32::MAX };
        let windup = 0.01 * clampf(q[p::FC_ITERM_WINDUP], 0.0, 100.0);
        let limit = (windup * q[p::FC_PIDSUM_LIMIT].max(0.0)).min(absolute);
        g.iterm_limit = [limit, limit, (windup * q[p::FC_PIDSUM_LIMIT_YAW].max(0.0)).min(absolute)];
        g.iterm_rotation = q[p::FC_ITERM_ROTATION] > 0.5;
        g.relax = q[p::FC_ITERM_RELAX] as i32;
        g.relax_setpoint = q[p::FC_ITERM_RELAX_TYPE] > 0.5;
        for (axis, (d, max)) in
            [(p::FC_D_ROLL, p::FC_D_MAX_ROLL), (p::FC_D_PITCH, p::FC_D_MAX_PITCH), (p::FC_D_YAW, p::FC_D_MAX_YAW)].into_iter().enumerate()
        {
            g.d_max_percent[axis] = if q[d] > 0.0 && q[max] > q[d] { (q[max] / q[d]).min(255.0) } else { 1.0 };
        }
        g.d_max_gyro = D_MAX_GAIN_FACTOR * q[p::FC_D_MAX_GAIN].max(0.0) / D_MAX_LOWPASS_HZ;
        g.d_max_setpoint = D_MAX_GAIN_FACTOR * q[p::FC_D_MAX_ADVANCE].max(0.0) / D_MAX_LOWPASS_HZ;
        g.anti_gravity = q[p::FC_ANTI_GRAVITY_GAIN].max(0.0);
        g.anti_gravity_p = q[p::FC_ANTI_GRAVITY_P_GAIN].max(0.0) / 100.0 * ANTIGRAVITY_KP;
        g.tpa_on_p = q[p::FC_TPA_MODE] < 0.5;
        g.tpa_bp = clampf((q[p::FC_TPA_BREAKPOINT] - 1000.0) / 1000.0, 0.0, 0.99);
        g.tpa_mult = clampf(q[p::FC_TPA_RATE] / 100.0, 0.0, 1.0) / (1.0 - g.tpa_bp);
        g.tpa_low_bp = clampf((q[p::FC_TPA_LOW_BREAKPOINT] - 1000.0) / 1000.0, 0.01, 1.0).min(g.tpa_bp);
        g.tpa_low_mult = if g.tpa_low_bp > 0.0 { clampf(q[p::FC_TPA_LOW_RATE], -128.0, 100.0) / (100.0 * g.tpa_low_bp) } else { 0.0 };
        g.tpa_low_always = q[p::FC_TPA_LOW_ALWAYS] > 0.5;
        g.angle = q[p::FC_ANGLE_P].max(0.0) / 10.0;
        g.angle_ff = q[p::FC_ANGLE_FF].max(0.0) / 100.0;
        g.angle_limit = clampf(q[p::FC_ANGLE_LIMIT], 0.0, 85.0);
        g.earth_ref = clampf(q[p::FC_ANGLE_EARTH_REF] / 100.0, 0.0, 1.0);
        g.horizon = clampf(q[p::FC_HORIZON_STRENGTH] / 100.0, 0.0, 1.0);
        g.horizon_sticks = (q[p::FC_HORIZON_LIMIT_STICKS] / 100.0).max(0.01);
        g.horizon_degrees = q[p::FC_HORIZON_LIMIT_DEGREES].max(1.0);
        g.trainer_limit = q[p::FC_ACRO_TRAINER_LIMIT].max(0.0);
        g.trainer_gain = q[p::FC_ACRO_TRAINER_GAIN].max(0.0) / 10.0;
        g.trainer_lookahead = q[p::FC_ACRO_TRAINER_LOOKAHEAD].max(0.0) / 1000.0;
        g.launch_ki = gain(p::FC_LAUNCH_GAIN, ITERM_SCALE);
        g.launch_angle = q[p::FC_LAUNCH_ANGLE_LIMIT].max(0.0);

        configure_notch(&mut self.dterm_notch, q[p::FC_DTERM_NOTCH_HZ], q[p::FC_DTERM_NOTCH_CUTOFF], dt);
        let range = [q[p::FC_DTERM_LPF1_DYN_MIN], q[p::FC_DTERM_LPF1_DYN_MAX]];
        let (kind, fixed, expo) = (q[p::FC_DTERM_LPF1_TYPE], q[p::FC_DTERM_LPF1_STATIC_HZ], q[p::FC_DTERM_LPF1_DYN_EXPO]);
        self.dterm_lpf1_dyn = configure_dynamic_lowpass(&mut self.dterm_lpf1, kind, fixed, range, expo, dt);
        configure_lowpass(&mut self.dterm_lpf2, q[p::FC_DTERM_LPF2_TYPE], q[p::FC_DTERM_LPF2_HZ], dt);

        g.yaw_lowpass = q[p::FC_YAW_LOWPASS_HZ] > 0.0;
        self.yaw_p_lpf.k = pt1_gain(q[p::FC_YAW_LOWPASS_HZ].max(0.0), dt);
        let k_windup = pt1_gain(q[p::FC_ITERM_RELAX_CUTOFF].max(1.0), dt);
        for axis in 0..3 {
            self.windup_lpf[axis].k = k_windup;
            self.d_max_range[axis].k = pt2_gain(D_MAX_RANGE_HZ, dt);
            self.d_max_lpf[axis].k = pt2_gain(D_MAX_LOWPASS_HZ, dt);
        }
        self.anti_gravity_lpf.k = pt2_gain(q[p::FC_ANTI_GRAVITY_CUTOFF].max(0.1), dt);
        let cutoff_from_ms = |ms: f32| 1000.0 / (2.0 * core::f32::consts::PI * ms.max(1.0));
        for axis in 0..2 {
            self.attitude_lpf[axis].k = pt3_gain(ATTITUDE_CUTOFF_HZ, dt);
            self.angle_ff_lpf[axis].k = pt3_gain(cutoff_from_ms(q[p::FC_ANGLE_FF_SMOOTHING]), dt);
        }
        self.horizon_lpf.k = pt1_gain(cutoff_from_ms(q[p::FC_HORIZON_DELAY_MS]), dt);
        self.g = g;
    }

    pub fn reset_iterm(&mut self) {
        self.t.i = [0.0; 3];
    }
    pub fn reset_trainer(&mut self) {
        self.trainer_state = [0; 2];
    }

    /// `pidUpdateTpaFactor()`, fed by the mixer with the limited throttle.
    pub fn update_tpa(&mut self, throttle: f32) {
        let g = &self.g;
        let past = throttle >= g.tpa_low_bp || g.tpa_low_bp <= 0.01;
        let rate = if past || self.tpa_low_faded {
            if !g.tpa_low_always {
                self.tpa_low_faded = true;
            }
            g.tpa_mult * (throttle - g.tpa_bp).max(0.0)
        } else {
            g.tpa_low_mult * (g.tpa_low_bp - throttle)
        };
        self.tpa_factor = 1.0 - rate;
    }

    /// `pidUpdateAntiGravityThrottleFilter()`, fed by the mixer with the limited throttle.
    pub fn update_anti_gravity(&mut self, throttle: f32) {
        let inv = 1.0 - throttle;
        let mut d = (throttle - self.prev_throttle).abs() * self.freq;
        d *= inv * inv;
        if throttle > self.prev_throttle {
            d *= inv * 0.5;
        }
        self.prev_throttle = throttle;
        self.anti_gravity_d = self.anti_gravity_lpf.apply(d);
    }

    pub fn update_dyn_lpf(&mut self, throttle: f32) {
        self.dterm_lpf1_dyn.update(&mut self.dterm_lpf1, throttle, self.dt);
    }

    /// `pidController()`, once per PID loop. `attitude` is roll and pitch in degrees.
    pub fn run(&mut self, mode: &Mode, rc: &Rc, gyro: &Gyro, attitude: [f32; 2]) {
        let g = self.g;
        let rate = gyro.filtered;
        let horizon = if mode.level == Level::Horizon { self.horizon_strength(rc, attitude) } else { 0.0 };

        let anti_gravity = if mode.anti_gravity {
            self.anti_gravity_d * g.anti_gravity
        } else {
            self.anti_gravity_d = 0.0;
            0.0
        };
        let accelerator = anti_gravity * ANTIGRAVITY_KI;

        let dterm_rate = self.dterm_lpf2.apply(self.dterm_lpf1.apply(self.dterm_notch.apply(rate)));
        if g.iterm_rotation {
            rotate_vector(&mut self.t.i, rate.map(|r| r * self.dt * DEG_TO_RAD));
        }

        for axis in 0..3 {
            let rp = axis != YAW;
            let mut sp = rc.setpoint(axis);
            let mut levelled = false;
            if rp {
                if mode.level != Level::Off {
                    levelled = mode.level == Level::Angle;
                    sp = self.pid_level(axis, mode, rc, sp, attitude[axis], horizon);
                }
            } else if mode.level != Level::Off && g.earth_ref > 0.0 {
                // the pilot turns around the vertical axis: roll and pitch take over their share of the yaw rate
                self.angle_yaw_setpoint = sp;
                let mut lean = g.earth_ref * self.angle_target[ROLL].abs().max(self.angle_target[PITCH].abs());
                if mode.level == Level::Horizon {
                    lean *= horizon;
                }
                sp *= cos_approx(lean * DEG_TO_RAD);
            } else {
                self.angle_yaw_setpoint = 0.0;
            }
            if rp && mode.trainer && !mode.launch && mode.level == Level::Off {
                sp = self.acro_trainer(axis, sp, rate[axis], attitude[axis]);
            }
            if mode.launch {
                sp = self.launch_setpoint(axis, rc, attitude[axis.min(PITCH)]);
            }
            if !rp && gyro.yaw_spin {
                sp = 0.0;
            }

            let error = sp - rate[axis];
            let prev_i = self.t.i[axis];
            let iterm_error = if mode.launch { error } else { self.relax_iterm(axis, mode, sp, rate[axis], prev_i, error) };

            let mut p_term = g.kp[axis] * error;
            if g.tpa_on_p {
                p_term *= self.tpa_factor;
            }
            if !rp && g.yaw_lowpass {
                p_term = self.yaw_p_lpf.apply(p_term);
            }

            let (ki, limit, accelerator) = if mode.launch {
                (g.launch_ki, g.iterm_limit[ROLL], accelerator)
            } else {
                (g.ki[axis], g.iterm_limit[axis], if rp { accelerator } else { 0.0 })
            };
            let mut i_term = clampf(prev_i + (ki + accelerator) * self.dt * iterm_error, -limit, limit);

            // an axis under full levelling has its feedforward in the angle target
            let setpoint_delta = if levelled { 0.0 } else { rc.feedforward_rate(axis) };

            let mut d_term = 0.0;
            if g.kd[axis] > 0.0 && !mode.launch {
                let delta = -(dterm_rate[axis] - self.prev_dterm[axis]) * self.freq;
                let mut pre_tpa = g.kd[axis] * delta;
                let percent = g.d_max_percent[axis];
                if percent > 1.0 {
                    let from_gyro = self.d_max_range[axis].apply(delta).abs() * g.d_max_gyro;
                    let from_setpoint = setpoint_delta.abs() * g.d_max_setpoint;
                    let boost = 1.0 + (percent - 1.0) * from_gyro.max(from_setpoint);
                    pre_tpa *= self.d_max_lpf[axis].apply(boost).min(percent);
                }
                d_term = pre_tpa * self.tpa_factor;
            }
            self.prev_dterm[axis] = dterm_rate[axis];

            let mut f_term = if mode.launch { 0.0 } else { g.kf[axis] * setpoint_delta };

            if gyro.yaw_spin {
                // all the authority goes into stopping the spin
                i_term = 0.0;
                if rp {
                    p_term = 0.0;
                    d_term = 0.0;
                    f_term = 0.0;
                }
            }
            if mode.launch {
                // only pitch is controlled, and never backwards, because the front motors stay at idle
                match axis {
                    PITCH => i_term = i_term.max(0.0),
                    _ => {
                        p_term = 0.0;
                        i_term = 0.0;
                    }
                }
            }
            if rp {
                p_term *= 1.0 + anti_gravity / (sp.abs() / 50.0).max(1.0) * g.anti_gravity_p;
            }

            self.t.setpoint[axis] = sp;
            self.t.p[axis] = p_term;
            self.t.i[axis] = i_term;
            self.t.d[axis] = d_term;
            self.t.f[axis] = f_term;
            self.t.sum[axis] = p_term + i_term + d_term + f_term;
        }
        if mode.reset_iterm {
            self.reset_iterm();
        }
    }

    /// `applyItermRelax()`: keeps I from growing while the stick moves faster than the craft can follow.
    fn relax_iterm(&mut self, axis: usize, mode: &Mode, setpoint: f32, rate: f32, i_term: f32, error: f32) -> f32 {
        let lpf = self.windup_lpf[axis].apply(setpoint);
        let hpf = (setpoint - lpf).abs();
        let relax = self.g.relax;
        if relax <= 0 || (axis == YAW && relax != 2 && relax != 4) {
            return error;
        }
        let decreasing = (i_term > 0.0 && error < 0.0) || (i_term < 0.0 && error > 0.0);
        if relax >= 3 && decreasing {
            error
        } else if self.g.relax_setpoint {
            let threshold = ITERM_RELAX_SETPOINT_THRESHOLD * if mode.level == Level::Angle { 0.2 } else { 1.0 };
            error * (1.0 - hpf / threshold).max(0.0)
        } else {
            apply_deadband(lpf - rate, hpf)
        }
    }

    /// `calcHorizonLevelStrength()`: 1 levels fully, 0 is acro.
    fn horizon_strength(&mut self, rc: &Rc, attitude: [f32; 2]) -> f32 {
        let g = &self.g;
        let inclination = attitude[ROLL].abs().max(attitude[PITCH].abs());
        let stick = rc.deflection(ROLL).abs().max(rc.deflection(PITCH).abs());
        let mut s = ((g.horizon_degrees - inclination) / g.horizon_degrees).max(0.0);
        s *= ((g.horizon_sticks - stick) / g.horizon_sticks).max(0.0);
        s *= g.horizon;
        s.min(self.horizon_lpf.apply(s))
    }

    /// `pidLevel()`: the stick asks for an angle, and the angle error for a rate.
    fn pid_level(&mut self, axis: usize, mode: &Mode, rc: &Rc, setpoint: f32, angle: f32, horizon: f32) -> f32 {
        let g = &self.g;
        let max_rate_inv = 1.0 / rc.max_rate(axis).max(1.0);
        let mut limit = g.angle_limit;
        let mut ff = self.angle_ff_lpf[axis].apply(limit * rc.feedforward_rate(axis) * g.angle_ff * max_rate_inv);
        let mut target = limit * setpoint * max_rate_inv;
        if let Some(angles) = mode.autopilot_angle {
            // the lag of the filter would carry recent stick inputs into the hold
            ff = 0.0;
            target = angles[axis];
            limit = AUTOPILOT_ANGLE_LIMIT;
        }
        target = clampf(target, -limit, limit);
        let mut rate = (target - angle) * g.angle + ff;

        // yaw on a tilted craft moves roll and pitch, see the yaw axis in `run`
        let (other, sign) = if axis == ROLL { (PITCH, -1.0) } else { (ROLL, 1.0) };
        let earth_ref = if mode.alt_hold { 1.0 } else { g.earth_ref };
        rate += self.angle_yaw_setpoint * sign * sin_approx(self.angle_target[other] * DEG_TO_RAD) * earth_ref;
        self.angle_target[axis] = target;

        let rate = self.attitude_lpf[axis].apply(rate);
        if mode.level == Level::Angle {
            rate
        } else {
            setpoint * (1.0 - horizon) + rate * horizon
        }
    }

    /// `applyAcroTrainer()`: normal acro inside the angle limit, a wall at the limit.
    fn acro_trainer(&mut self, axis: usize, setpoint: f32, rate: f32, angle: f32) -> f32 {
        let g = &self.g;
        let sp_sign = sign(setpoint);
        let angle_sign = sign(angle);
        let mut out = setpoint;
        let mut reset = false;
        let state = &mut self.trainer_state[axis];
        if *state != 0 && *state != sp_sign {
            *state = 0; // the stick has reversed
        }
        if angle.abs() > g.trainer_limit && *state == 0 && angle_sign == sp_sign {
            *state = angle_sign;
            reset = true;
        }
        if *state != 0 {
            out = (g.trainer_limit * angle_sign as f32 - angle) * g.trainer_gain;
            out = clampf(out, -ACRO_TRAINER_SETPOINT_LIMIT, ACRO_TRAINER_SETPOINT_LIMIT);
        } else {
            // look ahead, further the faster it turns, and brake in time
            let lookahead = clampf(rate.abs() / ACRO_TRAINER_LOOKAHEAD_RATE_LIMIT, 0.0, 1.0) * g.trainer_lookahead;
            let projected = rate * lookahead + angle;
            let projected_sign = sign(projected);
            if projected.abs() > g.trainer_limit && projected_sign == sp_sign {
                out = (g.trainer_limit * projected_sign as f32 - projected) * g.trainer_gain;
                reset = true;
            }
        }
        if reset {
            self.t.i[axis] = 0.0;
        }
        out
    }

    /// `applyLaunchControl()` in pitch only mode: half stick gives the full 100 deg/s, whatever the rates are.
    fn launch_setpoint(&self, axis: usize, rc: &Rc, angle: f32) -> f32 {
        if axis != PITCH {
            return 0.0;
        }
        let rate = LAUNCH_CONTROL_MAX_RATE * clampf(rc.deflection(PITCH), -0.5, 0.5) * 2.0;
        let left = self.g.launch_angle - angle;
        if self.g.launch_angle <= 0.0 || rate <= 0.0 || left > LAUNCH_CONTROL_ANGLE_WINDOW {
            rate
        } else if left <= 0.0 {
            0.0
        } else {
            scale_range(left, 0.0, LAUNCH_CONTROL_ANGLE_WINDOW, LAUNCH_CONTROL_MIN_RATE, rate)
        }
    }
}

/// Rotates `v` by small angles, one axis after the other like the C code.
fn rotate_vector(v: &mut [f32; 3], angle: [f32; 3]) {
    for (i, a) in angle.into_iter().enumerate() {
        let (a1, a2) = ((i + 1) % 3, (i + 2) % 3);
        let new = v[a1] + v[a2] * a;
        v[a2] -= v[a1] * a;
        v[a1] = new;
    }
}
