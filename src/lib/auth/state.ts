import { randomBytes, timingSafeEqual } from "node:crypto";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
export const STATE_LENGTH = 8;

/** Eight alphanumeric characters from crypto.randomBytes, with rejection sampling so no character is favoured. */
export function createState(rand: (n: number) => Uint8Array = randomBytes): string {
  const limit = 256 - (256 % ALPHABET.length); // 248: bytes at or above it are dropped
  let out = "";
  while (out.length < STATE_LENGTH) {
    for (const b of rand(16)) {
      if (b < limit) out += ALPHABET[b % ALPHABET.length];
      if (out.length === STATE_LENGTH) break;
    }
  }
  return out;
}

export function isValidState(s: unknown): s is string {
  return typeof s === "string" && s.length === STATE_LENGTH && /^[A-Za-z0-9]+$/.test(s);
}

/** Constant-time comparison of two state strings of the expected shape. */
export function statesMatch(a: unknown, b: unknown): boolean {
  if (!isValidState(a) || !isValidState(b)) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}
