import type { DroneAppearance, DroneConfig, L10n, TuneParams } from '../core/types';
import { L } from './parts/util';

/** Actual rates: centre sensitivity and full stick rate in deg/s, expo in percent. */
export function rates(center: number, max: number, expo: number, yaw: [number, number, number] = [center, max * 0.85, expo]): TuneParams {
  return {
    'rates.type': 3, 'rates.rc_roll': center / 10, 'rates.rc_pitch': center / 10, 'rates.rc_yaw': Math.round(yaw[0] / 10), 'rates.super_roll': max / 10, 'rates.super_pitch': max / 10, 'rates.super_yaw': Math.round(yaw[1] / 10),
    'rates.expo_roll': expo, 'rates.expo_pitch': expo, 'rates.expo_yaw': yaw[2],
  };
}
type Gains = [p: number, i: number, d: number, dmax: number, f: number];
/** PID block in the order people read it in the Configurator. */
export function pids(roll: Gains, pitch: Gains, yaw: [p: number, i: number, f: number]): TuneParams {
  return {
    'fc.p_roll': roll[0], 'fc.i_roll': roll[1], 'fc.d_roll': roll[2], 'fc.d_max_roll': roll[3], 'fc.f_roll': roll[4],
    'fc.p_pitch': pitch[0], 'fc.i_pitch': pitch[1], 'fc.d_pitch': pitch[2], 'fc.d_max_pitch': pitch[3], 'fc.f_pitch': pitch[4],
    'fc.p_yaw': yaw[0], 'fc.i_yaw': yaw[1], 'fc.f_yaw': yaw[2],
  };
}
/**
 * Filter block: gyro lowpass range, D term range, dynamic notch count and range. The RPM filter takes the motors out, so one narrow dynamic notch is
 * left for the frame. That is also what the Configurator offers, every further notch costs phase and with it the grip in propwash.
 */
function filters(gMin: number, gMax: number, g2: number, dMin: number, dMax: number, d2: number, notch: number, nMin = 100, nMax = 600): TuneParams {
  return {
    'fc.gyro_lpf1_dyn_min': gMin, 'fc.gyro_lpf1_dyn_max': gMax, 'fc.gyro_lpf2_hz': g2, 'fc.dterm_lpf1_dyn_min': dMin, 'fc.dterm_lpf1_dyn_max': dMax, 'fc.dterm_lpf2_hz': d2,
    'fc.dyn_notch_count': notch, 'fc.dyn_notch_q': notch === 1 ? 500 : 300, 'fc.dyn_notch_min': nMin, 'fc.dyn_notch_max': nMax,
  };
}
const look = (a: Partial<DroneAppearance>): DroneAppearance => ({
  frame_color: '#c9ccd1', arm_color: '#2a2b2e', prop_color: '#d8e4ea', motor_color: '#17181b', tpu_color: '#1c1d20', strap_color: '#17181b', led_color: '#29c4ff', led_mode: 'solid', canopy: 'none', carbon_finish: 'matte', ...a,
});
export const DEFAULT_APPEARANCE = look({});

interface PresetRow { id: string; name: string; blurb: L10n; parts: DroneConfig['parts']; tilt: number; fov: number; mount?: 'top' | 'bottom'; offset?: [number, number]; out?: boolean; tune: TuneParams; look: Partial<DroneAppearance> }
const preset = (r: PresetRow): DroneConfig => ({
  version: 1, id: r.id, name: r.name, preset: true, blurb: r.blurb, parts: r.parts, props_out: r.out ?? true, camera_tilt_deg: r.tilt, camera_fov_deg: r.fov, battery_mount: r.mount ?? 'top', battery_offset_mm: r.offset ?? [0, 0],
  tune: r.tune, appearance: look(r.look),
});

export const PRESETS: DroneConfig[] = [
  preset({
    id: 'vanta-5-freestyle', name: 'Vanta 5', tilt: 25, fov: 155,
    blurb: L('The five inch 6S all-rounder. If you fly one drone in AIRMODE, fly this one.', 'Beş inç 6S, her işin drone\'u. AIRMODE\'da tek drone uçuracaksan bu olsun.'),
    parts: { frame: 'vanta-5', motor: 'vanta-2207-1950', prop: 'skarn-5136', battery: 'kor-6s-1300', esc: 'kuvars-4in1-55', fc: 'kuvars-f7-pro', camera: 'telgraf-air', vtx: 'telgraf-air-pro', antenna: 'tepe-stub', receiver: 'elr-nano-250', extras: ['gps-m10', 'tpu-skids'] },
    tune: { ...pids([48, 80, 36, 46, 85], [50, 84, 41, 52, 90], [50, 72, 38]), ...rates(130, 800, 40, [110, 650, 40]), ...filters(250, 500, 500, 75, 150, 150, 1), 'fc.dyn_idle_min_rpm': 35, 'fc.throttle_boost': 5, 'fc.vbat_sag_comp': 0 },
    look: { frame_color: '#d9542b', prop_color: '#8cc3da', tpu_color: '#d9542b', strap_color: '#d9542b', led_color: '#ff6a2a' },
  }),
  preset({
    id: 'bando-4s', name: 'Bando 4S', tilt: 28, fov: 150,
    blurb: L('Analog, 4S, scratched carbon. The way a generation learned to fly abandoned buildings.', 'Analog, 4S, çizik karbon. Bir neslin terk edilmiş binalarda uçmayı öğrendiği set.'),
    parts: { frame: 'halden-apex5', motor: 'ferrox-2306-2450', prop: 'skarn-5131', battery: 'kor-4s-1500', esc: 'nodewerk-4in1-45', fc: 'nodewerk-f7', camera: 'kivilcim-micro', vtx: 'telsiz-800', antenna: 'tepe-pagoda', receiver: 'elr-nano-250', extras: ['cam-actio-naked', 'tpu-bumpers'] },
    tune: { ...pids([60, 90, 42, 54, 90], [64, 94, 48, 62, 95], [54, 80, 45]), ...rates(140, 860, 45, [120, 680, 45]), ...filters(225, 450, 450, 70, 140, 140, 1), 'fc.dyn_idle_min_rpm': 32, 'fc.motor_idle': 5.5 },
    look: { frame_color: '#e8c12f', prop_color: '#e8503a', tpu_color: '#e8c12f', strap_color: '#232428', carbon_finish: 'gloss', led_mode: 'off' },
  }),
  preset({
    id: 'race-5', name: 'Kırlangıç Race', tilt: 45, fov: 150,
    blurb: L('Stretched, stiff, 1 kHz radio. Built to brake late and leave the corner first.', 'Uzun, sert, 1 kHz kumanda. Geç frenlemek ve virajdan ilk çıkmak için.'),
    parts: { frame: 'kirlangic-5r', motor: 'halcyon-2207-2150', prop: 'cutlas-4943', battery: 'dalga-6s-1100', esc: 'nodewerk-4in1-50-20', fc: 'nodewerk-h7-mini', camera: 'iridia-race', vtx: 'iridia-link-race', antenna: 'tepe-stub', receiver: 'elr-podium-1000', extras: ['led-arms'] },
    tune: { ...pids([40, 80, 26, 33, 85], [44, 86, 31, 39, 90], [48, 78, 55]), ...rates(170, 620, 20, [150, 540, 15]), ...filters(300, 600, 600, 90, 180, 180, 1, 125, 600), 'fc.dyn_idle_min_rpm': 40, 'fc.ff_boost': 18, 'fc.ff_smooth_factor': 40, 'fc.throttle_boost': 7, 'fc.tpa_rate': 70 },
    look: { frame_color: '#19c37d', arm_color: '#26282b', prop_color: '#45e6a4', tpu_color: '#19c37d', strap_color: '#101114', led_color: '#19ff8c', carbon_finish: 'gloss' },
  }),
  preset({
    id: 'spec-race', name: 'Liga Spec', tilt: 40, fov: 150,
    blurb: L('Same parts for everybody, throttle capped by the rule book. Only the pilot makes the difference.', 'Herkeste aynı parça, gaz yönetmelikle sınırlı. Farkı sadece pilot yaratır.'),
    parts: { frame: 'lig-5', motor: 'halcyon-2207_5-1850', prop: 'fir-5043', battery: 'kor-6s-1050', esc: 'nodewerk-4in1-60r', fc: 'nodewerk-h7-podium', camera: 'kivilcim-micro', vtx: 'telsiz-race', antenna: 'tepe-stub', receiver: 'elr-nano-500', extras: ['led-arms'] },
    tune: { ...pids([48, 82, 33, 43, 85], [52, 88, 39, 50, 90], [48, 76, 45]), ...rates(150, 600, 20, [130, 520, 15]), ...filters(275, 550, 550, 80, 160, 160, 1), 'fc.dyn_idle_min_rpm': 36, 'rates.thr_limit_type': 2, 'rates.thr_limit_pct': 85 },
    look: { frame_color: '#3a7bff', prop_color: '#4a8dff', tpu_color: '#1d57d6', strap_color: '#1d57d6', led_color: '#3a7bff' },
  }),
  preset({
    id: 'cinewhoop-3', name: 'Kozalak Cine', tilt: 15, fov: 155, out: false,
    blurb: L('Three inch cinewhoop with soft ducts. Slow, smooth and polite around people.', 'Yumuşak halkalı üç inç cinewhoop. Yavaş, akıcı ve insan yanında kibar.'),
    parts: { frame: 'kozalak-3', motor: 'tulpar-1507-2700', prop: 'skarn-d76-5', battery: 'gridcell-6s-850', esc: 'kuvars-aio-35a', fc: 'kuvars-one-f7', camera: 'telgraf-air', vtx: 'telgraf-air-lite-u', antenna: 'tepe-cube', receiver: 'elr-chip', extras: ['cam-actio-naked'] },
    tune: { ...pids([60, 72, 50, 63, 50], [64, 76, 56, 70, 55], [58, 75, 28]), ...rates(50, 400, 25, [60, 350, 20]), ...filters(225, 450, 450, 75, 150, 150, 1, 90, 500), 'fc.dyn_idle_min_rpm': 45, 'fc.motor_idle': 6.5, 'fc.tpa_rate': 50, 'fc.ff_smooth_factor': 75 },
    look: { frame_color: '#d8d2c4', prop_color: '#6e7680', tpu_color: '#2b2d31', motor_color: '#494d55', strap_color: '#d8d2c4', led_mode: 'off' },
  }),
  preset({
    id: 'whoop-65', name: 'Moth 65', tilt: 22, fov: 160, mount: 'bottom', out: false,
    blurb: L('Twenty seven grams of living room chaos. Bumps into everything, breaks nothing.', 'Yirmi yedi gramlık salon kaosu. Her şeye çarpar, hiçbir şeyi kırmaz.'),
    parts: { frame: 'moth-65', motor: 'pirpir-0802-25000', prop: 'fir-31-3', battery: 'kor-1s-300', esc: 'nodewerk-aio-12a', fc: 'mote-g4-air', camera: 'kivilcim-nano', vtx: 'telsiz-25', antenna: 'tepe-whip', receiver: 'elr-onboard', extras: [] },
    tune: { ...pids([62, 78, 40, 50, 65], [66, 82, 45, 56, 70], [65, 75, 25]), ...rates(120, 850, 45, [110, 650, 40]), ...filters(300, 600, 600, 90, 180, 180, 1, 150, 700), 'fc.dyn_idle_min_rpm': 0, 'fc.motor_idle': 7, 'fc.tpa_rate': 40, 'fc.thrust_linear': 20, 'fc.vbat_sag_comp': 80 },
    look: { frame_color: '#f2f3f5', arm_color: '#f2f3f5', prop_color: '#ff8a2b', tpu_color: '#ff8a2b', motor_color: '#b02a30', canopy: 'full', led_color: '#ff5a2a' },
  }),
  preset({
    id: 'whoop-75', name: 'Moth 75 2S', tilt: 25, fov: 160, mount: 'bottom', out: false,
    blurb: L('More motor, more cells, still a whoop. Loves gardens and warehouses.', 'Daha çok motor, daha çok hücre, yine de whoop. Bahçeyi ve depoyu sever.'),
    parts: { frame: 'moth-75', motor: 'ferrox-1002-14300', prop: 'fir-40-3', battery: 'kor-2s-300', esc: 'nodewerk-aio-12a', fc: 'mote-g4-air', camera: 'kivilcim-nano-pro', vtx: 'telsiz-25', antenna: 'tepe-whip', receiver: 'elr-onboard', extras: [] },
    tune: { ...pids([52, 76, 34, 42, 65], [56, 80, 38, 47, 70], [55, 68, 22]), ...rates(120, 820, 40, [110, 650, 40]), ...filters(275, 550, 550, 80, 160, 160, 1, 130, 700), 'fc.dyn_idle_min_rpm': 80, 'fc.motor_idle': 6.5, 'fc.tpa_rate': 50, 'fc.vbat_sag_comp': 50 },
    look: { frame_color: '#22252b', arm_color: '#22252b', prop_color: '#38d0ff', tpu_color: '#38d0ff', motor_color: '#c0762b', canopy: 'full', led_color: '#38d0ff' },
  }),
  preset({
    id: 'toothpick-3', name: 'Sivri 3', tilt: 25, fov: 155,
    blurb: L('Under a hundred and fifty grams with three inch props. Floats, darts, forgives.', 'Üç inç pervaneyle yüz elli gram altı. Süzülür, fırlar, affeder.'),
    parts: { frame: 'sivri-3', motor: 'halcyon-1204-5000', prop: 'skarn-3018-2', battery: 'gridcell-4s-450', esc: 'nodewerk-aio-20a', fc: 'mote-f7-micro', camera: 'kivilcim-nano-pro', vtx: 'telsiz-200', antenna: 'tepe-micro', receiver: 'elr-chip', extras: [] },
    tune: { ...pids([36, 62, 31, 40, 65], [40, 66, 36, 46, 70], [45, 58, 18]), ...rates(120, 840, 40, [110, 660, 40]), ...filters(275, 550, 550, 100, 200, 200, 1, 120, 650), 'fc.dyn_idle_min_rpm': 70, 'fc.motor_idle': 6, 'fc.tpa_rate': 60 },
    look: { frame_color: '#d8dade', arm_color: '#2a2b2e', prop_color: '#b06cff', tpu_color: '#b06cff', strap_color: '#6b35b5', canopy: 'full', motor_color: '#1d2f57', led_mode: 'off' },
  }),
  preset({
    id: 'cine-35', name: 'Gece 3.5', tilt: 20, fov: 155,
    blurb: L('Quiet 3.5 inch deadcat with a clean frame. Fits in a jacket, films like a five inch.', 'Kadrajı temiz, sessiz 3.5 inç deadcat. Ceket cebine sığar, beş inç gibi çeker.'),
    parts: { frame: 'zifir-35', motor: 'zifir-1804-3500', prop: 'skarn-3528', battery: 'gridcell-4s-850', esc: 'kuvars-aio-35a', fc: 'kuvars-one-f7', camera: 'telgraf-air', vtx: 'telgraf-air-lite-u', antenna: 'tepe-stub', receiver: 'elr-nano-250', extras: ['gps-m10', 'cam-thumb'] },
    tune: { ...pids([48, 70, 35, 45, 60], [54, 72, 43, 54, 65], [48, 72, 35]), ...rates(80, 600, 30, [80, 480, 25]), ...filters(250, 500, 500, 85, 170, 170, 1, 110, 600), 'fc.dyn_idle_min_rpm': 48, 'fc.tpa_rate': 60 },
    look: { frame_color: '#7c1f2d', prop_color: '#8b8f98', tpu_color: '#7c1f2d', strap_color: '#17181b', led_mode: 'off' },
  }),
  preset({
    id: 'poyraz-6', name: 'Poyraz 6', tilt: 25, fov: 155,
    blurb: L('Six inch floater: big loops, long glides, soft hands.', 'Altı inç süzülücü: büyük looplar, uzun planörler, yumuşak eller.'),
    parts: { frame: 'poyraz-6', motor: 'borea-2507-1800', prop: 'cutlas-6042', battery: 'kor-6s-1800', esc: 'kuvars-4in1-65', fc: 'kuvars-f7-pro', camera: 'telgraf-air', vtx: 'telgraf-air-pro', antenna: 'tepe-stub', receiver: 'elr-nano-250', extras: ['gps-m10', 'cam-actio-naked'] },
    tune: { ...pids([50, 76, 39, 50, 75], [54, 82, 45, 58, 80], [48, 65, 32]), ...rates(100, 720, 35, [90, 560, 30]), ...filters(225, 450, 450, 70, 140, 140, 1, 90, 500), 'fc.dyn_idle_min_rpm': 30, 'fc.tpa_rate': 65 },
    look: { frame_color: '#2f7f93', prop_color: '#5cc7d8', tpu_color: '#2f7f93', strap_color: '#2f7f93', motor_color: '#3d4249', led_color: '#4fe0ff' },
  }),
  preset({
    id: 'longrange-7', name: 'Poyraz 7 LR', tilt: 20, fov: 155,
    blurb: L('Seven inch mountain tourer on Li-ion. Slow to turn, slower to land.', 'Li-ion bataryalı yedi inç dağ gezgini. Yavaş döner, daha da yavaş iner.'),
    parts: { frame: 'poyraz-7', motor: 'borea-2806_5-1300', prop: 'skarn-7037', battery: 'uzak-6s2p-6000', esc: 'kuvars-4in1-55', fc: 'halden-nav-h7', camera: 'telgraf-air-wide', vtx: 'telgraf-air-pro', antenna: 'tepe-pair', receiver: 'elr-900-lr', extras: ['gps-m10', 'cam-actio-naked', 'buzzer'] },
    tune: { ...pids([52, 58, 52, 66, 55], [58, 62, 61, 77, 60], [55, 50, 28]), ...rates(60, 500, 25, [60, 380, 20]), ...filters(225, 450, 450, 70, 140, 140, 1, 70, 400), 'fc.dyn_idle_min_rpm': 27, 'fc.tpa_rate': 55, 'fc.iterm_relax_cutoff': 10, 'fc.ff_smooth_factor': 75 },
    look: { frame_color: '#5a7d3a', prop_color: '#3c4147', tpu_color: '#5a7d3a', strap_color: '#101114', motor_color: '#2b3d33', led_color: '#9dff4a', led_mode: 'blink' },
  }),
  preset({
    id: 'punch-8s', name: 'Fırtına 8S', tilt: 35, fov: 150,
    blurb: L('Eight cells, eight inches, zero to ridiculous in one second. Not for beginners, not for anyone really.', 'Sekiz hücre, sekiz inç, bir saniyede sıfırdan saçmalığa. Acemilere göre değil, aslında kimseye göre değil.'),
    parts: { frame: 'firtina-8', motor: 'borea-2812-1100', prop: 'cutlas-8045', battery: 'volkan-8s-2200', esc: 'kuvars-4in1-80-8s', fc: 'kuvars-h7-dual', camera: 'iridia-hybrid', vtx: 'iridia-link', antenna: 'tepe-stub', receiver: 'elr-nano-500', extras: ['tpu-skids'] },
    tune: { ...pids([44, 66, 37, 48, 70], [48, 72, 42, 54, 75], [48, 58, 40]), ...rates(90, 650, 25, [80, 460, 20]), ...filters(200, 400, 400, 65, 130, 130, 1, 70, 450), 'fc.dyn_idle_min_rpm': 22, 'fc.tpa_rate': 75, 'fc.tpa_breakpoint': 1250, 'fc.iterm_relax_cutoff': 10 },
    look: { frame_color: '#c01f2e', prop_color: '#c01f2e', tpu_color: '#c01f2e', strap_color: '#c01f2e', led_color: '#ff2233', led_mode: 'throttle', carbon_finish: 'forged' },
  }),
  preset({
    id: 'lifter-10', name: 'Jarl Lifter', tilt: 10, fov: 140,
    blurb: L('Ten inch cinema lifter with a full size camera on the nose. Plan your turns early.', 'Burnunda tam boy kamera taşıyan on inç sinema drone\'u. Dönüşünü erkenden planla.'),
    parts: { frame: 'kaldirac-10', motor: 'halden-3115-900', prop: 'skarn-1050', battery: 'volkan-6s-5000', esc: 'halden-lift-100', fc: 'halden-nav-h7', camera: 'telgraf-cine', vtx: 'telgraf-air-max', antenna: 'tepe-stub-long', receiver: 'elr-dual', extras: ['cam-actio-full', 'gps-m10', 'finder'] },
    tune: { ...pids([60, 42, 76, 95, 45], [67, 46, 90, 112, 48], [80, 40, 22]), ...rates(45, 300, 15, [45, 220, 10]), ...filters(140, 280, 280, 50, 100, 100, 1, 45, 350), 'fc.dyn_idle_min_rpm': 18, 'fc.tpa_rate': 50, 'fc.iterm_relax_cutoff': 7, 'fc.ff_smooth_factor': 85, 'fc.anti_gravity_gain': 60 },
    look: { frame_color: '#a78434', prop_color: '#2a2d32', tpu_color: '#1c1d20', strap_color: '#a78434', led_color: '#ffd27a', led_mode: 'blink' },
  }),
  preset({
    id: 'trainer-5', name: 'Okul', tilt: 10, fov: 155,
    blurb: L('School quad: prop guards, soft throttle, gentle rates. Everything a first week needs.', 'Okul drone\'u: pervane korumaları, yumuşak gaz, sakin rate değerleri. İlk haftaya ne lazımsa.'),
    parts: { frame: 'okul-5', motor: 'tulpar-2205-2300', prop: 'fir-5030s', battery: 'okul-4s-1500', esc: 'nodewerk-4in1-45', fc: 'okul-f4', camera: 'kivilcim-okul', vtx: 'telsiz-race', antenna: 'tepe-stub', receiver: 'elr-nano-250', extras: ['prop-guards-5', 'led-bar', 'buzzer'] },
    tune: { ...pids([62, 52, 56, 70, 42], [66, 55, 62, 78, 45], [52, 72, 45]), ...rates(40, 300, 20, [40, 240, 20]), ...filters(200, 400, 400, 65, 130, 130, 1, 90, 500), 'fc.motor_idle': 6, 'fc.dyn_idle_min_rpm': 30, 'fc.ff_smooth_factor': 80, 'fc.iterm_relax_cutoff': 10, 'rates.thr_limit_type': 1, 'rates.thr_limit_pct': 75, 'rates.thr_expo': 30, 'rates.thr_mid': 40, 'rates.thr_hover': 40, 'fc.angle_limit': 45 },
    look: { frame_color: '#2c6bd6', arm_color: '#2a2b2e', prop_color: '#ffb01f', tpu_color: '#ffb01f', strap_color: '#2c6bd6', motor_color: '#2c4f9e', led_color: '#ffb01f' },
  }),
];
