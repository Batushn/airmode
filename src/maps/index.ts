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
      { id: 'farm', name: L('Farm run', 'Köy turu'), kind: 'sprint', laps: 1, medals: { bronze: 37, silver: 27.5, gold: 23, author: 20.5 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./meadow-gp').then((m) => m.default),
  },
  {
    id: 'bando-9', name: L('Bando 9', 'Bando 9'),
    blurb: L('Factory no. 9 has been empty for decades. Three floors of open windows, a corner that fell down, a lift shaft, and a chimney with a way in at the top and a way out at the foot.', '9 numaralı fabrika yıllardır boş. Üç kat açık pencere, çökmüş bir köşe, asansör boşluğu ve tepesinden girilip dibinden çıkılan bir baca.'),
    category: 'freestyle', scale: 'normal', difficulty: 3, tags: ['bando', 'freestyle', 'dive', 'indoor'], drone: 'race-5', size_m: 250,
    courses: [
      { id: 'yard', name: L('Works circuit', 'Fabrika turu'), kind: 'race', laps: 3, medals: { bronze: 95, silver: 71.5, gold: 59.4, author: 53 }, drone: 'race-5' },
      { id: 'floors', name: L('Floor by floor', 'Kat kat'), kind: 'sprint', laps: 1, medals: { bronze: 26, silver: 19.4, gold: 16.1, author: 14.4 }, drone: 'race-5' },
      { id: 'flue', name: L('Down the flue', 'Baca dalışı'), kind: 'freestyle_line', laps: 1, medals: { bronze: 24.8, silver: 18.6, gold: 15.5, author: 13.8 }, drone: 'race-5' },
    ],
    load: () => import('./bando-9').then((m) => m.default),
  },
  {
    id: 'container-port', name: L('Container Port', 'Konteyner Limanı'),
    blurb: L('Sunset over a terminal that never stops. Rip the canyons between the stacks, thread the open boxes and dive the big red crane down to the water.', 'Hiç durmayan bir terminalde gün batımı. İstiflerin arasındaki kanyonlarda gazla, açık konteynerlerin içinden geç, büyük kırmızı vinçten suya dal.'),
    category: 'freestyle', scale: 'normal', difficulty: 3, tags: ['industrial', 'gaps', 'dive', 'sunset', 'race'], drone: 'vanta-5-freestyle', size_m: 500,
    courses: [
      { id: 'terminal', name: L('Terminal circuit', 'Terminal turu'), kind: 'race', laps: 2, medals: { bronze: 65.7, silver: 49.3, gold: 40.9, author: 36.5 }, drone: 'race-5' },
      { id: 'crane-dive', name: L('Crane dive', 'Vinç dalışı'), kind: 'freestyle_line', laps: 1, medals: { bronze: 45.9, silver: 34.4, gold: 28.6, author: 25.5 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./container-port').then((m) => m.default),
  },
  {
    id: 'alpine-dive', name: L('Alpine Dive', 'Alp Dalışı'),
    blurb: L('Four hundred metres of snow and rock below the cable car station. Surf the couloirs, dive under the footbridge and pull out over the frozen tarn.', 'Teleferik istasyonunun altında dört yüz metre kar ve kaya. Kulvarlarda kay, asma köprünün altından dal, donmuş gölün üstünde topla.'),
    category: 'cinematic', scale: 'large', difficulty: 3, tags: ['mountain', 'snow', 'dive', 'surf', 'long range'], drone: 'vanta-5-freestyle', size_m: 1600,
    courses: [
      { id: 'dive', name: L('The Dive', 'Büyük Dalış'), kind: 'sprint', laps: 1, medals: { bronze: 76, silver: 57, gold: 47, author: 42 }, drone: 'vanta-5-freestyle' },
      { id: 'summit', name: L('Summit to ice', 'Zirveden buza'), kind: 'freestyle_line', laps: 1, medals: { bronze: 90, silver: 67.5, gold: 56, author: 50 }, drone: 'vanta-5-freestyle' },
      { id: 'ice-gp', name: L('Tarn Grand Prix', 'Buz Gölü Grand Prix'), kind: 'race', laps: 3, medals: { bronze: 120, silver: 90, gold: 74.5, author: 66.5 }, drone: 'race-5' },
    ],
    load: () => import('./alpine-dive').then((m) => m.default),
  },
  {
    id: 'red-canyon', name: L('Red Canyon', 'Kızıl Kanyon'),
    blurb: L('A river bend between walls of red sandstone: a needle with a window, a slot barely wider than a car, a cave with a hole in its roof and a railway trestle that lost its middle.', 'Kızıl kumtaşı duvarlar arasında bir nehir kıvrımı: penceresi olan bir kaya iğnesi, bir arabadan az geniş bir yarık, tavanı delik bir mağara ve ortası çökmüş eski demiryolu köprüsü.'),
    category: 'freestyle', scale: 'large', difficulty: 3, tags: ['canyon', 'freestyle', 'long-range', 'dive', 'desert'], drone: 'vanta-5-freestyle', size_m: 1024,
    courses: [
      { id: 'loop', name: L('Canyon loop', 'Kanyon turu'), kind: 'race', laps: 2, medals: { bronze: 155, silver: 116, gold: 96.5, author: 86 }, drone: 'race-5' },
      { id: 'iron', name: L('High iron', 'Yüksek demiryolu'), kind: 'sprint', laps: 1, medals: { bronze: 76, silver: 57, gold: 47, author: 42 }, drone: 'vanta-5-freestyle' },
      { id: 'drift', name: L('Miner’s way', 'Madenci yolu'), kind: 'sprint', laps: 1, medals: { bronze: 47.5, silver: 35.5, gold: 29.5, author: 26.3 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./red-canyon').then((m) => m.default),
  },
  {
    id: 'night-circuit', name: L('Night Circuit', 'Gece Pisti'),
    blurb: L('Final night in a small stadium, sold out. Rip the pitch between LED gates, cut through the concourse under the main stand, shoot out of the tunnel and dive the halo.', 'Küçük bir stadyumda final gecesi, biletler tükendi. LED kapıların arasından sahayı geç, ana tribünün altındaki koridora dal, tünelden fırla ve halkadan aşağı in.'),
    category: 'race', scale: 'normal', difficulty: 3, tags: ['race', 'night', 'stadium', 'led', 'dive'], drone: 'race-5', size_m: 180,
    courses: [
      { id: 'gp', name: L('Night Grand Prix', 'Gece Grand Prix'), kind: 'race', laps: 3, medals: { bronze: 93, silver: 70, gold: 58, author: 52 }, drone: 'race-5' },
      { id: 'show', name: L('Show run', 'Gösteri turu'), kind: 'sprint', laps: 1, medals: { bronze: 35, silver: 26.3, gold: 21.8, author: 19.5 }, drone: 'vanta-5-freestyle' },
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
    id: 'whoop-house', name: L('Whoop House', 'Whoop Evi'),
    blurb: L('Nobody is home and the batteries are full. Two floors, eight rooms and a garden door left open: through the bookshelf, up the stairs, out of the bedroom window.', 'Evde kimse yok, piller dolu. İki kat, sekiz oda ve açık kalmış bir bahçe kapısı: kitaplığın içinden geç, merdivenden tırman, yatak odasının penceresinden salona dal.'),
    category: 'indoor', scale: 'whoop', difficulty: 2, tags: ['whoop', 'indoor', 'house', 'gaps', 'autumn'], drone: 'whoop-65', size_m: 16,
    courses: [
      { id: 'ground', name: L('Ground Floor GP', 'Zemin Kat GP'), kind: 'whoop', laps: 3, medals: { bronze: 52, silver: 39, gold: 32.4, author: 29 }, drone: 'whoop-65' },
      { id: 'stairs', name: L('Up the stairs', 'Merdiven turu'), kind: 'whoop', laps: 3, medals: { bronze: 52, silver: 39, gold: 32.4, author: 29 }, drone: 'whoop-65' },
      { id: 'house', name: L('Round the house', 'Bütün ev'), kind: 'sprint', laps: 1, medals: { bronze: 20.5, silver: 15.4, gold: 12.8, author: 11.4 }, drone: 'whoop-75' },
    ],
    load: () => import('./whoop-house').then((m) => m.default),
  },
];

// Maps by players, see src/maps/community/README.md
MAPS.push(...COMMUNITY);
