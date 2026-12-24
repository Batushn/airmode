//! Stick to rate setpoint and throttle curves, from `fc/rc.c`.
use am_core::{clampf, p, Params};

const SETPOINT_RATE_LIMIT: f32 = 1998.0;
const RC_RATE_INCREMENTAL: f32 = 14.54;
const THROTTLE_LOOKUP_LENGTH: usize = 12;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum RatesType {
    Betaflight,
    Raceflight,
    Kiss,
    Actual,
    Quick,
}

/// Rate settings of one axis in Betaflight's integer units.
#[derive(Clone, Copy, Debug)]
pub struct AxisRates {
    pub kind: RatesType,
    pub rc_rate: f32,
    pub super_rate: f32,
    pub expo: f32,
    /// Hard limit of the setpoint, deg/s.
    pub limit: f32,
}

impl AxisRates {
    pub fn from_params(q: &Params, axis: usize) -> Self {
        let axis = axis.min(2);
        AxisRates {
            kind: match q[p::RATES_TYPE] as i32 {
                1 => RatesType::Raceflight,
                2 => RatesType::Kiss,
                3 => RatesType::Actual,
                4 => RatesType::Quick,
                _ => RatesType::Betaflight,
            },
            rc_rate: clampf(q[p::RATES_RC_ROLL + axis], 0.0, 255.0),
            super_rate: clampf(q[p::RATES_SUPER_ROLL + axis], 0.0, 255.0),
            expo: clampf(q[p::RATES_EXPO_ROLL + axis], 0.0, 100.0),
            limit: clampf(q[p::RATES_LIMIT_ROLL + axis], 0.0, SETPOINT_RATE_LIMIT),
        }
    }

    /// `applyRates()`: deg/s before the rate limit.
    pub fn raw(&self, stick: f32) -> f32 {
        let c = stick;
        let abs = c.abs();
        let e = self.expo / 100.0;
        let s = self.super_rate / 100.0;
        let factor = |x: f32| 1.0 / clampf(1.0 - x, 0.01, 1.0);
        match self.kind {
            RatesType::Betaflight => {
                let mut c = c;
                if e > 0.0 {
                    c = c * (abs * abs * abs) * e + c * (1.0 - e);
                }
                let mut rc = self.rc_rate / 100.0;
                if rc > 2.0 {
                    rc += RC_RATE_INCREMENTAL * (rc - 2.0);
                }
                let rate = 200.0 * rc * c;
                // the super factor works on the stick without expo
                rate * factor(abs * s)
            }
            RatesType::Raceflight => {
                let c = (1.0 + 0.01 * self.expo * (c * c - 1.0)) * c;
                let rate = 10.0 * self.rc_rate * c;
                rate * (1.0 + abs * self.super_rate * 0.01)
            }
            RatesType::Kiss => {
                let curve = (c * c * c * e + c * (1.0 - e)) * (self.rc_rate / 1000.0);
                clampf(2000.0 * factor(abs * s) * curve, -SETPOINT_RATE_LIMIT, SETPOINT_RATE_LIMIT)
            }
            RatesType::Actual => {
                let expo = abs * (c * c * c * c * c * e + c * (1.0 - e));
                let center = self.rc_rate * 10.0;
                let movement = (self.super_rate * 10.0 - center).max(0.0);
                c * center + movement * expo
            }
            RatesType::Quick => {
                let rc = self.rc_rate * 2.0;
                if rc <= 0.0 {
                    return 0.0;
                }
                let ratio = (self.super_rate * 10.0).max(rc) / rc;
                let super_factor = (ratio - 1.0) / ratio;
                let curve = abs * abs * abs * e + abs * (1.0 - e);
                clampf(c * rc * factor(curve * super_factor), -SETPOINT_RATE_LIMIT, SETPOINT_RATE_LIMIT)
            }
        }
    }

    /// Setpoint in deg/s for a stick position of -1..1.
    pub fn apply(&self, stick: f32) -> f32 {
        clampf(self.raw(stick), -self.limit, self.limit)
    }

    /// Rate at full stick, not limited: feedforward and Angle mode normalise with it. Never zero, it is a divisor.
    pub fn max_rate(&self) -> f32 {
        self.raw(1.0).max(1.0)
    }
}

/// y of the quadratic Bezier with control points `x` and `y` where its x equals `at`.
fn quadratic_bezier(at: f32, x: [f32; 3], y: [f32; 3]) -> f32 {
    let a = x[0] - 2.0 * x[1] + x[2];
    let b = 2.0 * x[1] - 2.0 * x[0];
    let c = x[0] - at;
    let mut t = 0.0;
    if a.abs() < 1e-6 {
        if b.abs() > 1e-6 {
            t = -c / b;
        }
    } else {
        let disc = b * b - 4.0 * a * c;
        if disc >= 0.0 {
            let t1 = (-b + disc.sqrt()) / (2.0 * a);
            t = if (0.0..=1.0).contains(&t1) { t1 } else { (-b - disc.sqrt()) / (2.0 * a) };
        }
    }
    let t = clampf(t, 0.0, 1.0);
    (1.0 - t) * (1.0 - t) * y[0] + 2.0 * (1.0 - t) * t * y[1] + t * t * y[2]
}

#[derive(Clone, Copy)]
enum ThrottleLimit {
    Off,
    Scale(f32),
    Clip(f32),
}

/// Throttle mid/expo/hover as a lookup table of 12 points, exactly as coarse as on the flight controller.
#[derive(Clone, Copy)]
pub struct ThrottleCurve {
    table: [f32; THROTTLE_LOOKUP_LENGTH],
    limit: ThrottleLimit,
}

impl ThrottleCurve {
    pub fn from_params(q: &Params) -> Self {
        let mid = clampf(q[p::RATES_THR_MID] / 100.0, 0.0, 1.0);
        let expo = clampf(q[p::RATES_THR_EXPO] / 100.0, 0.0, 1.0);
        let hover = clampf(q[p::RATES_THR_HOVER] / 100.0, 0.0, 1.0);
        // the control points move from the diagonal (expo 0) to the height of the hover point (expo 1)
        let c1 = [mid * 0.5, hover * 0.5 * (1.0 + expo)];
        let c2 = [(1.0 + mid) * 0.5, 1.0 + (hover - 1.0) * 0.5 * (1.0 + expo)];
        let table = core::array::from_fn(|i| {
            let x = i as f32 / (THROTTLE_LOOKUP_LENGTH - 1) as f32;
            if x <= mid {
                quadratic_bezier(x, [0.0, c1[0], mid], [0.0, c1[1], hover])
            } else {
                quadratic_bezier(x, [mid, c2[0], 1.0], [hover, c2[1], 1.0])
            }
        });
        let pct = clampf(q[p::RATES_THR_LIMIT_PCT] / 100.0, 0.0, 1.0);
        let limit = match q[p::RATES_THR_LIMIT_TYPE] as i32 {
            1 if pct < 1.0 => ThrottleLimit::Scale(pct),
            2 if pct < 1.0 => ThrottleLimit::Clip(pct),
            _ => ThrottleLimit::Off,
        };
        ThrottleCurve { table, limit }
    }

    pub fn lookup(&self, throttle: f32) -> f32 {
        let x = clampf(throttle, 0.0, 1.0) * (THROTTLE_LOOKUP_LENGTH - 1) as f32;
        let i = (x as usize).min(THROTTLE_LOOKUP_LENGTH - 2);
        self.table[i] + (x - i as f32) * (self.table[i + 1] - self.table[i])
    }

    /// `applyThrottleLimit()`. The mixer applies it after the RC smoothing.
    pub fn limit(&self, throttle: f32) -> f32 {
        match self.limit {
            ThrottleLimit::Off => throttle,
            ThrottleLimit::Scale(f) => throttle * f,
            ThrottleLimit::Clip(f) => throttle.min(f),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use am_core::PARAM_DEFAULTS;

    fn rates(kind: RatesType, rc_rate: f32, super_rate: f32, expo: f32) -> AxisRates {
        AxisRates { kind, rc_rate, super_rate, expo, limit: 1998.0 }
    }

    /// Reference values: `applyRates()` and the throttle table of Betaflight's rc.c, compiled with gcc and printed.
    #[test]
    #[allow(clippy::excessive_precision)]
    fn golden_values_from_the_c_source() {
        use RatesType::*;
        const STICKS: [f32; 4] = [0.1, 0.5, -0.75, 1.0];
        #[rustfmt::skip]
        let golden = [
            (Actual, 7.0, 67.0, 0.0, [13.0, 185.0, -390.0, 670.0]),
            (Actual, 7.0, 67.0, 54.0, [9.7603245, 109.0625, -265.41504, 670.0]),
            (Actual, 20.0, 88.0, 40.0, [24.080273, 206.25, -427.91016, 880.0]),
            (Betaflight, 100.0, 70.0, 0.0, [21.505377, 153.84616, -315.78946, 666.66663]),
            (Betaflight, 100.0, 70.0, 50.0, [10.763442, 86.53846, -224.50656, 666.66663]),
            (Betaflight, 220.0, 80.0, 0.0, [111.0435, 851.33344, -1915.5005, 5108.0015]),
            (Kiss, 100.0, 70.0, 0.0, [21.505381, 153.84616, -315.78946, 666.66669]),
            (Kiss, 90.0, 60.0, 35.0, [12.51383, 94.821419, -207.86934, 450.00006]),
            (Kiss, 150.0, 75.0, 20.0, [26.010815, 204.00002, -469.28577, 1200.0]),
            (Quick, 100.0, 67.0, 0.0, [21.508827, 154.02299, -316.53543, 670.0]),
            (Quick, 70.0, 90.0, 30.0, [14.883554, 104.04624, -233.44136, 900.00006]),
            (Raceflight, 37.0, 80.0, 50.0, [20.179802, 161.875, -346.87497, 666.0]),
            (Raceflight, 60.0, 40.0, 0.0, [62.399998, 360.0, -585.0, 840.0]),
        ];
        for (kind, rc, s, e, want) in golden {
            let r = rates(kind, rc, s, e);
            for (x, want) in STICKS.into_iter().zip(want) {
                assert!((r.raw(x) - want).abs() <= want.abs() * 1e-6, "{kind:?} {rc}/{s}/{e} at {x}: {} instead of {want}", r.raw(x));
            }
        }
        #[rustfmt::skip]
        let throttle = [
            ([50.0, 0.0, 50.0], [0.0, 0.090909094, 0.18181819, 0.27272728, 0.36363637, 0.45454547, 0.54545456, 0.63636363, 0.72727275, 0.81818181, 0.90909088, 1.0]),
            ([50.0, 60.0, 30.0], [0.0, 0.08132232, 0.15074381, 0.20826447, 0.25388432, 0.28760332, 0.32892567, 0.40760329, 0.51404965, 0.64826447, 0.81024796, 1.0]),
            ([35.0, 25.0, 40.0], [0.0, 0.12312364, 0.23275426, 0.3288919, 0.40950659, 0.47625804, 0.54887766, 0.62736571, 0.7117219, 0.80194628, 0.8980391, 0.99999988]),
            ([70.0, 100.0, 20.0], [0.0, 0.048574802, 0.09040311, 0.12548491, 0.15382022, 0.17540902, 0.19025132, 0.19834711, 0.20661159, 0.32415056, 0.58861339, 0.9999997]),
        ];
        for ([mid, expo, hover], want) in throttle {
            let mut q = PARAM_DEFAULTS;
            q[p::RATES_THR_MID] = mid;
            q[p::RATES_THR_EXPO] = expo;
            q[p::RATES_THR_HOVER] = hover;
            for (y, want) in ThrottleCurve::from_params(&q).table.into_iter().zip(want) {
                assert!((y - want).abs() < 3e-7, "{mid}/{expo}/{hover}: {y} instead of {want}");
            }
        }
    }

    #[test]
    fn limits_and_symmetry() {
        for kind in [RatesType::Actual, RatesType::Betaflight, RatesType::Kiss, RatesType::Quick, RatesType::Raceflight] {
            let mut r = rates(kind, 60.0, 90.0, 20.0);
            r.limit = 400.0;
            let mut prev = -401.0;
            for i in -50..=50 {
                let x = i as f32 / 50.0;
                let y = r.apply(x);
                assert_eq!(y, -r.apply(-x));
                assert!(y >= prev && y.abs() <= 400.0);
                prev = y;
            }
            // nothing here may divide by zero
            assert!(rates(kind, 0.0, 0.0, 0.0).raw(1.0).is_finite() && rates(kind, 255.0, 255.0, 100.0).raw(1.0).is_finite());
        }
    }

    #[test]
    fn throttle_curve_shapes() {
        let mut q = PARAM_DEFAULTS;
        let c = ThrottleCurve::from_params(&q);
        for i in 0..=20 {
            let x = i as f32 / 20.0;
            assert!((c.lookup(x) - x).abs() < 1e-5, "default is linear");
        }
        // hover at 30 % throttle on a stick position of 50 %
        q[p::RATES_THR_MID] = 50.0;
        q[p::RATES_THR_HOVER] = 30.0;
        q[p::RATES_THR_EXPO] = 60.0;
        let c = ThrottleCurve::from_params(&q);
        let y = c.lookup(0.5);
        assert!((y - 0.30).abs() < 0.02, "{y}");
        let slope = |x: f32| (c.lookup(x + 0.045) - c.lookup(x - 0.045)) / 0.09;
        assert!(slope(0.5) < slope(0.1) && slope(0.5) < slope(0.95), "expo flattens the curve around hover");
        assert_eq!((c.lookup(0.0), c.lookup(1.0)), (0.0, 1.0));
        q[p::RATES_THR_LIMIT_PCT] = 80.0;
        q[p::RATES_THR_LIMIT_TYPE] = 1.0;
        assert_eq!(ThrottleCurve::from_params(&q).limit(1.0), 0.8);
        q[p::RATES_THR_LIMIT_TYPE] = 2.0;
        assert_eq!(ThrottleCurve::from_params(&q).limit(0.7), 0.7);
        assert_eq!(ThrottleCurve::from_params(&q).limit(0.9), 0.8);
    }
}
