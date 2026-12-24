// Where every component of a build sits. The 3D model, the mass and inertia tensor, the drag area and the collision box all read this one description,
// so what the pilot sees is what the physics flies. Units: millimetres and grams. x right, y up, z back, y = 0 is the top face of the arms (motor seat).
import type { DroneConfig, PartKind, Vec3 } from '../core/types';
import {
  hasPart, motorSize, part,
  type AntennaSpec, type BatterySpec, type CameraSpec, type EscSpec, type ExtraSpec, type FcSpec, type FrameSpec, type MotorSpec, type PropSpec, type ReceiverSpec, type VtxSpec,
} from './parts/index';

export interface MassItem {
  kind: PartKind | 'hardware';
  name: string;
  mass: number;
  /** Centre of the item. */
  pos: Vec3;
  /** Full extents before the yaw. Cylinders use [diameter, height, diameter]. */
  size: Vec3;
  shape: 'box' | 'cyl' | 'ring';
  /** Rotation about Y in radians, positive turns -Z towards -X. */
  yaw?: number;
}
export interface Parts {
  frame: FrameSpec; motor: MotorSpec; prop: PropSpec; battery: BatterySpec; esc: EscSpec; fc: FcSpec; camera: CameraSpec; vtx: VtxSpec; antenna: AntennaSpec; receiver: ReceiverSpec; extras: ExtraSpec[];
}
export interface Layout extends Parts {
  config: DroneConfig;
  /** Motor centres, Betaflight order. */
  motors: [x: number, z: number][];
  motorDim: ReturnType<typeof motorSize>;
  propRadius: number;
  hubHeight: number;
  /** Middle of the prop hub. */
  propY: number;
  armBottom: number;
  bellyY: number;
  /** Upper face of the deck that carries the stack. */
  deckY: number;
  topPlateY: number;
  topPlateTop: number;
  zFront: number; zBack: number; width: number;
  /** Outline half size of the electronics boards and their heights. */
  board: { stack: number; half: number; escY: number; fcY: number; aio: boolean };
  camera_: { pos: Vec3; tilt: number; size: number };
  vtx_: { pos: Vec3; inStack: boolean } | null;
  cap: { pos: Vec3; d: number; l: number } | null;
  battery_: { pos: Vec3; size: Vec3; top: boolean };
  antennas: { base: Vec3; dir: Vec3 }[];
  extras_: { part: ExtraSpec; pos: Vec3 }[];
  duct: { style: 'tpu' | 'pc' | 'moulded' | 'carbon'; rIn: number; rOut: number; y0: number; y1: number } | null;
  /** Clip-on hoops of the trainer guards. */
  hoopRadius: number;
  canopy: 'none' | 'low' | 'full';
  items: MassItem[];
  mass: number;
  cg: Vec3;
}

export function resolveParts(c: DroneConfig): Parts {
  const p = c.parts;
  return {
    frame: part(p.frame) as unknown as FrameSpec, motor: part(p.motor) as unknown as MotorSpec, prop: part(p.prop) as unknown as PropSpec, battery: part(p.battery) as unknown as BatterySpec,
    esc: part(p.esc) as unknown as EscSpec, fc: part(p.fc) as unknown as FcSpec, camera: part(p.camera) as unknown as CameraSpec, vtx: part(p.vtx) as unknown as VtxSpec,
    antenna: part(p.antenna) as unknown as AntennaSpec, receiver: part(p.receiver) as unknown as ReceiverSpec, extras: p.extras.filter(hasPart).map((id) => part(id) as unknown as ExtraSpec),
  };
}

const CARBON = 1.55e-3; // g/mm3
const LEAD_G = { ph2: 0.6, xt30: 5.5, xt60: 14, xt90: 32 };

export function computeLayout(c: DroneConfig): Layout {
  const P = resolveParts(c);
  const { frame, motor, prop, battery, esc, fc, camera, vtx, antenna, receiver, extras } = P;
  const d = frame.design;
  const whoop = d.build === 'whoop';
  const motorDim = motorSize(motor.stator);
  const propRadius = prop.diameter_in * 12.7;
  const hubHeight = prop.design.hub_mm * 0.5 + 0.6;
  const propY = motorDim.height + hubHeight / 2;
  const L = frame.body.length_mm, W = frame.body.width_mm;
  const ta = frame.arm_thickness_mm;

  const armBottom = -ta;
  const deckY = d.build === 'plate' ? d.mid : whoop ? 1 : 0;
  const bellyY = d.build === 'plate' ? armBottom - d.bottom : armBottom;
  const topPlateY = deckY + d.gap;
  const topPlateTop = d.topShape === 'none' || whoop ? topPlateY : topPlateY + d.top;
  const zFront = -L / 2, zBack = L / 2;

  // Electronics
  const stack = fc.stack_mm;
  const aio = esc.design.aio && fc.design.aio;
  const half = Math.max(stack, esc.stack_mm) / 2 + (stack > 30 ? 3.2 : 2.6);
  const escY = deckY + (whoop ? 4 : aio ? 5 : stack > 30 ? 5.5 : 4.5);
  const fcY = aio ? escY : escY + (stack > 30 ? 7 : 6);
  const board = { stack, half, escY, fcY, aio };

  // Camera between the side plates; its lens reaches out of the front.
  const camSize = camera.size_mm;
  const camY = whoop ? deckY + Math.max(8.5, d.gap * 0.85) : deckY + Math.max(camSize / 2 + 1.5, d.gap * 0.52);
  const camZ = whoop ? zFront + 4 : zFront + camSize * 0.42 + 2;
  const camera_ = { pos: [0, camY, camZ] as Vec3, tilt: c.camera_tilt_deg, size: camSize };

  // Capacitor and VTX go behind the stack when there is room, otherwise the VTX is the third floor of the stack.
  let rear = half + 2;
  let cap: Layout['cap'] = null;
  if (battery.cells >= 3 && !whoop && zBack - rear > 11) {
    const cd = battery.cells >= 6 ? (motorDim.d >= 20 ? 12.5 : 10) : 8;
    const behind = vtx.design.onboard ? 0 : vtx.size_mm[2] - 3;
    // On short frames the capacitor lies on top of the VTX instead of in front of it.
    const over = zBack - rear - cd - 2 < behind && zBack - rear >= behind;
    cap = { pos: [0, over ? Math.min(topPlateY - cd / 2 - 0.5, deckY + vtx.size_mm[1] + 4 + cd / 2) : deckY + cd / 2 + 1, rear + cd / 2 + 0.5], d: cd, l: Math.min(W - 9, cd * 2) };
    if (!over) rear += cd + 2;
  }
  let vtx_: Layout['vtx_'] = null;
  if (!vtx.design.onboard) {
    const [, vh, vl] = vtx.size_mm;
    if (!whoop && zBack - rear >= vl - 3) vtx_ = { pos: [0, deckY + 2.2 + vh / 2, rear + vl / 2], inStack: false };
    else vtx_ = { pos: [0, fcY + 4.5 + vh / 2, 0], inStack: true };
  }

  // Extras on the top plate push the battery back, like in real life.
  const topMount = c.battery_mount === 'top';
  const extras_: Layout['extras_'] = [];
  let frontClear = zFront + 2;
  for (const e of extras) {
    const [ew, eh, el] = e.size_mm;
    const f = e.design.form;
    let pos: Vec3 = [0, 0, 0];
    if (f === 'actioncam' || f === 'nakedcam' || f === 'thumbcam') {
      pos = [0, topPlateTop + eh / 2 + (f === 'thumbcam' ? 3 : 4.5), zFront + el / 2 - (f === 'thumbcam' ? 4 : 1)];
      if (topMount) frontClear = Math.max(frontClear, pos[2] + el / 2 + 4);
    } else if (f === 'gps') pos = [0, topPlateTop + eh / 2 + 3, zBack + el / 2 + 3];
    else if (f === 'ledbar') pos = [0, deckY + d.gap * 0.42, zBack + el / 2 + 2.5];
    else if (f === 'buzzer' || f === 'finder') pos = [whoop ? 0 : W / 2 - ew / 2 - 3, topPlateY - eh / 2 - 0.6, zBack - el / 2 - 8];
    else if (f === 'ndfilter') pos = [0, camY, camZ - camSize * 0.6 - 4];
    extras_.push({ part: e, pos });
  }
  const [bw, bh, bl] = battery.size_mm;
  const autoZ = topMount && frontClear > zFront + 2 ? Math.max(0, frontClear + bl / 2) : 0;
  const by = topMount ? topPlateTop + 2 + bh / 2 : (whoop ? armBottom - 2 : bellyY - 2) - bh / 2;
  const battery_ = { pos: [0, by + c.battery_offset_mm[1], autoZ + c.battery_offset_mm[0]] as Vec3, size: [bw, bh, bl] as Vec3, top: topMount };
  // Without a top plate (toothpicks) a top pack would sit on the canopy; it goes on top of the stack instead.
  if (topMount && d.topShape === 'none') battery_.pos[1] = topPlateY + 1.5 + bh / 2 + c.battery_offset_mm[1];

  // Antennas leave at the tail in a printed holder.
  const nAnt = antenna.design.form === 'cube' || antenna.design.form === 'whip' ? 1 : Math.max(vtx.design.antennas === 4 ? 4 : vtx.design.antennas, antenna.design.form === 'dipole' || antenna.id.includes('pair') || antenna.id.includes('hd') ? 2 : 1);
  const antennas: Layout['antennas'] = [];
  const lean = antenna.design.form === 'dipole' ? 0.95 : 0.6;
  for (let i = 0; i < nAnt; i++) {
    const side = nAnt === 1 ? 0 : i % 2 ? 1 : -1;
    const row = i >= 2 ? 1 : 0;
    const base: Vec3 = whoop ? [side * 5, fcY + 5, zBack - 4] : [side * Math.min(12, W * 0.28), row ? deckY + 5 : topPlateY - 5, zBack + (row ? 4 : 3)];
    const dir: Vec3 = [side * (antenna.design.form === 'dipole' ? 0.7 : 0.3), Math.cos(lean + row * 0.5), Math.sin(lean + row * 0.5)];
    const n = Math.hypot(...dir);
    antennas.push({ base, dir: [dir[0] / n, dir[1] / n, dir[2] / n] });
  }

  let duct: Layout['duct'] = null;
  if (d.duct) {
    const rIn = frame.prop_max_in * 12.7 + (whoop ? 0.5 : 1);
    const h = d.duct.height;
    const y1 = propY + (d.duct.style === 'carbon' ? h * 0.5 : h * 0.34);
    duct = { style: d.duct.style, rIn, rOut: rIn + d.duct.wall, y0: y1 - h, y1 };
  }
  const guard = extras.some((e) => e.design.form === 'guard');
  const hoopRadius = guard && !duct ? Math.max(propRadius, frame.prop_max_in * 12.7) + 7 : 0;

  const lay: Layout = {
    ...P, config: c, motors: frame.motors_mm, motorDim, propRadius, hubHeight, propY, armBottom, bellyY, deckY, topPlateY, topPlateTop, zFront, zBack, width: W, board, camera_, vtx_, cap, battery_, antennas, extras_, duct,
    hoopRadius, canopy: c.appearance.canopy, items: [], mass: 0, cg: [0, 0, 0],
  };
  lay.items = massItems(lay);
  let m = 0, x = 0, y = 0, z = 0;
  for (const it of lay.items) { m += it.mass; x += it.mass * it.pos[0]; y += it.mass * it.pos[1]; z += it.mass * it.pos[2]; }
  lay.mass = m;
  lay.cg = [x / m, y / m, z / m];
  return lay;
}

function massItems(l: Layout): MassItem[] {
  const { frame, motor, prop, battery, esc, fc, camera, vtx, antenna, receiver } = l;
  const d = frame.design, whoop = d.build === 'whoop';
  const out: MassItem[] = [];
  const L = l.zBack - l.zFront, W = l.width;
  const put = (kind: MassItem['kind'], name: string, mass: number, pos: Vec3, size: Vec3, shape: MassItem['shape'] = 'box', yaw = 0) => { if (mass > 0) out.push({ kind, name, mass, pos, size, shape, yaw }); };

  // Frame: volumes give the split, the catalogue mass gives the sum.
  const f: Omit<MassItem, 'kind'>[] = [];
  const armY = (0 + l.armBottom) / 2;
  if (!whoop) {
    const root = Math.min(W, 46) * 0.34;
    for (const [mx, mz] of l.motors) {
      const len = Math.hypot(mx, mz) - root + frame.motor_mount_mm * 0.6, a = Math.atan2(-mx, -mz), mid = root + len / 2;
      f.push({ name: 'arm', mass: len * frame.arm_width_mm * frame.arm_thickness_mm * CARBON * (d.arm === 'straight' ? 1.05 : 0.95), pos: [-Math.sin(a) * mid, armY, -Math.cos(a) * mid], size: [frame.arm_width_mm, frame.arm_thickness_mm, len], shape: 'box', yaw: a });
    }
    const plateL = d.build === 'plate' ? L * 0.86 : L * 0.8;
    f.push({ name: 'bottom plate', mass: plateL * W * d.bottom * 0.62 * CARBON, pos: [0, l.bellyY + d.bottom / 2, 0], size: [W, d.bottom, plateL], shape: 'box' });
    if (d.mid) f.push({ name: 'mid plate', mass: L * 0.5 * W * d.mid * 0.6 * CARBON, pos: [0, d.mid / 2, 0], size: [W, d.mid, L * 0.5], shape: 'box' });
    if (d.topShape !== 'none') f.push({ name: 'top plate', mass: L * W * d.top * (d.topShape === 'bar' ? 0.42 : 0.6) * CARBON, pos: [0, l.topPlateY + d.top / 2, 0], size: [W, d.top, L], shape: 'box' });
    if (d.side !== 'none' && d.side !== 'pod') f.push({ name: 'camera plates', mass: 2 * 34 * d.gap * 2 * 0.6 * CARBON, pos: [0, l.deckY + d.gap / 2, l.zFront + 16], size: [W * 0.7, d.gap, 30], shape: 'box' });
    f.push({ name: 'standoffs and screws', mass: d.standoffs * d.gap * 0.045 + d.standoffs * 2 * 0.55, pos: [0, l.deckY + d.gap / 2, 0], size: [W, d.gap, L * 0.85], shape: 'box' });
  } else {
    f.push({ name: 'centre', mass: 0.35, pos: [0, 0, 0], size: [W, 3, W], shape: 'box' });
  }
  if (l.duct) for (const [mx, mz] of l.motors) {
    const dens = l.duct.style === 'carbon' ? 1.0e-3 : 1.1e-3;
    f.push({ name: 'duct', mass: 2 * Math.PI * l.duct.rIn * (l.duct.y1 - l.duct.y0) * (l.duct.rOut - l.duct.rIn) * dens * (whoop ? 0.55 : 0.8), pos: [mx, (l.duct.y0 + l.duct.y1) / 2, mz], size: [2 * l.duct.rOut, l.duct.y1 - l.duct.y0, 2 * l.duct.rOut], shape: 'ring' });
  }
  const sum = f.reduce((a, b) => a + b.mass, 0);
  for (const it of f) out.push({ ...it, kind: 'frame', mass: it.mass * frame.mass_g / sum });

  const md = l.motorDim;
  for (const [mx, mz] of l.motors) {
    put('motor', 'motor', motor.mass_g, [mx, md.height * 0.47, mz], [md.od, md.height, md.od], 'cyl');
    put('prop', 'prop', prop.mass_g, [mx, l.propY, mz], [prop.diameter_in * 25.4 * 0.7, 3, prop.diameter_in * 25.4 * 0.7], 'cyl');
  }
  put('battery', 'battery', battery.mass_g, l.battery_.pos, l.battery_.size);
  const b2 = l.board.half * 2;
  put('esc', 'esc', esc.mass_g, [0, l.board.escY, 0], [b2, 4, b2]);
  put('fc', 'fc', fc.mass_g, [0, l.board.fcY, 0], [b2, 4, b2]);
  put('camera', 'camera', camera.mass_g, l.camera_.pos, [l.camera_.size, l.camera_.size, l.camera_.size]);
  put('vtx', 'vtx', vtx.mass_g, l.vtx_?.pos ?? [0, l.board.fcY, 0], vtx.size_mm);
  for (const a of l.antennas) {
    const len = antenna.design.length_mm;
    const m = antenna.mass_g / (antenna.design.form === 'dipole' || antenna.id.includes('hd') ? 2 : 1);
    put('antenna', 'antenna', m, [a.base[0] + a.dir[0] * len * 0.6, a.base[1] + a.dir[1] * len * 0.6, a.base[2] + a.dir[2] * len * 0.6], [8, len * 0.8, 8]);
  }
  put('receiver', 'receiver', receiver.mass_g, [0, l.deckY + 3, whoop ? 0 : l.zBack - 8], [12, 3, 18]);
  for (const e of l.extras_) {
    const perMotor = ['skid', 'bumper', 'guard', 'armled'].includes(e.part.design.form);
    if (!perMotor) { put('extra', e.part.id, e.part.mass_g, e.pos, e.part.size_mm); continue; }
    for (const [mx, mz] of l.motors) {
      const k = e.part.design.form === 'armled' ? 0.55 : 1;
      const ring = e.part.design.form === 'guard';
      const s: Vec3 = ring ? [2 * l.hoopRadius, 6, 2 * l.hoopRadius] : e.part.size_mm;
      put('extra', e.part.id, e.part.mass_g / 4, [mx * k, ring ? l.propY - 10 : l.armBottom - 3, mz * k], s, ring ? 'ring' : 'box');
    }
  }

  // Everything nobody lists: leads, capacitor, prop nuts, motor screws, strap, printed antenna holder, solder, foam and zip ties.
  if (whoop) {
    put('hardware', 'plug and screws', LEAD_G.ph2 * battery.cells + 0.4, [0, l.board.escY, l.zBack - 4], [8, 5, 10]);
  } else {
    const k = frame.wheelbase_mm / 225;
    put('hardware', 'battery lead', LEAD_G[battery.design.plug], [0, l.topPlateY - 4, l.zBack - 16], [20, 14, 34]);
    if (l.cap) put('hardware', 'capacitor', l.cap.d ** 2 * l.cap.l * 1.6e-3, l.cap.pos, [l.cap.l, l.cap.d, l.cap.d]);
    for (const [mx, mz] of l.motors) put('hardware', 'motor screws and nut', md.d < 14 ? 0.35 : md.d < 20 ? 0.9 : 2.3, [mx, 6, mz], [10, 12, 10]);
    put('hardware', 'strap and pad', Math.min(16, 11 * k * k), [0, l.battery_.pos[1], l.battery_.pos[2]], [l.battery_.size[0] + 3, l.battery_.size[1] + 6, 30]);
    if (md.d >= 14) put('hardware', 'antenna holder', 6.5 * k, [0, l.topPlateY - 6, l.zBack + 2], [30, 14, 10]);
    put('hardware', 'wires and solder', 5.5 * k * k, [0, l.deckY + 4, 0], [b2 + 10, 6, b2 + 10]);
  }
  if (l.canopy !== 'none') {
    const m = whoop ? (l.canopy === 'full' ? 1.25 : 0.9) : (l.canopy === 'full' ? 1 : 0.6) * W * L * 0.0011 * (d.topShape === 'none' ? 1.4 : 1.6);
    put('hardware', 'canopy', m, [0, whoop ? l.deckY + 9 : l.topPlateY - 4, whoop ? -3 : -L * 0.15], [W, d.gap, L * 0.7]);
  }
  return out;
}
