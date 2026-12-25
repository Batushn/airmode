// Finds the smallest change that makes a compatibility problem go away without making a new one.
import { checkCompatibility, computeLayout, hasPart, part, PRESETS, SPECS, type FrameSpec, type PartSpec } from '../../../drone';
import { L } from '../../../core/i18n';
import type { DroneConfig, DroneStats, L10n } from '../../../core/types';

export type Issue = DroneStats['issues'][number];
export type SingleKind = Exclude<keyof DroneConfig['parts'], 'extras'>;
export interface Fix { config: DroneConfig; /** What the button does, e.g. "Fit Nodewerk 4in1 50". */ label: L10n; /** Where the change happens, for highlighting. */ kinds: string[] }

/** Every part is in the catalogue. Drones of an older version may carry one that is gone. */
export const complete = (d: DroneConfig): boolean => [d.parts.frame, d.parts.motor, d.parts.prop, d.parts.battery, d.parts.esc, d.parts.fc, d.parts.camera, d.parts.vtx, d.parts.antenna, d.parts.receiver, ...d.parts.extras].every(hasPart);
/** The factory drone that shares the most parts with this one, the frame counts most. */
function relative(d: DroneConfig): DroneConfig {
  const alike = (p: DroneConfig) => (Object.keys(p.parts) as (keyof DroneConfig['parts'])[]).reduce((n, k) => n + (p.parts[k] === d.parts[k] ? (k === 'frame' ? 4 : 1) : 0), 0);
  return PRESETS.reduce((a, b) => (alike(b) > alike(a) ? b : a));
}
/** The same drone with a stand-in for every part that is gone, for pictures and measures. */
export function presentable(d: DroneConfig): DroneConfig {
  if (complete(d)) return d;
  const p = { ...d.parts, extras: d.parts.extras.filter(hasPart) }, from = relative(d).parts;
  for (const k of Object.keys(from) as (keyof typeof p)[]) if (k !== 'extras' && !hasPart(p[k])) p[k] = from[k];
  return { ...d, parts: p };
}

/** Numbers change with the build, the sentence stays: that identifies a problem. */
export const issueKey = (i: Issue): string => i.text.en.replace(/[\d.]+/g, '#');
const weigh = (list: Issue[]) => list.reduce((a, i) => a + (i.level === 'error' ? 40 : 6), 0);

/** What a pilot would rather swap: a pack or a set of props before motors, the frame last. */
const EFFORT: Record<SingleKind, number> = { prop: 1, battery: 1.2, camera: 1.6, vtx: 1.8, esc: 1.7, fc: 1.9, motor: 2.6, frame: 6, antenna: 1, receiver: 1 };
const KINDS: [RegExp, SingleKind[]][] = [
  [/props|prop disc/i, ['prop', 'frame']], [/bolt pattern/i, ['motor', 'frame']], [/flight controller is|FC and ESC|all-in-one/i, ['fc', 'esc', 'frame']], [/ESC is #/i, ['esc', 'fc', 'frame']],
  [/too much for this motor|wound for/i, ['battery', 'motor']], [/this ESC|ESC does not start/i, ['esc', 'battery']], [/ESC/i, ['esc', 'prop', 'motor', 'battery']],
  [/motor is good|Thrust to weight/i, ['prop', 'battery', 'motor']], [/pack would/i, ['battery', 'prop']], [/camera does not fit|different systems/i, ['camera', 'vtx']], [/VTX is taller/i, ['vtx']], [/battery hangs|heavy by/i, ['battery']],
];
const near = (a: number, b: number) => Math.abs(Math.log((a + 0.5) / (b + 0.5)));
/** Distance between two parts of a kind: weight, price and what the part is about. */
function apart(a: PartSpec, b: PartSpec): number {
  let d = near(a.mass_g, b.mass_g) + 0.35 * near(a.price_usd, b.price_usd);
  if (a.kind === 'motor' && b.kind === 'motor') d += near(a.kv, b.kv);
  if (a.kind === 'prop' && b.kind === 'prop') d += 2 * near(a.diameter_in, b.diameter_in) + 0.5 * near(a.pitch_in, b.pitch_in) + 0.2 * Math.abs(a.blades - b.blades);
  if (a.kind === 'battery' && b.kind === 'battery') d += near(a.capacity_mah, b.capacity_mah) + (a.cells === b.cells ? 0 : 0.25) + (a.chem === b.chem ? 0 : 0.3);
  if (a.kind === 'esc' && b.kind === 'esc') d += 0.5 * near(a.i_max_a, b.i_max_a);
  if (a.kind === 'camera' && b.kind === 'camera') d += a.feed === b.feed ? 0 : 0.5;
  if (a.kind === 'vtx' && b.kind === 'vtx') d += (a.system === b.system ? 0 : 0.5) + 0.3 * near(a.power_mw, b.power_mw);
  return d;
}
const fits = (c: DroneConfig, id: string, kind: SingleKind): DroneConfig => ({ ...c, parts: { ...c.parts, [kind]: id } });

/** `keep` is a part that is not up for discussion. */
export function findFix(c: DroneConfig, issue: Issue, keep?: SingleKind): Fix | null {
  const key = issueKey(issue), before = weigh(checkCompatibility(c));
  let best: Fix | null = null, cost = Infinity;
  const offer = (config: DroneConfig, price: number, label: () => L10n, kinds: string[]) => {
    if (price >= cost) return;
    const left = checkCompatibility(config);
    if (left.some((i) => issueKey(i) === key)) return;
    const w = weigh(left);
    if (w >= before) return;
    const total = price + w * 0.25;
    if (total < cost) { cost = total; best = { config, label: label(), kinds }; }
  };
  const extras = c.parts.extras.filter(hasPart);
  if (extras.length !== c.parts.extras.length) offer({ ...c, parts: { ...c.parts, extras } }, 0.1, () => L('Remove the unknown part', 'Bilinmeyen parçayı çıkar'), ['extra']);

  if (/heavy by|hangs over/.test(issue.text.en)) {
    const [z, up] = c.battery_offset_mm;
    for (let mm = 4; mm <= 48; mm += 4) for (const d of [-mm, mm]) { const v = z + d; if (Math.abs(v) <= 60) offer({ ...c, battery_offset_mm: [v, up] }, 0.1 + mm * 0.012, () => (d < 0 ? L(`Move the battery ${mm} mm forward`, `Bataryayı ${mm} mm öne al`) : L(`Move the battery ${mm} mm back`, `Bataryayı ${mm} mm geri al`)), ['battery']); }
  }
  if (/under the belly|Whoops carry/.test(issue.text.en)) {
    const m = c.battery_mount === 'top' ? 'bottom' as const : 'top' as const;
    offer({ ...c, battery_mount: m }, 0.3, () => (m === 'top' ? L('Mount the battery on top', 'Bataryayı üste tak') : L('Mount the battery underneath', 'Bataryayı alta tak')), ['battery']);
  }
  if (/action camera|dead weight/.test(issue.text.en)) {
    for (const id of c.parts.extras) offer({ ...c, parts: { ...c.parts, extras: c.parts.extras.filter((x) => x !== id) } }, 0.5, () => { const p = part(id); return L(`Remove ${p.name}`, `${p.name} parçasını çıkar`); }, ['extra']);
  }
  const wanted = KINDS.find(([re]) => re.test(key))?.[1] ?? (Object.keys(EFFORT) as SingleKind[]);
  const like = presentable(c).parts, now = (k: SingleKind) => part<PartSpec>(like[k]);
  const name = (p: PartSpec) => `${p.brand} ${p.name}`;
  // A pack is judged by the drone it has to feed, not by the one that is on it by mistake: about half of the weight without it.
  const items = computeLayout(presentable(c)).items, idealPack = items.reduce((a, i) => (i.kind === 'battery' ? a : a + i.mass), 0) * 0.5;
  // Props are judged by the frame for the same reason: they should fill it, whatever is on the motors now.
  const { frame } = like, room = (part<PartSpec>(frame) as FrameSpec).prop_max_in;
  const distance = (cur: PartSpec, p: PartSpec) => (p.kind === 'battery' ? 1.2 * near(p.mass_g, idealPack) + 0.3 * apart(cur, p) : p.kind === 'prop' ? 2.5 * Math.abs(Math.log(room / p.diameter_in)) + 0.3 * apart(cur, p) : apart(cur, p));
  const single = (kinds: SingleKind[]) => {
    for (const k of kinds) { if (k === keep) continue; const cur = now(k); for (const p of SPECS) if (p.kind === k && p.id !== c.parts[k]) offer(fits(c, p.id, k), EFFORT[k] * (0.4 + distance(cur, p)), () => L(`Fit ${name(p)}`, `${name(p)} tak`), [k]); }
  };
  if (/Unknown part/.test(issue.text.en)) single((Object.keys(EFFORT) as SingleKind[]).filter((k) => !hasPart(c.parts[k]))); else single(wanted);
  // Boards of one stack often have to change together.
  if (!best && wanted.includes('fc') && wanted.includes('esc')) {
    const fc = now('fc'), esc = now('esc');
    for (const f of SPECS) if (f.kind === 'fc') for (const e of SPECS) if (e.kind === 'esc' && f.stack_mm === e.stack_mm) offer(fits(fits(c, f.id, 'fc'), e.id, 'esc'), 4 + apart(fc, f) + apart(esc, e), () => L(`Fit ${f.name} with ${e.name}`, `${f.name} ile ${e.name} tak`), ['fc', 'esc']);
  }
  if (!best) single((Object.keys(EFFORT) as SingleKind[]).filter((k) => !wanted.includes(k)));
  return best;
}

/** One way out per problem. A change that solves several at once is offered for all of them, so nobody has to buy two batteries. */
export function findFixes(c: DroneConfig, issues: Issue[]): Map<string, Fix> {
  const all = issues.map((i) => findFix(c, i)).filter((f) => f !== null).map((fix) => { const left = checkCompatibility(fix.config); return { fix, keys: new Set(left.map(issueKey)), rest: weigh(left) }; }), out = new Map<string, Fix>();
  for (const i of issues) { const k = issueKey(i); let best: (typeof all)[number] | undefined; for (const f of all) if (!f.keys.has(k) && (!best || f.rest < best.rest)) best = f; if (best) out.set(k, best.fix); }
  return out;
}

/** A flying start on a bare frame: what the factory fits on the closest size, changed only where this frame wants something else. */
export function buildOn(frame: string): DroneConfig {
  const want = part<FrameSpec>(frame), far = (d: DroneConfig) => { const f = part<FrameSpec>(d.parts.frame); return 4 * Math.abs(Math.log(f.prop_max_in / want.prop_max_in)) + (!!f.guards === !!want.guards ? 0 : 1) + (f.layout === want.layout ? 0 : 0.1) + near(f.mass_g, want.mass_g) * 0.3; };
  const from = PRESETS.reduce((a, b) => (far(b) < far(a) ? b : a));
  // The props fill the frame, the rest of the factory build follows from there.
  const props = SPECS.filter((p) => p.kind === 'prop' && p.diameter_in <= want.prop_max_in), had = part<PartSpec>(from.parts.prop), miss = (p: PartSpec) => (p.kind === 'prop' ? 5 * Math.log(want.prop_max_in / p.diameter_in) : 0) + apart(had, p);
  const prop = props.reduce((a, b) => (miss(b) < miss(a) ? b : a), props[0]).id;
  let c: DroneConfig = { ...from, parts: { ...from.parts, frame, prop, extras: [] } };
  for (let i = 0; i < 12; i++) {
    c = { ...c, battery_offset_mm: [centreBattery(c), c.battery_offset_mm[1]] };
    const best = checkCompatibility(c).map((x) => findFix(c, x, 'frame')).filter((f) => f !== null).reduce<{ c: DroneConfig; w: number } | null>((a, f) => { const w = weigh(checkCompatibility(f.config)); return !a || w < a.w ? { c: f.config, w } : a; }, null);
    if (!best) break;
    c = best.c;
  }
  return c;
}

/** Offset that puts the centre of gravity between the motors, found with the real mass model. */
export function centreBattery(c: DroneConfig): number {
  const off = (v: number) => { const l = computeLayout({ ...c, battery_offset_mm: [v, c.battery_offset_mm[1]] }); return l.cg[2] - l.motors.reduce((a, m) => a + m[1], 0) / 4; };
  let lo = -60, hi = 60;
  if (off(lo) > 0) return lo;
  if (off(hi) < 0) return hi;
  for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (off(m) > 0) hi = m; else lo = m; }
  return Math.round((lo + hi) / 2);
}
