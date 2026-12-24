//! Terrain heightfield. The surface is the exact triangle mesh the renderer draws.
//!
//! **Diagonal convention** (shared with src/world/terrain): every cell is split from sample (ix, iz) to sample (ix+1, iz+1), giving the
//! triangles (ix,iz) (ix+1,iz+1) (ix+1,iz) and (ix,iz) (ix,iz+1) (ix+1,iz+1), counter-clockwise seen from above.
//!
//! Unlike triangle meshes the terrain is solid: a sphere below the surface is pushed back up instead of being held on the wrong side.
use crate::bvh::Tri;
use am_core::{vec3, Vec3, MATERIAL_COUNT};

/// Deepest overlap reported for a sphere below the ground, on top of its radius. Keeps a bad spawn from becoming an explosion.
const MAX_SINK: f64 = 0.5;

/// One level of the min/max pyramid.
struct Level {
    w: usize,
    h: usize,
    /// `[min, max]` per block of `2^level` cells.
    v: Vec<[f32; 2]>,
}

pub struct Height {
    h: Vec<f32>,
    mats: Vec<u8>,
    /// Samples per row and number of rows.
    nx: usize,
    nz: usize,
    x0: f64,
    z0: f64,
    /// Cell size and its inverse.
    dx: f64,
    dz: f64,
    ix: f64,
    iz: f64,
    /// `levels[0]` covers blocks of 2x2 cells, the last one covers everything. Single cells are read from the samples.
    levels: Vec<Level>,
}

pub struct SurfaceHit {
    pub t: f64,
    /// Unit normal, always pointing up.
    pub normal: Vec3,
    pub material: u8,
}

fn cell_minmax(h: &[f32; 4]) -> [f32; 2] {
    [h[0].min(h[1]).min(h[2]).min(h[3]), h[0].max(h[1]).max(h[2]).max(h[3])]
}
fn merge(a: [f32; 2], b: [f32; 2]) -> [f32; 2] {
    [a[0].min(b[0]), a[1].max(b[1])]
}

impl Height {
    #[allow(clippy::too_many_arguments)]
    pub fn new(h: &[f32], materials: &[u8], nx: usize, nz: usize, x0: f32, z0: f32, size_x: f32, size_z: f32) -> Option<Height> {
        let samples = nx.checked_mul(nz)?;
        if nx < 2 || nz < 2 || h.len() < samples || !(size_x > 0.0 && size_z > 0.0 && size_x.is_finite() && size_z.is_finite() && x0.is_finite() && z0.is_finite()) {
            return None;
        }
        let (dx, dz) = (size_x as f64 / (nx - 1) as f64, size_z as f64 / (nz - 1) as f64);
        let mut f = Height {
            h: h[..samples].iter().map(|v| if v.is_finite() { *v } else { 0.0 }).collect(),
            mats: if materials.len() >= samples { materials[..samples].iter().map(|&m| if (m as usize) < MATERIAL_COUNT { m } else { 0 }).collect() } else { Vec::new() },
            nx,
            nz,
            x0: x0 as f64,
            z0: z0 as f64,
            dx,
            dz,
            ix: 1.0 / dx,
            iz: 1.0 / dz,
            levels: Vec::new(),
        };
        let (mut w, mut d) = (nx - 1, nz - 1);
        while f.levels.is_empty() || w > 1 || d > 1 {
            let (pw, pd) = (w, d);
            (w, d) = (w.div_ceil(2), d.div_ceil(2));
            let mut v = Vec::with_capacity(w * d);
            for z in 0..d {
                for x in 0..w {
                    let mut m = [f32::INFINITY, f32::NEG_INFINITY];
                    for (cx, cz) in [(0, 0), (1, 0), (0, 1), (1, 1)] {
                        let (cx, cz) = (2 * x + cx, 2 * z + cz);
                        if cx < pw && cz < pd {
                            m = merge(m, match f.levels.last() {
                                Some(l) => l.v[cz * pw + cx],
                                None => cell_minmax(&f.cell(cx, cz)),
                            });
                        }
                    }
                    v.push(m);
                }
            }
            f.levels.push(Level { w, h: d, v });
        }
        Some(f)
    }

    /// Corner heights of a cell: (0,0) (1,0) (0,1) (1,1).
    #[inline(always)]
    fn cell(&self, x: usize, z: usize) -> [f32; 4] {
        let i = z * self.nx + x;
        match (self.h.get(i..i + 2), self.h.get(i + self.nx..i + self.nx + 2)) {
            (Some(a), Some(b)) => [a[0], a[1], b[0], b[1]],
            _ => [0.0; 4],
        }
    }
    /// Lowest and highest point of a block of `2^level` cells.
    #[inline(always)]
    fn block(&self, level: usize, x: usize, z: usize) -> [f32; 2] {
        if level == 0 {
            return cell_minmax(&self.cell(x, z));
        }
        let l = &self.levels[(level - 1).min(self.levels.len() - 1)];
        l.v.get(z * l.w + x).copied().unwrap_or([f32::NEG_INFINITY, f32::INFINITY])
    }
    fn grid(&self, x: f64, z: f64) -> (f64, f64) {
        ((x - self.x0) * self.ix, (z - self.z0) * self.iz)
    }
    fn contains(&self, gx: f64, gz: f64) -> bool {
        gx >= 0.0 && gz >= 0.0 && gx <= (self.nx - 1) as f64 && gz <= (self.nz - 1) as f64
    }
    /// Material of the sample nearest to a grid position.
    fn material(&self, gx: f64, gz: f64) -> u8 {
        let x = ((gx + 0.5) as usize).min(self.nx - 1);
        let z = ((gz + 0.5) as usize).min(self.nz - 1);
        self.mats.get(z * self.nx + x).copied().unwrap_or(0)
    }
    /// The two triangles of a cell, `far_x` picks the one that contains sample (ix+1, iz).
    #[inline(always)]
    fn tri(&self, x: usize, z: usize, h: &[f32; 4], far_x: bool) -> Tri {
        let a = vec3(self.x0 + x as f64 * self.dx, h[0] as f64, self.z0 + z as f64 * self.dz);
        let diag = vec3(self.dx, h[3] as f64 - h[0] as f64, self.dz);
        if far_x {
            Tri { a, e1: diag, e2: vec3(self.dx, h[1] as f64 - h[0] as f64, 0.0) }
        } else {
            Tri { a, e1: vec3(0.0, h[2] as f64 - h[0] as f64, self.dz), e2: diag }
        }
    }
    /// Cell and triangle under a grid position inside the field.
    fn locate(&self, gx: f64, gz: f64) -> (usize, usize, Tri) {
        let x = (gx as usize).min(self.nx - 2);
        let z = (gz as usize).min(self.nz - 2);
        let far_x = gx - x as f64 >= gz - z as f64;
        (x, z, self.tri(x, z, &self.cell(x, z), far_x))
    }

    /// Height of the surface, None outside the field.
    pub fn height(&self, x: f64, z: f64) -> Option<f64> {
        let (gx, gz) = self.grid(x, z);
        if !self.contains(gx, gz) {
            return None;
        }
        let (_, _, t) = self.locate(gx, gz);
        let n = t.normal();
        Some(t.a.y - ((x - t.a.x) * n.x + (z - t.a.z) * n.z) / n.y)
    }

    /// Range of cells whose footprint touches the square of half size `r` around (x, z), clamped to the field.
    #[inline(always)]
    fn cells(&self, x: f64, z: f64, r: f64) -> Option<[usize; 4]> {
        let (ax, az) = self.grid(x - r, z - r);
        let (bx, bz) = self.grid(x + r, z + r);
        let (w, d) = ((self.nx - 1) as f64, (self.nz - 1) as f64);
        if !(ax <= w && az <= d && bx >= 0.0 && bz >= 0.0) {
            return None;
        }
        // `as usize` saturates, so negative starts become 0
        Some([ax as usize, (bx as usize).min(self.nx - 2), az as usize, (bz as usize).min(self.nz - 2)])
    }

    /// Calls `f(point, normal, depth, material)` for every triangle the sphere touches, with the point nearest to the centre.
    /// A centre below the ground gives one contact on the triangle above it.
    #[inline]
    pub fn sphere(&self, c: Vec3, r: f64, mut f: impl FnMut(Vec3, Vec3, f64, u8)) {
        let Some([x0, x1, z0, z1]) = self.cells(c.x, c.z, r) else { return };
        let (gx, gz) = self.grid(c.x, c.z);
        if self.contains(gx, gz) {
            let (_, _, t) = self.locate(gx, gz);
            let n = t.normal();
            if (c - t.a).dot(n) <= 0.0 {
                let n = n.normalized();
                let d = (c - t.a).dot(n);
                f(c - n * d, n, r + (-d).min(MAX_SINK), self.material(gx, gz));
                return;
            }
        }
        let floor = (c.y - r) as f32;
        for z in z0..=z1 {
            for x in x0..=x1 {
                let h = self.cell(x, z);
                if h[0].max(h[1]).max(h[2]).max(h[3]) < floor {
                    continue;
                }
                for far_x in [true, false] {
                    let t = self.tri(x, z, &h, far_x);
                    let n = t.normal();
                    let pd = (c - t.a).dot(n);
                    // further from the plane than the radius: no need to look at the edges
                    if pd * pd >= r * r * n.len2() {
                        continue;
                    }
                    let q = t.closest(c);
                    let v = c - q;
                    let d2 = v.len2();
                    if d2 < r * r {
                        let d = d2.sqrt();
                        let dir = if d > 1e-9 { v / d } else { n.normalized() };
                        let (qx, qz) = self.grid(q.x, q.z);
                        f(q, dir, r - d, self.material(qx, qz));
                    }
                }
            }
        }
    }

    /// Distance from `c` to the ground: `(d, true)` when exact, `(lower bound, false)` when the ground is further away than `near`.
    pub fn distance(&self, c: Vec3, near: f64) -> (f64, bool) {
        let (gx, gz) = self.grid(c.x, c.z);
        let (w, d) = ((self.nx - 1) as f64, (self.nz - 1) as f64);
        let (qx, qz) = (gx.clamp(0.0, w), gz.clamp(0.0, d));
        let side = vec3((gx - qx) * self.dx, 0.0, (gz - qz) * self.dz).len();
        // Try growing discs: nothing inside the disc is higher than its maximum, everything else is further away than its radius.
        let mut best = side;
        for l in 1..=self.levels.len() {
            let lv = &self.levels[l - 1];
            let size = (1u32 << l) as f64;
            let radius = size * 0.5 * self.dx.min(self.dz);
            let (rx, rz) = (radius * self.ix, radius * self.iz);
            let block = |g: f64, n: usize| ((g / size) as usize).min(n - 1);
            let mut top = f32::NEG_INFINITY;
            for z in block(qz - rz, lv.h)..=block(qz + rz, lv.h) {
                for x in block(qx - rx, lv.w)..=block(qx + rx, lv.w) {
                    top = top.max(self.block(l, x, z)[1]);
                }
            }
            let above = c.y - top as f64;
            let whole = lv.w == 1 && lv.h == 1;
            best = best.max(if whole { above } else { above.min(radius) });
            if above <= best {
                break;
            }
        }
        if best > near {
            return (best, false);
        }
        if self.height(c.x, c.z).is_some_and(|h| c.y <= h) {
            return (0.0, true);
        }
        let mut dist = near;
        self.sphere(c, near, |_, _, depth, _| dist = dist.min(near - depth));
        (dist, dist < near)
    }

    /// First crossing of the surface, from above or from below. `t` is in units of `d`.
    ///
    /// Walks the min/max pyramid in grid space: a block whose height range the ray misses is skipped in one step, otherwise the walk
    /// descends until it can test a single cell. The ray remembers on which side of the surface it started and a hit is a change of side,
    /// so it cannot slip through a shared edge whatever the rounding.
    pub fn raycast(&self, o: Vec3, d: Vec3, t_max: f64) -> Option<SurfaceHit> {
        let (ox, oz) = self.grid(o.x, o.z);
        let (dx, dz) = (d.x * self.ix, d.z * self.iz);
        let (w, h) = (self.nx - 1, self.nz - 1);
        let all = self.block(self.levels.len(), 0, 0);
        let (mut t, mut t1) = (0.0f64, t_max);
        for (o, d, lo, hi) in [(ox, dx, 0.0, w as f64), (oz, dz, 0.0, h as f64), (o.y, d.y, all[0] as f64 - 1e-3, all[1] as f64 + 1e-3)] {
            if d == 0.0 {
                if !(o >= lo && o <= hi) {
                    return None;
                }
                continue;
            }
            let (a, b) = ((lo - o) / d, (hi - o) / d);
            t = t.max(a.min(b));
            t1 = t1.min(a.max(b));
        }
        if !(t <= t1) {
            return None;
        }
        let cell = |g: f64, n: usize| (g.max(0.0) as usize).min(n - 1);
        let (mut x, mut z) = (cell(ox + dx * t, w), cell(oz + dz * t, h));
        let above = self.plane(x, z, (ox + dx * t) - x as f64, (oz + dz * t) - z as f64) <= o.y + d.y * t;
        let sign = if above { 1.0 } else { -1.0 };
        let mut level = 1usize;
        // Bounds the loop even if the input is hostile: a straight ray visits fewer blocks than this.
        for _ in 0..16 * (w + h) + 64 {
            let (bx, bz) = (x >> level, z >> level);
            let exit = |b: usize, o: f64, d: f64| {
                if d > 0.0 {
                    (((b + 1) << level) as f64 - o) / d
                } else if d < 0.0 {
                    ((b << level) as f64 - o) / d
                } else {
                    f64::INFINITY
                }
            };
            let (tx, tz) = (exit(bx, ox, dx), exit(bz, oz, dz));
            let te = tx.min(tz).min(t1).max(t);
            let (ya, yb) = (o.y + d.y * t, o.y + d.y * te);
            let m = self.block(level, bx, bz);
            let clear = if above { ya.min(yb) > m[1] as f64 } else { ya.max(yb) < m[0] as f64 };
            if !clear {
                if level > 0 {
                    level -= 1;
                    continue;
                }
                if let Some(hit) = self.cross(x, z, [ox, oz, o.y], [dx, dz, d.y], t, te, sign) {
                    return Some(hit);
                }
            }
            if te >= t1 {
                return None;
            }
            // step into the neighbouring block, never leave the row or column we are in because of rounding
            let up;
            if tx <= tz {
                up = if dx > 0.0 { (bx + 1) & 1 == 0 } else { bx & 1 == 0 };
                if dx > 0.0 {
                    x = (bx + 1) << level;
                    if x >= w {
                        return None;
                    }
                } else {
                    if bx == 0 {
                        return None;
                    }
                    x = (bx << level) - 1;
                }
                z = cell(oz + dz * te, h).clamp(bz << level, ((bz + 1) << level) - 1).min(h - 1);
            } else {
                up = if dz > 0.0 { (bz + 1) & 1 == 0 } else { bz & 1 == 0 };
                if dz > 0.0 {
                    z = (bz + 1) << level;
                    if z >= h {
                        return None;
                    }
                } else {
                    if bz == 0 {
                        return None;
                    }
                    z = (bz << level) - 1;
                }
                x = cell(ox + dx * te, w).clamp(bx << level, ((bx + 1) << level) - 1).min(w - 1);
            }
            t = te;
            if up && level < self.levels.len() {
                level += 1;
            }
        }
        None
    }

    /// Height at the fraction (fx, fz) of a cell.
    fn plane(&self, x: usize, z: usize, fx: f64, fz: f64) -> f64 {
        let [a, b, c, d] = self.cell(x, z).map(|v| v as f64);
        if fx >= fz {
            a + fx * (b - a) + fz * (d - b)
        } else {
            a + fz * (c - a) + fx * (d - c)
        }
    }

    /// Looks for a change of side inside one cell between `ta` and `tb`, separately on both sides of the diagonal.
    #[allow(clippy::too_many_arguments)]
    fn cross(&self, x: usize, z: usize, o: [f64; 3], d: [f64; 3], ta: f64, tb: f64, sign: f64) -> Option<SurfaceHit> {
        let hc = self.cell(x, z);
        let [a, b, c, e] = hc.map(|v| v as f64);
        let (fx, fz) = (o[0] - x as f64, o[1] - z as f64);
        // Signed clearance as a function of t on either triangle.
        let gap = |t: f64, far_x: bool| {
            let (u, v) = (fx + d[0] * t, fz + d[1] * t);
            let ground = if far_x { a + u * (b - a) + v * (e - b) } else { a + v * (c - a) + u * (e - c) };
            sign * (o[2] + d[2] * t - ground)
        };
        let diag = (fz - fx) / (d[0] - d[1]);
        let parts = if diag > ta && diag < tb { [(ta, diag), (diag, tb)] } else { [(ta, tb), (tb, tb)] };
        for (i, (p, q)) in parts.into_iter().enumerate() {
            if i == 1 && p >= q {
                break;
            }
            let m = 0.5 * (p + q);
            let far_x = fx + d[0] * m >= fz + d[1] * m;
            let (gp, gq) = (gap(p, far_x), gap(q, far_x));
            let t = if gp < -1e-9 {
                p
            } else if gq < 0.0 {
                p + (q - p) * (gp.max(0.0) / (gp.max(0.0) - gq))
            } else {
                continue;
            };
            let n = self.tri(x, z, &hc, far_x).normal().normalized();
            return Some(SurfaceHit { t, normal: n, material: self.material(o[0] + d[0] * t, o[1] + d[1] * t) });
        }
        None
    }
}
