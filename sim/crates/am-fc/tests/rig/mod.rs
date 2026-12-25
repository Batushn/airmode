//! A quad that is just good enough to close the loop: rigid body, first order motors, thrust and drag torque with the square of
//! the speed, linear air drag. The real physics live in am-phys.
#![allow(dead_code)] // every test binary uses a different part
use am_core::*;
use am_fc::FlightController;

pub const RPM_MAX: f64 = 31000.0;
pub const G: f64 = 9.80665;
/// Prop plus bell, kg m2.
const ROTOR_J: f64 = 8.5e-6;

pub struct Quad {
    pub q: Quat,
    /// Body rates, rad/s.
    pub w: Vec3,
    pub pos: Vec3,
    pub vel: Vec3,
    pub rpm: [f64; 4],
    pub wind: Vec3,
    /// Specific force in the body frame, g.
    pub acc: Vec3,
    pub mass: f64,
    pub inertia: Vec3,
    pub max_thrust: f64,
    pub motor_lag_s: f64,
    pub props_out: bool,
    /// Stands on the ground at height 0 instead of falling through.
    pub ground: bool,
}

impl Quad {
    pub fn new(props_out: bool) -> Self {
        Quad {
            q: Quat::from_axis_angle(Vec3 { x: 0.0, y: 1.0, z: 0.0 }, 0.0),
            w: Vec3::from_f32([0.0; 3]),
            pos: Vec3 { x: 0.0, y: 20.0, z: 0.0 },
            vel: Vec3::from_f32([0.0; 3]),
            rpm: [0.0; 4],
            wind: Vec3::from_f32([0.0; 3]),
            acc: Vec3 { x: 0.0, y: 1.0, z: 0.0 },
            mass: 0.68,
            inertia: Vec3 { x: 0.0034, y: 0.0062, z: 0.0031 },
            max_thrust: 15.0,
            motor_lag_s: 0.025,
            props_out,
            ground: false,
        }
    }

    /// Torque of the props on the airframe for the present motor speeds, body axes.
    pub fn torque(&self, reverse: bool) -> Vec3 {
        const ARM: f64 = 0.0795;
        let mut t = Vec3::from_f32([0.0; 3]);
        for i in 0..4 {
            let r = Vec3 { x: if i < 2 { ARM } else { -ARM }, y: 0.0, z: if i % 2 == 0 { ARM } else { -ARM } };
            let force = self.max_thrust * (self.rpm[i] / RPM_MAX).powi(2) * if reverse { -0.6 } else { 1.0 };
            t += r.cross(Vec3 { x: 0.0, y: force, z: 0.0 });
            t.y += self.spin(i) * force * 0.013;
        }
        t
    }

    /// +1 when the reaction of motor `i` turns the nose to the left: rear right and front left with props in.
    fn spin(&self, i: usize) -> f64 {
        let left = i == 0 || i == 3;
        if left != self.props_out {
            1.0
        } else {
            -1.0
        }
    }

    pub fn step(&mut self, duty: &[f32; 4], reverse: bool, dt: f64) {
        let mut torque = self.torque(reverse);
        let mut thrust = 0.0;
        for i in 0..4 {
            let target = duty[i] as f64 * RPM_MAX;
            let change = (target - self.rpm[i]) * dt / self.motor_lag_s;
            self.rpm[i] += change;
            torque.y += self.spin(i) * ROTOR_J * change / dt * core::f64::consts::PI / 30.0;
            thrust += self.max_thrust * (self.rpm[i] / RPM_MAX).powi(2) * if reverse { -0.6 } else { 1.0 };
        }
        let lift = self.q.rotate(Vec3 { x: 0.0, y: thrust, z: 0.0 });
        if self.ground && self.pos.y <= 0.0 && lift.y < self.mass * G {
            // the legs carry it: no motion, no rotation
            self.pos.y = 0.0;
            self.vel = Vec3::from_f32([0.0; 3]);
            self.w = self.vel;
            self.acc = self.q.unrotate(Vec3 { x: 0.0, y: 1.0, z: 0.0 });
            return;
        }
        let i = self.inertia;
        let momentum = Vec3 { x: self.w.x * i.x, y: self.w.y * i.y, z: self.w.z * i.z };
        let t = torque - self.w.cross(momentum) - self.w * 2e-4;
        self.w += Vec3 { x: t.x / i.x, y: t.y / i.y, z: t.z / i.z } * dt;
        self.q = self.q.integrate_body(self.w, dt);

        let air = self.vel - self.wind;
        let force = lift - air * (0.05 + 0.012 * air.len());
        let a = force * (1.0 / self.mass) - Vec3 { x: 0.0, y: G, z: 0.0 };
        self.vel += a * dt;
        self.pos += self.vel * dt;
        self.acc = self.q.unrotate(a + Vec3 { x: 0.0, y: G, z: 0.0 }) * (1.0 / G);
    }

    /// Body rates in pilot axes, deg/s.
    pub fn rates(&self) -> [f64; 3] {
        body_to_pilot_dps(self.w)
    }
    pub fn heading(&self) -> f64 {
        let f = self.q.rotate(Vec3 { x: 0.0, y: 0.0, z: -1.0 });
        f.x.atan2(-f.z).to_degrees()
    }
    /// Lean to the right and nose down, degrees.
    pub fn lean(&self) -> [f64; 2] {
        let up = self.q.unrotate(Vec3 { x: 0.0, y: 1.0, z: 0.0 });
        [(-up.x).atan2(up.y).to_degrees(), up.z.asin().to_degrees()]
    }
    pub fn tilt(&self) -> f64 {
        self.q.rotate(Vec3 { x: 0.0, y: 1.0, z: 0.0 }).y.clamp(-1.0, 1.0).acos().to_degrees()
    }
}

pub struct Rig {
    pub fc: FlightController,
    pub quad: Quad,
    pub input: FcInput,
    pub out: FcOutput,
    pub t: f64,
    /// Seconds between two radio packets.
    pub packet_s: f64,
    next_packet: f64,
    pub rng: Rng,
    /// Gyro noise in deg/s RMS and vibration at the motor frequencies in deg/s.
    pub noise: f64,
    pub vibration: f64,
    phase: [f64; 4],
}

impl Rig {
    pub fn new(params: &Params) -> Self {
        Rig {
            fc: FlightController::new(params),
            quad: Quad::new(params[p::VEH_PROPS_OUT] > 0.5),
            input: FcInput { link_ok: true, vbat: 24.0, acc: [0.0, 1.0, 0.0], ..Default::default() },
            out: FcOutput::default(),
            t: 0.0,
            packet_s: 0.004,
            next_packet: 0.0,
            rng: Rng::new(7, 1),
            noise: 0.0,
            vibration: 0.0,
            phase: [0.0; 4],
        }
    }

    /// Armed in a hover with the throttle raised.
    pub fn hovering(params: &Params) -> Self {
        let mut r = Rig::new(params);
        r.arm();
        r.input.throttle = HOVER_STICK;
        r.run(0.5, |_| {});
        r.quad.vel = Vec3::from_f32([0.0; 3]);
        r.quad.pos = Vec3 { x: 0.0, y: 20.0, z: 0.0 };
        r
    }

    pub fn arm(&mut self) {
        self.input.arm = false;
        self.input.throttle = 0.0;
        self.run(0.05, |_| {});
        self.input.arm = true;
        self.run(0.02, |_| {});
        assert!(self.out.armed, "blocked by {}", self.out.arm_block);
    }

    pub fn step(&mut self) {
        let dt = 1.0 / self.fc.loop_hz() as f64;
        let q = &self.quad;
        let mut rates = q.rates();
        for r in &mut rates {
            *r += self.noise * self.rng.normal();
        }
        for i in 0..4 {
            self.phase[i] = (self.phase[i] + q.rpm[i] / 60.0 * dt).fract();
            let v = self.vibration * (q.rpm[i] / RPM_MAX).powi(2);
            let a = self.phase[i] * core::f64::consts::TAU;
            rates[0] += v * a.sin();
            rates[1] += v * a.cos();
            rates[2] += 0.5 * v * (2.0 * a).sin();
        }
        let i = &mut self.input;
        i.gyro = rates.map(|r| r as f32);
        i.acc = q.acc.to_f32();
        i.rpm = q.rpm.map(|r| r as f32);
        i.height = q.pos.y as f32;
        i.climb = q.vel.y as f32;
        i.pos = q.pos.to_f32();
        i.vel = q.vel.to_f32();
        i.heading = q.heading() as f32;
        i.rc_new = self.t >= self.next_packet - 1e-9;
        if i.rc_new {
            self.next_packet += self.packet_s;
        }
        self.out = self.fc.step(i);
        self.quad.step(&self.out.motor, self.out.reverse[0], dt);
        self.t += dt;
    }

    pub fn run(&mut self, seconds: f64, mut each: impl FnMut(&mut Rig)) {
        let end = self.t + seconds;
        while self.t < end - 1e-9 {
            self.step();
            each(self);
        }
    }
}

/// Throttle stick that carries the quad.
pub const HOVER_STICK: f32 = 0.34;

pub fn with(changes: &[(usize, f32)]) -> Params {
    let mut q = PARAM_DEFAULTS;
    for (i, v) in changes {
        q[*i] = *v;
    }
    q
}

/// What a step of the setpoint looks like from the outside.
#[derive(Debug)]
pub struct Response {
    pub rise_ms: f64,
    pub overshoot: f64,
    /// Largest deviation from the target during the last third, as a fraction of it.
    pub ripple: f64,
    /// Changes of direction after the first peak that are bigger than 1 % of the target.
    pub swings: usize,
}

/// Holds the stick of `axis` at `stick` from a hover and measures the body rate.
pub fn step_response(rig: &mut Rig, axis: usize, stick: f32, seconds: f64) -> Response {
    let mut trace = Vec::new();
    rig.input.rc[axis] = stick;
    rig.run(seconds, |r| trace.push(r.quad.rates()[axis]));
    let target = rig.out.setpoint[axis] as f64;
    let dt = seconds / trace.len() as f64;
    let y: Vec<f64> = trace.iter().map(|v| v / target).collect();
    let at = |level: f64| y.iter().position(|v| *v >= level).map_or(f64::NAN, |n| n as f64 * dt * 1000.0);
    let peak = y.iter().cloned().fold(0.0, f64::max);
    let settled = &y[y.len() * 2 / 3..];
    let mut swings = 0;
    let first_peak = y.iter().position(|v| *v == peak).unwrap();
    let (mut turn, mut up) = (peak, false);
    for &v in &y[first_peak..] {
        // hysteresis keeps noise out of the count
        if (up && v > turn) || (!up && v < turn) {
            turn = v;
        } else if (v - turn).abs() > 0.01 {
            swings += 1;
            up = !up;
            turn = v;
        }
    }
    Response {
        rise_ms: at(0.9) - at(0.1),
        overshoot: peak - 1.0,
        ripple: settled.iter().fold(0.0, |m, v| f64::max(m, (v - 1.0).abs())),
        swings,
    }
}
