//! Four f32 lanes: wasm simd128, SSE2, or a plain array on anything else.
//! `min`/`max` have no defined NaN behaviour (it differs between the backends), callers must not depend on it.
//! Comparisons with NaN are false everywhere, which the triangle tests do rely on.
#![allow(unused_unsafe)]
use core::ops::{Add, BitAnd, BitOr, Mul, Sub};

#[cfg(target_arch = "x86_64")]
mod imp {
    use core::arch::x86_64::*;
    pub type V = __m128;
    #[inline(always)]
    pub fn splat(v: f32) -> V {
        unsafe { _mm_set1_ps(v) }
    }
    #[inline(always)]
    pub fn load(a: &[f32; 4]) -> V {
        unsafe { _mm_loadu_ps(a.as_ptr()) }
    }
    #[inline(always)]
    pub fn store(v: V) -> [f32; 4] {
        let mut a = [0.0f32; 4];
        unsafe { _mm_storeu_ps(a.as_mut_ptr(), v) };
        a
    }
    macro_rules! bin {
        ($($name:ident $f:ident),*) => { $(#[inline(always)] pub fn $name(a: V, b: V) -> V { unsafe { $f(a, b) } })* };
    }
    bin!(add _mm_add_ps, sub _mm_sub_ps, mul _mm_mul_ps, div _mm_div_ps, min _mm_min_ps, max _mm_max_ps, le _mm_cmple_ps, lt _mm_cmplt_ps, and _mm_and_ps, or _mm_or_ps);
    #[inline(always)]
    pub fn sqrt(a: V) -> V {
        unsafe { _mm_sqrt_ps(a) }
    }
    #[inline(always)]
    pub fn bits(a: V) -> u32 {
        unsafe { _mm_movemask_ps(a) as u32 }
    }
    #[inline(always)]
    pub fn select(m: V, a: V, b: V) -> V {
        unsafe { _mm_or_ps(_mm_and_ps(m, a), _mm_andnot_ps(m, b)) }
    }
}

#[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
mod imp {
    use core::arch::wasm32::*;
    pub type V = v128;
    #[inline(always)]
    pub fn splat(v: f32) -> V {
        f32x4_splat(v)
    }
    #[inline(always)]
    pub fn load(a: &[f32; 4]) -> V {
        unsafe { v128_load(a.as_ptr() as *const v128) }
    }
    #[inline(always)]
    pub fn store(v: V) -> [f32; 4] {
        let mut a = [0.0f32; 4];
        unsafe { v128_store(a.as_mut_ptr() as *mut v128, v) };
        a
    }
    macro_rules! bin {
        ($($name:ident $f:ident),*) => { $(#[inline(always)] pub fn $name(a: V, b: V) -> V { $f(a, b) })* };
    }
    // pmin/pmax map to one x86 instruction, the NaN-propagating min/max need several
    bin!(add f32x4_add, sub f32x4_sub, mul f32x4_mul, div f32x4_div, min f32x4_pmin, max f32x4_pmax, le f32x4_le, lt f32x4_lt, and v128_and, or v128_or);
    #[inline(always)]
    pub fn sqrt(a: V) -> V {
        f32x4_sqrt(a)
    }
    #[inline(always)]
    pub fn bits(a: V) -> u32 {
        i32x4_bitmask(a) as u32
    }
    #[inline(always)]
    pub fn select(m: V, a: V, b: V) -> V {
        v128_bitselect(a, b, m)
    }
}

#[cfg(not(any(target_arch = "x86_64", all(target_arch = "wasm32", target_feature = "simd128"))))]
mod imp {
    pub type V = [f32; 4];
    #[inline(always)]
    pub fn splat(v: f32) -> V {
        [v; 4]
    }
    #[inline(always)]
    pub fn load(a: &[f32; 4]) -> V {
        *a
    }
    #[inline(always)]
    pub fn store(v: V) -> [f32; 4] {
        v
    }
    fn mask(b: bool) -> f32 {
        f32::from_bits(if b { u32::MAX } else { 0 })
    }
    macro_rules! bin {
        ($($name:ident $f:expr),*) => { $(#[inline(always)] pub fn $name(a: V, b: V) -> V {
            let f: fn(f32, f32) -> f32 = $f;
            [f(a[0], b[0]), f(a[1], b[1]), f(a[2], b[2]), f(a[3], b[3])]
        })* };
    }
    bin!(add |x, y| x + y, sub |x, y| x - y, mul |x, y| x * y, div |x, y| x / y,
        min |x, y| if x < y { x } else { y }, max |x, y| if x > y { x } else { y },
        le |x, y| mask(x <= y), lt |x, y| mask(x < y),
        and |x, y| f32::from_bits(x.to_bits() & y.to_bits()), or |x, y| f32::from_bits(x.to_bits() | y.to_bits()));
    #[inline(always)]
    pub fn sqrt(a: V) -> V {
        a.map(f32::sqrt)
    }
    #[inline(always)]
    pub fn bits(a: V) -> u32 {
        (0..4).map(|i| (a[i].to_bits() >> 31) << i).sum()
    }
    #[inline(always)]
    pub fn select(m: V, a: V, b: V) -> V {
        core::array::from_fn(|i| if m[i].to_bits() != 0 { a[i] } else { b[i] })
    }
}

#[derive(Clone, Copy)]
pub struct F4(imp::V);

impl F4 {
    #[inline(always)]
    pub fn splat(v: f32) -> F4 {
        F4(imp::splat(v))
    }
    #[inline(always)]
    pub fn load(a: &[f32; 4]) -> F4 {
        F4(imp::load(a))
    }
    #[inline(always)]
    pub fn array(self) -> [f32; 4] {
        imp::store(self.0)
    }
    #[inline(always)]
    pub fn min(self, o: F4) -> F4 {
        F4(imp::min(self.0, o.0))
    }
    #[inline(always)]
    pub fn max(self, o: F4) -> F4 {
        F4(imp::max(self.0, o.0))
    }
    #[inline(always)]
    pub fn div(self, o: F4) -> F4 {
        F4(imp::div(self.0, o.0))
    }
    #[inline(always)]
    pub fn sqrt(self) -> F4 {
        F4(imp::sqrt(self.0))
    }
    #[inline(always)]
    pub fn abs(self) -> F4 {
        self.max(F4::splat(0.0) - self)
    }
    #[inline(always)]
    pub fn le(self, o: F4) -> F4 {
        F4(imp::le(self.0, o.0))
    }
    #[inline(always)]
    pub fn lt(self, o: F4) -> F4 {
        F4(imp::lt(self.0, o.0))
    }
    /// Lanes of `a` where the comparison result `self` is true, else `b`.
    #[inline(always)]
    pub fn select(self, a: F4, b: F4) -> F4 {
        F4(imp::select(self.0, a.0, b.0))
    }
    /// Sign bit of every lane, lane 0 in bit 0. Meant for comparison results.
    #[inline(always)]
    pub fn bits(self) -> u32 {
        imp::bits(self.0)
    }
}
impl Add for F4 {
    type Output = F4;
    #[inline(always)]
    fn add(self, o: F4) -> F4 {
        F4(imp::add(self.0, o.0))
    }
}
impl Sub for F4 {
    type Output = F4;
    #[inline(always)]
    fn sub(self, o: F4) -> F4 {
        F4(imp::sub(self.0, o.0))
    }
}
impl Mul for F4 {
    type Output = F4;
    #[inline(always)]
    fn mul(self, o: F4) -> F4 {
        F4(imp::mul(self.0, o.0))
    }
}
impl BitAnd for F4 {
    type Output = F4;
    #[inline(always)]
    fn bitand(self, o: F4) -> F4 {
        F4(imp::and(self.0, o.0))
    }
}
impl BitOr for F4 {
    type Output = F4;
    #[inline(always)]
    fn bitor(self, o: F4) -> F4 {
        F4(imp::or(self.0, o.0))
    }
}

/// Three-component vector with four lanes per component.
#[derive(Clone, Copy)]
pub struct V3x4(pub [F4; 3]);

impl V3x4 {
    #[inline(always)]
    pub fn splat(v: [f32; 3]) -> V3x4 {
        V3x4([F4::splat(v[0]), F4::splat(v[1]), F4::splat(v[2])])
    }
    #[inline(always)]
    pub fn load(v: &[[f32; 4]; 3]) -> V3x4 {
        V3x4([F4::load(&v[0]), F4::load(&v[1]), F4::load(&v[2])])
    }
    #[inline(always)]
    pub fn sub(self, o: V3x4) -> V3x4 {
        V3x4([self.0[0] - o.0[0], self.0[1] - o.0[1], self.0[2] - o.0[2]])
    }
    #[inline(always)]
    pub fn dot(self, o: V3x4) -> F4 {
        self.0[0] * o.0[0] + self.0[1] * o.0[1] + self.0[2] * o.0[2]
    }
    #[inline(always)]
    pub fn cross(self, o: V3x4) -> V3x4 {
        let ([a, b, c], [x, y, z]) = (self.0, o.0);
        V3x4([b * z - c * y, c * x - a * z, a * y - b * x])
    }
    #[inline(always)]
    pub fn scale(self, s: F4) -> V3x4 {
        V3x4([self.0[0] * s, self.0[1] * s, self.0[2] * s])
    }
}
