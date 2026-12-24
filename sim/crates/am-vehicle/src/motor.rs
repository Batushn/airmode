//! Brushless motor with its ESC as an equivalent DC machine.
//!
//! `v = duty * vbat`, `i = (v - kt w) / (r_hot + r_esc + x |w|)`, `torque = kt i - iron and bearing loss`.
//! The `x |w|` term is the commutation reactance: at several kHz electrical frequency the winding inductance keeps the current from following the
//! commutation, which costs two to three times the resistive drop on every published thrust stand table.
use am_core::*;

/// Electrical time constant L/R of a 33 g motor. Seven motors between 9 g and 113 g fall between 85 and 125 us.
const TAU_ELECTRIC: f64 = 1.05e-4;
/// Share of the no-load loss that does not depend on speed (hysteresis, bearings); the rest grows linearly (eddy currents).
const LOSS_CONSTANT: f64 = 0.45;
const COPPER_ALPHA: f64 = 0.00393;
/// Specific heat of the wound stator times its share of the motor mass, J/(kg K).
const HEAT_CAPACITY: f64 = 230.0;
/// The part of the commutation loss that heats the winding, the rest ends up in ESC, magnets and wiring.
const COMMUTATION_HEAT: f64 = 0.25;
/// Longest supported command delay in steps of 125 us.
const DELAY: usize = 24;

#[derive(Clone, Copy, Debug, Default)]
pub struct MotorSpec {
    pub kt: f64,
    r25: f64,
    r_esc: f64,
    /// Commutation reactance per rad/s of rotor speed, ohm.
    x_per_omega: f64,
    loss_c: f64,
    loss_w: f64,
    /// Rotor plus propeller.
    pub inertia: f64,
    esc_max: f64,
    sat: f64,
    braking: bool,
    latency: f64,
    heat_cap: f64,
    k_cool: f64,
    pub overheat: bool,
}

impl MotorSpec {
    pub fn new(q: &Params) -> MotorSpec {
        let g = |i: usize| q[i] as f64;
        let kt = 60.0 / (core::f64::consts::TAU * g(p::MOTOR_KV).max(1.0));
        let mass = g(p::MOTOR_MASS).max(1e-4);
        let r25 = g(p::MOTOR_R).max(1e-4);
        let w0 = g(p::MOTOR_I0_V) / kt;
        let i0 = g(p::MOTOR_I0);
        MotorSpec {
            kt,
            r25,
            r_esc: g(p::ESC_R_ON),
            x_per_omega: r25 * TAU_ELECTRIC * (mass / 0.033).powf(0.14) * 0.5 * g(p::MOTOR_POLES),
            loss_c: kt * i0 * LOSS_CONSTANT,
            loss_w: kt * i0 * (1.0 - LOSS_CONSTANT) / w0.max(1.0),
            inertia: (g(p::MOTOR_J) + g(p::PROP_J)).max(1e-10),
            esc_max: g(p::ESC_I_MAX).max(0.5),
            sat: 1.0 / (4.0 * g(p::MOTOR_I_MAX).max(0.5)),
            braking: g(p::ESC_BRAKING) > 0.5,
            // the ESC picks the new duty up at the next PWM period, on average half a period later
            latency: g(p::ESC_LATENCY_US) * 1e-6 + 0.5e-3 / g(p::ESC_PWM_KHZ).max(8.0),
            heat_cap: mass * HEAT_CAPACITY,
            k_cool: g(p::MOTOR_K_COOL).max(1e-4),
            overheat: g(p::OPT_MOTOR_HEAT) > 0.5,
        }
    }
    /// Winding resistance at temperature `t` plus everything in series at rotor speed `w`.
    #[inline]
    pub fn resistance(&self, t: f64, w: f64) -> f64 {
        self.r25 * (1.0 + COPPER_ALPHA * (t - 25.0)) + self.r_esc + self.x_per_omega * w.abs()
    }
    /// Loss torque, always against the rotation.
    #[inline]
    pub fn drag(&self, w: f64) -> f64 {
        // smooth sign so that a rotor at rest stays at rest
        self.loss_c * (w / (w.abs() + 3.0)) + self.loss_w * w
    }
    #[inline]
    pub fn torque(&self, i: f64) -> f64 {
        self.kt * i / (1.0 + (i * self.sat) * (i * self.sat))
    }
}

/// What a motor asks from the battery: `bus current = a * vbat - b`, unless its phase current is pinned by a limit.
#[derive(Clone, Copy, Debug, Default)]
pub struct Demand {
    pub a: f64,
    pub b: f64,
    r: f64,
    u: f64,
    limit: f64,
}

impl Demand {
    /// Battery current for a phase current.
    #[inline]
    pub fn bus(&self, i: f64) -> f64 {
        i * self.u
    }
}

#[derive(Clone, Debug)]
pub struct Motor {
    /// rad/s, positive in the normal direction of this motor.
    pub omega: f64,
    /// Rotor angle in rad, 0..2 pi.
    pub angle: f64,
    pub temp: f64,
    /// Phase equivalent current and current drawn from the battery.
    pub current: f64,
    pub bus: f64,
    pub burnt: bool,
    heat: f64,
    burn: f64,
    load: f64,
    delay: [(f32, bool); DELAY],
    head: usize,
}

impl Motor {
    pub fn new(temp: f64) -> Motor {
        Motor { omega: 0.0, angle: 0.0, temp, current: 0.0, bus: 0.0, burnt: false, heat: 0.0, burn: 0.0, load: 0.0, delay: [(0.0, false); DELAY], head: 0 }
    }

    /// Push a new command, get the one that reaches the power stage now.
    #[inline]
    pub fn command(&mut self, s: &MotorSpec, duty: f32, reverse: bool, dt: f64) -> (f64, bool) {
        let duty = if duty.is_finite() { clampf(duty, 0.0, 1.0) } else { 0.0 };
        self.head = (self.head + 1) % DELAY;
        self.delay[self.head] = (duty, reverse);
        let n = clamp(s.latency / dt, 0.0, (DELAY - 2) as f64);
        let k = n as usize;
        let f = n - k as f64;
        let a = self.delay[(self.head + DELAY - k) % DELAY];
        let b = self.delay[(self.head + DELAY - k - 1) % DELAY];
        (a.0 as f64 * (1.0 - f) + b.0 as f64 * f, a.1)
    }

    #[inline]
    pub fn demand(&self, s: &MotorSpec, duty: f64, reverse: bool) -> Demand {
        if duty <= 0.0 || self.burnt {
            // power stage off: the rotor coasts
            return Demand::default();
        }
        let r = s.resistance(self.temp, self.omega);
        let u = if reverse { -duty } else { duty };
        // The power stage survives several times its rating for a punch out (bench logs show 170 A spikes on 50 A parts) and folds back on a sustained overload.
        let limit = s.esc_max * (1.1 + 2.2 * clamp((1.1 * s.esc_max - self.load) / (0.3 * s.esc_max), 0.0, 1.0));
        Demand { a: u * u / r, b: u * s.kt * self.omega / r, r, u, limit }
    }

    /// Phase current at a battery voltage, with the limits of the ESC. The flag tells that a limit is active.
    #[inline]
    pub fn phase_current(&self, s: &MotorSpec, d: &Demand, vbat: f64) -> (f64, bool) {
        if d.r <= 0.0 {
            return (0.0, false);
        }
        let i = (d.u * vbat - s.kt * self.omega) / d.r;
        let (mut lo, mut hi) = (-d.limit, d.limit);
        if !s.braking {
            // the low side diodes block: no current against the drive direction
            if d.u > 0.0 {
                lo = 0.0;
            } else {
                hi = 0.0;
            }
        }
        if i < lo {
            (lo, true)
        } else if i > hi {
            (hi, true)
        } else {
            (i, false)
        }
    }

    /// Advance the rotor. Returns the torque of the air frame on the stator along the rotor axis, i.e. what the frame feels with opposite sign of the drive.
    #[inline]
    pub fn advance(&mut self, s: &MotorSpec, d: &Demand, vbat: f64, load_torque: f64, load_slope: f64, dt: f64) -> f64 {
        let (i, _) = self.phase_current(s, d, vbat);
        self.current = i;
        self.bus = d.bus(i);
        let drive = s.torque(i) - s.drag(self.omega);
        // implicit in back EMF, loss and aerodynamic damping
        let stiff = if d.r > 0.0 { s.kt * s.kt / d.r } else { 0.0 } + s.loss_w + load_slope;
        let w0 = self.omega;
        self.omega += dt * (drive - load_torque) / (s.inertia + dt * stiff);
        let acc = (self.omega - w0) / dt;
        self.angle += 0.5 * (w0 + self.omega) * dt;
        if self.angle.abs() > core::f64::consts::TAU {
            self.angle %= core::f64::consts::TAU;
        }
        self.heat += self.loss(s, i, w0) * dt;
        // equals motor torque minus losses, by conservation of angular momentum
        -(s.inertia * acc + load_torque)
    }

    fn loss(&self, s: &MotorSpec, i: f64, w: f64) -> f64 {
        let copper = s.r25 * (1.0 + COPPER_ALPHA * (self.temp - 25.0));
        i * i * (copper + COMMUTATION_HEAT * s.x_per_omega * w.abs()) + (s.drag(w) * w).abs()
    }

    fn cooling(s: &MotorSpec, airflow: f64) -> f64 {
        s.k_cool * (0.2 + 0.8 * airflow.max(0.0).powf(0.8)) + 1e-4
    }

    /// Winding temperature after running from ambient for `seconds` in the present state.
    pub fn steady_heat(&self, s: &MotorSpec, ambient: f64, airflow: f64, seconds: f64) -> f64 {
        let k = Motor::cooling(s, airflow);
        ambient + self.loss(s, self.current, self.omega) / k * (1.0 - (-seconds * k / s.heat_cap).exp())
    }

    /// Slow states: winding temperature and overload memory. `airflow` is the cooling air relative to hover. Returns true when the motor burns out now.
    pub fn slow(&mut self, s: &MotorSpec, ambient: f64, airflow: f64, dt: f64) -> bool {
        let k = Motor::cooling(s, airflow);
        let steady = ambient + self.heat / dt / k;
        self.temp = steady + (self.temp - steady) * (-dt * k / s.heat_cap).exp();
        self.heat = 0.0;
        self.load += (self.current.abs() - self.load) * (dt / 1.0).min(1.0);
        if s.overheat && !self.burnt {
            // enamel of class H wire: seconds at 200 C, minutes at 170 C
            if self.temp > 165.0 {
                self.burn += dt * ((self.temp - 165.0) / 35.0).powi(2) * 0.25;
            }
            if self.burn >= 1.0 {
                self.burnt = true;
                return true;
            }
        }
        false
    }
}
