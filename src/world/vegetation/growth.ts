// Growth habits: how trunk, limbs, twigs and leaf cards of each species are arranged. All lengths in metres.
import { Rng, clamp, lerp } from './rand';
import { Plant, type Sample, type V3, add, clumpTargets, colonize, cross, len, norm, side, sub } from './skeleton';

export type Habit = 'pine' | 'spruce' | 'birch' | 'oak' | 'poplar' | 'olive' | 'acacia' | 'dead' | 'snag' | 'bush' | 'hazel' | 'willow' | 'palm' | 'hedge' | 'cypress' | 'redpine' | 'stonepine';

const UP: V3 = [0, 1, 0];
const rad = Math.PI / 180;
/** Direction leaning `angle` away from the axis `d` towards the azimuth `turn` around it. */
function lean(d: V3, angle: number, turn: number): V3 {
  const s = side(d, turn);
  const c = Math.cos(angle), n = Math.sin(angle);
  return [d[0] * c + s[0] * n, d[1] * c + s[1] * n, d[2] * c + s[2] * n];
}
const azimuth = (a: number, tilt: number): V3 => [Math.cos(a) * Math.cos(tilt), Math.sin(tilt), Math.sin(a) * Math.cos(tilt)];
/** Side vector of a card that lies flat (roll 0) or stands on edge (roll 90 degrees). */
function flatSide(d: V3, roll: number): V3 {
  const s = Math.abs(d[1]) > 0.97 ? ([1, 0, 0] as V3) : norm(cross(d, UP));
  const u = cross(s, d);
  return [s[0] * Math.cos(roll) + u[0] * Math.sin(roll), s[1] * Math.cos(roll) + u[1] * Math.sin(roll), s[2] * Math.cos(roll) + u[2] * Math.sin(roll)];
}

function pine(rng: Rng, h: number): Plant {
  const p = new Plant(rng);
  p.flexLength = 3.4;
  const crown = rng.range(0.4, 0.56);
  const trunk = p.branch(-1, 0, { dir: [rng.spread(0.05), 1, rng.spread(0.05)], length: h * 0.97, r0: h * 0.0125, r1: 0.022, segments: Math.round(h / 0.8), gnarl: 0.022, tropism: 0.02, taper: 0.85 });
  const R = h * rng.range(0.17, 0.215);
  let turn = rng.range(0, 6.28);
  // dead stubs under the crown
  for (let i = 0, n = 6 + rng.int(6); i < n; i++) {
    const t = rng.range(crown * 0.45, crown);
    p.branch(trunk, t, { dir: azimuth(rng.range(0, 6.28), rng.range(-0.35, 0.15)), length: rng.range(0.3, 1.5), r0: rng.range(0.008, 0.02), r1: 0.003, segments: 3, gnarl: 0.25 });
  }
  for (let y = crown * h; y < h * 0.955; y += rng.range(0.5, 0.95) * (0.75 + h / 60)) {
    const c = Math.max(0, (y / h - crown) / (1 - crown));
    const n = c < 0.15 ? 2 + rng.int(3) : 3 + rng.int(3);
    turn += 1.1;
    for (let i = 0; i < n; i++) {
      const L = Math.max(0.45, R * Math.pow(Math.sin(Math.PI * (0.2 + 0.74 * c)), 0.75) * rng.range(0.62, 1.12) * (1 - c * 0.25));
      const tilt = lerp(-6, 48, Math.pow(c, 1.3)) * rad + rng.spread(0.2);
      const a = turn + (i / n) * 6.283 + rng.spread(0.45);
      const b = p.branch(trunk, y / (h * 0.97), { dir: azimuth(a, tilt), length: L, r0: 0.011 + L * 0.0115, r1: 0.006, segments: Math.max(3, Math.round(L / 0.55)), gnarl: 0.16, pull: (t) => lerp(-0.06, 0.34, t) });
      const subs = Math.max(4, Math.round(L * 3.9));
      for (let k = 0; k < subs; k++) {
        const t = lerp(0.3, 0.97, (k + rng.next() * 0.7) / subs);
        const at = p.at(b, t);
        const s = p.branch(b, t, { dir: norm(add(add(at.dir, side(at.dir, rng.range(-0.35, 0.55) + (k % 2 ? Math.PI : 0)), 0.95), UP, 0.15)), length: L * rng.range(0.2, 0.36) * (1.25 - t * 0.6), r0: 0.011, r1: 0.004, segments: 2, gnarl: 0.3, tropism: 0.4 });
        for (const q of [0.35, 0.6, 0.82, 1]) tuft(p, p.at(s, q), q === 1 ? 4 : 1, rng.range(0.34, 0.5), 0.35);
      }
      tuft(p, p.at(b, 1), 5, rng.range(0.42, 0.56), 0.4);
      tuft(p, p.at(b, 0.86), 2, 0.46, 0.45);
      tuft(p, p.at(b, 0.72), 1, 0.46, 0.45);
    }
  }
  tuft(p, p.at(trunk, 1), 5, 0.6, 0.6);
  return p;
}
/** Shoots that fan out around the end of a twig and reach for the light. */
function tuft(p: Plant, at: Sample, n: number, size: number, up: number): void {
  const rng = p.rng;
  for (let i = 0; i < n; i++) {
    const d = norm(add(lean(at.dir, n === 1 ? rng.range(0.2, 0.9) : rng.range(0.25, 1.15), rng.range(0, 6.28)), UP, up * rng.range(0.2, 1.3)));
    p.card(at, d, flatSide(d, rng.range(-1.57, 1.57)), size * rng.range(0.85, 1.15), rng.int(4));
  }
}

function spruce(rng: Rng, h: number): Plant {
  const p = new Plant(rng);
  p.flexLength = 3;
  const crown = rng.range(0.035, 0.1) + (h > 16 ? 0.03 : 0);
  const trunk = p.branch(-1, 0, { dir: [rng.spread(0.02), 1, rng.spread(0.02)], length: h, r0: h * 0.0104, r1: 0.008, segments: Math.round(h / 0.9), gnarl: 0.008, tropism: 0.03, taper: 0.95 });
  const R = h * rng.range(0.15, 0.185);
  let turn = rng.range(0, 6.28);
  const gap = clamp(h * 0.027, 0.22, 0.52);
  for (let y = crown * h; y < h * 0.975;) {
    const c = Math.max(0, (y / h - crown) / (1 - crown));
    const n = c > 0.9 ? 4 : 5 + rng.int(3);
    turn += 0.7 + rng.next() * 0.5;
    for (let i = 0; i < n; i++) {
      const L = (R * Math.pow(1 - c, 0.82) + 0.12) * rng.range(0.78, 1.1) * (rng.chance(0.06) ? 0.5 : 1);
      const tilt = lerp(-20, 52, Math.pow(c, 1.4)) * rad + rng.spread(0.1);
      const b = p.branch(trunk, y / h + rng.spread(0.35 * gap) / h, {
        dir: azimuth(turn + (i / n) * 6.283 + rng.spread(0.25), tilt), length: L, r0: 0.008 + L * 0.0085, r1: 0.004, segments: Math.max(2, Math.round(L / 0.6)), gnarl: 0.05,
        pull: (t) => (t < 0.55 ? -0.09 : 0.2) * (1 - c),
      });
      const m = Math.max(1, Math.round(L / 0.3));
      for (let k = 0; k < m; k++) {
        const t = lerp(L > 1.2 ? 0.12 : 0.06, 0.94, (k + 0.5) / m);
        const at = p.at(b, t);
        const s0 = flatSide(at.dir, 0);
        const size = clamp(L * 0.4 * (1.15 - t * 0.55) * (t < 0.3 ? 0.78 : 1), 0.28, 0.82) * rng.range(0.82, 1.18);
        for (const q of [-1, 1]) {
          const d = norm(add(add(at.dir, s0, q * rng.range(0.7, 1.15)), UP, -0.22 + rng.spread(0.16)));
          p.card(at, d, flatSide(d, rng.spread(0.45)), size, rng.int(4));
        }
        // the curtains that hang from the older branches
        if (c < 0.85 && rng.chance(t < 0.35 ? 0.8 : 0.5)) { const d = norm([at.dir[0] * 0.5 + rng.spread(0.3), -0.9, at.dir[2] * 0.5 + rng.spread(0.3)]); p.card(at, d, side(d, rng.range(0, 3.1)), size * 0.75, rng.int(4)); }
      }
      const tip = p.at(b, 0.9);
      p.card(tip, norm(add(tip.dir, UP, 0.12)), flatSide(tip.dir, rng.spread(0.4)), clamp(L * 0.45, 0.3, 0.75), rng.int(4));
    }
    y += gap * rng.range(0.75, 1.2) * (1 - c * 0.45);
  }
  const top = p.at(trunk, 0.99);
  for (let i = 0; i < 4; i++) p.card(top, lean(UP, i ? 0.35 : 0.02, i * 2.1), side(UP, i * 1.3), 0.42, i);
  // the slim top keeps more of its cards in the middle distance, or the trunk would show
  for (const c of p.cards) c.rank *= lerp(1, 0.45, clamp((c.pos[1] / h - 0.55) / 0.35, 0, 1));
  return p;
}

function birch(rng: Rng, h: number): Plant {
  const p = new Plant(rng);
  p.flexLength = 2.4;
  const crown = rng.range(0.22, 0.34);
  const trunk = p.branch(-1, 0, { dir: [rng.spread(0.09), 1, rng.spread(0.09)], length: h * 0.98, r0: h * 0.0095, r1: 0.008, segments: Math.round(h / 0.75), gnarl: 0.05, tropism: 0.045, taper: 0.9 });
  const R = h * rng.range(0.17, 0.215);
  let turn = rng.range(0, 6.28);
  const n = Math.round(h * 3.3);
  for (let i = 0; i < n; i++) {
    const c = Math.pow((i + rng.next()) / n, 0.92);
    turn += 2.4 + rng.spread(0.5);
    const L = R * Math.pow(Math.sin(Math.PI * clamp(0.18 + 0.8 * c, 0, 0.985)), 0.8) * rng.range(0.7, 1.2) + 0.35;
    const b = p.branch(trunk, lerp(crown, 0.985, c), {
      dir: azimuth(turn, lerp(38, 62, c) * rad + rng.spread(0.15)), length: L * 1.12, r0: 0.006 + L * 0.0072, r1: 0.003, segments: Math.max(3, Math.round(L / 0.5)), gnarl: 0.13,
      pull: (t) => lerp(0.05, -0.62, t * t),
    });
    const subs = Math.max(3, Math.round(L * 2.7));
    for (let k = 0; k < subs; k++) {
      const t = lerp(0.24, 1, (k + rng.next()) / subs);
      const at = p.at(b, t);
      const s = p.branch(b, t, { dir: norm(add(add(at.dir, side(at.dir, rng.range(0, 6.28)), 0.9), UP, 0.1)), length: rng.range(0.6, 1.15) * (0.6 + L * 0.2), r0: 0.007, r1: 0.0025, segments: 3, gnarl: 0.25, pull: (u) => -1.1 * u });
      for (const q of [0.22, 0.45, 0.66, 0.85, 1]) {
        const w = p.at(s, q);
        const d = norm(add(lean(w.dir, rng.range(0.1, 0.6), rng.range(0, 6.28)), UP, -0.35 - 0.3 * q));
        p.card(w, d, side(d, rng.range(0, 3.14)), rng.range(0.44, 0.66), rng.int(4));
      }
    }
  }
  return p;
}

function poplar(rng: Rng, h: number): Plant {
  const p = new Plant(rng);
  p.flexLength = 3.2;
  const trunk = p.branch(-1, 0, { dir: [rng.spread(0.02), 1, rng.spread(0.02)], length: h * 0.95, r0: h * 0.0125, r1: 0.02, segments: Math.round(h / 0.9), gnarl: 0.014, tropism: 0.03, taper: 0.9 });
  const n = Math.round(h * 2.7);
  let turn = rng.range(0, 6.28);
  for (let i = 0; i < n; i++) {
    const c = (i + rng.next()) / n;
    turn += 2.4 + rng.spread(0.4);
    const L = h * 0.155 * Math.pow(Math.sin(Math.PI * clamp(0.16 + 0.78 * c, 0, 1)), 0.7) * rng.range(0.75, 1.15) + 0.4;
    const b = p.branch(trunk, lerp(0.075, 0.95, c), { dir: azimuth(turn, lerp(48, 66, c) * rad + rng.spread(0.08)), length: L, r0: 0.01 + L * 0.0105, r1: 0.005, segments: Math.max(3, Math.round(L / 0.6)), gnarl: 0.06, pull: (t) => lerp(0.75, 0.12, t) });
    const m = Math.max(3, Math.round(L * 2.5));
    for (let k = 0; k < m; k++) {
      const at = p.at(b, lerp(0.2, 1, (k + rng.next() * 0.6) / m));
      const out: V3 = norm([at.pos[0], 0, at.pos[2]]);
      for (let q = 0; q < 2; q++) {
        const d = norm(add(add(lean(at.dir, rng.range(0.2, 0.75), rng.range(0, 6.28)), out, 0.3), UP, 0.25));
        p.card(at, d, side(d, rng.range(0, 3.14)), rng.range(0.55, 0.8), rng.int(4));
      }
    }
  }
  return p;
}

/** Twig cards on the thin ends of a colonised crown. */
function leafOut(p: Plant, o: { maxR: number; every: number; size: [number, number]; up: number; roll: number; from: number; tip: number }): void {
  const rng = p.rng;
  for (let i = o.from, end = p.chains.length; i < end; i++) {
    const c = p.chains[i]!;
    let gone = o.every * rng.next();
    for (let k = 1; k < c.pts.length; k++) {
      const seg = len(sub(c.pts[k]!, c.pts[k - 1]!));
      const last = k === c.pts.length - 1;
      if (c.r[k]! > o.maxR) continue;
      gone += seg;
      while (gone > o.every || last) {
        gone -= o.every;
        const t = last ? 1 : (k - clamp(gone / Math.max(seg, 1e-3), 0, 1)) / (c.pts.length - 1);
        const at = p.at(i, t);
        const n = last ? o.tip : 1;
        for (let q = 0; q < n; q++) {
          const d = norm(add(lean(at.dir, last ? rng.range(0.05, 0.7) : rng.range(0.5, 1.15), rng.range(0, 6.28)), UP, o.up * rng.range(0.3, 1.4)));
          p.card(at, d, flatSide(d, rng.spread(o.roll)), rng.range(o.size[0], o.size[1]), rng.int(4));
        }
        if (last) break;
      }
    }
  }
}
/** Bent stem as start of a colonised crown. */
function stem(rng: Rng, height: number, leanBy: number, wobble: number, step: number, origin: V3 = [0, 0, 0]): V3[] {
  const n = Math.max(2, Math.round(height / step));
  const a = rng.range(0, 6.28), b = rng.range(0, 6.28);
  return Array.from({ length: n + 1 }, (_, i): V3 => {
    const t = i / n, w = Math.sin(t * 3 + b) - Math.sin(b);
    return [origin[0] + (Math.cos(a) * leanBy * t * t + Math.cos(b) * wobble * w) * height, origin[1] + t * height, origin[2] + (Math.sin(a) * leanBy * t * t + Math.sin(b) * wobble * w) * height];
  });
}

function oak(rng: Rng, h: number): Plant {
  const p = new Plant(rng);
  p.flexLength = 4;
  const trunkH = h * rng.range(0.2, 0.27);
  const s = stem(rng, trunkH, 0.05, 0.03, 0.45);
  const top = s[s.length - 1]!;
  const R = h * rng.range(0.4, 0.47);
  const cy = h * 0.6;
  const targets = clumpTargets(rng, [top[0], cy, top[2]], [R, h * 0.4, R * rng.range(0.85, 1.05)], 26, 34, h * 0.13, 120, (q) => q[1] > trunkH * 1.05 + Math.hypot(q[0], q[2]) * 0.12);
  colonize(p, { targets, step: h * 0.034, reach: h * 0.36, kill: h * 0.058, stem: s, up: 0.05, gnarl: 0.24, tip: 0.0058, pipe: 2.25, trunk: h * rng.range(0.017, 0.023), maxNodes: 1500 });
  leafOut(p, { maxR: 0.028, every: 0.16, size: [0.62, 0.98], up: 0.25, roll: 1.4, from: 0, tip: 4 });
  return p;
}

function olive(rng: Rng, h: number): Plant {
  const p = new Plant(rng);
  p.flexLength = 2.4;
  const stems = 1 + rng.int(3);
  const R = h * rng.range(0.42, 0.52);
  for (let i = 0; i < stems; i++) {
    const a = (i / stems) * 6.28 + rng.next();
    const o: V3 = stems > 1 ? [Math.cos(a) * h * 0.035, 0, Math.sin(a) * h * 0.035] : [0, 0, 0];
    const s = stem(rng, h * rng.range(0.24, 0.34), stems > 1 ? 0.35 : 0.16, 0.1, 0.22, o);
    const top = s[s.length - 1]!;
    const c: V3 = [Math.cos(a) * R * 0.35 * (stems > 1 ? 1 : 0) + top[0] * 0.5, h * 0.64, Math.sin(a) * R * 0.35 * (stems > 1 ? 1 : 0) + top[2] * 0.5];
    const targets = clumpTargets(rng, c, [R * (stems > 1 ? 0.75 : 1), h * 0.34, R * (stems > 1 ? 0.75 : 1)], stems > 1 ? 9 : 15, 26, h * 0.14, 40, (q) => q[1] > h * 0.3);
    colonize(p, { targets, step: h * 0.04, reach: h * 0.45, kill: h * 0.062, stem: s, up: 0.06, gnarl: 0.36, tip: 0.0045, pipe: 2.05, trunk: (h * 0.032) / Math.sqrt(stems), maxNodes: 760 });
  }
  leafOut(p, { maxR: 0.013, every: 0.17, size: [0.4, 0.6], up: 0.4, roll: 1.5, from: 0, tip: 3 });
  return p;
}

function acacia(rng: Rng, h: number): Plant {
  const p = new Plant(rng);
  p.flexLength = 3;
  const s = stem(rng, h * rng.range(0.32, 0.42), 0.2, 0.06, 0.35);
  const top = s[s.length - 1]!;
  const R = h * rng.range(0.55, 0.72);
  // flat umbrella: everything lives in a thin dome
  const targets: V3[] = [];
  for (let i = 0; i < 620; i++) {
    const a = rng.range(0, 6.283), r = Math.sqrt(rng.next()) * R * (1 + 0.16 * Math.sin(a * 3 + 1) + 0.1 * Math.sin(a * 5));
    targets.push([top[0] + Math.cos(a) * r, h * (0.93 - 0.2 * (r / R) ** 2) + rng.spread(h * 0.035), top[2] + Math.sin(a) * r]);
  }
  colonize(p, { targets, step: h * 0.045, reach: h * 0.8, kill: h * 0.06, stem: s, up: 0.1, gnarl: 0.24, tip: 0.0045, pipe: 2.15, trunk: h * 0.022, maxNodes: 900 });
  leafOut(p, { maxR: 0.014, every: 0.2, size: [0.42, 0.64], up: 0.35, roll: 0.9, from: 0, tip: 3 });
  return p;
}

function dead(rng: Rng, h: number): Plant {
  const p = new Plant(rng);
  p.flexLength = 5;
  const s = stem(rng, h * rng.range(0.28, 0.4), 0.12, 0.06, 0.4);
  const top = s[s.length - 1]!;
  const R = h * rng.range(0.28, 0.36);
  const targets = clumpTargets(rng, [top[0], h * 0.66, top[2]], [R, h * 0.36, R], 14, 9, h * 0.13, 30, (q) => q[1] > h * 0.34);
  colonize(p, { targets, step: h * 0.04, reach: h * 0.5, kill: h * 0.05, stem: s, up: 0.12, gnarl: 0.34, tip: 0.006, pipe: 2.1, trunk: h * 0.02, maxNodes: 620 });
  leafOut(p, { maxR: 0.014, every: 0.5, size: [0.5, 0.85], up: 0.3, roll: 1.5, from: 0, tip: 1 });
  return p;
}

/** Standing dead conifer: bare spikes, broken top. */
function snag(rng: Rng, h: number): Plant {
  const p = new Plant(rng);
  p.flexLength = 6;
  const trunk = p.branch(-1, 0, { dir: [rng.spread(0.06), 1, rng.spread(0.06)], length: h, r0: h * 0.015, r1: h * 0.004, segments: Math.round(h / 0.7), gnarl: 0.02, taper: 0.8 });
  for (let i = 0, n = Math.round(h * 4.4); i < n; i++) {
    const c = rng.next();
    const L = h * 0.17 * (1 - c * 0.65) * (rng.chance(0.3) ? rng.range(0.1, 0.3) : rng.range(0.4, 1.15));
    const b = p.branch(trunk, lerp(0.2, 0.97, c), { dir: azimuth(rng.range(0, 6.28), lerp(-0.25, 0.3, c) + rng.spread(0.25)), length: L, r0: 0.01 + L * 0.0125, r1: 0.003, segments: Math.max(2, Math.round(L / 0.4)), gnarl: 0.24, pull: (t) => lerp(-0.2, 0.25, t) });
    if (L > 0.5) for (let k = 0; k < 2 + L; k++) { const at = p.at(b, rng.range(0.35, 1)); const d = norm(add(lean(at.dir, rng.range(0.3, 0.9), rng.range(0, 6.28)), UP, -0.1)); p.card(at, d, side(d, rng.range(0, 3)), rng.range(0.4, 0.7), rng.int(4)); }
  }
  return p;
}

/** Many stems from one root. `slim` shrubs arch over, compact ones stay round. */
function shrub(rng: Rng, h: number, slim: boolean): Plant {
  const p = new Plant(rng);
  p.flexLength = 0.9;
  const n = slim ? 9 + rng.int(4) : 8 + rng.int(4);
  const leaf = clamp(h * 0.24, 0.26, 0.5);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + rng.spread(0.4);
    const tilt = (slim ? rng.range(58, 84) : rng.range(28, 80)) * rad;
    const L = h * rng.range(0.56, 0.86);
    const root: V3 = [Math.cos(a) * h * 0.05, 0, Math.sin(a) * h * 0.05];
    const c = p.chains.length;
    p.branch(-1, 0, { dir: azimuth(a, tilt), length: L, r0: 0.006 + h * 0.0055, r1: 0.003, segments: 5, gnarl: 0.32, pull: (t) => (slim ? lerp(0.3, -0.9, t) : 0.25) }, root);
    // stems of a shrub all move on their own
    p.chains[c]!.phase = rng.next();
    p.chains[c]!.bend = p.chains[c]!.bend.map((_, k) => k / 5);
    const m = Math.round((slim ? 7 : 9) * (0.6 + h * 0.4));
    for (let k = 0; k < m; k++) {
      const at = p.at(c, lerp(slim ? 0.25 : 0.2, 1, (k + rng.next()) / m));
      const out = norm(add(lean(at.dir, rng.range(0.5, 1.2), rng.range(0, 6.28)), [Math.cos(a), 0.2, Math.sin(a)], 0.35));
      const twig = p.branch(c, lerp(0.2, 0.98, (k + 0.5) / m), { dir: out, length: h * rng.range(0.14, 0.3), r0: 0.005, r1: 0.002, segments: 2, gnarl: 0.4, tropism: 0.2 });
      for (const q of [0.4, 1]) {
        const w = p.at(twig, q);
        const d = norm(add(lean(w.dir, rng.range(0.1, 0.8), rng.range(0, 6.28)), UP, 0.25));
        p.card(w, d, flatSide(d, rng.spread(1.2)), leaf * rng.range(0.8, 1.2), rng.int(4));
      }
    }
  }
  return p;
}

/** Drooping crown for river banks. */
function willow(rng: Rng, h: number): Plant {
  const p = new Plant(rng);
  p.flexLength = 2;
  const s = stem(rng, h * 0.26, 0.12, 0.05, 0.4);
  const top = s[s.length - 1]!;
  const R = h * 0.36;
  const targets = clumpTargets(rng, [top[0], h * 0.68, top[2]], [R, h * 0.28, R], 14, 16, h * 0.12, 40, (q) => q[1] > h * 0.4);
  colonize(p, { targets, step: h * 0.045, reach: h * 0.5, kill: h * 0.07, stem: s, up: 0.12, gnarl: 0.22, tip: 0.006, pipe: 2.2, trunk: h * 0.028, maxNodes: 520 });
  for (let i = 0, end = p.chains.length; i < end; i++) {
    const c = p.chains[i]!;
    for (let k = 1; k < c.pts.length; k++) {
      if (c.r[k]! > 0.022 || !rng.chance(0.75)) continue;
      const at = p.at(i, k / (c.pts.length - 1));
      const L = clamp(at.pos[1] - h * rng.range(0.08, 0.35), 0.7, h * 0.42) * rng.range(0.55, 1);
      const w = p.branch(i, k / (c.pts.length - 1), { dir: norm([at.dir[0] + rng.spread(0.5), 0.1, at.dir[2] + rng.spread(0.5)]), length: L, r0: 0.006, r1: 0.002, segments: 5, gnarl: 0.12, pull: () => -1.7 });
      for (let q = 0; q < L / 0.42; q++) { const a = p.at(w, clamp((q + 0.6) / (L / 0.42), 0, 1)); const d = norm(add(a.dir, UP, -0.5)); p.card(a, d, side(d, rng.range(0, 3.1)), rng.range(0.55, 0.75), rng.int(4)); }
    }
  }
  return p;
}

/** Feather palm: a bare column, a crown of arching leaves and a skirt of dead ones. */
function palm(rng: Rng, h: number): Plant {
  const p = new Plant(rng);
  p.flexLength = 6;
  const bow = rng.range(0.04, 0.2), a = rng.range(0, 6.28);
  const L = clamp(1.9 + h * 0.13, 1.8, 3.5) * (h < 5 ? 0.8 : 1);
  const trunk = p.branch(-1, 0, { dir: norm([Math.cos(a) * bow, 1, Math.sin(a) * bow]), length: h - L * 0.62, r0: 0.17 + h * 0.004, r1: 0.12 + h * 0.002, segments: Math.max(6, Math.round(h / 0.7)), gnarl: 0.012, tropism: bow * 0.16, taper: 1.6 });
  const green = 46 + rng.int(12), dead = 10 + rng.int(9);
  for (let i = 0; i < green + dead; i++) {
    const old = i >= green, c = old ? 1 : i / green;
    const turn = i * 2.39996 + rng.spread(0.18);
    const tilt = old ? rng.range(-1.35, -0.8) : lerp(1.4, -0.42, Math.pow(c, 0.85)) + rng.spread(0.1);
    const at = p.at(trunk, old ? rng.range(0.93, 0.97) : lerp(1, 0.965, c));
    const d = azimuth(turn, tilt), out: V3 = [Math.cos(turn) * 0.1, 0, Math.sin(turn) * 0.1];
    const from: Sample = { ...at, pos: add(at.pos, out) };
    const size = L * rng.range(0.88, 1.08) * (old ? 0.8 : lerp(0.82, 1, clamp(c * 4, 0, 1)));
    p.card(from, d, flatSide(d, rng.spread(old ? 0.8 : 0.3)), size, old ? 3 : rng.int(3));
  }
  return p;
}

/** Clipped hedge: a box of leaves with an uneven skin around a row of thin stems. */
export function growHedge(seed: number, height: number, length: number, width: number): Plant {
  const rng = new Rng(seed);
  const p = new Plant(rng);
  p.flexLength = 1.5;
  const n = Math.max(2, Math.round(length / 0.45));
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * (length - 0.2) + rng.spread(0.08);
    for (let k = 0; k < 2; k++) p.branch(-1, 0, { dir: norm([rng.spread(0.35), 1, rng.spread(0.35)]), length: height * rng.range(0.6, 0.85), r0: 0.016, r1: 0.004, segments: 4, gnarl: 0.3 }, [x, 0, rng.spread(width * 0.15)]);
  }
  const at = (pos: V3): Sample => ({ pos, dir: UP, r: 0.004, dist: 0, bend: 0.2 + 0.3 * (pos[1] / height), phase: rng.next() });
  const leaf = clamp(0.24 + 0.03 * height, 0.24, 0.32);
  const hx = length / 2, hz = width / 2;
  const put = (pos: V3, out: V3): void => {
    const wave = 0.03 * Math.sin(pos[0] * 2.3 + seed) + 0.025 * Math.sin(pos[1] * 3.1 + pos[0] * 1.1);
    // twigs lie against the skin, the shears took everything that stood out
    const flat = Math.abs(out[1]) > 0.5;
    const d = norm([out[0] * 0.3 + (out[0] ? 0 : rng.spread(1)), flat ? 0.25 : rng.range(0.1, 1), out[2] * 0.3 + (out[2] ? 0 : rng.spread(1))]);
    const q = add(add(pos, out, wave - leaf * rng.range(0.1, 0.5)), d, -leaf * 0.5);
    p.card(at(q), d, add(cross(d, out), [rng.spread(0.35), rng.spread(0.35), rng.spread(0.35)]), leaf * rng.range(0.85, 1.25), rng.int(4));
  };
  const each = (area: number, density: number, f: () => void): void => { for (let i = 0, m = Math.round(area * density); i < m; i++) f(); };
  for (const s of [-1, 1]) {
    each(length * height, 62, () => put([rng.spread(hx), height * rng.range(0.04, 1), s * hz], [0, 0, s]));
    each(width * height, 62, () => put([s * hx, height * rng.range(0.04, 1), rng.spread(hz)], [s, 0, 0]));
  }
  each(length * width, 62, () => put([rng.spread(hx), height, rng.spread(hz)], UP));
  for (const c of p.cards) if (cross(c.side, c.dir)[1] < 0) c.side = [-c.side[0], -c.side[1], -c.side[2]];
  return p;
}

/** Column of dense sprays that hug the trunk: Mediterranean cypress. */
function cypress(rng: Rng, h: number): Plant {
  const p = new Plant(rng);
  p.flexLength = 3.6;
  const trunk = p.branch(-1, 0, { dir: [rng.spread(0.015), 1, rng.spread(0.015)], length: h * 0.96, r0: h * 0.0125, r1: 0.01, segments: Math.round(h / 0.9), gnarl: 0.01, tropism: 0.03, taper: 0.9 });
  const R = h * rng.range(0.068, 0.086), n = Math.round(h * 11), bulge = rng.range(0, 6.28);
  let turn = rng.range(0, 6.28);
  for (let i = 0; i < n; i++) {
    const c = (i + rng.next()) / n;
    turn += 2.4 + rng.spread(0.3);
    // Widest in the lower third, a slim point on top, dents where branches were lost
    const dent = 1 + 0.12 * Math.sin(turn * 2 + bulge) * Math.sin(c * 9 + bulge), L = R * Math.min(1, 0.55 + c * 3) * Math.pow(1 - c, 0.62) * dent * rng.range(0.85, 1.12) + 0.1;
    const b = p.branch(trunk, lerp(0.035, 0.97, c), { dir: azimuth(turn, lerp(40, 68, c) * rad), length: L * 1.45, r0: 0.007 + L * 0.008, r1: 0.003, segments: 3, gnarl: 0.05, pull: () => 0.5 });
    const m = L > 0.5 ? 3 : 2;
    for (let k = 0; k < m; k++) {
      const at = p.at(b, lerp(0.45, 1, (k + rng.next() * 0.4) / m)), out: V3 = norm([at.pos[0], 0, at.pos[2]]);
      for (let q = 0; q < 2; q++) { const d = norm(add(add(UP, out, 0.16 + rng.range(0, 0.22)), side(UP, rng.range(0, 6.28)), 0.2)); p.card(at, d, side(d, rng.range(0, 3.14)), rng.range(0.6, 0.85) * lerp(1, 0.75, c), rng.int(4)); }
    }
  }
  const top = p.at(trunk, 1);
  for (let i = 0; i < 4; i++) p.card(top, lean(UP, i ? 0.16 : 0.02, i * 2.1), side(UP, i * 1.3), 0.5, i);
  for (const c of p.cards) c.rank *= lerp(1, 0.55, clamp((c.pos[1] / h - 0.6) / 0.3, 0, 1));
  return p;
}

/** Turkish pine: a short bent stem and a wide round crown in cushions that starts low. */
function redpine(rng: Rng, h: number): Plant {
  const p = new Plant(rng);
  p.flexLength = 3.6;
  const trunkH = h * rng.range(0.2, 0.3), s = stem(rng, trunkH, 0.1, 0.05, 0.45), top = s[s.length - 1]!, R = h * rng.range(0.36, 0.43), cy = h * 0.6;
  const targets = clumpTargets(rng, [top[0], cy, top[2]], [R, h * 0.37, R * rng.range(0.86, 1.04)], 24, 26, h * 0.13, 110, (q) => q[1] > trunkH * 0.95 + Math.hypot(q[0], q[2]) * 0.1);
  colonize(p, { targets, step: h * 0.036, reach: h * 0.4, kill: h * 0.062, stem: s, up: 0.08, gnarl: 0.22, tip: 0.006, pipe: 2.2, trunk: h * rng.range(0.016, 0.021), maxNodes: 1200 });
  leafOut(p, { maxR: 0.045, every: 0.125, size: [0.66, 1], up: 0.6, roll: 1.5, from: 0, tip: 6 });
  return p;
}

/** Stone pine (umbrella pine): a bare stem, often leaning, that forks high up into a few limbs under a broad crown with a flat top. */
function stonepine(rng: Rng, h: number): Plant {
  const p = new Plant(rng);
  p.flexLength = 3.6;
  const trunkH = h * rng.range(0.56, 0.66), s = stem(rng, trunkH, rng.range(0.1, 0.22), 0.035, 0.5), top = s[s.length - 1]!, R = h * rng.range(0.44, 0.52), cy = h * 0.85;
  const targets = clumpTargets(rng, [top[0] * 1.15, cy, top[2] * 1.15], [R, h * 0.11, R * rng.range(0.86, 1.02)], 28, 22, h * 0.1, 130, (q) => q[1] > trunkH + Math.hypot(q[0] - top[0], q[2] - top[2]) * 0.14 && q[1] < h * 0.97);
  colonize(p, { targets, step: h * 0.036, reach: h * 0.46, kill: h * 0.06, stem: s, up: 0.03, gnarl: 0.18, tip: 0.006, pipe: 2.3, trunk: h * rng.range(0.019, 0.024), maxNodes: 1200 });
  leafOut(p, { maxR: 0.045, every: 0.12, size: [0.7, 1], up: 0.85, roll: 1.5, from: 0, tip: 6 });
  return p;
}

export function growPlant(habit: Habit, seed: number, height: number): Plant {
  const rng = new Rng(seed);
  let p: Plant;
  switch (habit) {
    case 'pine': p = pine(rng, height); break;
    case 'spruce': p = spruce(rng, height); break;
    case 'birch': p = birch(rng, height); break;
    case 'oak': p = oak(rng, height); break;
    case 'poplar': p = poplar(rng, height); break;
    case 'olive': p = olive(rng, height); break;
    case 'acacia': p = acacia(rng, height); break;
    case 'dead': p = dead(rng, height); break;
    case 'snag': p = snag(rng, height); break;
    case 'willow': p = willow(rng, height); break;
    case 'bush': p = shrub(rng, height, false); break;
    case 'hazel': p = shrub(rng, height, true); break;
    case 'palm': p = palm(rng, height); break;
    case 'cypress': p = cypress(rng, height); break;
    case 'redpine': p = redpine(rng, height); break;
    case 'stonepine': p = stonepine(rng, height); break;
    case 'hedge': return growHedge(seed, height, 2, 0.6);
  }
  // cards face up, so that snow and the glossy side of leaves are on top
  for (const c of p.cards) if (cross(c.side, c.dir)[1] < 0) c.side = [-c.side[0], -c.side[1], -c.side[2]];
  return p;
}
