//! What the gyro and the accelerometer report: truth, sensor noise and the vibration of motors and propellers through the arm resonance.
use am_core::*;

/// Anti alias filter of the gyro (two pole Butterworth), Hz.
const AAF_HZ: f64 = 258.0;
const ACC_HZ: f64 = 120.0;
/// Gyro amplitude of the once per rev line of a healthy propeller at 170 m/s tip speed, deg/s before the resonance.
const IMBALANCE_DPS: f64 = 1.6;
/// Excitation that reaches the gyro without the help of the arm resonance.
const DIRECT: f64 = 8.0;

#[derive(Clone, Copy, Debug)]
pub struct ImuSpec {
    noise: f64,
    vib: f64,
    w0: f64,
    damp: f64,
    /// Tip speed to excitation, (R / 170 m/s)^2.
    tip: f64,
    blades: u32,
    broken: bool,
}

impl ImuSpec {
    pub fn new(q: &Params) -> ImuSpec {
        let g = |i: usize| q[i] as f64;
        let r = 0.5 * g(p::PROP_DIAMETER);
        ImuSpec {
            noise: g(p::IMU_NOISE_DPS).max(0.0),
            vib: g(p::IMU_VIBRATION).max(0.0),
            w0: core::f64::consts::TAU * clamp(g(p::IMU_FRAME_RES_HZ), 20.0, 1500.0),
            damp: clamp(g(p::IMU_FRAME_DAMP), 0.003, 1.0),
            tip: (r / 170.0) * (r / 170.0),
            blades: (g(p::PROP_BLADES) + 0.5).max(1.0) as u32,
            broken: g(p::OPT_DAMAGE) > 0.5,
        }
    }
}

#[derive(Clone, Copy, Debug, Default)]
struct Biquad {
    x1: f64,
    x2: f64,
    y1: f64,
    y2: f64,
}

pub struct Imu {
    /// Pilot axes, deg/s.
    pub gyro: [f32; 3],
    /// Body frame, g.
    pub acc: [f32; 3],
    /// RMS of the vibration part, deg/s.
    pub vibration: f64,
    bias: [f64; 3],
    /// Direction of the imbalance of each rotor on the three axes and phase offset.
    shape: [[f64; 3]; 4],
    res: [(f64, f64); 3],
    lp: [Biquad; 3],
    acc_lp: Vec3,
    rng: Rng,
}

impl Imu {
    pub fn new(seed: u64) -> Imu {
        let mut rng = Rng::new(seed, 7);
        let mut shape = [[0.0; 3]; 4];
        for s in shape.iter_mut() {
            // every propeller is balanced differently; yaw sees less than half of it
            let k = rng.range(0.55, 1.35);
            for (a, x) in s.iter_mut().enumerate() {
                *x = k * rng.range(0.6, 1.2) * [1.0, 0.9, 0.4][a] * if rng.f64() < 0.5 { -1.0 } else { 1.0 };
            }
        }
        let bias = [rng.normal() * 0.05, rng.normal() * 0.05, rng.normal() * 0.05];
        Imu { gyro: [0.0; 3], acc: [0.0, 1.0, 0.0], vibration: 0.0, bias, shape, res: [(0.0, 0.0); 3], lp: [Biquad::default(); 3], acc_lp: Vec3::Y, rng }
    }

    /// Forget the motion before a reset or teleport.
    pub fn settle(&mut self, acc: Vec3) {
        self.res = [(0.0, 0.0); 3];
        self.lp = [Biquad::default(); 3];
        self.acc_lp = acc;
        self.vibration = 0.0;
        self.gyro = [0.0; 3];
        self.acc = acc.to_f32();
    }

    /// `rotors`: rotor angle, speed in rad/s, propeller health. `specific` is the specific force in g.
    pub fn update(&mut self, s: &ImuSpec, w: Vec3, specific: Vec3, rotors: &[(f64, f64, f64); 4], dt: f64) {
        let mut u = [0.0f64; 3];
        for (i, &(angle, omega, health)) in rotors.iter().enumerate() {
            let om2 = omega * omega * s.tip;
            if om2 < 1e-4 {
                continue;
            }
            let (sn, cs) = (angle as f32).sin_cos();
            let (sn, cs) = (sn as f64, cs as f64);
            // imbalance grows quickly with a chipped blade, a rotor without blades is balanced again
            let miss = 1.0 - health;
            let chip = if s.broken { 14.0 * miss * (0.25 + miss) * if health < 0.03 { 0.2 } else { 1.0 } } else { 0.0 };
            let one = 1.0 + chip;
            // powers of the phasor give the harmonics without further trigonometry
            let (s2, c2) = (2.0 * sn * cs, cs * cs - sn * sn);
            let (mut sb, mut cb) = (sn, cs);
            for _ in 1..s.blades {
                (sb, cb) = (sb * cs + cb * sn, cb * cs - sb * sn);
            }
            let q = &self.shape[i];
            u[0] += om2 * (one * sn * q[0] + 0.22 * s2 * q[1] + 0.35 * sb * q[2]);
            u[1] += om2 * (one * cs * q[1] + 0.22 * c2 * q[0] + 0.35 * cb * q[2]);
            u[2] += om2 * (one * sn * q[2] + 0.10 * c2 * q[0] + 0.15 * sb * q[1]);
        }
        let k = s.vib * IMBALANCE_DPS;
        let rate = body_to_pilot_dps(w);
        // bilinear Butterworth
        let t = (core::f64::consts::PI * (AAF_HZ * dt).min(0.45)).tan();
        let a0 = 1.0 / (1.0 + core::f64::consts::SQRT_2 * t + t * t);
        let (b0, a1, a2) = (t * t * a0, 2.0 * (t * t - 1.0) * a0, (1.0 - core::f64::consts::SQRT_2 * t + t * t) * a0);
        let white = s.noise * (0.5 / (dt * AAF_HZ * 1.11)).sqrt();
        let mut e2 = 0.0;
        for a in 0..3 {
            let f = u[a] * k;
            let (mut x, mut v) = self.res[a];
            v += dt * (s.w0 * s.w0 * (f - x) - 2.0 * s.damp * s.w0 * v);
            x += dt * v;
            if !(x.abs() < 5000.0 && v.is_finite()) {
                (x, v) = (0.0, 0.0);
            }
            self.res[a] = (x, v);
            // the way around the resonance, a quarter turn out of phase so that the two never cancel
            let vib = DIRECT * k * u[[1, 2, 1][a]] + x;
            e2 += vib * vib;
            // the sensor clips at 2000 deg/s
            let raw = clamp(rate[a] + vib + self.bias[a] + white * self.rng.normal(), -2000.0, 2000.0);
            let l = &mut self.lp[a];
            let y = b0 * (raw + 2.0 * l.x1 + l.x2) - a1 * l.y1 - a2 * l.y2;
            *l = Biquad { x1: raw, x2: l.x1, y1: y, y2: l.y1 };
            // 16 bit over +-2000 deg/s
            self.gyro[a] = ((y * 16.4).round() / 16.4) as f32;
        }
        let k = (dt / 0.05).min(1.0);
        self.vibration = (self.vibration * self.vibration * (1.0 - k) + k * e2 / 3.0).sqrt();

        let shake = vec3(u[0], 0.5 * u[1], u[2] * 2.0) * (0.04 * s.vib);
        let lim = |v: f64| clamp(v, -16.0, 16.0);
        let a = specific + shake;
        let k = 1.0 - (-core::f64::consts::TAU * ACC_HZ * dt).exp();
        self.acc_lp += (vec3(lim(a.x), lim(a.y), lim(a.z)) - self.acc_lp) * k;
        self.acc = self.acc_lp.to_f32();
    }
}
