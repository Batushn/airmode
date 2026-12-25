// Builds and runs the offline generator of the rock: node src/maps/cappadocia/bake/build.mjs <step> [arguments], steps see bake.ts.
// The mesher is the one of the red canyon; its './field' is replaced by the field of this map.
import { build } from 'rolldown';
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '../../../..'), out = resolve(root, '.cache/turkiye/cappadocia/bake.mjs');
if (!process.env.BUILT) await build({
  input: resolve(here, 'bake.ts'), platform: 'node', external: [/^node:/, 'meshoptimizer'], logLevel: 'warn', output: { file: out, format: 'esm' },
  plugins: [{ name: 'field', resolveId: (id, from) => (id === './field' && from?.includes('red-canyon') ? resolve(here, 'field.ts') : null) }],
});
process.exit(spawnSync('node', [out, ...process.argv.slice(2)], { stdio: 'inherit', cwd: root }).status ?? 1);
