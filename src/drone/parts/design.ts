// Looks and construction details that the game contract does not need, but the 3D model and the mass model do.
import type {
  AntennaPart, BatteryPart, CameraPart, EscPart, ExtraPart, FcPart, FramePart, MotorPart, PropPart, ReceiverPart, VtxPart,
} from '../../core/types';

export interface FrameDesign {
  /** plate: separate arms between plates; unibody: arms and bottom plate are one cut; whoop: injection moulded ring frame; cine: plates with ducts */
  build: 'plate' | 'unibody' | 'whoop' | 'cine';
  arm: 'straight' | 'taper' | 'bowed' | 'slim';
  cut: 'none' | 'slot' | 'truss' | 'holes';
  /** Plate thicknesses in mm. */
  bottom: number; mid: number; top: number;
  topShape: 'coffin' | 'bar' | 'split' | 'none';
  /** Free height between the bottom deck and the top plate. */
  gap: number;
  side: 'none' | 'plates' | 'cage' | 'pod';
  standoffs: 4 | 6 | 8;
  /** Widest camera that fits between the side plates. */
  cam_mm: number;
  duct?: { style: 'tpu' | 'pc' | 'moulded' | 'carbon'; height: number; wall: number };
}
export interface FrameSpec extends FramePart { design: FrameDesign }

export interface MotorSpec extends MotorPart {
  design: {
    bell: 'spoke' | 'solid' | 'turbine' | 'unibell' | 'cage';
    spokes: number;
    /** Anodised colours of bell and base. */
    bell_color: string; base_color: string;
    copper: string;
    /** Prop fixing: single M5 nut, or press fit / two screws on small motors. */
    mount: 'nut' | 'tmount' | 'press';
  };
}
export interface PropSpec extends PropPart {
  /** Mean chord and pitch for the blade element model. `chord_mm` is the widest point of the blade, which the calliper and the 3D model show. */
  aero: { chord_mm: number; pitch_in: number };
  design: { tip: 'round' | 'square' | 'bullnose' | 'sickle'; hub_mm: number; carbon?: boolean; ring?: boolean };
}
export interface BatterySpec extends BatteryPart {
  design: { art: 'bolt' | 'grid' | 'wave' | 'stripe' | 'topo' | 'plain'; base: string; accent: string; ink: string; plug: 'ph2' | 'xt30' | 'xt60' | 'xt90'; parallel: number; cell?: '18650' | '21700' };
}
export interface EscSpec extends EscPart { design: { aio: boolean; pcb: string; sink: boolean; per_side: number } }
export interface FcSpec extends FcPart {
  /** PID loop divider the firmware sets up on this processor. */
  pid_denom: number;
  design: { aio: boolean; pcb: string; usb: 'side' | 'front'; shield: boolean };
}
export interface CameraSpec extends CameraPart { design: { body: string; ring: string; coat: string; barrel_mm: number; bare: boolean } }
export interface VtxSpec extends VtxPart { size_mm: [w: number, h: number, l: number]; design: { form: 'board' | 'shielded' | 'finned' | 'module'; body: string; antennas: 1 | 2 | 4; onboard: boolean } }
export interface AntennaSpec extends AntennaPart { design: { form: 'stubby' | 'lollipop' | 'pagoda' | 'dipole' | 'whip' | 'cube'; length_mm: number; cap_mm: number } }
export interface ReceiverSpec extends ReceiverPart { design: { form: 'ceramic' | 'tee' | 'dual' | 'onboard'; length_mm: number } }
export interface ExtraSpec extends ExtraPart { design: { form: 'actioncam' | 'nakedcam' | 'thumbcam' | 'gps' | 'ledbar' | 'armled' | 'buzzer' | 'skid' | 'bumper' | 'guard' | 'ndfilter' | 'finder' } }
export type PartSpec = FrameSpec | MotorSpec | PropSpec | BatterySpec | EscSpec | FcSpec | CameraSpec | VtxSpec | AntennaSpec | ReceiverSpec | ExtraSpec;
