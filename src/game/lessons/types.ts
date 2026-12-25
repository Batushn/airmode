// Declarative description of a lesson. Everything the pilot reads is L10n, everything the engine checks is data.
// Positions are world metres (y above the ground unless `y0` says otherwise), headings are compass degrees: 0 = -Z, 90 = +X.
import type { L10n, Sticks, TuneParams, Vec3 } from '../../core/types';

export type ChapterId = 'basics' | 'orientation' | 'forward' | 'acro' | 'precision' | 'freestyle' | 'racing' | 'cinematic' | 'tuning';
export interface Chapter { id: ChapterId; order: number; title: L10n; blurb: L10n; /** name of an icon in the UI kit, or a glyph fallback */ icon: string }

/** What menus need to know. LESSONS in index.ts is the ordered list. */
export interface LessonMeta {
  id: string;
  title: L10n;
  blurb: L10n;
  category: ChapterId;
  /** Position in the whole curriculum, 0 based. */
  order: number;
  /** Estimated time for the first pass. */
  minutes: number;
  /** 1 first flight .. 5 expert */
  level: 1 | 2 | 3 | 4 | 5;
  map: string;
  /** Preset id, the pilot may override it. */
  drone?: string;
  /** Flight mode the lesson switches to, INPUT.mode of the schema. */
  mode: number;
  /** Lessons that make this one easier. A recommendation, never a lock. */
  after: string[];
  steps: number;
  /** What one, two and three stars ask for, in readable form. */
  stars: [L10n[], L10n[], L10n[]];
}

export type Range = readonly [min: number, max: number];

export type Zone =
  | { shape: 'box'; at: Vec3; half: Vec3; heading?: number }
  | { shape: 'sphere'; at: Vec3; r: number }
  | { shape: 'cylinder'; at: Vec3; r: number; /** height range relative to at.y */ h: Range };

/** Conditions on the flight state. A goal holds while all of them are true. */
export interface Bands {
  /** Height above ground, m */
  alt?: Range;
  /** Lean angle from level, deg */
  tilt?: Range;
  /** Ground speed, m/s */
  speed?: Range;
  /** Vertical speed, m/s */
  climb?: Range;
  heading?: { deg: number; tol: number };
  /** Absolute yaw rate, deg/s */
  yaw_rate?: Range;
  throttle?: Range;
  /** Nose versus direction of travel, deg */
  slip?: number;
  inverted?: boolean;
  /** Keep the nose on a point, deg */
  facing?: { at: Vec3; tol: number };
}

/** An opening. The pilot flies along `heading`; pitch -90 is a dive gate (downwards), +90 a gate flown upwards. */
export interface GateSpec {
  at: Vec3;
  heading: number;
  pitch?: number;
  /** Opening in metres. */
  size: readonly [w: number, h: number];
  shape?: 'rect' | 'round' | 'flag';
  both?: boolean;
  /** Lowest speed accepted, m/s */
  min_speed?: number;
}

export type PathSpec =
  | { kind: 'points'; points: Vec3[]; closed?: boolean }
  | { kind: 'circle'; at: Vec3; r: number; from: number; turns: number }
  | { kind: 'eight'; a: Vec3; b: Vec3; r: number; laps: number }
  | { kind: 'slalom'; poles: Vec3[]; side: number; lead: number }
  /** Follows the ground at `height`. */
  | { kind: 'terrain'; points: readonly [x: number, z: number][]; height: number };

export type Goal =
  /** The pilot confirms the card (runner.next()), or it closes itself after `after` seconds. */
  | { type: 'ack'; after?: number }
  | { type: 'sticks'; moves: { axis: keyof Sticks; to: number; text: L10n }[] }
  | { type: 'arm'; armed: boolean }
  | ({ type: 'hold'; seconds: number; zone?: Zone } & Bands)
  | ({ type: 'visit'; zones: Zone[]; dwell?: number } & Bands)
  | { type: 'gates'; gates: GateSpec[]; laps?: number }
  /** Course of the map by id, or '#0' for the first one. */
  | { type: 'course'; course: string; laps?: number }
  /** Named spots of the map in this order, for lessons on other maps. */
  | { type: 'spots'; spots: number[]; r: number }
  | ({ type: 'path'; path: PathSpec; radius: number } & Bands)
  | { type: 'orbit'; at: Vec3; radius: Range; alt?: Range; degrees: number; facing?: number; inverted?: boolean; dir?: 'left' | 'right' }
  | { type: 'trick'; any: string[]; count?: number; /** lowest height during the trick */ floor?: number; max_drop?: number; near?: { at: Vec3; r: number }; min_height?: number }
  | { type: 'recover'; cases: { roll: number; pitch: number; vel: Vec3 }[]; at: Vec3; floor: number; within: number }
  | { type: 'land'; at: Vec3; r: number; max_touch: number; disarm?: boolean; /** height of the platform */ h?: number }
  | { type: 'track'; path: PathSpec; speed: number; dist: Range; frame: number; seconds: number }
  | { type: 'freefall'; from: number; seconds: number; catch_above: number }
  /** Tuning lab: sharp stick inputs on one axis, the answer of the gyro is measured. */
  | { type: 'snaps'; axis: 'roll' | 'pitch' | 'yaw'; count: number; rate: number }
  | { type: 'punch'; count: number }
  | { type: 'propwash'; drops: number; from: number };
export type GoalType = Goal['type'];

export interface MarkerDef {
  kind: 'ring' | 'box' | 'pad' | 'arrow' | 'beam' | 'path' | 'line';
  at?: Vec3;
  heading?: number;
  pitch?: number;
  size?: Vec3;
  path?: PathSpec;
  color?: 'target' | 'info' | 'warn' | 'done';
}

/** Loopable stick animation for the overlay, in pilot axes; the overlay maps axes to sticks for the pilot's mode. */
export interface StickAnim {
  loop: number;
  keys: { t: number; roll?: number; pitch?: number; yaw?: number; throttle?: number }[];
  /** Axes to emphasise. */
  focus: (keyof Sticks)[];
}

export interface StartPose { at: Vec3; heading: number; /** Use this spawn of the map instead, for maps whose layout the lesson does not know. */ spawn?: number; /** metres per second along the heading */ speed?: number; /** in the air, rotors running */ air?: boolean }

export interface StepDef {
  id: string;
  title: L10n;
  /** Instruction card. */
  text: L10n;
  /** Short second line: what to watch. */
  focus?: L10n;
  sticks?: StickAnim;
  goal: Goal;
  markers?: MarkerDef[];
  /** Puts the drone here when the step starts and after a failed try. */
  start?: StartPose;
  /** Where a new try begins when the step flows on from the one before. Without it, that is where the step began. */
  retry?: StartPose;
  time_limit?: number;
  /** Leaving this height range fails the try. */
  floor?: number;
  ceiling?: number;
  /** Tuning lab: values applied on top of the drone's tune while the step runs. */
  tune?: TuneParams;
  /** Tuning lab: name shown in the comparison. */
  tag?: L10n;
  /** Tips that make sense here besides the general ones. */
  tips?: TipId[];
  mode?: number;
  slowmo?: number;
  /** Autopilot program for the ghost. Derived from the goal when missing; false for none. */
  demo?: DemoOp[] | false;
}

export type MetricId =
  | 'time' | 'resets' | 'assist' | 'smooth' | 'alt_error' | 'box_error' | 'slip' | 'centring' | 'touch' | 'pad' | 'drop' | 'over_rotation' | 'min_speed' | 'avg_speed'
  | 'path_error' | 'spread' | 'propwash' | 'frame_error' | 'yaw_jerk' | 'recovery' | 'accuracy' | 'best_split';
export interface Criterion { m: MetricId; max?: number; min?: number }

export interface LessonDef {
  id: string;
  title: L10n;
  blurb: L10n;
  category: ChapterId;
  minutes: number;
  level: LessonMeta['level'];
  /** Default proving-ground */
  map?: string;
  drone?: string;
  /** Default 0 acro */
  mode?: number;
  slowmo?: number;
  /** `los`: seen from the pilot's position instead of the goggles. */
  camera?: 'fpv' | 'los';
  /** Wind, propwash and damage presets while learning. */
  gameplay?: { damage?: 0 | 1 | 2; wind?: number; propwash?: number; battery?: 0 | 1 | 2 };
  after?: string[];
  start: StartPose;
  steps: StepDef[];
  two: Criterion[];
  three: Criterion[];
  /** Why it matters and common mistakes, shown before the flight and on the result page. */
  brief: L10n;
}

export type TipId = string;

/** Autopilot program. */
export type DemoOp =
  | { do: 'wait'; s: number }
  | { do: 'arm' } | { do: 'disarm' }
  | { do: 'sticks'; keys: StickAnim['keys']; s: number }
  | { do: 'hover'; at: Vec3; heading?: number; s: number; look?: Vec3 }
  | { do: 'fly'; path: PathSpec; speed: number; look?: 'path' | Vec3 | number; accel?: number; stop?: boolean }
  /** Through gates at speed, optionally several laps. */
  | { do: 'race'; gates: GateSpec[]; speed: number; laps?: number }
  /** Behind a target that moves along the path, `gap` metres back and `height` above it. */
  | { do: 'follow'; path: PathSpec; speed: number; gap: number; height: number; s: number }
  | { do: 'climb'; to: number }
  /** Rotate about one pilot axis by `deg` at `rate`, throttle fixed. `level`: finish wings level. */
  | { do: 'rotate'; axis: 'roll' | 'pitch' | 'yaw'; deg: number; rate: number; throttle: number; yaw?: number }
  /** Hold attitude rates and throttle. */
  | { do: 'rates'; roll?: number; pitch?: number; yaw?: number; throttle: number; s: number }
  /** Punch, 0..1 throttle for s seconds with level attitude */
  /** `lean`: degrees nose down while climbing, for some speed at the top */
  | { do: 'punch'; throttle: number; s: number; lean?: number }
  | { do: 'level'; s: number }
  /** Upright from any attitude and caught, again and again. */
  | { do: 'recover'; s: number }
  /** Turn on the spot at a constant yaw rate and height. */
  | { do: 'spin'; rate: number; to: number; s: number }
  /** Inverted orbit: thrust axis `tilt` degrees from vertical, turning at `spin` deg/s, `accel` m/s2 of thrust. */
  | { do: 'cone'; tilt: number; spin: number; accel: number; s: number }
  | { do: 'loop'; at: Vec3; r: number; heading: number; speed: number; dir: 'power' | 'matty' }
  | { do: 'land'; at: Vec3 };
