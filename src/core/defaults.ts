import type { ControlSettings, GraphicsSettings, OsdElement, QualityLevel, Settings } from './types';
import { detectLanguage } from './i18n';

export const GRAPHICS_PRESETS: Record<QualityLevel, GraphicsSettings> = {
  low: { quality: 'low', resolution_scale: 0.8, auto_resolution: true, target_fps: 60, shadows: 1, ao: 0, antialias: 'fxaa', foliage: 0.3, view_distance: 0.7, motion_blur: 0, bloom: 0.5, probes: true, fps_limit: 0 },
  medium: { quality: 'medium', resolution_scale: 1, auto_resolution: true, target_fps: 60, shadows: 2, ao: 1, antialias: 'smaa', foliage: 0.7, view_distance: 1, motion_blur: 0.3, bloom: 0.7, probes: true, fps_limit: 0 },
  high: { quality: 'high', resolution_scale: 1, auto_resolution: true, target_fps: 90, shadows: 3, ao: 2, antialias: 'msaa', foliage: 1, view_distance: 1.2, motion_blur: 0.4, bloom: 0.8, probes: true, fps_limit: 0 },
  ultra: { quality: 'ultra', resolution_scale: 1.2, auto_resolution: false, target_fps: 60, shadows: 3, ao: 2, antialias: 'msaa', foliage: 1.5, view_distance: 1.8, motion_blur: 0.5, bloom: 0.8, probes: true, fps_limit: 0 },
};

/** Positions on a 53 x 20 character grid, the HD grid of digital systems. */
export const OSD_DEFAULT: OsdElement[] = [
  { id: 'rssi', x: 1, y: 1, on: true },
  { id: 'link_quality', x: 1, y: 2, on: true },
  { id: 'timer', x: 45, y: 1, on: true },
  { id: 'flight_mode', x: 45, y: 2, on: true },
  { id: 'vbat', x: 1, y: 18, on: true },
  { id: 'cell_voltage', x: 1, y: 17, on: true },
  { id: 'current', x: 1, y: 16, on: true },
  { id: 'mah', x: 1, y: 15, on: false },
  { id: 'throttle', x: 45, y: 16, on: true },
  { id: 'speed', x: 45, y: 17, on: true },
  { id: 'altitude', x: 45, y: 18, on: true },
  { id: 'crosshair', x: 26, y: 9, on: true },
  { id: 'horizon', x: 26, y: 9, on: false },
  { id: 'warnings', x: 21, y: 6, on: true },
  { id: 'craft_name', x: 22, y: 1, on: false },
  { id: 'gforce', x: 45, y: 15, on: false },
  { id: 'motor_rpm', x: 45, y: 11, on: false },
  { id: 'esc_temp', x: 45, y: 14, on: false },
  { id: 'heading', x: 24, y: 18, on: false },
  { id: 'home_arrow', x: 26, y: 2, on: false },
  { id: 'power', x: 1, y: 14, on: false },
  { id: 'pid_debug', x: 1, y: 6, on: false },
];

export const CONTROLS_DEFAULT: ControlSettings = {
  profiles: [],
  keyboard: {
    KeyW: 'throttle_up', KeyS: 'throttle_down', KeyA: 'yaw_left', KeyD: 'yaw_right',
    ArrowUp: 'pitch_forward', ArrowDown: 'pitch_back', ArrowLeft: 'roll_left', ArrowRight: 'roll_right',
    Space: 'arm_toggle', KeyR: 'reset', KeyT: 'reset_checkpoint', KeyC: 'camera', KeyM: 'mode', KeyO: 'osd', KeyF: 'turtle', KeyL: 'launch',
    Escape: 'pause', KeyP: 'photo', KeyB: 'slowmo', KeyZ: 'rewind', Backspace: 'restart_race', KeyV: 'look_back', KeyH: 'help', KeyG: 'ghost', KeyK: 'sticks',
  },
  keyboard_rate: 1,
  mouse_enabled: false,
  mouse_sensitivity: 1,
  touch_mode: 2,
  auto_arm: true,
  default_mode: 0,
};

export function defaultSettings(quality: QualityLevel = 'high'): Settings {
  return {
    version: 1,
    language: detectLanguage(),
    graphics: { ...GRAPHICS_PRESETS[quality] },
    feed: { style: 'camera', signal_loss: 0.6, lens: 0.5, props_in_view: true, vignette: 0.35, grain: 0.25, sharpen: 0.3, aspect: 'fill' },
    audio: { master: 0.8, motors: 0.8, wind: 0.7, ambience: 0.6, ui: 0.5, crash: 0.8, mode: 'onboard', voice_laps: true },
    osd: { font: 'betaflight', scale: 1, elements: OSD_DEFAULT.map((e) => ({ ...e })), units: 'metric', sticks: true, sticks_mode: 2 },
    gameplay: { damage: 1, battery: 1, motor_heat: false, propwash: 1, ground_effect: 1, wind: 1, auto_reset: true, reset_delay_s: 1.2, ghost: 'best', guide_line: false, gate_assist: false, slowmo: 1 },
    controls: structuredClone(CONTROLS_DEFAULT),
    pilot_name: 'Pilot',
    drone_id: 'vanta-5-freestyle',
    seen_intro: false,
    interface: { scale: 1, motion: 'auto', hud: true, tips: true },
  };
}
