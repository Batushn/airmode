// Trees, shrubs, rocks, dead wood and ground cover. Importing this module registers the prefabs.
import { registerPrefabs } from '../prefabs/registry';
import { TREE_PREFABS } from './trees';

registerPrefabs(TREE_PREFABS);

export { TREE_PREFABS };
export { vegetationReady, useRenderer } from './bake';
