//! Masks derived from the finished heightfield: rock, flow, sediment and ambient occlusion.
use crate::erosion::wetness_area;
use crate::Grid;

#[inline(always)]
pub fn smoothstep(a: f32, b: f32, x: f32) -> f32 {
    let t = ((x - a) / (b - a)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

/// Bilinear lookup in a grid with `m` samples per side for a sample position in a grid with `n`.
#[inline(always)]
fn up(src: &[f32], m: usize, n: usize, ix: usize, iz: usize) -> f32 {
    if m == n {
        return src[iz * n + ix];
    }
    let k = (m - 1) as f32 / (n - 1) as f32;
    let (u, v) = (ix as f32 * k, iz as f32 * k);
    let (x, z) = ((u as usize).min(m - 2), (v as usize).min(m - 2));
    let (fx, fz) = (u - x as f32, v - z as f32);
    let i = z * m + x;
    (src[i] * (1.0 - fx) + src[i + 1] * fx) * (1.0 - fz) + (src[i + m] * (1.0 - fx) + src[i + m + 1] * fx) * fz
}

/// 3 x 3 binomial blur, the border is copied.
fn soften(v: &[f32], n: usize) -> Vec<f32> {
    let mut out = v.to_vec();
    for z in 1..n - 1 {
        for x in 1..n - 1 {
            let i = z * n + x;
            out[i] = 0.25 * v[i] + 0.125 * (v[i - 1] + v[i + 1] + v[i - n] + v[i + n]) + 0.0625 * (v[i - n - 1] + v[i - n + 1] + v[i + n - 1] + v[i + n + 1]);
        }
    }
    out
}

/// Mean visible part of the sky from eight horizon angles, 1 = open.
fn sky_view(h: &[f32], n: usize, cell: f32) -> Vec<f32> {
    let steps: [isize; 5] = [1, 3, 7, 15, 31];
    let dirs: [(isize, isize); 8] = [(1, 0), (0, 1), (-1, 0), (0, -1), (1, 1), (-1, 1), (1, -1), (-1, -1)];
    let mut out = vec![1.0; n * n];
    let lim = n as isize - 1;
    for z in 0..n {
        for x in 0..n {
            let y = h[z * n + x];
            let mut open = 0.0;
            for (dx, dz) in dirs {
                let inv = 1.0 / (cell * if dx != 0 && dz != 0 { std::f32::consts::SQRT_2 } else { 1.0 });
                let mut t = 0.0f32;
                for s in steps {
                    let nx = (x as isize + dx * s).clamp(0, lim) as usize;
                    let nz = (z as isize + dz * s).clamp(0, lim) as usize;
                    t = t.max((h[nz * n + nx] - y) * inv / s as f32);
                }
                // 1 - sin(horizon angle)
                open += 1.0 - t / (1.0 + t * t).sqrt();
            }
            out[z * n + x] = open / 8.0;
        }
    }
    out
}

pub fn finish(g: Grid) -> Vec<f32> {
    let (n, cell) = (g.n, g.cell());
    let h = &g.h;
    // drainage and sky view are smooth enough for half the resolution on big maps
    let (small, m) = if n > 600 && (n - 1) % 2 == 0 {
        let m = (n - 1) / 2 + 1;
        ((0..m * m).map(|i| h[(i / m) * 2 * n + (i % m) * 2]).collect::<Vec<f32>>(), m)
    } else {
        (h.clone(), n)
    };
    let mcell = g.size / (m - 1) as f32;
    // from 25 m of slope length per metre of width (a damp hollow) to a small river
    let line: Vec<f32> = wetness_area(&small, m).iter().map(|a| ((a * mcell / 25.0).max(1.0).ln() / (240.0f32).ln()).min(1.0)).collect();
    let wet = soften(&line, m);
    let ao = sky_view(&small, m, mcell);

    let mut out = Vec::with_capacity(n * n * 5);
    out.extend_from_slice(h);
    let last = n - 1;
    for z in 0..n {
        let (zu, zd) = (z.saturating_sub(1), (z + 1).min(last));
        for x in 0..n {
            let (xl, xr) = (x.saturating_sub(1), (x + 1).min(last));
            let i = z * n + x;
            let gx = (h[z * n + xr] - h[z * n + xl]) / ((xr - xl) as f32 * cell);
            let gz = (h[zd * n + x] - h[zu * n + x]) / ((zd - zu) as f32 * cell);
            let slope = (gx * gx + gz * gz).sqrt();
            let lap = (h[z * n + xl] + h[z * n + xr] + h[zu * n + x] + h[zd * n + x]) * 0.25 - h[i];
            // convex edges lose their soil, hollows collect it
            let convex = (-lap / cell).clamp(-0.5, 0.5);
            let sed = 1.0 - (-g.sediment[i] * 1.6).exp();
            let rock = smoothstep(0.55, 1.1, slope + convex * 0.7 - sed * 0.25);
            let foot = smoothstep(0.02, 0.25, lap / cell) * (1.0 - smoothstep(0.3, 0.8, slope));
            out.extend_from_slice(&[rock, up(&wet, m, n, x, z), (sed * (1.0 - rock)).max(foot * 0.6).min(1.0), up(&ao, m, n, x, z).clamp(0.0, 1.0)]);
        }
    }
    out
}
