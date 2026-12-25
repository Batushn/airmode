//! What a step costs in open air and between real triangles, and that it never touches the allocator.
use am_core::*;
use am_vehicle::*;
use am_world::World;
use std::alloc::{GlobalAlloc, Layout, System};
use std::cell::Cell;
use std::time::Instant;
mod support;
use support::*;

thread_local! {
    static COUNT: Cell<usize> = const { Cell::new(0) };
}
/// Counts what the current thread asks for.
struct Counting;
unsafe impl GlobalAlloc for Counting {
    unsafe fn alloc(&self, l: Layout) -> *mut u8 {
        let _ = COUNT.try_with(|c| c.set(c.get() + 1));
        System.alloc(l)
    }
    unsafe fn dealloc(&self, p: *mut u8, l: Layout) {
        System.dealloc(p, l)
    }
}
#[global_allocator]
static HEAP: Counting = Counting;

/// Rolling ground under a yard with 5000 tilted boxes, some of them knee high, 60 000 triangles.
fn yard() -> World {
    let mut w = World::new();
    let n = 129;
    let h: Vec<f32> = (0..n * n).map(|i| ((i % n) as f32 * 0.31).sin() * 0.05 + ((i / n) as f32 * 0.23).cos() * 0.05).collect();
    w.set_heightfield(&h, &[1], n, n, -32.0, -32.0, 64.0, 64.0);
    let mut rng = Rng::new(4, 4);
    let (mut v, mut t) = (Vec::new(), Vec::new());
    for _ in 0..5000 {
        let at = vec3(rng.range(-30.0, 30.0), rng.range(0.0, 0.3), rng.range(-30.0, 30.0));
        let half = vec3(rng.range(0.03, 0.3), rng.range(0.03, 0.3), rng.range(0.03, 0.3));
        let rot = Quat::from_axis_angle(vec3(rng.normal(), rng.normal(), rng.normal()).normalized(), rng.range(0.0, 3.0));
        let base = (v.len() / 3) as u32;
        for k in 0..8 {
            let s = |b: u32| if k >> b & 1 == 1 { 1.0 } else { -1.0 };
            v.extend((at + rot.rotate(vec3(s(0), s(1), s(2)).mul(half))).to_f32());
        }
        for f in [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]] {
            t.extend([f[0], f[1], f[2], f[0], f[2], f[3]].map(|i| base + i));
        }
    }
    w.add_triangles(&v, &t, 6);
    w.commit();
    w
}

/// Best and mean time of a step in us over `runs` runs of 4000 steps. `place` starts every run.
fn time(v: &mut Vehicle, w: &dyn CollisionWorld, runs: usize, duty: f32, place: &mut dyn FnMut(&mut Vehicle)) -> (f64, f64) {
    let mut fc = Rate::new(1.0);
    let (mut best, mut sum) = (f64::MAX, 0.0);
    for _ in 0..runs {
        place(v);
        let mut us = 0.0;
        let before = COUNT.with(|c| c.get());
        for _ in 0..40 {
            let t = Instant::now();
            for _ in 0..100 {
                let c = fc.mix(v, [0.0; 3], stick(duty));
                v.step(DT, &c, &[false; 4], false, w);
            }
            us += t.elapsed().as_secs_f64() * 1e6;
            v.drain_events(&mut |_| ());
        }
        assert_eq!(COUNT.with(|c| c.get()), before, "a step must not allocate");
        best = best.min(us / 4000.0);
        sum += us / 4000.0 / runs as f64;
    }
    (best, sum)
}

fn stick(duty: f32) -> f64 {
    (duty as f64 - 0.055) / 0.945
}

#[test]
fn a_step_is_cheap_everywhere() {
    let mut q = reference();
    q[p::ENV_TURBULENCE] = 0.3;
    q[p::OPT_BATTERY] = 1.0;
    q[p::OPT_DAMAGE] = 0.0;
    let mut v = Vehicle::new(&q);
    let w = yard();
    println!("{} triangles", w.triangle_count());
    let mut rng = Rng::new(1, 9);
    let mut spot = move || (rng.range(-25.0, 25.0), rng.range(-25.0, 25.0));
    let open = time(&mut v, &Void, 40, 0.26, &mut |v| v.teleport(vec3(0.0, 50.0, 0.0), Quat::IDENTITY, Vec3::ZERO));
    let high = time(&mut v, &w, 40, 0.26, &mut |v| v.teleport(vec3(0.0, 30.0, 0.0), Quat::IDENTITY, vec3(0.0, 0.0, -20.0)));
    let low = time(&mut v, &w, 40, 0.27, &mut |v| {
        let (x, z) = spot();
        v.teleport(vec3(x, 0.75, z), Quat::IDENTITY, vec3(6.0, 0.0, 0.0));
    });
    let mut rng = Rng::new(2, 9);
    let tumble = time(&mut v, &w, 60, 0.1, &mut |v| {
        let at = vec3(rng.range(-25.0, 25.0), 0.7, rng.range(-25.0, 25.0));
        v.teleport(at, Quat::from_axis_angle(vec3(rng.normal(), rng.normal(), rng.normal()).normalized(), 2.0), vec3(8.0 * rng.normal(), -4.0, 8.0 * rng.normal()));
    });
    for (name, t) in [("open air, empty world", open), ("20 m/s high above the yard", high), ("6 m/s between the boxes", low), ("tumbling through the boxes", tumble)] {
        println!("{name}: {:.2} us best, {:.2} us mean", t.0, t.1);
    }
    // the budget is 3 us in open air and 5 us near geometry; a loaded build machine gets some slack
    if !cfg!(debug_assertions) {
        assert!(open.0 < 5.0 && high.0 < 5.0 && low.0 < 8.0 && tumble.0 < 8.0);
    }
}
