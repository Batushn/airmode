// Everything about the aircraft: parts, builds, physics parameters and the 3D model.
export { PARTS, SPECS, part, hasPart } from './parts/index';
export type { FrameSpec, MotorSpec, PropSpec, BatterySpec, EscSpec, FcSpec, CameraSpec, VtxSpec, AntennaSpec, ReceiverSpec, ExtraSpec, PartSpec } from './parts/index';
export { PRESETS, DEFAULT_APPEARANCE, rates, pids } from './presets';
export { computeLayout, type Layout, type MassItem } from './layout';
export { toSimParams, inertia, dragAreas } from './physics';
export { checkCompatibility, droneStats, estimateThrust, priceOf } from './compat';
export { buildDroneModel, type DroneModelEx, type ModelOptions } from './model/build';
export { Showroom } from './showroom';
