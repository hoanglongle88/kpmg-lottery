/** Uniformly choose an index without modulo bias. */
export function secureRandomIndex(count: number): number {
  const range = 0x100000000;
  if (!Number.isSafeInteger(count) || count < 1 || count > range) {
    throw new RangeError('Số lượng vé không hợp lệ.');
  }
  if (count === 1) return 0;
  const limit = Math.floor(range / count) * count;
  const sample = new Uint32Array(1);
  do {
    crypto.getRandomValues(sample);
  } while (sample[0] >= limit);
  return sample[0] % count;
}

export async function sha256Hex(data: ArrayBuffer): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error('Cần mở ứng dụng qua HTTPS hoặc localhost để kiểm chứng file Excel.');
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
