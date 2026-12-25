//! Port of `flight/imu.c`: Mahony attitude estimator. The accelerometer only corrects it while it measures about 1 g, and in
//! acro the gyro is integrated at 100 Hz, so hard manoeuvres leave a few degrees of error that heal slowly, like on a real quad.
//!
//! Frames are Betaflight's: body X forward, Y left, Z up; earth north, west, up.
use crate::filter::{pt2_gain, Pt2};
use crate::maths::{acos_approx, atan2_approx, sin_cos_approx, DEG_TO_RAD, RAD_TO_DEG};
use core::f32::consts::PI;

const ACC_LPF_HZ: f32 = 25.0;
const ACC_PERIOD_S: f32 = 0.001;
/// Rate of the attitude task, slow in acro and fast in the levelling modes.
const PERIOD_ACRO_S: f32 = 0.01;
const PERIOD_LEVEL_S: f32 = 0.002;
/// `imu_dcm_kp` default of 2500.
const DCM_KP: f32 = 0.25;
const RESET_GYRO_LIMIT_DPS: f32 = 15.0;
const RESET_QUIET_S: f32 = 0.25;
const RESET_ACTIVE_S: f32 = 0.5;

/// While disarmed the gain rises in steps once the craft lies still, to get rid of whatever a crash did to the estimate.
#[derive(Clone, Copy, PartialEq)]
enum GainState {
    Armed,
    Restart,
    Quiet,
    Reset,
    Disarmed,
}

pub struct Imu {
    /// w, x, y, z. Body to earth.
    q: [f32; 4],
    seeded: bool,
    acc_lpf: [Pt2; 3],
    acc_wait: f32,
    acc_mean: [f32; 3],
    wait: f32,
    gain_state: GainState,
    gain_timer: f32,
    /// Roll right, nose down, heading 0..360 clockwise, degrees in steps of 0.1.
    pub attitude: [f32; 3],
}

impl Imu {
    pub fn new() -> Self {
        let mut acc_lpf = [Pt2::default(); 3];
        for f in &mut acc_lpf {
            f.k = pt2_gain(ACC_LPF_HZ, ACC_PERIOD_S);
        }
        Imu {
            q: [1.0, 0.0, 0.0, 0.0],
            seeded: false,
            acc_lpf,
            acc_wait: 0.0,
            acc_mean: [0.0; 3],
            wait: 0.0,
            gain_state: GainState::Disarmed,
            gain_timer: 0.0,
            attitude: [0.0; 3],
        }
    }

    /// Earth up in the body frame, the third row of the rotation matrix.
    fn up(&self) -> [f32; 3] {
        let [w, x, y, z] = self.q;
        [2.0 * (x * z - w * y), 2.0 * (y * z + w * x), 1.0 - 2.0 * (x * x + y * y)]
    }
    pub fn cos_tilt(&self) -> f32 {
        self.up()[2]
    }

    /// Smoothed accelerometer value along the thrust axis, g.
    pub fn load(&self) -> f32 {
        self.acc_mean[2]
    }

    /// Smoothed acceleration without gravity, m/s^2: east, north, up.
    pub fn earth_acceleration(&self) -> [f32; 3] {
        const G: f32 = 9.80665;
        let [w, x, y, z] = self.q;
        let a = self.acc_mean;
        let north = (1.0 - 2.0 * (y * y + z * z)) * a[0] + 2.0 * (x * y - w * z) * a[1] + 2.0 * (x * z + w * y) * a[2];
        let west = 2.0 * (x * y + w * z) * a[0] + (1.0 - 2.0 * (x * x + z * z)) * a[1] + 2.0 * (y * z - w * x) * a[2];
        let u = self.up();
        let up = u[0] * a[0] + u[1] * a[1] + u[2] * a[2];
        [-west * G, north * G, (up - 1.0) * G]
    }

    /// Takes over a known attitude, w x y z in Betaflight's frames. For a craft that was moved by hand of the game.
    pub fn set(&mut self, q: [f32; 4]) {
        self.q = q;
        self.seeded = true;
        self.normalize();
        self.update_euler();
    }

    /// On every gyro loop. `gyro` in deg/s and `acc` in g in body axes, `heading` is what the compass shows if there is one.
    pub fn update(&mut self, dt: f32, gyro: [f32; 3], acc: [f32; 3], heading: Option<f32>, armed: bool, level: bool) {
        if !self.seeded {
            self.seed(acc, heading.unwrap_or(0.0));
        }
        self.acc_wait += dt;
        if self.acc_wait >= ACC_PERIOD_S * 0.999 {
            self.acc_wait = 0.0;
            for axis in 0..3 {
                self.acc_mean[axis] = self.acc_lpf[axis].apply(acc[axis]);
            }
        }
        self.wait += dt;
        let period = if level { PERIOD_LEVEL_S } else { PERIOD_ACRO_S };
        if self.wait >= period * 0.999 {
            let dt = self.wait;
            self.wait = 0.0;
            self.mahony(dt, gyro, heading, armed);
            self.update_euler();
        }
    }

    /// A powered up flight controller had seconds to find its attitude. Starting with it saves the player that wait.
    fn seed(&mut self, acc: [f32; 3], heading: f32) {
        self.seeded = true;
        let norm = (acc[0] * acc[0] + acc[1] * acc[1] + acc[2] * acc[2]).sqrt();
        let (mut roll, mut pitch) = (0.0, 0.0);
        if norm > 0.1 {
            roll = atan2_approx(acc[1], acc[2]);
            pitch = 0.5 * PI - acos_approx(-acc[0] / norm);
            for (f, a) in self.acc_lpf.iter_mut().zip(acc) {
                f.seed(a);
            }
            self.acc_mean = acc;
        }
        let (sr, cr) = sin_cos_approx(roll * 0.5);
        let (sp, cp) = sin_cos_approx(pitch * 0.5);
        let (sy, cy) = sin_cos_approx(-heading * DEG_TO_RAD * 0.5);
        self.q = [
            cr * cp * cy + sr * sp * sy,
            sr * cp * cy - cr * sp * sy,
            cr * sp * cy + sr * cp * sy,
            cr * cp * sy - sr * sp * cy,
        ];
        self.normalize();
        self.update_euler();
    }

    fn normalize(&mut self) {
        let [w, x, y, z] = self.q;
        let n = (w * w + x * x + y * y + z * z).sqrt();
        if n > 1e-6 && n.is_finite() {
            self.q = self.q.map(|v| v / n);
        } else {
            self.q = [1.0, 0.0, 0.0, 0.0];
        }
    }

    /// `imuCalcKpGain()`
    fn gain(&mut self, dt: f32, use_acc: bool, gyro: [f32; 3], armed: bool) -> f32 {
        if armed {
            self.gain_state = GainState::Armed;
            return DCM_KP;
        }
        if !use_acc || gyro.iter().any(|g| g.abs() > RESET_GYRO_LIMIT_DPS) {
            self.gain_state = GainState::Restart;
        }
        self.gain_timer += dt;
        match self.gain_state {
            GainState::Armed | GainState::Restart => {
                self.gain_timer = 0.0;
                self.gain_state = GainState::Quiet;
                DCM_KP
            }
            GainState::Quiet => {
                if self.gain_timer >= RESET_QUIET_S {
                    self.gain_timer = 0.0;
                    self.gain_state = GainState::Reset;
                }
                DCM_KP
            }
            GainState::Reset => {
                if self.gain_timer >= RESET_ACTIVE_S {
                    self.gain_state = GainState::Disarmed;
                }
                DCM_KP * 100.0
            }
            GainState::Disarmed => DCM_KP * 10.0,
        }
    }

    /// `imuMahonyAHRSupdate()`
    fn mahony(&mut self, dt: f32, gyro: [f32; 3], heading: Option<f32>, armed: bool) {
        let u = self.up();
        let [ax, ay, az] = self.acc_mean;
        let norm = (ax * ax + ay * ay + az * az).sqrt();
        let use_acc = 0.9 < norm && norm < 1.1;
        let kp = self.gain(dt, use_acc, gyro, armed);

        let mut e = [0.0; 3];
        if let Some(heading) = heading {
            // Sine of the angle between the estimated and the measured north, a full step when they point apart. The heading of the
            // nose loses its meaning when it points straight up or down, a magnetometer vector would not: fade out there.
            let (s, c) = sin_cos_approx((self.heading() - heading) * DEG_TO_RAD);
            let error = if c > 0.0 { s } else { s.signum() } * (1.0 - u[0] * u[0]).max(0.0).sqrt();
            e = u.map(|v| v * error);
        }
        if use_acc {
            let (ax, ay, az) = (ax / norm, ay / norm, az / norm);
            e[0] += ay * u[2] - az * u[1];
            e[1] += az * u[0] - ax * u[2];
            e[2] += ax * u[1] - ay * u[0];
        }
        let half = 0.5 * dt;
        let gx = (gyro[0] * DEG_TO_RAD + kp * e[0]) * half;
        let gy = (gyro[1] * DEG_TO_RAD + kp * e[1]) * half;
        let gz = (gyro[2] * DEG_TO_RAD + kp * e[2]) * half;
        let [w, x, y, z] = self.q;
        self.q = [
            w - x * gx - y * gy - z * gz,
            x + w * gx + y * gz - z * gy,
            y + w * gy - x * gz + z * gx,
            z + w * gz + x * gy - y * gx,
        ];
        self.normalize();
    }

    /// Clockwise from north, degrees, -180..180.
    fn heading(&self) -> f32 {
        let [w, x, y, z] = self.q;
        -atan2_approx(2.0 * (x * y + w * z), 1.0 - 2.0 * (y * y + z * z)) * RAD_TO_DEG
    }

    /// `imuUpdateEulerAngles()`, which hands out tenths of a degree.
    fn update_euler(&mut self) {
        let u = self.up();
        let tenths = |deg: f32| (deg * 10.0).round_ties_even() / 10.0;
        let roll = tenths(atan2_approx(u[1], u[2]) * RAD_TO_DEG);
        let pitch = tenths((0.5 * PI - acos_approx(-u[0])) * RAD_TO_DEG);
        let mut yaw = tenths(self.heading());
        if yaw < 0.0 {
            yaw += 360.0;
        }
        self.attitude = [roll, pitch, yaw];
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const DT: f32 = 1.25e-4;
    const STILL: [f32; 3] = [0.0, 0.0, 1.0];

    fn run(imu: &mut Imu, seconds: f32, gyro: [f32; 3], acc: [f32; 3], heading: f32, armed: bool, level: bool) {
        for _ in 0..(seconds / DT) as usize {
            imu.update(DT, gyro, acc, Some(heading), armed, level);
        }
    }

    #[test]
    fn starts_with_the_attitude_it_lies_in() {
        let mut imu = Imu::new();
        imu.update(DT, [0.0; 3], STILL, Some(90.0), false, false);
        assert_eq!(imu.attitude, [0.0, 0.0, 90.0]);
        // 30 degrees nose down: the nose sees gravity as acceleration to the back; 20 degrees rolled right: up is on the left
        let mut imu = Imu::new();
        let (s, c) = 30f32.to_radians().sin_cos();
        imu.update(DT, [0.0; 3], [-s, 0.0, c], Some(-45.0), false, false);
        assert!((imu.attitude[1] - 30.0).abs() < 0.11 && (imu.attitude[2] - 315.0).abs() < 0.11, "{:?}", imu.attitude);
        let mut imu = Imu::new();
        let (s, c) = 20f32.to_radians().sin_cos();
        imu.update(DT, [0.0; 3], [0.0, s, c], Some(0.0), false, false);
        assert!((imu.attitude[0] - 20.0).abs() < 0.11, "{:?}", imu.attitude);
    }

    #[test]
    fn integrates_the_gyro_with_the_right_signs() {
        for level in [false, true] {
            let mut imu = Imu::new();
            run(&mut imu, 0.02, [0.0; 3], STILL, 0.0, true, level);
            // free fall: no help from the accelerometer
            run(&mut imu, 0.1, [0.0; 3], [0.0; 3], 0.0, true, level);
            run(&mut imu, 0.5, [90.0, 0.0, 0.0], [0.0; 3], 0.0, true, level);
            assert!((imu.attitude[0] - 45.0).abs() < 1.5, "{:?}", imu.attitude);
            let mut imu = Imu::new();
            run(&mut imu, 0.02, [0.0; 3], STILL, 0.0, true, level);
            run(&mut imu, 0.5, [0.0, 90.0, 0.0], [0.0; 3], 0.0, true, level);
            assert!((imu.attitude[1] - 45.0).abs() < 1.5, "{:?}", imu.attitude);
        }
    }

    #[test]
    fn accelerometer_and_compass_pull_it_back_slowly_in_flight_and_fast_on_the_bench() {
        let mut imu = Imu::new();
        run(&mut imu, 0.1, [0.0; 3], STILL, 0.0, true, false);
        // 0.1 s at 200 deg/s that never happened
        run(&mut imu, 0.1, [200.0, 0.0, 0.0], STILL, 0.0, true, false);
        let wrong = imu.attitude[0];
        assert!((18.0..21.0).contains(&wrong));
        run(&mut imu, 1.0, [0.0; 3], STILL, 0.0, true, false);
        // the gain is 0.25 / s
        assert!((imu.attitude[0] / wrong - (-0.25f32).exp()).abs() < 0.03, "{} of {wrong}", imu.attitude[0]);
        // a 3 g turn: no correction at all
        run(&mut imu, 0.3, [0.0; 3], [0.0, 0.0, 3.0], 0.0, true, false);
        let before = imu.attitude[0];
        run(&mut imu, 2.0, [0.0; 3], [0.0, 0.0, 3.0], 0.0, true, false);
        assert!((imu.attitude[0] - before).abs() < 0.2);
        // disarmed and at rest: gone within a second, heading included
        run(&mut imu, 1.2, [0.0; 3], STILL, 120.0, false, false);
        assert!(imu.attitude[0].abs() < 0.3 && (imu.attitude[2] - 120.0).abs() < 1.0, "{:?}", imu.attitude);
    }

    #[test]
    fn earth_acceleration_has_the_right_axes() {
        // heading east, leaning 45 degrees forward with 1.414 g along the thrust axis: 1 g to the east, no climb
        let mut imu = Imu::new();
        let s = core::f32::consts::FRAC_1_SQRT_2;
        imu.update(DT, [0.0; 3], [-s, 0.0, s], Some(90.0), true, true);
        for f in &mut imu.acc_lpf {
            f.seed(0.0);
        }
        imu.acc_lpf[2].seed(core::f32::consts::SQRT_2);
        imu.acc_mean = [0.0, 0.0, core::f32::consts::SQRT_2];
        let [e, n, u] = imu.earth_acceleration();
        assert!((e - 9.8).abs() < 0.05 && n.abs() < 0.05 && u.abs() < 0.05, "{e} {n} {u}");
    }
}
