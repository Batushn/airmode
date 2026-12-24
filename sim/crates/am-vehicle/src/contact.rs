//! Contacts: the craft is a set of spheres, every touch is an implicit spring-damper with Coulomb friction, solved together by projected Gauss-Seidel.
//!
//! The soft constraint formulation (Catto, GDC 2011) is unconditionally stable, so one set of rules covers a craft resting on its feet and a 40 m/s impact.
//! Everything is solved in the body frame where the inertia is diagonal.
use am_core::*;
use core::f64::consts::PI;

pub const MAX_SPHERES: usize = 23;
const MAX_CONTACTS: usize = 40;
/// Longest list a world may hand back for one sphere without a reallocation.
pub const SCRATCH: usize = 64;

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Part {
    Body,
    Foot(usize),
    /// Edge of the propeller disc, or the guard around it.
    Prop(usize),
}

#[derive(Clone, Copy, Debug)]
pub struct Sphere {
    pub at: Vec3,
    pub r: f64,
    pub part: Part,
    /// Fastest approach of this touch, decays at rest. Sets stiffness and bounce.
    impact: f64,
    touching: bool,
    reported: bool,
    /// Time since the touch began and since the surface was last seen.
    age: f64,
    gap: f64,
    /// Impulse and approach speed of the hit, for the event.
    impulse: f64,
    entry: f64,
    point: Vec3,
    normal: Vec3,
    material: u8,
}

impl Sphere {
    fn release(&mut self) {
        self.impact = 0.0;
        self.touching = false;
        self.reported = false;
        self.age = 0.0;
        self.gap = 0.0;
        self.impulse = 0.0;
        self.entry = 0.0;
    }
}

/// Mass properties and motion in the body frame, changed in place by the solver.
pub struct Body {
    pub mass: f64,
    pub inv_i: Vec3,
    pub v: Vec3,
    pub w: Vec3,
}

#[derive(Clone, Copy, Default)]
struct Row {
    sphere: usize,
    r: Vec3,
    n: Vec3,
    t1: Vec3,
    t2: Vec3,
    /// Angular response I^-1 (r x dir) per unit impulse.
    an: Vec3,
    a1: Vec3,
    a2: Vec3,
    mn: f64,
    m1: f64,
    m2: f64,
    /// Soft constraint factors and velocity bias.
    mass_scale: f64,
    impulse_scale: f64,
    bias: f64,
    mu: f64,
    /// Velocity of the surface in the body frame.
    vs: Vec3,
    ln: f64,
    l1: f64,
    l2: f64,
    material: u8,
    point: Vec3,
    nw: Vec3,
}

/// Finished touch or periodic scrape, turned into an event by the vehicle.
#[derive(Clone, Copy, Debug)]
pub struct Touch {
    pub part: Part,
    pub point: Vec3,
    pub normal: Vec3,
    pub impulse: f64,
    pub speed: f64,
    pub material: u8,
}

pub struct Contacts {
    pub spheres: [Sphere; MAX_SPHERES],
    active: u32,
    tick: u32,
    bound: f64,
    rows: [Row; MAX_CONTACTS],
    n: usize,
    friction: f64,
    restitution: f64,
    scratch: Vec<Contact>,
    scrape_timer: f64,
    /// Results of the last step.
    pub touching: bool,
    /// Normal impulse on each rotor's disc or guard, N s, and its hardness and direction (world).
    pub prop_impulse: [f64; 4],
    pub prop_hit: [Option<(Vec3, Vec3, u8)>; 4],
    pub foot_impulse: [f64; 4],
    pub total_impulse: f64,
    pub worst: Option<(Vec3, Vec3, u8)>,
}

impl Contacts {
    pub fn new(q: &Params) -> Contacts {
        let z = Sphere {
            at: Vec3::ZERO,
            r: 0.01,
            part: Part::Body,
            impact: 0.0,
            touching: false,
            reported: false,
            age: 0.0,
            gap: 0.0,
            impulse: 0.0,
            entry: 0.0,
            point: Vec3::ZERO,
            normal: Vec3::Y,
            material: 0,
        };
        let mut c = Contacts {
            spheres: [z; MAX_SPHERES],
            active: 0,
            tick: 0,
            bound: 0.2,
            rows: [Row::default(); MAX_CONTACTS],
            n: 0,
            friction: 0.55,
            restitution: 0.35,
            scratch: Vec::with_capacity(SCRATCH),
            scrape_timer: 0.0,
            touching: false,
            prop_impulse: [0.0; 4],
            prop_hit: [None; 4],
            foot_impulse: [0.0; 4],
            total_impulse: 0.0,
            worst: None,
        };
        c.apply(q);
        c
    }

    /// Rebuild the hull. Keeps the touch state, so live tuning does not make a resting craft jump.
    pub fn apply(&mut self, q: &Params) {
        let g = |i: usize| q[i] as f64;
        let (hx, hy, hz) = (g(p::COL_HALF_X).max(0.01), g(p::COL_HALF_Y).max(0.004), g(p::COL_HALF_Z).max(0.01));
        let (top, bottom) = (g(p::COL_BODY_TOP).max(0.004), g(p::COL_BODY_BOTTOM).min(-0.002));
        let guards = g(p::COL_GUARDS) > 0.5;
        let rp = 0.5 * g(p::PROP_DIAMETER);
        self.friction = g(p::COL_FRICTION).max(0.0);
        self.restitution = clamp(g(p::COL_RESTITUTION), 0.0, 0.95);
        let mut k = 0;
        let mut put = |at: Vec3, r: f64, part: Part| {
            self.spheres[k].at = at;
            self.spheres[k].r = r;
            self.spheres[k].part = part;
            k += 1;
        };
        // a blade tip is thin, but a sphere needs some depth to survive a 40 m/s hit without passing through a wall
        let rs = clamp(if guards { 0.35 * rp } else { 0.2 * rp }, 0.005, 0.03);
        let rf = clamp(0.35 * (top - bottom) * 0.5, 0.003, 0.02);
        for i in 0..4 {
            let m = vec3(g(p::VEH_M0_X + 3 * i), g(p::VEH_M0_Y + 3 * i), g(p::VEH_M0_Z + 3 * i));
            let out = vec3(m.x, 0.0, m.z).normalized();
            for a in [-1.0f64, 0.0, 1.0] {
                let d = Quat::from_axis_angle(Vec3::Y, a).rotate(out);
                let q = m + d * (rp - rs).max(0.0);
                let (lx, lz) = ((hx - rs).max(0.0), (hz - rs).max(0.0));
                put(vec3(clamp(q.x, -lx, lx), q.y, clamp(q.z, -lz, lz)), rs, Part::Prop(i));
            }
            put(vec3(m.x, bottom + rf, m.z), rf, Part::Foot(i));
        }
        // battery or top plate: four corners so that the craft can lie on its back
        let (bx, bz) = (0.14 * hx, 0.32 * hz);
        let rt = clamp(0.3 * (top - bottom), 0.003, 0.02);
        for (sx, sz) in [(1.0, 1.0), (1.0, -1.0), (-1.0, 1.0), (-1.0, -1.0)] {
            put(vec3(bx * sx, top - rt, bz * sz), rt, Part::Body);
        }
        // camera and tail
        let rc = clamp(0.6 * hy, 0.004, 0.04);
        let mid = 0.5 * (top + bottom);
        put(vec3(0.0, mid, -0.55 * hz), rc.min(0.45 * hz), Part::Body);
        put(vec3(0.0, mid, 0.50 * hz), rc.min(0.45 * hz), Part::Body);
        put(vec3(0.0, mid, 0.0), clamp(0.5 * (top - bottom), 0.004, 0.45 * hx), Part::Body);
        self.bound = self.spheres.iter().map(|s| s.at.len() + s.r).fold(0.0, f64::max);
    }

    pub fn reset(&mut self) {
        for s in self.spheres.iter_mut() {
            s.release();
        }
        self.active = 0;
        self.touching = false;
        self.n = 0;
    }

    /// Finds which spheres may touch something soon. Cheap when nothing is near.
    pub fn broadphase(&mut self, pos: Vec3, att: Quat, speed: f64, dt: f64, world: &dyn CollisionWorld) {
        self.tick = self.tick.wrapping_add(1);
        // every 4 steps; the margin covers the way until the next look, plus objects that move at up to 20 m/s
        if self.tick & 3 != 0 {
            return;
        }
        let margin = (speed + 20.0) * dt * 5.0;
        self.active = 0;
        if !world.near_anything(pos, self.bound + margin) {
            return;
        }
        for (i, s) in self.spheres.iter().enumerate() {
            if world.near_anything(pos + att.rotate(s.at), s.r + margin) {
                self.active |= 1 << i;
            }
        }
    }

    /// Nothing near and no touch left to report.
    pub fn idle(&self) -> bool {
        self.active == 0 && !self.touching && self.spheres.iter().all(|s| !s.touching)
    }

    /// Collects contacts at the current pose and changes the velocities. `prev` is the position one step ago, for the sweep of very fast impacts.
    pub fn solve(&mut self, b: &mut Body, pos: Vec3, att: Quat, dt: f64, world: &dyn CollisionWorld) {
        self.n = 0;
        self.prop_impulse = [0.0; 4];
        self.prop_hit = [None; 4];
        self.foot_impulse = [0.0; 4];
        self.total_impulse = 0.0;
        self.worst = None;
        let mut seen = 0u32;
        if self.active != 0 {
            let travel = b.v.len() * dt;
            let dir = att.rotate(b.v.normalized());
            for i in 0..MAX_SPHERES {
                if self.active & (1 << i) == 0 {
                    continue;
                }
                let (at, r) = (self.spheres[i].at, self.spheres[i].r);
                let c = pos + att.rotate(at);
                self.scratch.clear();
                world.sphere_contacts(c, r, &mut self.scratch);
                // the next step may jump past a thin wall: look ahead along the path
                if travel > 0.35 * r && self.scratch.is_empty() {
                    if let Some(h) = world.raycast(c, dir, travel + r) {
                        let n = if h.normal.dot(dir) > 0.0 { -h.normal } else { h.normal };
                        let gap = h.t * -n.dot(dir) - r;
                        if gap < travel {
                            self.scratch.push(Contact { point: c + dir * h.t, normal: n, depth: -gap.max(0.0), material: h.material, velocity: Vec3::ZERO });
                        }
                    }
                }
                let mut taken = 0;
                for k in 0..self.scratch.len() {
                    let ct = self.scratch[k];
                    if !(ct.normal.is_finite() && ct.point.is_finite() && ct.depth.is_finite()) || self.n >= MAX_CONTACTS || taken >= 4 {
                        continue;
                    }
                    // a flat floor made of many triangles must not count several times
                    let first = self.n - taken;
                    if let Some(old) = self.rows[first..self.n].iter_mut().find(|q| q.nw.dot(ct.normal) > 0.96) {
                        if ct.depth > -old.bias {
                            old.bias = -ct.depth;
                            old.point = ct.point;
                        }
                        continue;
                    }
                    self.rows[self.n] = Row { sphere: i, nw: ct.normal, point: ct.point, bias: -ct.depth, material: ct.material, vs: ct.velocity, ..Row::default() };
                    self.n += 1;
                    taken += 1;
                }
                if taken > 0 {
                    seen |= 1 << i;
                }
            }
        }
        for k in 0..self.n {
            self.prepare(k, b, pos, att, dt);
        }
        for _ in 0..if self.n > 1 { 10 } else { 2 } {
            for k in 0..self.n {
                self.iterate(k, b);
            }
        }
        for k in 0..self.n {
            let q = self.rows[k];
            let s = &mut self.spheres[q.sphere];
            s.impulse += q.ln;
            if q.ln > 0.0 {
                s.point = q.point;
                s.normal = q.nw;
                s.material = q.material;
            }
            self.total_impulse += q.ln;
            if q.ln > 0.0 && self.worst.is_none() {
                self.worst = Some((q.point, q.nw, q.material));
            }
            match s.part {
                Part::Prop(i) => {
                    self.prop_impulse[i] += q.ln;
                    if q.ln > 0.0 {
                        self.prop_hit[i] = Some((q.point, q.nw, q.material));
                    }
                }
                Part::Foot(i) => self.foot_impulse[i] += q.ln,
                Part::Body => {}
            }
        }
        self.touching = self.total_impulse > 0.0;
        for (i, s) in self.spheres.iter_mut().enumerate() {
            if seen & (1 << i) != 0 {
                s.touching = true;
                s.gap = 0.0;
                s.age += dt;
                // forget the impact once it is over, so that resting contacts are fully damped
                s.impact *= 1.0 - (dt * 60.0).min(1.0);
            } else if s.touching {
                s.gap += dt;
            }
        }
    }

    fn prepare(&mut self, k: usize, b: &Body, pos: Vec3, att: Quat, dt: f64) {
        let mut q = self.rows[k];
        let s = &mut self.spheres[q.sphere];
        let depth = -q.bias;
        q.r = att.unrotate(q.point - pos);
        q.n = att.unrotate(q.nw);
        q.vs = att.unrotate(q.vs);
        let v = b.v + b.w.cross(q.r) - q.vs;
        let vn = v.dot(q.n);
        let vt = v - q.n * vn;
        q.t1 = if vt.len2() > 1e-10 { vt.normalized() } else { q.n.cross(if q.n.x.abs() < 0.7 { Vec3::X } else { Vec3::Z }).normalized() };
        q.t2 = q.n.cross(q.t1);
        let im = 1.0 / b.mass;
        let resp = |d: Vec3| {
            let rd = q.r.cross(d);
            let a = rd.mul(b.inv_i);
            (a, 1.0 / (im + rd.dot(a)))
        };
        let (an, mn) = resp(q.n);
        let (a1, m1) = resp(q.t1);
        let (a2, m2) = resp(q.t2);
        q.an = an;
        q.a1 = a1;
        q.a2 = a2;
        q.mn = mn;
        q.m1 = m1;
        q.m2 = m2;
        let surf = &MATERIALS[(q.material as usize).min(MATERIAL_COUNT - 1)];
        q.mu = (self.friction * surf.friction as f64).sqrt();

        let approach = (-vn).max(0.0);
        if approach > s.impact {
            s.impact = approach;
        }
        if !s.reported {
            s.entry = s.entry.max(approach);
        }
        // Stiffness: plastic and carbon ring at a few hundred Hz, soft ground gives way. A fast hit must be stopped within a third of the radius.
        let soft = 0.35 + 0.65 * surf.hardness as f64;
        let w0 = 2.0 * PI * 260.0 * soft;
        let wc = w0.max(s.impact / (0.35 * s.r));
        // Restitution of a damped spring is exp(-pi z / sqrt(1 - z^2)). Slow touches do not bounce; the implicit step adds h w / 2 of damping by itself.
        let e = clamp((self.restitution * surf.restitution as f64).sqrt() * smoothstep(0.15, 0.8, s.impact), 0.02, 0.9);
        let le = -e.ln();
        let z = if e > 0.03 { (le / (PI * PI + le * le).sqrt() - 0.5 * dt * wc).max(0.0) } else { 1.0 };
        let hw = dt * wc;
        let c1 = 2.0 * z + hw;
        let c2 = hw * c1;
        let c3 = 1.0 / (1.0 + c2);
        if depth >= 0.0 {
            // depth beyond half the radius means the sphere is about to be swallowed: stop it hard and push out at a limited speed
            if depth > 0.5 * s.r {
                q.mass_scale = 1.0;
                q.impulse_scale = 0.0;
                q.bias = -((depth - 0.4 * s.r) / (8.0 * dt)).min(1.5);
            } else {
                q.mass_scale = c2 * c3;
                q.impulse_scale = c3;
                q.bias = -(wc / c1) * depth;
            }
        } else {
            // not touching yet: allow exactly the approach that closes the gap
            q.mass_scale = 1.0;
            q.impulse_scale = 0.0;
            q.bias = -depth / dt;
        }
        self.rows[k] = q;
    }

    #[inline]
    fn iterate(&mut self, k: usize, b: &mut Body) {
        let q = &mut self.rows[k];
        let im = 1.0 / b.mass;
        let v = b.v + b.w.cross(q.r) - q.vs;
        // friction first, it uses the normal impulse of the previous sweep
        let lim = q.mu * q.ln;
        let (d1, d2) = (-q.m1 * v.dot(q.t1), -q.m2 * v.dot(q.t2));
        let (mut n1, mut n2) = (q.l1 + d1, q.l2 + d2);
        let l = (n1 * n1 + n2 * n2).sqrt();
        if l > lim {
            let k = if l > 1e-15 { lim / l } else { 0.0 };
            n1 *= k;
            n2 *= k;
        }
        let (d1, d2) = (n1 - q.l1, n2 - q.l2);
        q.l1 = n1;
        q.l2 = n2;
        b.v += (q.t1 * d1 + q.t2 * d2) * im;
        b.w += q.a1 * d1 + q.a2 * d2;

        let vn = (b.v + b.w.cross(q.r) - q.vs).dot(q.n);
        let l = (q.ln - q.mn * q.mass_scale * (vn + q.bias) - q.impulse_scale * q.ln).max(0.0);
        let d = l - q.ln;
        q.ln = l;
        b.v += q.n * (d * im);
        b.w += q.an * d;
    }

    /// Reports finished impacts once, and sliding contacts at 20 Hz.
    pub fn touches(&mut self, b: &Body, dt: f64, sink: &mut dyn FnMut(bool, Touch)) {
        self.scrape_timer -= dt;
        let mut best: Option<Touch> = None;
        for k in 0..self.n {
            let q = &self.rows[k];
            if q.ln <= 0.0 {
                continue;
            }
            let v = b.v + b.w.cross(q.r) - q.vs;
            let slip = (v - q.n * v.dot(q.n)).len();
            if slip > 0.4 && best.is_none_or(|t| t.impulse * t.speed < q.ln * slip) {
                best = Some(Touch { part: self.spheres[q.sphere].part, point: q.point, normal: q.nw, impulse: q.ln, speed: slip, material: q.material });
            }
        }
        if let Some(mut t) = best {
            if self.scrape_timer <= 0.0 {
                self.scrape_timer = 0.05;
                t.impulse /= dt;
                sink(false, t);
            }
        }
        for s in self.spheres.iter_mut() {
            // the first 5 ms hold practically the whole impulse of a hit
            if s.touching && !s.reported && (s.age > 0.005 || s.gap > 0.0) {
                s.reported = true;
                if s.entry > 0.25 && s.impulse > 0.0 {
                    sink(true, Touch { part: s.part, point: s.point, normal: s.normal, impulse: s.impulse, speed: s.entry, material: s.material });
                }
            }
            if s.gap > 0.01 {
                s.release();
            }
        }
    }
}
