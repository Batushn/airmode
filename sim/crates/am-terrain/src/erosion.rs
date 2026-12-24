//! Hydraulic erosion in two stages. Rivers: implicit stream power incision with sediment deposition on a pyramid of grids, which grows
//! dendritic valleys over the whole map in a few dozen steps. Gullies: droplets at full resolution, which add the fine rills and fans.
use crate::masks::smoothstep;
use crate::Grid;
use am_core::Rng;

const NONE: u32 = u32::MAX;
/// E S SE SW W N NW NE: the first four are the "forward" half.
const DX: [isize; 8] = [1, 0, 1, -1, -1, 0, -1, 1];
const DZ: [isize; 8] = [0, 1, 1, 1, 0, -1, -1, -1];
const DIST: [f32; 8] = [1.0, 1.0, std::f32::consts::SQRT_2, std::f32::consts::SQRT_2, 1.0, 1.0, std::f32::consts::SQRT_2, std::f32::consts::SQRT_2];

/// Drainage of a heightfield: processing order from the outlets upwards, receiver of every cell and the water surface of the filled pits.
pub struct Flow {
    n: usize,
    pub order: Vec<u32>,
    pub receiver: Vec<u32>,
    pub filled: Vec<f32>,
    pub area: Vec<f32>,
    head: Vec<u32>,
    tail: Vec<u32>,
    next: Vec<u32>,
    state: Vec<u8>,
}
const BUCKETS: usize = 1 << 15;

impl Flow {
    pub fn new(n: usize) -> Self {
        Flow { n, order: Vec::with_capacity(n * n), receiver: vec![0; n * n], filled: vec![0.0; n * n], area: vec![0.0; n * n], head: vec![NONE; BUCKETS], tail: vec![NONE; BUCKETS], next: vec![NONE; n * n], state: vec![0; n * n] }
    }
    /// Priority flood with a bucket queue: O(n), fills pits and yields a topological order in one sweep. The border is the outlet.
    /// `salt` randomises the choice between neighbours of similar slope, which averages out the eight directions of the grid.
    pub fn route(&mut self, h: &[f32], cell: f32, salt: u32) {
        let n = self.n;
        let (lo, hi) = h.iter().fold((f32::MAX, f32::MIN), |(a, b), &v| (a.min(v), b.max(v)));
        let scale = (BUCKETS - 1) as f32 / (hi - lo).max(1e-3);
        // gentle ground lets water wander, on steep ground it takes the fall line
        let steep = 2.5 / cell;
        let eps = (hi - lo).max(1.0) * 1e-6;
        self.order.clear();
        self.head.fill(NONE);
        self.state.fill(0);
        let mut cur = 0usize;
        macro_rules! push {
            ($i:expr, $y:expr) => {{
                let b = ((($y - lo) * scale) as usize).clamp(cur, BUCKETS - 1);
                self.next[$i] = NONE;
                if self.head[b] == NONE {
                    self.head[b] = $i as u32;
                } else {
                    self.next[self.tail[b] as usize] = $i as u32;
                }
                self.tail[b] = $i as u32;
            }};
        }
        for k in 0..n {
            for i in [k, (n - 1) * n + k, k * n, k * n + n - 1] {
                if self.state[i] == 0 {
                    self.state[i] = 1;
                    self.filled[i] = h[i];
                    push!(i, h[i]);
                }
            }
        }
        let off: [isize; 8] = std::array::from_fn(|k| DZ[k] * n as isize + DX[k]);
        while cur < BUCKETS {
            let i = self.head[cur];
            if i == NONE {
                cur += 1;
                continue;
            }
            let i = i as usize;
            self.head[cur] = self.next[i];
            self.state[i] = 2;
            self.order.push(i as u32);
            let (x, z) = (i % n, i / n);
            let y = self.filled[i];
            let mut best = -1.0f32;
            let mut rec = i;
            let border = x == 0 || z == 0 || x == n - 1 || z == n - 1;
            let mut r = (i as u32).wrapping_mul(0x9E37_79B1) ^ salt;
            r = (r ^ (r >> 15)).wrapping_mul(0x2C1B_3C6D);
            for k in 0..8 {
                if border {
                    let (nx, nz) = (x as isize + DX[k], z as isize + DZ[k]);
                    if nx < 0 || nz < 0 || nx >= n as isize || nz >= n as isize {
                        continue;
                    }
                }
                let j = (i as isize + off[k]) as usize;
                match self.state[j] {
                    0 => {
                        self.state[j] = 1;
                        let f = h[j].max(y + eps);
                        self.filled[j] = f;
                        push!(j, f);
                    }
                    2 => {
                        r = r.wrapping_mul(0x2C1B_3C6D).wrapping_add(0x3C6E_F35F);
                        let s = ((y - self.filled[j]) / DIST[k]).max(0.0);
                        let jitter = 0.1 + 0.4 * (1.0 - (s * steep).min(1.0));
                        let s = s * (1.0 + jitter * ((r >> 24) as f32 * (2.0 / 255.0) - 1.0));
                        if s > best {
                            best = s;
                            rec = j;
                        }
                    }
                    _ => {}
                }
            }
            self.receiver[i] = if border { i as u32 } else { rec as u32 };
        }
    }
    /// Upstream area with one receiver per cell.
    fn accumulate(&mut self, cell_area: f32) {
        self.area.fill(cell_area);
        for &i in self.order.iter().rev() {
            let r = self.receiver[i as usize];
            if r != i {
                self.area[r as usize] += self.area[i as usize];
            }
        }
    }
}

/// Upstream area spread over all lower neighbours: sheets on slopes, lines in valleys, puddles in closed hollows. In cells.
pub fn wetness_area(h: &[f32], n: usize) -> Vec<f32> {
    let (lo, hi) = h.iter().fold((f32::MAX, f32::MIN), |(a, b), &v| (a.min(v), b.max(v)));
    let scale = (BUCKETS - 1) as f32 / (hi - lo).max(1e-3);
    // counting sort by height
    let mut start = vec![0u32; BUCKETS + 1];
    let key = |y: f32| ((y - lo) * scale) as usize;
    for &y in h {
        start[key(y) + 1] += 1;
    }
    for i in 0..BUCKETS {
        start[i + 1] += start[i];
    }
    let mut order = vec![0u32; n * n];
    for (i, &y) in h.iter().enumerate() {
        let s = &mut start[key(y)];
        order[*s as usize] = i as u32;
        *s += 1;
    }
    let mut area = vec![1.0f32; n * n];
    let off: [isize; 8] = std::array::from_fn(|k| DZ[k] * n as isize + DX[k]);
    for &i in order.iter().rev() {
        let i = i as usize;
        let (x, z) = (i % n, i / n);
        if x == 0 || z == 0 || x == n - 1 || z == n - 1 {
            continue;
        }
        let mut w = [0.0f32; 8];
        let mut t = 0.0;
        for k in 0..8 {
            let s = (h[i] - h[(i as isize + off[k]) as usize]) / DIST[k];
            if s > 0.0 {
                w[k] = s * s.sqrt();
                t += w[k];
            }
        }
        if t > 0.0 {
            let share = area[i] / t;
            for k in 0..8 {
                if w[k] > 0.0 {
                    area[(i as isize + off[k]) as usize] += w[k] * share;
                }
            }
        }
    }
    area
}

struct Level {
    n: usize,
    cell: f32,
    h: Vec<f32>,
    sed: Vec<f32>,
}

/// `kt` is the total incision "distance" factor: a knick point travels sqrt(area) * kt metres upstream.
/// `uplift` pushes the ground back towards its original height every step. Rivers win where they carry a lot of water, crests stay up:
/// that balance is what organises a slope into spurs and branching valleys instead of just wearing it down.
fn incise(l: &mut Level, iterations: u32, kt: f32, uplift: f32, seed: u32) {
    if iterations == 0 || kt <= 0.0 {
        return;
    }
    let n = l.n;
    let mut flow = Flow::new(n);
    let mut load = vec![0.0f32; n * n];
    let mut delta = vec![0.0f32; n * n];
    let k = kt / iterations as f32;
    let mut origin = Vec::new();
    let cell_area = l.cell * l.cell;
    for it in 0..iterations {
        // the drainage changes slowly: one routing serves two steps
        if it % 2 == 0 {
            flow.route(&l.h, l.cell, seed.wrapping_add(it.wrapping_mul(0x9E37_79B9)));
            flow.accumulate(cell_area);
        }
        if it == 0 && uplift > 0.0 {
            // closed basins of the noise are filled first: a landscape shaped by rivers drains everywhere
            origin.extend_from_slice(&flow.filled);
        }
        load.fill(0.0);
        // the last steps run without uplift so that the valley floors come out clean
        if uplift > 0.0 && it + 5 < iterations {
            for (h, o) in l.h.iter_mut().zip(&origin) {
                *h += uplift * (o - *h).max(0.0);
            }
        }
        // outlets first: the implicit step stays stable for any step size
        for &i in &flow.order {
            let i = i as usize;
            let r = flow.receiver[i] as usize;
            if r == i {
                continue;
            }
            let (h, hr) = (l.h[i], l.h[r]);
            if flow.filled[i] > h + 1e-3 {
                continue;
            }
            if h > hr {
                let (dx, dz) = ((i % n) as isize - (r % n) as isize, (i / n) as isize - (r / n) as isize);
                let d = if dx != 0 && dz != 0 { l.cell * std::f32::consts::SQRT_2 } else { l.cell };
                // turf holds until enough water runs fast enough: gentle hills stay smooth, only real valleys get a stream bed
                let root = flow.area[i].sqrt();
                let f = k * root / d * smoothstep(1.5, 6.0, root * (h - hr) / d);
                // loose sediment goes first and faster than rock
                let f = if l.sed[i] > 0.05 { f * 1.5 } else { f };
                let new = (h + f * hr) / (1.0 + f);
                load[i] = h - new;
                l.h[i] = new;
                l.sed[i] = (l.sed[i] - (h - new)).max(0.0);
            }
        }
        // carry the eroded volume downstream and drop part of it: more where the water has slowed down or stands in a pit
        for &i in flow.order.iter().rev() {
            let i = i as usize;
            let r = flow.receiver[i] as usize;
            let q = load[i];
            if q <= 0.0 {
                continue;
            }
            if r == i {
                continue;
            }
            let pit = flow.filled[i] - l.h[i];
            let slope = ((flow.filled[i] - flow.filled[r]) / l.cell).max(0.0);
            let cells = flow.area[i] / cell_area;
            if pit > 1e-3 {
                // a lake settles its mud as a level floor, not along the arbitrary route of the overflow
                load[r] += q;
                continue;
            }
            let drop = (0.9 * q / cells * (1.0 - smoothstep(0.02, 0.35, slope)) * smoothstep(12.0, 60.0, cells)).min(q);
            l.h[i] += drop;
            l.sed[i] += drop;
            load[r] += q - drop;
        }
        for (i, h) in l.h.iter_mut().enumerate() {
            let pit = flow.filled[i] - *h;
            if pit > 1e-3 {
                let mud = pit.min(2.0) * 0.12;
                *h += mud;
                l.sed[i] += mud;
            }
        }
        if it % 2 == 1 || it + 1 == iterations {
            slump(l, &mut delta, 1.35, 0.35);
        }
        if it % 4 == 3 {
            creep(l, &mut delta, 0.03);
        }
    }
}

/// One step of mass wasting: whatever is steeper than `talus` (rise over run) slides down.
fn slump(l: &mut Level, delta: &mut [f32], talus: f32, rate: f32) -> f32 {
    let n = l.n;
    delta.fill(0.0);
    let off: [usize; 4] = [1, n, n + 1, n - 1];
    let lim: [f32; 4] = std::array::from_fn(|k| talus * l.cell * DIST[k]);
    let mut moved = 0.0f32;
    for z in 0..n - 1 {
        for x in 1..n - 1 {
            let i = z * n + x;
            let h = l.h[i];
            for k in 0..4 {
                let j = i + off[k];
                let d = h - l.h[j];
                let over = d.abs() - lim[k];
                if over > 0.0 {
                    let m = (over * 0.5 * rate).copysign(d);
                    delta[i] -= m;
                    delta[j] += m;
                    moved = moved.max(over);
                }
            }
        }
    }
    for i in 0..n * n {
        let d = delta[i];
        if d != 0.0 {
            l.h[i] += d;
            l.sed[i] = (l.sed[i] + d).max(0.0);
        }
    }
    moved
}

/// Slow diffusion of soil rounds crests and softens single-cell noise. Soil-covered gentle ground creeps faster than rock.
fn creep(l: &mut Level, delta: &mut [f32], k: f32) {
    let n = l.n;
    for z in 1..n - 1 {
        for x in 1..n - 1 {
            let i = z * n + x;
            let c = l.h[i];
            let slope = ((l.h[i + 1] - l.h[i - 1]).abs() + (l.h[i + n] - l.h[i - n]).abs()) / l.cell;
            delta[i] = k * (1.0 + 4.0 / (1.0 + 4.0 * slope * slope)) * (l.h[i - 1] + l.h[i + 1] + l.h[i - n] + l.h[i + n] - 4.0 * c);
        }
    }
    for z in 1..n - 1 {
        for x in 1..n - 1 {
            l.h[z * n + x] += delta[z * n + x];
        }
    }
}

/// Every second sample of a lightly blurred copy.
fn reduce(src: &[f32], n: usize) -> Vec<f32> {
    let m = (n - 1) / 2 + 1;
    let mut out = vec![0.0; m * m];
    for z in 0..m {
        for x in 0..m {
            let (sx, sz) = (x * 2, z * 2);
            let c = sz * n + sx;
            out[z * m + x] = if sx == 0 || sz == 0 || sx == n - 1 || sz == n - 1 {
                src[c]
            } else {
                (4.0 * src[c] + 2.0 * (src[c - 1] + src[c + 1] + src[c - n] + src[c + n]) + src[c - n - 1] + src[c - n + 1] + src[c + n - 1] + src[c + n + 1]) / 16.0
            };
        }
    }
    out
}
/// Cubic interpolation from m to n = 2m - 1 samples.
fn expand(src: &[f32], m: usize) -> Vec<f32> {
    let n = 2 * m - 1;
    let mut rows = vec![0.0; n * m];
    let mid = |a: f32, b: f32, c: f32, d: f32| (9.0 * (b + c) - a - d) / 16.0;
    for z in 0..m {
        let s = &src[z * m..(z + 1) * m];
        for x in 0..m {
            rows[z * n + 2 * x] = s[x];
            if x + 1 < m {
                rows[z * n + 2 * x + 1] = mid(s[x.saturating_sub(1)], s[x], s[x + 1], s[(x + 2).min(m - 1)]);
            }
        }
    }
    let mut out = vec![0.0; n * n];
    for z in 0..m {
        out[2 * z * n..(2 * z + 1) * n].copy_from_slice(&rows[z * n..(z + 1) * n]);
        if z + 1 < m {
            let (a, d) = (z.saturating_sub(1), (z + 2).min(m - 1));
            for x in 0..n {
                out[(2 * z + 1) * n + x] = mid(rows[a * n + x], rows[z * n + x], rows[(z + 1) * n + x], rows[d * n + x]);
            }
        }
    }
    out
}

pub fn erode(g: &mut Grid, iterations: u32, strength: f32, seed: u32) {
    if iterations == 0 || strength <= 0.0 {
        return;
    }
    let kt = 2.0 * strength * iterations as f32 / 60.0;
    // pyramid down to about 257 samples
    let mut sizes = vec![g.n];
    while *sizes.last().unwrap() > 300 && (sizes.last().unwrap() - 1) % 2 == 0 {
        sizes.push((sizes.last().unwrap() - 1) / 2 + 1);
    }
    let mut pyramid = vec![std::mem::take(&mut g.h)];
    for i in 1..sizes.len() {
        let next = reduce(&pyramid[i - 1], sizes[i - 1]);
        pyramid.push(next);
    }
    let levels = sizes.len();
    let share: &[(f32, f32)] = match levels {
        1 => &[(1.0, 1.0)],
        2 => &[(0.3, 0.22), (0.7, 1.0)],
        _ => &[(0.08, 0.04), (0.25, 0.2), (0.67, 1.0)],
    };
    let mut carry: Option<(Vec<f32>, Vec<f32>, usize)> = None;
    let mut done = None;
    for i in (0..levels).rev() {
        let n = sizes[i];
        let mut l = Level { n, cell: g.size / (n - 1) as f32, h: pyramid[i].clone(), sed: vec![0.0; n * n] };
        if let Some((dh, sed, m)) = carry.take() {
            for (h, d) in l.h.iter_mut().zip(expand(&dh, m)) {
                *h += d;
            }
            for (s, d) in l.sed.iter_mut().zip(expand(&sed, m)) {
                *s = d.max(0.0);
            }
        }
        let (k, its) = share[i.min(share.len() - 1)];
        incise(&mut l, ((iterations as f32 * its) as u32).max(4), kt * k, if i + 1 == levels { 0.09 } else { 0.0 }, seed.wrapping_add(i as u32 * 7919));
        if i > 0 {
            for (h, o) in l.h.iter_mut().zip(&pyramid[i]) {
                *h -= o;
            }
            carry = Some((l.h, l.sed, n));
        } else {
            done = Some(l);
        }
    }
    let mut l = done.unwrap();
    let count = ((l.n * l.n) as f32 * 0.1 * (iterations as f32 / 60.0).min(1.6)) as u32;
    droplets(&mut l, count, strength.min(1.5), seed);
    settle(&mut l);
    for (a, b) in g.sediment.iter_mut().zip(&l.sed) {
        *a += b;
    }
    g.h = l.h;
}

/// Loose material forms smooth fans and flats, bare rock keeps its rills.
fn settle(l: &mut Level) {
    let n = l.n;
    for _ in 0..3 {
        let src = l.h.clone();
        for z in 1..n - 1 {
            for x in 1..n - 1 {
                let i = z * n + x;
                if l.sed[i] > 0.02 {
                    let mean = 0.125 * (src[i - 1] + src[i + 1] + src[i - n] + src[i + n]) + 0.125 * (src[i - n - 1] + src[i - n + 1] + src[i + n - 1] + src[i + n + 1]);
                    l.h[i] += (mean - src[i]) * (l.sed[i] * 1.5).min(0.75);
                }
            }
        }
    }
}

/// Water drops that run downhill, pick up soil where they are fast and leave it where they slow down.
fn droplets(l: &mut Level, count: u32, strength: f32, seed: u32) {
    let n = l.n;
    let inv = 1.0 / l.cell;
    let mut rng = Rng::new(seed as u64 ^ 0x5EED, 17);
    let max = (n - 2) as f32;
    let cap_k = 3.2 * strength.sqrt();
    let erode_k = 0.34 * strength.min(1.0);
    // brush of nine cells: single-cell cuts would look like scratches
    const W: [(isize, isize, f32); 9] = [(0, 0, 0.28), (1, 0, 0.12), (-1, 0, 0.12), (0, 1, 0.12), (0, -1, 0.12), (1, 1, 0.06), (-1, 1, 0.06), (1, -1, 0.06), (-1, -1, 0.06)];
    for _ in 0..count {
        let (mut x, mut z) = (1.0 + rng.f64() as f32 * (max - 1.0), 1.0 + rng.f64() as f32 * (max - 1.0));
        let (mut dx, mut dz) = (0.0f32, 0.0f32);
        let (mut speed, mut water, mut load) = (0.8f32, 1.0f32, 0.0f32);
        for _ in 0..36 {
            let (ix, iz) = (x as usize, z as usize);
            let (u, v) = (x - ix as f32, z - iz as f32);
            let i = iz * n + ix;
            let (a, b, c, d) = (l.h[i], l.h[i + 1], l.h[i + n], l.h[i + n + 1]);
            // heights in units of cells, so slopes are true slopes
            let gx = ((b - a) * (1.0 - v) + (d - c) * v) * inv;
            let gz = ((c - a) * (1.0 - u) + (d - b) * u) * inv;
            dx = dx * 0.12 - gx * 0.88;
            dz = dz * 0.12 - gz * 0.88;
            let len = (dx * dx + dz * dz).sqrt();
            if len < 1e-5 {
                break;
            }
            dx /= len;
            dz /= len;
            let (nx, nz) = (x + dx, z + dz);
            let old = (a * (1.0 - u) + b * u) * (1.0 - v) + (c * (1.0 - u) + d * u) * v;
            if nx < 1.0 || nz < 1.0 || nx >= max || nz >= max {
                break;
            }
            let (jx, jz) = (nx as usize, nz as usize);
            let (p, q) = (nx - jx as f32, nz - jz as f32);
            let j = jz * n + jx;
            let new = (l.h[j] * (1.0 - p) + l.h[j + 1] * p) * (1.0 - q) + (l.h[j + n] * (1.0 - p) + l.h[j + n + 1] * p) * q;
            let dh = (new - old) * inv;
            let cap = (-dh).max(0.008) * speed * water * cap_k;
            if load > cap || dh > 0.0 {
                let drop = if dh > 0.0 { dh.min(load) } else { (load - cap) * 0.28 };
                load -= drop;
                let m = drop * l.cell;
                for (k, w) in [(i, (1.0 - u) * (1.0 - v)), (i + 1, u * (1.0 - v)), (i + n, (1.0 - u) * v), (i + n + 1, u * v)] {
                    l.h[k] += m * w;
                    l.sed[k] += m * w;
                }
            } else {
                let take = ((cap - load) * erode_k).min(-dh);
                load += take;
                let m = take * l.cell;
                for (ox, oz, w) in W {
                    let k = (i as isize + oz * n as isize + ox) as usize;
                    l.h[k] -= m * w;
                    l.sed[k] = (l.sed[k] - m * w).max(0.0);
                }
            }
            speed = (speed * speed - dh * 4.0).max(0.02).sqrt().min(6.0);
            water *= 0.975;
            x = nx;
            z = nz;
        }
    }
}

pub fn thermal(g: &mut Grid, iterations: u32, angle_deg: f32) {
    let (n, cell) = (g.n, g.cell());
    let mut l = Level { n, cell, h: std::mem::take(&mut g.h), sed: std::mem::take(&mut g.sediment) };
    let mut delta = vec![0.0; n * n];
    let talus = angle_deg.to_radians().tan();
    for _ in 0..iterations {
        if slump(&mut l, &mut delta, talus, 0.7) < cell * 0.02 {
            break;
        }
    }
    g.h = l.h;
    g.sediment = l.sed;
}
