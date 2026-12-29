import { registerPrefabs } from '../../world/prefabs/registry';
import { BANK_PREFABS } from './banks';
import { HILL_PREFABS } from './hills';
import { HOUSE_PREFABS } from './houses';
import { KING_PREFABS } from './king';
import { MONUMENT_PREFABS } from './monuments';
import { PRACA_PREFABS } from './praca';
import { RIVER_PREFABS } from './river';
import { TRAFFIC_PREFABS } from './traffic';

registerPrefabs([...MONUMENT_PREFABS, ...HOUSE_PREFABS, ...HILL_PREFABS, ...RIVER_PREFABS, ...PRACA_PREFABS, ...KING_PREFABS, ...TRAFFIC_PREFABS, ...BANK_PREFABS]);
