// Short form of PrefabDef for kits built with Build. The list of needed assets comes from a dry run of the same code. Its random numbers
// fall differently, so what only chance would ask for is named with `if (b.dry)`; the tests compare both lists over several seeds.
import * as THREE from 'three';
import type { ParamSpec, PrefabCategory, PrefabContext, PrefabDef, PrefabParams } from '../../../../core/types';
import { Build } from './build';
import { mulberry } from './palette';

type Two = [en: string, tr: string];
export const L = (t: Two): { en: string; tr: string } => ({ en: t[0], tr: t[1] });
export const pNum = (key: string, label: Two, def: number, min: number, max: number, step = 1): ParamSpec => ({ key, label: L(label), type: 'number', default: def, min, max, step });
export const pBool = (key: string, label: Two, def: boolean): ParamSpec => ({ key, label: L(label), type: 'bool', default: def });
export const pColor = (key: string, label: Two, def: string): ParamSpec => ({ key, label: L(label), type: 'color', default: def });
export const pSel = (key: string, label: Two, def: string, options: Record<string, Two>): ParamSpec => ({ key, label: L(label), type: 'select', default: def, options: Object.entries(options).map(([value, l]) => ({ value, label: L(l) })) });
export const pSeed = (): ParamSpec => pNum('seed', ['Variation', 'Varyasyon'], 1, 1, 999);
export const pLit = (def = 0): ParamSpec => pNum('lit', ['Lights on', 'Yanan ışıklar'], def, 0, 1, 0.05);

const dummy = new THREE.MeshStandardMaterial();
function record(run: (ctx: PrefabContext) => void): { models: string[]; textures: string[] } {
  const models = new Set<string>(), textures = new Set<string>();
  const bounds = new THREE.Box3(new THREE.Vector3(-0.4, 0, -0.4), new THREE.Vector3(0.4, 0.8, 0.4));
  run({
    material: (id, o) => { textures.add(id); if (o?.overlay) textures.add(o.overlay.texture); return dummy; },
    plain: () => dummy, model: (id) => { models.add(id); return { lods: [{ distance: 0, parts: [] }], bounds }; }, rng: mulberry,
  });
  return { models: [...models], textures: [...textures] };
}

export function def(id: string, name: Two, category: PrefabCategory, params: ParamSpec[], build: (b: Build, p: PrefabParams) => void, tags: string[] = []): PrefabDef {
  const seed = (p: PrefabParams): number => Number(p.seed ?? 1) * 131 + id.length * 17 + id.charCodeAt(0);
  const memo = new Map<string, { models: string[]; textures: string[] }>();
  return {
    id, name: L(name), category, tags, params,
    needs: (p) => { const k = JSON.stringify(p); let n = memo.get(k); if (!n) { n = record((ctx) => build(new Build(ctx, seed(p), true), p)); memo.set(k, n); } return n; },
    build: (ctx, p) => { const b = new Build(ctx, seed(p)); build(b, p); return b.result(); },
  };
}
