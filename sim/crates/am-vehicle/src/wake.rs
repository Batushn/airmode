//! Where the wake of the craft is. The rotors shed puffs of downwash that travel with the wind, slow down, spread and stay turbulent.
//! A rotor that comes back into them loses thrust and shakes: propwash.
use am_core::*;

const N: usize = 96;
type Soa = [f32; N];

pub struct Wake {
    x: Soa,
    y: Soa,
    z: Soa,
    /// Unit direction of the jet.
    dx: Soa,
    dy: Soa,
    dz: Soa,
    /// Jet speed, radius, and distance travelled over the initial radius.
    w: Soa,
    r: Soa,
    path: Soa,
    head: usize,
    timer: f64,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct WakeSample {
    /// Velocity of the old downwash at the rotor, world frame.
    pub velocity: [f32; 3],
    /// RMS of its turbulence, m/s.
    pub sigma: f32,
}

/// Seconds between two puffs. The jets of the four rotors merge within a rotor diameter, so the craft sheds one common wake.
const PERIOD: f64 = 0.008;
/// The merged jet halves its speed after this many rotor radii.
const DECAY: f32 = 16.0;
const SPREAD: f32 = 0.13;
/// RMS turbulence of the decaying jet relative to its speed: a free jet has 0.25 on its axis and more towards its edge, tip vortices add to it.
const INTENSITY: f32 = 0.4;
/// Share of the turbulence of a wake on the ground that is felt above it.
const LANDED: f32 = 0.12;

impl Wake {
    pub fn new() -> Box<Wake> {
        let z = [0.0; N];
        Box::new(Wake { x: z, y: z, z, dx: z, dy: z, dz: z, w: z, r: [1.0; N], path: z, head: 0, timer: 0.0 })
    }
    pub fn clear(&mut self) {
        self.w = [0.0; N];
        self.path = [0.0; N];
        self.head = 0;
        self.timer = 0.0;
    }

    /// True when it is time to shed the next puff.
    pub fn due(&mut self, dt: f64) -> bool {
        self.timer += dt;
        if self.timer < PERIOD {
            return false;
        }
        self.timer -= PERIOD;
        true
    }

    pub fn emit(&mut self, pos: Vec3, dir: Vec3, speed: f32, radius: f32) {
        self.head = (self.head + 1) % N;
        let i = self.head;
        self.x[i] = pos.x as f32;
        self.y[i] = pos.y as f32;
        self.z[i] = pos.z as f32;
        self.dx[i] = dir.x as f32;
        self.dy[i] = dir.y as f32;
        self.dz[i] = dir.z as f32;
        self.w[i] = speed;
        self.r[i] = radius;
        self.path[i] = 0.0;
    }

    /// Advect with the wind and with the jet's own speed. `ground` stops the downwash, the turbulence stays and spreads.
    pub fn advect(&mut self, wind: Vec3, ground: f32, radius: f32, dt: f32) {
        let (wx, wy, wz) = (wind.x as f32 * dt, wind.y as f32 * dt, wind.z as f32 * dt);
        let k = dt / (DECAY * radius);
        let inv_r = 1.0 / radius;
        for i in 0..N {
            let s = self.w[i] * dt;
            self.x[i] += wx + self.dx[i] * s;
            self.y[i] += wy + self.dy[i] * s;
            self.z[i] += wz + self.dz[i] * s;
            self.r[i] += SPREAD * s;
            self.path[i] += s * inv_r;
            self.w[i] *= 1.0 - self.w[i] * k;
            let low = self.y[i] < ground;
            self.y[i] = if low { ground } else { self.y[i] };
            self.dy[i] = if low { 0.0 } else { self.dy[i] };
        }
    }

    /// Old wake at a point. Fresh puffs are excluded, their effect is the momentum inflow itself.
    pub fn sample(&self, q: Vec3) -> WakeSample {
        let (px, py, pz) = (q.x as f32, q.y as f32, q.z as f32);
        let mut g = [0.0f32; N];
        for i in 0..N {
            let (dx, dy, dz) = (px - self.x[i], py - self.y[i], pz - self.z[i]);
            let r2 = self.r[i] * self.r[i];
            let e = 1.0 / (1.0 + (dx * dx + dy * dy + dz * dz) / r2);
            // about three radii away the puff has left the inflow of its own rotors
            let age = (self.path[i] - 2.5) * 0.5;
            let age = if age > 0.0 { age } else { 0.0 };
            let age = if age < 1.0 { age } else { 1.0 };
            // a jet drags along what is beside and ahead of it, not the air behind it
            let ahead = 1.0 + (dx * self.dx[i] + dy * self.dy[i] + dz * self.dz[i]) / self.r[i];
            let ahead = if ahead > 0.0 { ahead } else { 0.0 };
            let ahead = if ahead < 1.0 { ahead } else { 1.0 };
            // (1 + q^2)^-2 cut off at zero three radii away
            let b = e * e - 0.01;
            g[i] = if b > 0.0 { b * age * ahead * self.w[i] } else { 0.0 };
        }
        let (mut sx, mut sy, mut sz, mut sw, mut n) = (0.0f32, 0.0f32, 0.0f32, 0.0f32, 0.0f32);
        for i in 0..N {
            if g[i] > 0.0 {
                sx += g[i] * self.dx[i];
                sy += g[i] * self.dy[i];
                sz += g[i] * self.dz[i];
                // a jet that hit the ground has lost its direction and runs away along it, little of it comes back up
                let jet = self.dx[i] * self.dx[i] + self.dy[i] * self.dy[i] + self.dz[i] * self.dz[i];
                sw += g[i] * (LANDED + (1.0 - LANDED) * jet);
                n += g[i] / self.w[i];
            }
        }
        // overlapping puffs of one jet are the same air: average instead of sum
        let k = 1.0 / n.max(1.0);
        WakeSample { velocity: [sx * k, sy * k, sz * k], sigma: INTENSITY * sw * k }
    }
}

/// Band limited unit variance noise: second order low pass with the slow part removed.
#[derive(Clone, Copy, Debug, Default)]
pub struct Eddy {
    a: f32,
    b: f32,
    c: f32,
}

impl Eddy {
    /// `tau` is 1 / (2 pi f) of the corner frequency.
    #[inline]
    pub fn step(&mut self, tau: f32, dt: f32, noise: f32) -> f32 {
        let k = (dt / tau).min(0.8);
        self.a += -k * self.a + (2.0 * k).sqrt() * noise;
        self.b += k * (self.a - self.b);
        self.c += 0.12 * k * (self.b - self.c);
        (self.b - self.c) * 1.55
    }
}
