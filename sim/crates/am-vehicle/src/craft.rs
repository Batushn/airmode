//! Constants derived from the parameter block, and the forces of one rotor in the body frame. Shared by the flight model and by the trim solver.
use crate::battery::BatterySpec;
use crate::imu::ImuSpec;
use crate::inflow::InflowTable;
use crate::motor::MotorSpec;
use crate::rotor::{Air, Blade, BladeSpec, Flow, Rotor, AIRFOIL};
use am_core::*;

/// Replaces values that would poison the simulation by the defaults.
pub fn sanitize(q: &Params) -> Params {
    let mut o = *q;
    for (x, d) in o.iter_mut().zip(PARAM_DEFAULTS.iter()) {
        if !x.is_finite() {
            *x = *d;
        }
    }
    o
}

#[derive(Clone, Copy, Debug, Default)]
pub struct Mount {
    pub at: Vec3,
    /// Thrust axis, body frame.
    pub axis: Vec3,
    /// +1 turns counter clockwise seen from above.
    pub spin: f64,
}

/// Force and moment (about the CG) of a rotor on the frame in the body frame, and the aerodynamic torque against its rotation.
#[derive(Clone, Copy, Debug, Default)]
pub struct Wrench {
    pub force: Vec3,
    pub moment: Vec3,
    pub torque: f64,
    /// Thrust along the mount axis.
    pub thrust: f64,
}

pub struct Craft {
    pub mass: f64,
    pub inertia: Vec3,
    pub inv_inertia: Vec3,
    pub mounts: [Mount; 4],
    pub blade: Blade,
    pub air: Air,
    pub motor: MotorSpec,
    pub battery: BatterySpec,
    pub imu: ImuSpec,
    pub table: Box<InflowTable>,
    pub rho: f64,
    pub g: f64,
    pub temp: f64,
    cda: Vec3,
    cp: Vec3,
    /// Quadratic and speed coupled rotational drag, N m per (rad/s)^2 and per (m/s rad/s).
    rot2: Vec3,
    rot1: Vec3,
    /// Frame area under each rotor disc times its drag coefficient.
    download: f64,
    /// Induced velocity in hover, reference for cooling and for the propwash display.
    pub v_hover: f64,
    pub radius: f64,
    /// Radius of the merged wake of the craft.
    pub wake_radius: f64,
    pub propwash: f64,
    pub ground_effect: f64,
}

impl Craft {
    pub fn new(q: &Params) -> Craft {
        let g = |i: usize| q[i] as f64;
        let mass = g(p::VEH_MASS).max(0.005);
        let li = |i: usize| g(i).max(1e-8);
        let inertia = vec3(li(p::VEH_I_PITCH), li(p::VEH_I_YAW), li(p::VEH_I_ROLL));
        let tilt = g(p::VEH_MOTOR_TILT).to_radians();
        let out = if g(p::VEH_PROPS_OUT) > 0.5 { 1.0 } else { -1.0 };
        let mut mounts = [Mount::default(); 4];
        for (i, m) in mounts.iter_mut().enumerate() {
            *m = Mount {
                at: vec3(g(p::VEH_M0_X + 3 * i), g(p::VEH_M0_Y + 3 * i), g(p::VEH_M0_Z + 3 * i)),
                axis: vec3(0.0, tilt.cos(), -tilt.sin()),
                // Betaflight "props in": 0 and 3 turn clockwise, 1 and 2 counter clockwise
                spin: if i == 0 || i == 3 { out } else { -out },
            };
        }
        let radius = 0.5 * g(p::PROP_DIAMETER).max(0.01);
        let spec = BladeSpec {
            diameter: 2.0 * radius as f32,
            pitch: q[p::PROP_PITCH].max(0.001),
            blades: q[p::PROP_BLADES].max(1.0),
            chord: q[p::PROP_CHORD].max(0.0003),
            inertia: q[p::PROP_J].max(1e-11),
            stiffness: q[p::PROP_STIFFNESS],
            ct_scale: q[p::PROP_CT_SCALE],
            cq_scale: q[p::PROP_CQ_SCALE],
            duct: q[p::PROP_DUCT],
        };
        let blade = Blade::new(&spec, &AIRFOIL);
        let rho = clamp(g(p::ENV_RHO), 0.05, 5.0);
        let cda = vec3(g(p::AERO_CDA_X).max(0.0), g(p::AERO_CDA_Y).max(0.0), g(p::AERO_CDA_Z).max(0.0));
        let (hx, hz) = (g(p::COL_HALF_X).max(0.01), g(p::COL_HALF_Z).max(0.01));
        let rd = g(p::AERO_ROT_DRAG).max(0.0);
        // A plate that turns about its own axis: M = 1/2 rho cd integral of (w s)^2 s dA
        let rot2 = vec3(cda.y * hz.powi(3), (cda.x + cda.z) * (0.5 * (hx + hz)).powi(3), cda.y * hx.powi(3)) * (0.25 * 0.5 * rho * rd);
        let rot1 = vec3(cda.y * hz * hz, (cda.x + cda.z) * 0.25 * (hx + hz).powi(2), cda.y * hx * hx) * (0.33 * 0.5 * rho * rd);
        let gr = g(p::ENV_G).max(0.0);
        let area = core::f64::consts::PI * radius * radius;
        let arm = mounts.iter().map(|m| (m.at.x * m.at.x + m.at.z * m.at.z).sqrt()).sum::<f64>() * 0.25;
        Craft {
            mass,
            inertia,
            inv_inertia: vec3(1.0 / inertia.x, 1.0 / inertia.y, 1.0 / inertia.z),
            mounts,
            blade,
            air: Air::new(rho, g(p::ENV_TEMP)),
            motor: MotorSpec::new(q),
            battery: BatterySpec::new(q),
            imu: ImuSpec::new(q),
            table: InflowTable::new(),
            rho,
            g: gr,
            temp: g(p::ENV_TEMP),
            cda,
            cp: vec3(0.0, g(p::AERO_CP_Y), g(p::AERO_CP_Z)),
            rot2,
            rot1,
            download: 0.06 * cda.y,
            v_hover: (mass * gr.max(1.0) / (8.0 * rho * area)).sqrt().max(0.5),
            radius,
            wake_radius: 0.7 * (arm + radius),
            propwash: g(p::OPT_PROPWASH).max(0.0),
            ground_effect: g(p::OPT_GROUND_EFFECT).max(0.0),
        }
    }

    /// Drag and lift of the frame for a velocity `v` and rate `w` through the air, body frame. Returns force and moment.
    pub fn frame_aero(&self, v: Vec3, w: Vec3) -> (Vec3, Vec3) {
        let s2 = v.len2();
        let s = s2.sqrt();
        let q = 0.5 * self.rho * s;
        // A flat body at a small angle of attack makes more normal force than the plain cross flow drag (leading edge vortices).
        let edge = if s2 > 1e-6 { 1.0 - v.y * v.y / s2 } else { 0.0 };
        let f = vec3(-q * self.cda.x * v.x, -q * self.cda.y * v.y * (1.0 + 0.5 * edge), -q * self.cda.z * v.z);
        let m = self.cp.cross(f) - vec3(self.rot2.x * w.x.abs() * w.x, self.rot2.y * w.y.abs() * w.y, self.rot2.z * w.z.abs() * w.z) - w.mul(self.rot1) * s;
        (f, m)
    }

    /// Blade element loads of rotor `i`. `omega` is signed (negative while reversed), `hub` is the velocity of the hub through the air,
    /// `gust` the speed of small eddies against the thrust direction of the mount.
    #[allow(clippy::too_many_arguments)]
    pub fn rotor_wrench(&self, i: usize, r: &mut Rotor, omega: f64, hub: Vec3, gust: f64, w: Vec3, boost: f64, health: f64, dt: f64) -> Wrench {
        let m = &self.mounts[i];
        let sign = if omega < 0.0 { -1.0 } else { 1.0 };
        let a = m.axis * sign;
        let vc = hub.dot(a);
        let ve = hub - a * vc;
        let vt = ve.len();
        // any direction does when there is no edgewise flow
        let e1 = if vt > 1e-3 { ve / vt } else { (-Vec3::Z - a * -a.z).normalized() };
        let ae = a.cross(e1);
        let e2 = ae * m.spin;
        let flow = Flow {
            omega: omega.abs() as f32,
            vc: vc as f32,
            vt: vt as f32,
            gust: (-gust * sign) as f32,
            dc: (w.cross(e1).dot(a) * self.radius) as f32,
            ds: (w.cross(e2).dot(a) * self.radius) as f32,
            boost: boost as f32,
            health: health as f32,
            reversed: omega < 0.0,
        };
        let l = r.update(&self.blade, &self.table, &self.air, &flow, dt as f32);
        // the wash hits the arm below the disc (above it in reverse)
        let wash = 1.3 * r.v_mean as f64 + vc;
        let load = 0.5 * self.rho * self.download * wash * wash.abs() * if vt > 1.0 { 1.0 / vt } else { 1.0 };
        let force = a * (l.thrust as f64 - load) + e1 * l.f1 as f64 + e2 * l.f2 as f64;
        let hub_m = ae * -(l.mc as f64) + e1 * (m.spin * l.ms as f64);
        Wrench { force, moment: m.at.cross(force) + hub_m, torque: l.torque as f64, thrust: l.thrust as f64 * sign }
    }

    /// Extra axial flow at rotor `i` from the wakes of the rotors upstream of it, m/s along the thrust axis. `v` is the craft velocity through the air.
    pub fn interference(&self, i: usize, rotors: &[Rotor; 4], v: Vec3) -> f64 {
        let a = self.mounts[i].axis;
        let vc = v.dot(a);
        let ve = v - a * vc;
        let vt = ve.len();
        if vt < 0.5 {
            return 0.0;
        }
        let e1 = ve / vt;
        let side = a.cross(e1);
        let mut sum = 0.0;
        for (j, r) in rotors.iter().enumerate() {
            if j == i {
                continue;
            }
            let d = self.mounts[i].at - self.mounts[j].at;
            // distance downstream and to the side of the wake axis
            let back = -d.dot(e1);
            if back <= 0.3 * self.radius {
                continue;
            }
            let lateral = 1.0 - d.dot(side).abs() / (1.8 * self.radius);
            if lateral <= 0.0 {
                continue;
            }
            let vi = r.v_mean as f64;
            // how far the wake has sunk below the disc plane when it reaches rotor i
            let sink = (vc + vi) / vt * back / self.radius;
            // fully developed wake: up to twice the induced velocity of the front rotor
            sum += 1.4 * vi * lateral / (1.0 + (sink / 0.9).powi(2)).powi(2);
        }
        sum
    }

    /// Cheeseman and Bennett's image rotor plus the neighbours (Sanchez-Cuevas et al. 2017): thrust gain at constant power at height `z` over ground.
    pub fn ground_factor(&self, z: f64, cos: f64) -> f64 {
        let r = self.radius;
        let z = z.max(0.45 * r);
        let single = (r / (4.0 * z)).powi(2);
        let mut near = 0.0;
        let a = self.mounts[0].at;
        for m in &self.mounts[1..] {
            let d2 = (m.at - a).len2();
            near += r * r * z / (d2 + 4.0 * z * z).powf(1.5);
        }
        1.0 / (1.0 - clamp((single + near) * self.ground_effect * cos.max(0.0), 0.0, 0.4))
    }

    pub fn ceiling_factor(&self, z: f64, cos: f64) -> f64 {
        let k = (z / self.radius).max(0.05) + 0.25;
        1.0 + clamp(0.08 / (k * k) * cos.max(0.0) * self.ground_effect, 0.0, 0.5)
    }
}
