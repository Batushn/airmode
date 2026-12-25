//! Irradiance probe baker: a small path tracer for diffuse bounce light over the collision geometry.
//!
//! **Units.** Radiance is whatever the renderer uses. `sun_color` is the irradiance on a surface facing the sun, point light colours are
//! radiant intensity (three.js candela), so a surface leaves `albedo / pi * E` exactly like `BRDF_Lambert` does in three.js.
//!
//! **Output.** For incoming radiance L(w) the L1 projection is `a0 = mean(L)`, `a1 = 3 mean(L w)`. Convolving with the clamped cosine
//! and dividing by pi scales band 0 by 1 and band 1 by 2/3, hence
//!
//! `irradiance(n) / pi = L0 + dot(L1, n)` with `L0 = mean(L)` and `L1 = 2 mean(L w)`.
//!
//! A uniform white sky gives (1, 0, 0, 0); a sky that is white above and black below gives (0.5, 0, 0.5, 0).
use crate::guide::{Scouts, Targets};
use crate::trace::*;
use crate::World;
use am_core::*;
use core::f64::consts::PI;

/// Light setup for the probe baker. Linear RGB, same units as the renderer.
#[derive(Clone, Debug, PartialEq)]
pub struct BakeLights {
    /// Towards the sun.
    pub sun_dir: Vec3,
    /// Irradiance on a surface that faces the sun.
    pub sun_color: [f32; 3],
    /// Sky radiance as 9 real SH coefficients per channel: `sky_sh[coef][rgb]`, order and normalisation of `THREE.SphericalHarmonics3`
    /// (1, y, z, x, xy, yz, 3zz-1, xz, xx-yy).
    pub sky_sh: [[f32; 3]; 9],
    /// x, y, z, r, g, b, range per point light, with the distance falloff of three.js.
    ///
    /// * `range > 0`: baked completely, direct light and bounces.
    /// * `range < 0`: the renderer draws the direct light of this one itself, only its bounces are baked. The range is `-range`.
    /// * `range == 0`: not a light but the cone of the record before it: dx, dy, dz, cos(outer angle), cos(inner angle), 0, 0.
    pub points: Vec<[f32; 7]>,
}

/// Floats per probe: R(L0, L1x, L1y, L1z), G(...), B(...).
pub const STRIDE: usize = 12;
/// Rays are shot in batches of half the requested number, at least two. While the batches of a probe disagree by more than `NOISE`
/// (relative standard error of the mean) it gets more of them, up to four times the requested number.
const MAX_BATCHES: usize = 8;
const NOISE: f64 = 0.015;

/// Light arriving at a probe: mean radiance and mean of radiance * direction (per axis).
#[derive(Default)]
pub struct Gathered {
    pub l0: Rgb,
    pub l1: [Rgb; 3],
}
impl Gathered {
    fn add(&mut self, l: Rgb, d: Vec3, weight: f64) {
        mad(&mut self.l0, l, weight);
        for (l1, w) in self.l1.iter_mut().zip([d.x, d.y, d.z]) {
            mad(l1, l, weight * w);
        }
    }
    /// self += o * tint * weight
    fn merge(&mut self, o: &Gathered, tint: Rgb, weight: f64) {
        mad(&mut self.l0, mul(o.l0, tint), weight);
        for (a, b) in self.l1.iter_mut().zip(o.l1) {
            mad(a, mul(b, tint), weight);
        }
    }
}

/// Surroundings of a probe, as fractions of its uniform rays.
#[derive(Default)]
struct Around {
    /// Hit anything, hit a surface from behind, hit something almost immediately.
    closed: f64,
    back: f64,
    short: f64,
    /// Shortest way out through a back face.
    exit: Option<(f64, Vec3)>,
}

/// One ray of a probe: direction, share of the result, first hit.
pub type Seen = (Vec3, f64, Option<Surface>);

/// Everything that stays the same from probe to probe.
pub struct Baker<'a> {
    pub tracer: Tracer<'a>,
    /// Directions of a batch without and with guiding.
    full: Vec<Vec3>,
    half: Vec<Vec3>,
    pub cell: Vec3,
    /// Shortest cell edge.
    pub small: f64,
    /// Order of magnitude of the light outdoors.
    pub scale: f64,
}

impl Baker<'_> {
    /// Shoots a batch of rays from `p`: uniform ones, half of them replaced by rays at the targets if there are any.
    fn look(&self, p: Vec3, targets: &Targets, rng: &mut Rng, seen: &mut Vec<Seen>) -> Around {
        seen.clear();
        // the terrain has no underside, but nothing below it can be flown through or seen
        if let Some(h) = self.tracer.world.ground_height(p.x, p.z).filter(|h| *h >= p.y) {
            return Around { back: 1.0, exit: Some((h - p.y, Vec3::Y)), ..Default::default() };
        }
        let cones = targets.cones(p, None);
        let dirs = if cones.is_empty() { &self.full } else { &self.half };
        let aimed = self.full.len() - dirs.len();
        // number of rays per unit of probability, relative to uniform rays
        let weight = |d: Vec3| 1.0 / (dirs.len() as f64 + aimed as f64 * 4.0 * PI * cones.pdf(d));
        let q = random_rotation(rng);
        let mut a = Around::default();
        for d in dirs {
            let d = q.rotate(*d);
            let s = self.tracer.walk(p, d, rng);
            if let Some(s) = &s {
                a.closed += 1.0;
                a.short += (s.t < 0.12 * self.small) as u32 as f64;
                if !s.front {
                    a.back += 1.0;
                    if a.exit.is_none_or(|e| s.t < e.0) {
                        a.exit = Some((s.t, d));
                    }
                }
            }
            seen.push((d, weight(d), s));
        }
        let shift = [rng.f64(), rng.f64(), rng.f64()];
        for i in 0..aimed {
            // two golden ratio steps per ray (R2 sequence) inside the cone, cones in proportion to their weight
            let (u, v) = ((shift[1] + i as f64 * 0.7548776662466927).fract(), (shift[2] + i as f64 * 0.5698402909980532).fract());
            let d = cones.sample((i as f64 + shift[0]) / aimed as f64, u, v);
            seen.push((d, weight(d), self.tracer.walk(p, d, rng)));
        }
        let k = 1.0 / dirs.len() as f64;
        a.closed *= k;
        a.short *= k;
        a.back *= k;
        a
    }

    /// Light of the sky and of everything seen by `look`.
    fn gather(&self, targets: &Targets, seen: &[Seen], closed: f64, rng: &mut Rng) -> Gathered {
        let shift: Shift = core::array::from_fn(|_| rng.f64());
        let (mut g, mut open_ends, mut rest) = (Gathered::default(), Gathered::default(), Rest::default());
        // Dividing by the sum of the weights instead of trusting it to be one, and taking out the mean direction, makes a uniform
        // surrounding come out exactly uniform.
        let total: f64 = seen.iter().map(|s| s.1).sum();
        let mut mean = Vec3::ZERO;
        for (i, (d, w, s)) in seen.iter().enumerate() {
            let w = w / total;
            let l = match s {
                None => self.tracer.sky(*d),
                Some(s) => {
                    let (l, through) = self.tracer.bounce(*s, i, w, &shift, targets, &mut rest, rng);
                    open_ends.add(through, *d, w);
                    l
                }
            };
            mean += *d * w;
            g.add(l, *d, w);
        }
        g.merge(&open_ends, rest.radiance(closed), 1.0);
        let l0 = g.l0;
        for (l1, m) in g.l1.iter_mut().zip([mean.x, mean.y, mean.z]) {
            mad(l1, l0, -m);
        }
        g
    }

    /// Averages batches until they agree, and adds the lamps. `first` is a batch that has already been done.
    #[allow(clippy::too_many_arguments)]
    fn refine(&self, p: Vec3, targets: &Targets, first: Option<Gathered>, lamps: Gathered, closed: f64, rng: &mut Rng, seen: &mut Vec<Seen>) -> Gathered {
        let base = lum(lamps.l0);
        let (mut n, mut mean, mut dev) = (0.0, 0.0, 0.0);
        let mut sum = Gathered::default();
        let mut first = first;
        // two batches in a dark room can agree on zero by accident
        let least = if closed > 0.8 { 4.0 } else { 2.0 };
        for _ in 0..MAX_BATCHES {
            let g = first.take().unwrap_or_else(|| {
                let around = self.look(p, targets, rng, seen);
                self.gather(targets, seen, around.closed, rng)
            });
            sum.merge(&g, [1.0; 3], 1.0);
            // running mean and sum of squared deviations (Welford)
            let l = lum(g.l0);
            n += 1.0;
            let d = l - mean;
            mean += d / n;
            dev += d * (l - mean);
            if n >= least && (dev / (n * (n - 1.0))).sqrt() <= NOISE * (mean + base) + 5e-5 * self.scale {
                break;
            }
        }
        let mut out = lamps;
        out.merge(&sum, [1.0; 3], 1.0 / n);
        out
    }

    /// Direct light of the baked lamps, averaged over four points around the probe so that shadow edges and hot spots get the softness the
    /// grid can represent. Returns whether any lamp has a free view of the probe.
    fn lamps(&self, p: Vec3, out: &mut Gathered) -> bool {
        let t = &self.tracer;
        let mut seen = false;
        let mut points: Option<[Vec3; 4]> = None;
        let soft = (0.35 * self.small).max(LIGHT_RADIUS);
        for l in t.lights.iter().filter(|l| (l.pos - p).len() < l.range + self.cell.len()) {
            let points = *points.get_or_insert_with(|| {
                [(1.0, 1.0, 1.0), (1.0, -1.0, -1.0), (-1.0, 1.0, -1.0), (-1.0, -1.0, 1.0)].map(|(x, y, z)| {
                    let v = self.cell.mul(vec3(x, y, z)) * 0.25;
                    let d = v.len();
                    if d > 0.0 && t.visible(p, v / d, d + 0.01) > 0.0 {
                        p + v
                    } else {
                        p
                    }
                })
            });
            for q in points {
                let Some((dir, d, k)) = l.reach(q, soft) else { continue };
                let v = t.visible(q, dir, d - LIGHT_RADIUS);
                seen |= v > 0.0 && d > LIGHT_RADIUS;
                if !l.bounce_only {
                    // a single direction w with irradiance E is mean(L) = E / 4pi, mean(L w) = E w / 4pi
                    out.add(l.color, dir, k * v / (4.0 * PI) / points.len() as f64);
                }
            }
        }
        seen
    }

    /// Light of the probe at `at`, or None if nothing will ever read it. `targets` is asked for once a position is settled.
    fn probe(&self, at: Vec3, targets: &mut dyn FnMut(Vec3) -> Targets, rng: &mut Rng, seen: &mut Vec<Seen>) -> Option<Gathered> {
        if let Some((p, first, lamps, closed)) = self.settle(at, rng, seen) {
            let mut g = self.light(p, first, lamps, closed, &targets(p), rng, seen);
            self.shield(at, Some(p), &mut g, targets, rng, seen);
            return Some(g);
        }
        let mut g = Gathered::default();
        self.shield(at, None, &mut g, targets, rng, seen).then_some(g)
    }

    /// Everything that arrives at a place found by `settle`.
    #[allow(clippy::too_many_arguments)]
    pub fn light(&self, p: Vec3, first: Gathered, lamps: Gathered, closed: f64, targets: &Targets, rng: &mut Rng, seen: &mut Vec<Seen>) -> Gathered {
        // without guidance the first batch may have missed the best part and would only add noise
        self.refine(p, targets, targets.is_empty().then_some(first), lamps, closed, rng, seen)
    }

    /// Finds the free place a probe at `p` can look from: position, first batch of light, lamps and `Around::closed`. None inside solids.
    pub fn settle(&self, mut p: Vec3, rng: &mut Rng, seen: &mut Vec<Seen>) -> Option<(Vec3, Gathered, Gathered, f64)> {
        let none = Targets::default();
        for retry in [true, false] {
            let around = self.look(p, &none, rng, seen);
            let mut lamps = Gathered::default();
            // Inside a solid most rays meet back faces. Shells without a bottom show fewer of them, but no light gets in either.
            // A lamp with a free view proves the opposite: this is a room whose walls happen to be wound the other way round.
            let lit = self.lamps(p, &mut lamps);
            if lit || around.back <= 0.5 {
                let first = self.gather(&none, seen, around.closed, rng);
                if lit || around.back <= 0.15 || lum(first.l0) >= 1e-3 * self.scale {
                    // almost touching geometry on every side: a gap between panels, not a place light should be sampled at
                    return (around.short < 0.8).then_some((p, first, lamps, around.closed));
                }
            }
            // Just under a surface: step out and look from there, that is more accurate than borrowing from the neighbours.
            match around.exit {
                Some((d, dir)) if retry && d < 0.25 * self.small => p += dir * (d + (0.03 * self.small).max(0.01)),
                _ => return None,
            }
        }
        None
    }
}

/// Bakes probes `first..first + count` of a grid `dims` with corner `min` and spacing `cell`.
/// Index = x + dims.x * (y + dims.y * z). Output layout is described in docs/ARCHITECTURE.md (probe volume).
/// 12 floats per probe: R(L0, L1x, L1y, L1z), G(...), B(...), already convolved so that irradiance/pi = L0 + dot(L1, n).
///
/// Contains sky, bounces and the direct light of baked lamps, but not the direct sun, which the renderer adds itself. Moving objects are
/// ignored.
///
/// A probe next to a wall is not the light at its own position: it holds what the surfaces that read it need, so that a thin wall does not
/// glow with the light of its other side. It is fitted to the curve the renderer puts the four numbers into (`amProbeEval` in
/// src/render/glsl.ts), so there the plain sum is a bit off. Probes inside solid geometry are made from the surfaces around them. Those
/// without any surface in reach are marked with L0 = -1 in all channels: run `fix_invalid` over the complete grid afterwards.
///
/// The result of a probe depends only on its index, so any split into chunks gives the same volume.
/// `rays` is the number for an evenly lit probe, difficult ones get up to four times as many.
#[allow(clippy::too_many_arguments)]
pub fn bake_probes(world: &World, lights: &BakeLights, min: [f32; 3], cell: [f32; 3], dims: [u32; 3], rays: u32, bounces: u32, first: usize, count: usize, out: &mut [f32]) {
    let tracer = Tracer::new(world, lights, bounces);
    let batch = rays.clamp(16, 8192) as usize / 2;
    let spacing = Vec3::from_f32(cell);
    let baker = Baker {
        cell: spacing,
        small: spacing.x.abs().min(spacing.y.abs()).min(spacing.z.abs()),
        scale: lum(tracer.sky[0]).max(0.0) + 0.1 * lum(tracer.sun) + 1e-9,
        full: directions(batch),
        half: directions(batch / 2),
        tracer,
    };
    let [nx, ny, nz] = dims.map(|d| d as usize);
    let mut scouts = world.scouts.take().filter(|s| s.fits(lights, min, cell, dims)).unwrap_or_else(|| Box::new(Scouts::new(lights, min, cell, dims)));
    let mut seen = Vec::with_capacity(batch);
    for (i, o) in out.chunks_exact_mut(STRIDE).take(count).enumerate() {
        o.fill(0.0);
        let index = first + i;
        if index >= nx.saturating_mul(ny).saturating_mul(nz) {
            continue;
        }
        let at = [index % nx, index / nx % ny, index / nx / ny];
        let p = Vec3::from_f32(min) + spacing.mul(vec3(at[0] as f64, at[1] as f64, at[2] as f64));
        if !p.is_finite() {
            continue;
        }
        let mut rng = Rng::new(index as u64, 0x5052_4f42);
        let g = baker.probe(p, &mut |p| scouts.targets(&baker.tracer, at, p), &mut rng, &mut seen);
        for (c, o) in o.chunks_exact_mut(4).enumerate() {
            let v = match &g {
                Some(g) => [g.l0[c], 2.0 * g.l1[0][c], 2.0 * g.l1[1][c], 2.0 * g.l1[2][c]],
                None => [-1.0, 0.0, 0.0, 0.0],
            };
            o.copy_from_slice(&v.map(|v| v as f32));
        }
    }
    world.scouts.set(Some(scouts));
}
