import { gunzipSync, gzipSync } from 'node:zlib';

/**
 * Recorded rides are kept gzipped: a ride's JSON is 70 KB for a short delivery and several
 * hundred for a long one, every best is stored once for the delivery and once more for the day,
 * and the numbers in it compress to a fraction of that. Older rides were stored as plain JSON,
 * so anything without the marker is read as it is.
 */
const MARK = 'gz:';

export function pack(text: string): string {
  return MARK + gzipSync(text).toString('base64');
}

/** The original text, or null when a packed value is damaged. */
export function unpack(stored: string): string | null {
  if (!stored.startsWith(MARK)) return stored;
  try {
    return gunzipSync(Buffer.from(stored.slice(MARK.length), 'base64')).toString('utf8');
  } catch {
    return null;
  }
}
