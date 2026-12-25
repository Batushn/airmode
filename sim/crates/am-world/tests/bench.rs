//! Speed of the hot paths. `node tools/cargo.mjs test --release -p am-world --test bench -- --ignored --nocapture`
mod common;
use am_core::*;
use am_world::*;
use common::*;
use std::time::Instant;

fn build(s: &Soup) -> World {
    let mut w = World::new();
    w.add_triangles(&s.verts, &s.idx, mat::CONCRETE);
    w.commit();
    w
}
#[test]
#[ignore]
fn build_two_million() {
    for n in [100_000, 500_000, 2_000_000] {
        let s = town(n);
        let mut w = World::new();
        w.add_triangles(&s.verts, &s.idx, mat::CONCRETE);
        let t = Instant::now();
        w.commit();
        println!("build {} triangles: {:.0} ms", w.triangle_count(), t.elapsed().as_secs_f64() * 1e3);
    }
}

#[test]
#[ignore]
fn queries() {
    let s = town(500_000);
    let mut w = build(&s);
    let spheres = craft();
    let mut out: Vec<Contact> = Vec::with_capacity(128);
    let steps = 40_000;
    // Low pass along the street and past the houses, 0.03 .. 0.13 m above the ground.
    let pose = |i: usize| vec3(-140.0 + i as f64 * 0.005, 0.08 + 0.05 * (i as f64 * 0.001).sin(), -4.0 + 2.6 * (i as f64 * 0.0004).sin());
    let time = |w: &World, name: &str, out: &mut Vec<Contact>, f: &mut dyn FnMut(&World, usize, &mut Vec<Contact>)| {
        let mut best = f64::MAX;
        for _ in 0..3 {
            let t = Instant::now();
            for i in 0..steps {
                f(w, i, out);
            }
            best = best.min(t.elapsed().as_secs_f64() / steps as f64);
        }
        println!("{name}: {:.0} ns", best * 1e9);
    };
    let mut touches = 0;
    let mut all = |w: &World, i: usize, out: &mut Vec<Contact>| {
        let c = pose(i);
        if w.near_anything(c, 0.2) {
            for (o, r) in &spheres {
                out.clear();
                w.sphere_contacts(c + *o, *r, out);
                touches += out.len();
            }
        }
    };
    time(&w, "near geometry, 14 spheres + near_anything, 500k mesh", &mut out, &mut all);
    let mut touch = |w: &World, i: usize, out: &mut Vec<Contact>| {
        let mut c = pose(i);
        c.y = 0.015;
        if w.near_anything(c, 0.2) {
            for (o, r) in &spheres {
                out.clear();
                w.sphere_contacts(c + *o, *r, out);
                touches += out.len();
            }
        }
    };
    time(&w, "scraping over the ground, 14 spheres + near_anything, 500k mesh", &mut out, &mut touch);
    // the way am-vehicle asks: every fourth step the craft and each of its parts, in between a wide look for ground effect
    let mut vehicle = |w: &World, i: usize, out: &mut Vec<Contact>| {
        let mut c = pose(i);
        c.y = 0.03;
        if i % 4 == 0 && w.near_anything(c, 0.17) {
            for (o, r) in &spheres {
                touches += w.near_anything(c + *o, *r + 0.015) as usize;
            }
        }
        touches += w.near_anything(c, 1.4) as usize;
        for (o, r) in &spheres {
            out.clear();
            w.sphere_contacts(c + *o, *r, out);
            touches += out.len();
        }
    };
    time(&w, "vehicle pattern over the ground, 500k mesh", &mut out, &mut vehicle);
    let h = hills(1025, 1025, 600.0, 600.0, 4.0);
    w.set_heightfield(&h, &[], 1025, 1025, -300.0, -300.0, 600.0, 600.0);
    let mut hill = |w: &World, i: usize, out: &mut Vec<Contact>| {
        let c = vec3(200.0, 0.0, -100.0 + i as f64 * 0.005);
        let c = vec3(c.x, w.ground_height(c.x, c.z).unwrap() + 0.03, c.z);
        if w.near_anything(c, 0.2) {
            for (o, r) in &spheres {
                out.clear();
                w.sphere_contacts(c + *o, *r, out);
                touches += out.len();
            }
        }
    };
    time(&w, "sliding on 1025 terrain, 14 spheres + near_anything", &mut out, &mut hill);
    let mut fly = |w: &World, i: usize, _: &mut Vec<Contact>| {
        let c = vec3(-100.0 + i as f64 * 0.004, 20.0, (i as f64 * 0.0005).sin() * 60.0);
        touches += w.near_anything(c, 0.2) as usize;
    };
    time(&w, "open air, near_anything only, terrain + mesh", &mut out, &mut fly);
    let mut rng = Rng::new(3, 3);
    let rays: Vec<(Vec3, Vec3)> = (0..steps).map(|_| (vec3(rng.range(-140.0, 140.0), rng.range(0.5, 15.0), rng.range(-140.0, 140.0)), direction(&mut rng))).collect();
    let mut hits = 0;
    let mut ray = |w: &World, i: usize, _: &mut Vec<Contact>| hits += w.raycast(rays[i].0, rays[i].1, 500.0).is_some() as usize;
    time(&w, "incoherent ray, terrain + mesh", &mut out, &mut ray);
    let bare = build(&s);
    time(&bare, "incoherent ray, mesh only", &mut out, &mut ray);
    println!("({touches} contacts, {hits} ray hits)");
}

#[test]
#[ignore]
fn bake() {
    let mut w = build(&town(100_000));
    w.set_heightfield(&vec![-0.05; 257 * 257], &[], 257, 257, -200.0, -200.0, 400.0, 400.0);
    let mut sky = [[0.0f32; 3]; 9];
    sky[0] = [3.0, 3.3, 4.0];
    let l = BakeLights { sun_dir: vec3(0.4, 0.7, 0.3).normalized(), sun_color: [10.0, 9.5, 9.0], sky_sh: sky, points: vec![] };
    let dims = [40u32, 12, 40];
    let n = 40 * 12 * 40;
    // one slab in the middle stands for the whole volume
    let count = n / 8;
    let mut out = vec![0.0; count * 12];
    let t = Instant::now();
    bake_probes(&w, &l, [-39.0, 0.3, -39.0], [2.0, 1.5, 2.0], dims, 128, 2, n / 2 - count / 2, count, &mut out);
    let s = t.elapsed().as_secs_f64() * 8.0;
    println!("bake 40x12x40 x 128 rays x 2 bounces: {s:.1} s on one thread, {:.1} s on four", s / 4.0);
}

/// Relative RMS error of irradiance against a 4096 ray reference (32768 where it is noisy), in a town street and in a hall with small windows.
#[test]
#[ignore]
fn noise() {
    let mut sky = [[0.0f32; 3]; 9];
    sky[0] = [3.0, 3.3, 4.0];
    sky[1] = [0.8, 0.9, 1.3];
    let l = BakeLights { sun_dir: vec3(0.4, 0.7, 0.3).normalized(), sun_color: [10.0, 9.5, 9.0], sky_sh: sky, points: vec![] };
    let street = build(&town(100_000));
    let mut s = Soup::new();
    s.cuboid(vec3(-10.0, 0.0, -10.0), vec3(10.0, 6.0, 10.0), true);
    // south wall replaced by posts: five openings of 1.5 m
    s.idx.drain(6..12);
    for i in 0..6 {
        let x0 = -10.0 + i as f64 * 3.7;
        s.cuboid(vec3(10.0, 0.0, x0), vec3(10.2, 6.0, x0 + 2.2), false);
    }
    s.cuboid(vec3(10.0, 0.0, -10.0), vec3(10.2, 1.0, 10.0), false);
    s.cuboid(vec3(10.0, 3.0, -10.0), vec3(10.2, 6.0, 10.0), false);
    let hall = build(&s);
    for (name, w, min, cell) in [("street", &street, [-9.0f32, 0.4, -9.0], [2.0f32, 1.5, 2.0]), ("hall", &hall, [-9.0, 0.5, -9.0], [2.0, 1.2, 2.0])] {
        let dims = [10u32, 4, 10];
        let bake = |rays: u32, bounces: u32| {
            let mut o = vec![0.0; 400 * 12];
            bake_probes(w, &l, min, cell, dims, rays, bounces, 0, 400, &mut o);
            o
        };
        let reference = bake(4096, 4);
        for (rays, bounces, fix) in [(64, 2, false), (128, 2, false), (128, 2, true), (256, 2, false), (256, 2, true), (512, 3, true)] {
            let t = Instant::now();
            let mut o = bake(rays, bounces);
            let ms = t.elapsed().as_secs_f64() * 1e3;
            if fix {
                fix_invalid(dims, &mut o);
            }
            let (mut e, mut m, mut n, mut mean, mut rel) = (0.0f64, 0.0f64, 0.0, 0.0, 0.0);
            let tiny = 1e-3 * reference.chunks(4).fold(0.0f32, |a, b| a.max(b[0])) as f64;
            for (a, b) in o.chunks(4).zip(reference.chunks(4)).filter(|(_, b)| b[0] >= 0.0) {
                for d in [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0], [0.0, -1.0, 0.0]] {
                    let v = |p: &[f32]| (p[0] + p[1] * d[0] + p[2] * d[1] + p[3] * d[2]) as f64;
                    e += (v(a) - v(b)).powi(2);
                    m += v(b).powi(2);
                    if b[0] as f64 > tiny {
                        let r = (v(a) - v(b)) / b[0] as f64;
                        mean += r;
                        rel += r * r;
                    }
                    n += 1.0;
                }
            }
            println!("{name} {rays} rays {bounces} bounces{}, {ms:.0} ms: rms error {:.1} %, relative rms {:.1} %, relative bias {:.1} % (rms value {:.2})", if fix { " + fix_invalid" } else { "" }, (e / m).sqrt() * 100.0, (rel / n).sqrt() * 100.0, mean / n * 100.0, (m / n).sqrt());
        }
    }
}
