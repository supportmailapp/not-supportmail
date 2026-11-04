import { describe, expect, test } from "bun:test";
import { decrypt, encrypt, parseEncryptionKey } from "./crypto";

const key = parseEncryptionKey("ab".repeat(32))!;

describe("crypto", () => {
  test("round-trips", () => {
    expect(decrypt(encrypt('{"a":1}', key), key)).toBe('{"a":1}');
    expect(decrypt(encrypt("ü 🚀", key), key)).toBe("ü 🚀");
  });

  test("uses a random IV", () => {
    expect(encrypt("x", key)).not.toBe(encrypt("x", key));
  });

  test("wrong key throws", () => {
    expect(() => decrypt(encrypt("x", key), parseEncryptionKey("cd".repeat(32))!)).toThrow();
  });

  test("tampered payload throws", () => {
    const buf = Buffer.from(encrypt("hello world", key), "base64");
    buf[buf.length - 1]! ^= 1;
    expect(() => decrypt(buf.toString("base64"), key)).toThrow();
  });

  test("too-short payload throws", () => {
    expect(() => decrypt(Buffer.alloc(10).toString("base64"), key)).toThrow();
  });

  test("parseEncryptionKey", () => {
    expect(parseEncryptionKey(undefined)).toBeNull();
    expect(parseEncryptionKey("")).toBeNull();
    expect(parseEncryptionKey("ab".repeat(31))).toBeNull();
    expect(parseEncryptionKey("zz".repeat(32))).toBeNull();
    expect(parseEncryptionKey("AB".repeat(32))?.length).toBe(32);
  });
});
