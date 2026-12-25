// Screenshots and scripted checks of a page in headless Chromium on the real GPU.
//
//   node tools/shot.mjs --url "/dev/terrain.html?map=canyon" --out .cache/shots/canyon.png
//   options: --w 1600 --h 900 --dpr 1 --wait 90 (s until window.__ready is true) --settle 500 (ms after ready)
//            --eval "js returning something" (repeatable; runs before the picture; result is printed as JSON)
//            --shots "name=js;;name2=js2" extra pictures after running js, written next to --out as <out>-name.png
//            A step may also be @reload, @goto <address>, @offline or @online. --init "js" runs before the scripts of every page that is opened.
//            --quality 82 (writes jpg when --out ends in .jpg) --mobile --nogpu
//            --profile 1 (CPU time and garbage per function during every --shots script, into <out>-<name>.prof.txt; --profile fly: only for shots called fly...)
//            --net 1 (bytes loaded until ready, by kind) --offline 1 (built site only: waits for the worker, cuts the connection, loads again)
//
// The page must set `window.__ready = true` when it is worth looking at. Console errors and page errors are printed.
// Only a few browsers may run at the same time on this machine: a slot file lock is taken first (.cache/shot-slots holds the number).
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, openSync, closeSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = { url: '/', out: '.cache/shots/shot.png', w: 1600, h: 900, dpr: 1, wait: 90, settle: 500, quality: 85, eval: [], shots: '' };
for (let i = 0; i < args.length; i++) {
  const k = args[i].replace(/^--/, '');
  if (k === 'eval') opt.eval.push(args[++i]);
  else if (k === 'mobile' || k === 'nogpu') opt[k] = true;
  else opt[k] = args[++i];
}
const base = process.env.AIRMODE_URL ?? 'http://localhost:5199';
const url = /^https?:/.test(opt.url) ? opt.url : base + opt.url;

const slotDir = resolve(root, '.cache/slots');
mkdirSync(slotDir, { recursive: true });
const slots = () => { try { return Math.max(1, parseInt(readFileSync(resolve(root, '.cache/shot-slots'), 'utf8'))); } catch { return 2; } };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
let mine;
const t0 = Date.now();
// First come, first served, with a head start for maps that are being built and for the lead (AIRMODE_PRIO in minutes).
const queue = resolve(root, '.cache/slot-queue');
mkdirSync(queue, { recursive: true });
const building = (() => { const id = /[?&]map=([\w-]+)/.exec(opt.url)?.[1]; try { return !!id && readFileSync(resolve(root, `.cache/maps/${id}.claim`), 'utf8').startsWith('in'); } catch { return false; } })();
const rank = t0 - Number(process.env.AIRMODE_PRIO ?? (building ? 12 : 0)) * 60e3, ticket = resolve(queue, String(process.pid));
writeFileSync(ticket, String(rank));
const myTurn = () => {
  for (const pid of readdirSync(queue)) {
    if (Number(pid) === process.pid) continue;
    if (!alive(Number(pid))) { rmSync(resolve(queue, pid), { force: true }); continue; }
    try { if (Number(readFileSync(resolve(queue, pid), 'utf8')) < rank) return false; } catch { /* just left */ }
  }
  return true;
};
for (;;) {
  for (let i = 0; myTurn() && i < slots() && !mine; i++) {
    const f = resolve(slotDir, String(i));
    if (existsSync(f)) { const pid = parseInt(readFileSync(f, 'utf8')); if (pid && !alive(pid)) rmSync(f, { force: true }); }
    try { const fd = openSync(f, 'wx'); writeFileSync(fd, String(process.pid)); closeSync(fd); mine = f; } catch {}
  }
  if (mine) { rmSync(ticket, { force: true }); break; }
  if (Date.now() - t0 > 40 * 60e3) { console.error('no browser slot for 40 minutes'); process.exit(3); }
  await new Promise((r) => setTimeout(r, 400 + Math.random() * 400));
}
const release = () => { rmSync(ticket, { force: true }); if (mine) rmSync(mine, { force: true }); mine = undefined; };
process.on('exit', release);
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { release(); process.exit(1); });

// A browser that is already running costs less memory than one of our own (.cache/browser-ws holds its address)
const shared = async () => {
  if (opt.nogpu || opt.own) return null;
  try { return await chromium.connect(readFileSync(resolve(root, '.cache/browser-ws'), 'utf8').trim(), { timeout: 5000 }); } catch { return null; }
};
const browser = (await shared()) ?? await chromium.launch({
  executablePath: process.env.AIRMODE_CHROME ?? '/usr/bin/chromium',
  headless: true,
  args: opt.nogpu ? [] : ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--disable-domain-blocking-for-3d-apis', '--disable-gpu-process-crash-limit', '--disable-gpu-watchdog', '--mute-audio', '--autoplay-policy=no-user-gesture-required'],
});
let code = 0;
const guard = setTimeout(() => { console.error('hard timeout'); browser.close().finally(() => process.exit(4)); }, (Number(opt.wait) + 120) * 1000);
try {
  const ctx = await browser.newContext({ viewport: { width: Number(opt.w), height: Number(opt.h) }, deviceScaleFactor: Number(opt.dpr), hasTouch: !!opt.mobile, isMobile: !!opt.mobile });
  const page = await ctx.newPage();
  await page.addInitScript(() => performance.setResourceTimingBufferSize(5000));
  if (opt.init) await page.addInitScript(opt.init);
  const seen = new Set();
  const say = (kind, text) => { const line = `[${kind}] ${text}`.slice(0, 700); if (!seen.has(line)) { seen.add(line); console.log(line); } };
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) || /^\[dev\]/.test(m.text())) say(m.type(), m.text()); });
  page.on('pageerror', (e) => say('pageerror', e.stack ?? e.message));
  page.on('requestfailed', (r) => say('requestfailed', `${r.url()} ${r.failure()?.errorText}`));
  page.on('response', (r) => { if (r.status() >= 400) say('http', `${r.status()} ${r.url()}`); });
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  try { await page.waitForFunction(() => window.__ready === true, null, { timeout: Number(opt.wait) * 1000, polling: 200 }); }
  catch { console.log(`[shot] window.__ready was not set within ${opt.wait}s, taking the picture anyway`); code = 2; }
  if (opt.offline) {
    await page.evaluate(() => navigator.serviceWorker.ready.then((r) => r.active.state === 'activated' || new Promise((d) => r.active.addEventListener('statechange', d))));
    // The first load ran without the worker, the second fills the cache, the third has no connection.
    for (const cut of [false, true]) {
      await ctx.setOffline(cut);
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForFunction(() => window.__ready === true, null, { timeout: Number(opt.wait) * 1000, polling: 200 }).catch(() => { console.log(`[offline] not ready, connection ${cut ? 'cut' : 'on'}`); code = 5; });
    }
    console.log('[offline]', await page.evaluate(() => ({ controlled: !!navigator.serviceWorker.controller, online: navigator.onLine })));
  }
  if (opt.net) console.log('[net]', JSON.stringify(await page.evaluate(() => {
    const kinds = {};
    let total = 0;
    for (const r of performance.getEntriesByType('resource')) {
      const kind = /\/assets\/(textures|models|skies|maps)\//.exec(r.name)?.[1] ?? /\.(\w+)(\?|$)/.exec(r.name)?.[1] ?? 'other', b = r.encodedBodySize;
      total += b; kinds[kind] = (kinds[kind] ?? 0) + b;
    }
    return { mb: +(total / 1e6).toFixed(2), ...Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, +(v / 1e6).toFixed(2)])) };
  })));
  await page.waitForTimeout(Number(opt.settle));
  for (const js of opt.eval) console.log('[eval]', JSON.stringify(await page.evaluate(js)));
  const out = resolve(root, opt.out);
  mkdirSync(dirname(out), { recursive: true });
  const snap = (path) => page.screenshot({ timeout: 120000, path, ...(path.endsWith('.jpg') ? { type: 'jpeg', quality: Number(opt.quality) } : {}) });
  await snap(out);
  console.log('[shot]', out);
  for (const part of opt.shots.split(';;').filter(Boolean)) {
    const at = part.indexOf('=');
    const [name, js] = [part.slice(0, at).trim(), part.slice(at + 1)];
    const cdp = opt.profile && (opt.profile === '1' || name.startsWith(opt.profile)) ? await ctx.newCDPSession(page) : null;
    if (cdp) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); await cdp.send('HeapProfiler.startSampling', { samplingInterval: 8192, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true }); }
    const r = js.startsWith('@') ? await command(ctx, page, js) : await page.evaluate(js);
    if (cdp) {
      const { profile: cpu } = await cdp.send('Profiler.stop'), { profile: heap } = await cdp.send('HeapProfiler.stopSampling');
      writeFileSync(out.replace(/(\.\w+)$/, `-${name}.prof.txt`), hot(cpu, heap));
    }
    if (r !== undefined && r !== null) console.log(`[eval ${name}]`, JSON.stringify(r));
    await page.waitForTimeout(Number(opt.settle));
    const p = out.replace(/(\.\w+)$/, `-${name}$1`);
    await snap(p);
    console.log('[shot]', p);
  }
} catch (e) { console.error('[shot] failed:', e.message); code = 1; }
finally { clearTimeout(guard); await browser.close(); release(); }
process.exit(code);

/** Steps that a script inside of the page cannot do. A page is shown as early as possible, the next step decides what to wait for. */
async function command(ctx, page, line) {
  const [what, ...rest] = line.trim().split(' ');
  if (what === '@reload') await page.reload({ waitUntil: 'commit' });
  else if (what === '@goto') await page.goto(base + rest.join(' '), { waitUntil: 'commit' });
  else if (what === '@offline' || what === '@online') await ctx.setOffline(what === '@offline');
  else throw new Error(`unknown step ${what}`);
}

/** Functions by their own time and by the bytes they allocated. */
function hot(cpu, heap) {
  const at = (f) => `${f.functionName || '(anonymous)'} ${f.url.replace(/^.*?\/\/[^/]+/, '').replace(/\?.*/, '')}:${f.lineNumber + 1}`;
  const byId = new Map(cpu.nodes.map((n) => [n.id, n])), self = new Map(), total = new Map(), parent = new Map();
  for (const n of cpu.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  let all = 0;
  cpu.samples.forEach((id, i) => {
    const ms = Math.max(0, cpu.timeDeltas[i]) / 1000, seen = new Set();
    all += ms;
    const own = at(byId.get(id).callFrame);
    self.set(own, (self.get(own) ?? 0) + ms);
    for (let n = id; n !== undefined; n = parent.get(n)) { const k = at(byId.get(n).callFrame); if (!seen.has(k)) { seen.add(k); total.set(k, (total.get(k) ?? 0) + ms); } }
  });
  const alloc = new Map();
  let bytes = 0;
  const walk = (n) => { const b = n.selfSize; bytes += b; const k = at(n.callFrame); alloc.set(k, (alloc.get(k) ?? 0) + b); n.children.forEach(walk); };
  walk(heap.head);
  const top = (m, sum, unit) => [...m].sort((a, b) => b[1] - a[1]).slice(0, 60).map(([k, v]) => `${((v / sum) * 100).toFixed(1).padStart(5)} % ${v.toFixed(0).padStart(9)} ${unit}  ${k}`).join('\n');
  return `own time (${all.toFixed(0)} ms)\n${top(self, all, 'ms')}\n\ntotal time\n${top(total, all, 'ms')}\n\nallocated (${(bytes / 1e6).toFixed(1)} MB)\n${top(alloc, bytes, 'B')}\n`;
}
