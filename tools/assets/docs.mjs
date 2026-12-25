// Fills the tables of docs/ASSETS.md from the manifest: node tools/assets/docs.mjs
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { OUT, ROOT } from './lib.mjs';
import { TEXTURES } from './catalog.mjs';

const manifest = JSON.parse(readFileSync(join(OUT, 'manifest.json'), 'utf8'));
const file = join(ROOT, 'docs/ASSETS.md');
const mb = (b) => (b / 1048576).toFixed(1), kb = (b) => String(Math.round(b / 1024));
const table = (head, rows) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');
const folder = (d) => readdirSync(d, { withFileTypes: true }).reduce((n, f) => n + (f.isDirectory() ? folder(join(d, f.name)) : statSync(join(d, f.name)).size), 0);

const groupOf = new Map(Object.entries(TEXTURES).flatMap(([g, ids]) => ids.map((id) => [id, g])));
const textures = table(['id', 'group', 'size m', 'px', 'MB', 'roughness', 'mean albedo'], Object.entries(manifest.textures)
  .sort(([a], [b]) => [...groupOf.keys()].indexOf(a) - [...groupOf.keys()].indexOf(b))
  .map(([id, t]) => [`\`${id}\``, groupOf.get(id) ?? '', t.size_m.toFixed(2), t.res, mb(t.bytes), t.rough.toFixed(2), t.avg.map((v) => v.toFixed(2)).join(' ')]));

const skies = table(['id', 'kind', 'sun (irradiance, elevation)', 'exposure EV', 'lux', 'MB'], Object.entries(manifest.skies).map(([id, s]) => [
  `\`${id}\``, s.kind, s.sun ? `${s.sun.intensity.toFixed(1)}, ${Math.round(Math.asin(s.sun.dir[1]) * 57.2958)}°` : '-', Math.log2(s.exposure).toFixed(1), s.lux, mb(s.bytes)]));

const size = (m) => m.bounds.max.map((v, i) => (v - m.bounds.min[i]).toFixed(2)).join(' x ');
const modules = Object.keys(manifest.models).filter((id) => id.includes('/'));
const rows = (ids) => table(['id', 'size m (x y z)', 'triangles per LOD', 'LODs from m', 'collider', 'KB', 'notes'], ids.map((id) => {
  const m = manifest.models[id], n = modules.filter((q) => q.startsWith(`${id}/`)).length;
  const notes = [m.tags.includes('ceiling') ? 'hangs, origin on top' : m.tags.includes('wall') ? 'origin on the back plane' : '', m.foliage ? 'foliage' : '', n ? `${n} modules, this id = \`${m.node}\`` : ''].filter(Boolean).join(', ');
  return [`\`${id}\``, size(m), m.lods.map((l) => l.tris).join(' / '), m.lods.slice(1).map((l) => Math.round(l.distance)).join(' / ') || '-', m.collider ? 'mesh' : '-', kb(m.bytes), notes];
}));
const groups = [...new Set(Object.values(manifest.models).map((m) => m.tags[0]))];
const models = groups.map((g) => `### ${g}\n\n${rows(Object.keys(manifest.models).filter((id) => !id.includes('/') && manifest.models[id].tags[0] === g))}`).join('\n\n');
const kits = [...new Set(modules.map((id) => id.split('/')[0]))].map((kit) => `### ${kit}\n\n${table(['module', 'size m (x y z)', 'triangles per LOD', 'collider'], modules.filter((id) => id.startsWith(`${kit}/`)).map((id) => {
  const m = manifest.models[id];
  return [`\`${id}\``, size(m), m.lods.map((l) => l.tris).join(' / '), m.collider ? 'mesh' : '-'];
}))}`).join('\n\n');
const sizes = ['textures', 'skies', 'models'].map((k) => `${k} ${mb(folder(join(OUT, k)))} MB`).join(', ');
const totals = `${Object.keys(manifest.textures).length} texture sets, ${Object.keys(manifest.skies).length} environments, ${Object.keys(manifest.models).length - modules.length} models and ${modules.length} kit modules. On disk: ${sizes}.`;

let text = readFileSync(file, 'utf8');
for (const [name, body] of Object.entries({ totals, textures, skies, models, kits })) {
  const re = new RegExp(`(<!-- ${name} -->)[\\s\\S]*?(<!-- /${name} -->)`);
  if (!re.test(text)) throw new Error(`docs/ASSETS.md has no <!-- ${name} --> block`);
  text = text.replace(re, (_, a, b) => `${a}\n${body}\n${b}`);
}
writeFileSync(file, text);
console.log(totals);
