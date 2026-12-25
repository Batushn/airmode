// Commands the UI can give to the running application. src/main.ts installs the implementation; dev pages may install fakes.
import type { ISim } from '../sim/api';
import type { Signal } from '@preact/signals';
import type { DroneConfig, MapDef, Recording, SessionRequest } from './types';
import type { Input } from '../input/index';
import type { GameAudio } from '../audio/index';

export type ShowroomView = 'home' | 'garage' | 'tune' | 'hidden' | 'motor' | 'frame' | 'prop' | 'battery' | 'camera' | 'electronics' | 'top';
export type ReplayCamera = 'tv' | 'chase' | 'orbit' | 'fpv' | 'free';
/** Handle of the running replay. The signals are two-way: write `playing`, `speed` and `camera`, read `time`. */
export interface ReplayControls {
  readonly recording: Recording;
  readonly duration: number;
  readonly time: Signal<number>;
  readonly playing: Signal<boolean>;
  /** 0.1 .. 4 */
  readonly speed: Signal<number>;
  readonly camera: Signal<ReplayCamera>;
  seek(t: number): void;
}
export interface AppApi {
  /** Loads the map and starts flying. Resolves when the loading screen can go. */
  start(req: SessionRequest): Promise<void>;
  resume(): void;
  /** Back to the start block, same session. */
  restart(): void;
  /** Leaves the session, back to the menu. */
  quit(): void;
  /** Live parameter change while flying or on the bench. */
  applyDrone(d: DroneConfig): void;
  /** Drone and camera of the 3D scene behind the menus. */
  showroom(d: DroneConfig | null, view: ShowroomView, explode?: number): void;
  /** Opens the map designer with a map or a new one. */
  edit(map: MapDef | null): Promise<void>;
  /** Loads the map of a recording and opens the replay player (`replayer` is set, route is `game`). `quit()` closes it. */
  replay(rec: Recording): Promise<void>;
  readonly replayer: ReplayControls | null;
  /** Goes from a replay back to the result page it was opened from. False when it was opened from somewhere else: then `quit()`. */
  closeReplay(): boolean;
  /** Photo mode: the flight stands still, free camera with drag, WASD, Q/E, wheel. */
  photo(on: boolean): void;
  /** PNG of the current view without HUD. */
  screenshot(w?: number, h?: number): Promise<Blob>;
  readonly sim: ISim;
  readonly input: Input;
  readonly audio: GameAudio;
}
export let app: AppApi;
export function installApp(a: AppApi): void { app = a; }
