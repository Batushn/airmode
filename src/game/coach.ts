// The instructor after the landing: reads the recording (and the blackbox when there is one), gives marks for single skills and says the one to three
// things that help most, each with the lesson that trains it. The marks are kept for the progress graphs.
import { signal } from '@preact/signals';
import { Vector3 } from 'three';
import { stats, track, type Track } from '../core/analysis/flight';
import { fromSim } from '../core/analysis/log';
import { db } from '../core/db';
import { L } from '../core/i18n';
import type { GameMode, L10n, Recording, ResolvedGate } from '../core/types';
import { S, STATE_COUNT } from '../sim/gen';
import { clamp, compass, Flight, smoothScore, StickMeter, wrap180 } from './lessons/flight';
import { crossing } from './gate-math';
import { TrickDetector, type NearMiss, type TrickEvent } from './tricks';

export type SkillId = 'sticks' | 'throttle' | 'turns' | 'gates' | 'look' | 'corners' | 'laps' | 'rotation';
export interface SkillInfo { id: SkillId; name: L10n; /** What a good mark means */ hint: L10n; lesson: string }
export const SKILLS: SkillInfo[] = [
  { id: 'sticks', name: L('Smooth sticks', 'Yumuşak stick'), hint: L('Few, small corrections', 'Az ve küçük düzeltme'), lesson: 'hover-acro' },
  { id: 'throttle', name: L('Throttle', 'Gaz'), hint: L('Rests at the hover point, moves without bursts', 'Hover noktasında durur, birden yüklenmez'), lesson: 'throttle-control' },
  { id: 'turns', name: L('Turns', 'Virajlar'), hint: L('Nose follows the path, height stays', 'Burun yolu izler, irtifa sabit kalır'), lesson: 'coordinated-turn' },
  { id: 'gates', name: L('Gate line', 'Kapı hattı'), hint: L('Through the middle of the opening', 'Açıklığın ortasından geçiş'), lesson: 'first-gates' },
  { id: 'look', name: L('Looking ahead', 'İleri bakış'), hint: L('The turn starts at the gate, not after it', 'Viraj kapıdan sonra değil, kapıda başlar'), lesson: 'racing-line' },
  { id: 'corners', name: L('Corner speed', 'Viraj hızı'), hint: L('Speed is carried through the corner', 'Hız viraj boyunca korunur'), lesson: 'corner-speed' },
  { id: 'laps', name: L('Consistency', 'Tutarlılık'), hint: L('Laps within a few percent', 'Turlar birbirine çok yakın'), lesson: 'consistency' },
  { id: 'rotation', name: L('Flips and rolls', 'Flip ve roll'), hint: L('Full turns that stop level', 'Tam dönüp düz biten hareketler'), lesson: 'roll' },
];
export type Marks = Partial<Record<SkillId, number>>;

export interface Advice { id: string; text: L10n; lesson?: string; /** Larger is more urgent. */ weight: number }
/** Measured values behind the marks, for tests, graphs and curious pilots. */
export interface Facts {
  seconds: number; distance: number; /** m/s */ top: number; crashes: number;
  /** Changes of stick direction per second that no turn and no trick asked for */ corrections: number;
  /** Throttle travel per second, share of the time with the throttle closed, position at which the height stays the same */ pump: number; closed: number; hover: number;
  /** Nose against the path in turns, deg, + = nose points out; climb in turns, m/s */ slip?: number; turnClimb?: number;
  /** Distance from the gate centre in half openings, mean offsets in metres (+ right, + high) */ centre?: number; right?: number; high?: number; passes: number;
  /** Seconds between a gate and the start of the turn to the next */ reaction?: number;
  /** Lowest speed in corners as a share of the speed into them; the gate with the greatest loss, 1-based, and its speeds, m/s */ kept?: number; slowGate?: number; slowFrom?: number; slowTo?: number;
  laps: number[]; /** Scatter of the lap times as a share */ spread?: number; /** Section with the most time to win against the own best: the gate it starts at, 1-based, and seconds per lap */ lossGate?: number; loss?: number;
  /** Mean angle past (+) or short of (-) full turns, deg */ over?: number; tricks: number; near: number;
  /** Shaking in calm flight, deg/s rms, and how far the gyro lags behind the sticks, share */ shake?: number; lag?: number;
}
export interface CoachReport { marks: Marks; /** 0..100 */ overall: number; /** One to three, most useful first */ advice: Advice[]; facts: Facts }

export interface CoachInput {
  recording: Pick<Recording, 'data' | 'hz' | 'stride'>;
  gates?: readonly ResolvedGate[];
  laps?: readonly number[];
  /** Records of ISim.blackbox(). */
  blackbox?: Float32Array;
  /** Height above ground is only needed to tell flying from lying around. */
  ground?(x: number, z: number): number;
  crashes?: number;
  imperial?: boolean;
}

const a = new Vector3(), b = new Vector3(), c = new Vector3();
const mean = (v: readonly number[]): number => (v.length ? v.reduce((x, y) => x + y, 0) / v.length : 0);
const median = (v: readonly number[]): number => { if (!v.length) return 0; const s = [...v].sort((x, y) => x - y); return s[s.length >> 1]; };
const bell = (x: number, width: number, power = 2): number => 100 * Math.exp(-Math.pow(Math.abs(x) / width, power));
const dec = (x: number, n = 1): { en: string; tr: string } => ({ en: x.toFixed(n), tr: x.toFixed(n).replace('.', ',') });

interface Pass { gate: number; t: number; i: number; /** half openings */ u: number; v: number; /** metres */ x: number; y: number }

function passes(k: Track, gates: readonly ResolvedGate[]): Pass[] {
  const out: Pass[] = [];
  for (let i = 1; i < k.n; i++) {
    if (k.cut[i]) continue;
    a.set(k.x[i - 1], k.y[i - 1], k.z[i - 1]); b.set(k.x[i], k.y[i], k.z[i]);
    for (let g = 0; g < gates.length; g++) {
      const gate = gates[g], m = gate.matrix.elements;
      // Cheap test first: far away from the frame nothing can be crossed
      if (Math.abs(b.x - m[12]) > 12 || Math.abs(b.z - m[14]) > 12 || Math.abs(b.y - m[13]) > 12) continue;
      const hit = crossing(gate, a, b);
      if (!hit || (hit.wrong && !gate.both)) continue;
      const back = hit.wrong ? -1 : 1, t = k.t[i - 1] + (k.t[i] - k.t[i - 1]) * hit.t;
      c.lerpVectors(a, b, hit.t).applyMatrix4(gate.inverse);
      const last = out[out.length - 1];
      if (last && last.gate === g && t - last.t < 0.6) continue;
      out.push({ gate: g, t, i, u: (c.x * back * 2) / gate.size[0], v: (c.y * 2) / gate.size[1], x: c.x * back, y: c.y });
    }
  }
  return out;
}

export function coach(input: CoachInput): CoachReport {
  const { recording: rec } = input, k = track(rec), n = k.n, dt = 1 / rec.hz, marks: Marks = {}, advice: Advice[] = [];
  const add = (id: string, weight: number, en: string, tr: string, lesson?: string): void => { advice.push({ id, weight, text: { en, tr }, lesson }); };
  const kmh = (v: number): { en: string; tr: string } => (input.imperial ? { en: `${Math.round(v * 2.23694)} mph`, tr: `${Math.round(v * 2.23694)} mph` } : { en: `${Math.round(v * 3.6)} km/h`, tr: `${Math.round(v * 3.6)} km/h` });
  const metres = (v: number): { en: string; tr: string } => (input.imperial ? { en: `${dec(v * 3.28084).en} ft`, tr: `${dec(v * 3.28084).tr} ft` } : { en: `${Math.round(v * 100)} cm`, tr: `${Math.round(v * 100)} cm` });

  // ───────── one pass over the flight
  const f = new Flight(), s = new Float32Array(STATE_COUNT), sticks = { roll: 0, pitch: 0, yaw: 0, throttle: 0 }, meter = new StickMeter(0.05), det = new TrickDetector(), tricks: TrickEvent[] = [], near: NearMiss[] = [];
  det.onTrick = (e) => tricks.push({ ...e });
  const course = new Float32Array(n), vx = new Float32Array(n), vz = new Float32Array(n), q = rec.data, w = rec.stride;
  let flown = 0, travel = 0, closed = 0, turnT = 0, slipSum = 0, climbSum = 0, climbAbs = 0, cuts = 0, lastCourse = 0, bends = 0;
  const level: number[] = [];
  for (let i = 0; i < n; i++) {
    const p = i > 0 && !k.cut[i] ? i - 1 : i, e = i + 1 < n && !k.cut[i + 1] ? i + 1 : i, span = Math.max(1e-6, k.t[e] - k.t[p]);
    if (k.cut[i]) { cuts++; det.reset(); }
    vx[i] = e > p ? (k.x[e] - k.x[p]) / span : 0; vz[i] = e > p ? (k.z[e] - k.z[p]) / span : 0;
    const o = i * w, o0 = p * w;
    s[S.px] = k.x[i]; s[S.py] = k.y[i]; s[S.pz] = k.z[i]; s[S.vx] = vx[i]; s[S.vy] = k.climb[i]; s[S.vz] = vz[i];
    for (let j = 0; j < 4; j++) s[S.qx + j] = q[o + 4 + j];
    // Turn rate in the body frame from the step between two samples: conj(q0) * q1
    const sg = q[o0 + 4] * q[o + 4] + q[o0 + 5] * q[o + 5] + q[o0 + 6] * q[o + 6] + q[o0 + 7] * q[o + 7] < 0 ? -1 : 1, x0 = -q[o0 + 4], y0 = -q[o0 + 5], z0 = -q[o0 + 6], w0 = q[o0 + 7], x1 = q[o + 4] * sg, y1 = q[o + 5] * sg, z1 = q[o + 6] * sg, w1 = q[o + 7] * sg;
    const rx = w0 * x1 + x0 * w1 + y0 * z1 - z0 * y1, ry = w0 * y1 - x0 * z1 + y0 * w1 + z0 * x1, rz = w0 * z1 + x0 * y1 - y0 * x1 + z0 * w1, rw = w0 * w1 - x0 * x1 - y0 * y1 - z0 * z1;
    const len = Math.hypot(rx, ry, rz), rate = len > 1e-7 ? (2 * Math.atan2(len, rw)) / len / dt : 2 / dt, still = p === i ? 0 : rate;
    s[S.wx] = rx * still; s[S.wy] = ry * still; s[S.wz] = rz * still;
    const agl = input.ground ? k.y[i] - input.ground(k.x[i], k.z[i]) : 5;
    s[S.agl] = agl;
    const down = (agl < 0.12 && k.speed[i] < 1) || (k.speed[i] < 0.05 && k.throttle[i] < 0.03);
    s[S.armed] = 1; s[S.in_contact] = down ? 1 : 0;
    sticks.roll = k.roll[i]; sticks.pitch = k.pitch[i]; sticks.yaw = k.yaw[i]; sticks.throttle = k.throttle[i];
    f.update(s, sticks, dt);
    det.near = null;
    det.update(f);
    if (det.near) near.push(det.near);
    course[i] = f.course;
    const dc = i && !k.cut[i] ? wrap180(f.course - lastCourse) / dt : 0;
    lastCourse = f.course;
    if (down) continue;
    flown += dt;
    if (f.hspeed > 2.5 && Math.abs(dc) < 400) bends += Math.abs(dc) * dt;
    meter.update(sticks, dt);
    const busy = det.busy;
    if (i && !k.cut[i] && !busy) travel += Math.abs(k.throttle[i] - k.throttle[i - 1]);
    if (!busy && k.throttle[i] < 0.03) closed += dt;
    if (f.tilt < 25 && Math.abs(f.vy) < 0.8 && Math.abs(k.g[i] - 1) < 0.25) level.push(k.throttle[i]);
    if (!busy && f.uy > 0.1 && f.hspeed > 4 && Math.abs(dc) > 22 && Math.abs(dc) < 400 && f.tilt > 12) { turnT += dt; slipSum += wrap180(f.course - f.heading) * -Math.sign(dc) * dt; climbSum += f.vy * dt; climbAbs += Math.abs(f.vy) * dt; }
  }
  const all = stats(k), facts: Facts = { seconds: flown, distance: all.distance, top: all.maxSpeed, crashes: input.crashes ?? cuts, corrections: flown > 1 ? Math.max(0, meter.reversals - (bends / 90) * 5 - tricks.length * 6) / flown : 0, pump: flown > 1 ? travel / flown : 0, closed: flown > 1 ? closed / flown : 0, hover: median(level), passes: 0, laps: [...(input.laps ?? [])], tricks: tricks.length, near: near.length };
  if (flown < 6) return { marks, overall: 0, advice: [], facts };

  // ───────── hands
  marks.sticks = smoothScore(facts.corrections);
  if (marks.sticks < 62) add('sticks', 62 - marks.sticks + 12, `You change direction with the sticks ${dec(facts.corrections).en} times a second. Give one correction, wait for the drone to answer, then the next.`, `Stick'leri saniyede ${dec(facts.corrections).tr} kez yön değiştiriyorsun. Bir düzeltme ver, drone'un cevabını bekle, sonra diğerini ver.`, flown > 0 && f.hspeed < 3 ? 'hover-acro' : 'square');
  marks.throttle = bell(facts.pump, 1.5, 1.4) * (1 - clamp(facts.closed - 0.12, 0, 0.6));
  if (facts.closed > 0.22) add('throttle_closed', 30 + facts.closed * 60, `The throttle was fully closed ${Math.round(facts.closed * 100)} % of the time. Let it rest near your hover point${facts.hover > 0.05 ? `, about ${Math.round(facts.hover * 100)} %,` : ''} and move from there.`, `Uçuşun %${Math.round(facts.closed * 100)} kadarında gaz tamamen kapalıydı. Gazı hover noktana yakın tut${facts.hover > 0.05 ? ` (yaklaşık %${Math.round(facts.hover * 100)})` : ''} ve oradan oynat.`, 'throttle-control');
  else if (marks.throttle < 60) add('throttle_pump', 68 - marks.throttle, `You pump the throttle. ${facts.hover > 0.05 ? `Your hover point is at about ${Math.round(facts.hover * 100)} %: ` : ''}make small moves around it and let the drone settle.`, `Gazı pompalıyorsun. ${facts.hover > 0.05 ? `Hover noktan yaklaşık %${Math.round(facts.hover * 100)}: ` : ''}onun çevresinde küçük hareketler yap ve drone'un oturmasını bekle.`, 'throttle-control');

  // ───────── turns
  if (turnT > 2.5) {
    facts.slip = slipSum / turnT; facts.turnClimb = climbSum / turnT;
    const wander = climbAbs / turnT, gates = !!input.gates?.length;
    marks.turns = bell(Math.max(0, Math.abs(facts.slip) - 6), 34) * (gates ? 1 : 0.35 + 0.0065 * bell(Math.max(0, wander - 0.6), 3.2));
    if (facts.slip > 20) add('slip_out', 24 + facts.slip * 0.8, `In turns the nose points ${Math.round(facts.slip)}° out of the curve. Add yaw to the same side as roll until the picture turns around the middle.`, `Virajlarda burun ${Math.round(facts.slip)}° dışarı bakıyor. Roll ile aynı yöne yaw ekle, görüntü ortadan dönsün.`, 'coordinated-turn');
    else if (facts.slip < -26) add('slip_in', 16 - facts.slip * 0.8, `In turns the nose points ${Math.round(-facts.slip)}° into the curve and the drone slides. Bank more and yaw less.`, `Virajlarda burun ${Math.round(-facts.slip)}° içeri bakıyor ve drone kayıyor. Daha çok yatır, daha az yaw ver.`, 'coordinated-turn');
    if (!gates && Math.abs(facts.turnClimb) > 1.1) add('turn_height', 22 + Math.abs(facts.turnClimb) * 9, facts.turnClimb < 0 ? `You sink ${dec(-facts.turnClimb).en} m/s in turns. Add a little throttle the moment you bank.` : `You climb ${dec(facts.turnClimb).en} m/s in turns. Less throttle, or more bank.`, facts.turnClimb < 0 ? `Virajlarda saniyede ${dec(-facts.turnClimb).tr} m çöküyorsun. Yatırdığın anda biraz gaz ekle.` : `Virajlarda saniyede ${dec(facts.turnClimb).tr} m tırmanıyorsun. Gazı azalt ya da daha çok yatır.`, 'level-turns');
  }

  // ───────── gates
  const gates = input.gates ?? [], hits = gates.length ? passes(k, gates) : [];
  facts.passes = hits.length;
  if (hits.length >= 3) {
    facts.centre = mean(hits.map((h) => Math.hypot(h.u, h.v))); facts.right = mean(hits.map((h) => h.x)); facts.high = mean(hits.map((h) => h.y));
    marks.gates = bell(Math.max(0, facts.centre - 0.12), 0.72);
    const mu = mean(hits.map((h) => h.u)), mv = mean(hits.map((h) => h.v));
    if (Math.abs(mv) > 0.28 && Math.abs(mv) >= Math.abs(mu)) add('gate_height', 20 + Math.abs(mv) * 60, `You pass the gates ${metres(Math.abs(facts.high)).en} too ${mv > 0 ? 'high' : 'low'} on average. Set the height with throttle well before the gate.`, `Kapılardan ortalama ${metres(Math.abs(facts.high)).tr} ${mv > 0 ? 'yüksek' : 'alçak'} geçiyorsun. İrtifayı kapıdan çok önce gazla ayarla.`, 'first-gates');
    else if (Math.abs(mu) > 0.3) add('gate_side', 18 + Math.abs(mu) * 55, `You pass the gates ${metres(Math.abs(facts.right)).en} too far ${mu > 0 ? 'right' : 'left'} on average. Aim at the middle early and stop correcting shortly before it.`, `Kapılardan ortalama ${metres(Math.abs(facts.right)).tr} ${mu > 0 ? 'sağdan' : 'soldan'} geçiyorsun. Ortayı erken hedefle, kapıya yakınken düzeltmeyi bırak.`, 'gap');
    else if (facts.centre > 0.62) add('gate_scatter', 14 + facts.centre * 40, 'You hit the gates close to the frame, on every side. Line up earlier: the last ten metres should be straight.', 'Kapıların hep çerçevesine yakın geçiyorsun. Daha erken hizalan, son on metre düz olsun.', 'gap');

    // From gate to gate: when does the turn begin, how much speed survives
    const delays: number[] = [], kept: number[] = [], loss = new Map<number, { sum: number; from: number; to: number; n: number }>();
    for (let j = 0; j + 1 < hits.length; j++) {
      const h = hits[j], next = hits[j + 1];
      if (next.gate === h.gate || next.t - h.t > 15) continue;
      const m0 = gates[h.gate].matrix.elements, m1 = gates[next.gate].matrix.elements, bearing = compass(m1[12] - m0[12], m1[14] - m0[14]), want = wrap180(bearing - course[h.i]);
      let slow = Infinity, fast = k.speed[h.i];
      for (let i = h.i; i <= next.i; i++) slow = Math.min(slow, k.speed[i]);
      for (let i = Math.max(0, h.i - Math.round(rec.hz * 0.8)); i < h.i; i++) fast = Math.max(fast, k.speed[i]);
      if (Math.abs(want) < 35 || fast < 4) continue;
      const keep = clamp(slow / fast, 0, 1), l = loss.get(h.gate) ?? { sum: 0, from: 0, to: 0, n: 0 };
      kept.push(keep); l.sum += 1 - keep; l.from += fast; l.to += slow; l.n++; loss.set(h.gate, l);
      // Direction half a second before the gate against the direction needed: a quarter of the way there counts as turning
      const i0 = Math.max(0, h.i - Math.round(rec.hz * 0.5)), start = course[i0], need = wrap180(bearing - start);
      for (let i = i0; i <= next.i; i++) if (wrap180(course[i] - start) * Math.sign(need) > Math.abs(need) * 0.25 + 4) { delays.push(k.t[i] - h.t); break; }
    }
    if (delays.length >= 3) {
      facts.reaction = median(delays);
      marks.look = bell(Math.max(0, facts.reaction - 0.05), 0.55, 1.6);
      if (facts.reaction > 0.32) add('late_turn', 16 + facts.reaction * 55, `The turn to the next gate starts ${dec(facts.reaction, 2).en} s after you pass the last one. Look at the next gate before you fly through this one.`, `Bir sonraki kapıya dönüş, kapıdan ${dec(facts.reaction, 2).tr} sn sonra başlıyor. Kapıdan geçmeden önce gözünü bir sonrakine çevir.`, 'racing-line');
    }
    if (kept.length >= 3) {
      facts.kept = mean(kept);
      marks.corners = 100 * clamp((facts.kept - 0.15) / 0.65, 0, 1);
      let worst: [number, number, number, number] | null = null;
      for (const [g, l] of loss) if (!worst || l.sum / l.n > worst[1]) worst = [g, l.sum / l.n, l.from / l.n, l.to / l.n];
      if (worst) { facts.slowGate = worst[0] + 1; facts.slowFrom = worst[2]; facts.slowTo = worst[3]; }
      if (worst && facts.kept < 0.56) add('corner_speed', 12 + (0.7 - facts.kept) * 70, `After gate ${worst[0] + 1} you drop from ${kmh(worst[2]).en} to ${kmh(worst[3]).en}. Enter wider, turn earlier and keep the throttle on.`, `${worst[0] + 1}. kapıdan sonra ${kmh(worst[2]).tr} hızdan ${kmh(worst[3]).tr} hıza düşüyorsun. Daha geniş gir, daha erken dön ve gazı bırakma.`, 'corner-speed');
    }
    // Laps and sections
    if (!facts.laps.length) { const t0 = hits.filter((h) => h.gate === 0).map((h) => h.t); for (let i = 1; i < t0.length; i++) facts.laps.push(t0[i] - t0[i - 1]); }
    const sections = new Map<number, number[]>();
    for (let j = 0; j + 1 < hits.length; j++) if (hits[j + 1].gate === (hits[j].gate + 1) % gates.length) { const g = hits[j].gate, list = sections.get(g) ?? []; list.push(hits[j + 1].t - hits[j].t); sections.set(g, list); }
    for (const [g, list] of sections) if (list.length >= 3) { const lost = mean(list) - Math.min(...list); if (lost > (facts.loss ?? 0)) { facts.loss = lost; facts.lossGate = g + 1; } }
  }
  // The first lap starts from the block and is always slower
  const laps = facts.laps.length > 3 ? facts.laps.slice(1) : facts.laps;
  if (laps.length >= 3) {
    const m = mean(laps);
    facts.spread = Math.sqrt(mean(laps.map((x) => (x - m) ** 2))) / m;
    marks.laps = bell(facts.spread, 0.09, 1.3);
    if (facts.spread > 0.045) {
      const where = facts.loss && facts.loss > 0.15 ? { en: ` Most of it is between gate ${facts.lossGate} and the next: ${dec(facts.loss, 2).en} s a lap.`, tr: ` En çok ${facts.lossGate}. kapı ile sonraki arasında: tur başına ${dec(facts.loss, 2).tr} sn.` } : { en: '', tr: '' };
      add('laps', 14 + facts.spread * 260, `Your laps differ by ${Math.round(facts.spread * 100)} %.${where.en} Fly at the speed you can repeat, then add a little.`, `Turların arasında %${Math.round(facts.spread * 100)} fark var.${where.tr} Tekrarlayabildiğin hızda uç, sonra biraz ekle.`, 'consistency');
    }
  }

  // ───────── flips and rolls
  const turns = tricks.filter((t) => t.id === 'roll' || t.id === 'front_flip' || t.id === 'back_flip');
  if (turns.length + near.length >= 2) {
    const short = near.filter((x) => x.reason === 'short'), over = mean(turns.map((t) => t.over)), abs = mean([...turns.map((t) => Math.abs(t.over)), ...short.map((x) => Math.min(90, x.deg))]);
    facts.over = over;
    marks.rotation = bell(Math.max(0, abs - 6), 42, 1.4);
    const axis = turns.filter((t) => t.id === 'roll').length * 2 >= turns.length ? 'roll' : 'flip';
    if (short.length && short.length >= turns.length * 0.34) add('short_turn', 26 + short.length * 6, `${short.length === 1 ? 'One rotation' : `${short.length} rotations`} stopped before a full turn. Give more height first and hold the stick until the horizon is back.`, `${short.length === 1 ? 'Bir dönüş' : `${short.length} dönüş`} tamamlanmadan bitti. Önce daha çok yüksel, ufuk geri gelene kadar stick'i tut.`, axis);
    else if (abs > 17 && over > 8) add('over_turn', 12 + abs * 0.9, `Your flips and rolls go ${Math.round(over)}° too far. Centre the stick when the horizon comes into view, not when it is level.`, `Flip ve roll'ların ${Math.round(over)}° fazla dönüyor. Ufuk düzelince değil, görüntüye girince stick'i ortala.`, axis);
  }
  const low = near.find((x) => x.reason === 'no_height' || x.reason === 'no_loop');
  if (low) add(`near_${low.id}`, 20, low.id === 'power_loop' ? 'A power loop closed too tight and became a flip. Keep the throttle on over the top and pull slower.' : 'A split-S had no height left to pull through. Start it higher and close the throttle before you roll.', low.id === 'power_loop' ? "Bir power loop çok dar kapandı ve flip'e döndü. Tepede gazı bırakma ve daha yavaş çek." : "Bir split-S'te çekişe yetecek irtifa kalmadı. Daha yüksekten başla ve roll'dan önce gazı kapat.", low.id === 'power_loop' ? 'power-loop' : 'split-s');

  // ───────── crashes: what the last second looked like
  if (facts.crashes > 0) {
    let i = n - 1;
    for (let j = n - 1; j > 0; j--) if (k.cut[j]) { i = j - 1; break; }
    const j = Math.max(0, i - Math.round(rec.hz * 0.5)), o = j * w, up = 1 - 2 * (q[o + 4] ** 2 + q[o + 6] ** 2), sink = -k.climb[j], twice = facts.crashes > 1;
    if (up < -0.1) add('crash_inverted', 24, 'You came down upside down. Practise the recovery: throttle off, level, then throttle.', 'Ters düştün. Toparlamayı çalış: gazı kes, düzelt, sonra gaz ver.', 'recovery');
    else if (sink > 6) add('crash_sink', 24, `You hit the ground sinking at ${kmh(sink).en}. Pull out earlier: throttle works only when the nose is up again.`, `Yere ${kmh(sink).tr} düşüş hızıyla çarptın. Daha erken çık: gaz ancak burun kalkınca işe yarar.`, 'dive-recovery');
    else if (up < 0.8 && k.speed[j] > 4) add('crash_turn', twice ? 28 : 18, 'You lost height in a turn and touched the ground. Bank less, or add throttle together with the bank.', 'Virajda irtifa kaybedip yere değdin. Daha az yatır ya da yatırırken gaz ekle.', 'level-turns');
    else if (twice) add('crash_many', 20, `${facts.crashes} crashes. Fly the next round at three quarters of the speed: clean first, fast later.`, `${facts.crashes} kez çarptın. Bir sonrakini dörtte üç hızla uç: önce temiz, sonra hızlı.`, gates.length ? 'racing-line' : 'braking');
  }

  // ───────── blackbox
  if (input.blackbox && input.blackbox.length > 32 * 4000) tuneFacts(input.blackbox, facts);
  if (facts.shake !== undefined && facts.shake > 14) add('shake', 10 + facts.shake * 0.8, `The drone shakes with ${Math.round(facts.shake)}°/s in calm flight. That is tuning, not you: see what D and the filters do.`, `Drone sakin uçuşta bile ${Math.round(facts.shake)}°/sn titriyor. Bu senden değil, ayardan: D ve filtreler ne yapıyor, bak.`, 'feel-d');
  else if (facts.lag !== undefined && facts.lag > 0.42) add('lag', 8 + facts.lag * 30, 'The gyro follows your sticks late. More P or feedforward makes the drone sharper.', "Gyro stick'lerini geç takip ediyor. Daha fazla P ya da feedforward drone'u keskinleştirir.", 'feel-ff');

  const got = Object.values(marks), overall = Math.round(mean(got));
  for (const id of Object.keys(marks) as SkillId[]) marks[id] = Math.round(marks[id]!);
  advice.sort((x, y) => y.weight - x.weight);
  // Two pieces of advice about the same lesson say the same thing twice
  const out: Advice[] = [];
  for (const x of advice) if (out.length < 3 && !out.some((y) => y.lesson && y.lesson === x.lesson)) out.push(x);
  if (!out.length) {
    const weak = SKILLS.filter((x) => marks[x.id] !== undefined).sort((x, y) => marks[x.id]! - marks[y.id]!)[0];
    out.push({ id: 'clean', weight: 0, lesson: weak?.lesson, text: weak ? { en: `Clean flight, nothing to complain about. What still has the most to give: ${weak.name.en.toLowerCase()}, ${marks[weak.id]} out of 100.`, tr: `Temiz uçuş, söyleyecek kusur yok. En çok gelişecek yer: ${weak.name.tr.toLocaleLowerCase('tr')}, 100 üzerinden ${marks[weak.id]}.` } : L('Clean flight.', 'Temiz uçuş.') });
  }
  return { marks, overall, advice: out, facts };
}

/** Shaking in calm moments and the delay of the craft behind the sticks. */
function tuneFacts(records: Float32Array, facts: Facts): void {
  const log = fromSim(records, 'coach'), k = Math.exp((-2 * Math.PI * 9) / log.hz);
  let calm = 0, sum = 0, ask = 0, err = 0;
  for (const ax of ['roll', 'pitch'] as const) {
    const sp = log.ch[`sp_${ax}`]!, gy = log.ch[`gyro_${ax}`]!;
    let slow = 0, quiet = 0;
    for (let i = 1; i < log.n; i++) {
      const e = sp[i] - gy[i];
      slow = e + (slow - e) * k;
      quiet = Math.abs(sp[i]) < 60 ? quiet + 1 : 0;
      // The first tenth of a second after a move still belongs to the move
      if (quiet > log.hz * 0.1) { calm++; sum += (e - slow) ** 2; }
      if (Math.abs(sp[i]) > 120) { ask += sp[i] ** 2; err += e ** 2; }
    }
  }
  if (calm > log.hz * 2) facts.shake = Math.sqrt(sum / calm);
  if (ask > 0) facts.lag = Math.sqrt(err / ask);
}

// ───────── history

export interface SkillPoint { date: string; map: string; mode: GameMode; /** Lesson or course */ id?: string; seconds: number; overall: number; marks: Marks }
const KEY = 'skills', KEEP = 400;
/** Oldest first. Filled by loadSkills(). */
export const skillHistory = signal<SkillPoint[]>([]);
let loading: Promise<SkillPoint[]> | undefined;
export function loadSkills(): Promise<SkillPoint[]> {
  return (loading ??= db.get<SkillPoint[]>('progress', KEY).catch(() => undefined).then((v) => { skillHistory.value = Array.isArray(v) ? v : []; return skillHistory.value; }));
}
export async function rememberSkills(p: SkillPoint): Promise<void> {
  if (!Object.keys(p.marks).length) return;
  await loadSkills();
  skillHistory.value = [...skillHistory.value, p].slice(-KEEP);
  await db.set('progress', KEY, skillHistory.value);
}
/** Marks of one skill over time, with a running mean over about five flights. */
export function skillCurve(list: readonly SkillPoint[], id: SkillId | 'overall'): { date: string; value: number; smooth: number }[] {
  const out: { date: string; value: number; smooth: number }[] = [];
  let m = NaN;
  for (const p of list) { const v = id === 'overall' ? p.overall : p.marks[id]; if (v === undefined) continue; m = Number.isNaN(m) ? v : m + (v - m) * 0.3; out.push({ date: p.date, value: v, smooth: m }); }
  return out;
}
export interface SkillLevel { info: SkillInfo; /** Running mean, 0..100 */ now: number; /** Difference to ten flights ago */ change: number; flights: number }
/** Where the pilot stands, weakest first. Skills without a mark are left out. */
export function skillLevels(list: readonly SkillPoint[]): SkillLevel[] {
  return SKILLS.flatMap((info) => { const c = skillCurve(list, info.id); if (!c.length) return []; const now = c[c.length - 1].smooth, old = c[Math.max(0, c.length - 11)].smooth; return [{ info, now: Math.round(now), change: Math.round(now - old), flights: c.length }]; }).sort((x, y) => x.now - y.now);
}
