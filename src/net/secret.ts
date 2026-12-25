// Codes of rooms, and sealed messages. Relays are public: the network addresses inside an offer are encrypted for the one browser that needs them.
import { sha256 } from './exchange';

/** No letters and digits that look alike, a code is also read out loud. */
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const CODE_LENGTH = 6;
export function newCode(): string {
  let s = '';
  // 248 is the largest multiple of 31 below 256: anything above would favour some letters
  while (s.length < CODE_LENGTH) for (const b of crypto.getRandomValues(new Uint8Array(12))) if (b < 248 && s.length < CODE_LENGTH) s += ALPHABET[b % 31];
  return s;
}
/** What somebody typed or pasted: a code, or a whole invitation link. Null when there is no code in it. */
export function readCode(text: string): string | null {
  const m = /[#&?]room=([^&\s]+)/.exec(text), s = (m ? m[1]! : text).toUpperCase().replace(/[\s-]/g, '');
  return s.length === CODE_LENGTH && [...s].every((c) => ALPHABET.includes(c)) ? s : null;
}
export const newId = (): string => [...crypto.getRandomValues(new Uint8Array(9))].map((b) => b.toString(36).padStart(2, '0')).join('');
export const listTopic = async (): Promise<string> => (await sha256('airmode/rooms')).slice(0, 40);

const b64 = (b: ArrayBuffer | Uint8Array): string => { let s = ''; for (const c of b instanceof Uint8Array ? b : new Uint8Array(b)) s += String.fromCharCode(c); return btoa(s); };
const unb64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** What only those have who know the code of a room: the topic they meet at and the key everything there is locked with. Whoever listens to a relay sees neither the code nor who knocks, and cannot answer in the name of the host. */
export interface RoomKeys { readonly topic: string; seal(data: unknown): Promise<string>; /** Null when it was not written by somebody who knows the code. */ open(box: unknown): Promise<unknown> }
/** Six characters could be guessed quickly from a topic, so every guess costs this many rounds. */
const ROUNDS = 300_000;
export async function roomKeys(code: string): Promise<RoomKeys> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('airmode/room/1'), iterations: ROUNDS }, base, 512));
  const key = await crypto.subtle.importKey('raw', bits.slice(32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return {
    topic: [...bits.slice(0, 20)].map((b) => b.toString(16).padStart(2, '0')).join(''),
    seal: (data) => lock(key, JSON.stringify(data)),
    open: async (box) => { if (typeof box !== 'string') return null; try { return JSON.parse(await unlock(key, box)) as unknown; } catch { return null; } },
  };
}
async function lock(key: CryptoKey, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return `${b64(iv)}.${b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text)))}`;
}
async function unlock(key: CryptoKey, box: string): Promise<string> {
  const [iv, data] = box.split('.');
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv ?? '') }, key, unb64(data ?? '')));
}

const CURVE = { name: 'ECDH', namedCurve: 'P-256' };

export class Sealer {
  private constructor(private readonly pair: CryptoKeyPair, readonly publicKey: string) {}
  static async create(): Promise<Sealer> {
    const pair = await crypto.subtle.generateKey(CURVE, false, ['deriveKey']);
    return new Sealer(pair, b64(await crypto.subtle.exportKey('raw', pair.publicKey)));
  }
  private async key(other: string): Promise<CryptoKey> {
    const pub = await crypto.subtle.importKey('raw', unb64(other), CURVE, false, []);
    return crypto.subtle.deriveKey({ name: 'ECDH', public: pub }, this.pair.privateKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async seal(other: string, text: string): Promise<string> { return lock(await this.key(other), text); }
  /** Throws when it was not sealed for this browser by `other`. */
  async open(other: string, box: string): Promise<string> { return unlock(await this.key(other), box); }
}
