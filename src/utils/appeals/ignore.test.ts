import { describe, expect, test } from "bun:test";
import { isAppealForumEvent, parseForumIds } from "./ignore.js";

const FORUM = "100000000000000001";
const THREAD = "100000000000000002";
const OTHER = "100000000000000003";
const inThread = {
  channelId: THREAD,
  channel: { id: THREAD, parentId: FORUM },
};
const elsewhere = { channelId: OTHER, channel: { id: OTHER, parentId: null } };

describe("isAppealForumEvent", () => {
  test.each([
    ["a message, or an automod action, in a thread", [inThread]],
    ["an edited message", [inThread, inThread]],
    ["a reaction", [{ emoji: {}, message: inThread }, { id: "1" }]],
    ["a new thread", [{ id: THREAD, parentId: FORUM }, true]],
    ["something in the forum itself", [{ channelId: FORUM, channel: null }]],
  ])("skips %s", (_, args) => {
    expect(isAppealForumEvent(args, [OTHER + "0", FORUM])).toBe(true);
  });

  test.each([
    ["a message", [elsewhere]],
    [
      "a message whose channel is unknown",
      [{ channelId: OTHER, channel: null }],
    ],
    ["a reaction", [{ emoji: {}, message: elsewhere }, { id: "1" }]],
    ["a thread of another forum", [{ id: THREAD, parentId: OTHER }, true]],
    [
      "a member update",
      [
        { id: "1", roles: {} },
        { id: "1", roles: {} },
      ],
    ],
    ["an event without arguments", []],
  ])("lets %s through", (_, args) => {
    expect(isAppealForumEvent(args, [FORUM])).toBe(false);
  });

  test("skips nothing without a forum", () => {
    expect(isAppealForumEvent([inThread], [])).toBe(false);
    expect(isAppealForumEvent([{ id: "1" }], parseForumIds(undefined))).toBe(
      false,
    );
  });
});

test("parseForumIds reads a comma-separated list", () => {
  expect(parseForumIds(` ${FORUM}, ${OTHER},`)).toEqual([FORUM, OTHER]);
  expect(parseForumIds("")).toEqual([]);
});
