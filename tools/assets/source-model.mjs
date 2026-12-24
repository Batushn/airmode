// Downloads a Poly Haven model (glTF, textures as JPG) and returns the path of the .gltf.
import { join } from 'node:path';
import { api, download, SRC } from './lib.mjs';

export async function fetchModel(id, res = '1k') {
  const files = await api('files', id);
  const e = files.gltf?.[res]?.gltf;
  if (!e) throw new Error(`${id}: no ${res} glTF`);
  const dir = `models/${id}/${res}`;
  await Promise.all(Object.entries(e.include).map(([name, f]) => download(f, join(dir, name))));
  await download(e, join(dir, `${id}.gltf`));
  return join(SRC, dir, `${id}.gltf`);
}
