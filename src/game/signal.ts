// Radio model for the video and the control link: distance, transmitter power, antenna gain and pattern, obstacles between the drone and
// the pilot, multipath fading. It drives the picture of the goggles, the RSSI on the OSD and, if wanted, the failsafe.
import { Quaternion, Vector3 } from 'three';
import type { AntennaPart, CameraPart, DroneConfig, Part, ReceiverPart, VtxPart } from '../core/types';
import type { ISim } from '../sim/api';
import { MATERIAL_ID, type SurfaceMaterial } from '../sim/gen';
import { clamp, ease, smoothstep } from './maths';

export interface RadioParts { system: 'analog' | 'digital' | 'digital_pro'; power_mw: number; range_m: number; gain_dbi: number; rx_range_m: number }
export const DEFAULT_RADIO: RadioParts = { system: 'digital', power_mw: 600, range_m: 1500, gain_dbi: 2, rx_range_m: 5000 };

export function radioOf(c: DroneConfig, part: <T extends Part>(id: string) => T | undefined): RadioParts {
  const vtx = part<VtxPart>(c.parts.vtx);
  const rx = part<ReceiverPart>(c.parts.receiver);
  return {
    system: vtx?.system ?? part<CameraPart>(c.parts.camera)?.feed ?? DEFAULT_RADIO.system,
    power_mw: vtx?.power_mw ?? DEFAULT_RADIO.power_mw,
    range_m: vtx?.range_m || DEFAULT_RADIO.range_m,
    gain_dbi: part<AntennaPart>(c.parts.antenna)?.gain_dbi ?? DEFAULT_RADIO.gain_dbi,
    rx_range_m: rx?.range_m || DEFAULT_RADIO.rx_range_m,
  };
}

/** Loss in dB for entering an object and per metre inside, at 5.8 GHz. The control link at 2.4 GHz loses about 60 % of it. */
const LOSS: Record<SurfaceMaterial, [enter: number, metre: number]> = {
  default: [8, 4], grass: [12, 20], dirt: [16, 20], sand: [14, 20], snow: [6, 3], rock: [20, 20], concrete: [14, 12], asphalt: [16, 20], brick: [9, 7],
  metal: [22, 12], wood: [3, 2.5], glass: [3, 1], plastic: [1.5, 0.6], fabric: [0.6, 0.4], rubber: [4, 3], foliage: [1.2, 1.1], ice: [4, 2], foam: [0.6, 0.3], white: [6, 4], emissive: [4, 3],
};
const LOSS_BY_ID: [number, number][] = [];
for (const [k, v] of Object.entries(LOSS)) LOSS_BY_ID[MATERIAL_ID[k as SurfaceMaterial]] = v;

/** Seconds between two rays; one full look at the path takes three rays. */
const RAY_PERIOD = 0.045;
const up = new Vector3();
const dir = new Vector3();
const axis = new Vector3();

export class SignalModel {
  /** 0..1 picture quality, 1 = perfect. */
  video = 1;
  /** Received video level in dB over the point where the picture is lost. */
  margin = 40;
  /** Control link in dBm and in percent of the packets. */
  rssi = -40;
  lq = 100;
  /** Seconds without a usable control link. */
  lost = 0;
  /** Smoothed obstacle loss in dB, for debugging and the map designer. */
  obstacle = 0;
  /** Pilot antenna. */
  readonly pilot = new Vector3(0, 1.7, 0);

  private phase = 0;
  private wait = 0;
  private walked = 0;
  private outHit = 0;
  private outLoss = 0;
  private outMetre = 0;
  private target = 0;
  private readonly o: [number, number, number] = [0, 0, 0];
  private readonly d: [number, number, number] = [0, 0, 0];
  private snow = 0;

  constructor(private readonly cast: ISim['raycast'], public radio: RadioParts = DEFAULT_RADIO) {}

  reset(): void { this.video = 1; this.margin = 40; this.lq = 100; this.lost = 0; this.obstacle = this.target = 0; this.phase = 0; this.wait = 0; this.walked = 0; }

  /** One of three rays: from the pilot, back from the drone, and a high one that shows whether the wave can bend over the edge. */
  private probe(p: Vector3, dist: number): void {
    const { o, d, pilot } = this;
    dir.copy(p).sub(pilot).multiplyScalar(1 / dist);
    const far = dist - 0.35;
    if (this.phase === 0) {
      o[0] = pilot.x; o[1] = pilot.y; o[2] = pilot.z; d[0] = dir.x; d[1] = dir.y; d[2] = dir.z;
      const h = this.cast(o, d, far);
      this.outHit = h ? h.t : 0;
      if (!h) { this.target = 0; return; }
      const l = LOSS_BY_ID[h.material | 0] ?? LOSS_BY_ID[0];
      this.outLoss = l[0]; this.outMetre = l[1];
      this.phase = 1;
    } else if (this.phase === 1) {
      o[0] = p.x - dir.x * 0.35; o[1] = p.y - dir.y * 0.35; o[2] = p.z - dir.z * 0.35; d[0] = -dir.x; d[1] = -dir.y; d[2] = -dir.z;
      const h = this.cast(o, d, far);
      const inside = h ? Math.max(0, dist - this.outHit - h.t - 0.35) : 1;
      const l = h ? LOSS_BY_ID[h.material | 0] ?? LOSS_BY_ID[0] : LOSS_BY_ID[0];
      // A wall is hit from both sides close together, a building or a hill from far apart. The space in between is mostly air in buildings.
      const thick = Math.min(inside, 0.4 + 0.12 * inside);
      this.outLoss = (this.outLoss + (inside > 0.8 ? l[0] : 0)) + thick * Math.max(this.outMetre, l[1]);
      this.phase = 2;
    } else {
      o[0] = pilot.x; o[1] = pilot.y + clamp(dist * 0.06, 1, 7); o[2] = pilot.z;
      d[0] = dir.x; d[1] = dir.y; d[2] = dir.z;
      const open = !this.cast(o, d, dist);
      // Around an edge the wave arrives weakened but it arrives.
      this.target = Math.min(this.outLoss, open ? 11 : 46);
      this.phase = 0;
    }
  }

  /** @param strength 0 switches interference off, 1 is realistic */
  update(dt: number, p: Vector3, quat: Quaternion, speed: number, strength = 1): void {
    const dist = Math.max(0.5, p.distanceTo(this.pilot));
    this.wait -= dt;
    if (this.wait <= 0) { this.wait = RAY_PERIOD; this.probe(p, dist); }
    this.obstacle += (this.target - this.obstacle) * ease(dt, 0.09);

    // Whip antenna: a doughnut around the body axis with a hole at both ends
    up.set(0, 1, 0).applyQuaternion(quat);
    axis.copy(this.pilot).sub(p).multiplyScalar(1 / dist);
    const along = Math.abs(up.dot(axis));
    const pattern = -13 * smoothstep(0.72, 1, along);
    const r = this.radio;
    // 6 dB are left at the range the maker promises.
    const base = 6 + 20 * Math.log10(r.range_m / dist) + (r.gain_dbi - 2) + pattern;

    // Reflections add up differently every few centimetres of flight. Behind obstacles only reflections are left, the fades get deep.
    this.walked += speed * dt + dt * 0.4;
    const w = this.walked;
    const ripple = Math.sin(w * 5.1 + 1.3) * 0.5 + Math.sin(w * 11.7 + 0.4 * Math.sin(w * 1.9)) * 0.32 + Math.sin(w * 23.3 + 2.1) * 0.18;
    const blocked = clamp(this.obstacle / 14, 0, 1);
    const low = smoothstep(0.12, 0, Math.abs(p.y - this.pilot.y) / dist) * smoothstep(30, 200, dist);
    const fade = ripple < 0 ? ripple * (1.5 + 9 * blocked + 5 * low) : ripple * (1 + 2 * blocked);

    this.margin = base - this.obstacle + fade;
    // An analogue picture gets gradually worse, a digital one is perfect until it breaks up.
    const q = r.system === 'analog' ? smoothstep(-3, 30, this.margin) : smoothstep(-2, 13, this.margin);
    const raw = 1 - (1 - q) * clamp(strength, 0, 1);
    this.snow += (raw - this.snow) * ease(dt, 0.03);
    this.video = clamp(this.snow, 0, 1);

    // Control link: 2.4 GHz with a far better budget
    const rc = 12 + 20 * Math.log10(r.rx_range_m / dist) + pattern * 0.5 - this.obstacle * 0.6 + fade * 0.5;
    this.rssi = clamp(-112 + rc, -128, -20);
    const lq = 100 * smoothstep(-4, 8, rc);
    this.lq += (lq - this.lq) * ease(dt, 0.15);
    if (this.lq < 3) this.lost += dt; else this.lost = 0;
  }
  /** No packets arrive. The flight controller holds, levels and then stops the motors by itself, with Betaflight's timing. */
  get failsafe(): boolean { return this.lost > 0; }
}
