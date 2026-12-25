//! Published thrust stand tables against the model: one set of airfoil and motor constants, only part data (kv, resistance, chord ...) differs.
//! `cargo test --release -p am-vehicle --test calibration -- --nocapture` prints the table of docs/PHYSICS.md. Sources are listed there.
use am_core::*;
use am_vehicle::bench_at;
use am_vehicle::inflow::InflowTable;
use am_vehicle::rotor::*;
use core::f32::consts::PI;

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
            prop: Prop(5.1 * IN, 4.3 * IN, 0.0087, 3.0),
            rows: &[
                (0.5, 23.5, 18301.0, 7.0, 497.0),
                (0.6, 23.5, 20592.0, 10.7, 696.0),
                (0.7, 23.4, 24050.0, 16.4, 964.0),
                (0.8, 23.3, 26781.0, 23.7, 1236.0),
                (0.9, 23.2, 29185.0, 32.2, 1465.0),
                (1.0, 23.1, 30474.0, 37.9, 1605.0),
            ],
            limit: [25.0, 12.0, 13.0],
        },
        Set {
            name: "T-Motor F40 Pro IV 1950 kv, T5146-3, 6S",
            motor: Motor { kv: 1950.0, r: 0.065, i0: 1.3, i0_v: 10.0, mass: 0.0308, poles: 14.0, i_max: 45.0 },
            prop: Prop(5.1 * IN, 4.6 * IN, 0.0095, 3.0),
            rows: &[
                (0.5, 24.14, 18862.0, 7.47, 642.0),
                (0.6, 24.07, 21604.0, 11.67, 866.0),
                (0.7, 23.97, 24296.0, 17.31, 1101.0),
                (0.8, 23.88, 26221.0, 22.97, 1285.0),
                (0.9, 23.77, 27950.0, 29.32, 1476.0),
                (1.0, 23.57, 31359.0, 40.48, 1768.0),
            ],
            limit: [7.0, 5.0, 17.0],
        },
        Set {
            name: "T-Motor F40 Pro IV 2400 kv, T5146-3, 4S",
            motor: Motor { kv: 2400.0, r: 0.045, i0: 1.6, i0_v: 10.0, mass: 0.0306, poles: 14.0, i_max: 45.0 },
            prop: Prop(5.1 * IN, 4.6 * IN, 0.0095, 3.0),
            rows: &[
                (0.5, 16.11, 17057.0, 8.39, 512.0),
                (0.6, 16.03, 19485.0, 12.76, 664.0),
                (0.7, 15.94, 21792.0, 18.22, 853.0),
                (0.8, 15.83, 23702.0, 24.74, 1031.0),
                (0.9, 15.73, 25239.0, 30.67, 1158.0),
                (1.0, 15.55, 27649.0, 41.36, 1424.0),
            ],
            limit: [11.0, 7.0, 10.0],
        },
        Set {
            name: "T-Motor 2807 1250 kv, C7.5x4.6x3, 6S",
            motor: Motor { kv: 1250.0, r: 0.0662, i0: 1.15, i0_v: 10.0, mass: 0.0526, poles: 14.0, i_max: 55.0 },
            prop: Prop(7.5 * IN, 4.6 * IN, 0.0214, 3.0),
            rows: &[
                (0.3, 22.22, 6628.0, 2.64, 353.0),
                (0.5, 22.09, 10340.0, 9.69, 887.0),
                (0.7, 21.89, 13186.0, 20.96, 1463.0),
                (0.8, 21.75, 14333.0, 28.24, 1739.0),
                (1.0, 21.46, 15966.0, 44.32, 2178.0),
            ],
            limit: [15.0, 8.0, 15.0],
        },
        Set {
            name: "Hobbywing 2807 1300 kv, HQ 7x4x3, 6S",
            motor: Motor { kv: 1300.0, r: 0.0538, i0: 2.0, i0_v: 24.0, mass: 0.059, poles: 14.0, i_max: 60.0 },
            prop: Prop(7.0 * IN, 4.0 * IN, 0.0195, 3.0),
            rows: &[
                (0.4, 24.0, 10608.0, 6.4, 648.0),
                (0.5, 24.0, 12747.0, 10.7, 966.0),
                (0.6, 24.0, 14736.0, 16.6, 1326.0),
                (0.7, 24.0, 16623.0, 24.6, 1732.0),
                (0.8, 24.0, 18358.0, 34.4, 2162.0),
                (0.9, 24.0, 19775.0, 46.1, 2560.0),
                (1.0, 24.0, 20611.0, 56.7, 2818.0),
            ],
            limit: [8.0, 5.0, 16.0],
        },
        Set {
            name: "T-Motor 3115 900 kv, C10.5x5x3, 6S",
            motor: Motor { kv: 900.0, r: 0.0427, i0: 1.4, i0_v: 10.0, mass: 0.1112, poles: 14.0, i_max: 75.0 },
            prop: Prop(10.5 * IN, 5.0 * IN, 0.0272, 3.0),
            rows: &[
                (0.3, 22.20, 5048.0, 3.69, 593.0),
                (0.5, 22.02, 7815.0, 13.69, 1475.0),
                (0.7, 21.71, 9957.0, 30.46, 2427.0),
                (0.8, 21.52, 10778.0, 41.19, 2853.0),
                (1.0, 21.07, 11873.0, 64.37, 3496.0),
            ],
            limit: [13.0, 7.0, 12.0],
        },
        Set {
            name: "Hobbywing 3115 900 kv, HQ 10x5x3, 6S",
            motor: Motor { kv: 900.0, r: 0.0427, i0: 2.0, i0_v: 24.0, mass: 0.113, poles: 14.0, i_max: 85.0 },
            prop: Prop(10.0 * IN, 5.0 * IN, 0.0322, 3.0),
            rows: &[
                (0.4, 24.0, 6999.0, 7.5, 1089.0),
                (0.5, 24.0, 8663.0, 14.2, 1728.0),
                (0.6, 24.0, 10072.0, 23.0, 2403.0),
                (0.7, 24.0, 11403.0, 34.4, 3152.0),
                (0.8, 24.0, 12713.0, 49.9, 4006.0),
                (0.9, 24.0, 13779.0, 69.8, 4831.0),
                (1.0, 24.0, 14171.0, 80.9, 5177.0),
            ],
            limit: [21.0, 10.0, 20.0],
        },
        Set {
            name: "T-Motor F1404 2900 kv, Gemfan 3028-3, 4S",
            motor: Motor { kv: 2900.0, r: 0.31, i0: 0.4, i0_v: 10.0, mass: 0.00934, poles: 12.0, i_max: 12.0 },
            prop: Prop(3.0 * IN, 2.8 * IN, 0.0088, 3.0),
            rows: &[
                (0.5, 16.79, 18626.0, 1.49, 101.0),
                (0.6, 16.78, 21386.0, 2.16, 134.0),
                (0.7, 16.78, 24257.0, 3.00, 171.0),
                (0.8, 16.76, 26608.0, 3.93, 209.0),
                (0.9, 16.75, 29113.0, 5.10, 253.0),
                (1.0, 16.73, 31327.0, 6.38, 295.0),
            ],
            limit: [8.0, 5.0, 21.0],
        },
        Set {
            name: "T-Motor F1404 2900 kv, HQ T3.5x2x3, 4S",
            motor: Motor { kv: 2900.0, r: 0.31, i0: 0.4, i0_v: 10.0, mass: 0.00934, poles: 12.0, i_max: 12.0 },
            prop: Prop(3.5 * IN, 2.0 * IN, 0.0180, 3.0),
            rows: &[(0.5, 16.79, 16954.0, 1.96, 137.0), (0.7, 16.76, 21611.0, 4.10, 226.0), (1.0, 16.7, 26739.0, 8.49, 350.0)],
            limit: [8.0, 5.0, 16.0],
        },
        Set {
            name: "T-Motor V2207 V2 1950 kv, T5143S-3, 6S",
            motor: Motor { kv: 1950.0, r: 0.050, i0: 1.3, i0_v: 10.0, mass: 0.0314, poles: 14.0, i_max: 45.0 },
            prop: Prop(5.1 * IN, 4.3 * IN, 0.0081, 3.0),
            rows: &[
                (0.5, 23.61, 20048.0, 9.41, 623.9),
                (0.6, 23.44, 23163.0, 14.73, 860.5),
                (0.7, 23.21, 26217.0, 20.52, 1066.9),
                (0.8, 22.92, 28416.0, 27.14, 1266.7),
                (0.9, 22.52, 30741.0, 34.28, 1462.2),
                (1.0, 22.07, 32509.0, 42.29, 1650.7),
            ],
            limit: [7.0, 3.0, 21.0],
        },
        Set {
            name: "T-Motor V2207 V2 1950 kv, T5146-3, 6S",
            motor: Motor { kv: 1950.0, r: 0.050, i0: 1.3, i0_v: 10.0, mass: 0.0314, poles: 14.0, i_max: 45.0 },
            prop: Prop(5.1 * IN, 4.6 * IN, 0.0095, 3.0),
            rows: &[
                (0.5, 23.65, 19750.0, 9.54, 748.7),
                (0.6, 23.39, 22554.0, 15.43, 1011.5),
                (0.7, 23.13, 25248.0, 21.64, 1246.2),
                (0.8, 22.8, 27370.0, 28.54, 1453.0),
                (0.9, 22.37, 29274.0, 36.11, 1611.0),
                (1.0, 21.91, 30751.0, 44.09, 1798.8),
            ],
            limit: [11.0, 3.0, 12.0],
        },
        Set {
            name: "T-Motor V2207 V2 1950 kv, T5147-3, 6S",
            motor: Motor { kv: 1950.0, r: 0.050, i0: 1.3, i0_v: 10.0, mass: 0.0314, poles: 14.0, i_max: 45.0 },
            prop: Prop(5.1 * IN, 4.7 * IN, 0.0102, 3.0),
            rows: &[
                (0.5, 23.6, 19339.0, 10.21, 798.0),
                (0.6, 23.36, 22449.0, 16.33, 1060.9),
                (0.7, 23.07, 25020.0, 22.97, 1314.0),
                (0.8, 22.78, 26835.0, 29.83, 1522.1),
                (0.9, 22.32, 28653.0, 38.03, 1724.1),
                (1.0, 21.86, 30076.0, 45.89, 1879.3),
            ],
            limit: [12.0, 4.0, 12.0],
        },
        Set {
            name: "T-Motor V2207 V2 1950 kv, T5150-3, 6S",
            motor: Motor { kv: 1950.0, r: 0.050, i0: 1.3, i0_v: 10.0, mass: 0.0314, poles: 14.0, i_max: 45.0 },
            prop: Prop(5.1 * IN, 5.0 * IN, 0.0096, 3.0),
            rows: &[
                (0.5, 23.64, 19504.0, 9.68, 749.9),
                (0.6, 23.41, 22496.0, 15.89, 1018.8),
                (0.7, 23.13, 25013.0, 22.25, 1260.5),
                (0.8, 22.8, 26950.0, 29.26, 1482.9),
                (0.9, 22.34, 28771.0, 37.34, 1683.6),
                (1.0, 21.87, 29890.0, 45.27, 1852.5),
            ],
            limit: [8.0, 4.0, 8.0],
        },
        Set {
            name: "T-Motor V2207 V2 1750 kv, T5147-3, 6S",
            motor: Motor { kv: 1750.0, r: 0.059, i0: 1.1, i0_v: 10.0, mass: 0.0313, poles: 14.0, i_max: 45.0 },
            prop: Prop(5.1 * IN, 4.7 * IN, 0.0102, 3.0),
            rows: &[
                (0.5, 23.74, 18107.0, 6.76, 620.2),
                (0.6, 23.56, 20886.0, 11.36, 844.4),
                (0.7, 23.29, 23589.0, 17.04, 1086.9),
                (0.8, 23.01, 25759.0, 23.34, 1314.2),
                (0.9, 22.68, 27458.0, 29.75, 1514.7),
                (1.0, 22.26, 29021.0, 36.64, 1681.0),
            ],
            limit: [5.0, 5.0, 10.0],
        },
        Set {
            name: "T-Motor V2207 V2 2550 kv, T5143S-3, 4S",
            motor: Motor { kv: 2550.0, r: 0.043, i0: 1.9, i0_v: 10.0, mass: 0.0305, poles: 14.0, i_max: 45.0 },
            prop: Prop(5.1 * IN, 4.3 * IN, 0.0081, 3.0),
            rows: &[
                (0.5, 15.74, 17120.0, 8.04, 434.9),
                (0.6, 15.58, 19542.0, 12.03, 582.4),
                (0.7, 15.39, 21918.0, 17.08, 751.7),
                (0.8, 15.17, 23983.0, 22.78, 891.6),
                (0.9, 14.88, 25303.0, 27.78, 1006.7),
                (1.0, 14.53, 26774.0, 34.18, 1195.2),
            ],
            limit: [5.0, 3.0, 10.0],
        },
        Set {
            name: "T-Motor F90 2806.5 1300 kv, HQ 7x4x3, 6S",
            motor: Motor { kv: 1300.0, r: 0.076, i0: 0.95, i0_v: 10.0, mass: 0.041, poles: 14.0, i_max: 55.0 },
            prop: Prop(7.0 * IN, 4.0 * IN, 0.0195, 3.0),
            rows: &[
                (0.5, 24.1, 12801.0, 8.83, 947.6),
                (0.6, 24.01, 14807.0, 14.27, 1290.2),
                (0.7, 23.9, 16402.0, 20.64, 1585.7),
                (0.8, 23.78, 17739.0, 27.73, 1865.3),
                (0.9, 23.63, 18865.0, 36.73, 2210.2),
                (1.0, 23.48, 19617.0, 45.11, 2360.6),
            ],
            limit: [9.0, 5.0, 6.0],
        },
        Set {
            name: "T-Motor F90 2806.5 1500 kv, T6143-3, 6S",
            motor: Motor { kv: 1500.0, r: 0.062, i0: 1.2, i0_v: 10.0, mass: 0.041, poles: 14.0, i_max: 55.0 },
            prop: Prop(6.1 * IN, 4.3 * IN, 0.0109, 3.0),
            rows: &[
                (0.5, 23.88, 15518.0, 7.01, 686.7),
                (0.6, 23.8, 17812.0, 10.95, 930.0),
                (0.7, 23.7, 19986.0, 15.83, 1185.4),
                (0.8, 23.59, 21879.0, 21.6, 1451.5),
                (0.9, 23.46, 23664.0, 28.24, 1708.3),
                (1.0, 23.32, 25185.0, 35.73, 1961.0),
            ],
            limit: [6.0, 3.0, 10.0],
        },
        Set {
            name: "T-Motor M1002 22000 kv, Gemfan 2015-2, 1S",
            motor: Motor { kv: 22000.0, r: 0.120, i0: 2.1, i0_v: 2.0, mass: 0.0022, poles: 12.0, i_max: 6.2 },
            prop: Prop(2.0 * IN, 1.5 * IN, 0.0057, 2.0),
            rows: &[
                (0.2, 3.7, 11385.0, 0.8, 3.7),
                (0.4, 3.7, 18951.0, 2.1, 11.2),
                (0.6, 3.7, 24036.0, 3.4, 19.2),
                (0.8, 3.6, 27827.0, 4.5, 26.4),
                (1.0, 3.6, 31746.0, 6.2, 34.5),
            ],
            limit: [15.0, 10.0, 11.0],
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
    let mut square = [0.0f32; 4];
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
                square[k] += e[k] * e[k];
            }
            square[3] += 1.0;
            if (0..3).any(|k| e[k].abs() > s.limit[k]) {
                fail += &format!("{} at {thr}: {:?}\n", s.name, e);
            }
        }
    }
    let rms = |k: usize| (square[k] / square[3]).sqrt();
    println!("{} rows, rms: thrust {:.1} %, rpm {:.1} %, current {:.1} %", square[3], rms(0), rms(1), rms(2));
    println!("worst: thrust {:.1} %, rpm {:.1} %, current {:.1} %", worst[0], worst[1], worst[2]);
    assert!(rms(0) < 8.0 && rms(1) < 4.0 && rms(2) < 9.5);
    assert!(fail.is_empty(), "{fail}");
}

/// Propeller alone at a fixed speed: thrust and shaft torque.
fn spin(b: &Blade, table: &InflowTable, air: &Air, rpm: f32, climb: f32) -> Loads {
    let mut r = Rotor::default();
    let f = Flow { omega: rpm * PI / 30.0, vc: climb, boost: 1.0, health: 1.0, ..Default::default() };
    (0..300).map(|_| r.update(b, table, air, &f, 0.004)).last().unwrap()
}

/// Tables with thrust, and partly shaft torque, over measured rpm. No motor or battery model is involved.
#[test]
fn thrust_and_torque_over_rpm() {
    // name, prop, limits for thrust and torque in %, (rpm, g, N m or 0)
    type Run = (&'static str, Prop, [f32; 2], &'static [(f32, f32, f32)]);
    let runs: [Run; 9] = [
        ("Five33 2207, HQ 5x4.3x3", Prop(5.0 * IN, 4.3 * IN, 0.0084, 3.0), [14.0, 1.0], &[(12733.0, 251.0, 0.0), (21541.0, 720.0, 0.0), (29822.0, 1352.0, 0.0), (36535.0, 1960.0, 0.0)]),
        ("iFlight XING 2306, HQ 5x4.3x3", Prop(5.0 * IN, 4.3 * IN, 0.0084, 3.0), [6.0, 1.0], &[(10558.0, 159.0, 0.0), (17808.0, 476.0, 0.0), (24771.0, 920.0, 0.0), (30225.0, 1379.0, 0.0)]),
        ("T-Motor F90, Gemfan 51466-3", Prop(5.1 * IN, 4.66 * IN, 0.0087, 3.0), [7.0, 1.0], &[(17140.0, 511.0, 0.0), (22321.0, 889.0, 0.0), (26896.0, 1326.0, 0.0), (32422.0, 1858.0, 0.0), (34173.0, 2075.0, 0.0)]),
        ("T-Motor M0803, Gemfan 1219-3 (31 mm)", Prop(0.031, 1.9 * IN, 0.0033, 3.0), [19.0, 1.0], &[(36954.0, 12.0, 0.0), (40138.0, 16.3, 0.0), (42863.0, 20.6, 0.0), (50337.0, 28.4, 0.0), (54506.0, 32.9, 0.0)]),
        ("T-Motor M0803, Gemfan 35 mm 3 blade", Prop(0.035, 1.9 * IN, 0.0035, 3.0), [8.0, 1.0], &[(33302.0, 17.9, 0.0), (40928.0, 25.5, 0.0), (47981.0, 34.6, 0.0), (52615.0, 39.6, 0.0)]),
        ("T-Motor Cine 20, HQ T51-4", Prop(0.051, 2.5 * IN, 0.0044, 4.0), [5.0, 13.0], &[(46011.0, 153.0, 0.011), (51632.0, 192.0, 0.014), (56694.0, 231.0, 0.016), (59523.0, 275.0, 0.019)]),
        ("T-Motor Cine 25, Gemfan D63-3", Prop(0.063, 3.0 * IN, 0.0093, 3.0), [7.0, 9.0], &[(27516.0, 151.0, 0.013), (31360.0, 196.0, 0.017), (38434.0, 288.0, 0.025), (42061.0, 349.0, 0.030)]),
        ("T-Motor Cine 30, HQ DT76-3", Prop(0.076, 3.0 * IN, 0.0104, 3.0), [2.0, 26.0], &[(28074.0, 280.0, 0.03), (32423.0, 380.0, 0.04), (39206.0, 565.0, 0.06), (44086.0, 722.0, 0.07)]),
        ("T-Motor Cine 35, HQ T90-3", Prop(0.090, 3.0 * IN, 0.0141, 3.0), [5.0, 18.0], &[(21895.0, 320.0, 0.03), (28802.0, 554.0, 0.06), (33848.0, 763.0, 0.08), (36002.0, 868.0, 0.09)]),
    ];
    let (table, air) = (InflowTable::new(), Air::new(1.19, 22.0));
    println!("| rpm | g meas. | sim | err | N m meas. | sim | err |\n| ---: | ---: | ---: | ---: | ---: | ---: | ---: |");
    let mut fail = String::new();
    for (name, Prop(diameter, pitch, chord, blades), limit, rows) in runs {
        println!("| **{name}** |");
        let b = Blade::new(&BladeSpec { diameter, pitch, blades, chord, inertia: 4.6e-6 * (diameter / 0.1295).powi(5), stiffness: 1.0, ct_scale: 1.0, cq_scale: 1.0, duct: 0.0 }, &AIRFOIL);
        for &(rpm, g, nm) in rows {
            let l = spin(&b, &table, &air, rpm, 0.0);
            let sim = l.thrust / 9.80665e-3;
            let e = (sim / g - 1.0) * 100.0;
            let eq = if nm > 0.0 { (l.torque / nm - 1.0) * 100.0 } else { 0.0 };
            // not every maker prints the torque
            let torque = if nm > 0.0 { format!("{nm:.3} | {:.4} | {eq:+.1} %", l.torque) } else { "- | - | -".into() };
            println!("| {rpm:.0} | {g:.0} | {sim:.0} | {e:+.1} % | {torque} |");
            if e.abs() > limit[0] || eq.abs() > limit[1] {
                fail += &format!("{name} {rpm}: {e:.1} % {eq:.1} %\n");
            }
        }
    }
    assert!(fail.is_empty(), "{fail}");
}

/// UIUC propeller database, volume 2: chord and twist were measured, so nothing is left to adjust. J = V / (n D).
#[test]
fn wind_tunnel_sweeps() {
    struct Tunnel {
        name: &'static str,
        d: f32,
        blades: f32,
        rpm: f32,
        /// r/R, c/R, pitch angle in degrees.
        geometry: &'static [(f32, f32, f32)],
        /// J, CT, CP.
        sweep: &'static [(f32, f32, f32)],
    }
    let runs = [
        Tunnel {
            name: "GWS Direct Drive 5x4.3",
            d: 5.0 * IN,
            blades: 2.0,
            rpm: 8060.0,
            geometry: &[(0.15, 0.2436, 21.718), (0.20, 0.2485, 22.308), (0.25, 0.2500, 23.043), (0.30, 0.2518, 23.914), (0.35, 0.2537, 24.680), (0.40, 0.2544, 25.213), (0.45, 0.2541, 25.489), (0.50, 0.2525, 25.434), (0.55, 0.2491, 25.042), (0.60, 0.2432, 24.109), (0.65, 0.2340, 22.749), (0.70, 0.2228, 21.280), (0.75, 0.2099, 19.775), (0.80, 0.1953, 18.319), (0.85, 0.1790, 17.045), (0.90, 0.1610, 15.929), (0.95, 0.1324, 14.610), (1.00, 0.0176, 13.900)],
            sweep: &[(0.0, 0.1493, 0.0743), (0.072, 0.1454, 0.0751), (0.215, 0.1287, 0.0729), (0.357, 0.1013, 0.0655), (0.501, 0.0707, 0.0546), (0.604, 0.0460, 0.0434), (0.678, 0.0280, 0.0344), (0.784, 0.0007, 0.0202)],
        },
        Tunnel {
            name: "GWS Direct Drive 4x4",
            d: 4.0 * IN,
            blades: 2.0,
            rpm: 10064.0,
            geometry: &[(0.15, 0.2397, 29.313), (0.20, 0.2514, 29.176), (0.25, 0.2530, 29.309), (0.30, 0.2531, 29.394), (0.35, 0.2527, 29.354), (0.40, 0.2524, 29.149), (0.45, 0.2518, 28.728), (0.50, 0.2498, 28.174), (0.55, 0.2459, 27.617), (0.60, 0.2401, 26.879), (0.65, 0.2319, 25.902), (0.70, 0.2209, 24.647), (0.75, 0.2071, 23.179), (0.80, 0.1907, 21.747), (0.85, 0.1721, 20.554), (0.90, 0.1513, 19.582), (0.95, 0.1260, 18.769), (1.00, 0.0353, 18.557)],
            sweep: &[(0.0, 0.1710, 0.1286), (0.070, 0.1688, 0.1270), (0.244, 0.1499, 0.1141), (0.385, 0.1291, 0.1013), (0.562, 0.0945, 0.0831), (0.666, 0.0693, 0.0693), (0.738, 0.0507, 0.0584), (0.911, 0.0055, 0.0313)],
        },
        Tunnel {
            name: "GWS Direct Drive 3x3",
            d: 3.0 * IN,
            blades: 2.0,
            rpm: 15060.0,
            geometry: &[(0.15, 0.2796, 28.129), (0.20, 0.2987, 28.410), (0.25, 0.3023, 28.958), (0.30, 0.3028, 29.296), (0.35, 0.3037, 29.222), (0.40, 0.3035, 28.817), (0.45, 0.3011, 28.462), (0.50, 0.2964, 28.156), (0.55, 0.2903, 27.713), (0.60, 0.2825, 27.035), (0.65, 0.2723, 26.167), (0.70, 0.2599, 25.050), (0.75, 0.2455, 23.666), (0.80, 0.2282, 22.325), (0.85, 0.2074, 21.289), (0.90, 0.1833, 20.572), (0.95, 0.1511, 20.064), (1.00, 0.0283, 19.524)],
            sweep: &[(0.0, 0.1948, 0.1434), (0.057, 0.1918, 0.1414), (0.234, 0.1705, 0.1261), (0.380, 0.1442, 0.1106), (0.528, 0.1134, 0.0949), (0.616, 0.0922, 0.0838), (0.765, 0.0524, 0.0628), (0.941, 0.0003, 0.0316)],
        },
        Tunnel {
            name: "NR640 5 inch 15 deg, 3 blades",
            d: 5.0 * IN,
            blades: 3.0,
            rpm: 9545.0,
            geometry: &[(0.15, 0.1264, 41.018), (0.20, 0.1022, 41.522), (0.25, 0.1047, 37.149), (0.30, 0.1141, 33.859), (0.35, 0.1281, 30.931), (0.40, 0.1412, 27.239), (0.45, 0.1504, 24.190), (0.50, 0.1546, 22.020), (0.55, 0.1538, 20.248), (0.60, 0.1491, 18.836), (0.65, 0.1424, 17.910), (0.70, 0.1343, 17.294), (0.75, 0.1249, 16.631), (0.80, 0.1146, 15.989), (0.85, 0.1027, 15.606), (0.90, 0.0893, 15.347), (0.95, 0.0742, 15.089), (1.00, 0.0233, 7.219)],
            sweep: &[(0.0, 0.1220, 0.0614), (0.059, 0.1213, 0.0653), (0.179, 0.1056, 0.0639), (0.300, 0.0910, 0.0600), (0.422, 0.0663, 0.0510), (0.541, 0.0363, 0.0366), (0.600, 0.0220, 0.0292), (0.693, 0.0008, 0.0179)],
        },
        Tunnel {
            name: "DA4022 5x3.75, 3 blades",
            d: 5.0 * IN,
            blades: 3.0,
            rpm: 6034.0,
            geometry: &[(0.15, 0.1269, 41.630), (0.20, 0.1291, 44.363), (0.25, 0.1807, 40.568), (0.30, 0.2226, 36.964), (0.35, 0.2341, 33.869), (0.40, 0.2315, 30.788), (0.45, 0.2299, 28.316), (0.50, 0.2306, 26.401), (0.55, 0.2313, 24.686), (0.60, 0.2312, 23.127), (0.65, 0.2314, 21.825), (0.70, 0.2316, 20.734), (0.75, 0.2317, 19.766), (0.80, 0.2319, 18.922), (0.85, 0.2319, 18.172), (0.90, 0.2318, 17.520), (0.95, 0.2228, 15.544), (1.00, 0.0134, 14.050)],
            sweep: &[(0.096, 0.1983, 0.1307), (0.189, 0.1826, 0.1240), (0.334, 0.1545, 0.1145), (0.474, 0.1179, 0.0976), (0.570, 0.0880, 0.0818), (0.671, 0.0524, 0.0600), (0.808, 0.0035, 0.0265)],
        },
    ];
    let rho = 1.18;
    let (table, air) = (InflowTable::new(), Air::new(rho as f64, 22.0));
    let (mut et, mut ep, mut n) = (0.0, 0.0, 0.0);
    println!("| J | CT meas. | sim | CP meas. | sim |\n| ---: | ---: | ---: | ---: | ---: |");
    for t in &runs {
        println!("| **{}, {:.0} rpm** |", t.name, t.rpm);
        let geo = |x: f32| {
            let k = t.geometry.iter().rposition(|g| g.0 <= x + 1e-6).unwrap_or(0).min(t.geometry.len() - 2);
            let (a, b) = (t.geometry[k], t.geometry[k + 1]);
            let f = ((x - a.0) / (b.0 - a.0)).clamp(0.0, 1.0);
            ((a.1 + (b.1 - a.1) * f) * 0.5 * t.d, (a.2 + (b.2 - a.2) * f).to_radians())
        };
        let spec = BladeSpec { diameter: t.d, pitch: 0.0, blades: t.blades, chord: 0.01, inertia: 4.6e-6 * (t.d / 0.1295).powi(5), stiffness: 1.0, ct_scale: 1.0, cq_scale: 1.0, duct: 0.0 };
        let b = Blade::with_geometry(&spec, &AIRFOIL, &geo);
        let rev = t.rpm / 60.0;
        let run = |j: f32| {
            let l = spin(&b, &table, &air, t.rpm, j * rev * t.d);
            (l.thrust / (rho * rev * rev * t.d.powi(4)), l.torque * 2.0 * PI / (rho * rev * rev * t.d.powi(5)))
        };
        for &(j, ct, cp) in t.sweep {
            let s = run(j);
            println!("| {j:.2} | {ct:.3} | {:.3} | {cp:.3} | {:.3} |", s.0, s.1);
            et += (s.0 - ct).powi(2);
            ep += (s.1 - cp).powi(2);
            n += 1.0;
            assert!((s.0 - ct).abs() < 0.02 && (s.1 - cp).abs() < 0.025, "{} at J {j}: CT {} CP {}", t.name, s.0, s.1);
        }
    }
    let (et, ep) = ((et / n as f32).sqrt(), (ep / n as f32).sqrt());
    println!("rms error: CT {et:.4}, CP {ep:.4}");
    assert!(et < 0.012 && ep < 0.013);
}

/// 1S whoop motors: the maker lists current and thrust but no rpm, so this checks thrust per ampere. The chord of the 31 mm prop comes from the rpm table above.
#[test]
fn whoop_thrust_per_amp() {
    type Case = (&'static str, f32, f32, f32, f32, f32, f32, f32, &'static [(f32, f32)]);
    let cases: [Case; 3] = [
        ("EX0802 25000 kv, Gemfan 1219-3 (31 mm)", 25000.0, 0.105, 0.45, 0.031, 1.9 * IN, 0.0033, 3.0, &[(1.03, 8.4), (1.86, 14.0), (3.05, 21.4), (3.97, 26.6), (4.41, 27.8)]),
        ("EX0802 22000 kv, Gemfan 1219-3 (31 mm)", 22000.0, 0.135, 0.47, 0.031, 1.9 * IN, 0.0033, 3.0, &[(1.06, 8.8), (1.94, 14.8), (3.05, 21.7), (3.68, 24.9)]),
        ("EX0802 22000 kv, 40 mm 4 blade (1636-4)", 22000.0, 0.135, 0.47, 0.040, 2.8 * IN, 0.0055, 4.0, &[(1.0, 9.5), (1.94, 16.5), (3.0, 23.1), (4.04, 28.9), (4.97, 32.8)]),
    ];
    println!("| A meas. | g meas. | A sim | g sim | g/A err | rpm sim |\n| ---: | ---: | ---: | ---: | ---: | ---: |");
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
            let e = (b.thrust_g / b.current_a / (g / amps) - 1.0) * 100.0;
            println!("| {amps:.2} | {g:.1} | {:.2} | {:.1} | {e:+.1} % | {:.0} |", b.current_a, b.thrust_g, b.rpm);
            assert!((b.current_a / amps - 1.0).abs() < 0.12, "{name}: the motor cannot draw {amps} A, only {}", b.current_a);
            // the part throttle losses of these motors differ by a third between makers; the T-Motor M1002 above needs less loss, this one more
            assert!(e.abs() < 37.0, "{name} at {amps} A: {e} %");
        }
    }
}
