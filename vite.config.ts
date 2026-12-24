import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// Relative base: the same build works on GitHub Pages (/airmode/), on a custom domain and from a local folder.
export default defineConfig({
  base: './',
  plugins: [preact()],
  server: { port: 5199, strictPort: true, hmr: false, watch: { ignored: ['**/sim/**', '**/.cache/**', '**/public/assets/**', '**/assets-src/**'] } },
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }, { name: 'post', test: /node_modules[\\/](postprocessing|n8ao)[\\/]/ }] } } },
  },
  test: { include: ['tests/**/*.test.ts'] },
} as never);
