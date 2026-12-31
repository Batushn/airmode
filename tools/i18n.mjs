// Keys and catalogs of the languages beyond English and Turkish (see src/core/i18n.ts).
//
//   node tools/i18n.mjs keys                 collect every English text of the game into .cache/i18n/keys.json
//   node tools/i18n.mjs check [lang…]        what each catalog in src/locales misses, has too much, or breaks
//   node tools/i18n.mjs todo <lang> <dir> [n] write the missing keys of a language as chunks of n for a translator
//   node tools/i18n.mjs merge <lang> <dir>   take translated chunks back into src/locales/<lang>.json
//
// Texts come from the source (L('…', '…'), { en, tr } objects, [en, tr] pairs with Turkish letters) and from the built data
// (tests/i18n-harvest.test.ts). English put together at run time becomes a pattern: `Prop ${n} broken` is the key `Prop {0} broken`.
import { parse } from '@babel/parser';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const cache = join(root, '.cache/i18n'), keysFile = join(cache, 'keys.json'), locales = join(root, 'src/locales');
const LANGS = ['de', 'fr', 'es', 'it', 'pt', 'pl', 'ru', 'ja', 'zh', 'ko'];
const neat = (s) => (s.includes("'") ? s.replace(/([\p{L}\d])'(?=\p{L})/gu, '$1’') : s);
const TURKISH = /[çğıöşüÇĞİÖŞÜ]/;
const letters = (s) => s.match(/\p{L}/gu)?.length ?? 0;

function sources() {
  const out = [];
  (function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(f)) out.push(p); } })(join(root, 'src'));
  return out;
}

function collect() {
  const keys = new Map(), skipped = [];
  const add = (k, tr, at, hint) => {
    if (!k || letters(k) === 0) return;
    const e = keys.get(k) ?? { k, tr: tr ?? '', at: [] };
    if (!e.tr && tr) e.tr = tr;
    if (hint && !e.hint) e.hint = hint;
    if (e.at.length < 3 && at) e.at.push(at);
    keys.set(k, e);
  };
  for (const file of sources()) {
    const rel = file.slice(root.length + 1);
    if (rel === 'src/core/i18n.ts') continue;
    const code = readFileSync(file, 'utf8');
    const ast = parse(code, { sourceType: 'module', plugins: ['typescript', 'jsx'], errorRecovery: true });
    const src = (n) => code.slice(n.start, n.end);
    const text = (n) => (n?.type === 'StringLiteral' ? n.value : n?.type === 'TemplateLiteral' && !n.expressions.length ? n.quasis[0].value.cooked : null);
    const trOf = (n) => text(n) ?? (n ? src(n) : '');
    /** English side: a literal is a key; a template becomes a pattern, and literals inside its parts are keys of their own. */
    const english = (n, tr, at) => {
      const s = text(n);
      if (s !== null) return add(neat(s), tr, at);
      if (n?.type === 'TemplateLiteral') {
        const k = neat(n.quasis.map((q, i) => q.value.cooked + (i < n.expressions.length ? `{${i}}` : '')).join(''));
        if (letters(k.replace(/\{\d\}/g, '')) >= 3) add(k, tr, at, n.expressions.map((e, i) => `{${i}} = ${src(e).slice(0, 80)}`).join('; '));
        else skipped.push(`${at} ${k}`);
        n.expressions.forEach((e) => inner(e, at));
      } else if (n?.type === 'ConditionalExpression') { english(n.consequent, '', at); english(n.alternate, '', at); }
    };
    const inner = (n, at) => {
      if (!n) return;
      if (n.type === 'ConditionalExpression') { inner(n.consequent, at); inner(n.alternate, at); }
      else if (n.type === 'LogicalExpression') inner(n.right, at);
      else if (n.type === 'StringLiteral' && /\p{L}{2}/u.test(n.value)) add(neat(n.value), '', at);
      else if (n.type === 'TemplateLiteral') english(n, '', at);
    };
    const visit = (n) => {
      if (!n || typeof n.type !== 'string') return;
      const at = `${rel}:${n.loc?.start.line}`;
      if (n.type === 'CallExpression' && n.callee.type === 'Identifier' && (n.callee.name === 'L' || n.callee.name === 'N') && n.arguments.length >= 2) english(n.arguments[0], trOf(n.arguments[1]), at);
      else if (n.type === 'CallExpression' && n.callee.type === 'Identifier' && n.callee.name === 'X' && text(n.arguments[0]) !== null) add(neat(text(n.arguments[0])), trOf(n.arguments[3]), at, `values: ${src(n.arguments[1]).slice(0, 120)}; English: ${src(n.arguments[2]).slice(0, 120)}`);
      else if (n.type === 'ObjectExpression') {
        const p = {};
        for (const x of n.properties) if (x.type === 'ObjectProperty') p[x.key.name ?? x.key.value] = x.value;
        if (p.en && p.tr) english(p.en, trOf(p.tr), at);
      } else if (n.type === 'ArrayExpression' || n.type === 'CallExpression') {
        const list = n.type === 'ArrayExpression' ? n.elements : n.arguments;
        for (let i = 0; i + 1 < list.length; i++) {
          const a = text(list[i]), b = text(list[i + 1]);
          if (a !== null && b !== null && a !== b && TURKISH.test(b) && letters(a) >= 2) add(neat(a), b, at);
        }
      }
      for (const k in n) {
        if (k === 'loc' || k === 'start' || k === 'end' || k === 'leadingComments' || k === 'trailingComments') continue;
        const v = n[k];
        if (Array.isArray(v)) v.forEach(visit); else if (v && typeof v.type === 'string') visit(v);
      }
    };
    visit(ast.program);
  }
  // What only the built data knows.
  const harvest = join(cache, 'harvest.json');
  execFileSync('npx', ['vitest', 'run', 'tests/i18n-harvest.test.ts'], { cwd: root, env: { ...process.env, I18N_HARVEST: harvest }, stdio: 'ignore' });
  for (const { en, tr } of JSON.parse(readFileSync(harvest, 'utf8'))) add(neat(en), tr, 'data');
  return { keys: [...keys.values()], skipped };
}

const load = (l) => { const f = join(locales, `${l}.json`); return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {}; };
const holes = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

const [cmd, ...args] = process.argv.slice(2);
mkdirSync(cache, { recursive: true });
if (cmd === 'keys') {
  const { keys, skipped } = collect();
  writeFileSync(keysFile, JSON.stringify(keys, null, 1));
  console.log(`${keys.length} keys, ${keys.filter((k) => /\{\d\}/.test(k.k)).length} patterns, ${keys.reduce((a, k) => a + k.k.split(/\s+/).length, 0)} words`);
  if (skipped.length) console.log(`left out, too little fixed text to find again:\n  ${skipped.slice(0, 40).join('\n  ')}`);
} else if (cmd === 'check') {
  const keys = JSON.parse(readFileSync(keysFile, 'utf8')), known = new Set(keys.map((k) => k.k));
  let bad = 0;
  for (const l of args.length ? args : LANGS) {
    const c = load(l), have = Object.keys(c);
    const missing = keys.filter((k) => !(k.k in c)), stale = have.filter((k) => !known.has(k));
    const broken = have.filter((k) => known.has(k) && holes(k) !== holes(c[k]));
    bad += broken.length;
    console.log(`${l}: ${have.length - stale.length}/${keys.length} (${Math.round(((have.length - stale.length) / keys.length) * 1000) / 10}%), missing ${missing.length}, stale ${stale.length}, broken placeholders ${broken.length}`);
    for (const k of broken.slice(0, 10)) console.log(`  broken: ${k}  →  ${c[k]}`);
  }
  process.exitCode = bad ? 1 : 0;
} else if (cmd === 'todo') {
  const [l, dir, n = '350'] = args;
  const keys = JSON.parse(readFileSync(keysFile, 'utf8')), c = load(l);
  const todo = keys.filter((k) => !(k.k in c)).map(({ k, at, hint }) => ({ en: k, where: at[0].replace(/^src\//, ''), ...(hint ? { parts: hint } : {}) }));
  mkdirSync(dir, { recursive: true });
  const size = +n, count = Math.ceil(todo.length / size);
  for (let i = 0; i < count; i++) writeFileSync(join(dir, `${String(i).padStart(2, '0')}.json`), JSON.stringify(todo.slice(i * size, (i + 1) * size), null, 1));
  console.log(`${todo.length} keys in ${count} chunks in ${dir}`);
} else if (cmd === 'merge') {
  const [l, dir] = args;
  const keys = JSON.parse(readFileSync(keysFile, 'utf8')), c = load(l);
  let n = 0, rejected = 0;
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const got = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    for (const [k, v] of Object.entries(got)) {
      if (typeof v !== 'string' || !v.trim()) continue;
      if (holes(k) !== holes(v)) { rejected++; console.log(`  placeholders differ, left out: ${k} → ${v}`); continue; }
      c[k] = v; n++;
    }
  }
  // Same order as the keys, so that diffs stay small.
  const order = new Map(keys.map((k, i) => [k.k, i]));
  // Keys the game no longer has go.
  const sorted = Object.fromEntries(Object.entries(c).filter(([k]) => order.has(k)).sort((a, b) => (order.get(a[0]) ?? 1e9) - (order.get(b[0]) ?? 1e9)));
  mkdirSync(locales, { recursive: true });
  writeFileSync(join(locales, `${l}.json`), `${JSON.stringify(sorted, null, 1)}\n`);
  console.log(`${l}: ${n} taken, ${rejected} left out, ${Object.keys(sorted).length} in the catalog`);
} else {
  console.log('usage: node tools/i18n.mjs keys | check [lang…] | todo <lang> <dir> [n] | merge <lang> <dir>');
}
