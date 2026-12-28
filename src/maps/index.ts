// All maps in the order of docs/MAPS.md. Menus read this list, the map itself is loaded when it is flown.
// The metadata repeats what the map file says (tests/training-map.test.ts compares them), so that menus do not have to load the maps.
import { L } from '../core/i18n';
import type { MapEntry } from '../core/types';
import { COMMUNITY } from './community/list';

export const MAPS: MapEntry[] = [
  {
    id: 'proving-ground', name: L('Proving Ground', 'Deneme Sahası'),
    blurb: L('A quiet airfield turned into a flying school. Pads, poles, rings, gates and a tower to dive, each with lessons of its own.', 'Uçuş okuluna çevrilmiş sakin bir havaalanı. Pistler, direkler, halkalar, kapılar ve dalış kulesi, her birinin kendi dersleri var.'),
    category: 'training', scale: 'normal', difficulty: 1, tags: ['training', 'open', 'beginner'], drone: 'trainer-5', size_m: 350,
    courses: [
      { id: 'club', name: L('Club circuit', 'Kulüp parkuru'), kind: 'race', laps: 3, medals: { bronze: 72, silver: 54, gold: 44.8, author: 40 }, drone: 'race-5' },
      { id: 'tour', name: L('Obstacle tour', 'Engel turu'), kind: 'sprint', laps: 1, medals: { bronze: 29, silver: 21.5, gold: 17.9, author: 16 }, drone: 'race-5' },
    ],
    load: () => import('./proving-ground').then((m) => m.default),
  },
  {
    id: 'meadow-gp', name: L('Meadow GP', 'Çayır GP'),
    blurb: L('Club race day in a summer valley. The course is mown through high grass, over the oak hill and around a tethered balloon.', 'Yaz vadisinde kulüp yarış günü. Parkur yüksek otların içinden biçilmiş; meşeli tepenin üstünden ve iple bağlı balonun yanından geçiyor.'),
    category: 'race', scale: 'normal', difficulty: 2, tags: ['race', 'open', 'nature', 'summer'], drone: 'race-5', size_m: 250,
    courses: [
      { id: 'gp', name: L('Meadow Grand Prix', 'Çayır Grand Prix'), kind: 'race', laps: 3, medals: { bronze: 95, silver: 71.5, gold: 59, author: 52.7 }, drone: 'race-5' },
      { id: 'cup', name: L('Pylon Cup', 'Direk Kupası'), kind: 'race', laps: 2, medals: { bronze: 67.5, silver: 51, gold: 42, author: 37.5 }, drone: 'race-5' },
      { id: 'farm', name: L('Farm run', 'Köy turu'), kind: 'sprint', laps: 1, medals: { bronze: 38.5, silver: 29, gold: 24, author: 21.4 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./meadow-gp').then((m) => m.default),
  },
  {
    id: 'bando-9', name: L('Bando 9', 'Bando 9'),
    blurb: L('Factory no. 9 has been empty for decades. Three floors of open windows, a corner that fell down, a lift shaft, and a chimney with a way in at the top and a way out at the foot.', '9 numaralı fabrika yıllardır boş. Üç kat açık pencere, çökmüş bir köşe, asansör boşluğu ve tepesinden girilip dibinden çıkılan bir baca.'),
    category: 'freestyle', scale: 'normal', difficulty: 3, tags: ['bando', 'freestyle', 'dive', 'indoor'], drone: 'vanta-5-freestyle', size_m: 250,
    courses: [
      { id: 'yard', name: L('Works circuit', 'Fabrika turu'), kind: 'race', laps: 3, medals: { bronze: 101, silver: 76, gold: 62.7, author: 56 }, drone: 'race-5' },
      { id: 'floors', name: L('Floor by floor', 'Kat kat'), kind: 'sprint', laps: 1, medals: { bronze: 27, silver: 20.5, gold: 16.7, author: 14.9 }, drone: 'race-5' },
      { id: 'flue', name: L('Down the flue', 'Baca dalışı'), kind: 'freestyle_line', laps: 1, medals: { bronze: 28, silver: 21, gold: 17.4, author: 15.6 }, drone: 'race-5' },
    ],
    load: () => import('./bando-9').then((m) => m.default),
  },
  {
    id: 'container-port', name: L('Container Port', 'Konteyner Limanı'),
    blurb: L('Sunset over a terminal that never stops. Rip the canyons between the stacks, thread the open boxes and dive the big red crane down to the water.', 'Hiç durmayan bir terminalde gün batımı. İstiflerin arasındaki kanyonlarda gazla, açık konteynerlerin içinden geç, büyük kırmızı vinçten suya dal.'),
    category: 'freestyle', scale: 'normal', difficulty: 3, tags: ['industrial', 'gaps', 'dive', 'sunset', 'race'], drone: 'vanta-5-freestyle', size_m: 500,
    courses: [
      { id: 'terminal', name: L('Terminal circuit', 'Terminal turu'), kind: 'race', laps: 2, medals: { bronze: 70, silver: 52.5, gold: 43.6, author: 38.9 }, drone: 'race-5' },
      { id: 'crane-dive', name: L('Crane dive', 'Vinç dalışı'), kind: 'freestyle_line', laps: 1, medals: { bronze: 54, silver: 40.5, gold: 33.6, author: 30 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./container-port').then((m) => m.default),
  },
  {
    id: 'pine-run', name: L('Pine Run', 'Çam Koşusu'),
    blurb: L('First light over a valley full of pines. Skim the lake, thread the legs of the fire lookout, shoot through the covered bridge, or stay low and follow the brook under it.', 'Çam dolu bir vadide sabahın ilk ışığı. Gölü sıyır, yangın kulesinin ayakları arasından geç, çatılı köprüye dal; ya da alçakta kal, köprünün altından dereyi izle.'),
    category: 'race', scale: 'normal', difficulty: 3, tags: ['race', 'forest', 'nature', 'gaps', 'mist', 'lake'], drone: 'race-5', size_m: 350,
    courses: [
      { id: 'single', name: L('Single track', 'Tek patika'), kind: 'race', laps: 3, medals: { bronze: 150, silver: 112.5, gold: 93.1, author: 83.2 }, drone: 'race-5' },
      { id: 'watch', name: L('Fire watch', 'Yangın nöbeti'), kind: 'sprint', laps: 1, medals: { bronze: 47, silver: 35, gold: 29.1, author: 26 }, drone: 'vanta-5-freestyle' },
      { id: 'brook', name: L('Down the brook', 'Dereden aşağı'), kind: 'sprint', laps: 1, medals: { bronze: 55, silver: 41, gold: 34, author: 30.3 }, drone: 'race-5' },
    ],
    load: () => import('./pine-run').then((m) => m.default),
  },
  {
    id: 'alpine-dive', name: L('Alpine Dive', 'Alp Dalışı'),
    blurb: L('Four hundred metres of snow and rock below the cable car station. Surf the couloirs, dive under the footbridge and pull out over the frozen tarn.', 'Teleferik istasyonunun altında dört yüz metre kar ve kaya. Kulvarlarda kay, asma köprünün altından dal, donmuş gölün üstünde topla.'),
    category: 'cinematic', scale: 'large', difficulty: 3, tags: ['mountain', 'snow', 'dive', 'surf', 'long range'], drone: 'vanta-5-freestyle', size_m: 1600,
    courses: [
      { id: 'dive', name: L('The Dive', 'Büyük Dalış'), kind: 'sprint', laps: 1, medals: { bronze: 79, silver: 59.5, gold: 49, author: 43.8 }, drone: 'vanta-5-freestyle' },
      { id: 'summit', name: L('Summit to ice', 'Zirveden buza'), kind: 'freestyle_line', laps: 1, medals: { bronze: 102.5, silver: 77, gold: 63.6, author: 56.8 }, drone: 'vanta-5-freestyle' },
      { id: 'ice-gp', name: L('Tarn Grand Prix', 'Buz Gölü Grand Prix'), kind: 'race', laps: 3, medals: { bronze: 128, silver: 96, gold: 79.5, author: 71 }, drone: 'race-5' },
    ],
    load: () => import('./alpine-dive').then((m) => m.default),
  },
  {
    id: 'red-canyon', name: L('Red Canyon', 'Kızıl Kanyon'),
    blurb: L('A river bend between walls of red sandstone: a needle with a window, a slot barely wider than a car, a cave with a hole in its roof and a railway trestle that lost its middle.', 'Kızıl kumtaşı duvarlar arasında bir nehir kıvrımı: penceresi olan bir kaya iğnesi, bir arabadan az geniş bir yarık, tavanı delik bir mağara ve ortası çökmüş eski demiryolu köprüsü.'),
    category: 'freestyle', scale: 'large', difficulty: 3, tags: ['canyon', 'freestyle', 'long-range', 'dive', 'desert'], drone: 'vanta-5-freestyle', size_m: 1024,
    courses: [
      { id: 'loop', name: L('Canyon loop', 'Kanyon turu'), kind: 'race', laps: 2, medals: { bronze: 159, silver: 119.5, gold: 98.8, author: 88.2 }, drone: 'race-5' },
      { id: 'iron', name: L('High iron', 'Yüksek demiryolu'), kind: 'sprint', laps: 1, medals: { bronze: 84, silver: 63, gold: 52.2, author: 46.6 }, drone: 'vanta-5-freestyle' },
      { id: 'drift', name: L('Miner’s way', 'Madenci yolu'), kind: 'sprint', laps: 1, medals: { bronze: 53, silver: 39.5, gold: 32.8, author: 29.3 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./red-canyon').then((m) => m.default),
  },
  {
    id: 'night-circuit', name: L('Night Circuit', 'Gece Pisti'),
    blurb: L('Final night in a small stadium, sold out. Rip the pitch between LED gates, cut through the concourse under the main stand, shoot out of the tunnel and dive the halo.', 'Küçük bir stadyumda final gecesi, biletler tükendi. LED kapıların arasından sahayı geç, ana tribünün altındaki koridora dal, tünelden fırla ve halkadan aşağı in.'),
    category: 'race', scale: 'normal', difficulty: 3, tags: ['race', 'night', 'stadium', 'led', 'dive'], drone: 'race-5', size_m: 180,
    courses: [
      { id: 'gp', name: L('Night Grand Prix', 'Gece Grand Prix'), kind: 'race', laps: 3, medals: { bronze: 98, silver: 73.5, gold: 61, author: 54.5 }, drone: 'race-5' },
      { id: 'show', name: L('Show run', 'Gösteri turu'), kind: 'sprint', laps: 1, medals: { bronze: 41, silver: 31, gold: 25.5, author: 22.8 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./night-circuit').then((m) => m.default),
  },
  {
    id: 'warehouse-12', name: L('Warehouse 12', 'Depo 12'),
    blurb: L('Weekend shift: only the belts are running. Thread the racking, duck under the mezzanine, then climb out of a dock door and drop through the roof hatch into the core of the spiral.', 'Hafta sonu vardiyası: çalışan sadece bantlar. Rafların arasından geç, asma katın altına dal, sonra rampa kapısından çıkıp çatı kapağından spiralin ortasına bırak kendini.'),
    category: 'indoor', scale: 'normal', difficulty: 3, tags: ['indoor', 'warehouse', 'race', 'gaps', 'dive', 'tight'], drone: 'vanta-5-freestyle', size_m: 110,
    courses: [
      { id: 'round', name: L('Weekend shift', 'Depo turu'), kind: 'race', laps: 3, medals: { bronze: 133, silver: 100, gold: 82.7, author: 73.8 }, drone: 'race-5' },
      { id: 'hatch', name: L('Down the hatch', 'Kapaktan aşağı'), kind: 'freestyle_line', laps: 1, medals: { bronze: 45, silver: 33.5, gold: 27.8, author: 24.8 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./warehouse-12').then((m) => m.default),
  },
  {
    id: 'highrise-site', name: L('High-rise Site', 'Gökdelen Şantiyesi'),
    blurb: L('A bare 14-storey skeleton in the evening sun. Dive the atrium, thread the open floors, skim the pit under its struts and climb around the crane.', 'Akşam güneşinde 14 katlı çıplak bir karkas. Atriyumdan aşağı dal, açık katların içinden geç, çukurda çelik desteklerin altından sıyrıl, vincin etrafında tırman.'),
    category: 'freestyle', scale: 'normal', difficulty: 3, tags: ['construction', 'dive', 'gaps', 'golden hour'], drone: 'vanta-5-freestyle', size_m: 250,
    courses: [
      { id: 'site', name: L('Site lap', 'Şantiye turu'), kind: 'race', laps: 3, medals: { bronze: 115.5, silver: 86.5, gold: 71.7, author: 64 }, drone: 'race-5' },
      { id: 'topping', name: L('Topping out', 'Son kat'), kind: 'sprint', laps: 1, medals: { bronze: 40, silver: 30, gold: 24.8, author: 22.2 }, drone: 'race-5' },
    ],
    load: () => import('./highrise-site').then((m) => m.default),
  },
  {
    id: 'lighthouse-cape', name: L('Lighthouse Cape', 'Fener Burnu'),
    blurb: L('The last hour of light on a cape the sea has almost cut off. Thread the Needle\'s Eye, shoot the cleft under the old bridge and dive the lighthouse down to the surf.', 'Denizin karadan neredeyse kopardığı bir burunda günün son ışığı. İğne Deliği\'nden geç, eski köprünün altındaki yarıktan gazla, fenerin tepesinden dalgalara dal.'),
    category: 'cinematic', scale: 'large', difficulty: 3, tags: ['sea', 'cliffs', 'dive', 'gaps', 'sunset', 'surf'], drone: 'vanta-5-freestyle', size_m: 900,
    courses: [
      { id: 'coast', name: L('Coast line', 'Sahil hattı'), kind: 'sprint', laps: 1, medals: { bronze: 53, silver: 39.5, gold: 32.8, author: 29.2 }, drone: 'vanta-5-freestyle' },
      { id: 'keeper', name: L("Keeper's round", 'Fenerci turu'), kind: 'race', laps: 3, medals: { bronze: 117.5, silver: 88, gold: 73, author: 65.2 }, drone: 'race-5' },
      { id: 'dive', name: L("Keeper's dive", 'Fener dalışı'), kind: 'freestyle_line', laps: 1, medals: { bronze: 39.5, silver: 30, gold: 24.6, author: 22 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./lighthouse-cape').then((m) => m.default),
  },
  {
    id: 'iron-bridge', name: L('Iron Bridge', 'Demir Köprü'),
    blurb: L('First light over a strait full of fog, and the big bridge is closed for painting. Surf the main cables, thread the towers, shoot the car deck of the ferry and slalom the piers of the bridge that was here before.', 'Sis dolu bir boğazda günün ilk ışığı; büyük köprü boya için trafiğe kapalı. Ana kablolarda sörf yap, kulelerin arasından geç, vapurun araç güvertesine dal, eski köprünün ayakları arasında slalom at.'),
    category: 'freestyle', scale: 'large', difficulty: 3, tags: ['bridge', 'water', 'fog', 'dawn', 'dive', 'surf', 'gaps'], drone: 'vanta-5-freestyle', size_m: 1024,
    courses: [
      { id: 'gp', name: L('Strait Grand Prix', 'Boğaz Grand Prix'), kind: 'race', laps: 2, medals: { bronze: 135, silver: 101, gold: 83.8, author: 74.8 }, drone: 'race-5' },
      { id: 'cable', name: L('Cable surf', 'Kablo sörfü'), kind: 'freestyle_line', laps: 1, medals: { bronze: 71.5, silver: 53.5, gold: 44.3, author: 39.5 }, drone: 'vanta-5-freestyle' },
      { id: 'crossing', name: L('Old crossing', 'Eski geçit'), kind: 'sprint', laps: 1, medals: { bronze: 44, silver: 33, gold: 27.2, author: 24.3 }, drone: 'race-5' },
    ],
    load: () => import('./iron-bridge').then((m) => m.default),
  },
  {
    id: 'parkade', name: L('Parkade', 'Kat Otoparkı'),
    blurb: L('Rain has just stopped and the neon is on. Wind up the spiral ramp, rip a deck between parked cars, dive the light well from the roof and come out on a street that shines like glass.', 'Yağmur yeni dindi, neonlar yandı. Spiral rampadan döne döne çık, park etmiş arabaların arasından katı baştan sona geç, çatıdan ışıklığa dal ve cam gibi parlayan sokağa fırla.'),
    category: 'freestyle', scale: 'normal', difficulty: 3, tags: ['city', 'neon', 'dusk', 'dive', 'gaps', 'indoor'], drone: 'vanta-5-freestyle', size_m: 160,
    courses: [
      { id: 'decks', name: L('Deck by deck', 'Kat kat'), kind: 'race', laps: 2, medals: { bronze: 92.5, silver: 69.5, gold: 57.6, author: 51.4 }, drone: 'race-5' },
      { id: 'block', name: L('Round the block', 'Blok turu'), kind: 'race', laps: 3, medals: { bronze: 83.5, silver: 63, gold: 52, author: 46.4 }, drone: 'race-5' },
      { id: 'crown', name: L('Crown dive', 'Taç dalışı'), kind: 'freestyle_line', laps: 1, medals: { bronze: 29.5, silver: 22, gold: 18.2, author: 16.3 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./parkade').then((m) => m.default),
  },
  {
    id: 'skate-plaza', name: L('Skate Plaza', 'Kaykay Meydanı'),
    blurb: L('A concrete park under the arches of the old tramway. Carve the snake run, drop into the pool, shoot the full pipe and race the yellow tram along the viaduct.', 'Eski tramvay kemerlerinin altında beton bir park. Yılan kanalında kıvrıl, havuza dal, tam borunun içinden fırla, viyadükte sarı tramvayla yarış.'),
    category: 'freestyle', scale: 'normal', difficulty: 2, tags: ['freestyle', 'city', 'skatepark', 'surf', 'gaps', 'race'], drone: 'vanta-5-freestyle', size_m: 180,
    courses: [
      { id: 'gp', name: L('Plaza Grand Prix', 'Meydan Grand Prix'), kind: 'race', laps: 3, medals: { bronze: 105, silver: 79, gold: 65.2, author: 58.2 }, drone: 'race-5' },
      { id: 'session', name: L('Evening session', 'Akşam seansı'), kind: 'freestyle_line', laps: 1, medals: { bronze: 23.5, silver: 17.5, gold: 14.5, author: 12.9 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./skate-plaza').then((m) => m.default),
  },
  {
    id: 'wind-farm', name: L('Wind Farm', 'Rüzgâr Çiftliği'),
    blurb: L('Last light over rolling wheat. Slalom the towers along the ridge, thread the tower sections on the building site, drop off a nacelle a hundred metres above the farm and time the gap between the blades.', 'Dalgalı buğday tarlalarında günün son ışığı. Sırt boyunca kulelerin arasında slalom yap, şantiyedeki kule parçalarının içinden geç, çiftliğin yüz metre üstündeki naselden aşağı bırak ve kanatların arasındaki boşluğu kolla.'),
    category: 'cinematic', scale: 'large', difficulty: 3, tags: ['open', 'cinematic', 'long range', 'dive', 'golden hour', 'race'], drone: 'vanta-5-freestyle', size_m: 1280,
    courses: [
      { id: 'ridge', name: L('Ridge run', 'Sırt turu'), kind: 'sprint', laps: 1, medals: { bronze: 107, silver: 80.5, gold: 66.5, author: 59.3 }, drone: 'vanta-5-freestyle' },
      { id: 'harvest', name: L('Harvest Grand Prix', 'Hasat Grand Prix'), kind: 'race', laps: 3, medals: { bronze: 144, silver: 108, gold: 89.4, author: 79.8 }, drone: 'race-5' },
      { id: 'drop', name: L('Nacelle drop', 'Nasel dalışı'), kind: 'freestyle_line', laps: 1, medals: { bronze: 53.5, silver: 40.5, gold: 33.3, author: 29.7 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./wind-farm').then((m) => m.default),
  },
  {
    id: 'quarry', name: L('Quarry', 'Taş Ocağı'),
    blurb: L('White limestone, a turquoise sump and nobody at work on Saturdays. Drop off the terrace, skim the water, shoot the tunnel in the rib and climb the haul road back up.', 'Bembeyaz kireç taşı, dibinde turkuaz bir göl ve cumartesi günü kimsenin olmadığı bir ocak. Terastan aşağı bırak, suyu sıyır, kaya perdesindeki tünelden geç, kamyon yolundan yukarı tırman.'),
    category: 'freestyle', scale: 'normal', difficulty: 3, tags: ['quarry', 'industrial', 'dive', 'gaps', 'water', 'race'], drone: 'vanta-5-freestyle', size_m: 500,
    courses: [
      { id: 'pit', name: L('Pit lap', 'Ocak turu'), kind: 'race', laps: 3, medals: { bronze: 110, silver: 82.5, gold: 68.4, author: 61.1 }, drone: 'race-5' },
      { id: 'haul', name: L('Haul road', 'Kamyon yolu'), kind: 'sprint', laps: 1, medals: { bronze: 60, silver: 45, gold: 37.3, author: 33.3 }, drone: 'vanta-5-freestyle' },
      { id: 'belt', name: L('Belt line', 'Bant hattı'), kind: 'freestyle_line', laps: 1, medals: { bronze: 49.5, silver: 37, gold: 30.7, author: 27.4 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./quarry').then((m) => m.default),
  },
  {
    id: 'whoop-house', name: L('Whoop House', 'Whoop Evi'),
    blurb: L('Nobody is home and the batteries are full. Two floors, eight rooms and a garden door left open: through the bookshelf, up the stairs, out of the bedroom window.', 'Evde kimse yok, piller dolu. İki kat, sekiz oda ve açık kalmış bir bahçe kapısı: kitaplığın içinden geç, merdivenden tırman, yatak odasının penceresinden salona dal.'),
    category: 'indoor', scale: 'whoop', difficulty: 2, tags: ['whoop', 'indoor', 'house', 'gaps', 'autumn'], drone: 'whoop-65', size_m: 16,
    courses: [
      { id: 'ground', name: L('Ground Floor GP', 'Zemin Kat GP'), kind: 'whoop', laps: 3, medals: { bronze: 50, silver: 37.5, gold: 31, author: 27.6 }, drone: 'whoop-65' },
      { id: 'stairs', name: L('Up the stairs', 'Merdiven turu'), kind: 'whoop', laps: 3, medals: { bronze: 51, silver: 38, gold: 31.5, author: 28.1 }, drone: 'whoop-65' },
      { id: 'house', name: L('Round the house', 'Bütün ev'), kind: 'sprint', laps: 1, medals: { bronze: 27.5, silver: 20.5, gold: 16.9, author: 15.1 }, drone: 'whoop-75' },
    ],
    load: () => import('./whoop-house').then((m) => m.default),
  },
  {
    id: 'office-hours', name: L('After Hours', 'Mesai Sonrası'),
    blurb: L('Everybody went home, the seventh floor is yours. Race between the desks, slip into the ceiling void, dive into the server room and take the terrace at full throttle.', 'Herkes evine gitti, yedinci kat senin. Masaların arasında yarış, asma tavanın içine gir, sunucu odasına dal, terası gaz kesmeden geç.'),
    category: 'indoor', scale: 'whoop', difficulty: 3, tags: ['whoop', 'indoor', 'office', 'night', 'gaps', 'race'], drone: 'whoop-65', size_m: 32,
    courses: [
      { id: 'shift', name: L('Late Shift GP', 'Fazla Mesai GP'), kind: 'whoop', laps: 3, medals: { bronze: 68.5, silver: 51.5, gold: 42.6, author: 38 }, drone: 'whoop-65' },
      { id: 'void', name: L('Ceiling job', 'Tavan arası'), kind: 'whoop', laps: 3, medals: { bronze: 69, silver: 51.5, gold: 42.7, author: 38.2 }, drone: 'whoop-65' },
      { id: 'floor', name: L('Round the floor', 'Kat turu'), kind: 'sprint', laps: 1, medals: { bronze: 32.5, silver: 24.5, gold: 20.1, author: 17.9 }, drone: 'whoop-75' },
    ],
    load: () => import('./office-hours').then((m) => m.default),
  },
  {
    id: 'rooftops', name: L('Rooftops', 'Çatılar'),
    blurb: L('Blue hour, ninety metres above the traffic. Take off from the helipad, jump from roof to roof, shoot the gap under the sky bridge and drop into a canyon of neon.', 'Mavi saat, trafiğin doksan metre üstü. Helikopter pistinden kalk, çatıdan çatıya atla, gök köprüsünün altındaki boşluğa dal, neon ışıklı kanyona bırak kendini.'),
    category: 'freestyle', scale: 'normal', difficulty: 4, tags: ['city', 'night', 'dive', 'gaps', 'neon', 'race'], drone: 'vanta-5-freestyle', size_m: 500,
    courses: [
      { id: 'roofs', name: L('Rooftop GP', 'Çatı Grand Prix'), kind: 'race', laps: 3, medals: { bronze: 122, silver: 91.5, gold: 75.7, author: 67.6 }, drone: 'race-5' },
      { id: 'drop', name: L('Canyon drop', 'Kanyon dalışı'), kind: 'sprint', laps: 1, medals: { bronze: 40, silver: 30, gold: 24.8, author: 22.1 }, drone: 'vanta-5-freestyle' },
      { id: 'street', name: L('Street level', 'Sokak seviyesi'), kind: 'race', laps: 3, medals: { bronze: 69.5, silver: 52, gold: 43.1, author: 38.4 }, drone: 'race-5' },
    ],
    load: () => import('./rooftops').then((m) => m.default),
  },
  {
    id: 'cold-towers', name: L('Cold Towers', 'Soğuk Kuleler'),
    blurb: L('The last coal went up the belts four winters ago. Dive a cooling tower from rim to basin, shoot through the holes the wreckers left, and rip the turbine hall while the snow comes in through the roof.', 'Son kömür dört kış önce yandı. Soğutma kulesine tepesinden dal, yıkım ekibinin açtığı deliklerden geç, çatısından kar yağan türbin holünde gazı kökle.'),
    category: 'freestyle', scale: 'large', difficulty: 3, tags: ['industrial', 'snow', 'dive', 'bando', 'gaps', 'race'], drone: 'vanta-5-freestyle', size_m: 700,
    courses: [
      { id: 'works', name: L('Works lap', 'Santral turu'), kind: 'race', laps: 2, medals: { bronze: 117, silver: 87.5, gold: 72.6, author: 64.9 }, drone: 'race-5' },
      { id: 'three', name: L('Three towers', 'Üç kule'), kind: 'sprint', laps: 1, medals: { bronze: 87.5, silver: 65.5, gold: 54.3, author: 48.5 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./cold-towers').then((m) => m.default),
  },
  {
    id: 'konak', name: L('Konak Square', 'Konak Meydanı'),
    blurb: L('İzmir in the evening sun. Orbit the marble clock tower of 1901, skim the palms along the gulf and slip under the awnings of Kemeraltı. The earthquake of 1974 stopped the clock at four minutes past two, today it runs again.', "İzmir'de akşam güneşi. 1901'den kalma mermer saat kulesinin çevresinde dön, körfez boyunca palmiyeleri sıyır, Kemeraltı'nın tentelerinin altına dal. 1974 depremi saati ikiyi dört geçe durdurmuştu, bugün yeniden işliyor."),
    category: 'freestyle', scale: 'normal', difficulty: 3, tags: ['turkiye', 'city', 'landmark', 'sea', 'golden hour', 'gaps', 'race'], drone: 'vanta-5-freestyle', size_m: 512,
    courses: [
      { id: 'gp', name: L('Square Grand Prix', 'Meydan Grand Prix'), kind: 'race', laps: 4, medals: { bronze: 79.5, silver: 59.5, gold: 49.3, author: 44.1 }, drone: 'race-5' },
      { id: 'bazaar', name: L('From the ferry to Kemeraltı', "Vapurdan Kemeraltı'na"), kind: 'sprint', laps: 1, medals: { bronze: 37.5, silver: 28.5, gold: 23.4, author: 20.9 }, drone: 'vanta-5-freestyle' },
      { id: 'clock', name: L('Round the clock', 'Saat turu'), kind: 'freestyle_line', laps: 1, medals: { bronze: 30.5, silver: 23, gold: 18.8, author: 16.8 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./konak').then((m) => m.default),
  },
  {
    id: 'ephesus', name: L('Ephesus', 'Efes'),
    blurb: L('Down polished marble at ankle height, through the doors of the Library of Celsus, up the rows of the Great Theatre. Its harbour street had lamps at night when hardly any other city knew street lighting.', 'Cilalı mermerin üstünde bilek hizasında in, Celsus Kütüphanesi\'nin kapısından geç, Büyük Tiyatro\'nun basamaklarından göğe çık. Liman Caddesi geceleri kandillerle aydınlatılırdı; o çağda sokakları aydınlatılan şehir pek azdı.'),
    category: 'cinematic', scale: 'large', difficulty: 3, tags: ['turkiye', 'ruins', 'dive', 'gaps', 'surf', 'race'], drone: 'vanta-5-freestyle', size_m: 800,
    courses: [
      { id: 'celsus', name: L('Down to the Library', 'Kuretler inişi'), kind: 'sprint', laps: 1, medals: { bronze: 46.5, silver: 35, gold: 28.9, author: 25.8 }, drone: 'vanta-5-freestyle' },
      { id: 'agora', name: L('Agora Grand Prix', 'Agora Grand Prix'), kind: 'race', laps: 3, medals: { bronze: 125.5, silver: 94.5, gold: 78.1, author: 69.8 }, drone: 'race-5' },
      { id: 'pion', name: L('Mount Pion dive', 'Panayır Dağı dalışı'), kind: 'freestyle_line', laps: 1, medals: { bronze: 54.5, silver: 41, gold: 33.7, author: 30.1 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./ephesus').then((m) => m.default),
  },
  {
    id: 'galata', name: L('Galata', 'Galata'),
    blurb: L('Blue hour in İstanbul. Spiral the tower of 1348, dive its cone and drop through the lanes and the Kamondo stairs to the Golden Horn. In the 1630s, the story goes, Hezarfen Ahmed Çelebi glided from this gallery all the way to Üsküdar.', 'İstanbul’da mavi saat. 1348’den kalma kulenin etrafında spiral çiz, külahından dal, sokaklardan ve Kamondo Merdivenleri’nden Haliç’e in. Rivayete göre Hezarfen Ahmed Çelebi 1630’larda bu kuleden süzülüp ta Üsküdar’a kondu.'),
    category: 'freestyle', scale: 'normal', difficulty: 4, tags: ['turkiye', 'city', 'old town', 'dive', 'gaps', 'water', 'dusk'], drone: 'vanta-5-freestyle', size_m: 400,
    courses: [
      { id: 'kule', name: L('Tower circuit', 'Kule turu'), kind: 'race', laps: 3, medals: { bronze: 55.5, silver: 41.5, gold: 34.5, author: 30.8 }, drone: 'race-5' },
      { id: 'inis', name: L('Down to the Horn', 'Haliç’e iniş'), kind: 'sprint', laps: 1, medals: { bronze: 39, silver: 29, gold: 24.1, author: 21.5 }, drone: 'vanta-5-freestyle' },
      { id: 'dalis', name: L('Tower dive', 'Kule dalışı'), kind: 'freestyle_line', laps: 1, medals: { bronze: 24, silver: 18, gold: 14.8, author: 13.2 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./galata').then((m) => m.default),
  },
  {
    id: 'cappadocia', name: L('Cappadocia', 'Kapadokya'),
    blurb: L('Dawn over Göreme and Uçhisar, dozens of balloons in the air. Slalom the fairy chimneys, shoot rooms carved into tuff and dive the rock castle. The painted dovecotes in the walls were cut for the droppings: for centuries they fed the vineyards.', 'Göreme ile Uçhisar arasında gün doğuyor, gökyüzü balon dolu. Peribacalarının arasında slalom at, tüfe oyulmuş odalardan geç, Uçhisar Kalesi’nden aşağı dal. Duvarlardaki boyalı güvercinlikler gübresi için oyulmuş: bağlar yüzyıllarca onunla beslendi.'),
    category: 'freestyle', scale: 'large', difficulty: 3, tags: ['turkiye', 'canyon', 'landmark', 'dawn', 'dive', 'gaps', 'surf', 'race'], drone: 'vanta-5-freestyle', size_m: 860,
    courses: [
      { id: 'peri', name: L('Fairy chimney slalom', 'Peribacası slalomu'), kind: 'race', laps: 3, medals: { bronze: 119, silver: 89.5, gold: 74, author: 66 }, drone: 'race-5' },
      { id: 'guvercin', name: L('Down Pigeon valley', 'Güvercinlik’ten aşağı'), kind: 'sprint', laps: 1, medals: { bronze: 46, silver: 34.5, gold: 28.4, author: 25.4 }, drone: 'vanta-5-freestyle' },
      { id: 'kale', name: L('Castle dive', 'Kale dalışı'), kind: 'freestyle_line', laps: 1, medals: { bronze: 62.5, silver: 47, gold: 38.9, author: 34.8 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./cappadocia').then((m) => m.default),
  },
  {
    id: 'pamukkale', name: L('Pamukkale', 'Pamukkale'),
    blurb: L('Surf down thirty five steps of white stone and warm water, then climb back up to Roman Hierapolis: through the three arches of Frontinus, along the pillars, out of the stage door of the theatre. The springs bring some 250 litres of warm water every second, and the white stone they leave behind is still growing.', 'Bembeyaz teraslardan basamak basamak süzül, göle in, sonra Hierapolis\'e geri tırman: Frontinus Kapısı\'nın kemerlerinden geç, sütunları sıyır, tiyatronun sahne kapısından çık. Kaynaklardan saniyede yaklaşık 250 litre sıcak su gelir; bıraktığı beyaz taş hâlâ büyüyor.'),
    category: 'cinematic', scale: 'large', difficulty: 3, tags: ['turkiye', 'ruins', 'water', 'surf', 'dive', 'gaps', 'race'], drone: 'vanta-5-freestyle', size_m: 830,
    courses: [
      { id: 'traverten', name: L('White terraces lap', 'Beyaz teraslar'), kind: 'race', laps: 3, medals: { bronze: 196, silver: 147, gold: 122, author: 108.9 }, drone: 'race-5' },
      { id: 'hierapolis', name: L('Through Hierapolis', 'Hierapolis geçidi'), kind: 'sprint', laps: 1, medals: { bronze: 48, silver: 36, gold: 29.7, author: 26.5 }, drone: 'vanta-5-freestyle' },
      { id: 'dalis', name: L('Theatre to lake dive', 'Tiyatrodan göle'), kind: 'freestyle_line', laps: 1, medals: { bronze: 55.5, silver: 41.5, gold: 34.4, author: 30.7 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./pamukkale').then((m) => m.default),
  },
  {
    id: 'sumela', name: L('Sümela', 'Sümela'),
    blurb: L('A monastery glued into a cliff high above a spruce valley. Drop from the rim past its windows, thread the aqueduct, slip behind the waterfall. In 2010 the first liturgy in 88 years was held here.', 'Ladin ormanının üstünde, sarp kayanın koynuna kurulmuş bir manastır. Tepeden pencerelerin önüne dal, su kemerinin gözlerinden geç, şelalenin arkasına süzül. 2010\'da burada 88 yıl aradan sonra ilk ayin yapıldı.'),
    category: 'cinematic', scale: 'large', difficulty: 4, tags: ['turkiye', 'mountain', 'dive', 'gaps', 'forest', 'mist', 'race'], drone: 'vanta-5-freestyle', size_m: 700,
    courses: [
      { id: 'karadag', name: L('Karadağ dive', 'Karadağ dalışı'), kind: 'freestyle_line', laps: 1, medals: { bronze: 58.5, silver: 44, gold: 36.3, author: 32.4 }, drone: 'vanta-5-freestyle' },
      { id: 'kemer', name: L('Under the arches', 'Kemer altı'), kind: 'race', laps: 3, medals: { bronze: 172, silver: 129, gold: 106.9, author: 95.5 }, drone: 'race-5' },
      { id: 'altindere', name: L('Altındere stream run', 'Altındere koşusu'), kind: 'sprint', laps: 1, medals: { bronze: 38.5, silver: 29, gold: 23.8, author: 21.3 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./sumela').then((m) => m.default),
  },
  {
    id: 'strasbourg', name: L('Strasbourg', 'Strazburg'),
    blurb: L('December on the Grande Île. Dive the single spire of the cathedral down its west front, run Rue Mercière under the garlands and follow the Ill under the low bridges to Petite France and the Barrage Vauban. From 1647 to 1874 this spire of 142 m was the tallest building in the world.', 'Aralıkta Grande Île. Katedralin tek sivri kulesinden batı cephesi boyunca dal, ışık zincirlerinin altından Rue Mercière’de gazla, alçak köprülerin altından Ill’i takip edip Petite France’a ve Vauban Barajı’na in. 142 metrelik bu kule 1647’den 1874’e kadar dünyanın en yüksek yapısıydı.'),
    category: 'freestyle', scale: 'normal', difficulty: 4, tags: ['world', 'city', 'old town', 'dive', 'gaps', 'water', 'winter'], drone: 'vanta-5-freestyle', size_m: 800,
    courses: [
      { id: 'fleche', name: L('The spire dive', 'Sivri kule dalışı'), kind: 'freestyle_line', laps: 1, medals: { bronze: 23.5, silver: 17.5, gold: 14.4, author: 12.9 }, drone: 'vanta-5-freestyle' },
      { id: 'ill', name: L('Down the Ill', 'Ill boyunca'), kind: 'sprint', laps: 1, medals: { bronze: 27, silver: 20.5, gold: 16.8, author: 15 }, drone: 'race-5' },
      { id: 'tour', name: L('Around the cathedral', 'Katedral turu'), kind: 'race', laps: 2, medals: { bronze: 123, silver: 92.5, gold: 76.4, author: 68.2 }, drone: 'race-5' },
    ],
    load: () => import('./strasbourg').then((m) => m.default),
  },
  {
    id: 'lisbon', name: L('Lisbon', 'Lizbon'),
    blurb: L('A clear Atlantic afternoon over the Baixa. Fly the arch into Rua Augusta, under the bridge of the iron lift to the roofless church of Carmo, chase tram 28 past the Sé up to the castle and dive back to the river between the columns. The whole quarter was rebuilt to one plan after the earthquake of 1755, the first in Europe with houses braced against the next one.', 'Baixa’nın üstünde berrak bir Atlantik öğleden sonrası. Kemerden Rua Augusta’ya gir, demir asansörün köprüsünün altından tavanı olmayan Carmo kilisesine geç, 28 numaralı tramvayı Sé’nin önünden kaleye kadar kovala, sütunların arasından nehre dal. 1755 depreminden sonra bütün semt tek bir planla yeniden kuruldu; evleri bir sonraki depreme karşı ahşap iskeletle güçlendirilen ilk semt Avrupa’da burasıydı.'),
    category: 'freestyle', scale: 'large', difficulty: 4, tags: ['world', 'city', 'landmark', 'river', 'gaps', 'dive', 'race'], drone: 'vanta-5-freestyle', size_m: 880,
    courses: [
      { id: 'praca', name: L('Praça circuit', 'Praça turu'), kind: 'race', laps: 2, medals: { bronze: 86.5, silver: 65, gold: 53.6, author: 47.8 }, drone: 'race-5' },
      { id: 'carmo', name: L('Up to Carmo', 'Carmo’ya tırmanış'), kind: 'sprint', laps: 1, medals: { bronze: 62.5, silver: 47, gold: 38.9, author: 34.8 }, drone: 'vanta-5-freestyle' },
      { id: 'tram28', name: L('Tram 28 to the river', '28’le nehre'), kind: 'sprint', laps: 1, medals: { bronze: 75, silver: 56.5, gold: 46.5, author: 41.6 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./lisbon').then((m) => m.default),
  },
  {
    id: 'cascais', name: L('Cascais', 'Cascais'),
    blurb: L('A clear Atlantic morning west of Lisbon. Skim the swell into the Boca do Inferno and pull up through its spray, carve around the striped lighthouse of Santa Marta, shoot under the bridge of the cove past the palace tower, slalom the masts of the marina. In 1930 the occultist Aleister Crowley faked his own death at the Boca, helped by the poet Fernando Pessoa.', 'Lizbon\'un batısında açık bir Atlantik sabahı. Dalgaları sıyırarak Boca do Inferno\'ya gir, serpintinin içinden yukarı çek, çizgili Santa Marta fenerinin etrafında dön, saray kulesinin yanından koyun köprüsünün altından geç, marinadaki direklerin arasında slalom at. 1930\'da okültist Aleister Crowley, şair Fernando Pessoa\'nın yardımıyla burada kendi ölümünü sahnelemişti.'),
    category: 'cinematic', scale: 'large', difficulty: 3, tags: ['world', 'sea', 'cliffs', 'town', 'surf', 'gaps', 'race'], drone: 'vanta-5-freestyle', size_m: 860,
    courses: [
      { id: 'boca', name: L('Hell\'s Mouth to the cove', 'Boca\'dan koya'), kind: 'sprint', laps: 1, medals: { bronze: 59.5, silver: 45, gold: 37, author: 33 }, drone: 'vanta-5-freestyle' },
      { id: 'marina', name: L('Marina circuit', 'Marina turu'), kind: 'race', laps: 2, medals: { bronze: 115.5, silver: 86.5, gold: 71.7, author: 64 }, drone: 'race-5' },
    ],
    load: () => import('./cascais').then((m) => m.default),
  },
];

// Maps by players, see src/maps/community/README.md
MAPS.push(...COMMUNITY);
