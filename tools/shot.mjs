// Screenshots and scripted checks of a page in headless Chromium on the real GPU.
//
//   node tools/shot.mjs --url "/dev/terrain.html?map=canyon" --out .cache/shots/canyon.png
//   options: --w 1600 --h 900 --dpr 1 --wait 90 (s until window.__ready is true) --settle 500 (ms after ready)
//            --eval "js returning something" (repeatable; runs before the picture; result is printed as JSON)
//            --shots "name=js;;name2=js2" extra pictures after running js, written next to --out as <out>-name.png
//            --quality 82 (writes jpg when --out ends in .jpg) --mobile --nogpu
//            --net 1 (bytes loaded until ready, by kind) --offline 1 (built site only: waits for the worker, cuts the connection, loads again)
//
// The page must set `window.__ready = true` when it is worth looking at. Console errors and page errors are printed.
// Only a few browsers may run at the same time on this machine: a slot file lock is taken first (.cache/shot-slots holds the number).
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, openSync, closeSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
for (;;) {
  for (let i = 0; i < slots() && !mine; i++) {
    const f = resolve(slotDir, String(i));
    if (existsSync(f)) { const pid = parseInt(readFileSync(f, 'utf8')); if (pid && !alive(pid)) rmSync(f, { force: true }); }
    try { const fd = openSync(f, 'wx'); writeFileSync(fd, String(process.pid)); closeSync(fd); mine = f; } catch {}
  }
  if (mine) break;
  if (Date.now() - t0 > 15 * 60e3) { console.error('no browser slot for 15 minutes'); process.exit(3); }
  await new Promise((r) => setTimeout(r, 400 + Math.random() * 400));
}
const release = () => { if (mine) rmSync(mine, { force: true }); mine = undefined; };
process.on('exit', release);
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { release(); process.exit(1); });

const browser = await chromium.launch({
  executablePath: process.env.AIRMODE_CHROME ?? '/usr/bin/chromium',
  headless: true,
  args: opt.nogpu ? [] : ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--mute-audio', '--autoplay-policy=no-user-gesture-required'],
});
let code = 0;
const guard = setTimeout(() => { console.error('hard timeout'); browser.close().finally(() => process.exit(4)); }, (Number(opt.wait) + 120) * 1000);
try {
  const ctx = await browser.newContext({ viewport: { width: Number(opt.w), height: Number(opt.h) }, deviceScaleFactor: Number(opt.dpr), hasTouch: !!opt.mobile, isMobile: !!opt.mobile });
  const page = await ctx.newPage();
  await page.addInitScript(() => performance.setResourceTimingBufferSize(5000));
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
  const snap = (path) => page.screenshot({ path, ...(path.endsWith('.jpg') ? { type: 'jpeg', quality: Number(opt.quality) } : {}) });
  await snap(out);
  console.log('[shot]', out);
  for (const part of opt.shots.split(';;').filter(Boolean)) {
    const at = part.indexOf('=');
    const [name, js] = [part.slice(0, at).trim(), part.slice(at + 1)];
    const r = await page.evaluate(js);
    if (r !== undefined && r !== null) console.log(`[eval ${name}]`, JSON.stringify(r));
    await page.waitForTimeout(Number(opt.settle));
    const p = out.replace(/(\.\w+)$/, `-${name}$1`);
    await snap(p);
    console.log('[shot]', p);
  }
} catch (e) { console.error('[shot] failed:', e.message); code = 1; }
finally { clearTimeout(guard); await browser.close(); release(); }
process.exit(code);
