//! Numeric trim: thrust stand and whole craft performance, solved with the same rotor, motor, battery and drag code that flies.
use crate::battery::{Battery, BatterySpec};
use crate::craft::{sanitize, Craft};
use crate::motor::Motor;
use crate::rotor::Rotor;
use crate::Vehicle;
use am_core::*;

/// Steady state of ONE motor + prop on a thrust stand.
#[derive(Clone, Copy, Debug, Default)]
pub struct BenchPoint {
    pub throttle: f32,
    pub thrust_g: f32,
    pub rpm: f32,
    pub current_a: f32,
    pub power_w: f32,
    pub torque_nm: f32,
    pub efficiency_g_w: f32,
    pub vbat: f32,
}

/// Whole-craft numbers for the garage.
#[derive(Clone, Copy, Debug, Default)]
pub struct Performance {
    pub auw_g: f32,
    pub thrust_to_weight: f32,
    pub hover_throttle: f32,
    pub hover_current_a: f32,
    pub hover_time_s: f32,
    pub max_speed_ms: f32,
    pub max_current_a: f32,
    pub max_climb_ms: f32,
    pub roll_accel_dps2: f32,
    pub pitch_accel_dps2: f32,
    pub yaw_accel_dps2: f32,
    /// 63 % rise time of rotor speed for a hover-to-full step.
    pub motor_tau_ms: f32,
    pub disk_loading_n_m2: f32,
    pub cruise_time_s: f32,
}

/// How long a throttle point is held on a thrust stand before it is read, s. Sets the winding temperature.
const HOLD: f64 = 8.0;
/// Share of the capacity a pilot uses.
const USABLE: f64 = 0.8;

#[derive(Clone, Copy)]
enum Supply {
    /// Fixed terminal voltage.
    Volts(f64),
    Pack,
}

struct Trim {
    c: Craft,
    motors: [Motor; 4],
    rotors: [Rotor; 4],
    battery: Battery,
    volts: f64,
    amps: f64,
    /// Rotor speed and torque of the last round.
    last: [(f64, f64); 4],
}

#[derive(Clone, Copy, Default)]
struct Net {
    /// Body frame, without gravity.
    force: Vec3,
    thrust: [f64; 4],
    torque: [f64; 4],
}

impl Trim {
    fn new(q: &Params, soc: f64) -> Trim {
        let mut q = sanitize(q);
        // the stand has no neighbours, no wind and a healthy craft
        q[p::OPT_MOTOR_HEAT] = 0.0;
        let c = Craft::new(&q);
        let battery = Battery::new(&c.battery, soc, q[p::BATT_TEMP] as f64);
        let t = c.temp;
        let volts = battery.volts;
        Trim { motors: core::array::from_fn(|_| Motor::new(t)), rotors: Default::default(), battery, volts, amps: 0.0, last: [(0.0, 0.0); 4], c }
    }

    fn weight(&self) -> f64 {
        self.c.mass * self.c.g.max(0.1)
    }

    /// Iterates rotor speed, inflow and voltage towards the steady state. `v` is the velocity through the air in the body frame.
    fn settle(&mut self, duty: f64, v: Vec3, supply: Supply, rounds: usize) -> Net {
        let mut net = Net::default();
        for _ in 0..rounds {
            net = Net::default();
            let (mut sa, mut sb) = (0.0, 0.0);
            for i in 0..4 {
                let d = self.motors[i].demand(&self.c.motor, duty, false, self.volts);
                let hub = v + self.c.mounts[i].axis * self.c.interference(i, &self.rotors, v);
                let w = self.c.rotor_wrench(i, &mut self.rotors[i], self.motors[i].omega, hub, 0.0, Vec3::ZERO, 1.0, 1.0, 0.03);
                net.force += w.force;
                net.thrust[i] = w.thrust;
                net.torque[i] = w.torque;
                // Newton on the torque balance. Near windmilling the load changes much faster than speed squared, so its slope comes from the last round.
                let s = &self.c.motor;
                let w0 = self.motors[i].omega.max(1.0);
                let last = &mut self.last[i];
                let square = 2.0 * w.torque.abs() / w0 + 1e-12;
                let dw = w0 - last.0;
                let slope = if dw.abs() > 1e-4 * w0 { clamp((w.torque - last.1) / dw, square, 30.0 * square + s.kt * s.kt) } else { square };
                *last = (w0, w.torque);
                let mut om = w0;
                for _ in 0..4 {
                    let r = s.resistance(self.motors[i].temp, om);
                    let f = |om: f64| s.torque((d.duty() * self.volts - s.kt * om) / r) - s.drag(om) - w.torque - slope * (om - w0);
                    let h = 1e-3 * om + 0.1;
                    let df = (f(om + h) - f(om - h)) / (2.0 * h);
                    om = clamp(om - f(om) / df.min(-1e-12), 0.3 * om, 2.0 * om + 100.0);
                }
                self.motors[i].omega += 0.8 * (om - self.motors[i].omega);
                let (cur, _) = self.motors[i].phase_current(s, &d, self.volts);
                self.motors[i].current = cur;
                self.motors[i].bus = d.bus(cur, self.volts);
                sa += d.a;
                sb += d.b;
            }
            let aux = self.c.battery.avionics / self.volts.max(1.0);
            self.amps = self.motors.iter().map(|m| m.bus).sum::<f64>() + aux;
            match supply {
                Supply::Volts(v) => self.volts = v,
                Supply::Pack => {
                    // after a few seconds the fast RC pair is charged too
                    let (emf, _) = self.battery.source(&self.c.battery);
                    let r = self.battery.resistance(&self.c.battery);
                    let v = (emf + r * (sb - aux)) / (1.0 + r * sa);
                    self.volts += 0.7 * (clamp(v, 0.0, emf) - self.volts);
                }
            }
        }
        let (f, _) = self.c.frame_aero(v, Vec3::ZERO);
        net.force += f;
        net
    }

    /// Winding temperature after holding the current state for `HOLD` seconds on a stand.
    fn heat(&mut self, duty: f64, seconds: f64) {
        let c = &self.c;
        for (m, r) in self.motors.iter_mut().zip(&self.rotors) {
            let flow = r.v_mean.abs() as f64 / c.v_hover;
            let d = m.demand(&c.motor, duty, false, self.volts);
            m.temp = m.steady_heat(&c.motor, &d, self.volts, c.temp, flow, seconds);
        }
    }

    /// Duty at which the vertical force carries the weight in still air.
    fn hover(&mut self) -> f64 {
        let (mut lo, mut hi) = (0.02, 1.0);
        for _ in 0..14 {
            let d = 0.5 * (lo + hi);
            if self.settle(d, Vec3::ZERO, Supply::Pack, 10).force.y < self.weight() {
                lo = d;
            } else {
                hi = d;
            }
        }
        let d = 0.5 * (lo + hi);
        self.settle(d, Vec3::ZERO, Supply::Pack, 15);
        d
    }

    /// Force in the world frame (up, forward) for level flight at `speed`, pitched nose down by `theta`.
    fn level(&mut self, duty: f64, speed: f64, theta: f64, rounds: usize) -> (f64, f64) {
        let (s, c) = theta.sin_cos();
        // nose down: the forward velocity gets a component along +Y of the body
        let f = self.settle(duty, vec3(0.0, speed * s, -speed * c), Supply::Pack, rounds).force;
        (f.y * c + f.z * s, f.y * s - f.z * c)
    }

    /// Pitch angle at full throttle that keeps the height, and the force left over in the direction of flight.
    fn full_throttle(&mut self, speed: f64) -> (f64, f64) {
        let (mut lo, mut hi) = (0.0, 1.5);
        let w = self.weight();
        for _ in 0..11 {
            let t = 0.5 * (lo + hi);
            if self.level(1.0, speed, t, 5).0 > w {
                lo = t;
            } else {
                hi = t;
            }
        }
        let t = 0.5 * (lo + hi);
        let (up, fwd) = self.level(1.0, speed, t, 10);
        // too weak to hold the height at this speed counts as too fast
        (t, if up < 0.9 * w { -1.0 } else { fwd })
    }
}

fn point(t: &Trim, n: &Net, throttle: f64) -> BenchPoint {
    let power = t.volts * t.motors[0].bus;
    let grams = n.thrust[0] / 9.80665 * 1000.0;
    BenchPoint {
        throttle: throttle as f32,
        thrust_g: grams as f32,
        rpm: (t.motors[0].omega * 60.0 / core::f64::consts::TAU) as f32,
        current_a: t.motors[0].bus as f32,
        power_w: power as f32,
        torque_nm: n.torque[0] as f32,
        efficiency_g_w: if power > 1e-6 { (grams / power) as f32 } else { 0.0 },
        vbat: t.volts as f32,
    }
}

fn stand(params: &Params, throttle: f32, supply: Supply) -> BenchPoint {
    let d = if throttle.is_finite() { clamp(throttle as f64, 0.0, 1.0) } else { 0.0 };
    let mut t = Trim::new(params, 1.0);
    if d <= 0.0 {
        return BenchPoint { vbat: t.volts as f32, ..Default::default() };
    }
    if let Supply::Volts(v) = supply {
        t.volts = v;
    }
    let mut net = t.settle(d, Vec3::ZERO, supply, 25);
    for _ in 0..3 {
        t.heat(d, HOLD);
        net = t.settle(d, Vec3::ZERO, supply, 10);
    }
    point(&t, &net, d)
}

/// Static bench with a full pack shared by all four motors when `all_four`, else by one motor on a stiff supply.
pub fn bench(params: &Params, throttle: f32, all_four: bool) -> BenchPoint {
    if all_four {
        stand(params, throttle, Supply::Pack)
    } else {
        let full = BatterySpec::new(&sanitize(params)).ocv(1.0);
        stand(params, throttle, Supply::Volts(full))
    }
}

/// One motor at a given terminal voltage, for comparison with published tables.
pub fn bench_at(params: &Params, throttle: f32, volts: f64) -> BenchPoint {
    stand(params, throttle, Supply::Volts(volts.max(0.1)))
}

struct Void;
impl CollisionWorld for Void {
    fn sphere_contacts(&self, _: Vec3, _: f64, _: &mut Vec<Contact>) {}
    fn raycast(&self, _: Vec3, _: Vec3, _: f64) -> Option<RayHit> {
        None
    }
    fn near_anything(&self, _: Vec3, _: f64) -> bool {
        false
    }
}

pub fn performance(params: &Params) -> Performance {
    let mut q = sanitize(params);
    let w = q[p::VEH_MASS] as f64 * q[p::ENV_G].max(0.1) as f64;
    let r = 0.5 * q[p::PROP_DIAMETER] as f64;
    let mut out = Performance {
        auw_g: q[p::VEH_MASS] * 1000.0,
        disk_loading_n_m2: (w / (4.0 * core::f64::consts::PI * r * r)) as f32,
        ..Default::default()
    };
    // ---- a fresh pack: thrust, current and speed as a pilot sees them right after take-off
    let mut t = Trim::new(&q, q[p::BATT_SOC].max(0.2) as f64);
    let net = t.settle(1.0, Vec3::ZERO, Supply::Pack, 30);
    out.thrust_to_weight = (net.force.y / w) as f32;
    out.max_current_a = t.amps as f32;

    // vertical climb where thrust equals weight plus drag
    let (mut lo, mut hi) = (0.0, 120.0);
    for _ in 0..12 {
        let v = 0.5 * (lo + hi);
        if t.settle(1.0, vec3(0.0, v, 0.0), Supply::Pack, 10).force.y > w {
            lo = v;
        } else {
            hi = v;
        }
    }
    out.max_climb_ms = if out.thrust_to_weight > 1.0 { lo as f32 } else { 0.0 };

    // level flight at full throttle
    t.settle(1.0, Vec3::ZERO, Supply::Pack, 20);
    let (mut lo, mut hi) = (0.0, 150.0);
    for _ in 0..11 {
        let v = 0.5 * (lo + hi);
        if t.full_throttle(v).1 > 0.0 {
            lo = v;
        } else {
            hi = v;
        }
    }
    out.max_speed_ms = if out.thrust_to_weight > 1.0 { lo as f32 } else { 0.0 };

    // ---- the average state of a pack during a flight
    let mut t = Trim::new(&q, 0.6 * q[p::BATT_SOC].max(0.2) as f64);
    let hover = t.hover();
    out.hover_throttle = hover as f32;
    out.hover_current_a = t.amps as f32;
    let charge = USABLE * q[p::BATT_CAPACITY_AH] as f64 * 3600.0;
    out.hover_time_s = (charge / t.amps.max(1e-3)) as f32;

    // cruise at 60 km/h, small craft at 40 % of their top speed
    let speed = (0.4 * out.max_speed_ms as f64).min(16.7);
    let (mut d, mut theta) = (hover, 0.1);
    for _ in 0..60 {
        let (up, fwd) = t.level(d, speed, theta, 2);
        theta = clamp(theta - 0.4 * fwd / w, 0.0, 1.3);
        d = clamp(d * (1.0 + 0.25 * clamp((w - up) / w, -0.8, 0.8)), 0.02, 1.0);
    }
    out.cruise_time_s = (charge / t.amps.max(1e-3)) as f32;

    // ---- dynamics with the real time code, craft held in place
    q[p::ENV_WIND_X] = 0.0;
    q[p::ENV_WIND_Z] = 0.0;
    q[p::ENV_TURBULENCE] = 0.0;
    q[p::ENV_GUST] = 0.0;
    q[p::OPT_PROPWASH] = 0.0;
    let mut v = Vehicle::new(&q);
    let h = hover as f32;
    let idle = 0.055f32.min(h);
    let dt = 1.0 / 8000.0;
    let no = [false; 4];
    // 100 ms are several time constants of rotor and inflow
    let hold = |v: &mut Vehicle, steps: usize| {
        for _ in 0..steps {
            v.step(dt, &[h; 4], &no, true, &Void);
        }
    };
    hold(&mut v, 1600);
    let (w0, mut t63) = (v.rpm()[0], 0.0);
    // full throttle: 63 % of the way to the final speed
    let mut log = [0.0f32; 1600];
    for x in log.iter_mut() {
        v.step(dt, &[1.0; 4], &no, true, &Void);
        *x = v.rpm()[0];
    }
    let end = log[log.len() - 1];
    for (k, x) in log.iter().enumerate() {
        if *x >= w0 + 0.632 * (end - w0) {
            t63 = k as f64 * dt;
            break;
        }
    }
    out.motor_tau_ms = (t63 * 1000.0) as f32;
    let inertia = [q[p::VEH_I_ROLL], q[p::VEH_I_PITCH], q[p::VEH_I_YAW]];
    let mut peak = [0.0f32; 3];
    // which motors speed up for roll, pitch and yaw
    let groups = [[false, false, true, true], [true, false, true, false], [true, false, false, true]];
    for (a, g) in groups.iter().enumerate() {
        hold(&mut v, 800);
        let cmd: [f32; 4] = core::array::from_fn(|i| if g[i] { 1.0 } else { idle });
        for _ in 0..640 {
            v.step(dt, &cmd, &no, true, &Void);
            let m = v.net_moment();
            let m = [m.z, m.x, m.y][a].abs() as f32;
            peak[a] = peak[a].max(m / inertia[a].max(1e-8));
        }
    }
    let deg = 180.0 / core::f32::consts::PI;
    out.roll_accel_dps2 = peak[0] * deg;
    out.pitch_accel_dps2 = peak[1] * deg;
    out.yaw_accel_dps2 = peak[2] * deg;
    out
}
