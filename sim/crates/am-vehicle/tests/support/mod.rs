//! Shared by the flight tests: a reference craft, an empty world and a small rate controller (am-fc is tested on its own).
#![allow(dead_code)]
use am_core::*;
use am_vehicle::Vehicle;

pub const DT: f64 = 1.0 / 8000.0;

/// 5 inch 6S freestyle quad with the calibrated Gemfan 51433 propeller, calm air, full battery.
pub fn reference() -> Params {
    let mut q = PARAM_DEFAULTS;
    q[p::PROP_CHORD] = 0.0091;
    q[p::ENV_TURBULENCE] = 0.0;
    q
}

pub struct Void;
impl CollisionWorld for Void {
    fn sphere_contacts(&self, _: Vec3, _: f64, _: &mut Vec<Contact>) {}
    fn raycast(&self, _: Vec3, _: Vec3, _: f64) -> Option<RayHit> {
        None
    }
    fn near_anything(&self, _: Vec3, _: f64) -> bool {
        false
    }
}

pub fn ground() -> PlaneWorld {
    PlaneWorld { y: 0.0, material: 6 }
}

/// PID on the gyro with a filtered D term and a Betaflight style mixer with airmode.
pub struct Rate {
    pub kp: [f64; 3],
    pub ki: [f64; 3],
    pub kd: [f64; 3],
    i: [f64; 3],
    last: [f64; 3],
    d: [f64; 3],
    /// D term low pass, Hz.
    pub d_hz: f64,
}

impl Rate {
    pub fn new(gain: f64) -> Rate {
        let g = |v: f64| v * gain;
        Rate { kp: [g(0.0011), g(0.0012), g(0.0030)], ki: [0.012, 0.012, 0.02], kd: [g(1.5e-5), g(1.7e-5), 0.0], i: [0.0; 3], last: [0.0; 3], d: [0.0; 3], d_hz: 110.0 }
    }
    pub fn mix(&mut self, v: &Vehicle, sp: [f64; 3], throttle: f64) -> [f32; 4] {
        let g = v.gyro();
        let mut u = [0.0; 3];
        let k = 1.0 - (-core::f64::consts::TAU * self.d_hz * DT).exp();
        for a in 0..3 {
            let x = g[a] as f64;
            let e = sp[a] - x;
            self.i[a] = (self.i[a] + e * self.ki[a] * DT).clamp(-0.3, 0.3);
            self.d[a] += ((x - self.last[a]) / DT - self.d[a]) * k;
            self.last[a] = x;
            u[a] = e * self.kp[a] + self.i[a] - self.d[a] * self.kd[a];
        }
        // motors: rear right, front right, rear left, front left; props out
        let r = [-1.0, -1.0, 1.0, 1.0];
        let p = [1.0, -1.0, 1.0, -1.0];
        let y = [1.0, -1.0, -1.0, 1.0].map(|s: f64| s * YAW_SIGN);
        let m: [f64; 4] = core::array::from_fn(|i| u[0] * r[i] + u[1] * p[i] + u[2] * y[i]);
        let (lo, hi) = m.iter().fold((f64::MAX, f64::MIN), |(a, b), x| (a.min(*x), b.max(*x)));
        let span = (hi - lo).max(1.0) + 1e-9;
        let t = throttle.clamp(-lo / span, 1.0 - hi / span);
        core::array::from_fn(|i| ((t + m[i] / span).clamp(0.0, 1.0) * 0.945 + 0.055) as f32)
    }
}
/// Motor 0 (rear right) turns counter clockwise with props out, so its reaction yaws the craft clockwise: right.
const YAW_SIGN: f64 = 1.0;

/// Holds an attitude rate for `secs`, calls `f` after every step.
pub fn fly(v: &mut Vehicle, fc: &mut Rate, world: &dyn CollisionWorld, secs: f64, sp: [f64; 3], throttle: f64, mut f: impl FnMut(&Vehicle)) {
    for _ in 0..(secs / DT).round() as usize {
        let cmd = fc.mix(v, sp, throttle);
        v.step(DT, &cmd, &[false; 4], false, world);
        f(v);
    }
}

pub fn state(v: &Vehicle) -> [f32; STATE_COUNT] {
    let mut s = [0.0; STATE_COUNT];
    v.write_state(&mut s);
    s
}

pub fn events(v: &mut Vehicle) -> Vec<[f32; EVENT_STRIDE]> {
    let mut e = Vec::new();
    v.drain_events(&mut |r| e.push(*r));
    e
}

/// Attitude with the nose pushed down.
pub fn nose_down(deg: f64) -> Quat {
    Quat::from_axis_angle(Vec3::X, -deg.to_radians())
}
