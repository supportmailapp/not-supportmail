import { describe, expect, test } from "bun:test";
import { ChannelType, MessageType, PermissionsBitField } from "discord.js";
import type { AutoPublishConfigData } from "../../models/autoPublishConfig";
import {
  missingCrosspostPerms,
  shouldPublish,
  type PublishCandidate,
} from "./logic";

const G = "G";

const candidate = (over: Partial<PublishCandidate> = {}): PublishCandidate => ({
  guildId: G,
  channelType: ChannelType.GuildAnnouncement,
  messageType: MessageType.Default,
  crossposted: false,
  authorBot: false,
  webhookId: null,
  mentionedUserIds: [],
  mentionedRoleIds: [],
  mentionsEveryone: false,
  ...over,
});

const config = (
  over: Partial<AutoPublishConfigData> = {},
): AutoPublishConfigData => ({
  channelId: "C",
  enabled: true,
  publishOnEveryone: false,
  notes: "",
  triggers: [],
  ...over,
});

describe("shouldPublish", () => {
  test("publishes base candidate with empty triggers", () => {
    expect(shouldPublish(candidate(), config(), G)).toBe(true);
  });

  test("null config -> false", () => {
    expect(shouldPublish(candidate(), null, G)).toBe(false);
  });

  test("disabled -> false", () => {
    expect(shouldPublish(candidate(), config({ enabled: false }), G)).toBe(
      false,
    );
  });

  test("rejects non-matching candidates", () => {
    const cases: Partial<PublishCandidate>[] = [
      { guildId: "other" },
      { channelType: ChannelType.GuildText },
      { messageType: MessageType.ChannelPinnedMessage },
      { crossposted: true },
      { authorBot: true },
      { webhookId: "w" },
    ];
    for (const c of cases) {
      expect(shouldPublish(candidate(c), config(), G)).toBe(false);
    }
  });

  test("Reply is published", () => {
    expect(
      shouldPublish(candidate({ messageType: MessageType.Reply }), config(), G),
    ).toBe(true);
  });

  test("role trigger", () => {
    const cfg = config({ triggers: [{ id: "R1", type: "role" }] });
    expect(
      shouldPublish(candidate({ mentionedRoleIds: ["R2"] }), cfg, G),
    ).toBe(false);
    expect(
      shouldPublish(candidate({ mentionedRoleIds: ["R1"] }), cfg, G),
    ).toBe(true);
  });

  test("user trigger", () => {
    const cfg = config({ triggers: [{ id: "U1", type: "user" }] });
    expect(
      shouldPublish(candidate({ mentionedUserIds: ["U1"] }), cfg, G),
    ).toBe(true);
  });

  test("@everyone trigger uses guild ID as role", () => {
    const cfg = config({ triggers: [{ id: G, type: "role" }] });
    expect(shouldPublish(candidate({ mentionsEveryone: true }), cfg, G)).toBe(
      true,
    );
    expect(shouldPublish(candidate({ mentionsEveryone: false }), cfg, G)).toBe(
      false,
    );
  });
});

describe("publishOnEveryone", () => {
  const cfg = (on: boolean) =>
    config({ publishOnEveryone: on, triggers: [{ id: "U1", type: "user" }] });

  test("off by default: @everyone alone does not bypass triggers", () => {
    expect(shouldPublish(candidate({ mentionsEveryone: true }), cfg(false), G)).toBe(
      false,
    );
  });

  test("on: @everyone publishes even without a matching trigger", () => {
    expect(shouldPublish(candidate({ mentionsEveryone: true }), cfg(true), G)).toBe(
      true,
    );
    expect(shouldPublish(candidate(), cfg(true), G)).toBe(false);
  });

  test("on: still respects disabled config and bot authors", () => {
    const on = cfg(true);
    expect(
      shouldPublish(candidate({ mentionsEveryone: true }), { ...on, enabled: false }, G),
    ).toBe(false);
    expect(
      shouldPublish(candidate({ mentionsEveryone: true, authorBot: true }), on, G),
    ).toBe(false);
  });
});

describe("missingCrosspostPerms", () => {
  test("reports missing ManageMessages", () => {
    expect(
      missingCrosspostPerms(
        new PermissionsBitField(["ViewChannel", "SendMessages"]),
      ),
    ).toEqual(["ManageMessages"]);
  });

  test("null -> all three", () => {
    expect(missingCrosspostPerms(null)).toEqual([
      "ViewChannel",
      "SendMessages",
      "ManageMessages",
    ]);
  });
});
