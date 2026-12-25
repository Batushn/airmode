mod common;
use am_core::*;
use am_world::*;
use common::*;
use core::f64::consts::PI;

const NO_SKY: [[f32; 3]; 9] = [[0.0; 3]; 9];
fn white_sky() -> [[f32; 3]; 9] {
    let mut s = NO_SKY;
    s[0] = [1.0 / 0.282_094_8; 3];
    s
}
fn lights(sky_sh: [[f32; 3]; 9]) -> BakeLights {
    BakeLights { sun_dir: Vec3::Y, sun_color: [0.0; 3], sky_sh, points: vec![] }
}
/// One probe at `p`: [L0, L1x, L1y, L1z] of the red channel.
/// Red channel of a single probe. Its cell is small, so that it holds the light at its place and not what surfaces around it need.
fn probe(w: &World, l: &BakeLights, p: Vec3, rays: u32, bounces: u32) -> [f32; 4] {
    let mut out = [0.0; 12];
    bake_probes(w, l, p.to_f32(), [0.1; 3], [1, 1, 1], rays, bounces, 0, 1, &mut out);
    [out[0], out[1], out[2], out[3]]
}
fn eval(p: [f32; 4], n: Vec3) -> f64 {
    p[0] as f64 + p[1] as f64 * n.x + p[2] as f64 * n.y + p[3] as f64 * n.z
}
fn ground(material: u8, half: f64) -> World {
    let mut w = World::new();
    w.set_heightfield(&[0.0; 9], &[material; 9], 3, 3, -half as f32, -half as f32, 2.0 * half as f32, 2.0 * half as f32);
    w.commit();
    w
}

/// irradiance(n) / pi by midpoint integration over the sphere.
fn integrate(l: impl Fn(Vec3) -> f64, n: Vec3) -> f64 {
    let (nt, np) = (400, 800);
    let mut e = 0.0;
    for i in 0..nt {
        let y = 1.0 - (i as f64 + 0.5) * 2.0 / nt as f64;
        let r = (1.0 - y * y).sqrt();
        for j in 0..np {
            let a = (j as f64 + 0.5) * 2.0 * PI / np as f64;
            let w = vec3(r * a.cos(), y, r * a.sin());
            e += l(w) * w.dot(n).max(0.0);
        }
    }
    e * 4.0 * PI / (nt * np) as f64 / PI
}

#[test]
fn uniform_white_sky_is_exactly_one() {
    let w = World::new();
    let mut rng = Rng::new(1, 1);
    for rays in [16, 64, 128, 333] {
        let p = probe(&w, &lights(white_sky()), Vec3::ZERO, rays, 2);
        for _ in 0..50 {
            let e = eval(p, direction(&mut rng));
            assert!((e - 1.0).abs() < 1e-5, "{e}");
        }
    }
}

#[test]
fn convolution_constants_match_numerical_integration() {
    let w = World::new();
    let mut rng = Rng::new(2, 1);
    // a sky with constant and linear bands is represented without loss
    let (a, b) = (0.9, vec3(0.3, 0.5, -0.2));
    let mut sky = NO_SKY;
    let k = 0.488_602_5;
    for c in 0..3 {
        sky[0][c] = (a / 0.282_094_8) as f32;
        (sky[1][c], sky[2][c], sky[3][c]) = ((b.y / k) as f32, (b.z / k) as f32, (b.x / k) as f32);
    }
    let p = probe(&w, &lights(sky), Vec3::ZERO, 256, 1);
    for _ in 0..12 {
        let n = direction(&mut rng);
        let want = integrate(|d| a + b.dot(d), n);
        assert!((want - (a + b.dot(n) * 2.0 / 3.0)).abs() < 1e-4);
        assert!((eval(p, n) - want).abs() < 0.004, "{} expected {want}", eval(p, n));
    }
    // quadratic band: same numbers as three.js in every direction, up to what L1 cannot hold
    let mut sky = white_sky();
    for (i, c) in sky.iter_mut().enumerate().skip(1) {
        *c = [[0.4, -0.3, 0.2, 0.35, -0.25, 0.15, 0.3, -0.2][i - 1]; 3];
    }
    let radiance = |d: Vec3| {
        let b = [
            0.282095, 0.488603 * d.y, 0.488603 * d.z, 0.488603 * d.x, 1.092548 * d.x * d.y, 1.092548 * d.y * d.z, 0.315392 * (3.0 * d.z * d.z - 1.0), 1.092548 * d.x * d.z,
            0.546274 * (d.x * d.x - d.y * d.y),
        ];
        b.iter().zip(&sky).map(|(b, s)| b * s[0] as f64).sum::<f64>().max(0.0)
    };
    let p = probe(&w, &lights(sky), Vec3::ZERO, 1024, 1);
    // least squares fit of the numerical irradiance with (1, n)
    let (mut l0, mut l1, m) = (0.0, Vec3::ZERO, 200);
    for i in 0..m {
        let y = 1.0 - (2 * i + 1) as f64 / m as f64;
        let (s, c) = (i as f64 * 2.399_963_2).sin_cos();
        let n = vec3((1.0 - y * y).sqrt() * c, y, (1.0 - y * y).sqrt() * s);
        let e = integrate(radiance, n);
        l0 += e / m as f64;
        l1 += n * (3.0 * e / m as f64);
    }
    for (got, want) in p.iter().zip([l0, l1.x, l1.y, l1.z]) {
        assert!((*got as f64 - want).abs() < 0.006, "{p:?} expected {l0} {l1:?}");
    }
}

#[test]
fn half_dark_sphere_has_the_right_gradient() {
    // white sky above, a nearly black plane below that reflects its albedo
    for m in [mat::RUBBER, mat::CONCRETE, mat::WHITE] {
        let w = ground(m, 4000.0);
        let rho = MATERIALS[m as usize].albedo[0] as f64;
        let p = probe(&w, &lights(white_sky()), vec3(0.0, 2.0, 0.0), 2048, 1);
        assert!((p[0] as f64 - (1.0 + rho) / 2.0).abs() < 0.004, "{p:?}");
        assert!((p[2] as f64 - (1.0 - rho) / 2.0).abs() < 0.006, "{p:?}");
        assert!(p[1].abs() < 0.01 && p[3].abs() < 0.01);
        for n in [Vec3::Y, Vec3::X, -Vec3::Y, vec3(0.6, 0.8, 0.0)] {
            let want = integrate(|d| if d.y > 0.0 { 1.0 } else { rho }, n);
            assert!((eval(p, n) - want).abs() < 0.012, "{} expected {want}", eval(p, n));
        }
    }
}

#[test]
fn sun_reaches_a_probe_only_through_bounces() {
    let w = ground(mat::SAND, 4000.0);
    let sun = vec3(0.3, 0.8, 0.2).normalized();
    let l = BakeLights { sun_dir: sun, sun_color: [5.0, 4.0, 3.0], sky_sh: NO_SKY, points: vec![] };
    let mut out = [0.0; 12];
    bake_probes(&w, &l, [0.0, 2.0, 0.0], [1.0; 3], [1, 1, 1], 256, 2, 0, 1, &mut out);
    for c in 0..3 {
        let up = MATERIALS[mat::SAND as usize].albedo[c] as f64 * l.sun_color[c] as f64 * sun.y / PI;
        assert!((out[c * 4] as f64 - up / 2.0).abs() < 0.01 * up && (out[c * 4 + 2] as f64 + up / 2.0).abs() < 0.015 * up, "{out:?} expected {up}");
    }
    assert_eq!(probe(&World::new(), &l, Vec3::ZERO, 64, 2), [0.0; 4]);
}

fn windowed(d: f64, range: f64) -> f64 {
    (1.0 - (d / range).powi(4)).powi(2) / (d * d)
}

#[test]
fn furnace_integrating_sphere() {
    // Inside a white sphere every point sees every other one equally, so light from the centre gives the same radiance everywhere:
    // rho / (1 - rho) * E / pi.
    let r = 3.0;
    let mut s = Soup::new();
    s.cavity(vec3(1.0, 2.0, 3.0), r, 4);
    let mut w = World::new();
    w.add_triangles(&s.verts, &s.idx, mat::WHITE);
    w.commit();
    let rho = MATERIALS[mat::WHITE as usize].albedo[0] as f64;
    let l = BakeLights { points: vec![[1.0, 2.0, 3.0, 10.0, 10.0, 10.0, -50.0]], ..lights(NO_SKY) };
    let want = rho / (1.0 - rho) * 10.0 * windowed(r, 50.0) / PI;
    for bounces in [1, 2, 3] {
        for p in [vec3(1.0, 2.0, 3.0), vec3(2.2, 0.8, 3.5), vec3(-0.8, 2.0, 1.9)] {
            let g = probe(&w, &l, p, 256, bounces);
            assert!((g[0] as f64 / want - 1.0).abs() < 0.01 && g[1..].iter().all(|v| v.abs() < 0.02 * want as f32), "{g:?} expected {want}");
        }
    }
}

#[test]
fn furnace_closed_white_box_matches_radiosity() {
    // Reference: radiosity on small patches, solved to convergence. No shared code with the path tracer.
    let (size, lamp, power, range) = (vec3(4.0, 3.0, 5.0), vec3(1.2, 2.1, 3.0), 7.0, 60.0);
    let rho = MATERIALS[mat::WHITE as usize].albedo[0] as f64;
    let m = 16;
    let mut patches: Vec<(Vec3, Vec3, f64)> = vec![];
    let comp = [size.x, size.y, size.z];
    for axis in 0..3 {
        let (u, v) = ((axis + 1) % 3, (axis + 2) % 3);
        for side in 0..2 {
            for i in 0..m * m {
                let mut p = [0.0; 3];
                p[axis] = side as f64 * comp[axis];
                p[u] = ((i % m) as f64 + 0.5) / m as f64 * comp[u];
                p[v] = ((i / m) as f64 + 0.5) / m as f64 * comp[v];
                let mut n = [0.0; 3];
                n[axis] = 1.0 - 2.0 * side as f64;
                patches.push((vec3(p[0], p[1], p[2]), vec3(n[0], n[1], n[2]), comp[u] * comp[v] / (m * m) as f64));
            }
        }
    }
    let direct: Vec<f64> = patches.iter().map(|(p, n, _)| { let v = lamp - *p; power * windowed(v.len(), range) * n.dot(v.normalized()) / PI }).collect();
    let form = |p: Vec3, n: Vec3, (q, nq, area): (Vec3, Vec3, f64)| {
        let v = q - p;
        let d2 = v.len2();
        // disc approximation, tame for neighbouring patches
        (n.dot(v).max(0.0) * nq.dot(-v).max(0.0) / d2 * area / (PI * d2 + area)).max(0.0)
    };
    let weights: Vec<Vec<f64>> = patches
        .iter()
        .map(|(p, n, _)| {
            let r: Vec<f64> = patches.iter().map(|q| form(*p, *n, *q)).collect();
            let s: f64 = r.iter().sum();
            r.iter().map(|v| v / s).collect()
        })
        .collect();
    // radiance leaving each patch
    let mut l: Vec<f64> = direct.iter().map(|d| rho * d).collect();
    for _ in 0..80 {
        l = weights.iter().zip(&direct).map(|(w, d)| rho * (d + w.iter().zip(&l).map(|(w, l)| w * l).sum::<f64>())).collect();
    }

    let mut s = Soup::new();
    s.cuboid(Vec3::ZERO, size, true);
    let mut w = World::new();
    w.add_triangles(&s.verts, &s.idx, mat::WHITE);
    w.commit();
    let bl = BakeLights { points: vec![[lamp.x as f32, lamp.y as f32, lamp.z as f32, power as f32, power as f32, power as f32, -range as f32]], ..lights(NO_SKY) };
    for p in [vec3(2.0, 1.5, 2.5), vec3(1.0, 1.0, 1.0), vec3(3.2, 0.8, 4.0)] {
        let (mut l0, mut l1) = (0.0, Vec3::ZERO);
        for ((q, n, area), l) in patches.iter().zip(&l) {
            let v = *q - p;
            let sa = area * n.dot(-v.normalized()) / v.len2() / (4.0 * PI);
            l0 += l * sa;
            l1 += v.normalized() * (2.0 * l * sa);
        }
        let g = probe(&w, &bl, p, 8192, 4);
        println!("box furnace at {p:?}: {g:?} expected {l0:.4} {:.4} {:.4} {:.4}", l1.x, l1.y, l1.z);
        assert!((g[0] as f64 / l0 - 1.0).abs() < 0.03, "{} expected {l0}", g[0]);
        for (a, b) in g[1..].iter().zip([l1.x, l1.y, l1.z]) {
            assert!((*a as f64 - b).abs() < 0.02 * l0);
        }
    }
}

#[test]
fn lamps_add_direct_light_with_cone_and_shadow() {
    let w = World::new();
    let lamp = |range: f32| BakeLights { points: vec![[0.0, 4.0, 0.0, 8.0, 8.0, 8.0, range]], ..lights(NO_SKY) };
    // seen from far away the four sample points of a probe hardly matter
    let mut out = [0.0; 12];
    bake_probes(&w, &lamp(20.0), [0.0; 3], [0.2; 3], [1, 1, 1], 64, 1, 0, 1, &mut out);
    let e = 8.0 * windowed(4.0, 20.0) / PI;
    assert!((out[0] as f64 - e / 4.0).abs() < 0.01 * e && (out[2] as f64 - e / 2.0).abs() < 0.01 * e, "{out:?} expected {e}");
    assert_eq!(probe(&w, &lamp(-20.0), Vec3::ZERO, 64, 1), [0.0; 4]);
    assert_eq!(probe(&w, &lamp(3.0), Vec3::ZERO, 64, 1), [0.0; 4]);
    // cone pointing away, then at the probe
    for (dy, lit) in [(1.0, false), (-1.0, true)] {
        let mut l = lamp(20.0);
        l.points.push([0.0, dy, 0.0, 0.7, 0.8, 0.0, 0.0]);
        assert_eq!(probe(&w, &l, Vec3::ZERO, 64, 1)[0] > 0.0, lit);
    }
    // a roof in between, then the same roof made of glass
    for (m, lit) in [(mat::METAL, 0.0), (mat::GLASS, 0.92)] {
        let mut s = Soup::new();
        s.quad(vec3(-5.0, 2.0, -5.0), vec3(5.0, 2.0, -5.0), vec3(5.0, 2.0, 5.0), vec3(-5.0, 2.0, 5.0));
        let mut w = World::new();
        w.add_triangles(&s.verts, &s.idx, m);
        w.commit();
        let g = probe(&w, &lamp(20.0), Vec3::ZERO, 64, 1);
        assert!((g[0] as f64 - lit * e / 4.0).abs() < 0.05 * e, "{g:?}");
    }
    // many lamps: picking a few per hit must not change the mean
    let w = ground(mat::CONCRETE, 100.0);
    let mut many = lamp(-30.0);
    let one = probe(&w, &many, vec3(1.0, 2.0, 0.0), 2048, 1)[0];
    many.points = vec![[0.0, 4.0, 0.0, 0.8, 0.8, 0.8, -30.0]; 10];
    let ten = probe(&w, &many, vec3(1.0, 2.0, 0.0), 2048, 1)[0];
    assert!((ten / one - 1.0).abs() < 0.02, "{ten} expected {one}");
}

/// Grid over a scene, baked and completed. Returns (raw, fixed).
fn volume(w: &World, l: &BakeLights, min: [f32; 3], cell: f32, dims: [u32; 3], rays: u32) -> (Vec<f32>, Vec<f32>) {
    let n = (dims[0] * dims[1] * dims[2]) as usize;
    let mut raw = vec![0.0; n * 12];
    bake_probes(w, l, min, [cell; 3], dims, rays, 2, 0, n, &mut raw);
    let mut fixed = raw.clone();
    fix_invalid(dims, &mut fixed);
    (raw, fixed)
}

#[test]
fn probes_in_walls_neither_leak_nor_go_black() {
    // A dark hall inside a solid shell 1.2 m thick, daylight outside. The grid has one or two layers of probes inside the walls.
    let mut s = Soup::new();
    s.cuboid(vec3(-6.0, 0.0, -6.0), vec3(6.0, 6.0, 6.0), false);
    s.cuboid(vec3(-4.8, 1.2, -4.8), vec3(4.8, 4.8, 4.8), true);
    let mut w = ground(mat::GRASS, 200.0);
    w.add_triangles(&s.verts, &s.idx, mat::CONCRETE);
    w.commit();
    let dims = [21u32, 11, 21];
    let (min, cell) = ([-10.0, -1.0, -10.0], 1.0);
    let (raw, fixed) = volume(&w, &lights(white_sky()), min, cell, dims, 128);
    let index = |x: usize, y: usize, z: usize| x + 21 * (y + 11 * z);
    let get = |d: &[f32], i: usize| [d[i * 12], d[i * 12 + 1], d[i * 12 + 2], d[i * 12 + 3]];
    let mut marked = 0;
    for z in 0..21 {
        for y in 0..11 {
            for x in 0..21 {
                let p = vec3(x as f64 - 10.0, y as f64 - 1.0, z as f64 - 10.0);
                let l0 = raw[index(x, y, z) * 12];
                let far = |lo: f64, hi: f64| p.x.abs().max(p.z.abs()) < hi && p.y > lo && p.y < 6.0 - lo;
                // more than a cell from any surface there is nothing to say, closer than that the surfaces themselves are asked
                let hidden = p.y < -0.5 && p.x.abs().max(p.z.abs()) < 4.0;
                assert!(l0 == -1.0 || l0 >= 0.0 && !hidden, "{p:?}: {l0}");
                marked += (l0 == -1.0) as u32;
                let f = get(&fixed, index(x, y, z));
                assert!(f.iter().all(|v| v.is_finite()) && f[0] >= 0.0);
                if far(1.3, 4.7) {
                    assert!(f[0] < 1e-3, "light inside the closed hall at {p:?}: {f:?}");
                }
            }
        }
    }
    println!("{marked} of {} probes inside geometry", 21 * 11 * 21);
    // what the renderer reads on both faces of the wall at x = 4.8 .. 6, y = 3, z = 0: trilinear between the probe layers
    let sample = |x: f64, n: Vec3| {
        let g = x + 10.0;
        let (i, k) = (g as usize, g.fract());
        let (a, b) = (get(&fixed, index(i, 4, 10)), get(&fixed, index(i + 1, 4, 10)));
        curve(core::array::from_fn(|j| a[j] * (1.0 - k as f32) + b[j] * k as f32), n)
    };
    let (outside, inside) = (sample(6.0, Vec3::X), sample(4.8, -Vec3::X));
    let open = curve(get(&fixed, index(17, 4, 10)), Vec3::X);
    println!("wall: outside face {outside:.3} (free probe {open:.3}), inside face {inside:.3}");
    assert!(outside > 0.85 * open && inside < 0.05 * open);
    // the ground plane under the open sky, probes at y = -1 are filled in
    let g = curve(get(&fixed, index(1, 0, 1)), Vec3::Y);
    assert!(g > 0.9, "{g}");
}

#[test]
fn fix_invalid_handles_degenerate_grids() {
    let mut none = vec![-1.0f32; 8 * 12];
    fix_invalid([2, 2, 2], &mut none);
    assert!(none.iter().all(|v| *v == 0.0));
    let mut one = vec![-1.0f32; 5 * 12];
    one[..12].copy_from_slice(&[1.0, 0.5, 0.0, 0.0, 2.0, 0.0, 0.0, 0.0, 3.0, 9.0, 0.0, 0.0]);
    one[24] = f32::NAN;
    fix_invalid([5, 1, 1], &mut one);
    for p in one.chunks(12) {
        assert!((p[0] - 1.0).abs() < 1.0 && (p[4] - 2.0).abs() < 0.1 && p[9].abs() <= 2.0 * p[8] + 1e-3, "{one:?}");
    }
    fix_invalid([100, 100, 100], &mut one);
    fix_invalid([0, 1, 1], &mut []);
    // a spike is cut to the level of its surroundings
    let mut spike = vec![0.0f32; 27 * 12];
    spike.chunks_mut(4).for_each(|c| c[0] = 1.0);
    spike[13 * 12 + 4] = 500.0;
    fix_invalid([3, 3, 3], &mut spike);
    assert!(spike[13 * 12 + 4] < 4.0);
}

#[test]
fn smoothing_takes_noise_and_leaves_walls() {
    const N: usize = 14;
    for (noise, wall) in [(0.12, 1.0), (0.12, 4.0), (0.01, 1.4)] {
        let mut rng = Rng::new(31, 1);
        // two rooms side by side, the second one `wall` times as bright
        let truth = |i: usize| if i % N < N / 2 { 1.0 } else { wall };
        let mut o = vec![0.0f32; N * N * N * 12];
        for (i, p) in o.chunks_mut(12).enumerate() {
            let e = 1.0 + noise * rng.normal();
            for c in p.chunks_mut(4) {
                c.copy_from_slice(&[truth(i) * e, truth(i) * noise * rng.normal(), 0.3 * truth(i), 0.0].map(|v| v as f32));
            }
        }
        fix_invalid([N as u32; 3], &mut o);
        // inside a room, and next to the wall
        let (mut left, mut count, mut bleed) = (0.0, 0.0, 0.0);
        for (i, p) in o.chunks(12).enumerate() {
            let at = [i % N, i / N % N, i / N / N];
            let off = p[0] as f64 / truth(i) - 1.0;
            if at.iter().all(|v| (1..N - 1).contains(v)) && !(5..9).contains(&at[0]) {
                left += off * off;
                count += 1.0;
            }
            if at[0] == N / 2 - 1 {
                bleed += off / (N * N) as f64;
            }
        }
        let left = f64::sqrt(left / count);
        println!("noise {noise}, wall 1:{wall}: {left:.4} left, {bleed:.4} over the wall");
        assert!(left < 0.45 * noise && bleed.abs() < 0.03);
    }
}

#[test]
fn baking_is_deterministic_and_independent_of_chunks() {
    let mut rng = Rng::new(9, 1);
    let s = random_soup(&mut rng, 200, 4.0);
    let mut w = ground(mat::DIRT, 50.0);
    w.add_triangles(&s.verts, &s.idx, mat::BRICK);
    w.commit();
    let l = BakeLights { sun_dir: vec3(1.0, 2.0, 0.5).normalized(), sun_color: [3.0; 3], sky_sh: white_sky(), points: vec![[0.0, 2.0, 0.0, 5.0, 1.0, 1.0, 9.0]] };
    let dims = [5u32, 4, 6];
    let bake = |first: usize, count: usize| {
        let mut o = vec![0.0; count * 12];
        bake_probes(&w, &l, [-4.0, 0.3, -4.0], [1.7, 1.1, 1.5], dims, 32, 2, first, count, &mut o);
        o
    };
    let all = bake(0, 120);
    let parts: Vec<f32> = [bake(0, 50), bake(50, 7), bake(57, 63)].concat();
    assert_eq!(all, parts);
    assert!(bake(118, 5)[24..].iter().all(|v| *v == 0.0));
}

/// A path tracer that shares nothing with the crate: loops over all triangles, cosine sampling around an arbitrary frame, next event
/// estimation for sun and lamp, Russian roulette instead of a bounce limit. Returns mean radiance and 2 * mean(radiance * direction).
struct Reference<'a> {
    tris: Vec<([Vec3; 3], u8)>,
    sky: &'a dyn Fn(Vec3) -> f64,
    sun: (Vec3, f64),
    lamp: (Vec3, f64, f64),
}
impl Reference<'_> {
    fn hit(&self, o: Vec3, d: Vec3) -> Option<(f64, Vec3, u8)> {
        self.tris.iter().filter_map(|(t, m)| ray_tri(o, d, *t).filter(|t| *t > 1e-6).map(|k| (k, (t[1] - t[0]).cross(t[2] - t[0]).normalized(), *m))).min_by(|a, b| a.0.total_cmp(&b.0))
    }
    fn free(&self, o: Vec3, d: Vec3, dist: f64) -> f64 {
        (!self.tris.iter().any(|(t, _)| ray_tri(o, d, *t).is_some_and(|k| k > 1e-6 && k < dist))) as u32 as f64
    }
    fn radiance(&self, mut o: Vec3, mut d: Vec3, rng: &mut Rng) -> f64 {
        let (mut sum, mut left) = (0.0, 1.0);
        loop {
            let Some((t, n, m)) = self.hit(o, d) else { return sum + left * (self.sky)(d) };
            let n = if n.dot(d) > 0.0 { -n } else { n };
            o = o + d * t + n * 1e-5;
            let rho = MATERIALS[m as usize].albedo[0] as f64;
            left *= rho;
            let cos = n.dot(self.sun.0).max(0.0);
            if cos > 0.0 && self.sun.1 > 0.0 {
                sum += left * self.sun.1 * cos / PI * self.free(o, self.sun.0, 1e9);
            }
            let v = self.lamp.0 - o;
            let (l, cos) = (v.len(), n.dot(v.normalized()).max(0.0));
            if cos > 0.0 && l < self.lamp.2 {
                sum += left * self.lamp.1 * windowed(l, self.lamp.2) * cos / PI * self.free(o, v.normalized(), l);
            }
            // half of the paths go on, with twice the weight
            if left < 0.3 {
                if rng.f64() < 0.5 {
                    return sum;
                }
                left *= 2.0;
            }
            // a uniform direction on the sphere that touches the surface from outside gives the cosine distribution
            d = (n + direction(rng)).normalized();
        }
    }
    fn probe(&self, p: Vec3, paths: usize, rng: &mut Rng) -> [f64; 4] {
        let mut r = [0.0; 4];
        for _ in 0..paths {
            let d = direction(rng);
            let l = self.radiance(p, d, rng) / paths as f64;
            for (r, k) in r.iter_mut().zip([1.0, 2.0 * d.x, 2.0 * d.y, 2.0 * d.z]) {
                *r += l * k;
            }
        }
        r
    }
}

#[test]
fn matches_an_independent_path_tracer() {
    // a hall with a big door and a roof hatch, a pillar, a crate, a yard with a wall outside
    let mut parts: Vec<(Soup, u8)> = vec![];
    let mut slab = |lo: Vec3, hi: Vec3, m: u8| {
        let mut s = Soup::new();
        s.cuboid(lo, hi, false);
        parts.push((s, m));
    };
    slab(vec3(-15.0, -0.5, -15.0), vec3(15.0, 0.0, 15.0), mat::CONCRETE);
    slab(vec3(-4.3, 0.0, -5.0), vec3(-4.0, 4.0, 5.0), mat::WHITE);
    slab(vec3(4.0, 0.0, -5.0), vec3(4.3, 4.0, 5.0), mat::BRICK);
    slab(vec3(-4.3, 0.0, 5.0), vec3(4.3, 4.0, 5.3), mat::WHITE);
    slab(vec3(-4.3, 0.0, -5.3), vec3(-1.5, 4.0, -5.0), mat::WOOD);
    slab(vec3(1.5, 0.0, -5.3), vec3(4.3, 4.0, -5.0), mat::WOOD);
    slab(vec3(-4.3, 4.0, -5.3), vec3(4.3, 4.2, 1.0), mat::WHITE);
    slab(vec3(-4.3, 4.0, 3.0), vec3(4.3, 4.2, 5.3), mat::METAL);
    slab(vec3(1.0, 0.0, -1.0), vec3(1.6, 4.0, -0.4), mat::SNOW);
    slab(vec3(-3.0, 0.0, 2.0), vec3(-1.5, 1.2, 3.5), mat::FOAM);
    slab(vec3(-6.0, 0.0, -11.0), vec3(6.0, 3.0, -10.7), mat::SNOW);
    let mut w = World::new();
    let mut tris = vec![];
    for (s, m) in &parts {
        w.add_triangles(&s.verts, &s.idx, *m);
        tris.extend(s.tris().into_iter().map(|t| (t, *m)));
    }
    w.commit();
    let sun = vec3(0.35, 0.8, -0.45).normalized();
    let sky = |d: Vec3| 1.0 + 0.35 * d.y + 0.2 * d.x;
    let mut sh = NO_SKY;
    let k = 0.488_602_5;
    sh[0] = [(1.0 / 0.282_094_8) as f32; 3];
    sh[1] = [(0.35 / k) as f32; 3];
    sh[3] = [(0.2 / k) as f32; 3];
    let lamp = (vec3(-2.5, 3.2, -2.0), 4.0, 12.0);
    let reference = Reference { tris, sky: &sky, sun: (sun, 9.0), lamp };
    let l = BakeLights {
        sun_dir: sun,
        sun_color: [9.0; 3],
        sky_sh: sh,
        points: vec![[lamp.0.x as f32, lamp.0.y as f32, lamp.0.z as f32, lamp.1 as f32, lamp.1 as f32, lamp.1 as f32, -lamp.2 as f32]],
    };
    let mut rng = Rng::new(21, 1);
    let mut worst = [0.0f64; 5];
    for p in [vec3(0.0, 1.5, 0.0), vec3(-3.0, 2.8, -4.0), vec3(3.0, 0.8, 4.0), vec3(-1.0, 1.0, 1.0), vec3(0.0, 1.5, -8.0), vec3(8.0, 2.0, 0.0), vec3(0.0, 9.0, 0.0)] {
        let want = reference.probe(p, 60_000, &mut rng);
        for bounces in [1, 2, 3, 4] {
            let mut out = [0.0; 12];
            // small cells: this is about the light, not about walls between probes
            bake_probes(&w, &l, p.to_f32(), [0.1; 3], [1, 1, 1], 2048, bounces, 0, 1, &mut out);
            let off = (0..4).map(|i| (out[i] as f64 - want[i]).abs() / want[0]).fold(0.0, f64::max);
            worst[bounces as usize] = worst[bounces as usize].max(off);
            if bounces == 2 || bounces == 4 {
                println!("{p:?}, {bounces} bounces: {:.3} {:.3} {:.3} {:.3} expected {:.3} {:.3} {:.3} {:.3}", out[0], out[1], out[2], out[3], want[0], want[1], want[2], want[3]);
            }
        }
    }
    println!("largest error relative to L0 with 1..4 bounces: {:.3?}", &worst[1..]);
    assert!(worst[2] < 0.15 && worst[3] < 0.09 && worst[4] < 0.06);
}

#[test]
fn reflection_never_creates_light() {
    // Everything in a white furnace: no surface is brighter than the sky, whatever the scene and the number of bounces.
    let mut rng = Rng::new(22, 1);
    for (m, n) in [(mat::SNOW, 300), (mat::WHITE, 60)] {
        let s = random_soup(&mut rng, n, 4.0);
        let mut w = ground(m, 60.0);
        w.add_triangles(&s.verts, &s.idx, m);
        w.commit();
        for bounces in 1..=4 {
            let dims = [6u32, 4, 6];
            let mut o = vec![0.0; 144 * 12];
            bake_probes(&w, &lights(white_sky()), [-4.0, 0.4, -4.0], [1.6; 3], dims, 128, bounces, 0, 144, &mut o);
            fix_invalid(dims, &mut o);
            let top = o.chunks(4).map(|c| c[0]).fold(0.0f32, f32::max);
            assert!(top <= 1.02, "{top} with {bounces} bounces");
        }
    }
}

/// What the renderer shows at `p` seen from `eye` (`amProbeAt` and `amProbeEval` in src/render/glsl.ts): a step along the normal and one
/// towards the camera, trilinear, then a curve that has the mean and the direction of the four numbers and stays above zero.
fn rendered(d: &[f32], min: Vec3, cell: f64, dims: [u32; 3], p: Vec3, n: Vec3, eye: Vec3) -> f64 {
    let q = (p + (n * 0.45 + (eye - p).normalized() * 0.3) * cell - min) / cell;
    let (mut from, mut part) = ([0usize; 3], [0.0; 3]);
    for (a, v) in [q.x, q.y, q.z].into_iter().enumerate() {
        let v = v.clamp(0.0, dims[a] as f64 - 1.0);
        from[a] = (v as usize).min(dims[a] as usize - 2);
        part[a] = v - from[a] as f64;
    }
    let mut o = [0.0f32; 4];
    for c in 0..8 {
        let at: [usize; 3] = core::array::from_fn(|a| from[a] + (c >> a & 1));
        let w: f64 = (0..3).map(|a| if c >> a & 1 == 1 { part[a] } else { 1.0 - part[a] }).product();
        let k = at[0] + dims[0] as usize * (at[1] + dims[1] as usize * at[2]);
        for j in 0..4 {
            o[j] += (w * d[k * 12 + j] as f64) as f32;
        }
    }
    curve(o, n)
}
fn curve(o: [f32; 4], n: Vec3) -> f64 {
    let (l0, l1) = (o[0].max(0.0) as f64, vec3(o[1] as f64, o[2] as f64, o[3] as f64));
    let k = (l1.len() * 0.5 / l0.max(1e-6)).min(1.0);
    let q = 0.5 + 0.5 * l1.dot(n) / l1.len().max(1e-6);
    l0 * ((1.0 - k) / (1.0 + k) + 4.0 * k * q.powf(1.0 + 2.0 * k))
}

#[test]
fn thin_walls_keep_the_light_out() {
    // whoop room, 6 x 3 x 6 m, walls 10 cm, one window, bright day outside
    let (h, t) = (3.0, 0.1);
    let mut s = Soup::new();
    for (lo, hi) in [
        (vec3(-h - t, 0.0, -h - t), vec3(-h, h, h + t)),
        (vec3(-h, 0.0, -h - t), vec3(h, h, -h)),
        (vec3(-h, 0.0, h), vec3(h, h, h + t)),
        (vec3(h, 0.0, -h - t), vec3(h + t, h, -0.6)),
        (vec3(h, 0.0, 0.6), vec3(h + t, h, h + t)),
        (vec3(h, 0.0, -0.6), vec3(h + t, 1.0, 0.6)),
        (vec3(h, 2.2, -0.6), vec3(h + t, h, 0.6)),
        (vec3(-h - t, h, -h - t), vec3(h + t, h + t, h + t)),
    ] {
        s.cuboid(lo, hi, false);
    }
    let mut w = ground(mat::GRASS, 100.0);
    w.add_triangles(&s.verts, &s.idx, mat::WHITE);
    w.commit();
    let l = BakeLights { sun_dir: vec3(-0.5, 0.6, 0.35).normalized(), sun_color: [12.0; 3], sky_sh: white_sky(), points: vec![] };
    let mut rng = Rng::new(23, 1);
    let mut points: Vec<(Vec3, Vec3, bool, f64)> = vec![];
    for _ in 0..60 {
        let (u, v) = (rng.range(-0.97, 0.97) * h, rng.range(0.03, 0.97) * h);
        let c = 2.0 * v - h;
        for (p, n, inside) in [
            (vec3(-h, v, u), Vec3::X, true),
            (vec3(u, v, -h), Vec3::Z, true),
            (vec3(u, v, h), -Vec3::Z, true),
            (vec3(u, h, c), -Vec3::Y, true),
            (vec3(u, 0.0, c), Vec3::Y, true),
            (vec3(-h - t, v, u), -Vec3::X, false),
            (vec3(u, v, -h - t), -Vec3::Z, false),
            (vec3(u, h + t, c), Vec3::Y, false),
            (vec3(-h - t - 0.5 * v, 0.0, u), Vec3::Y, false),
        ] {
            let mut o = [0.0; 12];
            bake_probes(&w, &l, (p + n * 0.02).to_f32(), [0.0; 3], [1, 1, 1], 256, 3, 0, 1, &mut o);
            points.push((p, n, inside, eval([o[0], o[1], o[2], o[3]], n)));
        }
    }
    for (cell, dark, light) in [(0.4, 0.01, 0.11), (1.0, 0.015, 0.17), (2.0, 0.035, 0.3)] {
        let (mut error, mut count, mut truth) = ([0.0; 2], [0.0; 2], [0.0; 2]);
        for _ in 0..2 {
            let min = vec3(-5.0 - cell * rng.f64(), -0.3 * cell * rng.f64(), -5.0 - cell * rng.f64());
            let dims = [(10.0 / cell) as u32 + 3, (5.0 / cell) as u32 + 2, (10.0 / cell) as u32 + 3];
            let n = dims.iter().product::<u32>() as usize;
            let mut o = vec![0.0; n * 12];
            bake_probes(&w, &l, min.to_f32(), [cell as f32; 3], dims, 128, 3, 0, n, &mut o);
            fix_invalid(dims, &mut o);
            for (p, n, inside, want) in &points {
                let i = *inside as usize;
                // a pilot somewhere in the same room, or somewhere outside in front of the wall
                let eye = if *inside { vec3(rng.range(-2.5, 2.5), rng.range(0.3, 2.7), rng.range(-2.5, 2.5)) } else { *p + *n * rng.range(0.5, 8.0) + vec3(rng.normal(), 0.5, rng.normal()) * 2.0 };
                error[i] += (rendered(&o, min, cell, dims, *p, *n, eye) - want).abs();
                truth[i] += want;
                count[i] += 1.0;
            }
        }
        let (e, m) = ([error[0] / count[0], error[1] / count[1]], [truth[0] / count[0], truth[1] / count[1]]);
        println!("cells of {cell} m: inside {:.3} off by {:.3}, outside {:.3} off by {:.3}", m[1], e[1], m[0], e[0]);
        assert!(e[1] < dark && e[0] < light);
    }
}
