import { registerPrefabs } from '../registry';
import { pieces } from './pieces';
import { sets } from './sets';

registerPrefabs([...sets, ...pieces]);
