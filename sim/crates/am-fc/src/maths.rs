//! Fast approximations from Betaflight's `common/maths.c`. The filters and the attitude estimator use them on the real
//! hardware, so their (tiny) errors are part of the behaviour that is being reproduced.
use core::f32::consts::PI;

pub const DEG_TO_RAD: f32 = PI / 180.0;
pub const RAD_TO_DEG: f32 = 180.0 / PI;

/// Splits `x` into a quadrant and a remainder of -0.5..0.5 quarter turns.
/// Rounds halves to even instead of away from zero: it is one wasm instruction, and both quadrants fit at a tie.
#[inline(always)]
fn range_reduce(x: f32) -> (f32, i32) {
    let t = x * core::f32::consts::FRAC_2_PI;
    let q = t.round_ties_even();
    (t - q, q as i32)
}

#[inline(always)]
pub fn sin_cos_approx(x: f32) -> (f32, f32) {
    let (r, q) = range_reduce(x);
    let s = r * r;
    #[allow(clippy::excessive_precision)]
    let sb = r * ((7.756288349628448486328125e-2 * s - 0.6456851959228515625) * s + 1.5707871913909912109375);
    #[allow(clippy::excessive_precision)]
    let cb = ((-2.04083733260631561279296875e-2 * s + 0.25360107421875) * s - 1.2336976528167724609375) * s + 1.0;
    let (sv, cv) = if q & 1 != 0 { (cb, -sb) } else { (sb, cb) };
    if q & 2 != 0 {
        (-sv, -cv)
    } else {
        (sv, cv)
    }
}

pub fn sin_approx(x: f32) -> f32 {
    sin_cos_approx(x).0
}
pub fn cos_approx(x: f32) -> f32 {
    sin_cos_approx(x).1
}

#[allow(clippy::excessive_precision)]
pub fn atan2_approx(y: f32, x: f32) -> f32 {
    let (ax, ay) = (x.abs(), y.abs());
    let big = ax.max(ay);
    let r = if big > 0.0 { ax.min(ay) / big } else { 0.0 };
    let mut res = -((((0.05030176425872175 * r - 0.3099814292351353) * r - 0.14744007058297684) * r - 0.99997356613987) * r - 3.14551665884836e-07)
        / ((0.6444640676891548 * r + 0.1471039133652469) * r + 1.0);
    if ay > ax {
        res = PI / 2.0 - res;
    }
    if x < 0.0 {
        res = PI - res;
    }
    if y < 0.0 {
        res = -res;
    }
    res
}

/// Rounding can push a matrix element a hair past 1, which the C code turns into NaN: the magnitude is limited here.
#[allow(clippy::excessive_precision)]
pub fn acos_approx(x: f32) -> f32 {
    let xa = x.abs().min(1.0);
    let r = (1.0 - xa).sqrt() * (1.5707288 + xa * (-0.2121144 + xa * (0.0742610 - 0.0187293 * xa)));
    if x < 0.0 {
        PI - r
    } else {
        r
    }
}

pub fn apply_deadband(v: f32, deadband: f32) -> f32 {
    if v.abs() < deadband {
        0.0
    } else if v > 0.0 {
        v - deadband
    } else if v < 0.0 {
        v + deadband
    } else {
        v
    }
}

/// Linear map of `x` from `a0..a1` to `b0..b1`, not clamped.
pub fn scale_range(x: f32, a0: f32, a1: f32, b0: f32, b1: f32) -> f32 {
    b0 + (b1 - b0) * (x - a0) / (a1 - a0)
}

/// Wraps an angle in degrees to -180..180.
pub fn wrap_180(deg: f32) -> f32 {
    let r = (deg + 180.0) % 360.0;
    if r < 0.0 {
        r + 180.0
    } else {
        r - 180.0
    }
}

pub fn median7(v: &[f32; 7]) -> f32 {
    let mut s = *v;
    for i in 1..s.len() {
        let mut k = i;
        while k > 0 && s[k - 1] > s[k] {
            s.swap(k - 1, k);
            k -= 1;
        }
    }
    s[3]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn approximations_stay_within_the_documented_errors() {
        for i in -4000..4000 {
            let x = i as f32 * 0.0031;
            let (s, c) = sin_cos_approx(x);
            assert!((s - x.sin()).abs() < 1.2e-5 && (c - x.cos()).abs() < 1.2e-5, "{x}: {s} {c}");
            let r = 1.0 + (i & 7) as f32;
            let a = atan2_approx(r * x.sin(), r * x.cos());
            assert!((a - (r * x.sin()).atan2(r * x.cos())).abs() < 3e-6);
        }
        for i in -100..=100 {
            let x = i as f32 / 100.0;
            assert!((acos_approx(x) - x.acos()).abs() < 7e-5);
        }
        assert_eq!(acos_approx(1.0001), 0.0);
    }

    #[test]
    fn helpers() {
        assert_eq!(median7(&[5.0, 1.0, 9.0, 3.0, 7.0, 2.0, 8.0]), 5.0);
        assert_eq!(wrap_180(190.0), -170.0);
        assert_eq!(wrap_180(-190.0), 170.0);
        assert_eq!(apply_deadband(0.5, 0.1), 0.4);
        assert_eq!(apply_deadband(-0.05, 0.1), 0.0);
        assert_eq!(scale_range(0.25, 0.0, 0.5, 0.5, 1.0), 0.75);
    }
}
