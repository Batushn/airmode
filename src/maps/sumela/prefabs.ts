import { registerPrefabs } from '../../world/prefabs/registry';
import { aqueduct, cells, court } from './monastery';
import { cliff } from './rock';
import { VALLEY } from './valley';

registerPrefabs([cliff, cells, aqueduct, court, ...VALLEY]);
