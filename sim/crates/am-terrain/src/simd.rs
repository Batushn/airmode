//! Four lanes of f32/u32. Uses wasm SIMD in the browser and plain arrays elsewhere (tests, tools), with identical results.
use std::ops::{Add, Mul, Sub};

#[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
mod imp {
    use core::arch::wasm32::*;
    #[derive(Clone, Copy)]
    pub struct F4(v128);
    #[derive(Clone, Copy)]
    pub struct U4(v128);
    #[allow(clippy::should_implement_trait)]
    impl F4 {
        #[inline(always)]
        pub fn splat(v: f32) -> Self { F4(f32x4_splat(v)) }
        #[inline(always)]
        pub fn new(a: [f32; 4]) -> Self { F4(f32x4(a[0], a[1], a[2], a[3])) }
        #[inline(always)]
        pub fn add(self, o: Self) -> Self { F4(f32x4_add(self.0, o.0)) }
        #[inline(always)]
        pub fn sub(self, o: Self) -> Self { F4(f32x4_sub(self.0, o.0)) }
        #[inline(always)]
        pub fn mul(self, o: Self) -> Self { F4(f32x4_mul(self.0, o.0)) }
        #[inline(always)]
        pub fn div(self, o: Self) -> Self { F4(f32x4_div(self.0, o.0)) }
        #[inline(always)]
        pub fn min(self, o: Self) -> Self { F4(f32x4_pmin(self.0, o.0)) }
        #[inline(always)]
        pub fn max(self, o: Self) -> Self { F4(f32x4_pmax(self.0, o.0)) }
        #[inline(always)]
        pub fn sqrt(self) -> Self { F4(f32x4_sqrt(self.0)) }
        #[inline(always)]
        pub fn floor(self) -> Self { F4(f32x4_floor(self.0)) }
        /// Two's complement bits of the integer part. Input must be a whole number.
        #[inline(always)]
        pub fn to_int(self) -> U4 { U4(i32x4_trunc_sat_f32x4(self.0)) }
        #[inline(always)]
        pub fn array(self) -> [f32; 4] { [f32x4_extract_lane::<0>(self.0), f32x4_extract_lane::<1>(self.0), f32x4_extract_lane::<2>(self.0), f32x4_extract_lane::<3>(self.0)] }
    }
    impl U4 {
        #[inline(always)]
        pub fn splat(v: u32) -> Self { U4(u32x4_splat(v)) }
        #[inline(always)]
        pub fn wadd(self, o: Self) -> Self { U4(i32x4_add(self.0, o.0)) }
        #[inline(always)]
        pub fn wmul(self, o: Self) -> Self { U4(i32x4_mul(self.0, o.0)) }
        #[inline(always)]
        pub fn xor(self, o: Self) -> Self { U4(v128_xor(self.0, o.0)) }
        #[inline(always)]
        pub fn shr(self, k: u32) -> Self { U4(u32x4_shr(self.0, k)) }
        #[inline(always)]
        pub fn low16(self) -> F4 { F4(f32x4_convert_i32x4(v128_and(self.0, u32x4_splat(0xffff)))) }
    }
}
#[cfg(not(all(target_arch = "wasm32", target_feature = "simd128")))]
mod imp {
    #[derive(Clone, Copy)]
    pub struct F4([f32; 4]);
    #[derive(Clone, Copy)]
    pub struct U4([u32; 4]);
    #[inline(always)]
    fn map(a: [f32; 4], b: [f32; 4], f: impl Fn(f32, f32) -> f32) -> F4 { F4([f(a[0], b[0]), f(a[1], b[1]), f(a[2], b[2]), f(a[3], b[3])]) }
    #[inline(always)]
    fn umap(a: [u32; 4], b: [u32; 4], f: impl Fn(u32, u32) -> u32) -> U4 { U4([f(a[0], b[0]), f(a[1], b[1]), f(a[2], b[2]), f(a[3], b[3])]) }
    #[allow(clippy::should_implement_trait)]
    impl F4 {
        #[inline(always)]
        pub fn splat(v: f32) -> Self { F4([v; 4]) }
        #[inline(always)]
        pub fn new(a: [f32; 4]) -> Self { F4(a) }
        #[inline(always)]
        pub fn add(self, o: Self) -> Self { map(self.0, o.0, |a, b| a + b) }
        #[inline(always)]
        pub fn sub(self, o: Self) -> Self { map(self.0, o.0, |a, b| a - b) }
        #[inline(always)]
        pub fn mul(self, o: Self) -> Self { map(self.0, o.0, |a, b| a * b) }
        #[inline(always)]
        pub fn div(self, o: Self) -> Self { map(self.0, o.0, |a, b| a / b) }
        #[inline(always)]
        pub fn min(self, o: Self) -> Self { map(self.0, o.0, f32::min) }
        #[inline(always)]
        pub fn max(self, o: Self) -> Self { map(self.0, o.0, f32::max) }
        #[inline(always)]
        pub fn sqrt(self) -> Self { F4(self.0.map(f32::sqrt)) }
        #[inline(always)]
        pub fn floor(self) -> Self { F4(self.0.map(f32::floor)) }
        #[inline(always)]
        pub fn to_int(self) -> U4 { U4(self.0.map(|v| v as i32 as u32)) }
        #[inline(always)]
        pub fn array(self) -> [f32; 4] { self.0 }
    }
    impl U4 {
        #[inline(always)]
        pub fn splat(v: u32) -> Self { U4([v; 4]) }
        #[inline(always)]
        pub fn wadd(self, o: Self) -> Self { umap(self.0, o.0, u32::wrapping_add) }
        #[inline(always)]
        pub fn wmul(self, o: Self) -> Self { umap(self.0, o.0, u32::wrapping_mul) }
        #[inline(always)]
        pub fn xor(self, o: Self) -> Self { umap(self.0, o.0, |a, b| a ^ b) }
        #[inline(always)]
        pub fn shr(self, k: u32) -> Self { U4(self.0.map(|v| v >> k)) }
        #[inline(always)]
        pub fn low16(self) -> F4 { F4(self.0.map(|v| (v & 0xffff) as f32)) }
    }
}
pub use imp::{F4, U4};

macro_rules! ops {
    ($($t:ident $f:ident),*) => {$(
        impl $t for F4 {
            type Output = F4;
            #[inline(always)]
            fn $f(self, o: F4) -> F4 { F4::$f(self, o) }
        }
        impl $t<f32> for F4 {
            type Output = F4;
            #[inline(always)]
            fn $f(self, o: f32) -> F4 { F4::$f(self, F4::splat(o)) }
        }
    )*};
}
ops!(Add add, Sub sub, Mul mul);
