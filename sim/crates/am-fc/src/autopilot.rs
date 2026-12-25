//! Port of `alt_hold_multirotor.c`, `pos_hold_multirotor.c` and the hold part of `autopilot_multirotor.c` with Betaflight's
//! default gains. Lengths in centimetres; horizontal vectors are `[east, north]`. The estimates of barometer, GPS and
//! compass come from the simulation, so the parts that guard against broken sensors are not here.
//!
//! The hover throttle is a setting on a real quad (`ap_hover_throttle`), which its owner measures once, and he adjusts the gains
//! to it. Here it is measured in flight and scales the altitude gains, so that every craft holds its height as if it had been set
//! up with care. The altitude hold also brakes before it picks its height, like Betaflight's position hold does.
use crate::filter::{pt3_gain, Pt3};
use crate::maths::{scale_range, wrap_180, DEG_TO_RAD};
use crate::rc::{Rc, MIN_CHECK, YAW};
use am_core::clampf;

const PERIOD_S: f32 = 0.01;

const ALT_KP: f32 = 0.54;
const ALT_KI: f32 = 0.15;
const ALT_KD: f32 = 0.9;
const ALT_KA: f32 = 0.18;
const ALT_KF: f32 = 0.6;
const ALT_I_LIMIT: f32 = 150.0;
const ALT_DEADBAND: f32 = 0.2;
const MAX_CLIMB_CM_S: f32 = 500.0;
const ALT_BRAKING_EXIT: f32 = 30.0;
/// Throttle values of the altitude controller are in microseconds above 1000.
const THROTTLE_MIN: f32 = 100.0;
const THROTTLE_MAX: f32 = 900.0;
const HOVER_MIN: f32 = 100.0;
const HOVER_MAX: f32 = 700.0;
/// `ap_hover_throttle` of the craft that the default gains were made for. A heavier one needs larger changes of its throttle for
/// the same acceleration.
const HOVER_DEFAULT: f32 = 275.0;
const HOVER_LEARN_S: f32 = 0.4;
/// Thrust grows roughly with this power of the throttle.
const THRUST_EXPONENT: f32 = 1.7;
/// The motors follow the throttle this much later.
const MOTOR_LAG_S: f32 = 0.03;

const POS_KP: f32 = 0.12;
const POS_KI: f32 = 0.0051;
const POS_KD: f32 = 0.3;
const POS_KA: f32 = 0.045;
const POS_KF: f32 = 0.003;
const POS_DRAG: f32 = 0.01;
const POS_F_CUTOFF_HZ: f32 = 3.0;
const POS_ERROR_LIMIT: f32 = 2000.0;
const POS_STICK_DEADBAND: f32 = 0.05;
const MAX_VELOCITY_CM_S: f32 = 500.0;
const MAX_ANGLE: f32 = 50.0;
const BRAKING_EXIT_SHARE: f32 = 0.1;
const BRAKING_TIMEOUT_S: f32 = 1.2;

const YAW_KP: f32 = 1.8;
const YAW_MAX_RATE: f32 = 150.0;
const YAW_RAMP_S: f32 = 1.0;
const YAW_STICK_DEADBAND: f32 = 0.1;

pub struct NavInput {
    pub armed: bool,
    pub alt_hold: bool,
    pub pos_hold: bool,
    pub throttle_stick: f32,
    pub height: f32,
    pub climb: f32,
    pub pos: [f32; 2],
    pub vel: [f32; 2],
    /// East, north, up in cm/s^2, without gravity.
    pub accel: [f32; 3],
    /// Estimated heading, degrees clockwise from north.
    pub heading: f32,
    pub cos_tilt: f32,
    /// Smoothed accelerometer value along the thrust, g.
    pub load: f32,
    /// Throttle that the motors get at the moment.
    pub collective: f32,
}

#[derive(Clone, Copy, Default)]
struct Braking {
    active: bool,
    time: f32,
    direction: [f32; 2],
    exit_speed: f32,
}

#[derive(Default)]
pub struct Autopilot {
    wait: f32,

    alt_active: bool,
    alt_target: f32,
    /// Seconds left to stop a climb or a descent before its height is held.
    alt_braking: f32,
    alt_i: f32,
    hover: f32,
    collective: f32,
    learned_hover: Option<f32>,
    /// Seconds of flight in the estimate, weighted, up to its memory.
    hover_weight: f32,

    pos_active: bool,
    sticks_active: bool,
    target: [f32; 2],
    target_vel: [f32; 2],
    prev_target_vel: [f32; 2],
    error: [f32; 2],
    integral: [f32; 2],
    f_lpf: [Pt3; 2],
    braking: Braking,
    saturated: bool,
    yaw_target: Option<f32>,
    yaw_ramp: f32,

    /// Mixer throttle 0..1 while the altitude is held.
    pub throttle: Option<f32>,
    /// Roll and pitch in degrees while the position is held.
    pub angle: Option<[f32; 2]>,
    /// Yaw rate that holds the heading, positive to the left.
    pub yaw_rate: Option<f32>,
}

fn norm(v: [f32; 2]) -> f32 {
    (v[0] * v[0] + v[1] * v[1]).sqrt()
}

impl Autopilot {
    pub fn new() -> Self {
        let mut a = Autopilot::default();
        for f in &mut a.f_lpf {
            f.k = pt3_gain(POS_F_CUTOFF_HZ, PERIOD_S);
        }
        a
    }

    /// On every gyro loop, works at 100 Hz.
    pub fn update(&mut self, dt: f32, c: &NavInput, rc: &Rc) {
        self.wait += dt;
        let entering = (c.alt_hold && !self.alt_active) || (c.pos_hold && !self.pos_active);
        let leaving = (!c.alt_hold && self.alt_active) || (!c.pos_hold && self.pos_active);
        // a change of mode does not wait for the next turn, or the motors would see one loop without a throttle
        if self.wait < PERIOD_S * 0.999 && !entering && !leaving {
            return;
        }
        let dt = clampf(self.wait, PERIOD_S * 0.25, PERIOD_S * 4.0);
        self.wait = 0.0;
        self.learn_hover(dt, c);
        self.altitude(dt, c, rc);
        self.position(dt, c, rc);
    }

    /// Works back from throttle and load to the throttle that gives a load of 1 g.
    fn learn_hover(&mut self, dt: f32, c: &NavInput) {
        if !c.armed {
            self.learned_hover = None;
            self.hover_weight = 0.0;
            self.collective = 0.0;
            return;
        }
        self.collective += (c.collective - self.collective) * (dt / MOTOR_LAG_S).min(1.0);
        if self.collective < 0.05 || c.load < 0.3 {
            return;
        }
        let hover = self.collective * c.load.powf(-1.0 / THRUST_EXPONENT);
        // the closer to a hover, the less the exponent matters
        let trust = c.load.min(1.0 / c.load);
        let weight = dt * trust * trust;
        // a plain mean at first: the samples of the motors spinning up must not outlive the better ones that follow
        self.hover_weight = (self.hover_weight + weight).min(HOVER_LEARN_S);
        let known = self.learned_hover.unwrap_or(hover);
        self.learned_hover = Some(known + (hover - known) * (weight / self.hover_weight).min(1.0));
    }

    fn altitude(&mut self, dt: f32, c: &NavInput, rc: &Rc) {
        if !c.alt_hold {
            self.alt_active = false;
            self.throttle = None;
            return;
        }
        if !self.alt_active {
            self.alt_active = true;
            self.alt_i = 0.0;
            self.alt_target = c.height;
            self.alt_braking = BRAKING_TIMEOUT_S;
            // without an estimate the throttle of the moment has to do, as in Betaflight without the setting
            let hover = self.learned_hover.map_or(rc.throttle() * 1000.0, |h| (MIN_CHECK + h * (1.0 - MIN_CHECK)) * 1000.0);
            self.hover = clampf(hover, HOVER_MIN, HOVER_MAX);
        }

        // the stick asks for a climb rate outside a deadband around the hover throttle
        let mut factor = 0.0;
        if c.throttle_stick >= MIN_CHECK {
            let hover = self.hover / 1000.0;
            let (low, high) = (hover * (1.0 - ALT_DEADBAND), hover + ALT_DEADBAND * (1.0 - hover));
            let t = rc.throttle();
            if t < low {
                factor = scale_range(t, 0.0, low, -1.0, 0.0);
            } else if t > high {
                factor = scale_range(t, high, 1.0, 0.0, 1.0);
            }
        }
        let target_vel = clampf(factor, -1.0, 1.0) * MAX_CLIMB_CM_S;
        // Stops first and holds the height where that happened, like the position hold does. Betaflight goes back to the height
        // where the switch was flipped or the stick let go, which after a fast climb looks like a mistake.
        if factor != 0.0 {
            self.alt_braking = BRAKING_TIMEOUT_S;
        } else if self.alt_braking > 0.0 {
            self.alt_target = c.height;
            self.alt_braking = if c.climb.abs() < ALT_BRAKING_EXIT { 0.0 } else { self.alt_braking - dt };
        }
        if (c.height - self.alt_target).abs() < MAX_CLIMB_CM_S {
            self.alt_target += target_vel * dt;
        }

        let error = self.alt_target - c.height;
        let relax = if error.abs() < 200.0 { 1.0 } else { 0.1 };
        self.alt_i = clampf(self.alt_i + error * ALT_KI * relax * dt, -ALT_I_LIMIT, ALT_I_LIMIT);
        // P is balanced by D, this limit makes the climb settle at the maximum rate
        let p_limit = MAX_CLIMB_CM_S * ALT_KD;
        let p = clampf(error * ALT_KP, -p_limit, p_limit);
        let mut boost = 1.0;
        if c.climb.abs() > 500.0 {
            let ratio = c.climb.abs() / 500.0;
            boost = (3.0 * ratio - 2.0) / ratio;
        }
        let d = -c.climb * ALT_KD * boost;
        let a = -c.accel[2] * ALT_KA;
        let f = target_vel * ALT_KF;
        let scale = clampf(self.hover / HOVER_DEFAULT, 0.4, 3.0);
        let offset = ((p + self.alt_i + d + a + f) * scale + self.hover) / c.cos_tilt.max(0.5);
        let us = clampf(offset, THROTTLE_MIN, THROTTLE_MAX);
        self.throttle = Some(clampf((us - MIN_CHECK * 1000.0) / (1000.0 - MIN_CHECK * 1000.0), 0.0, 1.0));
    }

    fn start_braking(&mut self, c: &NavInput) {
        let speed = norm(c.vel);
        let direction = if speed > 1.0 { c.vel.map(|v| v / speed) } else { [0.0; 2] };
        self.braking = Braking { active: true, time: 0.0, direction, exit_speed: (speed * BRAKING_EXIT_SHARE).max(1.0) };
    }

    /// Full stick is the maximum velocity, turned from the heading of the craft into the earth frame.
    fn stick_velocity(rc: &Rc, sin: f32, cos: f32) -> [f32; 2] {
        let roll = rc.setpoint(0) * MAX_VELOCITY_CM_S / rc.max_rate(0).max(1.0);
        let pitch = rc.setpoint(1) * MAX_VELOCITY_CM_S / rc.max_rate(1).max(1.0);
        [pitch * sin + roll * cos, pitch * cos - roll * sin]
    }

    fn position(&mut self, dt: f32, c: &NavInput, rc: &Rc) {
        if !c.pos_hold {
            self.pos_active = false;
            self.angle = None;
            self.yaw_rate = None;
            self.yaw_target = None;
            self.yaw_ramp = 0.0;
            return;
        }
        if !self.pos_active {
            self.pos_active = true;
            self.sticks_active = false;
            self.target = c.pos;
            self.error = [0.0; 2];
            self.integral = [0.0; 2];
            self.target_vel = [0.0; 2];
            self.prev_target_vel = [0.0; 2];
            self.saturated = false;
            for f in &mut self.f_lpf {
                f.seed(0.0);
            }
            self.start_braking(c);
        }
        let sticks = rc.deflection(0).abs() > POS_STICK_DEADBAND || rc.deflection(1).abs() > POS_STICK_DEADBAND;
        if sticks && !self.sticks_active {
            self.error = [0.0; 2];
            self.braking.active = false;
        } else if !sticks && self.sticks_active {
            self.target = c.pos;
            self.start_braking(c);
        }
        self.sticks_active = sticks;

        let (sin, cos) = (c.heading * DEG_TO_RAD).sin_cos();
        let mut settled = false;
        if sticks {
            self.target_vel = Self::stick_velocity(rc, sin, cos);
        } else if self.braking.active {
            // the smoothed setpoint still has a tail, following it eases the target velocity to zero
            self.target_vel = Self::stick_velocity(rc, sin, cos);
            self.target = c.pos;
            let b = &mut self.braking;
            b.time += dt;
            let reversed = c.vel[0] * b.direction[0] + c.vel[1] * b.direction[1] < 0.0;
            if norm(c.vel) < b.exit_speed || b.time >= BRAKING_TIMEOUT_S || reversed {
                b.active = false;
            }
        } else {
            self.target_vel = [0.0; 2];
            settled = true;
        }

        self.hold_heading(dt, c, rc);

        let mut sum = [0.0; 2];
        for (axis, out) in sum.iter_mut().enumerate() {
            let vel = c.vel[axis];
            if sticks {
                // no point to hold: the integral of the velocity error stands in for the distance and carries the cruise tilt
                let step = (self.target_vel[axis] - vel) * dt;
                if !self.saturated || step * self.error[axis] < 0.0 {
                    self.error[axis] += step;
                }
            } else {
                self.error[axis] = self.target[axis] - c.pos[axis];
            }
            self.error[axis] = clampf(self.error[axis], -POS_ERROR_LIMIT, POS_ERROR_LIMIT);
            if settled {
                // against the wind
                self.integral[axis] = clampf(self.integral[axis] + self.error[axis] * dt, -POS_ERROR_LIMIT, POS_ERROR_LIMIT);
            }
            let vel_change = (self.target_vel[axis] - self.prev_target_vel[axis]) / dt;
            self.prev_target_vel[axis] = self.target_vel[axis];
            let boost = 1.0 + vel.abs() * 0.0005;
            let d = -vel * POS_KD * boost + vel * POS_DRAG;
            let f = self.f_lpf[axis].apply(self.target_vel[axis] * POS_KD * boost + vel_change * POS_KF);
            *out = self.error[axis] * POS_KP + self.integral[axis] * POS_KI + d - c.accel[axis] * POS_KA + f;
        }
        let mut angle = [cos * sum[0] - sin * sum[1], sin * sum[0] + cos * sum[1]];
        let lean = norm(angle);
        self.saturated = lean > MAX_ANGLE;
        if self.saturated {
            angle = angle.map(|a| a * MAX_ANGLE / lean);
        }
        self.angle = Some(angle);
    }

    /// `updateYawControl()`: keeps the nose where the pilot left it.
    fn hold_heading(&mut self, dt: f32, c: &NavInput, rc: &Rc) {
        let steering = rc.command(YAW).abs() >= YAW_STICK_DEADBAND;
        let target = match self.yaw_target {
            Some(t) if !steering => t,
            _ => c.heading,
        };
        self.yaw_target = Some(target);
        self.yaw_ramp = (self.yaw_ramp + dt / YAW_RAMP_S).min(1.0);
        let rate = wrap_180(c.heading - target) * YAW_KP * self.yaw_ramp;
        self.yaw_rate = if steering { None } else { Some(clampf(rate, -YAW_MAX_RATE, YAW_MAX_RATE)) };
    }
}
