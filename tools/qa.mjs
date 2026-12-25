// Checks maps in the real game: loads each one, lets the bot fly every course with collisions, measures the reference run, takes pictures.
//
//   node tools/qa.mjs [map ids, default all] [--quality high] [--url http://localhost:5199] [--out .cache/qa] [--write | --medals]
//
// Per map one JSON file with: load time, errors, triangles and draw calls, and per course the calm reference run (as the author ghost flies it) and a
// flight at two levels in the wind of the map. --write puts the medals into src/maps/index.ts and src/maps/<id>.ts;
// --medals does only that, from the results of the last run.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2), ids = [], opt = { quality: 'high', url: 'http://localhost:5199', out: '.cache/qa' };
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--write' || args[i] === '--medals') opt[args[i].slice(2)] = true;
  else if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
  else ids.push(args[i]);
}
const index = resolve(root, 'src/maps/index.ts');
const all = [...readFileSync(index, 'utf8').matchAll(/^ {4}id: '([\w-]+)'/gm)].map((m) => m[1]);
const dir = resolve(root, opt.out);
mkdirSync(dir, { recursive: true });

/** Runs inside the page. */
const check = async () => {
  const app = window.__app, { PRESETS } = await import('/src/drone/index.ts');
  const first = app.session, world = first.world, map = first.req.map, courses = [];
  const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
  first.frozen = true;
  for (const c of map.courses) {
    const drone = PRESETS.find((d) => d.id === c.drone) ?? first.req.drone, out = { id: c.id, drone: drone.id, medals: c.medals, flights: [] };
    courses.push(out);
    app.session.req.world = world; // so that it survives the change of the session
    for (const level of [0.6, 0.85]) {
      app.session.req.world = world;
      await app.start({ map, drone, mode: 'race', course: c.id, autopilot: level, world });
      const s = app.session;
      if (level === 0.6) try { const r = await s.calibrate(); out.time = r.time; out.laps = r.laps; out.level = r.level; } catch (e) { out.error = String(e); }
      s.restart();
      const f = { level, crashes: [], time: null }, race = s.race, limit = (out.time ?? 90) * 1.6 + 15;
      let down = null, t = 0;
      for (; t < limit && race.state.phase !== 'finished'; t += 0.1) {
        s.frozen = false; s.skip(0.1); s.frozen = true;
        const now = s.crashed;
        if (now && now !== down) { const p = app.sim.state; f.crashes.push({ kind: now, t: +t.toFixed(1), gate: race.state.gate, at: [p[1], p[2], p[3]].map((v) => +v.toFixed(1)) }); if (f.crashes.length > 2) break; }
        down = now;
        if (Math.round(t * 10) % 50 === 0) await wait(0);
      }
      if (race.state.phase === 'finished') f.time = +race.state.time.toFixed(2);
      else f.gate = `${race.state.lap}/${race.state.gate}`;
      out.flights.push(f);
    }
  }
  // Real frames for the numbers of the renderer
  const c = map.courses[0];
  app.session.req.world = world;
  await app.start({ map, drone: PRESETS.find((d) => d.id === (c?.drone ?? map.drone)) ?? first.req.drone, mode: c ? 'race' : 'free', course: c?.id, autopilot: c ? 0.6 : undefined, world });
  const worst = { calls: 0, triangles: 0, gpu: 0 }, end = performance.now() + 14000;
  while (performance.now() < end) {
    await wait(150);
    const s = app.engine.stats; worst.calls = Math.max(worst.calls, s.calls); worst.triangles = Math.max(worst.triangles, s.triangles); worst.gpu = Math.max(worst.gpu, s.gpuMs);
  }
  const s = app.engine.stats;
  return { map: map.id, objects: map.objects.length, worst, end: { fps: Math.round(s.fps), gpu: +s.gpuMs.toFixed(2) }, courses };
};

let bad = 0;
for (const id of ids.length ? ids : all) {
  if (opt.medals) { const f = resolve(dir, `${id}.json`), r = existsSync(f) && JSON.parse(readFileSync(f, 'utf8')); if (r?.courses) write(id, r.courses); else console.log(`${id}: no result in ${opt.out}`); continue; }
  const t0 = Date.now(), jpg = `${opt.out}/${id}.jpg`;
  const r = spawnSync('node', [resolve(root, 'tools/shot.mjs'), '--url', `${opt.url}/?map=${id}&mode=race&autopilot=0.6&t=6&lang=en&quality=${opt.quality}`, '--out', jpg, '--w', '1600', '--h', '900', '--wait', '600', '--quality', '82', '--net', '1',
    '--shots', `chase=__app.session.setCamera('chase', true), __app.session.skip(3), undefined;;qa=(${check})()`], { cwd: root, encoding: 'utf8', timeout: 3600e3, maxBuffer: 1 << 26 });
  const text = `${r.stdout}${r.stderr}`, found = /\[eval qa\] (.*)/.exec(text), net = /\[net\] (.*)/.exec(text);
  const result = { ...(found ? JSON.parse(found[1]) : { map: id, failed: text.slice(-800) || 'no answer' }), net: net && JSON.parse(net[1]), seconds: Math.round((Date.now() - t0) / 1000), log: text.split('\n').filter((l) => /^\[(error|warning|pageerror|requestfailed|http)\]/.test(l)) };
  writeFileSync(resolve(dir, `${id}.json`), JSON.stringify(result, null, 1));
  const lines = (result.courses ?? []).map((c) => `  ${c.id.padEnd(12)} ${c.drone.padEnd(18)} author ${c.medals.author}  bot ${c.time?.toFixed(2) ?? c.error} (${c.level})  ${c.flights.map((f) => `${f.level}: ${f.time ?? `stopped at ${f.gate}`}${f.crashes.length ? ` ${JSON.stringify(f.crashes)}` : ''}`).join('  ')}`);
  console.log(`${id}: ${result.failed ? `FAILED ${result.failed}` : `${result.net?.mb} MB, ${(result.worst.triangles / 1e6).toFixed(2)} M triangles, ${result.worst.calls} calls, gpu ${result.worst.gpu.toFixed(1)} ms`}, ${result.log.length} messages, ${result.seconds} s\n${lines.join('\n')}${result.log.length ? `\n  ${result.log.slice(0, 5).join('\n  ')}` : ''}`);
  if (result.failed || result.courses.some((c) => !c.time)) bad++;
  if (opt.write && result.courses) write(id, result.courses);
}
process.exit(bad ? 1 : 0);

/** The author medal is the quickest clean run rounded up a little, the steps to the others are the same for all maps. */
function write(id, courses) {
  const up = (v, step) => (Math.ceil(v / step) * step).toFixed(1).replace(/\.0$/, '');
  for (const file of [index, resolve(root, `src/maps/${id}.ts`)]) {
    if (!existsSync(file)) continue;
    let s = readFileSync(file, 'utf8');
    const from = file === index ? s.indexOf(`    id: '${id}'`) : 0, next = file === index ? s.indexOf('\n  {', from) : -1, to = next < 0 ? s.length : next;
    let part = s.slice(from, to);
    for (const c of courses) {
      if (!c.time) continue;
      // A clean flight in the wind of the map may be quicker than the calm reference run.
      const a = Math.min(c.time, ...c.flights.filter((f) => f.time && !f.crashes.length).map((f) => f.time)) * 1.01, m = `medals: { bronze: ${up(a * 1.8, 0.5)}, silver: ${up(a * 1.35, 0.5)}, gold: ${up(a * 1.12, 0.1)}, author: ${up(a, 0.1)} }`;
      const re = new RegExp(`(id: '${c.id}', name:[^\\n]*?(?:\\n[^\\n]*?){0,14}?)medals: \\{[^}]*\\}`);
      if (!re.test(part)) { console.log(`  no medals of ${id}/${c.id} in ${file}`); continue; }
      part = part.replace(re, (_, head) => head + m);
    }
    writeFileSync(file, s.slice(0, from) + part + s.slice(to));
  }
}
