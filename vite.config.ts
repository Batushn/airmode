import { createReadStream, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { offline } from './tools/offline';

const TYPES: Record<string, string> = {
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm', '.js': 'text/javascript', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.glb': 'model/gltf-binary',
};

/** Vite lists public/ once at start and answers later files with index.html. The asset pipeline adds files all the time, so read the disk. */
function livePublic(): Plugin {
  const root = resolve('public');
  return {
    name: 'live-public',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        try {
          const path = resolve(root, '.' + decodeURIComponent((req.url ?? '/').split(/[?#]/)[0]!));
          const info = path.startsWith(root + sep) ? statSync(path, { throwIfNoEntry: false }) : undefined;
          if (!info?.isFile()) return next();
          res.setHeader('Content-Type', TYPES[extname(path)] ?? 'application/octet-stream');
          res.setHeader('Content-Length', info.size);
          res.setHeader('Cache-Control', 'no-cache');
          createReadStream(path).on('error', () => res.destroy()).pipe(res);
        } catch { next(); }
      });
    },
  };
}

// Relative base: the same build works on GitHub Pages (/airmode/), on a custom domain and from a local folder.
export default defineConfig({
  base: './',
  plugins: [preact(), livePublic(), offline()],
  server: { port: 5199, strictPort: true, hmr: false, watch: { ignored: ['**/sim/**', '**/.cache/**', '**/public/**', '**/assets-src/**'] } },
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }, { name: 'post', test: /node_modules[\\/](postprocessing|n8ao)[\\/]/ }] } } },
  },
  test: { include: ['tests/**/*.test.ts'] },
} as never);
