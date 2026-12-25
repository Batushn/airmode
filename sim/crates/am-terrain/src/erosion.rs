//! Hydraulic erosion in two stages. Rivers: implicit stream power incision with sediment deposition on a pyramid of grids, which grows
//! dendritic valleys over the whole map in a few dozen steps. Gullies: droplets at full resolution, which add the fine rills and fans.
use crate::masks::smoothstep;
use crate::noise::{Fractal, Noise};
use crate::simd::F4;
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
    /// Lowest points of deep basins, which swallow their water like the border does.
    pub sinks: Vec<u32>,
    head: Vec<u32>,
    tail: Vec<u32>,
    next: Vec<u32>,
    state: Vec<u8>,
}
const BUCKETS: usize = 1 << 15;

impl Flow {
    pub fn new(n: usize) -> Self {
        Flow { n, order: Vec::with_capacity(n * n), receiver: vec![0; n * n], filled: vec![0.0; n * n], area: vec![0.0; n * n], sinks: Vec::new(), head: vec![NONE; BUCKETS], tail: vec![NONE; BUCKETS], next: vec![NONE; n * n], state: vec![0; n * n] }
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
        for q in 0..self.sinks.len() {
            let i = self.sinks[q] as usize;
            if self.state[i] == 0 {
                self.state[i] = 1;
                self.filled[i] = h[i];
                push!(i, h[i]);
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
        for &i in &self.sinks {
            self.receiver[i as usize] = i;
        }
    }
    /// Keeps basins that are deeper than `limit`: a quarry, a crater or a plain within a ring of hills must not be filled up to its rim.
    /// Needs a finished route, returns whether another one is necessary.
    fn keep_basins(&mut self, h: &[f32], limit: f32) -> bool {
        let n = self.n;
        let mut seen = vec![false; n * n];
        let mut stack = Vec::new();
        let before = self.sinks.len();
        for s in 0..n * n {
            if seen[s] || self.filled[s] - h[s] <= limit {
                continue;
            }
            let mut low = s;
            seen[s] = true;
            stack.push(s);
            while let Some(i) = stack.pop() {
                if h[i] < h[low] {
                    low = i;
                }
                // the border is never flooded, so all neighbours exist
                for j in [i - 1, i + 1, i - n, i + n] {
                    if !seen[j] && self.filled[j] - h[j] > 1e-3 {
                        seen[j] = true;
                        stack.push(j);
                    }
                }
            }
            self.sinks.push(low as u32);
        }
        self.sinks.len() > before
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
/// that balance is what organises a slope into spurs and branching valleys instead of just wearing it down. It belongs to the coarsest
/// level, which is also where deep basins are found: their outlets come back in `sinks`, and finer levels take them from there.
fn incise(l: &mut Level, iterations: u32, kt: f32, uplift: f32, sinks: &mut Vec<u32>, seed: u32) {
    if iterations == 0 || kt <= 0.0 {
        return;
    }
    let n = l.n;
    let mut flow = Flow::new(n);
    // the lowest point of a basin moves a little from level to level
    flow.sinks.extend(sinks.iter().map(|&s| lowest_near(&l.h, n, s as usize) as u32));
    // the drainage changes slowly and routing is the expensive part: one routing serves several steps, more where the grid is finer
    let every = match n {
        0..=299 => 2,
        300..=599 => 3,
        _ => 4,
    };
    let mut load = vec![0.0f32; n * n];
    let mut delta = vec![0.0f32; n * n];
    let k = kt / iterations as f32;
    let mut origin = Vec::new();
    let cell_area = l.cell * l.cell;
    for it in 0..iterations {
        if it % every == 0 {
            flow.route(&l.h, l.cell, seed.wrapping_add(it.wrapping_mul(0x9E37_79B9)));
            if it == 0 && uplift > 0.0 {
                let (lo, hi) = l.h.iter().fold((f32::MAX, f32::MIN), |(a, b), &v| (a.min(v), b.max(v)));
                let limit = ((hi - lo) * 0.2).max(1.5);
                // a basin may hide smaller ones that show once it drains
                for _ in 0..3 {
                    if !flow.keep_basins(&l.h, limit) {
                        break;
                    }
                    flow.route(&l.h, l.cell, seed);
                }
            }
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
        if it % 3 == 2 || it + 1 == iterations {
            slump(l, 1.35, it % 2 == 1);
        }
        if it % 4 == 3 {
            creep(l, &mut delta, 0.03);
        }
    }
    blunt(l);
    *sinks = flow.sinks;
}

fn lowest_near(h: &[f32], n: usize, i: usize) -> usize {
    let (x, z) = ((i % n).clamp(2, n - 3), (i / n).clamp(2, n - 3));
    let mut best = z * n + x;
    for dz in 0..5 {
        for dx in 0..5 {
            let j = (z + dz - 2) * n + x + dx - 2;
            if h[j] < h[best] {
                best = j;
            }
        }
    }
    best
}

/// One sweep of mass wasting: whatever is steeper than `talus` (rise over run) slides down. Every pair is settled in place, which cannot
/// overshoot on any ground; sweeps in alternating directions keep the scree symmetric. Returns the largest excess.
fn slump(l: &mut Level, talus: f32, backwards: bool) -> f32 {
    let n = l.n;
    let off: [usize; 4] = [1, n, n + 1, n - 1];
    let lim: [f32; 4] = std::array::from_fn(|k| talus * l.cell * DIST[k]);
    let mut worst = 0.0f32;
    for z in 0..n - 1 {
        let z = if backwards { n - 2 - z } else { z };
        for x in 1..n - 1 {
            let i = z * n + if backwards { n - 1 - x } else { x };
            for k in 0..4 {
                let j = i + off[k];
                let d = l.h[i] - l.h[j];
                let over = d.abs() - lim[k];
                if over > 0.0 {
                    let m = (over * 0.4).copysign(d);
                    l.h[i] -= m;
                    l.h[j] += m;
                    l.sed[i] = (l.sed[i] - m).max(0.0);
                    l.sed[j] = (l.sed[j] + m).max(0.0);
                    worst = worst.max(over);
                }
            }
        }
    }
    worst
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
        2 => &[(0.3, 0.16), (0.7, 0.7)],
        _ => &[(0.08, 0.04), (0.25, 0.15), (0.67, 0.7)],
    };
    let mut carry: Option<(Vec<f32>, Vec<f32>, usize)> = None;
    let mut done = None;
    let mut sinks = Vec::new();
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
        incise(&mut l, ((iterations as f32 * its) as u32).max(2), kt * k, if i + 1 == levels { 0.09 } else { 0.0 }, &mut sinks, seed.wrapping_add(i as u32 * 7919));
        if i > 0 {
            for s in sinks.iter_mut() {
                let (x, z) = (*s as usize % n, *s as usize / n);
                *s = (z * 2 * sizes[i - 1] + x * 2) as u32;
            }
            for (h, o) in l.h.iter_mut().zip(&pyramid[i]) {
                *h -= o;
            }
            carry = Some((l.h, l.sed, n));
        } else {
            done = Some(l);
        }
    }
    let mut l = done.unwrap();
    let count = ((l.n * l.n) as f32 * 0.075 * (iterations as f32 / 60.0).min(1.6)) as u32;
    droplets(&mut l, count, strength.min(1.5), seed);
    settle(&mut l);
    for (a, b) in g.sediment.iter_mut().zip(&l.sed) {
        *a += b;
    }
    let sed = l.sed;
    g.h = l.h;
    crags(g, &sed, strength, seed);
}

/// Bare steep rock breaks along joints and layers: buttresses, gullies and ledges down to the size of a few cells. Soil and scree stay smooth.
fn crags(g: &mut Grid, sed: &[f32], strength: f32, seed: u32) {
    let (n, cell, half) = (g.n, g.cell(), g.size * 0.5);
    let (lo, hi) = g.range();
    let amp = 8.5 * strength.min(1.2) * ((hi - lo) / 300.0).sqrt().clamp(0.2, 1.1);
    let noise = Noise::new(seed ^ 0xC4A6);
    let fr = Fractal { freq: 1.0 / (cell * 26.0).max(58.0), octaves: 6.0, gain: 0.56, lacunarity: 2.03, warp: 0.35 }.limited(cell * 1.4);
    let layer = (cell * 5.0).max(9.0);
    let src = g.h.clone();
    for z in 1..n - 1 {
        let wz = F4::splat(z as f32 * cell - half);
        for x in (1..n - 1).step_by(4) {
            let count = 4.min(n - 1 - x);
            let mut w = [0.0f32; 4];
            for (k, w) in w.iter_mut().enumerate().take(count) {
                let i = z * n + x + k;
                let slope = ((src[i + 1] - src[i - 1]).powi(2) + (src[i + n] - src[i - n]).powi(2)).sqrt() / (2.0 * cell);
                *w = smoothstep(0.62, 1.15, slope) * (1.0 - (sed[i] * 1.5).min(1.0));
            }
            if w == [0.0; 4] {
                continue;
            }
            let wx = (x as f32) * cell - half;
            let px = F4::new([wx, wx + cell, wx + 2.0 * cell, wx + 3.0 * cell]);
            let r = fr.ridged(&noise, px, wz, 0.55).array();
            let slow = noise.at4(px * (1.0 / 170.0), wz * (1.0 / 170.0), 60).v.array();
            for k in 0..count {
                if w[k] > 0.0 {
                    let i = z * n + x + k;
                    // layers of hard and soft rock, slightly tilted, come out as ledges where the slow noise allows
                    let t = (src[i] + 0.14 * (wx + k as f32 * cell) + slow[k] * 14.0) / layer;
                    let f = t - t.floor();
                    let ledge = (smoothstep(0.2, 0.8, f) - f) * layer * 0.55 * smoothstep(-0.25, 0.35, slow[k]);
                    g.h[i] += w[k] * ((r[k] - 0.42) * amp + ledge * strength.min(1.0));
                }
            }
        }
    }
}

/// Rivers leave rows of needles, one cell wide, along low crests. Frost would have taken them: whatever stands out too far from the mean of
/// its neighbours is brought down, while faces and valleys are not touched.
fn blunt(l: &mut Level) {
    let n = l.n;
    let limit = 0.22 * l.cell;
    for _ in 0..6 {
        for z in 1..n - 1 {
            let (up, rest) = l.h[(z - 1) * n..(z + 2) * n].split_at_mut(n);
            let (row, down) = rest.split_at_mut(n);
            for x in 1..n - 1 {
                let over = row[x] - 0.25 * (row[x - 1] + row[x + 1] + up[x] + down[x]) - limit;
                if over > 0.0 {
                    row[x] -= over;
                }
            }
        }
    }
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
    // tile after tile keeps the ground of consecutive drops in the cache, three rounds let gullies of one tile reach the next
    const ROUNDS: usize = 3;
    let tiles = (n / 40).max(1);
    let side = (max - 1.0) / tiles as f32;
    for drop in 0..count as usize {
        let t = (drop as u64 * (ROUNDS * tiles * tiles) as u64 / count as u64) as usize % (tiles * tiles);
        let (tx, tz) = ((t % tiles) as f32, (t / tiles) as f32);
        let (mut x, mut z) = (1.0 + (tx + rng.f64() as f32) * side, 1.0 + (tz + rng.f64() as f32) * side);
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
    let talus = angle_deg.to_radians().tan();
    for it in 0..iterations {
        if slump(&mut l, talus, it % 2 == 1) < cell * 0.02 {
            break;
        }
    }
    g.h = l.h;
    g.sediment = l.sed;
}
