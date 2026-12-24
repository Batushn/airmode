// Runs cargo on the simulator workspace with a toolchain that has the wasm target:
// AIRMODE_TOOLCHAIN, ~/.local/share/dronesim-toolchain, or whatever `cargo` is on PATH (CI).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export function cargo(args, opts = {}) {
  const tc = process.env.AIRMODE_TOOLCHAIN ?? join(homedir(), '.local/share/dronesim-toolchain');
  const local = existsSync(join(tc, 'cargo/bin/cargo'));
  const env = { ...process.env };
  if (local) {
    env.RUSTUP_HOME = join(tc, 'rustup');
    env.CARGO_HOME = join(tc, 'cargo');
    env.PATH = join(tc, 'cargo/bin') + ':' + env.PATH;
  }
  return spawnSync(local ? join(tc, 'cargo/bin/cargo') : 'cargo', args, { cwd: join(root, 'sim'), stdio: 'inherit', env: { ...env, ...opts.env } });
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(cargo(process.argv.slice(2)).status ?? 1);
