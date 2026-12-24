//! Renders example terrains to PPM files with a simple hill shading, to judge shapes without a browser.
//! cargo run --release -p am-terrain --example shade -- <out dir> [n] [preset]
use std::io::Write;
use std::time::Instant;

fn op(v: &mut Vec<f32>, code: i32, args: &[f32]) {
    v.push(code as f32);
    v.push(args.len() as f32);
    v.extend_from_slice(args);
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let dir = args.get(1).cloned().unwrap_or(".".into());
    let n: usize = args.get(2).and_then(|s| s.parse().ok()).unwrap_or(513);
    let only = args.get(3).cloned();
    let mut sets: Vec<(&str, f32, Vec<f32>)> = Vec::new();

    let mut v = vec![];
    op(&mut v, 1, &[20.0]);
    op(&mut v, 3, &[260.0, 0.0016, 9.0, 0.5, 0.8, 11.0, 0.35]);
    op(&mut v, 2, &[60.0, 0.003, 7.0, 0.5, 2.0, 5.0, 0.3]);
    op(&mut v, 12, &[60.0, 1.0, 1.0]);
    sets.push(("alpine", 1200.0, v));

    let mut v = vec![];
    op(&mut v, 2, &[14.0, 0.0035, 8.0, 0.5, 2.0, 3.0, 0.3]);
    op(&mut v, 12, &[40.0, 0.5, 1.0]);
    op(&mut v, 11, &[4.0, 6.0, 30.0, 0.1, -240.0, 100.0, -100.0, 20.0, 40.0, 60.0, 150.0, -80.0, 240.0, -100.0]);
    sets.push(("hills", 480.0, v));

    let mut v = vec![];
    op(&mut v, 1, &[60.0]);
    op(&mut v, 2, &[9.0, 0.003, 7.0, 0.5, 2.0, 9.0, 0.3]);
    op(&mut v, 6, &[130.0, 62.0, 0.95, 46.0, 0.7, -420.0, 60.0, -200.0, -40.0, -20.0, 70.0, 180.0, 10.0, 420.0, -90.0]);
    op(&mut v, 12, &[16.0, 0.12, 1.0]);
    sets.push(("canyon", 800.0, v));

    let mut v = vec![];
    op(&mut v, 1, &[4.0]);
    op(&mut v, 2, &[6.0, 0.005, 7.0, 0.5, 2.0, 21.0, 0.3]);
    op(&mut v, 10, &[90.0, 60.0, 90.0, 18.0, 34.0, 0.8]);
    op(&mut v, 12, &[16.0, 0.1, 1.0]);
    sets.push(("coast", 800.0, v));

    let mut v = vec![];
    op(&mut v, 1, &[0.0]);
    op(&mut v, 7, &[0.0, 0.0, 190.0, -58.0, 1.0, 0.45]);
    op(&mut v, 5, &[6.0, 0.8, 1.0]);
    op(&mut v, 2, &[2.2, 0.012, 6.0, 0.5, 2.0, 2.0, 0.2]);
    op(&mut v, 13, &[12.0, 62.0]);
    sets.push(("quarry", 500.0, v));

    for (name, size, spec) in sets {
        if only.as_deref().is_some_and(|o| o != name) {
            continue;
        }
        let t = Instant::now();
        let out = am_terrain::generate(&spec, n, size);
        let ms = t.elapsed().as_secs_f64() * 1e3;
        let (h, m) = out.split_at(n * n);
        let (lo, hi) = h.iter().fold((f32::MAX, f32::MIN), |(a, b), &v| (a.min(v), b.max(v)));
        println!("{name}: {ms:.0} ms, {lo:.1}..{hi:.1} m");
        let cell = size / (n - 1) as f32;
        let mut img = Vec::with_capacity(n * n * 6);
        for z in 0..n {
            for half in 0..2 {
                for x in 0..n {
                    let i = z * n + x;
                    let k = &m[i * 4..i * 4 + 4];
                    let gx = (h[z * n + (x + 1).min(n - 1)] - h[z * n + x.saturating_sub(1)]) / (2.0 * cell);
                    let gz = (h[(z + 1).min(n - 1) * n + x] - h[z.saturating_sub(1) * n + x]) / (2.0 * cell);
                    let l = 1.0 / (1.0 + gx * gx + gz * gz).sqrt();
                    let sun = ((-gx * -0.6 + 0.55 - gz * -0.58) * l).max(0.0);
                    let s = sun * 0.85 + 0.3 * k[3] * l;
                    let c = if half == 0 { [s, s, s] } else { [k[0], k[1], k[2]] };
                    for v in c {
                        img.push((v.clamp(0.0, 1.0).powf(0.4545) * 255.0) as u8);
                    }
                }
            }
        }
        let mut f = std::fs::File::create(format!("{dir}/{name}.ppm")).unwrap();
        write!(f, "P6 {} {} 255\n", n * 2, n).unwrap();
        f.write_all(&img).unwrap();
    }
}
