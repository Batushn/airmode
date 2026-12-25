// The instructor's eye: looks at the last seconds of the flight and says the one thing that helps most right now.
import type { L10n } from '../../core/types';
import { L } from '../../core/i18n';
import type { NearMiss } from '../tricks';
import { StickMeter, type Flight } from './flight';
import type { FailId, GoalState, ViolationId } from './goals';
import type { GoalType, TipId } from './types';

/** Smoothed view of the last seconds. */
export class Rolling {
  /** Time constant about 1.2 s */
  vs = 0; speed = 0; bank = 0; nose = 0; slip = 0; yawIn = 0; rollIn = 0; thr = 0; thrPump = 0; yawRate = 0; drift = 0; tilt = 0; centred = 0; turning = 0;
  readonly sticks = new StickMeter();
  /** Changes of direction of the throttle in the last seconds. Taking off is one or two, pumping never ends. */
  thrTurns = 0;
  private thrSlow = 0; private thrPeak = 0; private thrDir = 0;
  reset(): void { this.vs = this.speed = this.bank = this.nose = this.slip = this.yawIn = this.rollIn = this.thr = this.thrPump = this.yawRate = this.drift = this.tilt = this.centred = this.turning = this.thrTurns = this.thrDir = 0; this.sticks.reset(); }
  update(f: Flight, dt: number): void {
    const a = Math.min(1, dt / 1.2);
    this.vs += (f.vy - this.vs) * a; this.speed += (f.hspeed - this.speed) * a; this.bank += (f.bank - this.bank) * a; this.nose += (f.nose - this.nose) * a;
    this.slip += (f.slip - this.slip) * a; this.yawIn += (f.yaw - this.yawIn) * a; this.rollIn += (f.roll - this.rollIn) * a; this.thr += (f.throttle - this.thr) * a;
    this.yawRate += (f.wy - this.yawRate) * a; this.tilt += (f.tilt - this.tilt) * a;
    this.thrSlow += (f.throttle - this.thrSlow) * Math.min(1, dt / 0.5);
    this.thrPump += (Math.abs(f.throttle - this.thrSlow) - this.thrPump) * a;
    this.thrTurns -= this.thrTurns * Math.min(1, dt / 3);
    if ((f.throttle - this.thrPeak) * this.thrDir >= 0) this.thrPeak = f.throttle;
    else if (Math.abs(f.throttle - this.thrPeak) > 0.05) { this.thrTurns++; this.thrDir = -this.thrDir; this.thrPeak = f.throttle; }
    if (this.thrDir === 0) this.thrDir = Math.sign(f.throttle - this.thrSlow);
    this.centred += ((Math.abs(f.roll) < 0.04 && Math.abs(f.pitch) < 0.04 ? 1 : 0) - this.centred) * a;
    this.turning += ((Math.abs(f.bank) > 22 && Math.abs(f.bank) < 110 && f.hspeed > 4 ? 1 : 0) - this.turning) * a;
    this.sticks.update(f, dt);
  }
}

export interface TipContext {
  f: Flight; r: Rolling; goal: GoalState; type: GoalType; mode: number;
  /** Seconds the current violation has lasted. */
  violated: number;
  /** Mean gate offsets of the last passes in half openings. */
  gateU: number; gateV: number; passes: number;
  near: NearMiss | null;
}
interface TipDef { id: TipId; text: L10n; /** Only for these goals; all when missing */ goals?: GoalType[]; /** Seconds the condition has to last */ hold: number; weight: number; when(c: TipContext): boolean }

const v = (c: TipContext, ...ids: ViolationId[]): boolean => c.goal.violation !== null && ids.includes(c.goal.violation);
const MOVING: GoalType[] = ['path', 'gates', 'course', 'visit', 'track', 'orbit'];

export const TIPS: TipDef[] = [
  // Throttle
  { id: 'turn_thr_high', goals: MOVING, hold: 0.7, weight: 9, text: L('You hold too much throttle in the turn: you climb. Ease off as the bank gets smaller.', 'Virajda gazı fazla veriyorsun, tırmanıyorsun. Yatış azalırken gazı da azalt.'), when: (c) => c.r.turning > 0.6 && c.r.vs > 1 && v(c, 'high', 'climb', 'off_path') },
  { id: 'turn_thr_low', goals: MOVING, hold: 0.7, weight: 9, text: L('You sink in the turn. Add a little throttle the moment you bank.', 'Virajda çöküyorsun. Yatırdığın anda biraz gaz ekle.'), when: (c) => c.r.turning > 0.6 && c.r.vs < -1 && v(c, 'low', 'sink', 'off_path') },
  { id: 'thr_pump', hold: 1.2, weight: 6, text: L('You are pumping the throttle. Move it by millimetres, then wait and see what happens.', 'Gazı pompalıyorsun. Milim milim oynat, sonra bekleyip sonucuna bak.'), when: (c) => c.r.thrPump > 0.055 && c.r.thrTurns > 2.5 && c.r.tilt < 40 && (c.type === 'hold' || c.type === 'visit' || c.type === 'orbit') },
  { id: 'climb_away', hold: 0.8, weight: 7, goals: ['hold', 'visit'], text: L('You keep climbing. Take the throttle back a hair and catch it before the drone stops.', 'Tırmanmaya devam ediyorsun. Gazı bir tık geri al, drone durmadan önce yakala.'), when: (c) => c.r.vs > 0.8 && v(c, 'high', 'zone', 'climb') },
  { id: 'sink_away', hold: 0.8, weight: 7, goals: ['hold', 'visit'], text: L('You are sinking. A touch more throttle, not a punch.', 'Çöküyorsun. Bir tık gaz ekle, birden yüklenme.'), when: (c) => c.r.vs < -0.7 && v(c, 'low', 'zone', 'sink') },
  { id: 'find_hover', hold: 2.5, weight: 5, goals: ['hold', 'visit'], text: L('Remember where your thumb is when the height stays the same. That is your hover point.', 'İrtifa sabitken parmağının yerini aklında tut. Hover noktan orası.'), when: (c) => v(c, 'low', 'high') && Math.abs(c.r.vs) < 0.8 },
  // Hover
  { id: 'overcorrect', hold: 1.5, weight: 8, goals: ['hold', 'visit', 'land', 'orbit', 'track'], text: L('You are fighting the drone. Make one small correction, centre the stick, and look again.', "Drone'la kavga ediyorsun. Tek küçük düzeltme yap, stick'i ortala, sonra tekrar bak."), when: (c) => c.r.sticks.rate > 7 },
  { id: 'acro_keeps', hold: 1, weight: 9, goals: ['hold', 'visit'], text: L('In Acro the drone keeps its lean when you let go. Give a short nudge the other way to level it.', "Acro'da stick'i bırakınca drone yatık kalır. Düzeltmek için ters yöne kısa bir dokunuş ver."), when: (c) => (c.mode === 0 || c.mode === 5) && c.r.centred > 0.8 && c.f.tilt > 9 && c.r.speed > 1.2 && v(c, 'zone', 'fast', 'tilt') },
  { id: 'drift', hold: 1, weight: 6, goals: ['hold', 'visit'], text: L('You drift. Look for the horizon first: level it, then stop the drone, then fly back.', 'Sürükleniyorsun. Önce ufka bak ve düzelt, sonra durdur, sonra geri dön.'), when: (c) => c.r.speed > 1.8 && v(c, 'zone', 'fast') },
  { id: 'yaw_drift', hold: 1, weight: 6, goals: ['hold', 'visit'], text: L('The nose wanders. Pick a landmark ahead and keep it in the middle with yaw.', 'Burun geziyor. Karşıda bir nokta seç, yaw ile ortada tut.'), when: (c) => v(c, 'heading') && c.r.speed < 3 },
  { id: 'yaw_slow', hold: 1, weight: 5, goals: ['hold'], text: L('Hold the yaw stick still. An even turn needs one steady deflection.', "Yaw stick'ini sabit tut. Düzgün dönüş tek ve sabit bir açı ister."), when: (c) => v(c, 'yaw_rate') },
  // Turns
  { id: 'slip_out', hold: 0.8, weight: 8, goals: ['path', 'gates', 'course', 'visit', 'hold'], text: L('The nose points out of the turn. Add yaw to the same side as roll.', 'Burun virajın dışına bakıyor. Roll ile aynı yöne yaw ekle.'), when: (c) => c.r.turning > 0.5 && c.r.slip * Math.sign(c.r.bank) > 14 },
  { id: 'slip_in', hold: 0.8, weight: 7, goals: ['path', 'gates', 'course', 'visit', 'hold'], text: L('Too much yaw: the nose turns in and the drone slides. Bank more, yaw less.', 'Yaw fazla: burun içeri dönüyor, drone kayıyor. Daha çok yatır, daha az yaw ver.'), when: (c) => c.r.speed > 4 && c.r.slip * Math.sign(c.r.yawRate || 1) < -16 && Math.abs(c.r.yawRate) > 25 },
  { id: 'flat_turn', hold: 0.8, weight: 8, goals: ['path', 'gates', 'course'], text: L('You turn with yaw alone and slide past the line. Roll starts the turn, yaw follows.', 'Sadece yaw ile dönüyorsun, çizginin dışına kayıyorsun. Virajı roll başlatır, yaw peşinden gelir.'), when: (c) => c.r.speed > 3 && Math.abs(c.r.bank) < 10 && (Math.abs(c.r.yawRate) > 40 || (Math.abs(c.r.yawRate) > 12 && v(c, 'off_path'))) },
  { id: 'too_fast', hold: 1, weight: 6, text: L('Take your time. Raise the nose a little to slow down before the turn, not in it.', 'Acele etme. Virajın içinde değil, girmeden önce burnu biraz kaldırıp yavaşla.'), when: (c) => v(c, 'fast') || (v(c, 'off_path') && c.r.speed > 9) },
  { id: 'too_slow', hold: 1.5, weight: 5, goals: ['path', 'gates', 'course', 'hold', 'orbit'], text: L('A bit more speed makes it easier: lean forward and keep the height with throttle.', 'Biraz daha hız işini kolaylaştırır: öne yatır, irtifayı gazla koru.'), when: (c) => v(c, 'slow') },
  // Gates
  { id: 'gate_low', goals: ['gates', 'course'], hold: 0, weight: 7, text: L('You pass low in the gates. Aim at the upper third until you are close.', 'Kapılardan alçak geçiyorsun. Yaklaşana kadar üst üçte bire nişan al.'), when: (c) => c.passes >= 2 && c.gateV < -0.45 },
  { id: 'gate_high', goals: ['gates', 'course'], hold: 0, weight: 7, text: L('You pass high in the gates. Come off the throttle a little earlier.', 'Kapıların üst kenarından geçiyorsun. Gazı biraz daha erken al.'), when: (c) => c.passes >= 2 && c.gateV > 0.45 },
  { id: 'gate_side', goals: ['gates', 'course'], hold: 0, weight: 6, text: L('You cut the gates close to the edge. Line up earlier: look at the next gate, not at this one.', 'Kapıların kenarından geçiyorsun. Daha erken hizalan: bu kapıya değil, sonrakine bak.'), when: (c) => c.passes >= 2 && Math.abs(c.gateU) > 0.5 },
  // Orbit and tracking
  { id: 'orbit_far', goals: ['orbit'], hold: 1, weight: 8, text: L('You drift outwards. A little more roll towards the centre pulls you in.', 'Dışarı açılıyorsun. Merkeze doğru biraz daha roll seni içeri çeker.'), when: (c) => v(c, 'far') },
  { id: 'orbit_near', goals: ['orbit'], hold: 1, weight: 8, text: L('You spiral in. Less yaw, and let the drone float sideways.', "İçeri doğru daralıyorsun. Yaw'ı azalt, bırak drone yana süzülsün."), when: (c) => v(c, 'near') },
  { id: 'orbit_nose', goals: ['orbit', 'track'], hold: 1, weight: 7, text: L('Keep the target in the middle with yaw only. Roll and pitch set the distance.', 'Hedefi sadece yaw ile ortada tut. Mesafeyi roll ve pitch ayarlar.'), when: (c) => v(c, 'facing') },
  { id: 'track_far', goals: ['track'], hold: 1.5, weight: 7, text: L('Do not chase with throttle. Lean a little more and stay on the inside of the turn.', "Gazla kovalama. Biraz daha öne yatır ve virajın iç tarafında kal."), when: (c) => v(c, 'far') },
  // Landing
  { id: 'land_fast', goals: ['land'], hold: 0.3, weight: 9, text: L('Slow down before the ground. The last metre is flown with throttle alone.', 'Yere yaklaşmadan yavaşla. Son metre yalnız gazla uçulur.'), when: (c) => c.f.agl < 2.2 && c.f.vy < -1.6 },
  { id: 'land_drift', goals: ['land'], hold: 0.8, weight: 8, text: L('Stop the sideways motion first, then go down.', 'Önce yana kaymayı durdur, sonra alçal.'), when: (c) => c.f.agl < 2 && c.r.speed > 1.2 },
  { id: 'land_float', goals: ['land'], hold: 2.5, weight: 6, text: L('Ground effect carries you. Take a little more throttle off and let it sit.', 'Yer etkisi seni taşıyor. Biraz daha gaz al, bırak otursun.'), when: (c) => c.f.agl < 0.6 && Math.abs(c.r.vs) < 0.25 && !c.f.contact },
  // Tricks
  { id: 'roll_short', goals: ['trick'], hold: 0, weight: 9, text: L('You let go too early. Hold the stick until the horizon comes back, then centre it.', "Stick'i erken bıraktın. Ufuk geri gelene kadar tut, sonra ortala."), when: (c) => c.near?.reason === 'short' },
  { id: 'roll_over', goals: ['trick'], hold: 0, weight: 9, text: L('You held the stick too long and turned past level. Centre it just before the horizon is straight.', "Stick'i fazla tuttun, düz konumu geçtin. Ufuk düzelmeden hemen önce ortala."), when: (c) => c.near?.reason === 'over' },
  { id: 'loop_flat', goals: ['trick'], hold: 0, weight: 9, text: L('That was a flip, not a loop. Come in faster, punch first, then pull the nose back slowly.', 'Bu loop değil flip oldu. Daha hızlı gir, önce gaza bas, sonra burnu yavaşça geri çek.'), when: (c) => c.near?.id === 'power_loop' },
  { id: 'split_flat', goals: ['trick'], hold: 0, weight: 9, text: L('The pull was too quick. After the half roll, pull back smoothly and let it fall through.', "Çekiş fazla hızlıydı. Yarım roll'dan sonra stick'i yumuşak çek, bırak drone düşerek dönsün."), when: (c) => c.near?.id === 'split_s' },
  { id: 'inverted_thr', goals: ['trick', 'hold'], hold: 0.35, weight: 10, text: L('Upside down the throttle pushes you into the ground. Idle until you are upright again.', 'Tersken gaz seni yere iter. Düzelene kadar gazı kapalı tut.'), when: (c) => c.f.uy < -0.4 && c.f.throttle > 0.35 && c.f.vy < -2 },
  // Recovery and descents
  { id: 'recover_level', goals: ['recover'], hold: 0.7, weight: 9, text: L('Level first, throttle second. Find the horizon and roll the short way round.', 'Önce düzelt, sonra gaz. Ufku bul ve kısa yoldan roll at.'), when: (c) => c.f.tilt > 60 && c.f.throttle > 0.5 },
  { id: 'wash', hold: 0.3, weight: 8, goals: ['propwash', 'freefall', 'trick', 'hold', 'recover'], text: L('You are falling into your own prop wash. Fly out of it forwards, or drop with the props edge on.', "Kendi propwash'ının içine düşüyorsun. İleri çıkarak kurtul ya da pervaneleri yan çevirip düş."), when: (c) => c.f.propwash > 0.5 },
  { id: 'proud_nose', hold: 1.5, weight: 4, goals: ['path', 'gates', 'course'], text: L('Look two seconds ahead of the drone, your thumbs will follow.', "Drone'un iki saniye ilerisine bak, parmakların arkadan gelir."), when: (c) => v(c, 'off_path') && c.r.sticks.rate > 5 },
];

export const FAIL_TIPS: Partial<Record<FailId, L10n>> = {
  crash: L('No problem. Give yourself more height and less speed on the next try.', 'Sorun yok. Bir dahaki denemede daha yüksekte ve daha yavaş uç.'),
  hard_landing: L('Hover at half a metre for a moment, then let it down gently.', 'Yarım metrede bir an hover yap, sonra yavaşça indir.'),
  floor: L('Start higher and finish the recovery before you think about style.', 'Daha yüksekten başla. Önce toparlan, stili sonra düşünürsün.'),
  missed_gate: L('Slow down before the gate and fly the last metres straight.', 'Kapıdan önce yavaşla, son metreleri düz uç.'),
  wrong_way: L('Follow the arrow: it shows the side to enter from.', 'Oku takip et: hangi taraftan gireceğini gösterir.'),
  lost_path: L('Fly slower than you think you need. Speed comes by itself.', 'Gerektiğini düşündüğünden daha yavaş uç. Hız kendiliğinden gelir.'),
  drop: L('A short punch before the trick buys the height you lose while upside down.', 'Hareketten önce kısa bir gaz, tersken kaybedeceğin irtifayı kazandırır.'),
  landed: L('Bring the drone to a stop above the pad first, then go down.', "Önce drone'u pedin üstünde durdur, sonra alçal."),
  too_slow: L('Carry the speed through the gate: brake before, never in it.', 'Hızı kapının içinden taşı: freni önce yap, kapının içinde değil.'),
  time: L('Watch it once with “Show me”, then copy the rhythm.', 'Önce “Göster” ile bir kez izle, sonra ritmini kopyala.'),
  bounds: L('Turn back when the field gets small. Yaw towards the runway.', 'Saha küçülünce geri dön. Burnu piste çevir.'),
  lost_target: L('Stay on the inside of its turns, that way is shorter.', 'Virajlarının iç tarafında kal, orası daha kısa yol.'),
  ceiling: L('Less throttle: look at the height in the corner of the OSD.', "Gazı azalt: OSD'nin köşesindeki irtifaya bak."),
  disarmed: L('Throttle to zero, then arm again.', 'Gazı sıfırla, sonra yeniden arm et.'),
};

const COOLDOWN = 7, SHOW = 4.5;
/** Picks one tip at a time, never nags with the same sentence. */
export class Tipster {
  current: L10n | null = null;
  id: TipId | null = null;
  private left = 0; private pause = 1.5;
  private readonly timers = new Float32Array(TIPS.length);
  private readonly shown = new Uint8Array(TIPS.length);
  /** How often every tip was due, for the summary. */
  readonly counts: Record<TipId, number> = {};
  reset(all = false): void { this.timers.fill(0); this.current = null; this.id = null; this.left = 0; this.pause = 1; if (all) { this.shown.fill(0); for (const k of Object.keys(this.counts)) delete this.counts[k]; } }
  update(c: TipContext, dt: number): void {
    if (this.left > 0) { this.left -= dt; if (this.left <= 0) { this.current = null; this.id = null; this.pause = COOLDOWN * 0.5; } }
    this.pause -= dt;
    let best = -1, bw = 0;
    for (let i = 0; i < TIPS.length; i++) {
      const d = TIPS[i];
      if (d.goals && !d.goals.includes(c.type)) continue;
      if (d.when(c)) this.timers[i] += dt; else this.timers[i] = Math.max(0, this.timers[i] - dt * 2);
      if (this.timers[i] <= d.hold && !(d.hold === 0 && this.timers[i] > 0)) continue;
      const w = d.weight / (1 + this.shown[i] * 0.6);
      if (w > bw) { bw = w; best = i; }
    }
    if (best < 0 || this.pause > 0 || this.current) return;
    const d = TIPS[best];
    this.current = d.text; this.id = d.id; this.left = SHOW; this.timers[best] = -COOLDOWN; this.shown[best]++;
    this.counts[d.id] = (this.counts[d.id] ?? 0) + 1;
  }
}
export const tipText = (id: TipId): L10n | undefined => TIPS.find((x) => x.id === id)?.text;
