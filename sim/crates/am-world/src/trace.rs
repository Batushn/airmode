//! Light transport for the probe baker: rays, direct light and diffuse paths.
use crate::guide::Targets;
use crate::{bake::BakeLights, bvh::RayQ, World, FAR};
use am_core::*;
use core::f64::consts::PI;

/// Light sources have a size: closer than this the inverse square law stops, and geometry this close to a light (its own housing) does not shade it.
pub const LIGHT_RADIUS: f64 = 0.3;
/// Shadow rays per hit when many lights reach it, picked in proportion to their unshadowed contribution.
const LIGHT_SAMPLES: usize = 3;
pub const MAX_BOUNCES: usize = 4;
/// Random dimensions per bounce: two for the direction, one for the light choice.
const DIMS: usize = 3;
/// Steps of the 12-dimensional Kronecker sequence (powers of the root of x^13 = x + 1), well stratified in every pair of dimensions.
const KRONECKER: [f64; MAX_BOUNCES * DIMS] = [
    0.9460285282856136, 0.8949699763302439, 0.846667129567511, 0.8009712585325574, 0.7577416609086308, 0.7168452282900885, 0.678156036327837, 0.6415549569952288, 0.6069292917805363, 0.5741724246765705,
    0.5431834938989583, 0.5138670813222691,
];
/// Random offsets of that sequence for one batch of paths.
pub type Shift = [f64; MAX_BOUNCES * DIMS];

/// Share of light that goes straight through a surface. Window glass, and canopies that are modelled as closed blobs.
fn transmission(material: u8) -> f64 {
    match material {
        mat::GLASS => 0.92,
        mat::FOLIAGE => 0.3,
        _ => 0.0,
    }
}
pub fn albedo(material: u8) -> Rgb {
    MATERIALS[(material as usize).min(MATERIAL_COUNT - 1)].albedo.map(|v| v as f64)
}

pub type Rgb = [f64; 3];
pub fn mul(a: Rgb, b: Rgb) -> Rgb {
    [a[0] * b[0], a[1] * b[1], a[2] * b[2]]
}
/// a += b * k
pub fn mad(a: &mut Rgb, b: Rgb, k: f64) {
    for i in 0..3 {
        a[i] += b[i] * k;
    }
}
pub fn lum(c: Rgb) -> f64 {
    0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}

pub struct Light {
    pub pos: Vec3,
    pub color: Rgb,
    pub range: f64,
    pub bounce_only: bool,
    /// Axis, cos of the outer and of the inner cone angle.
    cone: Option<(Vec3, f64, f64)>,
}

impl Light {
    /// Decodes `BakeLights::points`.
    fn list(records: &[[f32; 7]]) -> Vec<Light> {
        let mut out: Vec<Light> = Vec::new();
        for r in records {
            if r.iter().any(|v| !v.is_finite()) {
                continue;
            }
            let pos = Vec3::from_f32([r[0], r[1], r[2]]);
            if r[6] == 0.0 {
                if let Some(l) = out.last_mut() {
                    l.cone = Some((pos.normalized(), r[3] as f64, (r[4] as f64).max(r[3] as f64 + 1e-4)));
                }
            } else {
                out.push(Light { pos, color: [r[3], r[4], r[5]].map(|v| v.max(0.0) as f64), range: r[6].abs() as f64, bounce_only: r[6] < 0.0, cone: None });
            }
        }
        out
    }
    /// Direction to the light, distance and the factor on `color` for a surface facing it. None when out of reach.
    pub fn reach(&self, p: Vec3, min_dist: f64) -> Option<(Vec3, f64, f64)> {
        let v = self.pos - p;
        let d = v.len();
        if d >= self.range || d < 1e-6 {
            return None;
        }
        let dir = v / d;
        let window = 1.0 - (d / self.range).powi(4);
        let mut k = window * window / (d * d).max(min_dist * min_dist);
        if let Some((axis, outer, inner)) = self.cone {
            // same edge as the light loop of the renderer
            let q = clamp((-axis.dot(dir) - outer) / (inner - outer), 0.0, 1.0);
            k *= q * q;
        }
        (k > 0.0).then_some((dir, d, k))
    }
}

/// Where a path met the world.
#[derive(Clone, Copy)]
pub struct Surface {
    pub p: Vec3,
    /// Faces the side the ray came from.
    pub n: Vec3,
    pub t: f64,
    pub front: bool,
    pub material: u8,
}

/// Stands in for all bounces after the last traced one. In a white room they carry half of the light, so they cannot be dropped.
/// A path that ends on a surface looking at another surface receives the average brightness of the surfaces where paths of this probe
/// end, with the light that keeps bouncing summed up as a geometric series.
#[derive(Default)]
pub struct Rest {
    light: Rgb,
    albedo: Rgb,
    weight: f64,
}
impl Rest {
    /// `closed`: share of the surroundings that is surfaces rather than sky.
    pub fn radiance(&self, closed: f64) -> Rgb {
        if !(self.weight > 0.0) {
            return [0.0; 3];
        }
        core::array::from_fn(|c| {
            let a = (self.albedo[c] / self.weight).min(0.9);
            a * self.light[c] / self.weight / (1.0 - a * closed)
        })
    }
}

pub struct Tracer<'a> {
    pub world: &'a World,
    sun_dir: Vec3,
    pub sun: Rgb,
    /// SH coefficients with the basis constants multiplied in.
    pub sky: [Rgb; 9],
    pub lights: Vec<Light>,
    pub bounces: usize,
}

impl<'a> Tracer<'a> {
    pub fn new(world: &'a World, l: &BakeLights, bounces: u32) -> Tracer<'a> {
        const K: [f64; 9] = [0.28209479, 0.48860251, 0.48860251, 0.48860251, 1.09254843, 1.09254843, 0.31539157, 1.09254843, 0.54627422];
        let clean = |v: f32| if v.is_finite() { v as f64 } else { 0.0 };
        let mut sky = [[0.0; 3]; 9];
        for (i, c) in sky.iter_mut().enumerate() {
            *c = l.sky_sh[i].map(|v| clean(v) * K[i]);
        }
        Tracer {
            world,
            sun_dir: if l.sun_dir.is_finite() { l.sun_dir.normalized() } else { Vec3::Y },
            sun: l.sun_color.map(|v| clean(v).max(0.0)),
            sky,
            lights: Light::list(&l.points),
            bounces: (bounces as usize).clamp(1, MAX_BOUNCES),
        }
    }

    pub fn sky(&self, d: Vec3) -> Rgb {
        let b = [1.0, d.y, d.z, d.x, d.x * d.y, d.y * d.z, 3.0 * d.z * d.z - 1.0, d.x * d.z, d.x * d.x - d.y * d.y];
        let mut c = [0.0; 3];
        for (s, b) in self.sky.iter().zip(b) {
            mad(&mut c, *s, b);
        }
        c.map(|v| v.max(0.0))
    }

    /// First surface within `max`.
    pub fn trace(&self, o: Vec3, d: Vec3, max: f64) -> Option<Surface> {
        let mut t = max;
        let mut hit = None;
        if let Some(h) = self.world.ground.as_ref().and_then(|g| g.raycast(o, d, t)) {
            t = h.t;
            hit = Some((h.normal, h.material));
        }
        if let Some((k, n, m)) = self.world.fixed.ray(o, d, t) {
            t = k;
            hit = Some((n, m));
        }
        hit.map(|(n, material)| {
            let front = n.dot(d) < 0.0;
            Surface { p: o + d * t, n: if front { n } else { -n }, t, front, material }
        })
    }

    /// Next surface that does not let the light through.
    pub fn walk(&self, mut o: Vec3, d: Vec3, rng: &mut Rng) -> Option<Surface> {
        let mut done = 0.0;
        for _ in 0..16 {
            let mut s = self.trace(o, d, FAR)?;
            s.t += done;
            let k = transmission(s.material);
            if k == 0.0 || rng.f64() >= k {
                return Some(s);
            }
            done = s.t;
            o = s.p + d * clearance(s.p);
        }
        None
    }

    /// Share of light that gets from `o` to `o + d * dist`.
    pub fn visible(&self, o: Vec3, d: Vec3, dist: f64) -> f64 {
        if dist <= 0.0 {
            return 1.0;
        }
        if self.world.ground.as_ref().is_some_and(|g| g.raycast(o, d, dist).is_some()) {
            return 0.0;
        }
        let mesh = &self.world.fixed.bvh;
        let mut through = 1.0;
        let blocked = mesh.any(&RayQ::new(o, d), dist, |tri| {
            through *= transmission(mesh.material(tri));
            through == 0.0
        });
        if blocked {
            0.0
        } else {
            through
        }
    }

    /// Irradiance / pi of a surface from the sun and the point lights. `u` picks among many lights.
    pub fn direct(&self, o: Vec3, n: Vec3, u: f64) -> Rgb {
        let mut e = [0.0; 3];
        let cos = n.dot(self.sun_dir);
        if cos > 0.0 && lum(self.sun) > 0.0 {
            mad(&mut e, self.sun, cos / PI * self.visible(o, self.sun_dir, FAR));
        }
        let power = |l: &Light| {
            let (dir, d, k) = l.reach(o, LIGHT_RADIUS)?;
            let k = k * n.dot(dir);
            (k > 0.0).then_some((dir, d, k, k * lum(l.color)))
        };
        let (mut total, mut reached) = (0.0, 0);
        for (.., w) in self.lights.iter().filter_map(power) {
            total += w;
            reached += 1;
        }
        if !(total > 0.0) {
            return e;
        }
        let all = reached <= LIGHT_SAMPLES;
        let step = total / LIGHT_SAMPLES as f64;
        let (mut next, mut sum) = (u * step, 0.0);
        for l in &self.lights {
            let Some((dir, d, k, w)) = power(l) else { continue };
            sum += w;
            let mut weight = if all { 1.0 } else { 0.0 };
            while !all && next < sum {
                weight += step / w;
                next += step;
            }
            if weight > 0.0 {
                mad(&mut e, l.color, weight * k / PI * self.visible(o, dir, d - LIGHT_RADIUS));
            }
        }
        e
    }

    /// Radiance leaving `s` towards the probe, and the throughput left over for `rest` when the path is cut off.
    /// `i` is the number of the path in its batch and `weight` its share of the result.
    #[allow(clippy::too_many_arguments)]
    pub fn bounce(&self, mut s: Surface, i: usize, mut weight: f64, shift: &Shift, targets: &Targets, rest: &mut Rest, rng: &mut Rng) -> (Rgb, Rgb) {
        let mut sum = [0.0; 3];
        let mut through = [1.0; 3];
        for b in 0..self.bounces {
            let u = |k: usize| (shift[b * DIMS + k] + i as f64 * KRONECKER[b * DIMS + k]).fract();
            let albedo = albedo(s.material);
            let o = s.p + s.n * clearance(s.p);
            let e = self.direct(o, s.n, u(2));
            through = mul(through, albedo);
            mad(&mut sum, mul(through, e), 1.0);
            let (d, k) = targets.scatter(o, s.n, u(0), u(1), rng);
            if k <= 0.0 {
                break;
            }
            through = through.map(|v| v * k);
            weight *= k;
            if b + 1 < self.bounces {
                match self.walk(o, d, rng) {
                    Some(next) => s = next,
                    None => {
                        mad(&mut sum, mul(through, self.sky(d)), 1.0);
                        break;
                    }
                }
                continue;
            }
            // the last surface still sees the sky, everything else it sees is left to `Rest`
            let open = self.visible(o, d, FAR);
            if open > 0.0 {
                mad(&mut sum, mul(through, self.sky(d)), open);
            }
            mad(&mut rest.light, e, weight);
            mad(&mut rest.albedo, albedo, weight);
            rest.weight += weight;
            return (sum, through.map(|v| v * (1.0 - open)));
        }
        (sum, [0.0; 3])
    }
}

/// Offset that gets a ray off the surface it starts on: well above the f32 rounding of the vertices, well below the thickness of anything.
pub fn clearance(p: Vec3) -> f64 {
    1e-3 + 1e-6 * p.x.abs().max(p.y.abs()).max(p.z.abs())
}

/// Direction with the polar angle given by its cosine and the azimuth `v` (0..1) around the unit vector `n` (basis: Duff et al. 2017).
pub fn around(n: Vec3, cos: f64, v: f64) -> Vec3 {
    let s = if n.z >= 0.0 { 1.0 } else { -1.0 };
    let a = -1.0 / (s + n.z);
    let b = n.x * n.y * a;
    let (sn, cs) = (2.0 * PI * v).sin_cos();
    let r = (1.0 - cos * cos).max(0.0).sqrt();
    let d = vec3(1.0 + s * n.x * n.x * a, s * b, -s * n.x) * (r * cs) + vec3(b, s + n.y * n.y * a, -n.y) * (r * sn) + n * cos;
    d.normalized()
}
/// Cosine distributed direction around `n`.
pub fn cosine(n: Vec3, u: f64, v: f64) -> Vec3 {
    around(n, (1.0 - u).max(0.0).sqrt(), v)
}
/// Uniformly distributed rotation (Shoemake).
pub fn random_rotation(rng: &mut Rng) -> Quat {
    let (u, a, b) = (rng.f64(), 2.0 * PI * rng.f64(), 2.0 * PI * rng.f64());
    let (r, s) = ((1.0 - u).sqrt(), u.sqrt());
    Quat { x: r * a.sin(), y: r * a.cos(), z: s * b.sin(), w: s * b.cos() }
}
/// Evenly spread directions (Fibonacci sphere).
pub fn directions(n: usize) -> Vec<Vec3> {
    let golden = PI * (3.0 - 5f64.sqrt());
    (0..n)
        .map(|i| {
            let y = 1.0 - (2 * i + 1) as f64 / n as f64;
            let r = (1.0 - y * y).max(0.0).sqrt();
            let (s, c) = (golden * i as f64).sin_cos();
            vec3(r * c, y, r * s)
        })
        .collect()
}
