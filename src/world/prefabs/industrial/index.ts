// Industrial, construction, port, bridge and ruin kit.
import type { PrefabDef } from '../../../core/types';
import { registerPrefabs } from '../registry';
import { bridges } from './bridges';
import { halls } from './halls';
import { site } from './site';
import { steelwork } from './steelwork';
import { towers } from './towers';
import { indoor } from './indoor';
import { machines } from './machines';
import { port } from './port';
import { rail } from './rail';
import { ruins } from './ruins';

export const INDUSTRIAL: PrefabDef[] = [...ruins, ...halls, ...towers, ...steelwork, ...port, ...machines, ...site, ...bridges, ...rail, ...indoor];
registerPrefabs(INDUSTRIAL);
