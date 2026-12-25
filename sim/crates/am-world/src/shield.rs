//! Keeps light on its side of a wall. The renderer reads a surface from the eight probes around it, and next to a wall thinner than a
//! cell some of those are on the other side: a dark room would glow along its walls, a sunlit wall would have dim patches.
//!
//! A probe cannot know who asks, but it can answer by direction: only surfaces that face away from an outdoor probe are inside the house.
//! So every probe close to something looks for the surfaces that will read it. For those it can see, its own light is right. Those behind
//! a wall get the light of a helper on their side, and the four numbers of the probe are fitted to both.
use crate::bake::{Baker, Gathered, Seen};
use crate::guide::Targets;
use crate::trace::*;
use am_core::*;

/// How far the renderer moves off a surface before it reads the volume, in units of the shortest cell edge (`amProbeAt` in src/render/glsl.ts).
const OFFSET: f64 = 0.45;
/// Attempts to find a surface.
const LOOKS: usize = 192;
/// Steps of the 5-dimensional Kronecker sequence (powers of the root of x^6 = x + 1): place and direction of a look. Every probe looks at
/// the same places around it, so that neighbours along a wall come to the same answer.
const STEP: [f64; 5] = [0.8812714616335696, 0.7766393890897683, 0.6844301295853427, 0.6031687406857283, 0.5315553977157914];
/// Rooms a probe can have around it. Every helper costs as much as a probe.
const HELPERS: usize = 4;
/// Weight of the unchanged probe against all surfaces together. It decides in the directions no surface has.
const KEEP: f64 = 0.01;
/// Where two surfaces want different light from the same direction, too bright counts this many times as much as too dark. A dim strip
/// outside looks like the shade of the wall, a bright strip inside looks broken.
const DARK: f64 = 4.0;

/// Four numbers per channel, irradiance(n) / pi = x.(1, n).
type Lobes = [[f64; 4]; 3];
fn lobes(g: &Gathered) -> Lobes {
    core::array::from_fn(|c| [g.l0[c], 2.0 * g.l1[0][c], 2.0 * g.l1[1][c], 2.0 * g.l1[2][c]])
}
fn facing(x: &Lobes, n: Vec3) -> Rgb {
    x.map(|x| (x[0] + x[1] * n.x + x[2] * n.y + x[3] * n.z).max(0.0))
}

impl Baker<'_> {
    /// Changes the finished light `g` of the probe at `at` to what the surfaces around should see. `eye` is the place it looked from, None
    /// inside a wall: such a probe has no light of its own and is made up from the surfaces alone. Returns whether there were any.
    pub fn shield(&self, at: Vec3, eye: Option<Vec3>, g: &mut Gathered, targets: &mut dyn FnMut(Vec3) -> Targets, rng: &mut Rng, seen: &mut Vec<Seen>) -> bool {
        let (t, cell, offset) = (&self.tracer, self.cell, OFFSET * self.small);
        if !(self.small > 0.0) || !t.world.near_static(at, cell.len() + offset) {
            return false;
        }
        let sees = |eye: Vec3, o: Vec3, n: Vec3| {
            let v = eye - o;
            v.dot(n) > 0.0 && t.visible(o, v.normalized(), v.len()) > 0.0
        };
        let share = |v: f64, c: f64| (1.0 - (v / c).abs()).max(0.0);
        let own = lobes(g);
        // normal, light wanted, weight
        let mut samples: Vec<(Vec3, Rgb, f64)> = Vec::with_capacity(LOOKS);
        let mut helpers: Vec<(Vec3, Option<Lobes>)> = Vec::with_capacity(HELPERS);
        for i in 0..LOOKS {
            let u = STEP.map(|s| (0.5 + i as f64 * s).fract());
            // a place where the renderer may read this probe, as likely as the probe counts there (tent), and a surface close to it
            let near = |u: f64| if u < 0.5 { (2.0 * u).sqrt() - 1.0 } else { 1.0 - (2.0 - 2.0 * u).sqrt() };
            let from = at + cell.mul(vec3(near(u[0]), near(u[1]), near(u[2])));
            let Some(s) = t.trace(from, around(Vec3::Y, 2.0 * u[3] - 1.0, u[4]), cell.len()) else { continue };
            let n = if s.front { s.n } else { -s.n };
            let read = s.p + n * offset - at;
            let weight = share(read.x, cell.x) * share(read.y, cell.y) * share(read.z, cell.z);
            let o = s.p + n * clearance(s.p);
            if weight < 0.01 {
                continue;
            }
            if eye.is_some_and(|e| sees(e, o, n)) {
                samples.push((n, facing(&own, n), weight));
                continue;
            }
            let known = match helpers.iter().find(|h| sees(h.0, o, n)) {
                Some(h) => h.1,
                None if helpers.len() < HELPERS => {
                    // in front of the surface, half way to whatever is there
                    let room = t.trace(o, n, 2.0 * offset).map_or(2.0 * offset, |s| s.t);
                    let place = o + n * (0.5 * room);
                    // Where a box stands on the floor or two walls meet there are surfaces nobody ever sees. The helper finds itself in
                    // a solid then, and they do not count.
                    let light = self.settle(place, rng, seen).map(|(p, first, lamps, closed)| lobes(&self.light(p, first, lamps, closed, &targets(p), rng, seen)));
                    helpers.push((place, light));
                    light
                }
                None => None,
            };
            if let Some(x) = known {
                samples.push((n, facing(&x, n), weight));
            }
        }
        if helpers.iter().all(|h| h.1.is_none()) {
            return false;
        }

        // Least squares for x.(1, n) = light, per channel but with common weights, which depend on what comes out too bright.
        let mut x = own;
        for round in 0..4 {
            let (mut a, mut b, mut total) = ([[0.0; 4]; 4], [[0.0; 4]; 3], 0.0);
            for (n, want, weight) in &samples {
                let f = [1.0, n.x, n.y, n.z];
                let bright = (round > 0 || eye.is_some()) && lum(*want) < lum(facing(&x, *n));
                let w = if bright { weight * DARK } else { *weight };
                total += w;
                for i in 0..4 {
                    for j in 0..4 {
                        a[i][j] += w * f[i] * f[j];
                    }
                    for (b, want) in b.iter_mut().zip(want) {
                        b[i] += w * want * f[i];
                    }
                }
            }
            for i in 0..4 {
                // mean square over all directions
                let k = KEEP * total * if i == 0 { 1.0 } else { 1.0 / 3.0 };
                a[i][i] += k;
                for (b, own) in b.iter_mut().zip(&own) {
                    b[i] += k * own[i];
                }
            }
            x = solve(a, b);
        }
        for (c, x) in x.iter().enumerate() {
            // the mean over all directions cannot be more than the most in any of them
            g.l0[c] = x[0].max(0.0).min(samples.iter().fold(g.l0[c], |a, s| a.max(s.1[c])));
            for i in 0..3 {
                g.l1[i][c] = 0.5 * x[i + 1];
            }
        }
        true
    }
}

/// Symmetric positive definite 4x4 system with three right hand sides, so elimination needs no pivoting.
pub fn solve(mut a: [[f64; 4]; 4], mut b: [[f64; 4]; 3]) -> [[f64; 4]; 3] {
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
