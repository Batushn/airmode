// AIRMODE service worker. The table is filled in by tools/offline.ts during the build.
const TABLE = /* TABLE */ null;
const CODE = 'airmode-code-' + TABLE.version, FILES = 'airmode-files';
const root = new URL('./', self.location.href);
const key = (path) => new URL(path + '?h=' + TABLE.files[path], root).href;

async function store(cache, path, at) {
  const r = await fetch(new URL(path, root), { cache: 'no-cache' });
  if (!r.ok) throw new Error(path + ' ' + r.status);
  await cache.put(at, r);
}

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const code = await caches.open(CODE), files = await caches.open(FILES);
  await Promise.all([
    ...TABLE.code.map((p) => store(code, p, new URL(p, root).href)),
    ...TABLE.first.map(async (p) => { if (!(await files.match(key(p)))) await store(files, p, key(p)); }),
  ]);
  await self.skipWaiting();
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  // A page that is still open runs the release before this one and may ask for its code: keep one generation.
  const old = (await caches.keys()).filter((k) => k.startsWith('airmode-code-') && k !== CODE);
  await Promise.all(old.slice(0, -1).map((k) => caches.delete(k)));
  const files = await caches.open(FILES), valid = new Set(Object.keys(TABLE.files).map(key));
  await Promise.all((await files.keys()).filter((r) => !valid.has(r.url)).map((r) => files.delete(r)));
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== root.origin || !url.pathname.startsWith(root.pathname) || request.headers.has('range')) return;
  let path;
  try { path = decodeURIComponent(url.pathname.slice(root.pathname.length)); } catch { return; }
  if (request.mode === 'navigate' && (path === '' || path === 'index.html')) path = 'index.html';
  if (path in TABLE.files) e.respondWith(file(path, request));
  else if (/\.(js|css|wasm|woff2)$/.test(path)) e.respondWith(caches.match(new URL(path, root).href).then((r) => r || fetch(request)));
});

async function file(path, request) {
  const files = await caches.open(FILES), at = key(path);
  const hit = await files.match(at);
  if (hit) return hit;
  // Pages answers with a copy that may be ten minutes old, the table wants the new one.
  const r = await fetch(new URL(path, root), { cache: 'no-cache', signal: request.signal });
  // A full disk is no reason to stop: the game then simply loads from the net.
  if (r.ok) files.put(at, r.clone()).catch(() => {});
  return r;
}
