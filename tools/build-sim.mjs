// Builds the simulator to public/airmode_sim.wasm and runs wasm-opt on it.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cargo } from './cargo.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const r = cargo(['build', '--release', '-p', 'am-wasm', '--target', 'wasm32-unknown-unknown'], {
  env: { RUSTFLAGS: '-C target-feature=+simd128,+bulk-memory,+nontrapping-fptoint,+sign-ext,+mutable-globals' },
});
if (r.status !== 0) process.exit(r.status ?? 1);
const built = resolve(root, 'sim/target/wasm32-unknown-unknown/release/am_wasm.wasm');
const out = resolve(root, 'public/airmode_sim.wasm');
mkdirSync(dirname(out), { recursive: true });
const o = spawnSync('node', [resolve(root, 'node_modules/binaryen/bin/wasm-opt'), '-O3', '--enable-simd', '--enable-bulk-memory', '--enable-nontrapping-float-to-int', '--enable-sign-ext', '--enable-mutable-globals', built, '-o', out], { stdio: 'inherit' });
if (o.status !== 0) copyFileSync(built, out);
console.log(`airmode_sim.wasm ${(statSync(out).size / 1024).toFixed(0)} KiB (before wasm-opt ${(statSync(built).size / 1024).toFixed(0)} KiB)`);
