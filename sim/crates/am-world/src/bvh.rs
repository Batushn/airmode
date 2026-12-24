//! Four-wide bounding volume hierarchy over a triangle soup.
//!
//! Built top down with binned SAH. A node holds the boxes of four children in SoA form (112 bytes) and a leaf is exactly one packet of
//! up to four triangles, so both the box test and the triangle test are one SIMD kernel. Queries run in f32 with a conservative margin;
//! whoever needs a final number (contact point, ray distance) recomputes it in f64 from the packet.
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
    packets: Vec<Tri4>,
    mats: Vec<[u8; 4]>,
}

#[derive(Clone, Copy)]
pub struct Hit {
    pub t: f32,
    pub tri: TriRef,
}

/// A ray prepared for the SIMD kernels.
pub struct RayQ {
    o: V3x4,
    d: V3x4,
    inv: [F4; 3],
    /// Which bound of an axis the ray meets first.
    near: [usize; 3],
}

impl RayQ {
    pub fn new(o: Vec3, d: Vec3) -> RayQ {
        let d = d.to_f32();
        // a zero component would turn into 0 * inf = NaN on a box face
        let safe = d.map(|v| if v.abs() < 1e-18 { if v < 0.0 { -1e-18 } else { 1e-18 } } else { v });
        RayQ { o: V3x4::splat(o.to_f32()), d: V3x4::splat(d), inv: safe.map(|v| F4::splat(1.0 / v)), near: safe.map(|v| (v < 0.0) as usize) }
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

    /// Squared distance from the point `c` to each triangle. Unused lanes give inf or NaN.
    #[inline(always)]
    fn dist2(&self, c: V3x4) -> F4 {
        let (zero, one) = (F4::splat(0.0), F4::splat(1.0));
        let (a, e1, e2) = self.load();
        let p = c.sub(a);
        let n = e1.cross(e2);
        let nn = n.dot(n);
        let v = p.cross(e2).dot(n);
        let w = e1.cross(p).dot(n);
        let inside = zero.le(v) & zero.le(w) & (v + w).le(nn);
        let pn = p.dot(n);
        let plane = (pn * pn).div(nn);
        let seg = |p: V3x4, e: V3x4| {
            let t = p.dot(e).div(e.dot(e)).max(zero).min(one);
            let q = p.sub(e.scale(t));
            q.dot(q)
        };
        let edge = seg(p, e1).min(seg(p, e2)).min(seg(p.sub(e1), e2.sub(e1)));
        inside.select(plane, edge)
    }

    /// Lanes closer than sqrt(r2) to `c`. Same answer as `dist2`, but most candidates of a small sphere are done after the plane test.
    #[inline(always)]
    fn within(&self, c: V3x4, r2: F4) -> u32 {
        let (a, e1, e2) = self.load();
        let p = c.sub(a);
        let n = e1.cross(e2);
        let pn = p.dot(n);
        if (pn * pn).le(r2 * n.dot(n)).bits() == 0 {
            return 0;
        }
        self.dist2(c).le(r2).bits()
    }

    /// Two-sided Moeller-Trumbore. Returns the lanes hit within [0, t_max] and their distances.
    /// The barycentric margin lets neighbours overlap a little: a ray through a shared edge must not slip between them.
    #[inline(always)]
    fn ray(&self, q: &RayQ, t_max: F4) -> (u32, F4) {
        let (a, e1, e2) = self.load();
        let p = q.d.cross(e2);
        let inv = F4::splat(1.0).div(e1.dot(p));
        let s = q.o.sub(a);
        let u = s.dot(p) * inv;
        let c = s.cross(e1);
        let v = q.d.dot(c) * inv;
        let t = e2.dot(c) * inv;
        let lo = F4::splat(-2e-6);
        let hit = lo.le(u) & lo.le(v) & (u + v).le(F4::splat(1.000002)) & F4::splat(0.0).le(t) & t.le(t_max);
        (hit.bits(), t)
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
        let k = 1.0 / (va + vb + vc);
        self.a + ab * (vb * k) + ac * (vc * k)
    }
}

impl Bvh {
    pub fn is_empty(&self) -> bool {
        self.nodes.is_empty()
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
        let mut best = (cap * cap) as f32;
        if self.nodes.is_empty() || best <= 0.0 {
            return cap;
        }
        let (cc, zero) = (V3x4::splat(c.to_f32()), F4::splat(0.0));
        let mut stack = Stack::<(u32, f32)>::new();
        stack.push((0, 0.0));
        let mut found = false;
        while let Some((at, d)) = stack.pop() {
            if d >= best {
                continue;
            }
            if at & LEAF != 0 {
                if let Some(p) = self.packets.get((at & !LEAF) as usize) {
                    for d in p.dist2(cc).array() {
                        if d < best {
                            best = d;
                            found = true;
                        }
                    }
                }
            } else if let Some(n) = self.nodes.get(at as usize) {
                let d = n.dist2(cc, zero);
                push_sorted(&mut stack, d.lt(F4::splat(best)).bits(), &d.array(), &n.child);
            }
        }
        if found {
            (best.sqrt() * 0.9999 - margin(c)).max(0.0) as f64
        } else {
            cap
        }
    }

    /// Nearest triangle hit by the ray within `t_max`.
    pub fn closest(&self, q: &RayQ, t_max: f32) -> Option<Hit> {
        let mut best = Hit { t: t_max, tri: u32::MAX };
        if self.nodes.is_empty() {
            return None;
        }
        let mut stack = Stack::<(u32, f32)>::new();
        stack.push((0, 0.0));
        while let Some((at, near)) = stack.pop() {
            if near > best.t {
                continue;
            }
            if at & LEAF != 0 {
                let i = at & !LEAF;
                if let Some(p) = self.packets.get(i as usize) {
                    let (mut m, t) = p.ray(q, F4::splat(best.t));
                    if m != 0 {
                        let t = t.array();
                        while m != 0 {
                            let l = m.trailing_zeros();
                            if t[l as usize & 3] <= best.t {
                                best = Hit { t: t[l as usize & 3], tri: i * 4 + l };
                            }
                            m &= m - 1;
                        }
                    }
                }
            } else if let Some(n) = self.nodes.get(at as usize) {
                let (m, t) = n.ray(q, F4::splat(best.t));
                push_sorted(&mut stack, m, &t.array(), &n.child);
            }
        }
        (best.tri != u32::MAX).then_some(best)
    }

    /// Visits hits within `t_max` in no particular order until `f` returns true. Returns whether it did.
    pub fn any(&self, q: &RayQ, t_max: f32, mut f: impl FnMut(TriRef) -> bool) -> bool {
        if self.nodes.is_empty() {
            return false;
        }
        let tm = F4::splat(t_max);
        let mut stack = Stack::<u32>::new();
        stack.push(0);
        while let Some(at) = stack.pop() {
            if at & LEAF != 0 {
                let i = at & !LEAF;
                if let Some(p) = self.packets.get(i as usize) {
                    let (mut m, _) = p.ray(q, tm);
                    while m != 0 {
                        if f(i * 4 + m.trailing_zeros()) {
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
        let t = |a: usize, side: usize| (F4::load(&self.b[a][side & 1]) - q.o.0[a]) * q.inv[a];
        let near = t(0, q.near[0]).max(t(1, q.near[1])).max(t(2, q.near[2])).max(F4::splat(0.0));
        let far = t(0, 1 - q.near[0]).min(t(1, 1 - q.near[1])).min(t(2, 1 - q.near[2])) * F4::splat(1.000001);
        ((near.le(far) & near.le(t_max)).bits(), near)
    }
    fn set(&mut self, lane: usize, b: &Aabb, child: u32) {
        let (lo, hi) = (b.lo.array(), b.hi.array());
        for a in 0..3 {
            // room for the rounding of the origin and of the slab test
            let pad = 1e-6 + 2.4e-7 * lo[a].abs().max(hi[a].abs());
            self.b[a][0][lane] = lo[a] - pad;
            self.b[a][1][lane] = hi[a] + pad;
        }
        self.child[lane] = child;
    }
}

// ───────────────────────────── builder

/// Exponent bits that turn a triangle index into an ordinary float: as a denormal it would slow down every SIMD operation it rides along with.
const INDEX_TAG: u32 = 0x4000_0000;

/// Box and index of one triangle, moved around instead of indexed so that every pass over a node is sequential.
#[repr(C, align(16))]
#[derive(Clone, Copy)]
struct Prim {
    lo: [f32; 4],
    hi: [f32; 4],
}
impl Prim {
    fn index(&self) -> usize {
        (self.lo[3].to_bits() & !INDEX_TAG) as usize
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
        let (lo, hi) = (F4::load(&p.lo), F4::load(&p.hi));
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
            let (pl, ph) = (F4::load(&p.lo), F4::load(&p.hi));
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
            let left = |p: &Prim| ((((F4::load(&p.lo) + F4::load(&p.hi) - lo) * k).array()[axis] as usize).min(bins - 1)) < plane;
            let (mut i, mut j) = (0, run.len());
            let empty = Range { first: r.first, len: 0, bounds: Aabb::empty(), centroids: Aabb::empty() };
            let (mut a, mut b) = (empty, empty);
            while i < j {
                let p = run[i];
                let (pl, ph) = (F4::load(&p.lo), F4::load(&p.hi));
                let side = if left(&p) {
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

pub fn build(verts: &[[f32; 3]], tris: &[[u32; 3]], mats: &[u8]) -> Bvh {
    let mut out = Bvh::default();
    if tris.is_empty() {
        return out;
    }
    let corner = |i: u32| verts[i as usize];
    let mut prims: Vec<Prim> = Vec::with_capacity(tris.len());
    for (i, t) in tris.iter().enumerate() {
        let [a, b, c] = t.map(corner).map(|v| F4::load(&[v[0], v[1], v[2], 0.0]));
        let (mut lo, hi) = (a.min(b).min(c).array(), a.max(b).max(c).array());
        lo[3] = f32::from_bits(INDEX_TAG | i as u32);
        prims.push(Prim { lo, hi });
    }
    out.packets.reserve_exact(tris.len() / 3 + 1);
    out.mats.reserve_exact(tris.len() / 3 + 1);
    out.nodes.reserve(tris.len() / 7 + 1);

    let mut todo = vec![(0usize, 0u32, measure(&prims, 0))];
    out.nodes.push(Node::EMPTY);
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
                let id = out.packets.len() as u32;
                let mut p = Tri4::EMPTY;
                let mut m = [0u8; 4];
                for (l, prim) in prims[k.first..k.first + k.len].iter().enumerate() {
                    let t = prim.index();
                    for (v, i) in p.v.iter_mut().zip(tris[t]) {
                        let c = corner(i);
                        for x in 0..3 {
                            v[x][l] = c[x];
                        }
                    }
                    m[l] = mats[t];
                }
                out.packets.push(p);
                out.mats.push(m);
                id | LEAF
            } else {
                let id = out.nodes.len();
                out.nodes.push(Node::EMPTY);
                todo.push((id, depth + 1, *k));
                id as u32
            };
            out.nodes[at].set(lane, &k.bounds, child);
        }
    }
    out.packets.shrink_to_fit();
    out.mats.shrink_to_fit();
    out.nodes.shrink_to_fit();
    out
}
