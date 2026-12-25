//! Terrain generation: layered noise, terraces, canyons, hydraulic and thermal erosion, paths and masks.
//! The public API below is a contract used by am-wasm. Keep the signatures.
//!
//! Spec format (written by src/world/terrain/spec.ts): a flat list of records `[op, count, count values...]`.
//! Unknown ops are skipped, missing values are read as 0.
//!
//! | op | values |
//! | --- | --- |
//! | 1 flat | height |
//! | 2 fbm | amp freq octaves gain lacunarity seed warp |
//! | 3 ridged | amp freq octaves gain sharpness seed warp |
//! | 4 billow | amp freq octaves seed warp |
//! | 5 terrace | steps sharpness strength |
//! | 6 canyon | width depth wall floor_width noise, then x z pairs |
//! | 7 mound | x z radius height shape(0 smooth 1 cone 2 plateau 3 crater) noise |
//! | 8 mask_radial | x z inner outer target |
//! | 9 mask_rect | x z hx hz rot_deg falloff target |
//! | 10 coast | angle_deg offset width depth cliff noise |
//! | 11 path | width falloff smooth lower, then x z pairs |
//! | 12 erode | iterations strength seed |
//! | 13 thermal | iterations angle_deg |
//! | 14 relief | r0 r1 base amp freq octaves gain sharpness seed warp (horizon map) |
//! | 15 sink | r0 r1 depth seed (horizon map) |
//!
//! `freq` is in cycles per metre, or in cycles per map side when it is 0.5 or more.
mod curve;
mod erosion;
mod masks;
mod noise;
mod shapes;
mod simd;

pub use am_core;
use noise::{Fractal, Noise};
use simd::F4;

/// Square heightfield centred at the origin, row major along X then Z.
pub(crate) struct Grid {
    pub n: usize,
    pub size: f32,
    pub h: Vec<f32>,
    /// Metres of loose material that the erosion left behind.
    pub sediment: Vec<f32>,
}

impl Grid {
    #[inline(always)]
    pub fn cell(&self) -> f32 {
        self.size / (self.n - 1) as f32
    }
    pub fn range(&self) -> (f32, f32) {
        self.h.iter().fold((f32::MAX, f32::MIN), |(a, b), &v| (a.min(v), b.max(v)))
    }
    pub fn sample(&self, x: f32, z: f32) -> f32 {
        let m = (self.n - 1) as f32;
        let u = ((x / self.size + 0.5) * m).max(0.0).min(m - 0.001);
        let v = ((z / self.size + 0.5) * m).max(0.0).min(m - 0.001);
        let (ix, iz) = (u as usize, v as usize);
        let (fx, fz) = (u - ix as f32, v - iz as f32);
        let i = iz * self.n + ix;
        shapes::lerp(shapes::lerp(self.h[i], self.h[i + 1], fx), shapes::lerp(self.h[i + self.n], self.h[i + self.n + 1], fx), fz)
    }
    pub fn each_near(&mut self, x0: f32, z0: f32, reach: f32, mut f: impl FnMut(&mut f32, f32, f32)) {
        let (cell, half, n) = (self.cell(), self.size * 0.5, self.n);
        let clampi = |v: f32| v.max(0.0).min((n - 1) as f32) as usize;
        let (ax, bx) = (clampi(((x0 - reach + half) / cell).floor()), clampi(((x0 + reach + half) / cell).ceil()));
        let (az, bz) = (clampi(((z0 - reach + half) / cell).floor()), clampi(((z0 + reach + half) / cell).ceil()));
        for iz in az..=bz {
            for ix in ax..=bx {
                f(&mut self.h[iz * n + ix], ix as f32 * cell - half, iz as f32 * cell - half);
            }
        }
    }
    /// Adds `amp * f(x, z)`, four samples at a time.
    #[inline(always)]
    pub fn add_noise(&mut self, amp: f32, f: impl Fn(F4, F4) -> F4) {
        let (cell, half, n) = (self.cell(), self.size * 0.5, self.n);
        for (iz, row) in self.h.chunks_exact_mut(n).enumerate() {
            let z = F4::splat(iz as f32 * cell - half);
            for (k, part) in row.chunks_mut(4).enumerate() {
                let x = (k * 4) as f32;
                let v = f(F4::new([x, x + 1.0, x + 2.0, x + 3.0]) * cell - half, z).array();
                for (h, v) in part.iter_mut().zip(v) {
                    *h += amp * v;
                }
            }
        }
    }
}

/// `spec` is the flat op list produced by src/world/terrain/spec.ts (format documented there and in this crate).
/// Returns `n * n` heights in metres followed by `n * n * 4` mask bytes-as-floats 0..1: (slope/rock, flow/wetness, deposit/sediment, curvature/AO).
pub fn generate(spec: &[f32], n: usize, size: f32) -> Vec<f32> {
    let n = n.max(3);
    let mut g = Grid { n, size, h: vec![0.0; n * n], sediment: vec![0.0; n * n] };
    let mut at = 0;
    while at + 1 < spec.len() {
        let (op, count) = (spec[at] as i32, spec[at + 1].max(0.0) as usize);
        let end = (at + 2 + count).min(spec.len());
        apply(&mut g, op, &spec[at + 2..end]);
        at = end;
    }
    for h in g.h.iter_mut() {
        if !h.is_finite() {
            *h = 0.0;
        }
    }
    align(&mut g);
    masks::finish(g)
}

/// Physics and renderer split every cell along the same diagonal, from (x, z) to (x + 1, z + 1). A crest that runs along the other one drops
/// between any two of its samples and comes out as a row of teeth. Only such cells are relaxed until the teeth are shallow.
fn align(g: &mut Grid) {
    let n = g.n;
    let limit = 0.12 * g.cell();
    for round in 0..8 {
        let mut worst = 0.0f32;
        for z in 0..n - 1 {
            let z = if round % 2 == 0 { z } else { n - 2 - z };
            let (a, b) = g.h[z * n..(z + 2) * n].split_at_mut(n);
            for x in 0..n - 1 {
                let over = 0.5 * (a[x + 1] + b[x] - a[x] - b[x + 1]) - limit;
                if over > 0.0 {
                    let m = over * 0.25;
                    a[x] += m;
                    b[x + 1] += m;
                    a[x + 1] -= m;
                    b[x] -= m;
                    worst = worst.max(over);
                }
            }
        }
        if worst < limit {
            break;
        }
    }
}

fn apply(g: &mut Grid, op: i32, v: &[f32]) {
    let a = |i: usize| v.get(i).copied().unwrap_or(0.0);
    let size = g.size;
    let freq = |f: f32| if f >= 0.5 { f / size } else { f.max(1e-6) };
    let points = |from: usize| -> Vec<[f32; 2]> { v.get(from..).unwrap_or(&[]).chunks_exact(2).map(|c| [c[0], c[1]]).collect() };
    match op {
        1 => g.h.fill(a(0)),
        2 => {
            let f = Fractal { freq: freq(a(1)), octaves: a(2), gain: a(3), lacunarity: a(4), warp: a(6) }.limited(g.cell());
            let n = Noise::new(a(5) as i32 as u32);
            g.add_noise(a(0), |x, z| f.fbm(&n, x, z));
        }
        3 => {
            let f = Fractal { freq: freq(a(1)), octaves: a(2), gain: a(3), lacunarity: 2.07, warp: a(6) }.limited(g.cell());
            let n = Noise::new(a(5) as i32 as u32);
            let sharp = a(4);
            g.add_noise(a(0), |x, z| f.ridged(&n, x, z, sharp));
        }
        4 => {
            let f = Fractal { freq: freq(a(1)), octaves: a(2), gain: 0.5, lacunarity: 2.07, warp: a(4) }.limited(g.cell());
            let n = Noise::new(a(3) as i32 as u32);
            g.add_noise(a(0), |x, z| f.billow(&n, x, z));
        }
        5 => shapes::terrace(g, a(0), a(1), a(2)),
        6 => shapes::canyon(g, &shapes::Canyon { width: a(0).max(1.0), depth: a(1), wall: a(2), floor_width: a(3), noise: a(4) }, &points(5)),
        7 => shapes::mound(g, a(0), a(1), a(2), a(3), a(4) as u32, a(5)),
        8 => shapes::mask_radial(g, a(0), a(1), a(2), a(3), a(4)),
        9 => shapes::mask_rect(g, a(0), a(1), a(2), a(3), a(4), a(5), a(6)),
        10 => shapes::coast(g, &shapes::Coast { angle: a(0), offset: a(1), width: a(2), depth: a(3), cliff: a(4), noise: a(5) }),
        11 => shapes::path(g, &points(4), a(0).max(0.1), a(1), a(2), a(3)),
        12 => erosion::erode(g, a(0).clamp(0.0, 400.0) as u32, a(1).clamp(0.0, 4.0), a(2) as i32 as u32),
        13 => erosion::thermal(g, a(0).clamp(0.0, 400.0) as u32, a(1).clamp(5.0, 85.0)),
        14 => shapes::relief(g, a(0), a(1).max(a(0) + 1.0), a(2), Fractal { freq: freq(a(4)), octaves: a(5), gain: a(6), lacunarity: 2.07, warp: a(9) }, a(3), a(7), a(8) as i32 as u32),
        15 => shapes::sink(g, a(0), a(1).max(a(0) + 1.0), a(2), a(3) as i32 as u32),
        _ => {}
    }
}
