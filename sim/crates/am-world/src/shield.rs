//! Keeps light on its side of a wall. The renderer reads a surface from the eight probes around it, and next to a wall thinner than a
//! cell some of those are on the other side: a dark room would glow along its walls, a sunlit wall would have dim patches.
//!
//! A probe cannot know who asks, but it can answer by direction: only surfaces that face away from an outdoor probe are inside the house.
//! So every probe close to something looks for the surfaces that will read it. For those it can see, its own light is right. Those behind
//! a wall get the light of a helper on their side, and the four numbers of the probe are fitted to both.
//!
//! The renderer does not add the four numbers up but puts them into a curve that stays above zero ([`Curve`]). Near a surface that takes
//! up to a sixth more light than there is, and it could never be dark on one side with numbers made for the plain sum. So the fit is one of
//! the curve.
use crate::bake::{Baker, Gathered, Seen};
use crate::guide::Targets;
use crate::trace::*;
use am_core::*;

/// How far the renderer moves off a surface before it reads the volume, in units of the shortest cell edge (`amProbeAt` in src/render/glsl.ts):
/// 0.45 along the normal and 0.3 towards the camera, which can be anywhere between beside and in front of the surface.
const OFFSET: [f64; 2] = [0.45, 0.75];
/// Attempts to find a surface.
const LOOKS: usize = 192;
/// Steps of the 6-dimensional Kronecker sequence (powers of the root of x^7 = x + 1): place, direction and distance to the camera of a look. Every probe looks at
/// the same places around it, so that neighbours along a wall come to the same answer.
const STEP: [f64; 6] = [0.8986537126286992, 0.8075784952213447, 0.7257334129697597, 0.6521830259439715, 0.5860866975779693, 0.5266889867007357];
/// Rooms a probe can have around it. Every helper costs as much as a probe.
const HELPERS: usize = 4;
/// Weight of the unchanged probe against all surfaces together. It decides in the directions no surface has.
const KEEP: f64 = 0.01;
/// Errors count relative to the light a surface should get plus this part of the brightest: the eye gets used to a dark room, and there the
/// tenth of the daylight that nobody would miss outside is a bright strip along the wall.
const EASE: f64 = 0.2;
/// Steps of the fit. It ends earlier when a step changes nothing.
const FIT: usize = 12;

/// Four numbers per channel, irradiance(n) / pi = x.(1, n).
type Lobes = [[f64; 4]; 3];
fn lobes(g: &Gathered) -> Lobes {
    core::array::from_fn(|c| [g.l0[c], 2.0 * g.l1[0][c], 2.0 * g.l1[1][c], 2.0 * g.l1[2][c]])
}
/// Light on a surface that the probe sees.
fn facing(x: &Lobes, n: Vec3) -> Rgb {
    x.map(|x| (x[0] + x[1] * n.x + x[2] * n.y + x[3] * n.z).max(0.0))
}

/// `amProbeEval` of the renderer for one channel and normal: value and derivatives by the four numbers.
struct Curve {
    value: f64,
    slope: [f64; 4],
}
impl Curve {
    fn at(x: &[f64; 4], n: Vec3) -> Curve {
        let (l, v) = (x[0].max(1e-12), vec3(x[1], x[2], x[3]));
        let m = v.len();
        let k = (0.5 * m / l).min(1.0);
        let (a, dir) = ((1.0 - k) / (1.0 + k), if m > 1e-12 { v / m } else { n });
        let c = dir.dot(n);
        let (q, p) = ((0.5 + 0.5 * c).max(1e-9), 1.0 + 2.0 * k);
        let below = q.powf(p - 1.0);
        let (lobe, bend, fall) = (below * q, below * q * q.ln(), 2.0 / ((1.0 + k) * (1.0 + k)));
        let turn = (n - dir * c) * (p * below);
        let along = dir * (2.0 * lobe + 4.0 * k * bend - 0.5 * fall) + turn;
        Curve { value: l * (a + 4.0 * k * lobe), slope: [a + k * fall - 8.0 * k * k * bend, along.x, along.y, along.z] }
    }
}

/// What surfaces of one kind want.
struct Sample {
    n: Vec3,
    want: Rgb,
    weight: f64,
    /// 0: the light of the probe itself, otherwise the number of the helper.
    from: usize,
}

impl Baker<'_> {
    /// Changes the finished light `g` of the probe at `at` to what the surfaces around should see. `eye` is the place it looked from, None
    /// inside a wall: such a probe has no light of its own and is made up from the surfaces alone. Returns whether there were any.
    pub fn shield(&self, at: Vec3, eye: Option<Vec3>, g: &mut Gathered, targets: &mut dyn FnMut(Vec3) -> Targets, rng: &mut Rng, seen: &mut Vec<Seen>) -> bool {
        let (t, cell, [low, high]) = (&self.tracer, self.cell, OFFSET.map(|o| o * self.small));
        if !(self.small > 0.0) || !t.world.near_static(at, cell.len() + high) {
            return false;
        }
        let sees = |eye: Vec3, o: Vec3, n: Vec3| {
            let v = eye - o;
            v.dot(n) > 0.0 && t.visible(o, v.normalized(), v.len()) > 0.0
        };
        let share = |v: f64, c: f64| (1.0 - (v / c).abs()).max(0.0);
        let own = lobes(g);
        let mut samples: Vec<Sample> = Vec::with_capacity(LOOKS);
        // Most surfaces are walls and floors: few directions, seen again and again.
        let mut take = |n: Vec3, from: usize, x: &Lobes, weight: f64| match samples.iter_mut().find(|s| s.from == from && s.n.dot(n) > 0.995) {
            Some(s) => s.weight += weight,
            None => samples.push(Sample { n, want: facing(x, n), weight, from }),
        };
        let mut helpers: Vec<(Vec3, Option<Lobes>)> = Vec::with_capacity(HELPERS);
        for i in 0..LOOKS {
            let u = STEP.map(|s| (0.5 + i as f64 * s).fract());
            // a place where the renderer may read this probe, as likely as the probe counts there (tent), and a surface close to it
            let near = |u: f64| if u < 0.5 { (2.0 * u).sqrt() - 1.0 } else { 1.0 - (2.0 - 2.0 * u).sqrt() };
            let from = at + cell.mul(vec3(near(u[0]), near(u[1]), near(u[2])));
            let Some(s) = t.trace(from, around(Vec3::Y, 2.0 * u[3] - 1.0, u[4]), cell.len()) else { continue };
            let n = if s.front { s.n } else { -s.n };
            let read = s.p + n * (low + (high - low) * u[5]) - at;
            let weight = share(read.x, cell.x) * share(read.y, cell.y) * share(read.z, cell.z);
            let o = s.p + n * clearance(s.p);
            if weight < 0.01 {
                continue;
            }
            if eye.is_some_and(|e| sees(e, o, n)) {
                take(n, 0, &own, weight);
                continue;
            }
            // Nobody looks into the gap behind a radiator. The other side of the wall would pay for it.
            let gap = t.trace(o, n, high).map_or(high, |s| s.t);
            let weight = weight * (gap / high).powi(2);
            let known = match helpers.iter().position(|h| sees(h.0, o, n)) {
                Some(i) => i,
                None if helpers.len() < HELPERS => {
                    // in front of the surface, half way to whatever is there
                    let place = o + n * (0.5 * gap);
                    // Where a box stands on the floor or two walls meet there are surfaces nobody ever sees. The helper finds itself in
                    // a solid then, and they do not count.
                    let light = self.settle(place, rng, seen).map(|(p, first, lamps, closed)| lobes(&self.light(p, first, lamps, closed, &targets(p), rng, seen)));
                    helpers.push((place, light));
                    helpers.len() - 1
                }
                None => continue,
            };
            if let Some(x) = &helpers[known].1 {
                take(n, known + 1, x, weight);
            }
        }
        if samples.is_empty() {
            return false;
        }

        let x = self.fit(&samples, own, eye.is_some());
        for (c, x) in x.iter().enumerate() {
            g.l0[c] = x[0];
            for i in 0..3 {
                g.l1[i][c] = 0.5 * x[i + 1];
            }
        }
        true
    }

    /// Least squares for curve(x, n) = light: Levenberg-Marquardt, per channel but with common weights. `own` is the start and holds the
    /// directions that no sample speaks for.
    fn fit(&self, samples: &[Sample], own: Lobes, known: bool) -> Lobes {
        let floor = 1e-7 * self.scale;
        // The renderer knows nothing steeper than L1 = 2 L0, and the mean over all directions cannot be more than the most in any of them.
        let top: Rgb = core::array::from_fn(|c| samples.iter().fold(own[c][0], |a, s| a.max(s.want[c])));
        let legal = |c: usize, x: [f64; 4]| {
            let l = x[0].min(top[c]).max(floor);
            let m = vec3(x[1], x[2], x[3]).len();
            let k = if m > 2.0 * l { 2.0 * l / m } else { 1.0 };
            [l, x[1] * k, x[2] * k, x[3] * k]
        };
        let most = lum(top).max(floor);
        let weights: Vec<f64> = samples.iter().map(|s| s.weight / (lum(s.want) / most + EASE).powi(2)).collect();
        let total: f64 = weights.iter().sum();
        let prior = |i: usize| KEEP * total * if i == 0 { 1.0 } else { 1.0 / 3.0 };
        let mut mean = [0.0; 3];
        for (s, w) in samples.iter().zip(&weights) {
            mad(&mut mean, s.want, w / total);
        }
        let start: Lobes = if known { own } else { mean.map(|m| [m, 0.0, 0.0, 0.0]) };
        // normal equations and what is left of the error
        let look = |x: &Lobes| {
            let (mut a, mut b, mut cost) = ([[[0.0; 4]; 4]; 3], [[0.0; 4]; 3], 0.0);
            for (s, w) in samples.iter().zip(&weights) {
                for c in 0..3 {
                    let is = Curve::at(&x[c], s.n);
                    let (f, miss) = (&is.slope, s.want[c] - is.value);
                    cost += w * miss * miss;
                    for i in 0..4 {
                        for j in 0..4 {
                            a[c][i][j] += w * f[i] * f[j];
                        }
                        b[c][i] += w * f[i] * miss;
                    }
                }
            }
            for c in 0..3 {
                for i in 0..4 {
                    let miss = start[c][i] - x[c][i];
                    a[c][i][i] += prior(i);
                    b[c][i] += prior(i) * miss;
                    cost += prior(i) * miss * miss;
                }
            }
            (a, b, cost)
        };
        let mut x: Lobes = core::array::from_fn(|c| legal(c, start[c]));
        let (mut a, mut b, mut cost) = look(&x);
        let mut damp = 1e-3;
        for _ in 0..FIT {
            let next: Lobes = core::array::from_fn(|c| {
                let mut m = a[c];
                for (i, row) in m.iter_mut().enumerate() {
                    row[i] *= 1.0 + damp;
                }
                let [d] = solve(m, [b[c]]);
                legal(c, core::array::from_fn(|i| x[c][i] + d[i]))
            });
            let seen = look(&next);
            if seen.2 < cost {
                let gain = cost - seen.2;
                x = next;
                (a, b, cost) = seen;
                damp *= 0.2;
                if gain < 1e-4 * cost {
                    break;
                }
            } else {
                damp = damp.max(1e-3) * 10.0;
            }
        }
        x
    }
}

/// Symmetric positive definite 4x4 system with any number of right hand sides, so elimination needs no pivoting.
pub fn solve<const N: usize>(mut a: [[f64; 4]; 4], mut b: [[f64; 4]; N]) -> [[f64; 4]; N] {
    for i in 0..4 {
        for j in i + 1..4 {
            let m = a[j][i] / a[i][i];
            for l in i..4 {
                a[j][l] -= m * a[i][l];
            }
            for r in &mut b {
                r[j] -= m * r[i];
            }
        }
    }
    b.map(|r| {
        let mut x = [0.0f64; 4];
        for i in (0..4).rev() {
            x[i] = (r[i] - (i + 1..4).map(|j| a[i][j] * x[j]).sum::<f64>()) / a[i][i];
        }
        x
    })
}
