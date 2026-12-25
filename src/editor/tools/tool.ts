import type { L10n } from '../../core/types';
import type { Overlay } from '../overlay';

export type ToolId = 'select' | 'place' | 'gate' | 'point' | 'sculpt' | 'paint' | 'scatter' | 'path';
/** CSS pixels inside the viewport. */
export interface Pointer { x: number; y: number; dx: number; dy: number; shift: boolean; alt: boolean; ctrl: boolean; touch: boolean }
export interface Hint { keys: string[]; text: L10n }

/** What the left mouse button does. The editor handles the camera, the tools only see what is meant for them. */
export interface Tool {
  readonly id: ToolId;
  enter?(): void;
  leave?(): void;
  /** Pointer moves without a button. */
  hover?(p: Pointer): void;
  /** Returns true to receive drag() and up(). */
  down(p: Pointer): boolean;
  drag?(p: Pointer): void;
  up?(p: Pointer): void;
  /** Esc or right click. False when there was nothing to cancel, then the tool is left. */
  cancel?(): boolean;
  wheel?(steps: number, p: Pointer): boolean;
  /** Runs every frame, for brushes that work while the button is held. */
  update?(dt: number): void;
  draw?(o: Overlay): void;
  hints(): Hint[];
  cursor?(): string;
}
