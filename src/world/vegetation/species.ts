// Everything that makes a species recognisable: habit, leaves, bark, colours, sizes.
import * as THREE from 'three';
import type { L10n } from '../../core/types';
import type { BarkKind } from './bark';
import type { Habit } from './growth';
import { type BroadTwig, type LeafLook, type Rgb, type TwigAtlas, TwigSheet, bakeSheet, bareTwig, broadTwig, firTwig, frondTwig, palmFrond, pineTwig } from './twigs';
import { Rng } from './rand';

export type Season = 'summer' | 'autumn' | 'winter';

export interface Species {
  id: string;
  name: L10n;
  habit: Habit;
  bark: BarkKind;
  /** Mean colour of the bark in pictures from far away, linear. */
  barkFar: Rgb;
  height: [def: number, min: number, max: number];
  variants: number;
  seasons: boolean;
  /** Snow is possible on the foliage. */
  snow: boolean;
  /** Radius below which the bark is that of a young twig (painted barks only). */
  young?: number;
  /** Metres of trunk circumference per texture repeat. */
  repeat: number;
  sway: number;
  /** Trunk flare at the roots. */
  flare: number;
  leaf: { through: Rgb; round: number; roughness: number; self: number; area: number; droop: number; segments: number; fold?: number };
  /** Share of cards in the middle distance. */
  mid: number;
  /** Thinnest wood in the middle distance, metres. */
  midWood?: number;
  twig: (season: Season) => () => TwigAtlas;
  /** Pixels of one far picture on high quality. */
  tile: [number, number];
}

const green = (r: number, g: number, b: number): Rgb => [r, g, b];

function broad(seed: number, w: number, size: number, o: Omit<BroadTwig, 'looks'> & { summer: LeafLook[]; autumn: LeafLook[]; bare: Rgb }): (s: Season) => () => TwigAtlas {
  return (season) => () => {
    const sheet = new TwigSheet('leaf', 2, 2);
    const rng = new Rng(seed);
    for (let i = 0; i < 4; i++) {
      if (season === 'winter') bareTwig(sheet, i, rng, w, o.bare);
      else broadTwig(sheet, i, rng, w, { ...o, looks: season === 'autumn' ? o.autumn : o.summer });
    }
    return bakeSheet(sheet, [size, size], () => w, 0);
  };
}

const BARE: Rgb = [0.55, 0.5, 0.47];
const birchLeaves = broad(3, 1, 1024, {
  leaf: 0.09, density: 23, spread: 58, sides: 7, stem: [0.1, 0.055, 0.035], hang: -0.2, depth: 0.45, bare: [0.42, 0.33, 0.3],
  summer: [{ sprite: 'serrate_b', weight: 3, tint: green(0.52, 0.56, 0.56) }, { sprite: 'serrate_d', weight: 4, tint: green(0.52, 0.54, 0.52) }, { sprite: 'serrate_c', weight: 2, tint: green(0.47, 0.48, 0.44) }, { sprite: 'serrate_y', weight: 0.25, tint: green(0.8, 0.85, 0.7) }],
  autumn: [{ sprite: 'serrate_y', weight: 5, tint: green(0.92, 0.76, 0.5) }, { sprite: 'heart_y', weight: 2, tint: green(1.0, 0.8, 0.5) }, { sprite: 'serrate_z', weight: 2.5, tint: green(0.85, 0.7, 0.5) }, { sprite: 'serrate_d', weight: 2, tint: green(0.95, 0.72, 0.4) }, { sprite: 'serrate_b', weight: 1, tint: green(0.7, 0.62, 0.45) }],
});

export const SPECIES: Record<string, Species> = {
  pine: {
    id: 'pine', name: { en: 'Scots pine', tr: 'Sarıçam' }, habit: 'pine', bark: { texture: 'pine_bark' }, barkFar: [0.145, 0.1, 0.046], height: [16, 8, 26], variants: 4, seasons: false, snow: true, repeat: 0.9, sway: 0.0016, flare: 0.35,
    leaf: { through: [0.5, 0.62, 0.22], round: 0.62, roughness: 0.62, self: 0.5, area: 0.3, droop: 0.04, segments: 1 }, mid: 0.42, tile: [128, 256],
    twig: () => () => {
      const sheet = new TwigSheet('leaf', 2, 2);
      const rng = new Rng(11);
      for (let i = 0; i < 4; i++) pineTwig(sheet, i, rng, 1, [0.98, 0.84, 0.58]);
      return bakeSheet(sheet, [1024, 1024], () => 1, 0);
    },
  },
  spruce: {
    id: 'spruce', name: { en: 'Spruce', tr: 'Ladin' }, habit: 'spruce', bark: { texture: 'bark_brown_02', tint: '#c8b8aa' }, barkFar: [0.1, 0.07, 0.05], height: [17, 4, 30], variants: 4, seasons: false, snow: true, repeat: 0.9, sway: 0.0012, flare: 0.4,
    leaf: { through: [0.34, 0.42, 0.16], round: 0.52, roughness: 0.6, self: 0.7, area: 0.42, droop: 0.12, segments: 1 }, mid: 0.31, midWood: 0.027, tile: [128, 256],
    twig: () => () => {
      const sheet = new TwigSheet('leaf', 2, 2);
      const rng = new Rng(5);
      for (let i = 0; i < 4; i++) firTwig(sheet, i, rng, 0.9, [0.5, 0.56, 0.55], [0.68, 0.74, 0.5]);
      return bakeSheet(sheet, [1024, 1024], () => 0.9, 0);
    },
  },
  birch: {
    id: 'birch', name: { en: 'Silver birch', tr: 'Huş' }, habit: 'birch', bark: 'birch', barkFar: [0.44, 0.42, 0.37], height: [14, 6, 22], variants: 4, seasons: true, snow: false, repeat: 0.55, young: 0.03, sway: 0.0024, flare: 0.25,
    leaf: { through: [0.95, 1.02, 0.46], round: 0.55, roughness: 0.52, self: 0.35, area: 0.3, droop: 0.05, segments: 2 }, mid: 0.5, tile: [128, 256], twig: birchLeaves,
  },
  oak: {
    id: 'oak', name: { en: 'Oak', tr: 'Meşe' }, habit: 'oak', bark: { texture: 'bark_brown_02' }, barkFar: [0.11, 0.085, 0.06], height: [13, 7, 22], variants: 3, seasons: true, snow: false, repeat: 1, sway: 0.0013, flare: 0.55,
    leaf: { through: [1.0, 1.05, 0.4], round: 0.48, roughness: 0.5, self: 0.5, area: 0.5, droop: 0.08, segments: 1 }, mid: 0.5, tile: [160, 160],
    twig: broad(21, 1, 1024, {
      leaf: 0.135, density: 23, spread: 52, sides: 8, stem: [0.11, 0.08, 0.055], lobes: 4.6, depth: 0.5, bare: BARE,
      summer: [{ sprite: 'broad_b', weight: 4, tint: green(1.0, 1.05, 1.1) }, { sprite: 'broad_a', weight: 2, tint: green(0.72, 0.8, 0.9) }, { sprite: 'broad_y', weight: 0.4, tint: green(0.7, 0.78, 0.8) }],
      autumn: [{ sprite: 'broad_y', weight: 3, tint: green(1.35, 0.8, 0.6) }, { sprite: 'broad_c', weight: 3, tint: green(1.5, 0.75, 0.4) }, { sprite: 'broad_a', weight: 2, tint: green(1.5, 0.9, 0.6) }],
    }),
  },
  broadleaf: {
    id: 'broadleaf', name: { en: 'Linden', tr: 'Ihlamur' }, habit: 'oak', bark: { texture: 'bark_willow' }, barkFar: [0.13, 0.105, 0.075], height: [15, 7, 24], variants: 3, seasons: true, snow: false, repeat: 1, sway: 0.0014, flare: 0.4,
    leaf: { through: [1.1, 1.15, 0.42], round: 0.45, roughness: 0.5, self: 0.5, area: 0.5, droop: 0.1, segments: 1 }, mid: 0.5, tile: [160, 160],
    twig: broad(9, 1, 1024, {
      leaf: 0.1, density: 19, spread: 55, sides: 7, stem: [0.12, 0.09, 0.06], hang: -0.15, depth: 0.5, bare: BARE,
      summer: [{ sprite: 'heart_b', weight: 2, tint: green(0.5, 0.62, 0.95) }, { sprite: 'serrate_b', weight: 3, tint: green(0.52, 0.55, 0.5) }, { sprite: 'heart_a', weight: 3, tint: green(0.44, 0.56, 0.8) }],
      autumn: [{ sprite: 'heart_y', weight: 4, tint: green(1.05, 0.72, 0.4) }, { sprite: 'serrate_z', weight: 3, tint: green(0.95, 0.68, 0.42) }, { sprite: 'heart_a', weight: 3, tint: green(0.85, 0.75, 0.5) }],
    }),
  },
  beech: {
    id: 'beech', name: { en: 'Beech', tr: 'Kayın' }, habit: 'oak', bark: { texture: 'bark_willow', tint: '#c6cbc6' }, barkFar: [0.15, 0.145, 0.13], height: [16, 4, 26], variants: 3, seasons: false, snow: false, repeat: 1, sway: 0.0013, flare: 0.5,
    leaf: { through: [0.62, 0.8, 0.24], round: 0.5, roughness: 0.46, self: 0.6, area: 0.5, droop: 0.08, segments: 1 }, mid: 0.5, tile: [160, 160],
    twig: broad(61, 1, 1024, {
      leaf: 0.1, density: 23, spread: 54, sides: 8, stem: [0.1, 0.09, 0.075], hang: -0.1, depth: 0.5, bare: BARE,
      summer: [{ sprite: 'serrate_b', weight: 3, tint: green(0.3, 0.38, 0.3) }, { sprite: 'serrate_c', weight: 3, tint: green(0.32, 0.4, 0.3) }, { sprite: 'serrate_d', weight: 2, tint: green(0.38, 0.45, 0.32) }],
      autumn: [],
    }),
  },
  poplar: {
    id: 'poplar', name: { en: 'Lombardy poplar', tr: 'Kavak' }, habit: 'poplar', bark: { texture: 'bark_willow', tint: '#d8d4c8' }, barkFar: [0.17, 0.15, 0.115], height: [20, 9, 30], variants: 3, seasons: true, snow: false, repeat: 1, sway: 0.0011, flare: 0.35,
    leaf: { through: [1.15, 1.2, 0.45], round: 0.45, roughness: 0.45, self: 0.45, area: 0.4, droop: 0.05, segments: 2 }, mid: 0.55, tile: [64, 320],
    twig: broad(33, 1, 1024, {
      leaf: 0.085, density: 21, spread: 62, sides: 8, stem: [0.14, 0.11, 0.08], hang: -0.1, depth: 0.45, bare: BARE,
      summer: [{ sprite: 'heart_a', weight: 2, tint: green(0.43, 0.5, 0.62) }, { sprite: 'heart_b', weight: 3, tint: green(0.44, 0.52, 0.66) }, { sprite: 'heart_c', weight: 2, tint: green(0.39, 0.46, 0.6) }],
      autumn: [{ sprite: 'heart_y', weight: 4, tint: green(1.55, 1.25, 0.5) }, { sprite: 'heart_b', weight: 2, tint: green(1.3, 1.05, 0.4) }, { sprite: 'serrate_y', weight: 1, tint: green(1.2, 1.05, 0.6) }],
    }),
  },
  redpine: {
    id: 'redpine', name: { en: 'Turkish pine', tr: 'Kızılçam' }, habit: 'redpine', bark: { texture: 'pine_bark' }, barkFar: [0.15, 0.095, 0.055], height: [11, 5, 20], variants: 3, seasons: false, snow: false, repeat: 0.9, sway: 0.0014, flare: 0.4,
    leaf: { through: [0.42, 0.56, 0.18], round: 0.62, roughness: 0.62, self: 0.55, area: 0.34, droop: 0.04, segments: 1 }, mid: 0.4, tile: [160, 160],
    twig: () => () => {
      const sheet = new TwigSheet('leaf', 2, 2);
      const rng = new Rng(17);
      for (let i = 0; i < 4; i++) pineTwig(sheet, i, rng, 1, [0.74, 0.86, 0.46]);
      return bakeSheet(sheet, [1024, 1024], () => 1, 0);
    },
  },
  stonepine: {
    id: 'stonepine', name: { en: 'Stone pine', tr: 'Fıstıkçamı' }, habit: 'stonepine', bark: { texture: 'pine_bark' }, barkFar: [0.15, 0.095, 0.055], height: [14, 6, 22], variants: 3, seasons: false, snow: false, repeat: 0.9, sway: 0.0014, flare: 0.4,
    leaf: { through: [0.42, 0.56, 0.18], round: 0.62, roughness: 0.62, self: 0.55, area: 0.34, droop: 0.04, segments: 1 }, mid: 0.4, tile: [160, 160],
    twig: () => () => {
      const sheet = new TwigSheet('leaf', 2, 2);
      const rng = new Rng(23);
      for (let i = 0; i < 4; i++) pineTwig(sheet, i, rng, 1, [0.64, 0.8, 0.42]);
      return bakeSheet(sheet, [1024, 1024], () => 1, 0);
    },
  },
  cypress: {
    id: 'cypress', name: { en: 'Cypress', tr: 'Servi' }, habit: 'cypress', bark: { texture: 'bark_brown_02', tint: '#d4c6ba' }, barkFar: [0.12, 0.09, 0.065], height: [13, 5, 24], variants: 3, seasons: false, snow: false, repeat: 0.9, sway: 0.001, flare: 0.3,
    leaf: { through: [0.2, 0.28, 0.1], round: 0.5, roughness: 0.66, self: 0.7, area: 0.42, droop: 0.02, segments: 1 }, mid: 0.42, tile: [64, 320],
    twig: () => () => {
      const sheet = new TwigSheet('leaf', 2, 2);
      const rng = new Rng(29);
      for (let i = 0; i < 4; i++) firTwig(sheet, i, rng, 0.9, [0.42, 0.52, 0.42], [0.52, 0.62, 0.42]);
      return bakeSheet(sheet, [1024, 1024], () => 0.9, 0);
    },
  },
  willow: {
    id: 'willow', name: { en: 'Willow', tr: 'Söğüt' }, habit: 'willow', bark: { texture: 'bark_willow' }, barkFar: [0.13, 0.105, 0.075], height: [10, 6, 16], variants: 3, seasons: true, snow: false, repeat: 1, sway: 0.0024, flare: 0.5,
    leaf: { through: [0.72, 0.86, 0.32], round: 0.5, roughness: 0.5, self: 0.4, area: 0.3, droop: 0.05, segments: 2 }, mid: 0.5, tile: [160, 160],
    twig: broad(41, 0.7, 1024, {
      leaf: 0.155, density: 26, spread: 32, sides: 5, stem: [0.22, 0.2, 0.08], depth: 0.4, bare: [0.7, 0.62, 0.42],
      summer: [{ sprite: 'lance_a', weight: 2, tint: green(0.5, 0.58, 0.38) }, { sprite: 'lance_b', weight: 3, tint: green(0.46, 0.55, 0.34) }, { sprite: 'grey_a', weight: 1, tint: green(0.42, 0.52, 0.34) }],
      autumn: [{ sprite: 'lance_b', weight: 3, tint: green(1.35, 1.1, 0.4) }, { sprite: 'lance_a', weight: 2, tint: green(1.2, 1.05, 0.45) }],
    }),
  },
  olive: {
    id: 'olive', name: { en: 'Olive tree', tr: 'Zeytin ağacı' }, habit: 'olive', bark: { texture: 'bark_willow', tint: '#cfc8bc' }, barkFar: [0.16, 0.14, 0.115], height: [5, 3, 9], variants: 4, seasons: false, snow: false, repeat: 0.8, sway: 0.004, flare: 0.8,
    leaf: { through: [0.6, 0.65, 0.35], round: 0.5, roughness: 0.48, self: 0.4, area: 0.3, droop: 0.05, segments: 2 }, mid: 0.4, tile: [160, 160],
    twig: broad(55, 0.8, 1024, {
      leaf: 0.12, density: 28, spread: 44, sides: 6, stem: [0.2, 0.17, 0.13], depth: 0.45, fold: 0.3, bare: BARE,
      summer: [{ sprite: 'lance_a', weight: 3, tint: green(0.5, 0.52, 0.42) }, { sprite: 'grey_b', weight: 2, tint: green(0.42, 0.46, 0.36) }, { sprite: 'grey_a', weight: 2, tint: green(0.62, 0.64, 0.56) }, { sprite: 'lance_b', weight: 2, tint: green(0.36, 0.42, 0.28) }],
      autumn: [],
    }),
  },
  acacia: {
    id: 'acacia', name: { en: 'Umbrella acacia', tr: 'Şemsiye akasyası' }, habit: 'acacia', bark: { texture: 'bark_brown_02', tint: '#d8c4a8' }, barkFar: [0.15, 0.11, 0.075], height: [7, 4, 12], variants: 3, seasons: false, snow: false, repeat: 0.9, sway: 0.0024, flare: 0.3,
    leaf: { through: [0.75, 0.8, 0.35], round: 0.55, roughness: 0.6, self: 0.35, area: 0.3, droop: 0.1, segments: 2 }, mid: 0.42, tile: [208, 128],
    twig: () => () => {
      const sheet = new TwigSheet('leaf', 2, 2);
      const rng = new Rng(8);
      for (let i = 0; i < 4; i++) frondTwig(sheet, i, rng, 1, [0.42, 0.42, 0.33]);
      return bakeSheet(sheet, [1024, 1024], () => 1, 0);
    },
  },
  palm: {
    id: 'palm', name: { en: 'Palm', tr: 'Palmiye' }, habit: 'palm', bark: 'palm', barkFar: [0.17, 0.135, 0.1], height: [9, 4, 18], variants: 4, seasons: false, snow: false, repeat: 1.1, sway: 0.0018, flare: 0.3,
    leaf: { through: [0.75, 0.8, 0.3], round: 0.3, roughness: 0.42, self: 0.4, area: 0.12, droop: 0.42, segments: 7, fold: 0.42 }, mid: 0.7, tile: [160, 224],
    twig: () => () => {
      const sheet = new TwigSheet('leaf', 4, 1);
      const rng = new Rng(17);
      for (let i = 0; i < 4; i++) palmFrond(sheet, i, rng, 0.42, i === 3);
      return bakeSheet(sheet, [1024, 1024], () => 0.42, 0);
    },
  },
  hedge: {
    id: 'hedge', name: { en: 'Clipped hedge', tr: 'Budanmış çit' }, habit: 'hedge', bark: { texture: 'bark_willow' }, barkFar: [0.12, 0.09, 0.06], height: [1.4, 0.5, 3], variants: 3, seasons: false, snow: false, repeat: 0.5, sway: 0.004, flare: 0,
    leaf: { through: [0.9, 0.95, 0.4], round: 0.42, roughness: 0.42, self: 0.55, area: 0.45, droop: 0.02, segments: 1 }, mid: 0.42, tile: [96, 96],
    twig: broad(83, 1, 1024, {
      leaf: 0.115, density: 19, spread: 55, sides: 7, stem: [0.16, 0.13, 0.07], depth: 0.6, bare: BARE,
      summer: [{ sprite: 'ell_a', weight: 3, tint: green(0.72, 0.68, 0.6) }, { sprite: 'ell_b', weight: 3, tint: green(0.72, 0.68, 0.55) }, { sprite: 'gloss_b', weight: 2, tint: green(0.55, 0.68, 1.3) }],
      autumn: [],
    }),
  },
  dead: {
    id: 'dead', name: { en: 'Dead tree', tr: 'Kurumuş ağaç' }, habit: 'dead', bark: { texture: 'bark_willow', tint: '#d6d0c8' }, barkFar: [0.095, 0.078, 0.057], height: [9, 4, 16], variants: 3, seasons: false, snow: true, repeat: 1, sway: 0.0006, flare: 0.5,
    leaf: { through: [0, 0, 0], round: 0.3, roughness: 0.9, self: 0.1, area: 0.08, droop: 0, segments: 1 }, mid: 0.6, tile: [160, 160], twig: () => deadTwigs,
  },
  snag: {
    id: 'snag', name: { en: 'Dead conifer', tr: 'Kurumuş çam' }, habit: 'snag', bark: { texture: 'pine_bark', tint: '#b9b2aa' }, barkFar: [0.115, 0.095, 0.07], height: [13, 5, 22], variants: 3, seasons: false, snow: true, repeat: 0.9, sway: 0.0005, flare: 0.3,
    leaf: { through: [0, 0, 0], round: 0.3, roughness: 0.9, self: 0.1, area: 0.08, droop: 0, segments: 1 }, mid: 0.6, tile: [96, 256], twig: () => deadTwigs,
  },
  bush: {
    id: 'bush', name: { en: 'Shrub', tr: 'Çalı' }, habit: 'bush', bark: { texture: 'bark_willow' }, barkFar: [0.12, 0.09, 0.06], height: [1.5, 0.6, 3], variants: 4, seasons: true, snow: false, repeat: 0.5, sway: 0.03, flare: 0,
    leaf: { through: [0.95, 1.0, 0.4], round: 0.42, roughness: 0.45, self: 0.5, area: 0.42, droop: 0.06, segments: 2 }, mid: 0.4, tile: [96, 96],
    twig: broad(61, 1, 1024, {
      leaf: 0.14, density: 19, spread: 55, sides: 7, stem: [0.14, 0.1, 0.06], depth: 0.55, bare: BARE,
      summer: [{ sprite: 'ell_a', weight: 2, tint: green(0.95, 0.82, 0.62) }, { sprite: 'gloss_b', weight: 2, tint: green(0.75, 0.85, 1.6) }, { sprite: 'broad_a', weight: 2, tint: green(0.7, 0.78, 0.9) }, { sprite: 'ell_b', weight: 2, tint: green(1.0, 0.85, 0.6) }],
      autumn: [{ sprite: 'broad_y', weight: 3, tint: green(1.3, 0.62, 0.5) }, { sprite: 'serrate_y', weight: 2, tint: green(1.1, 0.6, 0.4) }, { sprite: 'broad_c', weight: 2, tint: green(1.4, 0.5, 0.3) }],
    }),
  },
  hazel: {
    id: 'hazel', name: { en: 'Hazel', tr: 'Fındık çalısı' }, habit: 'hazel', bark: { texture: 'bark_willow' }, barkFar: [0.13, 0.1, 0.07], height: [2.6, 1.2, 5], variants: 3, seasons: true, snow: false, repeat: 0.5, sway: 0.015, flare: 0,
    leaf: { through: [0.62, 0.8, 0.32], round: 0.5, roughness: 0.55, self: 0.55, area: 0.4, droop: 0.12, segments: 2 }, mid: 0.4, tile: [128, 96],
    twig: broad(67, 1, 1024, {
      leaf: 0.135, density: 17, spread: 58, sides: 7, stem: [0.16, 0.12, 0.07], hang: -0.15, depth: 0.45, bare: BARE,
      summer: [{ sprite: 'heart_c', weight: 3, tint: green(0.27, 0.36, 0.55) }, { sprite: 'serrate_a', weight: 3, tint: green(0.36, 0.4, 0.34) }, { sprite: 'heart_b', weight: 2, tint: green(0.28, 0.36, 0.52) }],
      autumn: [{ sprite: 'heart_y', weight: 4, tint: green(1.3, 1.05, 0.5) }, { sprite: 'serrate_z', weight: 2, tint: green(1.0, 0.9, 0.55) }],
    }),
  },
  blossom: {
    id: 'blossom', name: { en: 'Flowering shrub', tr: 'Çiçekli çalı' }, habit: 'bush', bark: { texture: 'bark_willow' }, barkFar: [0.12, 0.09, 0.06], height: [1.4, 0.6, 2.6], variants: 3, seasons: false, snow: false, repeat: 0.5, sway: 0.03, flare: 0,
    leaf: { through: [0.95, 1.0, 0.45], round: 0.55, roughness: 0.45, self: 0.4, area: 0.42, droop: 0.06, segments: 2 }, mid: 0.4, tile: [96, 96],
    twig: broad(71, 1, 1024, {
      leaf: 0.15, density: 19, spread: 55, sides: 7, stem: [0.14, 0.1, 0.06], depth: 0.5, bare: BARE, flowers: { sprite: 'bloom', share: 0.2, size: 0.115, tint: [0.95, 0.8, 0.95] },
      summer: [{ sprite: 'gloss_c', weight: 3, tint: green(0.6, 0.72, 1.5) }, { sprite: 'gloss_a', weight: 2, tint: green(0.7, 0.8, 1.4) }, { sprite: 'ell_b', weight: 2, tint: green(0.95, 0.85, 0.6) }],
      autumn: [],
    }),
  },
  scrub: {
    id: 'scrub', name: { en: 'Dry scrub', tr: 'Kuru çalı' }, habit: 'bush', bark: { texture: 'bark_willow', tint: '#d8cfc0' }, barkFar: [0.19, 0.155, 0.115], height: [0.9, 0.4, 2], variants: 3, seasons: false, snow: false, repeat: 0.5, sway: 0.03, flare: 0,
    leaf: { through: [0.6, 0.6, 0.35], round: 0.45, roughness: 0.7, self: 0.35, area: 0.25, droop: 0.02, segments: 2 }, mid: 0.45, tile: [96, 96],
    twig: broad(73, 1, 1024, {
      leaf: 0.095, density: 26, spread: 46, sides: 7, stem: [0.3, 0.24, 0.17], depth: 0.45, bare: BARE,
      summer: [{ sprite: 'grey_a', weight: 3, tint: green(0.72, 0.7, 0.55) }, { sprite: 'pale_a', weight: 2, tint: green(0.62, 0.62, 0.55) }, { sprite: 'grey_c', weight: 2, tint: green(0.7, 0.68, 0.5) }, { sprite: 'lance_c', weight: 1, tint: green(1.0, 0.95, 0.8) }],
      autumn: [],
    }),
  },
};

const deadTwigs = (): TwigAtlas => {
  const sheet = new TwigSheet('leaf', 2, 2);
  const rng = new Rng(13);
  for (let i = 0; i < 4; i++) bareTwig(sheet, i, rng, 0.8, [0.72, 0.7, 0.68]);
  return bakeSheet(sheet, [512, 512], () => 0.8, 0);
};
export const rgb = (c: Rgb): THREE.Color => new THREE.Color(c[0], c[1], c[2]);
