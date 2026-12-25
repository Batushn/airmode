//! Tries to break the collision queries: extreme shapes and scales, exact coincidences, fast motion.
mod common;
use am_core::*;
use am_world::*;
use common::*;
use core::f64::consts::PI;

fn world(s: &Soup) -> World {
    let mut w = World::new();
    w.add_triangles(&s.verts, &s.idx, mat::CONCRETE);
    w.commit();
    w
}

/// Nearest distance to a triangle that stays right for needles: edges first, the face only where the projection is clearly inside.
fn dist_safe(p: Vec3, [a, b, c]: [Vec3; 3]) -> f64 {
    let edge = |a: Vec3, b: Vec3| {
        let e = b - a;
        (p - (a + e * ((p - a).dot(e) / e.len2()).clamp(0.0, 1.0))).len()
    };
    let mut d = edge(a, b).min(edge(b, c)).min(edge(c, a));
    let n = (b - a).cross(c - a).normalized();
    let q = p - n * (p - a).dot(n);
    let side = |a: Vec3, b: Vec3| (b - a).cross(q - a).dot(n);
    if side(a, b) > 0.0 && side(b, c) > 0.0 && side(c, a) > 0.0 {
        d = d.min((p - q).len());
    }
    d
}

/// Closed box, every face cut into a fan around a random point: a watertight shell full of needles.
fn needle_box(rng: &mut Rng, lo: Vec3, hi: Vec3, cuts: usize) -> Soup {
    let mut s = Soup::new();
    let p = |i: usize| vec3(if i & 1 > 0 { hi.x } else { lo.x }, if i & 2 > 0 { hi.y } else { lo.y }, if i & 4 > 0 { hi.z } else { lo.z });
    for f in [[0usize, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]] {
        // the cuts of an edge must not depend on the face it is seen from
        let mut ring: Vec<Vec3> = vec![];
        for k in 0..4 {
            let (a, b) = (f[k], f[(k + 1) % 4]);
            let (u, v) = (a.min(b), a.max(b));
            let mut r = Rng::new((u * 8 + v) as u64, 77);
            let mut t: Vec<f64> = (0..cuts).map(|_| if r.f64() < 0.5 { r.f64() } else { r.f64().powi(6) }).collect();
            t.sort_by(f64::total_cmp);
            let mut pts: Vec<Vec3> = t.iter().map(|t| p(u) + (p(v) - p(u)) * *t).collect();
            if a > b {
                pts.reverse();
            }
            ring.push(p(a));
            ring.extend(pts);
        }
        let (u, v) = (rng.range(0.02, 0.98), rng.range(0.02, 0.98));
        let mid = p(f[0]) + (p(f[1]) - p(f[0])) * u + (p(f[3]) - p(f[0])) * v;
        for i in 0..ring.len() {
            s.tri(mid, ring[i], ring[(i + 1) % ring.len()]);
        }
    }
    s
}

#[test]
fn no_ray_leaves_a_closed_needle_box() {
    let mut rng = Rng::new(11, 1);
    let mut worst = 0.0f64;
    for (half, at) in [(2.0, Vec3::ZERO), (3.0, vec3(900.0, 30.0, -1100.0)), (150.0, vec3(20.0, 0.0, 5.0)), (0.2, vec3(300.0, 2.0, 40.0))] {
        let h = vec3(half, half * 0.7, half * 1.3);
        let s = needle_box(&mut rng, at - h, at + h, 24);
        let w = world(&s);
        let corners: Vec<Vec3> = s.verts.chunks(3).map(|v| Vec3::from_f32([v[0], v[1], v[2]])).collect();
        let (mut miss, mut n) = (0, 0);
        for i in 0..60_000 {
            let o = at + vec3(rng.range(-0.95, 0.95) * h.x, rng.range(-0.95, 0.95) * h.y, rng.range(-0.95, 0.95) * h.z);
            // half of them straight at corners and at points on edges
            let d = match i % 4 {
                0 => corners[rng.next_u32() as usize % corners.len()] - o,
                1 => {
                    let t = rng.next_u32() as usize % (corners.len() / 3) * 3;
                    corners[t] + (corners[t + 1] - corners[t]) * rng.f64() - o
                }
                _ => direction(&mut rng),
            }
            .normalized();
            n += 1;
            let Some(hit) = w.raycast(o, d, 1e4) else {
                miss += 1;
                continue;
            };
            let q = o + d * hit.t - at;
            let off = (q.x.abs() - h.x).max(q.y.abs() - h.y).max(q.z.abs() - h.z).abs();
            worst = worst.max(off / (half + at.len() * 0.1));
        }
        println!("half {half}: {miss} of {n} rays got out, surface error {worst:.1e} relative");
        assert_eq!(miss, 0);
    }
    assert!(worst < 1e-5);
}

#[test]
fn needles_and_plates_are_measured_right() {
    let mut rng = Rng::new(12, 1);
    for scale in [0.1, 3.0, 100.0, 4000.0] {
        let mut s = Soup::new();
        for _ in 0..60 {
            let c = vec3(rng.range(-1.0, 1.0), rng.range(-1.0, 1.0), rng.range(-1.0, 1.0)) * scale;
            let (e, f) = (direction(&mut rng) * scale * rng.range(0.1, 2.0), direction(&mut rng));
            // from equilateral down to a micron wide
            let width = scale * 10f64.powf(rng.range(-6.0, 0.0));
            s.tri(c, c + e, c + e * rng.range(-0.2, 1.2) + f * width);
        }
        let w = world(&s);
        let tris: Vec<_> = s.tris().into_iter().collect();
        let (mut missed, mut late, mut wrong, mut hits) = (0.0f64, 0.0f64, 0.0f64, 0);
        let mut out = Vec::with_capacity(8);
        for i in 0..20_000 {
            let r = 10f64.powf(rng.range(-2.3, -0.5));
            // right above a random point of a random triangle
            let t = tris[i % tris.len()];
            let (u, v) = (rng.f64(), rng.f64());
            let (u, v) = if u + v > 1.0 { (1.0 - u, 1.0 - v) } else { (u, v) };
            let q = t[0] + (t[1] - t[0]) * u + (t[2] - t[0]) * v;
            let c = q + direction(&mut rng) * r * rng.range(0.0, 1.05);
            let d = tris.iter().map(|t| dist_safe(c, *t)).fold(f64::MAX, f64::min);
            if d < r && !w.near_anything(c, r) {
                missed = missed.max(r - d);
            }
            // also without anything remembered
            let fresh = if i % 16 == 0 { Some(world(&s)) } else { None };
            out.clear();
            fresh.as_ref().unwrap_or(&w).sphere_contacts(c, r, &mut out);
            match out.first() {
                Some(k) => {
                    hits += 1;
                    assert!(k.normal.is_finite() && (k.normal.len() - 1.0).abs() < 1e-9 && k.point.is_finite());
                    wrong = wrong.max((k.depth - (r - d)).abs());
                }
                None => late = late.max(r - d),
            }
        }
        println!("scale {scale}: {hits} hits, near_anything missed up to {missed:.1e} m, contact missed up to {late:.1e} m, depth error {wrong:.1e} m");
        assert!(hits > 5000 && missed < 1e-9 && late < 1e-9 && wrong < 1e-9 + 1e-7 * scale);
    }
}

#[test]
fn centre_exactly_on_the_surface() {
    let mut s = Soup::new();
    s.floor(0.0, 0.0, 4.0, 4, 1.0);
    let mesh = world(&s);
    let mut field = World::new();
    field.set_heightfield(&[1.0; 25], &[], 5, 5, 0.0, 0.0, 4.0, 4.0);
    field.commit();
    let mut out = Vec::new();
    for (w, solid) in [(&mesh, false), (&field, true)] {
        // on a face, an edge, a diagonal, a vertex, the border and the corner of the floor
        for (x, z) in [(1.3, 1.6), (1.0, 1.7), (1.5, 1.5), (2.0, 2.0), (0.0, 1.3), (0.0, 0.0), (4.0, 4.0), (4.0, 2.0)] {
            for dy in [0.0, 1e-13, -1e-13, 1e-10, -1e-10, 1e-7, -1e-7] {
                out.clear();
                w.sphere_contacts(vec3(x, 1.0 + dy, z), 0.02, &mut out);
                assert_eq!(out.len(), 1, "{out:?} at {x} {z} {dy}");
                let k = out[0];
                assert!((k.normal.len() - 1.0).abs() < 1e-9 && (k.depth - 0.02).abs() < 2e-7, "{k:?}");
                if solid {
                    assert!(k.normal.y > 0.999, "{k:?} at {x} {z} {dy}");
                } else {
                    assert!(k.normal.y.abs() > 0.999, "{k:?} at {x} {z} {dy}");
                }
                assert!(w.near_anything(vec3(x, 1.0 + dy, z), 0.02));
            }
        }
    }
    // zero-area triangles next to a good one change nothing
    s.tri(vec3(1.0, 1.0, 1.0), vec3(1.0, 1.0, 1.0), vec3(1.0, 1.0, 1.0));
    s.tri(vec3(0.0, 1.0, 0.0), vec3(1.0, 1.0, 1.0), vec3(3.0, 1.0, 3.0));
    let w = world(&s);
    assert_eq!(w.triangle_count(), 32);
}

/// Flies spheres at 40 m/s in 5 mm steps, the way the vehicle looks for contacts: overlap first, else a ray along the next step.
#[test]
fn nothing_passes_a_thin_wall_at_40_m_s() {
    let mut rng = Rng::new(13, 1);
    let mut sheet = Soup::new();
    // finely cut sheet without thickness, and a 4 mm panel made of a box
    for i in 0..20 {
        for k in 0..20 {
            let p = |a: i32, b: i32| vec3((i + a) as f64 * 0.1 - 1.0, (k + b) as f64 * 0.1 - 1.0, 0.0);
            sheet.quad(p(0, 0), p(1, 0), p(1, 1), p(0, 1));
        }
    }
    let mut panel = Soup::new();
    panel.cuboid(vec3(-1.0, -1.0, -0.002), vec3(1.0, 1.0, 0.002), false);
    for (name, s, half) in [("sheet", &sheet, 0.0), ("4 mm panel", &panel, 0.002)] {
        let w = world(s);
        for r in [0.003, 0.005, 0.01, 0.03] {
            let (mut wrong, mut none) = (0, 0);
            let mut out = Vec::new();
            for _ in 0..20_000 {
                let aim = vec3(rng.range(-0.9, 0.9), rng.range(-0.9, 0.9), 0.0);
                let dir = vec3(rng.normal() * 0.6, rng.normal() * 0.6, -1.0).normalized();
                let mut c = aim - dir * rng.range(0.1, 0.12);
                let step = 0.005;
                let mut seen = false;
                for _ in 0..60 {
                    out.clear();
                    w.near_anything(c, 0.2);
                    w.sphere_contacts(c, r, &mut out);
                    let hit = out.first().map(|k| k.normal).or_else(|| w.raycast(c, dir, step + r).map(|h| h.normal));
                    if let Some(n) = hit {
                        seen = true;
                        wrong += (n.dot(dir) >= 0.0) as u32;
                        break;
                    }
                    c += dir * step;
                    if c.z < -half - 0.05 {
                        break;
                    }
                }
                none += !seen as u32;
            }
            println!("{name}, sphere {:.0} mm: {none} passed unseen, {wrong} pushed through, of 20000", r * 1e3);
            assert_eq!((none, wrong), (0, 0));
        }
    }
}

#[test]
fn corners_of_any_angle_hold_a_sphere() {
    let mut rng = Rng::new(14, 1);
    let mut out = Vec::new();
    // two planes that meet at an angle, tessellated, sphere pushed into the crease
    for deg in [20.0f64, 60.0, 90.0, 120.0, 150.0, 170.0] {
        let half = deg.to_radians() / 2.0;
        let (u, v) = (vec3(half.sin(), half.cos(), 0.0), vec3(-half.sin(), half.cos(), 0.0));
        let mut s = Soup::new();
        for i in 0..20 {
            for k in 0..20 {
                for (dir, flip) in [(u, false), (v, true)] {
                    let p = |a: i32, b: i32| dir * ((i + a) as f64 * 0.05) + Vec3::Z * ((k + b) as f64 * 0.05 - 0.5);
                    if flip {
                        s.quad(p(0, 0), p(1, 0), p(1, 1), p(0, 1));
                    } else {
                        s.quad(p(0, 0), p(0, 1), p(1, 1), p(1, 0));
                    }
                }
            }
        }
        let w = world(&s);
        let r = 0.02;
        let (nu, nv) = (vec3(-half.cos(), half.sin(), 0.0), vec3(half.cos(), half.sin(), 0.0));
        for _ in 0..2000 {
            // 1 mm into both planes, give or take
            let c = Vec3::Y * ((r - rng.range(0.0002, 0.001)) / half.sin()) + Vec3::Z * rng.range(-0.4, 0.4) + Vec3::X * rng.range(-1e-5, 1e-5);
            if c.y * half.cos() > 0.9 {
                continue;
            }
            out.clear();
            w.sphere_contacts(c, r, &mut out);
            assert_eq!(out.len(), 2, "{deg} deg: {out:?}");
            for n in [nu, nv] {
                assert!(out.iter().any(|k| k.normal.dot(n) > 0.99999), "{deg} deg: {out:?}");
            }
        }
    }
}

/// Grid of 25 mm pipes with 60 mm gaps, tessellated along their length.
fn grid(space: f64, r: f64) -> Soup {
    let mut s = Soup::new();
    for axis in 0..2 {
        for i in -6..=6 {
            for k in 0..20 {
                for j in 0..8 {
                    let p = |j: usize, k: usize| {
                        let a = j as f64 * PI / 4.0;
                        let along = k as f64 * 0.05 - 0.5;
                        let (x, z) = (i as f64 * space + r * a.cos(), r * a.sin());
                        if axis == 0 { vec3(x, along, z) } else { vec3(along, x, z) }
                    };
                    s.quad(p(j, k), p(j, k + 1), p(j + 1, k + 1), p(j + 1, k));
                }
            }
        }
    }
    s
}

/// A sphere among springs that push along the contacts, frictionless, `loss` is the damping ratio. Returns the largest gain of energy from
/// one free flight to the next relative to the energy of motion, the number of touches, and whether it stayed inside.
fn bounce(w: &World, mut p: Vec3, mut v: Vec3, r: f64, loss: f64) -> (f64, usize, bool) {
    let (dt, k, g) = (1.0 / 64000.0, 1.6e6f64, vec3(0.0, -9.81, 0.0));
    let mut out = Vec::with_capacity(8);
    let (mut last, mut worst, mut touches, mut touching) = (None, 0.0f64, 0, false);
    for _ in 0..64_000 {
        w.near_anything(p, 0.1);
        out.clear();
        w.sphere_contacts(p, r, &mut out);
        let mut a = g;
        for c in &out {
            a += c.normal * (k * c.depth - 2.0 * loss * k.sqrt() * v.dot(c.normal)).max(0.0);
        }
        if out.is_empty() {
            let e = 0.5 * v.len2() - g.dot(p);
            worst = worst.max((e - last.unwrap_or(e)) / (0.5 * v.len2() + 0.5));
            last = Some(e);
        }
        touches += (!out.is_empty() && !touching) as usize;
        touching = !out.is_empty();
        v += a * dt;
        p += v * dt;
    }
    (worst, touches, p.is_finite() && p.x.abs().max(p.y.abs()).max(p.z.abs()) < 0.6)
}

#[test]
fn bouncing_does_not_create_energy() {
    let mut rng = Rng::new(15, 1);
    let room = || {
        let mut s = Soup::new();
        s.cuboid(vec3(-0.6, -0.6, -0.6), vec3(0.6, 0.6, 0.6), true);
        s
    };
    // turned boxes: faces, edges and corners in all directions, one contact each
    let mut boxes = room();
    for i in 0..14 {
        let mut b = Soup::new();
        b.cuboid(vec3(-0.08, -0.05, -0.12), vec3(0.08, 0.05, 0.12), false);
        let (q, at) = (Quat::from_axis_angle(direction(&mut rng), i as f64), vec3((i % 3) as f64 * 0.38 - 0.38, (i / 3 % 3) as f64 * 0.38 - 0.38, (i % 2) as f64 * 0.4 - 0.2));
        for t in b.tris() {
            let [a, b, c] = t.map(|p| at + q.rotate(p));
            boxes.tri(a, b, c);
        }
    }
    let mut pipes = room();
    for t in grid(0.085, 0.0125).tris() {
        pipes.tri(t[0], t[1], t[2]);
    }
    // Where two pipes cross, a second contact with nearly the normal of the first one is dropped, which undamped springs notice.
    for (name, s, loss, limit) in [("turned boxes, no loss", &boxes, 0.0, 0.03), ("pipe grid, restitution 0.7", &pipes, 0.1, 0.03)] {
        let w = world(s);
        let (mut gain, mut touches) = (0.0f64, 0);
        for i in 0..40 {
            let p = vec3(rng.range(-0.5, 0.5), rng.range(-0.5, 0.5), 0.45);
            let (e, t, inside) = bounce(&w, p, direction(&mut rng) * 6.0, [0.02, 0.008][i % 2], loss);
            gain = gain.max(e);
            touches += t;
            assert!(inside, "{name}: sphere {i} left the room");
        }
        println!("{name}: {touches} touches, largest gain of energy {:.2} %", gain * 100.0);
        assert!(touches > 200 && gain < limit);
    }
}

/// Sphere with gravity sliding without friction over a flat plane cut into random triangles.
#[test]
fn sliding_is_smooth_on_irregular_triangles() {
    let mut rng = Rng::new(16, 1);
    let dt = 1.0 / 8000.0;
    for (r, cell) in [(0.03, 0.005), (0.02, 0.02), (0.005, 0.02), (0.01, 0.4)] {
        // tilted, so that f32 rounding is at work
        let n = vec3(0.13, 0.97, -0.21).normalized();
        let u = n.cross(Vec3::Z).normalized();
        let v = n.cross(u);
        let o = vec3(0.3, 0.2, -0.1);
        let m = (1.6 / cell) as usize;
        let pts: Vec<Vec3> = (0..(m + 1) * (m + 1)).map(|i| {
            let mut j = || rng.range(-0.38, 0.38);
            o + u * (((i % (m + 1)) as f64 + j()) * cell - 0.8) + v * (((i / (m + 1)) as f64 + j()) * cell - 0.8)
        }).collect();
        let mut s = Soup::new();
        for i in 0..m * m {
            let (x, z) = (i % m, i / m);
            let p = |a: usize, b: usize| pts[(z + b) * (m + 1) + x + a];
            s.quad(p(0, 0), p(1, 0), p(1, 1), p(0, 1));
        }
        let w = world(&s);
        let mut out = Vec::with_capacity(8);
        let (mut kick, mut most, mut gaps) = (0.0f64, 0, 0);
        for i in 0..12 {
            let a = i as f64 * 0.7;
            let dir = u * a.cos() + v * a.sin();
            // resting depth of a 260 Hz spring
            let k = (2.0 * PI * 260.0f64).powi(2);
            let mut p = o - dir * 0.6 + n * (r - 9.81 / k);
            let mut vel = dir * 5.0;
            for _ in 0..1700 {
                w.near_anything(p, 0.1);
                out.clear();
                w.sphere_contacts(p, r, &mut out);
                most = most.max(out.len());
                gaps += out.is_empty() as usize;
                let mut acc = n * -9.81;
                for c in &out {
                    acc += c.normal * (k * c.depth);
                }
                vel += acc * dt;
                p += vel * dt;
                kick = kick.max((vel - dir * 5.0).len());
            }
        }
        println!("sphere {:.0} mm on {:.0} mm triangles: at most {most} contacts, {gaps} gaps, velocity disturbed by {:.3} mm/s", r * 1e3, cell * 1e3, kick * 1e3);
        assert!(most == 1 && gaps == 0 && kick < 0.02, "{most} {gaps} {kick}");
    }
}

/// A craft at rest trembles by some hundredths of a millimetre. Its contacts must not come and go while it does.
#[test]
fn contacts_at_rest_do_not_flicker() {
    let mut rng = Rng::new(23, 1);
    // floor and a wall, both cut into 25 mm squares, so that vertices, edges and diagonals are under the spheres
    let mut s = Soup::new();
    let q = 0.025;
    for i in 0..60 {
        for k in 0..60 {
            let (a, b) = (i as f64 * q, k as f64 * q);
            s.quad(vec3(a, 0.0, b), vec3(a, 0.0, b + q), vec3(a + q, 0.0, b + q), vec3(a + q, 0.0, b));
            s.quad(vec3(0.0, a, b), vec3(0.0, a + q, b), vec3(0.0, a + q, b + q), vec3(0.0, a, b + q));
        }
    }
    let r = 0.02;
    let mut out = Vec::with_capacity(8);
    let w = world(&s);
    for (name, base, want) in [
        ("over a vertex", vec3(0.5, r, 0.5), 1),
        ("over an edge", vec3(0.51, r, 0.5), 1),
        ("over a diagonal", vec3(0.5125, r, 0.5125), 1),
        ("against the wall", vec3(r, r, 0.7), 2),
    ] {
        let (mut wrong, mut tilt, mut jump) = (0, 0.0f64, 0.0f64);
        let mut last = 0.0;
        for i in 0..20_000 {
            // always 0.05 to 0.15 mm deep, moving by about a micrometre per step
            let t = i as f64 * 0.01;
            let shake = vec3(-1e-4 + 5e-5 * (t * 1.3).sin(), -1e-4 + 5e-5 * t.cos(), 2e-3 * (t * 0.11).sin()) + vec3(rng.normal(), rng.normal(), rng.normal()) * 1e-7;
            let p = base + if want == 1 { vec3(shake.z, shake.y, shake.x) } else { shake };
            w.near_anything(p, 0.2);
            out.clear();
            w.sphere_contacts(p, r, &mut out);
            wrong += (out.len() != want) as usize;
            let deepest = out.iter().map(|c| c.depth).fold(0.0, f64::max);
            for c in &out {
                tilt = tilt.max(c.normal.y.max(c.normal.x).min(1.0).acos());
            }
            if i > 0 {
                jump = jump.max((deepest - last).abs());
            }
            last = deepest;
        }
        println!("{name}: {wrong} of 20000 steps without {want} contacts, normals off by {:.2e} rad, depth jumps by {:.1e} m", tilt, jump);
        assert_eq!(wrong, 0, "{name}");
        assert!(tilt < 1e-3 && jump < 2e-6, "{name}: {tilt} {jump}");
    }
}

#[test]
fn heightfield_has_no_cracks() {
    let mut rng = Rng::new(17, 1);
    let (nx, nz) = (33, 25);
    let (sx, sz) = (37.0, 21.0);
    let h: Vec<f32> = (0..nx * nz).map(|_| rng.range(-1.5, 1.5) as f32).collect();
    let (x0, z0) = (-1234.5, 777.25);
    let mut w = World::new();
    w.set_heightfield(&h, &[], nx, nz, x0 as f32, z0 as f32, sx as f32, sz as f32);
    w.commit();
    let tris = height_tris(&h, nx, nz, x0, z0, sx, sz);
    let vertex = |i: usize| vec3(x0 + (i % nx) as f64 * sx / (nx - 1) as f64, h[i] as f64, z0 + (i / nx) as f64 * sz / (nz - 1) as f64);
    let mut miss = 0;
    for k in 0..40_000 {
        // through vertices and along cell edges, borders included, from above and from below
        let i = rng.next_u32() as usize % (nx * nz);
        let (ix, iz) = (i % nx, i / nx);
        let mut q = vertex(i);
        if k % 3 == 1 && ix + 1 < nx {
            q = q.lerp(vertex(i + 1), rng.f64());
        } else if k % 3 == 2 && ix + 1 < nx && iz + 1 < nz {
            q = q.lerp(vertex(i + 1 + nx), rng.f64());
        }
        let up = if k % 2 == 0 { 1.0 } else { -1.0 };
        let border = ix == 0 || iz == 0 || ix + 1 >= nx || iz + 1 >= nz;
        // on the border only straight down, any other ray may miss by rounding
        let from = if border { Vec3::ZERO } else { vec3(rng.range(-0.3, 0.3), 0.0, rng.range(-0.3, 0.3)) };
        let o = q + vec3(from.x, 5.0 * up, from.z);
        let d = (q - o).normalized();
        match w.raycast(o, d, 20.0) {
            Some(hit) => assert!(hit.t <= (q - o).len() + 1e-6),
            None => miss += 1,
        }
    }
    assert_eq!(miss, 0);
    // spheres around the border: same contacts as the bare triangles while the centre is above the ground or outside
    let mut out = Vec::new();
    let mut hits = 0;
    for _ in 0..20_000 {
        let r = rng.range(0.01, 0.4);
        let side = rng.next_u32() % 4;
        let along = rng.f64();
        let (x, z) = match side {
            0 => (x0, z0 + along * sz),
            1 => (x0 + sx, z0 + along * sz),
            2 => (x0 + along * sx, z0),
            _ => (x0 + along * sx, z0 + sz),
        };
        let (dx, dz) = (rng.range(-1.2, 1.2) * r, rng.range(-1.2, 1.2) * r);
        let ground = w.ground_height(x, z).unwrap_or(0.0);
        let c = vec3(x + dx, ground + rng.range(-1.2, 1.2) * r, z + dz);
        let d = tris.iter().map(|t| dist_safe(c, *t)).fold(f64::MAX, f64::min);
        assert!(w.near_anything(c, r) || d >= r - 1e-9);
        out.clear();
        w.sphere_contacts(c, r, &mut out);
        match w.ground_height(c.x, c.z) {
            Some(g) if c.y <= g => assert!(out.len() == 1 && out[0].normal.y > 0.0),
            _ if d < r - 1e-9 => {
                hits += 1;
                assert!((out[0].depth - (r - d)).abs() < 1e-9, "{out:?} expected depth {}", r - d);
            }
            _ => assert!(out.iter().all(|k| k.depth < 1e-9)),
        }
    }
    assert!(hits > 3000);
}

#[test]
fn fast_spinning_objects_are_never_missed() {
    let mut rng = Rng::new(18, 1);
    // blade of a big fan, 3 m from its axis, 40 rad/s: 120 m/s at the tip
    let mut s = Soup::new();
    s.cuboid(vec3(0.5, -0.02, -0.1), vec3(3.0, 0.02, 0.1), false);
    let tris = s.tris();
    let mut w = World::new();
    w.add_dynamic(1, &s.verts, &s.idx, mat::METAL);
    w.commit();
    let (hub, ang, vel) = (vec3(4.0, 2.0, 1.0), vec3(3.0, 38.0, -8.0), vec3(0.0, 6.0, 0.0));
    let (mut pos, mut rot) = (hub, Quat::IDENTITY);
    let dt = 1.0 / 8000.0;
    // hovers next to the disc of the blade, somewhere else every 50 ms
    let mut at = Vec3::ZERO;
    let mut out = Vec::new();
    let mut hits = 0;
    for i in 0..60_000 {
        if i % 400 == 0 {
            let side = ang.cross(direction(&mut rng)).normalized();
            at = side * rng.range(0.3, 3.1) + ang.normalized() * rng.range(-0.12, 0.12);
        }
        let c = pos + at;
        if i % 66 == 0 {
            // the frame rate stutters now and then
            w.set_dynamic(1, pos, rot, vel, ang);
        }
        let r = 0.05;
        let q = |p: Vec3| pos + rot.rotate(p);
        let d = tris.iter().map(|t| dist_safe(c, t.map(q))).fold(f64::MAX, f64::min);
        assert!(w.near_anything(c, r) || d >= r - 1e-9, "missed at {d}");
        out.clear();
        w.sphere_contacts(c, r, &mut out);
        if (d - r).abs() > 1e-6 {
            assert_eq!(!out.is_empty(), d < r, "distance {d} at step {i}");
        }
        if let Some(k) = out.first() {
            hits += 1;
            assert!((k.depth - (r - d)).abs() < 1e-6, "{k:?} expected depth {}", r - d);
        }
        for k in &out {
            assert!((k.velocity - (vel + ang.cross(k.point - pos))).len() < 1e-6, "{k:?}");
        }
        pos += vel * dt;
        rot = Quat::from_axis_angle(ang, ang.len() * dt).mul(rot).normalized();
        w.advance(dt);
    }
    assert!(hits > 300, "{hits}");
}

#[test]
fn pathological_trees_answer_like_a_list() {
    let mut rng = Rng::new(19, 1);
    let unit = |s: &mut Soup, c: Vec3, e: f64| s.tri(c + vec3(-e, 0.0, -e), c + vec3(e, 0.0, -e), c + vec3(0.0, e * 0.1, e));
    // coordinates that halve again and again, so that every split takes off one triangle
    let mut geometric = Soup::new();
    for i in 0..3000 {
        let k = 0.5f64.powf((i % 100) as f64 * 0.2);
        unit(&mut geometric, vec3(k, (i / 100) as f64 * 0.01 * k, 0.0) * 1000.0, 0.3 * k);
    }
    // everything in the same place
    let mut same = Soup::new();
    for _ in 0..20_000 {
        unit(&mut same, vec3(5.0, 1.0, 2.0), 0.5);
    }
    // Russian dolls: same centre, sizes from millimetres to a kilometre
    let mut dolls = Soup::new();
    for i in 0..4000 {
        unit(&mut dolls, Vec3::ZERO, 10f64.powf(-3.0 + 6.0 * i as f64 / 4000.0));
    }
    // a million-to-one mix: fine dust and one plate across the map
    let mut dust = random_soup(&mut rng, 6000, 1.0);
    for v in dust.verts.iter_mut() {
        *v *= 0.05;
    }
    dust.tri(vec3(-5000.0, -0.2, -5000.0), vec3(5000.0, -0.1, -5000.0), vec3(0.0, 0.3, 5000.0));
    for (name, s) in [("geometric", geometric), ("same", same), ("dolls", dolls), ("dust and plate", dust)] {
        let w = world(&s);
        let tris = s.tris();
        let mut out = Vec::new();
        let (mut hits, mut rays) = (0, 0);
        for i in 0..400 {
            let t = tris[rng.next_u32() as usize % tris.len()];
            let size = (t[1] - t[0]).len();
            let r = (size * rng.range(0.05, 0.6)).min(2.0);
            let c = (t[0] + t[1] + t[2]) / 3.0 + direction(&mut rng) * r * rng.range(0.0, 1.3);
            let d = tris.iter().map(|t| dist_safe(c, *t)).fold(f64::MAX, f64::min);
            assert!(w.near_anything(c, r) || d >= r - 1e-9, "{name}: missed at {d} of {r}");
            out.clear();
            w.sphere_contacts(c, r, &mut out);
            let eps = 1e-6 + 1e-6 * c.len();
            if d < r - eps {
                hits += 1;
                assert!(!out.is_empty() && (out[0].depth - (r - d)).abs() < eps, "{name} {i}: {out:?} expected depth {}", r - d);
            }
            let dir = direction(&mut rng);
            let o = c - dir * size;
            let want = tris.iter().filter_map(|t| ray_tri(o, dir, *t)).fold(f64::INFINITY, f64::min);
            let got = w.raycast(o, dir, 1e6).map_or(f64::INFINITY, |h| h.t);
            rays += (want.is_finite() && (got - want).abs() <= 1e-5 * (1.0 + want)) as u32;
            assert!(got <= want + 1e-5 * (1.0 + want.min(1e9)) || want.is_infinite(), "{name}: ray went past {want}, got {got}");
        }
        println!("{name}: {hits} hits, {rays} rays");
        assert!(hits > 50);
    }
}
