import { expect, test } from "bun:test";

// Must be set before the model (and crypto key memoization) is first used.
Bun.env.DB_ENCRYPTION_KEY = "ab".repeat(32);
const { PrettyJson } = await import("./prettyJson");

const JSON_TEXT = '{"a":1}';

test("encrypts on set", () => {
  const d = new PrettyJson({ json: JSON_TEXT });
  const raw = d.get("json", null, { getters: false }) as string;
  expect(raw).not.toBe(JSON_TEXT);
  expect(raw).toMatch(/^[A-Za-z0-9+/]+=*$/);
});

test("decrypts on get", () => {
  const d = new PrettyJson({ json: JSON_TEXT });
  expect(d.json).toBe(JSON_TEXT);
});

test("TTL index is 30d", () => {
  expect(PrettyJson.schema.path("createdAt").options.expires).toBe("30d");
});
