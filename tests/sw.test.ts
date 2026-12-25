// The service worker in a small stand-in for its surroundings: weak machines load only the beginning of texture files, online and offline.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SITE = 'https://site.test/app/', PATH = 'assets/textures/a/albedo.ktx2';
const FILE = Uint8Array.from({ length: 1000 }, (_, i) => i % 251);

function worker(version = 'v1', hash = 'h1', stores = new Map<string, Map<string, Response>>()) {
  const events: Record<string, (e: unknown) => void> = {}, asked: (string | null)[] = [], net = { on: true };
  const urlOf = (r: string | URL | { url: string }) => typeof r === 'string' ? r : 'url' in r ? r.url : r.href;
  const open = (name: string) => {
    const m = stores.get(name) ?? new Map<string, Response>();
    stores.set(name, m);
    return Promise.resolve({
      match: async (r: string) => m.get(urlOf(r))?.clone(),
      put: async (r: string, a: Response) => { if (a.status === 206) throw new TypeError('partial'); m.set(urlOf(r), a); },
      keys: async () => [...m.keys()].map((url) => ({ url })),
      delete: async (r: { url: string }) => m.delete(r.url),
    });
  };
  const caches = { open, keys: async () => [...stores.keys()], delete: async (k: string) => stores.delete(k), match: async () => undefined };
  const fetch = async (_: URL, o: { headers?: { Range?: string } } = {}) => {
    if (!net.on) throw new TypeError('offline');
    const range = o.headers?.Range ?? null, to = Number(/-(\d+)$/.exec(range ?? '')?.[1]);
    asked.push(range);
    return range ? new Response(FILE.slice(0, to + 1), { status: 206 }) : new Response(FILE.slice());
  };
  const self = { location: { href: `${SITE}sw.js` }, addEventListener: (n: string, f: (e: unknown) => void) => { events[n] = f; }, skipWaiting: async () => undefined, clients: { claim: async () => undefined } };
  const table = { version, code: [], first: [], files: { [PATH]: hash } };
  new Function('self', 'caches', 'fetch', readFileSync('tools/sw.js', 'utf8').replace('/* TABLE */ null', JSON.stringify(table)))(self, caches, fetch);
  const get = async (range?: string): Promise<Response | undefined> => {
    let answer: Promise<Response> | undefined;
    events.fetch!({ request: new Request(SITE + PATH, range ? { headers: { Range: range } } : undefined), respondWith: (p: Promise<Response>) => { answer = p; } });
    return answer;
  };
  const activate = () => new Promise<void>((ok, no) => { events.activate!({ waitUntil: (p: Promise<void>) => p.then(ok, no) }); });
  return { get, activate, asked, net, stores };
}
const size = async (r: Response | undefined) => (await r!.arrayBuffer()).byteLength;

describe('service worker', () => {
  it('keeps the beginning of a file for the next flight without a connection', async () => {
    const w = worker(), r = await w.get('bytes=0-99');
    expect(r!.status).toBe(200);
    expect(await size(r)).toBe(100);
    w.net.on = false;
    expect(await size(await w.get('bytes=0-99'))).toBe(100);
    await expect(w.get('bytes=0-499')).rejects.toThrow();
    expect(w.asked).toEqual(['bytes=0-99']);
  });
  it('answers with the whole file when it has it', async () => {
    const w = worker();
    expect(await size(await w.get())).toBe(1000);
    w.net.on = false;
    expect(await size(await w.get('bytes=0-99'))).toBe(1000);
    expect(await size(await w.get())).toBe(1000);
  });
  it('never takes a beginning for the whole file', async () => {
    const w = worker();
    await w.get('bytes=0-99');
    expect(await size(await w.get())).toBe(1000);
  });
  it('leaves other ranges to the browser', async () => {
    const w = worker();
    expect(await w.get('bytes=100-199')).toBeUndefined();
  });
  it('drops beginnings of files that changed and keeps the others', async () => {
    const a = worker(); await a.get('bytes=0-99'); await a.get();
    const same = worker('v2', 'h1', a.stores); await same.activate();
    expect(a.stores.get('airmode-files')!.size).toBe(2);
    const changed = worker('v3', 'h2', a.stores); await changed.activate();
    expect(a.stores.get('airmode-files')!.size).toBe(0);
  });
});
