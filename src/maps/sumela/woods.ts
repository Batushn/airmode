// Woods, ferns and stones of the valley, set by rule: nothing in the water, on the path, on the monastery, in a line of flight or between the viewing deck and the facade.
import type { ObjectDef, PrefabParams, Vec3 } from '../../core/types';
import { CAMP, clamp, DECK, face, face2, face3, fbm, foot, footing, ground, has2, has3, hash, HOUSE, ledge, LEDGE_NORTH, LEDGE_SOUTH, lerp, LOOKOUT, MEADOW, noise, recess, rim, SHOULDER, stream, toBrook, toWay, upland, wide } from './plan';
import { belowLedge, onCliff } from './rock';

const r2 = (v: number): number => Math.round(v * 100) / 100;
/** Ground including the roof of rock over the ledge. */
export function top(x: number, z: number): number { const d = face(z) - x; return d > 0 && d < Math.max(18, recess(z) + 11) && z > -238 && z < 224 ? upland(x, z) : ground(x, z); }

/** How high something may grow here: 0 = nothing. `reach` = half its width. */
function room(x: number, z: number, reach: number, lines: readonly (readonly Vec3[])[], view = true): number {
  const a = Math.abs(x - stream(z)) - wide(z); if (a < reach * 0.6 + 1.2 || toWay(x, z) < reach * 0.55 + 1.4 || toBrook(x, z) < reach * 0.4 + 1.6) return 0;
  if (Math.hypot((x - MEADOW.x) / 1.25, z - MEADOW.z) < MEADOW.r - 5 + reach * 0.5 && x < stream(z)) return 0;
  if (Math.hypot(x - DECK[0] + 5, z - DECK[1] - 5) < 13 + reach || Math.hypot(x - HOUSE[0], z - HOUSE[1]) < 14 + reach * 0.6) return 0;
  if (Math.hypot(x - CAMP[0], z - CAMP[1]) < 9 + reach) return 0;
  if (Math.hypot(x - LOOKOUT[0], z - LOOKOUT[1]) < 8 + reach) return 0;
  const d = face(z) - x; if (z < 226 && z > -240 && d > -3 - reach * 0.5 && d < 2 + reach * 0.4 && rim(z) - foot(z) > 6) return 0;
  if (z > LEDGE_NORTH - 4 && z < LEDGE_SOUTH + 4 && d > (view ? -8 : -3.5) && d < 3 + reach * 0.4) return 0;
  if (has2(z) > 0.15 && x > face2(z) - 4 - reach * 0.4 && x < face2(z) + 4 + reach * 0.5) return 0;
  if (has3(z) > 0.15 && Math.abs(x - face3(z)) < 4 + reach * 0.5) return 0;
  const y = top(x, z); let h = 40;
  // Free view from the deck to the whole front
  const ux = x - DECK[0], uz = z - DECK[1], t = ux / (-92 - DECK[0]);
  if (view && t > 0.02 && t < 1) { const at = DECK[1] + uz / t; if (at > -62 - 9 / t && at < 118 + 6 / t) h = lerp(SHOULDER.y + 1.6, at > 48 ? 158 : 150, t) - y - 1; }
  for (const l of lines) for (let i = 0; i + 1 < l.length; i++) {
    const [ax, ay, az] = l[i]!, [bx, by, bz] = l[i + 1]!, k = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)), q = Math.hypot(x - lerp(ax, bx, k), z - lerp(az, bz, k));
    if (q < reach + 4.5) h = Math.min(h, lerp(ay, by, k) - y - 4);
  }
  return h;
}

export function woods(lines: readonly (readonly Vec3[])[]): ObjectDef[] {
  const out: ObjectDef[] = [], cells = new Map<string, [number, number, number][]>(), C = 12;
  const near = (x: number, z: number, r: number): boolean => { const i = Math.floor(x / C), j = Math.floor(z / C); for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) for (const [px, pz, pr] of cells.get(`${i + a},${j + b}`) ?? []) if (Math.hypot(px - x, pz - z) < (r + pr) / 2) return true; return false; };
  const keep = (x: number, z: number, r: number): void => { const k = `${Math.floor(x / C)},${Math.floor(z / C)}`; cells.set(k, [...(cells.get(k) ?? []), [x, z, r]]); };
  const add = (id: string, prefab: string, x: number, y: number, z: number, yaw: number, params: PrefabParams, scale = 1): void => { out.push({ id, prefab, pos: [r2(x), r2(y), r2(z)], rot: [0, r2(yaw), 0], params, ...(scale === 1 ? {} : { scale: r2(scale) }) }); };
  const rnd = (n: number, k: number): number => hash(n * 3 + 11, k * 7 + 5);
  // Single trees where a drone comes close
  let n = 0;
  for (let i = 0; i < 16000 && n < 1060; i++) {
    const x = lerp(-150, 175, rnd(i, 1)), z = lerp(-215, 235, rnd(i, 2)), q = rnd(i, 3), leaf = noise(x / 34 + 5, z / 34) + (q - 0.5) * 0.5 > 0.63; if (x < face(z) - 30 || near(x, z, 5.6)) continue;
    const y = top(x, z), steep = Math.hypot(top(x + 1.5, z) - top(x - 1.5, z), top(x, z + 1.5) - top(x, z - 1.5)) / 3; if (steep > (leaf ? 1.15 : 1.5) || y > 330) continue;
    const h = room(x, z, 3.2, lines); if (h < 4.5) continue;
    const s = 0.8 + 0.5 * rnd(i, 4), sink = -0.25 - Math.min(1.5, steep * 0.85);
    if (h < 9) add(`t${n++}`, 'tree_spruce', x, y - 0.1 - steep * 0.3, z, q * 360, { variant: 1 + (i % 3), height: 8 }, h / 9.6);
    else if (h < 13) { if (leaf) add(`t${n++}`, 'tree_beech', x, y + sink - 0.8, z, q * 360, { variant: 1 + (i % 3), height: 8 }, s); else add(`t${n++}`, 'tree_spruce', x, y + sink, z, q * 360, { variant: 1 + (i % 3), height: 8 }, s); }
    else if (leaf) { const H = h > 25 ? 17 : 12; add(`t${n++}`, 'tree_beech', x, y + sink - H * 0.07, z, q * 360, { variant: 1 + (i % 3), height: H }, s); }
    else { const H = h > 34 ? 24 : h > 24 ? 18 : 12; add(`t${n++}`, 'tree_spruce', x, y + sink, z, q * 360, { variant: 1 + (i % 3), height: H }, s); }
    keep(x, z, 5.6);
  }
  // Groups of four everywhere else, denser where the eye rests
  let m = 0;
  for (let i = 0; i < 26000 && m < 1010; i++) {
    const x = lerp(-505, 505, rnd(i, 11)), z = lerp(-505, 505, rnd(i, 12)), far = Math.max(Math.abs(x), Math.abs(z)); if (x > -92 && x < 175 && z > -215 && z < 235) { if (x < 140) continue; }
    const space = far < 260 ? 14 : far < 380 ? 18 : 23; if (near(x, z, space) || Math.hypot(x, z) > 570) continue;
    const y0 = top(x, z), gx = (top(x + 4, z) - top(x - 4, z)) / 8, gz = (top(x, z + 4) - top(x, z - 4)) / 8, steep = Math.hypot(gx, gz); if (steep > 1.75) continue;
    if (room(x, z, 11, lines) < 32) continue;
    const yaw = Math.atan2(gx, gz), seat = [-10, -3.5, 3.5, 10].map((k) => top(x + Math.cos(yaw) * k, z - Math.sin(yaw) * k)), y = Math.min(...seat); if (Math.max(...seat) - y > 5 || y0 - y > 5) continue;
    const q = rnd(i, 13), v = fbm(x / 90 + 3, z / 90) + (q - 0.5) * 0.3 - (y - 150) / 1500, kind = v > 0.66 ? 'beech' : v > 0.53 ? 'mixed' : 'spruce', along = (yaw * 180) / Math.PI;
    add(`g${m++}`, 'sumela_grove', x, y - steep * 1.1, z, along + (i % 2) * 180 + (q - 0.5) * 12, { kind, seed: 1 + (i % 2) }, 0.85 + 0.4 * rnd(i, 14)); keep(x, z, space);
  }
  // Undergrowth: ferns, shrubs, mossy stones, old wood along the path and the water
  const small: [string, PrefabParams, number][] = [...[1, 2, 3, 4].map((variant): [string, PrefabParams, number] => ['plant_fern', { variant }, 1.25]), ...[1, 2].map((variant): [string, PrefabParams, number] => ['bush_a', { variant }, 0.75]), ...[1, 2, 3, 4].map((variant): [string, PrefabParams, number] => ['rock_mossy', { variant, cap: 'moss' }, 1])];
  let f = 0;
  for (let i = 0; i < 9000 && f < 470; i++) {
    const x = lerp(-95, 135, rnd(i, 21)), z = lerp(-120, 200, rnd(i, 22)), w = toWay(x, z), b = toBrook(x, z), a = Math.abs(x - stream(z)) - wide(z), q = rnd(i, 23);
    if (w < 2.2 || b < 2.2 || a < 1 || (Math.hypot(x - HOUSE[0], z - HOUSE[1]) < 13) || Math.hypot(x - DECK[0] + 4, z - DECK[1] - 2) < 12 || Math.hypot(x + 6, z - 94) < 9 || x > face2(z) - 2.5 && x < face2(z) + 3 && has2(z) > 0.1 || x < face(z) + 4) continue;
    if (Math.min(w / 1.2, b, a / 1.4) > 9 && q > 0.12) continue;
    const y = ground(x, z), steep = Math.hypot(ground(x + 1, z) - ground(x - 1, z), ground(x, z + 1) - ground(x, z - 1)) / 2; if (steep > 1.5 || near(x, z, 1.2)) continue;
    const [prefab, params, s] = small[steep > 0.75 ? Math.floor(q * 977) % 6 : Math.floor(q * 977) % small.length]!; add(`u${f++}`, prefab, x, y - (prefab === 'plant_fern' ? 0.02 + steep * 0.12 : 0.12 + steep * 0.25), z, q * 720, params, s * (0.7 + 0.7 * rnd(i, 24)));
  }
  // The wood climbs up to the walls: thickets in rows along the slope, lower ones where they would hide the houses
  for (let i = 0, c = 0; i < 9000 && c < 380; i++) {
    const x = lerp(-90, i % 2 ? -66 : -12, rnd(i, 71)), z = lerp(-70, 124, rnd(i, 72)), q = rnd(i, 73), h = Math.max(room(x, z, 5, lines), Math.min(5, room(x, z, 5, lines, false))); if (h < 1.9 || near(x, z, h < 9 ? 5.2 : 6.4)) continue;
    const gx = (ground(x + 2, z) - ground(x - 2, z)) / 4, gz = (ground(x, z + 2) - ground(x, z - 2)) / 4, steep = Math.hypot(gx, gz); if (steep > 1.7) continue;
    const yaw = Math.atan2(gx, gz), seat = [-5, -2.5, 0, 2.5, 5].map((k) => ground(x + Math.cos(yaw) * k, z - Math.sin(yaw) * k)), y = Math.min(...seat); if (Math.max(...seat) - y > 2.6) continue;
    add(`k${c++}`, 'sumela_thicket', x, y - 0.1 - steep * 0.35, z, (yaw * 180) / Math.PI + (i % 2) * 180, { kind: h > 9 ? 'high' : 'low', seed: 1 + (i % 4) }, (0.85 + 0.35 * q) * clamp(h / 3.6, 0.55, 1.3)); keep(x, z, h < 9 ? 5.2 : 6.4);
  }
  // Hazel and young spruce below the walls, where tall trees would hide the houses
  for (let i = 0, c = 0; i < 4000 && c < 110; i++) {
    const x = lerp(-89, -34, rnd(i, 61)), z = lerp(-44, 100, rnd(i, 62)), q = rnd(i, 63), h = room(x, z, 1.2, lines); if (h < 2.2 || noise(x / 12, z / 12) + q * 0.35 < 0.4 || near(x, z, 3.4)) continue;
    const y = ground(x, z), steep = Math.hypot(ground(x + 1, z) - ground(x - 1, z), ground(x, z + 1) - ground(x, z - 1)) / 2; if (steep > 1.6) continue;
    const kind = c % 4; add(`h${c++}`, kind === 0 ? 'bush_a' : kind === 3 && h > 4 ? 'sapling_spruce' : 'bush_b', x, y - 0.15 - steep * 0.4, z, q * 720, kind === 3 && h > 4 ? { variant: 1 + (i % 3), height: 2.4 } : { variant: 1 + (i % 2) }, kind === 3 && h > 4 ? 1.1 + 0.6 * q : 0.9 + 0.7 * q); keep(x, z, 3.4);
  }
  // Boulders in and along the stream: larger ones force the water around them, a lane in the middle stays free
  for (let i = 0; i < 330; i++) {
    const z = -330 + i * 2.05 + (rnd(i, 31) - 0.5) * 3, side = i % 2 ? 1 : -1, w = wide(z), off = (0.42 + 0.95 * rnd(i, 32)) * w, x = stream(z) + side * off; if (Math.abs(z - 22) < 6 || Math.hypot(x - CAMP[0], z - CAMP[1]) < 5) continue;
    const big = rnd(i, 33) ** 2, kind = i % 5, y = ground(x, z);
    add(`b${i}`, kind < 3 ? 'rock_cluster' : 'rock_mossy', x, y - 0.15, z, rnd(i, 34) * 360, kind < 3 ? { variant: 1 + (i % 3), kind: 'granite', size: kind === 2 ? 1.6 : 0.9, count: kind === 2 ? 4 : 7, cap: kind === 2 ? 'moss' : 'none' } : { variant: 1 + (i % 6), cap: 'moss' }, kind < 3 ? 0.7 + 0.8 * big : 0.8 + 1.7 * big);
  }
  // Cobbles and moss on the banks
  for (let i = 0; i < 100; i++) {
    const z = -200 + i * 4.4 + rnd(i, 81) * 3, side = i % 2 ? 1 : -1, x = stream(z) + side * (wide(z) + 1.7 + 0.9 * rnd(i, 82)); if (Math.abs(z - 22) < 7 || toBrook(x, z) < 3) continue;
    add(`e${i}`, i % 3 ? 'rock_cluster' : 'rock_mossy', x, ground(x, z) - 0.2, z, rnd(i, 83) * 360, i % 3 ? { variant: 1 + (i % 3), kind: 'granite', size: 0.9, count: 7, cap: 'none' } : { variant: 1 + (i % 6), cap: 'moss' }, 1.1 + 1.1 * rnd(i, 84));
  }
  // What holds on in the great wall
  for (let i = 0, c = 0; i < 2600 && c < 215; i++) {
    const z = lerp(-225, 205, rnd(i, 41)), y = lerp(foot(z) + 6, rim(z) - 5, rnd(i, 42)); if (z > LEDGE_NORTH - 3 && z < LEDGE_SOUTH + 3 && y > 128 && y < 214 || Math.abs(z + 150) < 9) continue;
    const p = onCliff(z, y), up = onCliff(z, y + 1.4), ledgeHere = p[0] - up[0]; if (ledgeHere < 0.55) continue;
    const q = rnd(i, 43), bush = c % 3; add(`c${c++}`, bush === 0 ? 'bush_a' : bush === 1 ? 'plant_shrub_a' : 'sapling_spruce', p[0] - 0.35, y + 0.35, z, q * 360, bush === 2 ? { variant: 1 + (i % 3), height: 2.4 } : { variant: 1 + (i % 2) }, bush === 0 ? 0.6 + 0.5 * q : 1 + q);
  }
  for (let i = 0, c = 0; i < 700 && c < 85; i++) {
    const z = lerp(-42, 92, rnd(i, 51)), y = lerp(foot(z) - 1, ledge(z) - 2, rnd(i, 52) ** 1.4); if (y > footing(z) - 1.5 && z < 48) continue;
    const p = belowLedge(z, y), q = rnd(i, 53), kind = c % 3; if (noise(z / 9, 3) + q * 0.4 < 0.55) continue; add(`v${c++}`, kind === 0 ? 'bush_a' : kind === 1 ? 'bush_b' : 'plant_shrub_a', p[0] - 0.4, y - 0.4, z, q * 360, { variant: 1 + (i % 2) }, 0.7 + 0.7 * q);
  }
  return out;
}
