import { registerPrefabs } from '../../world/prefabs/registry';
import { BOAT_PREFABS } from './boats';
import { LANDMARK_PREFABS } from './landmarks';
import { TOWN_PREFABS } from './town';

registerPrefabs([...LANDMARK_PREFABS, ...TOWN_PREFABS, ...BOAT_PREFABS]);
