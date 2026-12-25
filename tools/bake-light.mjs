// Bakes the bounce light of maps in the real engine and ships it as files, so that nobody has to wait for it on the first visit.
//
//   node tools/bake-light.mjs [map ids, default: all whose light is missing or belongs to an older state] [--url http://localhost:5199] [--force]
//
// Writes public/assets/maps/<id>.light and src/world/light-list.ts. Run it after changing a map: until then the light is baked while the map loads.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), args = process.argv.slice(2), ids = [], opt = { url: 'http://localhost:5199' };
for (let i = 0; i < args.length; i++) if (args[i] === '--force') opt.force = true; else if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i]; else ids.push(args[i]);
const listFile = resolve(root, 'src/world/light-list.ts'), dir = resolve(root, 'public/assets/maps');
const read = () => Object.fromEntries([...readFileSync(listFile, 'utf8').matchAll(/'([\w-]+)': '(\w+)'/g)].map((m) => [m[1], m[2]]));
const all = [...readFileSync(resolve(root, 'src/maps/index.ts'), 'utf8').matchAll(/^ {4}id: '([\w-]+)'/gm)].map((m) => m[1]);
mkdirSync(resolve(root, '.cache/light'), { recursive: true });

/** Runs inside the page: the packed light as text, or only the stamp when the listed one still fits. */
const make = async (known) => {
  const world = window.__app.session.world, { probeStamp, toText } = await import('/src/world/baked.ts');
  const stamp = probeStamp(world.def);
  if (known === stamp) return { stamp };
  // More workers than a game should take
  const { simTools } = await import('/src/sim/tools.ts');
  simTools().size = Math.max(4, navigator.hardwareConcurrency - 3);
  const t = performance.now(), p = await world.packLight();
  return p ? { stamp: p.stamp, text: toText(p.bytes), ms: Math.round(performance.now() - t) } : { stamp, none: true };
};

let bad = 0;
for (const id of ids.length ? ids : all) {
  const known = opt.force ? '' : (read()[id] ?? '');
  const r = spawnSync('node', [resolve(root, 'tools/shot.mjs'), '--url', `${opt.url}/?map=${id}&freeze=1&hud=0&quality=low&probes=0`, '--out', `.cache/light/${id}.jpg`, '--w', '1280', '--h', '720', '--wait', '1500',
    '--shots', `light=__app.session.frozen = true, (${make})('${known}')`], { cwd: root, encoding: 'utf8', timeout: 1800e3, maxBuffer: 1 << 28 });
  const found = /\[eval light\] (.*)/.exec(r.stdout), got = found && JSON.parse(found[1]);
  if (!got) { bad++; console.log(`${id}: FAILED\n${`${r.stdout}${r.stderr}`.slice(-600)}`); continue; }
  if (!got.text && !got.none) { console.log(`${id}: up to date`); continue; }
  const list = read();
  if (got.none) { delete list[id]; rmSync(resolve(dir, `${id}.light`), { force: true }); console.log(`${id}: nothing to bake`); }
  else {
    const bytes = Buffer.from(got.text, 'base64');
    writeFileSync(resolve(dir, `${id}.light`), bytes); list[id] = got.stamp;
    console.log(`${id}: ${(bytes.length / 1e6).toFixed(2)} MB in ${(got.ms / 1000).toFixed(0)} s, ${got.stamp}`);
  }
  const text = readFileSync(listFile, 'utf8');
  writeFileSync(listFile, `${text.slice(0, text.indexOf('{') + 1)}\n${Object.keys(list).sort().map((k) => `  '${k}': '${list[k]}',\n`).join('')}};\n`);
}
process.exit(bad ? 1 : 0);
