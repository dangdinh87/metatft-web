/**
 * Storage codec for `matches.raw_json`.
 *
 * A Riot match payload is ~19 KB of JSON; gzip + base64 brings it to ~5 KB, which matters because
 * D1 caps a database at 10 GB and the crawler stores thousands of matches a day. New rows are
 * written as `gz:<base64>`; older rows hold plain JSON, so decoding accepts both.
 * Uses the web CompressionStream API (Cloudflare Workers and Node >= 18 both ship it).
 */

const GZIP_PREFIX = 'gz:';

async function pipeThrough(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  // Chunked so String.fromCharCode never receives too many arguments
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/** Serialize a match payload for the raw_json column */
export async function encodeRawMatch(payload: unknown): Promise<string> {
  const json = JSON.stringify(payload);
  try {
    const gz = await pipeThrough(new TextEncoder().encode(json), new CompressionStream('gzip'));
    return GZIP_PREFIX + bytesToBase64(gz);
  } catch {
    // Runtime without CompressionStream: plain JSON still decodes fine
    return json;
  }
}

/** Parse a raw_json column value (gzip-encoded or legacy plain JSON) */
export async function decodeRawMatch<T>(stored: string): Promise<T> {
  if (!stored.startsWith(GZIP_PREFIX)) return JSON.parse(stored) as T;
  const bytes = await pipeThrough(base64ToBytes(stored.slice(GZIP_PREFIX.length)), new DecompressionStream('gzip'));
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
}
