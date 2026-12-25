import { registerPrefabs } from '../registry';
import { buildings } from './buildings';
import { garden } from './garden';
import { harbour } from './harbour';
import { houses } from './houses';
import { park } from './park';
import { rides } from './rides';
import { roads } from './roads';
import { skate } from './skate';
import { street } from './street';
import { vehicles } from './vehicles';

registerPrefabs([...buildings, ...garden, ...harbour, ...houses, ...park, ...rides, ...roads, ...skate, ...street, ...vehicles]);
export { roadChain } from './roads';
