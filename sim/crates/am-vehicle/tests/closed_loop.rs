//! The real flight controller (am-fc, default Betaflight tune) flies the real craft: what a pilot would see in a blackbox log.
//! `cargo test --release -p am-vehicle --test closed_loop -- --nocapture --test-threads 1` prints the numbers of docs/PHYSICS.md.
use am_core::*;
use am_fc::FlightController;
use am_vehicle::*;
mod support;
use support::*;

/// Floor at y = 0 and a wall that fills z < -`d`.
struct Yard {
    d: f64,
}
impl CollisionWorld for Yard {
    fn sphere_contacts(&self, c: Vec3, r: f64, out: &mut Vec<Contact>) {
        let mut plane = |n: Vec3, h: f64, material: u8| {
            let depth = r - (c.dot(n) - h);
            if depth > 0.0 {
                out.push(Contact { point: c - n * (r - depth), normal: n, depth, material, velocity: Vec3::ZERO });
            }
        };
        plane(Vec3::Y, 0.0, 1);
        plane(Vec3::Z, -self.d, 6);
    }
    fn raycast(&self, o: Vec3, d: Vec3, max_t: f64) -> Option<RayHit> {
        let hit = |n: Vec3, h: f64, material: u8| {
            let (dist, v) = (o.dot(n) - h, d.dot(n));
            let t = -dist / v;
            (v < -1e-9 && t >= 0.0 && t <= max_t).then_some(RayHit { t, normal: n, material })
        };
        match (hit(Vec3::Y, 0.0, 1), hit(Vec3::Z, -self.d, 6)) {
            (Some(a), Some(b)) => Some(if a.t < b.t { a } else { b }),
            (a, b) => a.or(b),
        }
    }
    fn near_anything(&self, c: Vec3, r: f64) -> bool {
        c.y < r || c.z + self.d < r
    }
}

struct Sim<'w> {
    v: Vehicle,
    fc: FlightController,
    /// Roll, pitch, yaw, throttle.
    stick: [f64; 4],
    arm: bool,
    out: FcOutput,
    world: &'w dyn CollisionWorld,
    n: u64,
}

impl<'w> Sim<'w> {
    /// Armed and hovering at `pos`.
    fn new(q: &Params, world: &'w dyn CollisionWorld, pos: Vec3) -> Sim<'w> {
        let mut s = Sim { v: Vehicle::new(q), fc: FlightController::new(q), stick: [0.0; 4], arm: false, out: FcOutput::default(), world, n: 0 };
        s.v.teleport(pos, Quat::IDENTITY, Vec3::ZERO);
        s.frozen(0.1);
        s.arm = true;
        s.frozen(0.05);
        assert!(s.out.armed, "blocked by {}", s.out.arm_block);
        s.stick[3] = hover(q);
        s.frozen(0.4);
        s
    }
    fn tick(&mut self, frozen: bool) {
        let (pos, vel) = (self.v.pos(), self.v.vel());
        let fwd = self.v.att().rotate(-Vec3::Z);
        let r = |x: f64| x.clamp(-1.0, 1.0) as f32;
        let i = FcInput {
            gyro: self.v.gyro(),
            acc: self.v.acc(),
            rc: [r(self.stick[0]), r(self.stick[1]), r(self.stick[2])],
            throttle: self.stick[3].clamp(0.0, 1.0) as f32,
            // a 250 Hz link
            rc_new: self.n % 32 == 0,
            arm: self.arm,
            link_ok: true,
            rpm: self.v.rpm(),
            vbat: self.v.vbat(),
            height: pos.y as f32,
            climb: vel.y as f32,
            pos: pos.to_f32(),
            vel: vel.to_f32(),
            heading: fwd.x.atan2(-fwd.z).to_degrees() as f32,
            ..Default::default()
        };
        self.out = self.fc.step(&i);
        self.v.step(DT, &self.out.motor, &self.out.reverse, frozen, self.world);
        self.n += 1;
    }
    fn frozen(&mut self, secs: f64) {
        for _ in 0..(secs / DT) as usize {
            self.tick(true);
        }
    }
    fn run(&mut self, secs: f64, mut f: impl FnMut(&mut Sim)) {
        for _ in 0..(secs / DT) as usize {
            self.tick(false);
            f(self);
        }
    }
    /// True body rates in pilot axes, deg/s.
    fn rates(&self) -> [f64; 3] {
        body_to_pilot_dps(self.v.rate())
    }
    fn error(&self) -> [f64; 3] {
        let r = self.rates();
        core::array::from_fn(|i| self.out.setpoint[i] as f64 - r[i])
    }
    /// Nose above the horizon in degrees, negative when it points down.
    fn climb_angle(&self) -> f64 {
        self.v.att().rotate(-Vec3::Z).y.clamp(-1.0, 1.0).asin().to_degrees()
    }
    fn tilt(&self) -> f64 {
        self.v.att().rotate(Vec3::Y).y.clamp(-1.0, 1.0).acos().to_degrees()
    }
}

fn hover(q: &Params) -> f64 {
    (performance(q).hover_throttle as f64 - 0.055) / 0.945
}

/// 10 to 60 Hz: what pilots see and hear as propwash. Second order high pass and low pass, RMS of the output.
#[derive(Default)]
struct Band {
    hp: [f64; 2],
    lp: [f64; 2],
    sum: f64,
    n: f64,
    peak: f64,
}
impl Band {
    fn push(&mut self, x: f64, count: bool) {
        let k = |hz: f64| 1.0 - (-core::f64::consts::TAU * hz * DT).exp();
        let mut y = x;
        for h in &mut self.hp {
            *h += (y - *h) * k(7.0);
            y -= *h;
        }
        for l in &mut self.lp {
            *l += (y - *l) * k(90.0);
            y = *l;
        }
        if count {
            self.sum += y * y;
            self.n += 1.0;
            self.peak = self.peak.max(y.abs());
        }
    }
    fn rms(&self) -> f64 {
        (self.sum / self.n.max(1.0)).sqrt()
    }
}

#[test]
fn hovers_quietly() {
    let q = reference();
    let mut s = Sim::new(&q, &Void, vec3(0.0, 50.0, 0.0));
    let h = hover(&q);
    let mut e = [Band::default(), Band::default(), Band::default()];
    let (mut raw, mut n, mut amps, mut spread) = (0.0, 0.0, 0.0, 0.0f64);
    s.run(8.0, |s| {
        // the pilot only holds the height
        s.stick[3] = h - 0.03 * s.v.vel().y - 0.03 * (s.v.pos().y - 50.0);
        let (r, late) = (s.rates(), s.n > 16000);
        for a in 0..3 {
            e[a].push(r[a], late);
        }
        if late {
            raw += (s.v.gyro()[0] as f64 - r[0]).powi(2);
            amps += s.v.ibat() as f64;
            n += 1.0;
            let m = s.out.motor;
            spread = spread.max((m.iter().fold(0.0f32, |a, b| a.max(*b)) - m.iter().fold(1.0f32, |a, b| a.min(*b))) as f64);
        }
    });
    println!(
        "hover: tilt {:.2} deg, drift {:.2} m, body shake 10-60 Hz {:.2} / {:.2} / {:.2} deg/s, gyro noise {:.2} deg/s, motors apart by up to {:.1} %, {:.1} A",
        s.tilt(),
        vec3(s.v.pos().x, 0.0, s.v.pos().z).len(),
        e[0].rms(),
        e[1].rms(),
        e[2].rms(),
        (raw / n).sqrt(),
        spread * 100.0,
        amps / n
    );
    assert!(s.tilt() < 1.0 && (s.v.pos().y - 50.0).abs() < 1.5);
    assert!(e.iter().all(|e| e.rms() < 0.3) && spread < 0.02);
    assert!(amps / n > 4.5 && amps / n < 7.5);
}

/// Full stick for one turn, then centre. Returns (peak rate, overshoot in deg/s, ms to 90 %, bounce back in deg/s, final angle error in deg).
fn flip(q: &Params, axis: usize, dir: f64) -> [f64; 5] {
    let mut s = Sim::new(q, &Void, vec3(0.0, 100.0, 0.0));
    s.run(0.6, |_| {});
    let (mut angle, mut peak, mut over, mut t90) = (0.0, 0.0f64, 0.0f64, 0.0);
    let mut t = 0.0;
    s.stick[axis] = dir;
    // a pilot lets go so that the craft stops level
    while angle < 340.0 && t < 3.0 {
        s.tick(false);
        t += DT;
        let r = s.rates()[axis] * dir;
        angle += r * DT;
        peak = peak.max(r);
        over = over.max(r - s.out.setpoint[axis] as f64 * dir);
        if t90 == 0.0 && r > 0.9 * 670.0 {
            t90 = t * 1000.0;
        }
    }
    s.stick[axis] = 0.0;
    let mut back = 0.0f64;
    s.run(0.6, |s| {
        let r = s.rates()[axis] * dir;
        angle += r * DT;
        back = back.max(-r);
    });
    [peak, over, t90, back, angle - 360.0]
}

#[test]
fn flips_and_rolls() {
    let q = reference();
    for (name, axis, dir) in [("roll right", 0, 1.0), ("roll left", 0, -1.0), ("flip forward", 1, 1.0), ("flip backward", 1, -1.0)] {
        let f = flip(&q, axis, dir);
        println!("{name}: peak {:.0} deg/s, over the setpoint by {:.0}, 90 % after {:.0} ms, bounce back {:.0} deg/s, ends {:+.0} deg off", f[0], f[1], f[2], f[3], f[4]);
        assert!(f[0] > 660.0 && f[1] < 60.0, "{name}: follows the setpoint");
        assert!(f[2] > 35.0 && f[2] < 90.0, "{name}: a 5 inch quad needs 40 to 80 ms for a snap");
        assert!(f[3] < 80.0 && f[4].abs() < 12.0, "{name}: stops where the pilot lets go");
    }
}

/// Betaflight gains and filters of a sluggish tune: half the D, every low pass at half its frequency.
fn weak(q: &Params) -> Params {
    let mut q = *q;
    for i in [p::FC_D_ROLL, p::FC_D_PITCH, p::FC_D_MAX_ROLL, p::FC_D_MAX_PITCH] {
        q[i] *= 0.5;
    }
    for i in [p::FC_GYRO_LPF1_STATIC_HZ, p::FC_GYRO_LPF1_DYN_MIN, p::FC_GYRO_LPF1_DYN_MAX, p::FC_GYRO_LPF2_HZ, p::FC_DTERM_LPF1_STATIC_HZ, p::FC_DTERM_LPF1_DYN_MIN, p::FC_DTERM_LPF1_DYN_MAX, p::FC_DTERM_LPF2_HZ] {
        q[i] *= 0.5;
    }
    q
}

/// RMS and peak of the rate error of roll and pitch, 10 to 60 Hz.
struct Shake {
    b: [Band; 2],
    quiet: f64,
}
impl Shake {
    fn new() -> Shake {
        Shake { b: Default::default(), quiet: 0.0 }
    }
    /// Skips the tenth of a second after a stick step: that is the tune's lag, not propwash.
    fn push(&mut self, s: &Sim, moving: bool) {
        self.quiet = if moving { 0.12 } else { self.quiet - DT };
        let e = s.error();
        for k in 0..2 {
            self.b[k].push(e[k], self.quiet <= 0.0);
        }
    }
    fn result(&self) -> (f64, f64) {
        ((self.b[0].rms().powi(2) + self.b[1].rms().powi(2)).sqrt(), self.b[0].peak.max(self.b[1].peak))
    }
}

/// Roll upside down with closed throttle, pull the nose through and catch the fall with power.
fn split_s(q: &Params, seed: f32) -> (f64, f64) {
    let mut q = *q;
    q[p::OPT_SEED] = seed;
    let mut s = Sim::new(&q, &Void, vec3(0.0, 200.0, 0.0));
    s.v.hold_velocity(vec3(0.0, 0.0, -8.0));
    s.run(0.3, |_| {});
    let mut a = 0.0;
    s.stick = [1.0, 0.0, 0.0, 0.0];
    while a < 146.0 {
        s.tick(false);
        a += s.rates()[0] * DT;
    }
    s.stick[0] = 0.0;
    s.run(0.35, |_| {});
    // nose towards the ground and on to the horizon, power from the vertical on
    s.stick[1] = -0.62;
    let (mut a, mut shake) = (0.0, Shake::new());
    while a < 165.0 {
        s.tick(false);
        a -= s.rates()[1] * DT;
        if a > 90.0 {
            s.stick[3] = 0.5;
        }
        shake.push(&s, a < 60.0);
    }
    s.stick[1] = 0.0;
    let mut t = 0.0;
    s.run(0.7, |s| {
        t += DT;
        shake.push(s, t < 0.05);
    });
    shake.result()
}

/// Straight up, cut, fall back into the own wake and catch it.
fn drop(q: &Params, seed: f32) -> (f64, f64) {
    let mut q = *q;
    q[p::OPT_SEED] = seed;
    let h = hover(&q);
    let mut s = Sim::new(&q, &Void, vec3(0.0, 100.0, 0.0));
    s.run(0.3, |_| {});
    s.stick[3] = 0.6;
    s.run(0.35, |_| {});
    s.stick[3] = 0.0;
    s.run(2.3, |_| {});
    s.stick[3] = h + 0.2;
    let mut shake = Shake::new();
    s.run(0.8, |s| shake.push(s, false));
    shake.result()
}

#[test]
fn propwash_tells_tunes_apart() {
    let q = reference();
    let mut off = q;
    off[p::OPT_PROPWASH] = 0.0;
    let mean = |f: &dyn Fn(&Params, f32) -> (f64, f64), q: &Params| {
        let all: [(f64, f64); 8] = core::array::from_fn(|i| f(q, i as f32 + 1.0));
        (all.iter().map(|x| x.0).sum::<f64>() / 8.0, all.iter().map(|x| x.1).sum::<f64>() / 8.0)
    };
    for (name, f) in [("split-S pull-out", &split_s as &dyn Fn(&Params, f32) -> (f64, f64)), ("vertical drop", &drop)] {
        let (none, good, bad, bad_off) = (mean(f, &off), mean(f, &q), mean(f, &weak(&q)), mean(f, &weak(&off)));
        println!("{name}: gyro error 10-60 Hz rms / peak in deg/s: propwash off {:.1} / {:.1} (weak tune {:.1} / {:.1}), default tune {:.1} / {:.1}, half D and double filtering {:.1} / {:.1}", none.0, none.1, bad_off.0, bad_off.1, good.0, good.1, bad.0, bad.1);
        assert!(none.1 < 15.0 && bad_off.0 < 5.0, "without propwash the air is clean");
        assert!(good.0 > 2.0 * none.0 && good.0 > 3.0 && good.0 < 14.0 && good.1 < 45.0, "a good tune shivers");
        assert!(bad.0 > 1.4 * good.0 && bad.1 > 25.0 && bad.1 < 120.0, "a bad tune shakes");
    }
}

#[test]
fn throttle_punch() {
    let q = reference();
    let mut s = Sim::new(&q, &Void, vec3(0.0, 50.0, 0.0));
    s.run(0.3, |_| {});
    s.stick[3] = 1.0;
    let (mut e, mut g, mut low, mut amps) = (0.0f64, 0.0f64, 99.0f64, 0.0f64);
    let mut v100 = 0.0;
    let t0 = s.n;
    s.run(1.5, |s| {
        let r = s.error();
        e = e.max(r[0].abs()).max(r[1].abs()).max(r[2].abs());
        g = g.max(s.v.acc()[1] as f64);
        low = low.min(s.v.vbat() as f64);
        amps = amps.max(s.v.ibat() as f64);
        if v100 == 0.0 && s.v.vel().y > 27.78 {
            v100 = (s.n - t0) as f64 * DT;
        }
    });
    println!("punch: up to {g:.1} g, {amps:.0} A, {low:.1} V, worst rate error {e:.1} deg/s, tilt {:.1} deg, 100 km/h straight up after {v100:.2} s, {:.0} km/h after 1.5 s", s.tilt(), s.v.vel().y * 3.6);
    assert!(g > 7.0 && g < 13.0 && low > 15.0 && e < 8.0 && s.tilt() < 1.5);
    assert!(v100 > 0.3 && v100 < 0.8);
}

#[test]
fn full_speed_forward() {
    let q = reference();
    let mut s = Sim::new(&q, &Void, vec3(0.0, 300.0, 0.0));
    s.run(0.2, |_| {});
    let y0 = s.v.pos().y;
    let mut b = [Band::default(), Band::default(), Band::default()];
    let (mut v100, mut top, mut tilt, mut n) = (0.0, 0.0f64, 0.0, 0.0);
    let t0 = s.n;
    s.run(7.0, |s| {
        // the pilot: nose down as far as the height allows
        let t = (s.n - t0) as f64 * DT;
        let v = s.v.vel();
        let want = -(72.0 + 6.0 * v.y + 3.0 * (s.v.pos().y - y0)).clamp(20.0, 85.0);
        s.stick[1] = (0.012 * (s.climb_angle() - want)).clamp(-1.0, 1.0);
        s.stick[3] = 1.0;
        let flat = v.x.hypot(v.z);
        if v100 == 0.0 && flat > 27.78 {
            v100 = t;
        }
        let e = s.error();
        for k in 0..3 {
            b[k].push(e[k], t > 4.0);
        }
        if t > 5.0 {
            top += flat;
            tilt += -s.climb_angle();
            n += 1.0;
        }
    });
    println!("full throttle dash: 0-100 km/h in {v100:.2} s, {:.0} km/h at {:.0} deg nose down, height {:+.1} m, gyro error 10-60 Hz {:.1} / {:.1} / {:.1} deg/s, {:.0} A at {:.1} V", top / n * 3.6, tilt / n, s.v.pos().y - y0, b[0].rms(), b[1].rms(), b[2].rms(), s.v.ibat(), s.v.vbat());
    assert!(v100 > 0.35 && v100 < 1.2);
    assert!(top / n * 3.6 > 160.0 && top / n * 3.6 < 220.0);
    assert!(b.iter().all(|b| b.rms() < 3.0) && (s.v.pos().y - y0).abs() < 15.0);
}

#[test]
fn crash_into_a_wall() {
    let w = Yard { d: 40.0 };
    let q = reference();
    let mut s = Sim::new(&q, &w, vec3(0.0, 6.0, 0.0));
    s.v.teleport(vec3(0.0, 6.0, -30.0), nose_down(45.0), vec3(0.0, 0.0, -25.0));
    let (mut front, mut fastest, mut spin) = (0.0f64, 0.0f64, 0.0f64);
    let (mut hit, mut before, mut after) = (0, 0.0, 0.0);
    s.run(3.0, |s| {
        front = front.min(s.v.pos().z);
        if hit == 0 && state(&s.v)[s::IN_CONTACT] > 0.5 {
            hit = s.n;
        }
        if hit > 0 && s.n == hit + 80 {
            after = s.v.vel().len();
        }
        if hit > 0 {
            fastest = fastest.max(s.v.vel().len());
            spin = spin.max(s.v.rate().len().to_degrees());
        } else {
            before = s.v.vel().len();
        }
        // the pilot needs a third of a second to hit the switch
        if hit > 0 && s.n > hit + 2700 {
            s.arm = false;
            s.stick = [0.0; 4];
        }
    });
    let e = events(&mut s.v);
    let crash = e.iter().find(|e| e[0] as u32 == ev::CRASH).map(|e| e[9]);
    s.run(4.0, |_| {});
    let at = s.v.pos();
    let (mut jitter, mut turn) = (0.0f64, 0.0f64);
    s.run(3.0, |s| {
        jitter = jitter.max(s.v.vel().len());
        turn = turn.max(s.v.rate().len());
    });
    let st = state(&s.v);
    let health: [f32; 4] = core::array::from_fn(|i| st[s::PHEALTH0 + i]);
    println!("wall at {before:.1} m/s: centre stops {:.3} m from the wall, crash {crash:?} m/s, {after:.1} m/s after 10 ms, later up to {spin:.0} deg/s, props {health:.2?}, rests at height {:.3} m, creeps {:.5} m, {jitter:.6} m/s, {turn:.6} rad/s", front + w.d, at.y, (s.v.pos() - at).len());
    assert!(front + w.d > 0.02, "went through the wall");
    assert!(crash.is_some_and(|c| c > 15.0 && c < 45.0) && fastest < 1.05 * before);
    assert!(health.iter().any(|h| *h < 0.3));
    assert!(at.y < 0.12 && jitter < 1e-3 && turn < 1e-2 && (s.v.pos() - at).len() < 1e-3);
}

#[test]
fn sixty_seconds_of_torture() {
    let w = Yard { d: 60.0 };
    for (name, damage, wind) in [("no damage", 0.0, 0.0), ("full damage and a storm", 2.0, 12.0)] {
        let mut q = reference();
        q[p::OPT_DAMAGE] = damage;
        q[p::OPT_BATTERY] = 2.0;
        q[p::ENV_WIND_X] = wind;
        q[p::ENV_TURBULENCE] = if wind > 0.0 { 1.0 } else { 0.2 };
        let mut s = Sim::new(&q, &w, vec3(0.0, 8.0, 0.0));
        let mut rng = Rng::new(99, 5);
        let (mut vmax, mut wmax, mut highest, mut contacts) = (0.0f64, 0.0f64, 0.0f64, 0);
        for k in 0..240 {
            // a new wild stick position four times a second
            let mut r = || rng.range(-1.0, 1.0);
            s.stick = [r(), r(), r(), 0.35 + 0.65 * r()];
            s.run(0.25, |s| {
                let (v, w) = (s.v.vel(), s.v.rate());
                assert!(s.v.pos().is_finite() && v.is_finite() && w.is_finite() && s.v.vbat().is_finite(), "{name}: not a number after {} steps", s.n);
                assert!(s.out.motor.iter().all(|m| (0.0..=1.0).contains(m)));
                let st = state(&s.v);
                assert!(st.iter().all(|x| x.is_finite()));
                vmax = vmax.max(v.len());
                wmax = wmax.max(w.len());
                highest = highest.max(s.v.pos().y);
                contacts += (st[s::IN_CONTACT] > 0.5) as u32;
            });
            // back into the air every three seconds, with some speed towards the wall
            if k % 12 == 11 && k < 239 {
                s.v.teleport(vec3(0.0, 8.0, -30.0), Quat::IDENTITY, vec3(0.0, 0.0, -15.0));
            }
        }
        s.arm = false;
        s.stick = [0.0; 4];
        s.run(12.0, |_| {});
        let at = s.v.pos();
        let (mut jitter, mut turn) = (0.0f64, 0.0f64);
        s.run(3.0, |s| {
            jitter = jitter.max(s.v.vel().len());
            turn = turn.max(s.v.rate().len());
        });
        println!("torture, {name}: up to {vmax:.0} m/s, {:.0} deg/s, {highest:.0} m high, {contacts} steps in contact, rests at {:.3} m, creeps {:.5} m, {jitter:.6} m/s, {turn:.6} rad/s", wmax.to_degrees(), at.y, (s.v.pos() - at).len());
        // nothing here may fly faster than a full throttle dash
        assert!(vmax < 60.0 && highest < 120.0 && contacts > 1000);
        assert!(at.y < 0.2 && jitter < 2e-3 && turn < 2e-2 && (s.v.pos() - at).len() < 2e-3);
    }
}
