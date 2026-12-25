// Starts a KTX2 file at a smaller mip level. The levels are stored from small to large, so the beginning of a file is a complete smaller texture as
// soon as its header says so: weak machines download, transcode and upload only what they show.

const HEAD = 80, ENTRY = 24, BASIS_LZ = 1;
/** Bytes of the image description that BasisLZ keeps per level in front of its code books, after a header of 20 bytes. */
const IMAGE = 20, LZ_HEAD = 20;

/** `mips` of the manifest: pixels of the whole file, then the length of the file without its 1, 2, 3 largest levels. */
export function skipFor(mips: readonly number[] | undefined, limit: number): { skip: number; bytes: number } {
  let skip = 0;
  while (mips && skip + 1 < mips.length && mips[0]! >> skip > limit) skip++;
  return { skip, bytes: skip ? mips![skip]! : Infinity };
}

/** Changes the first bytes of a file into a file without its `skip` largest levels. Works in place, `data` may end where the new largest level ends. */
export function cutKtx2(data: Uint8Array, skip: number): Uint8Array {
  if (skip <= 0) return data;
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength), levels = v.getUint32(40, true);
  if (levels <= skip) throw new Error('ktx2: not enough levels');
  const last = HEAD + skip * ENTRY, end = Number(v.getBigUint64(last, true) + v.getBigUint64(last + 8, true));
  if (end > data.byteLength) throw new Error('ktx2: file is shorter than its levels');
  v.setUint32(20, Math.max(1, v.getUint32(20, true) >> skip), true);
  v.setUint32(24, Math.max(1, v.getUint32(24, true) >> skip), true);
  v.setUint32(40, levels - skip, true);
  data.copyWithin(HEAD, last, HEAD + levels * ENTRY);
  if (v.getUint32(44, true) === BASIS_LZ) {
    const at = Number(v.getBigUint64(64, true)), drop = skip * IMAGE;
    data.copyWithin(at + drop, at, at + LZ_HEAD);
    v.setBigUint64(64, BigInt(at + drop), true);
    v.setBigUint64(72, v.getBigUint64(72, true) - BigInt(drop), true);
  }
  return data.subarray(0, end);
}
