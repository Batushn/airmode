//! Completes and cleans a baked probe grid.
use crate::bake::STRIDE;
use crate::shield::solve;
use am_core::*;

/// Relative disagreement between neighbours that can still be noise: dark rooms with light from one small window get there.
const MOST_NOISE: f32 = 0.35;

/// Second pass over the complete grid: gives probes inside geometry (L0 = -1) values that make the surfaces around them come out right,
/// evens out the noise that is left and clamps outliers. Without any valid probe the result is zero.
///
/// A probe inside a wall is shared by the lit and the dark side. Averaging its neighbours would leak light through the wall, so the new
/// probe is fitted per direction instead: seen along the way to a neighbour it returns what that neighbour has for a surface facing it.
pub fn fix_invalid(dims: [u32; 3], data: &mut [f32]) {
    let (nx, ny, nz) = (dims[0] as usize, dims[1] as usize, dims[2] as usize);
    let n = nx.saturating_mul(ny).saturating_mul(nz).min(data.len() / STRIDE);
    if n == 0 || n < nx * ny * nz {
        return;
    }
    let probe = |data: &[f32], i: usize| -> [f32; STRIDE] { data[i * STRIDE..(i + 1) * STRIDE].try_into().unwrap_or([0.0; STRIDE]) };
    let mut valid: Vec<bool> = (0..n).map(|i| probe(data, i).iter().all(|v| v.is_finite()) && data[i * STRIDE] > -0.5).collect();
    // Calls f with every neighbour in the grid that is within `reach` steps (1: faces, 3: also edges and corners)
    let around = |i: usize, reach: i32, f: &mut dyn FnMut(usize, Vec3)| {
        let at = [i % nx, i / nx % ny, i / nx / ny].map(|v| v as i32);
        for k in 0..27 {
            let o = [k % 3 - 1, k / 3 % 3 - 1, k / 9 - 1];
            let q = [at[0] + o[0], at[1] + o[1], at[2] + o[2]];
            let steps = o[0].abs() + o[1].abs() + o[2].abs();
            if steps > 0 && steps <= reach && q[0] >= 0 && q[1] >= 0 && q[2] >= 0 && q[0] < nx as i32 && q[1] < ny as i32 && q[2] < nz as i32 {
                f(q[0] as usize + nx * (q[1] as usize + ny * q[2] as usize), vec3(o[0] as f64, o[1] as f64, o[2] as f64));
            }
        }
    };

    // A single probe much brighter than everything next to it is a stray sample or a lamp right on the grid point. Either would show up
    // as a glowing diamond the size of a cell.
    let bright = |p: &[f32; STRIDE]| 0.2126 * p[0] + 0.7152 * p[4] + 0.0722 * p[8];
    let light: Vec<f32> = (0..n).map(|i| bright(&probe(data, i))).collect();
    for i in 0..n {
        let (mut top, mut count) = (0.0f32, 0);
        if valid[i] {
            around(i, 1, &mut |j, _| {
                if valid[j] {
                    top = top.max(light[j]);
                    count += 1;
                }
            });
        }
        if count >= 3 && light[i] > 2.5 * top {
            let k = 2.5 * top / light[i];
            data[i * STRIDE..(i + 1) * STRIDE].iter_mut().for_each(|v| *v *= k);
        }
    }

    // Binomial 3x3x3 filter that takes neighbours only in opposite pairs, so a gradient passes unchanged. A pair counts as far as its
    // average agrees with the probe in every direction up to what noise explains, and not at all when one of the two is much brighter
    // than the other: that is a wall or the edge of a lamp's reach. How noisy it is here shows in the best quarter of the pairs: along a
    // wall that many of them stay on one side.
    let light: Vec<f32> = (0..n).map(|i| bright(&probe(data, i))).collect();
    let mut smooth = data[..n * STRIDE].to_vec();
    for i in (0..n).filter(|&i| valid[i] && light[i] > 0.0) {
        let mut near = [None; 27];
        around(i, 3, &mut |j, d| near[(13.0 + d.x + 3.0 * d.y + 9.0 * d.z) as usize % 27] = valid[j].then_some(j));
        let own = probe(data, i);
        // disagreement, weight, sum
        let mut pairs = [(f32::INFINITY, 0.0f32, [0.0f32; STRIDE]); 13];
        for (k, pair) in (14..27usize).zip(&mut pairs) {
            let (Some(a), Some(b)) = (near[k], near[26 - k]) else { continue };
            let (la, lb) = (light[a], light[b]);
            if la.max(lb) > 2.0 * la.min(lb) {
                continue;
            }
            let steps = [k % 3, k / 3 % 3, k / 9].iter().filter(|c| **c != 1).count();
            let (pa, pb) = (probe(data, a), probe(data, b));
            let sum: [f32; STRIDE] = core::array::from_fn(|c| pa[c] + pb[c]);
            let gap: [f32; STRIDE] = core::array::from_fn(|c| 0.5 * sum[c] - own[c]);
            let part = |c: usize| (0.2126 * gap[c] + 0.7152 * gap[c + 4] + 0.0722 * gap[c + 8]).abs();
            *pair = ((part(0) + part(1).max(part(2)).max(part(3))) / light[i], [0.0, 4.0, 2.0, 1.0][steps.min(3)], sum);
        }
        pairs.sort_unstable_by(|a, b| a.0.total_cmp(&b.0));
        // too few pairs at the edges of the grid to tell noise from a wall
        let noise = if pairs[3].0.is_finite() { pairs[3].0.min(MOST_NOISE) as f64 } else { 0.0 };
        let mut sum = own.map(|v| 8.0 * v);
        let mut weight = 8.0f32;
        for (off, w, pair) in pairs.iter().filter(|p| p.0.is_finite()) {
            let w = w * (1.0 - smoothstep(noise, (3.0 * noise).max(0.1), *off as f64) as f32);
            weight += 2.0 * w;
            for (s, p) in sum.iter_mut().zip(pair) {
                *s += w * p;
            }
        }
        for (o, s) in smooth[i * STRIDE..].iter_mut().zip(sum) {
            *o = s / weight;
        }
    }
    data[..n * STRIDE].copy_from_slice(&smooth);

    let mut fills: Vec<(usize, [f32; STRIDE])> = Vec::new();
    let mut first = true;
    loop {
        fills.clear();
        for i in (0..n).filter(|&i| !valid[i]) {
            let mut fit = Fit::default();
            around(i, 3, &mut |j, d| {
                if valid[j] {
                    fit.add(&probe(data, j), d);
                }
            });
            if fit.weight > 0.0 {
                fills.push((i, fit.solve(first)));
            }
        }
        if fills.is_empty() {
            break;
        }
        for (i, p) in &fills {
            data[i * STRIDE..(i + 1) * STRIDE].copy_from_slice(p);
            valid[*i] = true;
        }
        first = false;
    }

    for (p, ok) in data.chunks_exact_mut(STRIDE).zip(valid) {
        if !ok {
            p.fill(0.0);
        }
        for c in p.chunks_exact_mut(4) {
            // light from a single direction is the steepest slope there is: |L1| = 2 L0
            c[0] = c[0].max(0.0);
            let slope = (c[1] * c[1] + c[2] * c[2] + c[3] * c[3]).sqrt();
            if slope > 2.0 * c[0] {
                let k = 2.0 * c[0] / slope;
                c[1..].iter_mut().for_each(|v| *v *= k);
            }
        }
    }
}

/// Weighted least squares for `x.(1, d_j) = neighbour_j seen from its side`, pulled towards the plain average of the neighbours.
#[derive(Default)]
struct Fit {
    weight: f64,
    mean: [f64; STRIDE],
    /// Upper left 4x4 of the normal equations and the right hand side per channel.
    a: [[f64; 4]; 4],
    b: [[f64; 4]; 3],
}

impl Fit {
    fn add(&mut self, p: &[f32; STRIDE], d: Vec3) {
        let w = 1.0 / d.len2();
        let d = d.normalized();
        let f = [1.0, d.x, d.y, d.z];
        self.weight += w;
        for (m, v) in self.mean.iter_mut().zip(p) {
            *m += w * *v as f64;
        }
        for i in 0..4 {
            for j in 0..4 {
                self.a[i][j] += w * f[i] * f[j];
            }
        }
        for c in 0..3 {
            let v: f64 = (0..4).map(|k| p[c * 4 + k] as f64 * f[k]).sum();
            for i in 0..4 {
                self.b[c][i] += w * v.max(0.0) * f[i];
            }
        }
    }
    fn solve(&self, directional: bool) -> [f32; STRIDE] {
        let k = 1.0 / self.weight;
        let mean = self.mean.map(|v| v * k);
        if !directional {
            return mean.map(|v| v as f32);
        }
        const PULL: f64 = 0.03;
        let mut a = self.a.map(|r| r.map(|v| v * k));
        let b: [[f64; 4]; 3] = core::array::from_fn(|c| core::array::from_fn(|i| self.b[c][i] * k + PULL * mean[c * 4 + i]));
        for (i, r) in a.iter_mut().enumerate() {
            r[i] += PULL;
        }
        let x = solve(a, b);
        core::array::from_fn(|i| x[i / 4][i % 4] as f32)
    }
}
