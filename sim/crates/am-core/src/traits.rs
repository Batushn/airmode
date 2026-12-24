use crate::math::Vec3;

/// One contact between a query sphere and the world.
#[derive(Clone, Copy, Debug, Default)]
pub struct Contact {
    /// Point on the world surface.
    pub point: Vec3,
    /// Unit normal, points from the surface towards the sphere centre.
    pub normal: Vec3,
    /// Penetration depth, > 0 when overlapping.
    pub depth: f64,
    /// Index into [`crate::MATERIALS`].
    pub material: u8,
    /// Velocity of the surface at `point` (moving objects), world frame.
    pub velocity: Vec3,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct RayHit {
    pub t: f64,
    pub normal: Vec3,
    pub material: u8,
}

/// What the vehicle needs to know about the world. Implemented by am-world, and by simple planes in tests.
pub trait CollisionWorld {
    /// Appends contacts of a sphere to `out`. Must not allocate when `out` has spare capacity.
    fn sphere_contacts(&self, center: Vec3, radius: f64, out: &mut Vec<Contact>);
    /// Closest hit along `dir` (unit length) within `max_t`.
    fn raycast(&self, origin: Vec3, dir: Vec3, max_t: f64) -> Option<RayHit>;
    /// Cheap conservative test: `false` guarantees that nothing is closer than `radius`.
    fn near_anything(&self, center: Vec3, radius: f64) -> bool;
}

/// Infinite horizontal plane at y = `y`. Used by tests and by the garage bench.
pub struct PlaneWorld {
    pub y: f64,
    pub material: u8,
}

impl CollisionWorld for PlaneWorld {
    fn sphere_contacts(&self, c: Vec3, r: f64, out: &mut Vec<Contact>) {
        let d = r - (c.y - self.y);
        if d > 0.0 {
            out.push(Contact { point: Vec3 { x: c.x, y: self.y, z: c.z }, normal: Vec3::Y, depth: d, material: self.material, velocity: Vec3::ZERO });
        }
    }
    fn raycast(&self, o: Vec3, d: Vec3, max_t: f64) -> Option<RayHit> {
        if d.y >= -1e-9 || o.y < self.y {
            return None;
        }
        let t = (self.y - o.y) / d.y;
        (t <= max_t).then_some(RayHit { t, normal: Vec3::Y, material: self.material })
    }
    fn near_anything(&self, c: Vec3, r: f64) -> bool {
        c.y - self.y < r
    }
}

/// Everything the flight controller can sense, refreshed once per gyro loop.
#[derive(Clone, Copy, Debug, Default)]
pub struct FcInput {
    /// Raw gyro of the sensor, pilot axes, deg/s.
    pub gyro: [f32; 3],
    /// Accelerometer in the body frame (+X right, +Y up, -Z forward), g. Reads (0, 1, 0) at rest.
    pub acc: [f32; 3],
    /// Last received stick command: roll, pitch, yaw in -1..1.
    pub rc: [f32; 3],
    /// Last received throttle stick 0..1.
    pub throttle: f32,
    /// True on the loop where a new radio packet arrived.
    pub rc_new: bool,
    pub arm: bool,
    /// See INPUT.mode in the schema.
    pub mode: u8,
    pub turtle: bool,
    pub launch: bool,
    /// False while in failsafe.
    pub link_ok: bool,
    /// Bidirectional DShot telemetry, mechanical rpm.
    pub rpm: [f32; 4],
    pub vbat: f32,
    /// Barometric/GPS estimates for the hold modes: height m, climb m/s, position and velocity in the world frame.
    pub height: f32,
    pub climb: f32,
    pub pos: [f32; 3],
    pub vel: [f32; 3],
    /// True heading in degrees (compass): 0 looks to -Z, + turns right.
    pub heading: f32,
}

/// Motor commands and debug values of the flight controller.
#[derive(Clone, Copy, Debug, Default)]
pub struct FcOutput {
    /// 0..1 duty per motor. Zero means stopped.
    pub motor: [f32; 4],
    /// Reverse spin per motor (turtle mode).
    pub reverse: [bool; 4],
    pub armed: bool,
    /// See STATE.arm_block in the schema.
    pub arm_block: u8,
    pub turtle: bool,
    pub setpoint: [f32; 3],
    pub gyro_filtered: [f32; 3],
    pub pid_p: [f32; 3],
    pub pid_i: [f32; 3],
    pub pid_d: [f32; 3],
    pub pid_f: [f32; 3],
    pub throttle: f32,
    pub saturated: bool,
    /// Attitude estimate in degrees: roll right +, nose down +, yaw heading.
    pub attitude: [f32; 3],
}
