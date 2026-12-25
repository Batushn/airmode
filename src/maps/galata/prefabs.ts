import { registerPrefabs } from '../../world/prefabs/registry';
import { HOUSE_PREFABS } from './houses';
import { STREET_PREFABS } from './street';
import { TOWER_PREFABS } from './tower';
import { WATER_PREFABS } from './water';

registerPrefabs([...TOWER_PREFABS, ...HOUSE_PREFABS, ...STREET_PREFABS, ...WATER_PREFABS]);
