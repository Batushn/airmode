//! Path guiding. Indoors most of the light can come from a sun patch on the floor or a window that fills half a percent of what a probe
//! sees, and uniform rays find it a few times or never: neighbouring probes disagree and the walls turn blotchy.
//!
//! So a coarse grid of scouts looks around first and remembers where it is much brighter than average. The probes nearby then aim half of
//! their rays there. Both kinds of rays are weighted with their combined density (multiple importance sampling), so a wrong hint costs a
//! few rays but never changes the result.
use crate::bake::BakeLights;
use crate::trace::{albedo, around, clearance, cosine, directions, lum, mul, random_rotation, Tracer};
use am_core::*;
use core::f64::consts::PI;

/// Rays of one scout and of all scouts of a grid.
const SCOUT_RAYS: usize = 1024;
const ALL_RAYS: usize = 600_000;
const MAX_SCOUTS: usize = 4000;
/// Bright spots kept per scout, and used per probe.
const PER_SCOUT: usize = 6;
const PER_PROBE: usize = 12;
/// How much brighter than its surroundings a spot has to be. Evenly lit scenes, which is most of the outdoors, have none and are not guided.
const CONTRAST: f64 = 2.5;

/// A bright spot as a ball in space.
#[derive(Clone, Copy)]
struct Target {
    at: Vec3,
    radius: f64,
    light: f64,
}

/// A target as seen from somewhere.
#[derive(Clone, Copy)]
struct Cone {
    axis: Vec3,
    /// cos of the half angle, and 1 / solid angle.
    cos: f64,
    density: f64,
    weight: f64,
}
const NO_CONE: Cone = Cone { axis: Vec3::Y, cos: 2.0, density: 0.0, weight: 0.0 };

/// Mixture of cones with weights that sum to one.
pub struct Cones {
    a: [Cone; PER_PROBE],
    n: usize,
}

impl Cones {
    pub fn is_empty(&self) -> bool {
        self.n == 0
    }
    /// Probability per steradian of `sample` returning `d`.
    pub fn pdf(&self, d: Vec3) -> f64 {
        self.a[..self.n].iter().map(|c| if d.dot(c.axis) >= c.cos { c.weight * c.density } else { 0.0 }).sum()
    }
    /// `pick` chooses the cone, u and v the direction in it.
    pub fn sample(&self, pick: f64, u: f64, v: f64) -> Vec3 {
        let mut left = pick;
        let mut cone = self.a[self.n.max(1) - 1];
        for c in &self.a[..self.n] {
            if left < c.weight {
                cone = *c;
                break;
            }
            left -= c.weight;
        }
        around(cone.axis, 1.0 - u * (1.0 - cone.cos), v)
    }
}

/// Bright spots around one probe.
#[derive(Default)]
pub struct Targets {
    a: Vec<Target>,
}

impl Targets {
    pub fn is_empty(&self) -> bool {
        self.a.is_empty()
    }
    /// The targets as cones from `p`, weighted by the light they would send there. With a normal only those above the surface.
    pub fn cones(&self, p: Vec3, normal: Option<Vec3>) -> Cones {
        let mut out = Cones { a: [NO_CONE; PER_PROBE], n: 0 };
        let mut total = 0.0;
        for t in self.a.iter().take(PER_PROBE) {
            let v = t.at - p;
            let d2 = v.len2().max(1e-9);
            let axis = v / d2.sqrt();
            // at most 60 degrees, also from inside the ball
            let cos = (1.0 - (t.radius * t.radius / d2).min(0.75)).sqrt();
            let solid = 2.0 * PI * (1.0 - cos);
            let tilt = normal.map_or(1.0, |n| n.dot(axis));
            if tilt <= 0.0 || solid <= 0.0 {
                continue;
            }
            let weight = t.light * solid * tilt;
            total += weight;
            out.a[out.n] = Cone { axis, cos, density: 1.0 / solid, weight };
            out.n += 1;
        }
        out.a[..out.n].iter_mut().for_each(|c| c.weight /= total);
        out
    }
    /// Direction for the next segment of a diffuse path, and the factor that makes up for not being cosine distributed.
    pub fn scatter(&self, p: Vec3, n: Vec3, u: f64, v: f64, rng: &mut Rng) -> (Vec3, f64) {
        if self.a.is_empty() {
            return (cosine(n, u, v), 1.0);
        }
        let cones = self.cones(p, Some(n));
        if cones.is_empty() {
            return (cosine(n, u, v), 1.0);
        }
        let d = if u < 0.5 { cosine(n, u * 2.0, v) } else { cones.sample(u * 2.0 - 1.0, rng.f64(), v) };
        let want = n.dot(d).max(0.0) / PI;
        (d, want / (0.5 * want + 0.5 * cones.pdf(d)).max(1e-12))
    }
}

/// Scouts of one probe grid, looked up lazily. Every scout depends only on its own index, so the order of the probes does not matter.
pub struct Scouts {
    grid: ([f32; 3], [f32; 3], [u32; 3]),
    lights: BakeLights,
    /// Every how many probes there is a scout, and how many there are per axis.
    step: usize,
    n: [usize; 3],
    found: Vec<Option<Vec<Target>>>,
    dirs: Vec<Vec3>,
    /// Radius of the circle around a ray that holds its share of the sphere, at distance one.
    spread: f64,
}

impl Scouts {
    pub fn new(lights: &BakeLights, min: [f32; 3], cell: [f32; 3], dims: [u32; 3]) -> Scouts {
        let mut step = 2;
        // enough to cover the last probe, so that every probe has a scout on both sides
        let count = |step: usize| dims.map(|d| (d.max(1) as usize - 1).div_ceil(step) + 1);
        while count(step).iter().product::<usize>() > MAX_SCOUTS {
            step += 1;
        }
        let n = count(step);
        let total: usize = n.iter().product();
        let rays = (ALL_RAYS / total).min(SCOUT_RAYS);
        Scouts { grid: (min, cell, dims), lights: lights.clone(), step, n, found: vec![None; total], dirs: directions(rays), spread: (4.0 / rays as f64).sqrt() }
    }
    pub fn fits(&self, lights: &BakeLights, min: [f32; 3], cell: [f32; 3], dims: [u32; 3]) -> bool {
        self.grid == (min, cell, dims) && self.lights == *lights
    }

    /// The most important spots for the probe with grid coordinates `at` and position `p`.
    pub fn targets(&mut self, tracer: &Tracer, at: [usize; 3], p: Vec3) -> Targets {
        // the best ones first
        let mut best: Vec<(f64, Target)> = Vec::with_capacity(PER_PROBE + 1);
        for corner in 0..8 {
            let s: [usize; 3] = core::array::from_fn(|a| (at[a] / self.step + (corner >> a & 1)).min(self.n[a] - 1));
            let index = s[0] + self.n[0] * (s[1] + self.n[1] * s[2]);
            // at the end of the grid two corners are the same scout
            if (0..3).any(|a| corner >> a & 1 == 1 && at[a] / self.step + 1 >= self.n[a]) {
                continue;
            }
            if self.found[index].is_none() {
                self.found[index] = Some(self.scout(tracer, index, s));
            }
            for t in self.found[index].iter().flatten() {
                let d2 = (t.at - p).len2().max(1e-9);
                let light = t.light * (t.radius * t.radius / d2).min(0.75);
                best.insert(best.iter().position(|b| b.0 < light).unwrap_or(best.len()), (light, *t));
                best.truncate(PER_PROBE);
            }
        }
        Targets { a: best.into_iter().map(|(_, t)| t).collect() }
    }

    fn scout(&self, tracer: &Tracer, index: usize, s: [usize; 3]) -> Vec<Target> {
        let (min, cell, _) = self.grid;
        let p = Vec3::from_f32(min) + Vec3::from_f32(cell).mul(vec3(s[0] as f64, s[1] as f64, s[2] as f64) * self.step as f64);
        if !p.is_finite() || tracer.world.ground_height(p.x, p.z).is_some_and(|h| h >= p.y) {
            return Vec::new();
        }
        let mut rng = Rng::new(index as u64, 0x5343_4f55);
        let q = random_rotation(&mut rng);
        // direction, distance (none for the sky), luminance
        let seen: Vec<(Vec3, f64, f64)> = self
            .dirs
            .iter()
            .map(|d| {
                let d = q.rotate(*d);
                match tracer.walk(p, d, &mut rng) {
                    None => (d, f64::INFINITY, lum(tracer.sky(d))),
                    Some(s) => (d, s.t, lum(mul(albedo(s.material), tracer.direct(s.p + s.n * clearance(s.p), s.n, rng.f64())))),
                }
            })
            .collect();
        let mean = seen.iter().map(|s| s.2).sum::<f64>() / seen.len() as f64;
        // Bright rays as points in space. Something bright far behind its neighbours is seen through an opening. From another place it would
        // show up in the direction of that opening, so aim there.
        let near = 1.0 - 2.0 * self.spread * self.spread;
        let mut spots: Vec<Target> = seen
            .iter()
            .filter(|s| s.2 > CONTRAST * mean)
            .map(|(d, t, light)| {
                let frame = seen.iter().filter(|s| s.0.dot(*d) > near).fold(f64::INFINITY, |a, s| a.min(s.1));
                let t = if frame < 0.6 * t { frame } else { *t }.min(1e4);
                Target { at: p + *d * t, radius: 1.2 * self.spread * t, light: *light }
            })
            .collect();
        // Join what belongs together, so that a few balls cover all of a sun patch or window.
        let mut out: Vec<Target> = Vec::new();
        while out.len() < PER_SCOUT {
            let Some(seed) = spots.iter().max_by(|a, b| a.light.total_cmp(&b.light)).map(|s| s.at) else { break };
            let reach = 0.35 * (seed - p).len();
            let (mut c, mut light, mut count) = (Vec3::ZERO, 0.0, 0.0);
            for s in spots.iter().filter(|s| (s.at - seed).len() <= reach) {
                c += s.at;
                light += s.light;
                count += 1.0;
            }
            let c = c / count;
            let mut radius = 0.0f64;
            spots.retain(|s| {
                let mine = (s.at - seed).len() <= reach;
                if mine {
                    radius = radius.max((s.at - c).len() + s.radius);
                }
                !mine
            });
            out.push(Target { at: c, radius, light: light / count });
        }
        out
    }
}
