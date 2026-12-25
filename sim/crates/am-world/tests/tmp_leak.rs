mod common;
use am_core::*;
use am_world::*;
use common::*;
fn white_sky() -> [[f32; 3]; 9] { let mut s = [[0.0; 3]; 9]; s[0] = [1.0 / 0.282_094_8; 3]; s }
fn eval(p: &[f64; 4], n: Vec3) -> f64 { (p[0] + p[1] * n.x + p[2] * n.y + p[3] * n.z).max(0.0) }
/// what the shader does
fn render(d: &[f32], min: Vec3, cell: Vec3, dims: [u32; 3], p: Vec3, n: Vec3) -> f64 {
    let small = cell.x.min(cell.y).min(cell.z);
    let q = p + n * (0.45 * small) - min;
    let g = [q.x / cell.x, q.y / cell.y, q.z / cell.z];
    let mut o = [0.0; 4];
    let mut i0 = [0usize; 3]; let mut f = [0.0; 3];
    for a in 0..3 { let v = g[a].clamp(0.0, dims[a] as f64 - 1.0); i0[a] = (v as usize).min(dims[a] as usize - 2); f[a] = v - i0[a] as f64; }
    for c in 0..8 {
        let mut w = 1.0; let mut ix = [0usize; 3];
        for a in 0..3 { let b = c >> a & 1; ix[a] = i0[a] + b; w *= if b == 1 { f[a] } else { 1.0 - f[a] }; }
        let k = ix[0] + dims[0] as usize * (ix[1] + dims[1] as usize * ix[2]);
        for j in 0..4 { o[j] += w * d[k * 12 + j] as f64; }
    }
    eval(&o, n)
}
#[test]
fn leak() {
    let mut rng = Rng::new(1, 1);
    for window in [false, true] {
        // room with 10 cm walls and a floor slab, grass around, afternoon sun
        let (hx, hy, hz) = (3.0, 3.0, 3.0);
        let mut s = Soup::new();
        let t = 0.1;
        let b = |s: &mut Soup, lo: Vec3, hi: Vec3| s.cuboid(lo, hi, false);
        b(&mut s, vec3(-hx - t, 0.0, -hz - t), vec3(-hx, hy, hz + t));
        b(&mut s, vec3(-hx, 0.0, -hz - t), vec3(hx, hy, -hz));
        b(&mut s, vec3(-hx, 0.0, hz), vec3(hx, hy, hz + t));
        if window {
            b(&mut s, vec3(hx, 0.0, -hz - t), vec3(hx + t, hy, -0.6));
            b(&mut s, vec3(hx, 0.0, 0.6), vec3(hx + t, hy, hz + t));
            b(&mut s, vec3(hx, 0.0, -0.6), vec3(hx + t, 1.0, 0.6));
            b(&mut s, vec3(hx, 2.2, -0.6), vec3(hx + t, hy, 0.6));
        } else {
            b(&mut s, vec3(hx, 0.0, -hz - t), vec3(hx + t, hy, hz + t));
        }
        b(&mut s, vec3(-hx - t, hy, -hz - t), vec3(hx + t, hy + t, hz + t));
        let mut w = World::new();
        w.add_triangles(&s.verts, &s.idx, mat::WHITE);
        w.set_heightfield(&[0.0; 9], &[mat::GRASS; 9], 3, 3, -100.0, -100.0, 200.0, 200.0);
        w.commit();
        let l = BakeLights { sun_dir: vec3(-0.5, 0.6, 0.35).normalized(), sun_color: [12.0; 3], sky_sh: white_sky(), points: vec![] };
        // surface points
        let mut pts: Vec<(Vec3, Vec3, bool)> = vec![];
        for _ in 0..400 {
            let (u, v) = (rng.range(-0.97, 0.97), rng.range(0.03, 0.97));
            for (p, n) in [(vec3(hx * -1.0, v * hy, u * hz), Vec3::X), (vec3(u * hx, v * hy, -hz), Vec3::Z), (vec3(u * hx, v * hy, hz), -Vec3::Z), (vec3(u * hx, hy, (2.0 * v - 1.0) * hz), -Vec3::Y), (vec3(u * hx, 0.0, (2.0 * v - 1.0) * hz), Vec3::Y)] { pts.push((p, n, true)); }
            for (p, n) in [(vec3(-hx - t, v * hy, u * hz), -Vec3::X), (vec3(u * hx, v * hy, -hz - t), -Vec3::Z), (vec3(u * hx, v * hy, hz + t), Vec3::Z), (vec3(u * hx, hy + t, (2.0 * v - 1.0) * hz), Vec3::Y), (vec3(-hx - t - 1.5 * v, 0.0, u * hz), Vec3::Y)] { pts.push((p, n, false)); }
        }
        let truth: Vec<f64> = pts.iter().map(|(p, n, _)| { let mut o = [0.0; 12]; bake_probes(&w, &l, (*p + *n * 0.02).to_f32(), [0.0; 3], [1, 1, 1], 1024, 4, 0, 1, &mut o); eval(&[o[0] as f64, o[1] as f64, o[2] as f64, o[3] as f64], *n) }).collect();
        for cell in [0.3, 0.5, 1.0, 2.0] {
            let (mut inside, mut outside, mut worst, mut m, mut t_in, mut t_out, mut bias) = (0.0, 0.0, 0.0f64, 0, 0.0, 0.0, 0.0);
            for _ in 0..6 {
                let min = vec3(-6.0 - cell * rng.f64(), -0.3 * rng.f64() * cell, -6.0 - cell * rng.f64());
                let dims = [(12.0 / cell) as u32 + 3, (6.0 / cell) as u32 + 2, (12.0 / cell) as u32 + 3];
                let n = (dims[0] * dims[1] * dims[2]) as usize;
                let mut o = vec![0.0; n * 12];
                bake_probes(&w, &l, min.to_f32(), [cell as f32; 3], dims, 128, 3, 0, n, &mut o);
                fix_invalid(dims, &mut o);
                for ((p, nn, ins), tr) in pts.iter().zip(&truth) {
                    let e = render(&o, min, vec3(cell, cell, cell), dims, *p, *nn) - tr;
                    if *ins { inside += e.abs(); t_in += tr; worst = worst.max(e); bias += e; } else { outside += e.abs(); t_out += tr; }
                    m += 1;
                }
            }
            let m = m as f64 / 2.0;
            println!("window {window} cell {cell}: inside true {:.4} mean error {:.4} bias {:+.4} worst {worst:.3}; outside true {:.3} mean error {:.4}", t_in / m, inside / m, bias / m, t_out / m, outside / m);
        }
    }
}
