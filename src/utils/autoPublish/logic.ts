import {
  ChannelType,
  MessageType,
  type PermissionsBitField,
} from "discord.js";
import type { AutoPublishConfigData } from "../../models/autoPublishConfig";

export interface PublishCandidate {
  guildId: string | null;
  channelType: ChannelType;
  messageType: MessageType;
  crossposted: boolean;
  authorBot: boolean;
  webhookId: string | null;
  mentionedUserIds: string[];
  mentionedRoleIds: string[];
  mentionsEveryone: boolean;
}

/**
 * Decides whether a message should be crossposted.
 * The @everyone role ID equals the guild ID, so a role trigger with the guild ID
 * matches `mentionsEveryone`.
 */
export function shouldPublish(
  c: PublishCandidate,
  config: AutoPublishConfigData | null,
  guildId: string,
): boolean {
  if (!config?.enabled) return false;
  if (c.guildId !== guildId) return false;
  if (c.channelType !== ChannelType.GuildAnnouncement) return false;
  if (c.messageType !== MessageType.Default && c.messageType !== MessageType.Reply)
    return false;
  if (c.crossposted || c.authorBot || c.webhookId) return false;

  if (config.publishOnEveryone && c.mentionsEveryone) return true;
  if (config.triggers.length === 0) return true;

  return config.triggers.some((t) => {
    if (t.type === "user") return c.mentionedUserIds.includes(t.id);
    if (t.id === guildId) return c.mentionsEveryone;
    return c.mentionedRoleIds.includes(t.id);
  });
}

const REQUIRED_PERMS = ["ViewChannel", "SendMessages", "ManageMessages"] as const;

/** Returns names of permissions the bot lacks to crosspost. `null` means all are missing. */
export function missingCrosspostPerms(
  perms: Readonly<PermissionsBitField> | null,
): string[] {
  if (!perms) return [...REQUIRED_PERMS];
  return REQUIRED_PERMS.filter((p) => !perms.has(p));
}
