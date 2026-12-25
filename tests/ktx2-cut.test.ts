import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Manifest } from '../src/core/assets';
import { cutKtx2, skipFor } from '../src/core/ktx2-cut';

const manifest = JSON.parse(readFileSync('public/assets/manifest.json', 'utf8')) as Manifest;
const sets = Object.values(manifest.textures).filter((t) => t.mips);

interface Reader { isValid(): boolean; getWidth(): number; getLevels(): number; startTranscoding(): boolean; getImageTranscodedSizeInBytes(l: number, a: number, f: number, fmt: number): number; transcodeImage(dst: Uint8Array, l: number, a: number, f: number, fmt: number, u: number, c0: number, c1: number): boolean; close(): void; delete(): void }
interface Basis { initializeBasis(): void; KTX2File: new (d: Uint8Array) => Reader }
const RGBA32 = 13;

async function basis(): Promise<Basis> {
  // A classic script that defines BASIS, the package would load it as a module.
  const make = new Function('__dirname', 'require', `${readFileSync('public/basis/basis_transcoder.js', 'utf8')};return BASIS;`)('.', () => ({})) as (o: object) => Promise<Basis>;
  const b = await make({ wasmBinary: readFileSync('public/basis/basis_transcoder.wasm') });
  b.initializeBasis();
  return b;
}
function pixels(b: Basis, data: Uint8Array, level: number): { width: number; levels: number; rgba: Uint8Array } {
  const f = new b.KTX2File(data);
  expect(f.isValid()).toBeTruthy();
  expect(f.startTranscoding()).toBeTruthy();
  const rgba = new Uint8Array(f.getImageTranscodedSizeInBytes(level, 0, 0, RGBA32));
  expect(f.transcodeImage(rgba, level, 0, 0, RGBA32, 0, -1, -1)).toBeTruthy();
  const out = { width: f.getWidth(), levels: f.getLevels(), rgba };
  f.close(); f.delete();
  return out;
}

describe('smaller textures from the beginning of a file', () => {
  it('knows how much of a file a limit needs', () => {
    expect(skipFor([2048, 500, 100, 20], 1024)).toEqual({ skip: 1, bytes: 500 });
    expect(skipFor([2048, 500, 100, 20], 512)).toEqual({ skip: 2, bytes: 100 });
    expect(skipFor([2048, 500, 100, 20], 1)).toEqual({ skip: 3, bytes: 20 });
    expect(skipFor([1024, 500], Infinity)).toEqual({ skip: 0, bytes: Infinity });
    expect(skipFor(undefined, 256)).toEqual({ skip: 0, bytes: Infinity });
  });

  it('shows the same pixels as the mip level of the whole file', async () => {
    const b = await basis();
    for (const [set, map] of [[sets[0]!, 'albedo'], [sets.find((s) => s.mips!.albedo[0] === 2048)!, 'albedo'], [sets[1]!, 'normal'], [sets[1]!, 'arm']] as const) {
      const file = readFileSync(`public/assets/${set[map]}`), mips = set.mips![map];
      for (const skip of [1, 2]) {
        const whole = pixels(b, new Uint8Array(file), skip), cut = pixels(b, cutKtx2(new Uint8Array(file.subarray(0, mips[skip])), skip), 0);
        expect(cut.width).toBe(mips[0]! >> skip);
        expect(cut.levels).toBe(whole.levels - skip);
        expect(Buffer.from(cut.rgba).equals(Buffer.from(whole.rgba)), `${set[map]} -${skip}`).toBe(true);
      }
    }
  });
});
