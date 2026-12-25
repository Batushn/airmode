// Files, the clipboard and share links. A link carries the whole map in the URL hash, nothing is uploaded anywhere.
import { Inflate, deflateSync, strFromU8, strToU8 } from 'fflate';
import { L } from '../core/i18n';
import type { GateDef, L10n, MapDef, ObjectDef, Vec3 } from '../core/types';
import { MAP_VERSION, readMap } from '../world/validate';

/** Something that is not a map, with a message for the person who pasted it. */
export class MapFormatError extends Error {
  constructor(readonly text: L10n) { super(text.en); this.name = 'MapFormatError'; }
}
/** Everything that comes from outside goes through readMap, which copies known fields and clamps them. */
export function sanitizeMap(json: unknown): MapDef {
  const version = (json as { version?: unknown } | null)?.version;
  if (typeof version === 'number' && version > MAP_VERSION) throw new MapFormatError(L('This map was made with a newer version of AIRMODE. Reload the page to update the game.', 'Bu harita AIRMODE’un daha yeni bir sürümüyle yapılmış. Oyunu güncellemek için sayfayı yenile.'));
  const r = readMap(json);
  if (!r) throw new MapFormatError(L('This is not an AIRMODE map.', 'Bu bir AIRMODE haritası değil.'));
  return r.map;
}

/** Refuse links and files that would unpack to more than this. */
const MAX_JSON = 12_000_000;
const MAX_LINK = 2_000_000;
/** Longest link that chat programs keep intact, and the longest that browsers open reliably. */
export const LINK_GOOD = 8_000;
export const LINK_MAX = 64_000;

// Words every map contains, so that small maps make short links. Part of the format "1": never change it, add a format "2" instead.
const DICTIONARY = strToU8(
  '"horizon":"plains""horizon":"hills""grass":{"density":1,"height":0.2},"weather":{"type":"none","amount":0},"ambience":["wind""probe":{"min":[,"max":[,"cell":' +
  '"tags":[],"scatter":[{"items":[{"prefab":"","weight":1,"params":{}}],"count":,"seed":1,"area":{"shape":"circle","x":0,"z":0,"r":},"min_distance":,"scale":[0.8,1.2],"slope_max":30,"cluster":0.5' +
  '"terrain":{"size":400,"resolution":257,"ops":[{"op":"flat","height":0},{"op":"fbm","amp":,"freq":0.01,"octaves":5}],"layers":[{"texture":"leafy_grass","material":"grass","grass":1},{"texture":"dirt_floor","mask":"paint0","material":"dirt"}]' +
  '"env":{"sky":"noon_clouds","sky_rotation":0,"exposure":0,"fog":{"density":0.0005,"height_falloff":0.02},"wind":{"x":0,"z":0,"turbulence":0.2,"gust":1}}' +
  '"bounds":{"radius":,"ceiling":},"spawns":[{"pos":[0,0.1,0],"yaw":0,"snap":true}],"courses":[{"id":"main","name":{"en":"Race","tr":"Yarış"},"kind":"race","laps":3,"gates":[{"object":"o1"},{"object":"o2"},"kind":"checkpoint""kind":"dive"' +
  '"medals":{"bronze":,"silver":,"gold":,"author":},"line":[[' +
  '{"version":1,"id":"user-","name":{"en":"","tr":""},"author":"Pilot","blurb":{"en":"","tr":""},"category":"race","scale":"normal","difficulty":2,"objects":[{"id":"o1","prefab":"","pos":[,0,],"rot":[0,90,0],"scale":,"params":{"color":"#","height":},"snap":true,"group":"g1"},{"id":"o',
);

export function toBase64Url(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function fromBase64(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
/** Inflates at most `max` bytes: a hostile link cannot fill the memory. */
export function inflateCapped(data: Uint8Array, max: number, dictionary?: Uint8Array): Uint8Array {
  const chunks: Uint8Array[] = [];
  let total = 0;
  const inf = new Inflate({ dictionary }, (chunk) => {
    total += chunk.length;
    if (total > max) throw new MapFormatError(L('This map is too big to open.', 'Bu harita açılamayacak kadar büyük.'));
    chunks.push(chunk);
  });
  // Small steps, because the output of one push is collected before the callback can refuse it.
  const step = 16384;
  for (let i = 0; i < data.length || i === 0; i += step) inf.push(data.subarray(i, i + step), i + step >= data.length);
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

export function packMap(map: MapDef): string {
  return `1.${toBase64Url(deflateSync(strToU8(JSON.stringify(map)), { level: 9, dictionary: DICTIONARY }))}`;
}
export function unpackMap(text: string): MapDef {
  if (text.length > MAX_LINK) throw new MapFormatError(L('This link is too long.', 'Bu bağlantı çok uzun.'));
  const m = /^(\d+)\.([A-Za-z0-9_-]+)$/.exec(text.trim());
  if (!m) throw new MapFormatError(L('This map link is damaged. Ask for it again or use a map file.', 'Harita bağlantısı bozuk. Yeniden iste ya da harita dosyası kullan.'));
  if (m[1] !== '1') throw new MapFormatError(L('This link was made with a newer version of AIRMODE.', 'Bu bağlantı AIRMODE’un daha yeni bir sürümüyle yapılmış.'));
  let json: unknown;
  try { json = JSON.parse(strFromU8(inflateCapped(fromBase64(m[2]), MAX_JSON, DICTIONARY))); } catch (e) {
    if (e instanceof MapFormatError) throw e;
    throw new MapFormatError(L('This map link is damaged. Ask for it again or use a map file.', 'Harita bağlantısı bozuk. Yeniden iste ya da harita dosyası kullan.'));
  }
  return sanitizeMap(json);
}

/** `#map=1.xxxx` */
export function shareUrl(map: MapDef, base = typeof location !== 'undefined' ? location.href : 'https://airmode.example/'): string {
  const u = new URL(base);
  u.hash = `map=${packMap(map)}`;
  u.search = '';
  return u.href;
}
/** Reads a share link from a hash or a full URL. Null when there is none; throws MapFormatError when it is broken. */
export function parseShareHash(hash: string): MapDef | null {
  const at = hash.indexOf('#');
  const m = /(?:^|&)map=([^&]*)/.exec(at >= 0 ? hash.slice(at + 1) : hash);
  return m ? unpackMap(m[1]) : null;
}

/** Text a person pastes: a file, a share link or its hash. */
export function parseMapText(text: string): MapDef {
  const s = text.trim();
  if (s.length > MAX_JSON) throw new MapFormatError(L('This file is too big.', 'Bu dosya çok büyük.'));
  if (s.startsWith('{')) {
    let json: unknown;
    try { json = JSON.parse(s); } catch { throw new MapFormatError(L('This file is damaged: it is not valid JSON.', 'Dosya bozuk: geçerli bir JSON değil.')); }
    return sanitizeMap(json);
  }
  const shared = parseShareHash(s);
  if (shared) return shared;
  if (!/^\d+\.[\w+/=-]+$/.test(s)) throw new MapFormatError(L('There is no AIRMODE map in this text.', 'Bu metinde AIRMODE haritası yok.'));
  return unpackMap(s);
}
/** Readable JSON: one object, gate or scatter rule per line, so that maps make good diffs in pull requests. */
export function formatMap(map: MapDef): string {
  const lines: string[] = [];
  const perLine = new Set(['objects', 'scatter', 'courses', 'spawns', 'spots']);
  for (const [k, v] of Object.entries(map)) {
    if (v === undefined) continue;
    if (Array.isArray(v) && perLine.has(k) && v.length) lines.push(`  ${JSON.stringify(k)}: [\n${v.map((x) => `    ${JSON.stringify(x)}`).join(',\n')}\n  ]`);
    else lines.push(`  ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
  }
  return `{\n${lines.join(',\n')}\n}\n`;
}

// ── Clipboard between maps: plain text, so it also works between two browser windows and in a chat.
export interface Clip { airmode: 'objects'; version: 1; objects: ObjectDef[]; gates?: { object: string; opening?: number; kind?: GateDef['kind']; both?: boolean; rot?: Vec3 }[]; pivot: Vec3 }
export function clipText(objects: readonly ObjectDef[], gates: Clip['gates'], pivot: Vec3): string {
  return JSON.stringify({ airmode: 'objects', version: 1, objects: [...objects], gates: gates?.length ? gates : undefined, pivot } satisfies Clip);
}
export function parseClip(text: string): Clip | null {
  if (text.length > 4_000_000 || !text.includes('"airmode"')) return null;
  try {
    const v = JSON.parse(text) as Partial<Clip>;
    if (v?.airmode !== 'objects' || !Array.isArray(v.objects)) return null;
    const objects = readMap({ objects: v.objects.slice(0, 2000) })?.map.objects;
    if (!objects?.length) return null;
    const ids = new Set(objects.map((o) => o.id));
    const gates = (Array.isArray(v.gates) ? v.gates : []).slice(0, 200).filter((g) => g && typeof g.object === 'string' && ids.has(g.object))
      .map((g) => ({ object: g.object, ...(typeof g.opening === 'number' ? { opening: Math.max(0, Math.floor(g.opening)) } : {}), ...(g.kind && ['gate', 'flag', 'dive', 'checkpoint', 'finish'].includes(g.kind) ? { kind: g.kind } : {}), ...(g.both === true ? { both: true } : {}), ...(Array.isArray(g.rot) && g.rot.length === 3 && g.rot.every((x) => typeof x === 'number' && Math.abs(x) <= 3600) ? { rot: [...g.rot] as Vec3 } : {}) }));
    const p = Array.isArray(v.pivot) ? v.pivot.map((x) => (typeof x === 'number' && Number.isFinite(x) ? x : 0)) : [0, 0, 0];
    return { airmode: 'objects', version: 1, objects, gates, pivot: [p[0] ?? 0, p[1] ?? 0, p[2] ?? 0] };
  } catch { return null; }
}
