// When the drone on the workbench (src/drone/showroom.ts) is on screen: behind the menus, never together with a flight.
import type { ShowroomView } from '../core/app';
import type { DroneConfig } from '../core/types';
import { Showroom } from '../drone/index';
import type { Engine } from '../render/engine';

export class Stage {
  private readonly room: Showroom;
  private inside = false;
  private busy: Promise<unknown> = Promise.resolve();
  /** Set by a new size of the window: the picture behind an opaque menu is gone and has to be drawn once more. */
  private stale = false;
  private last: Exclude<ShowroomView, 'hidden'> = 'home';

  constructor(private readonly engine: Engine, view: HTMLElement) { this.room = new Showroom(engine, view); }

  /** Resolves when the bench and its drone are on screen. */
  async settled(): Promise<void> { await this.busy; await this.engine.materials.settled(); }
  dirty(): void { this.stale = true; }

  show(d: DroneConfig | null, view: ShowroomView, explode: number): Promise<unknown> {
    const { room } = this;
    room.setView(view, explode);
    if (view !== 'hidden') this.last = view;
    const jobs: Promise<unknown>[] = [], enter = !this.inside && view !== 'hidden';
    // A menu that covers everything needs no bench behind it. It is built when the first menu shows it.
    if (enter) { this.inside = true; this.veil(true); jobs.push(room.enter().then(() => this.engine.cut())); }
    if (d) jobs.push(room.setDrone(d));
    this.busy = Promise.all([this.busy, ...jobs]).catch((e: unknown) => { console.error('the drone could not be shown', e); });
    if (enter) this.unveil(++this.visit);
    return this.busy;
  }
  hide(): void { this.inside = false; this.veil(false); this.room.leave(); }

  private visit = 0;
  /** Nobody should see the bench without its drone, or both without their textures: the picture stays dark until everything stands there. */
  private veil(on: boolean): void { this.engine.renderer.domElement.classList.toggle('wait', on); }
  private unveil(visit: number): void {
    const patience = new Promise((r) => { setTimeout(r, 3000); });
    void this.busy.then(() => Promise.race([this.engine.materials.settled(), patience])).then(() => { if (visit === this.visit && this.inside) { this.engine.cut(); this.veil(false); } });
  }

  frame(dt: number): void {
    const { room } = this;
    if (this.stale && this.inside && !room.active) { room.setView(this.last); this.draw(dt); room.setView('hidden'); }
    this.stale = false;
    if (room.active) this.draw(dt);
  }
  private draw(dt: number): void { this.room.update(dt); if (this.room.active) this.engine.render(dt); }

  dispose(): void { this.room.dispose(); }
}
