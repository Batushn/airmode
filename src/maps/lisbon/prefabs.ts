import { registerPrefabs } from '../../world/prefabs/registry';
import { HILL_PREFABS } from './hills';
import { HOUSE_PREFABS } from './houses';
import { MONUMENT_PREFABS } from './monuments';
import { RIVER_PREFABS } from './river';

registerPrefabs([...MONUMENT_PREFABS, ...HOUSE_PREFABS, ...HILL_PREFABS, ...RIVER_PREFABS]);
