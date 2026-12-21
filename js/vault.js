// Private vault: per-note encryption with a passphrase (PBKDF2 + AES-GCM, Web Crypto).
// The passphrase never leaves this tab; unlocked keys live in memory until reload.

const enc = new TextEncoder();
const dec = new TextDecoder();
const ITERATIONS = 310000;
const sessionKeys = new Map(); // noteId -> {key, salt}

const b64 = (buf) => {
  // Chunked, so long notes don't overflow the call stack.
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function deriveKey(passphrase, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function encryptWith(key, salt, plaintext) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(plaintext));
  return { v: 1, salt: b64(salt), iv: b64(iv), data: b64(data), iter: ITERATIONS };
}

/** Encrypt a note's HTML with a new passphrase. Keeps the key for this session. */
export async function lockContent(noteId, passphrase, html) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(passphrase, salt);
  sessionKeys.set(noteId, { key, salt });
  return encryptWith(key, salt, html);
}

/** Try a passphrase. Returns the HTML, or throws if the passphrase is wrong. */
export async function unlockContent(noteId, passphrase, cipher) {
  const salt = unb64(cipher.salt);
  const key = await deriveKey(passphrase, salt);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(cipher.iv) }, key, unb64(cipher.data));
  sessionKeys.set(noteId, { key, salt });
  return dec.decode(plain);
}

/** Re-encrypt edited HTML with the key already unlocked in this session. */
export async function reseal(noteId, html) {
  const s = sessionKeys.get(noteId);
  if (!s) throw new Error('Note is not unlocked');
  return encryptWith(s.key, s.salt, html);
}

export async function decryptWithSession(noteId, cipher) {
  const s = sessionKeys.get(noteId);
  if (!s) return null;
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(cipher.iv) }, s.key, unb64(cipher.data));
    return dec.decode(plain);
  } catch {
    return null;
  }
}

export const isUnlocked = (noteId) => sessionKeys.has(noteId);
export const forget = (noteId) => sessionKeys.delete(noteId);
export const forgetAll = () => sessionKeys.clear();
