import type { DroneConfig, DroneStats, L10n } from '../core/types';
import type { Performance } from '../sim/api';
import { computeLayout, type Layout } from './layout';
import { hasPart } from './parts/index';
import { L } from './parts/util';

type Issue = DroneStats['issues'][number];
/** Cell voltage of a pack fresh from the charger. */
const FULL = { lipo: 4.19, lihv: 4.34, liion: 4.17 };

/**
 * Rough static thrust of one motor in grams and its bus current at full throttle, from the motor equation and momentum theory.
 * Good to about 12 percent, enough to warn about a bad combination without running the simulator.
 */
export function estimateThrust(l: Layout): { thrust_g: number; current_a: number; rpm: number } {
  const { motor, prop, battery } = l, D = prop.diameter_in * 0.0254, rho = 1.225, size = D / 0.127;
  const pitch = Math.min(1.25, prop.aero.pitch_in / prop.diameter_in) / 0.7;
  const solidity = prop.blades * prop.aero.chord_mm * 1e-3 / (Math.PI * D / 2) / 0.15;
  // Power laws fitted to the blade element model of am-vehicle over every prop near the size of every preset (3.5 % rms).
  const ct = 0.195 * pitch ** 0.906 * solidity ** 0.633 * size ** 0.076 * prop.ct_scale * (l.duct ? 1.05 : 1);
  const cp = 0.0953 * pitch ** 1.361 * solidity ** 0.91 * size ** -0.06 * prop.cq_scale * (l.duct ? 0.985 : 1);
  const kt = 60 / (2 * Math.PI * motor.kv), rPack = battery.r_cell_ohm * battery.cells, v0 = FULL[battery.chem] * battery.cells;
  // Hot copper, the FETs and the commutation reactance that grows with speed, as in motor.rs.
  const warm = motor.r_ohm * 1.5 + l.esc.r_on_ohm, react = motor.r_ohm * 0.63e-4 * Math.max(1, motor.mass_g / 33) ** 0.54 * motor.poles * Math.PI;
  let lo = 0, hi = motor.kv * v0 / 60, i = 0;
  // Find the speed where motor torque equals prop torque; four motors share the pack.
  for (let k = 0; k < 34; k++) {
    const n = (lo + hi) / 2;
    i = cp * rho * n * n * D ** 5 / (2 * Math.PI) / kt + motor.i0_a * (0.25 + 0.75 * n * 60 / motor.kv / motor.i0_v);
    i *= 1 + (i / (4 * motor.i_max_a)) ** 2;
    if (v0 - 4 * i * rPack - i * (warm + react * n) > n * 60 / motor.kv) lo = n; else hi = n;
  }
  const n = (lo + hi) / 2;
  return { thrust_g: ct * rho * n * n * D ** 4 / 9.80665 * 1000, current_a: i, rpm: n * 60 };
}

export function checkCompatibility(c: DroneConfig): DroneStats['issues'] {
  const out: Issue[] = [];
  const err = (text: L10n) => out.push({ level: 'error', text }), warn = (text: L10n) => out.push({ level: 'warn', text });
  const { extras, ...single } = c.parts;
  const missing = [...Object.values(single), ...extras].filter((id) => !hasPart(id));
  if (missing.length) {
    err(L(`Unknown part: ${missing.join(', ')}. Pick a replacement.`, `Bilinmeyen parça: ${missing.join(', ')}. Yerine başka bir parça seç.`));
    if (Object.values(single).some((id) => !hasPart(id))) return out;
  }
  const l = computeLayout(c);
  const { frame, motor, prop, battery, esc, fc, camera, vtx } = l;
  const inch = (v: number) => (v < 2 ? `${Math.round(v * 25.4)} mm` : `${+v.toFixed(1)}"`), tr = (v: number | string) => String(v).replace(/\./g, ',');

  if (prop.diameter_in > frame.prop_max_in + 0.03) err(L(`${inch(prop.diameter_in)} props do not fit, this frame takes up to ${inch(frame.prop_max_in)}.`, `${tr(inch(prop.diameter_in))} pervane sığmaz, bu gövde en fazla ${tr(inch(frame.prop_max_in))} alır.`));
  else if (prop.diameter_in < frame.prop_max_in * 0.72) warn(L('The props are small for this frame, it will feel heavy.', 'Pervaneler bu gövdeye göre küçük, drone ağır hissettirir.'));
  // Neighbouring discs must not touch.
  let gap = Infinity;
  l.motors.forEach((a, i) => l.motors.slice(i + 1).forEach((b) => { gap = Math.min(gap, Math.hypot(a[0] - b[0], a[1] - b[1])); }));
  if (gap < 2 * l.propRadius + 1) err(L('The prop discs overlap.', 'Pervane alanları birbirine giriyor.'));

  if (Math.abs(motor.mount_mm - frame.motor_mount_mm) > 0.1) {
    const text = L(`Motor bolt pattern ${motor.mount_mm} mm, arms are drilled for ${frame.motor_mount_mm} mm.`, `Motor vida aralığı ${tr(motor.mount_mm)} mm, kollar ${tr(frame.motor_mount_mm)} mm delikli.`);
    if (Math.abs(motor.mount_mm - frame.motor_mount_mm) > 3.5) err(text); else warn(text);
  }
  if (!frame.stack_mm.includes(fc.stack_mm)) err(L(`The flight controller is ${fc.stack_mm} mm, the frame has holes for ${frame.stack_mm.join(' / ')} mm.`, `Uçuş kontrolcüsü ${tr(fc.stack_mm)} mm, gövdede ${tr(frame.stack_mm.join(' / '))} mm delik var.`));
  if (!frame.stack_mm.includes(esc.stack_mm)) err(L(`The ESC is ${esc.stack_mm} mm, the frame has holes for ${frame.stack_mm.join(' / ')} mm.`, `ESC ${tr(esc.stack_mm)} mm, gövdede ${tr(frame.stack_mm.join(' / '))} mm delik var.`));
  if (fc.stack_mm !== esc.stack_mm) warn(L('FC and ESC have different hole patterns, you need an adapter plate.', 'FC ve ESC delik aralıkları farklı, adaptör plaka gerekir.'));
  if (fc.design.aio !== esc.design.aio) warn(L('Half of an all-in-one board without its other half. It works in here, on a real bench you would need the pair.', 'Hepsi bir arada kartın sadece yarısı seçili. Burada çalışır ama gerçekte ikisi birlikte gelir.'));

  const range = ([a, b]: [number, number]) => (a === b ? `${a}S` : `${a}-${b}S`);
  if (battery.cells > motor.cells[1]) err(L(`${battery.cells}S is too much for this motor (${range(motor.cells)}). It will burn.`, `${battery.cells}S bu motora fazla (${range(motor.cells)}). Yanar.`));
  else if (battery.cells < motor.cells[0]) warn(L(`This motor is wound for ${range(motor.cells)}, on ${battery.cells}S it stays lazy.`, `Bu motorun sargısı ${range(motor.cells)} için, ${battery.cells}S ile uyuşuk kalır.`));
  if (battery.cells > esc.cells[1]) err(L(`${battery.cells}S kills this ESC (${range(esc.cells)}).`, `${battery.cells}S bu ESC’yi yakar (${range(esc.cells)}).`));
  else if (battery.cells < esc.cells[0]) err(L(`The ESC does not start on ${battery.cells}S (${range(esc.cells)}).`, `ESC ${battery.cells}S ile açılmaz (${range(esc.cells)}).`));

  const t = estimateThrust(l), twr = 4 * t.thrust_g / l.mass;
  if (t.current_a > esc.i_max_a * 1.35) err(L(`About ${Math.round(t.current_a)} A per motor at full throttle, the ESC is rated ${esc.i_max_a} A.`, `Tam gazda motor başına yaklaşık ${Math.round(t.current_a)} A çekilir, ESC ${esc.i_max_a} A’lik.`));
  else if (t.current_a > esc.i_max_a * 1.08) warn(L(`Full throttle bursts of ${Math.round(t.current_a)} A are over the ESC rating of ${esc.i_max_a} A.`, `Tam gazda ${Math.round(t.current_a)} A, ESC’nin ${esc.i_max_a} A sınırının üstünde.`));
  if (t.current_a > motor.i_max_a * 1.3) warn(L(`The prop asks for ${Math.round(t.current_a)} A, the motor is good for ${motor.i_max_a} A. Expect heat.`, `Pervane ${Math.round(t.current_a)} A istiyor, motorun sınırı ${motor.i_max_a} A. Isınır.`));
  const packA = 4 * t.current_a, c_ = packA / (battery.capacity_mah * 1e-3);
  // Full throttle lasts seconds: a pack may give half as much again as its rating, Li-ion cells more than twice.
  if (c_ > battery.c_rating * (battery.chem === 'liion' ? 2.3 : 1.5)) warn(L(`The pack would have to deliver ${Math.round(c_)}C, expect heavy voltage sag.`, `Bataryanın ${Math.round(c_)}C vermesi gerekir, voltaj ciddi çöker.`));
  if (twr < 1.4) err(L(`Thrust to weight is only ${twr.toFixed(1)}:1, it barely leaves the ground.`, `İtki/ağırlık oranı sadece ${tr(twr.toFixed(1))}:1, yerden zor kalkar.`));
  else if (twr < 2.4) warn(L(`Thrust to weight is ${twr.toFixed(1)}:1, fine for cruising, not for acro.`, `İtki/ağırlık oranı ${tr(twr.toFixed(1))}:1, gezinti için olur, akro için az.`));

  if (camera.size_mm > frame.design.cam_mm + 1) err(L(`The ${camera.size_mm} mm camera does not fit between the ${frame.design.cam_mm} mm plates.`, `${camera.size_mm} mm kamera ${frame.design.cam_mm} mm yuvaya sığmaz.`));
  if (camera.feed !== vtx.system) err(L('Camera and video transmitter speak different systems.', 'Kamera ile görüntü vericisi farklı sistemlerden.'));
  if (l.vtx_?.inStack && frame.design.build !== 'whoop' && l.vtx_.pos[1] + vtx.size_mm[1] / 2 > l.topPlateY) warn(L('The VTX is taller than the space over the stack.', 'VTX, stack üstündeki boşluktan daha yüksek.'));
  if (!l.battery_.top && frame.design.build !== 'whoop' && !l.extras_.some((e) => e.part.design.form === 'skid')) warn(L('A battery under the belly without skids will take every landing.', 'Ayak olmadan alta takılan batarya her inişin darbesini alır.'));
  if (frame.design.build === 'whoop' && l.battery_.top) warn(L('Whoops carry the pack underneath, on top the board gets no air.', 'Whoop bataryayı altta taşır, üstte olunca kart havasız kalır.'));
  const cgOff = l.cg[2] - l.motors.reduce((a, m) => a + m[1], 0) / 4;
  if (Math.abs(cgOff) > frame.wheelbase_mm * 0.045) warn(cgOff > 0
    ? L(`Tail heavy by ${Math.round(cgOff)} mm, move the battery forward.`, `Ağırlık merkezi ${Math.round(cgOff)} mm geride, bataryayı öne al.`)
    : L(`Nose heavy by ${Math.round(-cgOff)} mm, move the battery back.`, `Ağırlık merkezi ${Math.round(-cgOff)} mm önde, bataryayı geri al.`));
  const cams = l.extras_.filter((e) => ['actioncam', 'nakedcam', 'thumbcam'].includes(e.part.design.form));
  if (cams.length > 1) err(L('Only one action camera fits on the nose.', 'Buruna sadece bir aksiyon kamerası sığar.'));
  if (cams.length && (frame.design.topShape === 'none' || frame.design.build === 'whoop')) err(L('There is no top plate to carry the action camera.', 'Aksiyon kamerasını taşıyacak üst plaka yok.'));
  if (l.battery_.top && l.battery_.pos[2] + battery.size_mm[2] / 2 > l.zBack + 14) warn(L('The battery hangs over the tail.', 'Batarya kuyruktan dışarı taşıyor.'));
  if (l.extras.some((e) => e.design.form === 'guard') && frame.guards) warn(L('The frame already protects its props, the hoops are dead weight.', 'Gövde zaten pervaneleri koruyor, halkalar boşuna yük.'));
  return out;
}

/** Garage numbers from the simulator plus price and compatibility. */
export function droneStats(c: DroneConfig, perf: Performance): DroneStats {
  const { max_speed_ms, ...rest } = perf;
  return { ...rest, max_speed_kmh: max_speed_ms * 3.6, price_usd: priceOf(c), issues: checkCompatibility(c) };
}
export function priceOf(c: DroneConfig): number {
  const l = computeLayout(c);
  const one = l.frame.price_usd + l.motor.price_usd * 4 + l.prop.price_usd + l.battery.price_usd + l.esc.price_usd + l.fc.price_usd + l.camera.price_usd + l.vtx.price_usd + l.antenna.price_usd + l.receiver.price_usd;
  return one + l.extras.reduce((a, e) => a + e.price_usd, 0);
}
