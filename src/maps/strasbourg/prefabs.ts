import { registerPrefabs } from '../../world/prefabs/registry';
import { CATHEDRAL_PREFABS } from './cathedral';
import { HOUSE_PREFABS } from './houses';
import { TOWN_PREFABS } from './town';

registerPrefabs([...CATHEDRAL_PREFABS, ...HOUSE_PREFABS, ...TOWN_PREFABS]);
