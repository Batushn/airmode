// Trees, shrubs, rocks, dead wood and ground cover. Importing this module registers the prefabs.
import { registerPrefabs } from '../prefabs/registry';
import { PLANT_PREFABS, ROCK_PREFABS, WOOD_PREFABS } from './rocks';
import { TREE_PREFABS } from './trees';

registerPrefabs([...TREE_PREFABS, ...ROCK_PREFABS, ...WOOD_PREFABS, ...PLANT_PREFABS]);

export { TREE_PREFABS, ROCK_PREFABS, WOOD_PREFABS, PLANT_PREFABS };
export { Grass, type GrassGap } from './grass';
export { vegetationReady, useRenderer } from './bake';
