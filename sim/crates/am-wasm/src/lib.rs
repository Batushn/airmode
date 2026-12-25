//! C ABI of the simulator. One module instance holds one simulation. All memory handed in is allocated with `am_alloc`.
//! Pointers returned by `am_*_ptr` stay valid for the life of the instance; the ArrayBuffer behind them may be replaced when memory grows.
#![allow(clippy::missing_safety_doc, static_mut_refs)]
mod engine;
mod link;

pub use engine::Engine;

use am_core::*;
use am_world::{bake_probes, fix_invalid, BakeLights};
use core::slice;

static mut ENGINE: Option<Engine> = None;
static mut SCRATCH: Vec<f32> = Vec::new();

fn engine() -> &'static mut Engine {
    // SAFETY: wasm is single threaded and every entry point returns before the next one starts.
    unsafe { ENGINE.get_or_insert_with(Engine::new) }
}
fn give(v: Vec<f32>) -> *const f32 {
    unsafe {
        SCRATCH = v;
        SCRATCH.as_ptr()
    }
}
unsafe fn view<'a, T>(ptr: *const T, len: usize) -> &'a [T] {
    if len == 0 || ptr.is_null() {
        &[]
    } else {
        slice::from_raw_parts(ptr, len)
    }
}

fn layout(bytes: usize) -> std::alloc::Layout {
    std::alloc::Layout::from_size_align(bytes.max(1), 16).unwrap_or(std::alloc::Layout::new::<u128>())
}
#[no_mangle]
pub extern "C" fn am_alloc(bytes: usize) -> *mut u8 {
    unsafe { std::alloc::alloc(layout(bytes)) }
}
#[no_mangle]
pub unsafe extern "C" fn am_free(ptr: *mut u8, bytes: usize) {
    std::alloc::dealloc(ptr, layout(bytes));
}

#[no_mangle]
pub extern "C" fn am_schema() -> u32 {
    // Lets TypeScript detect a wasm file built from another schema.
    let mut h: u32 = 2166136261;
    for k in PARAM_KEYS {
        for b in k.bytes() {
            h = (h ^ b as u32).wrapping_mul(16777619);
        }
    }
    h ^ ((STATE_COUNT as u32) << 16) ^ (INPUT_COUNT as u32)
}
#[no_mangle]
pub extern "C" fn am_params_ptr() -> *mut f32 {
    engine().params.as_mut_ptr()
}
#[no_mangle]
pub extern "C" fn am_state_ptr() -> *const f32 {
    engine().state.as_ptr()
}
#[no_mangle]
pub extern "C" fn am_input_ptr() -> *mut f32 {
    engine().input.as_mut_ptr()
}
#[no_mangle]
pub extern "C" fn am_apply() {
    engine().apply();
}
#[no_mangle]
pub extern "C" fn am_reset(x: f64, y: f64, z: f64, qx: f64, qy: f64, qz: f64, qw: f64) {
    engine().reset(vec3(x, y, z), Quat { x: qx, y: qy, z: qz, w: qw }.normalized());
}
#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn am_teleport(x: f64, y: f64, z: f64, qx: f64, qy: f64, qz: f64, qw: f64, vx: f64, vy: f64, vz: f64) {
    engine().teleport(vec3(x, y, z), Quat { x: qx, y: qy, z: qz, w: qw }.normalized(), vec3(vx, vy, vz));
}
#[no_mangle]
pub extern "C" fn am_step(dt: f64) {
    engine().step(dt);
}
#[no_mangle]
pub extern "C" fn am_events_ptr() -> *const f32 {
    engine().events.as_ptr()
}
#[no_mangle]
pub extern "C" fn am_events_len() -> usize {
    engine().events.len()
}
#[no_mangle]
pub extern "C" fn am_events_clear() {
    engine().events.clear();
}
/// Writes the last `n` blackbox records to scratch memory. Length in records via `am_scratch_len() / LOG_STRIDE`.
#[no_mangle]
pub extern "C" fn am_log(n: usize) -> *const f32 {
    give(engine().log_tail(n))
}
#[no_mangle]
pub extern "C" fn am_scratch_len() -> usize {
    unsafe { SCRATCH.len() }
}
#[no_mangle]
pub extern "C" fn am_scratch_free() {
    unsafe { SCRATCH = Vec::new() }
}

// ───────── world

#[no_mangle]
pub extern "C" fn am_world_clear() {
    engine().world.clear();
}
#[no_mangle]
pub unsafe extern "C" fn am_world_mesh(verts: *const f32, nv: usize, idx: *const u32, ni: usize, material: u32) {
    engine().world.add_triangles(view(verts, nv), view(idx, ni), material as u8);
}
#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub unsafe extern "C" fn am_world_heightfield(h: *const f32, mats: *const u8, nmats: usize, nx: usize, nz: usize, x0: f32, z0: f32, sx: f32, sz: f32) {
    engine().world.set_heightfield(view(h, nx * nz), view(mats, nmats), nx, nz, x0, z0, sx, sz);
}
#[no_mangle]
pub unsafe extern "C" fn am_world_dynamic(id: u32, verts: *const f32, nv: usize, idx: *const u32, ni: usize, material: u32) {
    engine().world.add_dynamic(id, view(verts, nv), view(idx, ni), material as u8);
}
#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn am_world_pose(id: u32, x: f64, y: f64, z: f64, qx: f64, qy: f64, qz: f64, qw: f64, vx: f64, vy: f64, vz: f64, wx: f64, wy: f64, wz: f64) {
    engine().world.set_dynamic(id, vec3(x, y, z), Quat { x: qx, y: qy, z: qz, w: qw }.normalized(), vec3(vx, vy, vz), vec3(wx, wy, wz));
}
#[no_mangle]
pub extern "C" fn am_world_commit() {
    engine().world.commit();
}
#[no_mangle]
pub extern "C" fn am_world_triangles() -> usize {
    engine().world.triangle_count()
}
/// Scratch: t, nx, ny, nz, material. Returns null without a hit.
#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub extern "C" fn am_raycast(ox: f64, oy: f64, oz: f64, dx: f64, dy: f64, dz: f64, max_t: f64) -> *const f32 {
    match engine().world.raycast(vec3(ox, oy, oz), vec3(dx, dy, dz).normalized(), max_t) {
        Some(h) => give(vec![h.t as f32, h.normal.x as f32, h.normal.y as f32, h.normal.z as f32, h.material as f32]),
        None => core::ptr::null(),
    }
}

// ───────── tools

unsafe fn block<'a>(ptr: *const f32) -> &'a Params {
    &*(ptr as *const Params)
}
#[no_mangle]
pub unsafe extern "C" fn am_rate_curve(params: *const f32, axis: u32, stick: f32) -> f32 {
    am_fc::rate_curve(block(params), (axis as usize).min(2), stick)
}
#[no_mangle]
pub unsafe extern "C" fn am_throttle_curve(params: *const f32, stick: f32) -> f32 {
    am_fc::throttle_curve(block(params), stick)
}
#[no_mangle]
pub unsafe extern "C" fn am_bench(params: *const f32, throttle: f32, all_four: u32) -> *const f32 {
    let b = am_vehicle::bench(block(params), throttle, all_four != 0);
    give(vec![b.throttle, b.thrust_g, b.rpm, b.current_a, b.power_w, b.torque_nm, b.efficiency_g_w, b.vbat])
}
#[no_mangle]
pub unsafe extern "C" fn am_performance(params: *const f32) -> *const f32 {
    let f = am_vehicle::performance(block(params));
    give(vec![
        f.auw_g, f.thrust_to_weight, f.hover_throttle, f.hover_current_a, f.hover_time_s, f.max_speed_ms, f.max_current_a, f.max_climb_ms, f.roll_accel_dps2, f.pitch_accel_dps2,
        f.yaw_accel_dps2, f.motor_tau_ms, f.disk_loading_n_m2, f.cruise_time_s,
    ])
}
#[no_mangle]
pub unsafe extern "C" fn am_terrain(spec: *const f32, len: usize, n: usize, size: f32) -> *const f32 {
    give(am_terrain::generate(view(spec, len), n, size))
}

/// Second pass of the baker over the complete grid: fills the probes inside geometry, in place. `len` in floats.
#[no_mangle]
pub unsafe extern "C" fn am_fix_invalid(nx: u32, ny: u32, nz: u32, data: *mut f32, len: usize) {
    let need = (nx as usize).saturating_mul(ny as usize).saturating_mul(nz as usize).saturating_mul(12);
    if !data.is_null() && need > 0 && need == len {
        fix_invalid([nx, ny, nz], slice::from_raw_parts_mut(data, len));
    }
}

/// `lights`: sun_dir 3, sun_color 3, sky_sh 27, then 7 floats per point light. Writes 12 floats per probe to scratch.
#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub unsafe extern "C" fn am_bake(lights: *const f32, len: usize, x: f32, y: f32, z: f32, cx: f32, cy: f32, cz: f32, nx: u32, ny: u32, nz: u32, rays: u32, bounces: u32, first: usize, count: usize) -> *const f32 {
    let l = view(lights, len);
    if l.len() < 33 {
        return core::ptr::null();
    }
    let mut sky_sh = [[0.0f32; 3]; 9];
    for (i, c) in sky_sh.iter_mut().enumerate() {
        c.copy_from_slice(&l[6 + i * 3..9 + i * 3]);
    }
    let lights = BakeLights {
        sun_dir: vec3(l[0] as f64, l[1] as f64, l[2] as f64).normalized(),
        sun_color: [l[3], l[4], l[5]],
        sky_sh,
        points: l[33..].chunks_exact(7).map(|c| [c[0], c[1], c[2], c[3], c[4], c[5], c[6]]).collect(),
    };
    let mut out = vec![0.0f32; count * 12];
    bake_probes(&engine().world, &lights, [x, y, z], [cx, cy, cz], [nx, ny, nz], rays, bounces, first, count, &mut out);
    give(out)
}
