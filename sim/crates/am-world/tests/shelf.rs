//! An open bookshelf against the 12 cm wall of a lit room. The wall behind it was pure black in the game once: probes behind the wall had
//! a strong L1 and next to no L0, which `amProbeEval` in src/render/glsl.ts turns into black in all directions. `rendered` in bake.rs
//! evaluates the plain sum and cannot see that. This one follows the shader.
mod common;
use am_core::*;
use am_world::*;
use common::*;

/// `amProbeAt` and `amProbeEval` of src/render/glsl.ts, red channel.
fn drawn(d: &[f32], min: Vec3, cell: f64, dims: [u32; 3], p: Vec3, n: Vec3) -> f64 {
    let q = (p + n * (0.45 * cell) - min) / cell;
    let (mut from, mut part) = ([0usize; 3], [0.0; 3]);
    for (a, v) in [q.x, q.y, q.z].into_iter().enumerate() {
        let v = v.clamp(0.0, dims[a] as f64 - 1.0);
        from[a] = (v as usize).min(dims[a] as usize - 2);
        part[a] = v - from[a] as f64;
    }
    let mut o = [0.0f64; 4];
    for c in 0..8 {
        let at: [usize; 3] = core::array::from_fn(|a| from[a] + (c >> a & 1));
        let w: f64 = (0..3).map(|a| if c >> a & 1 == 1 { part[a] } else { 1.0 - part[a] }).product();
        let k = at[0] + dims[0] as usize * (at[1] + dims[1] as usize * at[2]);
        for (j, o) in o.iter_mut().enumerate() {
            *o += w * d[k * 12 + j] as f64;
        }
    }
    let l0 = o[0].max(0.0);
    let len = (o[1] * o[1] + o[2] * o[2] + o[3] * o[3]).sqrt();
    let k = (len * 0.5 / l0.max(1e-6)).min(1.0);
    let q = (0.5 + 0.5 * (o[1] * n.x + o[2] * n.y + o[3] * n.z) / len.max(1e-6)).clamp(0.0, 1.0);
    l0 * ((1.0 - k) / (1.0 + k) + 4.0 * k * q.powf(1.0 + 2.0 * k))
}

#[test]
fn the_wall_behind_a_shelf_is_lit() {
    let (h, t) = (2.4, 0.12);
    let mut s = Soup::new();
    for (lo, hi) in [
        (vec3(-h - t, 0.0, -h - t), vec3(-h, 2.6, h + t)),
        (vec3(-h, 0.0, h), vec3(h, 2.6, h + t)),
        (vec3(-h, 0.0, -h - t), vec3(h, 2.6, -h)),
        // window wall
        (vec3(h, 0.0, -h - t), vec3(h + t, 2.6, -1.2)),
        (vec3(h, 0.0, 1.2), vec3(h + t, 2.6, h + t)),
        (vec3(h, 0.0, -1.2), vec3(h + t, 0.8, 1.2)),
        (vec3(h, 2.2, -1.2), vec3(h + t, 2.6, 1.2)),
        (vec3(-h - t, 2.6, -h - t), vec3(h + t, 2.6 + t, h + t)),
    ] {
        s.cuboid(lo, hi, false);
    }
    // the shelf, without a back: x -0.8 .. 0.8, 2 m high, 32 cm deep, in front of the wall at z = h
    let (z0, z1, b) = (h - 0.32, h, 0.025);
    for i in 0..4 {
        let x = -0.8 + i as f64 * (1.6 - b) / 3.0;
        s.cuboid(vec3(x, 0.0, z0), vec3(x + b, 2.0, z1), false);
    }
    for i in 0..6 {
        let y = i as f64 * (2.0 - b) / 5.0;
        s.cuboid(vec3(-0.8, y, z0), vec3(0.8, y + b, z1), false);
    }
    let mut w = World::new();
    w.set_heightfield(&[0.0; 9], &[mat::GRASS; 9], 3, 3, -100.0, -100.0, 200.0, 200.0);
    w.add_triangles(&s.verts, &s.idx, mat::WHITE);
    w.commit();
    let mut sky = [[0.0; 3]; 9];
    sky[0] = [1.0 / 0.282_094_8; 3];
    let l = BakeLights { sun_dir: vec3(0.5, 0.6, 0.35).normalized(), sun_color: [6.0; 3], sky_sh: sky, points: vec![[0.0, 2.2, 0.0, 3.0, 3.0, 3.0, 8.0]] };

    let mut rng = Rng::new(5, 1);
    let mut points: Vec<(Vec3, f64)> = vec![];
    for i in 0..60 {
        // a compartment, or the wall just beside and above the shelf
        let p = if i < 40 { vec3(-0.8 + (rng.range(0.0, 3.0) as u32 as f64 + 0.5) * 0.525, (rng.range(0.0, 5.0) as u32 as f64 + 0.5) * 0.395, h) } else { vec3(rng.range(0.85, 1.6), rng.range(0.4, 2.3), h) };
        let mut o = [0.0; 12];
        bake_probes(&w, &l, (p - Vec3::Z * 0.02).to_f32(), [0.0; 3], [1, 1, 1], 512, 3, 0, 1, &mut o);
        points.push((p, (o[0] - o[3]) as f64));
    }
    for cell in [0.4] {
        for shift in 0..2 {
            let min = vec3(-3.4 - 0.25 * cell * shift as f64, -0.2, -3.4 - 0.25 * cell * shift as f64);
            let dims = [(7.0 / cell) as u32 + 2, (3.6 / cell) as u32 + 2, (7.0 / cell) as u32 + 2];
            let n = dims.iter().product::<u32>() as usize;
            let mut o = vec![0.0; n * 12];
            bake_probes(&w, &l, min.to_f32(), [cell as f32; 3], dims, 128, 3, 0, n, &mut o);
            fix_invalid(dims, &mut o);
            let (mut worst, mut mean, mut truth) = (f64::MAX, 0.0, 0.0);
            for (p, want) in &points {
                let got = drawn(&o, min, cell, dims, *p, -Vec3::Z);
                worst = worst.min(got / want);
                mean += got / points.len() as f64;
                truth += want / points.len() as f64;
            }
            println!("cell {cell} shift {shift}: darkest place has {worst:.2} of its light, mean {mean:.3} expected {truth:.3}");
            assert!(worst > 0.25, "black patch behind the shelf");
            assert!(mean > 0.6 * truth && mean < 1.6 * truth);
        }
    }
}
