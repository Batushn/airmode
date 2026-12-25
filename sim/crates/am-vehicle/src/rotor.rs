//! Propeller aerodynamics: blade element theory on 12 radial x 8 azimuthal stations with dynamic inflow per ring.
//!
//! The inner loops work on `[f32; NR]` without calls or branches so that LLVM turns them into SIMD on x86 and on wasm simd128.
use crate::inflow::{vrs_intensity, InflowTable};
use core::f32::consts::PI;

pub const NR: usize = 12;
pub const NPSI: usize = 8;
type Ring = [f32; NR];

/// Section model of a thin, cambered low Reynolds number propeller blade. One set for every propeller, see docs/PHYSICS.md for the fit.
#[derive(Clone, Copy, Debug)]
pub struct Airfoil {
    /// Lift curve slope per rad at low Mach.
    pub lift_slope: f32,
    /// Zero lift angle at high Reynolds numbers, rad (negative for positive camber).
    pub alpha0: f32,
    /// Reynolds number at which laminar separation has eaten half of the camber's lift.
    pub re_camber: f32,
    /// Pressure drag of that separation bubble once it covers the blade.
    pub cd_bubble: f32,
    /// sin(alpha - alpha0) where half of the attached lift is lost, positive and negative side.
    pub stall_pos: f32,
    pub stall_neg: f32,
    /// Profile drag: pressure part, and laminar friction that goes with 1 / sqrt(Re).
    pub cd_p: f32,
    pub cd_f: f32,
    /// Drag that grows with the lift coefficient squared where the separation bubble covers the blade: a thin blade loses its leading edge suction.
    pub cd_lift: f32,
    /// Normal force coefficient of the separated blade.
    pub cn_sep: f32,
    /// Stall delay by rotation, grows with (c/r)^2.
    pub stall_delay: f32,
    /// Drag divergence Mach number and quadratic wave drag factor.
    pub mach_dd: f32,
    pub wave: f32,
    /// Nose down twist at the tip of a blade with stiffness 1 at 200 m/s tip speed, rad.
    pub washout: f32,
}

pub const AIRFOIL: Airfoil = Airfoil {
    lift_slope: 5.23,
    alpha0: -0.0725,
    re_camber: 5.14e4,
    cd_bubble: 0.0108,
    stall_pos: 0.395,
    stall_neg: 0.18,
    cd_p: 0.0188,
    cd_f: 1.86,
    cd_lift: 0.0729,
    cn_sep: 1.77,
    stall_delay: 1.96,
    mach_dd: 0.615,
    wave: 3.0,
    washout: 0.0124,
};

/// Mean thrust that recirculation through the disc costs in full vortex ring state, on top of what the raised inflow takes.
const VRS_LOSS: f32 = 0.09;

/// Air properties at the craft.
#[derive(Clone, Copy, Debug)]
pub struct Air {
    pub rho: f32,
    /// Dynamic viscosity, Pa s.
    pub mu: f32,
    pub sound: f32,
}

impl Air {
    pub fn new(rho: f64, temp_c: f64) -> Air {
        let t = (temp_c + 273.15).max(150.0);
        // Sutherland's law
        let mu = 1.716e-5 * (t / 273.15).powf(1.5) * (273.15 + 110.4) / (t + 110.4);
        Air { rho: rho as f32, mu: mu as f32, sound: (331.3 * (t / 273.15).sqrt()) as f32 }
    }
}

/// Relative chord over the radius of a typical FPV blade: narrow root, widest inboard of mid span, rounded tip.
const CHORD_SHAPE: [(f32, f32); 10] =
    [(0.0, 0.7), (0.15, 0.80), (0.25, 1.0), (0.35, 1.13), (0.45, 1.19), (0.55, 1.18), (0.65, 1.11), (0.75, 1.01), (0.90, 0.80), (1.0, 0.45)];
/// Blades start here; everything inside is hub.
const ROOT: f32 = 0.15;

fn lerp_table(t: &[(f32, f32)], x: f32) -> f32 {
    let mut i = 0;
    while i + 2 < t.len() && x > t[i + 1].0 {
        i += 1;
    }
    let f = ((x - t[i].0) / (t[i + 1].0 - t[i].0)).clamp(0.0, 1.0);
    t[i].1 + (t[i + 1].1 - t[i].1) * f
}

/// Precomputed geometry of one propeller.
#[derive(Clone)]
pub struct Blade {
    pub radius: f32,
    pub blades: f32,
    r: Ring,
    x: Ring,
    /// Blade area per ring of all blades, already divided by the number of azimuth stations, times 1/2.
    area: Ring,
    /// `v |V'| = T_ring * mom / rho`
    mom: Ring,
    /// Lift deficiency gain per omega, dv/dv of the loaded annulus.
    gain: Ring,
    /// sin, cos of (pitch - alpha0), forward and reversed section.
    s_fwd: Ring,
    c_fwd: Ring,
    s_rev: Ring,
    c_rev: Ring,
    /// 1 / stall limit of both directions.
    st_fwd: Ring,
    st_rev: Ring,
    /// 1 / sqrt(r c): friction drag over the square root of rho omega / mu.
    re_shape: Ring,
    /// Prandtl tip loss: B/2 (1 - x) / x
    tip: Ring,
    twist_load: Ring,
    sin_a0: f32,
    cos_a0: f32,
    af: Airfoil,
    /// Flap inertia of one blade and square of the non rotating flap frequency (rad/s)^2.
    flap_i: f32,
    flap_w2: f32,
    /// Lock number / 8 per rho.
    flap_damp: f32,
    ct: f32,
    cq: f32,
    duct: f32,
}

/// Which geometry a blade is built from.
pub struct BladeSpec {
    pub diameter: f32,
    pub pitch: f32,
    pub blades: f32,
    pub chord: f32,
    pub inertia: f32,
    pub stiffness: f32,
    pub ct_scale: f32,
    pub cq_scale: f32,
    pub duct: f32,
}

impl Blade {
    pub fn new(s: &BladeSpec, af: &Airfoil) -> Blade {
        let radius = 0.5 * s.diameter;
        // the mean of the shape function must be one so that `chord` is blade area over blade length
        let n = 200;
        let mean = (0..n).map(|i| lerp_table(&CHORD_SHAPE, ROOT + (1.0 - ROOT) * (i as f32 + 0.5) / n as f32)).sum::<f32>() / n as f32;
        // Moulded blades follow the helix over the outer half and are flattened towards the hub. Exact nominal pitch at 75 % radius.
        let geo = |x: f32| -> (f32, f32) {
            let xe = (x * x + 0.04).sqrt() * (0.75 / (0.75f32 * 0.75 + 0.04).sqrt());
            (s.chord * lerp_table(&CHORD_SHAPE, x) / mean, (s.pitch / (2.0 * PI * radius * xe)).atan())
        };
        Blade::with_geometry(s, af, &geo)
    }

    /// `geo(x)` returns chord in metres and pitch angle in rad at the relative radius `x`. Used directly for propellers with measured geometry.
    pub fn with_geometry(s: &BladeSpec, af: &Airfoil, geo: &dyn Fn(f32) -> (f32, f32)) -> Blade {
        let radius = 0.5 * s.diameter;
        let b = s.blades;
        let z = [0.0; NR];
        let mut o = Blade {
            radius,
            blades: b,
            r: z,
            x: z,
            area: z,
            mom: z,
            gain: z,
            s_fwd: z,
            c_fwd: z,
            s_rev: z,
            c_rev: z,
            st_fwd: z,
            st_rev: z,
            re_shape: z,
            tip: z,
            twist_load: z,
            sin_a0: af.alpha0.sin(),
            cos_a0: af.alpha0.cos(),
            af: *af,
            flap_i: s.inertia.max(1e-12) / b,
            flap_w2: 0.0,
            flap_damp: 0.0,
            ct: s.ct_scale,
            cq: s.cq_scale,
            duct: s.duct.clamp(0.0, 1.0),
        };
        // First flap mode of a moulded blade, scaled from a 5 inch prop (about 130 Hz at rest).
        let f = 2.0 * PI * 130.0 * (0.065 / radius);
        o.flap_w2 = f * f * s.stiffness.max(0.05);
        // A shroud lets the wake contract less, exit area over disc area 0.5 (open) .. 0.64. Laboratory shrouds reach far more, but with tip gaps below
        // 1 % of the radius; the short ducts of these craft leave 4 % or more.
        let sigma = 0.5 + DUCT_AREA * o.duct;
        let kd = 4.0 * sigma * sigma;
        let dr = radius * (1.0 - ROOT) / NR as f32;
        let mut lock = 0.0;
        for i in 0..NR {
            let x = ROOT + (1.0 - ROOT) * (i as f32 + 0.5) / NR as f32;
            let r = x * radius;
            let (c, th) = geo(x);
            o.x[i] = x;
            o.r[i] = r;
            o.area[i] = 0.5 * c * dr * b / NPSI as f32;
            o.mom[i] = kd / (4.0 * PI * r * dr);
            o.gain[i] = kd * af.lift_slope * b * c / (8.0 * PI);
            let t = th - af.alpha0;
            o.s_fwd[i] = t.sin();
            o.c_fwd[i] = t.cos();
            let t = th + af.alpha0;
            o.s_rev[i] = t.sin();
            o.c_rev[i] = t.cos();
            let cr = (c / r) * (c / r);
            let delay = 1.0 + af.stall_delay * cr.min(0.6);
            o.st_fwd[i] = 1.0 / (af.stall_pos * delay);
            // sharp trailing edge first: the reversed section stalls early
            o.st_rev[i] = 1.0 / (af.stall_neg * 0.9 * delay);
            o.re_shape[i] = 1.0 / (r * c).max(1e-9).sqrt();
            // the shroud suppresses the tip vortex, with a gap that never closes completely
            o.tip[i] = 0.5 * b * (1.0 - x) / x + 1.5 * o.duct;
            o.twist_load[i] = -af.washout * x / s.stiffness.max(0.05) / (200.0 * 200.0) * radius * radius;
            lock += af.lift_slope * c * r * r * r * dr;
        }
        o.flap_damp = 0.5 * lock / o.flap_i;
        o
    }

    pub fn disc_area(&self) -> f32 {
        PI * self.radius * self.radius
    }
}

/// How much a full duct widens the far wake, as a share of the disc area.
const DUCT_AREA: f32 = 0.14;

/// Motion of the air relative to one rotor, all speeds in m/s.
#[derive(Clone, Copy, Debug, Default)]
pub struct Flow {
    /// Rotor speed >= 0, rad/s.
    pub omega: f32,
    /// Speed of the hub through the air along the thrust axis of the current spin direction (climb positive).
    pub vc: f32,
    /// Edgewise speed of the hub.
    pub vt: f32,
    /// Axial speed of eddies smaller than the wake, same sign as `vc`. The blades feel them, but they do not decide the state of the wake:
    /// measured thrust curves of the vortex ring state are averages over such eddies already.
    pub gust: f32,
    /// Axial speed of the blade tip from tilting of the disc, `dc cos(psi) + ds sin(psi)`. psi starts at the direction of motion and grows with the spin.
    pub dc: f32,
    pub ds: f32,
    /// Thrust gain at the same power: ground and ceiling effect.
    pub boost: f32,
    /// Remaining share of the blade area and lift, 1 healthy.
    pub health: f32,
    /// Reversed rotation (turtle mode): the section flies trailing edge first.
    pub reversed: bool,
}

/// Forces in the frame `a` thrust axis, `e1` direction of edgewise motion of the hub, `e2 = d (a x e1)` with `d` the spin sign.
#[derive(Clone, Copy, Debug, Default)]
pub struct Loads {
    pub thrust: f32,
    /// Aerodynamic torque that brakes the rotor.
    pub torque: f32,
    pub f1: f32,
    pub f2: f32,
    /// First harmonic of the thrust moment that reaches the hub: `mc = sum r dT cos(psi)`, `ms = sum r dT sin(psi)`.
    pub mc: f32,
    pub ms: f32,
}

/// Inflow states of one rotor.
#[derive(Clone, Debug)]
pub struct Rotor {
    v: Ring,
    vc1: f32,
    vs1: f32,
    skew: f32,
    /// Area mean induced velocity.
    pub v_mean: f32,
    /// Hover equivalent induced velocity of the current thrust.
    pub vh: f32,
    pub vrs: f32,
    pub loads: Loads,
}

const fn psi_table(cos: bool) -> [f32; NPSI] {
    // (k + 0.5) * 45 deg
    const A: f32 = 0.923_879_5;
    const B: f32 = 0.382_683_43;
    if cos {
        [A, B, -B, -A, -A, -B, B, A]
    } else {
        [B, A, A, B, -B, -A, -A, -B]
    }
}
const COS: [f32; NPSI] = psi_table(true);
const SIN: [f32; NPSI] = psi_table(false);

impl Default for Rotor {
    fn default() -> Self {
        Rotor { v: [0.0; NR], vc1: 0.0, vs1: 0.0, skew: 0.0, v_mean: 0.0, vh: 0.0, vrs: 0.0, loads: Loads::default() }
    }
}

impl Rotor {
    /// Loads for the current inflow, then advance the inflow by `dt`.
    pub fn update(&mut self, b: &Blade, table: &InflowTable, air: &Air, f: &Flow, dt: f32) -> Loads {
        let af = &b.af;
        let om = f.omega;
        let (s0, c0, st, side) = if f.reversed { (&b.s_rev, &b.c_rev, &b.st_rev, -1.0f32) } else { (&b.s_fwd, &b.c_fwd, &b.st_fwd, 1.0) };
        let st_neg = if f.reversed { 1.0 / af.stall_pos } else { 1.0 / af.stall_neg };
        // rotate by alpha0 to get back from (alpha - alpha0) to alpha
        let (sa0, ca0) = (side * b.sin_a0, b.cos_a0);
        let inv_sound = 1.0 / air.sound;

        // ---- per ring values that do not depend on the azimuth
        let mut ut0 = [0.0f32; NR];
        let mut up0 = [0.0f32; NR];
        let mut sb = [0.0f32; NR];
        let mut cb = [0.0f32; NR];
        let mut cd0 = [0.0f32; NR];
        let mut cdl = [0.0f32; NR];
        let rough = if f.reversed { 1.8 } else { 1.0 };
        let cd_p = af.cd_p * rough + 0.06 * (1.0 - f.health);
        let re = air.rho / air.mu * om.max(1.0 / b.radius);
        let cd_f = af.cd_f * rough / re.sqrt();
        let camber = af.re_camber * af.re_camber / (re * re);
        for i in 0..NR {
            let ur = om * b.r[i];
            // swirl of the slipstream, from the energy balance u_t * omega r = v (Vc + v)
            let sw = self.v[i] * (f.vc + self.v[i]) / (ur + 1.0);
            let lim = 0.3 * ur;
            let sw = if sw > lim { lim } else { sw };
            let sw = if sw < -lim { -lim } else { sw };
            ut0[i] = ur - sw;
            up0[i] = f.vc + f.gust + self.v[i];
            // (Re_c / Re)^2, re_shape^4 = 1 / (r c)^2
            let s2 = b.re_shape[i] * b.re_shape[i];
            let lost = camber * s2 * s2;
            let lost = lost / (1.0 + lost);
            let tw = b.twist_load[i] * om * om + side * af.alpha0 * lost;
            sb[i] = s0[i] + c0[i] * tw;
            cb[i] = c0[i] - s0[i] * tw;
            cdl[i] = af.cd_lift * lost;
            cd0[i] = cd_p + cd_f * b.re_shape[i] + af.cd_bubble * lost;
        }
        // ---- blade element loop
        let hc = f.dc + self.vc1 - self.skew;
        let hs = f.ds + self.vs1;
        let mut t = [0.0f32; NR];
        let mut q = [0.0f32; NR];
        let mut tc = [0.0f32; NR];
        let mut ts = [0.0f32; NR];
        let mut fs = [0.0f32; NR];
        let mut fc = [0.0f32; NR];
        let rho = air.rho;
        let health = f.health;
        for k in 0..NPSI {
            let (cp, sp) = (COS[k], SIN[k]);
            let vts = f.vt * sp;
            let vr = f.vt * cp;
            let hh = hc * cp + hs * sp;
            for i in 0..NR {
                let ut = ut0[i] - vts;
                let up = up0[i] + hh * b.x[i];
                let w2 = ut * ut + up * up + 1e-3;
                let w = w2.sqrt();
                let inv = 1.0 / w;
                let (sf, cf) = (up * inv, ut * inv);
                // angle against the zero lift line
                let sl = sb[i] * cf - cb[i] * sf;
                let cl = cb[i] * cf + sb[i] * sf;
                // true angle of attack
                let sa = sl * ca0 + cl * sa0;
                let ca = cl * ca0 - sl * sa0;
                let mach = w * inv_sound;
                let m2 = mach * mach;
                let m2 = if m2 > 0.72 { 0.72 } else { m2 };
                // Prandtl-Glauert, 1/sqrt(1 - M^2) as a series that stays finite
                let pg = 1.0 + m2 * (0.5 + m2 * (0.375 + m2 * 0.45));
                // loads stay outside of the conditions, or LLVM gives up on vectorising the loop
                let st_pos = st[i];
                let ts1 = sl * if sl > 0.0 { st_pos } else { st_neg };
                let t2 = ts1 * ts1;
                let att = 1.0 / (1.0 + t2 * t2 * t2);
                let cla = af.lift_slope * sl * cl * pg;
                let sep = (1.0 - att) * af.cn_sep;
                let clt = att * cla + sep * sa * ca;
                let dm = mach - af.mach_dd;
                let dm = if dm > 0.0 { dm } else { 0.0 };
                let cd = cd0[i] + cdl[i] * att * cla * cla + sep * sa * sa + af.wave * dm * dm;
                let qa = rho * w2 * b.area[i] * health;
                let l = qa * clt;
                let d = qa * cd;
                let dt_ = l * cf - d * sf;
                let df = l * sf + d * cf;
                t[i] += dt_;
                q[i] += df;
                tc[i] += dt_ * cp;
                ts[i] += dt_ * sp;
                fs[i] += df * sp;
                // tangential force plus the radial component of the skin friction
                fc[i] += df * cp;
                // drag of the spanwise flow acts against the motion
                fs[i] -= d * inv * vr * cp;
            }
        }
        // ---- integrate over the blade
        let (mut thrust, mut torque, mut mc, mut ms, mut f1, mut f2) = (0.0f32, 0.0f32, 0.0f32, 0.0f32, 0.0f32, 0.0f32);
        for i in 0..NR {
            thrust += t[i];
            torque += q[i] * b.r[i];
            mc += tc[i] * b.r[i];
            ms += ts[i] * b.r[i];
            f1 += fs[i];
            f2 -= fc[i];
        }

        // ---- inflow
        let inv_rho = 1.0 / rho;
        let lam = (f.vc + self.v_mean).abs() / (0.75 * om * b.radius + 1.0);
        let inv_sin = (1.0 + lam * lam).sqrt() / (lam + 0.02);
        let r_app = 0.4244 * b.radius;
        let (mut vsum, mut asum) = (0.0f32, 0.0f32);
        let base = f.vc * f.vc + f.vt * f.vt;
        let mut tr = [0.0f32; NR];
        let mut fl = [0.0f32; NR];
        for i in 0..NR {
            let e = b.tip[i] * inv_sin;
            // (2/pi) acos(exp(-e)) as an algebraic fit
            let p = 1.0 + e * (0.81 + e * (0.263 + e * 0.297));
            fl[i] = (1.0 - 1.0 / p).sqrt() + 0.02;
            tr[i] = t[i] * b.mom[i] * inv_rho / fl[i];
        }
        let vh2 = thrust.abs() / (2.0 * rho * b.disc_area());
        self.vh = vh2.sqrt();
        for i in 0..NR {
            let target = table.velocity(tr[i], f.vc, f.vt);
            // apparent mass of the annulus (Carpenter and Fridovich), solved implicitly including the blade's own damping
            let flow = (tr[i].abs() + base).sqrt() + 0.05;
            let kr = dt * flow / r_app;
            let g = b.gain[i] * om * health / (fl[i] * flow);
            self.v[i] += kr * (target - self.v[i]) / (1.0 + kr * (1.0 + g));
            vsum += self.v[i] * b.x[i];
            asum += b.x[i];
        }
        self.v_mean = vsum / asum;
        let vz = f.vc + self.v_mean;
        let flow = (vz * vz + f.vt * f.vt).sqrt();
        // wake skew: more downwash at the trailing side of the disc (Pitt and Peters)
        let kx = 1.473 * f.vt / (flow + vz.abs() + 0.1);
        let vp = flow.max(0.5 * self.vh) + 0.05;
        let rel = dt * vp / (0.25 * b.radius);
        let rel = rel / (1.0 + rel);
        self.skew += rel * (kx * self.v_mean - self.skew);
        // inflow induced by the thrust moment itself
        let km = 2.0 / (PI * rho * vp * b.radius * b.radius * b.radius);
        let g1 = b.gain[NR * 2 / 3] * om * health / vp;
        let rel = rel / (1.0 + rel * g1);
        self.vc1 += rel * (km * mc - self.vc1);
        self.vs1 += rel * (km * ms - self.vs1);

        // ---- flapping: blade bending filters the first harmonic, what is left reaches the hub, the tilt leans the thrust vector
        let k = b.flap_w2 + 1.0;
        let dmp = rho * b.flap_damp * om * om;
        let g = 2.0 / (b.blades * b.flap_i);
        let det = 1.0 / (k * k + dmp * dmp);
        let bc = ((k * mc - dmp * ms) * g * det).clamp(-0.2, 0.2);
        let bs = ((k * ms + dmp * mc) * g * det).clamp(-0.2, 0.2);
        let hub = 0.5 * b.blades * b.flap_i * b.flap_w2;

        // ---- shroud: extra thrust of the inlet lip, lost in edgewise flow, plus the momentum of the turned air
        let extra = 2.0 * DUCT_AREA * b.duct * thrust / (1.0 + base / (vh2 + 0.5));
        let ram = b.duct * rho * b.disc_area() * vz.abs() * f.vt;
        let vrs_x = if self.vh > 0.1 { f.vc * thrust.signum() / self.vh } else { 0.0 };
        self.vrs = vrs_intensity(vrs_x as f64, (f.vt / (self.vh + 0.1)) as f64) as f32;
        let lift = b.ct * f.boost * (1.0 - VRS_LOSS * self.vrs);
        self.loads = Loads {
            thrust: (thrust + extra) * lift,
            torque: torque * b.cq,
            f1: (f1 - thrust * bc) * b.ct - ram,
            f2: (f2 - thrust * bs) * b.ct,
            mc: hub * bc * lift + 0.45 * b.radius * ram,
            ms: hub * bs * lift,
        };
        self.loads
    }
}
