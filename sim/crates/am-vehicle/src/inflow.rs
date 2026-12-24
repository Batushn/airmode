//! Universal induced velocity curve of an annulus: `v / vh` as a function of the axial speed `x = Vc / vh` (climb positive)
//! and the edgewise speed `m = Vt / vh`, valid from fast climb through hover, vortex ring state and turbulent wake to the windmill brake state.
//!
//! Momentum theory has no solution for -2 < x < 0, so the axial curve there is empirical (see docs/PHYSICS.md, "Induced velocity").
use am_core::{clamp, smoothstep};

const NU: usize = 65;
const NW: usize = 25;

/// Axial curve in descent as nodes of (x, through flow (Vc + v) / vh).
/// Anchors: hover 1, a plateau with a weak minimum near -0.5, a rise around -1.2 where small fixed pitch rotors lose about 20 % of their thrust,
/// ideal autorotation (no net flow) at x = -1.71 and the momentum theory of the windmill brake state from x = -2.2 on.
const AXIAL: [(f64, f64); 12] = [
    (0.0, 1.0),
    (-0.25, 0.965),
    (-0.5, 0.96),
    (-0.75, 1.02),
    (-1.0, 1.12),
    (-1.2, 1.15),
    (-1.4, 0.95),
    (-1.6, 0.38),
    (-1.71, 0.0),
    (-1.85, -0.55),
    (-2.0, -0.98),
    (-2.2, -1.55825),
];

fn windmill(x: f64) -> f64 {
    let a = x * 0.5;
    -a - (a * a - 1.0).max(0.0).sqrt()
}

/// `v / vh` in pure axial flow.
fn axial(x: f64) -> f64 {
    if x >= 0.0 {
        return -x * 0.5 + (x * x * 0.25 + 1.0).sqrt();
    }
    if x <= -2.2 {
        return windmill(x);
    }
    // monotone-ish cubic (Catmull-Rom with non uniform spacing) through the nodes
    let n = AXIAL.len();
    let mut i = 0;
    while i + 2 < n && x < AXIAL[i + 1].0 {
        i += 1;
    }
    let (x0, y0) = AXIAL[i];
    let (x1, y1) = AXIAL[i + 1];
    let slope = |k: usize| -> f64 {
        if k == 0 {
            // d(x + v)/dx of the climb branch at hover
            0.5
        } else if k == n - 1 {
            let e = 1e-4;
            1.0 + (windmill(-2.2 - e) - windmill(-2.2 + e)) / (-2.0 * e)
        } else {
            (AXIAL[k + 1].1 - AXIAL[k - 1].1) / (AXIAL[k + 1].0 - AXIAL[k - 1].0)
        }
    };
    let h = x1 - x0;
    let t = (x - x0) / h;
    let (t2, t3) = (t * t, t * t * t);
    let y = y0 * (2.0 * t3 - 3.0 * t2 + 1.0) + slope(i) * h * (t3 - 2.0 * t2 + t) + y1 * (-2.0 * t3 + 3.0 * t2) + slope(i + 1) * h * (t3 - t2);
    y - x
}

/// Mild axial curve used once edgewise flow blows the vortex ring away (Leishman's fit with unity hover factor).
fn axial_mild(x: f64) -> f64 {
    if x >= 0.0 {
        axial(x)
    } else if x <= -2.0 {
        windmill(x)
    } else {
        1.0 + x * (-1.125 + x * (-1.372 + x * (-1.718 - 0.655 * x)))
    }
}

/// `v / vh` for any combination of axial and edgewise flow.
fn solve(x: f64, m: f64) -> f64 {
    let g0 = axial_mild(x);
    let b = 1.0 / g0 - g0;
    // v * sqrt(m^2 + (v + b)^2) = 1 has one root because b > -2
    let (mut lo, mut hi) = (0.0, 4.0);
    for _ in 0..50 {
        let v = 0.5 * (lo + hi);
        if v * (m * m + (v + b) * (v + b)).sqrt() < 1.0 {
            lo = v;
        } else {
            hi = v;
        }
    }
    let v = 0.5 * (lo + hi);
    let ring = 1.0 / (1.0 + (m / 0.75).powi(4));
    v * (1.0 + ring * (axial(x) / g0 - 1.0))
}

/// How deep a rotor is in vortex ring state, 0..1.
pub fn vrs_intensity(x: f64, m: f64) -> f64 {
    let d = smoothstep(-0.35, -1.15, x) * (1.0 - smoothstep(-1.55, -2.3, x));
    d / (1.0 + (m / 0.75).powi(4))
}

/// Table of `v / vh * sqrt(1 + x^2 + m^2)` over compactified coordinates, so that both hover and "wind much faster than wake" are covered without limits.
pub struct InflowTable {
    g: [[f32; NW]; NU],
}

impl InflowTable {
    pub fn new() -> Box<Self> {
        let mut t = Box::new(InflowTable { g: [[1.0; NW]; NU] });
        for (i, row) in t.g.iter_mut().enumerate() {
            let u = clamp(-1.0 + 2.0 * i as f64 / (NU - 1) as f64, -0.995, 0.995);
            let x = u / (1.0 - u.abs());
            for (j, c) in row.iter_mut().enumerate() {
                let w = clamp(j as f64 / (NW - 1) as f64, 0.0, 0.995);
                let m = w / (1.0 - w);
                *c = (solve(x, m) * (1.0 + x * x + m * m).sqrt()) as f32;
            }
        }
        t
    }

    /// Induced velocity of a ring whose loading corresponds to `v * |V'| = h2` (signed). Same sign as `h2`.
    #[inline(always)]
    pub fn velocity(&self, h2: f32, vc: f32, vt: f32) -> f32 {
        let a = h2.abs() + 1e-6;
        let vh = a.sqrt();
        let x = if h2 < 0.0 { -vc } else { vc };
        let u = (x / (vh + x.abs()) + 1.0) * (0.5 * (NU - 1) as f32);
        let w = vt / (vh + vt) * (NW - 1) as f32;
        let i = (u as usize).min(NU - 2);
        let j = (w as usize).min(NW - 2);
        let (fu, fw) = (u - i as f32, w - j as f32);
        let (r0, r1) = (&self.g[i], &self.g[i + 1]);
        let g = (r0[j] * (1.0 - fw) + r0[j + 1] * fw) * (1.0 - fu) + (r1[j] * (1.0 - fw) + r1[j + 1] * fw) * fu;
        h2 * g / (a + vc * vc + vt * vt).sqrt()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn axial_curve_is_continuous_and_matches_momentum_theory_outside_vrs() {
        assert!((axial(0.0) - 1.0).abs() < 1e-9);
        assert!((axial(2.0) - (2f64.sqrt() - 1.0)).abs() < 1e-9);
        assert!((axial(-3.0) - (1.5 - 1.25f64.sqrt())).abs() < 1e-9);
        let mut last = axial(0.5);
        let mut x = 0.5;
        while x > -4.0 {
            x -= 0.002;
            let v = axial(x);
            assert!((v - last).abs() < 0.02, "jump at {x}: {last} -> {v}");
            last = v;
        }
    }

    #[test]
    fn table_reproduces_the_solution() {
        let t = InflowTable::new();
        for &(vc, vt) in &[(0.0, 0.0), (5.0, 0.0), (0.0, 12.0), (-4.0, 1.0), (-9.0, 0.5), (-20.0, 0.0), (15.0, 25.0), (-3.0, 20.0)] {
            let vh = 7.0f64;
            let want = vh * solve(vc / vh, vt / vh);
            let got = t.velocity((vh * vh) as f32, vc as f32, vt as f32) as f64;
            assert!((got - want).abs() < 0.03 * vh, "vc {vc} vt {vt}: {got} vs {want}");
        }
        assert!(t.velocity(-49.0, 0.0, 0.0) < -6.9);
        assert!(t.velocity(0.0, 0.0, 0.0) == 0.0);
    }
}
