/**
 * Typed phrases (dev mode, and secret rounds later) are kept in the code only as hashes, so reading
 * the public source doesn't give them away. `npm run -s devhash` prints a phrase's hash.
 */

/** Case, spacing and a leading slash don't matter. */
export function normalizePhrase(text: string): string {
  return text.replace(/^\s*\//, '').trim().toLowerCase().replace(/\s+/g, ' ');
}

/** SHA-256 of the normalized phrase, as hex; null where the browser offers no hashing (plain http). */
export async function phraseHash(text: string): Promise<string | null> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return null;
  const digest = await subtle.digest('SHA-256', new TextEncoder().encode(normalizePhrase(text)));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
