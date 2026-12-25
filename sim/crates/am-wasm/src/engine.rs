//! The simulation loop: radio link -> flight controller -> vehicle, at the gyro rate, plus the blackbox.
use crate::link::RadioLink;
use am_core::*;
use am_fc::FlightController;
use am_vehicle::Vehicle;
use am_world::World;

const VEHICLE_HZ: f64 = 8000.0;
const MAX_EVENTS: usize = 256;

pub struct Engine {
    pub params: Box<Params>,
    pub state: Box<[f32; STATE_COUNT]>,
    pub input: Box<[f32; INPUT_COUNT]>,
    pub events: Vec<f32>,
    pub world: World,
    vehicle: Vehicle,
    fc: FlightController,
    link: RadioLink,
    out: FcOutput,
    prev_sticks: [f32; 4],
    time: f64,
    carry: f64,
    log: Vec<f32>,
    log_next: usize,
    log_len: usize,
    log_due: f64,
}

impl Engine {
    pub fn new() -> Self {
        let params = Box::new(PARAM_DEFAULTS);
        let mut e = Engine {
            vehicle: Vehicle::new(&params),
            fc: FlightController::new(&params),
            link: RadioLink::new(params[p::OPT_SEED] as u64),
            params,
            state: Box::new([0.0; STATE_COUNT]),
            input: Box::new([0.0; INPUT_COUNT]),
            events: Vec::with_capacity(MAX_EVENTS * EVENT_STRIDE),
            world: World::new(),
            out: FcOutput::default(),
            prev_sticks: [0.0; 4],
            time: 0.0,
            carry: 0.0,
            log: Vec::new(),
            log_next: 0,
            log_len: 0,
            log_due: 0.0,
        };
        e.input[inp::LINK] = 1.0;
        e.reset(vec3(0.0, 0.1, 0.0), Quat::IDENTITY);
        e
    }

    pub fn apply(&mut self) {
        for (v, d) in self.params.iter_mut().zip(PARAM_DEFAULTS.iter()) {
            if !v.is_finite() {
                *v = *d;
            }
        }
        self.fc.apply(&self.params);
        self.vehicle.apply(&self.params);
    }

    pub fn reset(&mut self, pos: Vec3, att: Quat) {
        self.vehicle.reset(pos, att);
        self.fc.reset();
        self.out = FcOutput::default();
        self.link = RadioLink::new(self.params[p::OPT_SEED] as u64);
        self.time = 0.0;
        self.carry = 0.0;
        self.log_due = 0.0;
        self.log_len = 0;
        self.log_next = 0;
        self.events.clear();
        self.prev_sticks = self.sticks();
        self.link.reset(0.0);
        self.write_state();
    }

    pub fn teleport(&mut self, pos: Vec3, att: Quat, vel: Vec3) {
        self.vehicle.teleport(pos, att, vel);
        self.fc.set_attitude(att.x as f32, att.y as f32, att.z as f32, att.w as f32);
        self.write_state();
    }

    fn sticks(&self) -> [f32; 4] {
        let c = |i: usize, lo: f32| if self.input[i].is_finite() { clampf(self.input[i], lo, 1.0) } else { 0.0 };
        [c(inp::ROLL, -1.0), c(inp::PITCH, -1.0), c(inp::YAW, -1.0), c(inp::THROTTLE, 0.0)]
    }

    pub fn step(&mut self, dt: f64) {
        if !(dt > 0.0) {
            return;
        }
        let dt = dt.min(0.25);
        let fc_hz = self.fc.loop_hz().clamp(500, 8000) as f64;
        let fc_dt = 1.0 / fc_hz;
        let sub = (VEHICLE_HZ / fc_hz).ceil().max(1.0) as u32;
        let sub_dt = fc_dt / sub as f64;
        let log_dt = 1.0 / LOG_HZ as f64;

        let sticks = self.sticks();
        let prev = self.prev_sticks;
        let span = dt + self.carry;
        let steps = (span / fc_dt).floor() as u32;
        self.carry = span - steps as f64 * fc_dt;
        let frozen = self.input[inp::FROZEN] > 0.5;
        let link_ok = self.input[inp::LINK] > 0.5;
        let was_armed = self.out.armed;

        for i in 0..steps {
            self.time += fc_dt;
            // The stick moved from `prev` to `sticks` during this frame. Following that path instead of jumping at the
            // frame border is what lets a 250 Hz link and its feedforward see real stick motion on a 60 Hz display.
            let f = ((i + 1) as f32) / steps as f32;
            let now = [0, 1, 2, 3].map(|k| prev[k] + (sticks[k] - prev[k]) * f);
            let (ch, fresh) = self.link.tick(self.time, now, &self.params);
            let pos = self.vehicle.pos();
            let vel = self.vehicle.vel();
            let fwd = self.vehicle.att().rotate(-Vec3::Z);
            let fc_in = FcInput {
                gyro: self.vehicle.gyro(),
                acc: self.vehicle.acc(),
                rc: [ch[0], ch[1], ch[2]],
                throttle: ch[3],
                rc_new: fresh && link_ok,
                arm: self.input[inp::ARM] > 0.5,
                mode: self.input[inp::MODE] as u8,
                turtle: self.input[inp::TURTLE] > 0.5,
                launch: self.input[inp::LAUNCH] > 0.5,
                link_ok,
                rpm: self.vehicle.rpm(),
                vbat: self.vehicle.vbat(),
                height: pos.y as f32,
                climb: vel.y as f32,
                pos: pos.to_f32(),
                vel: vel.to_f32(),
                heading: fwd.x.atan2(-fwd.z).to_degrees() as f32,
            };
            self.out = self.fc.step(&fc_in);
            for _ in 0..sub {
                self.vehicle.step(sub_dt, &self.out.motor, &self.out.reverse, frozen, &self.world);
            }
            self.world.advance(fc_dt);
            if self.time >= self.log_due {
                self.log_due = (self.log_due + log_dt).max(self.time - log_dt);
                self.record();
            }
        }
        self.prev_sticks = sticks;

        let events = &mut self.events;
        self.vehicle.drain_events(&mut |r| {
            if events.len() < MAX_EVENTS * EVENT_STRIDE {
                events.extend_from_slice(r);
            }
        });
        if self.out.armed != was_armed && events.len() < MAX_EVENTS * EVENT_STRIDE {
            let pos = self.vehicle.pos().to_f32();
            let kind = if self.out.armed { ev::ARM } else { ev::DISARM };
            events.extend_from_slice(&[kind as f32, pos[0], pos[1], pos[2], 0.0, 1.0, 0.0, 0.0, 0.0, 0.0]);
        }
        self.write_state();
    }

    fn write_state(&mut self) {
        let s = &mut *self.state;
        self.vehicle.write_state(s);
        let o = &self.out;
        s[s::TIME] = self.time as f32;
        s[s::ARMED] = o.armed as u8 as f32;
        s[s::MODE] = self.input[inp::MODE];
        s[s::ARM_BLOCK] = o.arm_block as f32;
        s[s::TURTLE] = o.turtle as u8 as f32;
        s[s::FC_THROTTLE] = o.throttle;
        s[s::MIX_SAT] = o.saturated as u8 as f32;
        for m in 0..4 {
            s[s::CMD0 + m] = o.motor[m];
        }
        let raw = self.vehicle.gyro();
        for a in 0..3 {
            s[s::SP_ROLL + a] = o.setpoint[a];
            s[s::GYRO_ROLL + a] = o.gyro_filtered[a];
            s[s::GYRO_RAW_ROLL + a] = raw[a];
            s[s::PID_P_ROLL + a] = o.pid_p[a];
            s[s::PID_I_ROLL + a] = o.pid_i[a];
            s[s::PID_D_ROLL + a] = o.pid_d[a];
            s[s::PID_F_ROLL + a] = o.pid_f[a];
            s[s::ATT_ROLL + a] = o.attitude[a];
        }
        for v in s.iter_mut() {
            if !v.is_finite() {
                *v = 0.0;
            }
        }
    }

    fn record(&mut self) {
        if self.log.is_empty() {
            self.log.resize(LOG_CAPACITY * LOG_STRIDE, 0.0);
        }
        let raw = self.vehicle.gyro();
        let rpm = self.vehicle.rpm();
        let o = &self.out;
        let r = &mut self.log[self.log_next * LOG_STRIDE..(self.log_next + 1) * LOG_STRIDE];
        r[log::TIME] = self.time as f32;
        for a in 0..3 {
            r[log::SP_ROLL + a] = o.setpoint[a];
            r[log::GYRO_ROLL + a] = o.gyro_filtered[a];
            r[log::GYRO_RAW_ROLL + a] = raw[a];
            r[log::P_ROLL + a] = o.pid_p[a];
            r[log::I_ROLL + a] = o.pid_i[a];
            r[log::F_ROLL + a] = o.pid_f[a];
        }
        r[log::D_ROLL] = o.pid_d[0];
        r[log::D_PITCH] = o.pid_d[1];
        r[log::THROTTLE] = o.throttle;
        for m in 0..4 {
            r[log::M0 + m] = o.motor[m];
            r[log::RPM0 + m] = rpm[m];
        }
        r[log::VBAT] = self.vehicle.vbat();
        r[log::IBAT] = self.vehicle.ibat();
        self.log_next = (self.log_next + 1) % LOG_CAPACITY;
        self.log_len = (self.log_len + 1).min(LOG_CAPACITY);
    }

    /// Last `n` records, oldest first.
    pub fn log_tail(&self, n: usize) -> Vec<f32> {
        let n = n.min(self.log_len);
        let mut v = Vec::with_capacity(n * LOG_STRIDE);
        for i in 0..n {
            let k = (self.log_next + LOG_CAPACITY - n + i) % LOG_CAPACITY;
            v.extend_from_slice(&self.log[k * LOG_STRIDE..(k + 1) * LOG_STRIDE]);
        }
        v
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn floor() -> Engine {
        let mut e = Engine::new();
        e.world.add_triangles(&[-200.0, 0.0, -200.0, 200.0, 0.0, -200.0, 200.0, 0.0, 200.0, -200.0, 0.0, 200.0], &[0, 2, 1, 0, 3, 2], mat::CONCRETE);
        e.world.commit();
        e.reset(vec3(0.0, 0.05, 0.0), Quat::IDENTITY);
        e
    }

    #[test]
    fn arms_takes_off_and_logs() {
        let mut e = floor();
        for _ in 0..60 {
            e.step(1.0 / 60.0);
        }
        e.input[inp::ARM] = 1.0;
        for _ in 0..30 {
            e.step(1.0 / 60.0);
        }
        assert_eq!(e.state[s::ARMED], 1.0, "arm block {}", e.state[s::ARM_BLOCK]);
        e.input[inp::THROTTLE] = 0.5;
        for _ in 0..60 {
            e.step(1.0 / 60.0);
        }
        assert!(e.state[s::PY] > 3.0, "height {}", e.state[s::PY]);
        assert!(e.state[s::ATT_ROLL].abs() < 5.0 && e.state[s::ATT_PITCH].abs() < 5.0);
        let log = e.log_tail(1000);
        assert_eq!(log.len(), 1000 * LOG_STRIDE);
        let last = &log[999 * LOG_STRIDE..];
        assert!(last[log::IBAT] > 1.0 && last[log::VBAT] > 15.0, "{} A {} V", last[log::IBAT], last[log::VBAT]);
    }

    #[test]
    fn teleport_moves_the_attitude_estimate_too() {
        let mut e = floor();
        e.step(0.1);
        // Rolled 40 degrees to the right
        let h = 20f64.to_radians();
        e.teleport(vec3(0.0, 30.0, 0.0), Quat { x: 0.0, y: 0.0, z: -h.sin(), w: h.cos() }, vec3(0.0, 0.0, -5.0));
        e.step(0.02);
        assert!((e.state[s::ATT_ROLL] - 40.0).abs() < 2.0 && e.state[s::ATT_PITCH].abs() < 2.0, "{} {}", e.state[s::ATT_ROLL], e.state[s::ATT_PITCH]);
        // Nose 30 degrees down
        let h = 15f64.to_radians();
        e.teleport(vec3(0.0, 30.0, 0.0), Quat { x: -h.sin(), y: 0.0, z: 0.0, w: h.cos() }, vec3(0.0, 0.0, -5.0));
        e.step(0.02);
        assert!((e.state[s::ATT_PITCH] - 30.0).abs() < 2.0 && e.state[s::ATT_ROLL].abs() < 2.0, "{} {}", e.state[s::ATT_ROLL], e.state[s::ATT_PITCH]);
    }

    #[test]
    fn frame_rate_does_not_change_the_flight() {
        let fly = |fps: u32| {
            let mut e = floor();
            e.params[p::RX_JITTER_MS] = 0.0;
            e.apply();
            for f in 0..fps * 2 {
                let t = f as f32 / fps as f32;
                e.input[inp::ARM] = 1.0;
                e.input[inp::THROTTLE] = if t < 0.5 { 0.0 } else { 0.45 };
                e.input[inp::ROLL] = if (1.2..1.4).contains(&t) { 0.3 } else { 0.0 };
                e.step(1.0 / fps as f64);
            }
            (e.state[s::PX], e.state[s::PY])
        };
        let (a, b) = (fly(60), fly(240));
        assert!((a.0 - b.0).abs() < 1.0 && (a.1 - b.1).abs() < 1.0, "{a:?} {b:?}");
    }
}
