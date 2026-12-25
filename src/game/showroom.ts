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
    const jobs: Promise<unknown>[] = [];
    // A menu that covers everything needs no bench behind it. It is built when the first menu shows it.
    if (!this.inside && view !== 'hidden') { this.inside = true; jobs.push(room.enter().then(() => this.engine.cut())); }
    if (d) jobs.push(room.setDrone(d));
    this.busy = Promise.all([this.busy, ...jobs]).catch((e: unknown) => { console.error('the drone could not be shown', e); });
    return this.busy;
  }
  hide(): void { this.inside = false; this.room.leave(); }

  frame(dt: number): void {
    const { room } = this;
    if (this.stale && this.inside && !room.active) { room.setView(this.last); this.draw(dt); room.setView('hidden'); }
    this.stale = false;
    if (room.active) this.draw(dt);
  }
  private draw(dt: number): void { this.room.update(dt); if (this.room.active) this.engine.render(dt); }

  dispose(): void { this.room.dispose(); }
}
