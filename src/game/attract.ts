// Nobody at the sticks: after a while in the main menu the bot flies laps on one of the race maps. Any key, click or stick brings the menu back.
import { L } from '../core/i18n';
import { route } from '../core/store';
import type { InputFrame } from '../core/types';
import { builtinMaps, currentDrone, droneById, launch } from '../ui/content';
import { note } from '../ui/hud-state';
import { entering, room } from '../ui/online';
import { leave } from '../ui/hud/menus';
import type { App } from './app-impl';
import type { CameraMode } from './cameras';

/** Long enough that nobody who only reads the menu has to sit through a loading screen. */
const IDLE = 180;
const SHOW = 75;
const CUT = 11;
const VIEWS: CameraMode[] = ['fpv', 'chase', 'fpv', 'los'];

export class Attract {
  /** Seconds without anybody touching anything. */
  private idle = 0;
  private shown = 0;
  private view = 0;
  private running = false;
  private last = -1;

  constructor(private readonly app: App) {
    const touch = (e: Event): void => {
      this.idle = 0;
      if (!this.running) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.stop();
    };
    // Captured before the interface sees it: the key that ends the show must not press a button as well.
    for (const type of ['keydown', 'pointerdown', 'wheel', 'touchstart']) window.addEventListener(type, touch, { capture: true, passive: false });
    window.addEventListener('pointermove', () => { if (!this.running) this.idle = 0; }, { passive: true });
  }
  /** Every frame. `input` only while a session runs. */
  update(dt: number, input: InputFrame | null): void {
    if (!this.running) {
      const waiting = route.peek().screen === 'home' && !document.hidden && !input && !room.peek() && !entering.peek();
      this.idle = waiting ? this.idle + dt : 0;
      if (this.idle > IDLE) void this.start();
      return;
    }
    if (!input || !this.app.session) return;
    // A real flight has taken its place
    if (!this.app.session.demo) { this.running = false; return; }
    if (Math.abs(input.roll) > 0.3 || Math.abs(input.pitch) > 0.3 || Math.abs(input.yaw) > 0.3 || input.actions.length) { this.stop(); return; }
    this.shown += dt;
    const view = Math.floor(this.shown / CUT);
    if (view !== this.view) {
      this.view = view;
      this.app.session.setCamera(VIEWS[view % VIEWS.length], true);
      note(L('Press any key', 'Bir tuşa bas'));
    }
    if (this.shown > SHOW) { this.stop(); this.idle = IDLE - 15; }
  }
  private async start(): Promise<void> {
    this.idle = 0;
    const list = builtinMaps.peek().filter((m) => m.category === 'race' && m.courses.some((c) => c.kind === 'race'));
    if (!list.length) return;
    let i = Math.floor(Math.random() * list.length);
    if (i === this.last) i = (i + 1) % list.length;
    this.last = i;
    const map = list[i];
    const course = map.courses.find((c) => c.kind === 'race')!;
    const drone = droneById(course.drone ?? map.drone) ?? currentDrone.peek();
    if (!drone) return;
    this.running = true;
    this.shown = 0;
    this.view = 0;
    // Free flight along the course: laps without end and without a result at the end.
    await launch({ map, drone, mode: 'free', course: course.id, autopilot: 0.55 });
    // Somebody may have come back while the map was loading.
    if (!this.app.session) this.running = false; else if (!this.running) leave();
  }
  private stop(): void {
    this.running = false;
    this.idle = 0;
    if (this.app.session) leave();
  }
}
