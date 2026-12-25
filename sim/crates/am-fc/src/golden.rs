//! The whole chain against the original: `golden/loop.txt` was printed by a program that links Betaflight's own rc.c, gyro.c,
//! rpm_filter.c, dyn_notch_filter.c, pid.c and mixer.c and feeds them the same synthetic signals as the test below, see
//! `reference/`. The first line holds the parameters all scenarios start from. A header line names a scenario, its flight mode
//! and what it changes. The rows hold the step number, filtered gyro, setpoint, P I D F of roll, pitch and yaw, the four motors
//! and the throttle.
use crate::gyro::Gyro;
use crate::mixer::{MixInput, Mixer};
use crate::pid::{Level, Mode, Pid};
use crate::rc::Rc;
use am_core::{p, Params, PARAM_DEFAULTS, PARAM_KEYS};

fn tri(n: i32, period: i32) -> f32 {
    let ph = (n % period) as f32 / period as f32;
    4.0 * (ph - 0.5).abs() - 1.0
}

struct Scenario {
    params: Params,
    mode: Mode,
    airmode: bool,
    stick: f32,
    gyro_error: f32,
}

const GOLDEN: &str = include_str!("golden/loop.txt");

fn parse(header: &str) -> Scenario {
    let defaults = GOLDEN.lines().next().unwrap().split_whitespace().skip(1);
    let mut words = header.split_whitespace().skip(1);
    let mut s = Scenario {
        params: PARAM_DEFAULTS,
        mode: Mode { anti_gravity: true, ..Default::default() },
        airmode: true,
        stick: 0.4,
        gyro_error: 50.0,
    };
    match words.next().unwrap() {
        "acro" => {}
        "angle" => s.mode.level = Level::Angle,
        "horizon" => s.mode.level = Level::Horizon,
        "trainer" => s.mode.trainer = true,
        "launch" => s.mode.launch = true,
        other => panic!("{other}"),
    }
    for word in defaults.chain(words) {
        let (key, value) = word.split_once('=').unwrap();
        let value: f32 = value.parse().unwrap();
        match key {
            "test.stick" => s.stick = value,
            "test.error" => s.gyro_error = value,
            "fc.airmode" => s.airmode = value > 0.5,
            _ => s.params[PARAM_KEYS.iter().position(|k| *k == key).unwrap()] = value,
        }
    }
    s
}

/// Runs a scenario and returns the values of one printed row after the other.
fn simulate(s: &Scenario, steps: i32, every: i32) -> Vec<Vec<f32>> {
    let q = &s.params;
    let (sample_us, denom) = (1000.0 / q[p::FC_LOOPTIME_KHZ], q[p::FC_PID_DENOM] as i32);
    let gyro_dt = sample_us * 1e-6;
    let dt = gyro_dt * denom as f32;
    let mut rc = Rc::new(q, dt);
    let mut gyro = Gyro::new(q, gyro_dt, dt, rc.max_rate(2));
    let mut pid = Pid::new(q, dt);
    let mut mixer = Mixer::new(q, dt);
    let mix = MixInput {
        armed: true,
        airmode: s.airmode,
        throttle_raised: true,
        crash_flip: false,
        launch: s.mode.launch,
        autopilot_throttle: None,
        vbat: 0.0,
    };
    let mut rng = 12345u32;
    let mut rows = Vec::new();
    for n in 0..steps {
        let noise: [f32; 3] = core::array::from_fn(|_| {
            rng = rng.wrapping_mul(1664525).wrapping_add(1013904223);
            ((rng >> 16) as i32 - 32768) as f32 / 32768.0
        });
        let sp = pid.t.setpoint;
        let raw = [
            sp[0] + s.gyro_error * tri(n, 3200) + 20.0 * tri(n, 37) + 5.0 * noise[0],
            sp[1] - s.gyro_error * tri(n + 500, 4000) + 15.0 * tri(n, 29) + 5.0 * noise[1],
            sp[2] + s.gyro_error * tri(n + 900, 5200) + 10.0 * tri(n, 31) + 5.0 * noise[2],
        ];
        let rpm = core::array::from_fn(|m| {
            let m = m as i32;
            14000.0 + 11000.0 * tri(n + 700 * m, 7000 + 300 * m)
        });
        let attitude =
            [(700.0 * tri(n + 100, 6000)).round_ties_even() / 10.0, (-500.0 * tri(n + 1300, 4400)).round_ties_even() / 10.0];
        rc.tick(sample_us);
        if n % 32 == 0 {
            let sticks = [s.stick * tri(n, 5600), -s.stick * tri(n + 1000, 3600), s.stick * tri(n + 300, 4900)];
            rc.packet(sticks, 0.5 + 0.5 * tri(n + 2000, 9000), true);
        }
        gyro.push(raw);
        if n % denom == denom - 1 {
            gyro.filter(&rpm);
            rc.update(None, s.mode.level == Level::Horizon);
            pid.run(&s.mode, &rc, &gyro, attitude);
            mixer.run(&mix, &mut pid, &mut gyro, &rc);
        }
        if n % every == every - 1 {
            let t = &pid.t;
            let mut row = vec![n as f32];
            row.extend(gyro.filtered);
            row.extend(t.setpoint);
            for a in 0..3 {
                row.extend([t.p[a], t.i[a], t.d[a], t.f[a]]);
            }
            row.extend(mixer.motor);
            row.push(mixer.throttle);
            rows.push(row);
        }
    }
    rows
}

const COLUMNS: [&str; 24] = [
    "step", "gyro R", "gyro P", "gyro Y", "sp R", "sp P", "sp Y", "P R", "I R", "D R", "F R", "P P", "I P", "D P", "F P", "P Y", "I Y",
    "D Y", "F Y", "m0", "m1", "m2", "m3", "throttle",
];

#[test]
fn chain_matches_the_original_firmware() {
    let mut worst = [0.0f32; 24];
    let mut failures = String::new();
    let (mut count, mut values, mut noisy) = (0, 0, 0);
    for text in GOLDEN.split("# ").skip(1) {
        let mut lines = text.lines();
        let header = lines.next().unwrap();
        let expected: Vec<Vec<f32>> = lines.map(|l| l.split_whitespace().map(|v| v.parse().unwrap()).collect()).collect();
        let got = simulate(&parse(header), 8000, 800);
        assert_eq!((expected.len(), got.len()), (10, 10), "{header}");
        count += 1;
        for (e, g) in expected.iter().zip(&got) {
            for i in 0..24 {
                // Motors are rounded to DShot steps of 1/1999. The dynamic notch picks peaks out of nothing but rounding noise
                // when the first sample arrives, which leaves a trace in a few scenarios.
                let (tolerance, usual) = if i >= 19 { (4e-4, 4e-4) } else { (0.1 + 1e-3 * e[i].abs(), 2e-3 + 2e-5 * e[i].abs()) };
                let diff = (e[i] - g[i]).abs();
                values += 1;
                noisy += (diff > usual) as i32;
                worst[i] = worst[i].max(diff);
                if diff > tolerance || !diff.is_finite() {
                    failures += &format!("{}: step {} {}: {} instead of {}\n", header, e[0], COLUMNS[i], g[i], e[i]);
                }
            }
        }
    }
    for (name, w) in COLUMNS.iter().zip(worst) {
        println!("{name:9} {w:.5}");
    }
    assert!(failures.is_empty(), "{failures}");
    println!("{noisy} of {values} values are more than 0.002 off");
    assert!(noisy * 100 < values, "{noisy} of {values}");
    assert_eq!(count, 45);
}

/// Prints every step of the scenario in `CASE`, to compare with what the C program prints for "every 1 step".
#[test]
#[ignore]
fn dump() {
    for row in simulate(&parse(&std::env::var("CASE").unwrap()), 8000, 1) {
        println!("{}", row.iter().map(|v| v.to_string()).collect::<Vec<_>>().join(" "));
    }
}
