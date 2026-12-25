//! Heap use of a big map. Own binary, because it needs its own allocator.
mod common;
use am_core::*;
use am_world::*;
use common::*;
use std::alloc::{GlobalAlloc, Layout, System};
use std::sync::atomic::{AtomicUsize, Ordering::Relaxed};

struct Counting;
static NOW: AtomicUsize = AtomicUsize::new(0);
static PEAK: AtomicUsize = AtomicUsize::new(0);
static CALLS: AtomicUsize = AtomicUsize::new(0);

// SAFETY: hands everything to the system allocator and only counts.
unsafe impl GlobalAlloc for Counting {
    unsafe fn alloc(&self, l: Layout) -> *mut u8 {
        CALLS.fetch_add(1, Relaxed);
        PEAK.fetch_max(NOW.fetch_add(l.size(), Relaxed) + l.size(), Relaxed);
        System.alloc(l)
    }
    unsafe fn dealloc(&self, p: *mut u8, l: Layout) {
        NOW.fetch_sub(l.size(), Relaxed);
        System.dealloc(p, l)
    }
    unsafe fn realloc(&self, p: *mut u8, l: Layout, new: usize) -> *mut u8 {
        // both blocks exist while the content moves
        CALLS.fetch_add(1, Relaxed);
        PEAK.fetch_max(NOW.load(Relaxed) + new, Relaxed);
        NOW.fetch_add(new, Relaxed);
        NOW.fetch_sub(l.size(), Relaxed);
        System.realloc(p, l, new)
    }
}
#[global_allocator]
static ALLOCATOR: Counting = Counting;

/// One test, because the counters are global.
#[test]
fn big_maps_stay_small_and_steps_do_not_allocate() {
    const N: usize = 1_500_000;
    // worst case: no shared vertices. Handed over in pieces, like one mesh per material.
    let s = town(N);
    let shared = {
        // the same number of triangles as a welded grid
        let n = 866;
        let verts: Vec<f32> = (0..(n + 1) * (n + 1)).flat_map(|i| [(i % (n + 1)) as f32 * 0.3, ((i * 7919) % 100) as f32 * 0.004, (i / (n + 1)) as f32 * 0.3]).collect();
        let idx: Vec<u32> = (0..n * n).flat_map(|i| { let a = (i / n * (n + 1) + i % n) as u32; let b = a + n as u32 + 1; [a, b, b + 1, a, b + 1, a + 1] }).collect();
        (verts, idx)
    };
    for (name, verts, idx) in [("no shared vertices", &s.verts, &s.idx), ("welded grid", &shared.0, &shared.1)] {
        let before = NOW.load(Relaxed);
        PEAK.store(before, Relaxed);
        let mut w = World::new();
        if name.starts_with("no") {
            // every triangle has its own three vertices, so the soup can be cut anywhere
            let part = (N / 7).next_multiple_of(3) * 9;
            for v in verts.chunks(part) {
                let i: Vec<u32> = (0..v.len() as u32 / 3).collect();
                w.add_triangles(v, &i, mat::CONCRETE);
            }
        } else {
            w.add_triangles(verts, idx, mat::GRASS);
        }
        w.commit();
        let (peak, kept) = (PEAK.load(Relaxed) - before, NOW.load(Relaxed) - before);
        println!("{name}: {} triangles, peak {:.0} MB, kept {:.0} MB, {:.0} bytes per triangle", w.triangle_count(), peak as f64 / 1e6, kept as f64 / 1e6, kept as f64 / w.triangle_count() as f64);
        assert!(peak < 200_000_000);

        w.set_heightfield(&vec![-0.05; 257 * 257], &[], 257, 257, -160.0, -160.0, 320.0, 320.0);
        let cube = [-1.0, -1.0, 0.0, 1.0, -1.0, 0.0, 0.0, 1.0, 0.0];
        w.add_dynamic(4, &cube, &[0, 1, 2], mat::METAL);
        w.commit();
        let mut out = Vec::with_capacity(16);
        let calls = CALLS.load(Relaxed);
        let mut touches = 0;
        for i in 0..40_000 {
            let c = vec3(-100.0 + i as f64 * 0.005, 0.015, 3.0 + (i as f64 * 0.001).sin());
            if i % 60 == 0 {
                w.set_dynamic(4, c + vec3(0.0, 0.0, 0.5 + (i as f64 * 0.01).sin()), Quat::from_axis_angle(Vec3::Y, i as f64 * 0.001), Vec3::X, Vec3::Y);
            }
            w.advance(1.0 / 8000.0);
            touches += w.near_anything(c, 0.2) as usize;
            out.clear();
            w.sphere_contacts(c, 0.02, &mut out);
            touches += out.len() + w.raycast(c, Vec3::X, 30.0).is_some() as usize;
        }
        assert_eq!(CALLS.load(Relaxed), calls, "a query allocated");
        assert!(touches > 10_000);
    }
}
