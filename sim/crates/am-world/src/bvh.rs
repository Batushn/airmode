//! Four-wide bounding volume hierarchy over a triangle soup.
//!
//! Built top down with binned SAH. A node holds the boxes of four children in SoA form (112 bytes) and a leaf is exactly one packet of
//! up to four triangles, so both the box test and the triangle test are one SIMD kernel. The kernels work in f32 and only sort out what
//! cannot matter, with room for their rounding. Everything that decides (contact point, ray hit) is computed in f64 from the packet.
use crate::simd::{F4, V3x4};
use am_core::{vec3, Vec3};
use core::mem::MaybeUninit;

const LEAF: u32 = 1 << 31;
/// Coordinates of unused lanes. Far enough to fail every test, small enough that its square overflows to infinity without making NaN boxes.
const FAR: f32 = 1e30;
const BINS: usize = 16;
/// Below this depth the builder stops trusting the SAH and halves, which bounds the depth and with it the traversal stack.
const SAH_DEPTH: u32 = 28;
const STACK: usize = 192;

#[repr(C, align(16))]
#[derive(Clone, Copy)]
struct Node {
    /// `b[axis][0 = min, 1 = max][lane]`
    b: [[[f32; 4]; 2]; 3],
    child: [u32; 4],
}

#[repr(C, align(16))]
#[derive(Clone, Copy)]
pub struct Tri4 {
    /// Corners rather than edges: neighbours then share bit-identical points and stay watertight and exactly coplanar.
    v: [[[f32; 4]; 3]; 3],
}

/// One triangle in f64, `e1` and `e2` are the edges from `a`.
#[derive(Clone, Copy)]
pub struct Tri {
    pub a: Vec3,
    pub e1: Vec3,
    pub e2: Vec3,
}

/// Address of a triangle: packet * 4 + lane.
pub type TriRef = u32;

#[derive(Default)]
pub struct Bvh {
    nodes: Vec<Node>,
    packets: Pieces<Tri4>,
    mats: Vec<[u8; 4]>,
    count: usize,
}

#[derive(Clone, Copy)]
pub struct Hit {
    pub t: f64,
    pub tri: TriRef,
}

/// A ray prepared for the SIMD kernels and for the exact test.
pub struct RayQ {
    from: Vec3,
    /// Axis along which the ray advances most (last) and the other two.
    axes: [usize; 3],
    /// Shear that turns the ray into that axis, and one over its component along it.
    shear: [f64; 2],
    scale: f64,
    o: V3x4,
    shear4: [F4; 2],
    scale4: F4,
    /// Rounding of the origin.
    slack: F4,
    /// Origin as seen by the lower and by the upper bounds of the boxes, moved apart by that rounding.
    sides: [[F4; 3]; 2],
    inv: [F4; 3],
    /// Which bound of an axis the ray meets first.
    near: [usize; 3],
}

impl RayQ {
    pub fn new(from: Vec3, d: Vec3) -> RayQ {
        let v = [d.x, d.y, d.z];
        let main = if v[0].abs() > v[1].abs() && v[0].abs() > v[2].abs() { 0 } else if v[1].abs() > v[2].abs() { 1 } else { 2 };
        let axes = [(main + 1) % 3, (main + 2) % 3, main];
        let (shear, scale) = ([v[axes[0]] / v[main], v[axes[1]] / v[main]], 1.0 / v[main]);
        // a zero component would turn into 0 * inf = NaN on a box face
        let safe = d.to_f32().map(|v| if v.abs() < 1e-18 { if v < 0.0 { -1e-18 } else { 1e-18 } } else { v });
        let o = from.to_f32();
        let slack = o[0].abs().max(o[1].abs()).max(o[2].abs()) * 1.2e-7;
        RayQ {
            from,
            axes,
            shear,
            scale,
            o: V3x4::splat(o),
            shear4: shear.map(|v| F4::splat(v as f32)),
            scale4: F4::splat(scale as f32),
            slack: F4::splat(slack),
            sides: [slack, -slack].map(|e| o.map(|v| F4::splat(v + e))),
            inv: safe.map(|v| F4::splat(1.0 / v)),
            near: safe.map(|v| (v < 0.0) as usize),
        }
    }
}

/// Fixed stack without the cost of clearing it on each of the many small queries.
struct Stack<T: Copy> {
    a: [MaybeUninit<T>; STACK],
    n: usize,
}
impl<T: Copy> Stack<T> {
    #[inline(always)]
    fn new() -> Self {
        Stack { a: [MaybeUninit::uninit(); STACK], n: 0 }
    }
    #[inline(always)]
    fn push(&mut self, v: T) {
        if self.n < STACK {
            self.a[self.n] = MaybeUninit::new(v);
            self.n += 1;
        }
    }
    #[inline(always)]
    fn pop(&mut self) -> Option<T> {
        if self.n == 0 {
            return None;
        }
        self.n -= 1;
        // SAFETY: every slot below `n` was written by `push`.
        Some(unsafe { self.a[self.n].assume_init() })
    }
}

impl Tri4 {
    const EMPTY: Tri4 = Tri4 { v: [[[FAR; 4]; 3]; 3] };

    /// First corner and the two edges that leave it.
    #[inline(always)]
    fn load(&self) -> (V3x4, V3x4, V3x4) {
        let a = V3x4::load(&self.v[0]);
        (a, V3x4::load(&self.v[1]).sub(a), V3x4::load(&self.v[2]).sub(a))
    }

    /// Lanes closer than sqrt(r2) to `c`, and a few that are up to 3 % further away: the caller measures exactly.
    ///
    /// The normal of a thin triangle is little more than rounding noise in f32, and with a corner metres away that noise moves the plane
    /// by millimetres. Every comparison therefore has room for the rounding of the lengths that went into it.
    #[inline(always)]
    fn within(&self, c: V3x4, r2: F4) -> u32 {
        const ROOM: f32 = 17.0 * NOISE * NOISE;
        let (a, e1, e2) = self.load();
        let p = c.sub(a);
        let n = e1.cross(e2);
        let (pn, nn, pp, a1, a2) = (p.dot(n), n.dot(n), p.dot(p), e1.dot(e1), e2.dot(e2));
        // (r + noise)^2 <= 17/16 r^2 + 17 noise^2
        let r2 = r2 * F4::splat(1.0625);
        let near = (pn * pn).le(r2 * nn + pp * a1 * a2 * F4::splat(ROOM));
        // most candidates of a small sphere are done here
        if near.bits() == 0 {
            return 0;
        }
        let close = edges2(p, e1, e2, a1, a2).le(r2 + (pp + a1 + a2) * F4::splat(ROOM));
        (near & (close | inside(p, e1, e2, n, nn, pp, a1 + a2))).bits()
    }

    /// Distance to each triangle, rounded down by whatever the arithmetic can be off. Unused lanes give inf or NaN.
    #[inline(always)]
    fn distance(&self, c: V3x4) -> F4 {
        let (a, e1, e2) = self.load();
        let p = c.sub(a);
        let n = e1.cross(e2);
        let (nn, pp, a1, a2) = (n.dot(n), p.dot(p), e1.dot(e1), e2.dot(e2));
        let noise = F4::splat(NOISE);
        let edge = edges2(p, e1, e2, a1, a2).sqrt();
        let height = nn.sqrt();
        // no point of a triangle is further from its edges than it is high
        let plane = (p.dot(n).abs() - (pp * a1 * a2).sqrt() * noise).div(height).max(edge - height.div(a1.max(a2).sqrt()));
        let over = inside(p, e1, e2, n, nn, pp, a1 + a2) & F4::splat(0.0).lt(nn);
        over.select(plane, edge).min(edge) - (pp + a1 + a2).sqrt() * noise
    }

    /// Lanes that `hit` has to look at: the ray passes through the triangle, or next to it by no more than rounding, and some part of
    /// the triangle is within [0, t_max].
    #[inline(always)]
    fn ray(&self, q: &RayQ, t_max: F4) -> u32 {
        let [u, v, w] = q.axes;
        let corner = |i: usize| {
            let p = V3x4::load(&self.v[i]).sub(q.o).0;
            (p[u] - q.shear4[0] * p[w], p[v] - q.shear4[1] * p[w], p[w])
        };
        let ((ax, ay, az), (bx, by, bz), (cx, cy, cz)) = (corner(0), corner(1), corner(2));
        let (ea, eb, ec) = (cx * by - cy * bx, ax * cy - ay * cx, bx * ay - by * ax);
        let size = ax.abs() + ay.abs() + bx.abs() + by.abs() + cx.abs() + cy.abs();
        let deep = az.abs().max(bz.abs()).max(cz.abs());
        let room = size * ((size + deep) * F4::splat(NOISE) + q.slack);
        let low = F4::splat(0.0) - room;
        let through = (low.le(ea) & low.le(eb) & low.le(ec)) | (ea.le(room) & eb.le(room) & ec.le(room));
        let (ta, tb, tc) = (az * q.scale4, bz * q.scale4, cz * q.scale4);
        let slack = (deep * F4::splat(NOISE) + q.slack) * q.scale4.abs();
        let reach = (F4::splat(0.0) - slack).le(ta.max(tb).max(tc)) & ta.min(tb).min(tc).le(t_max + slack);
        (through & reach).bits()
    }

    /// Distance at which the ray crosses the triangle, two-sided.
    ///
    /// Woop, Benthin, Wald: Watertight Ray/Triangle Intersection (2013). The triangle is sheared so that the ray becomes an axis, then
    /// the signs of three edge functions decide. Neighbours compute the function of their shared edge from the same numbers, so a ray
    /// cannot slip between them.
    #[inline]
    fn hit(&self, lane: usize, q: &RayQ) -> Option<f64> {
        let l = lane & 3;
        let from = [q.from.x, q.from.y, q.from.z];
        let [a, b, c] = [0, 1, 2].map(|i| {
            let p = |k: usize| self.v[i][k][l] as f64 - from[k];
            let w = p(q.axes[2]);
            [p(q.axes[0]) - q.shear[0] * w, p(q.axes[1]) - q.shear[1] * w, w]
        });
        let (ea, eb, ec) = (c[0] * b[1] - c[1] * b[0], a[0] * c[1] - a[1] * c[0], b[0] * a[1] - b[1] * a[0]);
        let through = (ea >= 0.0 && eb >= 0.0 && ec >= 0.0) || (ea <= 0.0 && eb <= 0.0 && ec <= 0.0);
        let sum = ea + eb + ec;
        (through && sum != 0.0).then(|| (ea * a[2] + eb * b[2] + ec * c[2]) / sum * q.scale)
    }

    /// Calls `f` for the lanes closer than sqrt(r2).
    #[inline(always)]
    fn visit(&self, mats: &[u8; 4], c: V3x4, r2: F4, f: &mut impl FnMut(&Tri4, usize, u8)) {
        let mut m = self.within(c, r2);
        while m != 0 {
            let l = m.trailing_zeros() as usize & 3;
            f(self, l, mats[l]);
            m &= m - 1;
        }
    }

    pub fn tri(&self, lane: usize) -> Tri {
        let l = lane & 3;
        let [a, b, c] = self.v.map(|v| vec3(v[0][l] as f64, v[1][l] as f64, v[2][l] as f64));
        Tri { a, e1: b - a, e2: c - a }
    }
}

/// Rounding of an f32 length after a handful of operations, relative to the largest length involved.
const NOISE: f32 = 5e-7;

/// Squared distance from `p` (relative to the first corner) to the nearest edge. a1, a2: squared lengths of e1, e2.
#[inline(always)]
fn edges2(p: V3x4, e1: V3x4, e2: V3x4, a1: F4, a2: F4) -> F4 {
    let (zero, one) = (F4::splat(0.0), F4::splat(1.0));
    let seg = |p: V3x4, e: V3x4, ee: F4| {
        let q = p.sub(e.scale(p.dot(e).div(ee).max(zero).min(one)));
        q.dot(q)
    };
    let e3 = e2.sub(e1);
    seg(p, e1, a1).min(seg(p, e2, a2)).min(seg(p.sub(e1), e3, e3.dot(e3)))
}

/// Is the foot of `p` on the plane inside the triangle, or outside by no more than rounding? `ee`: squared length of the edges.
#[inline(always)]
fn inside(p: V3x4, e1: V3x4, e2: V3x4, n: V3x4, nn: F4, pp: F4, ee: F4) -> F4 {
    let v = p.cross(e2).dot(n);
    let w = e1.cross(p).dot(n);
    let room = (pp * nn * ee).sqrt() * F4::splat(NOISE);
    let low = F4::splat(0.0) - room;
    low.le(v) & low.le(w) & (v + w).le(nn + room + room)
}

/// Sphere prepared for the SIMD kernels: centre and squared radius with the numeric margin on top.
#[inline(always)]
fn probe(c: Vec3, r: f64) -> (V3x4, F4) {
    let r = r as f32 * 1.0001 + margin(c);
    (V3x4::splat(c.to_f32()), F4::splat(r * r))
}

const LOCAL_PACKETS: usize = 16;

/// Copies of the triangles around the craft. Its fourteen or so collision spheres then test a few packets each instead of walking the
/// whole tree again and again, and the copy stays good for as long as the craft stays inside the region.
pub struct Local {
    at: Vec3,
    /// Holds every triangle that touches a sphere of this radius around `at`. Negative: nothing collected.
    reach: f64,
    /// Triangles, or None when there were too many.
    len: Option<usize>,
    packets: [Tri4; LOCAL_PACKETS],
    mats: [[u8; 4]; LOCAL_PACKETS],
}

impl Default for Local {
    fn default() -> Self {
        Local { at: Vec3::ZERO, reach: -1.0, len: None, packets: [Tri4::EMPTY; LOCAL_PACKETS], mats: [[0; 4]; LOCAL_PACKETS] }
    }
}

impl Local {
    #[inline(always)]
    pub fn covers(&self, c: Vec3, r: f64) -> bool {
        let slack = self.reach - r;
        slack >= 0.0 && (c - self.at).len2() <= slack * slack
    }
    pub fn collect(&mut self, bvh: &Bvh, at: Vec3, reach: f64) {
        let mut n = 0;
        bvh.overlap(at, reach, |p, l, m| {
            if n < LOCAL_PACKETS * 4 {
                for (to, from) in self.packets[n / 4].v.iter_mut().zip(&p.v) {
                    for x in 0..3 {
                        to[x][n % 4] = from[x][l];
                    }
                }
                self.mats[n / 4][n % 4] = m;
            }
            n += 1;
        });
        self.at = at;
        self.reach = reach;
        self.len = (n <= LOCAL_PACKETS * 4).then_some(n);
        if n % 4 != 0 && n < LOCAL_PACKETS * 4 {
            for corner in &mut self.packets[n / 4].v {
                for x in corner {
                    x[n % 4..].fill(FAR);
                }
            }
        }
    }
    /// Is there a triangle closer than `r`? None when the region cannot answer.
    pub fn near(&self, c: Vec3, r: f64) -> Option<bool> {
        let n = self.len.filter(|_| self.covers(c, r))?;
        let (cc, r2) = probe(c, r);
        Some(self.packets.iter().take(n.div_ceil(4)).any(|p| p.within(cc, r2) != 0))
    }
    /// Like `Bvh::overlap`. Returns false when the region cannot answer and the tree has to.
    #[inline]
    pub fn overlap(&self, c: Vec3, r: f64, mut f: impl FnMut(&Tri4, usize, u8)) -> bool {
        let Some(n) = self.len.filter(|_| self.covers(c, r)) else { return false };
        let (cc, r2) = probe(c, r);
        for (p, m) in self.packets.iter().zip(&self.mats).take(n.div_ceil(4)) {
            p.visit(m, cc, r2, &mut f);
        }
        true
    }
}

impl Tri {
    pub fn normal(&self) -> Vec3 {
        self.e1.cross(self.e2)
    }
    /// Closest point on the triangle (Ericson, Real-Time Collision Detection 5.1.5).
    pub fn closest(&self, p: Vec3) -> Vec3 {
        let (ab, ac) = (self.e1, self.e2);
        let ap = p - self.a;
        let (d1, d2) = (ab.dot(ap), ac.dot(ap));
        if d1 <= 0.0 && d2 <= 0.0 {
            return self.a;
        }
        let bp = ap - ab;
        let (d3, d4) = (ab.dot(bp), ac.dot(bp));
        if d3 >= 0.0 && d4 <= d3 {
            return self.a + ab;
        }
        let vc = d1 * d4 - d3 * d2;
        if vc <= 0.0 && d1 >= 0.0 && d3 <= 0.0 {
            return self.a + ab * (d1 / (d1 - d3));
        }
        let cp = ap - ac;
        let (d5, d6) = (ab.dot(cp), ac.dot(cp));
        if d6 >= 0.0 && d5 <= d6 {
            return self.a + ac;
        }
        let vb = d5 * d2 - d1 * d6;
        if vb <= 0.0 && d2 >= 0.0 && d6 <= 0.0 {
            return self.a + ac * (d2 / (d2 - d6));
        }
        let va = d3 * d6 - d5 * d4;
        if va <= 0.0 && d4 >= d3 && d5 >= d6 {
            return self.a + ab + (ac - ab) * ((d4 - d3) / ((d4 - d3) + (d5 - d6)));
        }
        // Straight down onto the plane. The textbook weights (vb, vc) lose all their digits on a long thin triangle.
        let n = self.normal();
        p - n * (ap.dot(n) / n.len2().max(f64::MIN_POSITIVE))
    }
}

impl Bvh {
    pub fn is_empty(&self) -> bool {
        self.nodes.is_empty()
    }
    /// Number of triangles.
    pub fn len(&self) -> usize {
        self.count
    }
    /// All triangles, in the order of the tree.
    pub fn prims(&self) -> impl Iterator<Item = Prim> + '_ {
        let lane = |p: &Tri4, m: &[u8; 4], l: usize| Prim::new(p.v[0].map(|v| v[l]), p.v[1].map(|v| v[l]), p.v[2].map(|v| v[l]), m[l]);
        self.packets.iter().zip(&self.mats).flat_map(move |(p, m)| (0..4).filter(|&l| p.v[0][0][l] < FAR).map(move |l| lane(p, m, l)))
    }
    pub fn material(&self, r: TriRef) -> u8 {
        self.mats.get(r as usize >> 2).map_or(0, |m| m[r as usize & 3])
    }
    pub fn tri(&self, r: TriRef) -> Tri {
        self.packets.get(r as usize >> 2).unwrap_or(&Tri4::EMPTY).tri(r as usize & 3)
    }

    /// Calls `f` for every triangle closer than `r` to `c` (and for a few that are a hair further away).
    #[inline]
    pub fn overlap(&self, c: Vec3, r: f64, mut f: impl FnMut(&Tri4, usize, u8)) {
        if self.nodes.is_empty() {
            return;
        }
        let (cc, r2) = probe(c, r);
        let zero = F4::splat(0.0);
        let mut stack = Stack::<u32>::new();
        let mut at = 0u32;
        loop {
            if at & LEAF != 0 {
                let i = (at & !LEAF) as usize;
                if let (Some(p), Some(mats)) = (self.packets.get(i), self.mats.get(i)) {
                    p.visit(mats, cc, r2, &mut f);
                }
            } else if let Some(n) = self.nodes.get(at as usize) {
                let mut m = n.dist2(cc, zero).le(r2).bits();
                while m != 0 {
                    stack.push(n.child[m.trailing_zeros() as usize & 3]);
                    m &= m - 1;
                }
            }
            match stack.pop() {
                Some(n) => at = n,
                None => return,
            }
        }
    }

    /// Distance to the nearest triangle, rounded down by the numeric margin, or `cap` when nothing is closer.
    pub fn distance(&self, c: Vec3, cap: f64) -> f64 {
        let mut best = cap as f32;
        if self.nodes.is_empty() || !(best > 0.0) {
            return cap;
        }
        let (cc, zero) = (V3x4::splat(c.to_f32()), F4::splat(0.0));
        let mut stack = Stack::<(u32, f32)>::new();
        stack.push((0, 0.0));
        let mut found = false;
        while let Some((at, d)) = stack.pop() {
            if d >= best * best {
                continue;
            }
            if at & LEAF != 0 {
                if let Some(p) = self.packets.get((at & !LEAF) as usize) {
                    for d in p.distance(cc).array() {
                        if d < best {
                            best = d.max(0.0);
                            found = true;
                        }
                    }
                }
            } else if let Some(n) = self.nodes.get(at as usize) {
                let d = n.dist2(cc, zero);
                push_sorted(&mut stack, d.lt(F4::splat(best * best)).bits(), &d.array(), &n.child);
            }
        }
        if found {
            (best - margin(c)).max(0.0) as f64
        } else {
            cap
        }
    }

    /// Nearest triangle hit by the ray within `t_max`.
    pub fn closest(&self, q: &RayQ, t_max: f64) -> Option<Hit> {
        let mut best = Hit { t: t_max, tri: u32::MAX };
        if self.nodes.is_empty() {
            return None;
        }
        let mut limit = up(t_max);
        let mut stack = Stack::<(u32, f32)>::new();
        stack.push((0, 0.0));
        while let Some((at, near)) = stack.pop() {
            if near > limit {
                continue;
            }
            if at & LEAF != 0 {
                let i = at & !LEAF;
                if let Some(p) = self.packets.get(i as usize) {
                    let mut m = p.ray(q, F4::splat(limit));
                    while m != 0 {
                        let l = m.trailing_zeros();
                        if let Some(t) = p.hit(l as usize, q).filter(|t| *t >= 0.0 && *t <= best.t) {
                            best = Hit { t, tri: i * 4 + l };
                            limit = up(t);
                        }
                        m &= m - 1;
                    }
                }
            } else if let Some(n) = self.nodes.get(at as usize) {
                let (m, t) = n.ray(q, F4::splat(limit));
                push_sorted(&mut stack, m, &t.array(), &n.child);
            }
        }
        (best.tri != u32::MAX).then_some(best)
    }

    /// Visits hits within `t_max` in no particular order until `f` returns true. Returns whether it did.
    pub fn any(&self, q: &RayQ, t_max: f64, mut f: impl FnMut(TriRef) -> bool) -> bool {
        if self.nodes.is_empty() {
            return false;
        }
        let tm = F4::splat(up(t_max));
        let mut stack = Stack::<u32>::new();
        stack.push(0);
        while let Some(at) = stack.pop() {
            if at & LEAF != 0 {
                let i = at & !LEAF;
                if let Some(p) = self.packets.get(i as usize) {
                    let mut m = p.ray(q, tm);
                    while m != 0 {
                        let l = m.trailing_zeros();
                        if p.hit(l as usize, q).is_some_and(|t| t >= 0.0 && t <= t_max) && f(i * 4 + l) {
                            return true;
                        }
                        m &= m - 1;
                    }
                }
            } else if let Some(n) = self.nodes.get(at as usize) {
                let (mut m, _) = n.ray(q, tm);
                while m != 0 {
                    stack.push(n.child[m.trailing_zeros() as usize & 3]);
                    m &= m - 1;
                }
            }
        }
        false
    }
}

/// Never less than `t`.
fn up(t: f64) -> f32 {
    t as f32 * 1.000_000_2
}

/// How far an f32 distance computed around `c` can be off, metres.
#[inline(always)]
fn margin(c: Vec3) -> f32 {
    2e-5 + 5e-7 * c.x.abs().max(c.y.abs()).max(c.z.abs()) as f32
}

/// Pushes the lanes of `m` so that the one with the smallest key is popped first.
#[inline(always)]
fn push_sorted(stack: &mut Stack<(u32, f32)>, mut m: u32, key: &[f32; 4], child: &[u32; 4]) {
    let start = stack.n;
    while m != 0 {
        let l = m.trailing_zeros() as usize & 3;
        m &= m - 1;
        let k = key[l];
        let mut i = stack.n;
        stack.push((child[l], k));
        while i > start && i < STACK {
            // SAFETY: slots start..=i were pushed above.
            let prev = unsafe { stack.a[i - 1].assume_init() };
            if prev.1 >= k {
                break;
            }
            stack.a.swap(i - 1, i);
            i -= 1;
        }
    }
}

impl Node {
    const EMPTY: Node = Node { b: [[[FAR; 4]; 2]; 3], child: [LEAF - 1; 4] };

    /// Squared distance from a point to the four boxes.
    #[inline(always)]
    fn dist2(&self, c: V3x4, zero: F4) -> F4 {
        let axis = |a: usize| {
            let d = (F4::load(&self.b[a][0]) - c.0[a]).max(c.0[a] - F4::load(&self.b[a][1])).max(zero);
            d * d
        };
        axis(0) + axis(1) + axis(2)
    }
    #[inline(always)]
    fn ray(&self, q: &RayQ, t_max: F4) -> (u32, F4) {
        let t = |a: usize, side: usize| (F4::load(&self.b[a][side & 1]) - q.sides[side & 1][a]) * q.inv[a];
        let near = t(0, q.near[0]).max(t(1, q.near[1])).max(t(2, q.near[2])).max(F4::splat(0.0));
        let far = t(0, 1 - q.near[0]).min(t(1, 1 - q.near[1])).min(t(2, 1 - q.near[2])) * F4::splat(1.000001);
        ((near.le(far) & near.le(t_max)).bits(), near)
    }
    fn set(&mut self, lane: usize, b: &Aabb, child: u32) {
        let (lo, hi) = (b.lo.array(), b.hi.array());
        for a in 0..3 {
            // room for the rounding of the slab test
            let pad = 1e-6 + 2.4e-7 * lo[a].abs().max(hi[a].abs());
            self.b[a][0][lane] = lo[a] - pad;
            self.b[a][1][lane] = hi[a] + pad;
        }
        self.child[lane] = child;
    }
}

// ───────────────────────────── builder

/// Exponent bits that turn a material into an ordinary float: as a denormal it would slow down every SIMD operation it rides along with.
const TAG: u32 = 0x4000_0000;

/// One triangle on its way into the tree: three corners and the tagged material. The builder moves triangles around instead of indices,
/// so every pass over a node is sequential, and a map never exists in more than this and the finished tree.
#[derive(Clone, Copy)]
pub struct Prim([f32; 10]);
impl Prim {
    pub fn new(a: [f32; 3], b: [f32; 3], c: [f32; 3], material: u8) -> Prim {
        Prim([a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], f32::from_bits(TAG | material as u32)])
    }
    fn material(&self) -> u8 {
        self.0[9].to_bits() as u8
    }
    pub fn corners(&self) -> [[f32; 3]; 3] {
        let v = &self.0;
        [[v[0], v[1], v[2]], [v[3], v[4], v[5]], [v[6], v[7], v[8]]]
    }
    /// Lowest and highest corner. The fourth lane holds whatever comes next in memory.
    #[inline(always)]
    fn bounds(&self) -> (F4, F4) {
        let v = &self.0;
        let (a, b, c) = (F4::load(&[v[0], v[1], v[2], v[3]]), F4::load(&[v[3], v[4], v[5], v[6]]), F4::load(&[v[6], v[7], v[8], v[9]]));
        (a.min(b).min(c), a.max(b).max(c))
    }
}

#[derive(Clone, Copy)]
struct Aabb {
    lo: F4,
    hi: F4,
}
impl Aabb {
    fn empty() -> Aabb {
        Aabb { lo: F4::splat(f32::MAX), hi: F4::splat(-f32::MAX) }
    }
    #[inline(always)]
    fn grow(&mut self, lo: F4, hi: F4) {
        self.lo = self.lo.min(lo);
        self.hi = self.hi.max(hi);
    }
    #[inline(always)]
    fn area(&self) -> f32 {
        let d = (self.hi - self.lo).array();
        if d[0] < 0.0 {
            return 0.0;
        }
        d[0] * d[1] + d[1] * d[2] + d[2] * d[0]
    }
}

/// A run of prims with its box and the box of its (doubled) centroids.
#[derive(Clone, Copy)]
struct Range {
    first: usize,
    len: usize,
    bounds: Aabb,
    centroids: Aabb,
}

fn measure(prims: &[Prim], first: usize) -> Range {
    let mut r = Range { first, len: prims.len(), bounds: Aabb::empty(), centroids: Aabb::empty() };
    for p in prims {
        let (lo, hi) = p.bounds();
        r.bounds.grow(lo, hi);
        r.centroids.grow(lo + hi, lo + hi);
    }
    r
}

/// Leaves are packets of four, so half-filled packets have to cost as much as full ones.
fn packets(n: u32) -> f32 {
    n.div_ceil(4) as f32
}

fn split(prims: &mut [Prim], r: &Range, sah: bool) -> (Range, Range) {
    let run = &mut prims[r.first..r.first + r.len];
    let ext = (r.centroids.hi - r.centroids.lo).array();
    let lo = r.centroids.lo;
    let bins = if r.len > 64 { BINS } else { 8 };
    if sah && ext[0].max(ext[1]).max(ext[2]) > 0.0 {
        let scale = [0, 1, 2, 3].map(|a| if a < 3 && ext[a] > 0.0 { bins as f32 * 0.9999 / ext[a] } else { 0.0 });
        let k = F4::load(&scale);
        let mut boxes = [[Aabb::empty(); BINS]; 3];
        let mut count = [[0u32; BINS]; 3];
        for p in run.iter() {
            let (pl, ph) = p.bounds();
            let b = ((pl + ph - lo) * k).array();
            for a in 0..3 {
                let i = (b[a] as usize).min(bins - 1);
                boxes[a][i].grow(pl, ph);
                count[a][i] += 1;
            }
        }
        let mut best = (f32::INFINITY, 0usize, 0usize);
        for a in (0..3).filter(|&a| ext[a] > 0.0) {
            let mut right = [0.0f32; BINS];
            let (mut acc, mut n) = (Aabb::empty(), 0);
            for i in (1..bins).rev() {
                acc.grow(boxes[a][i].lo, boxes[a][i].hi);
                n += count[a][i];
                right[i] = if n == 0 { f32::INFINITY } else { acc.area() * packets(n) };
            }
            let (mut acc, mut n) = (Aabb::empty(), 0);
            for i in 1..bins {
                acc.grow(boxes[a][i - 1].lo, boxes[a][i - 1].hi);
                n += count[a][i - 1];
                let cost = acc.area() * packets(n) + right[i];
                if n > 0 && cost < best.0 {
                    best = (cost, a, i);
                }
            }
        }
        if best.0.is_finite() {
            let (axis, plane) = (best.1, best.2);
            let (mut i, mut j) = (0, run.len());
            let empty = Range { first: r.first, len: 0, bounds: Aabb::empty(), centroids: Aabb::empty() };
            let (mut a, mut b) = (empty, empty);
            while i < j {
                let p = run[i];
                let (pl, ph) = p.bounds();
                let side = if (((pl + ph - lo) * k).array()[axis] as usize).min(bins - 1) < plane {
                    i += 1;
                    &mut a
                } else {
                    j -= 1;
                    run.swap(i, j);
                    &mut b
                };
                side.len += 1;
                side.bounds.grow(pl, ph);
                side.centroids.grow(pl + ph, pl + ph);
            }
            b.first = r.first + a.len;
            if a.len > 0 && b.len > 0 {
                return (a, b);
            }
        }
    }
    // identical centroids or a pathological scene: any balanced split will do
    let mid = (run.len() / 2).next_multiple_of(4).min(run.len() - 1).max(1);
    let (a, b) = run.split_at(mid);
    (measure(a, r.first), measure(b, r.first + mid))
}

/// List that grows, and stays, in pieces of a few hundred kilobytes. Wasm never gives memory back, so what counts is the highest address
/// ever used: pieces fit into the holes that earlier steps left, one block for all the packets of a big map would not.
struct Pieces<T> {
    list: Vec<Vec<T>>,
    len: usize,
}
const PIECE: usize = 4096;

impl<T> Default for Pieces<T> {
    fn default() -> Self {
        Pieces { list: Vec::new(), len: 0 }
    }
}
impl<T> Pieces<T> {
    fn push(&mut self, x: T) {
        if self.len.is_multiple_of(PIECE) {
            self.list.push(Vec::with_capacity(PIECE));
        }
        if let Some(last) = self.list.last_mut() {
            last.push(x);
            self.len += 1;
        }
    }
    #[inline(always)]
    fn get(&self, i: usize) -> Option<&T> {
        self.list.get(i / PIECE)?.get(i % PIECE)
    }
    fn get_mut(&mut self, i: usize) -> Option<&mut T> {
        self.list.get_mut(i / PIECE)?.get_mut(i % PIECE)
    }
    fn iter(&self) -> impl Iterator<Item = &T> {
        self.list.iter().flatten()
    }
}

pub fn build(mut prims: Vec<Prim>) -> Bvh {
    if prims.is_empty() {
        return Bvh::default();
    }
    let count = prims.len();
    let (mut nodes, mut packets, mut mats) = (Pieces::default(), Pieces::default(), Vec::with_capacity(count / 3));

    let mut todo = vec![(0usize, 0u32, measure(&prims, 0))];
    nodes.push(Node::EMPTY);
    while let Some((at, depth, range)) = todo.pop() {
        let mut kids = [range; 4];
        let mut n = 1;
        while n < 4 {
            // open the child with the largest box: that is the one most queries would enter anyway
            let pick = (0..n).filter(|&i| kids[i].len > 4).max_by(|&a, &b| kids[a].bounds.area().total_cmp(&kids[b].bounds.area()));
            let Some(i) = pick else { break };
            let (a, b) = split(&mut prims, &kids[i], depth < SAH_DEPTH);
            kids[i] = a;
            kids[n] = b;
            n += 1;
        }
        for (lane, k) in kids[..n].iter().enumerate() {
            let child = if k.len <= 4 {
                let id = packets.len as u32;
                let mut p = Tri4::EMPTY;
                let mut m = [0u8; 4];
                for (l, prim) in prims[k.first..k.first + k.len].iter().enumerate() {
                    for (v, c) in p.v.iter_mut().zip(prim.corners()) {
                        for x in 0..3 {
                            v[x][l] = c[x];
                        }
                    }
                    m[l] = prim.material();
                }
                packets.push(p);
                mats.push(m);
                id | LEAF
            } else {
                let id = nodes.len;
                nodes.push(Node::EMPTY);
                todo.push((id, depth + 1, *k));
                id as u32
            };
            if let Some(node) = nodes.get_mut(at) {
                node.set(lane, &k.bounds, child);
            }
        }
    }
    drop(prims);
    mats.shrink_to_fit();
    // the nodes fit into the space that `prims` has just left
    let mut flat = Vec::with_capacity(nodes.len);
    for piece in nodes.list {
        flat.extend(piece);
    }
    Bvh { nodes: flat, packets, mats, count }
}
