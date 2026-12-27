import type { ControlSettings, GraphicsSettings, OsdElement, QualityLevel, Settings } from './types';
import { device } from './device';
import { detectLanguage } from './i18n';

/** Presets of desktop machines. Phones and tablets use presetFor(), which takes these as the start. */
export const GRAPHICS_PRESETS: Record<QualityLevel, GraphicsSettings> = {
  low: { quality: 'low', resolution_scale: 0.75, upscaler: 'fsr', auto_resolution: true, target_fps: 60, shadows: 1, ao: 0, antialias: 'fxaa', foliage: 0.3, view_distance: 0.7, motion_blur: 0, bloom: 0.5, probes: true, fps_limit: 0 },
  medium: { quality: 'medium', resolution_scale: 1, upscaler: 'fsr', auto_resolution: true, target_fps: 60, shadows: 2, ao: 1, antialias: 'smaa', foliage: 0.7, view_distance: 1, motion_blur: 0.2, bloom: 0.7, probes: true, fps_limit: 0 },
  high: { quality: 'high', resolution_scale: 1, upscaler: 'fsr', auto_resolution: true, target_fps: 90, shadows: 3, ao: 2, antialias: 'msaa', foliage: 1, view_distance: 1.2, motion_blur: 0.2, bloom: 0.8, probes: true, fps_limit: 0 },
  ultra: { quality: 'ultra', resolution_scale: 1.2, upscaler: 'fsr', auto_resolution: true, target_fps: 60, shadows: 3, ao: 2, antialias: 'msaa', foliage: 1.5, view_distance: 1.8, motion_blur: 0.2, bloom: 0.8, probes: true, fps_limit: 0 },
};

/**
 * Phones and tablets: a chip that shares the power budget with the screen and throttles when warm. The picture is drawn at 60 to 80 % and enlarged
 * with FSR, edge smoothing stays at FXAA or SMAA because MSAA on half float targets costs a lot of memory there, and the frame rate is capped at 60
 * so that a 120 Hz screen does not empty the battery twice as fast.
 */
const MOBILE: Record<QualityLevel, Partial<GraphicsSettings>> = {
  low: { resolution_scale: 0.6, target_fps: 60, fps_limit: 60, shadows: 1, ao: 0, antialias: 'fxaa', foliage: 0.25, view_distance: 0.6, motion_blur: 0, bloom: 0.4 },
  medium: { resolution_scale: 0.7, target_fps: 60, fps_limit: 60, shadows: 1, ao: 0, antialias: 'fxaa', foliage: 0.5, view_distance: 0.8, motion_blur: 0, bloom: 0.6 },
  high: { resolution_scale: 0.8, target_fps: 60, fps_limit: 60, shadows: 2, ao: 1, antialias: 'smaa', foliage: 0.8, view_distance: 1, motion_blur: 0.1 },
  ultra: { resolution_scale: 1, target_fps: 60, fps_limit: 60, antialias: 'smaa', foliage: 1, view_distance: 1.2 },
};

/** The preset of a quality level for this kind of machine. */
export function presetFor(quality: QualityLevel, mobile = device.mobile): GraphicsSettings {
  return { ...GRAPHICS_PRESETS[quality], ...(mobile ? MOBILE[quality] : null) };
}

/** For a graphics card that crashed or a browser that only just manages: everything that costs much is off, the picture is enlarged from 60 %. */
export function safeGraphics(mobile = device.mobile): GraphicsSettings {
  return { ...presetFor('low', mobile), resolution_scale: mobile ? 0.5 : 0.6, target_fps: 30, shadows: 0, ao: 0, antialias: 'fxaa', foliage: 0.15, view_distance: 0.6, motion_blur: 0, bloom: 0 };
}

const LOWER: Record<QualityLevel, QualityLevel | null> = { ultra: 'high', high: 'medium', medium: 'low', low: null };
/** One step less work for the graphics card, null when the safe settings are already reached. The frame rate settings of the pilot stay. */
export function stepDown(g: GraphicsSettings, mobile = device.mobile): GraphicsSettings | null {
  const keep = { target_fps: g.target_fps, fps_limit: g.fps_limit, upscaler: g.upscaler };
  const lower = LOWER[g.quality];
  if (lower) return { ...presetFor(lower, mobile), ...keep };
  const safe = safeGraphics(mobile);
  const next: GraphicsSettings = { ...g, resolution_scale: Math.max(safe.resolution_scale, Math.round((Math.min(g.resolution_scale, 1) - 0.1) * 20) / 20), shadows: 0, ao: 0, foliage: Math.min(g.foliage, safe.foliage), view_distance: Math.min(g.view_distance, safe.view_distance), motion_blur: 0, bloom: 0, antialias: g.antialias === 'off' ? 'off' : 'fxaa' };
  return (Object.keys(next) as (keyof GraphicsSettings)[]).some((k) => next[k] !== g[k]) ? next : null;
}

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
    graphics: presetFor(quality),
    feed: { style: 'camera', signal_loss: 0.6, lens: 0.5, props_in_view: true, vignette: 0.35, grain: 0.25, sharpen: 0.3, aspect: 'fill' },
    audio: { master: 0.8, motors: 0.8, wind: 0.7, ambience: 0.6, ui: 0.5, crash: 0.8, mode: 'onboard', voice_laps: true },
    osd: { font: 'betaflight', scale: 1, elements: OSD_DEFAULT.map((e) => ({ ...e })), units: 'metric', sticks: true, sticks_mode: 2 },
    gameplay: { damage: 1, battery: 1, motor_heat: false, propwash: 1, ground_effect: 1, wind: 1, auto_reset: true, reset_delay_s: 1.2, ghost: 'best', guide_line: false, gate_assist: false, slowmo: 1 },
    controls: structuredClone(CONTROLS_DEFAULT),
    pilot_name: 'Pilot',
    drone_id: 'vanta-5-freestyle',
    seen_intro: false,
    interface: { scale: 1, motion: 'auto', hud: true, tips: true, stats: true },
  };
}
