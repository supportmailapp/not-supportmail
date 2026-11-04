import { describe, expect, test } from "bun:test";
import { extractFormattedJson } from "./logic";

const pretty = (v: unknown) => JSON.stringify(v, null, 2);

const longRaw = '{"name":"welcome","content":"hello there everyone, welcome"}';
const longRawFormatted = pretty({
  name: "welcome",
  content: "hello there everyone, welcome",
});

describe("extractFormattedJson", () => {
  test("one-line over 50 is formatted", () => {
    expect(longRaw.length).toBeGreaterThan(50);
    expect(extractFormattedJson(longRaw)).toBe(longRawFormatted);
  });

  test("one-line of 50 chars or less gives null", () => {
    const s = '{"name":"welcome","content":"hello there everyon"}';
    expect(s.length).toBe(50);
    expect(JSON.parse(s)).toBeTruthy();
    expect(extractFormattedJson(s)).toBeNull();
  });

  test("multi-line short is formatted", () => {
    expect(extractFormattedJson('{\n"a": 1\n}')).toBe(pretty({ a: 1 }));
  });

  test("surrounded by text gives only the object", () => {
    expect(
      extractFormattedJson(
        'here is my config: {"embeds":[{"title":"Hi","description":"x"}],"x":1} thanks',
      ),
    ).toBe(pretty({ embeds: [{ title: "Hi", description: "x" }], x: 1 }));
  });

  test("json fence gives null", () => {
    expect(extractFormattedJson("```json\n" + longRaw + "\n```")).toBeNull();
  });

  test("bare fence gives null", () => {
    expect(extractFormattedJson("```\n" + longRaw + "\n```")).toBeNull();
  });

  test("inline code gives null", () => {
    expect(extractFormattedJson("look: `" + longRaw + "`")).toBeNull();
  });

  test("fence plus raw formats the raw one", () => {
    expect(extractFormattedJson('```json\n{"a":1}\n```\n' + longRaw)).toBe(
      longRawFormatted,
    );
  });

  test("unclosed fence still formats", () => {
    expect(extractFormattedJson("``` " + longRaw)).toBe(longRawFormatted);
  });

  test("backticks in values", () => {
    const input =
      '{"content":"use `/help` or ```js\\ncode```","title":"long enough title here"}';
    expect(extractFormattedJson(input)).toBe(
      pretty({
        content: "use `/help` or ```js\ncode```",
        title: "long enough title here",
      }),
    );
  });

  test("brackets in strings", () => {
    expect(
      extractFormattedJson(
        '{"text":"a } and ] inside","more":"padding padding padding"}',
      ),
    ).toBe(pretty({ text: "a } and ] inside", more: "padding padding padding" }));
  });

  test("trailing comma is repaired", () => {
    expect(
      extractFormattedJson(
        '{"a":1,"b":[1,2,],"c":"padding padding padding padding",}',
      ),
    ).toBe(pretty({ a: 1, b: [1, 2], c: "padding padding padding padding" }));
  });

  test("single quotes without a double-quoted key give null", () => {
    expect(
      extractFormattedJson(
        "{'a':'b','c':'padding padding padding padding padding'}",
      ),
    ).toBeNull();
  });

  test('mixed single quotes with a "key": pair', () => {
    // 5x padding: the controller's 4x input is 47 chars, under the 50-char trigger.
    expect(
      extractFormattedJson(
        `{"a":'b','c':'padding padding padding padding padding'}`,
      ),
    ).toBe(pretty({ a: "b", c: "padding padding padding padding padding" }));
  });

  test("truncated is repaired", () => {
    expect(
      extractFormattedJson(
        '{"a":1,"b":{"c":"padding padding padding padding padding"',
      ),
    ).toBe(pretty({ a: 1, b: { c: "padding padding padding padding padding" } }));
  });

  test("markdown link gives null", () => {
    expect(
      extractFormattedJson("[docs](https://example.com/some/very/long/path/here/ok)"),
    ).toBeNull();
  });

  test("prose brackets give null", () => {
    expect(
      extractFormattedJson(
        "use {user} and {server} placeholders in your welcome message please [1/3]",
      ),
    ).toBeNull();
  });

  test("two blobs give the first", () => {
    const second = '{"other":"second object that is also long enough to count"}';
    expect(extractFormattedJson(longRaw + " and " + second)).toBe(
      longRawFormatted,
    );
  });

  test("link then json formats the json", () => {
    expect(extractFormattedJson("[docs](https://x.y) " + longRaw)).toBe(
      longRawFormatted,
    );
  });
});
