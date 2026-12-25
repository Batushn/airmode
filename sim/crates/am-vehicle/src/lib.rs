//! Vehicle: rigid body, motors, propellers, battery, aerodynamics, sensors and contacts.
//! The public API below is a contract used by am-wasm. Keep the signatures.
//!
//! docs/PHYSICS.md describes every model, its sources and how far it is from measured data.
//!
//! One step at 8 kHz: battery and motors are solved together, the rotor loads act on the rigid body, contacts correct the velocities, sensors sample the
//! result. Slower physics is spread over the steps: each rotor's blade elements run at 2 kHz (one rotor per step), wind and thermal states at 1 kHz,
//! ground rays at 125 Hz per rotor.
use am_core::*;

mod battery;
mod contact;
mod craft;
mod imu;
#[doc(hidden)]
pub mod inflow;
mod motor;
#[doc(hidden)]
pub mod rotor;
mod trim;
mod wake;
mod wind;

pub use trim::{bench, bench_at, performance, BenchPoint, Performance};

use battery::Battery;
use contact::{Body, Contacts};
use craft::{sanitize, Craft, Wrench};
use imu::Imu;
use motor::{Demand, Motor};
use rotor::Rotor;
use wake::{Eddy, Wake};
use wind::Wind;

pub type EventRecord = [f32; EVENT_STRIDE];

/// Physics rate. Longer steps are split.
const BASE_DT: f64 = 1.0 / 8000.0;
const MAX_EVENTS: usize = 64;
/// Rotor speed (rad/s) below which loads stop scaling with speed squared.
const OMEGA_EPS: f64 = 30.0;
/// Propeller health below which the blades are considered gone.
const BROKEN: f64 = 0.3;
const GONE: f64 = 0.08;

/// Aerodynamic loads of one rotor per omega^2, ramped linearly between two evaluations of the blade element model.
#[derive(Clone, Copy, Default)]
struct Held {
    now: Wrench,
    step: Wrench,
    left: u32,
}

impl Held {
    fn aim(&mut self, w: &Wrench, k: f64, steps: u32) {
        let n = 1.0 / steps as f64;
        self.step = Wrench {
            force: (w.force * k - self.now.force) * n,
            moment: (w.moment * k - self.now.moment) * n,
            torque: (w.torque * k - self.now.torque) * n,
            thrust: (w.thrust * k - self.now.thrust) * n,
        };
        self.left = steps;
    }
    #[inline]
    fn advance(&mut self) {
        if self.left > 0 {
            self.left -= 1;
            self.now.force += self.step.force;
            self.now.moment += self.step.moment;
            self.now.torque += self.step.torque;
            self.now.thrust += self.step.thrust;
        }
    }
}

pub struct Vehicle {
    params: Box<Params>,
    craft: Craft,
    // rigid body: CG position and velocity in the world, angular velocity in the body frame
    pos: Vec3,
    att: Quat,
    vel: Vec3,
    rate: Vec3,
    /// Specific force in the body frame, g.
    specific: Vec3,
    /// Aerodynamic and motor moment on the frame, body frame.
    moment: Vec3,
    motors: [Motor; 4],
    rotors: [Rotor; 4],
    held: [Held; 4],
    /// Thrust gain from ground and ceiling, and wake disturbance of each rotor.
    surface: [f64; 4],
    old_wake: [(Vec3, f32); 4],
    eddies: [Eddy; 4],
    /// 0..1 display value of the disturbance and RMS inflow noise per rotor.
    disturbed: [f64; 4],
    health: [f64; 4],
    /// Motor or arm lost in a crash.
    lost: [bool; 4],
    duty: [f32; 4],
    battery: Battery,
    wind: Wind,
    wake: Box<Wake>,
    contacts: Contacts,
    imu: Imu,
    rng: Rng,
    time: f64,
    tick: u32,
    agl: f64,
    ground_y: f64,
    surface_near: bool,
    // state flags
    electronics_dead: bool,
    submerged: f64,
    in_water: bool,
    flipped_rest: f64,
    crash_impulse: f64,
    crash_quiet: f64,
    /// Recent velocity change through each corner of the craft, m/s.
    knock: [f64; 4],
    strike_quiet: [f64; 4],
    events: Vec<EventRecord>,
}

impl Vehicle {
    pub fn new(params: &Params) -> Self {
        let q = sanitize(params);
        let craft = Craft::new(&q);
        let seed = q[p::OPT_SEED].max(0.0) as u64;
        let ambient = craft.temp;
        let battery = Battery::new(&craft.battery, q[p::BATT_SOC] as f64, q[p::BATT_TEMP] as f64);
        let mut v = Vehicle {
            contacts: Contacts::new(&q),
            wind: Wind::new(&q, seed),
            wake: Wake::new(),
            imu: Imu::new(seed),
            rng: Rng::new(seed, 3),
            params: Box::new(q),
            craft,
            pos: Vec3::ZERO,
            att: Quat::IDENTITY,
            vel: Vec3::ZERO,
            rate: Vec3::ZERO,
            specific: Vec3::Y,
            moment: Vec3::ZERO,
            motors: core::array::from_fn(|_| Motor::new(ambient)),
            rotors: Default::default(),
            held: Default::default(),
            surface: [1.0; 4],
            old_wake: [(Vec3::ZERO, 0.0); 4],
            eddies: Default::default(),
            disturbed: [0.0; 4],
            health: [1.0; 4],
            lost: [false; 4],
            duty: [0.0; 4],
            battery,
            time: 0.0,
            tick: 0,
            agl: 1000.0,
            ground_y: -1.0e4,
            surface_near: false,
            electronics_dead: false,
            submerged: 0.0,
            in_water: false,
            flipped_rest: 0.0,
            crash_impulse: 0.0,
            crash_quiet: 0.0,
            knock: [0.0; 4],
            strike_quiet: [0.0; 4],
            events: Vec::with_capacity(MAX_EVENTS),
        };
        v.reset(Vec3::ZERO, Quat::IDENTITY);
        v
    }

    /// Apply new parameters while running. Keeps the motion state.
    pub fn apply(&mut self, params: &Params) {
        let q = sanitize(params);
        self.craft = Craft::new(&q);
        self.wind.apply(&q);
        self.contacts.apply(&q);
        *self.params = q;
    }

    /// Put a fresh, undamaged craft at `pos` with attitude `att`, at rest, battery at `batt.soc`.
    /// The random streams restart from `opt.seed`, so the same inputs after a reset give the same flight.
    pub fn reset(&mut self, pos: Vec3, att: Quat) {
        let q = &self.params;
        let seed = q[p::OPT_SEED].max(0.0) as u64;
        self.battery = Battery::new(&self.craft.battery, q[p::BATT_SOC] as f64, q[p::BATT_TEMP] as f64);
        self.wind = Wind::new(q, seed);
        self.imu = Imu::new(seed);
        self.rng = Rng::new(seed, 3);
        let ambient = self.craft.temp;
        self.motors = core::array::from_fn(|_| Motor::new(ambient));
        self.rotors = Default::default();
        self.held = Default::default();
        self.health = [1.0; 4];
        self.lost = [false; 4];
        self.duty = [0.0; 4];
        self.time = 0.0;
        self.tick = 0;
        self.electronics_dead = false;
        self.submerged = 0.0;
        self.in_water = false;
        self.crash_quiet = 0.0;
        self.strike_quiet = [0.0; 4];
        self.events.clear();
        self.teleport(pos, att, Vec3::ZERO);
    }

    /// Move the craft without touching battery, damage and rotor state.
    pub fn teleport(&mut self, pos: Vec3, att: Quat, vel: Vec3) {
        self.pos = if pos.is_finite() { pos } else { Vec3::ZERO };
        self.att = att.normalized();
        self.vel = if vel.is_finite() { vel } else { Vec3::ZERO };
        self.rate = Vec3::ZERO;
        self.specific = self.att.unrotate(Vec3::Y);
        self.wake.clear();
        self.old_wake = [(Vec3::ZERO, 0.0); 4];
        self.eddies = Default::default();
        self.disturbed = [0.0; 4];
        self.surface = [1.0; 4];
        self.surface_near = false;
        self.agl = 1000.0;
        self.ground_y = self.pos.y - 1.0e4;
        self.contacts.reset();
        self.flipped_rest = 0.0;
        self.crash_impulse = 0.0;
        self.knock = [0.0; 4];
        self.imu.settle(self.specific);
    }

    /// Overrides the velocity and keeps everything else: towing the craft through the air for measurements.
    pub fn hold_velocity(&mut self, vel: Vec3) {
        if vel.is_finite() {
            self.vel = vel;
        }
    }

    /// Advance by `dt` seconds (1/8000 nominal). `cmd` is the ESC duty 0..1. When `frozen` the body is held in place but rotors spin.
    /// Steps longer than 1/8000 s are split, so the physics does not depend on the loop rate of the flight controller.
    pub fn step(&mut self, dt: f64, cmd: &[f32; 4], reverse: &[bool; 4], frozen: bool, world: &dyn CollisionWorld) {
        if !(dt > 0.0 && dt < 0.1) {
            return;
        }
        let n = (dt / BASE_DT - 1e-6).ceil().max(1.0);
        for _ in 0..n as usize {
            self.substep(dt / n, cmd, reverse, frozen, world);
        }
    }

    fn substep(&mut self, dt: f64, cmd: &[f32; 4], reverse: &[bool; 4], frozen: bool, world: &dyn CollisionWorld) {
        self.tick = self.tick.wrapping_add(1);
        self.time += dt;
        if frozen {
            self.vel = Vec3::ZERO;
            self.rate = Vec3::ZERO;
        }
        if self.tick & 7 == 1 {
            self.slow(8.0 * dt, world);
        }
        let air_vel = self.att.unrotate(self.vel - self.wind.now);
        // rotors take turns: each is evaluated every fourth step, its loads ramp over the following four
        self.rotor(self.tick as usize & 3, air_vel, 4.0 * dt);

        // ---- electrical system: all four motors and the battery share one terminal voltage
        let c = &self.craft;
        let powered = !self.electronics_dead;
        let mut demand = [Demand::default(); 4];
        let (mut sa, mut sb) = (0.0, 0.0);
        for i in 0..4 {
            let (d, rev) = self.motors[i].command(&c.motor, cmd[i], reverse[i], dt);
            let on = powered && !self.lost[i];
            self.duty[i] = if on { cmd[i] } else { 0.0 };
            demand[i] = self.motors[i].demand(&c.motor, if on { d } else { 0.0 }, rev, self.battery.volts);
            sa += demand[i].a;
            sb += demand[i].b;
        }
        let (emf, r0) = self.battery.source(&c.battery);
        let aux = if powered { c.battery.avionics / self.battery.volts.max(1.0) } else { 0.0 };
        let mut volts = (emf + r0 * (sb - aux)) / (1.0 + r0 * sa);
        // one more pass when a current limit pins a motor
        let (mut la, mut lb, mut pinned) = (0.0, 0.0, false);
        for (m, d) in self.motors.iter().zip(&demand) {
            let (i, limited) = m.phase_current(&c.motor, d, volts);
            if limited {
                pinned = true;
                lb -= d.bus(i, volts);
            } else {
                la += d.a;
                lb += d.b;
            }
        }
        if pinned {
            volts = (emf + r0 * (lb - aux)) / (1.0 + r0 * la);
        }
        volts = clamp(volts, 0.0, emf.max(0.0) * 1.15 + 0.1);

        // ---- rotors: speed, loads and reactions on the frame
        let mut force = Vec3::ZERO;
        let mut moment = Vec3::ZERO;
        let mut spin = Vec3::ZERO;
        let mut amps = aux;
        for i in 0..4 {
            let m = &mut self.motors[i];
            let h = &mut self.held[i];
            h.advance();
            let w2 = m.omega * m.omega + OMEGA_EPS * OMEGA_EPS;
            let load = h.now.torque * w2;
            let slope = 2.0 * h.now.torque.abs() * m.omega.abs();
            let reaction = m.advance(&c.motor, &demand[i], volts, load, slope, dt);
            amps += m.bus;
            let w2 = m.omega * m.omega + OMEGA_EPS * OMEGA_EPS;
            let mount = &c.mounts[i];
            force += h.now.force * w2;
            moment += h.now.moment * w2 + mount.axis * (mount.spin * reaction);
            spin += mount.axis * (mount.spin * c.motor.inertia * m.omega);
        }
        self.battery.advance(&c.battery, volts, amps, dt);

        // ---- frame aerodynamics
        let (f, m) = c.frame_aero(air_vel, self.rate);
        force += f;
        moment += m;
        self.moment = moment;

        // ---- rigid body
        let old_vel = self.vel;
        let gravity = Vec3::Y * -c.g;
        if frozen {
            self.specific = self.att.unrotate(Vec3::Y);
        } else {
            let acc = self.att.rotate(force) / c.mass + gravity;
            let mut vel = self.vel + acc * dt;
            // Euler's equations with the rotors' angular momentum, midpoint rule
            let torque_free = |w: Vec3| (moment - w.cross(c.inertia.mul(w) + spin)).mul(c.inv_inertia);
            let mid = self.rate + torque_free(self.rate) * (0.5 * dt);
            let mut rate = self.rate + torque_free(mid) * dt;
            if self.in_water {
                self.water(&mut vel, &mut rate, dt);
            }
            self.contacts.broadphase(self.pos, self.att, self.vel.len(), dt, world);
            let mut touched = false;
            if !self.contacts.idle() {
                let mut b = Body { mass: self.craft.mass, inv_i: self.craft.inv_inertia, v: self.att.unrotate(vel), w: rate };
                self.contacts.solve(&mut b, self.pos, self.att, dt, world);
                self.after_contact(&mut b, dt);
                if self.contacts.touching {
                    touched = true;
                    vel = self.att.rotate(b.v);
                    rate = b.w;
                }
            }
            if !(vel.is_finite() && rate.is_finite()) {
                vel = Vec3::ZERO;
                rate = Vec3::ZERO;
            }
            // nothing on a craft of this size spins faster, and the integrator must survive anything
            let wm = rate.len();
            if wm > 300.0 {
                rate *= 300.0 / wm;
            }
            // trapezoid is exact for constant acceleration; after a contact the corrected velocity must hold for the whole step
            self.pos += if touched { vel * dt } else { (self.vel + vel) * (0.5 * dt) };
            self.att = self.att.integrate_body((self.rate + rate) * 0.5, dt);
            self.vel = vel;
            self.rate = rate;
            self.specific = self.att.unrotate((vel - old_vel) / dt - gravity) / 9.80665;
        }

        let spec = &self.craft.imu;
        let rot = core::array::from_fn(|i| (self.motors[i].angle, self.motors[i].omega, self.health[i]));
        self.imu.update(spec, self.rate, self.specific, &rot, dt);
        self.rest(dt);
    }

    /// Blade element update of one rotor.
    fn rotor(&mut self, i: usize, air_vel: Vec3, dt: f64) {
        let c = &self.craft;
        let mount = &c.mounts[i];
        let omega = self.motors[i].omega;
        let mut hub = air_vel + self.rate.cross(mount.at);
        // old downwash the rotor flies through, part of it is already in the vortex ring model
        let (wash, sigma) = self.old_wake[i];
        let vrs = self.rotors[i].vrs as f64;
        hub -= wash * ((1.0 - 0.8 * vrs) * c.propwash.min(1.0));

        // ---- inflow turbulence
        let vh = self.rotors[i].vh as f64;
        let sign = if omega < 0.0 { -1.0 } else { 1.0 };
        let axial = hub.dot(mount.axis) * sign;
        let edge = (hub.len2() - axial * axial).max(0.0).sqrt();
        // air from below pushes the rotor's own wake back into the disc; edgewise flow carries it away
        let (x, m) = (axial / (vh + 0.3), edge / (vh + 0.3));
        let reingest = smoothstep(-0.12, -1.0, x) * (1.0 - smoothstep(-1.7, -3.2, x)) / (1.0 + (m / 1.7).powi(4));
        let own = 0.65 * vh * reingest;
        let old = sigma as f64;
        let rms = (own * own + old * old).sqrt() * c.propwash;
        // eddies of about the rotor's size pass at the relative speed: 10 to 80 Hz
        let speed = axial.abs() + 0.5 * edge + 0.4 * vh;
        let hz = clamp(0.22 * speed / c.radius, 8.0, 80.0);
        let n = self.rng.normal() as f32;
        let eddy = self.eddies[i].step((1.0 / (core::f64::consts::TAU * hz)) as f32, dt as f32, n) as f64;
        hub -= mount.axis * (eddy * rms + self.wind.local[i]);
        self.disturbed[i] += (clamp(rms / (0.35 * c.v_hover), 0.0, 1.0) - self.disturbed[i]) * (dt * 20.0).min(1.0);
        hub += mount.axis * c.interference(i, &self.rotors, air_vel);

        let health = self.health[i];
        // a broken propeller keeps a stub of its blades
        let area = if health < GONE { 0.02 } else { 0.15 + 0.85 * smoothstep(0.0, 1.0, health) };
        let mut w = c.rotor_wrench(i, &mut self.rotors[i], omega, hub, self.rate, self.surface[i], area, dt);
        if self.in_water {
            // water is 800 times denser: the propeller stalls the motor and produces hardly any useful force
            w.torque = w.torque.abs() * 60.0 + 1e-7 * omega * omega * c.radius / 0.065;
            w.force *= 2.0;
        }
        let k = 1.0 / (omega * omega + OMEGA_EPS * OMEGA_EPS);
        if w.force.is_finite() && w.moment.is_finite() && w.torque.is_finite() {
            // from here on the torque is signed in the normal direction of the motor, so that it stays continuous when the rotor reverses
            w.torque *= sign;
            self.held[i].aim(&w, k, 4);
        } else {
            self.rotors[i] = Rotor::default();
            self.held[i] = Held::default();
        }
    }

    /// Everything that changes slowly, about every millisecond.
    fn slow(&mut self, dt: f64, world: &dyn CollisionWorld) {
        let k = self.tick >> 3;
        let c = &self.craft;
        let airspeed = (self.vel - self.wind.now).len();
        self.wind.update(self.agl.min(self.pos.y - self.ground_y).max(0.0), airspeed, dt);

        // ---- ground, ceiling and height, one ray per millisecond
        let slot = k & 7;
        let i = (slot & 3) as usize;
        if slot == 7 {
            // reused slot: height above ground and the test whether surfaces matter at all
            self.surface_near = world.near_anything(self.pos, 7.0 * c.radius + 0.3 + self.vel.len() * 0.01);
        }
        if slot == 3 {
            self.agl = match world.raycast(self.pos, -Vec3::Y, 400.0) {
                Some(h) => h.t,
                None => (self.pos.y - self.params[p::ENV_WATER_Y] as f64).min(1000.0),
            };
            self.ground_y = self.pos.y - self.agl;
        }
        if !self.surface_near {
            self.surface[i] = 1.0;
        } else {
            let a = self.att.rotate(c.mounts[i].axis) * if self.motors[i].omega < 0.0 { -1.0 } else { 1.0 };
            let hub = self.pos + self.att.rotate(c.mounts[i].at);
            let reach = 7.0 * c.radius;
            let mut f = 1.0;
            if slot < 4 {
                if let Some(h) = world.raycast(hub, -a, reach) {
                    f = c.ground_factor(h.t, h.normal.dot(a).abs());
                }
                if let Some(h) = world.raycast(hub, a, reach) {
                    f *= c.ceiling_factor(h.t, h.normal.dot(a).abs());
                }
                // the ring vortex of the ground takes a few ms to form
                self.surface[i] += (f - self.surface[i]) * 0.5;
            }
        }

        // ---- wakes
        self.wake.advect(self.wind.now, (self.ground_y + 0.3 * c.wake_radius) as f32, c.wake_radius as f32, dt as f32);
        if self.wake.due(dt) {
            let mut dir = Vec3::ZERO;
            let mut speed = 0.0;
            for (r, m) in self.rotors.iter().zip(&self.motors) {
                let v = r.v_mean as f64 * if m.omega < 0.0 { -1.0 } else { 1.0 };
                dir -= c.mounts[0].axis * v;
                speed += 0.25 * v.abs();
            }
            if speed > 0.4 {
                // the far wake is twice as fast as the inflow
                self.wake.emit(self.pos, self.att.rotate(dir.normalized()), 2.0 * speed as f32, c.wake_radius as f32);
            }
        }
        let j = (k & 3) as usize;
        let s = self.wake.sample(self.pos + self.att.rotate(c.mounts[j].at));
        let w = &mut self.old_wake[j];
        w.0 = w.0.lerp(self.att.unrotate(Vec3::from_f32(s.velocity)), 0.6);
        w.1 += (s.sigma - w.1) * 0.6;

        // ---- motor temperatures
        for i in 0..4 {
            let r = &self.rotors[i];
            let flow = (r.v_mean.abs() as f64 + 0.25 * airspeed) / c.v_hover;
            if self.motors[i].slow(&c.motor, c.temp, flow, dt) {
                let at = self.pos + self.att.rotate(c.mounts[i].at);
                emit(&mut self.events, ev::MOTOR_BURN, at, Vec3::Y, 0.0, 0, i as f64);
            }
        }

        // ---- water
        let depth = self.params[p::ENV_WATER_Y] as f64 - self.pos.y;
        let was = self.in_water;
        self.in_water = depth > 0.0 && self.params[p::ENV_WATER_Y] > -999.0;
        if self.in_water && !was {
            let at = vec3(self.pos.x, self.params[p::ENV_WATER_Y] as f64, self.pos.z);
            emit(&mut self.events, ev::WATER, at, Vec3::Y, self.vel.len() * c.mass, 0, self.vel.len());
        }
        self.submerged = if self.in_water { self.submerged + dt } else { 0.0 };
        if self.submerged > 0.15 {
            self.electronics_dead = true;
        }
    }

    /// Hydrodynamic drag, implicit because it is stiff.
    fn water(&self, vel: &mut Vec3, rate: &mut Vec3, dt: f64) {
        let q = &self.params;
        let area = (q[p::AERO_CDA_X] + q[p::AERO_CDA_Y] + q[p::AERO_CDA_Z]) as f64 / 3.0;
        // the moving water adds about half of the displaced mass to the inertia
        let k = 0.5 * 1000.0 * area.max(1e-5) / (1.5 * self.craft.mass);
        *vel *= 1.0 / (1.0 + k * vel.len() * dt + 0.5 * dt);
        *rate *= 1.0 / (1.0 + (2.0 + 0.6 * rate.len()) * dt);
        // most of the weight is carried by the displaced water, the rest sinks
        vel.y += 0.55 * self.craft.g * dt;
    }

    /// Damage, rotor braking and events from the contacts of this step.
    fn after_contact(&mut self, b: &mut Body, dt: f64) {
        let mass = self.craft.mass;
        let level = self.params[p::OPT_DAMAGE];
        let guards = self.params[p::COL_GUARDS] > 0.5;
        let tough = self.params[p::COL_TOUGHNESS].max(0.05) as f64;
        // velocity change that a resting or slowly tumbling craft needs anyway
        let rest = 4.0 * self.craft.g * dt;
        let fade = (dt / 0.02).min(1.0);
        for i in 0..4 {
            self.strike_quiet[i] -= dt;
            let n = self.contacts.prop_impulse[i];
            let hit = (n / mass - rest).max(0.0);
            let foot = (self.contacts.foot_impulse[i] / mass - rest).max(0.0);
            // velocity change through this corner within about 20 ms: impact stress depends on speed, not on size
            self.knock[i] += hit + foot - self.knock[i] * fade;
            if level > 1.5 && self.knock[i] > 11.0 * tough && !self.lost[i] {
                self.lose_arm(i);
            }
            let Some((point, normal, material)) = self.contacts.prop_hit[i] else { continue };
            if guards {
                continue;
            }
            let surf = &MATERIALS[(material as usize).min(MATERIAL_COUNT - 1)];
            let hard = (surf.hardness as f64).powi(2);
            let omega = self.motors[i].omega;
            let tip = omega.abs() * self.craft.radius;
            // bending: a blade that lands on hard ground creases, spinning or not
            let mut wear = hard * hit * (self.knock[i] - 5.0 * tough).max(0.0) / (18.0 * tough * tough);
            if tip > 4.0 {
                // Blade tips drag over the surface. They bounce and bend away, so only part of the normal force acts on them.
                let (r, j) = (self.craft.radius, self.craft.motor.inertia);
                let dw = (0.3 * surf.friction as f64 * n * r / j).min(0.3 * omega.abs() * (dt / 0.002).min(1.0));
                self.motors[i].omega -= dw * omega.signum();
                // the bearing passes no torque, but the hub feels the tangential force: the craft is kicked sideways
                let mount = &self.craft.mounts[i];
                let arm = self.att.unrotate(point - self.pos) - mount.at;
                let kick = (mount.axis * (mount.spin * omega.signum())).cross(arm).normalized() * (-dw * j / r);
                b.v += kick / mass;
                b.w += mount.at.cross(kick).mul(self.craft.inv_inertia);
                if self.strike_quiet[i] <= 0.0 && n > 0.0 {
                    self.strike_quiet[i] = 0.06;
                    emit(&mut self.events, ev::PROP_STRIKE, point, normal, n, material, i as f64);
                }
                // A 5 m/s knock at flight rpm on concrete breaks a blade, grass barely marks it. Rubbing wears slowly.
                let energy = 0.35 + (tip / 95.0).powi(2);
                wear += hard * energy * (hit / (5.0 * tough) + 0.015 * dt * (n / dt / (mass * 9.81)).min(4.0));
            }
            if level > 0.5 {
                self.damage_prop(i, wear, point, normal, material);
            }
        }

        // ---- crash: velocity change by contacts within about 20 ms
        self.crash_impulse += (self.contacts.total_impulse / mass - self.craft.g * dt).max(0.0) - self.crash_impulse * fade;
        self.crash_quiet -= dt;
        if self.crash_impulse > 4.0 && self.crash_quiet <= 0.0 {
            if let Some((point, normal, material)) = self.contacts.worst {
                self.crash_quiet = 0.4;
                emit(&mut self.events, ev::CRASH, point, normal, self.crash_impulse * mass, material, self.crash_impulse);
            }
        }
        let events = &mut self.events;
        self.contacts.touches(b, dt, &mut |hit, t| {
            let kind = if hit { ev::CONTACT } else { ev::SCRAPE };
            emit(events, kind, t.point, t.normal, t.impulse, t.material, t.speed);
        });
    }

    fn damage_prop(&mut self, i: usize, wear: f64, point: Vec3, normal: Vec3, material: u8) {
        if wear <= 0.0 || self.health[i] <= GONE {
            return;
        }
        let before = self.health[i];
        self.health[i] = (before - wear).max(0.0);
        if before >= BROKEN && self.health[i] < BROKEN {
            // it snaps: what is left is a stub
            self.health[i] = 0.05;
            emit(&mut self.events, ev::PROP_BREAK, point, normal, wear, material, i as f64);
        }
    }

    /// Full damage mode: a hard hit on one corner breaks the arm or bends the motor shaft.
    fn lose_arm(&mut self, i: usize) {
        self.lost[i] = true;
        if self.health[i] > GONE {
            self.health[i] = 0.05;
            let at = self.pos + self.att.rotate(self.craft.mounts[i].at);
            emit(&mut self.events, ev::PROP_BREAK, at, Vec3::Y, self.knock[i] * self.craft.mass, 0, i as f64);
        }
    }

    /// Detects a craft that lies on its back or side.
    fn rest(&mut self, dt: f64) {
        let up = self.att.rotate(Vec3::Y).y;
        if self.contacts.touching && up < 0.35 && self.vel.len2() < 0.25 && self.rate.len2() < 4.0 {
            self.flipped_rest += dt;
        } else if up > 0.6 || !self.contacts.touching {
            self.flipped_rest = (self.flipped_rest - 4.0 * dt).max(0.0);
        }
        self.flipped_rest = self.flipped_rest.min(1.0);
    }

    fn crashed(&self) -> bool {
        self.flipped_rest > 0.5 || self.electronics_dead || (0..4).any(|i| self.health[i] < BROKEN || self.lost[i] || self.motors[i].burnt)
    }

    /// Gyro as the sensor reports it (noise, vibration, resonance included), pilot axes, deg/s.
    pub fn gyro(&self) -> [f32; 3] {
        self.imu.gyro
    }
    /// Accelerometer, body frame, g. (0, 1, 0) at rest.
    pub fn acc(&self) -> [f32; 3] {
        self.imu.acc
    }
    /// Mechanical rpm, always positive, as bidirectional DShot reports it.
    pub fn rpm(&self) -> [f32; 4] {
        core::array::from_fn(|i| (self.motors[i].omega.abs() * 60.0 / core::f64::consts::TAU) as f32)
    }
    pub fn vbat(&self) -> f32 {
        if self.electronics_dead {
            0.0
        } else {
            self.battery.volts as f32
        }
    }
    pub fn pos(&self) -> Vec3 {
        self.pos
    }
    pub fn vel(&self) -> Vec3 {
        self.vel
    }
    pub fn att(&self) -> Quat {
        self.att
    }
    /// Body angular velocity, rad/s.
    pub fn rate(&self) -> Vec3 {
        self.rate
    }

    /// Moment of rotors, motors and frame drag about the CG, N m, body frame.
    pub(crate) fn net_moment(&self) -> Vec3 {
        self.moment
    }

    /// Writes every STATE field the vehicle owns. am-wasm fills in the flight controller fields.
    pub fn write_state(&self, out: &mut [f32; STATE_COUNT]) {
        out[s::TIME] = self.time as f32;
        let mut put3 = |i: usize, v: Vec3| {
            out[i] = v.x as f32;
            out[i + 1] = v.y as f32;
            out[i + 2] = v.z as f32;
        };
        put3(s::PX, self.pos);
        put3(s::VX, self.vel);
        put3(s::WX, self.rate);
        put3(s::ACC_X, Vec3::from_f32(self.imu.acc));
        put3(s::WIND_X, self.wind.now);
        out[s::QX] = self.att.x as f32;
        out[s::QY] = self.att.y as f32;
        out[s::QZ] = self.att.z as f32;
        out[s::QW] = self.att.w as f32;
        out[s::GFORCE] = Vec3::from_f32(self.imu.acc).len() as f32;
        let rpm = self.rpm();
        for i in 0..4 {
            let m = &self.motors[i];
            out[s::RPM0 + i] = rpm[i];
            out[s::THRUST0 + i] = (self.held[i].now.thrust * (m.omega * m.omega + OMEGA_EPS * OMEGA_EPS)) as f32;
            out[s::CMD0 + i] = self.duty[i];
            out[s::MAMP0 + i] = m.bus as f32;
            out[s::MTEMP0 + i] = m.temp as f32;
            out[s::PHEALTH0 + i] = if self.lost[i] { 0.0 } else { self.health[i] as f32 };
            out[s::PROP_ANGLE0 + i] = m.angle as f32;
        }
        out[s::VBAT] = self.vbat();
        out[s::IBAT] = self.battery.amps as f32;
        out[s::MAH] = self.battery.mah as f32;
        out[s::SOC] = self.battery.soc.max(0.0) as f32;
        let touching = self.contacts.touching;
        let up = self.att.rotate(Vec3::Y).y;
        out[s::CRASHED] = self.crashed() as u8 as f32;
        out[s::IN_CONTACT] = touching as u8 as f32;
        out[s::IN_WATER] = self.in_water as u8 as f32;
        out[s::LANDED] = (touching && up > 0.75 && self.vel.len2() < 0.04 && self.rate.len2() < 0.1) as u8 as f32;
        out[s::AGL] = self.agl as f32;
        let air = self.att.unrotate(self.vel - self.wind.now);
        let speed = air.len();
        out[s::AIRSPEED] = speed as f32;
        out[s::AOA] = if speed > 0.5 { (clamp(-air.y / speed, -1.0, 1.0)).asin().to_degrees() as f32 } else { 0.0 };
        out[s::PROPWASH] = (self.disturbed.iter().sum::<f64>() * 0.25) as f32;
        out[s::VRS] = self.rotors.iter().map(|r| r.vrs).sum::<f32>() * 0.25;
        out[s::GROUND_EFFECT] = self.surface.iter().map(|f| f - 1.0).sum::<f64>() as f32 * 0.25;
        out[s::VIBRATION] = self.imu.vibration as f32;
    }

    /// Hands out events collected since the last call.
    ///
    /// `aux` by type: contact = approach speed m/s, scrape = sliding speed m/s (its `impulse` is the normal force in N), prop_strike, prop_break and
    /// motor_burn = motor index, crash = velocity change m/s, water = entry speed m/s.
    pub fn drain_events(&mut self, sink: &mut dyn FnMut(&EventRecord)) {
        for e in &self.events {
            sink(e);
        }
        self.events.clear();
    }
}

/// Keeps the first events of a frame when the buffer is full; never allocates.
fn emit(events: &mut Vec<EventRecord>, kind: u32, at: Vec3, n: Vec3, impulse: f64, material: u8, aux: f64) {
    if events.len() < MAX_EVENTS {
        let (a, n) = (at.to_f32(), n.to_f32());
        events.push([kind as f32, a[0], a[1], a[2], n[0], n[1], n[2], impulse as f32, material as f32, aux as f32]);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    pub struct Void;
    pub const VOID: Void = Void;
    impl CollisionWorld for Void {
        fn sphere_contacts(&self, _: Vec3, _: f64, _: &mut Vec<Contact>) {}
        fn raycast(&self, _: Vec3, _: Vec3, _: f64) -> Option<RayHit> {
            None
        }
        fn near_anything(&self, _: Vec3, _: f64) -> bool {
            false
        }
    }

    fn space() -> Params {
        let mut q = PARAM_DEFAULTS;
        q[p::ENV_RHO] = 0.05;
        q[p::ENV_G] = 0.0;
        q[p::ENV_TURBULENCE] = 0.0;
        for i in [p::AERO_CDA_X, p::AERO_CDA_Y, p::AERO_CDA_Z, p::AERO_ROT_DRAG] {
            q[i] = 0.0;
        }
        q
    }

    /// Two rotors that turn counter clockwise carry angular momentum H along +Y. Tilting it with the rate w needs the torque w x H,
    /// the frame feels the opposite: nose down makes the craft roll left.
    #[test]
    fn precession() {
        let mut v = Vehicle::new(&space());
        for _ in 0..4000 {
            v.step(BASE_DT, &[0.6, 0.0, 0.0, 0.6], &[false; 4], true, &Void);
        }
        assert!(v.craft.mounts[0].spin > 0.0 && v.craft.mounts[3].spin > 0.0);
        let h = v.craft.motor.inertia * (v.motors[0].omega + v.motors[3].omega);
        // nose down is a negative rotation about +X, roll left a positive one about +Z
        v.rate = vec3(-6.0, 0.0, 0.0);
        let n = 40;
        for _ in 0..n {
            v.step(BASE_DT, &[0.6, 0.0, 0.0, 0.6], &[false; 4], false, &Void);
        }
        let got = v.rate.z / (n as f64 * BASE_DT);
        let want = 6.0 * h * v.craft.inv_inertia.z;
        assert!(got > 0.0 && (got / want - 1.0).abs() < 0.1, "roll acceleration {got}, expected {want}");
    }

    /// Torque free tumbling about the unstable axis: angular momentum in the world and energy stay.
    #[test]
    fn tumbling_conserves_momentum_and_energy() {
        let mut v = Vehicle::new(&space());
        v.rate = vec3(12.0, 0.4, 3.0);
        let i = v.craft.inertia;
        let l = |v: &Vehicle| v.att.rotate(v.rate.mul(i));
        let e = |v: &Vehicle| 0.5 * v.rate.dot(v.rate.mul(i));
        let (l0, e0) = (l(&v), e(&v));
        for _ in 0..16000 {
            v.step(BASE_DT, &[0.0; 4], &[false; 4], false, &Void);
        }
        let (dl, de) = ((l(&v) - l0).len() / l0.len(), e(&v) / e0 - 1.0);
        // what is left is the drag of the propellers in the thin air
        assert!(dl < 0.03 && de < 1e-6 && de > -0.06, "momentum {dl}, energy {de}");
    }
}
#[cfg(test)]
mod timing {
    use super::*;
    fn best(name: &str, n: usize, mut f: impl FnMut()) { let mut b=f64::MAX; for _ in 0..30 { let t=std::time::Instant::now(); for _ in 0..n {f();} b=b.min(t.elapsed().as_secs_f64()/n as f64*1e9);} println!("{name}: {b:.0} ns"); }
    #[test]
    fn parts() {
        let mut q = PARAM_DEFAULTS; q[p::ENV_TURBULENCE]=0.3; let c = Craft::new(&q);
        let mut r = Rotor::default();
        best("rotor_wrench", 2000, || { std::hint::black_box(c.rotor_wrench(1,&mut r,1200.0,vec3(1.0,0.5,-3.0),vec3(0.1,0.2,0.3),1.0,1.0,0.0005)); });
        let mut rs: [Rotor;4]=Default::default(); for x in rs.iter_mut(){*x=r.clone();}
        best("interference", 2000, || { std::hint::black_box(c.interference(1,&rs,vec3(1.0,0.5,-3.0))); });
        let mut w = Wake::new(); for k in 0..96 { w.emit(vec3(0.0,k as f64*0.01,0.0),vec3(0.0,-1.0,0.0),8.0,0.1);} 
        best("wake advect", 2000, || { w.advect(vec3(0.1,0.0,0.0),-5.0,0.1,0.001); });
        best("wake sample", 2000, || { std::hint::black_box(w.sample(vec3(0.0,0.1,0.0))); });
        let mut i = Imu::new(1);
        best("imu", 2000, || { i.update(&c.imu, vec3(0.1,0.2,0.3), Vec3::Y, &[(1.0,1200.0,1.0);4], 0.000125); });
        let mut wd = Wind::new(&q,1);
        best("wind", 2000, || { wd.update(5.0,3.0,0.001); });
        best("frame_aero", 2000, || { std::hint::black_box(c.frame_aero(vec3(1.0,0.5,-3.0),vec3(0.1,0.2,0.3))); });
        let mut v = Vehicle::new(&q); 
        best("step", 2000, || { v.step(BASE_DT,&[0.3;4],&[false;4],true,&tests::VOID); });
    }
}
