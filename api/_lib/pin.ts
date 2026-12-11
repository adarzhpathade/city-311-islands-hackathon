import {randomBytes, randomInt, scryptSync, timingSafeEqual} from "node:crypto";

export const PIN_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const PIN_LENGTH = 6;

export function generatePin(): string {
  let out = "";
  for (let i = 0; i < PIN_LENGTH; i++) {
    out += PIN_ALPHABET[randomInt(0, PIN_ALPHABET.length)];
  }
  return out;
}

export function normalizePin(pin: string): string {
  return pin.trim().toUpperCase();
}

export function hashPin(pin: string, saltHex?: string): string {
  const salt = saltHex ?? randomBytes(16).toString("hex");
  const normalized = normalizePin(pin);
  const derived = scryptSync(normalized, Buffer.from(salt, "hex"), 32);
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

export function verifyPin(pin: string, storedHash: string): boolean {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, saltHex, expectedHex] = parts;
  if (!/^[0-9a-f]{32}$/i.test(saltHex) || !/^[0-9a-f]{64}$/i.test(expectedHex)) {
    return false;
  }
  const normalized = normalizePin(pin);
  const actual = scryptSync(normalized, Buffer.from(saltHex, "hex"), 32);
  const expected = Buffer.from(expectedHex, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
