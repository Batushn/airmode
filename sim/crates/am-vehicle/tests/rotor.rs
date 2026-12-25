//! One isolated propeller against theory and wind tunnel data.
use am_vehicle::inflow::InflowTable;
use am_vehicle::rotor::*;
use core::f32::consts::PI;

const RPM: f32 = 11000.0;

fn spec() -> BladeSpec {
    BladeSpec { diameter: 0.1295, pitch: 0.109, blades: 3.0, chord: 0.0091, inertia: 4.6e-6, stiffness: 1.0, ct_scale: 1.0, cq_scale: 1.0, duct: 0.0 }
}

fn prop() -> Blade {
    Blade::new(&spec(), &AIRFOIL)
}

struct Tunnel {
    table: Box<InflowTable>,
    air: Air,
    blade: Blade,
}

impl Tunnel {
    fn new(blade: Blade) -> Tunnel {
        Tunnel { table: InflowTable::new(), air: Air::new(1.225, 15.0), blade }
    }
    fn steady(&self, rpm: f32, vc: f32, vt: f32) -> (Loads, Rotor) {
        let mut r = Rotor::default();
        let f = Flow { omega: rpm * PI / 30.0, vc, vt, boost: 1.0, health: 1.0, ..Default::default() };
        let mut l = Loads::default();
        for _ in 0..400 {
            l = r.update(&self.blade, &self.table, &self.air, &f, 0.002);
        }
        (l, r)
    }
}

#[test]
fn hover_obeys_momentum_theory() {
    let t = Tunnel::new(prop());
    let (l, r) = t.steady(RPM, 0.0, 0.0);
    let ideal = l.thrust * r.vh;
    let fom = ideal / (l.torque * RPM * PI / 30.0);
    println!("thrust {:.0} g, induced {:.2} m/s (ideal {:.2}), figure of merit {fom:.2}", l.thrust / 9.80665 * 1000.0, r.v_mean, r.vh);
    assert!((r.v_mean / r.vh - 1.0).abs() < 0.2);
    assert!(fom > 0.45 && fom < 0.7);
}

#[test]
fn thrust_falls_with_climb_and_vanishes_at_the_pitch_speed() {
    let t = Tunnel::new(prop());
    let n = RPM / 60.0;
    let mut last = f32::MAX;
    for j in [0.0, 0.2, 0.4, 0.6, 0.8, 0.9] {
        let l = t.steady(RPM, j * n * 0.1295, 0.0).0.thrust;
        assert!(l < last, "J {j}");
        last = l;
    }
    // nominal pitch over diameter is 0.84; camber adds some
    let at = |j: f32| t.steady(RPM, j * n * 0.1295, 0.0).0.thrust;
    assert!(at(0.84) > 0.0 && at(1.15) < 0.0);
}

/// Veismann et al. (77th VFS forum): at a fixed setting the thrust drops to about 0.8 of hover near 1.2 times the induced velocity and recovers beyond.
#[test]
fn vortex_ring_state() {
    let t = Tunnel::new(prop());
    let hover = t.steady(RPM, 0.0, 0.0);
    let ratios: [f32; 16] = core::array::from_fn(|k| {
        let x = 0.2 * k as f32;
        let (l, _) = t.steady(RPM, -x * hover.1.vh, 0.0);
        println!("sink {x:.1} vh: thrust x {:.3}, torque x {:.3}", l.thrust / hover.0.thrust, l.torque / hover.0.torque);
        l.thrust / hover.0.thrust
    });
    assert!(ratios[2] > 0.95 && ratios[6] > 0.74 && ratios[6] < 0.86, "{ratios:?}");
    assert!(ratios.iter().all(|r| *r > 0.72));
    assert!(t.steady(RPM, -3.0 * hover.1.vh, 0.0).0.thrust > hover.0.thrust);
    // moving forward blows the ring away
    let fast = t.steady(RPM, -1.2 * hover.1.vh, 2.0 * hover.1.vh);
    println!("sink 1.2 vh with 2 vh of forward speed: thrust x {:.3}, vrs {:.2}", fast.0.thrust / hover.0.thrust, fast.1.vrs);
    assert!(fast.0.thrust > (ratios[6] + 0.08) * hover.0.thrust && fast.1.vrs < 0.05);
}

#[test]
fn forward_flight() {
    let go = |t: &Tunnel| {
        let hover = t.steady(RPM, 0.0, 0.0).0;
        let (fast, r) = t.steady(RPM, 0.0, 15.0);
        println!("15 m/s edgewise: thrust x {:.2}, induced {:.2} m/s, drag {:.3} N, side {:.3} N, moments {:.4} {:.4} N m", fast.thrust / hover.thrust, r.v_mean, fast.f1, fast.f2, fast.mc, fast.ms);
        (hover, fast)
    };
    // translational lift: a low pitch blade has room for the higher angle of attack, a steep one is close to its stall already
    let mild = Tunnel::new(Blade::new(&BladeSpec { pitch: 0.055, ..spec() }, &AIRFOIL));
    let (hover, fast) = go(&mild);
    assert!(fast.thrust > 1.15 * hover.thrust);
    let t = Tunnel::new(prop());
    let (hover, fast) = go(&t);
    assert!(fast.thrust > 0.95 * hover.thrust);
    // a force against the motion, less lift on the retreating side
    assert!(fast.f1 < -0.02 * fast.thrust && fast.f1 > -0.4 * fast.thrust);
    assert!(fast.ms.abs() + fast.mc.abs() > 1e-4 && fast.ms.abs() + fast.mc.abs() < 0.3 * fast.thrust * t.blade.radius);
    assert!(hover.f1.abs() < 1e-3 && hover.mc.abs() < 1e-4 && hover.ms.abs() < 1e-4);
}

#[test]
fn reversed_rotation_is_weaker() {
    let t = Tunnel::new(prop());
    let f = |reversed| {
        let mut r = Rotor::default();
        let f = Flow { omega: RPM * PI / 30.0, boost: 1.0, health: 1.0, reversed, ..Default::default() };
        (0..400).map(|_| r.update(&t.blade, &t.table, &t.air, &f, 0.002).thrust).last().unwrap()
    };
    let ratio = f(true) / f(false);
    println!("reversed thrust x {ratio:.2}");
    assert!(ratio > 0.4 && ratio < 0.85);
}

#[test]
fn shroud_adds_static_thrust() {
    let duct = |duct| {
        let s = BladeSpec { diameter: 0.0762, pitch: 0.0635, blades: 5.0, chord: 0.0085, inertia: 7e-7, stiffness: 1.2, ct_scale: 1.0, cq_scale: 1.0, duct };
        let l = Tunnel::new(Blade::new(&s, &AIRFOIL)).steady(20000.0, 0.0, 0.0).0;
        // thrust at equal power: T goes with P^(2/3)
        l.thrust / l.torque.powf(2.0 / 3.0)
    };
    let gain = duct(1.0) / duct(0.0);
    println!("full duct: thrust at equal power x {gain:.2}");
    assert!(gain > 1.05 && gain < 1.2);
}

#[test]
fn air_never_gives_energy_away() {
    // Shaft power minus the work the rotor does on the craft is what the air receives. It must be positive in climb, descent, windmilling, edgewise
    // flight and with reversed rotation: anything else is a perpetual motion machine.
    let t = Tunnel::new(prop());
    let (mut n, mut least) = (0, f32::MAX);
    for reversed in [false, true] {
        for rpm in [1500.0f32, 4000.0, 8000.0, 14000.0, 30000.0] {
            for vc in (-40..=60).step_by(4) {
                for vt in [0.0f32, 3.0, 8.0, 15.0, 30.0, 55.0] {
                    let mut r = Rotor::default();
                    let f = Flow { omega: rpm * PI / 30.0, vc: vc as f32, vt, boost: 1.0, health: 1.0, reversed, ..Default::default() };
                    let (mut shaft, mut work) = (0.0, 0.0);
                    for k in 0..400 {
                        let l = r.update(&t.blade, &t.table, &t.air, &f, 0.0005);
                        if k >= 300 {
                            shaft += l.torque * f.omega / 100.0;
                            work += (l.thrust * f.vc + l.f1 * f.vt) / 100.0;
                        }
                    }
                    assert!(shaft > work, "reversed {reversed}, {rpm} rpm, climb {vc}, edgewise {vt}: {shaft} W in, {work} W out");
                    least = least.min((shaft - work) / (shaft.abs() + work.abs()));
                    n += 1;
                }
            }
        }
    }
    println!("{n} states, the air receives at least {:.1} % of the power that is exchanged", least * 100.0);
}

#[test]
fn free_rotor_windmills_the_right_way() {
    // spun by the air alone: forwards when it comes from above, backwards when it comes from below
    let t = Tunnel::new(prop());
    let free = |climb: f32, start: f32| {
        let (mut w, mut r, mut l) = (start, Rotor::default(), Loads::default());
        for _ in 0..40000 {
            let sign = w.signum();
            l = r.update(&t.blade, &t.table, &t.air, &Flow { omega: w.abs(), vc: climb * sign, boost: 1.0, health: 1.0, reversed: w < 0.0, ..Default::default() }, 0.0005);
            w -= 0.0005 * l.torque * sign / 6e-6;
        }
        (w * 30.0 / PI, l.thrust * w.signum())
    };
    for (climb, start) in [(20.0, -300.0), (-20.0, 300.0), (-10.0, 800.0)] {
        let (rpm, force) = free(climb, start);
        let j = climb / (rpm / 60.0 * t.blade.radius * 2.0);
        println!("air at {climb} m/s: {rpm:.0} rpm, J {j:.2}, force {force:.2} N");
        // drag on the craft, and a tip speed that fits the pitch of the blade
        assert!(rpm * climb > 0.0 && force * climb < 0.0 && j > 0.75 && j < 1.1);
    }
}
