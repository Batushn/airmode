// Things that stand in the distance beyond the playable square: skyline of a town, edge of the woods.
import * as THREE from 'three';
import type { Engine } from '../../render/engine';
import type { Terrain } from './terrain';

export class Scenery {
  readonly root = new THREE.Group();
  constructor(readonly terrain: Terrain, readonly engine: Engine) { this.root.name = 'scenery'; }
  update(_t: number, _eye: THREE.Vector3): void { /* static */ }
  dispose(): void { this.root.clear(); }
}
