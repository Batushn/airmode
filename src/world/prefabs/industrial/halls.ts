// Buildings with a big interior: factory hall, brick warehouse, hangar, power station, site cabin.
import { archRect, clamp, DEG, lerp, rect, type Kit, type P2, type P3 } from './kit';
import { bool, broken, color, num, prefab, seed, select, wear } from './define';
import { brick, catwalk, conc, concFloor, corr, corrRust, footing, glazing, graffiti, highbay, jagged, ladder, pipe, planeTruss, plan, plank, puddle, railing, redBrick, roofing, rubble, sheets, sides, sign, slab, steelStair, streaks, SODIUM, TEX, WARM } from './parts';

const PITCH = (a: number) => -(90 - a);

/** Overhead travelling crane between two runways at x = ±span/2, rail top at y. */
export function bridgeCrane(k: Kit, z: number, y: number, span: number, o: { css?: string; wear?: number; trolley?: number; hook?: number } = {}): void {
  const css = o.css ?? '#d9a021', w = o.wear ?? 0.35, tx = (o.trolley ?? 0.2) * span * 0.4;
  k.hit('metal', () => {
    k.steel(css, w);
    for (const s of [-1, 1]) {
      const H = Math.max(0.7, span / 20);
      k.box(0, y + 0.15 + H / 2, z + s * 1.05, span - 0.6, H, 0.42, { bevel: 0.02 });
      k.box(s * (span / 2 - 0.05), y + 0.32, z, 0.34, 0.42, 3.8, { bevel: 0.02 });
    }
    k.steel('#3c4144', 0.4);
    for (const sx of [-1, 1]) for (const sz of [-1.5, 1.5]) k.cyl([sx * (span / 2) - 0.07, y + 0.18, z + sz], [sx * (span / 2) + 0.07, y + 0.18, z + sz], 0.2, 0.2, 14, { caps: true });
    const H = Math.max(0.7, span / 20) + y + 0.15;
    k.steel(css, w + 0.05).box(tx, H + 0.25, z, 1.8, 0.3, 2.5, { bevel: 0.02 });
    k.steel('#39597a', 0.35).cyl([tx - 0.55, H + 0.7, z - 0.7], [tx - 0.55, H + 0.7, z + 0.7], 0.3, 0.3, 16, { caps: true });
    k.steel('#4b5154', 0.35).box(tx + 0.4, H + 0.66, z + 0.2, 0.6, 0.5, 0.9, { bevel: 0.03 });
    const hy = y - (o.hook ?? 3);
    k.hit(null, () => { k.steel('#26282a', 0.4); for (const [a, b] of [[-0.12, -0.1], [0.12, -0.1], [-0.12, 0.1], [0.12, 0.1]]) k.cyl([tx + a, hy + 0.5, z + b], [tx + a, H + 0.4, z + b], 0.012, 0.012, 4); });
    k.steel(css, w + 0.1).box(tx, hy + 0.32, z, 0.42, 0.6, 0.3, { bevel: 0.05 });
    k.steel('#4b4f52', 0.5).tube([[tx, hy, z], [tx, hy - 0.18, z], [tx + 0.13, hy - 0.34, z], [tx + 0.02, hy - 0.5, z], [tx - 0.14, hy - 0.4, z], [tx - 0.13, hy - 0.28, z]], 0.045, 8, { caps: true });
  });
  k.detail(120, () => { for (const s of [-1, 1]) k.at(0, y + 0.15 + Math.max(0.7, span / 20) / 2, z + s * 1.265, () => { for (const q of [-1, 1]) k.decal('hazard', q * span * 0.36, 0, 2.4, 0.42); }, s > 0 ? 0 : 180); });
}

const hall = prefab({
  id: 'factory_hall', en: 'Factory hall', tr: 'Fabrika holü', cat: 'industrial', tags: ['bando', 'building', 'indoor'],
  params: [
    num('bays', 'Bays (6 m)', 'Aks sayısı (6 m)', 8, 3, 20), num('width', 'Width (m)', 'Genişlik (m)', 22, 12, 40), num('height', 'Eaves height (m)', 'Saçak yüksekliği (m)', 8.5, 5, 16, 0.5),
    select('roof', 'Roof', 'Çatı', 'gable', [['gable', 'Gable', 'Beşik'], ['saw', 'Saw-tooth', 'Şed (testere dişi)']]),
    select('wall', 'Walls', 'Duvarlar', 'corrugated', [['corrugated', 'Corrugated iron', 'Oluklu sac'], ['rusty', 'Rusty iron', 'Paslı sac'], ['brick', 'Brick', 'Tuğla'], ['red', 'Red brick', 'Kırmızı tuğla']]),
    bool('skylights', 'Skylights', 'Çatı ışıklıkları', true), bool('crane', 'Overhead crane', 'Tavan vinci', true), broken(0.45), num('graffiti', 'Graffiti', 'Grafiti', 0.5, 0, 1, 0.1), bool('lights', 'Lights', 'Işıklar', false),
    color('steel', 'Steel colour', 'Çelik rengi', '#5f7268'), seed(1),
  ],
  tex: (p) => [...TEX.floor, ...TEX.conc, ...(p.s('wall') === 'red' ? [] : TEX.brick), ...TEX.gravel, ...TEX.red, ...(p.s('wall') === 'rusty' ? TEX.corrRust : TEX.corr)],
  models: ['Barrel_01', 'barrel_03', 'power_box_01', 'old_tyre', 'wooden_crate_01'],
  build(k, p) {
    const n = p.n('bays'), W = p.n('width'), E = p.n('height'), dmg = p.n('broken'), gr = p.n('graffiti'), on = p.b('lights'), saw = p.s('roof') === 'saw', css = p.s('steel');
    const B = 6, L = n * B, G = 0.12, red = p.s('wall') === 'red', brickWall = red || p.s('wall') === 'brick', masonry = red ? redBrick : brick, rusty = p.s('wall') === 'rusty';
    const sheet = (q: Kit) => (rusty ? corrRust : corr)(q, q.r(0.82, 1));
    const Zf = (i: number) => -L / 2 + i * B, x1 = W / 2, sw = 0.45 + dmg * 0.4;
    k.solid = 'concrete';
    slab(k, plan(-x1 - 0.6, -L / 2 - 0.6, x1 + 0.6, L / 2 + 0.6), [], G, 0.4, (q) => concFloor(q, 0.78), (q) => conc(q, 0.85));

    // ── roof planes in their own frames; holes are clusters so that they can be flown
    const ridge = saw ? 2.6 : W * 0.13, al = saw ? Math.atan2(ridge - 0.25, B) / DEG : Math.atan2(ridge, x1) / DEG;
    const gaps = (w: number, h: number, count: number) => Array.from({ length: count }, () => ({ x: k.r(-w / 2, w / 2), y: k.r(0.2, 0.9) * h, r: k.r(1.3, 2.7) }));
    const puddles: P2[] = [];
    const roofPlane = (w: number, h: number, share: number, light: boolean) => {
      const hs = gaps(w, h, Math.round(share * (0.4 + dmg * 1.8)));
      const cut = (x: number, y: number) => hs.some((q) => Math.hypot(x - q.x, (y - q.y) * 0.9) < q.r);
      const lit = (x: number) => light && Math.abs((((x + w / 2) / B) % 1) - 0.5) < 0.11;
      sheets(k, -w / 2, -0.35, w, h + 0.4, { sh: 3.6, missing: 0.015 + dmg * 0.05, loose: dmg * 0.12, surface: sheet, skip: (x, y) => cut(x, y) || lit(x) });
      if (light) {
        k.hit('glass', () => { k.use(k.s.glass, [0.95, 1, 0.9]); for (let i = 0; i < Math.round(w / B); i++) for (let j = 0; j < Math.ceil(h / 2); j++) { const x = -w / 2 + (i + 0.5) * B, y = j * 2; if (cut(x, y + 1) || k.chance(dmg * 0.4)) continue; const t = Math.min(h, y + 2); k.quad([x - 0.62, y, 0.01], [x + 0.62, y, 0.01], [x + 0.62, t, 0.01], [x - 0.62, t, 0.01], { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }); } });
      }
      const m: P3[] = hs.map((q) => k.world(q.x, q.y, 0));
      for (const q of m) puddles.push([q[0], q[2]]);
      // Purlins under the sheets show through every gap
      k.steel(css, sw);
      const np = Math.max(2, Math.round(h / 1.55));
      for (let j = 0; j <= np; j++) k.channel([-w / 2, lerp(0.05, h - 0.1, j / np), -0.12], [w / 2, lerp(0.05, h - 0.1, j / np), -0.12], 0.17, 0.065, [0, 0, 1]);
      if (hs.length) { const q = hs[0]; k.opening(q.x, q.y, 0, q.r * 1.6, q.r * 1.6, 0, 0); }
    };
    if (!saw) {
      const S = Math.hypot(x1 + 0.1, ridge);
      for (const s of [1, -1]) k.at(s * x1, E, 0, () => roofPlane(L + 0.5, S, n * 0.4, p.b('skylights')), s > 0 ? 90 : -90, PITCH(al));
      k.steel('#7a7f7e', 0.4 + dmg * 0.4);
      k.hit(null, () => { for (const s of [1, -1]) k.at(0, E + ridge + 0.05, 0, () => k.box(0, -0.2, 0.03, L + 0.6, 0.42, 0.006), s > 0 ? 90 : -90, PITCH(al)); });
      // Ridge ventilators
      for (let i = 1; i < n; i += 3) { k.hit('metal', () => k.box(0, E + ridge + 0.32, Zf(i) + 1.5, 1.1, 0.6, 2.6, { bevel: 0.03 })); for (const s of [-1, 1]) k.at(s * 0.55, E + ridge + 0.34, Zf(i) + 1.5, () => k.decal('vent', 0, 0, 2.4, 0.45), s * 90); k.steel('#7a7f7e', 0.4 + dmg * 0.4); }
    } else for (let i = 0; i < n; i++) {
      const S = Math.hypot(B, ridge - 0.25);
      k.at(0, E + 0.22, Zf(i + 1), () => roofPlane(W + 0.4, S, 1.1, false), 0, PITCH(al));
      // North light: glazing in the plane of the truss
      const m = Math.round(W / 3.6), gw = W / m;
      for (let j = 0; j < m; j++) if (!k.chance(dmg * 0.18)) k.at(0, 0, Zf(i) - 0.06, () => glazing(k, -x1 + j * gw + 0.05, E + 0.5, gw - 0.1, ridge - 0.65, 4, 3, { broken: 0.1 + dmg * 0.55, css: '#76837c', collide: true, far: 150 }), 180);
      k.steel('#7a7f7e', 0.5).box(0, E + 0.18, Zf(i) - 0.22, W + 0.4, 0.05, 0.42);
    }

    // ── frames
    const y0 = saw ? E - 1.5 : E - 1.35;
    const runway = E - (saw ? 2.6 : 2.3);
    for (let i = 0; i <= n; i++) {
      const z = Zf(i);
      k.hit('metal', () => {
        k.steel(css, sw);
        for (const s of [-1, 1]) {
          k.ibeam([s * (x1 - 0.42), G, z], [s * (x1 - 0.42), E - 0.1, z], 0.42, 0.26, [1, 0, 0], 0.02);
          k.box(s * (x1 - 0.42), G + 0.015, z, 0.62, 0.03, 0.42);
          if (p.b('crane')) { k.box(s * (x1 - 0.92), runway - 0.62, z, 0.62, 0.05, 0.24); k.beam([s * (x1 - 0.65), runway - 1.15, z], [s * (x1 - 1.15), runway - 0.65, z], 0.1, 0.1); }
        }
        if (saw) planeTruss(k, [-x1 + 0.3, y0, z], [x1 - 0.3, y0, z], 1.5 + ridge - 0.4, Math.max(6, Math.round(W / 2.4)), 0.13, 0.075, 'pratt');
        else {
          const m = Math.max(6, Math.round(W / 4) * 2);
          planeTruss(k, [-x1 + 0.3, y0, z], [x1 - 0.3, y0, z], 1.2, m, 0.14, 0.08, 'pratt', { rise: ridge });
          k.detail(70, () => { for (let q = 1; q < m; q++) { const t = q / m, x = lerp(-x1 + 0.3, x1 - 0.3, t); k.box(x, y0, z, 0.3, 0.24, 0.02); k.box(x, y0 + 1.2 + ridge * (1 - Math.abs(2 * t - 1)), z, 0.3, 0.24, 0.02); } });
        }
        if (saw && i < n) for (let q = 0; q <= 4; q++) { const x = -x1 + 0.4 + (q / 4) * (W - 0.8); k.ibeam([x, E + ridge - 0.25, z], [x, E - 0.02, z + B], 0.22, 0.1, undefined, 0.012); }
      });
      if (!saw && (i === 0 || i === n - 1) && i < n) k.hit('metal', () => { for (const s of [-1, 1]) { k.steel(css, sw); k.beam([s * (x1 - 0.42), G + 0.2, z], [s * (x1 - 0.42), runway - 1, z + B], 0.06); k.beam([s * (x1 - 0.42), runway - 1, z], [s * (x1 - 0.42), G + 0.2, z + B], 0.06); } });
    }

    // ── long walls
    const plinth = brickWall ? E - 0.1 : 1.25, winTop = runway - 1.5, winH = clamp(winTop - 2.6, 1.2, 3.2);
    for (const s of [1, -1] as const) k.at(s * x1, 0, 0, () => {
      const doorBay = k.i(1, n - 2);
      const hs = gaps(L, E, Math.round(n * dmg * 0.7));
      for (let i = 0; i < n; i++) {
        const c = -L / 2 + (i + 0.5) * B, door = i === doorBay || (n > 9 && i === (doorBay + 5) % n);
        const w0 = winTop - winH;
        if (brickWall) {
          k.hit('brick', () => {
            masonry(k, k.r(0.9, 1));
            const holes: P2[][] = [door ? rect(c - 2, G, c + 2, 4.3) : archRect(c - 1.7, w0, c + 1.7, winTop - 0.4, 0.4)];
            if (!door && k.chance(dmg * 0.35)) holes.push(jagged(k, c + k.r(-1, 1), w0 * 0.5, 1.1, Math.min(0.9, w0 * 0.42), 14, 0.35));
            k.poly(rect(c - B / 2, 0, c + B / 2, E + 0.1), holes, 0.38);
            k.shade(0.95).box(c - B / 2, E / 2, 0.24, 0.8, E, 0.14, { align: true, skip: '-y-z' });
          });
          k.hit('concrete', () => { conc(k, 0.9).box(c, E + 0.16, 0.05, B, 0.16, 0.66, { bevel: 0.02 }); if (!door) k.box(c, w0 - 0.05, 0.12, 3.7, 0.1, 0.42, { bevel: 0.01 }); });
        } else if (!door) k.hit('brick', () => { masonry(k, k.r(0.85, 1)).box(c, plinth / 2, 0, B, plinth, 0.3, { align: true }); conc(k, 0.9).box(c, plinth + 0.03, 0.02, B, 0.07, 0.4, { bevel: 0.01 }); });
        if (door) {
          k.steel('#6d6a4b', sw); for (const q of [-1, 1]) k.hit('metal', () => k.post(c + q * 2.05, G, 0.05, 0.12, 4.35, 0.3)); k.hit('metal', () => k.box(c, 4.4, 0.05, 4.3, 0.18, 0.3));
          k.opening(c, 2.25, 0, 4, 4.2);
          sign(k, 'speed', c + 2.7, 2.6, 0.5, brickWall ? 0.2 : 0.16);
        }
        if (!door) { glazing(k, c - (brickWall ? 1.7 : B / 2 - 0.35), w0, brickWall ? 3.4 : B - 0.7, winH - (brickWall ? 0.4 : 0), brickWall ? 5 : 8, 4, { broken: 0.2 + dmg * 0.6, css: '#6f7b75', far: 140 }); if (k.chance(0.8)) streaks(k, c - 2.3, c + 2.3, w0 - 0.05, w0 - (brickWall ? 0.6 : plinth), { z: brickWall ? 0.19 : 0.03, rust: k.chance(0.6), density: 0.9 }); }
      }
      if (!brickWall) {
        const cut = (x: number, y: number) => hs.some((q) => Math.hypot(x - q.x, y - q.y) < q.r) || doorCut(x, y);
        const doorCut = (x: number, y: number) => { const i = Math.floor((x + L / 2) / B); return (i === doorBay || (n > 9 && i === (doorBay + 5) % n)) && Math.abs(x + L / 2 - (i + 0.5) * B) < 2.1 && y < 4.5; };
        const w0 = winTop - winH;
        // Below, beside and above the glazing band; door bays are sheeted down to the ground beside the opening
        sheets(k, -L / 2, plinth, L, w0 - plinth, { sh: w0 - plinth, missing: dmg * 0.05, loose: dmg * 0.12, surface: sheet, skip: cut, z: 0.02 });
        sheets(k, -L / 2, winTop, L, E - winTop + 0.15, { sh: 9, missing: dmg * 0.05, loose: dmg * 0.08, surface: sheet, skip: cut, z: 0.02 });
        for (let i = 0; i < n; i++) if (i === doorBay || (n > 9 && i === (doorBay + 5) % n)) { const c = -L / 2 + (i + 0.5) * B; sheets(k, c - B / 2, w0, B, winH, { sh: winH, surface: sheet, skip: cut, z: 0.02 }); for (const q of [-1, 1]) sheets(k, c + (q > 0 ? 2.1 : -B / 2), G, B / 2 - 2.1, plinth, { sh: 3, surface: sheet, z: 0.02 }); }
        k.hit('metal', () => { k.steel(css, sw); for (const y of [w0 - 0.1, winTop + 0.1, (plinth + w0) / 2, E - 0.15]) k.channel([-L / 2, y, -0.1], [L / 2, y, -0.1], 0.18, 0.07, [0, 0, 1]); });
        k.hit(null, () => { k.steel('#6b706e', 0.6).box(0, E + 0.02, 0.2, L + 0.6, 0.16, 0.2); for (let i = 0; i <= n; i += 2) k.cyl([-L / 2 + i * B + 0.3, 0.1, 0.24], [-L / 2 + i * B + 0.3, E, 0.24], 0.06, 0.06, 8); });
        streaks(k, -L / 2, L / 2, E - 0.05, 2.4, { rust: true, z: 0.045, density: 0.5 });
      } else streaks(k, -L / 2, L / 2, E, 2.2, { z: 0.19, density: 0.6 });
      footing(k, -L / 2, L / 2, 0, 0.8, { z: brickWall ? 0.19 : 0.15, moss: 0.5 });
      for (let i = 0; i < n; i++) if (k.chance(gr * 0.5)) graffiti(k, -L / 2 + (i + 0.5) * B, brickWall ? 1.4 : 1.7, k.r(2.6, 4), { z: brickWall ? 0.19 : 0.05, big: true });
      if (saw) for (let i = 0; i < n; i++) { sheet(k); k.hit('metal', () => { const za = s > 0 ? L / 2 - i * B : -L / 2 + i * B, zb = s > 0 ? za - B : za + B; k.poly([[za, E + 0.1], [zb, E + 0.1], [za, E + ridge]], [], 0.05); }); }
    }, s > 0 ? 90 : -90);

    // ── ends: a big door in line with the hall
    const dw = Math.min(6, W * 0.32), dh = Math.min(5.4, E - 1.6);
    for (const s of [1, -1] as const) k.at(0, 0, s * L / 2, () => {
      const top = (x: number) => (saw ? E + (s < 0 ? ridge : 0.15) : E + ridge * (1 - Math.abs(x) / x1));
      if (brickWall) k.hit('brick', () => {
        masonry(k);
        const o: P2[] = saw ? rect(-x1, 0, x1, top(0)) : [[-x1, 0], [x1, 0], [x1, E], [0, E + ridge + 0.3], [-x1, E]];
        const hs: P2[][] = [rect(-dw / 2, G, dw / 2, dh)];
        if (!saw && W > 14) hs.push(archRect(-1.6, E - 0.6, 1.6, E + 0.8, 0.5));
        for (const q of [-1, 1]) if (W > 16) hs.push(archRect(q * W * 0.33 - 1.3, 2.2, q * W * 0.33 + 1.3, 4.6, 0.35));
        k.poly(o, hs, 0.38);
        conc(k, 0.9).box(0, dh + 0.2, 0.02, dw + 0.8, 0.4, 0.42, { bevel: 0.02 });
        for (const q of [-1, 1]) if (W > 16) glazing(k, q * W * 0.33 - 1.3, 2.2, 2.6, 2.4, 4, 4, { broken: 0.3 + dmg * 0.6 });
        if (!saw && W > 14) glazing(k, -1.6, E - 0.6, 3.2, 1.4, 4, 2, { broken: 0.5 });
      }); else {
        const cols = Math.round(W / 1.05), cw = W / cols;
        k.hit('metal', () => {
          for (let i = 0; i < cols; i++) {
            const a = -x1 + i * cw, b = a + cw, c = (a + b) / 2;
            const y = Math.abs(c) < dw / 2 + cw * 0.4 ? dh + 0.1 : G;
            const rows = Math.max(1, Math.round((top(c) - y) / 4));
            for (let j = 0; j < rows; j++) {
              if (k.chance(0.02 + dmg * 0.1) && j > 0) continue;
              const h0 = lerp(y, top(c), j / rows), hA = j === rows - 1 ? top(a) : lerp(y, top(c), (j + 1) / rows) + 0.05, hB = j === rows - 1 ? top(b) : hA;
              sheet(k);
              k.at(0, 0, 0.03 + (i % 2) * 0.006 + (j % 2) * 0.012, () => k.poly([[a - 0.02, h0], [b + 0.02, h0], [b + 0.02, hB], [a - 0.02, hA]], [], 0.026));
            }
          }
          k.steel(css, sw);
          for (const y of [dh + 0.3, (dh + E) / 2, E - 0.2]) k.channel([-x1, y, -0.12], [x1, y, -0.12], 0.18, 0.07, [0, 0, 1]);
          for (const q of [-1, 1]) { k.ibeam([q * (dw / 2 + 0.15), G, -0.15], [q * (dw / 2 + 0.15), top(dw / 2) - 0.6, -0.15], 0.24, 0.16, [1, 0, 0]); k.ibeam([q * W * 0.36, G, -0.15], [q * W * 0.36, top(W * 0.36) - 0.6, -0.15], 0.24, 0.16, [1, 0, 0]); }
        });
        k.steel('#7a7f7e', 0.5);
        if (!saw) k.hit(null, () => { for (const q of [-1, 1]) k.beam([0, E + ridge + 0.03, 0.08], [q * (x1 + 0.1), E + 0.03, 0.08], 0.22, 0.02, { up: [0, 0, 1] }); });
        streaks(k, -x1, x1, E - 0.4, 3, { rust: true, z: 0.06, density: 0.45 });
        for (const q of [-1, 1]) footing(k, q > 0 ? dw / 2 : -x1, q > 0 ? x1 : -dw / 2, 0, 0.9, { z: 0.06 });
      }
      // Sliding door leaf pushed aside, hanging a little crooked
      k.hit('metal', () => {
        k.steel('#4c5456', sw).box(dw * 0.25, dh + 0.28, 0.32, dw * 2.1, 0.12, 0.12);
        k.at(dw * 0.95, G + dh / 2 - 0.02, 0.36, () => { sheet(k).poly(rect(-dw * 0.46, -dh / 2, dw * 0.46, dh / 2), [], 0.03); k.steel('#7c4b35', sw); for (const y of [-dh / 2 + 0.1, 0, dh / 2 - 0.1]) k.box(0, y, 0.04, dw * 0.92, 0.12, 0.05); for (const x of [-dw * 0.44, dw * 0.44]) k.box(x, 0, 0.04, 0.12, dh, 0.05); if (k.chance(gr)) graffiti(k, 0, -dh * 0.12, Math.min(4, dw * 0.8), { z: 0.07, big: true }); }, 0, 0, -0.6);
      });
      k.opening(0, G + (dh - G) / 2, 0, dw, dh - G);
      sign(k, s > 0 ? 'helmet' : 'danger', -dw / 2 - 0.9, 2.1, 0.55, brickWall ? 0.2 : 0.08);
    }, s > 0 ? 0 : 180);

    // ── inside
    if (p.b('crane')) {
      k.hit('metal', () => {
        for (const s of [-1, 1]) { k.steel(css, sw).ibeam([s * (x1 - 1), runway - 0.3, -L / 2 + 0.2], [s * (x1 - 1), runway - 0.3, L / 2 - 0.2], 0.55, 0.26, undefined, 0.02); k.steel('#5a4c44', 0.75).box(s * (x1 - 1), runway + 0.02, 0, 0.07, 0.1, L - 0.6); }
      });
      bridgeCrane(k, Zf(k.i(1, n - 1)) + 2.2, runway + 0.07, W - 2, { trolley: k.r(-0.8, 0.8), hook: k.r(2, E * 0.4), wear: 0.3 + dmg * 0.3 });
    }
    const lampY = saw ? E - 1.6 : E - 1.45;
    for (let i = 0; i < n; i++) for (const x of W > 18 ? [-W * 0.24, W * 0.24] : [0]) if (!k.chance(0.12)) highbay(k, x, lampY + (saw ? 0 : 0.1), Zf(i) + B / 2, 0.9, on && !k.chance(0.15), WARM, 1.6);
    // Tie bars carry the lamps between the trusses
    k.hit('metal', () => { k.steel(css, sw); for (const x of W > 18 ? [-W * 0.24, W * 0.24] : [0]) k.box(x, lampY + (saw ? 0 : 0.1) + 0.03, 0, 0.09, 0.06, L - 0.3); });
    const px = x1 - 0.95;
    pipe(k, [[-px, 3.2, -L / 2 + 0.6], [-px, 3.2, L / 2 - 0.8]], 0.11, { css: '#8a5a34', wear: sw });
    pipe(k, [[-px, 3.55, -L / 2 + 0.6], [-px, 3.55, L * 0.1], [-px, 1.0, L * 0.1], [-px + 0.7, 1.0, L * 0.1]], 0.07, { css: '#8fa09b', wear: sw });
    pipe(k, [[px, 2.9, -L / 2 + 0.6], [px, 2.9, L / 2 - 0.8]], 0.16, { clad: true, flange: 1.2 });
    k.detail(130, () => {
      for (const s of [-1, 1]) k.floor('line', s * (x1 - 2.6), G, 0, L - 2, 0.12, 90, 0.7, '#d9a93a');
      for (let i = 0; i < n * 3; i++) k.floor(k.pick(['stain0', 'stain0', 'tyre', 'crack0']), k.r(-x1 + 1.5, x1 - 1.5), G, k.r(-L / 2 + 1, L / 2 - 1), k.r(1.2, 3.6), k.r(1, 3), k.r(0, 360), 0.65);
    });
    for (const q of puddles) if (Math.abs(q[0]) < x1 - 1.5 && Math.abs(q[1]) < L / 2 - 1.5) {
      puddle(k, q[0], G, q[1], k.r(2, 4.5), k.r(1.6, 3.6));
      k.hit(null, () => { for (let i = 0; i < 2; i++) { sheet(k); k.at(q[0] + k.r(-1.6, 1.6), G + 0.05, q[1] + k.r(-1.6, 1.6), () => k.poly(rect(-0.5, -1.4, 0.5, 1.4), [], 0.02), k.r(0, 360), -90 + k.r(-3, 5)); } });
    }
    for (let i = 0; i < Math.round(1 + dmg * 3); i++) rubble(k, k.r(-1, 1) * (x1 - 3), G, k.r(-L * 0.4, L * 0.4), k.r(0.9, 1.7), k.r(0.3, 0.6), { n: 22 });
    // Machine bases left behind
    for (let i = 0; i < n / 2; i++) { const x = (k.chance(0.5) ? 1 : -1) * k.r(W * 0.2, x1 - 3.4), z = Zf(k.i(0, n - 1)) + 3; conc(k, 0.85).box(x, G + 0.3, z, k.r(1.4, 2.4), 0.6, k.r(1.6, 3), { bevel: 0.03 }); k.detail(50, () => { k.rust(1); for (const [a, b] of [[-0.5, -0.6], [0.5, -0.6], [-0.5, 0.6], [0.5, 0.6]]) k.cyl([x + a, G + 0.58, z + b], [x + a, G + 0.75, z + b], 0.016, 0.016, 5, { caps: true }); }); }
    for (let i = 0; i < 6; i++) { const s = k.chance(0.5) ? 1 : -1, z = k.r(-L / 2 + 2, L / 2 - 2); k.model(k.pick(['Barrel_01', 'barrel_03', 'old_tyre', 'wooden_crate_01']), s * (x1 - 1.4 - k.r(0, 0.8)), G, z, k.r(0, 360), 1, { far: 100 }); }
    k.model('power_box_01', x1 - 0.72, 1.3, Zf(1), -90, 1, { far: 60, ground: false });
  },
});

/** Fire escape on a wall that faces +z: landings at the given heights, flights in the outer lane, drop ladder to the ground. */
function fireEscape(k: Kit, x: number, z0: number, ys: number[]): void {
  const X = 2.9, w = 0.9, zi = z0 + w / 2, zo = z0 + w * 1.5 + 0.04, z1 = z0 + w * 2 + 0.06, e = 1.05, css = '#4a4f4d', wr = 0.55, rail = { css, wear: wr, toe: false, r: 0.016, every: 1 };
  k.hit('metal', () => {
    ys.forEach((y, f) => {
      const up = f < ys.length - 1, dir = f % 2 ? -1 : 1;
      catwalk(k, [x - X, y, zi], [x + X, y, zi], w, { rails: 'none', css, wear: wr });
      // Outer lane: a platform at both ends, open where a flight passes
      for (const s of [-1, 1]) catwalk(k, [x + s * X, y, zo], [x + s * (X - e), y, zo], w, { rails: 'none', css, wear: wr });
      railing(k, [[x - X + e, y, z0 + w], [x + X - e, y, z0 + w]], rail);
      for (const s of [-1, 1]) railing(k, [[x + s * X, y, z0], [x + s * X, y, z1], [x + s * (X - e), y, z1]], rail);
      if (up) steelStair(k, [x - dir * (X - e), y, zo], [x + dir * (X - e), ys[f + 1], zo], w - 0.12, { css, wear: wr, railCss: css });
      k.steel(css, wr); for (const q of [-X + 0.1, -X * 0.35, X * 0.35, X - 0.1]) { k.beam([x + q, y - 0.14, z0 - 0.2], [x + q, y - 0.14, z1], 0.06, 0.1); k.beam([x + q, y - 1.15, z0 - 0.18], [x + q, y - 0.2, z1 - 0.25], 0.05, 0.05, { caps: false }); }
      k.detail(160, () => k.at(0, 0, z0 - 0.2, () => streaks(k, x - X, x + X, y - 0.2, 1.5, { rust: true, density: 0.5 })));
    });
    k.at(x + X - 0.35, 0, z1 + 0.06, () => ladder(k, 0, 1.9, ys[0], 0, { css, wear: wr }));
  });
}

const warehouse = prefab({
  id: 'brick_warehouse', en: 'Brick warehouse', tr: 'Tuğla depo', cat: 'structure', tags: ['bando', 'building', 'indoor'],
  params: [num('bays', 'Bays (4.6 m)', 'Aks sayısı (4,6 m)', 7, 3, 16), num('floors', 'Floors', 'Kat sayısı', 3, 1, 6), num('width', 'Width (m)', 'Genişlik (m)', 15, 9, 26), select('brick', 'Brick', 'Tuğla', 'red', [['red', 'Red', 'Kırmızı'], ['dark', 'Dark engineering brick', 'Koyu klinker'], ['pale', 'Pale, whitewashed', 'Açık, badanalı']]), broken(0.45), num('graffiti', 'Graffiti', 'Grafiti', 0.5, 0, 1, 0.1), bool('escape', 'Fire escape', 'Yangın merdiveni', true), bool('lights', 'Lights', 'Işıklar', false), seed(1)],
  tex: (p) => [...(p.s('brick') === 'pale' ? TEX.brick : p.s('brick') === 'dark' ? ['brick_wall_10' as const] : []), ...TEX.conc, ...TEX.floor, ...TEX.plank, 'roof_slates_02', ...TEX.gravel, ...TEX.red],
  models: ['wooden_crate_01', 'Barrel_01'],
  build(k, p) {
    const n = p.n('bays'), nf = p.n('floors'), W = p.n('width'), dmg = p.n('broken'), gr = p.n('graffiti'), on = p.b('lights');
    const B = 4.6, L = n * B, F = 4.3, H = nf * F + 0.6, G = 0.12, t = 0.55, x1 = W / 2, ridge = W * 0.34;
    k.solid = 'concrete';
    slab(k, plan(-x1 - 0.4, -L / 2 - 0.4, x1 + 0.4, L / 2 + 0.4), [], G, 0.4, (q) => concFloor(q, 0.7), (q) => conc(q, 0.8));
    const kind = p.s('brick'), br = (s = 1) => (kind === 'pale' ? brick(k, s) : kind === 'dark' ? k.tex('brick_wall_10', { variation: 0.5 }, s) : redBrick(k, s * 0.78));
    const win = (c: number, y: number, w = 1.7, h = 2.1) => archRect(c - w / 2, y, c + w / 2, y + h, 0.32);
    const trim = (c: number, y: number, w: number, h: number) => {
      k.hit('concrete', () => conc(k, 0.88).box(c, y - 0.07, t / 2 + 0.03, w + 0.3, 0.15, 0.22, { bevel: 0.015 }));
      // Soldier course: rubbed bricks around the arch
      k.hit(null, () => {
        redBrick(k, 0.6);
        const R = (w * w / 4 + 0.32 * 0.32) / 0.64, a = Math.asin(w / 2 / R), m = 9;
        const yc = y + h + 0.32 - R;
        k.detail(60, () => { for (let i = 0; i < m; i++) { const g = lerp(a, -a, (i + 0.5) / m); k.at(c + Math.sin(g) * (R + 0.13), yc + Math.cos(g) * (R + 0.13), t / 2 + 0.012, () => k.box(0, 0, 0, w / m * 0.98, 0.25, 0.05, { bevel: 0.006, skip: '-z' }), 0, 0, -g / DEG); } });
        k.far(60).grid(6, 1, (u, v) => { const g = lerp(-a, a, u), r = R + 0.005 + v * 0.25; return [c + Math.sin(g) * r, yc + Math.cos(g) * r, t / 2 + 0.03]; }).all();
      });
    };
    for (const s of [1, -1] as const) k.at(s * (x1 - t / 2), 0, 0, () => {
      for (let f = 0; f < nf; f++) for (let i = 0; i < n; i++) {
        const c = -L / 2 + (i + 0.5) * B, y = f * F, hs: P2[][] = [], big = f === 0 && (i + (s > 0 ? 0 : 1)) % 3 === 1;
        if (big) hs.push(archRect(c - 1.5, G, c + 1.5, 2.7, 0.6)); else hs.push(win(c, y + 1.25));
        if (k.chance(dmg * 0.2)) hs.push(jagged(k, c + (k.chance(0.5) ? 1.4 : -1.4), y + 0.65, 0.75, 0.5, 12, 0.35));
        k.hit('brick', () => { br(k.r(0.88, 1)); k.poly(rect(c - B / 2, y, c + B / 2, f === nf - 1 ? H : y + F), hs, t); });
        if (big) { trim(c, G, 3, 2.7 - G); k.opening(c, 1.55, 0, 3, 2.9); if (k.chance(0.35)) k.hit('wood', () => { plank(k, 0.6); k.at(c - 1.5, G + 1.4, 0.35, () => k.box(0.75, 0, 0, 1.46, 2.75, 0.06, { bevel: 0.008 }), -70); }); }
        else {
          trim(c, y + 1.25, 1.7, 2.1);
          if (!k.chance(0.12 + dmg * 0.25)) glazing(k, c - 0.85, y + 1.25, 1.7, 2.42, 4, 5, { broken: 0.15 + dmg * 0.7, css: '#6b7269', z: 0.05, far: 110 });
          else k.opening(c, y + 2.35, 0, 1.7, 2.2);
          streaks(k, c - 1, c + 1, y + 1.16, 0.95, { z: t / 2, density: 0.95 });
        }
        if (f === 0 && k.chance(gr * 0.5)) graffiti(k, c + B / 2, 1.35, k.r(1.1, 2), { z: t / 2 + 0.13, big: false });
      }
      k.hit('brick', () => { br(0.96); for (let i = 0; i <= n; i++) k.box(-L / 2 + i * B, H / 2, t / 2 + 0.06, 0.85, H, 0.13, { align: true, skip: '-y-z' }); });
      // Bands between the floors and a corbelled cornice
      k.hit('concrete', () => { conc(k, 0.92); for (let f = 1; f < nf; f++) { k.box(0, f * F, t / 2 + 0.1, L + 0.3, 0.22, 0.26, { bevel: 0.03 }); streaks(k, -L / 2, L / 2, f * F - 0.1, 1.2, { z: t / 2 + 0.13, density: 0.55 }); } });
      k.hit('brick', () => { redBrick(k, 0.75); for (let q = 0; q < 3; q++) k.box(0, H - 0.42 + q * 0.15, t / 2 + 0.05 + q * 0.05, L + 0.2 + q * 0.1, 0.15, 0.12 + q * 0.1, { align: true }); });
      footing(k, -L / 2, L / 2, 0, 0.9, { z: t / 2 + 0.13, moss: 0.6 });
      k.hit(null, () => { k.steel('#4c5557', 0.55); for (let i = 1; i < n; i += 3) k.cyl([-L / 2 + i * B + 0.55, 0.1, t / 2 + 0.12], [-L / 2 + i * B + 0.55, H, t / 2 + 0.12], 0.06, 0.06, 8); k.box(0, H + 0.08, t / 2 + 0.3, L + 0.5, 0.16, 0.18); });
      if (s > 0 && nf > 1 && p.b('escape')) { let i = Math.floor(n / 2); if (i % 3 === 1) i--; fireEscape(k, -L / 2 + (i + 0.5) * B, t / 2 + 0.2, Array.from({ length: nf - 1 }, (_, f) => (f + 1) * F + 0.9)); }
    }, s > 0 ? 90 : -90);
    for (const s of [1, -1] as const) k.at(0, 0, s * (L / 2 - t / 2), () => {
      const hs: P2[][] = [archRect(-1.9, G, 1.9, 3.3, 0.7)];
      const m = Math.max(1, Math.floor((W / 2 - 2.2) / 2.8)), cs: [number, number][] = [];
      for (let f = 0; f < nf; f++) for (let i = 0; i < m; i++) for (const q of [-1, 1]) cs.push([q * (3.3 + i * 2.7), f * F + 1.25]);
      for (let f = 1; f < nf; f++) hs.push(archRect(-1.05, f * F + G, 1.05, f * F + 2.8, 0.35));
      for (const [c, y] of cs) hs.push(win(c, y, 1.4, 2));
      hs.push(Array.from({ length: 18 }, (_, i): P2 => [Math.cos(i / 18 * 6.2832) * 0.95, H + ridge * 0.42 + Math.sin(i / 18 * 6.2832) * 0.95]));
      k.hit('brick', () => { br(); k.poly([[-x1, 0], [x1, 0], [x1, H + 0.35], [x1 * 0.96, H + 0.35], [0, H + ridge + 0.55], [-x1 * 0.96, H + 0.35], [-x1, H + 0.35]], hs, t); });
      k.hit('concrete', () => { conc(k, 0.88); for (const q of [-1, 1]) k.beam([0, H + ridge + 0.6, 0], [q * x1, H + 0.42, 0], t + 0.16, 0.14, { up: [0, 0, 1], bevel: 0.02 }); for (let f = 1; f < nf; f++) k.box(0, f * F, t / 2 + 0.06, W, 0.22, 0.2, { bevel: 0.03 }); });
      trim(0, G, 3.8, 3.1); for (const [c, y] of cs) { trim(c, y, 1.4, 2); glazing(k, c - 0.7, y, 1.4, 2.3, 3, 5, { broken: 0.15 + dmg * 0.7, css: '#6b7269', z: 0.05, far: 110 }); }
      for (let f = 1; f < nf; f++) k.opening(0, f * F + 1.6, 0, 2.1, 2.9);
      k.opening(0, 2.05, 0, 3.8, 3.8); k.opening(0, H + ridge * 0.42, 0, 1.7, 1.7);
      // Hoist beam above the loading doors
      k.hit('metal', () => { k.steel('#4b4a46', 0.7).ibeam([0, H + 0.2, -0.2], [0, H + 0.2, 1.7], 0.26, 0.14); k.cyl([0, H - 0.25, 1.4], [0, H - 0.05, 1.4], 0.12, 0.12, 8, { caps: true }); });
      footing(k, -x1, -1.9, 0, 0.9, { z: t / 2, moss: 0.6 }); footing(k, 1.9, x1, 0, 0.9, { z: t / 2 });
      streaks(k, -x1, x1, H + 0.2, 1.8, { z: t / 2, density: 0.6 });
      if (k.chance(gr)) graffiti(k, -x1 + 2.2, 1.35, 3, { z: t / 2, big: true });
    }, s > 0 ? 0 : 180);

    // Floors on timber beams and iron columns
    const cols = W > 16 ? [-W / 6, W / 6] : [0];
    const wood = (s: number) => plank(k, s);
    for (let f = 1; f <= nf; f++) {
      const y = f * F, hs: P2[][] = [];
      if (f < nf) {
        const holes = Math.round(dmg * n * 0.5) + (f === 1 ? 1 : 0);
        for (let q = 0; q < holes; q++) { const hx = k.r(-0.55, 0.55) * W * 0.6, hz = -L / 2 + (k.i(0, n - 1) + 0.5) * B, w = k.r(1.3, 2.3), d = k.r(1.2, 1.9); if (hs.some((h) => Math.hypot(h[0][0] - hx, h[0][1] - hz) < 5)) continue; hs.push([[hx - w, hz - d * k.r(0.7, 1)], [hx - w * 0.3, hz - d], [hx + w * 0.4, hz - d * k.r(0.6, 1)], [hx + w, hz - d * 0.8], [hx + w * k.r(0.8, 1), hz + d * 0.7], [hx + w * 0.2, hz + d], [hx - w * 0.5, hz + d * k.r(0.7, 1)], [hx - w * k.r(0.8, 1), hz + d * 0.6]]); k.opening(hx, y, hz, w * 1.5, d * 1.4, 0, -90); }
        k.hit('wood', () => slab(k, plan(-x1 + t, -L / 2 + t, x1 - t, L / 2 - t), hs, y, 0.07, () => wood(0.72), () => wood(0.5)));
        k.hit('wood', () => { wood(0.55); for (let z = -L / 2 + 0.9; z < L / 2 - 0.5; z += 0.92) k.box(0, y - 0.16, z, W - t * 2, 0.18, 0.08, { skip: '-x+x' }); });
      }
      k.hit('wood', () => { wood(0.5); for (const c of cols) k.box(c, y - 0.42, 0, 0.32, 0.36, L - t * 2, { bevel: 0.02 }); });
      k.hit('metal', () => { k.steel('#4a4f4c', 0.55); for (let i = 1; i < n; i++) for (const c of cols) { const y0 = f === 1 ? G : y - F, z = -L / 2 + i * B; k.at(c, 0, z, () => { k.lathe([[0.17, y0], [0.17, y0 + 0.08], [0.1, y0 + 0.14], [0.085, y - 0.85], [0.13, y - 0.75], [0.2, y - 0.6]], 12, { solidSeg: 6 }); k.box(0, y - 0.6, 0, 0.44, 0.04, 0.44); }); } });
    }
    // Roof: timber trusses, laths and slates with holes
    k.hit('wood', () => {
      wood(0.5);
      const y = nf * F + 0.55;
      for (let i = 0; i <= n; i++) {
        const z = clamp(-L / 2 + i * B, -L / 2 + 0.75, L / 2 - 0.75);
        const m = (a: P3, b: P3, s = 0.2) => k.beam(a, b, s * 0.8, s, { up: [0, 1, 0], bevel: 0.012 });
        m([-x1 + t, y, z], [x1 - t, y, z], 0.26); for (const s of [-1, 1]) { m([s * (x1 - t), y, z], [0, y + ridge - 0.25, z], 0.24); m([s * W * 0.02, y + 0.3, z], [s * W * 0.22, y + ridge * 0.5, z], 0.16); m([s * W * 0.25, y, z], [s * W * 0.25, y + ridge * 0.46, z], 0.14); }
        m([0, y, z], [0, y + ridge - 0.2, z], 0.2);
      }
    });
    const S = Math.hypot(x1 + 0.2, ridge), al = Math.atan2(ridge, x1 + 0.2) / DEG;
    for (const s of [1, -1]) k.at(s * (x1 + 0.2), H + 0.12, 0, () => {
      const len = L - t * 2 + 0.1, hs: P2[][] = [];
      for (let q = 0; q < Math.round(dmg * n * 0.55) + 1; q++) { const hx = -len / 2 + ((q + k.r(0.3, 0.7)) / (dmg * n * 0.55 + 1)) * len, hy = S * k.r(0.35, 0.65); if (Math.abs(hx) > len / 2 - 2.4) continue; hs.push(jagged(k, hx, hy, k.r(1.1, 1.8), k.r(1, 1.5), 14, 0.35)); if (q % 2 === 0) k.opening(hx, hy, 0, 2, 1.8); }
      k.hit('rock', () => k.tex('roof_slates_02', { variation: 0.6 }, 0.62).poly(rect(-len / 2, -0.35, len / 2, S), hs, 0.06, { z: 0.1 }));
      k.hit(null, () => { wood(0.5); for (let i = 0; i < 9; i++) k.box(0, 0.2 + i * (S - 0.3) / 8, -0.02, len, 0.12, 0.1, { skip: '-x+x' }); for (let x = -len / 2 + 0.4; x < len / 2; x += 0.75) k.box(x, S / 2, 0.055, 0.07, S, 0.04, { skip: '-y+y' }); });
    }, s > 0 ? 90 : -90, PITCH(al));
    k.hit(null, () => { redBrick(k, 0.7); k.box(0, H + ridge + 0.32, 0, 0.32, 0.14, L - t, { bevel: 0.05 }); });

    // Dressing
    k.detail(120, () => { for (let i = 0; i < n * 2; i++) k.floor('stain0', k.r(-x1 + 1.5, x1 - 1.5), G, k.r(-L / 2 + 1.5, L / 2 - 1.5), k.r(1.4, 3), k.r(1.2, 2.6), k.r(0, 360), 0.7); });
    for (let i = 0; i < 2; i++) puddle(k, k.r(-x1 + 2, x1 - 2), G, k.r(-L / 2 + 3, L / 2 - 3), k.r(1.6, 3), k.r(1.4, 2.6));
    rubble(k, k.r(-1, 1) * W * 0.3, G, k.r(-0.3, 0.3) * L, 1.5, 0.55, { n: 26 });
    for (let f = 0; f < nf; f++) for (let i = 0; i < 3; i++) { const s = k.chance(0.5) ? 1 : -1; if (f === 0) k.model(k.pick(['wooden_crate_01', 'Barrel_01']), s * (x1 - 1.4), f * F + (f ? 0 : G), -L / 2 + (k.i(0, n - 1) + 0.05) * B, k.r(0, 360), 1, { far: 80, material: 'wood' }); }
    if (on) for (let f = 1; f <= nf; f++) for (let i = 0; i < n; i += 2) for (const c of cols) highbay(k, c * 0.4, f * F - 0.6, -L / 2 + (i + 0.5) * B, 0.5, true, WARM, 1);
  },
});

const hangar = prefab({
  id: 'hangar', en: 'Arched hangar', tr: 'Kemerli hangar', cat: 'industrial', tags: ['building', 'indoor'],
  params: [num('width', 'Width (m)', 'Genişlik (m)', 26, 12, 50), num('length', 'Length (m)', 'Uzunluk (m)', 40, 15, 100), num('open', 'Door opening', 'Kapı açıklığı', 0.6, 0, 1, 0.1), broken(0.15), bool('lights', 'Lights', 'Işıklar', true), color('steel', 'Steel colour', 'Çelik rengi', '#8a9290'), seed(1)],
  tex: [...TEX.corr, ...TEX.floor, ...TEX.conc], models: ['Barrel_02', 'metal_tool_chest', 'ladder_sectioned_01'],
  build(k, p) {
    const W = p.n('width'), L = p.n('length'), op = p.n('open'), dmg = p.n('broken'), on = p.b('lights'), css = p.s('steel');
    const G = 0.12, stem = 1.6, x1 = W / 2, rise = W * 0.36, R = (x1 * x1 + rise * rise) / (2 * rise), cy = stem + rise - R, A = Math.asin(clamp(x1 / R, -1, 1)), a1 = rise > x1 ? Math.PI - A : A;
    const pt = (t: number, r = R): P2 => { const a = lerp(-a1, a1, t); return [Math.sin(a) * r, cy + Math.cos(a) * r]; };
    k.solid = 'concrete';
    slab(k, plan(-x1 - 0.7, -L / 2 - 2.5, x1 + 0.7, L / 2 + 2.5), [], G, 0.4, (q) => concFloor(q, 0.92, 0), (q) => conc(q, 0.85));
    for (const s of [-1, 1]) { conc(k, 0.92).box(s * (x1 + 0.05), stem / 2, 0, 0.4, stem, L, { bevel: 0.03, align: true }); k.at(s * (x1 + 0.25), 0, 0, () => { footing(k, -L / 2, L / 2, 0, 0.7); streaks(k, -L / 2, L / 2, stem, 1.2, { density: 0.7 }); }, s * 90); }
    const N = Math.max(12, Math.round((2 * a1 * R) / 2.2)), nb = Math.max(3, Math.round(L / 5));
    // Latticed ribs: two chords and a zigzag
    k.hit('metal', () => {
      k.steel(css, 0.15 + dmg);
      for (let i = 0; i <= nb; i++) {
        const z = clamp(-L / 2 + (i / nb) * L, -L / 2 + 0.3, L / 2 - 0.3), M = Math.max(10, Math.round(N * 0.8));
        for (let j = 0; j < M; j++) {
          const a = pt(j / M, R - 0.12), b = pt((j + 1) / M, R - 0.12), c = pt(j / M, R - 0.7), d = pt((j + 1) / M, R - 0.7), m = pt((j + 0.5) / M, R - 0.7);
          k.beam([a[0], a[1], z], [b[0], b[1], z], 0.09, 0.09, { caps: false }); k.beam([c[0], c[1], z], [d[0], d[1], z], 0.09, 0.09, { caps: false });
          k.hit(null, () => { k.beam([a[0], a[1], z], [m[0], m[1], z], 0.045, 0.045, { caps: false }); k.beam([m[0], m[1], z], [b[0], b[1], z], 0.045, 0.045, { caps: false }); });
        }
      }
      for (let j = 0; j <= N; j++) { const a = pt(j / N, R - 0.06); k.box(a[0], a[1], 0, 0.06, 0.06, L - 0.2, { skip: '-z+z' }); }
    });
    const ns = Math.round(L / 2.5), sl = L / ns, seg = (2 * a1 * R) / N, hs = Array.from({ length: Math.round(dmg * 10) }, () => [k.r(0.2, 0.8), k.r(-0.4, 0.4) * L] as P2);
    for (let j = 0; j < N; j++) for (let i = 0; i < ns; i++) {
      const t = (j + 0.5) / N, z = -L / 2 + (i + 0.5) * sl, a = lerp(-a1, a1, t);
      if (hs.some((q) => Math.hypot((q[0] - t) * a1 * 2 * R, q[1] - z) < 1.9) || k.chance(dmg * 0.03)) continue;
      const q = pt(t, R), light = Math.abs(t - 0.5) > 0.12 && Math.abs(t - 0.5) < 0.12 + 1.1 / N && i % 3 === 1;
      k.at(q[0], q[1], z, () => {
        if (light) k.hit('glass', () => k.use(k.s.glass, [0.95, 1, 0.92]).quad([-sl / 2, -seg / 2, 0], [sl / 2, -seg / 2, 0], [sl / 2, seg / 2, 0], [-sl / 2, seg / 2, 0], { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }));
        else k.hit('metal', () => corr(k, k.r(0.86, 1)).poly(rect(-sl / 2 - 0.03, -seg / 2 - 0.05, sl / 2 + 0.03, seg / 2 + 0.05), [], 0.03, { z: (i % 2) * 0.006 + (j % 2) * 0.004 }));
      }, 90, a / DEG - 90);
    }
    for (const q of hs) { const c = pt(q[0], R); k.at(c[0], c[1], q[1], () => k.opening(0, 0, 0, 2.6, 2.6), 90, lerp(-a1, a1, q[0]) / DEG - 90); }
    // Ends: gable cladding above tall sliding doors
    const dw = W * 0.74, dh = Math.min(stem + rise - 2.2, W * 0.27 + 1), yAt = (x: number) => cy + Math.sqrt(Math.max(0, R * R - x * x));
    for (const s of [1, -1] as const) k.at(0, 0, s * (L / 2 - 0.05), () => {
      const m = Math.round(W / 1.05), cw = W / m;
      k.hit('metal', () => {
        for (let i = 0; i < m; i++) { const a = -x1 + i * cw, b = a + cw, c = (a + b) / 2, y0 = Math.abs(c) < dw / 2 ? dh : 0; corr(k, k.r(0.88, 1)).at(0, 0, (i % 2) * 0.006, () => k.poly([[a - 0.02, y0], [b + 0.02, y0], [b + 0.02, Math.max(y0 + 0.1, yAt(b))], [a - 0.02, Math.max(y0 + 0.1, yAt(a))]], [], 0.03)); }
        k.steel(css, 0.2 + dmg).box(0, dh + 0.15, 0.18, W * 0.98, 0.3, 0.4, { bevel: 0.02 });
        for (const q of [-1, 1]) k.ibeam([q * dw / 2, G, -0.15], [q * dw / 2, yAt(dw / 2) - 0.2, -0.15], 0.3, 0.2, [1, 0, 0]);
        const leaves = 6, lw = dw / leaves, gap = op * dw / 2;
        for (let i = 0; i < leaves; i++) {
          const side = i < leaves / 2 ? -1 : 1, idx = side < 0 ? leaves / 2 - 1 - i : i - leaves / 2;
          const x = side * Math.min(dw / 2 - lw / 2, idx * lw + lw / 2 + gap * (1 - idx / leaves * 1.1));
          k.at(x, G + (dh - G) / 2, 0.08 + (idx % 3) * 0.13, () => {
            k.steel('#3f6276', 0.2 + dmg).box(0, 0, 0, lw, dh - G - 0.1, 0.07, { bevel: 0.01 });
            for (const q of [-0.5, 0.5]) k.box(q * (lw - 0.14), 0, 0.055, 0.14, dh - G - 0.1, 0.05); for (const y of [-0.49, -0.16, 0.16, 0.49]) k.box(0, y * (dh - 0.4), 0.055, lw, 0.14, 0.05);
            k.hit(null, () => { k.use(k.s.glass); k.quad([-lw * 0.3, dh * 0.19, 0.04], [lw * 0.3, dh * 0.19, 0.04], [lw * 0.3, dh * 0.31, 0.04], [-lw * 0.3, dh * 0.31, 0.04], { uv: [[0, 0], [1, 0], [1, 0.6], [0, 0.6]] }); });
            streaks(k, -lw / 2, lw / 2, dh / 2 - 0.3, 2.2, { z: 0.085, density: 0.5, rust: true, alpha: 0.6 });
          });
        }
      });
      k.opening(0, G + (dh - G) / 2, 0.2, Math.max(1.4, op * dw * 0.95), dh - G);
      k.detail(140, () => k.decal('n1', 0, dh + 1.6, 1.8, 1.8, { z: 0.03, tint: '#1b2a38' }));
    }, s > 0 ? 0 : 180);
    for (let i = 0; i < nb; i++) for (const q of [-0.22, 0.22]) highbay(k, q * W, yAt(q * W) - 0.8, -L / 2 + (i + 0.5) * L / nb, 0.35, on, '#eaf0ff', 2);
    k.detail(150, () => { k.floor('line', 0, G, 0, L, 0.18, 90, 0.8, '#d9a93a'); for (const s of [-1, 1]) k.floor('line', s * W * 0.36, G, 0, L, 0.12, 90, 0.7); for (let i = 0; i < 10; i++) k.floor(k.pick(['stain0', 'tyre']), k.r(-x1 + 2, x1 - 2), G, k.r(-L / 2, L / 2), k.r(1.5, 4), k.r(1, 2.4), k.r(0, 360), 0.45); });
    k.model('metal_tool_chest', x1 - 1.6, G, L * 0.2, -90, 1, { far: 70 }); k.model('Barrel_02', x1 - 1.6, G, L * 0.26, 20, 1, { far: 90 }); k.model('Barrel_02', x1 - 2.2, G, L * 0.28, 80, 1, { far: 90 });
  },
});

const cabin = prefab({
  id: 'site_cabin', en: 'Site cabin', tr: 'Şantiye konteyneri', cat: 'industrial', tags: ['construction'],
  params: [num('levels', 'Levels', 'Kat', 2, 1, 3), num('count', 'Side by side', 'Yan yana', 2, 1, 5), color('color', 'Colour', 'Renk', '#d8dad4'), wear(0.1), bool('lights', 'Lights', 'Işıklar', true), seed(1)],
  build(k, p) {
    const nl = p.n('levels'), nc = p.n('count'), css = p.s('color'), w = p.n('wear'), Lx = 6.05, D = 2.44, H = 2.6;
    k.solid = 'metal';
    for (let l = 0; l < nl; l++) for (let c = 0; c < nc; c++) k.at(0, 0.25 + l * (H + 0.06), (c - (nc - 1) / 2) * (D + 0.05), () => {
      const door = -1.9;
      k.steel('#3c5870', w + 0.05);
      for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(x * (Lx / 2 - 0.08), H / 2, z * (D / 2 - 0.08), 0.16, H, 0.16, { bevel: 0.015 });
      for (const y of [0.09, H - 0.09]) { for (const z of [-1, 1]) k.box(0, y, z * (D / 2 - 0.05), Lx - 0.3, 0.18, 0.1, { bevel: 0.012 }); for (const x of [-1, 1]) k.box(x * (Lx / 2 - 0.05), y, 0, 0.1, 0.18, D - 0.3, { bevel: 0.012 }); }
      k.steel(css, w).box(0, H - 0.02, 0, Lx - 0.1, 0.05, D - 0.1); k.steel('#6a6560', 0.3).box(0, 0.2, 0, Lx - 0.2, 0.05, D - 0.2);
      // Profiled wall panels
      const wall = (len: number, holes: P2[][]) => { k.steel(css, w).poly(rect(-len / 2, 0.17, len / 2, H - 0.17), holes, 0.05); k.detail(60, () => { k.steel(css, w); for (let x = -len / 2 + 0.2; x < len / 2; x += 0.24) { if (holes.some((q) => x > q[0][0] - 0.05 && x < q[1][0] + 0.05)) continue; k.box(x, H / 2, 0.03, 0.05, H - 0.4, 0.018, { skip: '-z-y+y' }); } }); };
      const end = (window: boolean) => { const q = window ? rect(-0.6, 1.0, 0.6, 2.1) : null; wall(D - 0.3, q ? [q] : []); if (q) glazing(k, -0.6, 1.0, 1.2, 1.1, 2, 1, { broken: 0, css: '#e8e8e4', wear: 0.1, bar: 0.05, glass: [0.2, 0.24, 0.25] }); footing(k, -1.1, 1.1, 0.17, 0.3, { z: 0.03, moss: 0.2, alpha: 0.6 }); };
      k.at(Lx / 2 - 0.06, 0, 0, () => end(true), 90); k.at(-Lx / 2 + 0.06, 0, 0, () => end(false), -90);
      if (c === nc - 1) k.at(0, 0, D / 2 - 0.05, () => {
        wall(Lx - 0.3, [rect(0.1, 1.0, 1.3, 2.1), rect(1.6, 1.0, 2.7, 2.1), rect(door - 0.45, 0.2, door + 0.45, 2.2)]);
        glazing(k, 0.1, 1, 1.2, 1.1, 2, 1, { broken: 0, css: '#e8e8e4', wear: 0.1, bar: 0.05, glass: [0.2, 0.24, 0.25] }); glazing(k, 1.6, 1, 1.1, 1.1, 2, 1, { broken: 0, css: '#e8e8e4', wear: 0.1, bar: 0.05, glass: [0.2, 0.24, 0.25] });
        k.steel('#e6e6e0', w).box(door, 1.2, 0, 0.9, 2, 0.05, { bevel: 0.01 }); k.steel('#33373a', 0.1).box(door + 0.36, 1.15, 0.05, 0.12, 0.03, 0.05);
        sign(k, 'helmet', door, 1.75, 0.3, 0.03); streaks(k, -Lx / 2 + 0.2, Lx / 2 - 0.2, H - 0.18, 1.2, { z: 0.045, density: 0.4, alpha: 0.6 }); footing(k, -Lx / 2 + 0.2, Lx / 2 - 0.2, 0.17, 0.3, { z: 0.045, moss: 0.15, alpha: 0.6 });
        if (p.b('lights')) { k.use(k.s.lamp(WARM, 8)).hit(null, () => k.box(door, 2.36, 0.09, 0.3, 0.12, 0.1, { bevel: 0.02 })); k.light({ type: 'point', pos: [door, 2.25, 0.4], color: WARM, intensity: 0.7, range: 8 }); }
      });
      if (c === 0) k.at(0, 0, -D / 2 + 0.05, () => { wall(Lx - 0.3, [rect(-0.6, 1.0, 0.6, 2.1)]); glazing(k, -0.6, 1.0, 1.2, 1.1, 2, 1, { broken: 0, css: '#e8e8e4', wear: 0.1, bar: 0.05, glass: [0.2, 0.24, 0.25] }); }, 180);
    });
    k.hit('concrete', () => { conc(k, 0.85); for (let c = 0; c < nc; c++) for (const x of [-2.6, 0, 2.6]) k.box(x, 0.125, (c - (nc - 1) / 2) * (D + 0.05), 0.4, 0.25, 2.2, { bevel: 0.01 }); });
    const front = nc * (D + 0.05) / 2;
    k.metal('#9ea4a6', 0.12).box(-1.9, 0.14, front + 0.35, 1, 0.04, 0.6); k.box(-1.9, 0.3, front + 0.12, 1, 0.04, 0.3);
    for (let l = 1; l < nl; l++) {
      const y = 0.25 + l * (H + 0.06) + 0.15;
      catwalk(k, [-Lx / 2, y, front + 0.55], [Lx / 2, y, front + 0.55], 1, { rails: 'none', css: '#7d8587', wear: w });
      railing(k, [[-Lx / 2 + 1, y, front + 1.05], [Lx / 2, y, front + 1.05], [Lx / 2, y, front + 0.05]], { css: '#c9ccc8', wear: w });
      steelStair(k, [Lx / 2 + (l % 2 ? 0 : -6) + (l === 1 ? 0.2 : 0), y - H - 0.06 - (l === 1 ? 0.35 : 0), front + 1.55], [-Lx / 2 + (l % 2 ? 1.1 : 5), y, front + 1.55], 0.85, { css: '#7d8587', wear: w });
      k.steel('#7d8587', w).box(-Lx / 2 + 0.5, y - 0.03, front + 1.5, 1, 0.05, 0.95); railing(k, [[-Lx / 2, y, front + 0.05], [-Lx / 2, y, front + 1.98], [-Lx / 2 + 1, y, front + 1.98]], { css: '#c9ccc8', wear: w });
      k.steel('#7d8587', w);
      for (const x of [-Lx / 2 + 0.05, Lx / 2 - 0.05]) k.post(x, 0, front + 1.02, 0.08, y, 0.08);
    }
  },
});

const power = prefab({
  id: 'power_station', en: 'Power station', tr: 'Termik santral', cat: 'industrial', tags: ['building', 'large'],
  params: [num('units', 'Units', 'Ünite sayısı', 2, 1, 4), num('height', 'Boiler house height (m)', 'Kazan dairesi yüksekliği (m)', 42, 26, 70), num('stack', 'Stack height (m)', 'Baca yüksekliği (m)', 80, 40, 160, 5), broken(0.3), bool('lights', 'Lights', 'Işıklar', false), seed(1)],
  tex: [...TEX.brick, ...TEX.floor, ...TEX.conc, ...TEX.corr, ...TEX.corrRust, ...TEX.roofing, ...TEX.gravel, ...TEX.red],
  build(k, p) {
    const nu = p.n('units'), HB = p.n('height'), HS = p.n('stack'), dmg = p.n('broken'), on = p.b('lights');
    const U = 24, L = nu * U, WT = 22, HT = Math.min(22, HB * 0.55), WB = 20, G = 0.12, t = 0.5;
    const zt = WB / 2 + 0.5; // turbine hall in front (+z), boiler house behind
    k.solid = 'concrete';
    slab(k, plan(-L / 2 - 1, -WB / 2 - 10, L / 2 + 1, zt + WT + 1), [], G, 0.4, (q) => concFloor(q, 0.75), (q) => conc(q, 0.85));
    const css = '#5d6b66', sw = 0.4 + dmg * 0.4;
    // ── turbine hall: brick piers with full height glazing between them
    const nb = nu * 4, B = L / nb, cz = zt + WT / 2;
    k.at(0, 0, zt + WT - t / 2, () => {
      for (let i = 0; i < nb; i++) {
        const c = -L / 2 + (i + 0.5) * B, w = B * 0.5, door = i % 4 === 2;
        k.hit('brick', () => { redBrick(k, k.r(0.75, 0.86)); k.poly(rect(c - B / 2, 0, c + B / 2, HT + 1.4), [door ? rect(c - w / 2 - 0.4, G, c + w / 2 + 0.4, 5) : rect(c - w / 2, 1.6, c + w / 2, 5), archRect(c - w / 2, 6, c + w / 2, HT - 2.4, 0.9)], t); k.shade(0.72).box(c - B / 2, (HT + 1.4) / 2, t / 2 + 0.15, B * 0.24, HT + 1.4, 0.32, { align: true, skip: '-z-y' }); });
        glazing(k, c - w / 2, 6, w, HT - 7.6, 4, Math.round((HT - 7.6) / 1.1), { broken: 0.08 + dmg * 0.7, css: '#5f6b66', far: 200 });
        if (!door) glazing(k, c - w / 2, 1.6, w, 3.4, 4, 3, { broken: 0.1 + dmg * 0.7, css: '#5f6b66', far: 200 }); else k.opening(c, 2.6, 0, w + 0.8, 4.8);
        k.hit('concrete', () => conc(k, 0.9).box(c, 5.5, t / 2 + 0.05, w + 0.7, 0.5, 0.3, { bevel: 0.02 }));
        streaks(k, c - w / 2, c + w / 2, 5.3, 1.8, { z: t / 2, density: 0.8 }); streaks(k, c - B / 2, c + B / 2, HT + 1.2, 3, { z: t / 2 + 0.31, density: 0.35 });
      }
      k.hit('concrete', () => { conc(k, 0.92); k.box(0, HT + 1.5, 0.1, L + 0.8, 0.35, 1.1, { bevel: 0.04 }); k.box(0, HT - 0.4, t / 2 + 0.2, L + 0.6, 0.4, 0.5, { bevel: 0.04 }); });
      footing(k, -L / 2, L / 2, 0, 1.2, { z: t / 2, moss: 0.6 });
    });
    for (const s of [1, -1] as const) k.at(s * (L / 2 - t / 2), 0, cz, () => {
      const w = WT / 2;
      k.hit('brick', () => { redBrick(k, 0.8); k.poly(rect(-w, 0, w, HT + 1.4), [rect(-3, G, 3, 6.5), archRect(-2.4, 8, 2.4, HT - 2, 0.9), archRect(-w + 1.6, 3, -w + 4.4, HT - 4, 0.8), archRect(w - 4.4, 3, w - 1.6, HT - 4, 0.8)], t); });
      for (const c of [-w + 3, w - 3]) glazing(k, c - 1.4, 3, 2.8, HT - 6.3, 4, 8, { broken: 0.1 + dmg * 0.7, far: 200 });
      k.hit('concrete', () => { conc(k, 0.9).box(0, 6.8, 0.05, 7, 0.6, t + 0.1, { bevel: 0.03 }); k.box(0, HT + 1.5, 0.1, WT + 0.6, 0.35, 1, { bevel: 0.04 }); });
      k.opening(0, 3.3, 0, 6, 6.3); k.opening(0, (8 + HT - 1.5) / 2, 0, 4.6, HT - 10);
      streaks(k, -w, w, HT + 1.3, 3.5, { z: t / 2, density: 0.5 }); footing(k, -w, w, 0, 1.2, { z: t / 2 });
      if (k.chance(0.7)) graffiti(k, -w + 5.2, 1.6, 4, { z: t / 2, big: true });
    }, s > 0 ? 90 : -90);
    k.hit('metal', () => {
      for (let i = 0; i <= nb; i++) { const x = clamp(-L / 2 + i * B, -L / 2 + 0.8, L / 2 - 0.8); k.steel(css, sw); planeTruss(k, [x, HT - 1.8, zt + 0.3], [x, HT - 1.8, zt + WT - 0.7], 1.6, 10, 0.16, 0.09, 'pratt', { rise: 0.6 }); for (const z of [zt + 0.7, zt + WT - 1]) k.ibeam([x, G, z], [x, HT - 0.2, z], 0.5, 0.3, [0, 0, 1], 0.025); }
      for (const z of [zt + 1.5, zt + WT - 1.8]) k.steel(css, sw).ibeam([-L / 2 + 0.6, HT - 4.6, z], [L / 2 - 0.6, HT - 4.6, z], 0.8, 0.35, undefined, 0.025);
    });
    const roofHoles: P2[][] = [];
    for (let i = 0; i < Math.round(dmg * nu * 4); i++) roofHoles.push(jagged(k, -L / 2 + 4 + (i + 0.5) * (L - 8) / Math.round(dmg * nu * 4), cz + k.r(-5, 5), k.r(1.6, 2.6), k.r(1.4, 2.2), 14, 0.3));
    slab(k, plan(-L / 2, zt, L / 2, zt + WT), roofHoles, HT + 0.62, 0.16, (q) => roofing(q, 0.9), (q) => conc(q, 0.8));
    for (const h of roofHoles) k.opening(h.reduce((a, q) => a + q[0], 0) / h.length, HT + 0.6, h.reduce((a, q) => a + q[1], 0) / h.length, 2.6, 2.4, 0, -90);
    k.at(-L * 0.22, HT - 4.1, cz - 0.15, () => bridgeCrane(k, 0, 0, WT - 3.3, { trolley: 0.4, hook: 6, wear: 0.45 }), 90);
    // Turbine foundations
    for (let u = 0; u < nu; u++) { const x = -L / 2 + (u + 0.5) * U; conc(k, 0.85); for (const dx of [-4.5, 0, 4.5]) for (const dz of [-2.2, 2.2]) k.post(x + dx, G, cz + dz, 1.1, 4.3, 1.1, { bevel: 0.05 }); k.box(x, 4.7, cz, 11.5, 0.8, 6.4, { bevel: 0.05 }); railing(k, [[x - 5.6, 5.1, cz - 3.1], [x + 5.6, 5.1, cz - 3.1], [x + 5.6, 5.1, cz + 3.1], [x - 5.6, 5.1, cz + 3.1], [x - 5.6, 5.1, cz - 3.1]], { css: '#8c8f55', wear: sw });
      k.hit('metal', () => { k.steel('#6f8379', sw * 0.8); k.cyl([x - 4.8, 6, cz], [x + 0.4, 6, cz], 1.25, 1.55, 20, { caps: true }); k.cyl([x + 1.2, 6, cz], [x + 4.8, 6, cz], 1.05, 1.05, 20, { caps: true }); for (const q of [-3.4, -1.6, 0.2]) k.cyl([x + q - 0.06, 6, cz], [x + q + 0.06, 6, cz], 1.72, 1.72, 20, { caps: true }); }); pipe(k, [[x - 2.6, 7.2, cz], [x - 2.6, 9.6, cz], [x - 2.6, 9.6, zt + 0.2]], 0.35, { clad: true, flange: 1 }); }

    // ── boiler house: steel skeleton, cladding torn open so that the inside can be flown
    const lv = Math.round(HB / 7), lh = HB / lv, nx = nu * 3, bx = L / nx, zb = WB / 2;
    k.hit('metal', () => {
      k.steel('#6b5a4e', sw + 0.15);
      for (let i = 0; i <= nx; i++) for (const z of [-zb, 0, zb]) k.ibeam([-L / 2 + i * bx, G, z], [-L / 2 + i * bx, HB, z], 0.6, 0.45, [1, 0, 0], 0.035);
      for (let l = 1; l <= lv; l++) { const y = l * lh; for (const z of [-zb, 0, zb]) k.ibeam([-L / 2, y - 0.3, z], [L / 2, y - 0.3, z], 0.55, 0.25, undefined, 0.025); for (let i = 0; i <= nx; i++) k.ibeam([-L / 2 + i * bx, y - 0.3, -zb], [-L / 2 + i * bx, y - 0.3, zb], 0.55, 0.25, undefined, 0.025); }
      for (const s of [-1, 1]) for (let l = 0; l < lv; l += 2) { k.beam([s * L / 2, l * lh, -zb], [s * L / 2, (l + 1) * lh, 0], 0.18); k.beam([s * L / 2, (l + 1) * lh, 0], [s * L / 2, l * lh, zb], 0.18); }
    });
    sides(k, L + 0.5, WB + 0.5, (len) => {
      const m = Math.round(len / 4), pw = len / m;
      for (let l = 0; l < lv; l++) {
        for (let i = 0; i < m; i++) {
          if (l === 0 && i % 2 === 0) continue;
          if (k.chance(0.06 + dmg * 0.42)) { if (k.chance(0.3)) k.opening(-len / 2 + (i + 0.5) * pw, (l + 0.5) * lh, 0, pw - 0.6, lh - 1); continue; }
          const y0 = l * lh, band = l % 3 === 2;
          if (band) glazing(k, -len / 2 + i * pw + 0.1, y0 + 0.4, pw - 0.2, lh - 0.9, 4, 5, { broken: 0.15 + dmg * 0.6, far: 220 });
          else { sheets(k, -len / 2 + i * pw, y0, pw, lh, { sw: 1.33, sh: lh, missing: dmg * 0.08, loose: 0.04, surface: (q) => (q.chance(0.35) ? corrRust(q, 0.95) : corr(q, 0.92)) }); if (k.chance(0.6)) streaks(k, -len / 2 + i * pw, -len / 2 + (i + 1) * pw, y0 + lh, lh * 0.7, { rust: true, z: 0.05, density: 0.8 }); }
        }
      }
    });
    // Floors of grating around the boilers, boilers hang from the top
    for (let l = 1; l < lv; l++) { const y = l * lh; k.hit('metal', () => { for (let u = 0; u < nu; u++) { const x = -L / 2 + (u + 0.5) * U; catwalk(k, [x - U / 2 + 1, y + 0.05, zb - 1.3], [x + U / 2 - 1, y + 0.05, zb - 1.3], 2, { rails: 'right', wear: sw }); catwalk(k, [x - U / 2 + 1.2, y + 0.05, -zb + 1.3], [x - U / 2 + 1.2, y + 0.05, zb - 2.3], 1.8, { rails: 'right', wear: sw }); if (l < lv - 1) steelStair(k, [x - U / 2 + 2.4, y + 0.05, -zb + 2.6 + (l % 2) * 9], [x - U / 2 + 2.4, y + lh + 0.05, -zb + 2.6 + ((l + 1) % 2) * 9], 0.8, { wear: sw }); } }); }
    for (let u = 0; u < nu; u++) {
      const x = -L / 2 + (u + 0.5) * U + 1.5, y0 = lh * 1.2, y1 = HB - 2.5;
      k.hit('metal', () => {
        k.steel('#77706a', sw).box(x, (y0 + y1) / 2 + 2, 0, 11, y1 - y0 - 4, 9.5, { bevel: 0.08 });
        k.at(x, y0 + 4, 0, () => { k.cyl([0, -4, 0], [0, 0, 0], 1.2, 5.6, 4, {}); }, 45);
        k.detail(200, () => { for (let y = y0 + 6; y < y1; y += 2.4) { k.steel('#5d554f', sw); k.box(x, y, 0, 11.3, 0.3, 9.8, { skip: '+y-y' }); } }, true);
      });
      pipe(k, [[x + 7.2, G, 3], [x + 7.2, HB - 5, 3], [x + 4, HB - 5, 3]], 0.5, { clad: true, flange: 2, seg: 14 });
      pipe(k, [[x + 7.2, G + 3, -3], [x + 7.2, HB * 0.7, -3], [x + 4, HB * 0.7, -3]], 0.32, { css: '#8a4b34', wear: sw, flange: 4 });
      // Flue to the stack behind the building
      k.hit('metal', () => { k.steel('#8b7c6d', sw + 0.1); k.box(x, HB * 0.62, -zb - 2.5, 4.2, 5, 6, { bevel: 0.06 }); k.box(x, HB * 0.34, -zb - 6, 4.2, HB * 0.58, 4.2, { bevel: 0.06 }); });
      k.at(x, 0, -zb - 6, () => stackPipe(k, HB * 0.6, HS, 2.4, 1.9, true, sw), 0);
    }
    slab(k, plan(-L / 2 - 0.3, -zb - 0.3, L / 2 + 0.3, zb + 0.3), [], HB + 0.2, 0.2, (q) => roofing(q, 0.9), (q) => conc(q, 0.8));
    railing(k, [[-L / 2, HB + 0.2, -zb], [L / 2, HB + 0.2, -zb], [L / 2, HB + 0.2, zb], [-L / 2, HB + 0.2, zb], [-L / 2, HB + 0.2, -zb]], { css: '#8c8f55', wear: sw, every: 2.5, far: 200 });
    if (on) { for (let i = 1; i < nb; i += 2) highbay(k, -L / 2 + i * B, HT - 1.9, cz, 0.7, true, SODIUM, 3); for (let l = 1; l < lv; l += 2) for (let u = 0; u < nu; u++) k.light({ type: 'point', pos: [-L / 2 + (u + 0.2) * U, l * lh + 3, zb - 2], color: SODIUM, intensity: 2, range: 16 }); }
    k.detail(150, () => { for (let i = 0; i < nu * 8; i++) k.floor('stain0', k.r(-L / 2 + 2, L / 2 - 2), G, k.r(-zb + 1, zt + WT - 2), k.r(2, 5), k.r(2, 4), k.r(0, 360), 0.7); });
    for (let i = 0; i < nu * 3; i++) puddle(k, k.r(-L / 2 + 3, L / 2 - 3), G, k.r(zt + 2, zt + WT - 3), k.r(2, 5), k.r(1.5, 3.5));
    for (let i = 0; i < Math.round(dmg * nu * 4); i++) rubble(k, k.r(-L / 2 + 3, L / 2 - 3), G, k.r(-zb + 2, zt + 4), k.r(1.2, 2.4), k.r(0.4, 0.9), { n: 30 });
    ladder(k, L / 2 - 2, 0.2, HB, zb + 0.75, { cage: true, far: 160 });
  },
});
/** Steel stack from y0 to y1 with bands, platforms and warning colours. */
export function stackPipe(k: Kit, y0: number, y1: number, r0: number, r1: number, bands: boolean, w: number): void {
  k.hit('metal', () => {
    const n = Math.max(5, Math.round((y1 - y0) / 6));
    for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + 1) / n, red = bands && b > 0.55 && Math.floor((1 - a) * n) % 2 === 0;
      k.steel(red ? '#a8382c' : bands && b > 0.55 ? '#d8d5cb' : '#8f8a80', w * 0.8).cyl([0, lerp(y0, y1, a), 0], [0, lerp(y0, y1, b), 0], lerp(r0, r1, a), lerp(r0, r1, b), 24);
      k.steel('#6f665d', w).cyl([0, lerp(y0, y1, b) - 0.08, 0], [0, lerp(y0, y1, b) + 0.08, 0], lerp(r0, r1, b) + 0.07, lerp(r0, r1, b) + 0.07, 24, { caps: true });
    }
    k.hit(null, () => k.matte('#191715', 0.3).cyl([0, y1 - 6, 0], [0, y1 + 0.09, 0], r1 - 0.06, r1 - 0.06, 24, { inside: true }));
    for (const f of [0.55, 0.93]) platform(k, lerp(y0, y1, f), lerp(r0, r1, f), w);
    k.at(0, 0, lerp(r0, r1, 0.5) + 0.22, () => ladder(k, 0, y0, y1 - 1, 0, { cage: true, far: 180 }));
  });
}
/** Ring platform with railing around a stack or tank of radius r. */
export function platform(k: Kit, y: number, r: number, w: number, o: { width?: number; css?: string; seg?: number } = {}): void {
  const n = o.seg ?? 12, R = r + (o.width ?? 1);
  k.hit(null, () => {
    k.use(k.s.grating);
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832; k.quad([Math.cos(b) * r, y, Math.sin(b) * r], [Math.cos(b) * R, y, Math.sin(b) * R], [Math.cos(a) * R, y, Math.sin(a) * R], [Math.cos(a) * r, y, Math.sin(a) * r], { align: true }); }
    k.steel(o.css ?? '#6a7072', w);
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832; k.beam([Math.cos(a) * R, y - 0.1, Math.sin(a) * R], [Math.cos(b) * R, y - 0.1, Math.sin(b) * R], 0.05, 0.18, { up: [0, 1, 0] }); k.beam([Math.cos(a) * r, y - 0.8, Math.sin(a) * r], [Math.cos(a) * R, y - 0.1, Math.sin(a) * R], 0.06); }
  });
  k.ccyl([0, y - 0.16, 0], [0, y, 0], R, R, n, 'metal');
  railing(k, Array.from({ length: n + 1 }, (_, i): P3 => [Math.cos((i / n) * 6.2832) * R, y, Math.sin((i / n) * 6.2832) * R]), { css: o.css, wear: w, every: 1.3, far: 160 });
}

export const halls = [hall, warehouse, hangar, cabin, power];
