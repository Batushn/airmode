//! Shared vocabulary of the simulator: generated parameter tables, math, random numbers and the
//! interfaces between the flight controller, the vehicle and the world.
//!
//! Conventions (the whole project follows them):
//! * World frame is the three.js frame: +Y up, right handed, metres, seconds, radians unless noted.
//! * Body frame: +X right, +Y up, -Z forward, origin at the centre of gravity.
//! * Pilot axes are `[roll, pitch, yaw]` in deg/s with + = roll right, nose DOWN, yaw right (clockwise from above).
//! * Motor order is Betaflight's: 0 rear right, 1 front right, 2 rear left, 3 front left.
#[allow(clippy::all)]
pub mod gen;
pub mod math;
pub mod rng;
pub mod traits;

pub use gen::*;
pub use math::*;
pub use rng::Rng;
pub use traits::*;

/// Flat parameter block, see `schema/params.mjs`. Index with the constants in [`gen::p`].
pub type Params = [f32; PARAM_COUNT];
