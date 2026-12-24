//! Smooth curves through control points and fast distance queries for a whole grid.

/// Centripetal-looking Catmull-Rom through the points, resampled to about `step` metres. Same maths as `curvePoints` in src/world/terrain/spec.ts.
pub fn resample(points: &[[f32; 2]], step: f32) -> Vec<[f32; 2]> {
    let m = points.len();
    if m < 2 {
        return points.to_vec();
    }
    let at = |i: isize| -> [f32; 2] {
        if i < 0 {
            [2.0 * points[0][0] - points[1][0], 2.0 * points[0][1] - points[1][1]]
        } else if i as usize >= m {
            [2.0 * points[m - 1][0] - points[m - 2][0], 2.0 * points[m - 1][1] - points[m - 2][1]]
        } else {
            points[i as usize]
        }
    };
    let mut out = vec![points[0]];
    for i in 0..m - 1 {
        let (p0, p1, p2, p3) = (at(i as isize - 1), at(i as isize), at(i as isize + 1), at(i as isize + 2));
        let len = ((p2[0] - p1[0]).powi(2) + (p2[1] - p1[1]).powi(2)).sqrt();
        let k = (len / step).ceil().max(1.0) as usize;
        for j in 1..=k {
            let t = j as f32 / k as f32;
            let mut p = [0.0; 2];
            for a in 0..2 {
                p[a] = 0.5 * (2.0 * p1[a] + (p2[a] - p0[a]) * t + (2.0 * p0[a] - 5.0 * p1[a] + 4.0 * p2[a] - p3[a]) * t * t + (3.0 * p1[a] - p0[a] - 3.0 * p2[a] + p3[a]) * t * t * t);
            }
            out.push(p);
        }
    }
    out
}

/// Distance and arc length parameter to a polyline for grid cells, with per-tile candidate lists.
pub struct CurveField<'a> {
    pts: &'a [[f32; 2]],
}

impl<'a> CurveField<'a> {
    pub fn new(pts: &'a [[f32; 2]]) -> Self {
        CurveField { pts }
    }
    /// Squared distance and position along the curve in (fractional) point indices.
    #[inline(always)]
    fn seg(&self, i: usize, x: f32, z: f32) -> (f32, f32) {
        let (a, b) = (self.pts[i], self.pts[i + 1]);
        let (ex, ez) = (b[0] - a[0], b[1] - a[1]);
        let (px, pz) = (x - a[0], z - a[1]);
        let t = ((px * ex + pz * ez) / (ex * ex + ez * ez).max(1e-9)).clamp(0.0, 1.0);
        let (dx, dz) = (px - ex * t, pz - ez * t);
        (dx * dx + dz * dz, i as f32 + t)
    }
    /// Calls `f(index, x, z, distance, param)` for all samples of the n x n grid closer than `reach`.
    pub fn each(&self, n: usize, size: f32, reach: f32, mut f: impl FnMut(usize, f32, f32, f32, f32)) {
        if self.pts.len() < 2 {
            return;
        }
        const T: usize = 16;
        let cell = size / (n - 1) as f32;
        let half = size * 0.5;
        let tile_r = T as f32 * cell * 0.7072;
        let mut cand: Vec<usize> = Vec::with_capacity(64);
        let mut tz = 0;
        while tz < n {
            let mut tx = 0;
            while tx < n {
                let cx = (tx as f32 + T as f32 * 0.5) * cell - half;
                let cz = (tz as f32 + T as f32 * 0.5) * cell - half;
                let mut best = f32::MAX;
                for i in 0..self.pts.len() - 1 {
                    best = best.min(self.seg(i, cx, cz).0);
                }
                let best = best.sqrt();
                if best < reach + tile_r {
                    let lim = (best + 2.0 * tile_r).powi(2);
                    cand.clear();
                    cand.extend((0..self.pts.len() - 1).filter(|&i| self.seg(i, cx, cz).0 <= lim));
                    for iz in tz..(tz + T).min(n) {
                        let z = iz as f32 * cell - half;
                        for ix in tx..(tx + T).min(n) {
                            let x = ix as f32 * cell - half;
                            let (mut d, mut p) = (f32::MAX, 0.0);
                            for &i in &cand {
                                let (di, pi) = self.seg(i, x, z);
                                if di < d {
                                    d = di;
                                    p = pi;
                                }
                            }
                            let d = d.sqrt();
                            if d < reach {
                                f(iz * n + ix, x, z, d, p);
                            }
                        }
                    }
                }
                tx += T;
            }
            tz += T;
        }
    }
}
