//! Reference implementations and scene builders. Deliberately naive and written independently of the crate.
#![allow(dead_code)]
use am_core::*;

pub struct Soup {
    pub verts: Vec<f32>,
    pub idx: Vec<u32>,
}

impl Soup {
    pub fn new() -> Soup {
        Soup { verts: vec![], idx: vec![] }
    }
    pub fn tri(&mut self, a: Vec3, b: Vec3, c: Vec3) {
        for p in [a, b, c] {
            self.idx.push((self.verts.len() / 3) as u32);
            self.verts.extend(p.to_f32());
        }
    }
    pub fn quad(&mut self, a: Vec3, b: Vec3, c: Vec3, d: Vec3) {
        self.tri(a, b, c);
        self.tri(a, c, d);
    }
    /// Closed box, front faces outside unless `inward`.
    pub fn cuboid(&mut self, lo: Vec3, hi: Vec3, inward: bool) {
        let p = |i: usize| vec3(if i & 1 > 0 { hi.x } else { lo.x }, if i & 2 > 0 { hi.y } else { lo.y }, if i & 4 > 0 { hi.z } else { lo.z });
        for f in [[0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]] {
            if inward {
                self.quad(p(f[3]), p(f[2]), p(f[1]), p(f[0]));
            } else {
                self.quad(p(f[0]), p(f[1]), p(f[2]), p(f[3]));
            }
        }
    }
    /// Horizontal floor of n x n cells at height y, corner at (x0, z0).
    pub fn floor(&mut self, x0: f64, z0: f64, size: f64, n: usize, y: f64) {
        let s = size / n as f64;
        for iz in 0..n {
            for ix in 0..n {
                let p = |a: usize, b: usize| vec3(x0 + (ix + a) as f64 * s, y, z0 + (iz + b) as f64 * s);
                if (ix + iz) % 2 == 0 {
                    self.quad(p(0, 0), p(0, 1), p(1, 1), p(1, 0));
                } else {
                    self.quad(p(1, 0), p(0, 0), p(0, 1), p(1, 1));
                }
            }
        }
    }
    /// Sphere from a subdivided octahedron, front faces inside.
    pub fn cavity(&mut self, center: Vec3, r: f64, levels: u32) {
        let mut t: Vec<[Vec3; 3]> = vec![];
        for s in 0..8 {
            let a = Vec3::X * if s & 1 > 0 { -1.0 } else { 1.0 };
            let b = Vec3::Y * if s & 2 > 0 { -1.0 } else { 1.0 };
            let c = Vec3::Z * if s & 4 > 0 { -1.0 } else { 1.0 };
            t.push([a, b, c]);
        }
        for _ in 0..levels {
            t = t
                .iter()
                .flat_map(|[a, b, c]| {
                    let (ab, bc, ca) = ((*a + *b).normalized(), (*b + *c).normalized(), (*c + *a).normalized());
                    [[*a, ab, ca], [ab, *b, bc], [ca, bc, *c], [ab, bc, ca]]
                })
                .collect();
        }
        for [a, b, c] in t {
            let (a, b, c) = (center + a * r, center + b * r, center + c * r);
            if (b - a).cross(c - a).dot(a - center) > 0.0 {
                self.tri(a, c, b);
            } else {
                self.tri(a, b, c);
            }
        }
    }
    pub fn tris(&self) -> Vec<[Vec3; 3]> {
        let v = |i: u32| Vec3::from_f32([self.verts[i as usize * 3], self.verts[i as usize * 3 + 1], self.verts[i as usize * 3 + 2]]);
        self.idx.chunks(3).map(|t| [v(t[0]), v(t[1]), v(t[2])]).collect()
    }
}

/// Random triangles from needles to plates in a cube of half size `h`.
pub fn random_soup(rng: &mut Rng, n: usize, h: f64) -> Soup {
    let mut s = Soup::new();
    for _ in 0..n {
        let c = vec3(rng.range(-h, h), rng.range(-h, h), rng.range(-h, h));
        let e = 10f64.powf(rng.range(-1.5, 0.5));
        let mut p = || c + vec3(rng.range(-e, e), rng.range(-e, e), rng.range(-e, e));
        s.tri(p(), p(), p());
    }
    s
}

/// Distance from a point to a triangle by brute reasoning: inside the prism the plane, else the nearest edge.
pub fn dist_tri(p: Vec3, [a, b, c]: [Vec3; 3]) -> (f64, Vec3) {
    let n = (b - a).cross(c - a).normalized();
    let q = p - n * (p - a).dot(n);
    let side = |a: Vec3, b: Vec3| (b - a).cross(q - a).dot(n);
    if side(a, b) >= 0.0 && side(b, c) >= 0.0 && side(c, a) >= 0.0 {
        return ((p - q).len(), q);
    }
    let edge = |a: Vec3, b: Vec3| {
        let e = b - a;
        let q = a + e * ((p - a).dot(e) / e.len2()).clamp(0.0, 1.0);
        ((p - q).len(), q)
    };
    [edge(a, b), edge(b, c), edge(c, a)].into_iter().min_by(|x, y| x.0.total_cmp(&y.0)).unwrap()
}

/// Ray against triangle through the signed volumes of the three edges.
pub fn ray_tri(o: Vec3, d: Vec3, [a, b, c]: [Vec3; 3]) -> Option<f64> {
    let n = (b - a).cross(c - a);
    let t = (a - o).dot(n) / d.dot(n);
    if !(t >= 0.0) {
        return None;
    }
    let q = o + d * t;
    let side = |a: Vec3, b: Vec3| (b - a).cross(q - a).dot(n);
    (side(a, b) >= 0.0 && side(b, c) >= 0.0 && side(c, a) >= 0.0).then_some(t)
}

pub fn direction(rng: &mut Rng) -> Vec3 {
    vec3(rng.normal(), rng.normal(), rng.normal()).normalized()
}

/// Hilly test terrain: heights for an nx x nz grid.
pub fn hills(nx: usize, nz: usize, sx: f64, sz: f64, amp: f64) -> Vec<f32> {
    let mut h = vec![];
    for iz in 0..nz {
        for ix in 0..nx {
            let (x, z) = (ix as f64 / (nx - 1) as f64 * sx, iz as f64 / (nz - 1) as f64 * sz);
            let y = amp * ((x * 0.11).sin() * (z * 0.07).cos() + 0.3 * (x * 0.43 + 1.0).sin() * (z * 0.31).sin() + 0.08 * (x * 1.7).sin() * (z * 1.9).cos());
            h.push(y as f32);
        }
    }
    h
}

/// The triangles of a heightfield with the documented diagonal.
pub fn height_tris(h: &[f32], nx: usize, nz: usize, x0: f64, z0: f64, sx: f64, sz: f64) -> Vec<[Vec3; 3]> {
    let p = |ix: usize, iz: usize| vec3(x0 + ix as f64 * sx / (nx - 1) as f64, h[iz * nx + ix] as f64, z0 + iz as f64 * sz / (nz - 1) as f64);
    let mut t = vec![];
    for iz in 0..nz - 1 {
        for ix in 0..nx - 1 {
            t.push([p(ix, iz), p(ix + 1, iz + 1), p(ix + 1, iz)]);
            t.push([p(ix, iz), p(ix, iz + 1), p(ix + 1, iz + 1)]);
        }
    }
    t
}

/// A town: finely tessellated ground and subdivided blocks with pipes in the streets.
pub fn town(target: usize) -> Soup {
    let mut s = Soup::new();
    s.floor(-150.0, -150.0, 300.0, ((target / 5) as f64).sqrt() as usize, 0.0);
    let mut rng = Rng::new(5, 5);
    while s.idx.len() / 3 < target {
        let c = vec3((rng.range(-14.0, 14.0)).round() * 10.0, 0.0, (rng.range(-14.0, 14.0)).round() * 10.0);
        if rng.f64() < 0.4 {
            let (w, h, n) = (rng.range(1.0, 3.5), rng.range(2.0, 14.0), 12);
            let from = s.verts.len() / 3;
            for f in 0..4 {
                for i in 0..n * n {
                    let p = |a: usize, b: usize| {
                        let (u, v) = (((i % n + a) as f64 / n as f64 * 2.0 - 1.0) * w, (i / n + b) as f64 / n as f64 * h);
                        c + [vec3(u, v, w), vec3(w, v, -u), vec3(-u, v, -w), vec3(-w, v, u)][f]
                    };
                    s.quad(p(0, 0), p(1, 0), p(1, 1), p(0, 1));
                }
            }
            s.quad(c + vec3(-w, h, w), c + vec3(w, h, w), c + vec3(w, h, -w), c + vec3(-w, h, -w));
            assert!(s.verts.len() / 3 > from);
        } else {
            let (a, r, y) = (c + vec3(5.0, 0.0, 0.0), rng.range(0.02, 0.2), rng.range(0.3, 6.0));
            for i in 0..12 {
                for k in 0..10 {
                    let p = |i: usize, k: usize| {
                        let t = i as f64 * core::f64::consts::TAU / 12.0;
                        a + vec3(r * t.cos(), y + r * t.sin(), k as f64)
                    };
                    s.quad(p(i, k), p(i + 1, k), p(i + 1, k + 1), p(i, k + 1));
                }
            }
        }
    }
    s
}

/// Collision points of a 5 inch quad: arms, props, body, camera, battery.
pub fn craft() -> Vec<(Vec3, f64)> {
    let mut v = vec![];
    for (x, z) in [(0.08, 0.08), (0.08, -0.08), (-0.08, 0.08), (-0.08, -0.08)] {
        v.push((vec3(x, 0.0, z), 0.018));
        v.push((vec3(x * 1.6, 0.02, z * 1.6), 0.01));
    }
    for p in [vec3(0.0, 0.0, 0.07), vec3(0.0, 0.0, -0.07), vec3(0.0, 0.03, -0.08), vec3(0.0, 0.05, 0.03), vec3(0.0, 0.05, -0.03), vec3(0.0, -0.01, 0.0)] {
        v.push((p, 0.02));
    }
    v
}
