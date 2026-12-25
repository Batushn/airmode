//! Static and moving collision geometry, ray casts and the irradiance probe baker.
//! The public API below is a contract used by am-wasm. Keep the signatures.
//!
//! * [`World`] holds the terrain heightfield ([`height`], solid from above), one BVH for all static triangles ([`bvh`], two-sided)
//!   and a small BVH per moving object in its local frame.
//! * Sphere queries return at most [`MAX_CONTACTS`] contacts without the ghost bumps of internal edges ([`contacts`]).
//! * [`bake_probes`] and [`fix_invalid`] produce the bounce light volume ([`bake`], [`trace`], [`guide`], [`shield`], [`fix`]).
// `!(x > 0.0)` is on purpose: it is also true for NaN
#![allow(clippy::neg_cmp_op_on_partial_ord)]
use am_core::*;
use core::cell::{Cell, RefCell};

mod bake;
mod bvh;
mod contacts;
mod fix;
mod guide;
mod height;
mod shield;
mod simd;
mod trace;

pub use bake::{bake_probes, BakeLights};
pub use contacts::MAX_CONTACTS;
pub use fix::fix_invalid;

use bvh::{Bvh, Local, Prim, RayQ, Tri4};
use contacts::{Candidate, Gather, STATIC};
use height::Height;

/// Longest ray that is ever traced, metres. Keeps the f32 kernels away from infinity.
const FAR: f64 = 1e7;
/// How far ahead `near_anything` looks when it measures. Farther than this is simply "far".
const HORIZON: f64 = 25.0;
/// Triangles are only copied aside for queries about the size of a craft, a larger region would hold too many.
const LOCAL_RADIUS: f64 = 1.0;
/// Longest extrapolation of a moving object after its last pose update, seconds.
const MAX_AHEAD: f64 = 0.05;

/// Triangles plus their acceleration structure. After `commit` they only live in the tree.
#[derive(Default)]
struct Mesh {
    /// Added since the last commit, one list per call: joining them early would copy a big map again and again.
    fresh: Vec<Vec<Prim>>,
    bvh: Bvh,
}

impl Mesh {
    /// Skips triangles that are broken (bad index, not finite, off the scale) or have no area. The latter would only add degenerate normals.
    fn add(&mut self, verts: &[f32], idx: &[u32], material: u8) {
        let material = if (material as usize) < MATERIAL_COUNT { material } else { 0 };
        let mut list = Vec::with_capacity(idx.len() / 3);
        for t in idx.chunks_exact(3) {
            let corner = |i: usize| {
                let k = (t[i] as usize).checked_mul(3)?;
                let v = verts.get(k..k.checked_add(3)?)?;
                v.iter().all(|v| v.abs() < FAR as f32).then_some([v[0], v[1], v[2]])
            };
            let (Some(a), Some(b), Some(c)) = (corner(0), corner(1), corner(2)) else { continue };
            let [pa, pb, pc] = [a, b, c].map(Vec3::from_f32);
            let (e1, e2) = (pb - pa, pc - pa);
            // Corners on one line as far as f64 can tell. Thin triangles stay: without them rays would find the crack.
            let long = e1.len2().max(e2.len2()).max((pc - pb).len2());
            if e1.cross(e2).len2() > long * long * 1e-26 && long > 1e-16 {
                list.push(Prim::new(a, b, c, material));
            }
        }
        if !list.is_empty() {
            self.fresh.push(list);
        }
    }
    fn dirty(&self) -> bool {
        !self.fresh.is_empty()
    }
    fn len(&self) -> usize {
        self.bvh.len() + self.fresh.iter().map(Vec::len).sum::<usize>()
    }
    fn commit(&mut self) {
        if !self.dirty() {
            return;
        }
        let mut lists = core::mem::take(&mut self.fresh);
        let all = if lists.len() == 1 && self.bvh.is_empty() {
            lists.pop().unwrap_or_default()
        } else {
            let mut all = Vec::with_capacity(self.bvh.len() + lists.iter().map(Vec::len).sum::<usize>());
            all.extend(self.bvh.prims());
            self.bvh = Bvh::default();
            for list in lists {
                all.extend(list);
            }
            all
        };
        self.bvh = bvh::build(all);
    }
    /// Closest hit in the frame of the mesh. The normal is the geometric one (winding), not flipped.
    fn ray(&self, o: Vec3, d: Vec3, max_t: f64) -> Option<(f64, Vec3, u8)> {
        let hit = self.bvh.closest(&RayQ::new(o, d), max_t)?;
        Some((hit.t, self.bvh.tri(hit.tri).normal().normalized(), self.bvh.material(hit.tri)))
    }
}

/// Exact contact of a sphere with one lane of a packet: `f(point, normal, depth, material)`.
#[inline(always)]
fn touch(c: Vec3, r: f64, mut f: impl FnMut(Vec3, Vec3, f64, u8)) -> impl FnMut(&Tri4, usize, u8) {
    move |packet, lane, material| {
        let t = packet.tri(lane);
        let q = t.closest(c);
        let v = c - q;
        let d2 = v.len2();
        if d2 < r * r {
            let d = d2.sqrt();
            // dead centre on the surface there is no direction to the centre, any side is as good as the other
            let n = if d > 1e-9 { v / d } else { t.normal().normalized() };
            f(q, n, r - d, material);
        }
    }
}

/// Pose of a moving object at one instant.
#[derive(Clone, Copy, Default)]
struct Pose {
    time: f64,
    pos: Vec3,
    rot: Quat,
    /// Centre of the bounding sphere, world.
    center: Vec3,
}

struct Moving {
    id: u32,
    mesh: Mesh,
    /// Bounding sphere in the local frame.
    center: Vec3,
    radius: f64,
    /// Last pose from `set_dynamic` and the one extrapolated to the current time.
    set: Pose,
    now: Cell<Pose>,
    vel: Vec3,
    ang: Vec3,
}

impl Moving {
    #[inline]
    fn pose(&self, time: f64) -> Pose {
        let p = self.now.get();
        if p.time == time {
            return p;
        }
        let dt = (time - self.set.time).clamp(0.0, MAX_AHEAD);
        let pos = self.set.pos + self.vel * dt;
        let w = self.ang.len();
        let rot = if w * dt > 1e-9 { Quat::from_axis_angle(self.ang, w * dt).mul(self.set.rot).normalized() } else { self.set.rot };
        let p = Pose { time, pos, rot, center: pos + rot.rotate(self.center) };
        self.now.set(p);
        p
    }
    /// Upper bound of the speed of any point of the object.
    fn top_speed(&self) -> f64 {
        self.vel.len() + self.ang.len() * (self.center.len() + self.radius)
    }
}

/// Result of the last distance measurement, reused until the query point has moved too far for it to say anything.
#[derive(Clone, Copy)]
struct Near {
    at: Vec3,
    /// Nothing is closer to `at` than this.
    d: f64,
    /// `d` is the distance to something, not just a lower bound.
    exact: bool,
    /// Radius of the query that measured it.
    r: f64,
    time: f64,
}
impl Default for Near {
    fn default() -> Self {
        Near { at: Vec3::ZERO, d: f64::NEG_INFINITY, exact: false, r: 0.0, time: 0.0 }
    }
}

#[derive(Default)]
pub struct World {
    fixed: Mesh,
    ground: Option<Height>,
    moving: Vec<Moving>,
    time: f64,
    top_speed: f64,
    near_fixed: Cell<Near>,
    near_ground: Cell<Near>,
    near_moving: Cell<Near>,
    /// Static triangles around the craft, refreshed by `near_anything`.
    local: RefCell<Local>,
    /// Where the probe baker found light, kept from one chunk of probes to the next.
    scouts: Cell<Option<Box<guide::Scouts>>>,
}

impl World {
    pub fn new() -> Self {
        World::default()
    }
    pub fn clear(&mut self) {
        *self = World::default();
    }
    /// Triangle soup in world space: xyz triplets and triangle indices.
    pub fn add_triangles(&mut self, verts: &[f32], idx: &[u32], material: u8) {
        self.fixed.add(verts, idx, material);
    }
    /// Regular grid, row major along X then Z: `h[iz * nx + ix]`, covering `size_x` x `size_z` metres from corner (x0, z0).
    /// `materials` is empty or one id per sample.
    /// Cells are split along the diagonal from (ix, iz) to (ix+1, iz+1). Below the surface is solid ground.
    #[allow(clippy::too_many_arguments)]
    pub fn set_heightfield(&mut self, h: &[f32], materials: &[u8], nx: usize, nz: usize, x0: f32, z0: f32, size_x: f32, size_z: f32) {
        self.ground = Height::new(h, materials, nx, nz, x0, z0, size_x, size_z);
        self.scouts.set(None);
        self.near_ground.set(Near::default());
    }
    /// Geometry of a moving object in its local frame. Several calls with the same id add up.
    pub fn add_dynamic(&mut self, id: u32, verts: &[f32], idx: &[u32], material: u8) {
        let i = self.moving.iter().position(|m| m.id == id).unwrap_or_else(|| {
            let pose = Pose { time: self.time, ..Default::default() };
            self.moving.push(Moving { id, mesh: Mesh::default(), center: Vec3::ZERO, radius: 0.0, set: pose, now: Cell::new(pose), vel: Vec3::ZERO, ang: Vec3::ZERO });
            self.moving.len() - 1
        });
        self.moving[i].mesh.add(verts, idx, material);
    }
    /// Pose of a moving object. Cheap, called every frame. `ang_vel` in rad/s, world frame, `vel` is the velocity of the local origin.
    pub fn set_dynamic(&mut self, id: u32, pos: Vec3, rot: Quat, vel: Vec3, ang_vel: Vec3) {
        if !(pos.is_finite() && vel.is_finite() && ang_vel.is_finite()) {
            return;
        }
        let time = self.time;
        if let Some(m) = self.moving.iter_mut().find(|m| m.id == id) {
            let rot = rot.normalized();
            m.set = Pose { time, pos, rot, center: pos + rot.rotate(m.center) };
            m.now.set(m.set);
            m.vel = vel;
            m.ang = ang_vel;
            self.top_speed = self.moving.iter().fold(0.0, |a, m| a.max(m.top_speed()));
            self.near_moving.set(Near::default());
        }
    }
    /// Lets the moving objects glide on between two `set_dynamic` calls (constant velocity, at most 50 ms). Optional: without it they
    /// jump once per frame. Costs one addition, poses are only evaluated for objects a query comes close to.
    pub fn advance(&mut self, dt: f64) {
        if dt > 0.0 && dt.is_finite() {
            self.time += dt;
        }
    }
    /// Build acceleration structures. Call after all geometry was added.
    pub fn commit(&mut self) {
        self.fixed.commit();
        for m in self.moving.iter_mut().filter(|m| m.mesh.dirty()) {
            m.mesh.commit();
            let corners = || m.mesh.bvh.prims().flat_map(|p| p.corners()).map(Vec3::from_f32);
            let (mut lo, mut hi) = (Vec3::from_f32([f32::MAX; 3]), Vec3::from_f32([f32::MIN; 3]));
            for p in corners() {
                lo = vec3(lo.x.min(p.x), lo.y.min(p.y), lo.z.min(p.z));
                hi = vec3(hi.x.max(p.x), hi.y.max(p.y), hi.z.max(p.z));
            }
            m.center = (lo + hi) * 0.5;
            m.radius = corners().fold(0.0f64, |r, p| r.max((p - m.center).len())) + 1e-6;
            m.set.center = m.set.pos + m.set.rot.rotate(m.center);
            m.set.time = self.time;
            m.now.set(m.set);
        }
        self.top_speed = self.moving.iter().fold(0.0, |a, m| a.max(m.top_speed()));
        self.near_fixed.set(Near::default());
        self.near_moving.set(Near::default());
        *self.local.get_mut() = Local::default();
        self.scouts.set(None);
    }
    /// Triangles in the meshes, static and moving, without the terrain.
    pub fn triangle_count(&self) -> usize {
        self.fixed.len() + self.moving.iter().map(|m| m.mesh.len()).sum::<usize>()
    }
    /// Height of the terrain, None outside of it or without one.
    pub fn ground_height(&self, x: f64, z: f64) -> Option<f64> {
        self.ground.as_ref()?.height(x, z)
    }

    /// True unless the cached measurement rules out anything within `r` of `c`.
    #[inline(always)]
    fn maybe(&self, cache: &Cell<Near>, c: Vec3, r: f64, speed: f64) -> bool {
        let n = cache.get();
        let slack = n.d - r - speed * (self.time - n.time);
        slack <= 0.0 || (c - n.at).len2() >= slack * slack
    }
    /// `near_anything` for one kind of geometry. `measure(cap)` returns the distance if it is below `cap`: (distance or lower bound, exact).
    #[inline(always)]
    fn near(&self, cache: &Cell<Near>, c: Vec3, r: f64, speed: f64, measure: impl FnOnce(f64) -> (f64, bool)) -> bool {
        if !self.maybe(cache, c, r, speed) {
            return false;
        }
        let n = cache.get();
        let moved = (c - n.at).len() + speed * (self.time - n.time);
        // Still inside for sure, or so close to the threshold that measuring again at every step would cost more than a false alarm.
        if n.exact && (n.d + moved < r || moved < 0.1 * r) {
            return true;
        }
        // The vehicle asks for the whole craft first and then for each of its parts. The parts must not push the craft out of the memory.
        let part = r < 0.5 * n.r && moved < n.r;
        let (d, exact) = measure(if part { r * 1.001 + 1e-6 } else { r + HORIZON });
        if !part {
            cache.set(Near { at: c, d, exact, r, time: self.time });
        }
        d <= r
    }
    fn near_fixed(&self, c: Vec3, r: f64) -> bool {
        if self.fixed.bvh.is_empty() || !self.maybe(&self.near_fixed, c, r, 0.0) {
            return false;
        }
        if let Some(near) = self.local.try_borrow().ok().and_then(|l| l.near(c, r)) {
            return near;
        }
        let near = self.near(&self.near_fixed, c, r, 0.0, |cap| {
            let d = self.fixed.bvh.distance(c, cap);
            (d, d < cap)
        });
        if near && r < LOCAL_RADIUS {
            if let Ok(mut l) = self.local.try_borrow_mut() {
                // half a radius of room: hundreds of steps when sliding along, a few dozen at racing speed
                if !l.covers(c, r) {
                    l.collect(&self.fixed.bvh, c, r * 1.5);
                }
            }
        }
        near
    }
    /// Is anything that does not move within `r` of `c`? Always measured, without the memory of `near_anything`.
    fn near_static(&self, c: Vec3, r: f64) -> bool {
        self.fixed.bvh.distance(c, r) < r || self.ground.as_ref().is_some_and(|h| h.distance(c, r).0 < r)
    }
    fn moving_distance(&self, c: Vec3, cap: f64) -> f64 {
        let mut best = cap;
        for m in &self.moving {
            let p = m.pose(self.time);
            if !m.mesh.bvh.is_empty() && (c - p.center).len() - m.radius < best {
                best = best.min(m.mesh.bvh.distance(p.rot.unrotate(c - p.pos), best));
            }
        }
        best
    }
}

impl CollisionWorld for World {
    fn sphere_contacts(&self, c: Vec3, r: f64, out: &mut Vec<Contact>) {
        if !(r > 0.0 && r < FAR && c.is_finite()) {
            return;
        }
        let mut g = Gather::new();
        if self.maybe(&self.near_fixed, c, r, 0.0) {
            let mut hit = touch(c, r, |point, normal, depth, material| g.add(Candidate { point, normal, depth, material, body: STATIC }));
            if !self.local.try_borrow().is_ok_and(|l| l.overlap(c, r, &mut hit)) {
                self.fixed.bvh.overlap(c, r, hit);
            }
        }
        if let Some(h) = &self.ground {
            h.sphere(c, r, |point, normal, depth, material| g.add(Candidate { point, normal, depth, material, body: STATIC }));
        }
        if !self.moving.is_empty() && self.maybe(&self.near_moving, c, r, self.top_speed) {
            for (i, m) in self.moving.iter().enumerate() {
                let p = m.pose(self.time);
                let reach = m.radius + r;
                if (c - p.center).len2() < reach * reach {
                    let c = p.rot.unrotate(c - p.pos);
                    let add = |q, n, depth, material| g.add(Candidate { point: p.pos + p.rot.rotate(q), normal: p.rot.rotate(n), depth, material, body: i as u32 });
                    m.mesh.bvh.overlap(c, r, touch(c, r, add));
                }
            }
        }
        g.finish(
            c,
            r,
            |body, at| match self.moving.get(body as usize) {
                Some(m) => m.vel + m.ang.cross(at - m.pose(self.time).pos),
                None => Vec3::ZERO,
            },
            out,
        );
    }

    /// The normal faces the origin of the ray, whatever the winding.
    fn raycast(&self, o: Vec3, d: Vec3, max_t: f64) -> Option<RayHit> {
        if !(o.is_finite() && d.is_finite() && d.len2() > 0.0 && max_t >= 0.0) {
            return None;
        }
        let mut t = max_t.min(FAR);
        let mut best: Option<(Vec3, u8)> = None;
        if let Some(h) = self.ground.as_ref().and_then(|h| h.raycast(o, d, t)) {
            t = h.t;
            best = Some((h.normal, h.material));
        }
        if let Some((k, n, m)) = self.fixed.ray(o, d, t) {
            t = k;
            best = Some((n, m));
        }
        for m in &self.moving {
            let p = m.pose(self.time);
            // distance of the bounding sphere from the line
            let v = p.center - o;
            let k = (v.dot(d) / d.len2()).clamp(0.0, t);
            if (v - d * k).len2() > m.radius * m.radius {
                continue;
            }
            if let Some((k, n, mat)) = m.mesh.ray(p.rot.unrotate(o - p.pos), p.rot.unrotate(d), t) {
                t = k;
                best = Some((p.rot.rotate(n), mat));
            }
        }
        best.map(|(n, material)| RayHit { t, normal: if n.dot(d) > 0.0 { -n } else { n }, material })
    }

    /// Remembers the distance to the nearest geometry and answers from memory until the craft could have covered it, so open-air flight
    /// costs three subtractions per call. May say `true` a little early (about a tenth of `r`), never `false` too long.
    fn near_anything(&self, c: Vec3, r: f64) -> bool {
        if !(c.is_finite() && r >= 0.0 && r < FAR) {
            return false;
        }
        // No short circuit: sphere_contacts skips whatever these measurements rule out, so each of them has to be up to date.
        let fixed = self.near_fixed(c, r);
        let ground = self.ground.as_ref().is_some_and(|h| self.near(&self.near_ground, c, r, 0.0, |cap| h.distance(c, cap.min(r * 1.5 + 0.1))));
        let moving = !self.moving.is_empty()
            && self.near(&self.near_moving, c, r, self.top_speed, |cap| {
                let d = self.moving_distance(c, cap);
                (d, d < cap)
            });
        fixed | ground | moving
    }
}
