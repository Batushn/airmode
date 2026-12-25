// All maps in the order of docs/MAPS.md. Menus read this list, the map itself is loaded when it is flown.
// The metadata repeats what the map file says (tests/training-map.test.ts compares them), so that menus do not have to load the maps.
import { L } from '../core/i18n';
import type { MapEntry } from '../core/types';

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
      { id: 'gp', name: L('Meadow Grand Prix', 'Çayır Grand Prix'), kind: 'race', laps: 3, medals: { bronze: 108, silver: 81, gold: 67, author: 60 }, drone: 'race-5' },
      { id: 'cup', name: L('Pylon Cup', 'Direk Kupası'), kind: 'race', laps: 2, medals: { bronze: 76, silver: 57, gold: 47, author: 42 }, drone: 'race-5' },
      { id: 'farm', name: L('Farm run', 'Köy turu'), kind: 'sprint', laps: 1, medals: { bronze: 45, silver: 34, gold: 28, author: 25 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./meadow-gp').then((m) => m.default),
  },
  {
    id: 'bando-9', name: L('Bando 9', 'Bando 9'),
    blurb: L('Factory no. 9 has been empty for decades. Three floors of open windows, a corner that fell down, a lift shaft, and a chimney with a way in at the top and a way out at the foot.', '9 numaralı fabrika yıllardır boş. Üç kat açık pencere, çökmüş bir köşe, asansör boşluğu ve tepesinden girilip dibinden çıkılan bir baca.'),
    category: 'freestyle', scale: 'normal', difficulty: 3, tags: ['bando', 'freestyle', 'dive', 'indoor'], drone: 'race-5', size_m: 250,
    courses: [
      { id: 'yard', name: L('Works circuit', 'Fabrika turu'), kind: 'race', laps: 3, medals: { bronze: 110, silver: 82, gold: 68, author: 60 }, drone: 'race-5' },
      { id: 'floors', name: L('Floor by floor', 'Kat kat'), kind: 'sprint', laps: 1, medals: { bronze: 54, silver: 40, gold: 33.6, author: 30 }, drone: 'race-5' },
      { id: 'flue', name: L('Down the flue', 'Baca dalışı'), kind: 'freestyle_line', laps: 1, medals: { bronze: 36, silver: 27, gold: 22.4, author: 20 }, drone: 'race-5' },
    ],
    load: () => import('./bando-9').then((m) => m.default),
  },
  {
    id: 'container-port', name: L('Container Port', 'Konteyner Limanı'),
    blurb: L('Sunset over a terminal that never stops. Rip the canyons between the stacks, thread the open boxes and dive the big red crane down to the water.', 'Hiç durmayan bir terminalde gün batımı. İstiflerin arasındaki kanyonlarda gazla, açık konteynerlerin içinden geç, büyük kırmızı vinçten suya dal.'),
    category: 'freestyle', scale: 'normal', difficulty: 3, tags: ['industrial', 'gaps', 'dive', 'sunset', 'race'], drone: 'vanta-5-freestyle', size_m: 500,
    courses: [
      { id: 'terminal', name: L('Terminal circuit', 'Terminal turu'), kind: 'race', laps: 2, medals: { bronze: 100, silver: 75, gold: 62, author: 55 }, drone: 'race-5' },
      { id: 'crane-dive', name: L('Crane dive', 'Vinç dalışı'), kind: 'freestyle_line', laps: 1, medals: { bronze: 80, silver: 60, gold: 50, author: 45 }, drone: 'vanta-5-freestyle' },
    ],
    load: () => import('./container-port').then((m) => m.default),
  },
  {
    id: 'alpine-dive', name: L('Alpine Dive', 'Alp Dalışı'),
    blurb: L('Four hundred metres of snow and rock below the cable car station. Surf the couloirs, dive under the footbridge and pull out over the frozen tarn.', 'Teleferik istasyonunun altında dört yüz metre kar ve kaya. Kulvarlarda kay, asma köprünün altından dal, donmuş gölün üstünde topla.'),
    category: 'cinematic', scale: 'large', difficulty: 3, tags: ['mountain', 'snow', 'dive', 'surf', 'long range'], drone: 'vanta-5-freestyle', size_m: 1600,
    courses: [
      { id: 'dive', name: L('The Dive', 'Büyük Dalış'), kind: 'sprint', laps: 1, medals: { bronze: 54, silver: 40, gold: 34, author: 30 }, drone: 'vanta-5-freestyle' },
      { id: 'summit', name: L('Summit to ice', 'Zirveden buza'), kind: 'freestyle_line', laps: 1, medals: { bronze: 52, silver: 39, gold: 32, author: 28 }, drone: 'vanta-5-freestyle' },
      { id: 'ice-gp', name: L('Tarn Grand Prix', 'Buz Gölü Grand Prix'), kind: 'race', laps: 2, medals: { bronze: 110, silver: 82, gold: 68, author: 61 }, drone: 'race-5' },
    ],
    load: () => import('./alpine-dive').then((m) => m.default),
  },
  {
    id: 'highrise-site', name: L('High-rise Site', 'Gökdelen Şantiyesi'),
    blurb: L('A bare 14-storey skeleton in the evening sun. Dive the atrium, thread the open floors, skim the pit under its struts and climb around the crane.', 'Akşam güneşinde 14 katlı çıplak bir karkas. Atriyumdan aşağı dal, açık katların içinden geç, çukurda çelik desteklerin altından sıyrıl, vincin etrafında tırman.'),
    category: 'freestyle', scale: 'normal', difficulty: 3, tags: ['construction', 'dive', 'gaps', 'golden hour'], drone: 'vanta-5-freestyle', size_m: 250,
    courses: [
      { id: 'site', name: L('Site lap', 'Şantiye turu'), kind: 'race', laps: 3, medals: { bronze: 150, silver: 112, gold: 93, author: 83 }, drone: 'race-5' },
      { id: 'topping', name: L('Topping out', 'Son kat'), kind: 'sprint', laps: 1, medals: { bronze: 60, silver: 45, gold: 37, author: 33 }, drone: 'race-5' },
    ],
    load: () => import('./highrise-site').then((m) => m.default),
  },
];
