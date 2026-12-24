import { registerPrefabs } from '../registry';
import { buildings } from './buildings';
import { houses } from './houses';
import { roads } from './roads';
import { street } from './street';
import { vehicles } from './vehicles';

registerPrefabs([...buildings, ...houses, ...roads, ...street, ...vehicles]);
export { roadChain } from './roads';
