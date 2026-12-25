// What an instructor says after a failed try. The last seconds of the flight are kept in a diary, and the first mistake that explains the end is named,
// with the numbers of this very try. Without a clear answer the general sentence of the fail remains (FAIL_TIPS).
import type { L10n } from '../../core/types';
import { L } from '../../core/i18n';
import type { Flight } from './flight';
import type { FailId, GoalState, ViolationId } from './goals';
import type { GoalType } from './types';

const HZ = 25, ROWS = 160;
const F = { t: 0, agl: 1, vy: 2, uy: 3, tilt: 4, bank: 5, nose: 6, hs: 7, slip: 8, roll: 9, pitch: 10, yaw: 11, thr: 12, wy: 13 } as const;
const COLS = 14;
type Field = keyof typeof F;
type Row = (k: Field) => number;

/** The last six seconds, 25 times per second. */
export class Diary {
  /** Throttle that holds the height, learned from the flight. */
  hover = 0.27;
  private readonly d = new Float32Array(ROWS * COLS);
  private n = 0; private rest = 0; private t = 0;
  /** Seconds spent with every kind of mistake during this try. */
  readonly wrong: Partial<Record<ViolationId, number>> = {};
  reset(): void { this.n = 0; this.rest = 0; this.t = 0; for (const k of Object.keys(this.wrong)) delete this.wrong[k as ViolationId]; }
  add(f: Flight, violation: ViolationId | null, dt: number): void {
    this.t += dt;
    if (violation) this.wrong[violation] = (this.wrong[violation] ?? 0) + dt;
    if (f.agl > 0.4 && Math.abs(f.vy) < 0.4 && f.tilt < 12 && f.throttle > 0.08) this.hover += (f.throttle - this.hover) * Math.min(1, dt / 1.5);
    this.rest -= dt;
    if (this.rest > 0) return;
    this.rest = 1 / HZ;
    const o = (this.n++ % ROWS) * COLS, d = this.d;
    d[o + F.t] = this.t; d[o + F.agl] = f.agl; d[o + F.vy] = f.vy; d[o + F.uy] = f.uy; d[o + F.tilt] = f.tilt; d[o + F.bank] = f.bank; d[o + F.nose] = f.nose; d[o + F.hs] = f.hspeed; d[o + F.slip] = f.slip;
    d[o + F.roll] = f.roll; d[o + F.pitch] = f.pitch; d[o + F.yaw] = f.yaw; d[o + F.thr] = f.throttle; d[o + F.wy] = f.wy;
  }
  /** Value `back` seconds before the end. */
  at(k: Field, back = 0): number { const i = Math.max(0, Math.max(this.n - ROWS, this.n - 1 - Math.round(back * HZ))); return this.n ? this.d[(i % ROWS) * COLS + F[k]] : 0; }
  /** Seconds the condition held between `from` and `to` seconds before the end. */
  time(from: number, when: (r: Row) => boolean, to = 0): number {
    let c = 0;
    for (let i = Math.max(0, this.n - ROWS, this.n - Math.round(from * HZ)); i < this.n - Math.round(to * HZ); i++) { const o = (i % ROWS) * COLS; if (when((k) => this.d[o + F[k]])) c++; }
    return c / HZ;
  }
  /** Seconds since the condition was last true, or infinity. */
  since(when: (r: Row) => boolean): number {
    for (let i = this.n - 1; i >= Math.max(0, this.n - ROWS); i--) { const o = (i % ROWS) * COLS; if (when((k) => this.d[o + F[k]])) return (this.n - 1 - i) / HZ; }
    return Infinity;
  }
}

const say = (en: string, tr: string, n?: number, digits = 0): L10n => { const s = n === undefined ? '' : n.toFixed(digits); return { en: en.replace('{n}', s), tr: tr.replace('{n}', s.replace('.', ',')) }; };
const TRICKS: GoalType[] = ['trick', 'recover', 'freefall'];

/** Falling out of the air: crash, safety height, too much height lost. */
function fell(id: FailId, type: GoalType, mode: number, d: Diary): L10n | null {
  const hover = d.hover, falling = d.at('vy', 0.12) < -1.2;
  if (d.time(1.8, (r) => r('uy') < -0.25 && r('vy') < -0.8 && r('thr') > hover * 1.15) > 0.14) return say('The throttle was open while you were upside down, so it pushed you towards the ground. Close it until the horizon is back.', 'Drone tersken gaz açıktı, seni yere doğru itti. Ufuk geri gelene kadar gazı kapat.');
  const over = d.since((r) => r('uy') < -0.2);
  if (over < 3 || TRICKS.includes(type)) {
    if (over < 3 && d.at('tilt') > 55 && d.time(0.5, (r) => Math.hypot(r('roll'), r('pitch')) < 0.25) > 0.18) return say('You let go of the stick before the turn was finished. Hold it until the horizon is back, then centre it.', "Dönüş bitmeden stick'i bıraktın. Ufuk geri gelene kadar tut, sonra ortala.");
    const shut = d.time(Math.min(3, over), (r) => r('uy') > 0.5 && r('thr') < hover * 0.8);
    if (over < 3 && shut > 0.3 && d.at('vy', 0.1) < -2) return say('The turn was done, but the throttle stayed closed for another {n} s. Open it the moment the horizon comes back.', 'Dönüş bitmişti ama gaz {n} sn daha kapalı kaldı. Ufuk geri geldiği anda gazı aç.', shut, 1);
    // Where the rotation began
    if (type === 'trick' && over < 4) {
      const start = d.since((r) => r('uy') > 0.8 && r('t') < d.at('t') - over - 0.15), rise = d.at('vy', start);
      if (Number.isFinite(start) && rise < 1.5) return say('You started the turn without a punch. Give a short burst of throttle first, then turn while the drone is still rising.', 'Harekete gaz vermeden girdin. Önce kısa ve güçlü bir gaz ver, drone hâlâ yükselirken dön.');
    }
  }
  if (falling && d.time(1.6, (r) => r('uy') > 0.75 && r('thr') < hover * 0.4) > 0.35) return say('You closed the throttle and the drone dropped like a stone. On the way down keep it at about {n} percent.', 'Gazı tamamen kapattın, drone taş gibi düştü. Alçalırken gazı %{n} civarında tut.', hover * 85);
  const centred = d.time(1.3, (r) => r('tilt') > 20 && Math.abs(r('roll')) < 0.1 && Math.abs(r('pitch')) < 0.1);
  if ((mode === 0 || mode === 5) && centred > 0.75 && over > 3) return say('The stick was centred, but the drone was still leaning {n} degrees. In Acro it does not level itself: give a short nudge the other way.', "Stick ortadaydı ama drone hâlâ {n} derece yatıktı. Acro'da kendiliğinden düzelmez: ters yöne kısa bir dokunuş ver.", d.at('tilt', 0.2));
  if (d.time(1.8, (r) => Math.abs(r('bank')) > 22 && Math.abs(r('bank')) < 100 && r('vy') < -0.9) > 0.55) return say('You sank in the turn. A leaning drone needs more throttle: add it at the moment you bank.', 'Virajda çöktün. Yatık drone daha çok gaz ister: yatırdığın anda gazı da ekle.');
  if (d.time(1.8, (r) => r('nose') < -12 && r('vy') < -0.9) > 0.55) return say('The nose was down and the throttle did not follow, so you flew into the ground. Leaning forward always needs a little more throttle.', 'Burun aşağıdaydı ama gaz ona uymadı, yere uçtun. Öne yatırınca hep biraz daha gaz gerekir.');
  if (id === 'crash' && d.at('hs', 0.2) > 7) return say('You arrived with {n} km/h. Raise the nose earlier to slow down, then come closer.', 'Oraya {n} km/h ile vardın. Burnu daha erken kaldırıp yavaşla, sonra yaklaş.', d.at('hs', 0.2) * 3.6);
  if (falling && d.time(1.5, (r) => r('thr') < hover * 0.85) > 0.8) return say('You were sinking for a while and the throttle came too late. Look at the horizon: when it rises, add throttle.', 'Bir süredir çöküyordun, gaz geç geldi. Ufka bak: yükseliyorsa gaz ekle.');
  return null;
}

/** Where the drone went past an opening, in metres to the right and up. */
export interface Offset { right: number; up: number; /** Half of the opening */ w: number; h: number }
function beside(o: Offset, hit: boolean): L10n {
  const x = Math.abs(o.right) / o.w, y = Math.abs(o.up) / o.h, side = x >= y;
  if (hit) return side ? (o.right > 0 ? say('You hit the right post. Aim at the middle early and fly the last metres straight.', 'Sağ direğe çarptın. Erkenden ortaya nişan al, son metreleri düz uç.') : say('You hit the left post. Aim at the middle early and fly the last metres straight.', 'Sol direğe çarptın. Erkenden ortaya nişan al, son metreleri düz uç.'))
    : o.up > 0 ? say('You hit the top of the gate. Take a little throttle off before it, not in it.', 'Kapının üstüne çarptın. Gazı kapının içinde değil, öncesinde biraz al.') : say('You hit the bottom of the gate. A touch more throttle on the way in.', 'Kapının altına çarptın. Yaklaşırken bir tık daha gaz ver.');
  const n = side ? Math.abs(o.right) - o.w : Math.abs(o.up) - o.h, far = Math.max(0.1, n);
  if (side) return o.right > 0 ? say('You went past on the right, {n} m beside the gate. Roll left earlier.', 'Kapının sağından geçtin, {n} m dışındaydın. Daha erken sola yatır.', far, 1) : say('You went past on the left, {n} m beside the gate. Roll right earlier.', 'Kapının solundan geçtin, {n} m dışındaydın. Daha erken sağa yatır.', far, 1);
  return o.up > 0 ? say('You flew {n} m above the gate. Ease off the throttle earlier.', 'Kapının {n} m üstünden geçtin. Gazı daha erken al.', far, 1) : say('You flew {n} m below the gate. Hold the height with a little more throttle.', 'Kapının {n} m altından geçtin. İrtifayı biraz daha gazla koru.', far, 1);
}

function touchdown(d: Diary): L10n | null {
  const shut = d.time(1, (r) => r('thr') < d.hover * 0.4 && r('agl') > 0.25), v = -Math.min(d.at('vy', 0.04), d.at('vy', 0.08), d.at('vy', 0.12));
  if (shut > 0.12) return say('You closed the throttle while still in the air. Keep it a little open until the drone stands on the ground.', 'Gazı henüz havadayken kapattın. Drone yere oturana kadar biraz açık kalsın.');
  return v > 1.5 ? say('You came down with {n} m/s. In the last metre add a little throttle until the drone almost floats.', 'Yere {n} m/s ile indin. Son metrede biraz gaz ekle, drone neredeyse süzülsün.', v, 1) : null;
}

/** Leaving the line of a path or an orbit. */
function strayed(d: Diary, goal: GoalState): L10n | null {
  if (d.time(2.5, (r) => Math.abs(r('bank')) < 10 && r('hs') > 1.5 && (Math.abs(r('wy')) > 11 || Math.abs(r('slip')) > 25)) > 1.1) return say('You turned with yaw alone: the nose came around, the drone kept going straight. Roll starts the turn, yaw follows.', 'Yalnız yaw ile döndün: burun döndü, drone düz gitmeye devam etti. Virajı roll başlatır, yaw peşinden gelir.');
  if (d.time(2.5, (r) => Math.abs(r('bank')) > 18 && Math.abs(r('yaw')) < 0.06 && Math.abs(r('slip')) > 18) > 0.9) return say('You banked without yaw, so the nose did not follow the turn. Add yaw to the same side.', 'Yaw vermeden yatırdın, burun viraja uymadı. Aynı yöne yaw da ekle.');
  const top = goal.gauges.find((g) => g.id === 'speed')?.max ?? Infinity;
  if (d.at('hs', 0.3) > Math.min(top, 14)) return say('You were flying {n} km/h, too much for this line. Raise the nose before the turn, not in it.', 'Hızın {n} km/h idi, bu çizgi için fazla. Burnu virajın içinde değil, öncesinde kaldır.', d.at('hs', 0.3) * 3.6);
  return null;
}

const LOST: Partial<Record<ViolationId, L10n>> = {
  low: L('Most of the time you were too low. Find the hover point first, then everything else.', 'Zamanın çoğunda alçaktaydın. Önce hover noktasını bul, gerisi sonra gelir.'),
  high: L('Most of the time you were too high. Take the throttle back earlier, before you reach the height.', 'Zamanın çoğunda yüksektin. Gazı daha erken geri al, irtifaya varmadan önce.'),
  zone: L('Most of the time you were outside the box. Stop the drone first, then fly back slowly.', 'Zamanın çoğunda kutunun dışındaydın. Önce drone’u durdur, sonra yavaşça geri dön.'),
  heading: L('Most of the time the nose pointed the wrong way. Correct it with yaw, a little at a time.', 'Zamanın çoğunda burun yanlış yöne bakıyordu. Yaw ile azar azar düzelt.'),
  facing: L('Most of the time the target was not in the middle. Yaw keeps it there, roll and pitch only set the distance.', 'Zamanın çoğunda hedef ortada değildi. Onu yaw ortada tutar, roll ve pitch yalnız mesafeyi ayarlar.'),
  slow: L('You were too slow most of the time. Lean forward a little more and hold the height with throttle.', 'Zamanın çoğunda yavaştın. Biraz daha öne yatır, irtifayı gazla koru.'),
  fast: L('You were too fast most of the time. Raise the nose a little and wait until the drone calms down.', 'Zamanın çoğunda fazla hızlıydın. Burnu biraz kaldır ve drone sakinleşene kadar bekle.'),
  tilt: L('The drone was leaning most of the time. Level it first, then look at the rest.', 'Drone zamanın çoğunda yatıktı. Önce düzelt, sonra gerisine bak.'),
};

/** The advice after a failed try, null when only the general sentence fits. */
export function diagnose(id: FailId, type: GoalType, mode: number, d: Diary, goal: GoalState): L10n | null {
  switch (id) {
    case 'missed_gate': return goal.beside ? beside(goal.beside, false) : null;
    case 'crash': {
      if (type === 'land') return touchdown(d) ?? fell(id, type, mode, d);
      // At the frame of the gate the frame is the answer, unless the drone fell out of the sky
      const o = goal.near?.();
      if (o && Math.abs(d.at('vy', 0.15)) < 5 && d.at('uy', 0.2) > -0.2) return beside(o, true);
      return fell(id, type, mode, d);
    }
    case 'floor': case 'drop': case 'landed':
      if (type === 'land') return null;
      if (type === 'recover' && d.time(1.5, (r) => r('tilt') > 60 && r('thr') > d.hover * 1.6) > 0.2) return say('You opened the throttle while the drone was still on its side. Level it first, then give throttle.', 'Drone hâlâ yan yatarken gazı açtın. Önce düzelt, sonra gaz ver.');
      return fell(id, type, mode, d);
    case 'hard_landing': return touchdown(d);
    case 'ceiling': case 'bounds': {
      const up = d.time(5, (r) => r('thr') > d.hover * 1.15 && r('vy') > 0.8);
      return up > 0.8 ? say('You kept climbing because the throttle stayed above the hover point. Here that is about {n} percent: go back to it before you are high enough.', 'Gaz hover noktasının üstünde kaldığı için tırmanmaya devam ettin. Bu nokta burada yaklaşık %{n}: yeterince yükselmeden oraya dön.', d.hover * 100) : null;
    }
    case 'lost_path': return strayed(d, goal);
    case 'time': { const w = Object.entries(d.wrong).sort((a, b) => b[1] - a[1])[0]; return w && w[1] > 3 ? LOST[w[0] as ViolationId] ?? null : null; }
    default: return null;
  }
}
