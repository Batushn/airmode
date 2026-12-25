// Stand-in maps for the interface page: names and kinds from docs/MAPS.md, generated courses, stock photographs.
import { L } from '../src/core/i18n';
import type { BestTime, CourseDef, DroneConfig, L10n, MapDef, MapEntry, Recording, Vec3 } from '../src/core/types';

const M = (id: string, en: string, tr: string, category: MapDef['category'], size_m: number, difficulty: MapDef['difficulty'], pic: string, blurbEn: string, blurbTr: string, courses: [L10n, CourseDef['kind'], laps: number, author: number][] = [], scale: MapDef['scale'] = 'normal') =>
  ({ id, name: L(en, tr), blurb: L(blurbEn, blurbTr), category, size_m, difficulty, pic, courses, scale });

const LIST = [
  M('proving-ground', 'Proving Ground', 'Deneme Sahası', 'training', 300, 1, 'field', 'A mown airfield with hover boxes, cones, a ring garden and a measured strip for tuning.', "Hover kutuları, koniler, halka bahçesi ve ayar için ölçülü bir şerit olan biçilmiş çim saha.", [[L('Gate lane', 'Kapı hattı'), 'race', 3, 16.8], [L('Ring garden', 'Halka bahçesi'), 'sprint', 1, 28.4]]),
  M('meadow-gp', 'Meadow GP', 'Çayır GP', 'race', 250, 2, 'park', 'Club race day on a summer meadow. Wide gates, soft grass, a tree line to keep you honest.', 'Yaz çayırında kulüp yarışı. Geniş kapılar, yumuşak çim ve hatayı affetmeyen bir ağaç sırası.', [[L('Club loop', 'Kulüp turu'), 'race', 3, 24.6], [L('Long lap', 'Uzun tur'), 'race', 3, 34.1], [L('Flag sprint', 'Bayrak sprinti'), 'sprint', 1, 18.9]]),
  M('bando-9', 'Bando 9', 'Bando 9', 'freestyle', 250, 3, 'warehouse', 'A derelict concrete factory: open window rows, a lift shaft to dive, puddles in the yard.', 'Terk edilmiş beton fabrika: açık pencere sıraları, dalınacak bir asansör boşluğu, avluda su birikintileri.', [[L('Window line', 'Pencere hattı'), 'freestyle_line', 1, 31.5]]),
  M('container-port', 'Container Port', 'Konteyner Limanı', 'freestyle', 500, 3, 'track', 'Canyon streets between container stacks and two ship-to-shore cranes to dive.', 'Konteyner yığınlarının arasında kanyon gibi sokaklar ve dalış yapılacak iki dev vinç.', [[L('Crane run', 'Vinç hattı'), 'race', 2, 38.2]]),
  M('pine-run', 'Pine Run', 'Çam Koşusu', 'race', 350, 4, 'park', 'One narrow trail through dense pines. Sun shafts, logs, wooden gates and very little room.', 'Sık çamların içinden tek dar patika. Güneş hüzmeleri, kütükler, ahşap kapılar ve çok az yer.', [[L('Trail loop', 'Patika turu'), 'race', 3, 29.7]]),
  M('alpine-dive', 'Alpine Dive', 'Alp Dalışı', 'cinematic', 1600, 3, 'cliff', 'Five hundred metres of vertical from a snowy ridge down to a frozen tarn.', 'Karlı sırttan donmuş göle kadar beş yüz metre dikey.', [[L('Couloir', 'Kuluvar'), 'sprint', 1, 41.3]], 'large'),
  M('red-canyon', 'Red Canyon', 'Kızıl Kanyon', 'freestyle', 900, 3, 'quarry', 'Sandstone arches, a slot section and an old railway trestle across the river bed.', 'Kum taşı kemerler, dar bir yarık ve nehir yatağının üstünde eski bir demiryolu köprüsü.', [[L('River bed', 'Nehir yatağı'), 'race', 2, 44.8]], 'large'),
  M('night-circuit', 'Night Circuit', 'Gece Pisti', 'race', 180, 4, 'tower', 'Stadium lights, LED gates and a full stand. Short laps, no mercy.', 'Stadyum ışıkları, LED kapılar ve dolu tribün. Kısa turlar, affetmez.', [[L('Final', 'Final'), 'race', 3, 21.4], [L('Sprint', 'Sprint'), 'sprint', 1, 14.2]]),
  M('warehouse-12', 'Warehouse 12', 'Depo 12', 'indoor', 110, 3, 'warehouse', 'Racking aisles under skylights, a mezzanine and a forklift in the wrong place.', 'Çatı ışıklarının altında raf koridorları, bir asma kat ve yanlış yere park etmiş forklift.', [[L('Aisles', 'Koridorlar'), 'race', 3, 22.9]]),
  M('highrise-site', 'High-rise Site', 'Gökdelen Şantiyesi', 'freestyle', 250, 4, 'tower', 'Fourteen bare storeys, scaffolding and a tower crane at golden hour.', 'On dört çıplak kat, iskele ve gün batımında bir kule vinç.', [[L('Top to bottom', 'Yukarıdan aşağı'), 'sprint', 1, 26.6]]),
  M('lighthouse-cape', 'Lighthouse Cape', 'Fener Burnu', 'cinematic', 900, 2, 'cliff', 'Grass-topped sea cliffs, surf below and a sea stack with a hole worth aiming for.', 'Üstü çimenli deniz yamaçları, aşağıda dalgalar ve içinden geçmeye değer delikli bir kaya.', [[L('Coast line', 'Sahil hattı'), 'sprint', 1, 48.1]], 'large'),
  M('iron-bridge', 'Iron Bridge', 'Demir Köprü', 'freestyle', 900, 4, 'lake', 'A suspension bridge over a foggy strait: surf the cables, thread the towers.', 'Sisli boğazın üstünde bir asma köprü: halatlarda kay, kulelerin arasından geç.', [[L('Cable surf', 'Halat sörfü'), 'freestyle_line', 1, 52.0]], 'large'),
  M('parkade', 'Parkade', 'Kat Otoparkı', 'freestyle', 160, 4, 'parking', 'Five levels of parking garage with ramps, light wells and a wet rooftop.', 'Rampaları, ışık boşlukları ve ıslak çatısıyla beş katlı otopark.', [[L('Ramps', 'Rampalar'), 'race', 2, 27.3]]),
  M('skate-plaza', 'Skate Plaza', 'Kaykay Meydanı', 'freestyle', 180, 2, 'park', 'Concrete bowls, half-pipes and tramway arches under plane trees.', 'Çınarların altında beton havuzlar, half-pipe’lar ve tramvay kemerleri.', []),
  M('wind-farm', 'Wind Farm', 'Rüzgâr Çiftliği', 'cinematic', 1400, 3, 'field', 'Wheat hills and turning turbines. Time the blades and go through.', 'Buğday tepeleri ve dönen türbinler. Kanatları say, aradan geç.', [[L('Turbine line', 'Türbin hattı'), 'sprint', 1, 57.4]], 'large'),
  M('quarry', 'Quarry', 'Taş Ocağı', 'freestyle', 500, 3, 'quarry', 'Limestone terraces around a turquoise pool, a crusher building and parked giants.', 'Turkuaz bir göletin çevresinde kireç taşı basamaklar, kırıcı bina ve park etmiş dev makineler.', [[L('Terraces', 'Basamaklar'), 'race', 2, 36.0]]),
  M('whoop-house', 'Whoop House', 'Whoop Evi', 'indoor', 16, 2, 'workshop', 'A furnished flat for tiny whoops. Under the chairs, through the shelves, up the stairs.', 'Minik whoop’lar için eşyalı bir ev. Sandalyelerin altından, rafların içinden, merdivenden yukarı.', [[L('Ground floor', 'Alt kat'), 'whoop', 5, 13.8], [L('Whole house', 'Bütün ev'), 'whoop', 3, 24.9]], 'whoop'),
  M('office-hours', 'After Hours', 'Mesai Sonrası', 'indoor', 32, 3, 'workshop', 'An open-plan office at night: cubicles, a glass meeting box and the server room.', 'Gece vakti açık ofis: bölmeler, cam toplantı odası ve sunucu odası.', [[L('Night shift', 'Gece vardiyası'), 'whoop', 3, 19.5]], 'whoop'),
  M('rooftops', 'Rooftops', 'Çatılar', 'freestyle', 500, 5, 'tower', 'Helipad, billboards and ninety metres of street canyon below.', 'Helikopter pisti, reklam panoları ve aşağıda doksan metrelik bir sokak kanyonu.', [[L('Roof to roof', 'Çatıdan çatıya'), 'race', 2, 43.7]]),
  M('cold-towers', 'Cold Towers', 'Soğuk Kuleler', 'freestyle', 700, 4, 'bright', 'Three cooling towers to dive through and a turbine hall buried in snow.', 'İçinden dalınacak üç soğutma kulesi ve kara gömülü bir türbin salonu.', [[L('Three towers', 'Üç kule'), 'race', 2, 39.9]], 'large'),
];
export const PICTURE = new Map(LIST.map((m) => [m.id, m.pic]));

function rng(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; }
function gates(seed: number, size: number, closed: boolean): Vec3[] {
  const r = rng(seed), n = 7 + Math.floor(r() * 6), k = size * .32, out: Vec3[] = [];
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * (closed ? 2 : 1.4), d = k * (.45 + r() * .75); out.push([Math.cos(a) * d * 1.5, 1 + r() * 3, Math.sin(a) * d]); }
  return out;
}
const entry = (m: (typeof LIST)[number], n: number): MapEntry => {
  const courses = m.courses.map(([name, kind, laps, author], i): CourseDef => {
    const total = author * laps;
    return { id: `c${i + 1}`, name, kind, laps, gates: gates(n * 97 + i * 13 + 5, m.size_m, kind === 'race' || kind === 'whoop').map((pos) => ({ pos })), medals: { author: total, gold: +(total * 1.09).toFixed(1), silver: +(total * 1.28).toFixed(1), bronze: +(total * 1.6).toFixed(1) } };
  });
  const drone = m.scale === 'whoop' ? 'whoop-65' : m.category === 'race' ? 'race-5' : m.scale === 'large' ? 'longrange-7' : 'vanta-5-freestyle';
  const map: MapDef = { version: 1, id: m.id, name: m.name, author: 'AIRMODE', blurb: m.blurb, category: m.category, scale: m.scale, difficulty: m.difficulty, tags: [], drone, env: { sky: 'clear_morning' } as MapDef['env'], objects: [], scatter: [], spawns: [{ pos: [0, 0, 0], yaw: 0 }], courses, bounds: { radius: m.size_m / 2, ceiling: 100 } };
  return { id: m.id, name: m.name, blurb: m.blurb, category: m.category, scale: m.scale, difficulty: m.difficulty, tags: [], drone, size_m: m.size_m, courses, load: async () => map };
};
export const MAPS = LIST.map(entry);

/** A pilot who has flown for some weeks. */
export function times(): BestTime[] {
  const T = (map: string, course: string, k: number, day: number, drone = 'race-5'): BestTime => {
    const c = MAPS.find((m) => m.id === map)!.courses.find((x) => x.id === course)!, time = +(c.medals.author * k).toFixed(3), lap = time / c.laps;
    const laps = Array.from({ length: c.laps }, (_, i) => +(lap + (i - (c.laps - 1) / 2) * -.31).toFixed(3));
    return { map, course, drone, time, laps, date: new Date(Date.UTC(2026, 10, day, 18, 24)).toISOString() };
  };
  return [T('proving-ground', 'c1', .985, 4), T('meadow-gp', 'c1', 1.062, 12), T('meadow-gp', 'c3', 1.21, 13), T('container-port', 'c1', 1.33, 19), T('night-circuit', 'c1', 1.094, 22), T('whoop-house', 'c1', 1.19, 9, 'whoop-65'), T('quarry', 'c1', 1.72, 15)];
}

/** A flight along the gates of a course, a little different in every lap, so that the analysis has something to compare. */
export async function flight(map: string, course: string, time: number, date: string, drone: DroneConfig): Promise<Recording> {
  const c = (await MAPS.find((m) => m.id === map)!.load()).courses.find((x) => x.id === course)!, p = c.gates.map((g) => g.pos!), n = p.length, hz = 50, rows: number[] = [];
  const spline = (u: number, k: number) => { const i = Math.floor(u), f = u - i, at = (j: number) => p[((i + j) % n + n) % n]![k]!, [a, b, d, e] = [at(-1), at(0), at(1), at(2)]; return b + f * (d - a + f * (2 * a - 5 * b + 4 * d - e + f * (3 * (b - d) + e - a))) / 2; };
  for (let i = 0; i <= time * hz; i++) {
    const t = i / hz, u = (t / time * c.laps + .012 * Math.sin(t * .9) + .006 * Math.sin(t * 2.3)) * n, a = u / n * Math.PI * 2, wide = .8 * Math.sin(t * .7);
    rows.push(t, spline(u, 0) + wide, spline(u, 1) + .3 * Math.sin(t * 1.3), spline(u, 2) - wide, 0, 0, 0, 1, .46 + .24 * Math.sin(a * 5 + 1), .5 * Math.sin(a * 6), .25 + .3 * Math.sin(a * 4 + 2), .4 * Math.sin(a * 6 + .4));
  }
  return { version: 1, hz, stride: 12, data: new Float32Array(rows), drone, map, course, time, date };
}
