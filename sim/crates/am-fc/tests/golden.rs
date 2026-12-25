//! The port against the original C code of Betaflight 2026.12.2.
//!
//! `reference/bfref.c` runs the firmware's own receiver, arming, failsafe, stick, gyro, attitude, PID and mixer code on the
//! recordings made here, and its answers are the files in `tests/golden/`. The port gets the same recordings through its public
//! interface, so signs, units and the order of the blocks are compared as well.
//!
//! `reference/regen.sh` writes the files anew. A new case only has to be added to `cases()` before.
mod rig;

use am_core::*;
use am_fc::{rate_curve, throttle_curve, FlightController};
use rig::*;
use std::fmt::Write as _;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

// ───────────────────────── recordings

const NEW_PACKET: u32 = 1;
const ARM: u32 = 2;
const TURTLE: u32 = 4;
const LAUNCH: u32 = 8;
const LINK: u32 = 16;

const ANGLE: u8 = 1;
const HORIZON: u8 = 2;
const TRAINER: u8 = 5;

/// Columns of a row: gyro, setpoint, P, I, D, F per axis, four motors, throttle, attitude.
const COLUMNS: usize = 26;
const NAMES: [&str; COLUMNS] = [
    "gyro r", "gyro p", "gyro y", "set r", "set p", "set y", "P r", "P p", "P y", "I r", "I p", "I y", "D r", "D p", "D y", "F r", "F p", "F y",
    "motor 1", "motor 2", "motor 3", "motor 4", "throttle", "roll", "pitch", "heading",
];
const ROWS: usize = 12;

/// The answers of the firmware are bytes in the order the machine that ran it wrote them.
fn floats(bytes: &[u8]) -> Vec<f32> {
    bytes.as_chunks().0.iter().map(|b| f32::from_le_bytes(*b)).collect()
}

fn dir() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/golden")
}

/// Triangle wave of -1..1. Whole numbers and no library functions: every machine makes the same recording.
fn tri(n: u32, period: u32) -> f32 {
    let ph = (n % period) as f32 / period as f32;
    4.0 * (ph - 0.5).abs() - 1.0
}

/// Triangle wave whose frequency sweeps up over `len` samples, `from` and `to` in periods per 65536 samples.
struct Chirp {
    phase: u32,
}
impl Chirp {
    fn next(&mut self, n: u32, len: u32, from: u32, to: u32) -> f32 {
        let f = from + ((to - from) as u64 * (n % len) as u64 / len as u64) as u32;
        self.phase = self.phase.wrapping_add(f << 16);
        4.0 * ((self.phase >> 8) as f32 / 16_777_216.0 - 0.5).abs() - 1.0
    }
}

#[derive(Clone, Copy, PartialEq)]
enum Signal {
    /// A flight: the gyro follows the sticks with errors, vibration of the motors and noise.
    Flight,
    /// Sticks centred, the gyro gets steps, a chirp and noise.
    Filters,
    /// Nothing moves unless the script says so.
    Still,
}

struct Case {
    name: &'static str,
    set: Vec<(usize, f32)>,
    seconds: f32,
    /// Loops between two packets.
    packet: u32,
    signal: Signal,
    /// Changes the inputs at a time in ms.
    script: fn(u32, &mut FcInput),
    /// Difference of rates and terms allowed on top of the usual tolerance, with the reason at the case.
    loose: f32,
}

impl Case {
    fn new(name: &'static str, set: &[(usize, f32)]) -> Case {
        Case { name, set: set.to_vec(), seconds: 2.0, packet: 32, signal: Signal::Flight, script: |_, _| {}, loose: 0.0 }
    }
    fn params(&self) -> Params {
        let mut q = PARAM_DEFAULTS;
        for &(i, v) in &self.set {
            q[i] = v;
        }
        q
    }
    fn loops(&self) -> u32 {
        (self.seconds * self.params()[p::FC_LOOPTIME_KHZ] * 1000.0) as u32
    }
    /// Loops at which the values are compared: the first and the distance.
    fn rows(&self) -> (u32, u32) {
        // a prime distance, so that no row falls on the same phase of the packets and tasks
        let first = 5601.min(self.loops() / 3);
        let every = (self.loops() - first) / ROWS as u32;
        let every = (0..).map(|k| every - k).find(|n| (2..*n).take(100).all(|d| n % d != 0)).unwrap();
        (first, every)
    }

    /// Feeds `each` with every loop of the recording.
    fn play(&self, mut each: impl FnMut(u32, &FcInput)) {
        let q = self.params();
        let khz = q[p::FC_LOOPTIME_KHZ] as u32;
        let filters = self.signal == Signal::Filters;
        let (mut noise, mut chirp) = (12345u32, Chirp { phase: 0 });
        let mut lag = [0.0f32; 3];
        let mut i = FcInput { link_ok: true, vbat: 25.0, acc: [0.0, 1.0, 0.0], heading: f32::NAN, ..Default::default() };
        for n in 0..self.loops() {
            let ms = n / khz;
            // time in 1/8000 s, so that the signals look the same at every loop rate
            let t = n * 8 / khz;
            i.arm = ms >= 600;
            i.rc_new = n % self.packet == 0;
            if i.rc_new && self.signal == Signal::Flight && ms >= 700 {
                let s = t - 5600;
                i.throttle = 0.5 + 0.5 * tri(s + 4000, 9001);
                // steps of a real link: 1/1024 of the travel
                let stick = |v: f32| (v * 512.0).round() / 512.0;
                i.rc = [stick(0.8 * tri(s + 1400, 5600)), stick(-0.7 * tri(s + 900, 3600)), stick(0.6 * tri(s + 1225, 4900))];
                // flicks to the stops
                if (3000..3600).contains(&s) {
                    i.rc[0] = 1.0;
                }
                if (6000..6400).contains(&s) {
                    i.rc[1] = -1.0;
                }
            }
            if i.rc_new && self.signal == Signal::Filters && ms >= 700 {
                i.throttle = 0.5 + 0.5 * tri(t, 5000);
            }
            let mut white = || {
                noise = noise.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
                ((noise >> 16) as i32 - 32768) as f32 / 32768.0
            };
            let w = [white(), white(), white()];
            for (m, rpm) in (0..).zip(&mut i.rpm) {
                // steps of 1/16 rpm
                *rpm = ((14000.0 + 11000.0 * tri(t + 700 * m, 7000 + 300 * m)) * 16.0).round() / 16.0;
            }
            i.vbat = ((25.2 - 0.5 * (1.0 + tri(t, 3000)) - 1.5 * (1.0 + tri(t, 13000))) * 100.0).round() / 100.0;
            i.gyro = [0.0; 3];
            i.acc = [0.0, 1.0, 0.0];
            if self.signal == Signal::Flight && ms >= 700 {
                for axis in 0..3 {
                    // one time constant of 20 ms behind the stick, and never quite there
                    lag[axis] += (600.0 * i.rc[axis] - lag[axis]) * 0.00625 * (8 / khz) as f32;
                    let error = [50.0 * tri(t, 3200), -45.0 * tri(t + 500, 4000), 40.0 * tri(t + 900, 5200)][axis];
                    let hum = [20.0 * tri(t, 37), 15.0 * tri(t, 29), 10.0 * tri(t, 31)][axis];
                    i.gyro[axis] = 0.93 * lag[axis] + error + hum + 5.0 * w[axis];
                }
                let g = |v: f32| (v * 2048.0).round() / 2048.0;
                i.acc = [g(0.3 * tri(t, 5100) + 0.1 * w[0]), g(1.0 + 0.4 * tri(t + 1200, 4700) + 0.1 * w[1]), g(0.3 * tri(t + 300, 6100) + 0.1 * w[2])];
            }
            if filters && ms >= 700 {
                let s = t - 5600;
                let sweep = chirp.next(n, 8000 * khz / 8, 40, 14000);
                // a step, then the sweep, with noise all the time
                let step = if (400..1200).contains(&s) { 200.0 } else { 0.0 };
                i.gyro = [step + 80.0 * sweep + 20.0 * w[0], -60.0 * sweep + 20.0 * w[1], 0.5 * step + 40.0 * sweep + 10.0 * w[2]];
            }
            (self.script)(ms, &mut i);
            each(n, &i);
        }
    }

    /// The recording as `bfref.c` reads it.
    fn record(&self) -> Vec<u8> {
        let mut bytes = Vec::new();
        self.play(|_, i| record(&mut bytes, i));
        bytes
    }
}

fn record(bytes: &mut Vec<u8>, i: &FcInput) {
    let flag = |on: bool, bit: u32| if on { bit } else { 0 };
    for v in i.gyro.iter().chain(&i.acc).chain(&i.rpm).chain([&i.vbat]).chain(&i.rc).chain([&i.throttle]) {
        bytes.extend(v.to_le_bytes());
    }
    let flags = flag(i.rc_new, NEW_PACKET) | flag(i.arm, ARM) | flag(i.turtle, TURTLE) | flag(i.launch, LAUNCH) | flag(i.link_ok, LINK);
    bytes.extend(flags.to_le_bytes());
    bytes.extend((i.mode as u32).to_le_bytes());
}

/// Everything off that filters, so that one block at a time can be looked at.
const NO_FILTERS: [(usize, f32); 10] = [
    (p::FC_GYRO_LPF1_DYN_MIN, 0.0),
    (p::FC_GYRO_LPF1_STATIC_HZ, 0.0),
    (p::FC_GYRO_LPF2_HZ, 0.0),
    (p::FC_RPM_HARMONICS, 0.0),
    (p::FC_DYN_NOTCH_COUNT, 0.0),
    (p::FC_DTERM_LPF1_DYN_MIN, 0.0),
    (p::FC_DTERM_LPF1_STATIC_HZ, 0.0),
    (p::FC_DTERM_LPF2_HZ, 0.0),
    (p::FC_YAW_LOWPASS_HZ, 0.0),
    (p::FC_D_YAW, 20.0),
];

fn cases() -> Vec<Case> {
    let filters = |name, set: &[(usize, f32)]| {
        let mut c = Case::new(name, &NO_FILTERS);
        c.set.extend(set);
        c.signal = Signal::Filters;
        c
    };
    let link = |mut c: Case, loops| {
        c.packet = loops;
        c
    };
    let still = |name, set: &[(usize, f32)], seconds, script| Case { signal: Signal::Still, seconds, script, ..Case::new(name, set) };
    let flying = |name, set: &[(usize, f32)], script| Case { script, ..Case::new(name, set) };
    // The attitude reaches the levelling modes in steps of 0.1 degrees, half a deg/s of setpoint each. Rounding decides which
    // update of the estimator takes the step: the firmware itself moves by 0.2 when its gyro is scaled by a millionth.
    let levelling = |name, set: &[(usize, f32)], script| Case { loose: 0.25, ..flying(name, set, script) };
    vec![
        // ── one filter at a time
        filters("no filter", &[]),
        filters("lpf1 pt1", &[(p::FC_GYRO_LPF1_STATIC_HZ, 120.0)]),
        filters("lpf1 svf", &[(p::FC_GYRO_LPF1_STATIC_HZ, 120.0), (p::FC_GYRO_LPF1_TYPE, 1.0)]),
        filters("lpf1 pt2", &[(p::FC_GYRO_LPF1_STATIC_HZ, 120.0), (p::FC_GYRO_LPF1_TYPE, 2.0)]),
        filters("lpf1 pt3", &[(p::FC_GYRO_LPF1_STATIC_HZ, 120.0), (p::FC_GYRO_LPF1_TYPE, 3.0)]),
        filters("lpf1 dynamic", &[(p::FC_GYRO_LPF1_DYN_MIN, 200.0), (p::FC_GYRO_LPF1_DYN_MAX, 600.0)]),
        filters("lpf1 dynamic svf", &[(p::FC_GYRO_LPF1_DYN_MIN, 150.0), (p::FC_GYRO_LPF1_DYN_MAX, 500.0), (p::FC_GYRO_LPF1_TYPE, 1.0)]),
        filters("lpf2 svf, half rate", &[(p::FC_GYRO_LPF2_HZ, 300.0), (p::FC_GYRO_LPF2_TYPE, 1.0), (p::FC_PID_DENOM, 2.0)]),
        filters("averaging, quarter rate", &[(p::FC_PID_DENOM, 4.0)]),
        filters("notches", &[(p::FC_GYRO_NOTCH1_HZ, 200.0), (p::FC_GYRO_NOTCH1_CUTOFF, 150.0), (p::FC_GYRO_NOTCH2_HZ, 400.0), (p::FC_GYRO_NOTCH2_CUTOFF, 300.0)]),
        filters("rpm notches", &[(p::FC_RPM_HARMONICS, 3.0)]),
        filters("rpm notches, one weight off", &[(p::FC_RPM_HARMONICS, 3.0), (p::FC_RPM_WEIGHT2, 0.0), (p::FC_RPM_WEIGHT3, 60.0), (p::FC_RPM_Q, 800.0), (p::FC_RPM_MIN_HZ, 150.0), (p::FC_RPM_FADE_RANGE, 100.0)]),
        filters("dynamic notch", &[(p::FC_DYN_NOTCH_COUNT, 1.0)]),
        filters("5 dynamic notches", &[(p::FC_DYN_NOTCH_COUNT, 5.0), (p::FC_DYN_NOTCH_Q, 200.0), (p::FC_DYN_NOTCH_MIN, 60.0), (p::FC_DYN_NOTCH_MAX, 800.0)]),
        filters("dterm pt1", &[(p::FC_DTERM_LPF1_STATIC_HZ, 90.0)]),
        filters("dterm svf and pt2", &[(p::FC_DTERM_LPF1_STATIC_HZ, 110.0), (p::FC_DTERM_LPF1_TYPE, 1.0), (p::FC_DTERM_LPF2_HZ, 140.0), (p::FC_DTERM_LPF2_TYPE, 2.0)]),
        filters("dterm dynamic", &[(p::FC_DTERM_LPF1_DYN_MIN, 70.0), (p::FC_DTERM_LPF1_DYN_MAX, 170.0), (p::FC_DTERM_LPF1_DYN_EXPO, 0.0)]),
        filters("dterm notch", &[(p::FC_DTERM_NOTCH_HZ, 260.0), (p::FC_DTERM_NOTCH_CUTOFF, 160.0)]),
        filters("yaw lowpass", &[(p::FC_YAW_LOWPASS_HZ, 100.0)]),
        // ── the whole chain
        Case::new("defaults", &[]),
        Case::new("props in", &[(p::VEH_PROPS_OUT, 0.0)]),
        Case::new("4 kHz", &[(p::FC_LOOPTIME_KHZ, 4.0)]),
        Case::new("2 kHz", &[(p::FC_LOOPTIME_KHZ, 2.0)]),
        Case::new("half rate", &[(p::FC_PID_DENOM, 2.0)]),
        // ── iterm, dterm and gains
        Case::new("no iterm relax", &[(p::FC_ITERM_RELAX, 0.0)]),
        Case::new("iterm relax rpy by gyro", &[(p::FC_ITERM_RELAX, 2.0), (p::FC_ITERM_RELAX_TYPE, 0.0)]),
        Case::new("iterm relax inc", &[(p::FC_ITERM_RELAX, 3.0), (p::FC_ITERM_RELAX_CUTOFF, 30.0)]),
        Case::new("iterm relax rpy inc by gyro", &[(p::FC_ITERM_RELAX, 4.0), (p::FC_ITERM_RELAX_TYPE, 0.0)]),
        Case::new("iterm rotation", &[(p::FC_ITERM_ROTATION, 1.0)]),
        Case::new("iterm windup", &[(p::FC_ITERM_WINDUP, 50.0), (p::FC_P_ROLL, 120.0), (p::FC_P_PITCH, 140.0), (p::FC_I_ROLL, 200.0)]),
        Case::new("anti gravity", &[(p::FC_ANTI_GRAVITY_GAIN, 200.0), (p::FC_ANTI_GRAVITY_P_GAIN, 180.0), (p::FC_ANTI_GRAVITY_CUTOFF, 12.0)]),
        Case::new("d max", &[(p::FC_D_MAX_GAIN, 60.0), (p::FC_D_MAX_ADVANCE, 100.0), (p::FC_D_MAX_ROLL, 70.0), (p::FC_D_MAX_YAW, 30.0), (p::FC_D_YAW, 10.0)]),
        Case::new("tpa on p and d", &[(p::FC_TPA_MODE, 0.0), (p::FC_TPA_RATE, 80.0), (p::FC_TPA_BREAKPOINT, 1200.0), (p::FC_TPA_LOW_RATE, 60.0), (p::FC_TPA_LOW_BREAKPOINT, 1300.0), (p::FC_TPA_LOW_ALWAYS, 1.0)]),
        Case::new("tpa negative at low throttle", &[(p::FC_TPA_LOW_RATE, -80.0), (p::FC_TPA_LOW_BREAKPOINT, 1250.0)]),
        Case::new("pid sum limits", &[(p::FC_PIDSUM_LIMIT, 150.0), (p::FC_PIDSUM_LIMIT_YAW, 120.0), (p::FC_P_YAW, 90.0)]),
        // ── feedforward
        Case::new("feedforward off", &[(p::FC_F_ROLL, 0.0), (p::FC_F_PITCH, 0.0), (p::FC_F_YAW, 0.0)]),
        Case::new("feedforward sharp", &[(p::FC_FF_SMOOTH_FACTOR, 0.0), (p::FC_FF_JITTER_FACTOR, 0.0), (p::FC_FF_AVERAGING, 0.0), (p::FC_FF_MAX_RATE_LIMIT, 0.0), (p::FC_FF_BOOST, 40.0)]),
        Case::new("feedforward soft", &[(p::FC_FF_SMOOTH_FACTOR, 80.0), (p::FC_FF_JITTER_FACTOR, 15.0), (p::FC_FF_AVERAGING, 3.0), (p::FC_FF_MAX_RATE_LIMIT, 150.0), (p::FC_FF_TRANSITION, 40.0)]),
        // ── throttle and mixer
        Case::new("throttle boost", &[(p::FC_THROTTLE_BOOST, 40.0), (p::FC_THROTTLE_BOOST_CUTOFF, 25.0)]),
        Case::new("thrust linear", &[(p::FC_THRUST_LINEAR, 60.0)]),
        Case::new("motor limit and idle", &[(p::FC_MOTOR_OUTPUT_LIMIT, 70.0), (p::FC_MOTOR_IDLE, 9.3)]),
        Case::new("sag compensation", &[(p::FC_VBAT_SAG_COMP, 100.0)]),
        Case::new("dynamic idle", &[(p::FC_DYN_IDLE_MIN_RPM, 100.0), (p::FC_DYN_IDLE_P, 70.0), (p::FC_DYN_IDLE_D, 90.0)]),
        Case::new("linear mixer", &[(p::FC_MIXER_TYPE, 1.0)]),
        Case::new("dynamic mixer", &[(p::FC_MIXER_TYPE, 2.0), (p::VEH_PROPS_OUT, 0.0)]),
        Case::new("no airmode", &[(p::FC_AIRMODE, 0.0)]),
        // ── sticks
        Case::new("betaflight rates, throttle curve", &[(p::RATES_TYPE, 0.0), (p::RATES_RC_ROLL, 100.0), (p::RATES_RC_PITCH, 120.0), (p::RATES_RC_YAW, 210.0), (p::RATES_SUPER_ROLL, 70.0), (p::RATES_SUPER_PITCH, 70.0), (p::RATES_SUPER_YAW, 40.0), (p::RATES_EXPO_ROLL, 20.0), (p::RATES_THR_MID, 40.0), (p::RATES_THR_EXPO, 60.0), (p::RATES_THR_HOVER, 35.0), (p::RATES_THR_LIMIT_TYPE, 1.0), (p::RATES_THR_LIMIT_PCT, 85.0)]),
        Case::new("deadband, throttle clip", &[(p::RX_DEADBAND, 12.0), (p::RX_YAW_DEADBAND, 30.0), (p::RATES_THR_LIMIT_TYPE, 2.0), (p::RATES_THR_LIMIT_PCT, 70.0)]),
        Case::new("no smoothing", &[(p::RX_SMOOTHING, 0.0)]),
        Case::new("fixed smoothing", &[(p::RX_SMOOTHING_CUTOFF, 40.0), (p::RX_SMOOTHING_AUTO, 60.0)]),
        link(Case::new("50 Hz link", &[]), 160),
        link(Case::new("500 Hz link", &[]), 16),
        link(Case::new("1000 Hz link", &[]), 8),
        // every seventh packet missing, a gap of 80 ms, and a new packet rate in the middle
        flying("lossy link", &[], |ms, i| {
            if ms % 28 < 4 || (900..980).contains(&ms) || (ms > 1400 && ms % 8 < 4) {
                i.rc_new = false;
            }
        }),
        // ── levelling modes
        levelling("angle", &[], |ms, i| i.mode = if ms >= 650 { ANGLE } else { 0 }),
        levelling("angle, soft", &[(p::FC_ANGLE_P, 25.0), (p::FC_ANGLE_FF, 120.0), (p::FC_ANGLE_FF_SMOOTHING, 150.0), (p::FC_ANGLE_LIMIT, 30.0), (p::FC_ANGLE_EARTH_REF, 40.0)], |ms, i| i.mode = if ms >= 650 { ANGLE } else { 0 }),
        levelling("horizon", &[], |ms, i| i.mode = if ms >= 650 { HORIZON } else { 0 }),
        levelling("horizon, wide", &[(p::FC_HORIZON_STRENGTH, 120.0), (p::FC_HORIZON_LIMIT_STICKS, 130.0), (p::FC_HORIZON_LIMIT_DEGREES, 60.0), (p::FC_HORIZON_DELAY_MS, 100.0)], |ms, i| i.mode = if ms >= 650 { HORIZON } else { 0 }),
        levelling("mode changes", &[], |ms, i| i.mode = [0, ANGLE, HORIZON, TRAINER][(ms / 311 % 4) as usize]),
        flying("acro trainer", &[(p::FC_ACRO_TRAINER_LIMIT, 10.0)], |ms, i| i.mode = if ms >= 550 { TRAINER } else { 0 }),
        // ── switches and rules
        // The jumps by 1200 deg/s leave rounding noise in the filters, which the D term multiplies. The firmware with its gyro scaled
        // by two parts in ten million is 0.5 away from itself in the same place.
        Case { loose: 0.05, ..still("arming", &[], 3.0, |ms, i| {
            i.throttle = if (800..1000).contains(&ms) { 0.2 } else { 0.0 };
            // with a raised throttle, held until it is closed, then off and on; later 2 and 3 lone packets without the switch
            i.arm = matches!(ms, 900..=1099 | 1200..=1499 | 1508..=1599 | 1612..=1799 | 1900..=2199 | 2250..=2999);
            i.acc = if (1850..2100).contains(&ms) { [0.0, 0.5, 0.866_210_94] } else { [0.0, 1.0, 0.0] };
            i.gyro = if (1800..1850).contains(&ms) { [0.0, 1200.0, 0.0] } else if (2150..2200).contains(&ms) { [0.0, -1200.0, 0.0] } else { [0.0; 3] };
        }) },
        still("turtle", &[], 3.0, |ms, i| {
            i.turtle = matches!(ms, 700..=1799 | 2300..=2999);
            i.arm = matches!(ms, 800..=1999 | 2100..=2199 | 2400..=2999);
            i.throttle = 0.0;
            i.rc = [tri(ms, 700), tri(ms + 100, 900), 0.9 * tri(ms, 1100)].map(|v| (v * 512.0).round() / 512.0);
        }),
        still("turtle, props in", &[(p::VEH_PROPS_OUT, 0.0), (p::RX_DEADBAND, 10.0)], 2.0, |ms, i| {
            i.turtle = true;
            i.rc = [0.3 * tri(ms, 300), 0.4 * tri(ms + 100, 370), tri(ms, 410)].map(|v| (v * 512.0).round() / 512.0);
        }),
        still("launch control", &[(p::FC_LAUNCH_ANGLE_LIMIT, 30.0)], 3.0, |ms, i| {
            i.launch = matches!(ms, 500..=2199 | 2400..=2999);
            i.arm = matches!(ms, 600..=1799 | 1900..=2099 | 2500..=2999);
            i.throttle = match ms {
                1000..=1300 => 0.15,
                1301..=1600 => 0.6,
                2700..=2999 => 0.2,
                _ => 0.0,
            };
            i.rc = [(tri(ms, 400) * 128.0).round() / 512.0, (tri(ms, 500) * 256.0).round() / 512.0, 0.0];
            i.gyro = [15.0 * tri(ms, 90), 25.0 * tri(ms, 130), 10.0 * tri(ms, 170)];
        }),
        still("link loss", &[], 6.5, |ms, i| {
            // 100 ms, 250 ms, 900 ms and for good; the last one comes back after 2.2 s with the arm switch on
            i.link_ok = !matches!(ms, 900..=1000 | 1100..=1350 | 1500..=2400 | 3000..=5200);
            i.arm = matches!(ms, 600..=5799 | 5900..=6499);
            i.throttle = if matches!(ms, 0..=700 | 5000..=6499) { 0.0 } else { 0.4 };
            i.rc = if ms > 700 { [(tri(ms, 200) * 512.0).round() / 512.0, (tri(ms, 270) * 256.0).round() / 512.0, 0.5] } else { [0.0; 3] };
        }),
        still("airmode starts with the throttle", &[], 2.0, |ms, i| {
            i.gyro = if ms >= 700 { [5.0, -5.0, 5.0] } else { [0.0; 3] };
            i.throttle = match ms {
                900..=1000 => 0.04,
                1001..=1200 => 0.2,
                1400..=1500 => 0.35,
                _ => 0.0,
            };
        }),
        still("yaw spin", &[], 2.0, |ms, i| {
            i.throttle = if ms >= 700 { 0.4 } else { 0.0 };
            i.rc = if ms >= 700 { [0.0, 0.0, -0.4] } else { [0.0; 3] };
            // more than the rates allow, then slowly back
            i.gyro[2] = match ms {
                800..=900 => (ms - 800) as f32 * 12.0,
                901..=1300 => 1200.0 - (ms - 900) as f32 * 3.0,
                _ => 0.0,
            };
            i.gyro[0] = if ms >= 700 { 30.0 } else { 0.0 };
        }),
    ]
}

// ───────────────────────── a recorded flight

/// `flight.bin`: two seconds of the closed loop in `rig`, a hard manoeuvre on every axis at 8 kHz. Every value is written as the
/// difference to the one before in the same channel, in as many bytes as it needs.
const TAPE_LOOPS: u32 = 16000;
/// Steps per unit and loops between two values: gyro, acceleration, motor speeds, battery, sticks, throttle.
const TAPE: [(f32, u32); 15] = [
    (16.4, 1), (16.4, 1), (16.4, 1),
    (256.0, 8), (256.0, 8), (256.0, 8),
    (0.25, 8), (0.25, 8), (0.25, 8), (0.25, 8),
    (100.0, 8),
    (512.0, 32), (512.0, 32), (512.0, 32), (1024.0, 32),
];
/// Boot and arming before the tape starts.
const LEAD_IN: u32 = 4960;

fn tape_values(i: &FcInput) -> [f32; 15] {
    let mut v = [0.0; 15];
    v[..3].copy_from_slice(&i.gyro);
    v[3..6].copy_from_slice(&i.acc);
    v[6..10].copy_from_slice(&i.rpm);
    v[10] = i.vbat;
    v[11..14].copy_from_slice(&i.rc);
    v[14] = i.throttle;
    v
}

fn play_tape(tape: &[u8], mut each: impl FnMut(u32, &FcInput)) {
    let mut i = FcInput { link_ok: true, vbat: 24.5, acc: [0.0, 1.0, 0.0], heading: f32::NAN, ..Default::default() };
    for n in 0..LEAD_IN {
        i.rc_new = n % 32 == 0;
        i.arm = n >= 4640;
        each(n, &i);
    }
    let mut bytes = tape.iter();
    let mut at = [0i32; 15];
    for n in 0..TAPE_LOOPS {
        for (at, (_, every)) in at.iter_mut().zip(TAPE) {
            if n % every == 0 {
                let (mut v, mut shift) = (0u32, 0);
                loop {
                    let b = *bytes.next().unwrap() as u32;
                    v |= (b & 127) << shift;
                    shift += 7;
                    if b < 128 {
                        break;
                    }
                }
                *at += (v >> 1) as i32 ^ -((v & 1) as i32);
            }
        }
        let v: [f32; 15] = core::array::from_fn(|c| at[c] as f32 / TAPE[c].0);
        i.gyro = [v[0], v[1], v[2]];
        i.acc = [v[3], v[4], v[5]];
        i.rpm = [v[6], v[7], v[8], v[9]];
        i.vbat = v[10];
        i.rc = [v[11], v[12], v[13]];
        i.throttle = v[14];
        i.rc_new = n % 32 == 0;
        each(LEAD_IN + n, &i);
    }
}

/// Flies the tape anew. The answers of the firmware have to be made again afterwards, `reference/regen.sh` does both.
#[test]
#[ignore = "replaces the recorded flight"]
fn record_flight() {
    let mut r = Rig::hovering(&PARAM_DEFAULTS);
    r.noise = 1.0;
    r.vibration = 40.0;
    let mut bytes = Vec::new();
    let mut last = [0i32; 15];
    for n in 0..TAPE_LOOPS {
        r.input.rc = match n / 8 {
            100..=450 => [1.0, 0.0, 0.0],
            600..=900 => [0.0, -1.0, 0.1],
            1050..=1250 => [-0.7, 0.4, 0.0],
            1300..=1600 => [0.2, 0.0, 1.0],
            1700..=1800 => [-0.3, 0.6, -0.8],
            _ => [0.0; 3],
        }
        .map(|v: f32| (v * 512.0).round() / 512.0);
        r.input.throttle = match n / 8 {
            0..=99 => 0.34,
            500..=700 => 1.0,
            701..=1000 => 0.0,
            1001..=1300 => 0.5,
            _ => 0.3,
        };
        let load: f64 = r.quad.rpm.iter().map(|v| (v / RPM_MAX).powi(3)).sum();
        r.input.vbat = (25.0 - 0.9 * load) as f32;
        r.step();
        for ((v, last), (steps, every)) in tape_values(&r.input).into_iter().zip(&mut last).zip(TAPE) {
            if n % every == 0 {
                let v = (v * steps).round() as i32;
                let d = v - *last;
                *last = v;
                let mut code = (d << 1 ^ d >> 31) as u32;
                while code > 127 {
                    bytes.push(code as u8 | 128);
                    code >>= 7;
                }
                bytes.push(code as u8);
            }
        }
    }
    fs::write(dir().join("flight.bin"), bytes).unwrap();
}

/// The tunes that the tape is played to.
fn tunes() -> [(&'static str, Params); 2] {
    [
        ("flight", PARAM_DEFAULTS),
        // what people fly: other gains, fewer filters, sharper feedforward, compensated thrust and battery
        (
            "flight with another tune",
            with(&[
                (p::FC_P_ROLL, 58.0), (p::FC_I_ROLL, 95.0), (p::FC_D_ROLL, 36.0), (p::FC_D_MAX_ROLL, 48.0), (p::FC_F_ROLL, 140.0),
                (p::FC_P_PITCH, 62.0), (p::FC_I_PITCH, 100.0), (p::FC_D_PITCH, 42.0), (p::FC_D_MAX_PITCH, 55.0), (p::FC_F_PITCH, 150.0),
                (p::FC_P_YAW, 55.0), (p::FC_I_YAW, 90.0), (p::FC_F_YAW, 100.0),
                (p::FC_D_MAX_GAIN, 0.0), (p::FC_D_MAX_ADVANCE, 35.0), (p::FC_ITERM_RELAX_CUTOFF, 25.0),
                (p::FC_GYRO_LPF1_DYN_MIN, 0.0), (p::FC_GYRO_LPF1_STATIC_HZ, 0.0), (p::FC_GYRO_LPF2_HZ, 700.0),
                (p::FC_DYN_NOTCH_COUNT, 2.0), (p::FC_DYN_NOTCH_Q, 400.0), (p::FC_RPM_Q, 900.0),
                (p::FC_DTERM_LPF1_DYN_MIN, 90.0), (p::FC_DTERM_LPF1_DYN_MAX, 190.0),
                (p::FC_FF_JITTER_FACTOR, 4.0), (p::FC_FF_SMOOTH_FACTOR, 15.0), (p::FC_FF_BOOST, 18.0),
                (p::FC_THRUST_LINEAR, 25.0), (p::FC_VBAT_SAG_COMP, 80.0), (p::FC_DYN_IDLE_MIN_RPM, 35.0), (p::FC_TPA_RATE, 60.0),
                (p::RATES_TYPE, 0.0), (p::RATES_RC_ROLL, 130.0), (p::RATES_RC_PITCH, 130.0), (p::RATES_RC_YAW, 130.0),
                (p::RATES_SUPER_ROLL, 68.0), (p::RATES_SUPER_PITCH, 68.0), (p::RATES_SUPER_YAW, 60.0), (p::RATES_EXPO_ROLL, 15.0),
            ]),
        ),
    ]
}
/// Loop of the first row and the distance: rows from boot to the end, more than one per packet.
const TAPE_ROWS: (u32, u32) = (LEAD_IN + 23, 53);
/// The dynamic notches look for peaks in a spectrum of noise, and rounding tips the balance between two that are alike. The firmware
/// differs from itself by the same 0.022 in the D term, in the same row, when its gyro is scaled by 6e-8, the last bit of a float.
const TAPE_LOOSE: f32 = 0.02;

#[test]
fn a_recorded_flight_matches_the_firmware() {
    let tape = fs::read(dir().join("flight.bin")).unwrap();
    let want = floats(&fs::read(dir().join("flight_rows.bin")).unwrap());
    let mut errors = Errors::new();
    let mut want = want.chunks(COLUMNS);
    for (name, tune) in tunes() {
        let mut fc = FlightController::new(&tune);
        let mut n_row = 0;
        play_tape(&tape, |n, i| {
            let o = fc.step(i);
            if n >= TAPE_ROWS.0 && (n - TAPE_ROWS.0).is_multiple_of(TAPE_ROWS.1) {
                errors.compare(name, TAPE_LOOSE, n_row, &row(&o), want.next().unwrap());
                n_row += 1;
            }
        });
        assert!(fc.step(&FcInput::default()).armed);
    }
    assert!(want.next().is_none());
    errors.finish();
}

// ───────────────────────── stick curves

/// Settings for the three axes, the throttle, the type of the rates and of the throttle limit.
fn curves() -> Vec<Params> {
    #[rustfmt::skip]
    let sets = [
        // type, then rate, super rate and expo per axis, then throttle mid, expo, hover, limit type and percent
        (0.0, [100.0, 70.0, 0.0], [180.0, 60.0, 50.0], [230.0, 85.0, 20.0], [50.0, 0.0, 50.0, 0.0, 100.0]),
        (0.0, [55.0, 100.0, 100.0], [255.0, 0.0, 10.0], [1.0, 95.0, 0.0], [50.0, 60.0, 30.0, 1.0, 80.0]),
        (1.0, [37.0, 80.0, 50.0], [60.0, 40.0, 0.0], [90.0, 255.0, 100.0], [35.0, 25.0, 40.0, 2.0, 60.0]),
        (1.0, [100.0, 0.0, 30.0], [5.0, 120.0, 70.0], [200.0, 10.0, 15.0], [70.0, 100.0, 20.0, 0.0, 70.0]),
        (2.0, [100.0, 70.0, 0.0], [150.0, 75.0, 20.0], [90.0, 60.0, 35.0], [20.0, 80.0, 10.0, 0.0, 100.0]),
        (2.0, [200.0, 99.0, 60.0], [50.0, 0.0, 100.0], [255.0, 90.0, 5.0], [80.0, 40.0, 75.0, 1.0, 55.0]),
        (3.0, [7.0, 67.0, 0.0], [7.0, 67.0, 54.0], [20.0, 88.0, 40.0], [0.0, 50.0, 0.0, 0.0, 100.0]),
        (3.0, [30.0, 20.0, 50.0], [100.0, 200.0, 100.0], [1.0, 199.0, 85.0], [100.0, 50.0, 100.0, 2.0, 25.0]),
        (4.0, [100.0, 67.0, 0.0], [70.0, 90.0, 30.0], [150.0, 20.0, 60.0], [50.0, 100.0, 50.0, 1.0, 99.0]),
        (4.0, [255.0, 200.0, 100.0], [10.0, 180.0, 45.0], [125.0, 100.0, 10.0], [45.0, 15.0, 25.0, 2.0, 100.0]),
    ];
    let limits = [(p::RATES_LIMIT_ROLL, 1998.0), (p::RATES_LIMIT_PITCH, 1998.0), (p::RATES_LIMIT_YAW, 900.0)];
    // the setpoint and the throttle as the curves leave them
    let plain = [(p::RX_SMOOTHING, 0.0), (p::FC_THROTTLE_BOOST, 0.0)];
    let set = |(kind, roll, pitch, yaw, throttle): (f32, [f32; 3], [f32; 3], [f32; 3], [f32; 5])| {
        let mut q = with(&[limits.as_slice(), &plain, &[(p::RATES_TYPE, kind)]].concat());
        for (axis, v) in [roll, pitch, yaw].into_iter().enumerate() {
            q[p::RATES_RC_ROLL + axis] = v[0];
            q[p::RATES_SUPER_ROLL + axis] = v[1];
            q[p::RATES_EXPO_ROLL + axis] = v[2];
        }
        for (i, v) in [p::RATES_THR_MID, p::RATES_THR_EXPO, p::RATES_THR_HOVER, p::RATES_THR_LIMIT_TYPE, p::RATES_THR_LIMIT_PCT].into_iter().zip(throttle) {
            q[i] = v;
        }
        q
    };
    sets.into_iter().map(set).collect()
}
/// Sticks from end to end and throttle positions that the C program answers for every setting.
const CURVE_STICKS: usize = 33;
const CURVE_THROTTLES: usize = 41;
const CURVE: usize = 3 * CURVE_STICKS + CURVE_THROTTLES;

#[test]
fn stick_curves_match_the_firmware() {
    let want = floats(&fs::read(dir().join("curves.bin")).unwrap());
    let sets = curves();
    assert_eq!(want.len(), sets.len() * CURVE);
    let (mut worst_rate, mut worst_throttle) = (0.0f32, 0.0f32);
    for (n, (q, want)) in sets.iter().zip(want.chunks(CURVE)).enumerate() {
        for (k, want) in want.iter().enumerate() {
            if k < 3 * CURVE_STICKS {
                let (axis, stick) = (k / CURVE_STICKS, (k % CURVE_STICKS) as f32 / 16.0 - 1.0);
                let got = rate_curve(q, axis, stick);
                let d = (got - want).abs();
                worst_rate = worst_rate.max(d / want.abs().max(1.0));
                assert!(d <= 1e-6 * want.abs() + 1e-5, "set {n} axis {axis} stick {stick}: {got} instead of {want}");
            } else {
                let stick = (k - 3 * CURVE_STICKS) as f32 / 40.0;
                let got = throttle_curve(q, stick);
                worst_throttle = worst_throttle.max((got - want).abs());
                // the stick has gone through microseconds in the firmware
                assert!((got - want).abs() <= 1e-6, "set {n} throttle {stick}: {got} instead of {want}");
            }
        }
    }
    println!("rates {worst_rate:.1e} relative, throttle {worst_throttle:.1e}");
}

// ───────────────────────── the port

fn row(o: &FcOutput) -> [f32; COLUMNS] {
    let mut r = [0.0; COLUMNS];
    for (i, v) in [o.gyro_filtered, o.setpoint, o.pid_p, o.pid_i, o.pid_d, o.pid_f].into_iter().enumerate() {
        r[3 * i..3 * i + 3].copy_from_slice(&v);
    }
    r[18..22].copy_from_slice(&o.motor);
    r[22] = o.throttle;
    r[23..26].copy_from_slice(&o.attitude);
    r
}

/// Loop, armed + 2 * turtle, reason not to arm.
type Event = (u32, u8, u8);

/// What the port does with a recording: the rows and every change of the arming state.
fn fly(case: &Case) -> (Vec<[f32; COLUMNS]>, Vec<Event>) {
    let mut fc = FlightController::new(&case.params());
    let (first, every) = case.rows();
    let (mut rows, mut events) = (Vec::new(), Vec::new());
    case.play(|n, i| {
        let o = fc.step(i);
        let state = o.armed as u8 | (o.turtle as u8) << 1;
        if events.last().is_none_or(|&(_, s, b)| (s, b) != (state, o.arm_block)) {
            events.push((n, state, o.arm_block));
        }
        if n >= first && (n - first) % every == 0 {
            rows.push(row(&o));
        }
    });
    (rows, events)
}

/// `FcOutput::arm_block` for the arming flags of the firmware.
fn block(state: u8, flags: u32) -> u8 {
    const RX_FAILSAFE: u32 = 1 << 1 | 1 << 2;
    match flags {
        _ if state & 1 != 0 => 0,
        f if f & 1 << 25 != 0 => 3,
        f if f & RX_FAILSAFE != 0 => 6,
        f if f & 1 << 7 != 0 => 1,
        f if f & 1 << 8 != 0 => 2,
        f if f & (1 << 3 | 1 << 29) != 0 => 5,
        0 => 0,
        f => panic!("unknown arming flag {f:x}"),
    }
}

/// The value of a motor column of the firmware as a duty. The lowest throttle of the protocol already turns the motor.
fn duty(steps: f32) -> f32 {
    if steps < 0.0 {
        0.0
    } else {
        steps.max(1.0) / 1999.0
    }
}

/// Absolute part of the tolerance per column, on top of a relative 1e-4.
fn floor(column: usize, loose: f32) -> f32 {
    match column {
        // the firmware's motors only know whole steps of the DShot protocol, and a thousand units of the terms are full throttle
        18..=21 => 1.01 / 1999.0 + loose / 1000.0,
        22 => 1e-5,
        // the attitude is printed in steps of 0.1 degrees, and rounding may decide for the next one
        23..=25 => 0.101,
        // Deg/s and PID units. Small ones are what is left of large ones, with the rounding of those: a D term is the difference of
        // two gyro values times the loop rate.
        _ => 2e-3 + loose,
    }
}

struct Errors {
    worst: [(f32, String); COLUMNS],
    /// Largest difference of filtered gyro, setpoint and terms per case.
    by_case: Vec<(String, f32, &'static str)>,
    count: usize,
    failures: String,
}
impl Errors {
    fn new() -> Self {
        Errors { worst: core::array::from_fn(|_| (0.0, String::new())), by_case: Vec::new(), count: 0, failures: String::new() }
    }
    fn compare(&mut self, name: &str, loose: f32, n: usize, got: &[f32; COLUMNS], want: &[f32]) {
        if self.by_case.last().is_none_or(|c| c.0 != name) {
            self.by_case.push((name.to_string(), 0.0, ""));
        }
        for c in 0..COLUMNS {
            self.count += 1;
            let want = if (18..22).contains(&c) { duty(want[c]) } else { want[c] };
            let mut d = (got[c] - want).abs();
            if c == 25 {
                d = d.min(360.0 - d);
            }
            if d > self.worst[c].0 {
                self.worst[c] = (d, format!("{name} row {n}: {} instead of {want}", got[c]));
            }
            let case = self.by_case.last_mut().unwrap();
            if c < 18 && d > case.1 {
                (case.1, case.2) = (d, NAMES[c]);
            }
            if d.is_nan() || d > floor(c, loose) + 1e-4 * want.abs() {
                let _ = writeln!(self.failures, "{name} row {n} {}: {} instead of {want}", NAMES[c], got[c]);
            }
        }
    }
    /// Prints the largest differences with `--nocapture`, and fails if there was one too many.
    fn finish(&self) {
        for (name, d, column) in &self.by_case {
            println!("{name:32} {d:.1e} {column}");
        }
        for (name, (d, at)) in NAMES.iter().zip(&self.worst) {
            println!("{name:9} {d:.2e}  {at}");
        }
        let failures = self.failures.lines().count();
        assert!(failures == 0, "{failures} of {} values differ:\n{}", self.count, self.failures);
    }
}

#[test]
fn matches_the_firmware() {
    let want = floats(&fs::read(dir().join("cases.bin")).unwrap());
    let cases = cases();
    assert_eq!(want.len(), cases.len() * ROWS * COLUMNS, "run reference/regen.sh");
    let mut errors = Errors::new();
    for (case, want) in cases.iter().zip(want.chunks(ROWS * COLUMNS)) {
        let (rows, _) = fly(case);
        for (n, want) in want.chunks(COLUMNS).enumerate() {
            errors.compare(case.name, case.loose, n, &rows[n], want);
        }
    }
    errors.finish();
}

#[test]
fn arms_and_disarms_with_the_firmware() {
    let text = fs::read_to_string(dir().join("events.txt")).unwrap();
    let cases = cases();
    let mut failures = String::new();
    for section in text.split("# ").skip(1) {
        let (name, lines) = section.split_once('\n').unwrap();
        let case = cases.iter().find(|c| c.name == name).unwrap();
        let mut want: Vec<Event> = Vec::new();
        for l in lines.lines() {
            let v: Vec<&str> = l.split(' ').collect();
            let state: u8 = v[1].parse().unwrap();
            let event = (v[0].parse().unwrap(), state & 3, block(state, u32::from_str_radix(v[2], 16).unwrap()));
            if want.last().is_none_or(|&(_, s, b)| (s, b) != (event.1, event.2)) {
                want.push(event);
            }
        }
        // The firmware does not arm in the first half second after boot, the port starts later in life.
        let boot = want.remove(0);
        assert_eq!((boot, want[0]), ((0, 0, 6), (4032, 0, 0)), "{name}");
        want[0].0 = 0;
        // Its failsafe runs in a task of its own every 10 ms and notices the end of its times up to that much later.
        let late = if name == "link loss" { 80 } else { 0 };
        let (_, got) = fly(case);
        let same = |(g, w): (&Event, &Event)| (g.1, g.2) == (w.1, w.2) && (g.0..=g.0 + late).contains(&w.0);
        if got.len() != want.len() || !got.iter().zip(&want).all(same) {
            let _ = writeln!(failures, "{name}\n  port     {got:?}\n  firmware {want:?}");
        }
    }
    assert!(failures.is_empty(), "loop, armed + 2 * turtle, block:\n{failures}");
}

// ───────────────────────── writing the files

fn parameter_list(params: &Params) -> String {
    let list = PARAM_KEYS.iter().zip(params).filter(|(k, _)| {
        // what the firmware has no setting for
        let own = ["fc.", "rates.", "rx.", "veh.props_out", "batt.cells"].iter().any(|s| k.starts_with(s));
        own && !["rx.rate_hz", "rx.latency_ms", "rx.jitter_ms"].contains(k)
    });
    list.map(|(k, v)| format!("{k}={v}\n")).collect()
}

/// The program built from `reference/bfref.c` and an empty directory for it.
struct Firmware {
    program: String,
    tmp: PathBuf,
}
impl Firmware {
    fn new() -> Self {
        Firmware {
            program: std::env::var("BFREF").expect("BFREF: path of the program built from reference/bfref.c"),
            tmp: PathBuf::from(std::env::var("BFREF_TMP").expect("BFREF_TMP: an empty directory")),
        }
    }
    /// Rows and events for a recording.
    fn fly(&self, params: &Params, recording: &[u8], rows: (u32, u32)) -> (Vec<u8>, String) {
        let path = |name: &str| self.tmp.join(name);
        fs::write(path("recording"), recording).unwrap();
        self.run(params, &[&path("recording"), Path::new(&rows.0.to_string()), Path::new(&rows.1.to_string()), &path("rows"), &path("events")]);
        (fs::read(path("rows")).unwrap(), fs::read_to_string(path("events")).unwrap())
    }
    /// Rates for sticks from end to end per axis and the throttle.
    fn curve(&self, params: &Params) -> Vec<u8> {
        let rows = self.tmp.join("rows");
        self.run(params, &[&rows]);
        fs::read(rows).unwrap()
    }
    fn run(&self, params: &Params, args: &[&Path]) {
        let list = self.tmp.join("parameters");
        fs::write(&list, parameter_list(params)).unwrap();
        assert!(Command::new(&self.program).arg(list).args(args).status().unwrap().success());
    }
}

/// Called by `reference/regen.sh`, which builds the program first.
#[test]
#[ignore = "needs the C program"]
fn regenerate() {
    let firmware = Firmware::new();
    let (mut rows, mut events) = (Vec::new(), String::new());
    for case in cases() {
        let (r, e) = firmware.fly(&case.params(), &case.record(), case.rows());
        assert!(r.len() >= ROWS * COLUMNS * 4, "{}", case.name);
        rows.extend(&r[..ROWS * COLUMNS * 4]);
        if case.signal == Signal::Still {
            let _ = write!(events, "# {}\n{e}", case.name);
        }
    }
    fs::write(dir().join("cases.bin"), rows).unwrap();
    fs::write(dir().join("events.txt"), events).unwrap();

    let mut recording = Vec::new();
    play_tape(&fs::read(dir().join("flight.bin")).unwrap(), |_, i| record(&mut recording, i));
    let rows: Vec<u8> = tunes().iter().flat_map(|(_, tune)| firmware.fly(tune, &recording, TAPE_ROWS).0).collect();
    fs::write(dir().join("flight_rows.bin"), rows).unwrap();

    let curves: Vec<u8> = curves().iter().flat_map(|q| firmware.curve(q)).collect();
    fs::write(dir().join("curves.bin"), curves).unwrap();
}
