//! Wind: logarithmic mean profile, Dryden turbulence (MIL-F-8785C, low altitude) and discrete gusts.
use am_core::*;
use core::f64::consts::{FRAC_1_SQRT_2, PI, TAU};

/// Roughness length of open grass land, m.
const Z0: f64 = 0.05;

pub struct Wind {
    /// Mean wind plus turbulence plus gust at the craft, world frame.
    pub now: Vec3,
    /// Small eddies that differ from rotor to rotor, vertical component, m/s.
    pub local: [f64; 4],
    mean10: Vec3,
    level: f64,
    gust: f64,
    u: f64,
    v: [f64; 2],
    w: [f64; 2],
    until_gust: f64,
    gust_t: f64,
    gust_len: f64,
    gust_vec: Vec3,
    rng: Rng,
}

impl Wind {
    pub fn new(q: &Params, seed: u64) -> Wind {
        let mut w = Wind {
            now: Vec3::ZERO,
            local: [0.0; 4],
            mean10: Vec3::ZERO,
            level: 0.0,
            gust: 0.0,
            u: 0.0,
            v: [0.0; 2],
            w: [0.0; 2],
            until_gust: 2.0,
            gust_t: 0.0,
            gust_len: 0.0,
            gust_vec: Vec3::ZERO,
            rng: Rng::new(seed, 11),
        };
        w.apply(q);
        w
    }
    pub fn apply(&mut self, q: &Params) {
        self.mean10 = vec3(q[p::ENV_WIND_X] as f64, 0.0, q[p::ENV_WIND_Z] as f64);
        self.level = q[p::ENV_TURBULENCE].max(0.0) as f64;
        self.gust = q[p::ENV_GUST].max(0.0) as f64;
    }
    pub fn mean(&self, height: f64) -> Vec3 {
        let h = clamp(height, 0.0, 300.0);
        self.mean10 * (((h + Z0) / Z0).ln() / ((10.0 + Z0) / Z0).ln())
    }

    /// `airspeed` decides how fast the craft flies through the frozen eddies. Called at about 1 kHz.
    pub fn update(&mut self, height: f64, airspeed: f64, dt: f64) {
        let speed10 = self.mean10.len();
        let mean = self.mean(height);
        if self.level <= 0.0 && self.gust <= 0.0 {
            self.now = mean;
            self.local = [0.0; 4];
            return;
        }
        // intensities and scales of MIL-F-8785C below 1000 ft; a little convection remains without wind
        let ft = clamp(height, 1.5, 300.0) * 3.28084;
        let f = 0.177 + 0.000823 * ft;
        let sw = self.level * (0.3 + 0.1 * speed10);
        let su = sw / f.powf(0.4);
        let lw = ft / 3.28084;
        let lu = lw / f.powf(1.2);
        let va = airspeed.max(1.5);
        let (tu, tw) = (dt * va / lu, dt * va / lw);
        let n = (2.0 * tu).sqrt();
        self.u += -tu * self.u + n * self.rng.normal();
        self.v[0] += -tu * self.v[0] + n * self.rng.normal();
        self.v[1] += tu * (self.v[0] - self.v[1]);
        self.w[0] += -tw * self.w[0] + (2.0 * tw).sqrt() * self.rng.normal();
        self.w[1] += tw * (self.w[0] - self.w[1]);
        // (1 + sqrt3 s T) / (1 + s T)^2 split into two first order parts, unit variance
        let lat = |x: [f64; 2]| (1.7320508 * x[0] - 0.7320508 * x[1]) * FRAC_1_SQRT_2;
        let dir = if speed10 > 0.1 { self.mean10 / speed10 } else { Vec3::X };
        let side = vec3(-dir.z, 0.0, dir.x);
        let turb = dir * (self.u * su) + side * (lat(self.v) * su) + Vec3::Y * (lat(self.w) * sw);

        // eddies of about the craft's size, Kolmogorov: sigma ~ (l / L)^(1/3)
        let tl = (dt * va / 0.12).min(0.5);
        let sl = sw * (0.12 / lw).cbrt() * 0.7;
        for x in self.local.iter_mut() {
            *x += -tl * *x + sl * (2.0 * tl).sqrt() * self.rng.normal();
        }

        let mut gust = Vec3::ZERO;
        if self.gust > 0.0 {
            if self.gust_len > 0.0 {
                self.gust_t += dt;
                let k = self.gust_t / self.gust_len;
                if k >= 1.0 {
                    self.gust_len = 0.0;
                    self.until_gust = self.rng.range(1.5, 7.0);
                } else {
                    gust = self.gust_vec * (0.5 - 0.5 * (TAU * k).cos());
                }
            } else {
                self.until_gust -= dt;
                if self.until_gust <= 0.0 {
                    self.gust_t = 0.0;
                    self.gust_len = self.rng.range(0.8, 3.0);
                    let a = if speed10 > 0.1 { self.rng.range(-0.5, 0.5) } else { self.rng.range(-PI, PI) };
                    let s = self.gust * self.rng.range(0.4, 1.0);
                    self.gust_vec = (dir * a.cos() + side * a.sin()) * s + Vec3::Y * (s * self.rng.range(-0.2, 0.2));
                }
            }
        }
        self.now = mean + turb + gust;
    }
}
