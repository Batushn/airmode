//! Ops that place a shape: terraces, canyons, mounds, target masks, coasts, paths and the far relief of the horizon map.
use crate::curve::{resample, CurveField};
use crate::noise::{rand2, Noise};
use crate::simd::F4;
use crate::Grid;

#[inline(always)]
pub fn smooth(a: f32, b: f32, x: f32) -> f32 {
    let t = ((x - a) / (b - a)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}
#[inline(always)]
pub fn lerp(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}

pub fn terrace(g: &mut Grid, steps: f32, sharpness: f32, strength: f32) {
    let (lo, hi) = g.range();
    let step = (hi - lo) / steps.max(1.0);
    if step < 1e-3 {
        return;
    }
    let edge = sharpness.clamp(0.0, 1.0) * 0.93;
    for h in g.h.iter_mut() {
        let f = (*h - lo) / step;
        // a hair above the plateau would otherwise start a new step
        let k = (f + 1e-4).floor();
        let t = (f - k).clamp(0.0, 1.0);
        let riser = smooth(edge, 1.0, t);
        // benches keep a little of the original slope for drainage and look less machined
        let y = lo + (k + lerp(riser, t, 0.05)) * step;
        *h = lerp(*h, y, strength.clamp(0.0, 1.0));
    }
}

/// Horizontal rock layers. `e` is how much horizontal room a metre of height needs: small for cliff formers, large for soft beds.
/// The layers are fixed in absolute height, so the ledges line up on both sides of a canyon as they do in nature.
pub struct Strata {
    y0: f32,
    dy: f32,
    cum: Vec<f32>,
}
impl Strata {
    pub fn new(lo: f32, hi: f32, wall: f32, scale: f32, seed: u32) -> Self {
        let (lo, hi) = (lo - 2.0, hi + 2.0);
        let count = 2048;
        let dy = (hi - lo) / count as f32;
        // layer boundaries: thick cliff formers alternate with thinner slope formers
        let mut e = vec![0.0f32; count + 1];
        let mut y = lo;
        let mut i = 0;
        let mut layer = 0;
        while y < hi {
            let r = rand2(layer, 7, seed);
            let hard = layer % 2 == 0;
            let thick = scale * if hard { 0.5 + 1.1 * r } else { 0.2 + 0.45 * r };
            let ext = if hard { 0.02 + 0.05 * rand2(layer, 9, seed) } else { 0.9 + 0.9 * rand2(layer, 11, seed) };
            y += thick.max(dy);
            while i <= count && lo + i as f32 * dy < y {
                e[i] = lerp(1.0, ext, wall);
                i += 1;
            }
            layer += 1;
        }
        let mut cum = vec![0.0; count + 1];
        for i in 1..=count {
            cum[i] = cum[i - 1] + e[i - 1] * dy;
        }
        Strata { y0: lo, dy, cum }
    }
    #[inline]
    fn cumulative(&self, y: f32) -> f32 {
        let f = ((y - self.y0) / self.dy).max(0.0).min((self.cum.len() - 1) as f32 - 0.001);
        let i = f as usize;
        lerp(self.cum[i], self.cum[i + 1], f - i as f32)
    }
    /// Height of the stepped slope between `lo` (t = 0) and `hi` (t = 1).
    pub fn profile(&self, lo: f32, hi: f32, t: f32) -> f32 {
        if hi <= lo {
            return lerp(lo, hi, t);
        }
        let target = lerp(self.cumulative(lo), self.cumulative(hi), t.clamp(0.0, 1.0));
        let i = self.cum.partition_point(|c| *c < target).clamp(1, self.cum.len() - 1);
        let (a, b) = (self.cum[i - 1], self.cum[i]);
        let f = if b > a { (target - a) / (b - a) } else { 0.0 };
        (self.y0 + (i as f32 - 1.0 + f) * self.dy).max(lo).min(hi)
    }
}

pub struct Canyon {
    pub width: f32,
    pub depth: f32,
    pub wall: f32,
    pub floor_width: f32,
    pub noise: f32,
}

pub fn canyon(g: &mut Grid, c: &Canyon, points: &[[f32; 2]]) {
    let pts = resample(points, (g.cell() * 4.0).max(c.width * 0.06));
    if pts.len() < 2 {
        return;
    }
    let half = c.width * 0.5;
    let floor = (c.floor_width * 0.5).min(half * 0.96);
    let fray = c.noise * c.width * 0.34;
    let n = Noise::new(9137);
    let wall = c.wall.clamp(0.0, 1.0);
    // Rim and floor follow smoothed ground along the curve: a river does not climb over every bump
    let mut bed: Vec<f32> = pts.iter().map(|p| g.sample(p[0], p[1])).collect();
    blur_line(&mut bed, (c.width * 1.2 / segment_length(&pts)) as usize + 1);
    let (lo, hi) = g.range();
    let strata = Strata::new(lo - c.depth * 1.1, hi, wall, (c.depth * 0.16).clamp(1.5, 16.0), 77);
    let reach = half + fray * 1.7 + 4.0;
    let f1 = 1.0 / (c.width * 0.75).max(8.0);
    let mut out: Vec<(usize, f32)> = Vec::new();
    let h = &g.h;
    CurveField::new(&pts).each(g.n, g.size, reach, |i, x, z, d, p| {
        // |noise| gives round alcoves with sharp promontories, the way walls retreat
        let q = n.values([(x * f1, z * f1), (x * f1 * 2.7 + 9.0, z * f1 * 2.7), (x * f1 * 7.1, z * f1 * 7.1 + 5.0), (x * f1 * 2.0, z * f1 * 2.0 + 40.0)], 0);
        let a = q[0].abs() * 1.35 + q[1].abs() * 0.5 + q[2].abs() * 0.2;
        let d = d - fray * (a - 0.45);
        let top = h[i];
        if d >= half {
            return;
        }
        let k = p as usize;
        let bed_y = lerp(bed[k], bed[(k + 1).min(bed.len() - 1)], p - k as f32) - c.depth;
        // gentle dish with gravel bars on the floor
        let bars = q[3] * 0.035 + q[2] * 0.012;
        let u = (d / floor.max(0.1)).max(0.0);
        let bottom = (bed_y + c.depth * (0.06 * (u.min(1.0)).powi(3) + bars)).min(top);
        if d <= floor {
            out.push((i, bottom));
            return;
        }
        let t = (d - floor) / (half - floor);
        // valley: s-curve. canyon: scree fan at the foot, then ledges and cliffs up to a crisp rim
        let valley = lerp(bottom, top, smooth(0.0, 1.0, t));
        let y = if wall > 0.0 {
            let scree = 0.16 * smooth(0.0, 0.3, t);
            let s = strata.profile(lerp(bottom, top, 0.16), top, ((t - 0.22) / 0.78).clamp(0.0, 1.0));
            let cliff = if t < 0.3 { lerp(bottom, top, scree).max(if t > 0.22 { s } else { f32::MIN }) } else { s };
            lerp(valley, cliff, wall)
        } else {
            valley
        };
        out.push((i, y.min(top)));
    });
    for (i, y) in out {
        g.h[i] = y;
    }
}

fn segment_length(pts: &[[f32; 2]]) -> f32 {
    let l: f32 = pts.windows(2).map(|w| ((w[1][0] - w[0][0]).powi(2) + (w[1][1] - w[0][1]).powi(2)).sqrt()).sum();
    (l / (pts.len() - 1) as f32).max(0.01)
}
/// Three box passes, close to a gaussian. Ends are clamped.
fn blur_line(v: &mut [f32], radius: usize) {
    if radius == 0 || v.len() < 3 {
        return;
    }
    let len = v.len() as isize;
    for _ in 0..3 {
        let src = v.to_vec();
        for i in 0..len {
            let (mut s, mut w) = (0.0, 0.0);
            for j in -(radius as isize)..=radius as isize {
                s += src[(i + j).clamp(0, len - 1) as usize];
                w += 1.0;
            }
            v[i as usize] = s / w;
        }
    }
}

pub fn mound(g: &mut Grid, x0: f32, z0: f32, radius: f32, height: f32, shape: u32, noise: f32) {
    let n = Noise::new(5501);
    let f = 1.6 / radius.max(1.0);
    let reach = radius * 1.35 + 1.0;
    g.each_near(x0, z0, reach, |h, x, z| {
        let mut r = ((x - x0).powi(2) + (z - z0).powi(2)).sqrt() / radius.max(0.01);
        if noise > 0.0 {
            let q = n.values([(x * f, z * f), (x * f * 2.9, z * f * 2.9), (x * f * 7.3, z * f * 7.3), (0.0, 0.0)], 0);
            r *= 1.0 + noise * (0.34 * q[0] + 0.15 * q[1] + 0.06 * q[2]);
        }
        let bump = if noise > 0.0 { 1.0 + noise * 0.3 * n.simple(x * f * 2.2 + 7.0, z * f * 2.2) } else { 1.0 };
        let p = match shape {
            // a tip rounded over the last tenth
            1 => 1.0 - ((r * r + 0.004).sqrt() - 0.0632),
            2 => 1.0 - smooth(0.62, 1.0, r),
            3 => {
                let bowl = -(1.0 - (r / 0.72).min(1.0).powi(2));
                let rim = 0.22 * (-((r - 0.8) / 0.13).powi(2)).exp();
                // ejecta blanket fades out beyond the rim
                bowl + rim + if r > 0.8 { 0.05 * (1.0 - smooth(0.8, 1.3, r)) } else { 0.0 }
            }
            _ => {
                let q = (1.0 - r * r).max(0.0);
                q * q
            }
        };
        let p = if shape == 3 { p } else { p.max(0.0) };
        *h += height * p * bump;
    });
}

pub fn mask_radial(g: &mut Grid, x0: f32, z0: f32, inner: f32, outer: f32, target: f32) {
    let outer = outer.max(inner + 0.01);
    g.each_near(x0, z0, outer, |h, x, z| {
        let r = ((x - x0).powi(2) + (z - z0).powi(2)).sqrt();
        *h = lerp(target, *h, smooth(inner, outer, r));
    });
}

pub fn mask_rect(g: &mut Grid, x0: f32, z0: f32, hx: f32, hz: f32, rot_deg: f32, falloff: f32, target: f32) {
    let (s, c) = rot_deg.to_radians().sin_cos();
    let falloff = falloff.max(0.01);
    g.each_near(x0, z0, (hx * hx + hz * hz).sqrt() + falloff, |h, x, z| {
        let (dx, dz) = (x - x0, z - z0);
        let (lx, lz) = (dx * c - dz * s, dx * s + dz * c);
        let (ox, oz) = ((lx.abs() - hx).max(0.0), (lz.abs() - hz).max(0.0));
        *h = lerp(target, *h, smooth(0.0, falloff, (ox * ox + oz * oz).sqrt()));
    });
}

pub struct Coast {
    pub angle: f32,
    pub offset: f32,
    pub width: f32,
    pub depth: f32,
    pub cliff: f32,
    pub noise: f32,
}

pub fn coast(g: &mut Grid, c: &Coast) {
    let (s, co) = c.angle.to_radians().sin_cos();
    let (dx, dz) = (s, -co);
    let n = Noise::new(6607);
    let width = c.width.max(2.0);
    let f1 = 1.0 / (width * 3.2).max(140.0);
    let bay = c.noise * (width * 0.9).max(45.0);
    let (lo, hi) = g.range();
    let strata = Strata::new(lo.min(0.0) - 2.0, hi + c.cliff, 0.85, (c.cliff * 0.22).clamp(1.5, 9.0), 311);
    let cliff_w = (c.cliff * 0.42).max(g.cell() * 1.5);
    let (size, m) = (g.size, g.n);
    let cell = g.cell();
    for iz in 0..m {
        let z = iz as f32 * cell - size * 0.5;
        for ix in 0..m {
            let x = ix as f32 * cell - size * 0.5;
            let mut d = x * dx + z * dz - c.offset;
            let q = n.values([(x * f1, z * f1), (x * f1 * 2.3 + 4.0, z * f1 * 2.3), (x * f1 * 5.3, z * f1 * 5.3 + 11.0), (x * f1 * 13.0, z * f1 * 13.0)], 0);
            if c.noise > 0.0 {
                let big = q[0] + 0.45 * q[1];
                // narrow inlets (geos) between blunt headlands
                let teeth = 0.55 - q[2].abs() - 0.35 * q[3].abs();
                d += bay * (0.8 * big + if c.cliff > 0.0 { 0.32 * teeth } else { 0.06 * teeth });
            }
            let i = iz * m + ix;
            let land = g.h[i];
            // shelf: beach slope first, then the drop to the sea bed
            let u = (d / width).max(0.0);
            let bed = -c.depth * lerp(u.min(1.0), smooth(0.0, 1.0, u), 0.65) + q[3] * 0.05 * c.depth * smooth(0.1, 0.8, u);
            g.h[i] = if c.cliff > 0.01 {
                let top = land + c.cliff;
                if d >= 0.0 {
                    // boulder apron at the foot of the cliff
                    bed + (c.cliff * 0.05).min(1.6) * (1.0 - smooth(0.0, 0.16 * width, d))
                } else {
                    let foot = (c.cliff * 0.05).min(1.6);
                    let t = (-d / cliff_w).min(1.0);
                    // soil rounds off the last metres below the edge
                    let y = strata.profile(foot, top, (t * 1.12).min(1.0));
                    let back = smooth(0.0, 1.0, (-d - cliff_w * 0.8) / (cliff_w * 1.6));
                    lerp(y.min(top - (1.0 - back) * c.cliff * 0.04), top, back)
                }
            } else if d >= 0.0 {
                bed
            } else {
                // dry sand rises gently, the hinterland takes over after a few beach widths
                let v = -d / width;
                let beach = (v * width * 0.045).min(3.0);
                lerp(beach.min(land.max(0.3) + 1.0), land, smooth(0.6, 2.2, v))
            };
        }
    }
}

pub fn path(g: &mut Grid, points: &[[f32; 2]], width: f32, falloff: f32, smooth_len: f32, lower: f32) {
    let step = g.cell().clamp(0.5, 3.0);
    let pts = resample(points, step);
    if pts.len() < 2 {
        return;
    }
    let mut y: Vec<f32> = pts.iter().map(|p| g.sample(p[0], p[1])).collect();
    // three box passes with this radius have a standard deviation of about smooth_len / 2
    blur_line(&mut y, (smooth_len * 0.5 / segment_length(&pts)).round() as usize);
    let half = width * 0.5;
    let falloff = falloff.max(g.cell());
    let mut out: Vec<(usize, f32)> = Vec::new();
    let h = &g.h;
    CurveField::new(&pts).each(g.n, g.size, half + falloff, |i, _, _, d, p| {
        let k = p as usize;
        let t = lerp(y[k], y[(k + 1).min(y.len() - 1)], p - k as f32) - lower;
        // slight crown so that rain runs off
        let crown = 0.02 * width * (1.0 - (d / half.max(0.1)).min(1.0).powi(2)) * 0.5;
        out.push((i, lerp(t + crown, h[i], smooth(half, half + falloff, d))));
    });
    for (i, v) in out {
        g.h[i] = v;
    }
}

/// Horizon map only: ridges that rise with the distance from the playable square.
#[allow(clippy::too_many_arguments)]
pub fn relief(g: &mut Grid, r0: f32, r1: f32, base: f32, f: crate::noise::Fractal, amp: f32, sharpness: f32, seed: u32) {
    let n = Noise::new(seed);
    let fr = f.limited(g.cell());
    let (zero, one) = (F4::splat(0.0), F4::splat(1.0));
    g.add_noise(1.0, |x, z| {
        // valleys reach towards the player at different distances
        let r = (x * x + z * z).sqrt() * (n.at4(x * (1.7 / r1), z * (1.7 / r1), 200).v * 0.22 + 1.0);
        let t = ((r - r0) * (1.0 / (r1 - r0))).max(zero).min(one);
        t * t * (F4::splat(3.0) - t * 2.0) * (fr.ridged(&n, x, z, sharpness) * amp + base)
    });
}

/// Horizon map only: the land ends in the sea at about `r1`.
pub fn sink(g: &mut Grid, r0: f32, r1: f32, depth: f32, seed: u32) {
    let n = Noise::new(seed);
    let (m, size, cell) = (g.n, g.size, g.cell());
    for iz in 0..m {
        let z = iz as f32 * cell - size * 0.5;
        for ix in 0..m {
            let x = ix as f32 * cell - size * 0.5;
            let r = (x * x + z * z).sqrt() * (1.0 + 0.12 * n.simple(x / r1 * 2.0, z / r1 * 2.0));
            let h = &mut g.h[iz * m + ix];
            *h = lerp(*h, -depth, smooth(r0, r1, r));
        }
    }
}
