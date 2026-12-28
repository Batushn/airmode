import { registerPrefabs } from '../../world/prefabs/registry';
import { LANDMARK_PREFABS } from './landmarks';
import { TOWN_PREFABS } from './town';

registerPrefabs([...LANDMARK_PREFABS, ...TOWN_PREFABS]);
