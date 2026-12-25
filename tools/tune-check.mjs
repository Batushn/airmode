// Flies every preset on the real simulator and prints how it behaves. Run it after each change of the physics, the parts or the tunes.
//   node tools/tune-check.mjs [preset ...] [--quick] [--json file] [--wasm file] [--md]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// The sources import each other without extensions; Node strips the types itself.
registerHooks({
  resolve(spec, ctx, next) {
    if (/^\.{1,2}\//.test(spec) && ctx.parentURL?.startsWith('file:')) {
      const base = resolve(dirname(fileURLToPath(ctx.parentURL)), spec);
      for (const f of [`${base}.ts`, `${base}/index.ts`]) if (existsSync(f)) return { url: pathToFileURL(f).href, format: 'module-typescript', shortCircuit: true };
    }
    return next(spec, ctx);
  },
});
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2), value = (k) => { const n = args.indexOf(k); return n < 0 ? undefined : args.splice(n, 2)[1]; }, flag = (k) => { const n = args.indexOf(k); return n >= 0 && !!args.splice(n, 1); };
const wasm = value('--wasm') ?? 'public/airmode_sim.wasm', json = value('--json'), quick = flag('--quick'), md = flag('--md');
const { instantiate } = await import('../src/sim/wasm.ts');
const { PRESETS } = await import('../src/drone/presets.ts');
const { measure } = await import('../tests/tune.helpers.ts');

const unknown = args.filter((a) => !PRESETS.some((p) => p.id === a));
if (unknown.length) { console.error(`unknown preset or option: ${unknown.join(' ')}\npresets: ${PRESETS.map((p) => p.id).join(' ')}`); process.exit(1); }
const compiled = await WebAssembly.compile(readFileSync(resolve(root, wasm)));
const reports = [];
for (const p of PRESETS) if (!args.length || args.includes(p.id)) { process.stderr.write(`${p.id} `); reports.push(measure(await instantiate(compiled), p, quick)); }
process.stderr.write('\n');
if (json) writeFileSync(resolve(root, json), JSON.stringify(reports));

const f = (v, d = 0) => (v === undefined || !Number.isFinite(v) ? '-' : v.toFixed(d));
const TABLES = {
  'Airframe and power': [
    ['g', (r) => f(r.auw)], ['T/W full', (r) => f(r.tw, 1)], ['3.6 V', (r) => f(r.twLow, 1)], ['hover %', (r) => f(r.hoverThrottle)], ['hover A', (r) => f(r.hoverAmps, 1)], ['hover min', (r) => f(r.hoverMin, 1)],
    ['km/h', (r) => f(r.speed)], ['climb m/s', (r) => f(r.climb)], ['punch g', (r) => f(r.punch, 1)], ['m/s in 1 s', (r) => f(r.punchSpeed)], ['V/cell', (r) => f(r.sag, 2)], ['peak A', (r) => f(r.peakAmps)], ['tau ms', (r) => f(r.tau)],
    ['hard A', (r) => f(r.hardAmps)], ['hard min', (r) => f(r.hardMin, 1)], ['motor C', (r) => f(r.temp)],
  ],
  'Response to a 40 ms stick movement, roll / pitch / yaw': [
    ['deg/s full', (r) => r.full.map((s) => f(s.target)).join(' ')], ['delay ms', (r) => r.half.map((s) => f(s.delay)).join(' ')], ['rise ms', (r) => r.full.map((s) => f(s.rise)).join(' ')],
    ['over % half', (r) => r.half.map((s) => f(s.over)).join(' ')], ['over % full', (r) => r.full.map((s) => f(s.over)).join(' ')], ['settle ms half', (r) => r.half.map((s) => f(s.settle)).join(' ')], ['settle ms full', (r) => r.full.map((s) => f(s.settle)).join(' ')],
    ['360 s', (r) => r.flips.map((s) => f(s.time, 2)).join(' ')], ['bounce %', (r) => r.flips.map((s) => f(s.bounce)).join(' ')], ['still after ms', (r) => r.flips.map((s) => f(s.settle)).join(' ')],
  ],
  'Propwash and noise': [
    ['chop rms', (r) => f(r.chop.rms, 1)], ['peak', (r) => f(r.chop.peak)], ['Hz', (r) => f(r.chop.hz)], ['limit %', (r) => f(r.chop.limit)],
    ['split S rms', (r) => f(r.splitS.rms, 1)], ['peak', (r) => f(r.splitS.peak)], ['Hz', (r) => f(r.splitS.hz)], ['limit %', (r) => f(r.splitS.limit)],
    ['hover gyro', (r) => f(r.noise, 2)], ['raw', (r) => f(r.noiseRaw, 2)], ['hard limit %', (r) => f(r.hardLimit)],
  ],
};
for (const [title, cols] of Object.entries(TABLES)) {
  const rows = [['preset', ...cols.map((c) => c[0])], ...reports.map((r) => [r.id, ...cols.map((c) => c[1](r))])], w = rows[0].map((_, k) => Math.max(...rows.map((r) => r[k].length)));
  console.log(`\n${title}`);
  rows.forEach((r, k) => {
    console.log(md ? `| ${r.join(' | ')} |` : r.map((c, n) => (n ? c.padStart(w[n]) : c.padEnd(w[n]))).join('  '));
    if (md && !k) console.log(`|${r.map(() => '---').join('|')}|`);
  });
}
