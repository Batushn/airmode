//! Published thrust stand tables against the model: one set of airfoil and motor constants, only part data (kv, resistance, chord ...) differs.
//! `cargo test --release -p am-vehicle --test calibration -- --nocapture` prints the table of docs/PHYSICS.md. Sources are listed there.
use am_core::*;
use am_vehicle::bench_at;

struct Motor {
    kv: f32,
    r: f32,
    i0: f32,
    i0_v: f32,
    mass: f32,
    poles: f32,
    i_max: f32,
}
/// Diameter, pitch and mean chord in m, blades.
struct Prop(f32, f32, f32, f32);
/// Throttle, volts at the ESC, rpm, amps, thrust in g. rpm 0: not published.
type Row = (f32, f64, f32, f32, f32);

struct Set {
    name: &'static str,
    motor: Motor,
    prop: Prop,
    rows: &'static [Row],
    /// Largest error allowed per row in %: thrust, rpm, current.
    limit: [f32; 3],
}

const IN: f32 = 0.0254;

fn sets() -> Vec<Set> {
    vec![
        Set {
            name: "Skystars Koko 2207 1950 kv, Gemfan 51433-3, 6S",
            motor: Motor { kv: 1950.0, r: 0.052, i0: 1.3, i0_v: 16.0, mass: 0.0355, poles: 14.0, i_max: 45.0 },
            prop: Prop(5.1 * IN, 4.3 * IN, 0.0091, 3.0),
            rows: &[
                (0.5, 23.5, 18301.0, 7.0, 497.0),
                (0.6, 23.5, 20592.0, 10.7, 696.0),
                (0.7, 23.4, 24050.0, 16.4, 964.0),
                (0.8, 23.3, 26781.0, 23.7, 1236.0),
                (0.9, 23.2, 29185.0, 32.2, 1465.0),
                (1.0, 23.1, 30474.0, 37.9, 1605.0),
            ],
            limit: [14.0, 8.0, 11.0],
        },
        Set {
            name: "T-Motor F40 Pro IV 1950 kv, T5146-3, 6S",
            motor: Motor { kv: 1950.0, r: 0.065, i0: 1.3, i0_v: 10.0, mass: 0.0308, poles: 14.0, i_max: 45.0 },
            prop: Prop(5.1 * IN, 4.6 * IN, 0.0108, 3.0),
            rows: &[
                (0.5, 24.14, 18862.0, 7.47, 642.0),
                (0.6, 24.07, 21604.0, 11.67, 866.0),
                (0.7, 23.97, 24296.0, 17.31, 1101.0),
                (0.8, 23.88, 26221.0, 22.97, 1285.0),
                (0.9, 23.77, 27950.0, 29.32, 1476.0),
                (1.0, 23.57, 31359.0, 40.48, 1768.0),
            ],
            limit: [11.0, 11.0, 12.0],
        },
        Set {
            name: "T-Motor F40 Pro IV 2400 kv, T5146-3, 4S",
            motor: Motor { kv: 2400.0, r: 0.045, i0: 1.6, i0_v: 10.0, mass: 0.0306, poles: 14.0, i_max: 45.0 },
            prop: Prop(5.1 * IN, 4.6 * IN, 0.0108, 3.0),
            rows: &[
                (0.5, 16.11, 17057.0, 8.39, 512.0),
                (0.6, 16.03, 19485.0, 12.76, 664.0),
                (0.7, 15.94, 21792.0, 18.22, 853.0),
                (0.8, 15.83, 23702.0, 24.74, 1031.0),
                (0.9, 15.73, 25239.0, 30.67, 1158.0),
                (1.0, 15.55, 27649.0, 41.36, 1424.0),
            ],
            limit: [15.0, 11.0, 14.0],
        },
        Set {
            name: "T-Motor 2807 1250 kv, C7.5x4.6x3, 6S",
            motor: Motor { kv: 1250.0, r: 0.0662, i0: 1.15, i0_v: 10.0, mass: 0.0526, poles: 14.0, i_max: 55.0 },
            prop: Prop(7.5 * IN, 4.6 * IN, 0.0185, 3.0),
            rows: &[
                (0.3, 22.22, 6628.0, 2.64, 353.0),
                (0.5, 22.09, 10340.0, 9.69, 887.0),
                (0.7, 21.89, 13186.0, 20.96, 1463.0),
                (0.8, 21.75, 14333.0, 28.24, 1739.0),
                (1.0, 21.46, 15966.0, 44.32, 2178.0),
            ],
            limit: [10.0, 6.0, 11.0],
        },
        Set {
            name: "Hobbywing 2807 1300 kv, HQ 7x4x3, 6S",
            motor: Motor { kv: 1300.0, r: 0.0538, i0: 2.0, i0_v: 24.0, mass: 0.059, poles: 14.0, i_max: 60.0 },
            prop: Prop(7.0 * IN, 4.0 * IN, 0.0203, 3.0),
            rows: &[
                (0.4, 24.0, 10608.0, 6.4, 648.0),
                (0.5, 24.0, 12747.0, 10.7, 966.0),
                (0.6, 24.0, 14736.0, 16.6, 1326.0),
                (0.7, 24.0, 16623.0, 24.6, 1732.0),
                (0.8, 24.0, 18358.0, 34.4, 2162.0),
                (0.9, 24.0, 19775.0, 46.1, 2560.0),
                (1.0, 24.0, 20611.0, 56.7, 2818.0),
            ],
            limit: [9.0, 7.0, 13.0],
        },
        Set {
            name: "T-Motor 3115 900 kv, C10.5x5x3, 6S",
            motor: Motor { kv: 900.0, r: 0.0427, i0: 1.4, i0_v: 10.0, mass: 0.1112, poles: 14.0, i_max: 75.0 },
            prop: Prop(10.5 * IN, 5.0 * IN, 0.0232, 3.0),
            rows: &[
                (0.3, 22.20, 5048.0, 3.69, 593.0),
                (0.5, 22.02, 7815.0, 13.69, 1475.0),
                (0.7, 21.71, 9957.0, 30.46, 2427.0),
                (0.8, 21.52, 10778.0, 41.19, 2853.0),
                (1.0, 21.07, 11873.0, 64.37, 3496.0),
            ],
            limit: [17.0, 8.0, 15.0],
        },
        Set {
            name: "Hobbywing 3115 900 kv, HQ 10x5x3, 6S",
            motor: Motor { kv: 900.0, r: 0.0427, i0: 2.0, i0_v: 24.0, mass: 0.113, poles: 14.0, i_max: 85.0 },
            prop: Prop(10.0 * IN, 5.0 * IN, 0.0264, 3.0),
            rows: &[
                (0.4, 24.0, 6999.0, 7.5, 1089.0),
                (0.5, 24.0, 8663.0, 14.2, 1728.0),
                (0.6, 24.0, 10072.0, 23.0, 2403.0),
                (0.7, 24.0, 11403.0, 34.4, 3152.0),
                (0.8, 24.0, 12713.0, 49.9, 4006.0),
                (0.9, 24.0, 13779.0, 69.8, 4831.0),
                (1.0, 24.0, 14171.0, 80.9, 5177.0),
            ],
            limit: [19.0, 8.0, 11.0],
        },
        Set {
            name: "T-Motor F1404 2900 kv, Gemfan 3028-3, 4S",
            motor: Motor { kv: 2900.0, r: 0.31, i0: 0.4, i0_v: 10.0, mass: 0.00934, poles: 12.0, i_max: 12.0 },
            prop: Prop(3.0 * IN, 2.8 * IN, 0.0083, 3.0),
            rows: &[
                (0.5, 16.79, 18626.0, 1.49, 101.0),
                (0.6, 16.78, 21386.0, 2.16, 134.0),
                (0.7, 16.78, 24257.0, 3.00, 171.0),
                (0.8, 16.76, 26608.0, 3.93, 209.0),
                (0.9, 16.75, 29113.0, 5.10, 253.0),
                (1.0, 16.73, 31327.0, 6.38, 295.0),
            ],
            limit: [5.0, 4.0, 11.0],
        },
        Set {
            name: "T-Motor F1404 2900 kv, HQ T3.5x2x3, 4S",
            motor: Motor { kv: 2900.0, r: 0.31, i0: 0.4, i0_v: 10.0, mass: 0.00934, poles: 12.0, i_max: 12.0 },
            prop: Prop(3.5 * IN, 2.0 * IN, 0.0155, 3.0),
            rows: &[(0.5, 16.79, 16954.0, 1.96, 137.0), (0.7, 16.76, 21611.0, 4.10, 226.0), (1.0, 16.7, 26739.0, 8.49, 350.0)],
            limit: [5.0, 4.0, 9.0],
        },
    ]
}

fn params(s: &Set) -> Params {
    let mut q = PARAM_DEFAULTS;
    q[p::MOTOR_KV] = s.motor.kv;
    q[p::MOTOR_R] = s.motor.r;
    q[p::MOTOR_I0] = s.motor.i0;
    q[p::MOTOR_I0_V] = s.motor.i0_v;
    q[p::MOTOR_MASS] = s.motor.mass;
    q[p::MOTOR_POLES] = s.motor.poles;
    q[p::MOTOR_I_MAX] = s.motor.i_max;
    q[p::MOTOR_K_COOL] = 0.35 * (s.motor.mass / 0.033).powf(0.67);
    q[p::ESC_I_MAX] = 200.0;
    q[p::PROP_DIAMETER] = s.prop.0;
    q[p::PROP_PITCH] = s.prop.1;
    q[p::PROP_CHORD] = s.prop.2;
    q[p::PROP_BLADES] = s.prop.3;
    q[p::PROP_J] = 4.6e-6 * (s.prop.0 / 0.1295).powi(5);
    // workshops are warmer than the standard atmosphere
    q[p::ENV_RHO] = 1.19;
    q[p::ENV_TEMP] = 22.0;
    q
}

#[test]
fn thrust_stands() {
    let mut worst = [0.0f32; 3];
    let mut fail = String::new();
    println!("| Throttle | V | rpm meas. | sim | err | A meas. | sim | err | g meas. | sim | err |");
    println!("| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |");
    for s in sets() {
        println!("| **{}** |", s.name);
        let q = params(&s);
        for &(thr, v, rpm, amps, grams) in s.rows {
            let b = bench_at(&q, thr, v);
            let pct = |sim: f32, meas: f32| if meas > 0.0 { (sim / meas - 1.0) * 100.0 } else { 0.0 };
            let e = [pct(b.thrust_g, grams), pct(b.rpm, rpm), pct(b.current_a, amps)];
            println!(
                "| {:.0} % | {v:.1} | {rpm:.0} | {:.0} | {:+.1} % | {amps:.1} | {:.1} | {:+.1} % | {grams:.0} | {:.0} | {:+.1} % |",
                thr * 100.0,
                b.rpm,
                e[1],
                b.current_a,
                e[2],
                b.thrust_g,
                e[0]
            );
            for k in 0..3 {
                worst[k] = worst[k].max(e[k].abs());
            }
            if (0..3).any(|k| e[k].abs() > s.limit[k]) {
                fail += &format!("{} at {thr}: {:?}\n", s.name, e);
            }
        }
    }
    println!("worst: thrust {:.1} %, rpm {:.1} %, current {:.1} %", worst[0], worst[1], worst[2]);
    assert!(fail.is_empty(), "{fail}");
}

/// Raises the supply voltage at full duty until `f` of the bench point reaches `target`.
fn match_point(q: &Params, target: f32, f: impl Fn(&am_vehicle::BenchPoint) -> f32) -> am_vehicle::BenchPoint {
    let (mut lo, mut hi) = (0.2, 60.0);
    for _ in 0..24 {
        let v = 0.5 * (lo + hi);
        if f(&bench_at(q, 1.0, v)) < target {
            lo = v;
        } else {
            hi = v;
        }
    }
    bench_at(q, 1.0, lo)
}

/// Miniquadtestbench runs: short bursts with a nonlinear throttle, usable as thrust over rpm only.
#[test]
fn thrust_over_rpm() {
    type Run = (&'static str, f32, [(f32, f32); 4]);
    let tests: [Run; 2] = [
        ("Five33 2207 1845 kv, HQ 5x4.3x3, 6S", 1845.0, [(12733.0, 251.0), (21541.0, 720.0), (29822.0, 1352.0), (36535.0, 1960.0)]),
        ("iFlight XING 2306 2350 kv, HQ 5x4.3x3, 4S", 2350.0, [(10558.0, 159.0), (17808.0, 476.0), (24771.0, 920.0), (30225.0, 1379.0)]),
    ];
    println!("| rpm | g meas. | sim | err |\n| ---: | ---: | ---: | ---: |");
    for (name, kv, rows) in tests {
        println!("| **{name}** |");
        let mut q = PARAM_DEFAULTS;
        q[p::MOTOR_KV] = kv;
        q[p::PROP_DIAMETER] = 5.0 * IN;
        q[p::PROP_PITCH] = 4.3 * IN;
        q[p::PROP_CHORD] = 0.0091;
        q[p::ENV_RHO] = 1.19;
        q[p::ESC_I_MAX] = 300.0;
        for (rpm, g) in rows {
            let b = match_point(&q, rpm, |b| b.rpm);
            let e = (b.thrust_g / g - 1.0) * 100.0;
            println!("| {rpm:.0} | {g:.0} | {:.0} | {e:+.1} % |", b.thrust_g);
            assert!((b.rpm / rpm - 1.0).abs() < 0.01 && e.abs() < 13.0, "{name} {rpm}: {e} %");
        }
    }
}

/// 1S whoop motors: the maker lists current and thrust but no rpm, so this checks thrust per ampere.
#[test]
fn whoop_thrust_per_amp() {
    type Case = (&'static str, f32, f32, f32, f32, f32, f32, f32, &'static [(f32, f32)]);
    let cases: [Case; 3] = [
        ("EX0802 25000 kv, Gemfan 1219-3 (31 mm)", 25000.0, 0.105, 0.45, 0.031, 2.3 * IN, 0.0048, 3.0, &[(1.03, 8.4), (1.86, 14.0), (3.05, 21.4), (3.97, 26.6), (4.41, 27.8)]),
        ("EX0802 22000 kv, Gemfan 1219-3 (31 mm)", 22000.0, 0.135, 0.47, 0.031, 2.3 * IN, 0.0048, 3.0, &[(1.06, 8.8), (1.94, 14.8), (3.05, 21.7), (3.68, 24.9)]),
        ("EX0802 22000 kv, 40 mm 4 blade (1636-4)", 22000.0, 0.135, 0.47, 0.040, 2.8 * IN, 0.0055, 4.0, &[(1.0, 9.5), (1.94, 16.5), (3.0, 23.1), (4.04, 28.9), (4.97, 32.8)]),
    ];
    println!("| A | g meas. | sim | err | rpm sim |\n| ---: | ---: | ---: | ---: | ---: |");
    for (name, kv, r, i0, d, pitch, chord, blades, rows) in cases {
        println!("| **{name}** |");
        let mut q = PARAM_DEFAULTS;
        q[p::MOTOR_KV] = kv;
        q[p::MOTOR_R] = r;
        q[p::MOTOR_I0] = i0;
        q[p::MOTOR_I0_V] = 2.0;
        q[p::MOTOR_MASS] = 0.0017;
        q[p::MOTOR_POLES] = 12.0;
        q[p::MOTOR_I_MAX] = 5.0;
        q[p::MOTOR_K_COOL] = 0.05;
        q[p::ESC_I_MAX] = 12.0;
        q[p::ESC_R_ON] = 0.01;
        q[p::PROP_DIAMETER] = d;
        q[p::PROP_PITCH] = pitch;
        q[p::PROP_CHORD] = chord;
        q[p::PROP_BLADES] = blades;
        q[p::PROP_J] = 4.6e-6 * (d / 0.1295).powi(5);
        for &(amps, g) in rows {
            // the maker runs a fixed 3.7 V and changes the throttle
            let (mut lo, mut hi) = (0.05f32, 1.0f32);
            for _ in 0..22 {
                let t = 0.5 * (lo + hi);
                if bench_at(&q, t, 3.7).current_a < amps {
                    lo = t;
                } else {
                    hi = t;
                }
            }
            let b = bench_at(&q, lo, 3.7);
            let e = (b.thrust_g / g - 1.0) * 100.0;
            println!("| {amps:.2} | {g:.1} | {:.1} | {e:+.1} % | {:.0} |", b.thrust_g, b.rpm);
            assert!((b.current_a / amps - 1.0).abs() < 0.05, "{name}: the motor cannot draw {amps} A, only {}", b.current_a);
            assert!(e.abs() < 12.0, "{name} at {amps} A: {e} %");
        }
    }
}
