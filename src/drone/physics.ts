// DroneConfig -> flat parameter block of the simulator.
import type { DroneConfig, GameplaySettings, Vec3 } from '../core/types';
import { P, PARAM_COUNT, PARAM_DEFS, type ParamKey } from '../sim/gen';
import { computeLayout, type Layout, type MassItem } from './layout';

/** Diagonal inertia in kg m2 about body X (pitch), Y (yaw) and Z (roll) through the centre of gravity. */
export function inertia(items: MassItem[], cg: Vec3): Vec3 {
  let ix = 0, iy = 0, iz = 0;
  for (const it of items) {
    const [w, h, l] = it.size;
    let jx: number, jy: number, jz: number;
    if (it.shape === 'cyl') { jy = w * w / 8; jx = jz = w * w / 16 + h * h / 12; }
    else if (it.shape === 'ring') { jy = w * w / 4; jx = jz = w * w / 8 + h * h / 12; }
    else {
      jy = (w * w + l * l) / 12;
      const px = (h * h + l * l) / 12, pz = (h * h + w * w) / 12, c = Math.cos(it.yaw ?? 0) ** 2;
      jx = px * c + pz * (1 - c); jz = pz * c + px * (1 - c);
    }
    const dx = it.pos[0] - cg[0], dy = it.pos[1] - cg[1], dz = it.pos[2] - cg[2];
    ix += it.mass * (jx + dy * dy + dz * dz);
    iy += it.mass * (jy + dx * dx + dz * dz);
    iz += it.mass * (jz + dx * dx + dy * dy);
  }
  return [ix * 1e-9, iy * 1e-9, iz * 1e-9];
}

/**
 * What a silhouette does not show: antennas, wires, screws and gaps, and the slipstream that hits arms and motors faster than the craft flies. Fitted to ten
 * craft with a published top speed (150 to 170 km/h for a 5 inch, 105 to 145 for ducted ones, 50 to 85 for whoops), 1 % off on average and at most 15 %.
 * How far a craft leans at a speed follows: 10 degrees for 10 m/s and 45 for 26 m/s with a 5 inch. docs/PHYSICS.md, section 10.
 */
const ROUGH = 1.4;

/** Drag areas in m2 from the silhouettes, with the height and the fore-aft position of their centre (mm, build frame). */
export function dragAreas(l: Layout): { x: number; y: number; z: number; cy: number; cz: number } {
  const d = l.frame.design, whoop = d.build === 'whoop';
  const [bw, bh, bl] = l.battery_.size, md = l.motorDim;
  const L = l.zBack - l.zFront, W = l.width, gap = d.gap;
  const span = 2 * Math.max(...l.motors.map((m) => Math.abs(m[0])));
  const arms = l.motors.map(([x, z]) => Math.max(0, Math.hypot(x, z) - W * 0.45));
  const armA = whoop ? 0 : arms.reduce((a, b) => a + b, 0) * l.frame.arm_width_mm;
  // [area mm2 front, side, top, height of the centre, position fore-aft, drag coefficient]
  const parts: [number, number, number, number, number, number][] = [
    [bw * bh, bl * bh, whoop || !l.battery_.top ? bw * bl * 0.6 : Math.max(0, bw * bl - W * L * 0.8), l.battery_.pos[1], l.battery_.pos[2], 1.1],
    [4 * md.od * md.height * 0.72, 4 * md.od * md.height * 0.72, 4 * md.od * md.od * 0.45, md.height / 2, 0, 1.0],
    [span * l.frame.arm_thickness_mm * (whoop ? 0.6 : 1.1), span * l.frame.arm_thickness_mm * (whoop ? 0.6 : 1.1), armA, -l.frame.arm_thickness_mm / 2, 0, 1.15],
    whoop ? [W * gap * 0.8, L * gap * 0.8, W * L * 0.9, l.deckY + gap / 2, 0, 0.9] : [W * gap * 0.68 + W * 6, L * gap * 0.34 + L * 6, W * L * (d.topShape === 'bar' ? 0.72 : 0.86), l.deckY + gap / 2, 0, 1.1],
  ];
  if (l.duct) {
    const h = l.duct.y1 - l.duct.y0, D = 2 * l.duct.rOut, y = (l.duct.y0 + l.duct.y1) / 2, open = l.duct.style === 'carbon' ? 0.45 : 1;
    // Seen from above the rolled lip and the skin of the ring count, the flow through the disc belongs to the propeller model. This limits the top speed:
    // a ducted craft flies fast with its discs almost across the wind. Reviewers name 50 to 70 km/h for 65 mm whoops, about 85 for 75 mm, 140 to 150 for a
    // strong 3.5 inch cinewhoop.
    const rim = l.duct.rOut - l.duct.rIn + LIP[l.duct.style], skin = 8 * Math.PI * D * h * 0.015 * open;
    const spokes = whoop ? 4 * 3 * 2.2 * l.duct.rIn : 0; // the arms of other frames are above
    parts.push([2 * D * h * 1.45 * open, 2 * D * h * 1.45 * open, 4 * Math.PI * D * rim * 1.2 + skin + spokes, y, 0, whoop ? 0.75 : 0.9]);
  }
  if (l.hoopRadius) parts.push([4 * l.hoopRadius * 5, 4 * l.hoopRadius * 5, 8 * Math.PI * l.hoopRadius * 4, l.propY - 8, 0, 1.1]);
  let x = 0, y = 0, z = 0, my = 0, mz = 0;
  for (const [f, s, t, cy, cz, c] of parts) { const cd = c * ROUGH; z += f * cd; x += s * cd; y += t * cd; my += (f + s) * cd * cy; mz += s * cd * cz; }
  for (const e of l.extras_) {
    const a = e.part.cda_add * 1e6;
    x += a; z += a; y += a * 0.7; my += 2 * a * e.pos[1]; mz += a * e.pos[2];
  }
  if (l.canopy === 'full') { z *= 0.88; x *= 0.94; }
  return { x: x * 1e-6, y: y * 1e-6, z: z * 1e-6, cy: my / (x + z), cz: mz / x };
}

const CHEM = { lipo: 0, lihv: 1, liion: 2 } as const;
/** How far the lip of a duct stands out over its wall, mm. */
const LIP = { moulded: 1.5, tpu: 2.4, pc: 1.6, carbon: 0 } as const;
/**
 * How much of an ideal shroud a duct is. With a gap of 4 % of the radius little is left of the gain in thrust, and only part of the air that flies past is turned:
 * a ducted craft of 410 g with 3 inch props does 8 m/s when it leans by 25 degrees, and values of 0.7 and more would hold it back to 6.
 */
const DUCT = { moulded: 0.3, tpu: 0.35, pc: 0.3, carbon: 0.12 } as const;

export function toSimParams(c: DroneConfig, g?: GameplaySettings): Float32Array {
  const l = computeLayout(c);
  const out = new Float32Array(PARAM_COUNT);
  for (const d of PARAM_DEFS) out[d.index] = d.def;
  const set = (k: ParamKey, v: number) => { const d = PARAM_DEFS[P[k]]; out[P[k]] = Math.min(d.max, Math.max(d.min, v)); };
  const { motor, prop, battery, esc, fc, receiver, frame } = l;
  const mm = 1e-3, cg = l.cg;

  set('veh.mass', l.mass * 1e-3);
  const [ix, iy, iz] = inertia(l.items, cg);
  set('veh.i_pitch', ix); set('veh.i_yaw', iy); set('veh.i_roll', iz);
  l.motors.forEach(([x, z], i) => {
    const n = i as 0 | 1 | 2 | 3;
    set(`veh.m${n}_x`, (x - cg[0]) * mm); set(`veh.m${n}_y`, (l.propY - cg[1]) * mm); set(`veh.m${n}_z`, (z - cg[2]) * mm);
  });
  set('veh.props_out', c.props_out ? 1 : 0);

  const od = l.motorDim.od, mh = l.motorDim.height;
  set('motor.kv', motor.kv); set('motor.r', motor.r_ohm); set('motor.i0', motor.i0_a); set('motor.i0_v', motor.i0_v); set('motor.j', motor.rotor_inertia);
  set('motor.i_max', motor.i_max_a); set('motor.poles', motor.poles); set('motor.mass', motor.mass_g * 1e-3);
  set('motor.k_cool', 0.35 * (od * mh + od * od / 2) / (27.4 * 19.1 + 27.4 * 27.4 / 2) * (l.duct ? 0.85 : 1));

  set('esc.i_max', esc.i_max_a); set('esc.r_on', esc.r_on_ohm); set('esc.pwm_khz', esc.pwm_khz); set('esc.latency_us', esc.latency_us);

  const D = prop.diameter_in * 0.0254;
  set('prop.diameter', D); set('prop.pitch', prop.aero.pitch_in * 0.0254); set('prop.blades', prop.blades); set('prop.chord', prop.aero.chord_mm * mm); set('prop.mass', prop.mass_g * 1e-3);
  // J / (m D2): 0.058 for a sawn up 8 inch prop of 7.8 g (arXiv 2610.08177). The hub is a bigger share of small ones.
  const k2 = prop.diameter_in < 2 ? 0.048 : prop.diameter_in < 4.2 ? 0.053 : 0.058;
  set('prop.j', k2 * prop.mass_g * 1e-3 * D * D);
  set('prop.ct_scale', prop.ct_scale); set('prop.cq_scale', prop.cq_scale); set('prop.stiffness', prop.stiffness);
  set('prop.duct', l.duct ? DUCT[l.duct.style] : l.hoopRadius ? 0.04 : 0);

  set('batt.cells', battery.cells); set('batt.capacity_ah', battery.capacity_mah * 1e-3); set('batt.r_cell', battery.r_cell_ohm); set('batt.chem', CHEM[battery.chem]);

  const a = dragAreas(l);
  set('aero.cda_x', a.x); set('aero.cda_y', a.y); set('aero.cda_z', a.z);
  set('aero.cp_y', (a.cy - cg[1]) * mm); set('aero.cp_z', (a.cz - cg[2]) * mm * 0.5);
  set('aero.rot_drag', l.duct ? (l.duct.style === 'carbon' ? 1.3 : 1.8) : l.hoopRadius ? 1.7 : 1);

  // Gyro noise belongs to the chip, vibration to motor size, balance and mounting.
  set('imu.noise_dps', fc.gyro_noise_dps);
  set('imu.vibration', (motor.stator.startsWith('07') || motor.stator.startsWith('08') ? 1.25 : 1) * (prop.stiffness < 0.8 ? 1.1 : 1) * (prop.blades > 3 ? 0.9 : 1));
  set('imu.frame_res_hz', frame.resonance_hz);
  // Bolted carbon rings a while, plastic and foam swallow it. Estimates, nobody publishes them.
  set('imu.frame_damp', frame.design.build === 'whoop' ? 0.12 : l.duct ? 0.1 : 0.045);

  const rad = l.duct ? l.duct.rOut : l.hoopRadius || l.propRadius;
  const ext = l.motors.reduce(([hx, hz], [x, z]) => [Math.max(hx, Math.abs(x - cg[0])), Math.max(hz, Math.abs(z - cg[2]))], [0, 0]);
  const top = Math.max(l.battery_.top ? l.battery_.pos[1] + l.battery_.size[1] / 2 : 0, l.topPlateTop, l.camera_.pos[1] + l.camera_.size / 2, ...l.extras_.filter((e) => /cam/.test(e.part.design.form)).map((e) => e.pos[1] + e.part.size_mm[1] / 2));
  const skid = l.extras_.some((e) => e.part.design.form === 'skid') ? 11 : 0;
  const bottom = Math.min(l.bellyY, l.battery_.top ? l.bellyY : l.battery_.pos[1] - l.battery_.size[1] / 2, l.armBottom - skid, l.duct ? l.duct.y0 : 0);
  set('col.half_x', (ext[0] + rad) * mm); set('col.half_z', (ext[1] + rad) * mm); set('col.half_y', (top - bottom) / 2 * mm);
  set('col.body_top', (top - cg[1]) * mm); set('col.body_bottom', (bottom - cg[1]) * mm);
  set('col.guards', l.duct || l.hoopRadius ? 1 : 0);
  set('col.toughness', frame.toughness * (l.extras_.some((e) => e.part.design.form === 'bumper') ? 1.2 : 1) * (0.7 + 0.3 * prop.stiffness));
  set('col.restitution', l.duct?.style === 'tpu' ? 0.5 : l.duct ? 0.45 : 0.35);
  set('col.friction', l.duct?.style === 'tpu' ? 0.75 : 0.55);

  set('rx.rate_hz', receiver.rate_hz); set('rx.latency_ms', receiver.latency_ms); set('rx.jitter_ms', Math.min(20, 0.06 * 1000 / receiver.rate_hz));
  set('fc.looptime_khz', fc.looptime_khz); set('fc.pid_denom', fc.pid_denom);

  for (const [k, v] of Object.entries(c.tune)) if (k in P && v !== undefined) set(k as ParamKey, v);
  for (const [k, v] of Object.entries(c.overrides ?? {})) if (k in P && v !== undefined) set(k as ParamKey, v);
  if (g) {
    set('opt.damage', g.damage); set('opt.battery', g.battery); set('opt.motor_heat', g.motor_heat ? 1 : 0); set('opt.propwash', g.propwash); set('opt.ground_effect', g.ground_effect);
  }
  return out;
}
