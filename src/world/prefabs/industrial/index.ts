// Industrial, construction, port, bridge and ruin kit.
import type { PrefabDef } from '../../../core/types';
import { registerPrefabs } from '../registry';
import { halls } from './halls';
import { towers } from './towers';
import { ruins } from './ruins';

export const INDUSTRIAL: PrefabDef[] = [...ruins, ...halls, ...towers];
registerPrefabs(INDUSTRIAL);
