//! Turns the triangles a sphere touches into a handful of contacts a solver can live with.
use am_core::{Contact, Vec3};
use core::mem::MaybeUninit;

/// Contacts per sphere. A corner needs three, one more for something moving against it.
pub const MAX_CONTACTS: usize = 4;
const MAX_CANDIDATES: usize = 48;
/// cos 4 deg: normals closer than this are one contact.
const SAME_NORMAL: f64 = 0.9976;

#[derive(Clone, Copy)]
pub struct Candidate {
    pub point: Vec3,
    pub normal: Vec3,
    pub depth: f64,
    pub material: u8,
    /// Index of the moving object, or `STATIC`.
    pub body: u32,
}
pub const STATIC: u32 = u32::MAX;

pub struct Gather {
    a: [MaybeUninit<Candidate>; MAX_CANDIDATES],
    n: usize,
}

impl Gather {
    #[inline(always)]
    pub fn new() -> Gather {
        Gather { a: [MaybeUninit::uninit(); MAX_CANDIDATES], n: 0 }
    }
    fn get(&self, i: usize) -> Candidate {
        debug_assert!(i < self.n);
        // SAFETY: only called with i < n, and every slot below n was written by `add`.
        unsafe { self.a[i].assume_init() }
    }
    #[inline]
    pub fn add(&mut self, c: Candidate) {
        if self.n < MAX_CANDIDATES {
            self.a[self.n] = MaybeUninit::new(c);
            self.n += 1;
            return;
        }
        // Very dense mesh: the shallowest one is the one nobody misses.
        let low = (0..self.n).min_by(|&i, &j| self.get(i).depth.total_cmp(&self.get(j).depth)).unwrap_or(0);
        if self.get(low).depth < c.depth {
            self.a[low] = MaybeUninit::new(c);
        }
    }

    /// Picks contacts from the deepest down and drops everything an already picked contact takes care of.
    ///
    /// Moving the sphere out along contact i by its depth clears everything on or below the plane of i. So a triangle whose nearest
    /// point lies on or below that plane is redundant. This is what removes the ghost bumps on flat triangulated floors: the neighbours
    /// of the triangle under the sphere are touched at their edges with tilted normals, but those edges lie in the plane of the floor.
    #[inline]
    pub fn finish(mut self, center: Vec3, radius: f64, velocity: impl Fn(u32, Vec3) -> Vec3, out: &mut Vec<Contact>) {
        // f32 vertices are rounded to 2^-24 of their coordinate, two rounded floors must still count as coplanar
        let eps = (5e-3 * radius).max(1e-5) + 2.5e-7 * center.x.abs().max(center.y.abs()).max(center.z.abs());
        let first = out.len();
        while self.n > 0 && out.len() - first < MAX_CONTACTS {
            let mut top = 0;
            for i in 1..self.n {
                if self.get(i).depth > self.get(top).depth {
                    top = i;
                }
            }
            let c = self.get(top);
            out.push(Contact { point: c.point, normal: c.normal, depth: c.depth, material: c.material, velocity: velocity(c.body, c.point) });
            let mut keep = 0;
            for i in 0..self.n {
                let k = self.get(i);
                if i != top && (k.point - c.point).dot(c.normal) > eps && k.normal.dot(c.normal) < SAME_NORMAL {
                    self.a[keep] = MaybeUninit::new(k);
                    keep += 1;
                }
            }
            self.n = keep;
        }
    }
}
