//! Ground, walls, water: resting, crashing, sliding, damage and turtle mode.
use am_core::*;
use am_vehicle::*;
mod support;
use support::*;

const GRASS: u8 = 1;
const SNOW: u8 = 4;
const CONCRETE: u8 = 6;
const ICE: u8 = 16;

/// Vertical slab at z = -`d`, `t` thick, as thin as a sheet of plywood.
struct Wall {
    d: f64,
    t: f64,
}

impl CollisionWorld for Wall {
    fn sphere_contacts(&self, c: Vec3, r: f64, out: &mut Vec<Contact>) {
        let mid = -self.d - 0.5 * self.t;
        let side = if c.z >= mid { 1.0 } else { -1.0 };
        let face = mid + side * 0.5 * self.t;
        let depth = r - side * (c.z - face);
        if depth > 0.0 {
            out.push(Contact { point: vec3(c.x, c.y, face), normal: Vec3::Z * side, depth, material: CONCRETE, velocity: Vec3::ZERO });
        }
    }
    fn raycast(&self, o: Vec3, d: Vec3, max_t: f64) -> Option<RayHit> {
        let (side, face) = if o.z > -self.d { (1.0, -self.d) } else { (-1.0, -self.d - self.t) };
        let t = (face - o.z) / d.z;
        (d.z * side < 0.0 && t >= 0.0 && t <= max_t).then_some(RayHit { t, normal: Vec3::Z * side, material: CONCRETE })
    }
    fn near_anything(&self, c: Vec3, r: f64) -> bool {
        c.z + self.d < r && c.z + self.d + self.t > -r
    }
}

fn floor(material: u8) -> PlaneWorld {
    PlaneWorld { y: 0.0, material }
}
fn on_back() -> Quat {
    Quat::from_axis_angle(Vec3::Z, core::f64::consts::PI)
}
fn coast(v: &mut Vehicle, w: &dyn CollisionWorld, secs: f64, mut f: impl FnMut(&Vehicle)) {
    for _ in 0..(secs / DT) as usize {
        v.step(DT, &[0.0; 4], &[false; 4], false, w);
        f(v);
    }
}
fn finite(v: &Vehicle) -> bool {
    v.pos().is_finite() && v.vel().is_finite() && v.rate().is_finite() && (v.att().rotate(Vec3::X).len() - 1.0).abs() < 1e-6
}
fn health(v: &Vehicle) -> [f32; 4] {
    let st = state(v);
    core::array::from_fn(|i| st[s::PHEALTH0 + i])
}
fn drop_from(q: &Params, material: u8, speed: f64, att: Quat, spin: f32) -> Vehicle {
    let mut v = Vehicle::new(q);
    v.teleport(vec3(0.0, 5.0, 0.0), att, Vec3::ZERO);
    let w = floor(material);
    for _ in 0..4000 {
        v.step(DT, &[spin; 4], &[false; 4], true, &w);
    }
    v.teleport(vec3(0.0, 0.25, 0.0), att, vec3(0.0, -speed, 0.0));
    for _ in 0..4000 {
        v.step(DT, &[spin; 4], &[false; 4], false, &w);
    }
    v
}

#[test]
fn rests_without_jitter_or_drift() {
    for (name, att, material) in [("feet", Quat::IDENTITY, CONCRETE), ("back", on_back(), CONCRETE), ("feet", Quat::IDENTITY, ICE), ("back", on_back(), GRASS)] {
        let w = floor(material);
        let mut v = Vehicle::new(&reference());
        v.teleport(vec3(0.0, 0.12, 0.0), att, Vec3::ZERO);
        coast(&mut v, &w, 3.0, |_| {});
        let (p0, a0) = (v.pos(), v.att());
        let (mut drift, mut turn, mut speed, mut rate) = (0.0f64, 0.0f64, 0.0f64, 0.0f64);
        coast(&mut v, &w, 10.0, |v| {
            drift = drift.max((v.pos() - p0).len());
            turn = turn.max((v.att().rotate(Vec3::X) - a0.rotate(Vec3::X)).len());
            speed = speed.max(v.vel().len());
            rate = rate.max(v.rate().len());
        });
        println!("on its {name}, material {material}: 10 s drift {:.4} mm, turn {:.5} deg, max {speed:.6} m/s, {rate:.6} rad/s, height {:.4}", drift * 1000.0, turn.to_degrees(), v.pos().y);
        assert!(drift < 2e-4 && turn < 1e-3 && speed < 1e-3 && rate < 2e-2);
        // the feet sink in by less than a millimetre
        if name == "feet" {
            assert!((v.pos().y + reference()[p::COL_BODY_BOTTOM] as f64).abs() < 1e-3);
        }
        let a = v.acc();
        assert!((a[1].abs() - 1.0).abs() < 0.02 && a[0].abs() < 0.05, "{a:?}");
    }
}

#[test]
fn hard_impacts_do_not_tunnel_or_explode() {
    let mut q = reference();
    q[p::OPT_DAMAGE] = 2.0;
    for speed in [10.0, 30.0, 40.0] {
        for (name, att) in [("flat", Quat::IDENTITY), ("nose", nose_down(90.0)), ("tilted", nose_down(37.0).mul(Quat::from_axis_angle(Vec3::Z, 0.6))), ("back", on_back())] {
            let mut v = Vehicle::new(&q);
            v.teleport(vec3(0.0, 1.5, 0.0), att, vec3(0.3 * speed, -speed, 0.0));
            let (mut low, mut fast) = (f64::MAX, 0.0f64);
            let w = floor(CONCRETE);
            let mut hit = false;
            coast(&mut v, &w, 2.0, |v| {
                assert!(finite(v));
                low = low.min(v.pos().y);
                hit |= v.vel().y > -0.8 * speed;
                if hit {
                    fast = fast.max(v.vel().len());
                }
            });
            println!("{speed} m/s {name}: lowest CG {low:.3} m, fastest afterwards {fast:.1} m/s, rate now {:.1} rad/s", v.rate().len());
            assert!(low > 0.0, "the CG went through the floor");
            assert!(fast < 1.05 * speed);
        }
    }
}

#[test]
fn thin_wall_stops_a_fast_craft() {
    for speed in [15.0, 30.0, 40.0, 60.0] {
        let w = Wall { d: 2.0, t: 0.012 };
        for start in 0..8 {
            // different phases of the step grid
            let mut v = Vehicle::new(&reference());
            v.teleport(vec3(0.0, 0.0, 0.0007 * start as f64), nose_down(10.0 * start as f64), vec3(0.0, 0.0, -speed));
            let mut front = 0.0f64;
            coast(&mut v, &w, 0.4, |v| {
                assert!(finite(v));
                front = front.min(v.pos().z);
            });
            assert!(front > -w.d && v.vel().z > -1.0, "{speed} m/s: centre at {front}");
        }
    }
}

#[test]
fn slides_as_far_as_friction_allows() {
    let slide = |material: u8| {
        let mut q = reference();
        q[p::OPT_DAMAGE] = 0.0;
        // without air drag the distance is v^2 / (2 mu g)
        q[p::ENV_RHO] = 0.2;
        let mut v = Vehicle::new(&q);
        let h = -q[p::COL_BODY_BOTTOM] as f64;
        v.teleport(vec3(0.0, h, 0.0), Quat::IDENTITY, vec3(2.0, 0.0, 0.0));
        coast(&mut v, &floor(material), 4.0, |_| {});
        assert!(v.vel().len() < 0.01 || material == ICE);
        v.pos().len()
    };
    let mu = |m: u8| (0.55 * MATERIALS[m as usize].friction as f64).sqrt();
    for m in [CONCRETE, SNOW, ICE] {
        let (x, want) = (slide(m), 4.0 / (2.0 * 9.80665 * mu(m)));
        println!("{} slides {x:.2} m, Coulomb says {want:.2} m", ["", "", "", "", "snow", "", "concrete"].get(m as usize).unwrap_or(&"ice"));
        assert!((x / want - 1.0).abs() < 0.12);
    }
}

#[test]
fn bounces_less_than_it_falls() {
    for (material, most) in [(CONCRETE, 0.25), (SNOW, 0.05)] {
        let mut q = reference();
        q[p::OPT_DAMAGE] = 0.0;
        let mut v = Vehicle::new(&q);
        let rest = -q[p::COL_BODY_BOTTOM] as f64;
        v.teleport(vec3(0.0, rest + 1.0, 0.0), Quat::IDENTITY, Vec3::ZERO);
        let (mut top, mut hit) = (0.0f64, false);
        coast(&mut v, &floor(material), 1.5, |v| {
            hit |= v.pos().y < rest + 0.005;
            if hit {
                top = top.max(v.pos().y - rest);
            }
        });
        println!("1 m drop on material {material}: bounces to {top:.3} m");
        assert!(top < most);
    }
}

#[test]
fn damage_depends_on_ground_speed_and_guards() {
    let mut q = reference();
    let on_edge = nose_down(75.0);
    // hovering props that meet concrete at walking pace get marks, at 5 m/s they are gone, grass forgives
    let soft = health(&drop_from(&q, GRASS, 3.0, on_edge, 0.27));
    let tap = health(&drop_from(&q, CONCRETE, 1.0, on_edge, 0.27));
    let hard = health(&drop_from(&q, CONCRETE, 6.0, on_edge, 0.27));
    println!("prop health: grass 3 m/s {soft:.2?}, concrete 1 m/s {tap:.2?}, concrete 6 m/s {hard:.2?}");
    let worst = |h: [f32; 4]| h.iter().fold(1.0f32, |a, b| a.min(*b));
    assert!(worst(soft) > 0.75);
    assert!(worst(tap) > 0.4 && worst(tap) < 1.0);
    assert!(worst(hard) < 0.1);
    // motors off, feet first, from 1 m: nothing happens
    assert!(worst(health(&drop_from(&q, CONCRETE, 4.4, Quat::IDENTITY, 0.0))) > 0.99);
    q[p::COL_GUARDS] = 1.0;
    assert_eq!(worst(health(&drop_from(&q, CONCRETE, 6.0, on_edge, 0.27))), 1.0);
    q[p::COL_GUARDS] = 0.0;
    q[p::OPT_DAMAGE] = 0.0;
    assert_eq!(worst(health(&drop_from(&q, CONCRETE, 6.0, on_edge, 0.27))), 1.0);
    // full damage: 20 m/s into concrete costs arms, and the craft knows that it is down
    q[p::OPT_DAMAGE] = 2.0;
    let mut wreck = drop_from(&q, CONCRETE, 20.0, on_edge, 0.27);
    assert!(state(&wreck)[s::CRASHED] > 0.5);
    let e = events(&mut wreck);
    assert!(e.iter().any(|r| r[0] as u32 == ev::PROP_BREAK) && e.iter().any(|r| r[0] as u32 == ev::CRASH));
    // a reset repairs everything
    wreck.reset(vec3(0.0, 1.0, 0.0), Quat::IDENTITY);
    assert_eq!(health(&wreck), [1.0; 4]);
    assert!(state(&wreck)[s::CRASHED] < 0.5 && events(&mut wreck).is_empty());
}

#[test]
fn a_broken_prop_pulls_less_and_shakes() {
    let q = reference();
    let mut v = drop_from(&q, CONCRETE, 6.0, nose_down(75.0).mul(Quat::from_axis_angle(Vec3::Y, 0.8)), 0.27);
    let h = health(&v);
    v.teleport(vec3(0.0, 50.0, 0.0), Quat::IDENTITY, Vec3::ZERO);
    for _ in 0..8000 {
        v.step(DT, &[0.27; 4], &[false; 4], true, &Void);
    }
    let st = state(&v);
    let (mut sick, mut well) = (f32::MAX, 0.0f32);
    for i in 0..4 {
        let t = st[s::THRUST0 + i];
        (sick, well) = (sick.min(t), well.max(t));
    }
    println!("health {h:.2?}: thrust between {sick:.2} and {well:.2} N");
    assert!(sick < 0.2 * well);
    // a chipped blade is out of balance
    let noise = |q: &Params, speed: f64| {
        let mut v = drop_from(q, CONCRETE, speed, nose_down(75.0), 0.27);
        v.teleport(vec3(0.0, 50.0, 0.0), Quat::IDENTITY, Vec3::ZERO);
        for _ in 0..8000 {
            v.step(DT, &[0.27; 4], &[false; 4], true, &Void);
        }
        (0..8000).map(|_| {
            v.step(DT, &[0.27; 4], &[false; 4], true, &Void);
            (v.gyro()[0] as f64).powi(2)
        }).sum::<f64>().sqrt() / 8000f64.sqrt()
    };
    let mut spared = q;
    spared[p::OPT_DAMAGE] = 0.0;
    let (fresh, chipped) = (noise(&spared, 1.0), noise(&q, 1.0));
    println!("roll gyro rms: healthy {fresh:.1}, chipped {chipped:.1} deg/s");
    assert!(chipped > 2.0 * fresh);
}

#[test]
fn turtle_mode_flips_the_craft_back() {
    // Betaflight's crash flip: the two motors of one side run in reverse, the others stand still
    for (material, duty) in [(GRASS, 0.3f32), (CONCRETE, 0.35)] {
        let w = floor(material);
        let mut v = Vehicle::new(&reference());
        v.teleport(vec3(0.0, 0.08, 0.0), on_back(), Vec3::ZERO);
        coast(&mut v, &w, 1.0, |_| {});
        assert!(state(&v)[s::CRASHED] > 0.5, "lying on the back counts as crashed");
        let up = |v: &Vehicle| v.att().rotate(Vec3::Y).y;
        let mut took = None;
        for k in 0..16000 {
            let on = took.is_none();
            let cmd = if on { [duty, duty, 0.0, 0.0] } else { [0.0; 4] };
            v.step(DT, &cmd, &[true; 4], false, &w);
            if on && up(&v) > 0.1 {
                took = Some(k as f64 * DT);
            }
        }
        coast(&mut v, &w, 1.0, |_| {});
        println!("material {material}, duty {duty}: upright after {took:?} s, up {:.2}, prop health {:.2?}", up(&v), health(&v));
        assert!(took.is_some_and(|t| t < 1.5) && up(&v) > 0.95);
        assert!(health(&v).iter().all(|h| *h > 0.5));
        assert!(state(&v)[s::CRASHED] < 0.5);
    }
}

#[test]
fn events_tell_what_happened() {
    let q = reference();
    let mut v = Vehicle::new(&q);
    let w = floor(CONCRETE);
    v.teleport(vec3(0.0, 0.3, 0.0), Quat::IDENTITY, vec3(4.0, -1.0, 0.0));
    coast(&mut v, &w, 1.0, |_| {});
    let e = events(&mut v);
    let first = e.iter().find(|r| r[0] as u32 == ev::CONTACT).expect("contact");
    println!("{} events, first contact: {first:?}", e.len());
    // kind, point, normal, impulse, material, aux: 0.68 kg that arrive at 2.5 m/s on several feet
    assert!(first[2].abs() < 0.01 && first[5] > 0.99 && first[8] as u8 == CONCRETE);
    assert!(first[7] > 0.1 && first[7] < 3.0, "impulse {}", first[7]);
    assert!(first[9] > 1.5 && first[9] < 4.0, "speed of approach {}", first[9]);
    assert!(e.iter().any(|r| r[0] as u32 == ev::SCRAPE), "it slid at 4 m/s");
    assert!(e.iter().all(|r| r.iter().all(|x| x.is_finite())));
    assert!(e.len() < 60, "resting contacts stay silent");
    coast(&mut v, &w, 2.0, |_| {});
    events(&mut v);
    coast(&mut v, &w, 3.0, |_| {});
    assert!(events(&mut v).is_empty());
}

#[test]
fn water_stops_everything() {
    let mut q = reference();
    q[p::ENV_WATER_Y] = 0.0;
    let mut v = Vehicle::new(&q);
    v.teleport(vec3(0.0, 1.0, 0.0), Quat::IDENTITY, vec3(12.0, -3.0, 0.0));
    for _ in 0..16000 {
        v.step(DT, &[0.1; 4], &[false; 4], false, &Void);
        assert!(finite(&v));
    }
    let st = state(&v);
    let e = events(&mut v);
    println!("2 s in the water: {:.1} V, speed {:.2} m/s, depth {:.2} m, rpm {:.0}", v.vbat(), v.vel().len(), -v.pos().y, st[s::RPM0]);
    assert!(v.vbat() == 0.0 && st[s::IN_WATER] > 0.5 && st[s::CRASHED] > 0.5);
    assert!(v.vel().len() < 1.5 && st[s::RPM0] < 1000.0);
    assert_eq!(e.iter().filter(|r| r[0] as u32 == ev::WATER).count(), 1);
}

/// Floor and wall that meet in a corner.
struct Corner;
impl CollisionWorld for Corner {
    fn sphere_contacts(&self, c: Vec3, r: f64, out: &mut Vec<Contact>) {
        for (n, x) in [(Vec3::Y, c.y), (Vec3::Z, c.z)] {
            if x < r {
                out.push(Contact { point: c - n * x, normal: n, depth: r - x, material: CONCRETE, velocity: Vec3::ZERO });
            }
        }
    }
    fn raycast(&self, o: Vec3, d: Vec3, max_t: f64) -> Option<RayHit> {
        let hit = |n: Vec3, x: f64, v: f64| (v < -1e-9 && x >= 0.0 && -x / v <= max_t).then_some(RayHit { t: -x / v, normal: n, material: CONCRETE });
        match (hit(Vec3::Y, o.y, d.y), hit(Vec3::Z, o.z, d.z)) {
            (Some(a), Some(b)) => Some(if a.t < b.t { a } else { b }),
            (a, b) => a.or(b),
        }
    }
    fn near_anything(&self, c: Vec3, r: f64) -> bool {
        c.y < r || c.z < r
    }
}

#[test]
fn impacts_never_add_energy() {
    // motors off, still air: whatever happens in the corner, the craft may never have more energy than it was thrown with
    let q = reference();
    let i = vec3(q[p::VEH_I_PITCH] as f64, q[p::VEH_I_YAW] as f64, q[p::VEH_I_ROLL] as f64);
    let mass = q[p::VEH_MASS] as f64;
    let energy = |v: &Vehicle| 0.5 * mass * v.vel().len2() + 0.5 * v.rate().dot(v.rate().mul(i)) + mass * 9.80665 * v.pos().y;
    let mut rng = Rng::new(8, 1);
    for speed in [2.0, 8.0, 20.0, 40.0] {
        let (mut most, mut left) = (0.0f64, 0.0);
        for _ in 0..60 {
            let mut any = || vec3(rng.normal(), rng.normal(), rng.normal()).normalized();
            let (axis, spin, side) = (any(), any() * 40.0, any());
            let mut v = Vehicle::new(&q);
            v.teleport(vec3(0.0, 0.5, 0.5), Quat::from_axis_angle(axis, side.x * 3.0), vec3(0.7 * side.x, -1.0, -1.0).normalized() * speed);
            v.hold_rate(spin);
            let start = energy(&v);
            coast(&mut v, &Corner, 0.6, |v| most = most.max(energy(v) / start));
            left += energy(&v) / start / 60.0;
        }
        println!("thrown into a corner at {speed} m/s: never above {:.2} % of the energy, {:.0} % left after 0.6 s", most * 100.0, left * 100.0);
        assert!(most < 1.001 && left < 0.5);
    }
}

#[test]
fn a_crash_reports_its_whole_speed_once() {
    let q = reference();
    for speed in [6.0, 12.0, 25.0] {
        let mut v = drop_from(&q, CONCRETE, speed, Quat::IDENTITY, 0.0);
        let crashes: Vec<_> = events(&mut v).into_iter().filter(|e| e[0] as u32 == ev::CRASH).collect();
        println!("flat onto concrete at {speed} m/s: {:?} m/s", crashes.iter().map(|e| e[9]).collect::<Vec<_>>());
        let first = crashes[0];
        // the change of speed is the speed itself plus the rebound
        assert!(first[9] as f64 > 0.95 * speed && (first[9] as f64) < 1.9 * speed);
        assert!((first[7] / first[9] - q[p::VEH_MASS]).abs() < 1e-3, "impulse is mass times speed change");
    }
}
