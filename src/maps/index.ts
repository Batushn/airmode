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
      { id: 'club', name: L('Club circuit', 'Kulüp parkuru'), kind: 'race', laps: 3, medals: { bronze: 90, silver: 66, gold: 51, author: 43 }, drone: 'race-5' },
      { id: 'tour', name: L('Obstacle tour', 'Engel turu'), kind: 'sprint', laps: 1, medals: { bronze: 42, silver: 28, gold: 20.5, author: 16.5 }, drone: 'race-5' },
    ],
    load: () => import('./proving-ground').then((m) => m.default),
  },
  {
    id: 'meadow-gp', name: L('Meadow GP', 'Çayır GP'),
    blurb: L('Club race day in a summer valley. The course is mown through high grass, over the oak hill and around a tethered balloon.', 'Yaz vadisinde kulüp yarış günü. Parkur yüksek otların içinden biçilmiş; meşeli tepenin üstünden ve iple bağlı balonun yanından geçiyor.'),
    category: 'race', scale: 'normal', difficulty: 2, tags: ['race', 'open', 'nature', 'summer'], drone: 'race-5', size_m: 250,
    courses: [
      { id: 'gp', name: L('Meadow Grand Prix', 'Çayır Grand Prix'), kind: 'race', laps: 3, medals: { bronze: 93.5, silver: 70, gold: 58, author: 52 }, drone: 'race-5' },
      { id: 'cup', name: L('Pylon Cup', 'Direk Kupası'), kind: 'race', laps: 2, medals: { bronze: 65, silver: 48.5, gold: 40.3, author: 36 }, drone: 'race-5' },
      { id: 'farm', name: L('Farm run', 'Köy turu'), kind: 'sprint', laps: 1, medals: { bronze: 37.8, silver: 28.3, gold: 23.5, author: 21 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./meadow-gp').then((m) => m.default),
  },
  {
    id: 'bando-9', name: L('Bando 9', 'Bando 9'),
    blurb: L('Factory no. 9 has been empty for decades. Three floors of open windows, a corner that fell down, a lift shaft, and a chimney with a way in at the top and a way out at the foot.', '9 numaralı fabrika yıllardır boş. Üç kat açık pencere, çökmüş bir köşe, asansör boşluğu ve tepesinden girilip dibinden çıkılan bir baca.'),
    category: 'freestyle', scale: 'normal', difficulty: 3, tags: ['bando', 'freestyle', 'dive', 'indoor'], drone: 'vanta-5-freestyle', size_m: 250,
    courses: [
      { id: 'yard', name: L('Works circuit', 'Fabrika turu'), kind: 'race', laps: 3, medals: { bronze: 97.7, silver: 73.3, gold: 60.8, author: 54.3 }, drone: 'race-5' },
      { id: 'floors', name: L('Floor by floor', 'Kat kat'), kind: 'sprint', laps: 1, medals: { bronze: 28.4, silver: 21.3, gold: 17.7, author: 15.8 }, drone: 'race-5' },
      { id: 'flue', name: L('Down the flue', 'Baca dalışı'), kind: 'freestyle_line', laps: 1, medals: { bronze: 27.4, silver: 20.5, gold: 17, author: 15.2 }, drone: 'race-5' },
    ],
    load: () => import('./bando-9').then((m) => m.default),
  },
  {
    id: 'container-port', name: L('Container Port', 'Konteyner Limanı'),
    blurb: L('Sunset over a terminal that never stops. Rip the canyons between the stacks, thread the open boxes and dive the big red crane down to the water.', 'Hiç durmayan bir terminalde gün batımı. İstiflerin arasındaki kanyonlarda gazla, açık konteynerlerin içinden geç, büyük kırmızı vinçten suya dal.'),
    category: 'freestyle', scale: 'normal', difficulty: 3, tags: ['industrial', 'gaps', 'dive', 'sunset', 'race'], drone: 'vanta-5-freestyle', size_m: 500,
    courses: [
      { id: 'terminal', name: L('Terminal circuit', 'Terminal turu'), kind: 'race', laps: 2, medals: { bronze: 67.7, silver: 50.8, gold: 42.1, author: 37.6 }, drone: 'race-5' },
      { id: 'crane-dive', name: L('Crane dive', 'Vinç dalışı'), kind: 'freestyle_line', laps: 1, medals: { bronze: 49.9, silver: 37.4, gold: 31, author: 27.7 }, drone: 'vanta-5-freestyle' },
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
      { id: 'brook', name: L('Down the brook', 'Dereden aşağı'), kind: 'sprint', laps: 1, medals: { bronze: 55.5, silver: 41.5, gold: 34.3, author: 30.6 }, drone: 'race-5' },
    ],
    load: () => import('./pine-run').then((m) => m.default),
  },
  {
    id: 'alpine-dive', name: L('Alpine Dive', 'Alp Dalışı'),
    blurb: L('Four hundred metres of snow and rock below the cable car station. Surf the couloirs, dive under the footbridge and pull out over the frozen tarn.', 'Teleferik istasyonunun altında dört yüz metre kar ve kaya. Kulvarlarda kay, asma köprünün altından dal, donmuş gölün üstünde topla.'),
    category: 'cinematic', scale: 'large', difficulty: 3, tags: ['mountain', 'snow', 'dive', 'surf', 'long range'], drone: 'vanta-5-freestyle', size_m: 1600,
    courses: [
      { id: 'dive', name: L('The Dive', 'Büyük Dalış'), kind: 'sprint', laps: 1, medals: { bronze: 69, silver: 52, gold: 43, author: 38.5 }, drone: 'vanta-5-freestyle' },
      { id: 'summit', name: L('Summit to ice', 'Zirveden buza'), kind: 'freestyle_line', laps: 1, medals: { bronze: 92, silver: 69, gold: 57, author: 51 }, drone: 'vanta-5-freestyle' },
      { id: 'ice-gp', name: L('Tarn Grand Prix', 'Buz Gölü Grand Prix'), kind: 'race', laps: 3, medals: { bronze: 124, silver: 93, gold: 77, author: 69 }, drone: 'race-5' },
    ],
    load: () => import('./alpine-dive').then((m) => m.default),
  },
  {
    id: 'red-canyon', name: L('Red Canyon', 'Kızıl Kanyon'),
    blurb: L('A river bend between walls of red sandstone: a needle with a window, a slot barely wider than a car, a cave with a hole in its roof and a railway trestle that lost its middle.', 'Kızıl kumtaşı duvarlar arasında bir nehir kıvrımı: penceresi olan bir kaya iğnesi, bir arabadan az geniş bir yarık, tavanı delik bir mağara ve ortası çökmüş eski demiryolu köprüsü.'),
    category: 'freestyle', scale: 'large', difficulty: 3, tags: ['canyon', 'freestyle', 'long-range', 'dive', 'desert'], drone: 'vanta-5-freestyle', size_m: 1024,
    courses: [
      { id: 'loop', name: L('Canyon loop', 'Kanyon turu'), kind: 'race', laps: 2, medals: { bronze: 162.5, silver: 122, gold: 100.9, author: 90.1 }, drone: 'race-5' },
      { id: 'iron', name: L('High iron', 'Yüksek demiryolu'), kind: 'sprint', laps: 1, medals: { bronze: 82, silver: 61.5, gold: 51.1, author: 45.6 }, drone: 'vanta-5-freestyle' },
      { id: 'drift', name: L('Miner’s way', 'Madenci yolu'), kind: 'sprint', laps: 1, medals: { bronze: 50.5, silver: 38, gold: 31.4, author: 28.1 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./red-canyon').then((m) => m.default),
  },
  {
    id: 'night-circuit', name: L('Night Circuit', 'Gece Pisti'),
    blurb: L('Final night in a small stadium, sold out. Rip the pitch between LED gates, cut through the concourse under the main stand, shoot out of the tunnel and dive the halo.', 'Küçük bir stadyumda final gecesi, biletler tükendi. LED kapıların arasından sahayı geç, ana tribünün altındaki koridora dal, tünelden fırla ve halkadan aşağı in.'),
    category: 'race', scale: 'normal', difficulty: 3, tags: ['race', 'night', 'stadium', 'led', 'dive'], drone: 'race-5', size_m: 180,
    courses: [
      { id: 'gp', name: L('Night Grand Prix', 'Gece Grand Prix'), kind: 'race', laps: 3, medals: { bronze: 95, silver: 71.5, gold: 59.5, author: 53 }, drone: 'race-5' },
      { id: 'show', name: L('Show run', 'Gösteri turu'), kind: 'sprint', laps: 1, medals: { bronze: 35.5, silver: 26.8, gold: 22.2, author: 19.8 }, drone: 'vanta-5-freestyle' },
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
      { id: 'site', name: L('Site lap', 'Şantiye turu'), kind: 'race', laps: 3, medals: { bronze: 90, silver: 67.5, gold: 56, author: 50 }, drone: 'race-5' },
      { id: 'topping', name: L('Topping out', 'Son kat'), kind: 'sprint', laps: 1, medals: { bronze: 30, silver: 22.5, gold: 18.7, author: 16.7 }, drone: 'race-5' },
    ],
    load: () => import('./highrise-site').then((m) => m.default),
  },
  {
    id: 'lighthouse-cape', name: L('Lighthouse Cape', 'Fener Burnu'),
    blurb: L('The last hour of light on a cape the sea has almost cut off. Thread the Needle\'s Eye, shoot the cleft under the old bridge and dive the lighthouse down to the surf.', 'Denizin karadan neredeyse kopardığı bir burunda günün son ışığı. İğne Deliği\'nden geç, eski köprünün altındaki yarıktan gazla, fenerin tepesinden dalgalara dal.'),
    category: 'cinematic', scale: 'large', difficulty: 3, tags: ['sea', 'cliffs', 'dive', 'gaps', 'sunset', 'surf'], drone: 'vanta-5-freestyle', size_m: 900,
    courses: [
      { id: 'coast', name: L('Coast line', 'Sahil hattı'), kind: 'sprint', laps: 1, medals: { bronze: 52.5, silver: 39.5, gold: 32.5, author: 29 }, drone: 'vanta-5-freestyle' },
      { id: 'keeper', name: L("Keeper's round", 'Fenerci turu'), kind: 'race', laps: 3, medals: { bronze: 116.5, silver: 87.5, gold: 72.4, author: 64.7 }, drone: 'race-5' },
      { id: 'dive', name: L("Keeper's dive", 'Fener dalışı'), kind: 'freestyle_line', laps: 1, medals: { bronze: 39.5, silver: 29.5, gold: 24.5, author: 21.9 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./lighthouse-cape').then((m) => m.default),
  },
  {
    id: 'iron-bridge', name: L('Iron Bridge', 'Demir Köprü'),
    blurb: L('First light over a strait full of fog, and the big bridge is closed for painting. Surf the main cables, thread the towers, shoot the car deck of the ferry and slalom the piers of the bridge that was here before.', 'Sis dolu bir boğazda günün ilk ışığı; büyük köprü boya için trafiğe kapalı. Ana kablolarda sörf yap, kulelerin arasından geç, vapurun araç güvertesine dal, eski köprünün ayakları arasında slalom at.'),
    category: 'freestyle', scale: 'large', difficulty: 3, tags: ['bridge', 'water', 'fog', 'dawn', 'dive', 'surf', 'gaps'], drone: 'vanta-5-freestyle', size_m: 1024,
    courses: [
      { id: 'gp', name: L('Strait Grand Prix', 'Boğaz Grand Prix'), kind: 'race', laps: 2, medals: { bronze: 133, silver: 100, gold: 82.8, author: 73.9 }, drone: 'race-5' },
      { id: 'cable', name: L('Cable surf', 'Kablo sörfü'), kind: 'freestyle_line', laps: 1, medals: { bronze: 71.5, silver: 53.5, gold: 44.4, author: 39.6 }, drone: 'vanta-5-freestyle' },
      { id: 'crossing', name: L('Old crossing', 'Eski geçit'), kind: 'sprint', laps: 1, medals: { bronze: 45, silver: 34, gold: 27.9, author: 24.9 }, drone: 'race-5' },
    ],
    load: () => import('./iron-bridge').then((m) => m.default),
  },
  {
    id: 'parkade', name: L('Parkade', 'Kat Otoparkı'),
    blurb: L('Rain has just stopped and the neon is on. Wind up the spiral ramp, rip a deck between parked cars, dive the light well from the roof and come out on a street that shines like glass.', 'Yağmur yeni dindi, neonlar yandı. Spiral rampadan döne döne çık, park etmiş arabaların arasından katı baştan sona geç, çatıdan ışıklığa dal ve cam gibi parlayan sokağa fırla.'),
    category: 'freestyle', scale: 'normal', difficulty: 3, tags: ['city', 'neon', 'dusk', 'dive', 'gaps', 'indoor'], drone: 'vanta-5-freestyle', size_m: 160,
    courses: [
      { id: 'decks', name: L('Deck by deck', 'Kat kat'), kind: 'race', laps: 2, medals: { bronze: 99, silver: 74.5, gold: 61.5, author: 54.9 }, drone: 'race-5' },
      { id: 'block', name: L('Round the block', 'Blok turu'), kind: 'race', laps: 3, medals: { bronze: 85, silver: 64, gold: 52.9, author: 47.2 }, drone: 'race-5' },
      { id: 'crown', name: L('Crown dive', 'Taç dalışı'), kind: 'freestyle_line', laps: 1, medals: { bronze: 31, silver: 23, gold: 19.1, author: 17 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./parkade').then((m) => m.default),
  },
  {
    id: 'skate-plaza', name: L('Skate Plaza', 'Kaykay Meydanı'),
    blurb: L('A concrete park under the arches of the old tramway. Carve the snake run, drop into the pool, shoot the full pipe and race the yellow tram along the viaduct.', 'Eski tramvay kemerlerinin altında beton bir park. Yılan kanalında kıvrıl, havuza dal, tam borunun içinden fırla, viyadükte sarı tramvayla yarış.'),
    category: 'freestyle', scale: 'normal', difficulty: 2, tags: ['freestyle', 'city', 'skatepark', 'surf', 'gaps', 'race'], drone: 'vanta-5-freestyle', size_m: 180,
    courses: [
      { id: 'gp', name: L('Plaza Grand Prix', 'Meydan Grand Prix'), kind: 'race', laps: 3, medals: { bronze: 121.5, silver: 91, gold: 75.4, author: 67.3 }, drone: 'race-5' },
      { id: 'session', name: L('Evening session', 'Akşam seansı'), kind: 'freestyle_line', laps: 1, medals: { bronze: 23.5, silver: 17.5, gold: 14.5, author: 12.9 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./skate-plaza').then((m) => m.default),
  },
  {
    id: 'wind-farm', name: L('Wind Farm', 'Rüzgâr Çiftliği'),
    blurb: L('Last light over rolling wheat. Slalom the towers along the ridge, thread the tower sections on the building site, drop off a nacelle a hundred metres above the farm and time the gap between the blades.', 'Dalgalı buğday tarlalarında günün son ışığı. Sırt boyunca kulelerin arasında slalom yap, şantiyedeki kule parçalarının içinden geç, çiftliğin yüz metre üstündeki naselden aşağı bırak ve kanatların arasındaki boşluğu kolla.'),
    category: 'cinematic', scale: 'large', difficulty: 3, tags: ['open', 'cinematic', 'long range', 'dive', 'golden hour', 'race'], drone: 'vanta-5-freestyle', size_m: 1280,
    courses: [
      { id: 'ridge', name: L('Ridge run', 'Sırt turu'), kind: 'sprint', laps: 1, medals: { bronze: 107.5, silver: 81, gold: 66.9, author: 59.7 }, drone: 'vanta-5-freestyle' },
      { id: 'harvest', name: L('Harvest Grand Prix', 'Hasat Grand Prix'), kind: 'race', laps: 3, medals: { bronze: 138, silver: 103.5, gold: 85.8, author: 76.6 }, drone: 'race-5' },
      { id: 'drop', name: L('Nacelle drop', 'Nasel dalışı'), kind: 'freestyle_line', laps: 1, medals: { bronze: 51.5, silver: 39, gold: 32, author: 28.6 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./wind-farm').then((m) => m.default),
  },
  {
    id: 'quarry', name: L('Quarry', 'Taş Ocağı'),
    blurb: L('White limestone, a turquoise sump and nobody at work on Saturdays. Drop off the terrace, skim the water, shoot the tunnel in the rib and climb the haul road back up.', 'Bembeyaz kireç taşı, dibinde turkuaz bir göl ve cumartesi günü kimsenin olmadığı bir ocak. Terastan aşağı bırak, suyu sıyır, kaya perdesindeki tünelden geç, kamyon yolundan yukarı tırman.'),
    category: 'freestyle', scale: 'normal', difficulty: 3, tags: ['quarry', 'industrial', 'dive', 'gaps', 'water', 'race'], drone: 'vanta-5-freestyle', size_m: 500,
    courses: [
      { id: 'pit', name: L('Pit lap', 'Ocak turu'), kind: 'race', laps: 3, medals: { bronze: 110, silver: 82.5, gold: 68.3, author: 61 }, drone: 'race-5' },
      { id: 'haul', name: L('Haul road', 'Kamyon yolu'), kind: 'sprint', laps: 1, medals: { bronze: 63.5, silver: 48, gold: 39.5, author: 35.3 }, drone: 'vanta-5-freestyle' },
      { id: 'belt', name: L('Belt line', 'Bant hattı'), kind: 'freestyle_line', laps: 1, medals: { bronze: 49.5, silver: 37, gold: 30.7, author: 27.4 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./quarry').then((m) => m.default),
  },
  {
    id: 'whoop-house', name: L('Whoop House', 'Whoop Evi'),
    blurb: L('Nobody is home and the batteries are full. Two floors, eight rooms and a garden door left open: through the bookshelf, up the stairs, out of the bedroom window.', 'Evde kimse yok, piller dolu. İki kat, sekiz oda ve açık kalmış bir bahçe kapısı: kitaplığın içinden geç, merdivenden tırman, yatak odasının penceresinden salona dal.'),
    category: 'indoor', scale: 'whoop', difficulty: 2, tags: ['whoop', 'indoor', 'house', 'gaps', 'autumn'], drone: 'whoop-65', size_m: 16,
    courses: [
      { id: 'ground', name: L('Ground Floor GP', 'Zemin Kat GP'), kind: 'whoop', laps: 3, medals: { bronze: 52.5, silver: 39.5, gold: 32.7, author: 29.2 }, drone: 'whoop-65' },
      { id: 'stairs', name: L('Up the stairs', 'Merdiven turu'), kind: 'whoop', laps: 3, medals: { bronze: 53, silver: 39.5, gold: 32.8, author: 29.3 }, drone: 'whoop-65' },
      { id: 'house', name: L('Round the house', 'Bütün ev'), kind: 'sprint', laps: 1, medals: { bronze: 26, silver: 19.5, gold: 16.1, author: 14.4 }, drone: 'whoop-75' },
    ],
    load: () => import('./whoop-house').then((m) => m.default),
  },
  {
    id: 'office-hours', name: L('After Hours', 'Mesai Sonrası'),
    blurb: L('Everybody went home, the seventh floor is yours. Race between the desks, slip into the ceiling void, dive into the server room and take the terrace at full throttle.', 'Herkes evine gitti, yedinci kat senin. Masaların arasında yarış, asma tavanın içine gir, sunucu odasına dal, terası gaz kesmeden geç.'),
    category: 'indoor', scale: 'whoop', difficulty: 3, tags: ['whoop', 'indoor', 'office', 'night', 'gaps', 'race'], drone: 'whoop-65', size_m: 32,
    courses: [
      { id: 'shift', name: L('Late Shift GP', 'Fazla Mesai GP'), kind: 'whoop', laps: 3, medals: { bronze: 67.5, silver: 51, gold: 41.9, author: 37.5 }, drone: 'whoop-65' },
      { id: 'void', name: L('Ceiling job', 'Tavan arası'), kind: 'whoop', laps: 3, medals: { bronze: 66, silver: 49.5, gold: 41, author: 36.6 }, drone: 'whoop-65' },
      { id: 'floor', name: L('Round the floor', 'Kat turu'), kind: 'sprint', laps: 1, medals: { bronze: 33, silver: 24.5, gold: 20.3, author: 18.1 }, drone: 'whoop-75' },
    ],
    load: () => import('./office-hours').then((m) => m.default),
  },
  {
    id: 'rooftops', name: L('Rooftops', 'Çatılar'),
    blurb: L('Blue hour, ninety metres above the traffic. Take off from the helipad, jump from roof to roof, shoot the gap under the sky bridge and drop into a canyon of neon.', 'Mavi saat, trafiğin doksan metre üstü. Helikopter pistinden kalk, çatıdan çatıya atla, gök köprüsünün altındaki boşluğa dal, neon ışıklı kanyona bırak kendini.'),
    category: 'freestyle', scale: 'normal', difficulty: 4, tags: ['city', 'night', 'dive', 'gaps', 'neon', 'race'], drone: 'vanta-5-freestyle', size_m: 500,
    courses: [
      { id: 'roofs', name: L('Rooftop GP', 'Çatı Grand Prix'), kind: 'race', laps: 3, medals: { bronze: 123.5, silver: 92.5, gold: 76.7, author: 68.5 }, drone: 'race-5' },
      { id: 'drop', name: L('Canyon drop', 'Kanyon dalışı'), kind: 'sprint', laps: 1, medals: { bronze: 39.5, silver: 29.5, gold: 24.5, author: 21.8 }, drone: 'vanta-5-freestyle' },
      { id: 'street', name: L('Street level', 'Sokak seviyesi'), kind: 'race', laps: 3, medals: { bronze: 69.5, silver: 52, gold: 43.1, author: 38.5 }, drone: 'race-5' },
    ],
    load: () => import('./rooftops').then((m) => m.default),
  },
  {
    id: 'cold-towers', name: L('Cold Towers', 'Soğuk Kuleler'),
    blurb: L('The last coal went up the belts four winters ago. Dive a cooling tower from rim to basin, shoot through the holes the wreckers left, and rip the turbine hall while the snow comes in through the roof.', 'Son kömür dört kış önce yandı. Soğutma kulesine tepesinden dal, yıkım ekibinin açtığı deliklerden geç, çatısından kar yağan türbin holünde gazı kökle.'),
    category: 'freestyle', scale: 'large', difficulty: 3, tags: ['industrial', 'snow', 'dive', 'bando', 'gaps', 'race'], drone: 'vanta-5-freestyle', size_m: 700,
    courses: [
      { id: 'works', name: L('Works lap', 'Santral turu'), kind: 'race', laps: 2, medals: { bronze: 112, silver: 84, gold: 70, author: 62.5 }, drone: 'race-5' },
      { id: 'three', name: L('Three towers', 'Üç kule'), kind: 'sprint', laps: 1, medals: { bronze: 85.5, silver: 64, gold: 53, author: 47.5 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./cold-towers').then((m) => m.default),
  },
];

// Maps by players, see src/maps/community/README.md
MAPS.push(...COMMUNITY);
