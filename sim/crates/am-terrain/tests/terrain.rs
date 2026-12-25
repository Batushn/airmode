//! Behaviour of the ops as documented for TerrainOp in src/core/types.ts.
use am_terrain::generate;

const N: usize = 257;
const SIZE: f32 = 512.0;

fn op(code: i32, args: &[f32]) -> Vec<f32> {
    let mut v = vec![code as f32, args.len() as f32];
    v.extend_from_slice(args);
    v
}
fn run(ops: &[Vec<f32>]) -> Vec<f32> {
    generate(&ops.concat(), N, SIZE)
}
fn h(o: &[f32], x: f32, z: f32) -> f32 {
    let c = |v: f32| ((v / SIZE + 0.5) * (N - 1) as f32).round() as usize;
    o[c(z) * N + c(x)]
}
fn range(o: &[f32]) -> (f32, f32) {
    o[..N * N].iter().fold((f32::MAX, f32::MIN), |(a, b), &v| (a.min(v), b.max(v)))
}

#[test]
fn layout_and_masks() {
    let o = run(&[op(1, &[7.0]), op(2, &[20.0, 0.006, 7.0, 0.5, 2.0, 1.0, 0.3]), op(12, &[30.0, 0.8, 1.0])]);
    assert_eq!(o.len(), N * N * 5);
    assert!(o.iter().all(|v| v.is_finite()));
    assert!(o[N * N..].iter().all(|v| (0.0..=1.0).contains(v)));
}

#[test]
fn deterministic_and_seeded() {
    let spec = |seed: f32| [op(3, &[80.0, 0.004, 7.0, 0.5, 1.0, seed, 0.4]), op(12, &[20.0, 1.0, seed])];
    let (a, b, c) = (run(&spec(4.0)), run(&spec(4.0)), run(&spec(5.0)));
    assert!(a == b);
    assert!(a.iter().zip(&c).any(|(x, y)| (x - y).abs() > 1.0));
}

#[test]
fn noise_amplitudes() {
    for (code, args, lo, hi) in [
        (2, vec![10.0, 0.01, 7.0, 0.5, 2.0, 3.0, 0.0], -14.0, 14.0),
        (3, vec![10.0, 0.01, 7.0, 0.5, 1.0, 3.0, 0.0], -0.01, 11.6),
        (4, vec![10.0, 0.01, 6.0, 3.0, 0.2], -0.01, 14.0),
    ] {
        let (a, b) = range(&run(&[op(code, &args)]));
        assert!(a >= lo && b <= hi && b - a > 7.0, "op {code}: {a}..{b}");
    }
}

#[test]
fn frequency_units() {
    // 5 cycles per map side equal 5 / 512 cycles per metre
    let a = run(&[op(2, &[10.0, 5.0, 6.0, 0.5, 2.0, 1.0, 0.0])]);
    let b = run(&[op(2, &[10.0, 5.0 / SIZE, 6.0, 0.5, 2.0, 1.0, 0.0])]);
    assert!(a.iter().zip(&b).all(|(x, y)| (x - y).abs() < 1e-3));
}

#[test]
fn same_shape_at_other_resolutions() {
    let spec = [op(2, &[30.0, 0.004, 8.0, 0.5, 2.0, 1.0, 0.3])].concat();
    let (a, b) = (generate(&spec, 129, SIZE), generate(&spec, 513, SIZE));
    for z in 0..129 {
        for x in 0..129 {
            assert!((a[z * 129 + x] - b[z * 4 * 513 + x * 4]).abs() < 1.6);
        }
    }
}

#[test]
fn canyon_floor_rim_and_walls() {
    let o = run(&[op(1, &[50.0]), op(6, &[100.0, 40.0, 1.0, 40.0, 0.0, -256.0, 0.0, 256.0, 0.0])]);
    assert!((h(&o, 0.0, 0.0) - 10.0).abs() < 4.0);
    assert!((h(&o, 0.0, 80.0) - 50.0).abs() < 0.01);
    let steepest = (0..N - 1).map(|z| (o[z * N + 128] - o[(z + 1) * N + 128]).abs()).fold(0.0, f32::max);
    assert!(steepest > 6.0, "steepest step {steepest}");
}

#[test]
fn masks_reach_their_target() {
    let base = op(2, &[20.0, 0.01, 6.0, 0.5, 2.0, 2.0, 0.0]);
    let o = run(&[base.clone(), op(8, &[40.0, -30.0, 30.0, 60.0, 5.0]), op(9, &[-120.0, 60.0, 40.0, 10.0, 90.0, 20.0, -3.0])]);
    let raw = run(&[base]);
    assert_eq!(h(&o, 40.0, -30.0), 5.0);
    assert_eq!(h(&o, 60.0, -30.0), 5.0);
    // rotated by 90 degrees: the long side lies along Z
    assert_eq!(h(&o, -120.0, 90.0), -3.0);
    assert_eq!(h(&o, -40.0, 60.0), h(&raw, -40.0, 60.0));
}

#[test]
fn mounds_pits_and_terraces() {
    let o = run(&[op(1, &[0.0]), op(7, &[0.0, 0.0, 150.0, -40.0, 1.0, 0.0]), op(5, &[4.0, 1.0, 1.0])]);
    assert!((h(&o, 0.0, 0.0) + 40.0).abs() < 3.0);
    assert!(h(&o, 200.0, 0.0).abs() < 0.01);
    // most of the slope lies on one of the benches
    let near = (0..N).filter(|i| { let v = o[128 * N + i] / 10.0; (v - v.round()).abs() < 0.12 }).count();
    assert!(near > N * 8 / 10, "{near}");
    let c = run(&[op(7, &[0.0, 0.0, 100.0, 20.0, 3.0, 0.0])]);
    assert!(h(&c, 0.0, 0.0) < -18.0 && h(&c, 80.0, 0.0) > 3.0);
}

#[test]
fn coast_runs_along_its_angle() {
    // sea towards +X, 50 m from the origin
    let o = run(&[op(1, &[4.0]), op(10, &[90.0, 50.0, 60.0, 12.0, 25.0, 0.0])]);
    assert!((h(&o, -200.0, 0.0) - 29.0).abs() < 0.1);
    assert!((h(&o, 200.0, 0.0) + 12.0).abs() < 1.0);
    let b = run(&[op(1, &[4.0]), op(10, &[0.0, 50.0, 60.0, 12.0, 0.0, 0.0])]);
    assert!(h(&b, 0.0, -200.0) < -11.0 && (h(&b, 0.0, 200.0) - 4.0).abs() < 0.1);
}

#[test]
fn path_is_level_across_and_smooth_along() {
    let o = run(&[op(2, &[12.0, 0.01, 7.0, 0.5, 2.0, 8.0, 0.0]), op(11, &[8.0, 10.0, 40.0, 0.0, -256.0, 20.0, 0.0, 0.0, 256.0, 20.0])]);
    let raw = run(&[op(2, &[12.0, 0.01, 7.0, 0.5, 2.0, 8.0, 0.0])]);
    let rough = |o: &[f32]| (20..N - 20).map(|i| (o[133 * N + i - 1] + o[133 * N + i + 1] - 2.0 * o[133 * N + i]).abs()).sum::<f32>();
    assert!(rough(&o) < rough(&raw));
    assert!((h(&o, 0.0, 0.0) - h(&o, 0.0, 2.0)).abs() < 0.25);
}

#[test]
fn erosion_carves_and_keeps_the_scale() {
    let base = op(3, &[160.0, 0.004, 8.0, 0.5, 0.8, 3.0, 0.3]);
    let (raw, o) = (run(&[base.clone()]), run(&[base, op(12, &[60.0, 1.0, 1.0])]));
    let ((a0, b0), (a1, b1)) = (range(&raw), range(&o));
    assert!(a1 > a0 - 15.0 && b1 < b0 + 5.0 && b1 - a1 > 0.6 * (b0 - a0));
    let flow = |o: &[f32]| (0..N * N).filter(|i| o[N * N + i * 4 + 1] > 0.6).count();
    assert!(flow(&o) > flow(&raw), "rivers {} -> {}", flow(&raw), flow(&o));
}

#[test]
fn thermal_limits_the_slope() {
    let o = run(&[op(7, &[0.0, 0.0, 60.0, 90.0, 1.0, 0.0]), op(13, &[200.0, 35.0])]);
    let cell = SIZE / (N - 1) as f32;
    let steep = (0..N - 1).map(|x| (o[128 * N + x + 1] - o[128 * N + x]).abs() / cell).fold(0.0, f32::max);
    // the cone starts at 1.5
    assert!(steep < 0.85, "{steep}");
}

#[test]
fn thermal_is_stable_on_rough_ground() {
    let rough = [op(3, &[160.0, 0.02, 9.0, 0.6, 1.5, 7.0, 0.3])];
    let before = run(&rough);
    let after = run(&[rough[0].clone(), op(13, &[40.0, 44.0])]);
    let range = |o: &[f32]| o[..N * N].iter().fold((f32::MAX, f32::MIN), |(a, b), &v| (a.min(v), b.max(v)));
    let ((lo, hi), (a, b)) = (range(&before), range(&after));
    assert!(a >= lo - 1e-3 && b <= hi + 1e-3, "{a} {b} left {lo} {hi}");
    let sum = |o: &[f32]| o[..N * N].iter().map(|&v| v as f64).sum::<f64>() / (N * N) as f64;
    assert!((sum(&before) - sum(&after)).abs() < 0.01, "material was lost");
}

#[test]
fn unknown_and_short_records_are_harmless() {
    let o = generate(&[99.0, 3.0, 1.0, 2.0, 3.0, 1.0, 1.0, 5.0, 6.0, 40.0, 1.0], 33, 100.0);
    assert!(o[..33 * 33].iter().all(|v| (*v - 5.0).abs() < 1e-3));
}

#[test]
fn erosion_keeps_deep_basins_open() {
    // a plain inside a ring of hills and a quarry in it: neither may be filled up to its rim
    let n = 257;
    let size = 4096.0;
    let spec = [14.0, 10.0, 500.0, 1900.0, 20.0, 300.0, 1.0 / 900.0, 7.0, 0.5, 0.5, 3.0, 0.3, 7.0, 6.0, 0.0, 0.0, 250.0, -60.0, 2.0, 0.0, 12.0, 3.0, 40.0, 0.7, 5.0];
    let h = am_terrain::generate(&spec, n, size);
    let mid = (n / 2) * n + n / 2;
    assert!(h[mid] < -40.0, "the pit was filled to {}", h[mid]);
    let plain = (n / 2) * n + n / 2 + 25;
    assert!(h[plain] < 30.0, "the plain was filled to {}", h[plain]);
}

#[test]
fn crests_have_no_teeth() {
    let (n, size) = (129, 128.0);
    let mut spec = vec![1.0, 1.0, 0.0];
    spec.extend([3.0, 7.0, 60.0, 0.02, 7.0, 0.5, 1.5, 9.0, 0.3]);
    let o = generate(&spec, n, size);
    let mut deep = 0;
    for z in 0..n - 1 {
        for x in 0..n - 1 {
            let i = z * n + x;
            if 0.5 * (o[i + 1] + o[i + n] - o[i] - o[i + n + 1]) > 0.8 {
                deep += 1;
            }
        }
    }
    assert!(deep < n * n / 200, "{deep} teeth");
}
