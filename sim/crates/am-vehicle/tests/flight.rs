//! Free flight: equilibrium, conservation laws, drag, wakes, wind, power system and sensors.
mod support;
use am_core::*;
use am_vehicle::*;
use support::*;

/// Stick position that the mixer of the test controller turns into this duty.
fn stick(duty: f64) -> f64 {
    (duty - 0.055) / 0.945
}

#[test]
fn hover_equilibrium() {
    let mut q = reference();
    q[p::BATT_SOC] = 0.6;
    let perf = performance(&q);
    let mut v = Vehicle::new(&q);
    let mut fc = Rate::new(1.0);
    v.teleport(vec3(0.0, 50.0, 0.0), Quat::IDENTITY, Vec3::ZERO);
    let (mut sum, mut amps) = (0.0, 0.0);
    for k in 0..40000 {
        let duty = perf.hover_throttle as f64 - 0.05 * v.vel().y - 0.02 * (v.pos().y - 50.0);
        let c = fc.mix(&v, [0.0; 3], stick(duty));
        v.step(DT, &c, &[false; 4], false, &Void);
        if k >= 32000 {
            sum += c.iter().map(|x| *x as f64).sum::<f64>() / 4.0 / 8000.0;
            // the controller works against gyro noise, so one sample of the current says little
            amps += v.ibat() as f64 / 8000.0;
        }
    }
    let st = state(&v);
    let thrust: f32 = (0..4).map(|i| st[s::THRUST0 + i]).sum();
    println!("hover duty {sum:.3} (trim {:.3}), {amps:.2} A (trim {:.2}), rpm {:.0}, thrust {thrust:.2} N", perf.hover_throttle, perf.hover_current_a, v.rpm()[0]);
    assert!(v.vel().len() < 0.15 && (v.pos().y - 50.0).abs() < 0.5);
    assert!((thrust as f64 / (0.68 * 9.80665) - 1.0).abs() < 0.05);
    assert!((sum / perf.hover_throttle as f64 - 1.0).abs() < 0.05);
    assert!((amps / perf.hover_current_a as f64 - 1.0).abs() < 0.08);
}

#[test]
fn free_fall_and_terminal_velocity() {
    let q = reference();
    for (name, att, lo, hi) in [("flat", Quat::IDENTITY, 17.0, 25.0), ("nose down", nose_down(90.0), 18.0, 33.0)] {
        let mut v = Vehicle::new(&q);
        v.teleport(vec3(0.0, 1000.0, 0.0), att, Vec3::ZERO);
        for _ in 0..1600 {
            v.step(DT, &[0.0; 4], &[false; 4], false, &Void);
        }
        // after 0.2 s drag is below 1 % of the weight
        assert!((v.vel().y + 9.80665 * 0.2).abs() < 0.02, "{name}: {}", v.vel().y);
        for _ in 0..72000 {
            v.step(DT, &[0.0; 4], &[false; 4], false, &Void);
        }
        let a = v.vel().len();
        println!("terminal velocity {name}: {a:.1} m/s, props windmill at {:.0} rpm", v.rpm()[0]);
        assert!(a > lo && a < hi, "{name} {a}");
        assert!((v.acc()[1].powi(2) + v.acc()[2].powi(2)).sqrt() - 1.0 < 0.1);
    }
}

#[test]
fn full_throttle_dash_matches_the_trim_solver() {
    let q = reference();
    let perf = performance(&q);
    let mut v = Vehicle::new(&q);
    let mut fc = Rate::new(1.0);
    v.teleport(vec3(0.0, 100.0, 0.0), nose_down(60.0), vec3(0.0, 0.0, -20.0));
    let mut top = 0.0f64;
    for _ in 0..64000 {
        let tilt = v.att().rotate(Vec3::Y).y.acos().to_degrees();
        let want = 78.0 + (2.0 * (v.pos().y - 100.0) + 3.0 * v.vel().y).clamp(-20.0, 9.0);
        let c = fc.mix(&v, [0.0, (want - tilt) * 8.0, 0.0], 1.0);
        v.step(DT, &c, &[false; 4], false, &Void);
        if v.vel().y.abs() < 1.0 {
            top = top.max(-v.vel().z);
        }
    }
    println!("level top speed: flown {:.0} km/h, trim {:.0} km/h, climb {:.0} km/h", top * 3.6, perf.max_speed_ms * 3.6, perf.max_climb_ms * 3.6);
    assert!((top / perf.max_speed_ms as f64 - 1.0).abs() < 0.08);
    assert!(perf.max_speed_ms > 42.0 && perf.max_speed_ms < 60.0);
}

#[test]
fn reference_craft_performance() {
    let perf = performance(&reference());
    println!("{perf:#?}");
    assert!(perf.thrust_to_weight > 7.0 && perf.thrust_to_weight < 11.0);
    assert!(perf.hover_throttle > 0.2 && perf.hover_throttle < 0.32);
    // published spin up times of 5 inch quads: 20 to 35 ms
    assert!(perf.motor_tau_ms > 18.0 && perf.motor_tau_ms < 38.0);
    assert!(perf.hover_time_s > 360.0 && perf.hover_time_s < 660.0);
    assert!(perf.yaw_accel_dps2 < 0.5 * perf.roll_accel_dps2 && perf.yaw_accel_dps2 > 3000.0);
    // nonsense in, numbers out
    let mut bad = reference();
    bad[p::VEH_MASS] = f32::NAN;
    bad[p::PROP_CHORD] = f32::INFINITY;
    assert!(performance(&bad).hover_current_a.is_finite());
}

/// Vacuum is not available (the air model needs some density), so this uses a 25th of the normal one, no gravity and no frame drag.
fn space() -> Params {
    let mut q = reference();
    q[p::ENV_RHO] = 0.05;
    q[p::ENV_G] = 0.0;
    for i in [p::AERO_CDA_X, p::AERO_CDA_Y, p::AERO_CDA_Z, p::AERO_ROT_DRAG] {
        q[i] = 0.0;
    }
    q
}

#[test]
fn rotor_reaction_conserves_angular_momentum() {
    let q = space();
    let mut v = Vehicle::new(&q);
    // motors 1 and 2 share a spin direction: the frame must turn the other way with the same angular momentum
    for _ in 0..800 {
        v.step(DT, &[0.0, 0.6, 0.6, 0.0], &[false; 4], false, &Void);
    }
    let j = (q[p::MOTOR_J] + q[p::PROP_J]) as f64;
    let rotors: f64 = v.rpm().iter().map(|r| *r as f64 * core::f64::consts::TAU / 60.0 * j).sum();
    let frame = v.rate().y * q[p::VEH_I_YAW] as f64;
    println!("rotors {rotors:.5} N m s, frame {frame:.5}");
    // props out: motor 1 (front right) turns clockwise, the frame counter clockwise
    assert!(frame > 0.0 && (frame / rotors - 1.0).abs() < 0.12);
}

#[test]
fn gliding_loses_energy_only() {
    let mut q = reference();
    q[p::BATT_SOC] = 1.0;
    let mut v = Vehicle::new(&q);
    v.teleport(vec3(0.0, 500.0, 0.0), nose_down(20.0), vec3(6.0, 12.0, -25.0));
    let e = |v: &Vehicle| 0.5 * 0.68 * v.vel().len2() + 0.68 * 9.80665 * v.pos().y;
    let mut last = e(&v);
    for _ in 0..24000 {
        v.step(DT, &[0.0; 4], &[false; 4], false, &Void);
        let now = e(&v);
        assert!(now < last + 1e-4, "energy appeared: {last} -> {now}");
        last = now;
    }
}

#[test]
fn ground_effect_magnitude() {
    let q = reference();
    let duty = performance(&q).hover_throttle;
    let r = 0.5 * q[p::PROP_DIAMETER] as f64;
    let thrust = |z: f64| {
        let mut v = Vehicle::new(&q);
        v.teleport(vec3(0.0, z - q[p::VEH_M0_Y] as f64, 0.0), Quat::IDENTITY, Vec3::ZERO);
        for _ in 0..4000 {
            v.step(DT, &[duty; 4], &[false; 4], true, &ground());
        }
        let st = state(&v);
        ((0..4).map(|i| st[s::THRUST0 + i]).sum::<f32>(), st[s::GROUND_EFFECT])
    };
    let far = thrust(3.0);
    assert!(far.1.abs() < 0.005);
    let mut last = 1.0;
    for z in [4.0, 2.0, 1.0, 0.7] {
        let (t, ge) = thrust(z * r);
        println!("z/R {z}: thrust x {:.3}, reported +{:.1} %", t / far.0, ge * 100.0);
        assert!(t / far.0 > last);
        last = t / far.0;
    }
    // quadrotors measure +10 to +25 % at one radius (Sanchez-Cuevas et al. 2017)
    let one = thrust(r).0 / far.0;
    assert!(one > 1.08 && one < 1.25, "{one}");
}

#[test]
fn vortex_ring_state_costs_thrust_and_shakes() {
    // hover power, falling vertically: the thrust is read off the acceleration
    let q = reference();
    let hover = performance(&q).hover_throttle as f64;
    let run = |sink: f64| {
        let mut v = Vehicle::new(&q);
        let mut fc = Rate::new(1.0);
        let (mut t, mut n, mut one, mut sq, mut vrs) = (0.0, 0.0, 0.0, 0.0, 0.0f32);
        v.teleport(vec3(0.0, 500.0, 0.0), Quat::IDENTITY, Vec3::ZERO);
        for k in 0..12000 {
            // hold the sink rate by moving the craft, the inflow keeps its state
            let c = fc.mix(&v, [0.0; 3], stick(hover));
            v.step(DT, &c, &[false; 4], false, &Void);
            v.hold_velocity(vec3(0.0, -sink, 0.0));
            if k > 4000 {
                let st = state(&v);
                t += (0..4).map(|i| st[s::THRUST0 + i] as f64).sum::<f64>();
                one += st[s::THRUST0] as f64;
                sq += (st[s::THRUST0] as f64).powi(2);
                n += 1.0;
                vrs = vrs.max(st[s::VRS]);
            }
        }
        (t / n, (sq / n - (one / n).powi(2)).max(0.0).sqrt() / (one / n), vrs)
    };
    let vh = (0.68f64 * 9.80665 / (8.0 * 1.225 * core::f64::consts::PI * 0.06475f64.powi(2))).sqrt();
    let still = run(0.0);
    let mut worst = 1.0f64;
    for x in [0.3, 0.6, 0.9, 1.2, 1.5, 2.0, 2.5] {
        let r = run(x * vh);
        println!("sink {x:.1} vh: thrust x {:.2}, one rotor varies by {:.0} %, vrs {:.2}", r.0 / still.0, r.1 * 100.0, r.2);
        worst = worst.min(r.0 / still.0);
        if (0.9..1.6).contains(&x) {
            assert!(r.2 > 0.5 && r.1 > 0.05);
        }
    }
    println!("calm hover: one rotor varies by {:.1} %", still.1 * 100.0);
    assert!(worst < 0.93 && worst > 0.6, "{worst}");
    // a rotor that sinks faster than its wake leaves the ring behind; a steep blade is stalled then and wins the thrust back late
    let brake = run(3.2 * vh);
    println!("sink 3.2 vh: thrust x {:.2}, one rotor varies by {:.0} %", brake.0 / still.0, brake.1 * 100.0);
    assert!(brake.0 / still.0 > worst + 0.04 && brake.1 < 0.03);
}

/// Climb, cut the throttle, fall back into the own wake and catch it.
fn catch(prop_wash: f32, gain: f64, d_hz: f64, seed: f32) -> (f64, f64) {
    let mut q = reference();
    q[p::OPT_SEED] = seed;
    q[p::OPT_PROPWASH] = prop_wash;
    let hover = performance(&q).hover_throttle as f64;
    let mut v = Vehicle::new(&q);
    let mut fc = Rate::new(gain);
    fc.d_hz = d_hz;
    v.teleport(vec3(0.0, 100.0, 0.0), Quat::IDENTITY, Vec3::ZERO);
    fly(&mut v, &mut fc, &Void, 0.6, [0.0; 3], stick(hover), |_| {});
    fly(&mut v, &mut fc, &Void, 0.35, [0.0; 3], stick(0.65), |_| {});
    fly(&mut v, &mut fc, &Void, 2.3, [0.0; 3], 0.0, |_| {});
    let (mut e, mut n, mut peak) = (0.0, 0.0, 0.0f64);
    fly(&mut v, &mut fc, &Void, 0.7, [0.0; 3], stick(0.42), |v| {
        let g = (v.rate().x.powi(2) + v.rate().z.powi(2)).sqrt().to_degrees();
        e += g * g;
        n += 1.0;
        peak = peak.max(g);
    });
    ((e / n).sqrt(), peak)
}

#[test]
fn propwash_separates_good_and_bad_tunes() {
    // turbulence is random: average over a few flights
    let mean = |wash: f32, gain: f64, d_hz: f64| {
        let all: [(f64, f64); 6] = core::array::from_fn(|i| catch(wash, gain, d_hz, i as f32 + 1.0));
        (all.iter().map(|x| x.0).sum::<f64>() / 6.0, all.iter().map(|x| x.1).sum::<f64>() / 6.0)
    };
    let off = mean(0.0, 1.0, 110.0);
    let good = mean(1.0, 1.0, 110.0);
    let bad = mean(1.0, 0.35, 40.0);
    println!("propwash off {off:.1?}, good tune {good:.1?}, weak tune with heavy D filtering {bad:.1?} (rms, peak deg/s)");
    assert!(off.0 < 0.5);
    assert!(good.0 > 1.0 && good.0 < 10.0);
    assert!(bad.0 > 2.0 * good.0 && bad.1 > 30.0 && good.1 < 35.0);
}

#[test]
fn wind_carries_and_shakes() {
    let mut q = reference();
    q[p::ENV_WIND_X] = 8.0;
    let mut v = Vehicle::new(&q);
    v.teleport(vec3(0.0, 10.0, 0.0), Quat::IDENTITY, Vec3::ZERO);
    let w = PlaneWorld { y: 0.0, material: 1 };
    for _ in 0..2000 {
        v.step(DT, &[0.27; 4], &[false; 4], true, &w);
    }
    let st = state(&v);
    println!("wind at 10 m {:.2}", st[s::WIND_X]);
    assert!((st[s::WIND_X] - 8.0).abs() < 0.1 && (st[s::AIRSPEED] - 8.0).abs() < 0.1);
    // turbulence: mean stays, variance as specified
    q[p::ENV_TURBULENCE] = 1.0;
    v.apply(&q);
    let (mut m, mut m2, mut n) = (0.0, 0.0, 0.0);
    for _ in 0..(240 * 1000) {
        v.step(8.0 * DT, &[0.0; 4], &[false; 4], true, &w);
        let x = state(&v)[s::WIND_X] as f64;
        m += x;
        m2 += x * x;
        n += 1.0;
    }
    let sd = (m2 / n - (m / n).powi(2)).sqrt();
    println!("turbulence 1: mean {:.2}, sd {sd:.2} m/s", m / n);
    assert!((m / n - 8.0).abs() < 1.2 && sd > 1.2 && sd < 3.2);
}

#[test]
fn battery_holds_the_voltage_pilots_see() {
    // 6S 1300 mAh 100C, half full, 120 A: logs of fresh packs show 3.0 to 3.4 V per cell
    let mut q = reference();
    q[p::OPT_BATTERY] = 2.0;
    q[p::BATT_SOC] = 0.5;
    let mut v = Vehicle::new(&q);
    let mut duty = 0.8f32;
    for n in 1..=(5.0 / DT) as usize {
        v.step(DT, &[duty; 4], &[false; 4], true, &Void);
        duty = (duty + (120.0 - v.ibat()) * 2e-6).clamp(0.3, 1.0);
        if n % 8000 == 0 {
            println!("{} s at {:.0} A: {:.2} V per cell", n / 8000, v.ibat(), v.vbat() / 6.0);
            let per_cell = v.vbat() / 6.0;
            assert!(per_cell > 3.2 && per_cell < 3.5);
        }
    }
}

#[test]
fn battery_sags_recovers_and_drains() {
    let mut q = reference();
    q[p::OPT_BATTERY] = 2.0;
    let mut v = Vehicle::new(&q);
    let full = v.vbat();
    assert!((full - 25.2).abs() < 0.01);
    let mut amps = 0.0;
    for _ in 0..24000 {
        v.step(DT, &[1.0; 4], &[false; 4], true, &Void);
        amps += state(&v)[s::IBAT] as f64 * DT / 3.6;
    }
    let loaded = v.vbat();
    // the chop to idle brakes the props: for a moment the battery is charged
    let mut regen = 0.0f32;
    for _ in 0..400 {
        v.step(DT, &[0.055; 4], &[false; 4], true, &Void);
        regen = regen.min(state(&v)[s::IBAT]);
    }
    for _ in 0..40000 {
        v.step(DT, &[0.0; 4], &[false; 4], true, &Void);
    }
    let st = state(&v);
    println!("full {full:.2} V, 3 s of full throttle {loaded:.2} V, 5 s later {:.2} V, {:.0} mAh, soc {:.3}, regen {regen:.0} A", v.vbat(), st[s::MAH], st[s::SOC]);
    assert!(loaded < full - 2.0 && loaded > 19.0);
    assert!(v.vbat() > loaded + 1.5 && v.vbat() < full);
    assert!((st[s::MAH] as f64 / amps - 1.0).abs() < 0.03);
    assert!((1.0 - st[s::SOC] - st[s::MAH] / 1300.0).abs() < 0.002);
    assert!(regen < -5.0);
}

#[test]
fn motors_heat_and_burn_when_allowed() {
    let mut q = reference();
    q[p::OPT_MOTOR_HEAT] = 1.0;
    q[p::OPT_BATTERY] = 0.0;
    // a flat 13 inch propeller on a 5 inch motor
    q[p::PROP_DIAMETER] = 0.20;
    q[p::PROP_CHORD] = 0.018;
    let mut v = Vehicle::new(&q);
    let mut burnt = Vec::new();
    for k in 0..(60 * 8000) {
        v.step(DT, &[1.0; 4], &[false; 4], true, &Void);
        if k % 800 == 0 {
            burnt.extend(events(&mut v).into_iter().filter(|e| e[0] as u32 == ev::MOTOR_BURN).map(|e| (k as f64 * DT, e[9])));
        }
    }
    println!("burnt (s, motor): {burnt:.1?}");
    assert_eq!(burnt.len(), 4);
    assert!(burnt[0].0 > 3.0 && state(&v)[s::CRASHED] > 0.5);
    let mut ok = Vehicle::new(&reference());
    for _ in 0..80000 {
        ok.step(DT, &[1.0; 4], &[false; 4], true, &Void);
    }
    let t = state(&ok)[s::MTEMP0];
    println!("10 s of full throttle with the right prop: {t:.0} C");
    assert!(t > 45.0 && t < 160.0);
}

#[test]
fn gyro_noise_and_vibration() {
    let rms = |q: &Params, duty: f32| {
        let mut v = Vehicle::new(q);
        for _ in 0..4000 {
            v.step(DT, &[duty; 4], &[false; 4], true, &Void);
        }
        let (mut e, mut m, n) = (0.0, 0.0, 16000.0);
        for _ in 0..16000 {
            v.step(DT, &[duty; 4], &[false; 4], true, &Void);
            let g = v.gyro()[0] as f64;
            e += g * g / n;
            m += g / n;
        }
        (e - m * m).sqrt()
    };
    let q = reference();
    let (rest, hover, full) = (rms(&q, 0.0), rms(&q, 0.27), rms(&q, 1.0));
    println!("raw roll gyro rms: motors off {rest:.2}, hover {hover:.2}, full throttle {full:.2} deg/s");
    assert!((rest / q[p::IMU_NOISE_DPS] as f64 - 1.0).abs() < 0.25);
    assert!(hover > 0.5 && hover < 6.0 && full > hover && full < 25.0);
}

#[test]
fn accelerometer_reads_specific_force() {
    let q = reference();
    let mut v = Vehicle::new(&q);
    v.teleport(vec3(0.0, 100.0, 0.0), nose_down(30.0), Vec3::ZERO);
    v.step(DT, &[0.0; 4], &[false; 4], true, &Void);
    let a = v.acc();
    // nose down: gravity's reaction points up, which is partly backwards (+Z) in the body
    assert!((a[1] - 0.866).abs() < 0.01 && (a[2] - 0.5).abs() < 0.01, "{a:?}");
}

#[test]
fn same_seed_same_flight() {
    let run = |seed: f32, reuse: bool| {
        let mut q = reference();
        q[p::OPT_SEED] = seed;
        q[p::ENV_TURBULENCE] = 1.0;
        q[p::ENV_WIND_X] = 5.0;
        q[p::ENV_GUST] = 4.0;
        q[p::OPT_BATTERY] = 2.0;
        let mut v = Vehicle::new(&q);
        if reuse {
            for _ in 0..5000 {
                v.step(DT, &[0.5, 0.4, 0.5, 0.3], &[false; 4], false, &ground());
            }
            v.reset(vec3(0.0, 1.0, 0.0), Quat::IDENTITY);
        } else {
            v.teleport(vec3(0.0, 1.0, 0.0), Quat::IDENTITY, Vec3::ZERO);
        }
        let mut fc = Rate::new(1.0);
        fly(&mut v, &mut fc, &ground(), 3.0, [120.0, 40.0, 30.0], 0.3, |_| {});
        fly(&mut v, &mut fc, &ground(), 2.0, [0.0; 3], 0.0, |_| {});
        state(&v)
    };
    assert_eq!(run(1.0, false), run(1.0, false));
    assert_eq!(run(1.0, false), run(1.0, true), "a reset must forget the previous flight");
    assert_ne!(run(1.0, false), run(2.0, false));
}

#[test]
fn longer_steps_are_split() {
    let q = reference();
    let (mut a, mut b) = (Vehicle::new(&q), Vehicle::new(&q));
    for _ in 0..1000 {
        a.step(4.0 * DT, &[0.4, 0.41, 0.4, 0.4], &[false; 4], false, &Void);
        for _ in 0..4 {
            b.step(DT, &[0.4, 0.41, 0.4, 0.4], &[false; 4], false, &Void);
        }
    }
    assert!((a.pos() - b.pos()).len() < 1e-6);
}

#[test]
fn survives_garbage() {
    let mut q = reference();
    for i in (0..PARAM_COUNT).step_by(7) {
        q[i] = f32::NAN;
    }
    let mut v = Vehicle::new(&q);
    v.teleport(vec3(f64::NAN, 1.0, 0.0), Quat::IDENTITY, vec3(0.0, f64::INFINITY, 0.0));
    v.step(f64::NAN, &[0.5; 4], &[false; 4], false, &ground());
    for k in 0..16000 {
        let c = if k % 5 == 0 { f32::NAN } else { 3.0 };
        v.step(DT, &[c, -1.0, c, 0.2], &[k % 900 < 400, false, true, false], false, &ground());
    }
    assert!(state(&v).iter().all(|x| x.is_finite()) && v.gyro().iter().all(|x| x.is_finite()));
}

#[test]
fn step_time() {
    let mut q = reference();
    q[p::ENV_TURBULENCE] = 0.3;
    q[p::OPT_BATTERY] = 2.0;
    let mut v = Vehicle::new(&q);
    let mut best = f64::MAX;
    for _ in 0..40 {
        let t = std::time::Instant::now();
        for _ in 0..8000 {
            v.step(DT, &[0.3; 4], &[false; 4], true, &Void);
        }
        best = best.min(t.elapsed().as_secs_f64() / 8000.0 * 1e6);
    }
    println!("one step: {best:.2} us (best of 40 runs of one simulated second)");
    // the budget is 3 us; a loaded build machine gets some slack
    assert!(cfg!(debug_assertions) || best < 6.0, "{best} us");
}
