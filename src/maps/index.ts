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
    category: 'freestyle', scale: 'normal', difficulty: 3, tags: ['bando', 'freestyle', 'dive', 'indoor'], drone: 'race-5', size_m: 250,
    courses: [
      { id: 'yard', name: L('Works circuit', 'Fabrika turu'), kind: 'race', laps: 3, medals: { bronze: 99.5, silver: 74.6, gold: 62, author: 55.3 }, drone: 'race-5' },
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
      { id: 'gp', name: L('Night Grand Prix', 'Gece Grand Prix'), kind: 'race', laps: 3, medals: { bronze: 99, silver: 74, gold: 61.5, author: 55 }, drone: 'race-5' },
      { id: 'show', name: L('Show run', 'Gösteri turu'), kind: 'sprint', laps: 1, medals: { bronze: 35.5, silver: 26.8, gold: 22.2, author: 19.8 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./night-circuit').then((m) => m.default),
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
    id: 'wind-farm', name: L('Wind Farm', 'Rüzgâr Çiftliği'),
    blurb: L('Last light over rolling wheat. Slalom the towers along the ridge, thread the tower sections on the building site, drop off a nacelle a hundred metres above the farm and time the gap between the blades.', 'Dalgalı buğday tarlalarında günün son ışığı. Sırt boyunca kulelerin arasında slalom yap, şantiyedeki kule parçalarının içinden geç, çiftliğin yüz metre üstündeki naselden aşağı bırak ve kanatların arasındaki boşluğu kolla.'),
    category: 'cinematic', scale: 'large', difficulty: 3, tags: ['open', 'cinematic', 'long range', 'dive', 'golden hour', 'race'], drone: 'vanta-5-freestyle', size_m: 1280,
    courses: [
      { id: 'ridge', name: L('Ridge run', 'Sırt turu'), kind: 'sprint', laps: 1, medals: { bronze: 126, silver: 94, gold: 78, author: 70 }, drone: 'vanta-5-freestyle' },
      { id: 'harvest', name: L('Harvest Grand Prix', 'Hasat Grand Prix'), kind: 'race', laps: 3, medals: { bronze: 126, silver: 94, gold: 78, author: 70 }, drone: 'race-5' },
      { id: 'drop', name: L('Nacelle drop', 'Nasel dalışı'), kind: 'freestyle_line', laps: 1, medals: { bronze: 72, silver: 54, gold: 45, author: 40 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./wind-farm').then((m) => m.default),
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
      { id: 'shift', name: L('Late Shift GP', 'Fazla Mesai GP'), kind: 'whoop', laps: 3, medals: { bronze: 100, silver: 75, gold: 62, author: 55 }, drone: 'whoop-65' },
      { id: 'void', name: L('Ceiling job', 'Tavan arası'), kind: 'whoop', laps: 3, medals: { bronze: 80, silver: 60, gold: 50, author: 44 }, drone: 'whoop-65' },
      { id: 'floor', name: L('Round the floor', 'Kat turu'), kind: 'sprint', laps: 1, medals: { bronze: 40, silver: 30, gold: 25, author: 22 }, drone: 'whoop-75' },
    ],
    load: () => import('./office-hours').then((m) => m.default),
  },
  {
    id: 'cold-towers', name: L('Cold Towers', 'Soğuk Kuleler'),
    blurb: L('The last coal went up the belts four winters ago. Dive a cooling tower from rim to basin, shoot through the holes the wreckers left, and rip the turbine hall while the snow comes in through the roof.', 'Son kömür dört kış önce yandı. Soğutma kulesine tepesinden dal, yıkım ekibinin açtığı deliklerden geç, çatısından kar yağan türbin holünde gazı kökle.'),
    category: 'freestyle', scale: 'large', difficulty: 3, tags: ['industrial', 'snow', 'dive', 'bando', 'gaps', 'race'], drone: 'vanta-5-freestyle', size_m: 700,
    courses: [
      { id: 'works', name: L('Works lap', 'Santral turu'), kind: 'race', laps: 2, medals: { bronze: 108, silver: 81, gold: 67, author: 60 }, drone: 'race-5' },
      { id: 'three', name: L('Three towers', 'Üç kule'), kind: 'sprint', laps: 1, medals: { bronze: 84.5, silver: 63.5, gold: 52.5, author: 47 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./cold-towers').then((m) => m.default),
  },
];

// Maps by players, see src/maps/community/README.md
MAPS.push(...COMMUNITY);
