import { describe, expect, test } from "bun:test";
import { matchesChannelTree } from "./channelTree.js";

const ids = { channelId: "C", parentId: "P", categoryId: "G" };

describe("matchesChannelTree", () => {
  test("matches channel id", () => {
    expect(matchesChannelTree(ids, ["C"])).toBe(true);
  });
  test("matches parent id", () => {
    expect(matchesChannelTree(ids, ["P"])).toBe(true);
  });
  test("matches category id", () => {
    expect(matchesChannelTree(ids, ["G"])).toBe(true);
  });
  test("no match", () => {
    expect(matchesChannelTree(ids, ["X", "Y"])).toBe(false);
  });
  test("empty list", () => {
    expect(matchesChannelTree(ids, [])).toBe(false);
  });
  test("null ids never match", () => {
    expect(
      matchesChannelTree(
        { channelId: "C", parentId: null, categoryId: null },
        [],
      ),
    ).toBe(false);
  });
});
