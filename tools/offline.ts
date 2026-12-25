// Writes dist/sw.js: the game starts without a connection, and maps that were flown once load from the disk.
//
// Code files have their hash in the name. Files of public/ do not, so the worker gets a table of their content hashes: a new release
// downloads what changed and nothing else, and one start of the game never mixes two releases.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';

const hash = (data: Buffer | string) => createHash('sha256').update(data).digest('base64url').slice(0, 10);
const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(join(dir, f.name)) : [join(dir, f.name)]));

/** Files the menu needs besides the code. They are stored on the first visit. */
const FIRST = [/^airmode_sim\.wasm$/, /^icon\.svg$/, /^icons\//, /^manifest\.webmanifest$/, /^assets\/manifest\.json$/, /^assets\/maps\/[^/]+-s\.webp$/];

export function offline(): Plugin {
  let out = 'dist', code: string[] = [];
  return {
    name: 'offline',
    apply: 'build',
    configResolved(c) { out = resolve(c.root, c.build.outDir); },
    transformIndexHtml: () => [{ tag: 'script', injectTo: 'body', children: "if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));" }],
    writeBundle(_, bundle) { code = Object.keys(bundle).filter((f) => !f.endsWith('.map') && f !== 'index.html'); },
    closeBundle() {
      const own = new Set([...code, 'sw.js']), files: Record<string, string> = {};
      for (const f of walk(out).sort()) {
        const path = relative(out, f).split(sep).join('/');
        if (own.has(path) || path.endsWith('.map') || !statSync(f).size) continue;
        files[path] = hash(readFileSync(f));
      }
      const first = Object.keys(files).filter((f) => f === 'index.html' || FIRST.some((r) => r.test(f)));
      const table = { version: hash(JSON.stringify([code, files])), code, first, files };
      const worker = readFileSync(resolve('tools/sw.js'), 'utf8').replace('/* TABLE */ null', JSON.stringify(table));
      writeFileSync(join(out, 'sw.js'), worker);
    },
  };
}
