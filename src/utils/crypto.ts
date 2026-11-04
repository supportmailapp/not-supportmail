import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

/** Returns a 32-byte key for exactly 64 hex chars, otherwise `null`. */
export function parseEncryptionKey(hex: string | undefined): Buffer | null {
  if (!hex || !/^[0-9a-f]{64}$/i.test(hex)) return null;
  return Buffer.from(hex, "hex");
}

/** Encrypts to base64 of `iv(12) | authTag(16) | ciphertext`. */
export function encrypt(plain: string, key: Buffer): string {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString("base64");
}

/** Throws on a wrong key, tampering, or a too-short payload. */
export function decrypt(payload: string, key: Buffer): string {
  const buf = Buffer.from(payload, "base64");
  if (buf.length < IV_LENGTH + TAG_LENGTH) throw new Error("Encrypted payload too short");
  const iv = buf.subarray(0, IV_LENGTH);
  const tag = buf.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH);
  const ciphertext = buf.subarray(IV_LENGTH + TAG_LENGTH);
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

let cachedKey: Buffer | null | undefined;

/** Memoized key from `DB_ENCRYPTION_KEY`; `null` when unset or invalid. */
export function getDbEncryptionKey(): Buffer | null {
  if (cachedKey === undefined) cachedKey = parseEncryptionKey(Bun.env.DB_ENCRYPTION_KEY);
  return cachedKey;
}
