mod common;
use am_core::*;
use am_world::*;
use common::*;

const CONCRETE: u8 = mat::CONCRETE;

fn world(s: &Soup) -> World {
    let mut w = World::new();
    w.add_triangles(&s.verts, &s.idx, CONCRETE);
    w.commit();
    w
}

/// Checks the reduced contacts of one query against all touching triangles.
fn check_contacts(got: &[Contact], tris: &[[Vec3; 3]], c: Vec3, r: f64) {
    let mut all: Vec<(f64, Vec3)> = tris.iter().map(|t| dist_tri(c, *t)).filter(|(d, _)| *d < r).collect();
    all.sort_by(|a, b| a.0.total_cmp(&b.0));
    if all.first().is_none_or(|a| a.0 > r - 1e-7) {
        assert!(got.iter().all(|c| c.depth < 1e-6));
        return;
    }
    assert!(!got.is_empty() && got.len() <= MAX_CONTACTS, "{} contacts, expected some of {}", got.len(), all.len());
    // the deepest one is always reported exactly
    assert!((got[0].depth - (r - all[0].0)).abs() < 1e-6, "depth {} expected {}", got[0].depth, r - all[0].0);
    for g in got {
        assert!((g.normal.len() - 1.0).abs() < 1e-9);
        assert!((g.point + g.normal * (r - g.depth) - c).len() < 1e-6, "normal does not point from the surface to the centre");
        assert!(all.iter().any(|(_, q)| (*q - g.point).len() < 1e-6), "contact is not a nearest point of any triangle");
    }
    // Everything that was dropped is on or below the plane of a contact, has the same normal as one, or lost against a limit (contacts
    // per sphere, candidates per query).
    if got.len() < MAX_CONTACTS && all.len() <= 40 {
        for (d, q) in &all {
            let n = (c - *q) / d.max(1e-12);
            let ok = got.iter().any(|g| (*q - g.point).dot(g.normal) < 0.006 * r + 1e-4 || n.dot(g.normal) > 0.997);
            assert!(ok, "touching triangle at depth {} is not covered by any contact", r - d);
        }
    }
}

#[test]
fn sphere_contacts_match_brute_force() {
    let mut rng = Rng::new(1, 1);
    for n in [1usize, 3, 5, 40, 3000] {
        let h = if n > 100 { 6.0 } else { 2.0 };
        let s = random_soup(&mut rng, n, h);
        let w = world(&s);
        assert_eq!(w.triangle_count(), n);
        let tris = s.tris();
        let mut out = Vec::with_capacity(8);
        let mut hits = 0;
        for _ in 0..3000 {
            let c = vec3(rng.range(-h, h), rng.range(-h, h), rng.range(-h, h));
            let r = 10f64.powf(rng.range(-2.0, 0.0));
            out.clear();
            w.sphere_contacts(c, r, &mut out);
            hits += !out.is_empty() as u32;
            check_contacts(&out, &tris, c, r);
        }
        assert!(n < 100 || hits > 800, "{hits}");
    }
}

#[test]
fn near_anything_is_conservative_and_useful() {
    let mut rng = Rng::new(2, 1);
    let s = random_soup(&mut rng, 300, 10.0);
    let tris = s.tris();
    let mut w = world(&s);
    w.add_dynamic(7, &Soup::cube(0.5).verts, &Soup::cube(0.5).idx, mat::METAL);
    w.commit();
    let cube = Soup::cube(0.5).tris();
    let mut pos = vec3(12.0, 0.0, 0.0);
    let (vel, ang) = (vec3(-3.0, 1.0, 0.0), vec3(0.0, 4.0, 0.0));
    let mut rot = Quat::IDENTITY;
    let (mut c, mut v) = (vec3(20.0, 0.0, 0.0), vec3(-15.0, 1.0, 0.5));
    let dt = 1.0 / 2000.0;
    let (mut false_alarm, mut near, mut far) = (0, 0, 0);
    for i in 0..20000 {
        if i % 32 == 0 {
            w.set_dynamic(7, pos, rot, vel, ang);
        }
        let r = 0.25;
        let q = |p: &Vec3| pos + rot.rotate(*p);
        let d = tris.iter().map(|t| dist_tri(c, *t).0).chain(cube.iter().map(|t| dist_tri(c, [q(&t[0]), q(&t[1]), q(&t[2])]).0)).fold(f64::MAX, f64::min);
        let said = w.near_anything(c, r);
        assert!(said || d >= r - 1e-6, "missed geometry at {d}");
        match (said, d < r) {
            (true, true) => near += 1,
            (true, false) => {
                false_alarm += 1;
                assert!(d < r * 1.3, "false alarm at distance {d}");
            }
            _ => far += 1,
        }
        // small questions around the craft right after the big one
        let part = c + vec3(0.1, -0.05, 0.08);
        let near = tris.iter().map(|t| dist_tri(part, *t).0).chain(cube.iter().map(|t| dist_tri(part, [q(&t[0]), q(&t[1]), q(&t[2])]).0)).fold(f64::MAX, f64::min);
        assert!(w.near_anything(part, 0.03) || near >= 0.03 - 1e-6);
        w.near_anything(c, 1.5);
        // a contact query after a cached "far" answer must agree
        let mut out = Vec::new();
        w.sphere_contacts(c, 0.2, &mut out);
        assert_eq!(!out.is_empty(), d < 0.2, "d = {d}");
        c += v * dt;
        v += vec3(-c.x, -c.y, -c.z) * (3.0 * dt);
        pos += vel * dt;
        rot = Quat::from_axis_angle(ang, ang.len() * dt).mul(rot);
        w.advance(dt);
    }
    println!("near {near} far {far} false alarms {false_alarm}");
    assert!(near > 300 && far > 5000);
}

impl Soup {
    fn cube(h: f64) -> Soup {
        let mut s = Soup::new();
        s.cuboid(vec3(-h, -h, -h), vec3(h, h, h), false);
        s
    }
}

#[test]
fn raycast_matches_brute_force() {
    let mut rng = Rng::new(3, 1);
    let s = random_soup(&mut rng, 4000, 10.0);
    let w = world(&s);
    let tris = s.tris();
    let (mut hits, mut edge) = (0, 0);
    for _ in 0..20000 {
        let o = vec3(rng.range(-15.0, 15.0), rng.range(-15.0, 15.0), rng.range(-15.0, 15.0));
        let d = direction(&mut rng);
        let max = rng.range(0.0, 40.0);
        let want = tris.iter().filter_map(|t| ray_tri(o, d, *t)).filter(|t| *t <= max).fold(f64::INFINITY, f64::min);
        match w.raycast(o, d, max) {
            Some(h) => {
                // rays that graze an edge may go either way
                if (h.t - want).abs() > 1e-5 {
                    edge += 1;
                    continue;
                }
                hits += 1;
                assert!(h.normal.dot(d) <= 0.0 && (h.normal.len() - 1.0).abs() < 1e-9 && h.material == CONCRETE);
            }
            None => edge += want.is_finite() as u32,
        }
    }
    println!("hits {hits}, grazing {edge}");
    assert!(hits > 5000 && edge <= 2);
}

fn hills_world(nx: usize, nz: usize, amp: f64) -> (World, Vec<[Vec3; 3]>) {
    let (sx, sz) = (40.0, 30.0);
    let h = hills(nx, nz, sx, sz, amp);
    let mats: Vec<u8> = (0..nx * nz).map(|i| (i % nx % 2) as u8 + 1).collect();
    let mut w = World::new();
    w.set_heightfield(&h, &mats, nx, nz, -20.0, -15.0, sx as f32, sz as f32);
    w.commit();
    (w, height_tris(&h, nx, nz, -20.0, -15.0, sx, sz))
}

#[test]
fn heightfield_matches_its_triangles() {
    let mut rng = Rng::new(4, 1);
    for (nx, nz, amp) in [(65, 49, 3.0), (2, 2, 2.0), (41, 7, 8.0)] {
        let (w, tris) = hills_world(nx, nz, amp);
        let mut hits = 0;
        let mut out = Vec::new();
        for _ in 0..4000 {
            let (x, z) = (rng.range(-20.0, 20.0), rng.range(-15.0, 15.0));
            let g = w.ground_height(x, z).unwrap();
            let on = tris.iter().filter_map(|t| ray_tri(vec3(x, 100.0, z), -Vec3::Y, *t)).fold(f64::INFINITY, f64::min);
            assert!((100.0 - on - g).abs() < 1e-9);
            let r = 10f64.powf(rng.range(-2.0, 0.5));
            let c = vec3(x, g + rng.range(0.0, 1.5 * r), z);
            out.clear();
            w.sphere_contacts(c, r, &mut out);
            check_contacts(&out, &tris, c, r);
            hits += !out.is_empty() as u32;
            let d = tris.iter().map(|t| dist_tri(c, *t).0).fold(f64::MAX, f64::min);
            assert!(w.near_anything(c, r) || d >= r);
        }
        assert!(hits > 2000);
        // from above, from below, from outside, along the axes
        let mut miss = 0;
        for i in 0..12000 {
            let o = vec3(rng.range(-30.0, 30.0), rng.range(-12.0, 12.0), rng.range(-25.0, 25.0));
            let mut d = direction(&mut rng);
            if i % 5 == 0 {
                d = [Vec3::X, -Vec3::X, Vec3::Z, -Vec3::Z, -Vec3::Y, vec3(1.0, 0.0, 0.75).normalized()][i / 5 % 6];
            }
            let want = tris.iter().filter_map(|t| ray_tri(o, d, *t)).fold(f64::INFINITY, f64::min);
            match w.raycast(o, d, 1e3) {
                Some(h) => {
                    assert!((h.t - want).abs() < 1e-6 || (i % 5 == 0 && want.is_infinite()), "t {} expected {want} from {o:?} along {d:?}", h.t);
                    assert!(h.normal.dot(d) <= 1e-9 && (h.material == 1 || h.material == 2));
                }
                None => miss += want.is_finite() as u32,
            }
        }
        assert_eq!(miss, 0);
    }
}

#[test]
fn ground_is_solid_from_above() {
    let (w, tris) = hills_world(65, 49, 3.0);
    let mut rng = Rng::new(5, 1);
    for _ in 0..500 {
        let (x, z) = (rng.range(-19.0, 19.0), rng.range(-14.0, 14.0));
        let c = vec3(x, w.ground_height(x, z).unwrap() - rng.range(0.0, 2.0), z);
        let mut out = Vec::new();
        w.sphere_contacts(c, 0.05, &mut out);
        assert_eq!(out.len(), 1);
        assert!(out[0].normal.y > 0.0 && out[0].depth >= 0.05 && out[0].depth <= 0.55);
        assert!(w.near_anything(c, 0.05));
    }
    assert!(!tris.is_empty());
    let mut out = Vec::new();
    w.sphere_contacts(vec3(50.0, -5.0, 0.0), 0.05, &mut out);
    assert!(out.is_empty() && w.ground_height(50.0, 0.0).is_none());
}

/// Rolls a sphere over a flat floor in many directions and returns the worst tilt of a normal and the depth range.
fn roll(w: &World, y: f64, half: f64, rng: &mut Rng) -> (f64, f64) {
    let (r, sink) = (0.03, 0.001);
    let (mut tilt, mut wobble) = (0.0f64, 0.0f64);
    let mut out = Vec::with_capacity(8);
    for i in 0..60 {
        let mut p = vec3(rng.range(-half, half), y + r - sink, rng.range(-half, half));
        // also exactly along grid lines and diagonals
        let d = match i % 4 {
            0 => Vec3::X,
            1 => vec3(1.0, 0.0, 1.0).normalized(),
            _ => vec3(rng.normal(), 0.0, rng.normal()).normalized(),
        };
        if i % 4 == 0 {
            p.z = p.z.round();
        }
        for _ in 0..2000 {
            p += d * 0.0017;
            if p.x.abs() > half || p.z.abs() > half {
                break;
            }
            out.clear();
            w.sphere_contacts(p, r, &mut out);
            assert_eq!(out.len(), 1, "a flat floor is one contact, got {out:?}");
            tilt = tilt.max(1.0 - out[0].normal.y);
            wobble = wobble.max((out[0].depth - sink).abs());
        }
    }
    (tilt, wobble)
}

#[test]
fn rolling_on_a_flat_floor_has_no_ghost_bumps() {
    let mut rng = Rng::new(6, 1);
    let mut s = Soup::new();
    // seams between cells much smaller than, close to and larger than the sphere
    s.floor(-5.0, -5.0, 10.0, 80, 0.25);
    let (tilt, wobble) = roll(&world(&s), 0.25, 4.5, &mut rng);
    println!("mesh floor: tilt {tilt:e} depth error {wobble:e}");
    assert!(tilt < 1e-12 && wobble < 1e-7);

    // side by side boxes: their inner walls end exactly at the floor
    let mut s = Soup::new();
    for x in -5..5 {
        for z in -5..5 {
            s.cuboid(vec3(x as f64, -1.0, z as f64), vec3(x as f64 + 1.0, 0.1, z as f64 + 1.0), false);
        }
    }
    let (tilt, wobble) = roll(&world(&s), 0.1f32 as f64, 4.5, &mut rng);
    println!("box floor: tilt {tilt:e} depth error {wobble:e}");
    assert!(tilt < 1e-12 && wobble < 1e-7);

    let mut w = World::new();
    w.set_heightfield(&vec![1.5; 41 * 41], &[], 41, 41, -5.0, -5.0, 10.0, 10.0);
    w.commit();
    let (tilt, wobble) = roll(&w, 1.5, 4.5, &mut rng);
    println!("heightfield: tilt {tilt:e} depth error {wobble:e}");
    assert!(tilt < 1e-12 && wobble < 1e-9);

    // the same floor far from the origin, slightly inclined, so that f32 rounding makes the triangles uneven
    let slope = vec3(0.05, 1.0, 0.02).normalized();
    let mut s = Soup::new();
    let at = |x: f64, z: f64| vec3(800.0 + x, 40.0 - (x * slope.x + z * slope.z) / slope.y, -700.0 + z);
    for ix in 0..40 {
        for iz in 0..40 {
            let p = |a: i32, b: i32| at((ix + a) as f64 * 0.25, (iz + b) as f64 * 0.25);
            s.quad(p(0, 0), p(0, 1), p(1, 1), p(1, 0));
        }
    }
    let w = world(&s);
    let mut out = Vec::new();
    for i in 0..4000 {
        let c = at(0.5 + i as f64 * 0.0022, 1.0 + i as f64 * 0.0013) + slope * 0.029;
        out.clear();
        w.sphere_contacts(c, 0.03, &mut out);
        assert_eq!(out.len(), 1);
        assert!(out[0].normal.dot(slope) > 0.99999, "tilt at step {i}: {:?}", out[0]);
    }
}

#[test]
fn corners_edges_and_thin_sheets() {
    // concave corner: three planes, three contacts
    let mut s = Soup::new();
    s.cuboid(vec3(0.0, 0.0, 0.0), vec3(5.0, 5.0, 5.0), true);
    let w = world(&s);
    let mut out = Vec::new();
    w.sphere_contacts(vec3(0.02, 0.025, 0.028), 0.03, &mut out);
    assert_eq!(out.len(), 3);
    for (i, n) in [Vec3::X, Vec3::Y, Vec3::Z].into_iter().enumerate() {
        assert!((out[i].normal - n).len() < 1e-9, "{:?}", out[i]);
    }
    // convex edge of a box: one contact with the diagonal normal
    let mut s = Soup::new();
    s.cuboid(vec3(-1.0, -1.0, -1.0), vec3(1.0, 1.0, 1.0), false);
    let w = world(&s);
    out.clear();
    w.sphere_contacts(vec3(1.01, 1.01, 0.3), 0.03, &mut out);
    assert_eq!(out.len(), 1);
    assert!((out[0].normal - vec3(1.0, 1.0, 0.0).normalized()).len() < 1e-6);
    // a sheet pushes away from either side, whatever the winding
    let mut s = Soup::new();
    s.quad(vec3(-1.0, -1.0, 0.0), vec3(1.0, -1.0, 0.0), vec3(1.0, 1.0, 0.0), vec3(-1.0, 1.0, 0.0));
    let w = world(&s);
    for side in [1.0, -1.0] {
        out.clear();
        w.sphere_contacts(vec3(0.2, 0.3, 0.01 * side), 0.03, &mut out);
        assert_eq!(out.len(), 1);
        assert!((out[0].normal - Vec3::Z * side).len() < 1e-9 && (out[0].depth - 0.02).abs() < 1e-9);
        let h = w.raycast(vec3(0.2, 0.3, 2.0 * side), Vec3::Z * -side, 5.0).unwrap();
        assert!((h.t - 2.0).abs() < 1e-9 && (h.normal - Vec3::Z * side).len() < 1e-9);
    }
    // edge of the sheet from the side, like a prop tip meeting a gate panel
    out.clear();
    w.sphere_contacts(vec3(1.02, 0.0, 0.0), 0.03, &mut out);
    assert_eq!(out.len(), 1);
    assert!((out[0].normal - Vec3::X).len() < 1e-9);
    // 20 mm pipe with 8 sides: every approach gives one radial contact
    let mut s = Soup::new();
    for i in 0..8 {
        let p = |i: usize, y: f64| {
            let a = i as f64 * core::f64::consts::TAU / 8.0;
            vec3(0.01 * a.cos(), y, 0.01 * a.sin())
        };
        s.quad(p(i, 0.0), p(i, 2.0), p(i + 1, 2.0), p(i + 1, 0.0));
    }
    let w = world(&s);
    for i in 0..360 {
        let a = i as f64 * core::f64::consts::PI / 180.0;
        let dir = vec3(a.cos(), 0.0, a.sin());
        out.clear();
        w.sphere_contacts(dir * 0.035 + Vec3::Y, 0.03, &mut out);
        assert!(out.len() == 1 && out[0].normal.dot(dir) > 0.98, "{i}: {out:?}");
    }
}

#[test]
fn moving_objects_carry_their_velocity() {
    let mut w = World::new();
    let s = Soup::cube(1.0);
    w.add_dynamic(3, &s.verts, &s.idx, mat::RUBBER);
    w.commit();
    let (pos, vel, ang) = (vec3(10.0, 5.0, -4.0), vec3(1.0, 0.0, 2.0), vec3(0.0, 3.0, 0.0));
    let rot = Quat::from_axis_angle(Vec3::Y, 0.7);
    w.set_dynamic(3, pos, rot, vel, ang);
    let c = pos + rot.rotate(vec3(1.02, 0.4, -0.3));
    let mut out = Vec::new();
    w.sphere_contacts(c, 0.05, &mut out);
    assert_eq!(out.len(), 1);
    let k = out[0];
    let point = pos + rot.rotate(vec3(1.0, 0.4, -0.3));
    assert!((k.point - point).len() < 1e-6 && (k.depth - 0.03).abs() < 1e-6 && k.material == mat::RUBBER);
    assert!((k.normal - rot.rotate(Vec3::X)).len() < 1e-9);
    assert!((k.velocity - (vel + ang.cross(point - pos))).len() < 1e-6);
    // numerically: the material point really moves like that
    let dt = 1e-4;
    let moved = pos + vel * dt + Quat::from_axis_angle(Vec3::Y, 3.0 * dt).mul(rot).rotate(vec3(1.0, 0.4, -0.3));
    assert!(((moved - point) / dt - k.velocity).len() < 1e-3);
    // gliding between updates
    w.advance(0.01);
    let h = w.raycast(pos + vel * 0.01 + Vec3::Y * 5.0, -Vec3::Y, 10.0).unwrap();
    assert!((h.t - 4.0).abs() < 1e-6 && h.material == mat::RUBBER);
    out.clear();
    let q = Quat::from_axis_angle(Vec3::Y, 0.03).mul(rot);
    w.sphere_contacts(pos + vel * 0.01 + q.rotate(vec3(1.02, 0.4, -0.3)), 0.05, &mut out);
    assert!(out.len() == 1 && (out[0].depth - 0.03).abs() < 1e-6);
    // two parts under one id move together, other ids are ignored
    w.add_dynamic(3, &[-1.0, 3.0, -1.0, 1.0, 3.0, -1.0, 0.0, 3.0, 1.0], &[0, 1, 2], mat::WOOD);
    w.commit();
    w.set_dynamic(99, Vec3::ZERO, Quat::IDENTITY, Vec3::ZERO, Vec3::ZERO);
    w.set_dynamic(3, Vec3::ZERO, Quat::IDENTITY, Vec3::ZERO, Vec3::ZERO);
    assert_eq!(w.raycast(vec3(0.0, 9.0, 0.0), -Vec3::Y, 10.0).unwrap().material, mat::WOOD);
    assert_eq!(w.triangle_count(), 13);
}

#[test]
fn hostile_input_is_ignored() {
    let mut w = World::new();
    let mut out = Vec::new();
    w.commit();
    w.sphere_contacts(Vec3::ZERO, 1.0, &mut out);
    assert!(out.is_empty() && w.raycast(Vec3::ZERO, Vec3::X, 1e9).is_none() && !w.near_anything(Vec3::ZERO, 1.0));
    let nan = f32::NAN;
    w.add_triangles(&[0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, nan, 0.0, 0.0], &[0, 1, 2, 0, 1, 3, 0, 1, 9, 0, 0, 1, 2], 200);
    assert_eq!(w.triangle_count(), 1);
    w.set_heightfield(&[0.0; 3], &[], 2, 2, 0.0, 0.0, 1.0, 1.0);
    w.set_heightfield(&[nan, -1.0, -1.0, -1.0], &[250, 250, 250, 250], 2, 2, 5.0, 0.0, 1.0, 1.0);
    w.set_heightfield(&[], &[], usize::MAX, 3, 0.0, 0.0, 1.0, 1.0);
    w.commit();
    let bad = vec3(f64::NAN, 0.0, 0.0);
    w.sphere_contacts(bad, 1.0, &mut out);
    w.sphere_contacts(Vec3::ZERO, f64::NAN, &mut out);
    assert!(out.is_empty() && w.raycast(bad, Vec3::X, 1.0).is_none() && w.raycast(Vec3::ZERO, Vec3::ZERO, 1.0).is_none() && !w.near_anything(bad, 1.0));
    w.sphere_contacts(vec3(0.2, 0.0, 0.2), 0.1, &mut out);
    assert!(out.len() == 1 && out[0].normal.is_finite() && out[0].material == 0);
    w.clear();
    assert_eq!(w.triangle_count(), 0);
}
