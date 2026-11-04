import { describe, expect, test } from "bun:test";
import { MessageFlags } from "discord.js";
import {
  PRETTY_JSON_PREFIX,
  buildPrettyJsonReply,
  buildPrettyJsonResponse,
  parsePrettyJsonId,
} from "./messages.js";

const ID = "64b7f0c2a1b2c3d4e5f60718";
const hasFlag = (flags: unknown, f: MessageFlags) =>
  (Number(flags) & f) === f;

describe("parsePrettyJsonId", () => {
  test("rejects invalid", () => {
    expect(parsePrettyJsonId(null)).toBeNull();
    expect(parsePrettyJsonId("")).toBeNull();
    expect(parsePrettyJsonId("abc")).toBeNull();
    expect(parsePrettyJsonId("zzzzzzzzzzzzzzzzzzzzzzzz")).toBeNull();
  });
  test("accepts valid", () => {
    expect(parsePrettyJsonId(ID)).toBe(ID);
  });
});

describe("buildPrettyJsonReply", () => {
  test("shape", () => {
    const r = buildPrettyJsonReply(ID);
    expect(hasFlag(r.flags, MessageFlags.IsComponentsV2)).toBe(true);
    expect(r.allowedMentions?.repliedUser).toBe(false);
    expect(r.files).toBeUndefined();
    const container: any = (r.components as any[])[0].toJSON();
    const text = container.components[0];
    expect(text.content).toBe("here is your code, just formatted for better reading");
    const button = container.components[1].components[0];
    expect(button.custom_id).toBe(`${PRETTY_JSON_PREFIX}?${ID}`);
    expect(button.custom_id).toBe(`prettyJson?${ID}`);
    expect(button.label).toBe("Show formatted JSON");
  });
});

describe("buildPrettyJsonResponse", () => {
  const overhead = "```json\n".length + "\n```".length;
  test("short uses embed", () => {
    const json = '{"a":1}';
    const r: any = buildPrettyJsonResponse(json);
    expect(r.embeds[0].toJSON().description).toBe("```json\n" + json + "\n```");
    expect(hasFlag(r.flags, MessageFlags.IsComponentsV2)).toBe(false);
    expect(hasFlag(r.flags, MessageFlags.Ephemeral)).toBe(true);
  });
  test("short JSON containing code fence uses file", () => {
    const json = '{"content":"use ```js\\ncode```"}';
    const r: any = buildPrettyJsonResponse(json);
    expect(r.embeds).toBeUndefined();
    expect(r.files[0].name).toBe("formatted.json");
    expect(hasFlag(r.flags, MessageFlags.IsComponentsV2)).toBe(true);
    expect(hasFlag(r.flags, MessageFlags.Ephemeral)).toBe(true);
  });
  test("boundary 4096 embed, 4097 file", () => {
    const at: any = buildPrettyJsonResponse("x".repeat(4096 - overhead));
    expect(at.embeds).toHaveLength(1);
    const over: any = buildPrettyJsonResponse("x".repeat(4097 - overhead));
    expect(over.embeds).toBeUndefined();
    expect(over.files[0].name).toBe("formatted.json");
    expect(hasFlag(over.flags, MessageFlags.IsComponentsV2)).toBe(true);
    expect(hasFlag(over.flags, MessageFlags.Ephemeral)).toBe(true);
  });
});
