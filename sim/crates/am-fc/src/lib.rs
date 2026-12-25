//! Flight controller: a port of the Betaflight 2026.12.2 control loop to Rust, single precision like the original.
//!
//! Betaflight is free software under the GPL version 3 or later, copyright of the Cleanflight and Betaflight contributors
//! (<https://github.com/betaflight/betaflight>). Constants, order of operations and names follow the C sources named at the top
//! of each module, so that a tune from a real quad can be typed in and behaves the same way.
//!
//! The simulation speaks pilot signs (yaw to the right is positive), Betaflight counts yaw to the left as positive. The
//! conversion happens in [`FlightController::step`] and in [`rc::Rc::packet`] only. Everything inside is in Betaflight's frames.
//!
//! The public API below is a contract used by am-wasm. Keep the signatures.
mod arming;
mod autopilot;
mod dyn_notch;
mod filter;
mod gyro;
mod imu;
mod maths;
mod mixer;
mod pid;
mod rates;
mod rc;

use am_core::*;
use arming::{Arming, Packet, Reception, Switches};
use autopilot::{Autopilot, NavInput};
use gyro::Gyro;
use imu::Imu;
use mixer::{MixInput, Mixer};
use pid::{Level, Mode, Pid};
use rates::{AxisRates, ThrottleCurve};
use rc::Rc;

/// More than any gyro of a flight controller can measure.
const GYRO_LIMIT: f32 = 4000.0;
const ACC_LIMIT: f32 = 200.0;
/// `small_angle`: cosine of the largest tilt that still arms, 25 degrees.
const COS_SMALL_ANGLE: f32 = 0.906_307_8;
/// A pack below this is flat. Values close to zero mean that nobody measures the voltage.
const FLAT_CELL_V: f32 = 3.0;

/// Values of `INPUT.mode`.
mod mode {
    pub const ANGLE: u8 = 1;
    pub const HORIZON: u8 = 2;
    pub const ALT_HOLD: u8 = 3;
    pub const POS_HOLD: u8 = 4;
    pub const TRAINER: u8 = 5;
}

pub struct FlightController {
    params: Box<Params>,
    gyro_dt: f32,
    pid_denom: u32,
    /// Gyro loops since the last filter run.
    phase: u32,
    mode: u8,
    /// Roll, pitch, yaw and throttle of the last packet.
    sticks: [f32; 4],
    rc: Rc,
    gyro: Gyro,
    imu: Imu,
    arming: Arming,
    autopilot: Autopilot,
    pid: Pid,
    mixer: Mixer,
}

/// Limits a value and turns anything that is not a number into zero.
fn sane(v: f32, limit: f32) -> f32 {
    if v.is_finite() {
        clampf(v, -limit, limit)
    } else {
        0.0
    }
}

/// Takes over what can be used: a broken value becomes the default, a huge one is cut before products of it overflow.
fn copy_params(to: &mut Params, from: &Params) {
    for ((v, new), default) in to.iter_mut().zip(from).zip(&PARAM_DEFAULTS) {
        *v = if new.is_finite() { clampf(*new, -1e6, 1e6) } else { *default };
    }
}

/// Loop time in seconds and PID denominator.
fn timing(q: &Params) -> (f32, u32) {
    (1.0 / loop_hz(q) as f32, clampf(q[p::FC_PID_DENOM].round(), 1.0, 16.0) as u32)
}
fn loop_hz(q: &Params) -> u32 {
    clampf((q[p::FC_LOOPTIME_KHZ] * 1000.0).round(), 1000.0, 8000.0) as u32
}

impl FlightController {
    pub fn new(params: &Params) -> Self {
        let mut q = Box::new(PARAM_DEFAULTS);
        copy_params(&mut q, params);
        let (gyro_dt, pid_denom) = timing(&q);
        let dt = gyro_dt * pid_denom as f32;
        let rc = Rc::new(&q, dt);
        let max_yaw_rate = rc.max_rate(rc::YAW);
        let mut arming = Arming::new();
        arming.configure(q[p::FC_AIRMODE] > 0.5, q[p::FC_LAUNCH_THROTTLE]);
        FlightController {
            gyro_dt,
            pid_denom,
            phase: 0,
            mode: 0,
            sticks: [0.0; 4],
            rc,
            gyro: Gyro::new(&q, gyro_dt, dt, max_yaw_rate),
            imu: Imu::new(),
            arming,
            autopilot: Autopilot::new(),
            pid: Pid::new(&q, dt),
            mixer: Mixer::new(&q, dt),
            params: q,
        }
    }

    /// Apply new parameters while running (live tuning). Filter state, I terms, arming state and attitude survive.
    pub fn apply(&mut self, params: &Params) {
        copy_params(&mut self.params, params);
        let q = &*self.params;
        let (gyro_dt, pid_denom) = timing(q);
        if (gyro_dt, pid_denom) != (self.gyro_dt, self.pid_denom) {
            self.phase = 0;
        }
        self.gyro_dt = gyro_dt;
        self.pid_denom = pid_denom;
        let dt = gyro_dt * pid_denom as f32;
        self.rc.configure(q, dt);
        self.gyro.configure(q, gyro_dt, dt, self.rc.max_rate(rc::YAW));
        self.arming.configure(q[p::FC_AIRMODE] > 0.5, q[p::FC_LAUNCH_THROTTLE]);
        self.pid.configure(q, dt);
        self.mixer.configure(q, dt);
        self.mixer.restore_dyn_lpf(&mut self.pid, &mut self.gyro);
    }

    /// Back to the state right after boot, disarmed. An arm switch that is still on arms again with the first packet that
    /// finds the throttle closed, unlike on a real quad: a reset in the game is no reason to reach for the switch.
    pub fn reset(&mut self) {
        *self = FlightController::new(&self.params);
    }

    /// The game put the craft into another attitude in mid air: the estimate follows at once instead of drifting there for seconds.
    /// The quaternion is that of the simulator: body +X right, +Y up, -Z forward.
    pub fn set_attitude(&mut self, x: f32, y: f32, z: f32, w: f32) {
        self.imu.set([w, -z, -x, y]);
    }

    /// Gyro loop rate in Hz. `step` is called at exactly this rate.
    pub fn loop_hz(&self) -> u32 {
        loop_hz(&self.params)
    }

    /// One gyro loop.
    ///
    /// Without `link_ok` no packet counts, however long `rc_new` stays on. The sticks then hold for 300 ms, spring back with the
    /// throttle closed while the craft levels itself, and after 1.5 s the motors stop. Packets that merely fail to come while
    /// `link_ok` is on change nothing. A `heading` that is not a number stands for a craft without a compass.
    pub fn step(&mut self, input: &FcInput) -> FcOutput {
        let gyro = input.gyro.map(|v| sane(v, GYRO_LIMIT));
        let acc = input.acc.map(|v| sane(v, ACC_LIMIT));
        let vbat = sane(input.vbat, 1000.0);

        self.radio(input, vbat);

        self.gyro.push([gyro[0], gyro[1], -gyro[2]]);
        self.phase += 1;
        if self.phase >= self.pid_denom {
            self.phase = 0;
            self.gyro.filter(&input.rpm.map(|v| sane(v, 1e6).abs()));
        }

        let level = match self.mode {
            _ if self.arming.dropped() => Level::Angle,
            mode::ANGLE | mode::ALT_HOLD | mode::POS_HOLD => Level::Angle,
            mode::HORIZON => Level::Horizon,
            _ => Level::Off,
        };
        let armed = self.arming.armed;
        // our body axes are X right, Y up, -Z forward
        let acc = [-acc[2], -acc[0], acc[1]];
        let heading = input.heading.is_finite().then(|| sane(input.heading, 1e4));
        self.imu.update(self.gyro_dt, self.gyro.for_imu, acc, heading, armed, level != Level::Off);
        self.navigate(input, armed && self.arming.throttle_raised && !self.arming.turtle);

        // the PID runs half a period after the filters, so that both never fall into the same gyro loop
        if self.phase == self.pid_denom / 2 {
            self.control(level, vbat);
        }

        let t = &self.pid.t;
        let pilot = |v: [f32; 3]| [v[0], v[1], -v[2]];
        FcOutput {
            motor: self.mixer.motor,
            reverse: [self.arming.turtle; 4],
            armed: self.arming.armed,
            arm_block: self.arming.block(),
            turtle: self.arming.turtle,
            setpoint: pilot(t.setpoint),
            gyro_filtered: pilot(self.gyro.filtered),
            pid_p: pilot(t.p),
            pid_i: pilot(t.i),
            pid_d: pilot(t.d),
            pid_f: pilot(t.f),
            throttle: self.mixer.throttle,
            saturated: self.mixer.saturated,
            attitude: self.imu.attitude,
        }
    }

    /// Packets of the receiver, and what replaces them when they stop.
    fn radio(&mut self, input: &FcInput, vbat: f32) {
        let dt_us = (self.gyro_dt * 1e6).round();
        self.rc.tick(dt_us);
        let reception = self.arming.receive(dt_us as u32, input.rc_new, input.link_ok);
        let mut switches = None;
        match reception {
            Reception::Nothing | Reception::Repeat => {}
            Reception::Centred => self.sticks = [0.0; 4],
            Reception::Packet => {
                let [roll, pitch, yaw] = input.rc.map(|v| sane(v, 1.0));
                self.sticks = [roll, pitch, yaw, clampf(sane(input.throttle, 1.0), 0.0, 1.0)];
                let acro = !(mode::ANGLE..=mode::POS_HOLD).contains(&input.mode);
                switches = Some(Switches { arm: input.arm, turtle: input.turtle, launch: input.launch, acro });
                if input.mode != self.mode && !self.arming.dropped() {
                    self.mode = input.mode;
                    self.pid.reset_trainer();
                }
            }
        }
        if reception != Reception::Nothing {
            let [roll, pitch, yaw, throttle] = self.sticks;
            self.rc.packet([roll, pitch, yaw], throttle, reception == Reception::Packet);
            let was_armed = self.arming.armed;
            let cell = vbat / self.params[p::BATT_CELLS].max(1.0);
            let launched = self.arming.packet(&Packet {
                switches,
                throttle,
                upright: self.imu.cos_tilt() > COS_SMALL_ANGLE,
                battery_ok: vbat < 1.0 || cell > FLAT_CELL_V,
            });
            if launched {
                self.pid.reset_iterm();
            }
            if self.arming.armed && !was_armed {
                self.pid.reset_trainer();
            }
        }
        if !self.arming.armed {
            self.mixer.stop();
        }
    }

    fn navigate(&mut self, input: &FcInput, flying: bool) {
        let limit = 1e7;
        let nav = NavInput {
            armed: flying,
            alt_hold: flying && matches!(self.mode, mode::ALT_HOLD | mode::POS_HOLD),
            pos_hold: flying && self.mode == mode::POS_HOLD,
            throttle_stick: self.sticks[3],
            height: sane(input.height * 100.0, limit),
            climb: sane(input.climb * 100.0, limit),
            // east and north are +X and -Z of the world
            pos: [sane(input.pos[0] * 100.0, limit), sane(input.pos[2] * -100.0, limit)],
            vel: [sane(input.vel[0] * 100.0, limit), sane(input.vel[2] * -100.0, limit)],
            accel: self.imu.earth_acceleration().map(|a| a * 100.0),
            heading: self.imu.attitude[2],
            cos_tilt: self.imu.cos_tilt(),
            load: self.imu.load(),
            collective: self.mixer.collective,
        };
        self.autopilot.update(self.gyro_dt, &nav, &self.rc);
    }

    /// Stick commands, PID controller and mixer.
    fn control(&mut self, level: Level, vbat: f32) {
        let a = &self.arming;
        let mode = Mode {
            level,
            alt_hold: self.autopilot.throttle.is_some(),
            autopilot_angle: self.autopilot.angle,
            trainer: self.mode == mode::TRAINER,
            launch: a.launch_active(),
            anti_gravity: !a.turtle,
            reset_iterm: a.reset_iterm,
        };
        let mix = MixInput {
            armed: a.armed,
            airmode: a.airmode,
            throttle_raised: a.throttle_raised,
            crash_flip: a.turtle,
            launch: a.launch_active(),
            autopilot_throttle: self.autopilot.throttle,
            vbat,
        };
        self.rc.update(self.autopilot.yaw_rate, level == Level::Horizon);
        self.pid.run(&mode, &self.rc, &self.gyro, [self.imu.attitude[0], self.imu.attitude[1]]);
        self.mixer.run(&mix, &mut self.pid, &mut self.gyro, &self.rc);
    }
}

/// Setpoint in deg/s for a stick deflection (-1..1) on axis 0 roll, 1 pitch, 2 yaw. Used by the FC itself and by the UI rate graph.
pub fn rate_curve(params: &Params, axis: usize, stick: f32) -> f32 {
    AxisRates::from_params(params, axis.min(2)).apply(sane(stick, 1.0))
}

/// Throttle after mid/expo/hover/limit for a stick position 0..1. Used by the FC itself and by the UI graph.
/// The flight controller cuts off the lowest 5 % of the stick (`min_check`) before it looks up this curve.
pub fn throttle_curve(params: &Params, stick: f32) -> f32 {
    let curve = ThrottleCurve::from_params(params);
    curve.limit(curve.lookup(clampf(sane(stick, 1.0), 0.0, 1.0)))
}
