//! Closed loop flights: the controller has to fly a rigid body, not just match numbers.
mod rig;

use am_core::*;
use am_fc::{rate_curve, FlightController};
use rig::*;

fn v(x: f64, y: f64, z: f64) -> Vec3 {
    Vec3 { x, y, z }
}

const ANGLE: u8 = 1;
const HORIZON: u8 = 2;
const ALT_HOLD: u8 = 3;
const POS_HOLD: u8 = 4;
const TRAINER: u8 = 5;

// ───────────────────────── acro

#[test]
fn a_positive_stick_turns_the_positive_way_with_both_prop_directions() {
    for props_out in [0.0, 1.0] {
        let q = with(&[(p::VEH_PROPS_OUT, props_out)]);
        for axis in 0..3 {
            for stick in [0.5f32, -0.5] {
                let mut r = Rig::hovering(&q);
                // the first motor reaction already pushes the right way, before any feedback can correct a wrong sign
                r.input.rc[axis] = stick;
                r.run(0.03, |_| {});
                let torque = r.quad.torque(false);
                let push = [-torque.z, -torque.x, -torque.y][axis] * stick as f64;
                assert!(push > 0.0, "props out {props_out} axis {axis} stick {stick}: torque {push}");
                r.run(0.3, |_| {});
                let want = rate_curve(&q, axis, stick) as f64;
                let rates = r.quad.rates();
                assert!((r.out.setpoint[axis] as f64 - want).abs() < 1.0);
                assert!((rates[axis] - want).abs() < 0.05 * want.abs(), "axis {axis}: {rates:?} instead of {want}");
                for other in 0..3 {
                    assert!(other == axis || rates[other].abs() < 15.0, "axis {axis} leaks into {other}: {rates:?}");
                }
                assert!((r.out.gyro_filtered[axis] as f64 - rates[axis]).abs() < 10.0);
            }
        }
    }
}

#[test]
fn full_roll_step_is_fast_and_does_not_ring() {
    for (axis, name, max_overshoot, max_rise) in [(0, "roll", 0.15, 60.0), (1, "pitch", 0.15, 65.0), (2, "yaw", 0.1, 140.0)] {
        for noisy in [false, true] {
            let mut r = Rig::hovering(&PARAM_DEFAULTS);
            if noisy {
                r.noise = 1.5;
                r.vibration = 60.0;
            }
            let s = step_response(&mut r, axis, 1.0, 0.6);
            println!("{name} 670 deg/s, noise {noisy}: {s:.3?}");
            assert!((r.out.setpoint[axis] - 670.0).abs() < 1.0);
            assert!(s.overshoot < max_overshoot && s.rise_ms < max_rise, "{name} {s:?}");
            assert!(s.ripple < 0.03 && s.swings <= 3, "{name} {s:?}");
        }
    }
}

#[test]
fn the_stop_after_a_flip_is_clean() {
    let mut r = Rig::hovering(&PARAM_DEFAULTS);
    r.input.rc[0] = 1.0;
    r.run(0.4, |_| {});
    r.input.rc[0] = 0.0;
    let (mut back, mut late) = (0.0f64, 0.0f64);
    let start = r.t;
    r.run(0.5, |r| {
        let rate = r.quad.rates()[0];
        back = back.min(rate);
        if r.t > start + 0.15 {
            late = late.max(rate.abs());
        }
    });
    println!("bounce back {back:.1} deg/s, after 150 ms {late:.1} deg/s");
    assert!(back > -0.1 * 670.0 && late < 10.0);
}

#[test]
fn stable_over_the_whole_throttle_range() {
    for throttle in [0.0, 0.1, 0.25, 0.5, 0.75, 1.0] {
        let mut r = Rig::hovering(&PARAM_DEFAULTS);
        r.noise = 1.0;
        r.input.throttle = throttle;
        r.run(0.4, |_| {});
        let mut worst = 0.0f64;
        r.run(0.6, |r| worst = r.quad.rates().iter().fold(worst, |m, v| m.max(v.abs())));
        assert!(worst < 4.0, "throttle {throttle}: {worst} deg/s without a stick command");
        for axis in 0..2 {
            let s = step_response(&mut r, axis, 0.6, 0.4);
            r.input.rc = [0.0; 3];
            r.run(0.3, |_| {});
            println!("throttle {throttle} axis {axis}: {s:.3?}");
            // The same tune gets hotter with throttle: the thrust of the plant grows with the square of the motor speed, while its
            // motors stay as slow as in a hover. It may overshoot there but has to calm down.
            // The limits belong to the defaults of the firmware (D max follows the stick, not the gyro; PID at half the gyro rate).
            let limit = if throttle > 0.6 { 0.6 } else { 0.16 };
            assert!(s.overshoot < limit && s.ripple < 0.04 && s.swings <= 6, "throttle {throttle} axis {axis}: {s:?}");
        }
    }
}

#[test]
fn loop_rates_and_denominators_fly_the_same() {
    for (khz, denom) in [(8.0, 1.0), (8.0, 2.0), (8.0, 4.0), (4.0, 1.0), (4.0, 2.0), (3.2, 1.0), (2.0, 1.0)] {
        let q = with(&[(p::FC_LOOPTIME_KHZ, khz), (p::FC_PID_DENOM, denom)]);
        let mut r = Rig::hovering(&q);
        assert_eq!(r.fc.loop_hz(), (khz * 1000.0) as u32);
        let s = step_response(&mut r, 0, 1.0, 0.4);
        println!("{khz} kHz / {denom}: {s:.3?}");
        assert!(s.overshoot < 0.2 && s.ripple < 0.05, "{khz} kHz / {denom}: {s:?}");
    }
}

#[test]
fn every_mixer_and_idle_variant_flies() {
    for mixer in [0.0, 1.0, 2.0] {
        for dyn_idle in [0.0, 40.0] {
            for airmode in [0.0, 1.0] {
                let q = with(&[
                    (p::FC_MIXER_TYPE, mixer),
                    (p::FC_DYN_IDLE_MIN_RPM, dyn_idle),
                    (p::FC_AIRMODE, airmode),
                    (p::FC_THRUST_LINEAR, 20.0),
                ]);
                let mut r = Rig::hovering(&q);
                let s = step_response(&mut r, 0, 0.8, 0.4);
                assert!(s.overshoot < 0.2 && s.ripple < 0.05, "mixer {mixer} idle {dyn_idle} airmode {airmode}: {s:?}");
            }
        }
    }
}

#[test]
fn full_yaw_at_the_ends_of_the_throttle_does_not_upset_roll_and_pitch() {
    for throttle in [0.0f32, 1.0] {
        let mut r = Rig::hovering(&PARAM_DEFAULTS);
        r.input.throttle = throttle;
        r.input.rc[2] = 1.0;
        let mut worst = 0.0f64;
        let mut saturated = false;
        r.run(1.0, |r| {
            let w = r.quad.rates();
            worst = worst.max(w[0].abs()).max(w[1].abs());
            saturated |= r.out.saturated;
            assert!(r.out.motor.iter().all(|m| (0.0..=1.0).contains(m)));
        });
        println!("throttle {throttle}: yaw {:.0} deg/s, saturated {saturated}, roll/pitch {worst:.1} deg/s", r.quad.rates()[2]);
        assert!(r.quad.rates()[2] > 600.0 && worst < 40.0);
        // I has not wound up: the craft stops when the stick does
        r.input.rc[2] = 0.0;
        r.input.throttle = HOVER_STICK;
        r.run(0.6, |_| {});
        assert!(r.quad.rates()[2].abs() < 8.0, "{:?}", r.quad.rates());
    }
}

#[test]
fn recovers_from_a_yaw_spin() {
    let mut r = Rig::hovering(&PARAM_DEFAULTS);
    r.quad.w = pilot_dps_to_body([300.0, -200.0, 2400.0]);
    r.run(0.05, |_| {});
    assert_eq!(r.out.setpoint[2], 0.0);
    assert_eq!(r.out.pid_p[0], 0.0, "roll gives way to yaw");
    r.run(1.5, |_| {});
    assert!(r.quad.rates().iter().all(|w| w.abs() < 5.0), "{:?}", r.quad.rates());
}

#[test]
fn filters_keep_motor_noise_out_of_the_motors() {
    let chatter = |q: &Params| {
        let mut r = Rig::hovering(q);
        r.vibration = 150.0;
        r.noise = 1.0;
        r.run(0.5, |_| {});
        let (mut sum, mut sq, mut n) = (0.0f64, 0.0f64, 0.0);
        r.run(0.5, |r| {
            let m = r.out.motor[0] as f64;
            sum += m;
            sq += m * m;
            n += 1.0;
        });
        (sq / n - (sum / n).powi(2)).max(0.0).sqrt()
    };
    let on = chatter(&PARAM_DEFAULTS);
    let off = chatter(&with(&[(p::FC_RPM_HARMONICS, 0.0), (p::FC_DYN_NOTCH_COUNT, 0.0)]));
    println!("motor chatter with notches {:.4}, without {:.4}", on, off);
    assert!(on < 0.012 && off > 3.0 * on);
}

// ───────────────────────── modes that level

#[test]
fn angle_mode_holds_level_and_the_asked_angle() {
    let mut r = Rig::hovering(&PARAM_DEFAULTS);
    r.noise = 1.0;
    r.input.mode = ANGLE;
    for (stick, axis) in [(0.5f32, 0), (-0.5, 0), (0.5, 1), (-0.5, 1)] {
        r.input.rc[axis] = stick;
        r.run(1.5, |_| {});
        // the rate curve shapes the stick, the maximum rate stands for the angle limit
        let want = 60.0 * rate_curve(&PARAM_DEFAULTS, axis, stick) as f64 / 670.0;
        let lean = r.quad.lean();
        assert!((r.out.attitude[axis] as f64 - want).abs() < 1.2, "asked for {want}, got {:?}", r.out.attitude);
        // While it speeds up sideways the accelerometer sees nothing but thrust and pulls the estimate towards level, on a
        // real quad as well. The real lean ends up larger than the asked one.
        assert!((lean[axis] - want).abs() < 7.0, "asked for {want}, got {lean:?}");
        r.input.rc[axis] = 0.0;
        let mut over = 0.0f64;
        r.run(1.5, |r| over = over.min(r.out.attitude[axis] as f64 * stick.signum() as f64));
        assert!(over > -2.0, "swings {over} past level");
        assert!(r.out.attitude[..2].iter().all(|a| a.abs() < 0.5), "{:?}", r.out.attitude);
        println!("angle {want:.1}: real lean {:.1}, {:.1} deg off level after the release", lean[axis], r.quad.tilt());
        assert!(r.quad.tilt() < 6.0);
    }
    // it slides until the air slows it down, and only then the accelerometer can tell where down is
    r.run(20.0, |_| {});
    println!("{:.2} deg off level after 20 s of hover", r.quad.tilt());
    assert!(r.quad.tilt() < 1.0);
}

#[test]
fn angle_mode_turns_around_the_vertical() {
    let mut r = Rig::hovering(&PARAM_DEFAULTS);
    r.input.mode = ANGLE;
    r.input.rc = [0.0, 0.8, 0.0];
    r.run(1.0, |_| {});
    let before = r.out.attitude[1];
    r.input.rc[2] = 0.5;
    let mut worst = 0.0f32;
    r.run(2.0, |r| worst = worst.max((r.out.attitude[1] - before).abs()).max(r.out.attitude[0].abs()));
    println!("nose down {before:.1} deg, moves by {worst:.1} deg during a turn");
    assert!(before > 25.0 && worst < 5.0);
}

#[test]
fn horizon_levels_in_the_middle_and_flips_at_the_end() {
    let mut r = Rig::hovering(&PARAM_DEFAULTS);
    r.input.mode = HORIZON;
    r.input.rc[0] = 1.0;
    let (mut turned, mut last) = (0.0, 0.0);
    r.run(0.9, |r| {
        turned += (r.quad.rates()[0]) * (r.t - last).min(0.001);
        last = r.t;
    });
    assert!(turned > 400.0, "full stick rolls all the way round: {turned}");
    r.input.rc[0] = 0.0;
    r.run(3.0, |_| {});
    assert!(r.out.attitude[0].abs() < 2.0 && r.quad.tilt() < 15.0, "{:?} {}", r.out.attitude, r.quad.tilt());
}

#[test]
fn trainer_is_acro_with_walls() {
    let mut r = Rig::hovering(&PARAM_DEFAULTS);
    r.input.mode = TRAINER;
    r.input.rc[0] = 0.5;
    let mut most = 0.0f32;
    r.run(1.5, |r| most = most.max(r.out.attitude[0]));
    println!("trainer limit 20: peak {most:.1} deg, holds {:.1} deg, really {:.1}", r.out.attitude[0], r.quad.lean()[0]);
    assert!(most < 23.0 && (r.out.attitude[0] - 20.0).abs() < 2.0);
    // the other way is free
    r.input.rc[0] = -0.3;
    r.run(0.1, |_| {});
    assert!(r.quad.rates()[0] < -30.0);
}

#[test]
fn the_estimator_drifts_in_acro_and_recovers() {
    let mut r = Rig::hovering(&PARAM_DEFAULTS);
    r.noise = 0.5;
    let error = |r: &Rig| {
        let l = r.quad.lean();
        ((r.out.attitude[0] as f64 - l[0]).powi(2) + (r.out.attitude[1] as f64 - l[1]).powi(2)).sqrt()
    };
    assert!(error(&r) < 1.0);
    for _ in 0..12 {
        r.input.rc = [1.0, 0.3, 0.6];
        r.run(0.4, |_| {});
        r.input.rc = [-1.0, -0.6, 0.4];
        r.run(0.4, |_| {});
    }
    r.input.rc = [0.0; 3];
    r.run(0.3, |_| {});
    let after = error(&r);
    r.input.mode = ANGLE;
    r.run(25.0, |_| {});
    let settled = error(&r);
    println!("attitude error {after:.2} deg after 10 s of wild acro, {settled:.2} deg after 25 s of hover");
    assert!(after > 1.0 && after < 25.0 && settled < 1.8);
}

// ───────────────────────── holds

#[test]
fn altitude_hold_holds_climbs_and_descends() {
    let mut r = Rig::hovering(&PARAM_DEFAULTS);
    r.input.mode = ALT_HOLD;
    let start = r.quad.pos.y;
    let mut worst = 0.0f64;
    r.run(4.0, |r| worst = worst.max((r.quad.pos.y - start).abs()));
    println!("alt hold: moves {worst:.2} m, rests {:.2} m from the start", r.quad.pos.y - start);
    assert!(worst < 1.0 && r.quad.vel.y.abs() < 0.1);

    r.input.throttle = 1.0;
    r.run(3.0, |_| {});
    println!("full stick climbs at {:.2} m/s", r.quad.vel.y);
    assert!((r.quad.vel.y - 5.0).abs() < 0.7);
    r.input.throttle = HOVER_STICK;
    r.run(3.0, |_| {});
    assert!(r.quad.vel.y.abs() < 0.15, "{}", r.quad.vel.y);
    r.input.throttle = 0.08;
    r.run(3.0, |_| {});
    println!("low stick descends at {:.2} m/s", r.quad.vel.y);
    assert!(r.quad.vel.y < -3.0 && r.quad.vel.y > -5.7);

    // leaning over costs lift, the hold makes up for it
    r.input.throttle = HOVER_STICK;
    r.run(3.0, |_| {});
    let height = r.quad.pos.y;
    r.input.rc[1] = 0.7;
    let mut drop = 0.0f64;
    r.run(2.0, |r| drop = drop.max((r.quad.pos.y - height).abs()));
    println!("leaning {:.0} deg moves the height by {drop:.2} m", r.quad.tilt());
    assert!(r.quad.tilt() > 15.0 && drop < 1.0);
}

#[test]
fn altitude_hold_stops_a_climb_with_any_craft() {
    // thrust to weight 3, 9 and 18
    for max_thrust in [5.0, 15.0, 30.0] {
        let mut r = Rig::new(&PARAM_DEFAULTS);
        r.quad.max_thrust = max_thrust;
        r.arm();
        r.input.throttle = (r.quad.mass * G / 4.0 / max_thrust).sqrt() as f32 * 1.25;
        r.run(1.0, |_| {});
        let climb = r.quad.vel.y;
        r.input.mode = ALT_HOLD;
        // the stick goes to the middle of the band that means "stay"
        r.input.throttle = 0.95 * (r.quad.mass * G / 4.0 / max_thrust).sqrt() as f32 + 0.05;
        let from = r.quad.pos.y;
        let mut top = from;
        r.run(4.0, |r| top = top.max(r.quad.pos.y));
        let mut low = f64::MAX;
        r.run(6.0, |r| low = low.min(r.quad.pos.y));
        println!("{max_thrust} N motors: climbs at {climb:.1} m/s, stops after {:.2} m, sinks {:.2} m afterwards", top - from, top - low);
        assert!(climb > 1.0 && top - low < 0.8 && r.quad.vel.y.abs() < 0.12, "{}", r.quad.vel.y);
    }
}

#[test]
fn position_hold_brakes_and_stays_in_the_wind() {
    for heading in [0.0, 130.0f64] {
        let mut r = Rig::hovering(&PARAM_DEFAULTS);
        r.quad.q = Quat::from_axis_angle(v(0.0, 1.0, 0.0), -heading.to_radians());
        // a compass turns slowly in flight, on the ground it has all the time
        let mut r = {
            let quad = core::mem::replace(&mut r.quad, Quad::new(true));
            let mut fresh = Rig::new(&PARAM_DEFAULTS);
            fresh.quad.q = quad.q;
            fresh.run(0.02, |_| {});
            fresh.arm();
            fresh.input.throttle = HOVER_STICK;
            fresh.run(0.3, |_| {});
            fresh
        };
        assert!((wrap(r.out.attitude[2] as f64 - heading)).abs() < 2.0, "{:?}", r.out.attitude);
        // arrives with 6 m/s
        r.quad.vel = r.quad.q.rotate(v(0.0, 0.0, -6.0));
        r.input.mode = POS_HOLD;
        let from = r.quad.pos;
        let mut far = 0.0f64;
        r.run(4.0, |r| far = far.max(((r.quad.pos.x - from.x).powi(2) + (r.quad.pos.z - from.z).powi(2)).sqrt()));
        println!("heading {heading}: stops within {far:.1} m from 6 m/s");
        assert!(far < 9.0);
        r.run(4.0, |_| {});
        let hold = r.quad.pos;
        let off = |r: &Rig| ((r.quad.pos.x - hold.x).powi(2) + (r.quad.pos.z - hold.z).powi(2)).sqrt();
        r.quad.wind = v(5.0, 0.0, 3.0);
        let mut gust = 0.0f64;
        r.run(12.0, |r| gust = gust.max(off(r)));
        println!("wind of 5.8 m/s pushes it {gust:.2} m away, {:.2} m remain after 12 s", off(&r));
        assert!(gust < 2.0 && off(&r) < 0.8);
        assert!(wrap(r.quad.heading() - heading).abs() < 3.0);

        // half a stick forward is a fixed ground speed along the nose
        r.quad.wind = v(0.0, 0.0, 0.0);
        r.run(5.0, |_| {});
        r.input.rc[1] = 0.6;
        r.run(4.0, |_| {});
        let along = r.quad.q.rotate(v(0.0, 0.0, -1.0));
        let speed = r.quad.vel.x * along.x + r.quad.vel.z * along.z;
        let want = 5.0 * rate_curve(&PARAM_DEFAULTS, 1, 0.6) as f64 / 670.0;
        println!("stick 0.6 flies {speed:.2} m/s, asked for {want:.2}");
        assert!((speed - want).abs() < 0.25 * want);
        r.input.rc[1] = 0.0;
        r.run(4.0, |_| {});
        assert!(r.quad.vel.len() < 0.2, "{:?}", r.quad.vel);
        assert!((r.quad.pos.y - hold.y).abs() < 1.0);
    }
}

fn wrap(a: f64) -> f64 {
    (a + 180.0).rem_euclid(360.0) - 180.0
}

// ───────────────────────── around the flight

#[test]
fn nothing_winds_up_on_the_ground() {
    let mut r = Rig::new(&PARAM_DEFAULTS);
    r.quad.ground = true;
    r.quad.pos.y = 0.0;
    r.input.rc = [0.15, -0.1, 0.1];
    r.run(1.0, |r| assert!(r.out.motor == [0.0; 4] && r.out.pid_i == [0.0; 3]));
    r.arm();
    let idle = PARAM_DEFAULTS[p::FC_MOTOR_IDLE] / 100.0;
    r.run(3.0, |r| {
        assert_eq!(r.out.pid_i, [0.0; 3], "at {}", r.t);
        assert!(r.out.motor.iter().all(|m| *m >= idle - 1e-3), "{:?}", r.out.motor);
    });
    // with the sticks in the middle the motors idle evenly, and it lifts off straight
    r.input.rc = [0.0; 3];
    r.run(0.3, |_| {});
    assert!(r.out.motor.iter().all(|m| (*m - idle).abs() < 2e-3), "{:?}", r.out.motor);
    r.input.throttle = 0.6;
    r.run(0.6, |r| assert!(r.quad.tilt() < 2.0));
    assert!(r.quad.pos.y > 1.0);
}

#[test]
fn a_lost_link_levels_then_stops_the_motors() {
    let mut r = Rig::hovering(&PARAM_DEFAULTS);
    r.input.rc = [0.3, 0.0, 0.2];
    r.run(0.1, |_| {});
    r.input.link_ok = false;
    let lost = r.t;
    let (mut centred, mut dropped) = (0.0, 0.0);
    r.run(1.7, |r| {
        let since = r.t - lost;
        if centred == 0.0 && r.out.setpoint[2] < 1.0 {
            centred = since;
        }
        if dropped == 0.0 && !r.out.armed {
            dropped = since;
        }
    });
    println!("without a link the sticks are centred after {:.0} ms and the motors off after {:.0} ms", centred * 1000.0, dropped * 1000.0);
    assert!((0.3..0.4).contains(&centred) && (dropped - 1.5).abs() < 0.01 && r.out.motor == [0.0; 4]);
    assert_eq!(r.out.arm_block, 6);
    println!("falls with {:.0} deg of tilt", r.quad.tilt());
    // somebody puts it on the ground, the link comes back with the switch still on: no surprise start
    let mut ground = Quad::new(true);
    ground.ground = true;
    ground.pos.y = 0.0;
    r.quad = ground;
    r.run(1.0, |_| {});
    r.input.link_ok = true;
    r.input.throttle = 0.0;
    r.run(0.9, |r| assert!(!r.out.armed && r.out.arm_block == 6));
    r.run(0.3, |r| assert!(!r.out.armed));
    assert_eq!(r.out.arm_block, 5);
    r.arm();
}

#[test]
fn turtle_mode_pushes_where_the_stick_points() {
    for props_out in [0.0, 1.0] {
        let mut r = Rig::new(&with(&[(p::VEH_PROPS_OUT, props_out)]));
        r.quad.q = Quat::from_axis_angle(v(0.0, 0.0, 1.0), core::f64::consts::PI);
        r.quad.ground = true;
        r.quad.pos.y = 0.0;
        r.quad.acc = v(0.0, -1.0, 0.0);
        r.run(0.1, |_| {});
        r.input.arm = true;
        r.run(0.1, |_| {});
        assert!(!r.out.armed && r.out.arm_block == 2, "upside down: {}", r.out.arm_block);
        r.input.arm = false;
        r.run(0.1, |_| {});
        r.input.turtle = true;
        r.arm();
        assert!(r.out.turtle && r.out.reverse == [true; 4]);
        r.run(0.1, |r| assert_eq!(r.out.motor, [0.0; 4]));
        for axis in 0..3 {
            for stick in [0.8f32, -0.8] {
                r.input.rc = [0.0; 3];
                r.input.rc[axis] = stick;
                r.run(0.3, |_| {});
                assert_eq!(r.out.motor.iter().filter(|m| **m > 0.0).count(), 2, "{:?}", r.out.motor);
                let t = r.quad.torque(true);
                let push = [-t.z, -t.x, -t.y][axis] * stick as f64;
                assert!(push > 0.0, "axis {axis} stick {stick} props out {props_out}: {push}");
            }
        }
        r.input.rc = [0.0; 3];
        r.input.turtle = false;
        r.run(0.1, |_| {});
        assert!(!r.out.armed && r.out.arm_block == 3);
    }
}

#[test]
fn launch_control_holds_the_nose_and_lets_go_with_the_throttle() {
    let mut r = Rig::new(&PARAM_DEFAULTS);
    r.input.launch = true;
    r.arm();
    // on the starting block: it can turn around the front motors but not fall
    let idle = PARAM_DEFAULTS[p::FC_MOTOR_IDLE] / 100.0;
    let lean = 25f64.to_radians();
    r.quad.q = Quat::from_axis_angle(v(1.0, 0.0, 0.0), -lean);
    for _ in 0..4000 {
        r.quad.w = v(0.0, 0.0, 0.0);
        r.quad.vel = v(0.0, 0.0, 0.0);
        r.input.throttle = 0.15;
        r.step();
        // a push forward asks the rear motors for less, never the front ones for more
        assert!((r.out.motor[1] - idle).abs() < 1e-3 && (r.out.motor[3] - idle).abs() < 1e-3, "{:?}", r.out.motor);
    }
    // now the nose sinks back on its own: the rear motors hold against it
    r.quad.w = pilot_dps_to_body([0.0, -40.0, 0.0]);
    for _ in 0..40 {
        r.step();
        r.quad.w = pilot_dps_to_body([0.0, -40.0, 0.0]);
    }
    assert!(r.out.motor[0] > idle + 0.01 && r.out.motor[2] > idle + 0.01, "{:?}", r.out.motor);
    r.quad.w = v(0.0, 0.0, 0.0);
    r.input.throttle = 0.9;
    r.run(0.15, |_| {});
    assert!(r.out.motor.iter().all(|m| *m > 0.3), "{:?}", r.out.motor);
    r.run(0.5, |_| {});
    assert!(r.quad.rates().iter().all(|w| w.abs() < 20.0), "{:?}", r.quad.rates());
}

#[test]
fn dynamic_idle_keeps_the_props_turning() {
    let slowest = |min_rpm: f32| {
        let mut r = Rig::hovering(&with(&[(p::FC_DYN_IDLE_MIN_RPM, min_rpm), (p::FC_MOTOR_IDLE, 3.0)]));
        r.input.throttle = 0.0;
        r.run(0.3, |_| {});
        let mut slow = f64::MAX;
        for i in 0..6 {
            r.input.rc[1] = if i % 2 == 0 { 1.0 } else { -1.0 };
            r.run(0.15, |r| slow = r.quad.rpm.iter().fold(slow, |m, v| m.min(*v)));
        }
        slow
    };
    let (off, on) = (slowest(0.0), slowest(40.0));
    println!("slowest motor in zero throttle flips: static idle {off:.0} rpm, dynamic idle at 4000 rpm {on:.0} rpm");
    assert!(on > 2600.0 && on > 1.8 * off);
}

#[test]
fn a_new_tune_in_flight_does_not_shake_the_craft() {
    let mut r = Rig::hovering(&PARAM_DEFAULTS);
    r.noise = 0.5;
    r.input.rc = [0.4, 0.0, 0.1];
    r.run(0.5, |_| {});
    // same values: bit for bit the same flight
    let mut twin = Rig::hovering(&PARAM_DEFAULTS);
    twin.noise = 0.5;
    twin.input.rc = [0.4, 0.0, 0.1];
    twin.run(0.5, |_| {});
    twin.fc.apply(&PARAM_DEFAULTS);
    for _ in 0..4000 {
        r.step();
        twin.step();
        assert_eq!(r.out.motor, twin.out.motor);
    }
    // another tune: the terms start from where they are
    let before = (r.out.pid_i, r.out.motor);
    let changed = with(&[
        (p::FC_P_ROLL, 60.0),
        (p::FC_I_ROLL, 100.0),
        (p::FC_D_ROLL, 40.0),
        (p::FC_DTERM_LPF1_TYPE, 2.0),
        (p::FC_DYN_NOTCH_COUNT, 4.0),
        (p::FC_RPM_Q, 700.0),
    ]);
    r.fc.apply(&changed);
    let mut jump = 0.0f32;
    r.run(0.02, |r| {
        for i in 0..4 {
            jump = jump.max((r.out.motor[i] - before.1[i]).abs());
        }
    });
    println!("largest motor change within 20 ms of a new tune: {jump:.3}");
    assert!(jump < 0.12 && (r.out.pid_i[0] - before.0[0]).abs() < 3.0);
    assert!(r.out.armed);
}

/// A slider of the tuning screen may jump from one end to the other while the craft turns.
#[test]
fn any_setting_can_change_in_flight() {
    for (n, key) in PARAM_KEYS.iter().enumerate() {
        // these two take the power away or turn the notches into a wall, and have to be felt
        if !(key.starts_with("fc.") || key.starts_with("rx.")) || ["fc.motor_output_limit", "fc.rpm_q"].contains(key) {
            continue;
        }
        let default = PARAM_DEFAULTS[n];
        for value in if default == 0.0 { [1.0, 60.0] } else { [0.0, 1.5 * default] } {
            // a deadband moves the setpoint
            if n == p::RX_DEADBAND && value > 1.0 {
                continue;
            }
            let mut r = Rig::hovering(&PARAM_DEFAULTS);
            r.noise = 1.0;
            r.vibration = 30.0;
            r.input.rc = [0.25, 0.1, 0.0];
            r.run(0.25, |_| {});
            for q in [with(&[(n, value)]), PARAM_DEFAULTS] {
                r.fc.apply(&q);
                let before = r.out.motor;
                let mut jump = 0.0f32;
                r.run(0.002, |r| jump = r.out.motor.iter().zip(before).fold(jump, |j, (m, b)| j.max((m - b).abs())));
                let mut error = 0.0f64;
                r.run(0.1, |r| error = r.quad.rates().iter().zip(r.out.setpoint).fold(error, |e, (w, s)| e.max((w - s as f64).abs())));
                assert!(r.out.armed && jump < 0.07 && error < 4.0, "{key} to {}: motors jump by {jump}, {error} deg/s off", q[n]);
            }
        }
    }
}

// ───────────────────────── robustness

#[test]
fn rubbish_in_never_gets_out() {
    let mut rng = Rng::new(99, 3);
    let junk = |rng: &mut Rng| match (rng.f64() * 12.0) as u32 {
        0 => f32::NAN,
        1 => f32::INFINITY,
        2 => f32::NEG_INFINITY,
        3 => 1e30,
        4 => -1e30,
        5 => 0.0,
        6 => 1e-40,
        _ => (rng.normal() * 500.0) as f32,
    };
    let mut fc = FlightController::new(&PARAM_DEFAULTS);
    let ok = |o: &FcOutput| {
        o.motor.iter().all(|m| (0.0..=1.0).contains(m))
            && [o.setpoint, o.gyro_filtered, o.pid_p, o.pid_i, o.pid_d, o.pid_f, o.attitude].iter().flatten().all(|v| v.is_finite())
            && o.throttle.is_finite()
    };
    for round in 0..400 {
        let mut q = PARAM_DEFAULTS;
        for value in &mut q {
            if rng.f64() < 0.2 {
                *value = junk(&mut rng);
            } else if rng.f64() < 0.3 {
                *value = *value * rng.range(-0.5, 4.0) as f32 + rng.f64() as f32;
            }
        }
        if round % 4 == 0 {
            fc = FlightController::new(&q);
        } else {
            fc.apply(&q);
        }
        let _ = (fc.loop_hz(), rate_curve(&q, 0, junk(&mut rng)), am_fc::throttle_curve(&q, junk(&mut rng)));
        for n in 0..300 {
            let noisy = round % 2 == 0;
            let f = |rng: &mut Rng, good: f32| if noisy && rng.f64() < 0.3 { junk(rng) } else { good };
            let input = FcInput {
                gyro: core::array::from_fn(|_| f(&mut rng, 100.0)),
                acc: core::array::from_fn(|i| f(&mut rng, (i == 1) as i32 as f32)),
                rc: core::array::from_fn(|_| f(&mut rng, 0.3)),
                throttle: f(&mut rng, if n < 60 { 0.0 } else { 0.5 }),
                rc_new: n % 8 == 0,
                arm: n > 20,
                mode: (round % 7) as u8,
                turtle: round % 11 == 0,
                launch: round % 13 == 0,
                link_ok: n % 97 != 0,
                rpm: core::array::from_fn(|_| f(&mut rng, 12000.0)),
                vbat: f(&mut rng, 24.0),
                height: f(&mut rng, 5.0),
                climb: f(&mut rng, 0.0),
                pos: core::array::from_fn(|_| f(&mut rng, 1.0)),
                vel: core::array::from_fn(|_| f(&mut rng, 1.0)),
                heading: f(&mut rng, 90.0),
            };
            let out = fc.step(&input);
            assert!(ok(&out), "round {round} step {n}: {out:?}\n{input:?}");
        }
        // and it still flies afterwards
        if round % 40 == 0 {
            fc.apply(&PARAM_DEFAULTS);
            let calm = FcInput { acc: [0.0, 1.0, 0.0], link_ok: true, vbat: 24.0, ..Default::default() };
            // two seconds to find out where up is
            for n in 0..20000 {
                let out = fc.step(&FcInput { rc_new: n % 32 == 0, arm: n > 16000, ..calm });
                assert!(ok(&out));
            }
            assert!(fc.step(&FcInput { arm: true, ..calm }).armed);
        }
    }
}

#[test]
fn reset_is_a_fresh_start() {
    let mut a = Rig::hovering(&PARAM_DEFAULTS);
    a.input.rc = [0.3, -0.8, 0.5];
    a.run(0.5, |_| {});
    a.fc.reset();
    let mut b = FlightController::new(&PARAM_DEFAULTS);
    let mut input = a.input;
    input.arm = false;
    input.throttle = 0.0;
    for n in 0..4000 {
        input.rc_new = n % 32 == 0;
        input.arm = n > 400;
        let (x, y) = (a.fc.step(&input), b.step(&input));
        assert_eq!((x.motor, x.pid_i, x.attitude), (y.motor, y.pid_i, y.attitude));
    }
}

/// `cargo test --release -p am-fc --test flight -- --ignored --nocapture`
#[test]
#[ignore]
fn cpu_time_per_step() {
    use std::time::Instant;
    for (name, q) in [
        ("defaults", PARAM_DEFAULTS),
        ("5 dynamic notches, dynamic idle, thrust linear", with(&[(p::FC_DYN_NOTCH_COUNT, 5.0), (p::FC_DYN_IDLE_MIN_RPM, 40.0), (p::FC_THRUST_LINEAR, 20.0)])),
        ("PID denominator 2", with(&[(p::FC_PID_DENOM, 2.0)])),
    ] {
        for mode in [0, ANGLE, POS_HOLD] {
            let mut r = Rig::hovering(&q);
            r.noise = 1.0;
            r.vibration = 60.0;
            r.input.mode = mode;
            // recorded first, so that only the controller is on the clock
            let mut tape = Vec::with_capacity(8000);
            r.input.rc = [0.4, 0.2, 0.1];
            r.run(1.0, |r| tape.push(r.input));
            let mut best = f64::MAX;
            let mut sum = 0.0;
            for _ in 0..30 {
                let start = Instant::now();
                for i in &tape {
                    sum += r.fc.step(i).motor[0];
                }
                best = best.min(start.elapsed().as_secs_f64() / tape.len() as f64);
            }
            println!("{name}, mode {mode}: {:.3} us per step ({sum:.0})", best * 1e6);
        }
    }
}
