// Everything the in-game interface shows. The game module writes these signals, src/ui/hud reads them. No component keeps game state of its own.
//
// Rules for the writer:
// - `clock` and `sticks` may change every frame. Everything else only when it really changes: assign a new object then, never mutate one in place.
// - `null` means "not shown". `resetHud()` at the start and at the end of a session puts everything back.
// - Lap toast, split, tricks and notes remove themselves after a few seconds; use showLap, showSplit, pushTrick and note.
// - Pause menu: `paused` in core/store. Leaving, restarting and resuming happen through `app` (core/app).
// - Which text belongs to which prompt is decided here in the UI, the game only names the situation.
import { computed, signal } from '@preact/signals';
import type { StickAnim } from '../game/lessons/types';
import type { CourseDef, InputFrame, L10n, MapDef, RaceState, SessionRequest } from '../core/types';

export type Medal = NonNullable<RaceState['medal']>;

/** Loading screen. The UI opens it when it calls app.start(); the game fills progress and label. */
export interface LoadingState { req: SessionRequest | null; map: MapDef | null; /** 0..1 */ progress: number; label: L10n }

/** What keeps the pilot from flying, or what to do next. One at a time, the UI words it for the active input device. */
export type PromptKind =
  | 'arm' // everything ready: arm to start
  | 'throttle' // lower the throttle first
  | 'switch' // arm switch was on: switch it off and on again
  | 'tilted' // too tilted to arm
  | 'turtle' // upside down: turtle mode or reset
  | 'battery' // pack empty
  | 'throttle_up' // armed and waiting on the start block, countdown runs as soon as the pilot is ready
  | 'no_input'; // no controller, no key pressed yet

/** Goal of the running lesson step. */
export interface LessonGoalView { label: L10n; done: boolean; /** 0..1 while in progress */ progress?: number; /** Live value, already formatted, e.g. "2.1 m" */ value?: string }
export interface LessonView {
  id: string;
  title: L10n;
  /** 0-based step and number of steps. */
  step: number; steps: number;
  stepTitle: L10n;
  text: L10n;
  /** What to watch, one line. */
  focus?: L10n;
  goals: LessonGoalView[];
  /** Overall progress of the step 0..1, for the bar on top of the card. */
  progress?: number;
  /** Shows the step on moving sticks. */
  anim?: StickAnim;
  /** The step waits for the pilot to read the card; `next` is called by the button. */
  waiting?: boolean;
  /** The step is flown in Angle, where the keyboard throttle comes back to hover. */
  angle?: boolean;
  /** The reason for a failed try, or advice in flight. */
  tip?: L10n | null;
  /** Advice about the try before this one, stays while the next one begins. */
  last?: L10n | null;
  /** Tries of this step so far, 1 = first. After a few the demonstration is offered more clearly. */
  attempt?: number;
  /** The limits have been widened after several fails. */
  eased?: boolean;
  /** The step is being demonstrated: `demoSticks` moves, `stop` gives the drone back. */
  showing?: { slow: boolean; onboard: boolean };
  timeLeft?: number;
  /** Continue after reading, skip the step, show the ghost of the autopilot. Buttons appear for the ones that exist. */
  next?: () => void; skip?: () => void; demo?: () => void; stop?: () => void;
  /** Half speed for practice, offered where everything is over in a second. */
  slow?: boolean; slowmo?: () => void;
}

export interface FreestyleView { score: number; /** Points of the running combo, not banked yet */ combo: number; multiplier: number; /** 0..1 time left to continue the combo */ hold: number; /** Seconds left in a timed run */ timeLeft?: number; /** Challenges of this run, at most three. */ tasks?: { label: L10n; done: boolean; /** e.g. "2 / 4" */ value?: string }[]; /** The tasks are the challenge of the day. */ daily?: boolean }
export interface TrickView { id: number; name: L10n; points: number; combo: number }

export interface CrashView {
  kind: 'crash' | 'stuck' | 'water' | 'flipped';
  /** Seconds until the automatic reset, undefined without one. */
  resetIn?: number;
  /** It leads to the last gate of the race instead of the start. */
  atGate?: boolean;
}
export interface BatteryView { level: 'low' | 'critical'; cell: number; /** 0..100 */ percent: number }
export interface StatsView { fps: number; frameMs: number; gpuMs: number; simMs: number; calls: number; triangles: number; /** Render scale 0..1.5 */ scale: number; inputMs?: number; inputHz?: number }
export interface LapView { id: number; lap: number; laps: number; time: number; best: boolean; delta?: number }
export interface SplitView { id: number; gate: number; time: number; delta?: number }

export interface ResultView {
  kind: 'race' | 'lesson' | 'freestyle';
  map: MapDef;
  drone: string;
  /** Race */
  course?: CourseDef;
  time?: number;
  laps?: number[];
  medal?: Medal;
  /** Personal best before this run. */
  previous?: number;
  best?: boolean;
  /** The replay is stored already. */
  saved?: boolean;
  /** Lesson */
  lesson?: { id: string; title: L10n; /** One line why it matters, or what to practise next */ note?: L10n };
  stars?: 0 | 1 | 2 | 3;
  goals?: { label: L10n; done: boolean; value?: string; /** Which star this goal is for */ star?: 1 | 2 | 3 }[];
  /** Freestyle */
  score?: number;
  previousScore?: number;
  tricks?: { name: L10n; count: number; points: number }[];
  /** Main button "next": following lesson or course. */
  next?: { label: L10n; run: () => void };
  /** What the coach saw: one to three pieces of advice, most useful first, some with the lesson that trains it. May arrive a moment after the result. */
  advice?: { text: L10n; lesson?: string }[];
  /** Flown against others: the table of the room belongs beside it. */
  online?: boolean;
  /** Offers "Save replay". Resolves when it is stored. */
  save?: () => Promise<void>;
  /** Watch what was just flown. */
  watch?: () => void;
}

/** Live stick positions for the overlay, written every frame. A plain object, the overlay reads it in its own frame callback. */
export const sticks = { roll: 0, pitch: 0, yaw: 0, throttle: 0 };
/** Arrow at the edge of the picture while the next gate is out of sight, written every frame. `on` is how clearly it is drawn (0..1), `angle` in radians clockwise from the top. */
export const gatePointer = { on: 0, angle: 0, distance: 0, missed: false };
/** Names over the drones of the others, written every frame: place in the picture 0..1 from the top left, metres to the camera. */
export interface PilotTag { slot: number; name: string; color: string; x: number; y: number; on: number; distance: number }
export const pilotTags: PilotTag[] = [];
/** The same for a demonstration of the lesson. */
export const demoSticks = { roll: 0, pitch: 0, yaw: 0, throttle: 0 };

export const hud = {
  /** H hides the whole layer, photo mode and replays switch it off. */
  visible: signal(true),
  loading: signal<LoadingState | null>(null),
  source: signal<InputFrame['source']>('none'),
  prompt: signal<PromptKind | null>(null),
  /** Running race clock in seconds since GO, may change every frame. */
  clock: signal(0),
  /** Motors are live. */
  armed: signal(false),
  /** Assign a copy when a gate, lap, phase or hint changed: `hud.race.value = { ...race.state }`. */
  race: signal<RaceState | null>(null),
  course: signal<CourseDef | null>(null),
  lap: signal<LapView | null>(null),
  split: signal<SplitView | null>(null),
  lesson: signal<LessonView | null>(null),
  freestyle: signal<FreestyleView | null>(null),
  tricks: signal<TrickView[]>([]),
  crash: signal<CrashView | null>(null),
  battery: signal<BatteryView | null>(null),
  /** Outside the map: seconds until the reset. */
  bounds: signal<{ seconds: number } | null>(null),
  /** Radio link lost, seconds of failsafe left or undefined. */
  failsafe: signal<{ seconds?: number } | null>(null),
  /** The controller that flew was unplugged. The game pauses, the dialog closes when it is back or the pilot continues with something else. */
  lostController: signal<{ name: string } | null>(null),
  stats: signal<StatsView | null>(null),
  showStats: signal(false),
  /** Stick overlay in the HUD; starts with settings.osd.sticks. */
  showSticks: signal(true),
  /** Practice speed, shown when it is not 1. */
  speed: signal(1),
  note: signal<{ id: number; text: L10n } | null>(null),
  /** One explanation in plain words that stays long enough to be read. */
  tip: signal<{ id: number; title: L10n; text: L10n } | null>(null),
  /** List of the keys over the flight. */
  keys: signal(false),
  result: signal<ResultView | null>(null),
  photo: signal(false),
  /** A replay runs in place of the flight. */
  replaying: signal(false),
  /** The flight belongs to the room, see game/online.ts. A pilot in a room can also fly alone meanwhile. */
  together: signal(false),
};

/** True while the sticks belong to the drone: menus over the game take the navigation back. */
export const flying = computed(() => !hud.loading.value && !hud.result.value && !hud.photo.value && !hud.lostController.value);

/** The main pointer of this device is a finger. */
export const touchScreen = signal(false);
if (typeof matchMedia === 'function') { const m = matchMedia('(pointer: coarse)'); touchScreen.value = m.matches; m.addEventListener('change', () => { touchScreen.value = m.matches; }); }
/** Thumbs fly, or will fly: a touch screen on which no other device has been used. */
export const touching = computed(() => hud.source.value === 'touch' || (hud.source.value === 'none' && touchScreen.value));

let serial = 0;
const timers = new Map<string, ReturnType<typeof setTimeout>>();
function later(key: string, ms: number, fn: () => void): void { clearTimeout(timers.get(key)); timers.set(key, setTimeout(fn, ms)); }

export function showLap(v: Omit<LapView, 'id'>): void { hud.lap.value = { id: ++serial, ...v }; later('lap', 3600, () => { hud.lap.value = null; }); }
export function showSplit(v: Omit<SplitView, 'id'>): void { hud.split.value = { id: ++serial, ...v }; later('split', 2200, () => { hud.split.value = null; }); }
export function pushTrick(v: Omit<TrickView, 'id'>): void {
  const id = ++serial;
  hud.tricks.value = [...hud.tricks.value.slice(-3), { id, ...v }];
  setTimeout(() => { hud.tricks.value = hud.tricks.value.filter((x) => x.id !== id); }, 2600);
}
/** Short confirmation of a key press, e.g. "Angle mode", "Ghost off", "Camera: chase". */
export function note(text: L10n): void { hud.note.value = { id: ++serial, text }; later('note', 1500, () => { hud.note.value = null; }); }

/** Explains something that happens for the first time, in words for a beginner. */
export function showTip(title: L10n, text: L10n, ms = 10_000): void { hud.tip.value = { id: ++serial, title, text }; later('tip', ms, () => { hud.tip.value = null; }); }

export function resetHud(): void {
  for (const t of timers.values()) clearTimeout(t);
  timers.clear();
  hud.prompt.value = hud.race.value = hud.course.value = hud.lap.value = hud.split.value = hud.lesson.value = hud.freestyle.value = null;
  hud.crash.value = hud.battery.value = hud.bounds.value = hud.failsafe.value = hud.lostController.value = hud.note.value = hud.tip.value = hud.result.value = null;
  hud.tricks.value = [];
  hud.clock.value = 0;
  hud.speed.value = 1;
  hud.photo.value = hud.armed.value = hud.keys.value = false;
  hud.visible.value = true;
  gatePointer.on = 0;
  sticks.roll = sticks.pitch = sticks.yaw = sticks.throttle = 0;
}
