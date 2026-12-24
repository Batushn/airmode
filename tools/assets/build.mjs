// Asset pipeline: node tools/assets/build.mjs [--kind textures|skies|models|studio] [--only id,id] [--force] [--jobs n]
//
// Downloads CC0 sources from Poly Haven into assets-src/ (git ignored) and writes public/assets/ with its manifest.json. Finished assets
// are skipped, so an interrupted run can be started again; changed settings rebuild only what they touch.
import { copyFileSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, writeManifest } from './lib.mjs';

const args = process.argv.slice(2);
const value = (name) => { const i = args.indexOf(`--${name}`); return i < 0 ? undefined : args[i + 1]; };
const kinds = value('kind')?.split(',') ?? ['textures', 'skies', 'models'];
const only = value('only') ? new Set(value('only').split(',')) : undefined;
const opts = { force: args.includes('--force'), jobs: Number(value('jobs') ?? 1) };

// The browser loads the Basis transcoder from public/basis, always the version that belongs to the installed three.js.
mkdirSync(join(ROOT, 'public/basis'), { recursive: true });
for (const f of ['basis_transcoder.js', 'basis_transcoder.wasm']) copyFileSync(join(ROOT, 'node_modules/three/examples/jsm/libs/basis', f), join(ROOT, 'public/basis', f));

if (kinds.includes('textures')) await (await import('./textures.mjs')).buildTextures(only, opts);
if (kinds.includes('skies')) await (await import('./skies.mjs')).buildSkies(only, opts);
if (kinds.includes('models')) await (await import('./models.mjs')).buildModels(only, opts);

const { manifest, states } = writeManifest();
const total = states.flatMap((s) => s.files).reduce((n, f) => n + statSync(join(ROOT, 'public/assets', f)).size, 0);
console.log(`manifest: ${Object.keys(manifest.textures).length} textures, ${Object.keys(manifest.skies).length} skies, ${Object.keys(manifest.models).length} models, ${(total / 1048576).toFixed(0)} MB`);
