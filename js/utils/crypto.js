/**
 * @fileoverview Local demo cryptography helpers using Web Crypto API.
 * NOTE: Client-side hashing is for local demo isolation only and is not production security.
 */

/**
 * Generates a cryptographically random hex salt.
 * @param {number} [byteLength=16]
 * @returns {string}
 */
export function generateSalt(byteLength = 16) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Hashes a secret + salt using Web Crypto SHA-256.
 * @param {string} secret
 * @param {string} salt
 * @returns {Promise<string>} Hex digest
 */
export async function hashSecret(secret, salt) {
  const input = new TextEncoder().encode(`${salt}:${secret}`);
  const digest = await crypto.subtle.digest('SHA-256', input);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Verifies a secret against a stored salt and SHA-256 hex hash.
 * @param {string} secret
 * @param {string} salt
 * @param {string} expectedHash
 * @returns {Promise<boolean>}
 */
export async function verifySecret(secret, salt, expectedHash) {
  if (!secret || !salt || !expectedHash) return false;
  const computed = await hashSecret(secret, salt);
  return computed === expectedHash;
}
