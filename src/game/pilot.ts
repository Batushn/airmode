// Another pilot's drone in the own sky: the real model with its LEDs in the colour of the seat, a light that is seen from far, and where its name belongs.
import { AdditiveBlending, CanvasTexture, Color, Quaternion, Sprite, SpriteMaterial, Vector3, type Camera } from 'three';
import type { DroneConfig, DroneModel } from '../core/types';
import { buildDroneModel } from '../drone/index';
import type { Sample } from '../net/protocol';
import { Track } from '../net/track';
import type { Engine } from '../render/engine';
import { presentable } from '../ui/garage/lib/fix';
import type { Subject } from './cameras';
import { smoothstep } from './maths';

let glow: CanvasTexture | undefined;
function glowTexture(): CanvasTexture {
  if (glow) return glow;
  const c = document.createElement('canvas'), s = (c.width = c.height = 64), g = c.getContext('2d')!, r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,255,255,.75)'); r.addColorStop(0.45, 'rgba(255,255,255,.16)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, s, s);
  return (glow = new CanvasTexture(c));
}

export class RemotePilot {
  readonly track = new Track();
  readonly subject: Subject = { pos: new Vector3(), quat: new Quaternion(), vel: new Vector3(), vibration: 0, rotorHz: 0, radius: 0.15 };
  /** Seen in this frame. */
  visible = false;
  distance = 0;
  private readonly light: Sprite;
  private readonly rpm = new Float32Array(4);
  private readonly health = new Float32Array(4).fill(1);
  private time = 0;

  private constructor(readonly slot: number, readonly code: string, private readonly model: DroneModel, private readonly engine: Engine, readonly color: string, radius: number) {
    this.subject.radius = radius;
    this.light = new Sprite(new SpriteMaterial({ map: glowTexture(), color: new Color(color), blending: AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
    this.light.renderOrder = 20;
    this.model.setOnboard(false);
    this.model.root.visible = this.light.visible = false;
    engine.scene.add(this.model.root, this.light);
  }
  static async create(slot: number, code: string, drone: DroneConfig, color: string, engine: Engine): Promise<RemotePilot> {
    const d = presentable(drone), seen: DroneConfig = { ...d, appearance: { ...d.appearance, led_color: color, led_mode: 'solid' } };
    const model = await buildDroneModel(seen, engine, { detail: 'flight' });
    return new RemotePilot(slot, code, model, engine, color, Math.max(0.05, model.radius * 0.7));
  }

  add(s: Sample, now: number): void { this.track.add(s, now); }
  step(dt: number, now: number): void {
    const { track, subject } = this;
    if (!track.update(dt, now)) return;
    subject.pos.copy(track.pos); subject.quat.copy(track.quat); subject.vel.copy(track.vel);
    subject.rotorHz = track.armed ? 60 + 380 * track.throttle : 0;
  }
  /** @param on the pilot is in the air, not in the room */
  draw(dt: number, camera: Camera, on: boolean): void {
    const { track, model, light, subject } = this;
    this.distance = camera.getWorldPosition(CAM).distanceTo(subject.pos);
    this.visible = on && track.known && track.silence < 6;
    model.root.visible = this.visible && this.distance > subject.radius * 1.4;
    light.visible = this.visible && this.distance > 3;
    if (!this.visible) return;
    this.time += dt;
    model.root.position.copy(subject.pos);
    model.root.quaternion.copy(subject.quat);
    const speed = track.armed ? 4500 + 21000 * Math.sqrt(track.throttle) : 0;
    for (let i = 0; i < 4; i++) this.rpm[i]! += (speed - this.rpm[i]!) * Math.min(1, dt * 12);
    model.setRotors(this.rpm, this.health, dt);
    model.setLeds(this.time, track.throttle, track.armed);
    // A light of 12 cm up close; far away never smaller than a few pixels, a drone of 25 cm is lost at 60 m
    const size = Math.max(0.3, this.distance * 0.011);
    light.position.copy(subject.pos);
    light.scale.setScalar(size);
    // The scene is exposed for the sun: the light has to be as bright as what stands around it
    light.material.color.set(this.color).multiplyScalar((0.9 / Math.max(1e-6, this.engine.exposure)) * smoothstep(3, 9, this.distance));
  }
  dispose(): void {
    this.model.root.removeFromParent(); this.light.removeFromParent();
    this.model.dispose(); this.light.material.dispose();
  }
}
const CAM = new Vector3();
