//! Small f64 math kit. Positions stay in f64 because one 8 kHz step moves the craft by less than an f32 ulp far from the origin.
use core::ops::{Add, AddAssign, Div, Mul, MulAssign, Neg, Sub, SubAssign};

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Vec3 {
    pub x: f64,
    pub y: f64,
    pub z: f64,
}

pub const fn vec3(x: f64, y: f64, z: f64) -> Vec3 {
    Vec3 { x, y, z }
}

impl Vec3 {
    pub const ZERO: Vec3 = vec3(0.0, 0.0, 0.0);
    pub const X: Vec3 = vec3(1.0, 0.0, 0.0);
    pub const Y: Vec3 = vec3(0.0, 1.0, 0.0);
    pub const Z: Vec3 = vec3(0.0, 0.0, 1.0);
    pub fn dot(self, o: Vec3) -> f64 {
        self.x * o.x + self.y * o.y + self.z * o.z
    }
    pub fn cross(self, o: Vec3) -> Vec3 {
        vec3(self.y * o.z - self.z * o.y, self.z * o.x - self.x * o.z, self.x * o.y - self.y * o.x)
    }
    pub fn len2(self) -> f64 {
        self.dot(self)
    }
    pub fn len(self) -> f64 {
        self.len2().sqrt()
    }
    pub fn normalized(self) -> Vec3 {
        let l = self.len();
        if l > 1e-12 {
            self / l
        } else {
            Vec3::ZERO
        }
    }
    /// Component-wise product.
    pub fn mul(self, o: Vec3) -> Vec3 {
        vec3(self.x * o.x, self.y * o.y, self.z * o.z)
    }
    pub fn lerp(self, o: Vec3, t: f64) -> Vec3 {
        self + (o - self) * t
    }
    pub fn from_f32(v: [f32; 3]) -> Vec3 {
        vec3(v[0] as f64, v[1] as f64, v[2] as f64)
    }
    pub fn to_f32(self) -> [f32; 3] {
        [self.x as f32, self.y as f32, self.z as f32]
    }
    pub fn is_finite(self) -> bool {
        self.x.is_finite() && self.y.is_finite() && self.z.is_finite()
    }
}

impl Add for Vec3 {
    type Output = Vec3;
    fn add(self, o: Vec3) -> Vec3 {
        vec3(self.x + o.x, self.y + o.y, self.z + o.z)
    }
}
impl Sub for Vec3 {
    type Output = Vec3;
    fn sub(self, o: Vec3) -> Vec3 {
        vec3(self.x - o.x, self.y - o.y, self.z - o.z)
    }
}
impl Mul<f64> for Vec3 {
    type Output = Vec3;
    fn mul(self, s: f64) -> Vec3 {
        vec3(self.x * s, self.y * s, self.z * s)
    }
}
impl Div<f64> for Vec3 {
    type Output = Vec3;
    fn div(self, s: f64) -> Vec3 {
        self * (1.0 / s)
    }
}
impl Neg for Vec3 {
    type Output = Vec3;
    fn neg(self) -> Vec3 {
        vec3(-self.x, -self.y, -self.z)
    }
}
impl AddAssign for Vec3 {
    fn add_assign(&mut self, o: Vec3) {
        *self = *self + o;
    }
}
impl SubAssign for Vec3 {
    fn sub_assign(&mut self, o: Vec3) {
        *self = *self - o;
    }
}
impl MulAssign<f64> for Vec3 {
    fn mul_assign(&mut self, s: f64) {
        *self = *self * s;
    }
}

/// Unit quaternion, body -> world when used as an attitude.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Quat {
    pub x: f64,
    pub y: f64,
    pub z: f64,
    pub w: f64,
}

impl Default for Quat {
    fn default() -> Self {
        Quat::IDENTITY
    }
}

impl Quat {
    pub const IDENTITY: Quat = Quat { x: 0.0, y: 0.0, z: 0.0, w: 1.0 };
    pub fn from_axis_angle(axis: Vec3, angle: f64) -> Quat {
        let (s, c) = (angle * 0.5).sin_cos();
        let a = axis.normalized() * s;
        Quat { x: a.x, y: a.y, z: a.z, w: c }
    }
    pub fn conj(self) -> Quat {
        Quat { x: -self.x, y: -self.y, z: -self.z, w: self.w }
    }
    pub fn normalized(self) -> Quat {
        let l = (self.x * self.x + self.y * self.y + self.z * self.z + self.w * self.w).sqrt();
        if l < 1e-12 {
            return Quat::IDENTITY;
        }
        Quat { x: self.x / l, y: self.y / l, z: self.z / l, w: self.w / l }
    }
    /// Hamilton product: `(a * b).rotate(v) == a.rotate(b.rotate(v))`.
    #[allow(clippy::should_implement_trait)]
    pub fn mul(self, o: Quat) -> Quat {
        Quat {
            x: self.w * o.x + self.x * o.w + self.y * o.z - self.z * o.y,
            y: self.w * o.y - self.x * o.z + self.y * o.w + self.z * o.x,
            z: self.w * o.z + self.x * o.y - self.y * o.x + self.z * o.w,
            w: self.w * o.w - self.x * o.x - self.y * o.y - self.z * o.z,
        }
    }
    pub fn rotate(self, v: Vec3) -> Vec3 {
        let q = vec3(self.x, self.y, self.z);
        let t = q.cross(v) * 2.0;
        v + t * self.w + q.cross(t)
    }
    /// World -> body for an attitude quaternion.
    pub fn unrotate(self, v: Vec3) -> Vec3 {
        self.conj().rotate(v)
    }
    /// Integrate a body-frame angular velocity (rad/s) exactly over `dt`.
    pub fn integrate_body(self, w: Vec3, dt: f64) -> Quat {
        let th = w.len() * dt;
        if th < 1e-14 {
            return self;
        }
        self.mul(Quat::from_axis_angle(w, th)).normalized()
    }
}

/// Body angular velocity (rad/s, body frame) -> pilot axes `[roll, pitch, yaw]` in deg/s.
pub fn body_to_pilot_dps(w: Vec3) -> [f64; 3] {
    let k = 180.0 / core::f64::consts::PI;
    [-w.z * k, -w.x * k, -w.y * k]
}
/// Pilot axes in deg/s -> body angular velocity (rad/s).
pub fn pilot_dps_to_body(r: [f64; 3]) -> Vec3 {
    let k = core::f64::consts::PI / 180.0;
    vec3(-r[1] * k, -r[2] * k, -r[0] * k)
}

pub fn clamp(v: f64, lo: f64, hi: f64) -> f64 {
    v.max(lo).min(hi)
}
pub fn clampf(v: f32, lo: f32, hi: f32) -> f32 {
    v.max(lo).min(hi)
}
pub fn smoothstep(a: f64, b: f64, x: f64) -> f64 {
    let t = clamp((x - a) / (b - a), 0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn pilot_axes_have_the_documented_signs() {
        // roll right: the up vector tips to +X
        let q = Quat::IDENTITY.integrate_body(pilot_dps_to_body([90.0, 0.0, 0.0]), 0.5);
        assert!(q.rotate(Vec3::Y).x > 0.6);
        // nose down: the forward vector tips to -Y
        let q = Quat::IDENTITY.integrate_body(pilot_dps_to_body([0.0, 90.0, 0.0]), 0.5);
        assert!(q.rotate(-Vec3::Z).y < -0.6);
        // yaw right: the forward vector turns to +X
        let q = Quat::IDENTITY.integrate_body(pilot_dps_to_body([0.0, 0.0, 90.0]), 0.5);
        assert!(q.rotate(-Vec3::Z).x > 0.6);
        let r = body_to_pilot_dps(pilot_dps_to_body([10.0, 20.0, 30.0]));
        assert!((r[0] - 10.0).abs() < 1e-9 && (r[1] - 20.0).abs() < 1e-9 && (r[2] - 30.0).abs() < 1e-9);
    }
}
